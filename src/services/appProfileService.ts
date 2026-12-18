import AsyncStorage from '@react-native-async-storage/async-storage';
import { brand } from '../config/brand';
import { storefrontSourceMode } from '../config/storefrontSourceConfig';
import {
  getStorefrontBackendProfile,
  saveStorefrontBackendProfile,
} from './storefrontBackendService';
import {
  getCachedAppProfile as readCachedAppProfile,
  setCachedAppProfile,
} from './appProfileCache';
import type { AppProfile } from '../types/storefront';

const APP_PROFILE_KEY = `${brand.storageNamespace}:app-profile`;

// Re-export so existing callers that import getCachedAppProfile from
// './appProfileService' keep working. New imports in the backend HTTP
// layer should go straight to './appProfileCache' to avoid re-introducing
// the require cycle.
export { getCachedAppProfile } from './appProfileCache';

export function createAppProfileId() {
  return `canopytrove-profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function createAppProfile(): AppProfile {
  const now = new Date().toISOString();
  return {
    id: createAppProfileId(),
    kind: 'anonymous',
    accountId: null,
    displayName: null,
    avatarUri: null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function createFreshAppProfile() {
  const nextProfile = createAppProfile();
  await saveAppProfile(nextProfile);
  return nextProfile;
}

export async function clearStoredAppProfile() {
  setCachedAppProfile(null);

  try {
    await AsyncStorage.removeItem(APP_PROFILE_KEY);
  } catch {
    // App profile cleanup should never block account deletion.
  }
}

export async function loadAppProfile(): Promise<AppProfile | null> {
  try {
    const rawValue = await AsyncStorage.getItem(APP_PROFILE_KEY);
    if (!rawValue) {
      return null;
    }

    const profile = JSON.parse(rawValue) as AppProfile;
    setCachedAppProfile(profile);
    return profile;
  } catch {
    return null;
  }
}

export async function saveAppProfile(profile: AppProfile): Promise<void> {
  setCachedAppProfile(profile);

  try {
    await AsyncStorage.setItem(APP_PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // App profile persistence should never block app boot.
  }
}

// Singleton mutex: if ensureAppProfile is called concurrently (e.g. the
// boot effect and the auth-session effect both fire on cold start before
// the first call resolves), the second call piggybacks on the first
// promise instead of racing to create a second profile.
let _ensureProfileInflight: Promise<AppProfile> | null = null;

export async function ensureAppProfile(): Promise<AppProfile> {
  // Fast path: we already have a profile in memory.
  const cached = readCachedAppProfile();
  if (cached) {
    const nextProfile: AppProfile = {
      ...cached,
      accountId: cached.accountId ?? null,
      displayName: cached.displayName ?? null,
      avatarUri: cached.avatarUri ?? null,
      kind: cached.kind ?? 'anonymous',
    };

    const needsNormalization =
      nextProfile.accountId !== cached.accountId ||
      nextProfile.displayName !== cached.displayName ||
      (nextProfile.avatarUri ?? null) !== (cached.avatarUri ?? null) ||
      nextProfile.kind !== cached.kind;

    if (needsNormalization) {
      await saveAppProfile(nextProfile);
    } else {
      setCachedAppProfile(cached);
    }

    return nextProfile;
  }

  // If another call is already in-flight, return the same promise.
  if (_ensureProfileInflight) {
    return _ensureProfileInflight;
  }

  // Kick off the async load/create path, guarded by the mutex.
  _ensureProfileInflight = (async () => {
    try {
      const existingProfile = await loadAppProfile();
      if (existingProfile) {
        const nextProfile: AppProfile = {
          ...existingProfile,
          accountId: existingProfile.accountId ?? null,
          displayName: existingProfile.displayName ?? null,
          avatarUri: existingProfile.avatarUri ?? null,
          kind: existingProfile.kind ?? 'anonymous',
        };

        const needsNormalization =
          nextProfile.accountId !== existingProfile.accountId ||
          nextProfile.displayName !== existingProfile.displayName ||
          (nextProfile.avatarUri ?? null) !== (existingProfile.avatarUri ?? null) ||
          nextProfile.kind !== existingProfile.kind;

        if (needsNormalization) {
          await saveAppProfile(nextProfile);
        } else {
          setCachedAppProfile(existingProfile);
        }

        return nextProfile;
      }

      // Truly first-time: no profile anywhere. Create one.
      const freshProfile = createAppProfile();
      await saveAppProfile(freshProfile);
      return freshProfile;
    } finally {
      _ensureProfileInflight = null;
    }
  })();

  return _ensureProfileInflight;
}

export async function syncRemoteAppProfile(profile: AppProfile) {
  if (storefrontSourceMode !== 'api') {
    return null;
  }

  try {
    const remoteProfile = await getStorefrontBackendProfile(profile.id);
    const nextProfile: AppProfile = {
      accountId: remoteProfile.accountId ?? null,
      createdAt: remoteProfile.createdAt,
      displayName: remoteProfile.displayName ?? null,
      avatarUri: remoteProfile.avatarUri ?? profile.avatarUri ?? null,
      id: remoteProfile.id,
      kind: remoteProfile.kind ?? 'anonymous',
      updatedAt: new Date().toISOString(),
    };
    await saveStorefrontBackendProfile(nextProfile);
    await saveAppProfile(nextProfile);
    return nextProfile;
  } catch {
    try {
      const remoteProfile = await saveStorefrontBackendProfile(profile);
      await saveAppProfile(remoteProfile);
      return remoteProfile;
    } catch {
      return null;
    }
  }
}

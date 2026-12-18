import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppProfile } from '../types/storefront';
import type { CanopyTroveAuthSession } from '../types/identity';
import {
  createAppProfileId,
  ensureAppProfile,
  getCachedAppProfile,
  saveAppProfile,
} from '../services/appProfileService';
import {
  getStorefrontBackendCanonicalProfile,
  saveStorefrontBackendProfile,
} from '../services/storefrontBackendService';
import { uploadProfileAvatar } from '../services/profileAvatarService';
import {
  getInitialCanopyTroveAuthSession,
  signOutCanopyTroveSession,
  startCanopyTroveGuestSession,
  subscribeToCanopyTroveAuthSession,
} from '../services/canopyTroveAuthService';
import { isEmailLike } from '../utils/publicIdentity';

type UseStorefrontProfileModelArgs = {
  cachedProfileId?: string | null;
};

function normalizePublicDisplayName(value: string | null | undefined) {
  const trimmed = value?.trim() || null;
  return trimmed && !isEmailLike(trimmed) ? trimmed : null;
}

export function useStorefrontProfileModel({ cachedProfileId }: UseStorefrontProfileModelArgs) {
  const cachedAppProfile = getCachedAppProfile();
  const [appProfile, setAppProfile] = useState<AppProfile | null>(cachedAppProfile);
  const [authSession, setAuthSession] = useState<CanopyTroveAuthSession>(
    getInitialCanopyTroveAuthSession(),
  );
  const [isStartingGuestSession, setIsStartingGuestSession] = useState(false);
  const [profileId, setProfileId] = useState<string>(
    cachedAppProfile?.id ?? cachedProfileId ?? createAppProfileId(),
  );
  const lastCanonicalResolutionKeyRef = useRef<string | null>(null);
  const authSessionSubscriberRef = useRef<((session: CanopyTroveAuthSession) => void) | null>(null);

  const areProfilesEquivalent = useCallback(
    (left: AppProfile | null | undefined, right: AppProfile | null | undefined) =>
      (left?.id ?? null) === (right?.id ?? null) &&
      (left?.kind ?? null) === (right?.kind ?? null) &&
      (left?.accountId ?? null) === (right?.accountId ?? null) &&
      (left?.displayName ?? null) === (right?.displayName ?? null) &&
      (left?.avatarUri ?? null) === (right?.avatarUri ?? null) &&
      (left?.createdAt ?? null) === (right?.createdAt ?? null) &&
      (left?.updatedAt ?? null) === (right?.updatedAt ?? null),
    [],
  );

  const getPreferredDisplayName = useCallback(
    (
      session: CanopyTroveAuthSession,
      existingDisplayName: string | null | undefined,
    ): string | null => {
      const normalizedExistingDisplayName = normalizePublicDisplayName(existingDisplayName);
      const authDisplayName =
        session.status === 'authenticated' ? normalizePublicDisplayName(session.displayName) : null;

      if (normalizedExistingDisplayName) {
        return normalizedExistingDisplayName;
      }

      if (authDisplayName) {
        return authDisplayName;
      }

      return null;
    },
    [],
  );

  const createProfileForSession = useCallback(
    (
      session: CanopyTroveAuthSession,
      existingDisplayName: string | null | undefined,
    ): AppProfile => {
      const now = new Date().toISOString();

      return {
        id: createAppProfileId(),
        kind: session.status === 'authenticated' ? 'authenticated' : 'anonymous',
        accountId:
          session.status === 'authenticated' || session.status === 'anonymous' ? session.uid : null,
        displayName: getPreferredDisplayName(session, existingDisplayName),
        createdAt: now,
        updatedAt: now,
      };
    },
    [getPreferredDisplayName],
  );

  const persistResolvedProfile = useCallback(
    async (nextProfile: AppProfile) => {
      setAppProfile((current) =>
        areProfilesEquivalent(current, nextProfile) ? current : nextProfile,
      );
      setProfileId((current) => (current === nextProfile.id ? current : nextProfile.id));
      await saveAppProfile(nextProfile);
      return nextProfile;
    },
    [areProfilesEquivalent],
  );

  const resolveCanonicalAuthenticatedProfile = useCallback(
    async (
      session: CanopyTroveAuthSession,
      existingDisplayName: string | null | undefined,
    ): Promise<
      | { status: 'found'; profile: AppProfile }
      | { status: 'not_found' }
      | { status: 'transient_error' }
    > => {
      if (session.status !== 'authenticated') {
        return { status: 'not_found' };
      }

      // Distinguish 404 (genuinely no canonical profile yet — first-time
      // signup) from any other error (network blip, 5xx, timeout). On
      // transient errors we MUST NOT mint a fresh profile; doing so was
      // the root cause of the multi-profile leak (Daniellett had 16
      // profile docs because every flaky-network sign-in triggered a
      // duplicate-profile mint via this catch path). When in doubt,
      // defer — repair will be retried on the next session.
      let canonicalProfile: AppProfile | null;
      try {
        canonicalProfile = await getStorefrontBackendCanonicalProfile();
      } catch (error) {
        if (error instanceof Error && /failed with 404/i.test(error.message)) {
          return { status: 'not_found' };
        }
        return { status: 'transient_error' };
      }

      if (!canonicalProfile || canonicalProfile.accountId !== session.uid) {
        return { status: 'not_found' };
      }

      return {
        status: 'found',
        profile: {
          ...canonicalProfile,
          kind: 'authenticated',
          accountId: session.uid,
          displayName: getPreferredDisplayName(
            session,
            canonicalProfile.displayName ?? existingDisplayName,
          ),
        },
      };
    },
    [getPreferredDisplayName],
  );

  const repairProfileForCurrentSession = useCallback(async () => {
    if (authSession.status === 'checking' || authSession.status === 'disabled') {
      return appProfile;
    }

    const resolution = await resolveCanonicalAuthenticatedProfile(
      authSession,
      appProfile?.displayName ?? null,
    );

    // CRITICAL: on transient errors (network/5xx/timeout) we MUST NOT
    // mint a fresh profile. Doing so created the multi-profile leak —
    // every flaky sign-in spawned a duplicate profile doc that was
    // never reconciled with the canonical. Bail out and let the next
    // session retry. The user keeps their current profile in the
    // meantime; nothing breaks visually.
    if (resolution.status === 'transient_error') {
      return appProfile;
    }

    const canonicalProfile = resolution.status === 'found' ? resolution.profile : null;

    // If canonical lookup returned a definitive "no canonical exists"
    // (404) but we already have a profile for this account, keep it
    // rather than minting a duplicate. Only mint fresh when there's
    // genuinely no profile to work with (true first-time auth).
    const nextProfile =
      canonicalProfile ??
      (appProfile?.accountId === authSession.uid ? appProfile : null) ??
      createProfileForSession(authSession, appProfile?.displayName ?? null);

    if (areProfilesEquivalent(appProfile, nextProfile)) {
      return appProfile;
    }

    return persistResolvedProfile(nextProfile);
  }, [
    appProfile,
    authSession,
    areProfilesEquivalent,
    createProfileForSession,
    persistResolvedProfile,
    resolveCanonicalAuthenticatedProfile,
  ]);

  const reconcileCanonicalProfileForCurrentSession = useCallback(async () => {
    if (authSession.status !== 'authenticated') {
      return appProfile;
    }

    const resolution = await resolveCanonicalAuthenticatedProfile(
      authSession,
      appProfile?.displayName ?? null,
    );
    // Transient or not_found: nothing to reconcile (reconcile only acts
    // when we KNOW the canonical and it differs from local). Mint-on-
    // not-found is the repair path's job, not reconcile's.
    if (resolution.status !== 'found') {
      return appProfile;
    }
    const canonicalProfile = resolution.profile;
    if (areProfilesEquivalent(appProfile, canonicalProfile)) {
      return appProfile;
    }

    return persistResolvedProfile(canonicalProfile);
  }, [
    appProfile,
    authSession,
    areProfilesEquivalent,
    persistResolvedProfile,
    resolveCanonicalAuthenticatedProfile,
  ]);

  const startGuestSession = useCallback(async () => {
    if (authSession.status === 'disabled' || authSession.status === 'authenticated') {
      return false;
    }

    setIsStartingGuestSession(true);
    try {
      const nextSession = await startCanopyTroveGuestSession();
      if (nextSession) {
        setAuthSession(nextSession);
        return true;
      }

      return false;
    } catch {
      return false;
    } finally {
      setIsStartingGuestSession(false);
    }
  }, [authSession.status]);

  const signOutSession = useCallback(async () => {
    if (
      authSession.status === 'disabled' ||
      authSession.status === 'checking' ||
      authSession.status === 'signed-out'
    ) {
      return false;
    }

    try {
      const didSignOut = await signOutCanopyTroveSession();
      if (!didSignOut) {
        return false;
      }

      await persistResolvedProfile(
        createProfileForSession(
          {
            status: 'signed-out',
            uid: null,
            isAnonymous: false,
            displayName: null,
            email: null,
          },
          null,
        ),
      );
      return true;
    } catch {
      return false;
    }
  }, [authSession.status, createProfileForSession, persistResolvedProfile]);

  const updateDisplayName = useCallback(
    async (value: string) => {
      if (!appProfile) {
        return false;
      }

      const nextDisplayName = value.trim() || null;
      const nextProfile: AppProfile = {
        ...appProfile,
        displayName: nextDisplayName,
        updatedAt: new Date().toISOString(),
      };

      setAppProfile(nextProfile);
      await saveAppProfile(nextProfile);
      return true;
    },
    [appProfile],
  );

  const clearDisplayName = useCallback(() => updateDisplayName(''), [updateDisplayName]);

  const updateAvatarUri = useCallback(
    async (uri: string | null) => {
      if (!appProfile) {
        return false;
      }

      // 1. Optimistic: surface the picked image immediately from the raw URI.
      let nextProfile: AppProfile = {
        ...appProfile,
        avatarUri: uri?.trim() || null,
        updatedAt: new Date().toISOString(),
      };
      setAppProfile(nextProfile);
      await saveAppProfile(nextProfile);

      if (!nextProfile.avatarUri) {
        // Cleared — persist the removal server-side too.
        try {
          await saveStorefrontBackendProfile(nextProfile);
        } catch {
          // Non-fatal: the local clear already applied.
        }
        return true;
      }

      // 2. Upload a compressed copy to Firebase Storage and swap in the
      //    stable public URL. Keeps the profile doc small (URL, not a data
      //    URI) and survives reload / reinstall.
      try {
        const avatarUrl = await uploadProfileAvatar(appProfile.id, nextProfile.avatarUri);
        if (avatarUrl) {
          nextProfile = {
            ...nextProfile,
            avatarUri: avatarUrl,
            updatedAt: new Date().toISOString(),
          };
          setAppProfile(nextProfile);
          await saveAppProfile(nextProfile);
        }
      } catch {
        // Keep the optimistic local URI; it re-uploads on the next change.
      }

      // 3. Persist server-side — but only if we have a stable HTTPS URL.
      //    A file:// URI would be dead on next cold start (iOS clears the
      //    tmp directory), so send null instead of a stale local path.
      try {
        const hasStableUrl = nextProfile.avatarUri?.startsWith('https://') ?? false;
        const backendProfile = hasStableUrl ? nextProfile : { ...nextProfile, avatarUri: null };
        await saveStorefrontBackendProfile(backendProfile);
      } catch {
        // Non-fatal.
      }
      return true;
    },
    [appProfile],
  );

  useEffect(() => {
    // Always call through ref to avoid stale closure
    authSessionSubscriberRef.current = (nextSession: CanopyTroveAuthSession) => {
      setAuthSession(nextSession);
    };

    const unsubscribe = subscribeToCanopyTroveAuthSession((nextSession) => {
      authSessionSubscriberRef.current?.(nextSession);
    });

    return () => {
      authSessionSubscriberRef.current = null;
      unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!appProfile || authSession.status === 'disabled' || authSession.status === 'checking') {
      return;
    }

    if (
      authSession.status === 'authenticated' &&
      (appProfile.kind !== 'authenticated' || appProfile.accountId !== authSession.uid)
    ) {
      // OPTIMISTIC FLIP — synchronously update the local profile to
      // 'authenticated' BEFORE kicking off the async canonical-profile
      // fetch. Without this, if repairProfileForCurrentSession hits a
      // transient network error, the local profile.kind stays
      // 'anonymous' and surfaces like ProfileHeroCard render the user
      // as "Guest access" even though authSession.status is
      // 'authenticated'. The canonical fetch below will overwrite this
      // with richer server-side data when it succeeds; this guarantees
      // UI consistency in the meantime.
      const optimisticProfile: AppProfile = {
        ...appProfile,
        kind: 'authenticated',
        accountId: authSession.uid,
        displayName: getPreferredDisplayName(authSession, appProfile.displayName),
        updatedAt: new Date().toISOString(),
      };
      if (!areProfilesEquivalent(appProfile, optimisticProfile)) {
        setAppProfile(optimisticProfile);
        void saveAppProfile(optimisticProfile);
      }
      void repairProfileForCurrentSession();
      return;
    }

    // Display-name resolution priority:
    //   1. Keep the user's explicit username if they chose one.
    //   2. Use authSession.displayName if the auth provider supplied a non-email value.
    //   3. Otherwise keep the public name unset so UI fallbacks never expose email.
    //   4. If the user later picks a username it replaces the fallback.
    const nextProfile: AppProfile = {
      ...appProfile,
      kind: authSession.status === 'authenticated' ? 'authenticated' : 'anonymous',
      accountId:
        authSession.status === 'authenticated' || authSession.status === 'anonymous'
          ? authSession.uid
          : null,
      displayName: getPreferredDisplayName(authSession, appProfile.displayName),
      updatedAt: new Date().toISOString(),
    };

    if (
      nextProfile.kind === appProfile.kind &&
      nextProfile.accountId === appProfile.accountId &&
      nextProfile.displayName === appProfile.displayName
    ) {
      return;
    }

    setAppProfile(nextProfile);
    void saveAppProfile(nextProfile);
  }, [
    appProfile,
    authSession,
    areProfilesEquivalent,
    getPreferredDisplayName,
    repairProfileForCurrentSession,
  ]);

  useEffect(() => {
    if (!appProfile || authSession.status !== 'authenticated') {
      lastCanonicalResolutionKeyRef.current = null;
      return;
    }

    const resolutionKey = `${authSession.uid}:${appProfile.id}`;
    if (lastCanonicalResolutionKeyRef.current === resolutionKey) {
      return;
    }

    lastCanonicalResolutionKeyRef.current = resolutionKey;
    void reconcileCanonicalProfileForCurrentSession();
  }, [appProfile, authSession.status, authSession.uid, reconcileCanonicalProfileForCurrentSession]);

  // Cold-start retry: if the profile has a non-HTTPS avatarUri (e.g. a
  // file:// path from a previous session where the upload failed or the
  // app was killed mid-upload), try to upload it. If the local file is
  // gone (iOS cleared tmp), clear the dead URI so the UI doesn't render
  // a broken image.
  useEffect(() => {
    const avatarUri = appProfile?.avatarUri;
    if (!avatarUri || avatarUri.startsWith('https://')) return;
    if (!appProfile?.id) return;

    let cancelled = false;
    void (async () => {
      try {
        const avatarUrl = await uploadProfileAvatar(appProfile.id, avatarUri);
        if (cancelled || !avatarUrl) return;
        const updated: AppProfile = {
          ...appProfile,
          avatarUri: avatarUrl,
          updatedAt: new Date().toISOString(),
        };
        setAppProfile(updated);
        await saveAppProfile(updated);
        await saveStorefrontBackendProfile(updated);
      } catch {
        // File is gone (tmp cleared on restart) — clear the dead URI.
        if (cancelled) return;
        const cleared: AppProfile = {
          ...appProfile,
          avatarUri: null,
          updatedAt: new Date().toISOString(),
        };
        setAppProfile(cleared);
        await saveAppProfile(cleared);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [appProfile?.id, appProfile?.avatarUri]);

  useEffect(() => {
    let alive = true;

    // If the memory cache was populated synchronously (e.g. by a
    // concurrent `saveAppProfile` from the auth effect), use it directly
    // and skip the async path entirely.
    if (cachedAppProfile) {
      setAppProfile(cachedAppProfile);
      if (cachedAppProfile.id !== profileId) {
        setProfileId(cachedAppProfile.id);
      }
      return () => {
        alive = false;
      };
    }

    void (async () => {
      try {
        const nextProfile = await ensureAppProfile();
        if (!alive) {
          return;
        }

        setAppProfile(nextProfile);
        if (nextProfile.id !== profileId) {
          setProfileId(nextProfile.id);
        }
      } catch (error) {
        if (!alive) {
          return;
        }
        console.error('[useStorefrontProfileModel] Failed to ensure app profile:', error);
        // Fail gracefully — let the app continue with default profile
      }
    })();

    return () => {
      alive = false;
    };
  }, [cachedAppProfile, profileId]);

  return {
    appProfile,
    setAppProfile,
    authSession,
    isStartingGuestSession,
    profileId,
    setProfileId,
    startGuestSession,
    repairProfileForCurrentSession,
    signOutSession,
    updateDisplayName,
    clearDisplayName,
    updateAvatarUri,
  };
}

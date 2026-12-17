import {
  AppProfileApiDocument,
  GamificationLeaderboardApiResponse,
  GamificationLeaderboardEntryApiDocument,
  StorefrontGamificationStateApiDocument,
} from '../types';
import { getOptionalFirestoreCollection } from '../firestoreCollections';
import { listGamificationStates } from './gamificationPersistenceService';
import { listProfiles } from './profileService';

const USERS_COLLECTION = 'users';

// --- Leaderboard assembly cache --------------------------------------------
// Every request used to re-read up to 5,000 profiles + 5,000 gamification
// states + all owner/admin UIDs and redo the dedupe/sort in JS. The board
// only needs to be fresh within a minute or two (points accrue from reviews
// and routes), so we cache the fully assembled entry list briefly. Rank
// lookups reuse the same cache, making them O(1) instead of rebuilding the
// whole board per call.

const LEADERBOARD_CACHE_TTL_MS = 60_000;

type LeaderboardCacheEntry = {
  entries: GamificationLeaderboardEntryApiDocument[];
  expiresAt: number;
};

let leaderboardCache: LeaderboardCacheEntry | null = null;
let leaderboardInFlight: Promise<GamificationLeaderboardEntryApiDocument[]> | null = null;

function buildSortedEntries(
  profiles: AppProfileApiDocument[],
  gamificationStates: StorefrontGamificationStateApiDocument[],
  ownerAccountIds: Set<string>,
): GamificationLeaderboardEntryApiDocument[] {
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));

  // Exclude owners and admins — the leaderboard is for regular users only.
  const nonOwnerStates = gamificationStates.filter((state) => {
    const profile = profileById.get(state.profileId);
    const accountId = profile?.accountId ?? null;
    return !accountId || !ownerAccountIds.has(accountId);
  });

  const deduplicatedStates = deduplicateByAccount(nonOwnerStates, profileById);

  return deduplicatedStates
    .slice()
    .sort((left, right) => {
      if (right.totalPoints !== left.totalPoints) {
        return right.totalPoints - left.totalPoints;
      }

      if (right.level !== left.level) {
        return right.level - left.level;
      }

      if (right.badges.length !== left.badges.length) {
        return right.badges.length - left.badges.length;
      }

      return left.joinedDate.localeCompare(right.joinedDate);
    })
    .map<GamificationLeaderboardEntryApiDocument>((state, index) => {
      const profile = profileById.get(state.profileId);

      return {
        profileId: state.profileId,
        displayName: profile?.displayName ?? null,
        profileKind: profile?.kind ?? 'anonymous',
        totalPoints: state.totalPoints,
        level: state.level,
        badgeCount: state.badges.length,
        totalReviews: state.totalReviews,
        totalPhotos: state.totalPhotos,
        dispensariesVisited: state.dispensariesVisited,
        totalRoutesStarted: state.totalRoutesStarted,
        rank: index + 1,
        updatedAt: profile?.updatedAt ?? state.lastActiveDate ?? state.joinedDate,
      };
    });
}

async function loadSortedEntries(): Promise<GamificationLeaderboardEntryApiDocument[]> {
  if (leaderboardCache && leaderboardCache.expiresAt > Date.now()) {
    return leaderboardCache.entries;
  }

  if (leaderboardInFlight) {
    return leaderboardInFlight;
  }

  leaderboardInFlight = (async () => {
    const [profiles, gamificationStates, ownerAccountIds] = await Promise.all([
      listProfiles(5000),
      listGamificationStates(5000),
      loadOwnerAccountIds(),
    ]);

    const entries = buildSortedEntries(profiles, gamificationStates, ownerAccountIds);
    leaderboardCache = {
      entries,
      expiresAt: Date.now() + LEADERBOARD_CACHE_TTL_MS,
    };
    return entries;
  })().finally(() => {
    leaderboardInFlight = null;
  });

  return leaderboardInFlight;
}

/** Test-only: drop the assembly cache between cases. */
export function clearLeaderboardCacheForTests(): void {
  leaderboardCache = null;
  leaderboardInFlight = null;
}

function normalizeLimit(limit: number | undefined) {
  if (!Number.isFinite(limit)) {
    return 25;
  }

  return Math.max(1, Math.min(100, Math.floor(limit!)));
}

function normalizeOffset(offset: number | undefined) {
  if (!Number.isFinite(offset)) {
    return 0;
  }

  return Math.max(0, Math.floor(offset!));
}

/**
 * Load the set of Firebase UIDs that belong to owner or admin accounts.
 * These users are excluded from the community leaderboard.
 */
async function loadOwnerAccountIds(): Promise<Set<string>> {
  const collectionRef = getOptionalFirestoreCollection<{
    uid: string;
    role: string;
  }>(USERS_COLLECTION);

  if (!collectionRef) {
    return new Set();
  }

  const ownerAccountIds = new Set<string>();
  let lastDocument: {
    id: string;
  } | null = null;

  while (true) {
    let query = collectionRef.where('role', 'in', ['owner', 'admin']).select('uid').limit(1000);
    if (lastDocument) {
      query = query.startAfter(lastDocument);
    }

    const snapshot = await query.get();
    if (snapshot.empty) {
      break;
    }

    for (const documentSnapshot of snapshot.docs) {
      ownerAccountIds.add(documentSnapshot.id);
    }

    if (snapshot.docs.length < 1000) {
      break;
    }

    lastDocument = snapshot.docs[snapshot.docs.length - 1] ?? null;
  }

  return ownerAccountIds;
}

/**
 * When the same authenticated user has multiple profiles (e.g. different
 * devices, cache clears), the leaderboard can show them twice — once per
 * profileId. This function merges gamification states that share the same
 * `accountId`, keeping the profile with the highest total points and summing
 * any metrics the secondary profile accumulated.
 */
function deduplicateByAccount(
  gamificationStates: StorefrontGamificationStateApiDocument[],
  profileById: Map<string, AppProfileApiDocument>,
) {
  const accountToPrimary = new Map<
    string,
    {
      primary: StorefrontGamificationStateApiDocument;
      merged: StorefrontGamificationStateApiDocument[];
    }
  >();

  const deduplicatedStates: StorefrontGamificationStateApiDocument[] = [];

  for (const state of gamificationStates) {
    const profile = profileById.get(state.profileId);
    const accountId = profile?.accountId ?? null;

    if (!accountId) {
      deduplicatedStates.push(state);
      continue;
    }

    const existing = accountToPrimary.get(accountId);
    if (!existing) {
      accountToPrimary.set(accountId, { primary: state, merged: [state] });
      continue;
    }

    existing.merged.push(state);
    if (state.totalPoints > existing.primary.totalPoints) {
      existing.primary = state;
    }
  }

  for (const { primary, merged } of accountToPrimary.values()) {
    if (merged.length === 1) {
      deduplicatedStates.push(primary);
      continue;
    }

    let totalPoints = 0;
    let totalReviews = 0;
    let totalPhotos = 0;
    let dispensariesVisited = 0;
    let totalRoutesStarted = 0;
    let badgeCount = 0;
    let highestLevel = 0;
    let earliestJoined = primary.joinedDate;

    for (const state of merged) {
      totalPoints += state.totalPoints;
      totalReviews += state.totalReviews;
      totalPhotos += state.totalPhotos;
      dispensariesVisited += state.dispensariesVisited;
      totalRoutesStarted += state.totalRoutesStarted;
      badgeCount = Math.max(badgeCount, state.badges.length);
      highestLevel = Math.max(highestLevel, state.level);
      if (state.joinedDate < earliestJoined) {
        earliestJoined = state.joinedDate;
      }
    }

    deduplicatedStates.push({
      ...primary,
      totalPoints,
      totalReviews,
      totalPhotos,
      dispensariesVisited,
      totalRoutesStarted,
      level: highestLevel,
      joinedDate: earliestJoined,
    });
  }

  return deduplicatedStates;
}

export async function getLeaderboard(
  limit?: number,
  offset?: number,
): Promise<GamificationLeaderboardApiResponse> {
  const sortedEntries = await loadSortedEntries();

  const normalizedLimit = normalizeLimit(limit);
  const normalizedOffset = normalizeOffset(offset);

  return {
    items: sortedEntries.slice(normalizedOffset, normalizedOffset + normalizedLimit),
    total: sortedEntries.length,
    limit: normalizedLimit,
    offset: normalizedOffset,
  };
}

export async function getLeaderboardRank(profileId: string) {
  const entries = await loadSortedEntries();
  const entry = entries.find((item) => item.profileId === profileId);

  return {
    profileId,
    rank: entry?.rank ?? 0,
    total: entries.length,
  };
}

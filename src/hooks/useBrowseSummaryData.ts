import { startTransition, useEffect, useMemo, useState } from 'react';
import { useStorefrontProfileController } from '../context/StorefrontController';
import { storefrontRepository } from '../repositories/storefrontRepository';
import { getWarmSharedSummaries } from '../repositories/storefrontRepositoryCache';
import { reportRuntimeError } from '../services/runtimeReportingService';
import {
  getCachedBrowseSummarySnapshot,
  loadBrowseSummarySnapshot,
  saveBrowseSummarySnapshot,
} from '../services/storefrontSummarySnapshotService';
import type { BrowseSortKey, BrowseSummaryResult, StorefrontListQuery } from '../types/storefront';
import { useStorefrontPromotionRevision } from './useStorefrontPromotionRevision';
import {
  shouldKeepCachedBrowseResults,
  shouldPersistBrowseSnapshot,
} from './storefrontSummarySnapshotGuards';
import { deriveAuthFetchKey } from './authFetchKey';

export function useBrowseSummaries(
  query: StorefrontListQuery,
  sortKey: BrowseSortKey,
  limit: number,
  offset: number,
  options?: { enabled?: boolean; refetchKey?: number },
) {
  const enabled = options?.enabled ?? true;
  const refetchKey = options?.refetchKey ?? 0;
  const { authSession } = useStorefrontProfileController();
  const authFetchKey = deriveAuthFetchKey(authSession);
  const promotionRevision = useStorefrontPromotionRevision();
  const resolvedQuery = useMemo<StorefrontListQuery>(
    () => ({
      areaId: query.areaId,
      searchQuery: query.searchQuery,
      origin: {
        latitude: query.origin.latitude,
        longitude: query.origin.longitude,
      },
      locationLabel: query.locationLabel,
      hotDealsOnly: query.hotDealsOnly,
      deliveriesOnly: query.deliveriesOnly,
    }),
    [
      query.areaId,
      query.deliveriesOnly,
      query.hotDealsOnly,
      query.locationLabel,
      query.origin.latitude,
      query.origin.longitude,
      query.searchQuery,
    ],
  );
  // Same 7-component identity shape as BrowseScreen's buildBrowseQueryIdentity.
  // Every payload this hook sets is stamped with the identity it was fetched
  // for, so the screen can tell "fetched for my current query" from "previous
  // query's result still held during the handoff window" and drop the latter
  // instead of re-applying ghost rows under the new filter.
  const resolvedQueryIdentity = useMemo(
    () =>
      [
        resolvedQuery.areaId ?? 'all',
        resolvedQuery.searchQuery,
        resolvedQuery.origin.latitude.toFixed(3),
        resolvedQuery.origin.longitude.toFixed(3),
        sortKey,
        resolvedQuery.hotDealsOnly ? '1' : '0',
        resolvedQuery.deliveriesOnly ? '1' : '0',
      ].join(':'),
    [
      resolvedQuery.areaId,
      resolvedQuery.deliveriesOnly,
      resolvedQuery.hotDealsOnly,
      resolvedQuery.origin.latitude,
      resolvedQuery.origin.longitude,
      resolvedQuery.searchQuery,
      sortKey,
    ],
  );
  const cachedPage =
    offset === 0 ? getCachedBrowseSummarySnapshot(resolvedQuery, sortKey, limit) : null;
  // If no cached page, try the cross-tab shared pool for instant UI.
  // Skip it when deliveriesOnly is active and there's no delivery-specific
  // snapshot — the warm pool was primed from an unfiltered browse fetch, so
  // serving it would flash ~8 non-delivering shops before the live filtered
  // response arrives (~200ms later).
  const skipWarmPool = Boolean(resolvedQuery.deliveriesOnly) && !cachedPage;
  const warmPage = useMemo<BrowseSummaryResult | null>(() => {
    if (cachedPage || offset !== 0 || skipWarmPool) {
      return null;
    }
    const warmItems = getWarmSharedSummaries(limit);
    if (!warmItems.length) {
      return null;
    }
    return { items: warmItems, total: warmItems.length, limit, offset: 0, hasMore: true };
  }, [cachedPage, limit, offset, skipWarmPool]);
  const initialPage = cachedPage ?? warmPage;
  const [data, setData] = useState<BrowseSummaryResult>(() =>
    enabled
      ? (initialPage ?? {
          items: [],
          total: 0,
          limit,
          offset,
          hasMore: false,
        })
      : {
          items: [],
          total: 0,
          limit,
          offset,
          hasMore: false,
        },
  );
  const [isLoading, setIsLoading] = useState(() => enabled && !Boolean(initialPage?.items?.length));
  const [error, setError] = useState<string | null>(null);
  // Which query identity the current `data` was fetched for. Seeded with the
  // mount-time identity so a warm-pool initial page is immediately matchable.
  const [fetchedIdentity, setFetchedIdentity] = useState(resolvedQueryIdentity);
  const emptyPage = useMemo(
    () =>
      ({
        items: [],
        total: 0,
        limit,
        offset,
        hasMore: false,
      }) satisfies BrowseSummaryResult,
    [limit, offset],
  );

  useEffect(() => {
    if (!enabled) {
      startTransition(() => {
        setData(emptyPage);
        setFetchedIdentity(resolvedQueryIdentity);
      });
      setError(null);
      setIsLoading(false);
      return;
    }

    let alive = true;
    const cached =
      offset === 0 ? getCachedBrowseSummarySnapshot(resolvedQuery, sortKey, limit) : null;
    // Use warm shared pool as fallback before going to AsyncStorage / API.
    // Same guard as the initial-state path above: skip when deliveriesOnly is
    // active without a matching snapshot, otherwise unfiltered items flash.
    const allowWarmFallback = !resolvedQuery.deliveriesOnly || Boolean(cached);
    const warmFallback =
      !cached && offset === 0 && allowWarmFallback ? getWarmSharedSummaries(limit) : [];
    const initialData: BrowseSummaryResult | null = cached
      ? cached
      : warmFallback.length
        ? { items: warmFallback, total: warmFallback.length, limit, offset: 0, hasMore: true }
        : null;
    startTransition(() => {
      // Copy so `data.items` is always a fresh reference: the repo cache and
      // the in-memory snapshot map hand back reference-equal objects, and a
      // same-reference setData makes the screen's items-sync deps compare
      // equal — the resolved page would never be applied.
      setData(initialData ? { ...initialData, items: [...initialData.items] } : emptyPage);
      setFetchedIdentity(resolvedQueryIdentity);
    });
    setError(null);
    setIsLoading(true);

    void (async () => {
      try {
        if (offset === 0 && !cached?.items?.length && !warmFallback.length) {
          try {
            const snapshot = await loadBrowseSummarySnapshot(resolvedQuery, sortKey, limit);
            if (alive && snapshot?.items?.length) {
              startTransition(() => {
                setData({ ...snapshot, items: [...snapshot.items] });
                setFetchedIdentity(resolvedQueryIdentity);
              });
            }
          } catch (snapshotError) {
            reportRuntimeError(snapshotError, {
              source: 'browse-summary-snapshot-load',
            });
          }
        }

        const liveData = await storefrontRepository.getBrowseSummaries(
          resolvedQuery,
          sortKey,
          limit,
          offset,
        );
        if (!alive) {
          return;
        }

        const keepCachedResults =
          offset === 0 && shouldKeepCachedBrowseResults(resolvedQuery, cached, liveData);
        if (!keepCachedResults) {
          startTransition(() => {
            setData({ ...liveData, items: [...liveData.items] });
            setFetchedIdentity(resolvedQueryIdentity);
          });
        }
        setError(null);

        if (offset === 0 && shouldPersistBrowseSnapshot(resolvedQuery, liveData)) {
          void saveBrowseSummarySnapshot(resolvedQuery, sortKey, limit, liveData);
        }
      } catch (nextError) {
        reportRuntimeError(nextError, {
          source: 'browse-summary-fetch',
        });

        if (!alive) {
          return;
        }

        setError(
          nextError instanceof Error ? nextError.message : 'Unable to load storefronts right now.',
        );
      } finally {
        if (alive) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      alive = false;
    };
  }, [
    authFetchKey,
    emptyPage,
    enabled,
    limit,
    offset,
    promotionRevision,
    refetchKey,
    resolvedQuery,
    resolvedQueryIdentity,
    sortKey,
  ]);

  return { data, error, isLoading, fetchedIdentity };
}

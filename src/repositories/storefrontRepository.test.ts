import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StorefrontDetails, StorefrontSummary } from '../types/storefront';

const sourceMocks = vi.hoisted(() => ({
  getSummaryPage: vi.fn(),
  getAllSummaries: vi.fn(),
  getSummariesByIds: vi.fn(),
  getDetailsById: vi.fn(),
}));

const storefrontPromotionOverrideMocks = vi.hoisted(() => ({
  applyStorefrontPromotionOverrides: vi.fn(async (items: unknown) => items),
}));

vi.mock('../sources', () => ({
  storefrontSource: {
    getAllSummaries: sourceMocks.getAllSummaries,
    getSummariesByIds: sourceMocks.getSummariesByIds,
    getSummaryPage: sourceMocks.getSummaryPage,
    getSummaries: vi.fn(),
    getDetailsById: sourceMocks.getDetailsById,
  },
}));

vi.mock('../config/storefrontSourceConfig', () => ({
  storefrontSourceMode: 'mock',
}));

vi.mock('../services/storefrontCommunityLocalService', () => ({
  mergeLocalStorefrontCommunityIntoDetail: (detail: unknown) => detail,
}));

vi.mock('../services/storefrontMemberDealAccessService', () => ({
  getStorefrontMemberAccessCacheKey: vi.fn(() => 'signed-out'),
}));

vi.mock('../services/storefrontPromotionOverrideService', () => ({
  applyStorefrontPromotionOverrides:
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides,
}));

import { clearStorefrontRepositoryCache, storefrontRepository } from './storefrontRepository';

function createSummary(id: string, distanceMiles: number): StorefrontSummary {
  return {
    id,
    licenseId: `license-${id}`,
    marketId: 'nyc',
    displayName: `Store ${id}`,
    legalName: `Store ${id} LLC`,
    addressLine1: `${id} Main St`,
    city: 'New York',
    state: 'NY',
    zip: '10001',
    coordinates: {
      latitude: 40.7128 + distanceMiles / 1000,
      longitude: -74.006,
    },
    distanceMiles,
    travelMinutes: Math.max(3, Math.round(distanceMiles * 2)),
    rating: 4.5,
    reviewCount: 10,
    openNow: true,
    isVerified: true,
    mapPreviewLabel: `${distanceMiles.toFixed(1)} mi route preview`,
    promotionText: null,
    promotionBadges: [],
    promotionExpiresAt: null,
    thumbnailUrl: null,
  };
}

function createDetail(storefrontId: string): StorefrontDetails {
  return {
    storefrontId,
    phone: '555-0100',
    website: 'https://example.com',
    hours: ['Mon-Fri 9am-9pm'],
    openNow: true,
    hasOwnerClaim: false,
    appReviewCount: 1,
    appReviews: [
      {
        id: 'review-1',
        authorName: 'CanopyTrove user',
        authorProfileId: 'profile-1',
        rating: 5,
        relativeTime: 'Just now',
        text: 'Solid selection.',
        tags: [],
        helpfulCount: 0,
      },
    ],
    photoUrls: [],
    amenities: [],
    editorialSummary: null,
    routeMode: 'verified',
  };
}

describe('storefrontRepository.getNearbySummaries', () => {
  beforeEach(() => {
    clearStorefrontRepositoryCache();
    sourceMocks.getSummaryPage.mockReset();
    sourceMocks.getAllSummaries.mockReset();
    sourceMocks.getSummariesByIds.mockReset();
    sourceMocks.getDetailsById.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockImplementation(
      async (items: unknown) => items,
    );
  });

  it('returns the radius-bounded first page when it already has three results', async () => {
    const nearbyItems = [createSummary('a', 0.8), createSummary('b', 1.2), createSummary('c', 1.9)];
    sourceMocks.getSummaryPage.mockResolvedValueOnce({
      items: nearbyItems,
      total: 3,
      limit: 3,
      offset: 0,
    });

    const result = await storefrontRepository.getNearbySummaries({
      areaId: 'nyc',
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      locationLabel: 'New York, NY',
    });

    expect(result).toEqual(nearbyItems);
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledTimes(1);
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledWith({
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      radiusMiles: 35,
      sortKey: 'distance',
      limit: 3,
      offset: 0,
      prioritySurface: 'nearby',
    });
  });

  it('retries the nearby radius page when the first request underfills', async () => {
    const localItems = [createSummary('a', 0.8), createSummary('b', 1.2)];
    const retriedItems = [
      createSummary('a', 0.8),
      createSummary('b', 1.2),
      createSummary('c', 36.4),
    ];

    sourceMocks.getSummaryPage
      .mockResolvedValueOnce({
        items: localItems,
        total: 2,
        limit: 3,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: retriedItems,
        total: 3,
        limit: 3,
        offset: 0,
      });

    const result = await storefrontRepository.getNearbySummaries({
      areaId: 'nyc',
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      locationLabel: 'New York, NY',
    });

    expect(result).toEqual(retriedItems);
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledTimes(2);
    expect(sourceMocks.getSummaryPage).toHaveBeenNthCalledWith(1, {
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      radiusMiles: 35,
      sortKey: 'distance',
      limit: 3,
      offset: 0,
      prioritySurface: 'nearby',
    });
    expect(sourceMocks.getSummaryPage).toHaveBeenNthCalledWith(2, {
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      radiusMiles: 35,
      sortKey: 'distance',
      limit: 3,
      offset: 0,
      prioritySurface: 'nearby',
    });
  });
});

describe('storefrontRepository.getBrowseSummaries', () => {
  beforeEach(() => {
    clearStorefrontRepositoryCache();
    sourceMocks.getSummaryPage.mockReset();
    sourceMocks.getAllSummaries.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockImplementation(
      async (items: unknown) => items,
    );
  });

  it('pages statewide browse results without the nearby radius cap', async () => {
    const browseItems = [
      createSummary('a', 2.1),
      createSummary('b', 6.4),
      createSummary('c', 42.8),
      createSummary('d', 155.2),
    ];
    sourceMocks.getSummaryPage.mockResolvedValueOnce({
      items: browseItems,
      total: 12,
      limit: 4,
      offset: 0,
    });

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'all',
        searchQuery: '',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
      },
      'distance',
      4,
      0,
    );

    expect(result).toEqual({
      items: browseItems,
      total: 12,
      limit: 4,
      offset: 0,
      hasMore: true,
    });
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledWith({
      areaId: undefined,
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      sortKey: 'distance',
      limit: 4,
      offset: 0,
      prioritySurface: 'browse',
    });
  });

  it('falls back to unrestricted browse when a stale area id returns an empty page', async () => {
    const browseItems = [
      createSummary('a', 2.1),
      createSummary('b', 6.4),
      createSummary('c', 42.8),
    ];

    sourceMocks.getSummaryPage
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 4,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: browseItems,
        total: 12,
        limit: 4,
        offset: 0,
      });

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'upstate-all',
        searchQuery: '',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
      },
      'distance',
      4,
      0,
    );

    expect(result).toEqual({
      items: browseItems,
      total: 12,
      limit: 4,
      offset: 0,
      hasMore: true,
    });
    expect(sourceMocks.getSummaryPage).toHaveBeenNthCalledWith(1, {
      areaId: 'upstate-all',
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      sortKey: 'distance',
      limit: 4,
      offset: 0,
      prioritySurface: 'browse',
    });
    expect(sourceMocks.getSummaryPage).toHaveBeenNthCalledWith(2, {
      searchQuery: '',
      origin: { latitude: 40.7128, longitude: -74.006 },
      sortKey: 'distance',
      limit: 4,
      offset: 0,
      prioritySurface: 'browse',
    });
  });

  it('builds hot-deal browse pages from all known summaries', async () => {
    sourceMocks.getAllSummaries.mockResolvedValue([
      {
        ...createSummary('deal-1', 4.8),
        promotionText: '15% off pre-rolls',
      },
      {
        ...createSummary('deal-2', 8.2),
        promotionText: null,
      },
      {
        ...createSummary('deal-3', 12.5),
        promotionText: 'Free edible with purchase',
      },
    ]);
    // Backend flag filtering isn't available in this mock, so the fast-path
    // page comes back empty and the fetch-all fallback engages.
    sourceMocks.getSummaryPage.mockResolvedValue({ items: [], total: 0, limit: 4, offset: 0 });

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'all',
        searchQuery: '',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
        hotDealsOnly: true,
      },
      'distance',
      4,
      0,
    );

    // Fast path tried first (empty) → fell back to getAllSummaries.
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledTimes(1);
    expect(sourceMocks.getAllSummaries).toHaveBeenCalledTimes(1);
    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.id)).toEqual(['deal-1', 'deal-3']);
    expect(result.hasMore).toBe(false);
  });

  it('falls back to all known summaries when browse pages stay empty', async () => {
    const catalogItems = [createSummary('a', 2.1), createSummary('b', 6.4)];

    sourceMocks.getSummaryPage
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 4,
        offset: 0,
      })
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        limit: 4,
        offset: 0,
      });
    sourceMocks.getAllSummaries.mockResolvedValue(catalogItems);

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'upstate-all',
        searchQuery: '',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
      },
      'distance',
      4,
      0,
    );

    expect(sourceMocks.getSummaryPage).toHaveBeenCalledTimes(2);
    expect(sourceMocks.getAllSummaries).toHaveBeenCalledTimes(1);
    expect(result.total).toBe(2);
    expect(result.limit).toBe(4);
    expect(result.offset).toBe(0);
    expect(result.hasMore).toBe(false);
    expect(result.items.map((item) => item.id)).toEqual(['a', 'b']);
    expect(result.items.map((item) => item.distanceMiles)).toEqual([0.1, 0.4]);
    expect(result.items.map((item) => item.travelMinutes)).toEqual([2, 3]);
  });

  it('builds deliveries browse pages from all known summaries', async () => {
    sourceMocks.getAllSummaries.mockResolvedValue([
      {
        ...createSummary('drop-1', 4.8),
        supportsDelivery: true,
      },
      {
        ...createSummary('drop-2', 8.2),
        supportsDelivery: null,
      },
      {
        ...createSummary('drop-3', 12.5),
        supportsDelivery: false,
      },
      {
        ...createSummary('drop-4', 20.9),
        supportsDelivery: true,
      },
    ]);
    // Backend flag filtering isn't available in this mock, so the fast-path
    // page comes back empty and the fetch-all fallback engages.
    sourceMocks.getSummaryPage.mockResolvedValue({ items: [], total: 0, limit: 4, offset: 0 });

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'all',
        searchQuery: '',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
        deliveriesOnly: true,
      },
      'distance',
      4,
      0,
    );

    // Fast path tried first (empty) → fell back to getAllSummaries.
    expect(sourceMocks.getSummaryPage).toHaveBeenCalledTimes(1);
    expect(sourceMocks.getAllSummaries).toHaveBeenCalledTimes(1);
    expect(result.total).toBe(2);
    expect(result.items.map((item) => item.id)).toEqual(['drop-1', 'drop-4']);
    expect(result.hasMore).toBe(false);
  });

  it('combines the deliveries filter with a search query', async () => {
    sourceMocks.getAllSummaries.mockResolvedValue([
      {
        ...createSummary('brook-cake', 3.2),
        displayName: 'Brooklyn Cake Company',
        supportsDelivery: true,
      },
      {
        ...createSummary('brook-farmacy', 5.1),
        displayName: 'Farmacy',
        city: 'Brooklyn',
        supportsDelivery: true,
      },
      {
        ...createSummary('uptown-cake', 9.4),
        displayName: 'Uptown Cake Co',
        supportsDelivery: false,
      },
    ]);
    // Backend flag filtering isn't available in this mock → fast path empty,
    // fetch-all fallback engages.
    sourceMocks.getSummaryPage.mockResolvedValue({ items: [], total: 0, limit: 4, offset: 0 });

    const result = await storefrontRepository.getBrowseSummaries(
      {
        areaId: 'all',
        searchQuery: 'brooklyn cake',
        origin: { latitude: 40.7128, longitude: -74.006 },
        locationLabel: 'New York, NY',
        deliveriesOnly: true,
      },
      'distance',
      4,
      0,
    );

    expect(result.total).toBe(1);
    expect(result.items.map((item) => item.id)).toEqual(['brook-cake']);
  });
});

describe('storefrontRepository.getStorefrontDetails', () => {
  beforeEach(() => {
    clearStorefrontRepositoryCache();
    sourceMocks.getDetailsById.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockReset();
    storefrontPromotionOverrideMocks.applyStorefrontPromotionOverrides.mockImplementation(
      async (items: unknown) => items,
    );
  });

  it('reuses the in-memory detail cache for repeat loads', async () => {
    const detail = createDetail('store-1');
    sourceMocks.getDetailsById.mockResolvedValue(detail);

    const first = await storefrontRepository.getStorefrontDetails('store-1');
    const second = await storefrontRepository.getStorefrontDetails('store-1');

    expect(first).toEqual(detail);
    expect(second).toEqual(detail);
    expect(sourceMocks.getDetailsById).toHaveBeenCalledTimes(1);
  });

  it('returns null when the source has no storefront detail', async () => {
    sourceMocks.getDetailsById.mockResolvedValue(null);

    const result = await storefrontRepository.getStorefrontDetails('missing-store');

    expect(result).toBeNull();
    expect(sourceMocks.getDetailsById).toHaveBeenCalledWith('missing-store');
  });
});

import { useEffect, useMemo, useState } from 'react';
import { getWarmSharedSummaries } from '../repositories/storefrontRepositoryCache';
import type { StorefrontSummary } from '../types/storefront';

export type BrowseSuggestion = {
  id: string;
  label: string;
  /** Secondary line under the label — city context for stores. */
  detail: string | null;
};

const MAX_SUGGESTIONS = 6;
/** Debounce window between keystrokes and pool recomputation. */
const SUGGESTION_DEBOUNCE_MS = 180;
/** How often to re-read the warm pool so suggestions stay fresh after fetches. */
const POOL_REFRESH_INTERVAL_MS = 4_000;

function normalize(value: string) {
  return value.trim().toLowerCase();
}

export function buildBrowseSuggestionPool(summaries: StorefrontSummary[]): BrowseSuggestion[] {
  const seen = new Set<string>();
  const suggestions: BrowseSuggestion[] = [];

  const push = (key: string, label: string, detail: string | null) => {
    if (!label || seen.has(key)) return;
    seen.add(key);
    suggestions.push({ id: key, label, detail });
  };

  for (const summary of summaries) {
    const displayName = summary.displayName?.trim();
    if (displayName) {
      push(`store:${summary.id}`, displayName, summary.city?.trim() || null);
    }
    const city = summary.city?.trim();
    if (city) {
      push(`city:${city.toLowerCase()}`, city, 'City');
    }
  }

  return suggestions;
}

/**
 * Lightweight autocomplete for the Browse search field. Suggestions come from
 * the shared warm pool of summaries any screen has already fetched — no extra
 * network calls. Prefix matches rank above substring matches; store names and
 * cities both qualify.
 */
export function useBrowseSuggestions(
  searchQuery: string,
  enabled = true,
): BrowseSuggestion[] {
  const [poolVersion, setPoolVersion] = useState(0);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    const refresh = () => {
      if (cancelled) return;
      // Cheap: just a version bump. The pool contents are read during memo.
      setPoolVersion((current) => current + 1);
    };

    refresh();
    const timer = setInterval(refresh, POOL_REFRESH_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [enabled]);

  return useMemo(() => {
    void poolVersion; // re-read the warm pool whenever the version bumps
    const query = normalize(searchQuery);
    if (query.length < 2 || !enabled) return [];

    const all = buildBrowseSuggestionPool(getWarmSharedSummaries(100));
    if (!all.length) return [];

    const prefix: BrowseSuggestion[] = [];
    const substring: BrowseSuggestion[] = [];

    for (const suggestion of all) {
      const label = normalize(suggestion.label);
      if (label.startsWith(query)) {
        prefix.push(suggestion);
      } else if (label.includes(query) || (suggestion.detail && normalize(suggestion.detail).includes(query))) {
        substring.push(suggestion);
      }

      if (prefix.length + substring.length >= MAX_SUGGESTIONS * 2) break;
    }

    return [...prefix, ...substring].slice(0, MAX_SUGGESTIONS);
  }, [enabled, poolVersion, searchQuery]);
}

export { SUGGESTION_DEBOUNCE_MS };
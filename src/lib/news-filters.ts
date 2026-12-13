import type { NewsPublisherGroup, NewsTimeRange } from "@/lib/news-brief";
import type { LiveNewsCategory, SentimentType } from "@/types/market";

export type NewsFilterCategory = "ALL" | LiveNewsCategory;
export type NewsFilterSentiment = "ALL" | SentimentType;

export interface PersistedNewsFilters {
  category: NewsFilterCategory;
  sentiment: NewsFilterSentiment;
  timeRange: NewsTimeRange;
  publisherGroup: NewsPublisherGroup;
  onlyWatchlist: boolean;
  onlyBookmarked: boolean;
  onlyVideoView: boolean;
  onlyWithImagesInWire: boolean;
  searchQuery: string;
  tickerFilter: string | null;
}

export const DEFAULT_NEWS_FILTERS: PersistedNewsFilters = {
  category: "ALL",
  sentiment: "ALL",
  timeRange: "ALL",
  publisherGroup: "ALL",
  onlyWatchlist: false,
  onlyBookmarked: false,
  onlyVideoView: false,
  onlyWithImagesInWire: false,
  searchQuery: "",
  tickerFilter: null,
};

export const NEWS_FILTERS_STORAGE_KEY = "stocksense:news-filters:v1";

const VALID_CATEGORIES = new Set<NewsFilterCategory>([
  "ALL",
  "CORPORATE",
  "MONETARY_CURRENCY",
  "GLOBAL_MACRO",
  "DOMESTIC_POLITICS",
  "COMMODITIES",
]);

const VALID_SENTIMENTS = new Set<NewsFilterSentiment>(["ALL", "BULLISH", "BEARISH", "NEUTRAL"]);
const VALID_TIME_RANGES = new Set<NewsTimeRange>(["ALL", "TODAY"]);
const VALID_PUBLISHERS = new Set<NewsPublisherGroup>([
  "ALL",
  "CNBC",
  "ANTARA",
  "CNN",
  "KONTAN",
  "OTHER",
]);

export const NEWS_URL_PARAM_KEYS = [
  "ncat",
  "nsent",
  "ntime",
  "npub",
  "nwl",
  "nbm",
  "nvid",
  "nimg",
  "nticker",
  "nq",
] as const;

function sanitizeTickerFilter(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const clean = raw.trim().toUpperCase();
  return /^[A-Z]{4}$/.test(clean) ? clean : null;
}

export function sanitizeNewsFilters(raw: unknown): PersistedNewsFilters {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_NEWS_FILTERS };
  const rec = raw as Record<string, unknown>;

  const category = VALID_CATEGORIES.has(rec.category as NewsFilterCategory)
    ? (rec.category as NewsFilterCategory)
    : "ALL";
  const sentiment = VALID_SENTIMENTS.has(rec.sentiment as NewsFilterSentiment)
    ? (rec.sentiment as NewsFilterSentiment)
    : "ALL";
  const timeRange = VALID_TIME_RANGES.has(rec.timeRange as NewsTimeRange)
    ? (rec.timeRange as NewsTimeRange)
    : "ALL";
  const publisherGroup = VALID_PUBLISHERS.has(rec.publisherGroup as NewsPublisherGroup)
    ? (rec.publisherGroup as NewsPublisherGroup)
    : "ALL";

  const searchQuery =
    typeof rec.searchQuery === "string" ? rec.searchQuery.slice(0, 100) : "";

  return {
    category,
    sentiment,
    timeRange,
    publisherGroup,
    onlyWatchlist: Boolean(rec.onlyWatchlist),
    onlyBookmarked: Boolean(rec.onlyBookmarked),
    onlyVideoView: Boolean(rec.onlyVideoView),
    onlyWithImagesInWire: Boolean(rec.onlyWithImagesInWire),
    searchQuery,
    tickerFilter: sanitizeTickerFilter(rec.tickerFilter),
  };
}

export function parseNewsFiltersFromSearch(search: string): {
  hasUrlFilters: boolean;
  filters: PersistedNewsFilters;
} {
  const params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  const hasUrlFilters = NEWS_URL_PARAM_KEYS.some((key) => params.has(key));
  if (!hasUrlFilters) {
    return { hasUrlFilters: false, filters: { ...DEFAULT_NEWS_FILTERS } };
  }

  return {
    hasUrlFilters: true,
    filters: sanitizeNewsFilters({
      category: params.get("ncat") ?? "ALL",
      sentiment: params.get("nsent") ?? "ALL",
      timeRange: params.get("ntime") ?? "ALL",
      publisherGroup: params.get("npub") ?? "ALL",
      onlyWatchlist: params.get("nwl") === "1",
      onlyBookmarked: params.get("nbm") === "1",
      onlyVideoView: params.get("nvid") === "1",
      onlyWithImagesInWire: params.get("nimg") === "1",
      tickerFilter: params.get("nticker") ?? null,
      searchQuery: params.get("nq") ?? "",
    }),
  };
}

export function applyNewsFiltersToSearch(
  currentSearch: string,
  filters: PersistedNewsFilters
): string {
  const params = new URLSearchParams(
    currentSearch.startsWith("?") ? currentSearch.slice(1) : currentSearch
  );
  for (const key of NEWS_URL_PARAM_KEYS) {
    params.delete(key);
  }

  if (filters.category !== "ALL") params.set("ncat", filters.category);
  if (filters.sentiment !== "ALL") params.set("nsent", filters.sentiment);
  if (filters.timeRange !== "ALL") params.set("ntime", filters.timeRange);
  if (filters.publisherGroup !== "ALL") params.set("npub", filters.publisherGroup);
  if (filters.onlyWatchlist) params.set("nwl", "1");
  if (filters.onlyBookmarked) params.set("nbm", "1");
  if (filters.onlyVideoView) params.set("nvid", "1");
  if (filters.onlyWithImagesInWire) params.set("nimg", "1");
  if (filters.tickerFilter) params.set("nticker", filters.tickerFilter);
  const trimmedQuery = filters.searchQuery.trim();
  if (trimmedQuery) params.set("nq", trimmedQuery.slice(0, 100));

  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}

export function hasNonDefaultNewsFilters(filters: PersistedNewsFilters): boolean {
  return (
    filters.category !== "ALL" ||
    filters.sentiment !== "ALL" ||
    filters.timeRange !== "ALL" ||
    filters.publisherGroup !== "ALL" ||
    filters.onlyWatchlist ||
    filters.onlyBookmarked ||
    filters.onlyVideoView ||
    filters.onlyWithImagesInWire ||
    filters.tickerFilter !== null ||
    filters.searchQuery.trim().length > 0
  );
}

export function readInitialPersistedNewsFilters(): PersistedNewsFilters {
  if (typeof window === "undefined") {
    return { ...DEFAULT_NEWS_FILTERS };
  }

  const fromUrl = parseNewsFiltersFromSearch(window.location.search);
  if (fromUrl.hasUrlFilters) {
    return fromUrl.filters;
  }

  try {
    const raw = window.sessionStorage.getItem(NEWS_FILTERS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_NEWS_FILTERS };
    return sanitizeNewsFilters(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_NEWS_FILTERS };
  }
}

export function persistNewsFiltersToBrowser(filters: PersistedNewsFilters): void {
  if (typeof window === "undefined") return;
  const clean = sanitizeNewsFilters(filters);

  try {
    if (hasNonDefaultNewsFilters(clean)) {
      window.sessionStorage.setItem(NEWS_FILTERS_STORAGE_KEY, JSON.stringify(clean));
    } else {
      window.sessionStorage.removeItem(NEWS_FILTERS_STORAGE_KEY);
    }
  } catch {
    // Abaikan quota / privacy mode error pada sessionStorage
  }

  try {
    const nextSearch = applyNewsFiltersToSearch(window.location.search, clean);
    if (nextSearch !== window.location.search) {
      const nextUrl = `${window.location.pathname}${nextSearch}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  } catch {
    // Abaikan jika history API dibatasi oleh test harness
  }
}

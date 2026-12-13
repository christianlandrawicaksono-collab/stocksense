import { describe, expect, it } from "vitest";
import { buildWorkspacePath } from "@/lib/auth-ui";
import {
  DEFAULT_NEWS_FILTERS,
  applyNewsFiltersToSearch,
  parseNewsFiltersFromSearch,
  sanitizeNewsFilters,
} from "@/lib/news-filters";

describe("news-filters URL & sessionStorage serialization", () => {
  it("parses valid URL filter params while preserving defaults for invalid values", () => {
    const parsed = parseNewsFiltersFromSearch(
      "?mode=berita&ncat=COMMODITIES&nsent=BULLISH&ntime=TODAY&npub=KONTAN&nwl=1&nimg=1&nticker=antm&nq=nikel"
    );
    expect(parsed.hasUrlFilters).toBe(true);
    expect(parsed.filters).toEqual({
      category: "COMMODITIES",
      sentiment: "BULLISH",
      timeRange: "TODAY",
      publisherGroup: "KONTAN",
      onlyWatchlist: true,
      onlyBookmarked: false,
      onlyVideoView: false,
      onlyWithImagesInWire: true,
      tickerFilter: "ANTM",
      searchQuery: "nikel",
    });

    const sanitized = sanitizeNewsFilters({
      category: "UNKNOWN",
      sentiment: "INVALID",
      timeRange: "YEAR",
      publisherGroup: "RANDOM",
      tickerFilter: "123",
      searchQuery: "a".repeat(200),
    });
    expect(sanitized.category).toBe("ALL");
    expect(sanitized.sentiment).toBe("ALL");
    expect(sanitized.timeRange).toBe("ALL");
    expect(sanitized.publisherGroup).toBe("ALL");
    expect(sanitized.tickerFilter).toBeNull();
    expect(sanitized.searchQuery).toHaveLength(100);
  });

  it("applies and clears news params without touching unrelated mode/ticker params", () => {
    const updated = applyNewsFiltersToSearch("?mode=berita&foo=bar&ncat=CORPORATE", {
      ...DEFAULT_NEWS_FILTERS,
      category: "MONETARY_CURRENCY",
      tickerFilter: "BBCA",
      onlyBookmarked: true,
    });
    const params = new URLSearchParams(updated);
    expect(params.get("mode")).toBe("berita");
    expect(params.get("foo")).toBe("bar");
    expect(params.get("ncat")).toBe("MONETARY_CURRENCY");
    expect(params.get("nticker")).toBe("BBCA");
    expect(params.get("nbm")).toBe("1");

    const cleared = applyNewsFiltersToSearch(updated, DEFAULT_NEWS_FILTERS);
    expect(cleared).toBe("?mode=berita&foo=bar");
  });

  it("strips news filter query params when buildWorkspacePath switches away from berita", () => {
    const terminalUrl = buildWorkspacePath({
      pathname: "/",
      currentSearchParams: "?mode=berita&ncat=COMMODITIES&nticker=ANTM&nq=nikel",
      mode: "terminal",
      ticker: "BBCA",
    });
    expect(terminalUrl).toBe("/?mode=terminal&ticker=BBCA");
  });
});

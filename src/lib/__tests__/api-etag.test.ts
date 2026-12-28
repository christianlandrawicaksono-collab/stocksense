import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildWeakEtag, matchesIfNoneMatch, respondWithWeakEtag } from "../http-etag";
import { enforceApiRateLimit, resetMemoryRateLimitsForTest } from "../rate-limit";

vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return {
    ...actual,
    connection: vi.fn(async () => undefined),
  };
});

import { GET as getMacro } from "@/app/api/macro/route";
import { GET as getNews } from "@/app/api/news/route";
import { GET as getGlobalNews } from "@/app/api/news/global/route";
import { GET as getGlobalMarkets } from "@/app/api/global-markets/route";
import { GET as getScreener } from "@/app/api/screener/route";
import { GET as getQuotes } from "@/app/api/quotes/route";
import { GET as getHistory } from "@/app/api/history/[ticker]/route";
import { GET as getStockProfile } from "@/app/api/stocks/[ticker]/route";
import { GET as getStockSearch } from "@/app/api/stocks/search/route";
import { GET as getNewsVideos } from "@/app/api/news/videos/route";
import { GET as getCatalysts } from "@/app/api/catalysts/route";

describe("http-etag & unified market API Weak ETag 304 contracts", () => {
  beforeEach(() => {
    resetMemoryRateLimitsForTest();
  });

  afterEach(() => {
    resetMemoryRateLimitsForTest();
  });

  it("generates stable Weak ETags and matches comma-separated/weak If-None-Match headers", () => {
    const tagA = buildWeakEtag("macro", { a: 1, b: [2, 3] });
    const tagB = buildWeakEtag("macro", { a: 1, b: [2, 3] });
    const tagC = buildWeakEtag("macro", { a: 1, b: [2, 4] });

    expect(tagA).toMatch(/^W\/"macro:v1:[a-f0-9]{16}"$/);
    expect(tagA).toBe(tagB);
    expect(tagA).not.toBe(tagC);

    expect(matchesIfNoneMatch(tagA, tagA)).toBe(true);
    expect(matchesIfNoneMatch(`"other", ${tagA}`, tagA)).toBe(true);
    expect(matchesIfNoneMatch(tagA.replace(/^W\//, ""), tagA)).toBe(true);
    expect(matchesIfNoneMatch("*", tagA)).toBe(true);
    expect(matchesIfNoneMatch(tagC, tagA)).toBe(false);
    expect(matchesIfNoneMatch(null, tagA)).toBe(false);
  });

  it("returns Weak ETag + 304 Not Modified across all 11 market, news, video, and screener APIs", async () => {
    const prevProvider = process.env.MARKET_DATA_PROVIDER;
    process.env.MARKET_DATA_PROVIDER = "illustrative";

    try {
      const endpoints: Array<{
        url: string;
        handler: (req: NextRequest) => Promise<Response>;
        domainPrefix: string;
      }> = [
        { url: "http://localhost/api/macro", handler: getMacro, domainPrefix: 'W/"macro:v1:' },
        {
          url: "http://localhost/api/news?watchlist=BBCA,BMRI",
          handler: getNews,
          domainPrefix: 'W/"news:v1:',
        },
        {
          url: "http://localhost/api/news/global",
          handler: getGlobalNews,
          domainPrefix: 'W/"global-news:v1:',
        },
        {
          url: "http://localhost/api/global-markets",
          handler: getGlobalMarkets,
          domainPrefix: 'W/"global-markets:v1:',
        },
        {
          url: "http://localhost/api/screener?universe=idx30",
          handler: getScreener,
          domainPrefix: 'W/"screener:v1:',
        },
        {
          url: "http://localhost/api/quotes?tickers=BBCA,BMRI",
          handler: getQuotes,
          domainPrefix: 'W/"quotes:v1:',
        },
        {
          url: "http://localhost/api/history/BBCA?range=1Th",
          handler: (req) => getHistory(req, { params: Promise.resolve({ ticker: "BBCA" }) }),
          domainPrefix: 'W/"history:v1:',
        },
        {
          url: "http://localhost/api/stocks/BBCA",
          handler: (req) => getStockProfile(req, { params: Promise.resolve({ ticker: "BBCA" }) }),
          domainPrefix: 'W/"stock-profile:v1:',
        },
        {
          url: "http://localhost/api/stocks/search?q=BBCA",
          handler: getStockSearch,
          domainPrefix: 'W/"stock-search:v1:',
        },
        {
          url: "http://localhost/api/news/videos",
          handler: getNewsVideos,
          domainPrefix: 'W/"news-videos:v1:',
        },
        {
          url: "http://localhost/api/catalysts?ticker=BBCA",
          handler: getCatalysts,
          domainPrefix: 'W/"catalysts:v1:',
        },
      ];

      for (const ep of endpoints) {
        const res200 = await ep.handler(new NextRequest(ep.url));
        expect(res200.status).toBe(200);
        const etag = res200.headers.get("etag");
        expect(etag).toBeTruthy();
        expect(etag?.startsWith(ep.domainPrefix)).toBe(true);
        expect(res200.headers.get("cache-control")).toContain("max-age=30");

        const res304 = await ep.handler(
          new NextRequest(ep.url, {
            headers: { "If-None-Match": `"other", ${etag!}` },
          })
        );
        expect(res304.status).toBe(304);
        expect(res304.headers.get("etag")).toBe(etag);
        expect(await res304.text()).toBe("");
      }

      // Distinct tickers/universes produce distinct Weak ETags
      const idx30Res = await getScreener(
        new NextRequest("http://localhost/api/screener?universe=idx30")
      );
      const lq45Res = await getScreener(
        new NextRequest("http://localhost/api/screener?universe=lq45")
      );
      expect(idx30Res.headers.get("etag")).not.toBe(lq45Res.headers.get("etag"));

      const bbcaHist = await getHistory(new NextRequest("http://localhost/api/history/BBCA?range=1Th"), {
        params: Promise.resolve({ ticker: "BBCA" }),
      });
      const bmriHist = await getHistory(new NextRequest("http://localhost/api/history/BMRI?range=1Th"), {
        params: Promise.resolve({ ticker: "BMRI" }),
      });
      expect(bbcaHist.headers.get("etag")).not.toBe(bmriHist.headers.get("etag"));
    } finally {
      if (prevProvider === undefined) {
        delete process.env.MARKET_DATA_PROVIDER;
      } else {
        process.env.MARKET_DATA_PROVIDER = prevProvider;
      }
    }
  });

  it("returns standardized 429 response with Retry-After when enforceApiRateLimit is exceeded", async () => {
    const reqHeaders = new Headers({ "x-forwarded-for": "198.51.100.99" });
    const g1 = await enforceApiRateLimit({
      headers: reqHeaders,
      namespace: "test-public",
      limit: 2,
      windowSeconds: 60,
    });
    const g2 = await enforceApiRateLimit({
      headers: reqHeaders,
      namespace: "test-public",
      limit: 2,
      windowSeconds: 60,
    });
    const g3 = await enforceApiRateLimit({
      headers: reqHeaders,
      namespace: "test-public",
      limit: 2,
      windowSeconds: 60,
    });

    expect(g1).toBeNull();
    expect(g2).toBeNull();
    expect(g3).not.toBeNull();
    expect(g3?.status).toBe(429);
    expect(Number(g3?.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(g3?.headers.get("x-ratelimit-remaining")).toBe("0");
  });

  it("handles lowercase weak prefixes, whitespace lists, and direct respondWithWeakEtag 200/304", async () => {
    const tag = buildWeakEtag("macro", { v: 42 });
    const lowerWeak = `w/${tag.slice(2)}`;
    expect(matchesIfNoneMatch(lowerWeak, tag)).toBe(true);
    expect(matchesIfNoneMatch(`  "stale" ,  ${lowerWeak}  `, tag)).toBe(true);

    const freshReq = new Request("http://localhost/api/macro");
    const res200 = respondWithWeakEtag(freshReq, {
      domain: "macro",
      fingerprint: { v: 42 },
      payload: { ok: true },
      cacheControl: "private, max-age=10",
      status: 201,
    });
    expect(res200.status).toBe(201);
    expect(res200.headers.get("etag")).toBe(tag);
    expect(res200.headers.get("cache-control")).toBe("private, max-age=10");
    expect(await res200.json()).toEqual({ ok: true });

    const cachedReq = new Request("http://localhost/api/macro", {
      headers: { "if-none-match": ` "old" , ${lowerWeak} ` },
    });
    const res304 = respondWithWeakEtag(cachedReq, {
      domain: "macro",
      fingerprint: { v: 42 },
      payload: { ok: true },
    });
    expect(res304.status).toBe(304);
    expect(res304.headers.get("etag")).toBe(tag);
    expect(await res304.text()).toBe("");
  });
});

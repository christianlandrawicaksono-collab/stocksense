import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { buildWeakEtag, matchesIfNoneMatch } from "../http-etag";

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

describe("http-etag & 5 API route Weak ETag 304 contracts", () => {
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

  it("returns Weak ETag + 304 Not Modified on /api/macro, /api/news, /api/news/global, /api/global-markets, and /api/screener", async () => {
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
            headers: { "If-None-Match": etag! },
          })
        );
        expect(res304.status).toBe(304);
        expect(res304.headers.get("etag")).toBe(etag);
        expect(await res304.text()).toBe("");
      }

      // Different screener universe produces a distinct Weak ETag
      const idx30Res = await getScreener(
        new NextRequest("http://localhost/api/screener?universe=idx30")
      );
      const lq45Res = await getScreener(
        new NextRequest("http://localhost/api/screener?universe=lq45")
      );
      expect(idx30Res.headers.get("etag")).not.toBe(lq45Res.headers.get("etag"));
    } finally {
      if (prevProvider === undefined) {
        delete process.env.MARKET_DATA_PROVIDER;
      } else {
        process.env.MARKET_DATA_PROVIDER = prevProvider;
      }
    }
  });
});

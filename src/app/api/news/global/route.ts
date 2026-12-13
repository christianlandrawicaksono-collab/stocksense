import { NextRequest, NextResponse, connection } from "next/server";
import { buildFallbackGlobalNewsItems } from "@/lib/global-news";
import { getGlobalNewsServer } from "@/lib/global-news-server";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "global-news",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  try {
    if (providerEnv === "yahoo") {
      const result = await getGlobalNewsServer();
      return respondWithWeakEtag(request, {
        domain: "global-news",
        fingerprint: {
          provider: "yahoo",
          isFallback: result.isFallback,
          items: result.items.map((item) => [
            item.id,
            item.isFallback ? "fallback" : item.publishedAt,
            item.chapterId,
            item.sentiment,
          ]),
        },
        payload: {
          provider: "yahoo",
          isFallback: result.isFallback,
          items: result.items,
          timestamp: new Date().toISOString(),
        },
        cacheControl: result.isFallback
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
      });
    }

    const fallbackItems = buildFallbackGlobalNewsItems();
    return respondWithWeakEtag(request, {
      domain: "global-news",
      fingerprint: {
        provider: "illustrative",
        isFallback: true,
        items: fallbackItems.map((item) => [
          item.id,
          item.isFallback ? "fallback" : item.publishedAt,
          item.chapterId,
          item.sentiment,
        ]),
      },
      payload: {
        provider: "illustrative",
        isFallback: true,
        items: fallbackItems,
        timestamp: new Date().toISOString(),
      },
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load global news";
    console.error("[API /api/news/global] Error:", msg);
    return NextResponse.json(
      {
        provider: providerEnv === "yahoo" ? "yahoo" : "illustrative",
        isFallback: true,
        items: buildFallbackGlobalNewsItems(),
        error: msg,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}

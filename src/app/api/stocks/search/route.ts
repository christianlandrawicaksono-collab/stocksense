import { NextRequest, NextResponse, connection } from "next/server";
import { DEFAULT_ETAG_CACHE_CONTROL, respondWithWeakEtag } from "@/lib/http-etag";
import { searchIdxStocksServer } from "@/lib/market-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "stock-search",
    limit: 120,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const { searchParams } = new URL(request.url);
  const query = (searchParams.get("q") || "").trim().slice(0, 80);
  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  if (!query) {
    return respondWithWeakEtag(request, {
      domain: "stock-search",
      fingerprint: { provider: providerEnv, query: "", results: [] },
      payload: { provider: providerEnv, results: [] },
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  }

  try {
    const results = await searchIdxStocksServer(query, providerEnv);
    return respondWithWeakEtag(request, {
      domain: "stock-search",
      fingerprint: {
        provider: providerEnv,
        query: query.toLowerCase(),
        results: results.map((r) => [r.ticker, r.name, r.sector ?? null, r.isDefaultWatchlist]),
      },
      payload: {
        provider: providerEnv,
        results,
      },
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Search failed";
    return NextResponse.json(
      { provider: providerEnv, results: [], error: msg },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}

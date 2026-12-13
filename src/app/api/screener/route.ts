import { NextRequest, NextResponse, connection } from "next/server";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { getScreenerUniverseServer } from "@/lib/market-server";
import type { IdxUniverseId } from "@/lib/idx-universe";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "market-screener",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const { searchParams } = new URL(request.url);
    const rawUniverse = (searchParams.get("universe") || "idx30").trim().toLowerCase();
    const universe: IdxUniverseId = rawUniverse === "lq45" ? "lq45" : "idx30";
    const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";
    const provider = providerEnv === "yahoo" ? "yahoo" : "illustrative";

    const { rows, isFallback } = await getScreenerUniverseServer(universe, providerEnv);

    return respondWithWeakEtag(request, {
      domain: "screener",
      fingerprint: {
        provider,
        universe,
        isFallback,
        rows: rows.map((r) => [
          r.ticker,
          r.price,
          r.changePercent,
          r.peRatio,
          r.pbvRatio,
          r.roe,
          r.der,
          r.dividendYield,
          r.quantScore,
          r.isLive,
        ]),
      },
      payload: {
        provider,
        universe,
        isFallback,
        rows,
        timestamp: new Date().toISOString(),
      },
      cacheControl:
        provider === "yahoo" && isFallback
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load screener universe";
    console.error("[API /api/screener] Error:", msg);
    const fallback = await getScreenerUniverseServer("idx30", "illustrative");
    return NextResponse.json(
      {
        provider: "illustrative",
        universe: "idx30",
        isFallback: true,
        error: msg,
        rows: fallback.rows,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

import { NextRequest, NextResponse, connection } from "next/server";
import {
  buildFallbackGlobalMarkets,
  type GlobalMarketHubSnapshot,
} from "@/lib/global-markets";
import { getGlobalMarketsServer } from "@/lib/global-markets-server";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { enforceApiRateLimit } from "@/lib/rate-limit";

function buildGlobalMarketsFingerprint(
  provider: string,
  isFallback: boolean,
  hubs: readonly GlobalMarketHubSnapshot[]
) {
  return {
    provider,
    isFallback,
    hubs: hubs.map((h) => [
      h.id,
      h.session.isOpen,
      h.session.statusLabel,
      h.session.detailLabel,
      h.primaryIndex.value,
      h.primaryIndex.changePercent,
      Boolean(h.primaryIndex.isFallback),
      h.secondaryIndex?.value ?? null,
      h.secondaryIndex?.changePercent ?? null,
      h.stocks.map((s) => [s.symbol, s.price, s.changePercent, Boolean(s.isFallback)]),
    ]),
  };
}

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "global-markets",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  try {
    if (providerEnv === "yahoo") {
      const result = await getGlobalMarketsServer();
      return respondWithWeakEtag(request, {
        domain: "global-markets",
        fingerprint: buildGlobalMarketsFingerprint("yahoo", result.isFallback, result.hubs),
        payload: {
          provider: "yahoo",
          isFallback: result.isFallback,
          hubs: result.hubs,
          timestamp: new Date().toISOString(),
        },
        cacheControl: result.isFallback
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
      });
    }

    const fallbackHubs = buildFallbackGlobalMarkets();
    return respondWithWeakEtag(request, {
      domain: "global-markets",
      fingerprint: buildGlobalMarketsFingerprint("illustrative", true, fallbackHubs),
      payload: {
        provider: "illustrative",
        isFallback: true,
        hubs: fallbackHubs,
        timestamp: new Date().toISOString(),
      },
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const errorMsg =
      error instanceof Error ? error.message : "Failed to load global markets";
    console.error("[API /api/global-markets] Error:", errorMsg);

    return NextResponse.json(
      {
        provider: providerEnv === "yahoo" ? "yahoo" : "illustrative",
        isFallback: true,
        hubs: buildFallbackGlobalMarkets(),
        error: errorMsg,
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

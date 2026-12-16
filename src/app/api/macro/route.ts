import { NextRequest, NextResponse, connection } from "next/server";
import { getMacroTickersServer } from "@/lib/market-server";
import { LIVE_MARKET_TICKERS } from "@/data/macroData";
import { createEpistemicMeta } from "@/lib/epistemic";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { getIdxMarketStatus } from "@/lib/market-hours";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "market-macro",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";
  const marketStatus = getIdxMarketStatus();

  try {
    if (providerEnv === "yahoo") {
      const result = await getMacroTickersServer();
      const ts = new Date().toISOString();
      const hasTickers = result.tickers.length > 0 && !result.isFallback;
      const payload = {
        provider: "yahoo" as const,
        tickers: result.tickers,
        isFallback: result.isFallback,
        marketStatus,
        timestamp: ts,
        epistemic: createEpistemicMeta({
          tier: hasTickers ? "verified_live" : "not_observable",
          asOf: ts,
          sourceLabel: "Yahoo Finance Macro",
          unobservableReason: hasTickers
            ? undefined
            : "Feed indikator makro Yahoo Finance sedang tidak tersedia.",
        }),
      };

      return respondWithWeakEtag(request, {
        domain: "macro",
        fingerprint: {
          provider: "yahoo",
          isFallback: result.isFallback,
          marketOpen: marketStatus.isOpen,
          sessionText: marketStatus.sessionText,
          tickers: result.tickers.map((t) => [
            t.symbol,
            t.value,
            t.change,
            Boolean(t.isFallback),
            t.epistemic?.tier ?? null,
          ]),
        },
        payload,
        cacheControl: hasTickers
          ? DEFAULT_ETAG_CACHE_CONTROL
          : FALLBACK_ETAG_CACHE_CONTROL,
      });
    }

    const ts = new Date().toISOString();
    const payload = {
      provider: "illustrative" as const,
      tickers: LIVE_MARKET_TICKERS,
      isFallback: true,
      marketStatus,
      timestamp: ts,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf: ts,
        sourceLabel: "Data Acuan Makro StocksSense",
        methodNote: "Mode data ilustrasi (bukan kutipan live makro).",
      }),
    };

    return respondWithWeakEtag(request, {
      domain: "macro",
      fingerprint: {
        provider: "illustrative",
        isFallback: true,
        marketOpen: marketStatus.isOpen,
        sessionText: marketStatus.sessionText,
        tickers: LIVE_MARKET_TICKERS.map((t) => [
          t.symbol,
          t.value,
          t.change,
          Boolean(t.isFallback),
          t.epistemic?.tier ?? null,
        ]),
      },
      payload,
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to load macro tickers";
    console.error("[API /api/macro] Error:", errorMsg);

    if (providerEnv === "yahoo") {
      return NextResponse.json(
        {
          provider: "yahoo",
          tickers: [],
          isFallback: true,
          marketStatus,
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

    return NextResponse.json(
      {
        provider: "illustrative",
        tickers: LIVE_MARKET_TICKERS,
        isFallback: true,
        marketStatus,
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

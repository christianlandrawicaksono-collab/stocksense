import { NextRequest, NextResponse, connection } from "next/server";
import {
  SUPPORTED_TICKERS,
  ServerQuoteItem,
  getBatchQuotesServer,
  getIllustrativeQuote,
  isValidIdxTickerFormat,
} from "@/lib/market-server";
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
    namespace: "market-quotes",
    limit: 120,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const { searchParams } = new URL(request.url);
    const rawTickers = searchParams.get("tickers");
    const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

    let tickers: string[] = [];
    if (rawTickers) {
      tickers = Array.from(
        new Set(
          rawTickers
            .split(",")
            .map((t) => t.trim().toUpperCase())
            .filter((t) =>
              providerEnv === "yahoo"
                ? isValidIdxTickerFormat(t)
                : (SUPPORTED_TICKERS as readonly string[]).includes(t)
            )
        )
      ).slice(0, 50);
    }

    if (tickers.length === 0) {
      tickers = [...SUPPORTED_TICKERS];
    }

    const marketStatus = getIdxMarketStatus();

    let quotes: Record<string, ServerQuoteItem> = {};
    let activeProvider = "illustrative";

    if (providerEnv === "yahoo") {
      activeProvider = "yahoo";
      quotes = await getBatchQuotesServer(tickers);
    } else {
      for (const t of tickers) {
        const illus = getIllustrativeQuote(t);
        if (illus) quotes[t] = illus;
      }
    }

    const ts = new Date().toISOString();
    const hasLiveQuote = Object.values(quotes).some((q) => !q.isFallback);
    const epistemic = createEpistemicMeta({
      tier: activeProvider === "yahoo" && hasLiveQuote ? "verified_live" : "model_estimate",
      asOf: ts,
      sourceLabel: activeProvider === "yahoo" && hasLiveQuote ? "Yahoo Finance Quotes" : "Acuan Riset StocksSense",
      methodNote:
        activeProvider === "yahoo" && !hasLiveQuote
          ? "Fallback ke acuan ilustrasi karena kutipan live belum merespons."
          : undefined,
    });

    return respondWithWeakEtag(request, {
      domain: "quotes",
      fingerprint: {
        provider: activeProvider,
        marketOpen: marketStatus.isOpen,
        sessionText: marketStatus.sessionText,
        quotes: Object.keys(quotes)
          .sort()
          .map((key) => {
            const q = quotes[key];
            return [
              q.ticker,
              q.price,
              q.change,
              q.changePercent,
              q.previousClose,
              q.marketState,
              Boolean(q.isFallback),
              q.peRatio ?? null,
              q.pbvRatio ?? null,
              q.dividendYield ?? null,
              q.marketCapTrillion ?? null,
              q.roe ?? null,
              q.der ?? null,
              q.volume ?? null,
              q.avgVolume3M ?? null,
            ];
          }),
      },
      payload: {
        provider: activeProvider,
        marketStatus,
        quotes,
        timestamp: ts,
        epistemic,
      },
      cacheControl:
        activeProvider === "yahoo" && !hasLiveQuote
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Unknown error";
    console.error("[API /api/quotes] Error:", errorMsg);
    const fallbackQuotes: Record<string, ServerQuoteItem> = {};
    for (const t of SUPPORTED_TICKERS) {
      const illus = getIllustrativeQuote(t);
      if (illus) fallbackQuotes[t] = illus;
    }

    const ts = new Date().toISOString();
    return NextResponse.json(
      {
        provider: "illustrative",
        error: errorMsg,
        marketStatus: getIdxMarketStatus(),
        quotes: fallbackQuotes,
        timestamp: ts,
        epistemic: createEpistemicMeta({
          tier: "model_estimate",
          asOf: ts,
          sourceLabel: "Fallback Acuan StocksSense",
          methodNote: "Gagal mengambil kutipan live; menampilkan data acuan ilustrasi.",
        }),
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

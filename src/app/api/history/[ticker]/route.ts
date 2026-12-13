import { NextRequest, NextResponse, connection } from "next/server";
import {
  SUPPORTED_TICKERS,
  ServerHistoryPoint,
  getHistoryServer,
  getIllustrativeHistory,
  isSupportedBenchmarkTicker,
  isValidIdxTickerFormat,
} from "@/lib/market-server";
import { createEpistemicMeta } from "@/lib/epistemic";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { normalizeHistoryRange } from "@/lib/market-data";
import { getIdxMarketStatus } from "@/lib/market-hours";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ ticker: string }> }
) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "market-history",
    limit: 120,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const { ticker: rawTicker } = await params;
    const ticker = (rawTicker || "").toUpperCase();
    const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

    const isBenchmark = isSupportedBenchmarkTicker(ticker);
    const isCurated =
      (SUPPORTED_TICKERS as readonly string[]).includes(ticker) || ticker === "IHSG";
    const isAllowed =
      isCurated ||
      (providerEnv === "yahoo" && (isBenchmark || isValidIdxTickerFormat(ticker)));

    if (!isAllowed) {
      return NextResponse.json(
        { error: `Ticker ${ticker} tidak didukung pada mode ${providerEnv}` },
        { status: 400 }
      );
    }

    const { searchParams } = new URL(request.url);
    const range = normalizeHistoryRange(searchParams.get("range"), "Semua");
    const marketStatus = getIdxMarketStatus();

    let points: ServerHistoryPoint[] = [];
    let isFallback = false;
    let activeProvider = "illustrative";

    if (providerEnv === "yahoo") {
      activeProvider = "yahoo";
      const result = await getHistoryServer(ticker, range);
      points = result.points;
      isFallback = result.isFallback;
    } else {
      points = getIllustrativeHistory(ticker, range);
      isFallback = true;
    }

    const ts = new Date().toISOString();
    const epistemic =
      activeProvider === "yahoo"
        ? !isFallback && points.length > 0
          ? createEpistemicMeta({
              tier: "verified_live",
              asOf: ts,
              sourceLabel: "Yahoo Finance Historical",
            })
          : createEpistemicMeta({
              tier: "not_observable",
              asOf: ts,
              sourceLabel: "Yahoo Finance Historical",
              unobservableReason: `Deret histori ${ticker} tidak tersedia dari Yahoo Finance.`,
            })
        : createEpistemicMeta({
            tier: "model_estimate",
            asOf: ts,
            sourceLabel: "Histori Acuan StocksSense",
            methodNote: "Deret harga kuartalan mode ilustrasi",
          });

    return respondWithWeakEtag(request, {
      domain: "history",
      fingerprint: {
        provider: activeProvider,
        ticker,
        range,
        isFallback,
        marketOpen: marketStatus.isOpen,
        points: points.map((p) => [
          p.time,
          p.open,
          p.high,
          p.low,
          p.close,
          p.volume,
          p.dividend ?? 0,
        ]),
      },
      payload: {
        provider: activeProvider,
        ticker,
        range,
        points,
        isFallback,
        marketStatus,
        timestamp: ts,
        epistemic,
      },
      cacheControl:
        activeProvider === "yahoo" && (isFallback || points.length === 0)
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to load history";
    console.error("[API /api/history] Error:", errorMsg);
    const { ticker: rawTicker } = await params;
    const ticker = (rawTicker || "BBCA").toUpperCase();
    const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

    if (providerEnv === "yahoo") {
      return NextResponse.json(
        {
          provider: "yahoo",
          ticker,
          range: "Semua",
          points: [],
          isFallback: true,
          marketStatus: getIdxMarketStatus(),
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
        ticker,
        range: "Semua",
        points: getIllustrativeHistory(ticker, "Semua"),
        isFallback: true,
        marketStatus: getIdxMarketStatus(),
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

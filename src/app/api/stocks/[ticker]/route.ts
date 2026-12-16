import { NextRequest, NextResponse, connection } from "next/server";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { getStockProfileServer, isValidIdxTickerFormat } from "@/lib/market-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ ticker: string }> }
) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "stock-profile",
    limit: 120,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const { ticker: rawTicker } = await params;
  const ticker = (rawTicker || "").trim().toUpperCase();
  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  if (!isValidIdxTickerFormat(ticker)) {
    return NextResponse.json(
      { error: `Format kode emiten IDX tidak valid: ${ticker}` },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const profile = await getStockProfileServer(ticker, providerEnv);
    if (!profile) {
      return NextResponse.json(
        { error: `Profil emiten ${ticker} tidak ditemukan di penyedia data saat ini.` },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return respondWithWeakEtag(request, {
      domain: "stock-profile",
      fingerprint: {
        provider: providerEnv,
        ticker: profile.ticker,
        isLive: profile.isLive,
        currentPrice: profile.currentPrice,
        changePercent: profile.changePercent,
        peRatio: profile.peRatio ?? null,
        pbvRatio: profile.pbvRatio ?? null,
        eps: profile.eps ?? null,
        bvps: profile.bvps ?? null,
        dividendYield: profile.dividendYield ?? null,
        marketCapTrillion: profile.marketCapTrillion ?? null,
        roe: profile.roe ?? null,
        der: profile.der ?? null,
        payoutRatio: profile.payoutRatio ?? null,
        hasLiveRoe: Boolean(profile.hasLiveRoe),
        hasLiveDer: Boolean(profile.hasLiveDer),
        hasLivePayout: Boolean(profile.hasLivePayout),
        epistemicTier: profile.epistemic?.tier ?? null,
        operatingCashFlow: profile.operatingCashFlow ?? null,
        freeCashFlow: profile.freeCashFlow ?? null,
        netCash: profile.netCash ?? null,
        currentRatio: profile.currentRatio ?? null,
        evToEbitda: profile.evToEbitda ?? null,
        grossMarginPct: profile.grossMarginPct ?? null,
        fcfYieldPct: profile.fcfYieldPct ?? null,
        piotroskiScore: profile.piotroski?.score ?? null,
        piotroskiObservable: profile.piotroski?.observableCount ?? null,
        financialHistoryAnnual: profile.financialHistoryAnnual ?? null,
        financialHistoryQuarterly: profile.financialHistoryQuarterly ?? null,
        analystConsensus: profile.analystConsensus ?? null,
        calendarEvents: profile.calendarEvents ?? null,
      },
      payload: {
        provider: providerEnv,
        profile,
      },
      cacheControl:
        providerEnv === "yahoo" && !profile.isLive
          ? FALLBACK_ETAG_CACHE_CONTROL
          : DEFAULT_ETAG_CACHE_CONTROL,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load profile";
    return NextResponse.json(
      { error: msg },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

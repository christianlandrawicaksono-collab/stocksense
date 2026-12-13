import { NextRequest, NextResponse, connection } from "next/server";
import { getCatalystsLedgerServer } from "@/lib/catalyst-server";
import { matchesIfNoneMatch } from "@/lib/http-etag";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_NEWS_WATCHLIST_ENRICHMENT, sanitizeWatchlistTickers } from "@/lib/watchlist";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "market-catalysts",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";
  const rawTicker = request.nextUrl.searchParams.get("ticker")?.trim().toUpperCase() || "";
  const rawWatchlist = request.nextUrl.searchParams.get("watchlist") || "";

  if (rawTicker && !/^[A-Z]{4}$/.test(rawTicker)) {
    return NextResponse.json(
      { error: "Kode saham IDX harus terdiri dari 4 huruf kapital." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const watchlistTickers = rawWatchlist
      ? sanitizeWatchlistTickers(rawWatchlist.split(","), MAX_NEWS_WATCHLIST_ENRICHMENT)
      : [];

    const payload = await getCatalystsLedgerServer({
      providerEnv,
      watchlistTickers,
      focusTicker: rawTicker || undefined,
    });

    const headers = {
      ETag: payload.etag,
      "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
    };

    const ifNoneMatch = request.headers.get("if-none-match");
    if (matchesIfNoneMatch(ifNoneMatch, payload.etag)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return NextResponse.json(
      {
        provider: payload.provider,
        events: payload.events,
        isFallback: payload.isFallback,
        timestamp: payload.timestamp,
      },
      { headers }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load corporate catalysts";
    return NextResponse.json(
      {
        provider: providerEnv === "yahoo" ? "yahoo" : "illustrative",
        events: [],
        isFallback: true,
        error: msg,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}

/**
 * Server-side aggregator kalender aksi korporasi & katalis IDX.
 * Mengambil calendarEvents terverifikasi via fetchYahooProfileCached dan sinyal aksi korporasi
 * dari RSS berita pasar modal, lalu menormalkan dengan Weak ETag fingerprint.
 */

import { createHash } from "node:crypto";
import { IDX_LQ45_UNIVERSE, IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import { getJakartaDateKey } from "@/lib/format";
import { sanitizeWatchlistTickers } from "@/lib/watchlist";
import { fetchYahooProfileCached } from "@/lib/yahoo-cache";
import { getLiveMarketNewsWithWatchlistServer } from "@/lib/news-server";
import {
  buildYahooCalendarCatalysts,
  extractCatalystsFromNews,
  getIllustrativeCatalystFixtures,
  mergeAndSortCatalysts,
  type IdxCatalystEvent,
} from "@/lib/catalyst-ledger";
import type { MarketProvider } from "@/lib/market-data";

const CORE_CATALYST_TICKERS = IDX_LQ45_UNIVERSE.filter((u) => u.inIdx30)
  .slice(0, 12)
  .map((u) => u.ticker);

export interface CatalystsServerPayload {
  provider: MarketProvider;
  events: IdxCatalystEvent[];
  isFallback: boolean;
  timestamp: string;
  etag: string;
}

function buildCatalystEtag(provider: MarketProvider, events: readonly IdxCatalystEvent[]): string {
  const fingerprint = events
    .map((e) => `${e.id}|${e.dateIso}|${e.epistemic.tier}`)
    .join(";");
  const hash = createHash("sha1").update(`${provider}:${fingerprint}`).digest("hex").slice(0, 16);
  return `W/"catalysts:v1:${hash}"`;
}

export async function getCatalystsLedgerServer(params: {
  providerEnv: string;
  watchlistTickers?: readonly string[];
  focusTicker?: string;
}): Promise<CatalystsServerPayload> {
  const now = new Date();
  const asOfIso = now.toISOString();
  const todayWib = getJakartaDateKey(now);

  const sanitizedWatchlist = sanitizeWatchlistTickers(params.watchlistTickers ?? [], 10);
  const focus = params.focusTicker?.trim().toUpperCase();
  const targetTickers = Array.from(
    new Set([
      ...(focus && /^[A-Z]{4}$/.test(focus) ? [focus] : []),
      ...sanitizedWatchlist,
      ...CORE_CATALYST_TICKERS,
    ])
  ).slice(0, 14);

  if (params.providerEnv !== "yahoo") {
    const illustrativeEvents = mergeAndSortCatalysts(
      [getIllustrativeCatalystFixtures(todayWib)],
      focus ? { tickersFilter: [focus], limit: 24 } : { limit: 24 }
    );
    return {
      provider: "illustrative",
      events: illustrativeEvents,
      isFallback: true,
      timestamp: asOfIso,
      etag: buildCatalystEtag("illustrative", illustrativeEvents),
    };
  }

  const [profileResults, newsItemsResult] = await Promise.all([
    Promise.allSettled(
      targetTickers.map(async (ticker) => ({
        ticker,
        profile: await fetchYahooProfileCached(`${ticker}.JK`),
      }))
    ),
    getLiveMarketNewsWithWatchlistServer(targetTickers.slice(0, 6)).catch(() => []),
  ]);

  const yahooEvents: IdxCatalystEvent[] = [];
  for (const res of profileResults) {
    if (res.status !== "fulfilled") continue;
    const { ticker, profile } = res.value;
    const companyName = IDX_UNIVERSE_BY_TICKER.get(ticker)?.name || ticker;
    yahooEvents.push(
      ...buildYahooCalendarCatalysts(ticker, companyName, profile.calendarEvents, asOfIso)
    );
  }

  const newsEvents = extractCatalystsFromNews(newsItemsResult, asOfIso);
  const mergedLive = mergeAndSortCatalysts(
    [yahooEvents, newsEvents],
    focus ? { tickersFilter: [focus], limit: 30 } : { limit: 30 }
  );

  if (mergedLive.length === 0) {
    const fallbackEvents = mergeAndSortCatalysts(
      [getIllustrativeCatalystFixtures(todayWib)],
      focus ? { tickersFilter: [focus], limit: 20 } : { limit: 20 }
    );
    return {
      provider: "yahoo",
      events: fallbackEvents,
      isFallback: true,
      timestamp: asOfIso,
      etag: buildCatalystEtag("yahoo", fallbackEvents),
    };
  }

  return {
    provider: "yahoo",
    events: mergedLive,
    isFallback: yahooEvents.length === 0,
    timestamp: asOfIso,
    etag: buildCatalystEtag("yahoo", mergedLive),
  };
}

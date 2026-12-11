/**
 * Morning IDX Market Brief Digest & Watchlist Catalyst Grouping.
 * Menghasilkan ringkasan edisi sesi bursa WIB (pra-pembukaan / sesi I-II / pasca-tutup),
 * sorotan makro overnight, serta pengelompokan katalis aksi korporasi + berita per saham Watchlist.
 */

import { STOCKS_DATA } from "@/data/stocksData";
import {
  extractCatalystsFromNews,
  mergeAndSortCatalysts,
  type IdxCatalystEvent,
} from "@/lib/catalyst-ledger";
import { formatPersen, formatRupiah, getJakartaDateKey } from "@/lib/format";
import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import { getIdxMarketStatus, type MarketStatus } from "@/lib/market-hours";
import {
  buildLiveMarketBrief,
  countTodayNewsItems,
  filterNewsByTicker,
  isNewsFromToday,
} from "@/lib/news-brief";
import {
  evaluateTargetBuyStatus,
  sanitizeWatchlistTickers,
  type TargetBuyStatusKind,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export type MorningOvernightTone = "RISK_ON" | "RISK_OFF" | "MIXED";

export interface MorningMacroHighlight {
  symbol: string;
  label: string;
  value: string;
  change: number;
  isPositive: boolean;
}

export interface MorningWatchlistMover {
  ticker: string;
  price: number;
  changePercent: number;
  targetStatus: TargetBuyStatusKind;
  catalystCount: number;
  newsCount: number;
}

export interface MorningIdxDigest {
  editionLabel: string;
  dateWibLabel: string;
  timeWibLabel: string;
  sessionText: string;
  isMarketOpen: boolean;
  overnightTone: MorningOvernightTone;
  overnightToneLabel: string;
  macroHighlights: MorningMacroHighlight[];
  todayNewsCount: number;
  totalNewsCount: number;
  themeBullets: string[];
  watchlistMovers: MorningWatchlistMover[];
  nearestCatalyst: IdxCatalystEvent | null;
  copyText: string;
}

export interface WatchlistCatalystGroup {
  ticker: string;
  companyName: string;
  sector: string;
  isInWatchlist: boolean;
  price: number;
  changePercent: number;
  targetBuyPrice?: number;
  targetStatus: TargetBuyStatusKind;
  targetDiffPercent: number;
  catalysts: IdxCatalystEvent[];
  newsItems: LiveMarketNewsItem[];
  totalNewsCount: number;
  todayNewsCount: number;
}

export interface WatchlistCatalystDigestSummary {
  scope: "watchlist" | "preview";
  groups: WatchlistCatalystGroup[];
  totalTickersWithSignals: number;
  totalUpcomingCatalysts: number;
  totalMatchedNews: number;
  nearestCatalyst: IdxCatalystEvent | null;
}

const CURATED_BY_TICKER = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));
const DEFAULT_PREVIEW_TICKERS = ["BBCA", "BBRI", "BMRI", "ADRO", "TLKM", "ASII"] as const;

const MACRO_DRIVER_ORDER: readonly { symbol: string; label: string }[] = [
  { symbol: "IHSG", label: "IHSG" },
  { symbol: "USD/IDR", label: "USD/IDR" },
  { symbol: "S&P 500", label: "S&P 500" },
  { symbol: "BRENT", label: "Brent" },
  { symbol: "COAL", label: "Coal" },
  { symbol: "GOLD", label: "Gold" },
];

function resolveEditionLabel(status: MarketStatus): string {
  const session = status.sessionText.toLowerCase();
  if (session.includes("akhir pekan") || session.includes("libur bursa")) {
    return "Edisi Akhir Pekan & Persiapan Bursa";
  }
  if (session.includes("pra-pembukaan")) {
    return "Morning Brief Pra-Bursa (WIB)";
  }
  if (session.includes("sesi i ")) {
    return "Update Pagi Sesi I (WIB)";
  }
  if (session.includes("istirahat")) {
    return "Ringkasan Jeda Siang (WIB)";
  }
  if (session.includes("sesi ii")) {
    return "Update Sesi II (WIB)";
  }
  return "Ringkasan Pasca-Penutupan (WIB)";
}

function resolveQuoteSnapshot(
  ticker: string,
  quotes: Record<string, MarketQuote>,
  provider: MarketProvider
): {
  companyName: string;
  sector: string;
  price: number;
  changePercent: number;
} {
  const curated = CURATED_BY_TICKER.get(ticker);
  const universe = IDX_UNIVERSE_BY_TICKER.get(ticker);
  const q = quotes[ticker];
  const hasLiveOrFallbackQuote = Boolean(q && q.price > 0 && (provider === "yahoo" || q.isFallback));

  const price = hasLiveOrFallbackQuote
    ? q!.price
    : provider !== "yahoo"
    ? curated?.currentPrice ?? 0
    : 0;
  const changePercent = hasLiveOrFallbackQuote
    ? q!.changePercent
    : provider !== "yahoo"
    ? curated?.change1D ?? 0
    : 0;

  return {
    companyName: curated?.name || universe?.name || q?.name || ticker,
    sector: curated?.sector || universe?.sector || q?.sector || "Saham BEI",
    price,
    changePercent,
  };
}

/**
 * Mengelompokkan katalis aksi korporasi (Yahoo Calendar + ekstraksi RSS) dan berita per saham Watchlist.
 * Jika watchlist kosong, menyusun preview deterministik dari emiten unggulan yang memiliki katalis/berita.
 */
export function buildWatchlistCatalystGroups(params: {
  customWatchlist: readonly string[];
  quotes?: Record<string, MarketQuote>;
  provider?: MarketProvider;
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  liveNewsItems?: readonly LiveMarketNewsItem[];
  catalystEvents?: readonly IdxCatalystEvent[];
  todayWibKey?: string;
}): WatchlistCatalystDigestSummary {
  const quotes = params.quotes ?? {};
  const provider = params.provider ?? "illustrative";
  const watchlistNotes = params.watchlistNotes ?? {};
  const liveNewsItems = params.liveNewsItems ?? [];
  const baseCatalysts = params.catalystEvents ?? [];
  const todayWibKey = params.todayWibKey ?? getJakartaDateKey(new Date());

  const cleanWatchlist = sanitizeWatchlistTickers(params.customWatchlist, 15);
  const scope: "watchlist" | "preview" = cleanWatchlist.length > 0 ? "watchlist" : "preview";

  const newsDerivedCatalysts = extractCatalystsFromNews(liveNewsItems);
  const allCatalysts = mergeAndSortCatalysts([baseCatalysts, newsDerivedCatalysts], {
    limit: 60,
  });

  const targetTickers: string[] =
    scope === "watchlist"
      ? cleanWatchlist
      : Array.from(
          new Set([
            ...allCatalysts.map((c) => c.ticker),
            ...DEFAULT_PREVIEW_TICKERS,
          ])
        ).slice(0, 6);

  const watchSet = new Set(cleanWatchlist);
  const groups: WatchlistCatalystGroup[] = [];

  for (const ticker of targetTickers) {
    const snap = resolveQuoteSnapshot(ticker, quotes, provider);
    const meta = watchlistNotes[ticker];
    const targetEval = evaluateTargetBuyStatus(snap.price, meta?.targetBuyPrice);
    const tickerCatalysts = allCatalysts.filter((ev) => ev.ticker === ticker);
    const matchedNews = filterNewsByTicker([...liveNewsItems], ticker, snap.companyName);
    const todayCount = countTodayNewsItems(matchedNews, todayWibKey);

    if (
      scope === "preview" &&
      tickerCatalysts.length === 0 &&
      matchedNews.length === 0 &&
      groups.length >= 4
    ) {
      continue;
    }

    groups.push({
      ticker,
      companyName: snap.companyName,
      sector: snap.sector,
      isInWatchlist: watchSet.has(ticker),
      price: snap.price,
      changePercent: snap.changePercent,
      targetBuyPrice: meta?.targetBuyPrice,
      targetStatus: targetEval.status,
      targetDiffPercent: targetEval.diffPercent,
      catalysts: tickerCatalysts.slice(0, 4),
      newsItems: matchedNews.slice(0, 3),
      totalNewsCount: matchedNews.length,
      todayNewsCount: todayCount,
    });
  }

  groups.sort((a, b) => {
    const aBuyHit = a.targetStatus === "hit" ? 3 : a.targetStatus === "near" ? 2 : 0;
    const bBuyHit = b.targetStatus === "hit" ? 3 : b.targetStatus === "near" ? 2 : 0;
    if (aBuyHit !== bBuyHit) return bBuyHit - aBuyHit;

    const aActivity = a.catalysts.length * 3 + a.todayNewsCount * 2 + a.totalNewsCount;
    const bActivity = b.catalysts.length * 3 + b.todayNewsCount * 2 + b.totalNewsCount;
    if (aActivity !== bActivity) return bActivity - aActivity;

    return Math.abs(b.changePercent) - Math.abs(a.changePercent);
  });

  const scopedGroups = scope === "preview" ? groups.slice(0, 4) : groups;
  const upcomingCatalysts = mergeAndSortCatalysts(
    [scopedGroups.flatMap((g) => g.catalysts)],
    { limit: 12 }
  );

  const uniqueNewsIds = new Set<string>();
  for (const g of scopedGroups) {
    for (const item of g.newsItems) uniqueNewsIds.add(item.id);
  }

  return {
    scope,
    groups: scopedGroups,
    totalTickersWithSignals: scopedGroups.filter(
      (g) => g.catalysts.length > 0 || g.totalNewsCount > 0 || g.targetStatus !== "none"
    ).length,
    totalUpcomingCatalysts: upcomingCatalysts.length,
    totalMatchedNews: uniqueNewsIds.size,
    nearestCatalyst: upcomingCatalysts[0] ?? null,
  };
}

/**
 * Menyusun Morning IDX Market Brief digest deterministik berbasis waktu WIB,
 * indikator makro global, sentimen berita, serta katalis dan penggerak Watchlist.
 */
export function buildMorningIdxDigest(params: {
  liveNewsItems: readonly LiveMarketNewsItem[];
  macroTickers?: readonly MarketTickerItem[];
  customWatchlist?: readonly string[];
  quotes?: Record<string, MarketQuote>;
  provider?: MarketProvider;
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  catalystEvents?: readonly IdxCatalystEvent[];
  now?: Date;
}): MorningIdxDigest {
  const now = params.now ?? new Date();
  const status = getIdxMarketStatus(now);
  const todayWibKey = getJakartaDateKey(now);
  const macroTickers = params.macroTickers ?? [];
  const liveNewsItems = params.liveNewsItems;

  const baseBrief = buildLiveMarketBrief([...liveNewsItems], [...macroTickers]);
  const todayNewsCount = countTodayNewsItems([...liveNewsItems], todayWibKey);

  const macroMap = new Map<string, MarketTickerItem>();
  for (const m of macroTickers) {
    macroMap.set(m.symbol.trim().toUpperCase(), m);
  }

  const macroHighlights: MorningMacroHighlight[] = [];
  for (const def of MACRO_DRIVER_ORDER) {
    const found = macroMap.get(def.symbol);
    if (found) {
      macroHighlights.push({
        symbol: found.symbol,
        label: def.label,
        value: found.value,
        change: found.change,
        isPositive: found.isPositive,
      });
    }
  }

  // Hitung nada makro + overnight risk appetite secara deterministik
  let toneScore = 0;
  const sp500 = macroMap.get("S&P 500");
  const ihsg = macroMap.get("IHSG");
  const usdIdr = macroMap.get("USD/IDR");
  const vix = macroMap.get("VIX");
  if (sp500) toneScore += sp500.change >= 0.35 ? 1 : sp500.change <= -0.35 ? -1 : 0;
  if (ihsg) toneScore += ihsg.change >= 0.3 ? 1 : ihsg.change <= -0.3 ? -1 : 0;
  if (usdIdr) toneScore += usdIdr.change <= -0.25 ? 1 : usdIdr.change >= 0.25 ? -1 : 0;
  if (vix) toneScore += vix.change >= 4 ? -1 : vix.change <= -3 ? 1 : 0;
  if (baseBrief.sentimentCounts.bullish > baseBrief.sentimentCounts.bearish + 1) toneScore += 1;
  if (baseBrief.sentimentCounts.bearish > baseBrief.sentimentCounts.bullish + 1) toneScore -= 1;

  const overnightTone: MorningOvernightTone =
    toneScore >= 2 ? "RISK_ON" : toneScore <= -2 ? "RISK_OFF" : "MIXED";
  const overnightToneLabel =
    overnightTone === "RISK_ON"
      ? "Konduktif (Risk-On)"
      : overnightTone === "RISK_OFF"
      ? "Waspada (Risk-Off)"
      : "Berimbang (Selektif)";

  const catalystDigest = buildWatchlistCatalystGroups({
    customWatchlist: params.customWatchlist ?? [],
    quotes: params.quotes,
    provider: params.provider,
    watchlistNotes: params.watchlistNotes,
    liveNewsItems,
    catalystEvents: params.catalystEvents,
    todayWibKey,
  });

  const watchlistMovers: MorningWatchlistMover[] = catalystDigest.groups
    .filter((g) => g.price > 0)
    .slice(0, 4)
    .map((g) => ({
      ticker: g.ticker,
      price: g.price,
      changePercent: g.changePercent,
      targetStatus: g.targetStatus,
      catalystCount: g.catalysts.length,
      newsCount: g.totalNewsCount,
    }));

  // Susun 3 bullet ringkas ala editorial FT Morning Brief
  const themeBullets: string[] = [];

  const macroFragments: string[] = [];
  if (ihsg) macroFragments.push(`IHSG ${ihsg.value} (${formatPersen(ihsg.change, 2, true)})`);
  if (usdIdr) {
    macroFragments.push(`USD/IDR ${usdIdr.value} (${formatPersen(usdIdr.change, 2, true)})`);
  }
  if (sp500) {
    macroFragments.push(`S&P 500 ${sp500.value} (${formatPersen(sp500.change, 2, true)})`);
  }
  const brent = macroMap.get("BRENT");
  if (brent) {
    macroFragments.push(`Brent ${brent.value} (${formatPersen(brent.change, 2, true)})`);
  }

  themeBullets.push(
    macroFragments.length > 0
      ? `Sinyal Makro & Global: ${macroFragments.join(" · ")}. Nada pasar ${overnightToneLabel.toLowerCase()}.`
      : `Sinyal Makro & Global: Menunggu pembaruan indeks utama (${status.sessionText}).`
  );

  const todayStory =
    liveNewsItems.find((item) => isNewsFromToday(item, todayWibKey)) ?? liveNewsItems[0];
  if (liveNewsItems.length > 0) {
    themeBullets.push(
      `Arus Berita (${todayNewsCount} terbit hari ini / ${liveNewsItems.length} arsip): Sentimen ${baseBrief.sentimentCounts.bullish} positif vs ${baseBrief.sentimentCounts.bearish} negatif, dominasi topik ${baseBrief.dominantCategory.toLowerCase()}${
        todayStory ? ` — sorotan "${todayStory.title}".` : "."
      }`
    );
  } else {
    themeBullets.push(
      `Arus Berita: Feed RSS pasar modal belum memuat tajuk baru untuk sesi ${status.dateWib}.`
    );
  }

  const hitMovers = watchlistMovers.filter((m) => m.targetStatus === "hit").map((m) => m.ticker);
  if (catalystDigest.nearestCatalyst) {
    const c = catalystDigest.nearestCatalyst;
    themeBullets.push(
      `Radar Katalis & Watchlist: Agenda terdekat ${c.ticker} (${c.title}, ${c.dateLabel})${
        hitMovers.length > 0 ? ` · ${hitMovers.join(", ")} berada di Area Beli.` : "."
      }`
    );
  } else if (hitMovers.length > 0) {
    themeBullets.push(
      `Radar Watchlist: ${hitMovers.join(", ")} saat ini masuk Area Beli (≤ Target Beli Anda).`
    );
  } else if (baseBrief.topTickers.length > 0) {
    themeBullets.push(
      `Sorotan Emiten BEI: Saham paling banyak disebut di berita pagi ini meliputi ${baseBrief.topTickers.join(", ")}.`
    );
  } else {
    themeBullets.push(
      `Radar Watchlist: Tambahkan saham ke Watchlist untuk memantau katalis dividen, RUPS, dan area beli otomatis.`
    );
  }

  const editionLabel = resolveEditionLabel(status);
  const moversLines =
    watchlistMovers.length > 0
      ? watchlistMovers
          .map(
            (m) =>
              `- ${m.ticker}: ${formatRupiah(m.price)} (${formatPersen(m.changePercent, 2, true)})${
                m.targetStatus === "hit" ? " [Area Beli]" : ""
              }`
          )
          .join("\n")
      : "- Belum ada data harga saham terpantau.";

  const copyText = [
    `[StocksSense — ${editionLabel}]`,
    `${status.formattedTime} | ${status.sessionText}`,
    "",
    ...themeBullets.map((b, idx) => `${idx + 1}. ${b}`),
    "",
    catalystDigest.scope === "watchlist" ? "Pantauan Watchlist:" : "Emiten Unggulan:",
    moversLines,
  ].join("\n");

  return {
    editionLabel,
    dateWibLabel: status.dateWib,
    timeWibLabel: status.timeWib,
    sessionText: status.sessionText,
    isMarketOpen: status.isOpen,
    overnightTone,
    overnightToneLabel,
    macroHighlights,
    todayNewsCount,
    totalNewsCount: liveNewsItems.length,
    themeBullets,
    watchlistMovers,
    nearestCatalyst: catalystDigest.nearestCatalyst,
    copyText,
  };
}

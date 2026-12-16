/**
 * Lapisan Data Pasar Tunggal (Unified Market Data Layer).
 * Komponen antarmuka (Watchlist, Chart, Header) hanya memanggil modul ini,
 * tidak memanggil penyedia pihak ketiga secara langsung.
 *
 * Provider:
 * - "illustrative" : Data statis dari stocksData.ts (default)
 * - "yahoo"        : Data live tertunda ~10 menit via route handler server /api/quotes & /api/history
 */

import { STOCKS_DATA, HISTORICAL_SERIES, IHSG_HISTORICAL } from "@/data/stocksData";
import { LIVE_MARKET_TICKERS } from "@/data/macroData";
import { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import { getIdxMarketStatus, MarketStatus } from "./market-hours";
import { MAX_NEWS_WATCHLIST_ENRICHMENT, sanitizeWatchlistTickers } from "./watchlist";
import {
  createEpistemicMeta,
  type EpistemicMeta,
  type EvidenceTier,
} from "./epistemic";
import type { PiotroskiFScoreResult } from "./quant-scoring";
import type { IdxUniverseId } from "./idx-universe";
import type { LiveMarketBrief } from "./news-brief";
import type { ScreenerApiResponse } from "./stock-screener";
import type { IdxCatalystEvent } from "./catalyst-ledger";
import type { NewsVideoDeskResponse } from "./news-video";

export type { EpistemicMeta, EvidenceTier };

export type MarketProvider = "illustrative" | "yahoo";
export const HISTORY_RANGES = ["15m", "1Bl", "3Bl", "6Bl", "1Th", "3Th", "5Th", "Semua"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

export function normalizeHistoryRange(
  raw: string | null | undefined,
  fallback: HistoryRange = "Semua"
): HistoryRange {
  if (!raw) return fallback;
  return (HISTORY_RANGES as readonly string[]).includes(raw)
    ? (raw as HistoryRange)
    : fallback;
}

export function sliceIllustrativeSeries<T>(raw: T[], range: HistoryRange): T[] {
  if (range === "15m" || range === "1Bl" || range === "3Bl" || range === "6Bl") return raw.slice(-4);
  if (range === "1Th") return raw.slice(-5);
  if (range === "3Th") return raw.slice(-13);
  if (range === "5Th") return raw.slice(-21);
  return raw;
}

export interface MarketQuote {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  previousClose: number;
  lastUpdated: string;
  marketState: "OPEN" | "CLOSED";
  isFallback?: boolean;
  peRatio?: number;
  pbvRatio?: number;
  eps?: number;
  bvps?: number;
  dividendYield?: number;
  marketCapTrillion?: number;
  financialCurrency?: string;
  sector?: string;
  roe?: number;
  der?: number;
  open?: number;
  dayHigh?: number;
  dayLow?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  volume?: number;
  avgVolume3M?: number;
  epistemic?: EpistemicMeta;
}

/**
 * Estimasi deterministik volume harian & rata-rata 3 bulan khusus mode data ilustrasi.
 */
export function buildIllustrativeVolumeSnapshot(
  marketCapTrillion: number,
  changePercent: number
): { volume: number; avgVolume3M: number } {
  const avgVolume3M = Math.max(12_000_000, Math.round(marketCapTrillion * 115_000));
  const multiplier = Math.abs(changePercent) >= 1.2 ? 1.55 : 0.94;
  return {
    volume: Math.round(avgVolume3M * multiplier),
    avgVolume3M,
  };
}

const YAHOO_SECTOR_LABELS: Record<string, string> = {
  "financial services": "Keuangan",
  financials: "Keuangan",
  "consumer defensive": "Konsumer Primer",
  "consumer staples": "Konsumer Primer",
  "consumer cyclical": "Konsumer Siklikal",
  "consumer discretionary": "Konsumer Siklikal",
  energy: "Energi",
  "basic materials": "Bahan Baku & Tambang",
  materials: "Bahan Baku & Tambang",
  "communication services": "Telekomunikasi & Media",
  industrials: "Industri",
  healthcare: "Kesehatan",
  "real estate": "Properti & Real Estat",
  technology: "Teknologi",
  utilities: "Utilitas",
};

export function localizeYahooSector(rawSector?: string | null): string | undefined {
  if (!rawSector) return undefined;
  const trimmed = rawSector.trim();
  if (!trimmed) return undefined;
  return YAHOO_SECTOR_LABELS[trimmed.toLowerCase()] || trimmed;
}

export interface MarketHistoryPoint {
  time: string | number; // Format "YYYY-MM-DD" (daily/weekly) atau UNIX timestamp detik (intraday 15m)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  dividend?: number;
}

export interface QuotesResponse {
  provider: MarketProvider;
  marketStatus: MarketStatus;
  quotes: Record<string, MarketQuote>;
  timestamp: string;
  epistemic?: EpistemicMeta;
  isDegraded?: boolean;
  error?: string;
}

export interface MacroResponse {
  provider: MarketProvider;
  tickers: MarketTickerItem[];
  isFallback: boolean;
  marketStatus: MarketStatus;
  timestamp: string;
  epistemic?: EpistemicMeta;
  isDegraded?: boolean;
  error?: string;
}

export interface StockSearchItem {
  ticker: string;
  name: string;
  sector?: string;
  isDefaultWatchlist: boolean;
}

export interface StockFinancialPeriodItem {
  periodLabel: string;
  revenue: number;
  netIncome: number;
  netMarginPct: number;
}

export interface StockAnalystConsensus {
  targetLow?: number;
  targetMean?: number;
  targetHigh?: number;
  analystCount?: number;
  recommendationKey?: string;
  strongBuy: number;
  buy: number;
  hold: number;
  sell: number;
  strongSell: number;
}

export interface StockCalendarEvents {
  nextEarningsDate?: string;
  exDividendDate?: string;
  dividendDate?: string;
}

export interface StockProfileData {
  ticker: string;
  name: string;
  sector: string;
  subsector: string;
  hasCuratedBands: boolean;
  isLive: boolean;
  currentPrice: number;
  changePercent: number;
  peRatio?: number;
  pbvRatio?: number;
  eps?: number;
  bvps?: number;
  dividendYield?: number;
  marketCapTrillion?: number;
  financialCurrency?: string;
  roe?: number;
  der?: number;
  payoutRatio?: number;
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  hasLivePayout?: boolean;
  historicalPeMean?: number;
  peSd1Plus?: number;
  peSd1Minus?: number;
  peSd2Plus?: number;
  peSd2Minus?: number;
  description: string;
  strengths: string[];
  risks: string[];
  financialHistoryAnnual?: StockFinancialPeriodItem[];
  financialHistoryQuarterly?: StockFinancialPeriodItem[];
  operatingCashFlow?: number;
  freeCashFlow?: number;
  netCash?: number;
  currentRatio?: number;
  evToEbitda?: number;
  grossMarginPct?: number;
  operatingMarginPct?: number;
  returnOnAssetsPct?: number;
  fcfYieldPct?: number;
  accrualRatio?: number;
  piotroski?: PiotroskiFScoreResult;
  analystConsensus?: StockAnalystConsensus;
  calendarEvents?: StockCalendarEvents;
  epistemic?: EpistemicMeta;
}

export interface HistoryResponse {
  provider: MarketProvider;
  ticker: string;
  range: HistoryRange;
  points: MarketHistoryPoint[];
  isFallback: boolean;
  marketStatus: MarketStatus;
  timestamp: string;
  epistemic?: EpistemicMeta;
}

/**
 * Mendapatkan konfigurasi provider saat ini dari env publik (konsisten antara SSR dan Client hydration)
 */
export function getActiveMarketProvider(): MarketProvider {
  if (typeof process !== "undefined" && process.env) {
    if (process.env.NEXT_PUBLIC_MARKET_DATA_PROVIDER === "yahoo") {
      return "yahoo";
    }
  }
  return "illustrative";
}

/**
 * Data ilustrasi sinkron (fallback & offline)
 */
export function getIllustrativeQuotesMap(tickers?: string[]): Record<string, MarketQuote> {
  const result: Record<string, MarketQuote> = {};
  const status = getIdxMarketStatus();
  const list = STOCKS_DATA.filter((s) => !tickers || tickers.includes(s.ticker));

  for (const s of list) {
    const eps = s.peRatio > 0 ? s.currentPrice / s.peRatio : undefined;
    const bvps = s.pbvRatio > 0 ? s.currentPrice / s.pbvRatio : undefined;
    const volSnap = buildIllustrativeVolumeSnapshot(s.marketCapTrillion, s.change1D);
    result[s.ticker] = {
      ticker: s.ticker,
      name: s.name,
      price: s.currentPrice,
      change: Math.round((s.currentPrice * s.change1D) / 100),
      changePercent: s.change1D,
      previousClose: Math.round(s.currentPrice / (1 + s.change1D / 100)),
      lastUpdated: status.formattedTime,
      marketState: status.isOpen ? "OPEN" : "CLOSED",
      isFallback: true,
      peRatio: s.peRatio,
      pbvRatio: s.pbvRatio,
      eps,
      bvps,
      dividendYield: s.dividendYield,
      marketCapTrillion: s.marketCapTrillion,
      financialCurrency: "IDR",
      sector: s.sector,
      roe: s.roe,
      der: s.der,
      volume: volSnap.volume,
      avgVolume3M: volSnap.avgVolume3M,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        sourceLabel: "Data Acuan StocksSense",
        methodNote: "Data ilustrasi statis (bukan kutipan live bursa)",
      }),
    };
  }
  return result;
}

export function getIllustrativeHistoryPoints(
  ticker: string,
  range: HistoryRange = "Semua"
): MarketHistoryPoint[] {
  const raw = ticker === "IHSG" ? IHSG_HISTORICAL : HISTORICAL_SERIES[ticker] || [];
  const sliced = sliceIllustrativeSeries(raw, range);

  return sliced.map((item) => ({
    time: `${item.date}-01`,
    open: item.price,
    high: item.price,
    low: item.price,
    close: item.price,
    volume: 1000000,
    dividend: item.dividend,
  }));
}

/**
 * Mengambil harga terakhir (batch quotes) untuk daftar ticker (dengan Weak ETag 304 revalidation)
 */
export async function getQuotes(
  tickers?: string[],
  signal?: AbortSignal
): Promise<QuotesResponse> {
  const normalizedTickers =
    tickers && tickers.length > 0
      ? Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean))).sort()
      : undefined;
  const query =
    normalizedTickers && normalizedTickers.length > 0
      ? `?tickers=${encodeURIComponent(normalizedTickers.join(","))}`
      : "";

  try {
    return await fetchJsonWithWeakEtag<QuotesResponse>(`/api/quotes${query}`, signal);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    const errMsg = error instanceof Error ? error.message : "Gagal menghubungi /api/quotes.";
    console.warn("[market-data] getQuotes fetch failed, falling back to illustrative:", error);
    const ts = new Date().toISOString();
    return {
      provider: "illustrative",
      marketStatus: getIdxMarketStatus(),
      quotes: getIllustrativeQuotesMap(normalizedTickers),
      timestamp: ts,
      isDegraded: true,
      error: errMsg,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf: ts,
        sourceLabel: "Fallback Acuan StocksSense",
        methodNote: "Endpoint /api/quotes gagal dihubungi; menampilkan data ilustrasi.",
      }),
    };
  }
}

interface EtagCacheEntry<T> {
  etag: string;
  data: T;
}

const etagResponseCache = new Map<string, EtagCacheEntry<unknown>>();
const MAX_CLIENT_ETAG_ENTRIES = 64;

async function fetchJsonWithWeakEtag<T>(
  url: string,
  signal?: AbortSignal
): Promise<T> {
  const cached = etagResponseCache.get(url) as EtagCacheEntry<T> | undefined;
  const headers: Record<string, string> = {};
  if (cached?.etag) {
    headers["If-None-Match"] = cached.etag;
  }

  const res = await fetch(url, {
    method: "GET",
    cache: "no-cache",
    ...(Object.keys(headers).length > 0 ? { headers } : {}),
    ...(signal ? { signal } : {}),
  });

  if (res.status === 304 && cached) {
    etagResponseCache.delete(url);
    etagResponseCache.set(url, cached);
    return cached.data;
  }

  if (!res.ok) {
    throw new Error(`HTTP error ${res.status}`);
  }

  const data = (await res.json()) as T;
  const nextEtag = res.headers?.get?.("etag")?.trim();
  if (nextEtag) {
    if (etagResponseCache.has(url)) {
      etagResponseCache.delete(url);
    } else if (etagResponseCache.size >= MAX_CLIENT_ETAG_ENTRIES) {
      const oldestKey = etagResponseCache.keys().next().value;
      if (oldestKey !== undefined) {
        etagResponseCache.delete(oldestKey);
      }
    }
    etagResponseCache.set(url, { etag: nextEtag, data });
  }
  return data;
}

/**
 * Mengambil indikator makro & indeks pasar global dari server
 */
export async function getMacroTickers(signal?: AbortSignal): Promise<MacroResponse> {
  try {
    return await fetchJsonWithWeakEtag<MacroResponse>("/api/macro", signal);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    const errMsg = error instanceof Error ? error.message : "Gagal menghubungi /api/macro.";
    console.warn("[market-data] getMacroTickers fetch failed:", error);
    const isYahooMode = process.env.NEXT_PUBLIC_MARKET_DATA_PROVIDER === "yahoo";
    const ts = new Date().toISOString();

    if (isYahooMode) {
      return {
        provider: "yahoo",
        tickers: [],
        isFallback: true,
        isDegraded: true,
        error: errMsg,
        marketStatus: getIdxMarketStatus(),
        timestamp: ts,
        epistemic: createEpistemicMeta({
          tier: "not_observable",
          asOf: ts,
          sourceLabel: "Yahoo Finance Macro",
          unobservableReason: "Gagal memuat indikator makro dari /api/macro.",
        }),
      };
    }

    return {
      provider: "illustrative",
      tickers: LIVE_MARKET_TICKERS,
      isFallback: true,
      isDegraded: true,
      error: errMsg,
      marketStatus: getIdxMarketStatus(),
      timestamp: ts,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf: ts,
        sourceLabel: "Data Acuan Makro StocksSense",
        methodNote: "Mode ilustrasi / fallback statis",
      }),
    };
  }
}

/**
 * Mengambil riwayat harga dan dividen untuk satu ticker
 */
export async function getHistory(
  ticker: string,
  range: HistoryRange = "Semua",
  signal?: AbortSignal
): Promise<HistoryResponse> {
  const cleanTicker = ticker.trim().toUpperCase();
  try {
    return await fetchJsonWithWeakEtag<HistoryResponse>(
      `/api/history/${encodeURIComponent(cleanTicker)}?range=${encodeURIComponent(range)}`,
      signal
    );
  } catch (error) {
    console.warn(`[market-data] getHistory(${ticker}) failed:`, error);
    const isYahooMode = process.env.NEXT_PUBLIC_MARKET_DATA_PROVIDER === "yahoo";
    const ts = new Date().toISOString();

    if (isYahooMode) {
      return {
        provider: "yahoo",
        ticker,
        range,
        points: [],
        isFallback: true,
        marketStatus: getIdxMarketStatus(),
        timestamp: ts,
        epistemic: createEpistemicMeta({
          tier: "not_observable",
          asOf: ts,
          sourceLabel: "Yahoo Finance History",
          unobservableReason: `Riwayat harga ${ticker} gagal dimuat dari server.`,
        }),
      };
    }

    return {
      provider: "illustrative",
      ticker,
      range,
      points: getIllustrativeHistoryPoints(ticker, range),
      isFallback: true,
      marketStatus: getIdxMarketStatus(),
      timestamp: ts,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf: ts,
        sourceLabel: "Histori Acuan StocksSense",
        methodNote: "Deret historis kuartalan mode ilustrasi",
      }),
    };
  }
}

/**
 * Mencari saham IDX (.JK) berdasarkan kode atau nama emiten
 */
export async function searchStocks(
  query: string,
  signal?: AbortSignal
): Promise<StockSearchItem[]> {
  const q = query.trim();
  if (!q) return [];
  try {
    const data = await fetchJsonWithWeakEtag<{ results?: StockSearchItem[] }>(
      `/api/stocks/search?q=${encodeURIComponent(q)}`,
      signal
    );
    return Array.isArray(data.results) ? data.results : [];
  } catch {
    return [];
  }
}

/**
 * Mengambil profil & metrik valuasi lengkap untuk emiten kurasi maupun kustom IDX
 */
export async function getStockProfile(
  ticker: string,
  signal?: AbortSignal
): Promise<StockProfileData | null> {
  try {
    const data = await fetchJsonWithWeakEtag<{ profile?: StockProfileData }>(
      `/api/stocks/${encodeURIComponent(ticker.trim().toUpperCase())}`,
      signal
    );
    return data.profile || null;
  } catch {
    return null;
  }
}

/**
 * Mengambil berita pasar modal Indonesia terkini (RSS CNBC Indonesia, ANTARA Ekonomi & Google News IDX),
 * berita spesifik per emiten apabila parameter ticker diberikan, atau feed gabungan + pengayaan watchlist.
 */
export async function getLiveMarketNews(
  ticker?: string,
  watchlistTickers?: string[],
  signal?: AbortSignal
): Promise<{
  provider: MarketProvider;
  items: LiveMarketNewsItem[];
  isFallback: boolean;
  isError?: boolean;
}> {
  try {
    const cleanTicker = ticker?.trim().toUpperCase() || "";
    const cleanWatchlist = watchlistTickers
      ? sanitizeWatchlistTickers(watchlistTickers, MAX_NEWS_WATCHLIST_ENRICHMENT)
      : [];
    const url = cleanTicker
      ? `/api/news?ticker=${encodeURIComponent(cleanTicker)}`
      : cleanWatchlist.length > 0
      ? `/api/news?watchlist=${encodeURIComponent(cleanWatchlist.join(","))}`
      : "/api/news";
    const data = await fetchJsonWithWeakEtag<{
      provider?: MarketProvider;
      items?: LiveMarketNewsItem[];
      isFallback?: boolean;
    }>(url, signal);
    return {
      provider: data.provider || getActiveMarketProvider(),
      items: Array.isArray(data.items) ? data.items : [],
      isFallback: Boolean(data.isFallback),
    };
  } catch {
    return {
      provider: getActiveMarketProvider(),
      items: [],
      isFallback: true,
      isError: true,
    };
  }
}

export interface LiveMarketBriefResponse {
  brief: LiveMarketBrief | null;
  warning?: string;
}

export async function getScreenerUniverse(
  universe: IdxUniverseId = "idx30",
  signal?: AbortSignal
): Promise<ScreenerApiResponse | null> {
  try {
    const data = await fetchJsonWithWeakEtag<ScreenerApiResponse>(
      `/api/screener?universe=${encodeURIComponent(universe)}`,
      signal
    );
    return Array.isArray(data.rows) ? data : null;
  } catch {
    return null;
  }
}

export interface CatalystsResponse {
  provider: MarketProvider;
  events: IdxCatalystEvent[];
  isFallback: boolean;
  timestamp: string;
}

export async function getCatalystsLedger(
  watchlistTickers: readonly string[] = [],
  focusTicker?: string,
  signal?: AbortSignal
): Promise<CatalystsResponse> {
  const fallback: CatalystsResponse = {
    provider: getActiveMarketProvider(),
    events: [],
    isFallback: true,
    timestamp: new Date().toISOString(),
  };

  try {
    const params = new URLSearchParams();
    if (watchlistTickers.length > 0) {
      params.set("watchlist", watchlistTickers.slice(0, MAX_NEWS_WATCHLIST_ENRICHMENT).join(","));
    }
    if (focusTicker && /^[A-Z]{4}$/.test(focusTicker.trim().toUpperCase())) {
      params.set("ticker", focusTicker.trim().toUpperCase());
    }
    const qs = params.toString();
    const data = await fetchJsonWithWeakEtag<Partial<CatalystsResponse>>(
      qs ? `/api/catalysts?${qs}` : "/api/catalysts",
      signal
    );
    return {
      provider: data.provider || fallback.provider,
      events: Array.isArray(data.events) ? data.events : [],
      isFallback: Boolean(data.isFallback),
      timestamp: typeof data.timestamp === "string" ? data.timestamp : fallback.timestamp,
    };
  } catch {
    return fallback;
  }
}

export async function getNewsVideoDesk(
  signal?: AbortSignal
): Promise<NewsVideoDeskResponse | null> {
  try {
    return await fetchJsonWithWeakEtag<NewsVideoDeskResponse>("/api/news/videos", signal);
  } catch {
    return null;
  }
}

export async function getLiveMarketBriefAi(
  items: LiveMarketNewsItem[],
  macroTickers: MarketTickerItem[],
  customApiKey?: string
): Promise<LiveMarketBriefResponse> {
  try {
    const res = await fetch("/api/news/brief", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: items.slice(0, 12),
        macroTickers,
        customApiKey: customApiKey?.trim() || undefined,
      }),
    });
    if (!res.ok) {
      return { brief: null, warning: `HTTP ${res.status}` };
    }
    return (await res.json()) as LiveMarketBriefResponse;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { brief: null, warning: msg };
  }
}

export interface StockFundamentalEpistemicMap {
  roe: EpistemicMeta;
  pbv: EpistemicMeta;
  der: EpistemicMeta;
  dividendYield: EpistemicMeta;
  payoutRatio: EpistemicMeta;
  peRatio: EpistemicMeta;
  operatingCashFlow: EpistemicMeta;
  freeCashFlow: EpistemicMeta;
  netCash: EpistemicMeta;
  currentRatio: EpistemicMeta;
  evToEbitda: EpistemicMeta;
  grossMarginPct: EpistemicMeta;
  fcfYieldPct: EpistemicMeta;
  piotroski: EpistemicMeta;
  financialHistory: EpistemicMeta;
  analystConsensus: EpistemicMeta;
  calendarEvents: EpistemicMeta;
}

/**
 * Menghasilkan peta provenance EpistemicMeta per metrik fundamental emiten agar UI Terminal
 * dapat menampilkan badge Live, Fallback/Acuan, atau Tidak Terobservasi secara transparan.
 */
export function resolveStockFundamentalEpistemic(params: {
  ticker?: string;
  isLiveValuation: boolean;
  hasCuratedBands: boolean;
  roe?: number;
  hasLiveRoe?: boolean;
  pbvRatio?: number;
  der?: number;
  hasLiveDer?: boolean;
  dividendYield?: number;
  payoutRatio?: number;
  hasLivePayout?: boolean;
  peRatio?: number;
  operatingCashFlow?: number;
  freeCashFlow?: number;
  netCash?: number;
  currentRatio?: number;
  evToEbitda?: number;
  grossMarginPct?: number;
  fcfYieldPct?: number;
  piotroski?: PiotroskiFScoreResult;
  hasFinancialHistory?: boolean;
  hasAnalystConsensus?: boolean;
  hasCalendarEvents?: boolean;
  asOf?: string;
}): StockFundamentalEpistemicMap {
  const asOf = params.asOf || new Date().toISOString();
  const isYahoo = params.isLiveValuation;
  const isCurated = params.hasCuratedBands;

  const resolveMetric = (opts: {
    hasValue: boolean;
    isLiveField: boolean;
    curatedFallbackAvailable: boolean;
    missingReason: string;
    fallbackNote: string;
  }): EpistemicMeta => {
    if (isYahoo && opts.isLiveField && opts.hasValue) {
      return createEpistemicMeta({
        tier: "verified_live",
        asOf,
        sourceLabel: "Yahoo Finance",
      });
    }
    if (opts.curatedFallbackAvailable && opts.hasValue) {
      return createEpistemicMeta({
        tier: "model_estimate",
        asOf,
        sourceLabel: "Acuan Riset StocksSense",
        methodNote: isYahoo ? opts.fallbackNote : "Mode data ilustrasi / acuan contoh riset",
      });
    }
    return createEpistemicMeta({
      tier: "not_observable",
      asOf,
      sourceLabel: isYahoo ? "Yahoo Finance" : "Data Pasar",
      unobservableReason: opts.missingReason,
    });
  };

  return {
    roe: resolveMetric({
      hasValue: typeof params.roe === "number" && Number.isFinite(params.roe),
      isLiveField: Boolean(params.hasLiveRoe || (!isCurated && params.roe !== undefined)),
      curatedFallbackAvailable: isCurated,
      missingReason: "Rasio ROE belum dilaporkan oleh feed fundamental Yahoo Finance.",
      fallbackNote: "Yahoo Finance belum merilis ROE TTM; menggunakan acuan riset kurasi.",
    }),
    pbv: resolveMetric({
      hasValue: typeof params.pbvRatio === "number" && Number.isFinite(params.pbvRatio) && params.pbvRatio > 0,
      isLiveField: isYahoo,
      curatedFallbackAvailable: isCurated,
      missingReason: "PBV tidak terobservasi karena nilai buku per saham (BVPS) kosong atau negatif.",
      fallbackNote: "PBV live belum tersedia; menggunakan acuan riset kurasi.",
    }),
    der: resolveMetric({
      hasValue: typeof params.der === "number" && Number.isFinite(params.der),
      isLiveField: Boolean(params.hasLiveDer || (!isCurated && params.der !== undefined)),
      curatedFallbackAvailable: isCurated,
      missingReason: "Rasio utang terhadap ekuitas (DER) belum tersedia di feed Yahoo Finance.",
      fallbackNote: "Yahoo Finance belum merilis DER; menggunakan acuan riset kurasi.",
    }),
    dividendYield: resolveMetric({
      hasValue:
        typeof params.dividendYield === "number" &&
        Number.isFinite(params.dividendYield) &&
        params.dividendYield > 0,
      isLiveField: isYahoo,
      curatedFallbackAvailable: isCurated,
      missingReason: "Imbal hasil dividen tidak tercatat atau emiten belum membagikan dividen reguler.",
      fallbackNote: "Yield dividen live belum tersedia; menggunakan acuan kurasi.",
    }),
    payoutRatio: resolveMetric({
      hasValue: typeof params.payoutRatio === "number" && Number.isFinite(params.payoutRatio),
      isLiveField: Boolean(params.hasLivePayout || (!isCurated && params.payoutRatio !== undefined)),
      curatedFallbackAvailable: isCurated,
      missingReason: "Payout ratio belum tersedia pada ringkasan laporan keuangan Yahoo Finance.",
      fallbackNote: "Payout ratio live belum tersedia; menggunakan acuan riset kurasi.",
    }),
    peRatio: resolveMetric({
      hasValue: typeof params.peRatio === "number" && Number.isFinite(params.peRatio) && params.peRatio > 0,
      isLiveField: isYahoo,
      curatedFallbackAvailable: isCurated,
      missingReason: "P/E ratio tidak terobservasi karena EPS TTM negatif atau belum tersedia.",
      fallbackNote: "P/E live belum tersedia; menggunakan acuan riset kurasi.",
    }),
    operatingCashFlow: resolveMetric({
      hasValue: typeof params.operatingCashFlow === "number" && Number.isFinite(params.operatingCashFlow),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "Operating Cash Flow hanya terobservasi pada mode live Yahoo Finance untuk emiten dengan laporan arus kas aktif.",
      fallbackNote: "Data arus kas operasi belum tersedia pada mode ilustrasi.",
    }),
    freeCashFlow: resolveMetric({
      hasValue: typeof params.freeCashFlow === "number" && Number.isFinite(params.freeCashFlow),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "Free Cash Flow belum dirilis atau tidak berlaku (mis. sektor perbankan/asuransi).",
      fallbackNote: "Data Free Cash Flow hanya terobservasi pada mode live Yahoo Finance.",
    }),
    netCash: resolveMetric({
      hasValue: typeof params.netCash === "number" && Number.isFinite(params.netCash),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "Posisi Kas Bersih (Kas - Total Utang) belum terobservasi dari neraca Yahoo Finance.",
      fallbackNote: "Posisi kas bersih hanya tersedia pada mode live Yahoo Finance.",
    }),
    currentRatio: resolveMetric({
      hasValue: typeof params.currentRatio === "number" && Number.isFinite(params.currentRatio),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "Current Ratio tidak terobservasi atau tidak relevan pada struktur neraca sektor perbankan.",
      fallbackNote: "Current Ratio hanya tersedia pada mode live Yahoo Finance.",
    }),
    evToEbitda: resolveMetric({
      hasValue: typeof params.evToEbitda === "number" && Number.isFinite(params.evToEbitda),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "EV/EBITDA tidak terobservasi (Enterprise Value atau EBITDA tidak dilaporkan, lazim pada emiten bank).",
      fallbackNote: "EV/EBITDA hanya tersedia pada mode live Yahoo Finance.",
    }),
    grossMarginPct: resolveMetric({
      hasValue: typeof params.grossMarginPct === "number" && Number.isFinite(params.grossMarginPct),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "Gross Margin tidak dilaporkan atau tidak memakai HPP/COGS (lazim pada sektor Keuangan/Bank).",
      fallbackNote: "Gross Margin hanya tersedia pada mode live Yahoo Finance.",
    }),
    fcfYieldPct: resolveMetric({
      hasValue: typeof params.fcfYieldPct === "number" && Number.isFinite(params.fcfYieldPct),
      isLiveField: isYahoo,
      curatedFallbackAvailable: false,
      missingReason: "FCF Yield tidak terobservasi karena Free Cash Flow, kurs USD/IDR, atau Market Cap belum lengkap.",
      fallbackNote: "FCF Yield hanya terobservasi pada mode live Yahoo Finance.",
    }),
    piotroski:
      params.piotroski && params.piotroski.observableCount > 0
        ? params.piotroski.epistemic
        : createEpistemicMeta({
            tier: "not_observable",
            asOf,
            sourceLabel: isYahoo ? "Yahoo Finance Fundamentals" : "Mode Ilustrasi",
            unobservableReason: isYahoo
              ? "Kriteria Piotroski F-Score belum terobservasi karena laporan arus kas & neraca tahunan belum tersedia."
              : "Evaluasi Piotroski F-Score (0–9) hanya aktif pada mode data live Yahoo Finance.",
          }),
    financialHistory: params.hasFinancialHistory
      ? createEpistemicMeta({
          tier: "verified_live",
          asOf,
          sourceLabel: "Yahoo Finance Financials",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf,
          sourceLabel: isYahoo ? "Yahoo Finance Financials" : "Mode Ilustrasi",
          unobservableReason: isYahoo
            ? "Riwayat pendapatan & laba bersih 4 periode tidak tersedia di Yahoo Finance untuk emiten ini."
            : "Riwayat pendapatan & laba bersih hanya aktif pada mode data live Yahoo Finance.",
        }),
    analystConsensus: params.hasAnalystConsensus
      ? createEpistemicMeta({
          tier: "verified_live",
          asOf,
          sourceLabel: "Konsensus Analis Yahoo",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf,
          sourceLabel: isYahoo ? "Konsensus Analis Yahoo" : "Mode Ilustrasi",
          unobservableReason: isYahoo
            ? "Belum ada cakupan target harga atau rekomendasi analis institusional di Yahoo Finance."
            : "Konsensus analis hanya aktif pada mode data live Yahoo Finance.",
        }),
    calendarEvents: params.hasCalendarEvents
      ? createEpistemicMeta({
          tier: "scheduled_catalyst",
          asOf,
          sourceLabel: "Kalender Korporasi Yahoo",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf,
          sourceLabel: isYahoo ? "Kalender Korporasi Yahoo" : "Mode Ilustrasi",
          unobservableReason: isYahoo
            ? "Agenda rilis laba maupun ex-date dividen berikutnya belum terjadwal di feed kalender."
            : "Agenda korporasi kalender hanya aktif pada mode data live Yahoo Finance.",
        }),
  };
}

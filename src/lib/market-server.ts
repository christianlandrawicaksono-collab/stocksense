/**
 * Server-side cache, rate limiter, and Yahoo Finance fetcher.
 * Digunakan hanya di server (Next.js route handlers) - TIDAK diimpor di komponen klien.
 */

import { STOCKS_DATA, HISTORICAL_SERIES, IHSG_HISTORICAL } from "@/data/stocksData";
import { MarketTickerItem } from "@/types/market";
import { getIdxMarketStatus } from "./market-hours";
import { createEpistemicMeta, type EpistemicMeta } from "./epistemic";
import {
  buildIllustrativeVolumeSnapshot,
  localizeYahooSector,
  normalizeHistoryRange,
  sliceIllustrativeSeries,
} from "./market-data";
import { formatDesimal, formatNumber } from "./format";
import {
  fetchYahooQuotesCached,
  fetchYahooChartCached,
  fetchYahooProfileCached,
  fetchYahooSearchCached,
  type YahooAnalystConsensus,
  type YahooCalendarEventsData,
  type YahooFinancialPeriodItem,
  type YahooProfileCachedResult,
} from "./yahoo-cache";
import {
  computeAccrualRatio,
  computeFcfYieldPct,
  computePiotroskiFScore,
  INDONESIA_RISK_FREE_RATE_PCT,
  isFinancialIdxSector,
  type PiotroskiFScoreResult,
} from "./quant-scoring";
import { computeSunUstSpread } from "./macro-sensitivity";
import {
  getIdxUniverseEntries,
  type IdxUniverseId,
} from "./idx-universe";
import { buildScreenerRow, type ScreenerStockRow } from "./stock-screener";

// 9 kode saham IDX bawaan di daftar pantau kurasi
export const SUPPORTED_TICKERS = [
  "ADRO",
  "ANTM",
  "ASII",
  "BBCA",
  "BBRI",
  "BMRI",
  "ICBP",
  "MEDC",
  "TLKM",
] as const;

export function isValidIdxTickerFormat(ticker: string): boolean {
  return /^[A-Z]{4}$/.test(ticker);
}

export interface ServerQuoteItem {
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
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  open?: number;
  dayHigh?: number;
  dayLow?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  volume?: number;
  avgVolume3M?: number;
  epistemic?: EpistemicMeta;
}

export const MACRO_HISTORY_YAHOO_SYMBOLS: Record<string, string> = {
  IHSG: "^JKSE",
  SP500: "^GSPC",
  BRENT: "BZ=F",
  GOLD: "GC=F",
};

export function isSupportedBenchmarkTicker(ticker: string): boolean {
  return Object.prototype.hasOwnProperty.call(MACRO_HISTORY_YAHOO_SYMBOLS, ticker.toUpperCase());
}

export interface ServerHistoryPoint {
  time: string | number; // "YYYY-MM-DD" atau UNIX detik (15m)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  dividend?: number;
}

export interface ServerStockSearchItem {
  ticker: string;
  name: string;
  sector?: string;
  isDefaultWatchlist: boolean;
}

export interface ServerStockProfile {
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
  historicalPeMean?: number;
  peSd1Plus?: number;
  peSd1Minus?: number;
  peSd2Plus?: number;
  peSd2Minus?: number;
  description: string;
  strengths: string[];
  risks: string[];
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  hasLivePayout?: boolean;
  financialHistoryAnnual?: YahooFinancialPeriodItem[];
  financialHistoryQuarterly?: YahooFinancialPeriodItem[];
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
  analystConsensus?: YahooAnalystConsensus;
  calendarEvents?: YahooCalendarEventsData;
  epistemic?: EpistemicMeta;
}

function toWibDateString(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

// ==============================================================================
// In-Memory Server Cache & Simple Rate Limiter
// ==============================================================================

interface CacheEntry<T> {
  data: T;
  cachedAt: number;
  wibDate?: string;
}

const QUOTE_CACHE_TTL_MS = 60 * 1000;
const HISTORY_CACHE_TTL_MS = 60 * 1000;
const MACRO_CACHE_TTL_MS = 60 * 1000;
const PROFILE_SUMMARY_TTL_MS = 15 * 60 * 1000;

const PROFILE_ENRICH_CONCURRENCY = 6;

interface ProfileSummaryMeta {
  sector?: string;
  roe?: number;
  der?: number;
}

const quotesCache = new Map<string, CacheEntry<ServerQuoteItem>>();
const profileSummaryCache = new Map<string, CacheEntry<ProfileSummaryMeta>>();
const historyCache = new Map<string, CacheEntry<ServerHistoryPoint[]>>();
let macroCache: CacheEntry<MarketTickerItem[]> | null = null;
let usdIdrCache: CacheEntry<number> | null = null;

export function resetMarketServerCachesForTest(): void {
  quotesCache.clear();
  profileSummaryCache.clear();
  historyCache.clear();
  screenerCache.clear();
  macroCache = null;
  usdIdrCache = null;
}

function applyProfileMetaToQuote(
  item: ServerQuoteItem,
  meta: ProfileSummaryMeta
): ServerQuoteItem {
  const curatedMeta = STOCKS_DATA.find((s) => s.ticker === item.ticker);
  const liveRoe = meta.roe;
  const liveDer = meta.der;
  return {
    ...item,
    sector: curatedMeta?.sector || meta.sector || item.sector,
    roe: liveRoe ?? item.roe,
    der: liveDer ?? item.der,
    hasLiveRoe: liveRoe !== undefined ? true : item.hasLiveRoe,
    hasLiveDer: liveDer !== undefined ? true : item.hasLiveDer,
  };
}

async function enrichLiveProfileMetaForQuotes(
  result: Record<string, ServerQuoteItem>,
  targetTickers: readonly string[],
  options: { maxProfileEnrich: number; now: number }
): Promise<void> {
  const uncached: ServerQuoteItem[] = [];

  for (const ticker of targetTickers) {
    const item = result[ticker];
    if (!item || item.isFallback) continue;

    const cachedMeta = profileSummaryCache.get(ticker);
    if (cachedMeta && options.now - cachedMeta.cachedAt < PROFILE_SUMMARY_TTL_MS) {
      const updated = applyProfileMetaToQuote(item, cachedMeta.data);
      quotesCache.set(ticker, { data: updated, cachedAt: options.now });
      result[ticker] = updated;
    } else if (!item.hasLiveRoe || !item.hasLiveDer) {
      uncached.push(item);
    }
  }

  const bounded = uncached.slice(0, Math.max(0, options.maxProfileEnrich));
  for (let i = 0; i < bounded.length; i += PROFILE_ENRICH_CONCURRENCY) {
    const chunk = bounded.slice(i, i + PROFILE_ENRICH_CONCURRENCY);
    const profileResults = await Promise.allSettled(
      chunk.map((item) => fetchYahooProfileCached(`${item.ticker}.JK`))
    );
    profileResults.forEach((res, idx) => {
      const target = chunk[idx];
      const curatedMeta = STOCKS_DATA.find((s) => s.ticker === target.ticker);
      if (res.status === "fulfilled" && res.value) {
        const meta: ProfileSummaryMeta = {
          sector: curatedMeta?.sector || localizeYahooSector(res.value.sector),
          roe: res.value.roe,
          der: res.value.der,
        };
        profileSummaryCache.set(target.ticker, { data: meta, cachedAt: options.now });
        const updated = applyProfileMetaToQuote(target, meta);
        quotesCache.set(target.ticker, { data: updated, cachedAt: options.now });
        result[target.ticker] = updated;
      }
    });
  }
}

// Pembatas laju sederhana: maksimum 80 permintaan server per 60 detik
let requestCountWindow = 0;
let windowStartTime = Date.now();

export function checkRateLimit(): boolean {
  const now = Date.now();
  if (now - windowStartTime > 60000) {
    windowStartTime = now;
    requestCountWindow = 0;
  }
  requestCountWindow++;
  return requestCountWindow <= 80;
}

// ==============================================================================
// Fallback Generator dari Data Ilustrasi (khusus 9 saham kurasi)
// ==============================================================================

export function getIllustrativeQuote(ticker: string): ServerQuoteItem | null {
  const stock = STOCKS_DATA.find((s) => s.ticker === ticker);
  if (!stock) return null;

  const marketStatus = getIdxMarketStatus();
  const eps = stock.peRatio > 0 ? stock.currentPrice / stock.peRatio : undefined;
  const bvps = stock.pbvRatio > 0 ? stock.currentPrice / stock.pbvRatio : undefined;
  const volSnap = buildIllustrativeVolumeSnapshot(stock.marketCapTrillion, stock.change1D);

  return {
    ticker: stock.ticker,
    name: stock.name,
    price: stock.currentPrice,
    change: Math.round((stock.currentPrice * stock.change1D) / 100),
    changePercent: stock.change1D,
    previousClose: Math.round(stock.currentPrice / (1 + stock.change1D / 100)),
    lastUpdated: marketStatus.formattedTime,
    marketState: marketStatus.isOpen ? "OPEN" : "CLOSED",
    isFallback: true,
    peRatio: stock.peRatio,
    pbvRatio: stock.pbvRatio,
    eps,
    bvps,
    dividendYield: stock.dividendYield,
    marketCapTrillion: stock.marketCapTrillion,
    financialCurrency: "IDR",
    sector: stock.sector,
    roe: stock.roe,
    der: stock.der,
    volume: volSnap.volume,
    avgVolume3M: volSnap.avgVolume3M,
    epistemic: createEpistemicMeta({
      tier: "model_estimate",
      sourceLabel: "Data Acuan StocksSense",
      methodNote: "Data ilustrasi statis (bukan kutipan live bursa)",
    }),
  };
}

export function getIllustrativeHistory(
  ticker: string,
  range: string = "Semua"
): ServerHistoryPoint[] {
  const safeRange = normalizeHistoryRange(range, "Semua");
  const quarterly = ticker === "IHSG" ? IHSG_HISTORICAL : HISTORICAL_SERIES[ticker] || [];
  const sliced = sliceIllustrativeSeries(quarterly, safeRange);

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

// ==============================================================================
// Yahoo Finance Fetchers (Backed by Next.js "use cache" + in-memory guard)
// ==============================================================================

function readPositiveNum(obj: Record<string, unknown>, key: string): number | undefined {
  const val = obj[key];
  return typeof val === "number" && isFinite(val) && val > 0 ? val : undefined;
}

function readNum(obj: Record<string, unknown>, key: string): number | undefined {
  const val = obj[key];
  return typeof val === "number" && isFinite(val) ? val : undefined;
}

function readStr(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  return typeof val === "string" && val.length > 0 ? val : undefined;
}

/**
 * Mengambil harga terakhir dan metrik valuasi untuk banyak kode saham IDX sekaligus.
 */
/**
 * Menormalkan Dividend Yield (%) dari Yahoo Finance agar konsisten dalam skala persen (misal 5.9 = 5,9%),
 * mengantisipasi variasi Yahoo yang kadang mengirim desimal (0.059) vs persen (5.9) serta memverifikasi
 * terhadap trailingAnnualDividendRate / price bila tersedia.
 */
export function normalizeYahooDividendYield(
  qRec: Record<string, unknown>,
  price: number
): number | undefined {
  const rawDivYield = readNum(qRec, "dividendYield");
  const rawTrailingYield = readNum(qRec, "trailingAnnualDividendYield");
  const rawTrailingRate = readPositiveNum(qRec, "trailingAnnualDividendRate");
  const computedPct =
    rawTrailingRate !== undefined && price > 0 ? (rawTrailingRate / price) * 100 : undefined;

  if (rawDivYield !== undefined && rawDivYield >= 0) {
    let pct = rawDivYield;
    // Jika rawDivYield berupa desimal (0 < x < 0.6) dan rasio rate/price berada ~100x lebih besar,
    // konversi desimal ke persen.
    if (
      pct > 0 &&
      pct < 0.6 &&
      computedPct !== undefined &&
      computedPct >= 0.5 &&
      Math.abs(pct * 100 - computedPct) < Math.abs(pct - computedPct)
    ) {
      pct = pct * 100;
    }
    if (pct >= 0 && pct <= 45) {
      return Number(pct.toFixed(2));
    }
  }

  if (rawTrailingYield !== undefined && rawTrailingYield >= 0) {
    const pct = rawTrailingYield <= 0.6 ? rawTrailingYield * 100 : rawTrailingYield;
    if (pct >= 0 && pct <= 45) {
      return Number(pct.toFixed(2));
    }
  }

  if (computedPct !== undefined && computedPct >= 0 && computedPct <= 45) {
    return Number(computedPct.toFixed(2));
  }

  return undefined;
}

export async function getBatchQuotesServer(
  tickers: string[],
  options?: { maxProfileEnrich?: number }
): Promise<Record<string, ServerQuoteItem>> {
  const result: Record<string, ServerQuoteItem> = {};
  const tickersToFetch: string[] = [];
  const now = Date.now();
  const marketStatus = getIdxMarketStatus();
  const maxProfileEnrich = options?.maxProfileEnrich ?? 12;

  for (const ticker of tickers) {
    const cached = quotesCache.get(ticker);
    if (cached && now - cached.cachedAt < QUOTE_CACHE_TTL_MS) {
      result[ticker] = cached.data;
    } else {
      tickersToFetch.push(ticker);
    }
  }

  if (tickersToFetch.length === 0) {
    await enrichLiveProfileMetaForQuotes(result, tickers, { maxProfileEnrich, now });
    return result;
  }

  if (!checkRateLimit()) {
    console.warn("[MarketServer] Rate limit reached, using cached or illustrative data");
    for (const ticker of tickersToFetch) {
      const cached = quotesCache.get(ticker);
      if (cached) {
        result[ticker] = cached.data;
      } else {
        const illus = getIllustrativeQuote(ticker);
        if (illus) result[ticker] = illus;
      }
    }
    return result;
  }

  try {
    const symbols = tickersToFetch.map((t) => `${t}.JK`);
    const needUsdIdr = !usdIdrCache || now - usdIdrCache.cachedAt >= QUOTE_CACHE_TTL_MS;
    if (needUsdIdr) {
      symbols.push("IDR=X");
    }

    const symbolsKey = [...symbols].sort().join(",");
    const quoteList = await fetchYahooQuotesCached(symbolsKey);

    let activeUsdIdrRate = usdIdrCache?.data ?? 0;
    for (const qRec of quoteList) {
      if (readStr(qRec, "symbol") === "IDR=X") {
        const rate = readPositiveNum(qRec, "regularMarketPrice");
        if (rate) {
          activeUsdIdrRate = rate;
          usdIdrCache = { data: rate, cachedAt: now };
        }
      }
    }

    for (const qRec of quoteList) {
      const rawSym = readStr(qRec, "symbol");
      if (!rawSym || rawSym === "IDR=X") continue;
      const cleanTicker = rawSym.replace(/\.JK$/i, "").toUpperCase();
      const stockMeta = STOCKS_DATA.find((s) => s.ticker === cleanTicker);

      const price = readPositiveNum(qRec, "regularMarketPrice") ?? 0;
      const change = readNum(qRec, "regularMarketChange") ?? 0;
      const changePercent = readNum(qRec, "regularMarketChangePercent") ?? 0;
      const prevClose = readPositiveNum(qRec, "regularMarketPreviousClose") ?? price - change;

      if (price > 0) {
        const financialCurrency = readStr(qRec, "financialCurrency");
        const rawEps = readPositiveNum(qRec, "epsTrailingTwelveMonths");
        const rawPe = readPositiveNum(qRec, "trailingPE");

        let eps: number | undefined;
        if (rawEps !== undefined) {
          if (financialCurrency === "USD") {
            if (activeUsdIdrRate > 0) {
              const convertedEps = rawEps * activeUsdIdrRate;
              if (rawPe && rawPe > 0) {
                const diffRaw = Math.abs(price / rawEps - rawPe);
                const diffConverted = Math.abs(price / convertedEps - rawPe);
                eps = diffConverted <= diffRaw ? convertedEps : rawEps;
              } else {
                eps = convertedEps;
              }
            } else if (rawPe && rawPe > 0) {
              // Hindari mencampur EPS USD mentah dengan harga IDR bila kurs belum tersedia
              eps = price / rawPe;
            }
          } else if (!financialCurrency || financialCurrency === "IDR") {
            eps = rawEps;
          }
        } else if (rawPe && rawPe > 0) {
          eps = price / rawPe;
        }

        const peRatio = rawPe ?? (eps ? price / eps : undefined);

        const rawBv = readPositiveNum(qRec, "bookValue");
        const rawPbv = readPositiveNum(qRec, "priceToBook");

        let bvps: number | undefined;
        let pbvRatio: number | undefined;

        if (financialCurrency && financialCurrency !== "IDR") {
          if (financialCurrency === "USD" && activeUsdIdrRate > 0 && rawBv) {
            bvps = rawBv * activeUsdIdrRate;
            pbvRatio = price / bvps;
          }
        } else {
          if (rawBv) {
            bvps = rawBv;
          }
          if (rawPbv && rawPbv < 100) {
            pbvRatio = rawPbv;
          } else if (bvps) {
            const computedPbv = price / bvps;
            if (computedPbv < 100) pbvRatio = computedPbv;
          }
        }

        if (pbvRatio !== undefined && (pbvRatio <= 0 || pbvRatio > 100)) {
          pbvRatio = undefined;
          bvps = undefined;
        }

        const dividendYield = normalizeYahooDividendYield(qRec, price);

        const rawMcap = readPositiveNum(qRec, "marketCap");
        const marketCapTrillion = rawMcap ? rawMcap / 1e12 : undefined;
        const open = readPositiveNum(qRec, "regularMarketOpen");
        const dayHigh = readPositiveNum(qRec, "regularMarketDayHigh");
        const dayLow = readPositiveNum(qRec, "regularMarketDayLow");
        const fiftyTwoWeekHigh = readPositiveNum(qRec, "fiftyTwoWeekHigh");
        const fiftyTwoWeekLow = readPositiveNum(qRec, "fiftyTwoWeekLow");
        const volume = readPositiveNum(qRec, "regularMarketVolume");
        const avgVolume3M = readPositiveNum(qRec, "averageDailyVolume3Month");

        const item: ServerQuoteItem = {
          ticker: cleanTicker,
          name: readStr(qRec, "shortName") || readStr(qRec, "longName") || stockMeta?.name || cleanTicker,
          price,
          change,
          changePercent,
          previousClose: prevClose,
          lastUpdated: marketStatus.formattedTime,
          marketState: marketStatus.isOpen ? "OPEN" : "CLOSED",
          isFallback: false,
          peRatio,
          pbvRatio,
          eps,
          bvps,
          dividendYield,
          marketCapTrillion,
          financialCurrency,
          sector: stockMeta?.sector,
          roe: stockMeta?.roe,
          der: stockMeta?.der,
          open,
          dayHigh,
          dayLow,
          fiftyTwoWeekHigh,
          fiftyTwoWeekLow,
          volume,
          avgVolume3M,
          epistemic: createEpistemicMeta({
            tier: "verified_live",
            sourceLabel: "Yahoo Finance Quote",
          }),
        };
        quotesCache.set(cleanTicker, { data: item, cachedAt: now });
        result[cleanTicker] = item;
      }
    }

    // Enrich seluruh emiten (termasuk 9 saham kurasi) dengan ROE & DER live dari Yahoo Finance
    // (15m memory cache + Next.js "use cache"); fallback ke STOCKS_DATA hanya bila Yahoo tidak menyediakan nilainya.
    await enrichLiveProfileMetaForQuotes(result, Object.keys(result), {
      maxProfileEnrich,
      now,
    });
  } catch (error) {
    console.error("[MarketServer] Failed to fetch quotes from Yahoo Finance:", error);
  }

  for (const ticker of tickersToFetch) {
    if (!result[ticker]) {
      const cached = quotesCache.get(ticker);
      if (cached) {
        result[ticker] = cached.data;
      } else {
        const illus = getIllustrativeQuote(ticker);
        if (illus) {
          result[ticker] = illus;
        }
      }
    }
  }

  return result;
}

const MACRO_SYMBOL_DEFS = [
  { yahooSymbol: "^JKSE", displaySymbol: "IHSG", name: "Indeks Harga Saham Gabungan", format: "decimal2" },
  { yahooSymbol: "IDR=X", displaySymbol: "USD/IDR", name: "Kurs Dolar AS / Rupiah", format: "integer" },
  { yahooSymbol: "^TNX", displaySymbol: "US 10Y", name: "Imbal Hasil US Treasury 10Y", format: "pct2" },
  { yahooSymbol: "DX-Y.NYB", displaySymbol: "DXY", name: "Indeks Dolar AS (DXY)", format: "decimal2" },
  { yahooSymbol: "^VIX", displaySymbol: "VIX", name: "Indeks Volatilitas CBOE (VIX)", format: "decimal2" },
  { yahooSymbol: "BZ=F", displaySymbol: "BRENT", name: "Minyak Mentah Brent (USD/bbl)", format: "usd2_bbl" },
  { yahooSymbol: "MTF=F", displaySymbol: "COAL", name: "Batu Bara API2 (USD/t)", format: "usd2_ton" },
  { yahooSymbol: "GC=F", displaySymbol: "GOLD", name: "Emas Dunia COMEX (USD/oz)", format: "usd2_oz" },
  { yahooSymbol: "HG=F", displaySymbol: "COPPER", name: "Tembaga COMEX (USD/lb)", format: "usd2_lb" },
  { yahooSymbol: "ZL=F", displaySymbol: "SOYOIL", name: "Soyoil CBOT (Proxy Minyak Nabati)", format: "usd2_c" },
  { yahooSymbol: "EIDO", displaySymbol: "EIDO", name: "MSCI Indonesia ETF (Proksi Arus Asing)", format: "usd2" },
  { yahooSymbol: "^GSPC", displaySymbol: "S&P 500", name: "Indeks S&P 500 Amerika Serikat", format: "decimal2" },
] as const;

function formatMacroValue(price: number, formatType: (typeof MACRO_SYMBOL_DEFS)[number]["format"]): string {
  switch (formatType) {
    case "integer":
      return formatNumber(price);
    case "pct2":
      return `${formatDesimal(price, 2)}%`;
    case "usd2_bbl":
      return `$${formatDesimal(price, 2)}/bbl`;
    case "usd2_ton":
      return `$${formatDesimal(price, 2)}/t`;
    case "usd2_oz":
      return `$${formatDesimal(price, 2)}/oz`;
    case "usd2_lb":
      return `$${formatDesimal(price, 2)}/lb`;
    case "usd2_c":
      return `${formatDesimal(price, 2)}¢/lb`;
    case "usd2":
      return `$${formatDesimal(price, 2)}`;
    case "decimal2":
    default:
      return formatDesimal(price, 2);
  }
}

function parseConfiguredRatePct(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number(raw.trim());
  return Number.isFinite(parsed) && parsed > 0 && parsed < 40 ? parsed : fallback;
}

function readDomesticMacroAnchors(us10yYield?: number, asOf?: string): MarketTickerItem[] {
  const biRatePct = parseConfiguredRatePct(process.env.IDX_BI_RATE_PCT, 6.0);
  const sun10yPct = parseConfiguredRatePct(
    process.env.IDX_SUN_10Y_YIELD_PCT,
    INDONESIA_RISK_FREE_RATE_PCT
  );

  const items: MarketTickerItem[] = [
    {
      symbol: "BI-RATE",
      name: "Suku Bunga Acuan BI (Konfigurasi)",
      value: `${formatDesimal(biRatePct, 2)}%`,
      change: 0,
      isPositive: true,
      isFallback: true,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf,
        sourceLabel: "Acuan Domestik StocksSense",
        methodNote: "Benchmark suku bunga BI-Rate terkonfigurasi server (IDX_BI_RATE_PCT).",
      }),
    },
    {
      symbol: "SUN 10Y",
      name: "Obligasi Negara RI 10Y (Acuan)",
      value: `${formatDesimal(sun10yPct, 2)}%`,
      change: 0,
      isPositive: true,
      isFallback: true,
      epistemic: createEpistemicMeta({
        tier: "model_estimate",
        asOf,
        sourceLabel: "Acuan Domestik StocksSense",
        methodNote: "Benchmark yield SUN 10Y RI terkonfigurasi server (IDX_SUN_10Y_YIELD_PCT).",
      }),
    },
  ];

  if (us10yYield !== undefined && Number.isFinite(us10yYield) && us10yYield > 0) {
    const spread = computeSunUstSpread(sun10yPct, us10yYield);
    if (spread) {
      items.push({
        symbol: "SUN-UST",
        name: "Spread Imbal Hasil SUN 10Y RI vs US Treasury 10Y",
        value: spread.bpsLabel,
        change: 0,
        isPositive: spread.spreadPct >= 0.5,
        isFallback: true,
        epistemic: createEpistemicMeta({
          tier: "model_estimate",
          asOf,
          sourceLabel: "SUN 10Y (Acuan) − US 10Y (Yahoo)",
          methodNote: spread.regimeLabel,
        }),
      });
    }
  }

  return items;
}

/**
 * Mengambil daftar indikator makro & pasar global langsung dari Yahoo Finance.
 */
export async function getMacroTickersServer(): Promise<{
  tickers: MarketTickerItem[];
  isFallback: boolean;
}> {
  const now = Date.now();
  if (macroCache && now - macroCache.cachedAt < MACRO_CACHE_TTL_MS && macroCache.data.length > 0) {
    return { tickers: macroCache.data, isFallback: false };
  }

  if (!checkRateLimit()) {
    console.warn("[MarketServer] Rate limit reached on macro tickers");
    return macroCache && macroCache.data.length > 0
      ? { tickers: macroCache.data, isFallback: false }
      : { tickers: [], isFallback: true };
  }

  try {
    const symbolsKey = MACRO_SYMBOL_DEFS.map((m) => m.yahooSymbol).sort().join(",");
    const quoteList = await fetchYahooQuotesCached(symbolsKey);

    const bySymbol = new Map<string, Record<string, unknown>>();
    for (const qRec of quoteList) {
      const sym = readStr(qRec, "symbol");
      if (sym) {
        bySymbol.set(sym, qRec);
      }
    }

    const items: MarketTickerItem[] = [];
    const asOfIso = new Date(now).toISOString();
    let us10yYield: number | undefined;

    for (const def of MACRO_SYMBOL_DEFS) {
      const qRec = bySymbol.get(def.yahooSymbol);
      if (!qRec) continue;

      const price = readPositiveNum(qRec, "regularMarketPrice");
      if (!price) continue;

      if (def.yahooSymbol === "IDR=X") {
        usdIdrCache = { data: price, cachedAt: now };
      } else if (def.yahooSymbol === "^TNX") {
        us10yYield = price;
      }

      const change = readNum(qRec, "regularMarketChangePercent") ?? 0;
      items.push({
        symbol: def.displaySymbol,
        name: def.name,
        value: formatMacroValue(price, def.format),
        change,
        isPositive: change >= 0,
        isFallback: false,
        epistemic: createEpistemicMeta({
          tier: "verified_live",
          asOf: asOfIso,
          sourceLabel: "Yahoo Finance Macro",
        }),
      });
    }

    if (items.length === 0) {
      throw new Error("No macro quotes parsed from Yahoo Finance");
    }

    const domesticAnchors = readDomesticMacroAnchors(us10yYield, asOfIso);
    const enrichedItems = [...items, ...domesticAnchors];

    macroCache = { data: enrichedItems, cachedAt: now };
    return { tickers: enrichedItems, isFallback: false };
  } catch (error) {
    console.error("[MarketServer] Failed to fetch macro tickers from Yahoo Finance:", error);
    return { tickers: [], isFallback: true };
  }
}

/**
 * Mengambil riwayat harga harian/mingguan dan dividen dari Yahoo Finance.
 */
export async function getHistoryServer(
  ticker: string,
  rawRange: string = "Semua"
): Promise<{ points: ServerHistoryPoint[]; isFallback: boolean }> {
  const range = normalizeHistoryRange(rawRange, "Semua");
  const todayWib = toWibDateString(new Date());
  const cacheKey = `${ticker}_${range}_${todayWib}`;
  const now = Date.now();
  const cached = historyCache.get(cacheKey);

  for (const [key, entry] of historyCache.entries()) {
    if (entry.wibDate && entry.wibDate !== todayWib) {
      historyCache.delete(key);
    }
  }

  if (cached && cached.wibDate === todayWib && now - cached.cachedAt < HISTORY_CACHE_TTL_MS) {
    return { points: cached.data, isFallback: false };
  }

  if (!checkRateLimit()) {
    console.warn("[MarketServer] Rate limit reached on history, return empty without mixing illustrative");
    return { points: [], isFallback: true };
  }

  const today = new Date();
  let startDate = new Date();
  let interval: "15m" | "1d" | "1wk" = "1d";

  if (range === "15m") {
    startDate.setDate(today.getDate() - 6);
    interval = "15m";
  } else if (range === "1Bl") {
    startDate.setMonth(today.getMonth() - 1);
  } else if (range === "3Bl") {
    startDate.setMonth(today.getMonth() - 3);
  } else if (range === "6Bl") {
    startDate.setMonth(today.getMonth() - 6);
  } else if (range === "1Th") {
    startDate.setFullYear(today.getFullYear() - 1);
  } else if (range === "3Th") {
    startDate.setFullYear(today.getFullYear() - 3);
  } else if (range === "5Th") {
    startDate.setFullYear(today.getFullYear() - 5);
    interval = "1wk";
  } else {
    startDate = new Date("2000-01-01");
    interval = "1wk";
  }

  const period1 = startDate.toISOString().split("T")[0];

  try {
    const benchmarkSymbol = MACRO_HISTORY_YAHOO_SYMBOLS[ticker.toUpperCase()];
    const symbol = benchmarkSymbol || `${ticker}.JK`;
    const includeDividends = interval !== "15m" && !benchmarkSymbol;
    const chartResult = await fetchYahooChartCached(
      symbol,
      period1,
      interval,
      includeDividends,
      todayWib
    );

    const dividendMap = new Map<string, number>();
    const dividendList: { date: string; amount: number }[] = [];
    for (const div of chartResult.dividends) {
      const divDate = toWibDateString(new Date(div.date));
      if (interval === "1d") {
        dividendMap.set(divDate, div.amount);
      } else if (interval === "1wk") {
        dividendList.push({ date: divDate, amount: div.amount });
      }
    }

    const points: ServerHistoryPoint[] = [];
    const seenKeys = new Set<string>();
    for (const q of chartResult.quotes) {
      const closeVal = readNum(q, "close");
      if (closeVal === undefined || isNaN(closeVal)) continue;

      const rawDate = q.date;
      if (typeof rawDate !== "string" && !(rawDate instanceof Date)) continue;
      const parsedDate = new Date(rawDate);
      if (isNaN(parsedDate.getTime())) continue;

      const pointTime: string | number =
        interval === "15m"
          ? Math.floor(parsedDate.getTime() / 1000)
          : toWibDateString(parsedDate);
      const dedupKey = String(pointTime);
      if (seenKeys.has(dedupKey)) continue;
      seenKeys.add(dedupKey);

      const divAmount = interval === "1d" ? dividendMap.get(String(pointTime)) : undefined;

      points.push({
        time: pointTime,
        open: readNum(q, "open") ?? closeVal,
        high: readNum(q, "high") ?? closeVal,
        low: readNum(q, "low") ?? closeVal,
        close: closeVal,
        volume: readNum(q, "volume") ?? 0,
        dividend: divAmount,
      });
    }

    points.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

    if (points.length === 0) {
      throw new Error("Parsed points length is 0");
    }

    if (interval === "1wk" && dividendList.length > 0) {
      for (const div of dividendList) {
        let matchedBar: ServerHistoryPoint | null = null;
        for (let i = points.length - 1; i >= 0; i--) {
          if (typeof points[i].time === "string" && String(points[i].time) <= div.date) {
            matchedBar = points[i];
            break;
          }
        }
        if (matchedBar) {
          matchedBar.dividend = (matchedBar.dividend || 0) + div.amount;
        }
      }
    }

    const latestPrice = chartResult.metaPrice;
    const metaMarketTime = chartResult.metaTime ? new Date(chartResult.metaTime) : null;

    if (latestPrice && points.length > 0 && metaMarketTime) {
      const lastPoint = points[points.length - 1];
      if (interval === "15m" && typeof lastPoint.time === "number") {
        const metaBucket = Math.floor(Math.floor(metaMarketTime.getTime() / 1000) / 900) * 900;
        if (metaBucket > lastPoint.time && metaBucket - lastPoint.time <= 8 * 3600) {
          points.push({
            time: metaBucket,
            open: lastPoint.close,
            high: Math.max(lastPoint.close, latestPrice),
            low: Math.min(lastPoint.close, latestPrice),
            close: latestPrice,
            volume: 0,
          });
        } else if (metaBucket >= lastPoint.time) {
          lastPoint.close = latestPrice;
          if (lastPoint.high < latestPrice) lastPoint.high = latestPrice;
          if (lastPoint.low > latestPrice) lastPoint.low = latestPrice;
        }
      } else if (typeof lastPoint.time === "string") {
        const quoteDateWib = toWibDateString(metaMarketTime);
        if (quoteDateWib > lastPoint.time) {
          points.push({
            time: quoteDateWib,
            open: latestPrice,
            high: latestPrice,
            low: latestPrice,
            close: latestPrice,
            volume: 0,
          });
        } else if (quoteDateWib === lastPoint.time) {
          lastPoint.close = latestPrice;
          if (lastPoint.high < latestPrice) lastPoint.high = latestPrice;
          if (lastPoint.low > latestPrice) lastPoint.low = latestPrice;
        }
      }
    }

    historyCache.set(cacheKey, { data: points, cachedAt: now, wibDate: todayWib });
    return { points, isFallback: false };
  } catch (error) {
    console.error(`[MarketServer] Failed to fetch history for ${ticker} from Yahoo:`, error);
    return { points: [], isFallback: true };
  }
}

/**
 * Pencarian emiten IDX (menggabungkan 9 watchlist kurasi + pencarian .JK via Yahoo Search / direct ticker lookup).
 */
export async function searchIdxStocksServer(
  rawQuery: string,
  provider: string
): Promise<ServerStockSearchItem[]> {
  const q = rawQuery.trim();
  if (!q) return [];
  const lower = q.toLowerCase();
  const upper = q.toUpperCase();

  const curatedMatches: ServerStockSearchItem[] = STOCKS_DATA.filter(
    (s) =>
      s.ticker.toLowerCase().includes(lower) ||
      s.name.toLowerCase().includes(lower) ||
      s.sector.toLowerCase().includes(lower)
  ).map((s) => ({
    ticker: s.ticker,
    name: s.name,
    sector: s.sector,
    isDefaultWatchlist: true,
  }));

  if (provider !== "yahoo") {
    return curatedMatches;
  }

  const seen = new Set(curatedMatches.map((m) => m.ticker));
  const combined = [...curatedMatches];

  try {
    const yahooItems = await fetchYahooSearchCached(q);
    for (const item of yahooItems) {
      if (!seen.has(item.symbol)) {
        seen.add(item.symbol);
        combined.push({
          ticker: item.symbol,
          name: item.name,
          sector: localizeYahooSector(item.sector),
          isDefaultWatchlist: false,
        });
      }
    }

    // Jika pengguna mengetik kode 4 huruf persis dan belum muncul di search, verifikasi langsung via yf.quote
    if (isValidIdxTickerFormat(upper) && !seen.has(upper)) {
      const directQuotes = await getBatchQuotesServer([upper]);
      const match = directQuotes[upper];
      if (match && !match.isFallback) {
        combined.unshift({
          ticker: match.ticker,
          name: match.name,
          isDefaultWatchlist: false,
        });
      }
    }
  } catch (error) {
    console.warn(`[MarketServer] Search failed for "${q}":`, error);
  }

  return combined.slice(0, 12);
}

function buildDeepFundamentalExtension(params: {
  ticker: string;
  sector: string;
  isLive: boolean;
  liveProfile?: YahooProfileCachedResult;
  financialCurrency?: string;
  marketCapTrillion?: number;
  usdIdrRate?: number;
}) {
  const cf = params.liveProfile?.cashFlowBalance;
  const annuals = params.liveProfile?.annualStatements ?? [];
  const latestAnnual = annuals.length > 0 ? annuals[annuals.length - 1] : undefined;
  const priorAnnual = annuals.length > 1 ? annuals[annuals.length - 2] : undefined;
  const isFinancial = isFinancialIdxSector(params.sector);

  const operatingCashFlow = cf?.operatingCashFlow ?? latestAnnual?.operatingCashFlow;
  const freeCashFlow = cf?.freeCashFlow ?? latestAnnual?.freeCashFlow;
  const netCash =
    cf?.netCash ??
    (latestAnnual?.cashAndCashEquivalents !== undefined && latestAnnual?.totalDebt !== undefined
      ? latestAnnual.cashAndCashEquivalents - latestAnnual.totalDebt
      : undefined);

  const currentRatio = isFinancial
    ? undefined
    : cf?.currentRatio ??
      (latestAnnual?.currentAssets !== undefined &&
      latestAnnual?.currentLiabilities !== undefined &&
      latestAnnual.currentLiabilities > 0
        ? Number((latestAnnual.currentAssets / latestAnnual.currentLiabilities).toFixed(2))
        : undefined);

  const grossMarginPct = isFinancial
    ? undefined
    : cf?.grossMarginPct ??
      (latestAnnual?.grossProfit !== undefined &&
      latestAnnual?.totalRevenue !== undefined &&
      latestAnnual.totalRevenue > 0
        ? Number(((latestAnnual.grossProfit / latestAnnual.totalRevenue) * 100).toFixed(2))
        : undefined);

  const fcfYieldRaw = computeFcfYieldPct({
    freeCashFlow,
    financialCurrency: params.financialCurrency,
    usdIdrRate: params.usdIdrRate,
    marketCapTrillionIdr: params.marketCapTrillion,
  });
  const fcfYieldPct = fcfYieldRaw !== null ? fcfYieldRaw : undefined;

  const fallbackAnnualNetIncome =
    latestAnnual?.netIncome ??
    params.liveProfile?.financialHistoryAnnual?.[
      (params.liveProfile.financialHistoryAnnual?.length ?? 0) - 1
    ]?.netIncome;

  const accrualRaw = computeAccrualRatio(operatingCashFlow, fallbackAnnualNetIncome);
  const accrualRatio = accrualRaw !== null ? accrualRaw : undefined;

  const piotroski =
    cf || annuals.length > 0
      ? computePiotroskiFScore({
          ticker: params.ticker,
          sector: params.sector,
          isLive: params.isLive,
          ttmRoaPct: cf?.returnOnAssetsPct,
          ttmOperatingCashFlow: cf?.operatingCashFlow,
          ttmNetIncome: fallbackAnnualNetIncome,
          current: latestAnnual,
          prior: priorAnnual,
        })
      : undefined;

  return {
    ...(operatingCashFlow !== undefined ? { operatingCashFlow } : {}),
    ...(freeCashFlow !== undefined ? { freeCashFlow } : {}),
    ...(netCash !== undefined ? { netCash } : {}),
    ...(currentRatio !== undefined ? { currentRatio } : {}),
    ...(cf?.evToEbitda !== undefined ? { evToEbitda: cf.evToEbitda } : {}),
    ...(grossMarginPct !== undefined ? { grossMarginPct } : {}),
    ...(cf?.operatingMarginPct !== undefined ? { operatingMarginPct: cf.operatingMarginPct } : {}),
    ...(cf?.returnOnAssetsPct !== undefined ? { returnOnAssetsPct: cf.returnOnAssetsPct } : {}),
    ...(fcfYieldPct !== undefined ? { fcfYieldPct } : {}),
    ...(accrualRatio !== undefined ? { accrualRatio } : {}),
    ...(piotroski ? { piotroski } : {}),
  };
}

/**
 * Mengambil profil & metrik emiten untuk 9 saham kurasi maupun saham IDX kustom.
 */
export async function getStockProfileServer(
  rawTicker: string,
  provider: string
): Promise<ServerStockProfile | null> {
  const ticker = rawTicker.trim().toUpperCase();
  const curated = STOCKS_DATA.find((s) => s.ticker === ticker);

  if (curated) {
    if (provider !== "yahoo") {
      return {
        ticker: curated.ticker,
        name: curated.name,
        sector: curated.sector,
        subsector: curated.subsector,
        hasCuratedBands: true,
        isLive: false,
        currentPrice: curated.currentPrice,
        changePercent: curated.change1D,
        peRatio: curated.peRatio,
        pbvRatio: curated.pbvRatio,
        eps: curated.currentPrice / curated.peRatio,
        bvps: curated.currentPrice / curated.pbvRatio,
        dividendYield: curated.dividendYield,
        marketCapTrillion: curated.marketCapTrillion,
        financialCurrency: "IDR",
        roe: curated.roe,
        der: curated.der,
        payoutRatio: curated.payoutRatio,
        historicalPeMean: curated.historicalPeMean,
        peSd1Plus: curated.peSd1Plus,
        peSd1Minus: curated.peSd1Minus,
        peSd2Plus: curated.peSd2Plus,
        peSd2Minus: curated.peSd2Minus,
        description: curated.description,
        strengths: curated.strengths,
        risks: curated.risks,
        epistemic: createEpistemicMeta({
          tier: "model_estimate",
          sourceLabel: "Acuan Riset StocksSense",
          methodNote: "Mode data ilustrasi (profil kurasi & metrik statis)",
        }),
      };
    }

    const [quotesRes, profileRes] = await Promise.allSettled([
      getBatchQuotesServer([ticker]),
      fetchYahooProfileCached(`${ticker}.JK`),
    ]);
    const quotes = quotesRes.status === "fulfilled" ? quotesRes.value : {};
    const liveProfile = profileRes.status === "fulfilled" ? profileRes.value : undefined;
    const q = quotes[ticker];
    const isLive = Boolean(q && !q.isFallback);
    const resolvedCurrency = liveProfile?.financialCurrency ?? q?.financialCurrency ?? "IDR";
    const resolvedMarketCap =
      isLive && q?.marketCapTrillion ? q.marketCapTrillion : curated.marketCapTrillion;
    const deepMetrics = buildDeepFundamentalExtension({
      ticker: curated.ticker,
      sector: curated.sector,
      isLive,
      liveProfile,
      financialCurrency: resolvedCurrency,
      marketCapTrillion: resolvedMarketCap,
      usdIdrRate: usdIdrCache?.data,
    });

    return {
      ticker: curated.ticker,
      name: curated.name,
      sector: curated.sector,
      subsector: curated.subsector,
      hasCuratedBands: true,
      isLive,
      currentPrice: q?.price ?? curated.currentPrice,
      changePercent: q?.changePercent ?? curated.change1D,
      peRatio: isLive && q?.peRatio ? q.peRatio : curated.peRatio,
      pbvRatio: isLive && q?.pbvRatio ? q.pbvRatio : curated.pbvRatio,
      eps: isLive && q?.eps ? q.eps : curated.currentPrice / curated.peRatio,
      bvps: isLive && q?.bvps ? q.bvps : curated.currentPrice / curated.pbvRatio,
      dividendYield:
        isLive && q?.dividendYield !== undefined ? q.dividendYield : curated.dividendYield,
      marketCapTrillion: resolvedMarketCap,
      financialCurrency: resolvedCurrency,
      roe: isLive && liveProfile?.roe !== undefined ? liveProfile.roe : isLive && q?.roe !== undefined ? q.roe : curated.roe,
      der: isLive && liveProfile?.der !== undefined ? liveProfile.der : isLive && q?.der !== undefined ? q.der : curated.der,
      payoutRatio:
        isLive && liveProfile?.payoutRatio !== undefined
          ? liveProfile.payoutRatio
          : curated.payoutRatio,
      hasLiveRoe: Boolean(isLive && (liveProfile?.roe !== undefined || q?.roe !== undefined)),
      hasLiveDer: Boolean(isLive && (liveProfile?.der !== undefined || q?.der !== undefined)),
      hasLivePayout: Boolean(isLive && liveProfile?.payoutRatio !== undefined),
      historicalPeMean: curated.historicalPeMean,
      peSd1Plus: curated.peSd1Plus,
      peSd1Minus: curated.peSd1Minus,
      peSd2Plus: curated.peSd2Plus,
      peSd2Minus: curated.peSd2Minus,
      description: curated.description,
      strengths: curated.strengths,
      risks: curated.risks,
      financialHistoryAnnual: liveProfile?.financialHistoryAnnual,
      financialHistoryQuarterly: liveProfile?.financialHistoryQuarterly,
      ...deepMetrics,
      analystConsensus: liveProfile?.analystConsensus,
      calendarEvents: liveProfile?.calendarEvents,
      epistemic: createEpistemicMeta({
        tier: isLive ? "verified_live" : "model_estimate",
        sourceLabel: isLive ? "Yahoo Finance + Kurasi StocksSense" : "Acuan Riset StocksSense",
        methodNote: isLive
          ? "Metrik live Yahoo Finance dipadukan dengan pita historis kurasi (fallback otomatis per field jika Yahoo tidak menyediakan)."
          : "Menggunakan profil acuan kurasi karena kutipan live tidak tersedia.",
      }),
    };
  }

  // Emiten kustom di luar 9 saham kurasi: wajib valid format 4 huruf dan mode Yahoo aktif
  if (provider !== "yahoo" || !isValidIdxTickerFormat(ticker)) {
    return null;
  }

  const [quotesRes, profileRes] = await Promise.allSettled([
    getBatchQuotesServer([ticker]),
    fetchYahooProfileCached(`${ticker}.JK`),
  ]);

  const quoteMap = quotesRes.status === "fulfilled" ? quotesRes.value : {};
  const q = quoteMap[ticker];
  if (!q || q.isFallback || q.price <= 0) {
    return null;
  }

  const profileMeta: YahooProfileCachedResult =
    profileRes.status === "fulfilled" ? profileRes.value : {};
  const localizedSector = localizeYahooSector(profileMeta.sector) || "Bursa Efek Indonesia";
  const resolvedCurrency = profileMeta.financialCurrency ?? q.financialCurrency;
  const deepMetrics = buildDeepFundamentalExtension({
    ticker: q.ticker,
    sector: localizedSector,
    isLive: true,
    liveProfile: profileMeta,
    financialCurrency: resolvedCurrency,
    marketCapTrillion: q.marketCapTrillion,
    usdIdrRate: usdIdrCache?.data,
  });

  return {
    ticker: q.ticker,
    name: q.name,
    sector: localizedSector,
    subsector: profileMeta.industry || "Saham Tercatat BEI",
    hasCuratedBands: false,
    isLive: true,
    currentPrice: q.price,
    changePercent: q.changePercent,
    peRatio: q.peRatio,
    pbvRatio: q.pbvRatio,
    eps: q.eps,
    bvps: q.bvps,
    dividendYield: q.dividendYield,
    marketCapTrillion: q.marketCapTrillion,
    financialCurrency: resolvedCurrency,
    roe: profileMeta.roe,
    der: profileMeta.der,
    payoutRatio: profileMeta.payoutRatio,
    hasLiveRoe: profileMeta.roe !== undefined,
    hasLiveDer: profileMeta.der !== undefined,
    hasLivePayout: profileMeta.payoutRatio !== undefined,
    description:
      profileMeta.description ||
      `Profil emiten ${q.name} (${q.ticker}.JK) pada Bursa Efek Indonesia melalui Yahoo Finance.`,
    strengths: [],
    risks: [],
    financialHistoryAnnual: profileMeta.financialHistoryAnnual,
    financialHistoryQuarterly: profileMeta.financialHistoryQuarterly,
    ...deepMetrics,
    analystConsensus: profileMeta.analystConsensus,
    calendarEvents: profileMeta.calendarEvents,
    epistemic: createEpistemicMeta({
      tier: "verified_live",
      sourceLabel: "Yahoo Finance",
      methodNote: "Profil fundamental & kutipan emiten kustom langsung dari Yahoo Finance.",
    }),
  };
}

// ==============================================================================
// IDX30 / LQ45 Quantitative Screener Server Fetcher
// ==============================================================================

const SCREENER_CACHE_TTL_MS = 2 * 60 * 1000;
const screenerCache = new Map<
  IdxUniverseId,
  { rows: ScreenerStockRow[]; isFallback: boolean; cachedAt: number }
>();

/**
 * Mengambil seluruh baris Quantitative Screener untuk semesta IDX30 (30) atau LQ45 (45).
 * Menggunakan batch paralel Yahoo Finance + cache 2 menit agar sangat cepat (<500ms).
 */
export async function getScreenerUniverseServer(
  universe: IdxUniverseId,
  provider: string
): Promise<{ rows: ScreenerStockRow[]; isFallback: boolean }> {
  const entries = getIdxUniverseEntries(universe);
  const curatedByTicker = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));

  const buildIllustrativeRows = (): ScreenerStockRow[] =>
    entries.map((entry) => {
      const curated = curatedByTicker.get(entry.ticker);
      return buildScreenerRow({
        ticker: entry.ticker,
        name: entry.name,
        sector: entry.sector,
        inIdx30: entry.inIdx30,
        price: curated?.currentPrice ?? entry.fallback.price,
        changePercent: curated?.change1D ?? entry.fallback.changePercent,
        marketCapTrillion: curated?.marketCapTrillion ?? entry.fallback.marketCapTrillion,
        peRatio: curated?.peRatio ?? entry.fallback.peRatio,
        pbvRatio: curated?.pbvRatio ?? entry.fallback.pbvRatio,
        roe: curated?.roe ?? entry.fallback.roe,
        der: curated?.der ?? entry.fallback.der,
        dividendYield: curated?.dividendYield ?? entry.fallback.dividendYield,
        historicalPeMean: curated?.historicalPeMean,
        isLive: false,
      });
    });

  if (provider !== "yahoo") {
    return { rows: buildIllustrativeRows(), isFallback: true };
  }

  const now = Date.now();
  const cached = screenerCache.get(universe);
  if (cached && now - cached.cachedAt < SCREENER_CACHE_TTL_MS && cached.rows.length > 0) {
    return { rows: cached.rows, isFallback: cached.isFallback };
  }

  // Bagi menjadi 2 batch paralel (maks ~23 emiten per call) dan perluas enrichment profil ROE/DER >12 emiten
  const allTickers = entries.map((e) => e.ticker);
  const mid = Math.ceil(allTickers.length / 2);
  const batches = [allTickers.slice(0, mid), allTickers.slice(mid)].filter((b) => b.length > 0);

  const settled = await Promise.allSettled(
    batches.map((b) => getBatchQuotesServer(b, { maxProfileEnrich: b.length }))
  );
  const mergedQuotes: Record<string, ServerQuoteItem> = {};
  for (const res of settled) {
    if (res.status === "fulfilled") {
      Object.assign(mergedQuotes, res.value);
    }
  }

  // Pastikan seluruh emiten live di LQ45/IDX30 yang belum sempat ter-enrich mendapat lookup profil
  await enrichLiveProfileMetaForQuotes(mergedQuotes, allTickers, {
    maxProfileEnrich: allTickers.length,
    now,
  });

  let liveCount = 0;
  const rows: ScreenerStockRow[] = entries.map((entry) => {
    const q = mergedQuotes[entry.ticker];
    const curated = curatedByTicker.get(entry.ticker);
    const isLive = Boolean(q && !q.isFallback && q.price > 0);
    if (isLive) liveCount += 1;

    const price = isLive ? q.price : curated?.currentPrice ?? entry.fallback.price;
    const changePercent = isLive ? q.changePercent : curated?.change1D ?? entry.fallback.changePercent;
    const marketCapTrillion =
      isLive && q.marketCapTrillion && q.marketCapTrillion > 0
        ? q.marketCapTrillion
        : curated?.marketCapTrillion ?? entry.fallback.marketCapTrillion;
    const peRatio = isLive ? q.peRatio : curated?.peRatio ?? entry.fallback.peRatio;
    const pbvRatio = isLive ? q.pbvRatio : curated?.pbvRatio ?? entry.fallback.pbvRatio;
    const eps = isLive ? q.eps : undefined;
    const bvps = isLive ? q.bvps : undefined;
    const dividendYield =
      isLive && q.dividendYield !== undefined
        ? q.dividendYield
        : curated?.dividendYield ?? entry.fallback.dividendYield;

    // ROE & DER: prioritaskan hasil live Yahoo quote/profileSummaryCache, fallback ke acuan semesta bila belum hangat
    const cachedMeta = profileSummaryCache.get(entry.ticker)?.data;
    const liveRoe = isLive ? q.roe ?? cachedMeta?.roe : undefined;
    const liveDer = isLive ? q.der ?? cachedMeta?.der : undefined;
    const hasLiveRoe = Boolean(isLive && (q.hasLiveRoe || cachedMeta?.roe !== undefined));
    const hasLiveDer = Boolean(isLive && (q.hasLiveDer || cachedMeta?.der !== undefined));
    const roe = (hasLiveRoe ? liveRoe : undefined) ?? curated?.roe ?? entry.fallback.roe;
    const der = (hasLiveDer ? liveDer : undefined) ?? curated?.der ?? entry.fallback.der;

    return buildScreenerRow({
      ticker: entry.ticker,
      name: isLive && q.name ? q.name : entry.name,
      sector: entry.sector,
      inIdx30: entry.inIdx30,
      price,
      changePercent,
      marketCapTrillion,
      peRatio,
      pbvRatio,
      eps,
      bvps,
      roe,
      der,
      hasLiveRoe,
      hasLiveDer,
      dividendYield,
      historicalPeMean: curated?.historicalPeMean,
      isLive,
    });
  });

  const isFallback = liveCount === 0;
  if (!isFallback) {
    screenerCache.set(universe, { rows, isFallback: false, cachedAt: now });
  }
  return { rows, isFallback };
}

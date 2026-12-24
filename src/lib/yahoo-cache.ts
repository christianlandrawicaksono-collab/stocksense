/**
 * Lapisan cache lintas-instance menggunakan Next.js 16 Cache Components ("use cache" + cacheLife).
 * Memastikan panggilan ke Yahoo Finance dan RSS berita terbagi antar pemanggilan Vercel Serverless.
 * Catatan penting: fungsi di modul ini melempar Error bila gagal agar hasil kosong/error TIDAK ikut ter-cache.
 */

import { cacheLife } from "next/cache";
import YahooFinance from "yahoo-finance2";
import { generateWithGeminiFallback } from "./gemini-client";
import { buildMarketBriefPrompt } from "./news-brief";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

export async function fetchYahooQuotesCached(symbolsKey: string): Promise<Record<string, unknown>[]> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });

  const symbols = symbolsKey.split(",").filter(Boolean);
  if (symbols.length === 0) {
    throw new Error("Empty symbols list");
  }

  const quotes = await yf.quote(symbols);
  const list = Array.isArray(quotes) ? quotes : [quotes];
  if (!list || list.length === 0) {
    throw new Error(`No quotes returned for ${symbolsKey}`);
  }

  return JSON.parse(JSON.stringify(list)) as Record<string, unknown>[];
}

export async function fetchYahooChartCached(
  symbol: string,
  period1: string,
  interval: "15m" | "1d" | "1wk",
  includeDividends: boolean,
  todayWib: string
): Promise<{
  quotes: Record<string, unknown>[];
  dividends: { date: string; amount: number }[];
  metaPrice: number | null;
  metaTime: string | null;
}> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  void todayWib; // Menjamin kunci cache terikat ke tanggal WIB hari ini

  const chartResult = await yf.chart(
    symbol,
    includeDividends ? { period1, interval, events: "div" } : { period1, interval }
  );

  if (!chartResult || !chartResult.quotes || chartResult.quotes.length === 0) {
    throw new Error(`No chart data returned for ${symbol}`);
  }

  const dividends =
    includeDividends && chartResult.events?.dividends
      ? chartResult.events.dividends.map((d) => ({
          date: new Date(d.date).toISOString(),
          amount: d.amount,
        }))
      : [];

  const metaPrice =
    typeof chartResult.meta?.regularMarketPrice === "number" &&
    chartResult.meta.regularMarketPrice > 0
      ? chartResult.meta.regularMarketPrice
      : null;

  const metaTime = chartResult.meta?.regularMarketTime
    ? new Date(chartResult.meta.regularMarketTime).toISOString()
    : null;

  return {
    quotes: JSON.parse(JSON.stringify(chartResult.quotes)) as Record<string, unknown>[],
    dividends,
    metaPrice,
    metaTime,
  };
}

export interface YahooFinancialPeriodItem {
  periodLabel: string;
  revenue: number;
  netIncome: number;
  netMarginPct: number;
}

export interface YahooAnnualStatementSnapshot {
  fiscalYear: number;
  endDate: string;
  totalRevenue?: number;
  grossProfit?: number;
  netIncome?: number;
  totalAssets?: number;
  currentAssets?: number;
  currentLiabilities?: number;
  longTermDebt?: number;
  totalDebt?: number;
  cashAndCashEquivalents?: number;
  shares?: number;
  operatingCashFlow?: number;
  freeCashFlow?: number;
}

export interface YahooCashFlowBalanceMetrics {
  operatingCashFlow?: number;
  freeCashFlow?: number;
  totalCash?: number;
  totalDebt?: number;
  netCash?: number;
  currentRatio?: number;
  evToEbitda?: number;
  enterpriseValue?: number;
  grossMarginPct?: number;
  operatingMarginPct?: number;
  returnOnAssetsPct?: number;
}

export interface YahooAnalystConsensus {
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

export interface YahooCalendarEventsData {
  nextEarningsDate?: string;
  exDividendDate?: string;
  dividendDate?: string;
}

export interface YahooProfileCachedResult {
  sector?: string;
  industry?: string;
  description?: string;
  roe?: number;
  der?: number;
  payoutRatio?: number;
  financialCurrency?: string;
  financialHistoryAnnual?: YahooFinancialPeriodItem[];
  financialHistoryQuarterly?: YahooFinancialPeriodItem[];
  cashFlowBalance?: YahooCashFlowBalanceMetrics;
  annualStatements?: YahooAnnualStatementSnapshot[];
  analystConsensus?: YahooAnalystConsensus;
  calendarEvents?: YahooCalendarEventsData;
}

function toFiniteNumber(raw: unknown): number | undefined {
  return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined;
}

function toIsoDateOnly(raw: unknown): string | undefined {
  if (!raw) return undefined;
  const d = raw instanceof Date ? raw : new Date(String(raw));
  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

function parseAnnualFundamentalsTimeSeries(rawList: unknown): YahooAnnualStatementSnapshot[] {
  if (!Array.isArray(rawList)) return [];
  const byYear = new Map<number, YahooAnnualStatementSnapshot>();

  for (const row of rawList) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const rawDate = rec.date;
    const d = rawDate instanceof Date ? rawDate : rawDate ? new Date(String(rawDate)) : null;
    if (!d || Number.isNaN(d.getTime())) continue;

    const fiscalYear = d.getUTCFullYear();
    const endDate = d.toISOString().slice(0, 10);
    const existing = byYear.get(fiscalYear) ?? { fiscalYear, endDate };
    if (endDate > existing.endDate) {
      existing.endDate = endDate;
    }

    const totalRevenue = toFiniteNumber(rec.totalRevenue) ?? existing.totalRevenue;
    const grossProfit = toFiniteNumber(rec.grossProfit) ?? existing.grossProfit;
    const netIncome = toFiniteNumber(rec.netIncome) ?? existing.netIncome;
    const totalAssets = toFiniteNumber(rec.totalAssets) ?? existing.totalAssets;
    const currentAssets = toFiniteNumber(rec.currentAssets) ?? existing.currentAssets;
    const currentLiabilities = toFiniteNumber(rec.currentLiabilities) ?? existing.currentLiabilities;
    const longTermDebt =
      toFiniteNumber(rec.longTermDebt) ??
      toFiniteNumber(rec.longTermDebtAndCapitalLeaseObligation) ??
      existing.longTermDebt;
    const totalDebt = toFiniteNumber(rec.totalDebt) ?? existing.totalDebt;
    const cashAndCashEquivalents =
      toFiniteNumber(rec.cashAndCashEquivalents) ??
      toFiniteNumber(rec.cashCashEquivalentsAndShortTermInvestments) ??
      existing.cashAndCashEquivalents;
    const shares =
      toFiniteNumber(rec.ordinarySharesNumber) ??
      toFiniteNumber(rec.dilutedAverageShares) ??
      toFiniteNumber(rec.basicAverageShares) ??
      existing.shares;
    const operatingCashFlow =
      toFiniteNumber(rec.operatingCashFlow) ??
      toFiniteNumber(rec.cashFlowFromContinuingOperatingActivities) ??
      existing.operatingCashFlow;
    const freeCashFlow = toFiniteNumber(rec.freeCashFlow) ?? existing.freeCashFlow;

    byYear.set(fiscalYear, {
      fiscalYear,
      endDate: existing.endDate,
      ...(totalRevenue !== undefined ? { totalRevenue } : {}),
      ...(grossProfit !== undefined ? { grossProfit } : {}),
      ...(netIncome !== undefined ? { netIncome } : {}),
      ...(totalAssets !== undefined ? { totalAssets } : {}),
      ...(currentAssets !== undefined ? { currentAssets } : {}),
      ...(currentLiabilities !== undefined ? { currentLiabilities } : {}),
      ...(longTermDebt !== undefined ? { longTermDebt } : {}),
      ...(totalDebt !== undefined ? { totalDebt } : {}),
      ...(cashAndCashEquivalents !== undefined ? { cashAndCashEquivalents } : {}),
      ...(shares !== undefined ? { shares } : {}),
      ...(operatingCashFlow !== undefined ? { operatingCashFlow } : {}),
      ...(freeCashFlow !== undefined ? { freeCashFlow } : {}),
    });
  }

  return Array.from(byYear.values())
    .filter(
      (s) =>
        s.totalRevenue !== undefined ||
        s.netIncome !== undefined ||
        s.totalAssets !== undefined ||
        s.operatingCashFlow !== undefined
    )
    .sort((a, b) => a.fiscalYear - b.fiscalYear)
    .slice(-4);
}

function parseIncomeStatements(
  rawList: unknown,
  mode: "annual" | "quarterly"
): YahooFinancialPeriodItem[] {
  if (!Array.isArray(rawList)) return [];
  const parsed: { ts: number; item: YahooFinancialPeriodItem }[] = [];

  for (const row of rawList) {
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const revenue = toFiniteNumber(rec.totalRevenue);
    const netIncome = toFiniteNumber(rec.netIncome);
    if (revenue === undefined || revenue <= 0 || netIncome === undefined) continue;

    const rawDate = rec.endDate;
    const d = rawDate instanceof Date ? rawDate : rawDate ? new Date(String(rawDate)) : null;
    if (!d || Number.isNaN(d.getTime())) continue;

    const year = d.getUTCFullYear();
    const quarter = Math.floor(d.getUTCMonth() / 3) + 1;
    const periodLabel = mode === "annual" ? `FY${year}` : `Q${quarter} '${String(year).slice(-2)}`;
    const netMarginPct = Number(((netIncome / revenue) * 100).toFixed(1));

    parsed.push({
      ts: d.getTime(),
      item: {
        periodLabel,
        revenue,
        netIncome,
        netMarginPct,
      },
    });
  }

  return parsed
    .sort((a, b) => a.ts - b.ts)
    .slice(-4)
    .map((entry) => entry.item);
}

export async function fetchYahooProfileCached(symbol: string): Promise<YahooProfileCachedResult> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 3600 });

  const quoteSummaryTask = (async () => {
    try {
      return (await yf.quoteSummary(symbol, {
        modules: [
          "assetProfile",
          "financialData",
          "summaryDetail",
          "defaultKeyStatistics",
          "incomeStatementHistory",
          "incomeStatementHistoryQuarterly",
          "recommendationTrend",
          "calendarEvents",
        ],
      })) as unknown as Record<string, unknown>;
    } catch {
      // Fallback defensif ke 3 modul inti apabila salah satu modul tambahan tidak didukung emiten tertentu
      return (await yf.quoteSummary(symbol, {
        modules: ["assetProfile", "financialData", "summaryDetail"],
      })) as unknown as Record<string, unknown>;
    }
  })();

  const timeSeriesTask = (async (): Promise<YahooAnnualStatementSnapshot[]> => {
    try {
      const rawSeries = await yf.fundamentalsTimeSeries(symbol, {
        period1: "2021-01-01",
        type: "annual",
        module: "all",
      });
      return parseAnnualFundamentalsTimeSeries(rawSeries);
    } catch {
      // Tetap lanjut dengan data quoteSummary bila time-series tahunan tidak tersedia / rate-limited
      return [];
    }
  })();

  const [qs, annualStatements] = await Promise.all([quoteSummaryTask, timeSeriesTask]);

  if (!qs) {
    throw new Error(`No profile returned for ${symbol}`);
  }

  const assetProfile = (qs.assetProfile as Record<string, unknown> | undefined) ?? {};
  const financialData = (qs.financialData as Record<string, unknown> | undefined) ?? {};
  const summaryDetail = (qs.summaryDetail as Record<string, unknown> | undefined) ?? {};
  const defaultKeyStatistics =
    (qs.defaultKeyStatistics as Record<string, unknown> | undefined) ?? {};

  const rawRoe = toFiniteNumber(financialData.returnOnEquity);
  const rawDer = toFiniteNumber(financialData.debtToEquity);
  const rawPayout = toFiniteNumber(summaryDetail.payoutRatio);
  const financialCurrency =
    typeof financialData.financialCurrency === "string"
      ? financialData.financialCurrency
      : undefined;

  const operatingCashFlow = toFiniteNumber(financialData.operatingCashflow);
  const freeCashFlow = toFiniteNumber(financialData.freeCashflow);
  const totalCash = toFiniteNumber(financialData.totalCash);
  const totalDebt = toFiniteNumber(financialData.totalDebt);
  const netCash =
    totalCash !== undefined && totalDebt !== undefined ? totalCash - totalDebt : undefined;
  const currentRatio = toFiniteNumber(financialData.currentRatio);
  const enterpriseValue = toFiniteNumber(defaultKeyStatistics.enterpriseValue);
  const rawEvToEbitda = toFiniteNumber(defaultKeyStatistics.enterpriseToEbitda);
  const evToEbitda =
    rawEvToEbitda !== undefined && rawEvToEbitda !== 0
      ? Number(rawEvToEbitda.toFixed(2))
      : undefined;
  const rawGrossProfits = toFiniteNumber(financialData.grossProfits);
  const rawGrossMargins = toFiniteNumber(financialData.grossMargins);
  const grossMarginPct =
    rawGrossMargins !== undefined && !(rawGrossMargins === 0 && rawGrossProfits === undefined)
      ? Number((rawGrossMargins * 100).toFixed(2))
      : undefined;
  const rawOpMargins = toFiniteNumber(financialData.operatingMargins);
  const operatingMarginPct =
    rawOpMargins !== undefined ? Number((rawOpMargins * 100).toFixed(2)) : undefined;
  const rawRoa = toFiniteNumber(financialData.returnOnAssets);
  const returnOnAssetsPct =
    rawRoa !== undefined ? Number((rawRoa * 100).toFixed(2)) : undefined;

  const cashFlowBalance: YahooCashFlowBalanceMetrics | undefined =
    operatingCashFlow !== undefined ||
    freeCashFlow !== undefined ||
    netCash !== undefined ||
    currentRatio !== undefined ||
    evToEbitda !== undefined ||
    grossMarginPct !== undefined ||
    returnOnAssetsPct !== undefined
      ? {
          ...(operatingCashFlow !== undefined ? { operatingCashFlow } : {}),
          ...(freeCashFlow !== undefined ? { freeCashFlow } : {}),
          ...(totalCash !== undefined ? { totalCash } : {}),
          ...(totalDebt !== undefined ? { totalDebt } : {}),
          ...(netCash !== undefined ? { netCash } : {}),
          ...(currentRatio !== undefined ? { currentRatio: Number(currentRatio.toFixed(2)) } : {}),
          ...(evToEbitda !== undefined ? { evToEbitda } : {}),
          ...(enterpriseValue !== undefined ? { enterpriseValue } : {}),
          ...(grossMarginPct !== undefined ? { grossMarginPct } : {}),
          ...(operatingMarginPct !== undefined ? { operatingMarginPct } : {}),
          ...(returnOnAssetsPct !== undefined ? { returnOnAssetsPct } : {}),
        }
      : undefined;

  const annualWrapper = qs.incomeStatementHistory as Record<string, unknown> | undefined;
  const quarterlyWrapper = qs.incomeStatementHistoryQuarterly as Record<string, unknown> | undefined;
  const rawAnnualHistory = parseIncomeStatements(annualWrapper?.incomeStatementHistory, "annual");
  const financialHistoryAnnual =
    rawAnnualHistory.length > 0
      ? rawAnnualHistory
      : annualStatements
          .filter(
            (s): s is YahooAnnualStatementSnapshot & { totalRevenue: number; netIncome: number } =>
              typeof s.totalRevenue === "number" &&
              s.totalRevenue > 0 &&
              typeof s.netIncome === "number"
          )
          .slice(-4)
          .map((s) => ({
            periodLabel: `FY${s.fiscalYear}`,
            revenue: s.totalRevenue,
            netIncome: s.netIncome,
            netMarginPct: Number(((s.netIncome / s.totalRevenue) * 100).toFixed(1)),
          }));
  const financialHistoryQuarterly = parseIncomeStatements(
    quarterlyWrapper?.incomeStatementHistory,
    "quarterly"
  );

  // Konsensus Analis & Target Harga
  const recWrapper = qs.recommendationTrend as Record<string, unknown> | undefined;
  const recList = Array.isArray(recWrapper?.trend)
    ? (recWrapper.trend as Record<string, unknown>[])
    : [];
  const currentTrend = recList.find((t) => t.period === "0m") ?? recList[0];

  const targetLow = toFiniteNumber(financialData.targetLowPrice);
  const targetMean = toFiniteNumber(financialData.targetMeanPrice);
  const targetHigh = toFiniteNumber(financialData.targetHighPrice);
  const analystCount = toFiniteNumber(financialData.numberOfAnalystOpinions);
  const recommendationKey =
    typeof financialData.recommendationKey === "string" &&
    financialData.recommendationKey !== "none"
      ? financialData.recommendationKey
      : undefined;

  const strongBuy = toFiniteNumber(currentTrend?.strongBuy) ?? 0;
  const buy = toFiniteNumber(currentTrend?.buy) ?? 0;
  const hold = toFiniteNumber(currentTrend?.hold) ?? 0;
  const sell = toFiniteNumber(currentTrend?.sell) ?? 0;
  const strongSell = toFiniteNumber(currentTrend?.strongSell) ?? 0;
  const hasTrendCounts = strongBuy + buy + hold + sell + strongSell > 0;
  const hasTargets =
    (targetMean !== undefined && targetMean > 0) ||
    (targetLow !== undefined && targetLow > 0) ||
    (targetHigh !== undefined && targetHigh > 0);

  const analystConsensus: YahooAnalystConsensus | undefined =
    hasTargets || hasTrendCounts || recommendationKey
      ? {
          targetLow: targetLow && targetLow > 0 ? targetLow : undefined,
          targetMean: targetMean && targetMean > 0 ? targetMean : undefined,
          targetHigh: targetHigh && targetHigh > 0 ? targetHigh : undefined,
          analystCount: analystCount && analystCount > 0 ? Math.round(analystCount) : undefined,
          recommendationKey,
          strongBuy,
          buy,
          hold,
          sell,
          strongSell,
        }
      : undefined;

  // Jadwal Earnings & Ex-Dividen
  const calWrapper = qs.calendarEvents as Record<string, unknown> | undefined;
  const earningsObj = calWrapper?.earnings as Record<string, unknown> | undefined;
  const earningsDates = Array.isArray(earningsObj?.earningsDate) ? earningsObj.earningsDate : [];
  const nextEarningsDate = toIsoDateOnly(earningsDates[0]);
  const exDividendDate =
    toIsoDateOnly(calWrapper?.exDividendDate) ?? toIsoDateOnly(summaryDetail.exDividendDate);
  const dividendDate = toIsoDateOnly(calWrapper?.dividendDate);

  const calendarEvents: YahooCalendarEventsData | undefined =
    nextEarningsDate || exDividendDate || dividendDate
      ? {
          nextEarningsDate,
          exDividendDate,
          dividendDate,
        }
      : undefined;

  return {
    sector: typeof assetProfile.sector === "string" ? assetProfile.sector : undefined,
    industry: typeof assetProfile.industry === "string" ? assetProfile.industry : undefined,
    description:
      typeof assetProfile.longBusinessSummary === "string"
        ? assetProfile.longBusinessSummary
        : undefined,
    roe: rawRoe !== undefined ? rawRoe * 100 : undefined,
    der: rawDer !== undefined ? rawDer / 100 : undefined,
    payoutRatio:
      rawPayout !== undefined && rawPayout >= 0 && rawPayout <= 3 ? rawPayout * 100 : undefined,
    financialCurrency,
    ...(financialHistoryAnnual.length > 0 ? { financialHistoryAnnual } : {}),
    ...(financialHistoryQuarterly.length > 0 ? { financialHistoryQuarterly } : {}),
    ...(cashFlowBalance ? { cashFlowBalance } : {}),
    ...(annualStatements.length > 0 ? { annualStatements } : {}),
    ...(analystConsensus ? { analystConsensus } : {}),
    ...(calendarEvents ? { calendarEvents } : {}),
  };
}

export async function fetchYahooSearchCached(query: string): Promise<
  {
    symbol: string;
    name: string;
    sector?: string;
  }[]
> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 600, expire: 3600 });

  const res = await yf.search(query, { quotesCount: 12, newsCount: 0 });
  const list = Array.isArray(res?.quotes) ? res.quotes : [];
  const items: { symbol: string; name: string; sector?: string }[] = [];

  for (const raw of list) {
    const rec = raw as unknown as Record<string, unknown>;
    const sym = typeof rec.symbol === "string" ? rec.symbol.toUpperCase() : "";
    if (!sym.endsWith(".JK")) continue;
    const clean = sym.replace(/\.JK$/, "");
    if (!/^[A-Z]{4}$/.test(clean)) continue;

    const name =
      (typeof rec.shortname === "string" && rec.shortname) ||
      (typeof rec.longname === "string" && rec.longname) ||
      clean;
    const sector = typeof rec.sector === "string" ? rec.sector : undefined;
    items.push({ symbol: clean, name, sector });
  }

  return items;
}

const RSS_CACHE_TTL_MS = 3 * 60 * 1000;
const RSS_FETCH_TIMEOUT_MS = 5000;
export const MAX_RSS_CACHE_ENTRIES = 64;

export interface RssTextCacheEntry {
  text: string;
  expiresAt: number;
}

const rssTextCache = new Map<string, RssTextCacheEntry>();
const rssInFlight = new Map<string, Promise<string>>();

/**
 * Menyimpan entry RSS ke Map cache berbatas ukuran:
 * membersihkan entry kadaluarsa lebih dulu, lalu mengevict entry paling lama tidak diakses (LRU).
 */
export function writeRssCacheEntry(
  cache: Map<string, RssTextCacheEntry>,
  url: string,
  text: string,
  ttlMs: number = RSS_CACHE_TTL_MS,
  maxEntries: number = MAX_RSS_CACHE_ENTRIES,
  nowMs: number = Date.now()
): void {
  if (maxEntries <= 0) {
    cache.clear();
    return;
  }

  for (const [key, entry] of cache.entries()) {
    if (entry.expiresAt <= nowMs) {
      cache.delete(key);
    }
  }

  cache.delete(url);
  while (cache.size >= maxEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey === undefined) break;
    cache.delete(oldestKey);
  }

  cache.set(url, { text, expiresAt: nowMs + ttlMs });
}

/**
 * Mengambil XML RSS dengan hard timeout 5 detik (mencakup fetch + body read)
 * dan cache in-memory 3 menit + LRU cap + request deduplication agar feed lambat
 * tidak pernah menggantung handler /api/news maupun /api/news/global.
 */
export async function fetchRssTextCached(url: string): Promise<string> {
  const now = Date.now();
  const cached = rssTextCache.get(url);
  if (cached && cached.expiresAt > now) {
    rssTextCache.delete(url);
    rssTextCache.set(url, cached);
    return cached.text;
  }

  const existing = rssInFlight.get(url);
  if (existing) {
    return existing;
  }

  const task = (async () => {
    const controller = new AbortController();
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error(`RSS timeout (${RSS_FETCH_TIMEOUT_MS}ms) for ${url}`));
      }, RSS_FETCH_TIMEOUT_MS);
    });

    try {
      const text = await Promise.race([
        (async () => {
          const res = await fetch(url, {
            headers: {
              "User-Agent": "Mozilla/5.0 (compatible; StocksSense/1.0)",
              Accept: "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
            },
            cache: "no-store",
            signal: controller.signal,
          });

          if (!res.ok) {
            throw new Error(`RSS HTTP ${res.status} for ${url}`);
          }

          const body = await res.text();
          if (!body || body.length < 50) {
            throw new Error(`Empty RSS body for ${url}`);
          }
          return body;
        })(),
        timeoutPromise,
      ]);

      writeRssCacheEntry(rssTextCache, url, text, RSS_CACHE_TTL_MS, MAX_RSS_CACHE_ENTRIES, Date.now());
      return text;
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      rssInFlight.delete(url);
    }
  })();

  rssInFlight.set(url, task);
  return task;
}

export async function fetchGeminiMarketBriefCached(
  headlinesDigest: string,
  macroDigest: string
): Promise<{ summary: string; model: string }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 900, expire: 1800 });

  const serverApiKey = process.env.GEMINI_API_KEY?.trim() || "";
  if (!serverApiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }

  const prompt = buildMarketBriefPrompt(headlinesDigest, macroDigest);

  const result = await generateWithGeminiFallback(
    [{ role: "user", parts: [{ text: prompt }] }],
    serverApiKey
  );

  if (!result.ok) {
    throw new Error(result.error);
  }

  return { summary: result.text, model: result.model };
}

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

  let qs: Record<string, unknown> | null = null;
  try {
    qs = (await yf.quoteSummary(symbol, {
      modules: [
        "assetProfile",
        "financialData",
        "summaryDetail",
        "incomeStatementHistory",
        "incomeStatementHistoryQuarterly",
        "recommendationTrend",
        "calendarEvents",
      ],
    })) as unknown as Record<string, unknown>;
  } catch {
    // Fallback defensif ke 3 modul inti apabila salah satu modul tambahan tidak didukung emiten tertentu
    qs = (await yf.quoteSummary(symbol, {
      modules: ["assetProfile", "financialData", "summaryDetail"],
    })) as unknown as Record<string, unknown>;
  }

  if (!qs) {
    throw new Error(`No profile returned for ${symbol}`);
  }

  const assetProfile = (qs.assetProfile as Record<string, unknown> | undefined) ?? {};
  const financialData = (qs.financialData as Record<string, unknown> | undefined) ?? {};
  const summaryDetail = (qs.summaryDetail as Record<string, unknown> | undefined) ?? {};

  const rawRoe = toFiniteNumber(financialData.returnOnEquity);
  const rawDer = toFiniteNumber(financialData.debtToEquity);
  const rawPayout = toFiniteNumber(summaryDetail.payoutRatio);
  const financialCurrency =
    typeof financialData.financialCurrency === "string"
      ? financialData.financialCurrency
      : undefined;

  const annualWrapper = qs.incomeStatementHistory as Record<string, unknown> | undefined;
  const quarterlyWrapper = qs.incomeStatementHistoryQuarterly as Record<string, unknown> | undefined;
  const financialHistoryAnnual = parseIncomeStatements(
    annualWrapper?.incomeStatementHistory,
    "annual"
  );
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
const rssTextCache = new Map<string, { text: string; expiresAt: number }>();
const rssInFlight = new Map<string, Promise<string>>();

/**
 * Mengambil XML RSS dengan hard timeout 5 detik (mencakup fetch + body read)
 * dan cache in-memory 3 menit + request deduplication agar feed lambat
 * tidak pernah menggantung handler /api/news maupun /api/news/global.
 */
export async function fetchRssTextCached(url: string): Promise<string> {
  const now = Date.now();
  const cached = rssTextCache.get(url);
  if (cached && cached.expiresAt > now) {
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

      rssTextCache.set(url, { text, expiresAt: Date.now() + RSS_CACHE_TTL_MS });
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

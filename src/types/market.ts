import type { EpistemicMeta } from "@/lib/epistemic";

export interface MarketTickerItem {
  symbol: string;
  name: string;
  value: string;
  change: number;
  isPositive: boolean;
  isFallback?: boolean;
  epistemic?: EpistemicMeta;
}

export type MacroCategory = 
  | "ALL"
  | "GLOBAL_MACRO"
  | "DOMESTIC_POLITICS"
  | "MONETARY_CURRENCY"
  | "COMMODITIES";

export type SentimentType = "BULLISH" | "BEARISH" | "NEUTRAL";

export interface StockFundamental {
  ticker: string;
  name: string;
  sector: string;
  subsector: string;
  currentPrice: number;
  change1D: number;
  marketCapTrillion: number;
  peRatio: number;
  historicalPeMean: number;
  peSd1Plus: number;
  peSd1Minus: number;
  peSd2Plus: number;
  peSd2Minus: number;
  pbvRatio: number;
  historicalPbvMean: number;
  roe: number;
  der: number;
  dividendYield: number;
  payoutRatio: number;
  description: string;
  strengths: string[];
  risks: string[];
}

export interface HistoricalDataPoint {
  date: string;
  price: number;
  dividend?: number;
}

export type LiveNewsCategory =
  | "MONETARY_CURRENCY"
  | "GLOBAL_MACRO"
  | "DOMESTIC_POLITICS"
  | "COMMODITIES"
  | "CORPORATE";

export interface LiveMarketNewsItem {
  id: string;
  title: string;
  link: string;
  publisher: string;
  sourceDomain?: string;
  imageUrl?: string;
  publishedAt: string;
  publishedWib: string;
  summary: string;
  category: LiveNewsCategory;
  sentiment: SentimentType;
  tickers: string[];
}


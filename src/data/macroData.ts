import { MarketTickerItem } from "../types/market";

export const LIVE_MARKET_TICKERS: MarketTickerItem[] = [
  { symbol: "IHSG", name: "Indeks Harga Saham Gabungan", value: "7.314,50", change: 0.62, isPositive: true },
  { symbol: "USD/IDR", name: "Kurs Rupiah", value: "15.820", change: -0.35, isPositive: true },
  { symbol: "BI-RATE", name: "Suku Bunga Acuan BI", value: "6,00%", change: 0.0, isPositive: true },
  { symbol: "BRENT", name: "Minyak Mentah Brent", value: "$74,80/bbl", change: 1.45, isPositive: true },
  { symbol: "NICKEL", name: "LME Nickel Cash", value: "$16.250/t", change: -0.80, isPositive: false },
  { symbol: "COAL", name: "Newcastle Coal", value: "$142,10/t", change: 0.95, isPositive: true },
  { symbol: "GOLD", name: "Emas Antam /gr", value: "Rp 1.510.000", change: 0.40, isPositive: true },
];

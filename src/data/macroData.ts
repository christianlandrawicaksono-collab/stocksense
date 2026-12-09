import { MarketTickerItem } from "../types/market";

export const LIVE_MARKET_TICKERS: MarketTickerItem[] = [
  { symbol: "IHSG", name: "Indeks Harga Saham Gabungan", value: "7.314,50", change: 0.62, isPositive: true },
  { symbol: "USD/IDR", name: "Kurs Rupiah", value: "15.820", change: -0.35, isPositive: true },
  { symbol: "US 10Y", name: "Imbal Hasil US Treasury 10Y", value: "4,25%", change: -0.45, isPositive: false },
  { symbol: "DXY", name: "Indeks Dolar AS (DXY)", value: "104,20", change: -0.22, isPositive: false },
  { symbol: "VIX", name: "Indeks Volatilitas CBOE (VIX)", value: "16,40", change: -1.8, isPositive: false },
  { symbol: "BI-RATE", name: "Suku Bunga Acuan BI", value: "6,00%", change: 0.0, isPositive: true },
  { symbol: "BRENT", name: "Minyak Mentah Brent", value: "$74,80/bbl", change: 1.45, isPositive: true },
  { symbol: "COAL", name: "Newcastle Coal", value: "$142,10/t", change: 0.95, isPositive: true },
  { symbol: "GOLD", name: "Emas Dunia COMEX", value: "$2.680,50/oz", change: 0.40, isPositive: true },
  { symbol: "S&P 500", name: "Indeks S&P 500 Amerika Serikat", value: "5.890,25", change: 0.54, isPositive: true },
];

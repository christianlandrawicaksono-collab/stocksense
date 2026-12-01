import { STOCKS_DATA } from "@/data/stocksData";
import type { EvaluatedPaperPortfolio, PaperPortfolioState } from "@/lib/paper-trading";

export interface EquityCurvePoint {
  index: number;
  label: string;
  ticker?: string;
  side?: "BUY" | "SELL";
  equityRp: number;
  peakEquityRp: number;
  drawdownPct: number; // <= 0
  deltaRp: number;
  kind: "INITIAL" | "TRADE" | "LIVE_MTM";
}

export interface SectorExposureSlice {
  id: string;
  label: string;
  valueRp: number;
  sharePct: number;
  color: string;
  isCash: boolean;
  tickers: string[];
}

export interface PaperPortfolioAnalytics {
  equityCurve: EquityCurvePoint[];
  maxDrawdownPct: number; // positive magnitude, e.g. 4.25 means -4.25% peak-to-trough
  currentDrawdownPct: number; // positive magnitude
  totalTradesCount: number;
  closedTradesCount: number;
  winCount: number;
  lossCount: number;
  winRatePct: number | null;
  grossProfitRp: number;
  grossLossRp: number;
  profitFactor: number | null;
  isInfiniteProfitFactor: boolean;
  avgWinRp: number | null;
  avgLossRp: number | null;
  payoffRatio: number | null;
  totalFeesPaidRp: number;
  bestTrade: { ticker: string; pnlRp: number } | null;
  worstTrade: { ticker: string; pnlRp: number } | null;
  exposureSlices: SectorExposureSlice[];
  investedPct: number;
  cashPct: number;
  concentrationWarning: string | null;
}

const CURATED_SECTOR_MAP = new Map(STOCKS_DATA.map((s) => [s.ticker, s.sector]));

const SECTOR_PALETTE = [
  "#2DD4BF", // StocksSense Teal
  "#22C55E", // Emerald
  "#38BDF8", // Sky
  "#F59E0B", // Amber
  "#A855F7", // Violet
  "#FB7185", // Rose
  "#818CF8", // Indigo
] as const;

const CASH_SLICE_COLOR = "#334155";

/**
 * Reconstructs equity curve, underwater drawdown, closed-trade KPIs (Win Rate, Profit Factor,
 * Payoff Ratio), total IDX brokerage/tax fees, and sector exposure slices from PaperPortfolioState.
 */
export function computePaperPortfolioAnalytics(
  state: PaperPortfolioState,
  evaluated: EvaluatedPaperPortfolio,
  sectorByTicker?: Record<string, string>
): PaperPortfolioAnalytics {
  const initialEquity = Math.max(1, state.initialCashRp);

  // History is stored newest-first; replay oldest -> newest for chronological equity curve
  const chronological = [...state.history].reverse();

  // Compute total fees paid and closed-trade metrics
  let totalFeesPaidRp = 0;
  let closedTradesCount = 0;
  let winCount = 0;
  let lossCount = 0;
  let grossProfitRp = 0;
  let grossLossRp = 0;
  let bestTrade: { ticker: string; pnlRp: number } | null = null;
  let worstTrade: { ticker: string; pnlRp: number } | null = null;

  const equityCurve: EquityCurvePoint[] = [];
  let runningEquity = initialEquity;
  let peakEquity = initialEquity;
  let maxDrawdownPct = 0;

  equityCurve.push({
    index: 0,
    label: "Modal Awal",
    equityRp: runningEquity,
    peakEquityRp: peakEquity,
    drawdownPct: 0,
    deltaRp: 0,
    kind: "INITIAL",
  });

  chronological.forEach((tr, idx) => {
    const fee = Number.isFinite(tr.feeRp) && tr.feeRp > 0 ? tr.feeRp : 0;
    totalFeesPaidRp += fee;

    let deltaRp = 0;
    if (tr.side === "BUY") {
      // Buying converts cash to equity at cost; immediate friction is brokerage buy fee
      deltaRp = -fee;
    } else {
      const realized =
        typeof tr.realizedPnlRp === "number" && Number.isFinite(tr.realizedPnlRp)
          ? tr.realizedPnlRp
          : -fee;
      deltaRp = realized;
      closedTradesCount += 1;

      if (realized > 0) {
        winCount += 1;
        grossProfitRp += realized;
      } else if (realized < 0) {
        lossCount += 1;
        grossLossRp += Math.abs(realized);
      }

      if (!bestTrade || realized > bestTrade.pnlRp) {
        bestTrade = { ticker: tr.ticker, pnlRp: realized };
      }
      if (!worstTrade || realized < worstTrade.pnlRp) {
        worstTrade = { ticker: tr.ticker, pnlRp: realized };
      }
    }

    runningEquity = Math.max(0, runningEquity + deltaRp);
    if (runningEquity > peakEquity) peakEquity = runningEquity;
    const ddPct = peakEquity > 0 ? ((runningEquity - peakEquity) / peakEquity) * 100 : 0;
    if (Math.abs(ddPct) > maxDrawdownPct) {
      maxDrawdownPct = Math.abs(ddPct);
    }

    equityCurve.push({
      index: idx + 1,
      label: `${tr.side === "BUY" ? "Beli" : "Jual"} ${tr.ticker}`,
      ticker: tr.ticker,
      side: tr.side,
      equityRp: runningEquity,
      peakEquityRp: peakEquity,
      drawdownPct: Number(ddPct.toFixed(2)),
      deltaRp,
      kind: "TRADE",
    });
  });

  // Append final Live Mark-to-Market point if there are open positions or any trades
  const liveEquity = Math.max(0, evaluated.totalEquityRp);
  const liveDelta = liveEquity - runningEquity;
  if (chronological.length > 0 || evaluated.positions.length > 0 || liveDelta !== 0) {
    if (liveEquity > peakEquity) peakEquity = liveEquity;
    const liveDd = peakEquity > 0 ? ((liveEquity - peakEquity) / peakEquity) * 100 : 0;
    if (Math.abs(liveDd) > maxDrawdownPct) {
      maxDrawdownPct = Math.abs(liveDd);
    }

    equityCurve.push({
      index: equityCurve.length,
      label: "Live MTM",
      equityRp: liveEquity,
      peakEquityRp: peakEquity,
      drawdownPct: Number(liveDd.toFixed(2)),
      deltaRp: liveDelta,
      kind: "LIVE_MTM",
    });
  }

  const lastPoint = equityCurve[equityCurve.length - 1];
  const currentDrawdownPct = lastPoint ? Math.abs(lastPoint.drawdownPct) : 0;

  // Closed-trade quantitative ratios
  const winRatePct =
    closedTradesCount > 0 ? Number(((winCount / closedTradesCount) * 100).toFixed(1)) : null;

  const isInfiniteProfitFactor = closedTradesCount > 0 && grossProfitRp > 0 && grossLossRp === 0;
  const profitFactor =
    closedTradesCount === 0
      ? null
      : grossLossRp > 0
      ? Number((grossProfitRp / grossLossRp).toFixed(2))
      : null;

  const avgWinRp = winCount > 0 ? Math.round(grossProfitRp / winCount) : null;
  const avgLossRp = lossCount > 0 ? Math.round(grossLossRp / lossCount) : null;
  const payoffRatio =
    avgWinRp !== null && avgLossRp !== null && avgLossRp > 0
      ? Number((avgWinRp / avgLossRp).toFixed(2))
      : null;

  // Sector exposure breakdown
  const totalEq = Math.max(1, evaluated.totalEquityRp);
  const sectorAgg = new Map<string, { valueRp: number; tickers: string[] }>();

  for (const pos of evaluated.positions) {
    const sector =
      sectorByTicker?.[pos.ticker] || CURATED_SECTOR_MAP.get(pos.ticker) || "Saham BEI";
    const cur = sectorAgg.get(sector) ?? { valueRp: 0, tickers: [] };
    cur.valueRp += pos.marketValueRp;
    cur.tickers.push(pos.ticker);
    sectorAgg.set(sector, cur);
  }

  const sortedSectors = Array.from(sectorAgg.entries()).sort((a, b) => b[1].valueRp - a[1].valueRp);
  const exposureSlices: SectorExposureSlice[] = sortedSectors.map(([sector, data], idx) => ({
    id: sector,
    label: sector,
    valueRp: data.valueRp,
    sharePct: Number(((data.valueRp / totalEq) * 100).toFixed(1)),
    color: SECTOR_PALETTE[idx % SECTOR_PALETTE.length],
    isCash: false,
    tickers: data.tickers,
  }));

  if (evaluated.cashRp > 0 || exposureSlices.length === 0) {
    exposureSlices.push({
      id: "__CASH__",
      label: "Kas Bebas",
      valueRp: evaluated.cashRp,
      sharePct: Number(((evaluated.cashRp / totalEq) * 100).toFixed(1)),
      color: CASH_SLICE_COLOR,
      isCash: true,
      tickers: [],
    });
  }

  const investedPct = Number(((evaluated.holdingsValueRp / totalEq) * 100).toFixed(1));
  const cashPct = Number(((evaluated.cashRp / totalEq) * 100).toFixed(1));

  const topEquitySector = exposureSlices.find((s) => !s.isCash);
  const concentrationWarning =
    topEquitySector && topEquitySector.sharePct > 50
      ? `Konsentrasi sektor ${topEquitySector.label} mencapai ${topEquitySector.sharePct.toFixed(
          1
        )}% dari total ekuitas.`
      : null;

  return {
    equityCurve,
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    currentDrawdownPct: Number(currentDrawdownPct.toFixed(2)),
    totalTradesCount: state.history.length,
    closedTradesCount,
    winCount,
    lossCount,
    winRatePct,
    grossProfitRp,
    grossLossRp,
    profitFactor,
    isInfiniteProfitFactor,
    avgWinRp,
    avgLossRp,
    payoffRatio,
    totalFeesPaidRp,
    bestTrade,
    worstTrade,
    exposureSlices,
    investedPct,
    cashPct,
    concentrationWarning,
  };
}

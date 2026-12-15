/**
 * Rule-Based Paper Trading Strategy Replay & Backtest Engine (BEI / IDX Rules).
 * Menggunakan indikator teknis dari technical-indicators.ts serta lot (100 lbr),
 * fraksi harga snapToIdxTick, dan biaya transaksi BEI (0,15% beli / 0,25% jual).
 */

import { computeEMA, computeRSI } from "@/lib/technical-indicators";
import { IDX_BUY_FEE_RATE, IDX_SELL_FEE_RATE } from "@/lib/paper-trading";
import { IDX_LOT_SIZE, IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";
import type { EpistemicMeta } from "@/lib/catalyst-ledger";
import type { MarketHistoryPoint } from "@/lib/market-data";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";

export type StrategyRuleId = "EMA_CROSS" | "RSI_REBOUND" | "BREAKOUT_20D";

export type ReplayExitReason =
  | "SIGNAL"
  | "TAKE_PROFIT"
  | "STOP_LOSS"
  | "END_MARK_TO_MARKET";

export interface StrategyRuleSpec {
  id: StrategyRuleId;
  label: string;
  shortLabel: string;
  description: string;
}

export const STRATEGY_RULE_SPECS: readonly StrategyRuleSpec[] = [
  {
    id: "EMA_CROSS",
    label: "EMA Crossover (Tren)",
    shortLabel: "EMA Cross",
    description: "Beli saat EMA cepat menembus ke atas EMA lambat; keluar saat cross turun atau TP/SL.",
  },
  {
    id: "RSI_REBOUND",
    label: "RSI Mean Reversion",
    shortLabel: "RSI Rebound",
    description: "Beli saat RSI pulih dari zona jenuh jual; keluar saat jenuh beli atau TP/SL.",
  },
  {
    id: "BREAKOUT_20D",
    label: "Breakout Saluran Harga",
    shortLabel: "Breakout",
    description: "Beli saat penutupan menembus puncak N-bar terakhir; keluar saat tembus dasar trailing atau TP/SL.",
  },
];

export interface StrategyReplayConfig {
  ticker: string;
  ruleId: StrategyRuleId;
  initialCapitalRp: number;
  stopLossPct: number;
  takeProfitPct: number;
}

export interface StrategyReplayTrade {
  id: string;
  entryTime: string;
  exitTime: string;
  entryPrice: number;
  exitPrice: number;
  lots: number;
  shares: number;
  grossCostRp: number;
  netProceedsRp: number;
  netPnlRp: number;
  netReturnPct: number;
  holdingBars: number;
  exitReason: ReplayExitReason;
}

export interface StrategyEquityPoint {
  time: string;
  closePrice: number;
  equityRp: number;
  strategyReturnPct: number;
  buyHoldReturnPct: number;
  drawdownPct: number;
  positionState: "FLAT" | "LONG";
  signalMarker?: "BUY" | "SELL";
}

export interface StrategyReplayResult {
  ticker: string;
  ruleId: StrategyRuleId;
  hasEnoughBars: boolean;
  emptyReason?: string;
  isShortHorizonMode: boolean;
  windowLabel: string;
  barCount: number;
  initialCapitalRp: number;
  finalEquityRp: number;
  totalReturnPct: number;
  buyHoldReturnPct: number;
  alphaVsBuyHoldPct: number;
  maxDrawdownPct: number;
  closedTradeCount: number;
  winningTradeCount: number;
  losingTradeCount: number;
  winRatePct: number | null;
  profitFactor: number | null;
  hasOpenPositionAtEnd: boolean;
  equityCurve: StrategyEquityPoint[];
  trades: StrategyReplayTrade[];
  suggestedSetup: TimeMachineTradeSetup | null;
  epistemic: EpistemicMeta;
}

function normalizeReplayBars(
  points: readonly MarketHistoryPoint[]
): (MarketHistoryPoint & { time: string })[] {
  const valid = points
    .filter(
      (p): p is MarketHistoryPoint & { time: string } =>
        typeof p.time === "string" &&
        p.time.length > 0 &&
        Number.isFinite(p.close) &&
        p.close > 0
    )
    .map((p) => ({
      ...p,
      open: Number.isFinite(p.open) && p.open > 0 ? p.open : p.close,
      high: Number.isFinite(p.high) && p.high > 0 ? Math.max(p.high, p.close) : p.close,
      low: Number.isFinite(p.low) && p.low > 0 ? Math.min(p.low, p.close) : p.close,
    }))
    .sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : 0));

  const deduped: (MarketHistoryPoint & { time: string })[] = [];
  const seen = new Set<string>();
  for (const bar of valid) {
    if (!seen.has(bar.time)) {
      seen.add(bar.time);
      deduped.push(bar);
    }
  }
  return deduped;
}

export function runStrategyReplay(
  rawPoints: readonly MarketHistoryPoint[],
  config: StrategyReplayConfig,
  sourceLabel: string = "Yahoo Finance Historis"
): StrategyReplayResult {
  const ticker = config.ticker.trim().toUpperCase() || "IDX";
  const initialCapitalRp = Math.max(1_000_000, Math.round(config.initialCapitalRp || 100_000_000));
  const stopLossPct = Math.max(1, Math.min(40, config.stopLossPct || 6));
  const takeProfitPct = Math.max(2, Math.min(100, config.takeProfitPct || 15));
  const bars = normalizeReplayBars(rawPoints);
  const nowIso = new Date().toISOString();

  if (bars.length < 10) {
    return {
      ticker,
      ruleId: config.ruleId,
      hasEnoughBars: false,
      emptyReason: `Minimal diperlukan 10 bar historis untuk simulasi strategi (tersedia ${bars.length} bar).`,
      isShortHorizonMode: true,
      windowLabel: "-",
      barCount: bars.length,
      initialCapitalRp,
      finalEquityRp: initialCapitalRp,
      totalReturnPct: 0,
      buyHoldReturnPct: 0,
      alphaVsBuyHoldPct: 0,
      maxDrawdownPct: 0,
      closedTradeCount: 0,
      winningTradeCount: 0,
      losingTradeCount: 0,
      winRatePct: null,
      profitFactor: null,
      hasOpenPositionAtEnd: false,
      equityCurve: [],
      trades: [],
      suggestedSetup: null,
      epistemic: {
        tier: "not_observable",
        asOf: nowIso,
        sourceLabel,
        unobservableReason: "Jumlah bar historis belum mencukupi untuk menghitung sinyal aturan teknikal.",
      },
    };
  }

  const isShortHorizonMode = bars.length < 60;
  const fastPeriod = isShortHorizonMode ? 3 : 12;
  const slowPeriod = isShortHorizonMode ? 6 : 26;
  const rsiPeriod = isShortHorizonMode ? 4 : 14;
  const breakoutEntryLen = isShortHorizonMode ? 4 : 20;
  const breakoutExitLen = isShortHorizonMode ? 2 : 10;

  const windowLabel =
    config.ruleId === "EMA_CROSS"
      ? `EMA ${fastPeriod}/${slowPeriod}`
      : config.ruleId === "RSI_REBOUND"
      ? `RSI(${rsiPeriod}) 35→70`
      : `Breakout ${breakoutEntryLen}H/${breakoutExitLen}L`;

  const fastEmaMap = new Map(
    computeEMA(bars, fastPeriod).map((pt) => [String(pt.time), pt.value])
  );
  const slowEmaMap = new Map(
    computeEMA(bars, slowPeriod).map((pt) => [String(pt.time), pt.value])
  );
  const rsiMap = new Map(
    computeRSI(bars, rsiPeriod).map((pt) => [String(pt.time), pt.value])
  );

  let cashRp = initialCapitalRp;
  let openTrade: {
    entryBarIdx: number;
    entryTime: string;
    entryPrice: number;
    lots: number;
    shares: number;
    grossCostRp: number;
    slPrice: number;
    tpPrice: number;
  } | null = null;

  const trades: StrategyReplayTrade[] = [];
  const equityCurve: StrategyEquityPoint[] = [];
  const baseClose = bars[0].close;
  let peakEquity = initialCapitalRp;
  let maxDrawdownPct = 0;

  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i];
    const prevBar = i > 0 ? bars[i - 1] : null;
    let marker: "BUY" | "SELL" | undefined;

    // 1. Cek exit jika ada posisi terbuka
    if (openTrade) {
      let exitPrice: number | null = null;
      let exitReason: ReplayExitReason | null = null;

      if (bar.low <= openTrade.slPrice) {
        exitPrice = snapToIdxTick(openTrade.slPrice, "floor");
        exitReason = "STOP_LOSS";
      } else if (bar.high >= openTrade.tpPrice) {
        exitPrice = snapToIdxTick(openTrade.tpPrice, "ceil");
        exitReason = "TAKE_PROFIT";
      } else if (i > openTrade.entryBarIdx) {
        let signalExit = false;
        if (config.ruleId === "EMA_CROSS") {
          const f = fastEmaMap.get(bar.time);
          const s = slowEmaMap.get(bar.time);
          if (f !== undefined && s !== undefined && f < s) {
            signalExit = true;
          }
        } else if (config.ruleId === "RSI_REBOUND") {
          const r = rsiMap.get(bar.time);
          if (r !== undefined && r >= 70) {
            signalExit = true;
          }
        } else if (config.ruleId === "BREAKOUT_20D" && i >= breakoutExitLen) {
          let trailingLow = Infinity;
          for (let j = i - breakoutExitLen; j < i; j += 1) {
            if (bars[j].low < trailingLow) trailingLow = bars[j].low;
          }
          if (bar.close < trailingLow) {
            signalExit = true;
          }
        }

        if (signalExit) {
          exitPrice = snapToIdxTick(bar.close, "nearest");
          exitReason = "SIGNAL";
        }
      }

      if (exitPrice !== null && exitReason !== null && exitPrice > 0) {
        const grossSale = exitPrice * openTrade.shares;
        const netProceedsRp = Math.round(grossSale * (1 - IDX_SELL_FEE_RATE));
        const netPnlRp = netProceedsRp - openTrade.grossCostRp;
        const netReturnPct =
          openTrade.grossCostRp > 0 ? (netPnlRp / openTrade.grossCostRp) * 100 : 0;

        cashRp += netProceedsRp;
        trades.push({
          id: `rep-${trades.length + 1}-${openTrade.entryTime}`,
          entryTime: openTrade.entryTime,
          exitTime: bar.time,
          entryPrice: openTrade.entryPrice,
          exitPrice,
          lots: openTrade.lots,
          shares: openTrade.shares,
          grossCostRp: openTrade.grossCostRp,
          netProceedsRp,
          netPnlRp,
          netReturnPct,
          holdingBars: i - openTrade.entryBarIdx,
          exitReason,
        });
        openTrade = null;
        marker = "SELL";
      }
    }

    // 2. Cek entry jika posisi kosong (dan bukan bar paling terakhir)
    if (!openTrade && i < bars.length - 1 && prevBar) {
      let shouldBuy = false;
      if (config.ruleId === "EMA_CROSS") {
        const f = fastEmaMap.get(bar.time);
        const s = slowEmaMap.get(bar.time);
        const fPrev = fastEmaMap.get(prevBar.time);
        const sPrev = slowEmaMap.get(prevBar.time);
        if (
          f !== undefined &&
          s !== undefined &&
          fPrev !== undefined &&
          sPrev !== undefined &&
          fPrev <= sPrev &&
          f > s
        ) {
          shouldBuy = true;
        }
      } else if (config.ruleId === "RSI_REBOUND") {
        const r = rsiMap.get(bar.time);
        const rPrev = rsiMap.get(prevBar.time);
        if (r !== undefined && rPrev !== undefined && rPrev <= 35 && r > 35) {
          shouldBuy = true;
        }
      } else if (config.ruleId === "BREAKOUT_20D" && i >= breakoutEntryLen) {
        let trailingHigh = 0;
        for (let j = i - breakoutEntryLen; j < i; j += 1) {
          if (bars[j].high > trailingHigh) trailingHigh = bars[j].high;
        }
        if (trailingHigh > 0 && bar.close > trailingHigh) {
          shouldBuy = true;
        }
      }

      if (shouldBuy) {
        const entryPrice = snapToIdxTick(bar.close, "nearest");
        const lotCostWithFee = entryPrice * IDX_LOT_SIZE * (1 + IDX_BUY_FEE_RATE);
        const affordableLots = lotCostWithFee > 0 ? Math.floor(cashRp / lotCostWithFee) : 0;

        if (affordableLots >= 1) {
          const shares = affordableLots * IDX_LOT_SIZE;
          const grossCostRp = Math.round(entryPrice * shares * (1 + IDX_BUY_FEE_RATE));
          cashRp -= grossCostRp;
          openTrade = {
            entryBarIdx: i,
            entryTime: bar.time,
            entryPrice,
            lots: affordableLots,
            shares,
            grossCostRp,
            slPrice: snapToIdxTick(entryPrice * (1 - stopLossPct / 100), "floor"),
            tpPrice: snapToIdxTick(entryPrice * (1 + takeProfitPct / 100), "ceil"),
          };
          marker = "BUY";
        }
      }
    }

    const holdingsValue = openTrade ? openTrade.shares * bar.close : 0;
    const equityRp = Math.round(cashRp + holdingsValue);
    if (equityRp > peakEquity) peakEquity = equityRp;
    const drawdownPct = peakEquity > 0 ? ((peakEquity - equityRp) / peakEquity) * 100 : 0;
    if (drawdownPct > maxDrawdownPct) maxDrawdownPct = drawdownPct;

    equityCurve.push({
      time: bar.time,
      closePrice: bar.close,
      equityRp,
      strategyReturnPct: ((equityRp - initialCapitalRp) / initialCapitalRp) * 100,
      buyHoldReturnPct: baseClose > 0 ? ((bar.close - baseClose) / baseClose) * 100 : 0,
      drawdownPct,
      positionState: openTrade ? "LONG" : "FLAT",
      ...(marker ? { signalMarker: marker } : {}),
    });
  }

  // Jika masih ada posisi terbuka di bar terakhir, catat mark-to-market secara terpisah
  const lastBar = bars[bars.length - 1];
  const hasOpenPositionAtEnd = Boolean(openTrade);
  if (openTrade) {
    const mtmPrice = snapToIdxTick(lastBar.close, "nearest");
    const estProceeds = Math.round(mtmPrice * openTrade.shares * (1 - IDX_SELL_FEE_RATE));
    const estPnl = estProceeds - openTrade.grossCostRp;
    trades.push({
      id: `rep-open-${openTrade.entryTime}`,
      entryTime: openTrade.entryTime,
      exitTime: lastBar.time,
      entryPrice: openTrade.entryPrice,
      exitPrice: mtmPrice,
      lots: openTrade.lots,
      shares: openTrade.shares,
      grossCostRp: openTrade.grossCostRp,
      netProceedsRp: estProceeds,
      netPnlRp: estPnl,
      netReturnPct: openTrade.grossCostRp > 0 ? (estPnl / openTrade.grossCostRp) * 100 : 0,
      holdingBars: bars.length - 1 - openTrade.entryBarIdx,
      exitReason: "END_MARK_TO_MARKET",
    });
  }

  const closedTrades = trades.filter((t) => t.exitReason !== "END_MARK_TO_MARKET");
  const winningTrades = closedTrades.filter((t) => t.netPnlRp > 0);
  const losingTrades = closedTrades.filter((t) => t.netPnlRp <= 0);
  const grossProfit = winningTrades.reduce((acc, t) => acc + t.netPnlRp, 0);
  const grossLossAbs = Math.abs(losingTrades.reduce((acc, t) => acc + t.netPnlRp, 0));

  const finalEquityRp = equityCurve[equityCurve.length - 1]?.equityRp ?? initialCapitalRp;
  const totalReturnPct = ((finalEquityRp - initialCapitalRp) / initialCapitalRp) * 100;
  const buyHoldReturnPct = equityCurve[equityCurve.length - 1]?.buyHoldReturnPct ?? 0;

  const entryRef = snapToIdxTick(lastBar.close, "nearest");
  const suggestedSetup: TimeMachineTradeSetup | null =
    entryRef >= IDX_REGULAR_MIN_PRICE
      ? {
          ticker,
          entryPrice: entryRef,
          stopLossPrice: snapToIdxTick(entryRef * (1 - stopLossPct / 100), "floor"),
          takeProfitPrice: snapToIdxTick(entryRef * (1 + takeProfitPct / 100), "ceil"),
          syncId: bars.length,
        }
      : null;

  return {
    ticker,
    ruleId: config.ruleId,
    hasEnoughBars: true,
    isShortHorizonMode,
    windowLabel,
    barCount: bars.length,
    initialCapitalRp,
    finalEquityRp,
    totalReturnPct,
    buyHoldReturnPct,
    alphaVsBuyHoldPct: totalReturnPct - buyHoldReturnPct,
    maxDrawdownPct,
    closedTradeCount: closedTrades.length,
    winningTradeCount: winningTrades.length,
    losingTradeCount: losingTrades.length,
    winRatePct:
      closedTrades.length > 0 ? (winningTrades.length / closedTrades.length) * 100 : null,
    profitFactor:
      closedTrades.length > 0 && grossLossAbs > 0
        ? grossProfit / grossLossAbs
        : grossProfit > 0 && closedTrades.length > 0
        ? 99.9
        : null,
    hasOpenPositionAtEnd,
    equityCurve,
    trades,
    suggestedSetup,
    epistemic: {
      tier: "model_estimate",
      asOf: nowIso,
      sourceLabel,
      methodNote: `Simulasi historis ${windowLabel} dengan biaya beli 0,15%, biaya jual 0,25%, lot 100 lembar, dan fraksi BEI.`,
    },
  };
}

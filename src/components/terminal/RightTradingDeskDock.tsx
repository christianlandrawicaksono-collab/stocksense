"use client";

import React, { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowDownRight,
  ArrowUpRight,
  BookText,
  Briefcase,
  Check,
  Clock,
  Cloud,
  Compass,
  Pencil,
  RotateCcw,
  ShieldAlert,
  TrendingUp,
  X,
} from "lucide-react";
import {
  MAX_JOURNAL_NOTE_LENGTH,
  TRADE_STRATEGY_OPTIONS,
  getStrategyBadgeClass,
  getStrategyLabel,
  type TradeStrategyTag,
} from "@/lib/trade-journal";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { formatDesimal, formatNumber, formatPersen, formatRupiah } from "@/lib/format";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import {
  IDX_BUY_FEE_RATE,
  IDX_SELL_FEE_RATE,
  evaluatePaperPortfolio,
} from "@/lib/paper-trading";
import {
  validateAndBuildPendingOrder,
  type PendingOrderKind,
} from "@/lib/paper-orders";
import { computePaperPortfolioAnalytics } from "@/lib/portfolio-analytics";
import {
  IDX_LOT_SIZE,
  computeRiskRewardPlan,
  snapToIdxTick,
} from "@/lib/trading-tools";
import type { MarketQuote } from "@/lib/market-data";
import { detectIdxNotationAndFca } from "@/lib/idx-notations";
import type { LiveMarketNewsItem } from "@/types/market";
import { STOCKS_DATA } from "@/data/stocksData";
import { PortfolioAnalyticsPanel } from "./PortfolioAnalyticsPanel";
import {
  AnimatedNumber,
  EASE_TERMINAL,
  MagneticHover,
  SPRING_GAUGE,
  SPRING_SNAP,
  TerminalSpotlightCard,
} from "./terminalMotion";

interface RightTradingDeskDockProps {
  ticker: string;
  currentPrice: number;
  fairValuePrice?: number;
  quotes: Record<string, MarketQuote>;
  liveNewsItems?: readonly LiveMarketNewsItem[];
  onSelectTicker: (ticker: string) => void;
  syncedTradeSetup?: TimeMachineTradeSetup | null;
  onOpenTimeMachine?: (setup: TimeMachineTradeSetup) => void;
  ihsgChangePercent?: number;
}

const RISK_PCT_PRESETS = [0.5, 1, 2, 3] as const;

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, "");
  return digits ? parseInt(digits, 10) : 0;
}

/**
 * Kolom Kanan Bawah (di bawah QuickResearchRail):
 * 1) Pro Risk / Reward & Position Sizing Simulator khusus lot & fraksi BEI
 * 2) IDX Paper Trading Virtual Portfolio (Saldo Rp 100 Jt di localStorage + Live Floating P/L)
 */
export const RightTradingDeskDock: React.FC<RightTradingDeskDockProps> = ({
  ticker,
  currentPrice,
  fairValuePrice,
  quotes,
  liveNewsItems = [],
  onSelectTicker,
  syncedTradeSetup = null,
  onOpenTimeMachine,
  ihsgChangePercent,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const notationAssessment = useMemo(
    () =>
      detectIdxNotationAndFca({
        ticker,
        price: currentPrice,
        liveNews: liveNewsItems,
      }),
    [ticker, currentPrice, liveNewsItems]
  );

  // --- Trade Journal Store (Cloud when authenticated, localStorage when Guest) ---
  const [selectedStrategy, setSelectedStrategy] = useState<TradeStrategyTag>("VALUE");
  const [journalNoteInput, setJournalNoteInput] = useState<string>("");
  const [editingTradeId, setEditingTradeId] = useState<string | null>(null);
  const [editingDraftStrategy, setEditingDraftStrategy] = useState<TradeStrategyTag>("VALUE");
  const [editingDraftNote, setEditingDraftNote] = useState<string>("");

  // --- 1. Risk / Reward Position Sizer State ---
  const [capitalStr, setCapitalStr] = useState("50.000.000");
  const [riskPercent, setRiskPercent] = useState<number>(2);
  const [customPlan, setCustomPlan] = useState<{
    scopeKey: string;
    entryStr: string;
    slStr: string;
    tpStr: string;
  } | null>(null);

  const matchingSyncedSetup =
    syncedTradeSetup && syncedTradeSetup.ticker === ticker ? syncedTradeSetup : null;
  const planScopeKey = matchingSyncedSetup
    ? `${ticker}:${matchingSyncedSetup.syncId}`
    : `${ticker}:default`;

  const defaultEntry = useMemo(
    () => (currentPrice > 0 ? snapToIdxTick(currentPrice) : 0),
    [currentPrice]
  );
  const defaultSl = useMemo(
    () => (defaultEntry > 0 ? snapToIdxTick(defaultEntry * 0.94, "floor") : 0),
    [defaultEntry]
  );
  const defaultTp = useMemo(() => {
    if (fairValuePrice && fairValuePrice > defaultEntry * 1.04) {
      return snapToIdxTick(fairValuePrice, "nearest");
    }
    return defaultEntry > 0 ? snapToIdxTick(defaultEntry * 1.14, "ceil") : 0;
  }, [defaultEntry, fairValuePrice]);

  const baseEntryPrice = matchingSyncedSetup?.entryPrice ?? defaultEntry;
  const baseSlPrice = matchingSyncedSetup?.stopLossPrice ?? defaultSl;
  const baseTpPrice = matchingSyncedSetup?.takeProfitPrice ?? defaultTp;

  const activeEntryStr =
    customPlan && customPlan.scopeKey === planScopeKey
      ? customPlan.entryStr
      : baseEntryPrice > 0
      ? formatNumber(baseEntryPrice)
      : "";
  const activeSlStr =
    customPlan && customPlan.scopeKey === planScopeKey
      ? customPlan.slStr
      : baseSlPrice > 0
      ? formatNumber(baseSlPrice)
      : "";
  const activeTpStr =
    customPlan && customPlan.scopeKey === planScopeKey
      ? customPlan.tpStr
      : baseTpPrice > 0
      ? formatNumber(baseTpPrice)
      : "";

  const updatePlanField = (field: "entryStr" | "slStr" | "tpStr", rawVal: string) => {
    const clean = rawVal.replace(/[^0-9]/g, "");
    const formatted = clean ? formatNumber(parseInt(clean, 10)) : "";
    setCustomPlan({
      scopeKey: planScopeKey,
      entryStr: field === "entryStr" ? formatted : activeEntryStr,
      slStr: field === "slStr" ? formatted : activeSlStr,
      tpStr: field === "tpStr" ? formatted : activeTpStr,
    });
  };

  const rrPlan = useMemo(
    () =>
      computeRiskRewardPlan({
        capitalRp: parseNumericInput(capitalStr),
        riskPercent,
        entryPrice: parseNumericInput(activeEntryStr),
        stopLossPrice: parseNumericInput(activeSlStr),
        takeProfitPrice: parseNumericInput(activeTpStr),
      }),
    [capitalStr, riskPercent, activeEntryStr, activeSlStr, activeTpStr]
  );

  // --- 2. IDX Paper Trading Virtual Portfolio State (Hybrid Cloud / Guest) ---
  const {
    isAuthenticated,
    paperPortfolio: paperState,
    isPaperBusy,
    executePaperOrder,
    resetPaperPortfolio,
    paperPendingOrders: pendingOrders,
    savePaperPendingOrders,
    tradeJournal: journalMap,
    saveTradeJournal,
  } = useUserCloudData();

  const livePriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of STOCKS_DATA) map[s.ticker] = s.currentPrice;
    for (const [t, q] of Object.entries(quotes)) {
      if (q && q.price > 0) map[t] = q.price;
    }
    if (currentPrice > 0) map[ticker] = currentPrice;
    return map;
  }, [quotes, ticker, currentPrice]);

  const evaluatedPortfolio = useMemo(
    () => evaluatePaperPortfolio(paperState, livePriceMap),
    [paperState, livePriceMap]
  );

  const sectorByTicker = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [t, q] of Object.entries(quotes)) {
      if (q?.sector) map[t] = q.sector;
    }
    return map;
  }, [quotes]);

  const portfolioAnalytics = useMemo(
    () => computePaperPortfolioAnalytics(paperState, evaluatedPortfolio, sectorByTicker),
    [paperState, evaluatedPortfolio, sectorByTicker]
  );

  // --- 3. Pending Limit / TP / SL Orders (IDX Tick Snapped, Cloud + Guest Sync) ---

  const [paperLotsStr, setPaperLotsStr] = useState("5");
  const [orderMode, setOrderMode] = useState<"market" | "conditional">("market");
  const [pendingKind, setPendingKind] = useState<PendingOrderKind>("LIMIT_BUY");
  const [customTriggerState, setCustomTriggerState] = useState<{
    key: string;
    value: string;
  } | null>(null);
  const [paperTab, setPaperTab] = useState<"positions" | "orders" | "analytics" | "history">(
    "positions"
  );
  const [paperFeedback, setPaperFeedback] = useState<{
    kind: "ok" | "err";
    text: string;
  } | null>(null);

  const activeHolding = paperState.positions[ticker];
  const paperLots = Math.max(0, parseNumericInput(paperLotsStr));
  const maxBuyLots =
    currentPrice > 0
      ? Math.floor(
          paperState.cashRp / (currentPrice * IDX_LOT_SIZE * (1 + IDX_BUY_FEE_RATE))
        )
      : 0;

  const defaultTriggerPrice = useMemo(() => {
    if (currentPrice <= 0) return 0;
    if (matchingSyncedSetup) {
      if (pendingKind === "TAKE_PROFIT") return matchingSyncedSetup.takeProfitPrice;
      if (pendingKind === "STOP_LOSS") return matchingSyncedSetup.stopLossPrice;
      if (matchingSyncedSetup.entryPrice < currentPrice) return matchingSyncedSetup.entryPrice;
    }
    if (pendingKind === "LIMIT_BUY") return snapToIdxTick(currentPrice * 0.97, "floor");
    if (pendingKind === "TAKE_PROFIT") return baseTpPrice > currentPrice ? baseTpPrice : snapToIdxTick(currentPrice * 1.08, "ceil");
    return baseSlPrice > 0 && baseSlPrice < currentPrice ? baseSlPrice : snapToIdxTick(currentPrice * 0.94, "floor");
  }, [currentPrice, pendingKind, baseTpPrice, baseSlPrice, matchingSyncedSetup]);

  const triggerKey = `${planScopeKey}:${pendingKind}`;
  const activeTriggerStr =
    customTriggerState && customTriggerState.key === triggerKey
      ? customTriggerState.value
      : defaultTriggerPrice > 0
      ? formatNumber(defaultTriggerPrice)
      : "";

  const showToast = useCallback((kind: "ok" | "err", text: string) => {
    setPaperFeedback({ kind, text });
    window.setTimeout(() => {
      setPaperFeedback((cur) => (cur?.text === text ? null : cur));
    }, 3400);
  }, []);

  // Auto-trigger pending Limit/TP/SL orders dijalankan oleh hook headless usePaperPendingOrderWatcher
  // di level page.tsx agar tetap mengeksekusi order meski dock kanan tertutup atau pada layar <1280px.

  const handlePaperBuy = async () => {
    const res = await executePaperOrder({
      side: "BUY",
      ticker,
      price: currentPrice,
      lots: paperLots,
    });
    if (!res.ok) {
      showToast("err", res.error || "Gagal eksekusi beli.");
      return;
    }
    const newestTrade = res.state.history[0];
    if (newestTrade && newestTrade.ticker === ticker) {
      saveTradeJournal({
        tradeId: newestTrade.id,
        strategy: selectedStrategy,
        note: journalNoteInput,
      });
      setJournalNoteInput("");
    }
    showToast("ok", `Beli ${paperLots} lot ${ticker} @ ${formatRupiah(currentPrice)}`);
  };

  const handlePaperSell = async () => {
    const lotsToSell = Math.min(paperLots, activeHolding?.lots ?? 0);
    const qty = lotsToSell > 0 ? lotsToSell : paperLots;
    const res = await executePaperOrder({
      side: "SELL",
      ticker,
      price: currentPrice,
      lots: qty,
    });
    if (!res.ok) {
      showToast("err", res.error || "Gagal eksekusi jual.");
      return;
    }
    const newestTrade = res.state.history[0];
    if (newestTrade && newestTrade.ticker === ticker) {
      saveTradeJournal({
        tradeId: newestTrade.id,
        strategy: selectedStrategy,
        note: journalNoteInput,
      });
      setJournalNoteInput("");
    }
    showToast("ok", `Jual ${qty} lot ${ticker} @ ${formatRupiah(currentPrice)}`);
  };

  const handlePlacePendingOrder = () => {
    const rawTrigger = parseNumericInput(activeTriggerStr);
    const result = validateAndBuildPendingOrder({
      ticker,
      kind: pendingKind,
      rawTriggerPrice: rawTrigger,
      lots: paperLots,
      currentPrice,
      availableCashRp: paperState.cashRp,
      heldLots: activeHolding?.lots ?? 0,
      existingCount: pendingOrders.length,
    });
    if (!result.ok || !result.order) {
      showToast("err", result.error || "Order pending tidak valid.");
      return;
    }
    savePaperPendingOrders([result.order, ...pendingOrders]);
    setPaperTab("orders");
    const kindLabel =
      pendingKind === "LIMIT_BUY"
        ? "Limit Beli"
        : pendingKind === "TAKE_PROFIT"
        ? "Take Profit"
        : "Stop Loss";
    showToast(
      "ok",
      `${kindLabel} ${ticker} ${result.order.lots} lot @ ${formatRupiah(
        result.order.triggerPrice
      )}${result.wasTickSnapped ? " (fraksi BEI)" : ""}`
    );
  };

  const handleCancelPendingOrder = (id: string) => {
    savePaperPendingOrders(pendingOrders.filter((o) => o.id !== id));
    showToast("ok", "Order pending dibatalkan.");
  };

  const handleResetPaper = async () => {
    const res = await resetPaperPortfolio();
    if (!res.ok) {
      showToast("err", res.error || "Gagal mereset portofolio.");
      return;
    }
    savePaperPendingOrders([]);
    showToast("ok", "Saldo virtual & pending order di-reset ke Rp 100.000.000");
  };

  const qualityBadgeClass =
    rrPlan.qualityTone === "emerald"
      ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[var(--term-bull)]"
      : rrPlan.qualityTone === "teal"
      ? "bg-[#1E7B85]/20 border-[#2DD4BF]/35 text-[var(--term-teal-bright)]"
      : rrPlan.qualityTone === "amber"
      ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
      : "bg-[#EF4444]/15 border-[#EF4444]/35 text-[var(--term-bear)]";

  const estBuyOrderRp =
    currentPrice > 0
      ? Math.round(paperLots * IDX_LOT_SIZE * currentPrice * (1 + IDX_BUY_FEE_RATE))
      : 0;

  return (
    <div className="flex flex-col gap-1 w-full text-xs font-sans">
      {/* KARTU 1: PRO RISK / REWARD & POSITION SIZER */}
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden">
        <div className="relative z-10 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" aria-hidden="true" />
              <span>Risk / Reward ({ticker})</span>
            </span>
            <span className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold ${qualityBadgeClass}`}>
              {rrPlan.qualityLabel}
            </span>
          </div>

          {notationAssessment.hasWarning && notationAssessment.primaryLabel && (
            <div
              className={`p-2 rounded border text-[10px] space-y-0.5 ${
                notationAssessment.signals.some((s) => s.severity === "high")
                  ? "bg-rose-500/10 border-rose-500/35 text-rose-200"
                  : "bg-amber-500/10 border-amber-500/35 text-amber-200"
              }`}
            >
              <div className="font-mono font-semibold">{notationAssessment.primaryLabel}</div>
              <p className="text-[9.5px] opacity-90 leading-snug">
                {notationAssessment.isLikelyFca
                  ? "Waspadai batas auto-rejection 10% (FCA) & cek likuiditas antrean sebelum kirim order."
                  : notationAssessment.signals[0]?.summary}
              </p>
            </div>
          )}

          {/* Modal & Risiko % */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-1.5">
              <label htmlFor="rr-capital" className="text-[10px] text-slate-400">
                Modal (Rp)
              </label>
              <input
                id="rr-capital"
                name="rrCapital"
                type="text"
                value={capitalStr}
                onChange={(e) => {
                  const d = e.target.value.replace(/[^0-9]/g, "");
                  setCapitalStr(d ? formatNumber(parseInt(d, 10)) : "");
                }}
                className="w-28 px-2 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-right font-mono text-[11px] text-slate-100 tnum focus:outline-none focus:border-[var(--term-teal-bright)]"
              />
            </div>

            <div className="grid grid-cols-4 gap-1">
              {RISK_PCT_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setRiskPercent(pct)}
                  className={`py-1 rounded text-[10px] font-mono border transition ${
                    riskPercent === pct
                      ? "bg-[var(--term-teal)] border-[#2DD4BF]/50 text-white font-semibold"
                      : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Risk {pct}%
                </button>
              ))}
            </div>
          </div>

          {/* Grid Entry / Stop Loss / Take Profit */}
          <div className="grid grid-cols-3 gap-1.5 font-mono tnum">
            <div>
              <label htmlFor="rr-entry" className="block text-[9.5px] font-sans text-slate-400 mb-0.5">
                Entry
              </label>
              <input
                id="rr-entry"
                name="rrEntry"
                type="text"
                value={activeEntryStr}
                onChange={(e) => updatePlanField("entryStr", e.target.value)}
                className="w-full px-1.5 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-[11px] text-white focus:outline-none focus:border-[var(--term-teal-bright)]"
              />
            </div>
            <div>
              <label htmlFor="rr-sl" className="block text-[9.5px] font-sans text-[var(--term-bear)] mb-0.5">
                Stop Loss
              </label>
              <input
                id="rr-sl"
                name="rrSl"
                type="text"
                value={activeSlStr}
                onChange={(e) => updatePlanField("slStr", e.target.value)}
                className="w-full px-1.5 py-1 rounded bg-[var(--term-bg)] border border-[#EF4444]/35 text-[11px] text-slate-100 focus:outline-none focus:border-[var(--term-bear)]"
              />
            </div>
            <div>
              <label htmlFor="rr-tp" className="block text-[9.5px] font-sans text-[var(--term-bull)] mb-0.5">
                Take Profit
              </label>
              <input
                id="rr-tp"
                name="rrTp"
                type="text"
                value={activeTpStr}
                onChange={(e) => updatePlanField("tpStr", e.target.value)}
                className="w-full px-1.5 py-1 rounded bg-[var(--term-bg)] border border-[#22C55E]/35 text-[11px] text-slate-100 focus:outline-none focus:border-[var(--term-bull)]"
              />
            </div>
          </div>

          {/* Animated Risk vs Reward Visual Bar */}
          <div className="p-2 rounded-md bg-[var(--term-elevated)] border border-[var(--term-border)] space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] font-mono tnum">
              <span className="text-slate-400 font-sans">Rasio R : R</span>
              <span className="font-bold text-white">
                {rrPlan.isValid ? (
                  <>
                    1 :{" "}
                    <AnimatedNumber
                      value={rrPlan.rrRatio}
                      format={(n) => formatDesimal(n, 2)}
                      className={rrPlan.rrRatio >= 2 ? "text-[var(--term-bull)]" : "text-[var(--term-teal-bright)]"}
                    />
                  </>
                ) : (
                  <span className="text-[var(--term-bear)]">SL &lt; Entry &lt; TP</span>
                )}
              </span>
            </div>

            <div className="relative h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
              <motion.div
                initial={false}
                animate={{
                  scaleX: Math.max(0, Math.min(1, rrPlan.riskBarSharePct / 100)),
                }}
                transition={SPRING_GAUGE}
                className="absolute inset-0 origin-left bg-[#EF4444]/80"
              />
              <motion.div
                initial={false}
                animate={{
                  scaleX: Math.max(0, Math.min(1, rrPlan.rewardBarSharePct / 100)),
                }}
                transition={SPRING_GAUGE}
                className="absolute inset-0 origin-right bg-[#22C55E]/85"
              />
            </div>

            <div className="grid grid-cols-3 gap-1 pt-0.5 text-[10px] font-mono tnum">
              <div>
                <span className="block text-[9px] font-sans text-slate-500">Lot Aman</span>
                <AnimatedNumber
                  value={rrPlan.recommendedLots}
                  format={(n) => `${Math.round(n)} lot`}
                  className="font-bold text-[var(--term-teal-bright)]"
                />
              </div>
              <div>
                <span className="block text-[9px] font-sans text-slate-500">Max Rugi</span>
                <span className="font-semibold text-[var(--term-bear)] truncate block">
                  -{formatNumber(rrPlan.actualRiskRp)}
                </span>
              </div>
              <div className="text-right">
                <span className="block text-[9px] font-sans text-slate-500">Est. Profit</span>
                <span className="font-semibold text-[var(--term-bull)] truncate block">
                  +{formatNumber(rrPlan.potentialProfitRp)}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            {rrPlan.isValid && rrPlan.recommendedLots > 0 && (
              <MagneticHover strength={3}>
                <button
                  type="button"
                  data-cursor-hint="Kirim ke Paper"
                  onClick={() => setPaperLotsStr(String(rrPlan.recommendedLots))}
                  className="w-full py-1.5 px-2.5 rounded-md bg-[var(--term-hover)] hover:bg-[var(--term-teal)] border border-[var(--term-border)] hover:border-[#2DD4BF]/50 text-[11px] font-medium text-slate-200 hover:text-white transition flex items-center justify-center gap-1"
                >
                  <TrendingUp className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                  <span>Pakai {rrPlan.recommendedLots} Lot di Paper Trade ↓</span>
                </button>
              </MagneticHover>
            )}

            {onOpenTimeMachine && rrPlan.isValid && (
              <button
                type="button"
                onClick={() =>
                  onOpenTimeMachine({
                    syncId: Date.now(),
                    ticker,
                    entryPrice: parseNumericInput(activeEntryStr) || baseEntryPrice,
                    stopLossPrice: parseNumericInput(activeSlStr) || baseSlPrice,
                    takeProfitPrice: parseNumericInput(activeTpStr) || baseTpPrice,
                  })
                }
                className="w-full py-1.5 px-2.5 rounded-md bg-[#0B1018] hover:bg-[var(--term-hover)] border border-[#2DD4BF]/25 hover:border-[#2DD4BF]/55 text-[10.5px] font-medium text-[var(--term-teal-bright)] transition flex items-center justify-center gap-1.5"
              >
                <Compass className="w-3 h-3" aria-hidden="true" />
                <span>Uji Setup di Time Machine 3D →</span>
              </button>
            )}
          </div>
        </div>
      </TerminalSpotlightCard>

      {/* KARTU 2: IDX PAPER TRADING VIRTUAL PORTFOLIO */}
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden">
        <div className="relative z-10 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-[var(--term-bull)]" aria-hidden="true" />
              <span>Paper Trading BEI</span>
              {isAuthenticated && (
                <span
                  title="Tersinkron ke Neon PostgreSQL"
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#1E7B85]/20 border border-[#2DD4BF]/30 text-[var(--term-teal-bright)] font-mono text-[9px]"
                >
                  <Cloud className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Cloud</span>
                </span>
              )}
            </span>
            <button
              type="button"
              disabled={isPaperBusy}
              onClick={() => void handleResetPaper()}
              title="Reset saldo virtual ke Rp 100 Jt"
              aria-label="Reset saldo virtual"
              className="p-1 rounded bg-[var(--term-bg)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] text-slate-400 hover:text-slate-100 transition disabled:opacity-40"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {/* Ringkasan Ekuitas & Floating P/L Live */}
          <div className="p-2 rounded-md bg-[var(--term-elevated)] border border-[var(--term-border)] space-y-1.5 font-mono tnum">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[10px] font-sans text-slate-400">Total Ekuitas</span>
              <AnimatedNumber
                value={evaluatedPortfolio.totalEquityRp}
                format={(n) => formatRupiah(Math.round(n))}
                className="text-xs font-bold text-white"
              />
            </div>
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-sans text-slate-500">Kas Bebas</span>
              <span className="text-slate-300">{formatRupiah(evaluatedPortfolio.cashRp)}</span>
            </div>
            <div className="flex items-center justify-between text-[10px] pt-1 border-t border-[var(--term-border)]">
              <span className="font-sans text-slate-400">Total P/L</span>
              <span
                className={`font-semibold ${
                  evaluatedPortfolio.totalReturnRp >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                }`}
              >
                {evaluatedPortfolio.totalReturnRp >= 0 ? "+" : "-"}
                {formatRupiah(Math.abs(evaluatedPortfolio.totalReturnRp))} (
                {formatPersen(evaluatedPortfolio.totalReturnPct, 2, true)})
              </span>
            </div>
          </div>

          {/* Kontrol Eksekusi Market vs Limit / TP / SL */}
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-0.5 bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)] text-[10px]">
              <button
                type="button"
                onClick={() => setOrderMode("market")}
                className={`py-1 rounded transition ${
                  orderMode === "market"
                    ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold border border-[#1E7B85]/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Market Instan
              </button>
              <button
                type="button"
                onClick={() => setOrderMode("conditional")}
                className={`py-1 rounded transition ${
                  orderMode === "conditional"
                    ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold border border-[#1E7B85]/40"
                    : "text-slate-400 hover:text-slate-200 border border-transparent"
                }`}
              >
                Limit / TP / SL
              </button>
            </div>

            <div className="flex items-center justify-between gap-1.5">
              <label htmlFor="paper-lots-input" className="text-[10px] text-slate-400">
                Order {ticker} (Lot)
              </label>
              <div className="flex items-center gap-1">
                <input
                  id="paper-lots-input"
                  name="paperLotsInput"
                  type="text"
                  value={paperLotsStr}
                  onChange={(e) => setPaperLotsStr(e.target.value.replace(/[^0-9]/g, ""))}
                  className="w-16 px-2 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-right font-mono text-[11px] text-white tnum focus:outline-none focus:border-[var(--term-teal-bright)]"
                />
                <button
                  type="button"
                  onClick={() => setPaperLotsStr(String(Math.max(1, Math.min(20, maxBuyLots))))}
                  className="px-1.5 py-1 rounded bg-[var(--term-bg)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] font-mono text-[9.5px] text-slate-300"
                >
                  Max
                </button>
              </div>
            </div>

            {orderMode === "market" ? (
              <>
                {/* Trade Journal: Tag Strategi & Catatan Alasan Entry/Exit */}
                <div className="space-y-1.5 pt-0.5">
                  <div className="flex flex-wrap items-center gap-1">
                    {TRADE_STRATEGY_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSelectedStrategy(opt.id)}
                        className={`px-1.5 py-0.5 rounded border text-[9px] font-medium transition ${
                          selectedStrategy === opt.id
                            ? opt.badgeClass
                            : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-500 hover:text-slate-300"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <input
                    id="paper-journal-note"
                    name="paperJournalNote"
                    type="text"
                    maxLength={MAX_JOURNAL_NOTE_LENGTH}
                    value={journalNoteInput}
                    onChange={(e) => setJournalNoteInput(e.target.value)}
                    placeholder="Catatan alasan entry / exit (opsional)..."
                    aria-label="Catatan jurnal transaksi paper trading"
                    className="w-full px-2 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-[10px] text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-[var(--term-teal-bright)]"
                  />
                </div>

                <div className="flex items-center justify-between text-[9.5px] text-slate-500 font-mono tnum">
                  <span>Est. {formatRupiah(estBuyOrderRp)}</span>
                  <span>
                    Fee {(IDX_BUY_FEE_RATE * 100).toFixed(2)}%/{(IDX_SELL_FEE_RATE * 100).toFixed(2)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <MagneticHover strength={3}>
                    <button
                      type="button"
                      data-cursor-hint={`Beli ${ticker}`}
                      onClick={() => void handlePaperBuy()}
                      disabled={isPaperBusy || currentPrice <= 0 || paperLots <= 0}
                      className="w-full py-1.5 px-2 rounded-md bg-[var(--term-bull)] hover:bg-[#16A34A] text-[#052E16] font-bold text-[11px] transition flex items-center justify-center gap-1 disabled:opacity-40"
                    >
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isPaperBusy ? "Proses..." : "Beli"}</span>
                    </button>
                  </MagneticHover>
                  <MagneticHover strength={3}>
                    <button
                      type="button"
                      data-cursor-hint={`Jual ${ticker}`}
                      onClick={() => void handlePaperSell()}
                      disabled={isPaperBusy || !activeHolding || activeHolding.lots <= 0}
                      className="w-full py-1.5 px-2 rounded-md bg-[#EF4444]/18 hover:bg-[var(--term-bear)] border border-[#EF4444]/45 text-[#FCA5A5] hover:text-white font-bold text-[11px] transition flex items-center justify-center gap-1 disabled:opacity-35"
                    >
                      <ArrowDownRight className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Jual ({activeHolding?.lots ?? 0})</span>
                    </button>
                  </MagneticHover>
                </div>
              </>
            ) : (
              <div className="space-y-1.5 p-2 rounded-md bg-[var(--term-elevated)] border border-[var(--term-border)]">
                <div className="grid grid-cols-3 gap-1 text-[9.5px] font-medium">
                  {(
                    [
                      { id: "LIMIT_BUY" as const, label: "Limit Beli", activeCls: "bg-[#22C55E]/20 border-[#22C55E]/45 text-[var(--term-bull)]" },
                      { id: "TAKE_PROFIT" as const, label: "Take Profit", activeCls: "bg-[#1E7B85]/25 border-[#2DD4BF]/45 text-[var(--term-teal-bright)]" },
                      { id: "STOP_LOSS" as const, label: "Stop Loss", activeCls: "bg-[#EF4444]/20 border-[#EF4444]/45 text-[#FCA5A5]" },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setPendingKind(item.id)}
                      className={`py-1 rounded border transition ${
                        pendingKind === item.id
                          ? `${item.activeCls} font-semibold`
                          : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center justify-between gap-1.5">
                  <label htmlFor="paper-trigger-price" className="text-[10px] text-slate-400">
                    Harga Pemicu (BEI)
                  </label>
                  <input
                    id="paper-trigger-price"
                    name="paperTriggerPrice"
                    type="text"
                    value={activeTriggerStr}
                    onChange={(e) => {
                      const d = e.target.value.replace(/[^0-9]/g, "");
                      setCustomTriggerState({
                        key: triggerKey,
                        value: d ? formatNumber(parseInt(d, 10)) : "",
                      });
                    }}
                    className="w-24 px-2 py-1 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-right font-mono text-[11px] text-white tnum focus:outline-none focus:border-[var(--term-teal-bright)]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handlePlacePendingOrder}
                  disabled={isPaperBusy || currentPrice <= 0 || paperLots <= 0}
                  className="w-full py-1.5 px-2 rounded-md bg-[var(--term-teal)] hover:bg-[#238e99] text-white font-semibold text-[11px] transition flex items-center justify-center gap-1 disabled:opacity-40"
                >
                  <Clock className="w-3 h-3" aria-hidden="true" />
                  <span>
                    Pasang{" "}
                    {pendingKind === "LIMIT_BUY"
                      ? "Limit Beli"
                      : pendingKind === "TAKE_PROFIT"
                      ? "Take Profit"
                      : "Stop Loss"}
                  </span>
                </button>
              </div>
            )}

            <AnimatePresence>
              {paperFeedback && (
                <motion.div
                  initial={shouldReduceMotion ? false : { opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_TERMINAL }}
                  className={`px-2 py-1 rounded border text-[10px] ${
                    paperFeedback.kind === "ok"
                      ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[var(--term-bull)]"
                      : "bg-[#EF4444]/15 border-[#EF4444]/35 text-[#FCA5A5]"
                  }`}
                >
                  {paperFeedback.text}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Sub-tab Posisi / Order Pending / Analitik Pro / Riwayat */}
          <div className="space-y-1.5 pt-1 border-t border-[var(--term-border)]">
            <div className="grid grid-cols-4 gap-0.5 bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)] text-[9.5px]">
              {(
                [
                  { id: "positions" as const, label: `Posisi (${evaluatedPortfolio.positions.length})` },
                  { id: "orders" as const, label: `Order (${pendingOrders.length})` },
                  { id: "analytics" as const, label: "Analitik" },
                  { id: "history" as const, label: `Log (${paperState.history.length})` },
                ] as const
              ).map((tab) => {
                const isSel = paperTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPaperTab(tab.id)}
                    className={`relative z-10 py-1 px-0.5 rounded transition-colors truncate ${
                      isSel ? "text-white font-semibold" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {isSel && (
                      <motion.span
                        layoutId="paper-portfolio-tab"
                        transition={SPRING_SNAP}
                        aria-hidden="true"
                        className="absolute inset-0 rounded bg-[var(--term-hover)] border border-[var(--term-border)] -z-10"
                      />
                    )}
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="divide-y divide-[var(--term-border)] max-h-[340px] overflow-y-auto terminal-scroll rounded-md bg-[var(--term-elevated)] border border-[var(--term-border)]">
              {paperTab === "positions" ? (
                evaluatedPortfolio.positions.length === 0 ? (
                  <div className="p-3 text-center text-[10.5px] text-slate-500">
                    Belum ada posisi virtual. Klik <strong className="text-slate-300">Beli</strong> untuk simulasi.
                  </div>
                ) : (
                  evaluatedPortfolio.positions.map((pos) => (
                    <button
                      key={pos.ticker}
                      type="button"
                      onClick={() => onSelectTicker(pos.ticker)}
                      className="w-full px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-[var(--term-hover)] text-left transition font-mono tnum"
                    >
                      <div>
                        <span className="font-bold text-slate-100">{pos.ticker}</span>
                        <span className="text-[9.5px] text-slate-500 block">
                          {pos.lots} lot &bull; Avg {formatNumber(Math.round(pos.avgPrice))}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10.5px] text-slate-200 block">
                          {formatRupiah(pos.marketValueRp)}
                        </span>
                        <span
                          className={`text-[9.5px] font-semibold ${
                            pos.unrealizedPnlRp >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                          }`}
                        >
                          {formatPersen(pos.unrealizedPnlPct, 1, true)}
                        </span>
                      </div>
                    </button>
                  ))
                )
              ) : paperTab === "orders" ? (
                pendingOrders.length === 0 ? (
                  <div className="p-3 text-center text-[10.5px] text-slate-500">
                    Belum ada Limit / TP / SL aktif. Pilih tab{" "}
                    <strong className="text-slate-300">Limit / TP / SL</strong> di atas.
                  </div>
                ) : (
                  pendingOrders.map((ord) => {
                    const livePx = livePriceMap[ord.ticker] || 0;
                    const diffPct =
                      livePx > 0 ? ((ord.triggerPrice - livePx) / livePx) * 100 : 0;
                    const badgeCls =
                      ord.kind === "LIMIT_BUY"
                        ? "bg-[#22C55E]/15 text-[var(--term-bull)]"
                        : ord.kind === "TAKE_PROFIT"
                        ? "bg-[#1E7B85]/25 text-[var(--term-teal-bright)]"
                        : "bg-[#EF4444]/15 text-[#FCA5A5]";
                    const badgeLabel =
                      ord.kind === "LIMIT_BUY"
                        ? "LMT"
                        : ord.kind === "TAKE_PROFIT"
                        ? "TP"
                        : "SL";
                    return (
                      <div
                        key={ord.id}
                        className="px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono tnum text-[10px]"
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTicker(ord.ticker)}
                          className="text-left min-w-0 hover:opacity-85"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className={`px-1 rounded text-[8.5px] font-bold ${badgeCls}`}>
                              {badgeLabel}
                            </span>
                            <span className="font-bold text-slate-100">{ord.ticker}</span>
                            <span className="text-slate-500">{ord.lots}L</span>
                          </div>
                          <span className="text-[9px] text-slate-400 block mt-0.5">
                            Pemicu {formatRupiah(ord.triggerPrice)}
                            {livePx > 0 ? ` (${formatPersen(diffPct, 1, true)})` : ""}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCancelPendingOrder(ord.id)}
                          title="Batalkan order pending"
                          aria-label={`Batalkan order ${ord.ticker}`}
                          className="p-1 rounded bg-[var(--term-bg)] hover:bg-[#EF4444]/20 border border-[var(--term-border)] text-slate-400 hover:text-[#FCA5A5] transition shrink-0"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })
                )
              ) : paperTab === "analytics" ? (
                <PortfolioAnalyticsPanel
                  analytics={portfolioAnalytics}
                  initialCashRp={paperState.initialCashRp}
                  onSelectTicker={onSelectTicker}
                  journalMap={journalMap}
                  tradeHistory={paperState.history}
                  totalReturnPct={evaluatedPortfolio.totalReturnPct}
                  ihsgChangePercent={ihsgChangePercent}
                />
              ) : paperState.history.length === 0 ? (
                <div className="p-3 text-center text-[10.5px] text-slate-500">
                  Belum ada riwayat transaksi simulasi.
                </div>
              ) : (
                paperState.history.slice(0, 10).map((tr) => {
                  const jEntry = journalMap[tr.id];
                  const isEditingThis = editingTradeId === tr.id;
                  return (
                    <div key={tr.id} className="px-2.5 py-1.5 space-y-1 text-[10px]">
                      <div className="flex items-center justify-between gap-2 font-mono tnum">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className={`px-1 rounded text-[9px] font-bold ${
                              tr.side === "BUY"
                                ? "bg-[#22C55E]/15 text-[var(--term-bull)]"
                                : "bg-[#EF4444]/15 text-[var(--term-bear)]"
                            }`}
                          >
                            {tr.side === "BUY" ? "B" : "J"}
                          </span>
                          <span className="text-slate-200 font-semibold">{tr.ticker}</span>
                          <span className="text-slate-500">{tr.lots}L</span>
                          {jEntry && (
                            <span
                              className={`px-1 py-0 rounded border text-[8.5px] font-sans font-semibold ${getStrategyBadgeClass(
                                jEntry.strategy
                              )}`}
                            >
                              {getStrategyLabel(jEntry.strategy)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="text-right">
                            <span className="text-slate-300">@ {formatNumber(tr.price)}</span>
                            {tr.realizedPnlRp !== undefined && (
                              <span
                                className={`block text-[9px] ${
                                  tr.realizedPnlRp >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                                }`}
                              >
                                {tr.realizedPnlRp >= 0 ? "+" : "-"}
                                {formatNumber(Math.abs(tr.realizedPnlRp))}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (isEditingThis) {
                                setEditingTradeId(null);
                              } else {
                                setEditingTradeId(tr.id);
                                setEditingDraftStrategy(jEntry?.strategy ?? "VALUE");
                                setEditingDraftNote(jEntry?.note ?? "");
                              }
                            }}
                            title="Edit tag strategi & catatan jurnal"
                            aria-label={`Edit jurnal transaksi ${tr.ticker}`}
                            className="p-1 rounded bg-[var(--term-bg)] hover:bg-[var(--term-hover)] border border-[var(--term-border)] text-slate-400 hover:text-[var(--term-teal-bright)] transition"
                          >
                            {jEntry ? (
                              <Pencil className="w-2.5 h-2.5" aria-hidden="true" />
                            ) : (
                              <BookText className="w-2.5 h-2.5" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                      </div>

                      {!isEditingThis && jEntry?.note && (
                        <p className="text-[9.5px] text-slate-400 italic leading-snug pl-5">
                          &ldquo;{jEntry.note}&rdquo;
                        </p>
                      )}

                      {isEditingThis && (
                        <div className="p-1.5 rounded bg-[var(--term-bg)] border border-[#1E7B85]/40 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {TRADE_STRATEGY_OPTIONS.map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setEditingDraftStrategy(opt.id)}
                                className={`px-1.5 py-0.2 rounded border text-[8.5px] transition ${
                                  editingDraftStrategy === opt.id
                                    ? opt.badgeClass
                                    : "bg-[var(--term-surface)] border-[var(--term-border)] text-slate-500"
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              id={`journal-edit-${tr.id}`}
                              name={`journalEdit-${tr.id}`}
                              type="text"
                              maxLength={MAX_JOURNAL_NOTE_LENGTH}
                              value={editingDraftNote}
                              onChange={(e) => setEditingDraftNote(e.target.value)}
                              placeholder="Catatan post-mortem..."
                              className="flex-1 min-w-0 px-1.5 py-1 rounded bg-[var(--term-surface)] border border-[var(--term-border)] text-[9.5px] text-slate-200 focus:outline-none focus:border-[var(--term-teal-bright)]"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                saveTradeJournal({
                                  tradeId: tr.id,
                                  strategy: editingDraftStrategy,
                                  note: editingDraftNote,
                                });
                                setEditingTradeId(null);
                              }}
                              aria-label="Simpan catatan jurnal"
                              className="p-1 rounded bg-[var(--term-teal)] hover:bg-[#1E7B85]/85 text-white transition"
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </TerminalSpotlightCard>
    </div>
  );
};

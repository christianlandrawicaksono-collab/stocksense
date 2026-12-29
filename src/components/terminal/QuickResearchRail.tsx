"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  formatNumber,
  formatPersen,
  formatRupiah,
  parseFormattedNumber,
} from "@/lib/format";
import { IDX_LOT_SIZE } from "@/lib/portfolio-allocator";
import { filterNewsByTicker } from "@/lib/news-brief";
import { computePositionTargetSimulation } from "@/lib/stock-health";
import {
  evaluateTargetBuyStatus,
  MAX_WATCHLIST_NOTE_LENGTH,
  type WatchlistEntryMeta,
  type WatchlistTargetSummary,
} from "@/lib/watchlist";
import type {
  AlertRuleCondition,
  BuildPriceAlertOutcome,
} from "@/lib/price-alerts";
import type { LiveMarketNewsItem } from "@/types/market";
import {
  Bell,
  Calculator,
  ExternalLink,
  Newspaper,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import {
  EASE_TERMINAL,
  SPRING_SNAP,
  TerminalSpotlightCard,
} from "./terminalMotion";

interface QuickResearchRailProps {
  ticker: string;
  companyName: string;
  currentPrice: number;
  dividendYield: number;
  fairValuePrice?: number;
  targetBuyPrice?: number;
  note?: string;
  watchlistBuySummary?: WatchlistTargetSummary;
  liveNewsItems?: LiveMarketNewsItem[];
  onSaveWatchlistMeta?: (ticker: string, meta: WatchlistEntryMeta | null) => void;
  onQuickAddAlert?: (params: {
    ticker: string;
    condition: AlertRuleCondition;
    rawThreshold: number;
    note?: string;
  }) => BuildPriceAlertOutcome;
  onSelectTicker?: (ticker: string) => void;
  onClose?: () => void;
}

const QUICK_BUDGET_PRESETS = [
  { label: "2 Jt", value: 2_000_000 },
  { label: "5 Jt", value: 5_000_000 },
  { label: "10 Jt", value: 10_000_000 },
  { label: "25 Jt", value: 25_000_000 },
];

const SLIDER_MIN_RP = 1_000_000;
const SLIDER_MAX_RP = 100_000_000;
const SLIDER_STEP_RP = 500_000;

export const QuickResearchRail: React.FC<QuickResearchRailProps> = ({
  ticker,
  companyName,
  currentPrice,
  dividendYield,
  fairValuePrice,
  targetBuyPrice,
  note,
  watchlistBuySummary,
  liveNewsItems = [],
  onSaveWatchlistMeta,
  onQuickAddAlert,
  onSelectTicker,
  onClose,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [topTab, setTopTab] = useState<"lot" | "target">("lot");
  const [bottomTab, setBottomTab] = useState<"signals" | "news">("signals");
  const [budgetStr, setBudgetStr] = useState<string>("5.000.000");
  const [quickAlertFeedback, setQuickAlertFeedback] = useState<{
    ticker: string;
    ok: boolean;
    text: string;
  } | null>(null);

  // Key drafts by ticker so switching stocks resets cleanly without effect-driven setState
  const [targetDraft, setTargetDraft] = useState<{
    ticker: string;
    priceStr: string;
    noteStr: string;
  }>({
    ticker,
    priceStr: targetBuyPrice ? formatNumber(targetBuyPrice) : "",
    noteStr: note || "",
  });

  const activePriceStr =
    targetDraft.ticker === ticker
      ? targetDraft.priceStr
      : targetBuyPrice
      ? formatNumber(targetBuyPrice)
      : "";
  const activeNoteStr =
    targetDraft.ticker === ticker ? targetDraft.noteStr : note || "";

  const budgetRp = useMemo(() => Math.max(0, parseFormattedNumber(budgetStr)), [budgetStr]);
  const sliderValue = Math.max(SLIDER_MIN_RP, Math.min(SLIDER_MAX_RP, budgetRp));
  const costPerLot = currentPrice > 0 ? currentPrice * IDX_LOT_SIZE : 0;
  const lots = costPerLot > 0 ? Math.floor(budgetRp / costPerLot) : 0;
  const allocatedRp = lots * costPerLot;
  const remainingCash = Math.max(0, budgetRp - allocatedRp);
  const estAnnualDiv = dividendYield > 0 ? allocatedRp * (dividendYield / 100) : 0;

  // Simulasi cepat potensi nilai posisi terhadap Harga Wajar P/E Mean atau Target Beli
  const simReferencePrice =
    fairValuePrice && fairValuePrice > 0
      ? fairValuePrice
      : targetBuyPrice && targetBuyPrice > 0
      ? targetBuyPrice
      : undefined;
  const simReferenceLabel =
    fairValuePrice && fairValuePrice > 0 ? "Harga Wajar P/E Mean" : "Target Beli";

  const targetSimulation = useMemo(
    () => computePositionTargetSimulation(currentPrice, simReferencePrice, lots, IDX_LOT_SIZE),
    [currentPrice, simReferencePrice, lots]
  );

  const targetEval = evaluateTargetBuyStatus(currentPrice, targetBuyPrice);

  const actionableSignals = useMemo(() => {
    if (!watchlistBuySummary) return [];
    return [...watchlistBuySummary.hitItems, ...watchlistBuySummary.nearItems].slice(0, 6);
  }, [watchlistBuySummary]);

  const relatedNews = useMemo(() => {
    const matched = filterNewsByTicker(liveNewsItems, ticker, companyName);
    return (matched.length > 0 ? matched : liveNewsItems).slice(0, 5);
  }, [liveNewsItems, ticker, companyName]);

  const handleBudgetChange = (raw: string) => {
    const num = parseFormattedNumber(raw);
    setBudgetStr(num > 0 ? formatNumber(num) : raw.trim() === "" ? "" : "0");
  };

  const handleTargetPriceInput = (raw: string) => {
    const num = parseFormattedNumber(raw);
    setTargetDraft({
      ticker,
      priceStr: num > 0 ? formatNumber(num) : raw.trim() === "" ? "" : "0",
      noteStr: activeNoteStr,
    });
  };

  const handleSaveTarget = () => {
    if (!onSaveWatchlistMeta) return;
    const parsedPrice = parseFormattedNumber(activePriceStr);
    const cleanedNote = activeNoteStr.trim();
    if (parsedPrice <= 0 && cleanedNote.length === 0) {
      onSaveWatchlistMeta(ticker, null);
    } else {
      onSaveWatchlistMeta(ticker, {
        ...(parsedPrice > 0 ? { targetBuyPrice: parsedPrice } : {}),
        ...(cleanedNote.length > 0 ? { note: cleanedNote } : {}),
      });
    }
  };

  return (
    <div className="space-y-1 font-sans text-xs">
      {/* Kartu Atas: Rax Trade Action Panel (Kalkulator Lot + Interactive Slider + Target Beli) */}
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden">
        <div className="relative z-10">
          <div className="px-3 py-1.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)] flex items-center justify-between gap-2">
            <div className="flex items-center space-x-1.5 font-semibold text-slate-200">
              <Calculator className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" aria-hidden="true" />
              <span className="text-[11px] uppercase tracking-wider font-mono text-slate-300">
                Aksi &amp; Lot
              </span>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Sembunyikan panel kanan"
                title="Sembunyikan panel kanan (])"
                className="p-1 rounded-[3px] text-slate-500 hover:text-white hover:bg-[var(--term-hover)] transition"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Switcher Hitung Lot vs Target Beli dengan layoutId */}
          <div className="p-1.5 border-b border-[var(--term-border)] bg-[var(--term-elevated)]">
            <div className="grid grid-cols-2 gap-0.5 bg-[var(--term-bg)] p-0.5 rounded-[3px] border border-[var(--term-border)]">
              {[
                { id: "lot" as const, label: `Hitung Lot (${ticker})` },
                { id: "target" as const, label: "Target Beli" },
              ].map((tab) => {
                const isActive = topTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setTopTab(tab.id)}
                    className={`relative z-10 py-1 rounded-[2px] text-center text-[11px] font-medium transition-colors ${
                      isActive ? "text-slate-100 font-semibold" : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="quick-rail-top-tab"
                        transition={SPRING_SNAP}
                        aria-hidden="true"
                        className="absolute inset-0 rounded-[2px] -z-10 bg-[var(--term-hover)] border border-[var(--term-border-strong)]"
                      />
                    )}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="p-3 space-y-3">
            <AnimatePresence mode="wait">
              {topTab === "lot" ? (
                <motion.div
                  key="quick-rail-lot"
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_TERMINAL }}
                  className="space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label htmlFor="quick-rail-budget" className="text-[11px] text-slate-400">
                        Anggaran Dana (Rp)
                      </label>
                      <span className="font-mono text-[10px] text-[var(--term-teal-bright)] tnum">
                        {costPerLot > 0 ? `${formatRupiah(costPerLot)} / lot` : "-"}
                      </span>
                    </div>

                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono">
                        Rp
                      </span>
                      <input
                        id="quick-rail-budget"
                        name="quickRailBudget"
                        type="text"
                        value={budgetStr}
                        onChange={(e) => handleBudgetChange(e.target.value)}
                        className="w-full pl-8 pr-2.5 py-1.5 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-md text-slate-100 font-mono tnum focus:outline-none focus:border-[var(--term-teal-bright)]"
                      />
                    </div>

                    {/* Interactive Budget Slider */}
                    <div className="space-y-1">
                      <input
                        type="range"
                        aria-label="Geser anggaran dana investasi"
                        min={SLIDER_MIN_RP}
                        max={SLIDER_MAX_RP}
                        step={SLIDER_STEP_RP}
                        value={sliderValue}
                        onChange={(e) =>
                          setBudgetStr(formatNumber(parseInt(e.target.value, 10) || SLIDER_MIN_RP))
                        }
                        className="w-full h-1.5 rounded-full appearance-none bg-[var(--term-hover)] accent-[#2DD4BF] cursor-pointer"
                      />
                      <div className="flex justify-between text-[9.5px] font-mono text-slate-500 tnum">
                        <span>1 Jt</span>
                        <span>25 Jt</span>
                        <span>50 Jt</span>
                        <span>100 Jt</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {QUICK_BUDGET_PRESETS.map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => setBudgetStr(formatNumber(p.value))}
                          className={`py-1 rounded-[3px] text-[10.5px] font-mono border transition ${
                            budgetRp === p.value
                              ? "bg-[var(--term-hover)] border-[var(--term-border-strong)] text-[var(--term-teal-bright)] font-semibold"
                              : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white hover:border-[var(--term-border-strong)]"
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Compact 4-KPI Summary Grid */}
                  <div className="grid grid-cols-2 gap-1 font-mono tnum">
                    <div className="p-2 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)]">
                      <span className="block text-[9.5px] text-slate-500 font-sans">Dapat Dibeli</span>
                      <span className="text-sm font-bold text-[var(--term-teal-bright)] block mt-0.5">
                        {lots} lot
                      </span>
                      <span className="text-[9.5px] text-slate-500">
                        {formatNumber(lots * IDX_LOT_SIZE)} lbr
                      </span>
                    </div>

                    <div className="p-2 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)]">
                      <span className="block text-[9.5px] text-slate-500 font-sans">Total Alokasi</span>
                      <span className="text-xs font-semibold text-slate-100 block mt-0.5 truncate">
                        {formatRupiah(allocatedRp)}
                      </span>
                      <span className="text-[9.5px] text-slate-500 truncate block">
                        Sisa {formatRupiah(remainingCash)}
                      </span>
                    </div>

                    <div className="p-2 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)]">
                      <span className="block text-[9.5px] text-slate-500 font-sans">Est. Dividen/Th</span>
                      <span className="text-xs font-semibold text-[var(--term-bull)] block mt-0.5 truncate">
                        {estAnnualDiv > 0 ? formatRupiah(estAnnualDiv) : "-"}
                      </span>
                    </div>

                    <div className="p-2 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)]">
                      <span className="block text-[9.5px] text-slate-500 font-sans">Div. Yield</span>
                      <span className="text-xs font-semibold text-slate-200 block mt-0.5">
                        {dividendYield > 0 ? formatPersen(dividendYield, 1) : "-"}
                      </span>
                    </div>
                  </div>

                  {/* Simulasi Potensi ke Harga Wajar / Target Beli */}
                  {targetSimulation && simReferencePrice && (
                    <div className="px-2.5 py-2 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)] space-y-1 font-mono tnum">
                      <div className="flex items-center justify-between text-[10px] font-sans text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                          <span>Proyeksi {simReferenceLabel}</span>
                        </span>
                        <span className="font-mono text-slate-300">
                          {formatRupiah(simReferencePrice)}
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5 text-[11px]">
                        <span className="text-slate-100 font-semibold whitespace-nowrap">
                          {formatRupiah(targetSimulation.projectedValueRp)}
                        </span>
                        <span
                          className={`text-[10.5px] font-semibold whitespace-nowrap ${
                            targetSimulation.returnPct >= 0 ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"
                          }`}
                        >
                          {formatPersen(targetSimulation.returnPct, 1, true)} (
                          {targetSimulation.profitLossRp >= 0 ? "+" : "-"}
                          {formatRupiah(Math.abs(targetSimulation.profitLossRp))})
                        </span>
                      </div>
                    </div>
                  )}
                </motion.div>
              ) : (
                <motion.div
                  key="quick-rail-target"
                  initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: EASE_TERMINAL }}
                  className="space-y-2.5"
                >
                  {targetBuyPrice && currentPrice > 0 && (
                    <div
                      className={`px-2.5 py-1.5 rounded-md border text-[11px] flex items-center justify-between ${
                        targetEval.status === "hit"
                          ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[var(--term-bull)]"
                          : targetEval.status === "near"
                          ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                          : "bg-[var(--term-elevated)] border-[var(--term-border)] text-slate-300"
                      }`}
                    >
                      <span className="inline-flex items-center space-x-1">
                        <Target className="w-3 h-3" aria-hidden="true" />
                        <span>
                          {targetEval.status === "hit"
                            ? "Area Beli"
                            : targetEval.status === "near"
                            ? "Mendekati Target"
                            : "Di atas Target"}
                        </span>
                      </span>
                      <span className="font-mono tnum font-semibold">
                        {formatPersen(targetEval.diffPercent, 1, true)}
                      </span>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="quick-rail-target"
                      className="text-[11px] text-slate-400 block mb-1"
                    >
                      Target Harga Beli (Rp)
                    </label>
                    <div className="relative">
                      <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono">
                        Rp
                      </span>
                      <input
                        id="quick-rail-target"
                        name="quickRailTarget"
                        type="text"
                        value={activePriceStr}
                        onChange={(e) => handleTargetPriceInput(e.target.value)}
                        placeholder="cth. 8.500"
                        className="w-full pl-8 pr-2.5 py-1.5 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-md text-slate-100 font-mono tnum focus:outline-none focus:border-[var(--term-teal-bright)]"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="quick-rail-note"
                      className="text-[11px] text-slate-400 block mb-1"
                    >
                      Catatan Riset
                    </label>
                    <input
                      id="quick-rail-note"
                      name="quickRailNote"
                      type="text"
                      maxLength={MAX_WATCHLIST_NOTE_LENGTH}
                      value={activeNoteStr}
                      onChange={(e) =>
                        setTargetDraft({
                          ticker,
                          priceStr: activePriceStr,
                          noteStr: e.target.value,
                        })
                      }
                      placeholder="Tesis akumulasi..."
                      className="w-full px-2.5 py-1.5 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-md text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[var(--term-teal-bright)]"
                    />
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={handleSaveTarget}
                      className="flex-1 py-1.5 px-3 rounded-full bg-[var(--term-teal)] hover:bg-[#196770] text-white font-semibold transition"
                    >
                      Simpan Target
                    </button>
                    {(targetBuyPrice || note) && (
                      <button
                        type="button"
                        onClick={() => {
                          onSaveWatchlistMeta?.(ticker, null);
                          setTargetDraft({ ticker, priceStr: "", noteStr: "" });
                        }}
                        className="py-1.5 px-2.5 rounded-full bg-[var(--term-hover)] hover:bg-red-950/50 text-slate-300 hover:text-red-300 border border-[var(--term-border)] transition"
                      >
                        Hapus
                      </button>
                    )}
                  </div>

                  {onQuickAddAlert && (
                    <div className="pt-2.5 border-t border-[var(--term-border)] space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px] text-slate-400">
                        <span className="inline-flex items-center gap-1 font-medium text-slate-300">
                          <Bell className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                          <span>Alert Cepat {ticker}</span>
                        </span>
                        <span>Ke Pusat Sinyal</span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 font-mono text-[10px]">
                        {[
                          {
                            label: "Naik +3%",
                            condition: "CHANGE_PCT_UP" as AlertRuleCondition,
                            rawThreshold: 3,
                            note: "Momentum +3%",
                          },
                          {
                            label: "Turun -3%",
                            condition: "CHANGE_PCT_DOWN" as AlertRuleCondition,
                            rawThreshold: 3,
                            note: "Koreksi -3%",
                          },
                          {
                            label: "Vol ≥ 2×",
                            condition: "VOLUME_SPIKE" as AlertRuleCondition,
                            rawThreshold: 2,
                            note: "Lonjakan volume 2×",
                          },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              const res = onQuickAddAlert({
                                ticker,
                                condition: preset.condition,
                                rawThreshold: preset.rawThreshold,
                                note: preset.note,
                              });
                              setQuickAlertFeedback({
                                ticker,
                                ok: res.ok,
                                text: res.ok
                                  ? `Alert ${preset.label} aktif`
                                  : res.error || "Gagal pasang alert",
                              });
                            }}
                            className="py-1 px-1.5 rounded bg-[var(--term-bg)] hover:bg-[#1E7B85]/20 border border-[var(--term-border)] hover:border-[#2DD4BF]/50 text-slate-300 hover:text-[var(--term-teal-bright)] transition"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      {quickAlertFeedback && quickAlertFeedback.ticker === ticker && (
                        <p
                          className={`text-[10px] ${
                            quickAlertFeedback.ok ? "text-[var(--term-teal-bright)]" : "text-[#F87171]"
                          }`}
                        >
                          {quickAlertFeedback.text}
                        </p>
                      )}
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </TerminalSpotlightCard>

      {/* Kartu Bawah: Sinyal Watchlist & Berita Terkait */}
      <TerminalSpotlightCard className="rounded-[4px] overflow-hidden">
        <div className="relative z-10">
          <div className="grid grid-cols-2 border-b border-[var(--term-border)] bg-[var(--term-elevated)]">
            {[
              {
                id: "signals" as const,
                label: `Sinyal (${actionableSignals.length})`,
                icon: <Target className="w-3 h-3 text-[var(--term-bull)]" aria-hidden="true" />,
              },
              {
                id: "news" as const,
                label: `Berita (${relatedNews.length})`,
                icon: <Newspaper className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />,
              },
            ].map((tab) => {
              const isActive = bottomTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setBottomTab(tab.id)}
                  className={`relative py-2 px-2 text-[11px] font-medium flex items-center justify-center space-x-1 transition ${
                    isActive ? "text-white font-semibold" : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {isActive && (
                    <motion.span
                      layoutId="quick-rail-bottom-tab"
                      transition={SPRING_SNAP}
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--term-teal-bright)]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="divide-y divide-[var(--term-border)] max-h-[280px] overflow-y-auto terminal-scroll">
            {bottomTab === "signals" ? (
              actionableSignals.length === 0 ? (
                <div className="p-4 text-center text-[11px] text-slate-400 leading-relaxed">
                  Belum ada saham Watchlist yang masuk{" "}
                  <span className="text-slate-200">Area Beli</span> atau dalam +5% target.
                </div>
              ) : (
                actionableSignals.map((sig) => (
                  <button
                    key={sig.ticker}
                    type="button"
                    onClick={() => onSelectTicker?.(sig.ticker)}
                    className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-[var(--term-hover)] text-left transition"
                  >
                    <div>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-mono font-bold text-slate-100">{sig.ticker}</span>
                        <span
                          className={`text-[9.5px] px-1.5 py-0.2 rounded font-mono ${
                            sig.status === "hit"
                              ? "bg-[#22C55E]/20 text-[var(--term-bull)]"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {sig.status === "hit" ? "Area Beli" : "Dekat"}
                        </span>
                      </div>
                      <span className="text-[10px] text-slate-500 font-mono tnum block">
                        Target {formatRupiah(sig.targetBuyPrice)}
                      </span>
                    </div>
                    <div className="text-right font-mono tnum">
                      <span className="text-slate-100 font-semibold block">
                        {formatRupiah(sig.price)}
                      </span>
                      <span
                        className={`text-[10px] ${
                          sig.status === "hit" ? "text-[var(--term-bull)]" : "text-amber-300"
                        }`}
                      >
                        {formatPersen(sig.diffPercent, 1, true)}
                      </span>
                    </div>
                  </button>
                ))
              )
            ) : relatedNews.length === 0 ? (
              <div className="p-4 text-center text-[11px] text-slate-400">
                Belum ada berita RSS terbaru saat ini.
              </div>
            ) : (
              relatedNews.map((item) => (
                <a
                  key={item.id}
                  href={item.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block px-3 py-2.5 hover:bg-[var(--term-hover)] transition space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="text-[var(--term-teal-bright)] font-medium truncate">{item.publisher}</span>
                    <span className="shrink-0 ml-2 font-mono">{item.publishedWib}</span>
                  </div>
                  <p className="text-[11px] text-slate-200 line-clamp-2 leading-snug font-medium">
                    {item.title}
                  </p>
                  <span className="inline-flex items-center space-x-1 text-[10px] text-slate-500">
                    <span>Buka sumber</span>
                    <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                  </span>
                </a>
              ))
            )}
          </div>
        </div>
      </TerminalSpotlightCard>
    </div>
  );
};

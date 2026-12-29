"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  ChevronDown,
  Copy,
  Network,
  PanelRight,
  Pin,
  Sparkles,
  Star,
  StickyNote,
  Target,
} from "lucide-react";
import type { IdxNotationDetectionResult } from "@/lib/idx-notations";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { MarketStatus } from "@/lib/market-hours";
import type { CanvasBacklinkMatch } from "@/lib/research-canvas";
import {
  formatCompactVolume,
  formatDesimal,
  formatMultiple,
  formatNumber,
  formatPersen,
  formatRupiah,
} from "@/lib/format";
import {
  MAX_WATCHLIST_NOTE_LENGTH,
  type TargetBuyEvaluation,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { StockHealthPillar } from "@/lib/stock-health";
import { StockHealthRibbon } from "./StockHealthRibbon";
import { AnimatedNumber, EASE_TERMINAL, PriceTickFlash } from "./terminalMotion";

export interface TerminalAssetHeaderStock {
  ticker: string;
  name: string;
  sector: string;
  currentPrice: number;
  change1D: number;
  marketCapTrillion: number;
}

interface TerminalAssetHeaderProps {
  selectedTicker: string;
  stock: TerminalAssetHeaderStock;
  quote?: MarketQuote;
  provider: MarketProvider;
  marketStatus?: MarketStatus | null;
  activePrice: number;
  activePbv: number;
  isMissingYahooTicker: boolean;
  healthPillars: StockHealthPillar[];
  onTriggerPillarAction: (action: StockHealthPillar["targetAction"]) => void;
  isInWatchlist: boolean;
  isWatchlistFull: boolean;
  onToggleWatchlist?: (ticker: string) => void;
  activeEntryMeta?: WatchlistEntryMeta;
  targetBuyEval: TargetBuyEvaluation;
  isTargetEditorOpen: boolean;
  targetEditorPriceStr: string;
  targetEditorNoteStr: string;
  onToggleTargetEditor: () => void;
  onTargetPriceInput: (rawVal: string) => void;
  onTargetNoteInput: (val: string) => void;
  onSaveTargetEditor: () => void;
  onDeleteTargetMeta: () => void;
  onCloseTargetEditor: () => void;
  hasSaveWatchlistMeta: boolean;
  onAskAiStock?: (ticker: string) => void;
  copiedResearchTicker: string | null;
  onCopyResearch: () => void;
  showPinnedCanvasState: boolean;
  onPinStockToCanvas: () => void;
  onBuildThesisBoard?: () => void;
  thesisBoardFullNotice?: boolean;
  canvasBacklinks?: readonly CanvasBacklinkMatch[];
  onOpenCanvasBoard?: (boardId: string) => void;
  isMarketStatsOpen: boolean;
  onToggleMarketStats: () => void;
  isQuickRailOpen?: boolean;
  onToggleQuickRail?: () => void;
  notationAssessment?: IdxNotationDetectionResult | null;
}

export const TerminalAssetHeader: React.FC<TerminalAssetHeaderProps> = ({
  selectedTicker,
  stock,
  quote,
  provider,
  marketStatus,
  activePrice,
  activePbv,
  isMissingYahooTicker,
  healthPillars,
  onTriggerPillarAction,
  isInWatchlist,
  isWatchlistFull,
  onToggleWatchlist,
  activeEntryMeta,
  targetBuyEval,
  isTargetEditorOpen,
  targetEditorPriceStr,
  targetEditorNoteStr,
  onToggleTargetEditor,
  onTargetPriceInput,
  onTargetNoteInput,
  onSaveTargetEditor,
  onDeleteTargetMeta,
  onCloseTargetEditor,
  hasSaveWatchlistMeta,
  onAskAiStock,
  copiedResearchTicker,
  onCopyResearch,
  showPinnedCanvasState,
  onPinStockToCanvas,
  onBuildThesisBoard,
  thesisBoardFullNotice = false,
  canvasBacklinks = [],
  onOpenCanvasBoard,
  isMarketStatsOpen,
  onToggleMarketStats,
  isQuickRailOpen = false,
  onToggleQuickRail,
  notationAssessment = null,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [openBacklinkScope, setOpenBacklinkScope] = useState<string | null>(null);
  const backlinkContainerRef = useRef<HTMLDivElement | null>(null);
  const isBacklinkMenuOpen =
    canvasBacklinks.length > 1 && openBacklinkScope === stock.ticker;

  useEffect(() => {
    if (!isBacklinkMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        backlinkContainerRef.current &&
        !backlinkContainerRef.current.contains(event.target as Node)
      ) {
        setOpenBacklinkScope(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpenBacklinkScope(null);
      }
    };
    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEsc);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEsc);
    };
  }, [isBacklinkMenuOpen]);

  const handleTriggerBacklink = () => {
    if (canvasBacklinks.length === 0) return;
    if (canvasBacklinks.length === 1) {
      onOpenCanvasBoard?.(canvasBacklinks[0].boardId);
      return;
    }
    setOpenBacklinkScope((prev) => (prev === stock.ticker ? null : stock.ticker));
  };
  return (
    <>
      {/* Header Bar: Identitas, Harga Live (Tick Flash + AnimatedNumber), Aksi Ringkas & 5-Pillar Health Ribbon */}
      <div className="p-2.5 sm:p-3 rounded-[6px] bg-[var(--term-surface)] space-y-2">
        {/* Baris 1: Identitas Emiten (Kiri) + Harga Terkini & Aksi Utama (Kanan) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-mono text-xl font-bold text-white tnum tracking-tight">
                {stock.ticker}
              </span>
              <span className="px-1.5 py-0.5 rounded-[2px] text-[10.5px] font-sans bg-[var(--term-elevated)] text-slate-300 border border-[var(--term-border)]">
                {stock.sector}
              </span>
              {notationAssessment?.hasWarning && notationAssessment.primaryLabel && (
                <span
                  title={notationAssessment.signals
                    .map((s) => `${s.badgeLabel}: ${s.summary} [${s.epistemic.sourceLabel}]`)
                    .join(" | ")}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[2px] border text-[10px] font-mono font-semibold ${
                    notationAssessment.signals.some((s) => s.severity === "high")
                      ? "bg-rose-500/15 border-rose-500/45 text-rose-300"
                      : "bg-amber-500/15 border-amber-500/40 text-amber-300"
                  }`}
                >
                  <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{notationAssessment.primaryLabel}</span>
                </span>
              )}
              <span className="text-xs text-slate-400 truncate max-w-[260px] hidden md:inline">
                {isMissingYahooTicker
                  ? "Emiten tidak terdaftar di BEI / Yahoo Finance"
                  : stock.name}
              </span>
            </div>
            <span className="text-xs text-slate-400 block mt-0.5 font-sans md:hidden">
              {isMissingYahooTicker
                ? "Emiten tidak terdaftar di BEI / Yahoo Finance"
                : stock.name}
            </span>
          </div>

          <div className="sm:text-right shrink-0">
            {activePrice > 0 ? (
              <div className="flex items-baseline sm:justify-end space-x-2">
                <PriceTickFlash
                  valueKey={`${stock.ticker}-${quote?.price ?? stock.currentPrice}`}
                  isPositive={(quote?.changePercent ?? stock.change1D) >= 0}
                  className="text-xl sm:text-2xl font-bold text-[var(--term-ink)] font-mono tnum"
                >
                  <AnimatedNumber
                    key={stock.ticker}
                    value={quote?.price ?? stock.currentPrice}
                    format={formatRupiah}
                  />
                </PriceTickFlash>
                <span
                  className={`text-xs font-semibold px-1.5 py-0.5 rounded-[3px] font-mono tnum ${
                    (quote?.changePercent ?? stock.change1D) >= 0
                      ? "text-[var(--term-bull)] bg-[#22C55E]/12 border border-[#22C55E]/25"
                      : "text-[var(--term-bear)] bg-[#EF4444]/12 border border-[#EF4444]/25"
                  }`}
                >
                  {formatPersen(quote?.changePercent ?? stock.change1D, 1, true)}
                </span>
              </div>
            ) : (
              <div className="flex items-baseline sm:justify-end space-x-2">
                <span className="text-xl font-bold text-slate-400 font-mono tnum">-</span>
              </div>
            )}
            <span className="text-[10.5px] text-slate-500 font-sans block mt-0.5">
              {provider === "yahoo" && quote && !quote.isFallback && quote.price > 0
                ? "Yahoo Finance Live"
                : provider === "yahoo"
                  ? "Data harga tidak tersedia"
                  : "Data ilustrasi"}
              {(provider === "yahoo" && !quote?.isFallback ? quote?.lastUpdated : null) ||
              marketStatus?.formattedTime
                ? ` • ${(provider === "yahoo" && !quote?.isFallback ? quote?.lastUpdated : null) || marketStatus?.formattedTime}`
                : ""}
            </span>
          </div>
        </div>

        {/* Baris 2: 5-Pillar Interactive Health Pods ala Rax Trade Score Pods */}
        <StockHealthRibbon
          ticker={stock.ticker}
          pillars={healthPillars}
          onTriggerPillarAction={onTriggerPillarAction}
        />

        {/* Baris 3: Tombol Aksi Saham & Toggle Statistik Ringkas */}
        <div className="pt-2 border-t border-[var(--term-border)] flex flex-wrap items-center justify-between gap-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {onToggleWatchlist && (
              <button
                type="button"
                onClick={() => onToggleWatchlist(selectedTicker)}
                disabled={!isInWatchlist && isWatchlistFull}
                className={`min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border transition disabled:opacity-50 ${
                  isInWatchlist
                    ? "bg-amber-500/12 border-amber-500/35 text-amber-300 hover:bg-amber-500/20"
                    : "bg-[#111622] border-[#1B2230] text-slate-300 hover:text-amber-300 hover:border-amber-500/35"
                }`}
                title={
                  isInWatchlist
                    ? `Hapus ${selectedTicker} dari Watchlist Saya`
                    : isWatchlistFull
                      ? "Watchlist Saya penuh (maks. 15 saham)"
                      : `Simpan ${selectedTicker} ke Watchlist Saya`
                }
              >
                <Star
                  className={`w-3 h-3 ${isInWatchlist ? "fill-amber-400 text-amber-400" : ""}`}
                />
                <span>{isInWatchlist ? "Di Watchlist" : "+ Watchlist"}</span>
              </button>
            )}
            {hasSaveWatchlistMeta && (
              <button
                type="button"
                onClick={onToggleTargetEditor}
                className={`min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border transition ${
                  targetBuyEval.status === "hit"
                    ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]"
                    : targetBuyEval.status === "near"
                      ? "bg-amber-500/12 border-amber-500/35 text-amber-300"
                      : activeEntryMeta?.targetBuyPrice ||
                          activeEntryMeta?.note ||
                          isTargetEditorOpen
                        ? "bg-[#161E2B] border-[#2DD4BF]/40 text-[#2DD4BF]"
                        : "bg-[#111622] border-[#1B2230] text-slate-300 hover:text-slate-100 hover:border-[#2A3446]"
                }`}
                title="Atur target harga beli & catatan pribadi untuk saham ini"
              >
                <Target className="w-3 h-3" />
                <span>
                  {activeEntryMeta?.targetBuyPrice
                    ? targetBuyEval.status === "hit"
                      ? `Area Beli ≤${formatNumber(activeEntryMeta.targetBuyPrice)}`
                      : `Target ${formatNumber(activeEntryMeta.targetBuyPrice)}`
                    : activeEntryMeta?.note
                      ? "Catatan"
                      : "Target Beli"}
                </span>
              </button>
            )}
            {onAskAiStock && (
              <button
                type="button"
                onClick={() => onAskAiStock(selectedTicker)}
                className="min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans bg-[#131924] hover:bg-[#1A2232] text-slate-200 font-medium border border-[#253145] hover:border-[#2DD4BF]/45 transition"
                title={`Analisis AI kontekstual untuk ${selectedTicker}`}
              >
                <Sparkles className="w-3 h-3 text-[#2DD4BF]" />
                <span>Tanya AI</span>
              </button>
            )}
            {activePrice > 0 && (
              <button
                type="button"
                onClick={onCopyResearch}
                className={`min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border transition ${
                  copiedResearchTicker === stock.ticker
                    ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]"
                    : "bg-[#111622] hover:bg-[#171E2C] border-[#1B2230] text-slate-300 hover:text-white"
                }`}
                title={`Salin ringkasan riset & valuasi ${selectedTicker} (Markdown)`}
              >
                {copiedResearchTicker === stock.ticker ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Tersalin</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Salin Riset</span>
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onPinStockToCanvas}
              className={`min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border transition ${
                showPinnedCanvasState
                  ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]"
                  : "bg-[#111622] hover:bg-[#171E2C] border-[#1B2230] text-slate-300 hover:text-[#2DD4BF] hover:border-[#2DD4BF]/40"
              }`}
              title={
                showPinnedCanvasState
                  ? `${selectedTicker} sudah disematkan di papan Canvas aktif`
                  : `Sematkan mini-chart ${selectedTicker} ke papan investigasi Canvas`
              }
            >
              {showPinnedCanvasState ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Di Canvas</span>
                </>
              ) : (
                <>
                  <Pin className="w-3 h-3 text-[#E11D48]" />
                  <span>+ Pin ke Canvas</span>
                </>
              )}
            </button>
            {onBuildThesisBoard && (
              <button
                type="button"
                onClick={onBuildThesisBoard}
                className={`min-h-[38px] sm:min-h-0 inline-flex items-center space-x-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border transition ${
                  thesisBoardFullNotice
                    ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                    : "bg-[#111622] hover:bg-[#1E7B85]/20 border-[#1B2230] hover:border-[#2DD4BF]/45 text-slate-300 hover:text-[#2DD4BF]"
                }`}
                title={`Bangun papan investigasi Canvas lengkap untuk ${selectedTicker} (saham + makro sektor + berita + 3 catatan tesis)`}
              >
                <Network className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                <span>{thesisBoardFullNotice ? "Papan Penuh (8/8)" : "Bangun Papan"}</span>
              </button>
            )}
            {canvasBacklinks.length > 0 && onOpenCanvasBoard && (
              <div ref={backlinkContainerRef} className="relative inline-flex">
                <button
                  type="button"
                  onClick={handleTriggerBacklink}
                  aria-expanded={canvasBacklinks.length > 1 ? isBacklinkMenuOpen : undefined}
                  aria-haspopup={canvasBacklinks.length > 1 ? "menu" : undefined}
                  title={
                    canvasBacklinks.length === 1
                      ? `Buka "${canvasBacklinks[0].boardTitle}" di Canvas`
                      : `Pilih dari ${canvasBacklinks.length} papan Canvas yang memuat ${stock.ticker}`
                  }
                  className="min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] text-[11px] font-sans border bg-[#131D26] hover:bg-[#1A2936] border-[#2DD4BF]/40 text-[#2DD4BF] transition tnum"
                >
                  <Pin className="w-3 h-3 text-[#E11D48] shrink-0" aria-hidden="true" />
                  <span>Ada di {canvasBacklinks.length} Papan Canvas</span>
                  {canvasBacklinks.length > 1 ? (
                    <ChevronDown className="w-3 h-3 opacity-80" aria-hidden="true" />
                  ) : (
                    <ArrowUpRight className="w-3 h-3 opacity-80" aria-hidden="true" />
                  )}
                </button>
                {isBacklinkMenuOpen && (
                  <div
                    role="menu"
                    aria-label={`Papan Canvas untuk ${stock.ticker}`}
                    className="absolute left-0 top-full mt-1 z-40 w-64 rounded-[6px] border border-[var(--term-border-strong)] bg-[var(--term-surface)] shadow-2xl p-1 space-y-0.5"
                  >
                    {canvasBacklinks.map((match) => (
                      <button
                        key={match.boardId}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setOpenBacklinkScope(null);
                          onOpenCanvasBoard(match.boardId);
                        }}
                        className="w-full px-2.5 py-1.5 rounded-[3px] text-left text-[11px] text-slate-200 hover:bg-[#172233] hover:text-[#2DD4BF] flex items-center justify-between gap-2 transition"
                      >
                        <span className="truncate font-medium">{match.boardTitle}</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-slate-400 shrink-0">
                          <span>{match.matchKinds.includes("stock") ? "Chart" : "Catatan"}</span>
                          <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
            <button
              type="button"
              aria-expanded={isMarketStatsOpen}
              onClick={onToggleMarketStats}
              className={`min-h-[38px] sm:min-h-0 inline-flex items-center gap-1 px-2.5 py-1.5 sm:py-1 rounded-[3px] border transition ${
                isMarketStatsOpen
                  ? "bg-[#161E2B] border-[#2A3446] text-[#2DD4BF]"
                  : "bg-[#111622] border-[#1B2230] text-slate-300 hover:text-white"
              }`}
            >
              <span>Statistik Pasar</span>
              <motion.span
                animate={{ rotate: isMarketStatsOpen ? 180 : 0 }}
                transition={{ duration: 0.2, ease: EASE_TERMINAL }}
                className="inline-flex"
                aria-hidden="true"
              >
                <ChevronDown className="w-3 h-3" />
              </motion.span>
            </button>

            {onToggleQuickRail && (
              <button
                type="button"
                onClick={onToggleQuickRail}
                className={`hidden xl:inline-flex items-center space-x-1 px-2.5 py-1 rounded-[3px] border transition ${
                  isQuickRailOpen
                    ? "bg-[#161E2B] border-[#2A3446] text-[#2DD4BF]"
                    : "bg-[#111622] border-[#1B2230] text-slate-300 hover:text-white"
                }`}
                title={
                  isQuickRailOpen
                    ? "Sembunyikan panel riset kanan (])"
                    : "Tampilkan panel Target & Lot Cepat di kanan (])"
                }
              >
                <PanelRight className="w-3 h-3" />
                <span>Panel Kanan</span>
              </button>
            )}
          </div>
        </div>

        {/* Collapsible 8-Stat Grid (default tertutup agar chart duduk tinggi above the fold) */}
        <AnimatePresence initial={false}>
          {isMarketStatsOpen && (
            <motion.div
              key="market-stats-drawer"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: EASE_TERMINAL }}
            >
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 pt-2 border-t border-white/[0.06]">
                {[
                  {
                    label: "Pembukaan",
                    value: quote?.open && quote.open > 0 ? formatRupiah(quote.open) : "-",
                  },
                  {
                    label: "Terendah",
                    value: quote?.dayLow && quote.dayLow > 0 ? formatRupiah(quote.dayLow) : "-",
                    tone: "text-[#EF4444]",
                  },
                  {
                    label: "Tertinggi",
                    value: quote?.dayHigh && quote.dayHigh > 0 ? formatRupiah(quote.dayHigh) : "-",
                    tone: "text-[#22C55E]",
                  },
                  {
                    label: "52W Rendah",
                    value:
                      quote?.fiftyTwoWeekLow && quote.fiftyTwoWeekLow > 0
                        ? formatRupiah(quote.fiftyTwoWeekLow)
                        : "-",
                  },
                  {
                    label: "52W Tinggi",
                    value:
                      quote?.fiftyTwoWeekHigh && quote.fiftyTwoWeekHigh > 0
                        ? formatRupiah(quote.fiftyTwoWeekHigh)
                        : "-",
                  },
                  {
                    label: "Avg Vol (3Bl)",
                    value: quote?.avgVolume3M ? formatCompactVolume(quote.avgVolume3M) : "-",
                  },
                  {
                    label: "Kap. Pasar",
                    value:
                      ((quote?.marketCapTrillion ?? stock.marketCapTrillion) ?? 0) > 0
                        ? `Rp ${formatDesimal((quote?.marketCapTrillion ?? stock.marketCapTrillion) ?? 0, 1)} T`
                        : "-",
                  },
                  {
                    label: "PBV Ratio",
                    value: activePbv > 0 ? formatMultiple(activePbv, 2) : "-",
                  },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="px-2.5 py-1.5 rounded-md bg-[#080A0F]/90 border border-white/[0.06] flex flex-col justify-between"
                  >
                    <span className="text-[10px] text-slate-500 font-sans truncate">
                      {stat.label}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold tnum truncate mt-0.5 ${
                        stat.tone ?? "text-slate-200"
                      }`}
                    >
                      {stat.value}
                    </span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Inline Editor & Preview Target Harga Beli / Catatan Pribadi */}
      {isTargetEditorOpen ? (
        <div className="px-4 py-3 border-t border-[var(--term-border)] bg-[var(--term-bg)] rounded-b-[6px] flex flex-col lg:flex-row lg:items-end gap-2.5 text-xs">
          <div className="w-full lg:w-48">
            <label
              htmlFor="watchlist-target-price"
              className="text-[11px] text-slate-400 block mb-1"
            >
              Target Harga Beli (Rp)
            </label>
            <div className="relative">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono">
                Rp
              </span>
              <input
                id="watchlist-target-price"
                name="targetBuyPrice"
                type="text"
                value={targetEditorPriceStr}
                onChange={(e) => onTargetPriceInput(e.target.value)}
                placeholder="cth. 8.500"
                className="w-full pl-8 pr-2.5 py-1.5 bg-[#111622] border border-[#20293A] rounded-lg text-slate-100 font-mono tnum focus:outline-none focus:border-[#1E7B85]"
              />
            </div>
          </div>

          <div className="flex-1">
            <label
              htmlFor="watchlist-target-note"
              className="text-[11px] text-slate-400 block mb-1"
            >
              Catatan Riset Pribadi (maks. {MAX_WATCHLIST_NOTE_LENGTH} karakter)
            </label>
            <input
              id="watchlist-target-note"
              name="targetNote"
              type="text"
              maxLength={MAX_WATCHLIST_NOTE_LENGTH}
              value={targetEditorNoteStr}
              onChange={(e) => onTargetNoteInput(e.target.value)}
              placeholder="cth. Akumulasi bertahap jika koreksi ke area -1 SD..."
              className="w-full px-3 py-1.5 bg-[#111622] border border-[#20293A] rounded-lg text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#1E7B85]"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onSaveTargetEditor}
              className="px-3 py-1.5 rounded-lg bg-[#1E7B85] hover:bg-[#1E7B85]/85 text-white font-medium transition"
            >
              Simpan Target
            </button>
            {(activeEntryMeta?.targetBuyPrice || activeEntryMeta?.note) && (
              <button
                type="button"
                onClick={onDeleteTargetMeta}
                className="px-2.5 py-1.5 rounded-lg bg-[#171F2C] hover:bg-red-950/50 text-slate-300 hover:text-red-300 border border-[#232F42] transition"
              >
                Hapus
              </button>
            )}
            <button
              type="button"
              onClick={onCloseTargetEditor}
              className="px-2.5 py-1.5 rounded-lg bg-[#111622] hover:bg-[#171F2C] text-slate-400 hover:text-slate-200 border border-[#20293A] transition"
            >
              Batal
            </button>
          </div>
        </div>
      ) : (
        activeEntryMeta?.note && (
          <div className="px-4 py-1.5 border-t border-[var(--term-border)] bg-[var(--term-bg)] rounded-b-[6px] flex items-center justify-between gap-2 text-[11px] text-slate-300">
            <div className="flex items-center space-x-2 min-w-0">
              <StickyNote className="w-3 h-3 text-[#2DD4BF] shrink-0" />
              <span className="truncate">
                <strong className="text-slate-400 font-normal">Catatan: </strong>
                {activeEntryMeta.note}
              </span>
            </div>
            {hasSaveWatchlistMeta && (
              <button
                type="button"
                onClick={onToggleTargetEditor}
                className="text-[#2DD4BF] hover:underline shrink-0"
              >
                Ubah
              </button>
            )}
          </div>
        )
      )}
    </>
  );
};

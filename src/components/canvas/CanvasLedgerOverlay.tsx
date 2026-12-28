"use client";

import React, { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Crosshair,
  Newspaper,
  ScrollText,
  Search,
  StickyNote,
  TrendingUp,
  Video,
  X,
} from "lucide-react";
import {
  CANVAS_EVIDENCE_STATUSES,
  nextCanvasEvidenceStatus,
} from "@/lib/epistemic";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { MarketQuote } from "@/lib/market-data";
import {
  type CanvasEvidenceStatus,
  type CanvasLedgerSummary,
  type CanvasNode,
} from "@/lib/research-canvas";
import type { MarketTickerItem } from "@/types/market";
import { EDGE_RELATION_META, EVIDENCE_UI_META, RAIL_FOCUS_RING } from "./canvasConstants";
import { useDialogFocusTrap } from "./useDialogFocusTrap";

interface CanvasLedgerOverlayProps {
  isOpen: boolean;
  isWarm: boolean;
  boardTitle: string;
  ledger: CanvasLedgerSummary;
  quotes: Record<string, MarketQuote>;
  macroTickers?: readonly MarketTickerItem[];
  activeStatusFilter: CanvasEvidenceStatus | "all";
  onChangeStatusFilter: (filter: CanvasEvidenceStatus | "all") => void;
  activeTickerFilter: string | null;
  onChangeTickerFilter: (ticker: string | null) => void;
  readOnly?: boolean;
  onFocusNodeOnCanvas: (node: CanvasNode) => void;
  onCycleNodeEvidenceStatus?: (nodeId: string, nextStatus: CanvasEvidenceStatus) => void;
  onOpenTickerInTerminal?: (ticker: string) => void;
  onClose: () => void;
}

const NODE_TYPE_LABELS: Record<Exclude<CanvasNode["type"], "zone">, string> = {
  stock: "Saham BEI",
  news: "Berita",
  macro: "Makro Pulse",
  video: "Video Desk",
  note: "Catatan Tesis",
};

function renderNodeTypeIcon(type: Exclude<CanvasNode["type"], "zone">) {
  switch (type) {
    case "stock":
      return <TrendingUp className="w-3.5 h-3.5 text-[#1E7B85] shrink-0" aria-hidden="true" />;
    case "news":
      return <Newspaper className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />;
    case "macro":
      return <Activity className="w-3.5 h-3.5 text-cyan-500 shrink-0" aria-hidden="true" />;
    case "video":
      return <Video className="w-3.5 h-3.5 text-rose-500 shrink-0" aria-hidden="true" />;
    case "note":
      return <StickyNote className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-hidden="true" />;
  }
}

export const CanvasLedgerOverlay: React.FC<CanvasLedgerOverlayProps> = ({
  isOpen,
  isWarm,
  boardTitle,
  ledger,
  quotes,
  macroTickers = [],
  activeStatusFilter,
  onChangeStatusFilter,
  activeTickerFilter,
  onChangeTickerFilter,
  readOnly = false,
  onFocusNodeOnCanvas,
  onCycleNodeEvidenceStatus,
  onOpenTickerInTerminal,
  onClose,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const [searchQuery, setSearchQuery] = useState("");
  const dialogRef = useRef<HTMLElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useDialogFocusTrap({
    isOpen,
    containerRef: dialogRef,
    initialFocusRef: searchInputRef,
    onEscape: (event) => {
      event.preventDefault();
      if (activeTickerFilter !== null) {
        onChangeTickerFilter(null);
      } else {
        onClose();
      }
    },
  });

  const macroBySymbol = useMemo(
    () => new Map(macroTickers.map((m) => [m.symbol.trim().toUpperCase(), m])),
    [macroTickers]
  );

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ledger.entries.filter((entry) => {
      if (activeStatusFilter !== "all" && entry.evidenceStatus !== activeStatusFilter) {
        return false;
      }
      if (activeTickerFilter && !entry.tickers.includes(activeTickerFilter)) {
        return false;
      }
      if (!q) return true;
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.subtitle.toLowerCase().includes(q) ||
        entry.epistemic.sourceLabel.toLowerCase().includes(q) ||
        entry.tickers.some((t) => t.toLowerCase().includes(q)) ||
        entry.relations.some(
          (r) =>
            r.label.toLowerCase().includes(q) ||
            r.peerTitle.toLowerCase().includes(q)
        )
      );
    });
  }, [activeStatusFilter, activeTickerFilter, ledger.entries, searchQuery]);

  const hasActiveFilters =
    activeStatusFilter !== "all" || activeTickerFilter !== null || searchQuery.trim().length > 0;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="canvas-ledger-backdrop"
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0 }}
          transition={{ duration: 0.16 }}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
          className={`fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 backdrop-blur-sm ${
            isWarm ? "bg-[#1D1B18]/35" : "bg-black/65"
          }`}
        >
          <motion.section
            ref={dialogRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`The Ledger — ${boardTitle}`}
            data-canvas-scrollable="true"
            initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-5xl h-[min(86vh,780px)] rounded-[12px] border shadow-2xl flex flex-col overflow-hidden ${
              isWarm
                ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
                : "bg-[#0D1118] border-[#223045] text-slate-100"
            }`}
          >
            {/* Header Bar */}
            <div
              className={`px-4 sm:px-5 py-3.5 border-b flex flex-wrap items-center justify-between gap-3 shrink-0 ${
                isWarm ? "bg-[#F4F0E6] border-[#E4DEC9]" : "bg-[#0B0F17] border-[#1C2536]"
              }`}
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <ScrollText className="w-4 h-4 text-[#1E7B85] shrink-0" aria-hidden="true" />
                  <h2 className="font-serif font-bold text-base sm:text-lg truncate">
                    The Ledger — {boardTitle}
                  </h2>
                  {activeTickerFilter && (
                    <span
                      className={`px-2 py-0.5 rounded-[4px] border font-mono text-[10.5px] font-bold ${
                        isWarm
                          ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                          : "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[#2DD4BF]"
                      }`}
                    >
                      {activeTickerFilter}
                    </span>
                  )}
                </div>
                <p
                  className={`text-[11px] font-mono mt-0.5 ${
                    isWarm ? "text-[#676E7E]" : "text-slate-400"
                  }`}
                >
                  {ledger.entries.length} entri bukti · {ledger.totalRelations} tali kausal ·{" "}
                  {ledger.tickers.length} emiten BEI terhubung
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2 py-1 rounded-[5px] border font-mono text-[10px] ${
                    isWarm
                      ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#5C564C]"
                      : "bg-[#111622] border-[#233044] text-slate-300"
                  }`}
                >
                  <kbd className="font-bold">ESC</kbd>
                  <span>{activeTickerFilter ? "Semua Ticker" : "Tutup Ledger"}</span>
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup The Ledger"
                  className={`h-8 w-8 rounded-[6px] border flex items-center justify-center transition ${RAIL_FOCUS_RING} ${
                    isWarm
                      ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                      : "bg-[#111622] border-[#233044] hover:bg-[#192334]"
                  }`}
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Filter & Cross-Ticker Bar */}
            <div
              className={`px-4 sm:px-5 py-3 border-b space-y-2.5 shrink-0 ${
                isWarm ? "bg-[#FAF8F2] border-[#E6E0D2]" : "bg-[#0B0F17]/60 border-[#1A2232]"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {/* Search */}
                <div
                  className={`flex items-center gap-2 px-2.5 h-8 rounded-[6px] border flex-1 min-w-[200px] max-w-sm ${
                    isWarm
                      ? "bg-white border-[#D8D1C2] focus-within:border-[#1E7B85]"
                      : "bg-[#080B11] border-[#223045] focus-within:border-[#2DD4BF]"
                  }`}
                >
                  <Search className="w-3.5 h-3.5 opacity-55 shrink-0" aria-hidden="true" />
                  <input
                    ref={searchInputRef}
                    id="canvas-ledger-search"
                    name="canvasLedgerSearch"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari bukti, sumber, atau relasi..."
                    className="w-full bg-transparent text-xs focus:outline-none placeholder:opacity-55"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      aria-label="Bersihkan pencarian Ledger"
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="w-3 h-3" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Evidence Status Filter Pills */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onChangeStatusFilter("all")}
                    className={`h-7 px-2.5 rounded-[5px] border text-[11px] font-medium transition ${RAIL_FOCUS_RING} ${
                      activeStatusFilter === "all"
                        ? isWarm
                          ? "bg-[#1D1B18] border-[#1D1B18] text-white"
                          : "bg-slate-200 border-slate-200 text-[#080A0F] font-semibold"
                        : isWarm
                        ? "bg-white border-[#D8D1C2] text-[#4D473E] hover:bg-[#EFECE3]"
                        : "bg-[#111622] border-[#233044] text-slate-300 hover:bg-[#172030]"
                    }`}
                  >
                    Semua ({ledger.entries.length})
                  </button>
                  {CANVAS_EVIDENCE_STATUSES.map((status) => {
                    const ui = EVIDENCE_UI_META[status];
                    const active = activeStatusFilter === status;
                    return (
                      <button
                        key={status}
                        type="button"
                        onClick={() =>
                          onChangeStatusFilter(active ? "all" : status)
                        }
                        className={`h-7 px-2.5 rounded-[5px] border text-[11px] font-mono font-semibold inline-flex items-center gap-1 transition ${RAIL_FOCUS_RING} ${
                          active
                            ? isWarm
                              ? ui.filterActiveWarm
                              : ui.filterActiveDark
                            : isWarm
                            ? "bg-white border-[#D8D1C2] text-[#4D473E] hover:bg-[#EFECE3]"
                            : "bg-[#111622] border-[#233044] text-slate-300 hover:bg-[#172030]"
                        }`}
                      >
                        <span aria-hidden="true">{ui.symbol}</span>
                        <span>{ui.shortLabel}</span>
                        <span className="opacity-75 tnum">({ledger.countsByStatus[status]})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cross-Ticker Chips */}
              {ledger.tickers.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span
                    className={`font-mono uppercase tracking-wider text-[9.5px] mr-1 ${
                      isWarm ? "text-[#676E7E]" : "text-slate-400"
                    }`}
                  >
                    Lintas-Ticker:
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeTickerFilter(null)}
                    className={`px-2 py-0.5 rounded-[4px] border font-mono transition ${RAIL_FOCUS_RING} ${
                      activeTickerFilter === null
                        ? isWarm
                          ? "bg-[#1E7B85] border-[#1E7B85] text-white font-semibold"
                          : "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[#2DD4BF] font-semibold"
                        : isWarm
                        ? "bg-white border-[#D8D1C2] text-[#5C564C] hover:bg-[#EFECE3]"
                        : "bg-[#111622] border-[#233044] text-slate-300 hover:bg-[#172030]"
                    }`}
                  >
                    Semua Emiten
                  </button>
                  {ledger.tickers.map((ticker) => {
                    const active = activeTickerFilter === ticker;
                    return (
                      <button
                        key={ticker}
                        type="button"
                        onClick={() => onChangeTickerFilter(active ? null : ticker)}
                        className={`px-2 py-0.5 rounded-[4px] border font-mono font-semibold transition ${RAIL_FOCUS_RING} ${
                          active
                            ? isWarm
                              ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                              : "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[#2DD4BF]"
                            : isWarm
                            ? "bg-white border-[#D8D1C2] text-[#1D1B18] hover:border-[#1E7B85]"
                            : "bg-[#111622] border-[#233044] text-slate-200 hover:border-[#2DD4BF]/60"
                        }`}
                      >
                        {ticker}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Chronological Timeline Entries & Conviction Balance Card */}
            <div
              className="flex-1 overflow-y-auto terminal-scroll p-4 sm:p-5 space-y-3"
              style={{ colorScheme: isWarm ? "light" : "dark" }}
            >
              {/* Kartu Keseimbangan Bukti Tesis */}
              {(() => {
                const cb = ledger.convictionBalance;
                const verdictBadgeClass =
                  cb.verdict === "bullish_conviction"
                    ? isWarm
                      ? "bg-[#ECFDF5] border-[#0D6343]/40 text-[#0D6343]"
                      : "bg-[#0B241E] border-[#22C55E]/40 text-[#4ADE80]"
                    : cb.verdict === "challenged"
                    ? isWarm
                      ? "bg-[#FFF1F2] border-[#990F3D]/40 text-[#990F3D]"
                      : "bg-[#2A0E16] border-[#FB7185]/40 text-[#FDA4AF]"
                    : cb.verdict === "balanced"
                    ? isWarm
                      ? "bg-[#FFFBEB] border-[#D97706]/40 text-[#92400E]"
                      : "bg-[#261B0A] border-[#F59E0B]/40 text-[#FCD34D]"
                    : isWarm
                    ? "bg-[#F4F0E6] border-[#D8D1C2] text-[#5C564C]"
                    : "bg-[#111622] border-[#233044] text-slate-300";

                const supportWidthPct = cb.supportSharePct ?? 50;
                const contradictWidthPct = 100 - supportWidthPct;

                return (
                  <section
                    aria-label="Keseimbangan Bukti Tesis"
                    className={`rounded-[8px] border p-3.5 space-y-2.5 ${
                      isWarm
                        ? "bg-[#FAF8F2] border-[#DDD7C9]"
                        : "bg-[#0B0F17] border-[#1F293B]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-[10.5px] font-bold uppercase tracking-wider ${
                            isWarm ? "text-[#1D1B18]" : "text-slate-100"
                          }`}
                        >
                          Keseimbangan Bukti Tesis
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-[4px] border font-mono text-[10px] font-semibold ${verdictBadgeClass}`}
                        >
                          {cb.verdictLabel}
                        </span>
                      </div>
                      {cb.weightedSupportPct !== null && (
                        <span
                          className={`font-mono text-[11px] font-bold tnum ${
                            isWarm ? "text-[#4D473E]" : "text-slate-300"
                          }`}
                        >
                          {cb.weightedSupportPct}% bobot mendukung
                        </span>
                      )}
                    </div>

                    {cb.classifiedBalanceTotal === 0 ? (
                      <p
                        className={`text-xs leading-relaxed ${
                          isWarm ? "text-[#5C564C]" : "text-slate-400"
                        }`}
                      >
                        Belum ada tali berlabel <strong>Mendukung</strong> atau{" "}
                        <strong>Membantah</strong>. Klik tali catenary di kanvas untuk
                        mengklasifikasikan relasi bukti secara manual.
                      </p>
                    ) : (
                      <>
                        <div
                          className={`h-2 w-full rounded-full overflow-hidden flex ${
                            isWarm ? "bg-[#E5E0D4]" : "bg-[#192233]"
                          }`}
                          aria-hidden="true"
                        >
                          <div
                            className={isWarm ? "bg-[#0D6343]" : "bg-[#22C55E]"}
                            style={{ width: `${supportWidthPct}%` }}
                          />
                          <div
                            className={isWarm ? "bg-[#990F3D]" : "bg-[#EF4444]"}
                            style={{ width: `${contradictWidthPct}%` }}
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div
                            className={`rounded-[6px] border px-2.5 py-2 space-y-1 ${
                              isWarm
                                ? "bg-white border-[#D6E6DF]"
                                : "bg-[#111622] border-[#1A332A]"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono">
                              <span
                                className={`font-bold ${
                                  isWarm ? "text-[#0D6343]" : "text-[#4ADE80]"
                                }`}
                              >
                                + Mendukung
                              </span>
                              <span className="font-bold tnum">{cb.supports.total} tali</span>
                            </div>
                            <div
                              className={`flex flex-wrap gap-2 font-mono text-[10px] tnum ${
                                isWarm ? "text-[#5C564C]" : "text-slate-400"
                              }`}
                            >
                              <span>● Terverifikasi {cb.supports.verified}</span>
                              <span>○ Klaim {cb.supports.claim}</span>
                              <span>◌ Target {cb.supports.target}</span>
                            </div>
                          </div>

                          <div
                            className={`rounded-[6px] border px-2.5 py-2 space-y-1 ${
                              isWarm
                                ? "bg-white border-[#EAD4DA]"
                                : "bg-[#111622] border-[#3A1B24]"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono">
                              <span
                                className={`font-bold ${
                                  isWarm ? "text-[#990F3D]" : "text-[#FDA4AF]"
                                }`}
                              >
                                ≠ Membantah
                              </span>
                              <span className="font-bold tnum">{cb.contradicts.total} tali</span>
                            </div>
                            <div
                              className={`flex flex-wrap gap-2 font-mono text-[10px] tnum ${
                                isWarm ? "text-[#5C564C]" : "text-slate-400"
                              }`}
                            >
                              <span>● Terverifikasi {cb.contradicts.verified}</span>
                              <span>○ Klaim {cb.contradicts.claim}</span>
                              <span>◌ Target {cb.contradicts.target}</span>
                            </div>
                          </div>
                        </div>
                      </>
                    )}

                    {(cb.catalystCount > 0 || cb.hedgesCount > 0 || cb.unclassifiedCount > 0) && (
                      <div
                        className={`flex flex-wrap items-center gap-2 pt-1 font-mono text-[10px] tnum ${
                          isWarm ? "text-[#676E7E]" : "text-slate-400"
                        }`}
                      >
                        {cb.catalystCount > 0 && <span>⚡ Katalis: {cb.catalystCount}</span>}
                        {cb.hedgesCount > 0 && <span>◈ Lindung Nilai: {cb.hedgesCount}</span>}
                        {cb.unclassifiedCount > 0 && (
                          <span>• Umum/Belum Diklasifikasi: {cb.unclassifiedCount}</span>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}

              {filteredEntries.length === 0 ? (
                <div
                  className={`rounded-[8px] border border-dashed p-8 text-center space-y-2.5 ${
                    isWarm
                      ? "bg-[#FAF8F2] border-[#D8D1C2] text-[#5C564C]"
                      : "bg-[#080B11] border-[#1F293B] text-slate-400"
                  }`}
                >
                  <p className="text-sm font-semibold">
                    {ledger.entries.length === 0
                      ? "Papan investigasi belum memiliki kartu bukti."
                      : "Tidak ada entri bukti yang cocok dengan filter Ledger."}
                  </p>
                  <p className="text-xs opacity-80">
                    {ledger.entries.length === 0
                      ? "Tambahkan kliping berita, grafik saham BEI, makro pulse, atau catatan tesis untuk mengisi kronologi."
                      : "Coba ubah filter status bukti, ticker, atau kata kunci pencarian."}
                  </p>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeStatusFilter("all");
                        onChangeTickerFilter(null);
                        setSearchQuery("");
                      }}
                      className="mt-1 px-3 py-1.5 rounded-[5px] bg-[#1E7B85] hover:bg-[#17646D] text-white text-xs font-semibold transition"
                    >
                      Reset Filter Ledger
                    </button>
                  )}
                </div>
              ) : (
                <div
                  className={`relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px ${
                    isWarm ? "before:bg-[#D8D1C2]" : "before:bg-[#223045]"
                  }`}
                >
                  {filteredEntries.map((entry) => {
                    const evUi = EVIDENCE_UI_META[entry.evidenceStatus];
                    const stockQuote =
                      entry.node.type === "stock" ? quotes[entry.node.ticker] : undefined;
                    const macroItem =
                      entry.node.type === "macro"
                        ? macroBySymbol.get(entry.node.symbol.trim().toUpperCase())
                        : undefined;

                    return (
                      <article
                        key={entry.nodeId}
                        className={`relative rounded-[8px] border p-3.5 transition ${
                          entry.evidenceStatus === "target" ? "border-dashed" : "border-solid"
                        } ${
                          isWarm
                            ? "bg-white border-[#DDD7C9] hover:border-[#1E7B85]/60"
                            : "bg-[#111622] border-[#1F293B] hover:border-[#2DD4BF]/50"
                        }`}
                      >
                        {/* Timeline spine node marker */}
                        <span
                          aria-hidden="true"
                          className="absolute -left-[18px] top-4 w-3 h-3 rounded-full border-2 flex items-center justify-center text-[8px]"
                          style={{
                            borderColor: isWarm ? evUi.accentColorWarm : evUi.accentColorDark,
                            backgroundColor: isWarm ? "#FCFBF7" : "#0D1118",
                          }}
                        />

                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-mono">
                            {readOnly || !onCycleNodeEvidenceStatus ? (
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border font-semibold ${
                                  isWarm ? evUi.pillWarm : evUi.pillDark
                                }`}
                              >
                                <span aria-hidden="true">{evUi.symbol}</span>
                                <span>{evUi.label}</span>
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onCycleNodeEvidenceStatus(
                                    entry.nodeId,
                                    nextCanvasEvidenceStatus(entry.evidenceStatus)
                                  )
                                }
                                title="Klik untuk ubah status bukti"
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border font-semibold transition hover:brightness-110 ${
                                  isWarm ? evUi.pillWarm : evUi.pillDark
                                }`}
                              >
                                <span aria-hidden="true">{evUi.symbol}</span>
                                <span>{evUi.label}</span>
                              </button>
                            )}

                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] border ${
                                isWarm
                                  ? "bg-[#F4F0E6] border-[#DDD7C9] text-[#4D473E]"
                                  : "bg-[#080B11] border-[#223045] text-slate-300"
                              }`}
                            >
                              {renderNodeTypeIcon(entry.nodeType)}
                              <span>{NODE_TYPE_LABELS[entry.nodeType]}</span>
                            </span>

                            <span className={isWarm ? "text-[#676E7E]" : "text-slate-400"}>
                              {entry.epistemic.sourceLabel} · {entry.timeLabel}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onFocusNodeOnCanvas(entry.node)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[4px] border text-[11px] font-medium transition ${RAIL_FOCUS_RING} ${
                                isWarm
                                  ? "bg-[#F4F0E6] border-[#D8D1C2] hover:bg-[#1E7B85] hover:border-[#1E7B85] hover:text-white"
                                  : "bg-[#080B11] border-[#253247] hover:bg-[#1E7B85] hover:border-[#1E7B85] hover:text-white"
                              }`}
                            >
                              <Crosshair className="w-3 h-3" aria-hidden="true" />
                              <span>Fokus di Kanvas</span>
                            </button>
                          </div>
                        </div>

                        <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                          <h3 className="font-semibold text-sm leading-snug">
                            {entry.title}
                          </h3>
                          {stockQuote && stockQuote.price > 0 && (
                            <span className="font-mono text-xs font-bold tnum">
                              {formatRupiah(stockQuote.price)}{" "}
                              <span
                                className={
                                  stockQuote.changePercent >= 0
                                    ? isWarm
                                      ? "text-[#0D6343]"
                                      : "text-[#22C55E]"
                                    : isWarm
                                    ? "text-[#990F3D]"
                                    : "text-[#EF4444]"
                                }
                              >
                                ({formatPersen(stockQuote.changePercent, 1, true)})
                              </span>
                            </span>
                          )}
                          {macroItem && (
                            <span className="font-mono text-xs font-bold tnum">
                              {macroItem.value}{" "}
                              <span
                                className={
                                  macroItem.change >= 0
                                    ? isWarm
                                      ? "text-[#0D6343]"
                                      : "text-[#22C55E]"
                                    : isWarm
                                    ? "text-[#990F3D]"
                                    : "text-[#EF4444]"
                                }
                              >
                                ({formatPersen(macroItem.change, 2, true)})
                              </span>
                            </span>
                          )}
                        </div>

                        {entry.subtitle && (
                          <p
                            className={`mt-1 text-xs leading-relaxed line-clamp-2 ${
                              isWarm ? "text-[#4E5563]" : "text-slate-400"
                            }`}
                          >
                            {entry.subtitle}
                          </p>
                        )}

                        {/* Cross-Ticker Chips & Causal Thread Links */}
                        {(entry.tickers.length > 0 || entry.relations.length > 0) && (
                          <div className="mt-2.5 pt-2 border-t border-current/10 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                            {entry.tickers.map((ticker) => (
                              <span key={ticker} className="inline-flex items-center">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onChangeTickerFilter(
                                      activeTickerFilter === ticker ? null : ticker
                                    )
                                  }
                                  title={`Filter Ledger untuk ${ticker}`}
                                  className={`px-1.5 py-0.5 rounded-l-[3px] border font-mono font-bold transition ${
                                    activeTickerFilter === ticker
                                      ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                                      : isWarm
                                      ? "bg-[#F4F3EE] border-[#D5D2C9] text-[#1D1F23] hover:border-[#1E7B85]"
                                      : "bg-[#080B11] border-[#253145] text-[#2DD4BF] hover:border-[#2DD4BF]"
                                  }`}
                                >
                                  {ticker}
                                </button>
                                {onOpenTickerInTerminal && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenTickerInTerminal(ticker)}
                                    title={`Buka ${ticker} di Terminal`}
                                    aria-label={`Buka ${ticker} di Terminal`}
                                    className={`px-1 py-0.5 rounded-r-[3px] border border-l-0 transition ${
                                      isWarm
                                        ? "bg-[#F4F3EE] border-[#D5D2C9] text-[#0D7680] hover:bg-[#1E7B85] hover:text-white"
                                        : "bg-[#080B11] border-[#253145] text-slate-400 hover:bg-[#1E7B85] hover:text-white"
                                    }`}
                                  >
                                    <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </span>
                            ))}

                            {entry.relations.map((rel) => {
                              const relUi = EVIDENCE_UI_META[rel.evidenceStatus];
                              const semUi = rel.relation
                                ? EDGE_RELATION_META[rel.relation]
                                : null;
                              return (
                                <span
                                  key={`${entry.nodeId}-${rel.edgeId}-${rel.direction}`}
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-mono text-[10px] max-w-[340px] truncate ${
                                    rel.evidenceStatus === "target" ? "border-dashed" : ""
                                  } ${
                                    isWarm
                                      ? "bg-[#FAF8F2] border-[#D8D1C2] text-[#4D473E]"
                                      : "bg-[#080B11] border-[#223045] text-slate-300"
                                  }`}
                                  title={`${semUi ? `[${semUi.label}] ` : ""}${
                                    rel.direction === "outgoing" ? "Menuju" : "Dari"
                                  } ${rel.peerTitle}`}
                                >
                                  <span aria-hidden="true">{relUi.symbol}</span>
                                  {semUi && (
                                    <span
                                      className={`px-1 rounded-full text-[9px] font-bold ${
                                        isWarm ? semUi.chipWarm : semUi.chipDark
                                      }`}
                                    >
                                      {semUi.symbol} {semUi.shortLabel}
                                    </span>
                                  )}
                                  {rel.direction === "outgoing" ? (
                                    <ArrowRight className="w-2.5 h-2.5 text-[#E11D48] shrink-0" />
                                  ) : (
                                    <ArrowLeft className="w-2.5 h-2.5 text-[#1E7B85] shrink-0" />
                                  )}
                                  <span className="font-semibold shrink-0">{rel.label}:</span>
                                  <span className="truncate opacity-80">{rel.peerTitle}</span>
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.section>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

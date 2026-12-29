"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Calculator,
  Globe,
  PanelLeft,
  Sparkles,
  Target,
} from "lucide-react";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { MarketProvider } from "@/lib/market-data";

interface TerminalBottomDockProps {
  selectedTicker: string;
  activePrice: number;
  changePercent: number;
  provider: MarketProvider;
  isGlobalDeckOpen: boolean;
  isWatchlistVisible: boolean;
  isQuickRailVisible: boolean;
  isAiModalOpen: boolean;
  watchlistCount: number;
  actionableSignalCount: number;
  onToggleGlobalDeck: () => void;
  onToggleWatchlistPane: () => void;
  onToggleQuickRail: () => void;
  onToggleAiModal: () => void;
  onOpenCommandSearch: () => void;
}

/**
 * Persistent Ultra-Slim Bottom Utility Dock (~36px) ala Rax Trade untuk Unified Terminal:
 * Mengontrol Radar Globe 3D (G), Watchlist ([), Kalkulator Lot (]), dan AI Analis secara instan.
 */
export const TerminalBottomDock: React.FC<TerminalBottomDockProps> = ({
  selectedTicker,
  activePrice,
  changePercent,
  provider,
  isGlobalDeckOpen,
  isWatchlistVisible,
  isQuickRailVisible,
  isAiModalOpen,
  watchlistCount,
  actionableSignalCount,
  onToggleGlobalDeck,
  onToggleWatchlistPane,
  onToggleQuickRail,
  onToggleAiModal,
  onOpenCommandSearch,
}) => {
  const isUp = changePercent >= 0;

  return (
    <div
      role="region"
      aria-label="Dock Utilitas Terminal"
      className="fixed bottom-0 left-0 right-0 z-30 h-11 sm:h-9 bg-[var(--term-surface)] border-t border-[var(--term-border)] px-2.5 sm:px-5 flex items-center justify-between gap-2 text-[11px] font-sans text-slate-300"
    >
      {/* Kiri: Widget Quick Toggles */}
      <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          aria-pressed={isGlobalDeckOpen}
          onClick={onToggleGlobalDeck}
          title="Tampilkan / sembunyikan Radar Globe 3D & Ikhtisar (pintasan G)"
          className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-2.5 py-1 sm:py-0.5 rounded-[3px] border transition whitespace-nowrap ${
            isGlobalDeckOpen
              ? "bg-[var(--term-hover)] border-[var(--term-border-strong)] text-slate-100"
              : "bg-transparent border-transparent text-slate-400 hover:text-slate-200 hover:bg-[var(--term-elevated)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              isGlobalDeckOpen ? "bg-[var(--term-teal-bright)]" : "bg-slate-600"
            }`}
          />
          <Globe className="w-3 h-3" aria-hidden="true" />
          <span className="hidden sm:inline">Globe 3D</span>
          <span className="sm:hidden">Globe</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          aria-pressed={isWatchlistVisible}
          onClick={onToggleWatchlistPane}
          title="Tampilkan / sembunyikan Watchlist (pintasan [)"
          className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-2.5 py-1 sm:py-0.5 rounded-[3px] border transition whitespace-nowrap ${
            isWatchlistVisible
              ? "bg-[var(--term-hover)] border-[var(--term-border-strong)] text-slate-100"
              : "bg-transparent border-transparent text-slate-400 hover:text-slate-200 hover:bg-[var(--term-elevated)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              isWatchlistVisible ? "bg-[var(--term-teal-bright)]" : "bg-slate-600"
            }`}
          />
          <PanelLeft className="w-3 h-3" aria-hidden="true" />
          <span>Watchlist</span>
          <span className="font-mono text-[10px] text-slate-400 tnum">({watchlistCount})</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          aria-pressed={isQuickRailVisible}
          onClick={onToggleQuickRail}
          title="Tampilkan / sembunyikan Desk Trading, Kalkulator Lot & Target (pintasan ])"
          className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-2.5 py-1 sm:py-0.5 rounded-[3px] border transition whitespace-nowrap ${
            isQuickRailVisible
              ? "bg-[var(--term-hover)] border-[var(--term-border-strong)] text-slate-100"
              : "bg-transparent border-transparent text-slate-400 hover:text-slate-200 hover:bg-[var(--term-elevated)]"
          }`}
        >
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              isQuickRailVisible ? "bg-[var(--term-teal-bright)]" : "bg-slate-600"
            }`}
          />
          <Calculator className="w-3 h-3" aria-hidden="true" />
          <span className="hidden sm:inline">Desk &amp; Lot</span>
          <span className="sm:hidden">Desk</span>
          {actionableSignalCount > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1 py-0 rounded-[2px] bg-[#22C55E]/15 text-[var(--term-bull)] font-mono text-[9.5px] font-bold tnum">
              <Target className="w-2.5 h-2.5" aria-hidden="true" />
              {actionableSignalCount}
            </span>
          )}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.96 }}
          aria-pressed={isAiModalOpen}
          onClick={onToggleAiModal}
          title="Buka / tutup Panel Konsultasi AI"
          className={`min-h-[36px] sm:min-h-0 inline-flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-2.5 py-1 sm:py-0.5 rounded-[3px] border transition whitespace-nowrap ${
            isAiModalOpen
              ? "bg-[var(--term-hover)] border-[#2DD4BF]/45 text-[var(--term-teal-bright)] font-semibold"
              : "bg-transparent border-transparent text-slate-400 hover:text-slate-200 hover:bg-[var(--term-elevated)]"
          }`}
        >
          <Sparkles className="w-3 h-3 text-[#2DD4BF]/80" aria-hidden="true" />
          <span className="hidden sm:inline">AI Analis</span>
          <span className="sm:hidden">AI</span>
        </motion.button>
      </div>

      {/* Kanan: Telemetri Saham Aktif & Pintasan Keyboard (disembunyikan di < sm agar 4 tombol dock muat penuh di HP) */}
      <div
        className={`hidden sm:flex items-center gap-3 shrink-0 font-mono tnum transition-transform duration-200 ${
          isAiModalOpen ? "xl:-translate-x-[440px]" : ""
        }`}
      >
        <button
          type="button"
          onClick={onOpenCommandSearch}
          title="Ganti emiten cepat (S / ⌘K)"
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-[3px] bg-[var(--term-elevated)] border border-[var(--term-border)] hover:border-[var(--term-border-strong)] transition"
        >
          <span className="font-bold text-white">{selectedTicker}</span>
          {activePrice > 0 && (
            <>
              <span className="text-slate-300">{formatRupiah(activePrice)}</span>
              <span className={isUp ? "text-[var(--term-bull)]" : "text-[var(--term-bear)]"}>
                {formatPersen(changePercent, 1, true)}
              </span>
            </>
          )}
        </button>

        <span className="hidden md:inline-flex items-center gap-1.5 text-[10px] text-slate-400 font-sans">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full ${
              provider === "yahoo" ? "bg-[var(--term-bull)]" : "bg-amber-400"
            }`}
          />
          <span>{provider === "yahoo" ? "Yahoo Live" : "Ilustrasi"}</span>
        </span>

        <span
          className={`items-center gap-1.5 text-[10px] text-slate-500 ${
            isAiModalOpen ? "hidden" : "hidden xl:inline-flex"
          }`}
        >
          <kbd className="px-1 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-[2px] text-slate-300">S</kbd>
          <span className="font-sans">Cari</span>
          <span>&bull;</span>
          <kbd className="px-1 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-[2px] text-slate-300">G</kbd>
          <span className="font-sans">Globe</span>
          <span>&bull;</span>
          <kbd className="px-1 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-[2px] text-slate-300">[</kbd>
          <kbd className="px-1 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-[2px] text-slate-300">]</kbd>
          <span className="font-sans">Panel</span>
          <span>&bull;</span>
          <kbd className="px-1 bg-[var(--term-elevated)] border border-[var(--term-border)] rounded-[2px] text-slate-300">F</kbd>
          <span className="font-sans">Fokus</span>
        </span>
      </div>
    </div>
  );
};

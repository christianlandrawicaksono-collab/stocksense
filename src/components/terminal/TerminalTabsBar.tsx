"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Calculator,
  Compass,
  GitCompareArrows,
  Info,
  Layers,
  Newspaper,
  PieChart,
  SlidersHorizontal,
} from "lucide-react";
import type { TerminalTab } from "./TerminalMainPane";
import { SPRING_SNAP } from "./terminalMotion";

interface TerminalTabsBarProps {
  activeTab: TerminalTab;
  onSelectTab: (tab: TerminalTab) => void;
  quantGrade?: string | null;
  relatedNewsBadgeCount: number;
}

export const TerminalTabsBar: React.FC<TerminalTabsBarProps> = ({
  activeTab,
  onSelectTab,
  quantGrade,
  relatedNewsBadgeCount,
}) => {
  const tabs: Array<{
    id: TerminalTab;
    shortLabel: string;
    fullLabel: string;
    title: string;
    icon: React.ReactNode;
    pillText?: string;
    badge?: number;
  }> = [
    {
      id: "valuation",
      shortLabel: "Valuasi",
      fullLabel: "Valuasi & P/E",
      title: "Valuasi dan P/E Band",
      icon: <Layers className="w-3.5 h-3.5" />,
    },
    {
      id: "simulator",
      shortLabel: "Simulasi",
      fullLabel: "Simulasi & Replay",
      title: "Simulasi DCA & Replay Strategi Paper Trading",
      icon: <Calculator className="w-3.5 h-3.5" />,
    },
    {
      id: "timemachine",
      shortLabel: "3D Odds",
      fullLabel: "Time Machine 3D",
      title: "Time Machine 3D Probability Terrain (Monte Carlo)",
      icon: <Compass className="w-3.5 h-3.5" />,
      pillText: "3D",
    },
    {
      id: "fundamental",
      shortLabel: "Quant",
      fullLabel: "Profil & Quant",
      title: "Profil Fundamental & Skor Kuantitatif",
      icon: <Info className="w-3.5 h-3.5" />,
      pillText: quantGrade ?? undefined,
    },
    {
      id: "screener",
      shortLabel: "Screener",
      fullLabel: "Screener BEI",
      title: "Screener Kuantitatif & Peta Kuadran IDX30 / LQ45",
      icon: <SlidersHorizontal className="w-3.5 h-3.5" />,
      pillText: "IDX30",
    },
    {
      id: "news",
      shortLabel: "Berita",
      fullLabel: "Berita",
      title: "Berita Terkait Emiten",
      icon: <Newspaper className="w-3.5 h-3.5" />,
      badge: relatedNewsBadgeCount,
    },
    {
      id: "compare",
      shortLabel: "Bandingkan",
      fullLabel: "Bandingkan",
      title: "Bandingkan Saham Head-to-Head",
      icon: <GitCompareArrows className="w-3.5 h-3.5" />,
    },
    {
      id: "allocation",
      shortLabel: "Alokasi",
      fullLabel: "Alokasi",
      title: "Simulasi Alokasi Modal & Lot Watchlist",
      icon: <PieChart className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="relative border-b border-[var(--term-border)] bg-[var(--term-surface)]">
      <div
        role="tablist"
        aria-label="Panel analisis emiten"
        className="flex items-center overflow-x-auto terminal-scroll px-2 pr-8 sm:pr-2"
      >
        {tabs.map((tab) => {
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => onSelectTab(tab.id)}
              title={tab.title}
              className={`relative flex items-center space-x-1.5 min-h-[44px] sm:min-h-0 px-3 sm:px-3.5 py-2.5 text-xs font-sans font-medium transition-colors whitespace-nowrap ${
                isSelected
                  ? "text-[var(--term-ink)] font-semibold"
                  : "text-[var(--term-ink-2)] hover:text-slate-200"
              }`}
            >
              {tab.icon}
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.fullLabel}</span>
              {tab.badge && tab.badge > 0 ? (
                <span className="px-1.5 py-0.2 rounded-full bg-[#1E7B85]/25 text-[var(--term-teal-bright)] font-mono text-[10px] tnum">
                  {tab.badge}
                </span>
              ) : null}
              {tab.pillText ? (
                <span className="px-1.5 py-0.2 rounded-[3px] bg-[#22C55E]/15 border border-[#22C55E]/30 text-[var(--term-bull)] font-mono text-[9.5px] font-bold">
                  {tab.pillText}
                </span>
              ) : null}
              {isSelected && (
                <motion.span
                  layoutId="terminal-main-tab-underline"
                  transition={SPRING_SNAP}
                  aria-hidden="true"
                  className="absolute bottom-0 left-0 right-0 h-[2px] bg-[var(--term-teal-bright)]"
                />
              )}
            </button>
          );
        })}
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none sm:hidden absolute right-0 top-0 bottom-0 w-7 bg-gradient-to-l from-[var(--term-surface)] to-transparent"
      />
    </div>
  );
};

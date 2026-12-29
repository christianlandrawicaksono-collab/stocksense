"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Compass,
  GitBranch,
  Minus,
  SlidersHorizontal,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { formatDesimal, formatPersen, formatRupiah } from "@/lib/format";
import {
  evaluateThemeCausalMatrix,
  type CausalTickerRole,
  type PhysicalFeedsSnapshot,
} from "@/lib/corridor-trackers";
import {
  MACRO_SHOCK_PRESETS,
  evaluateMacroSectorMatrix,
  evaluateMacroShockScenario,
  simulatePortfolioMacroShock,
  type MacroDriverId,
  type MacroSectorCell,
  type MacroSectorRow,
  type MacroSensitivityWeight,
  type MacroShockOverrides,
  type MacroSignalKind,
  type PortfolioMacroHoldingInput,
} from "@/lib/macro-sensitivity";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { MarketTickerItem } from "@/types/market";
import { EpistemicBadge } from "./EpistemicBadge";

interface MacroSensitivityMatrixProps {
  macroTickers: MarketTickerItem[];
  provider: MarketProvider;
  onSelectStock: (ticker: string) => void;
  customWatchlist?: string[];
  quotes?: Record<string, MarketQuote>;
  corridorSnapshot?: PhysicalFeedsSnapshot | null;
  compact?: boolean;
}

function getWeightSymbol(weight: MacroSensitivityWeight): string {
  if (weight === 2) return "++";
  if (weight === 1) return "+";
  if (weight === -1) return "-";
  if (weight === -2) return "--";
  return "0";
}

function getCellClassName(cell: MacroSectorCell, isSelected: boolean): string {
  const ring = isSelected ? "ring-1 ring-[#2DD4BF] border-[var(--term-teal-bright)]" : "border-[var(--term-border)]";
  if (cell.liveSignal === "TAILWIND") {
    return `${ring} bg-[#22C55E]/20 text-emerald-200 hover:bg-[#22C55E]/30`;
  }
  if (cell.liveSignal === "HEADWIND") {
    return `${ring} bg-[#EF4444]/20 text-rose-200 hover:bg-[#EF4444]/30`;
  }
  if (cell.sensitivity >= 2) {
    return `${ring} bg-[#0F2922]/60 text-emerald-300/80 hover:bg-[#0F2922]`;
  }
  if (cell.sensitivity <= -2) {
    return `${ring} bg-[#2C141A]/60 text-rose-300/80 hover:bg-[#2C141A]`;
  }
  return `${ring} bg-[#0C111B] text-slate-400 hover:bg-[#141C2B] hover:text-slate-200`;
}

function renderSignalPill(signal: MacroSignalKind, netImpulse: number, compact?: boolean) {
  if (signal === "TAILWIND") {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/35 text-[var(--term-bull)] font-mono text-[9.5px] font-semibold tnum">
        <ArrowUpRight className="w-2.5 h-2.5" aria-hidden="true" />
        <span>{compact ? "Pos" : "Tailwind"}</span>
        <span className="opacity-80">({netImpulse > 0 ? `+${netImpulse.toFixed(1)}` : netImpulse.toFixed(1)})</span>
      </span>
    );
  }
  if (signal === "HEADWIND") {
    return (
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#EF4444]/15 border border-[#EF4444]/35 text-[#F87171] font-mono text-[9.5px] font-semibold tnum">
        <ArrowDownRight className="w-2.5 h-2.5" aria-hidden="true" />
        <span>{compact ? "Neg" : "Headwind"}</span>
        <span className="opacity-80">({netImpulse.toFixed(1)})</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.05] border border-[var(--term-border)] text-slate-400 font-mono text-[9.5px] font-medium tnum">
      <Minus className="w-2.5 h-2.5" aria-hidden="true" />
      <span>Netral</span>
    </span>
  );
}

function getCausalTickerRoleClass(role: CausalTickerRole): string {
  if (role === "TAILWIND") {
    return "bg-[#22C55E]/12 border-[#22C55E]/35 text-[var(--term-bull)] hover:bg-[#22C55E]/22";
  }
  if (role === "HEADWIND") {
    return "bg-[#EF4444]/12 border-[#EF4444]/35 text-[#F87171] hover:bg-[#EF4444]/22";
  }
  return "bg-[var(--term-elevated)] border-white/[0.12] text-[#5EEAD4] hover:bg-[var(--term-teal)] hover:text-white";
}

export const MacroSensitivityMatrix: React.FC<MacroSensitivityMatrixProps> = ({
  macroTickers,
  provider,
  onSelectStock,
  customWatchlist = [],
  quotes = {},
  corridorSnapshot = null,
  compact = false,
}) => {
  const { paperPortfolio } = useUserCloudData();
  const [matrixView, setMatrixView] = useState<"sector" | "themes">("sector");
  const [matrixMode, setMatrixMode] = useState<"live" | "whatif">("live");
  const [shockOverrides, setShockOverrides] = useState<MacroShockOverrides>(
    () => ({ ...MACRO_SHOCK_PRESETS[0].shocks })
  );
  const [activePresetId, setActivePresetId] = useState<string>("rupiah_yield_crisis");

  const themeRows = useMemo(
    () => evaluateThemeCausalMatrix(macroTickers, corridorSnapshot),
    [macroTickers, corridorSnapshot]
  );
  const [selectedThemeId, setSelectedThemeId] = useState<string>(
    () => themeRows[0]?.id ?? "ai_datacentre_ri"
  );
  const activeTheme = useMemo(
    () => themeRows.find((t) => t.id === selectedThemeId) ?? themeRows[0],
    [themeRows, selectedThemeId]
  );

  const matrix = useMemo(
    () =>
      matrixMode === "whatif"
        ? evaluateMacroShockScenario(macroTickers, shockOverrides)
        : evaluateMacroSectorMatrix(macroTickers),
    [macroTickers, matrixMode, shockOverrides]
  );

  const portfolioHoldings = useMemo<{
    sourceMode: "paper" | "watchlist";
    items: PortfolioMacroHoldingInput[];
  }>(() => {
    const posList = Object.values(paperPortfolio.positions);
    if (posList.length > 0) {
      const valued = posList.map((pos) => {
        const px = quotes[pos.ticker]?.price ?? pos.avgPrice;
        const val = Math.max(0, pos.lots * 100 * px);
        return {
          ticker: pos.ticker,
          sector: quotes[pos.ticker]?.sector,
          val,
        };
      });
      const sumVal = valued.reduce((s, v) => s + v.val, 0);
      return {
        sourceMode: "paper",
        items: valued.map((v) => ({
          ticker: v.ticker,
          sector: v.sector,
          weightPct: sumVal > 0 ? (v.val / sumVal) * 100 : 100 / valued.length,
          valueRp: v.val,
        })),
      };
    }

    const fallbackWatch = customWatchlist.slice(0, 12);
    return {
      sourceMode: "watchlist",
      items: fallbackWatch.map((ticker) => ({
        ticker,
        sector: quotes[ticker]?.sector,
        weightPct: fallbackWatch.length > 0 ? 100 / fallbackWatch.length : 0,
      })),
    };
  }, [paperPortfolio.positions, quotes, customWatchlist]);

  const portfolioShock = useMemo(
    () =>
      simulatePortfolioMacroShock(
        matrix,
        portfolioHoldings.items,
        portfolioHoldings.sourceMode
      ),
    [matrix, portfolioHoldings]
  );

  const [selectedCellKey, setSelectedCellKey] = useState<{
    sectorKey: string;
    driverId: MacroDriverId;
  }>({ sectorKey: "Financials", driverId: "USD_IDR" });

  const activeInspection = useMemo(() => {
    const row: MacroSectorRow =
      matrix.rows.find((r) => r.sectorKey === selectedCellKey.sectorKey) ?? matrix.rows[0];
    const cell: MacroSectorCell =
      row.cells.find((c) => c.driverId === selectedCellKey.driverId) ?? row.cells[0];
    const driver = matrix.drivers.find((d) => d.id === cell.driverId) ?? matrix.drivers[0];
    return { row, cell, driver };
  }, [matrix, selectedCellKey]);

  return (
    <div
      className={`space-y-2.5 text-xs font-sans ${
        compact && (matrixMode === "whatif" || matrixView === "themes")
          ? "max-h-[410px] overflow-y-auto terminal-scroll pr-0.5"
          : ""
      }`}
    >
      {/* Top View & Macro Mode Toggle + Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <div
            className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10px]"
            role="group"
            aria-label="Pilih tampilan matriks makro atau tema kausal"
          >
            <button
              type="button"
              onClick={() => setMatrixView("sector")}
              className={`px-2 py-0.5 rounded transition ${
                matrixView === "sector"
                  ? "bg-[var(--term-hover)] text-white font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Matriks Sektor
            </button>
            <button
              type="button"
              onClick={() => setMatrixView("themes")}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition ${
                matrixView === "themes"
                  ? "bg-[var(--term-teal)] text-white font-semibold"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <GitBranch className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Rantai Kausal &amp; Tema</span>
            </button>
          </div>

          {matrixView === "sector" && (
            <>
              <div
                className="inline-flex bg-[var(--term-bg)] p-0.5 rounded border border-[var(--term-border)] text-[10px]"
                role="group"
                aria-label="Mode matriks sensitivitas makro"
              >
                <button
                  type="button"
                  onClick={() => setMatrixMode("live")}
                  className={`px-2 py-0.5 rounded transition ${
                    matrixMode === "live"
                      ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Live Makro
                </button>
                <button
                  type="button"
                  onClick={() => setMatrixMode("whatif")}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded transition ${
                    matrixMode === "whatif"
                      ? "bg-[var(--term-teal)] text-white font-semibold"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <SlidersHorizontal className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Simulasi What-If</span>
                </button>
              </div>

              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--term-elevated)] border border-[var(--term-border)] text-slate-300">
                <Compass className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                <span>Tailwind:</span>
                <strong className="text-[var(--term-bull)]">
                  {matrix.strongestTailwindSector?.sectorLabel ?? "Seimbang"}
                </strong>
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--term-elevated)] border border-[var(--term-border)] text-slate-300">
                <span>Headwind:</span>
                <strong className="text-[#F87171]">
                  {matrix.strongestHeadwindSector?.sectorLabel ?? "Seimbang"}
                </strong>
              </span>
            </>
          )}
        </div>

        <span
          className={`px-2 py-0.5 rounded border text-[9.5px] font-mono ${
            matrixView === "themes"
              ? "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[var(--term-teal-bright)]"
              : matrixMode === "whatif"
              ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
              : provider === "yahoo" && matrix.activeDriverCount > 0
              ? "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[var(--term-teal-bright)]"
              : "bg-white/[0.04] border-[var(--term-border)] text-slate-400"
          }`}
        >
          {matrixView === "themes"
            ? `${themeRows.length} Tema Fisik → BEI`
            : matrixMode === "whatif"
            ? "Skenario What-If"
            : provider === "yahoo" && matrix.activeDriverCount > 0
            ? `Live Makro (${matrix.activeDriverCount}/${matrix.drivers.length})`
            : "Model Transmisi Ilustrasi"}
        </span>
      </div>

      {matrixView === "themes" ? (
        <div className="space-y-2">
          {/* Strip Status Sumber Open-Data Fisik */}
          {corridorSnapshot && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)] px-2.5 py-1.5 text-[10px]">
              <div className="flex items-center gap-1.5 text-slate-300">
                <Activity className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
                <span className="font-medium">Feed Koridor Fisik:</span>
                <span className="font-mono text-slate-400">
                  {corridorSnapshot.events.length} sinyal aktif
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <EpistemicBadge meta={corridorSnapshot.sourceStatuses.bmkg} labelOverride="BMKG" compact />
                <EpistemicBadge meta={corridorSnapshot.sourceStatuses.gdacs} labelOverride="GDACS" compact />
                <EpistemicBadge meta={corridorSnapshot.sourceStatuses.marine} labelOverride="Marine" compact />
                <EpistemicBadge
                  meta={corridorSnapshot.sourceStatuses.firms}
                  labelOverride={
                    corridorSnapshot.sourceStatuses.firms.tier === "not_observable"
                      ? "FIRMS: N/A"
                      : "FIRMS"
                  }
                  compact
                />
              </div>
            </div>
          )}

          {/* Grid Theme-to-Ticker Resolver */}
          <div className={`grid gap-2 ${compact ? "grid-cols-1" : "grid-cols-1 md:grid-cols-2"}`}>
            {themeRows.map((theme) => {
              const isSelected = activeTheme?.id === theme.id;
              const statusClass =
                theme.tone === "amber"
                  ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                  : theme.tone === "emerald"
                  ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[var(--term-bull)]"
                  : "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[var(--term-teal-bright)]";

              return (
                <div
                  key={theme.id}
                  onClick={() => setSelectedThemeId(theme.id)}
                  className={`rounded-lg border p-2.5 space-y-2 transition cursor-pointer ${
                    isSelected
                      ? "bg-[#0E1420] border-[#2DD4BF]/55 ring-1 ring-[#2DD4BF]/25"
                      : "bg-[var(--term-bg)] border-[var(--term-border)] hover:border-white/[0.16]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-100 text-[11.5px] leading-snug">
                        {theme.title}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5 truncate tnum">
                        {theme.liveMacroSignalText}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 px-1.5 py-0.5 rounded border font-mono text-[9px] font-semibold ${statusClass}`}
                    >
                      {theme.statusLabel}
                    </span>
                  </div>

                  {/* 2-Link Causal Chain */}
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch gap-1.5 text-[10px]">
                    <div className="rounded bg-[var(--term-elevated)] border border-[var(--term-border)] p-1.5 space-y-0.5">
                      <div className="font-mono text-[9px] uppercase tracking-wider text-[var(--term-teal-bright)] font-semibold">
                        {theme.link1Label}
                      </div>
                      <p className="text-slate-300 leading-relaxed line-clamp-2">
                        {theme.link1Detail}
                      </p>
                      <div className="text-[9.5px] font-mono text-amber-300/90 truncate">
                        {theme.livePhysicalSignalText}
                      </div>
                    </div>

                    <div className="hidden sm:flex items-center justify-center text-slate-500">
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </div>

                    <div className="rounded bg-[var(--term-elevated)] border border-[var(--term-border)] p-1.5 space-y-0.5">
                      <div className="font-mono text-[9px] uppercase tracking-wider text-emerald-300 font-semibold">
                        {theme.link2Label}
                      </div>
                      <p className="text-slate-300 leading-relaxed line-clamp-3">
                        {theme.link2Detail}
                      </p>
                    </div>
                  </div>

                  {/* Affected Tickers + Provenance */}
                  <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {theme.tickers.map((t) => (
                        <button
                          key={`${theme.id}-${t.ticker}`}
                          type="button"
                          title={t.channel}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectStock(t.ticker);
                          }}
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[9.5px] font-bold transition ${getCausalTickerRoleClass(
                            t.role
                          )}`}
                        >
                          <span>{t.ticker}</span>
                          <span className="text-[8.5px] opacity-80">
                            {t.role === "TAILWIND" ? "+" : t.role === "HEADWIND" ? "-" : "•"}
                          </span>
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1">
                      <EpistemicBadge meta={theme.epistemic} compact />
                      {theme.secondaryEpistemic && (
                        <EpistemicBadge
                          meta={theme.secondaryEpistemic}
                          labelOverride="FIRMS N/A"
                          compact
                        />
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {activeTheme && (
            <div className="rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)] p-2 text-[10px] text-slate-400 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="font-semibold text-slate-200">
                  Detail Kanal Transmisi: {activeTheme.title}
                </span>
                <span className="font-mono text-[9.5px] text-slate-500">
                  Klik kode saham untuk buka chart &amp; valuasi BEI
                </span>
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                {activeTheme.tickers.map((t) => (
                  <span key={`detail-${activeTheme.id}-${t.ticker}`}>
                    <strong className="font-mono text-[var(--term-teal-bright)]">{t.ticker}:</strong> {t.channel}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>

      {/* What-If Scenario Controls (Presets + Driver Sliders) */}
      {matrixMode === "whatif" && (
        <div className="rounded-lg bg-[var(--term-elevated)] border border-[#1E7B85]/35 p-2.5 space-y-2">
          <div className="flex flex-wrap items-center gap-1">
            {MACRO_SHOCK_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                title={preset.description}
                onClick={() => {
                  setActivePresetId(preset.id);
                  setShockOverrides({ ...preset.shocks });
                }}
                className={`px-2 py-0.5 rounded border text-[10px] transition ${
                  activePresetId === preset.id
                    ? "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[var(--term-teal-bright)] font-semibold"
                    : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:border-white/25"
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {matrix.drivers.map((driver) => {
              const val = shockOverrides[driver.id] ?? 0;
              return (
                <div
                  key={driver.id}
                  className="px-2 py-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] space-y-1"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono tnum">
                    <span className="text-slate-300 font-semibold">{driver.shortLabel}</span>
                    <span
                      className={`font-bold ${
                        val > 0
                          ? "text-[var(--term-bull)]"
                          : val < 0
                          ? "text-[var(--term-bear)]"
                          : "text-slate-400"
                      }`}
                    >
                      {formatPersen(val, 1, true)}
                    </span>
                  </div>
                  <input
                    id={`macro-whatif-${driver.id}`}
                    name={`macroWhatIf-${driver.id}`}
                    type="range"
                    min={-5}
                    max={5}
                    step={0.5}
                    value={val}
                    aria-label={`Simulasi kejutan ${driver.label}`}
                    onChange={(e) => {
                      const nextVal = Number(e.target.value);
                      setActivePresetId("custom");
                      setShockOverrides((prev) => ({
                        ...prev,
                        [driver.id]: nextVal,
                      }));
                    }}
                    className="w-full h-1.5 accent-[#2DD4BF] cursor-pointer"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Interactive Matrix Grid */}
      <div className="overflow-x-auto terminal-scroll rounded-lg border border-[var(--term-border)] bg-[var(--term-bg)]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-[var(--term-border)] bg-[#0D121B] text-[10px]">
              <th className="py-2 px-2.5 font-semibold text-slate-300 min-w-[96px]">
                Sektor BEI
              </th>
              {matrix.drivers.map((driver) => (
                <th
                  key={driver.id}
                  className="py-1.5 px-1 text-center font-mono tnum min-w-[46px]"
                  title={`${driver.label} (${driver.unitHint})`}
                >
                  <div className="text-slate-200 font-semibold text-[9.5px]">
                    {driver.shortLabel}
                  </div>
                  <div
                    className={`text-[9px] ${
                      !driver.available
                        ? "text-slate-600"
                        : driver.changePercent >= 0
                        ? "text-[var(--term-bull)]"
                        : "text-[var(--term-bear)]"
                    }`}
                  >
                    {driver.available ? formatPersen(driver.changePercent, 1, true) : "—"}
                  </div>
                </th>
              ))}
              <th className="py-2 px-2 text-right font-semibold text-slate-300 min-w-[82px]">
                Sinyal
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[var(--term-border)]">
            {matrix.rows.map((row) => (
              <tr key={row.sectorKey} className="hover:bg-white/[0.02] transition">
                <td className="py-1.5 px-2.5">
                  <div className="font-medium text-slate-200 text-[11px] leading-tight">
                    {row.sectorLabel}
                  </div>
                  {!compact && (
                    <div className="flex flex-wrap gap-1 mt-0.5">
                      {row.tickers.map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onSelectStock(t)}
                          className="font-mono text-[9px] text-[var(--term-teal-bright)] hover:underline"
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}
                </td>

                {row.cells.map((cell) => {
                  const isSelected =
                    selectedCellKey.sectorKey === row.sectorKey &&
                    selectedCellKey.driverId === cell.driverId;
                  return (
                    <td key={cell.driverId} className="p-1 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedCellKey({
                            sectorKey: row.sectorKey,
                            driverId: cell.driverId,
                          })
                        }
                        onMouseEnter={() =>
                          setSelectedCellKey({
                            sectorKey: row.sectorKey,
                            driverId: cell.driverId,
                          })
                        }
                        aria-label={`Sensitivitas ${row.sectorLabel} terhadap ${cell.driverShortLabel}: ${getWeightSymbol(
                          cell.sensitivity
                        )}`}
                        className={`w-full py-1 px-1 rounded border font-mono text-[10.5px] font-bold transition tnum ${getCellClassName(
                          cell,
                          isSelected
                        )}`}
                      >
                        {getWeightSymbol(cell.sensitivity)}
                      </button>
                    </td>
                  );
                })}

                <td className="py-1.5 px-2 text-right">
                  {renderSignalPill(row.signal, row.netImpulse, compact)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Stress-Test Portofolio / Watchlist Impact Card */}
      {portfolioShock.holdings.length > 0 && (
        <div className="rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)] p-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div className="flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" aria-hidden="true" />
              <span className="font-semibold text-slate-100">
                Stress-Test {portfolioShock.sourceMode === "paper" ? "Portofolio Virtual" : "Portofolio Pantauan"}
              </span>
              <span className="px-1.5 py-0.2 rounded bg-white/[0.05] border border-[var(--term-border)] font-mono text-[9.5px] text-slate-400">
                {portfolioShock.sourceMode === "paper" ? "Paper Trading" : "Proxy Watchlist"}
              </span>
            </div>

            <div className="flex items-center gap-2 font-mono tnum">
              <span
                className={`font-bold text-xs ${
                  portfolioShock.estimatedPortfolioImpactPct > 0.15
                    ? "text-[var(--term-bull)]"
                    : portfolioShock.estimatedPortfolioImpactPct < -0.15
                    ? "text-[var(--term-bear)]"
                    : "text-slate-300"
                }`}
              >
                {formatPersen(portfolioShock.estimatedPortfolioImpactPct, 2, true)}
              </span>
              {portfolioShock.estimatedImpactRp !== null && (
                <span className="text-[10px] text-slate-400">
                  ({portfolioShock.estimatedImpactRp >= 0 ? "+" : "-"}
                  {formatRupiah(Math.abs(portfolioShock.estimatedImpactRp))})
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] text-slate-400">
            <div className="flex flex-wrap items-center gap-1">
              {portfolioShock.holdings.slice(0, 6).map((h) => (
                <button
                  key={h.ticker}
                  type="button"
                  onClick={() => onSelectStock(h.ticker)}
                  title={`${h.sectorLabel} (${formatDesimal(h.weightPct, 0)}% bobot)`}
                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border font-mono tnum transition ${
                    h.signal === "TAILWIND"
                      ? "bg-[#22C55E]/12 border-[#22C55E]/35 text-[var(--term-bull)] hover:bg-[#22C55E]/20"
                      : h.signal === "HEADWIND"
                      ? "bg-[#EF4444]/12 border-[#EF4444]/35 text-[#F87171] hover:bg-[#EF4444]/20"
                      : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-300 hover:text-white"
                  }`}
                >
                  <span className="font-bold">{h.ticker}</span>
                  <span>{formatPersen(h.estimatedImpactPct, 1, true)}</span>
                </button>
              ))}
            </div>
            {(portfolioShock.mostExposedTicker || portfolioShock.bestHedgeTicker) && (
              <span className="text-[9.5px] font-mono">
                {portfolioShock.mostExposedTicker && (
                  <span className="text-[#F87171] mr-2">
                    Rentan: {portfolioShock.mostExposedTicker}
                  </span>
                )}
                {portfolioShock.bestHedgeTicker && (
                  <span className="text-[var(--term-bull)]">Lindung Nilai: {portfolioShock.bestHedgeTicker}</span>
                )}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Live Transmission Inspector Strip */}
      <div className="rounded-lg bg-[var(--term-elevated)] border border-[var(--term-border)] p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-bold text-[var(--term-teal-bright)]">
              {activeInspection.driver.shortLabel}
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-semibold text-slate-100">
              {activeInspection.row.sectorLabel}
            </span>
            <span className="px-1.5 py-0.2 rounded bg-white/[0.05] border border-[var(--term-border)] font-mono text-[9.5px] text-slate-300">
              Beta {getWeightSymbol(activeInspection.cell.sensitivity)}
            </span>
            <span className="text-[9.5px] text-slate-400">
              Keyakinan: {activeInspection.cell.confidence}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {activeInspection.row.tickers.map((ticker) => (
              <button
                key={ticker}
                type="button"
                onClick={() => onSelectStock(ticker)}
                className="px-1.5 py-0.5 rounded bg-[var(--term-elevated)] hover:bg-[var(--term-teal)] border border-[var(--term-border)] font-mono text-[9.5px] font-semibold text-slate-200 hover:text-white transition"
              >
                {ticker}
              </button>
            ))}
          </div>
        </div>

        <p className="text-[10.5px] text-slate-400 leading-relaxed">
          {activeInspection.cell.mechanism}
        </p>

        <div className="text-[9.5px] text-slate-500 flex flex-wrap items-center justify-between gap-1">
          <span>
            Legenda Beta saat driver naik: <strong className="text-emerald-300">++ / +</strong> diuntungkan ·{" "}
            <strong className="text-rose-300">-- / -</strong> tertekan ·{" "}
            <strong className="text-slate-300">0</strong> netral
          </span>
          <span>Model sensitivitas struktural BEI (bukan jaminan arah harian)</span>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

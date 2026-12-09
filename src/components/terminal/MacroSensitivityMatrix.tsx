"use client";

import React, { useMemo, useState } from "react";
import { ArrowDownRight, ArrowUpRight, Compass, Minus } from "lucide-react";
import { formatPersen } from "@/lib/format";
import {
  evaluateMacroSectorMatrix,
  type MacroDriverId,
  type MacroSectorCell,
  type MacroSectorRow,
  type MacroSensitivityWeight,
  type MacroSignalKind,
} from "@/lib/macro-sensitivity";
import type { MarketProvider } from "@/lib/market-data";
import type { MarketTickerItem } from "@/types/market";

interface MacroSensitivityMatrixProps {
  macroTickers: MarketTickerItem[];
  provider: MarketProvider;
  onSelectStock: (ticker: string) => void;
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
  const ring = isSelected ? "ring-1 ring-[#2DD4BF] border-[#2DD4BF]" : "border-white/[0.07]";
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
      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#22C55E]/15 border border-[#22C55E]/35 text-[#22C55E] font-mono text-[9.5px] font-semibold tnum">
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
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-slate-400 font-mono text-[9.5px] font-medium tnum">
      <Minus className="w-2.5 h-2.5" aria-hidden="true" />
      <span>Netral</span>
    </span>
  );
}

export const MacroSensitivityMatrix: React.FC<MacroSensitivityMatrixProps> = ({
  macroTickers,
  provider,
  onSelectStock,
  compact = false,
}) => {
  const matrix = useMemo(() => evaluateMacroSectorMatrix(macroTickers), [macroTickers]);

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
    <div className="space-y-2.5 text-xs font-sans">
      {/* Top Macro Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0E15] border border-white/[0.07] text-slate-300">
            <Compass className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
            <span>Tailwind:</span>
            <strong className="text-[#22C55E]">
              {matrix.strongestTailwindSector?.sectorLabel ?? "Seimbang"}
            </strong>
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#0B0E15] border border-white/[0.07] text-slate-300">
            <span>Headwind:</span>
            <strong className="text-[#F87171]">
              {matrix.strongestHeadwindSector?.sectorLabel ?? "Seimbang"}
            </strong>
          </span>
        </div>

        <span
          className={`px-2 py-0.5 rounded border text-[9.5px] font-mono ${
            provider === "yahoo" && matrix.activeDriverCount > 0
              ? "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[#2DD4BF]"
              : "bg-white/[0.04] border-white/[0.08] text-slate-400"
          }`}
        >
          {provider === "yahoo" && matrix.activeDriverCount > 0
            ? `Live Makro (${matrix.activeDriverCount}/${matrix.drivers.length})`
            : "Model Transmisi Ilustrasi"}
        </span>
      </div>

      {/* Interactive Matrix Grid */}
      <div className="overflow-x-auto terminal-scroll rounded-lg border border-white/[0.07] bg-[#080A0F]">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-white/[0.07] bg-[#0D121B] text-[10px]">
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
                        ? "text-[#22C55E]"
                        : "text-[#EF4444]"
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

          <tbody className="divide-y divide-white/[0.05]">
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
                          className="font-mono text-[9px] text-[#2DD4BF] hover:underline"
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

      {/* Live Transmission Inspector Strip */}
      <div className="rounded-lg bg-[#0B0E15] border border-white/[0.07] p-2.5 space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono font-bold text-[#2DD4BF]">
              {activeInspection.driver.shortLabel}
            </span>
            <span className="text-slate-500">→</span>
            <span className="font-semibold text-slate-100">
              {activeInspection.row.sectorLabel}
            </span>
            <span className="px-1.5 py-0.2 rounded bg-white/[0.05] border border-white/[0.08] font-mono text-[9.5px] text-slate-300">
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
                className="px-1.5 py-0.5 rounded bg-[#141B27] hover:bg-[#1E7B85] border border-white/[0.08] font-mono text-[9.5px] font-semibold text-slate-200 hover:text-white transition"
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
    </div>
  );
};

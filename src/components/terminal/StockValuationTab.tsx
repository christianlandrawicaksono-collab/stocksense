"use client";

import React from "react";
import { Info } from "lucide-react";
import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import type { ValuationGaugeResult } from "@/lib/stock-health";
import { ValuationGaugeArc } from "./ValuationGaugeArc";

export interface EffectivePeBandInfo {
  kind: "curated" | "dynamic";
  sampleCount: number;
  historicalPeMean: number;
  peSd1Plus: number;
  peSd2Plus: number;
  peSd1Minus: number;
  peSd2Minus: number;
}

export interface ValuationDiagnosisInfo {
  label: string;
  color: string;
  verdict: string;
}

interface StockValuationTabProps {
  ticker: string;
  isLiveValuation: boolean;
  activePrice: number;
  activeEps: number;
  activeBvps: number;
  activePe: number;
  activePbv: number;
  activeDivYield: number;
  financialCurrency?: string;
  valuationGauge: ValuationGaugeResult | null;
  effectiveBands: EffectivePeBandInfo | null;
  valuationDiagnosis: ValuationDiagnosisInfo;
  targetMeanPrice: number;
  targetSd1PlusPrice: number;
  targetSd2PlusPrice: number;
  targetSd1MinusPrice: number;
  targetSd2MinusPrice: number;
  meanUpside: number;
  grahamNumber: number;
  grahamUpside: number;
}

export const StockValuationTab: React.FC<StockValuationTabProps> = ({
  ticker,
  isLiveValuation,
  activePrice,
  activeEps,
  activeBvps,
  activePe,
  activePbv,
  activeDivYield,
  financialCurrency,
  valuationGauge,
  effectiveBands,
  valuationDiagnosis,
  targetMeanPrice,
  targetSd1PlusPrice,
  targetSd2PlusPrice,
  targetSd1MinusPrice,
  targetSd2MinusPrice,
  meanUpside,
  grahamNumber,
  grahamUpside,
}) => {
  return (
    <div className="p-4 md:p-5 space-y-4">
      {/* Notice data valuasi */}
      <div className="bg-[#0B0E15] border border-white/[0.07] rounded-lg p-2.5 flex items-start space-x-2 text-xs text-slate-400">
        <Info className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" />
        <div>
          <span className="text-slate-300 font-medium">Catatan data valuasi: </span>
          {isLiveValuation
            ? `Diagnosis P/E, Graham Number, dan persentase "Potensi" dihitung dari harga live Yahoo Finance (${formatRupiah(activePrice)}) serta EPS TTM (${formatRupiah(activeEps)}) terhadap pita deviasi P/E historis acuan.`
            : `Pita deviasi P/E dan diagnosis Benjamin Graham dihitung dari harga acuan ilustrasi (${formatRupiah(activePrice)}) dan EPS acuan (${formatRupiah(activeEps)}). Seluruh persentase "Potensi" dihitung terhadap harga acuan tersebut.`}
        </div>
      </div>

      {/* Interactive Valuation Gauge Arc + Verdict */}
      {valuationGauge && effectiveBands ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
          <div className="lg:col-span-5">
            <ValuationGaugeArc
              ticker={ticker}
              activePe={activePe}
              activePrice={activePrice}
              gauge={valuationGauge}
              bandKindLabel={
                effectiveBands.kind === "dynamic"
                  ? `Estimasi 5Th (${effectiveBands.sampleCount} mgg)`
                  : "Pita Deviasi Historis Kurasi"
              }
            />
          </div>
          <div className="lg:col-span-7 p-4 rounded-xl bg-[#0B0E15] border border-white/[0.07] flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  Diagnosis Valuasi P/E
                </span>
                <span
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-sans ${valuationDiagnosis.color}`}
                >
                  {valuationDiagnosis.label}
                </span>
              </div>
              <p className="text-sm font-medium text-slate-100 leading-relaxed font-sans">
                {valuationDiagnosis.verdict}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.06] font-mono tnum">
              <div className="p-2.5 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                <span className="block text-[10px] font-sans text-slate-400">
                  Target Harga Wajar (Mean)
                </span>
                <span className="text-base font-bold text-white block mt-0.5">
                  {formatRupiah(targetMeanPrice)}
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    meanUpside >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"
                  }`}
                >
                  Potensi {formatPersen(meanUpside, 1, true)}
                </span>
              </div>

              <div className="p-2.5 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                <span className="block text-[10px] font-sans text-slate-400">
                  Nilai Intrinsik Graham
                </span>
                <span className="text-base font-bold text-white block mt-0.5">
                  {grahamNumber > 0 ? formatRupiah(grahamNumber) : "Tidak tersedia"}
                </span>
                {grahamNumber > 0 ? (
                  <span
                    className={`text-[11px] font-semibold ${
                      grahamUpside >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"
                    }`}
                  >
                    Potensi {formatPersen(grahamUpside, 1, true)}
                  </span>
                ) : (
                  <span className="text-[10px] font-sans text-slate-500">
                    Butuh EPS &amp; BVPS positif
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-white/[0.07]">
          <div>
            <span className="text-xs text-slate-400 block font-sans">
              {isLiveValuation
                ? `Diagnosis valuasi P/E pada harga live Yahoo (${formatRupiah(activePrice)})`
                : `Diagnosis valuasi P/E pada harga acuan ilustrasi (${formatRupiah(activePrice)})`}
            </span>
            <span className="text-sm font-semibold text-slate-100 mt-0.5 block font-sans">
              {valuationDiagnosis.verdict}
            </span>
          </div>
          <div
            className={`px-3 py-1.5 rounded-lg border text-xs font-sans shadow-sm self-start sm:self-center ${valuationDiagnosis.color}`}
          >
            {valuationDiagnosis.label}
          </div>
        </div>
      )}

      {/* P/E Deviation Band Table (Kurasi atau Estimasi 5Th Otomatis) + Ringkasan Valuasi */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Left */}
        {effectiveBands ? (
          <div className="p-3.5 bg-[#0B0E15] rounded-xl border border-white/[0.07] space-y-2 text-xs">
            <span className="text-xs text-slate-400 block mb-1">
              {effectiveBands.kind === "dynamic"
                ? `Pita estimasi P/E 5Th (EPS TTM: ${formatRupiah(activeEps)}, ${effectiveBands.sampleCount} mgg)`
                : `Pita deviasi P/E (berdasarkan EPS ${isLiveValuation ? "TTM Yahoo" : "acuan"}: ${formatRupiah(activeEps)})`}
            </span>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>+2 SD (Mahal ekstrim - {formatMultiple(effectiveBands.peSd2Plus, 1)})</span>
              <span className="text-slate-200 font-mono tnum">
                {formatRupiah(targetSd2PlusPrice)}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>+1 SD (Di atas rerata - {formatMultiple(effectiveBands.peSd1Plus, 1)})</span>
              <span className="text-slate-200 font-mono tnum">
                {formatRupiah(targetSd1PlusPrice)}
              </span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-[#1E7B85]/35 bg-[#1E7B85]/12 px-1.5 rounded text-slate-100 font-medium">
              <span>
                Mean (Harga wajar acuan - {formatMultiple(effectiveBands.historicalPeMean, 1)})
              </span>
              <span className="font-mono tnum text-[#2DD4BF]">{formatRupiah(targetMeanPrice)}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>-1 SD (Area undervalued - {formatMultiple(effectiveBands.peSd1Minus, 1)})</span>
              <span className="text-slate-200 font-mono tnum">
                {formatRupiah(targetSd1MinusPrice)}
              </span>
            </div>
            <div className="flex justify-between py-1 text-slate-400">
              <span>-2 SD (Diskon ekstrim - {formatMultiple(effectiveBands.peSd2Minus, 1)})</span>
              <span className="text-slate-200 font-mono tnum">
                {formatRupiah(targetSd2MinusPrice)}
              </span>
            </div>
          </div>
        ) : (
          <div className="p-3.5 bg-[#0B0E15] rounded-xl border border-white/[0.07] space-y-2 text-xs">
            <span className="text-xs text-slate-400 block mb-1">
              Metrik valuasi langsung (Yahoo Finance — Emiten Kustom)
            </span>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>EPS TTM</span>
              <span className="text-slate-200 font-mono tnum">
                {activeEps > 0 ? formatRupiah(activeEps) : "-"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>BVPS (Nilai Buku / Saham)</span>
              <span className="text-slate-200 font-mono tnum">
                {activeBvps > 0 ? formatRupiah(activeBvps) : "-"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>P/E Ratio (TTM)</span>
              <span className="text-slate-200 font-mono tnum">
                {activePe > 0 ? formatMultiple(activePe, 1) : "-"}
              </span>
            </div>
            <div className="flex justify-between py-1 border-b border-white/[0.05] text-slate-400">
              <span>PBV Ratio</span>
              <span className="text-slate-200 font-mono tnum">
                {activePbv > 0 ? formatMultiple(activePbv, 2) : "-"}
              </span>
            </div>
            <div className="flex justify-between py-1 text-slate-400">
              <span>Dividend Yield</span>
              <span className="text-slate-200 font-mono tnum">
                {activeDivYield > 0 ? formatPersen(activeDivYield, 1) : "-"}
              </span>
            </div>
          </div>
        )}

        {/* Right: Detail Basis Valuasi (tanpa duplikasi kartu saat Gauge aktif) */}
        {valuationGauge && effectiveBands ? (
          <div className="p-3.5 bg-[#0B0E15] rounded-xl border border-white/[0.07] flex flex-col justify-between space-y-3 text-xs">
            <div className="space-y-2">
              <span className="text-xs text-slate-400 block">
                Basis Rasio &amp; Metrik Pendukung
              </span>
              <div className="grid grid-cols-2 gap-2 font-mono tnum">
                <div className="p-2 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                  <span className="block text-[10px] font-sans text-slate-500">EPS TTM</span>
                  <span className="text-xs font-semibold text-slate-100">
                    {activeEps > 0 ? formatRupiah(activeEps) : "-"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                  <span className="block text-[10px] font-sans text-slate-500">BVPS / Saham</span>
                  <span className="text-xs font-semibold text-slate-100">
                    {activeBvps > 0 ? formatRupiah(activeBvps) : "-"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                  <span className="block text-[10px] font-sans text-slate-500">PBV Saat Ini</span>
                  <span className="text-xs font-semibold text-slate-100">
                    {activePbv > 0 ? formatMultiple(activePbv, 2) : "-"}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-[#0F131C] border border-white/[0.06]">
                  <span className="block text-[10px] font-sans text-slate-500">Dividend Yield</span>
                  <span className="text-xs font-semibold text-[#22C55E]">
                    {activeDivYield > 0 ? formatPersen(activeDivYield, 1) : "-"}
                  </span>
                </div>
              </div>
            </div>
            <div className="pt-2 border-t border-white/[0.06] text-[11px] text-slate-400 font-sans leading-relaxed space-y-1">
              <p>
                Acuan harga:{" "}
                <span className="text-slate-200 font-mono tnum">{formatRupiah(activePrice)}</span> (
                {isLiveValuation ? "live Yahoo" : "acuan ilustrasi"}
                {financialCurrency && financialCurrency !== "IDR"
                  ? `; BVPS dikonversi ${financialCurrency}→IDR`
                  : ""}
                ).
              </p>
              <p className="text-slate-500">
                Catatan Graham: Formula √(22,5 × EPS × BVPS) kurang relevan untuk perbankan dan
                saham pertumbuhan.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3.5 bg-[#0B0E15] rounded-xl border border-white/[0.07]">
              <span className="text-xs text-slate-400 block mb-0.5">
                Nilai intrinsik Benjamin Graham:
              </span>
              <span className="text-lg font-bold font-mono text-slate-100 tnum">
                {grahamNumber > 0 ? formatRupiah(grahamNumber) : "Tidak tersedia"}
              </span>
              {grahamNumber > 0 && (
                <span
                  className={`text-xs block mt-0.5 font-mono tnum ${
                    grahamUpside >= 0 ? "text-[#22C55E]" : "text-[#EF4444]"
                  }`}
                >
                  Potensi: {formatPersen(grahamUpside, 1, true)}{" "}
                  <span className="text-[10px] text-slate-400 font-sans block">
                    {isLiveValuation
                      ? `(vs harga live ${formatRupiah(activePrice)}${financialCurrency && financialCurrency !== "IDR" ? `; BVPS dikonversi ${financialCurrency}→IDR` : ""})`
                      : `(vs harga acuan ${formatRupiah(activePrice)}, bukan harga live)`}
                  </span>
                </span>
              )}
              <span className="text-xs text-slate-400 block mt-2 font-sans leading-normal">
                Catatan: Kurang relevan untuk perbankan dan saham pertumbuhan.
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

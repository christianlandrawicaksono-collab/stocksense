"use client";

import React from "react";
import { Info, RotateCcw } from "lucide-react";
import type { MarketProvider } from "@/lib/market-data";
import type { DcaSimulationResult } from "@/lib/dca-simulator";
import { formatDesimal, formatPersen, formatRupiah } from "@/lib/format";

interface StockDcaSimulatorTabProps {
  selectedTicker: string;
  provider: MarketProvider;
  useYahooSimulator: boolean;
  simSourcePref: "auto" | "illustrative";
  onChangeSimSourcePref: (pref: "auto" | "illustrative") => void;
  dcaInputStr: string;
  quarterlyDCA: number;
  onDcaChange: (val: string) => void;
  lumpSumInputStr: string;
  onLumpSumChange: (val: string) => void;
  effectiveSimStartYear: string;
  simYearOptions: string[];
  onChangeSimStartYear: (year: string) => void;
  reinvestDividends: boolean;
  onToggleReinvestDividends: () => void;
  isSimLoading: boolean;
  simError: string | null;
  onSimRetry: () => void;
  simulationResults: DcaSimulationResult | null;
}

export const StockDcaSimulatorTab: React.FC<StockDcaSimulatorTabProps> = ({
  selectedTicker,
  provider,
  useYahooSimulator,
  simSourcePref,
  onChangeSimSourcePref,
  dcaInputStr,
  quarterlyDCA,
  onDcaChange,
  lumpSumInputStr,
  onLumpSumChange,
  effectiveSimStartYear,
  simYearOptions,
  onChangeSimStartYear,
  reinvestDividends,
  onToggleReinvestDividends,
  isSimLoading,
  simError,
  onSimRetry,
  simulationResults,
}) => {
  return (
    <div className="p-4 md:p-5 space-y-4">
      {/* Notice & Pilihan Sumber Data Simulasi */}
      <div className="bg-[#0C1017] border border-[#1E2736] rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-start space-x-2">
          <Info className="w-3.5 h-3.5 text-[#1E7B85] shrink-0 mt-0.5" />
          <div>
            <span className="text-slate-300 font-medium">Catatan data simulasi: </span>
            {useYahooSimulator
              ? "Backtest kuartalan (DCA & Lump-Sum) dihitung dari riwayat harga penutupan dan dividen Yahoo Finance (sudah disesuaikan stock split) dengan acuan IHSG (^JKSE)."
              : "Simulasi strategi investasi kuartalan (DCA & Lump-Sum 2020–2026) dihitung dari dataset historis kuartalan ilustrasi."}
          </div>
        </div>

        {provider === "yahoo" && (
          <div className="flex items-center bg-[#080B10] p-0.5 rounded border border-[#1E2736] shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => onChangeSimSourcePref("auto")}
              className={`px-2 py-1 rounded text-[11px] font-sans transition ${
                simSourcePref === "auto"
                  ? "bg-[#1E7B85] text-white font-medium"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Yahoo Nyata
            </button>
            <button
              type="button"
              onClick={() => onChangeSimSourcePref("illustrative")}
              className={`px-2 py-1 rounded text-[11px] font-sans transition ${
                simSourcePref === "illustrative"
                  ? "bg-[#1E7B85] text-white font-medium"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Ilustrasi
            </button>
          </div>
        )}
      </div>

      {/* Input Controls with Thousand Separators */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-3 bg-[#0C1017] rounded-xl border border-[#1E2736] text-xs">
        <div>
          <label htmlFor="dca-quarterly-input" className="text-slate-400 block mb-1">
            Investasi per kuartal (3 bulan):
          </label>
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono">
              Rp
            </span>
            <input
              id="dca-quarterly-input"
              name="dcaQuarterly"
              type="text"
              value={dcaInputStr}
              onChange={(e) => onDcaChange(e.target.value)}
              className="w-full pl-8 pr-2 py-1.5 bg-[#111622] border border-[#20293A] rounded text-slate-100 font-mono tnum focus:outline-none focus:border-[#1E7B85]"
            />
          </div>
          <span className="text-[10px] text-slate-500 block mt-0.5">
            Setara {formatRupiah(Math.round(quarterlyDCA / 3))}/bulan
          </span>
        </div>

        <div>
          <label htmlFor="dca-lumpsum-input" className="text-slate-400 block mb-1">
            Modal awal / lump-sum:
          </label>
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500 font-mono">
              Rp
            </span>
            <input
              id="dca-lumpsum-input"
              name="dcaLumpSum"
              type="text"
              value={lumpSumInputStr}
              onChange={(e) => onLumpSumChange(e.target.value)}
              className="w-full pl-8 pr-2 py-1.5 bg-[#111622] border border-[#20293A] rounded text-slate-100 font-mono tnum focus:outline-none focus:border-[#1E7B85]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="dca-start-year" className="text-slate-400 block mb-1">
            Tahun mulai simulasi:
          </label>
          <select
            id="dca-start-year"
            name="dcaStartYear"
            value={effectiveSimStartYear}
            onChange={(e) => onChangeSimStartYear(e.target.value)}
            className="w-full bg-[#111622] border border-[#20293A] rounded px-2.5 py-1.5 text-slate-100 font-mono tnum focus:outline-none focus:border-[#1E7B85]"
          >
            {simYearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </div>

        {/* Explicit DRIP Toggle Button */}
        <div className="flex flex-col justify-end">
          <button
            type="button"
            onClick={onToggleReinvestDividends}
            className={`w-full py-1.5 px-3 rounded-lg text-xs font-sans transition flex items-center justify-between border ${
              reinvestDividends
                ? "bg-[#1E7B85]/20 text-white border-[#1E7B85]"
                : "bg-[#111622] text-slate-400 border-[#20293A]"
            }`}
          >
            <span className="truncate">Reinvestasi dividen:</span>
            <span
              className={`ml-1.5 px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                reinvestDividends
                  ? "bg-[#1E7B85] text-white"
                  : "bg-slate-800 text-slate-400"
              }`}
            >
              {reinvestDividends ? "Ya" : "Tidak"}
            </span>
          </button>
        </div>
      </div>

      {/* SINGLE UNIFIED SUMMARY BLOCK (Key-Value List) */}
      {useYahooSimulator && isSimLoading ? (
        <div className="p-6 text-center text-xs text-slate-300 bg-[#0C1017] rounded-xl border border-[#1E2736] animate-pulse">
          Mengambil riwayat historis {selectedTicker} dan acuan IHSG (^JKSE) dari Yahoo Finance...
        </div>
      ) : useYahooSimulator && simError ? (
        <div className="p-5 text-center text-xs bg-[#0C1017] rounded-xl border border-[#1E2736] space-y-3">
          <p className="text-amber-300 font-medium">{simError}</p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={onSimRetry}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded bg-[#1E2736] hover:bg-[#2A374A] border border-[#2E3B52] text-slate-200 transition"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#1E7B85]" />
              <span>Coba Lagi</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeSimSourcePref("illustrative")}
              className="inline-flex items-center px-3 py-1.5 rounded bg-[#0E131C] hover:bg-[#171F2C] border border-[#1E2736] text-slate-300 transition"
            >
              Pakai Skenario Ilustrasi
            </button>
          </div>
        </div>
      ) : simulationResults ? (
        <div className="bg-[#0C1017] rounded-xl border border-[#1E2736] overflow-hidden">
          <div className="p-3 bg-[#0E131C] border-b border-[#1E2736] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-200">
              Hasil kalkulasi simulasi DCA ({useYahooSimulator ? "Yahoo Finance" : "data ilustrasi"}
              : {simulationResults.startLabel} – {simulationResults.endLabel},{" "}
              {simulationResults.totalQuarters} kuartal)
            </span>
            <span className="text-slate-400 font-mono tnum">
              Durasi: {formatDesimal(simulationResults.years, 1)} tahun
            </span>
          </div>

          <div className="divide-y divide-[#171F2C] text-xs">
            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-400">Total modal disetor:</span>
              <span className="text-slate-100 font-mono tnum font-medium">
                {formatRupiah(simulationResults.totalInvested)}
              </span>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-400">Nilai portofolio akhir:</span>
              <span className="text-slate-100 font-mono tnum font-semibold">
                {formatRupiah(simulationResults.finalValue)}
              </span>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-400">Hasil keuntungan bersih:</span>
              <div className="text-right">
                <span
                  className={`font-mono tnum font-semibold ${
                    simulationResults.netProfit >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"
                  }`}
                >
                  {simulationResults.netProfit >= 0 ? "+" : ""}
                  {formatRupiah(simulationResults.netProfit)}
                </span>
                <span
                  className={`ml-2 text-[11px] font-mono tnum ${
                    simulationResults.totalReturnPercent >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"
                  }`}
                >
                  ({formatPersen(simulationResults.totalReturnPercent, 1, true)})
                </span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-2.5 gap-1">
              <div>
                <span className="text-slate-400 block">
                  Laju imbal hasil tahunan (IRR - Money-Weighted):
                </span>
                <span className="text-[10px] text-slate-500 block">
                  Memperhitungkan waktu tiap setoran berkala (DCA), bukan modal awal sekaligus.
                </span>
              </div>
              <span className="text-slate-200 font-mono tnum font-semibold self-end sm:self-center">
                {simulationResults.irr !== null
                  ? `${formatPersen(simulationResults.irr, 1, true)} / tahun`
                  : simulationResults.simpleAnnualReturn !== null
                    ? `${formatPersen(simulationResults.simpleAnnualReturn, 1, true)} / tahun (sederhana)`
                    : "Periode < 1 tahun"}
              </span>
            </div>

            <div className="flex items-center justify-between px-4 py-2.5">
              <span className="text-slate-400">Akumulasi dividen yang diterima:</span>
              <span className="text-slate-200 font-mono tnum">
                {formatRupiah(simulationResults.totalDividendsReceived)}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-2.5 gap-1">
              <div>
                <span className="text-slate-400 block">
                  Penurunan terbesar dari puncak (drawdown):
                </span>
                <span className="text-[10px] text-slate-500 block">
                  Dihitung dari nilai portofolio yang bertambah seiring setoran modal berkala.
                </span>
              </div>
              <span className="text-slate-200 font-mono tnum self-end sm:self-center">
                -{formatDesimal(simulationResults.maxDrawdown, 2)}%
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-2.5 gap-1">
              <div>
                <span className="text-slate-400 block">
                  Selisih imbal hasil vs acuan IHSG (Alpha):
                </span>
                <span className="text-[10px] text-slate-500 block">
                  {reinvestDividends
                    ? "Saham memperhitungkan reinvestasi dividen (total return), sedangkan IHSG adalah indeks harga tanpa dividen."
                    : "Saham dihitung tanpa dividen vs IHSG sebagai indeks harga murni."}
                </span>
              </div>
              <span
                className={`font-mono tnum font-semibold self-end sm:self-center ${
                  simulationResults.alphaVsIhsg >= 0 ? "text-[#2EB886]" : "text-[#DC525F]"
                }`}
              >
                {formatDesimal(simulationResults.alphaVsIhsg, 2, true)} poin persentase{" "}
                <span className="font-sans font-normal text-xs text-slate-400">
                  (
                  {simulationResults.alphaVsIhsg >= 0
                    ? "mengungguli simulasi IHSG"
                    : "di bawah simulasi IHSG"}
                  )
                </span>
              </span>
            </div>
          </div>

          <div className="p-2.5 bg-[#0A0D14] border-t border-[#1E2736] text-[11px] text-slate-400">
            {useYahooSimulator
              ? `Perhitungan berbasis ${simulationResults.totalQuarters + 1} titik kuartalan yang diagregasikan dari data mingguan Yahoo Finance (sudah disesuaikan stock split) dan dibandingkan dengan IHSG (^JKSE).`
              : "Perhitungan berbasis 29 titik kuartalan data ilustrasi. Setiap siklus mewakili penutupan 1 kuartal (3 bulan). Angka IRR dan Alpha merupakan hasil kalkulasi simulasi atas data ilustrasi ini."}
          </div>
        </div>
      ) : (
        <div className="p-4 text-center text-xs text-slate-500 bg-[#0C1017] rounded-xl border border-[#1E2736]">
          Data tidak mencukupi untuk tahun mulai yang dipilih.
        </div>
      )}
    </div>
  );
};

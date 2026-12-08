"use client";

import React from "react";
import { Info } from "lucide-react";
import { formatDesimal, formatMultiple, formatPersen } from "@/lib/format";
import type { QuantScorecardResult } from "@/lib/quant-scoring";
import { StockQuantScorecard } from "./StockQuantScorecard";

export interface StockFundamentalProfile {
  description: string;
  roe?: number;
  der?: number;
  payoutRatio?: number;
  marketCapTrillion: number;
  strengths: string[];
  risks: string[];
}

interface StockFundamentalTabProps {
  stock: StockFundamentalProfile;
  hasCuratedBands: boolean;
  isLiveValuation: boolean;
  activePbv: number;
  activeDivYield: number;
  quantScorecard: QuantScorecardResult;
}

export const StockFundamentalTab: React.FC<StockFundamentalTabProps> = ({
  stock,
  hasCuratedBands,
  isLiveValuation,
  activePbv,
  activeDivYield,
  quantScorecard,
}) => {
  return (
    <div className="p-4 md:p-5 space-y-4">
      {/* Notice data profil */}
      <div className="bg-[#0C1017] border border-[#1E2736] rounded-lg p-2.5 flex items-start space-x-2 text-xs text-slate-400">
        <Info className="w-3.5 h-3.5 text-[#1E7B85] shrink-0 mt-0.5" />
        <div>
          <span className="text-slate-300 font-medium">Catatan data profil: </span>
          {!hasCuratedBands
            ? "Emiten kustom bursa: ringkasan bisnis, PBV, ROE, DER (bila tersedia), dan Dividend Yield diambil dari profil Yahoo Finance."
            : isLiveValuation
              ? "PBV Ratio & Dividend Yield diperbarui dari Yahoo Finance, sedangkan profil bisnis, kekuatan, risiko, ROE, DER, dan Payout Ratio menggunakan ringkasan acuan riset ilustrasi."
              : "Profil bisnis, keunggulan kompetitif, dan rasio fundamental menggunakan data analitis ilustrasi (ringkasan contoh riset, belum diverifikasi bursa)."}
        </div>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{stock.description}</p>

      {/* Metrics Key-Value Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736]">
          <span className="text-slate-400 block text-[11px]">
            ROE {hasCuratedBands && isLiveValuation ? "(ilus)" : !hasCuratedBands ? "(TTM)" : ""}
          </span>
          <span className="font-mono tnum text-slate-100 font-semibold">
            {stock.roe !== undefined ? formatPersen(stock.roe, 1) : "-"}
          </span>
        </div>
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736]">
          <span className="text-slate-400 block text-[11px]">
            PBV Ratio {isLiveValuation && activePbv > 0 ? "(Live)" : ""}
          </span>
          <span className="font-mono tnum text-slate-100 font-semibold">
            {activePbv > 0 ? formatMultiple(activePbv, 2) : "-"}
          </span>
        </div>
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736]">
          <span className="text-slate-400 block text-[11px]">
            DER{" "}
            {hasCuratedBands && isLiveValuation
              ? "(ilus)"
              : !hasCuratedBands
                ? "(Yahoo)"
                : "(Utang)"}
          </span>
          <span className="font-mono tnum text-slate-100 font-semibold">
            {stock.der !== undefined ? formatMultiple(stock.der, 2) : "-"}
          </span>
        </div>
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736]">
          <span className="text-slate-400 block text-[11px]">
            Dividend Yield {isLiveValuation && activeDivYield > 0 ? "(Live)" : ""}
          </span>
          <span className="font-mono tnum text-slate-100 font-semibold">
            {activeDivYield > 0 ? formatPersen(activeDivYield, 1) : "-"}
          </span>
        </div>
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736]">
          <span className="text-slate-400 block text-[11px]">
            {hasCuratedBands ? `Payout Ratio ${isLiveValuation ? "(ilus)" : ""}` : "Market Cap"}
          </span>
          <span className="font-mono tnum text-slate-100 font-semibold">
            {hasCuratedBands && stock.payoutRatio !== undefined
              ? formatPersen(stock.payoutRatio, 1)
              : !hasCuratedBands && stock.marketCapTrillion > 0
                ? `Rp ${formatDesimal(stock.marketCapTrillion, 1)} T`
                : "-"}
          </span>
        </div>
      </div>

      {/* Institutional Multi-Factor Quant Scorecard */}
      <StockQuantScorecard scorecard={quantScorecard} isLiveData={isLiveValuation} />

      {/* Strengths & Risks (khusus emiten kurasi) */}
      {(stock.strengths.length > 0 || stock.risks.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 text-xs">
          <div className="p-3 bg-[#0C1017] rounded-xl border border-[#1E2736]">
            <span className="text-xs font-semibold text-slate-200 block mb-2">
              Kekuatan dan keunggulan
            </span>
            <ul className="space-y-1.5 text-slate-400 list-disc list-inside">
              {stock.strengths.map((s, idx) => (
                <li key={idx} className="leading-snug">
                  {s}
                </li>
              ))}
            </ul>
          </div>

          <div className="p-3 bg-[#0C1017] rounded-xl border border-[#1E2736]">
            <span className="text-xs font-semibold text-slate-200 block mb-2">
              Faktor risiko &amp; tantangan
            </span>
            <ul className="space-y-1.5 text-slate-400 list-disc list-inside">
              {stock.risks.map((r, idx) => (
                <li key={idx} className="leading-snug">
                  {r}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};

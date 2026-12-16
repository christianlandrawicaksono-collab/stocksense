"use client";

import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Award, RotateCcw, Scale, ShieldCheck, SlidersHorizontal, TrendingUp } from "lucide-react";
import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  INDONESIA_RISK_FREE_RATE_PCT,
  type QuantScorecardResult,
} from "@/lib/quant-scoring";
import type { HealthTone } from "@/lib/stock-health";
import { EpistemicBadge } from "./EpistemicBadge";
import { EASE_TERMINAL } from "./terminalMotion";

interface StockQuantScorecardProps {
  scorecard: QuantScorecardResult;
  isLiveData: boolean;
  riskFreeRatePct?: number;
  defaultRiskFreeRatePct?: number;
  onChangeRiskFreeRatePct?: (next: number) => void;
}

const TONE_MAP: Record<
  HealthTone,
  { badge: string; bar: string; text: string; ring: string }
> = {
  emerald: {
    badge: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35",
    bar: "bg-[#22C55E]",
    text: "text-[#22C55E]",
    ring: "stroke-[#22C55E]",
  },
  teal: {
    badge: "bg-[#1E7B85]/20 text-[#2DD4BF] border-[#2DD4BF]/35",
    bar: "bg-[#2DD4BF]",
    text: "text-[#2DD4BF]",
    ring: "stroke-[#2DD4BF]",
  },
  amber: {
    badge: "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35",
    bar: "bg-[#F59E0B]",
    text: "text-[#FBBF24]",
    ring: "stroke-[#F59E0B]",
  },
  coral: {
    badge: "bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/35",
    bar: "bg-[#EF4444]",
    text: "text-[#F87171]",
    ring: "stroke-[#EF4444]",
  },
  muted: {
    badge: "bg-white/[0.05] text-slate-400 border-white/[0.08]",
    bar: "bg-slate-600",
    text: "text-slate-400",
    ring: "stroke-slate-600",
  },
};

export const StockQuantScorecard: React.FC<StockQuantScorecardProps> = ({
  scorecard,
  isLiveData,
  riskFreeRatePct = INDONESIA_RISK_FREE_RATE_PCT,
  defaultRiskFreeRatePct = INDONESIA_RISK_FREE_RATE_PCT,
  onChangeRiskFreeRatePct,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const mainStyle = TONE_MAP[scorecard.tone];
  const scoreValue = scorecard.compositeScore ?? 0;
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - Math.max(0, Math.min(100, scoreValue)) / 100);

  return (
    <section
      aria-label={`Skor kuantitatif fundamental ${scorecard.ticker}`}
      className="rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden"
    >
      {/* Top Header Strip */}
      <div className="px-3.5 py-3 border-b border-white/[0.06] bg-[#0E131C] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {/* Circular Quant Score Ring */}
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 64 64" className="w-14 h-14 -rotate-90" aria-hidden="true">
              <circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                stroke="rgba(255,255,255,0.08)"
                strokeWidth="5"
              />
              <motion.circle
                cx="32"
                cy="32"
                r={radius}
                fill="none"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={shouldReduceMotion ? { strokeDashoffset: dashOffset } : { strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: dashOffset }}
                transition={{ duration: 0.6, ease: EASE_TERMINAL }}
                className={mainStyle.ring}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tnum leading-none">
              <span className={`text-sm font-bold ${mainStyle.text}`}>
                {scorecard.compositeScore !== null ? scorecard.compositeScore : "—"}
              </span>
              <span className="text-[8.5px] text-slate-500 mt-0.5">/100</span>
            </div>
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-xs sm:text-sm font-semibold text-slate-100 flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                <span>Skor Kuantitatif Multi-Faktor</span>
              </h3>
              <span
                className={`px-1.5 py-0.5 rounded border font-mono text-[10px] font-bold ${mainStyle.badge}`}
              >
                Grade {scorecard.grade}
              </span>
              <span className="px-2 py-0.5 rounded bg-white/[0.04] border border-white/[0.07] text-[10px] text-slate-200 font-medium">
                {scorecard.archetypeLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              {scorecard.summaryText}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono shrink-0">
          <span className="px-2 py-1 rounded bg-[#080A0F] border border-white/[0.06] text-slate-300 tnum">
            {scorecard.coverageCount}/{scorecard.totalFactors} faktor terukur
          </span>
          <EpistemicBadge
            meta={scorecard.epistemic}
            labelOverride={
              scorecard.epistemic.tier === "not_observable"
                ? "Tidak Terobservasi"
                : isLiveData && scorecard.coverageCount === scorecard.totalFactors
                ? "Live"
                : isLiveData
                ? "Live + Fallback"
                : "Fallback / Ilustrasi"
            }
          />
        </div>
      </div>

      <div className="p-3.5 space-y-3.5">
        {/* Interactive SUN 10Y Risk-Free Rate Calibration Bar */}
        {onChangeRiskFreeRatePct && (
          <div className="px-3 py-2 rounded-lg bg-[#080A0F] border border-white/[0.06] flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
            <div className="flex items-center gap-1.5 text-slate-300 flex-wrap">
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0" aria-hidden="true" />
              <label htmlFor="quant-sun10y-slider" className="font-medium">
                Asumsi SUN 10Y (Risk-Free):
              </label>
              <span className="font-mono font-bold text-[#2DD4BF] tnum">
                {formatPersen(riskFreeRatePct, 2)}
              </span>
              <span className="text-[10px] text-slate-500 hidden sm:inline">
                (Ke {formatPersen(riskFreeRatePct + 5.25, 2)})
              </span>
              <span
                className={`px-1.5 py-0 rounded border font-mono text-[9px] ${
                  Math.abs(riskFreeRatePct - defaultRiskFreeRatePct) > 0.01
                    ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                    : "bg-[#1E7B85]/15 border-[#2DD4BF]/30 text-[#2DD4BF]"
                }`}
              >
                {Math.abs(riskFreeRatePct - defaultRiskFreeRatePct) > 0.01
                  ? "Manual"
                  : "Acuan SUN 10Y"}
              </span>
            </div>

            <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
              <input
                id="quant-sun10y-slider"
                name="quantSun10yRate"
                type="range"
                min={4.5}
                max={9.5}
                step={0.25}
                value={riskFreeRatePct}
                onChange={(e) => onChangeRiskFreeRatePct(Number(e.target.value))}
                aria-label="Atur asumsi imbal hasil SUN 10 tahun"
                className="w-28 sm:w-36 accent-[#2DD4BF] cursor-pointer"
              />
              {Math.abs(riskFreeRatePct - defaultRiskFreeRatePct) > 0.01 && (
                <button
                  type="button"
                  onClick={() => onChangeRiskFreeRatePct(defaultRiskFreeRatePct)}
                  title={`Kembalikan ke acuan SUN 10Y (${formatPersen(defaultRiskFreeRatePct, 2)})`}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-[10px] text-slate-300 transition"
                >
                  <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{formatPersen(defaultRiskFreeRatePct, 2)}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* 3 Institutional Valuation Anchors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
          {/* 1. Graham Intrinsic Value */}
          <div className="p-3 rounded-lg bg-[#080A0F] border border-white/[0.06] space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="text-slate-400 flex items-center gap-1">
                <Scale className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                <span>Nilai Graham (Tick BEI)</span>
              </span>
              {scorecard.graham ? (
                <span
                  className={`px-1.5 py-0.2 rounded border text-[9.5px] font-medium ${
                    TONE_MAP[scorecard.graham.tone].badge
                  }`}
                >
                  {scorecard.graham.statusLabel}
                </span>
              ) : (
                <EpistemicBadge meta={scorecard.anchorsEpistemic.graham} compact />
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono tnum">
              <span className="text-sm font-bold text-slate-100">
                {scorecard.graham ? formatRupiah(scorecard.graham.grahamPrice) : "—"}
              </span>
              {scorecard.graham && (
                <span className={`text-xs font-semibold ${TONE_MAP[scorecard.graham.tone].text}`}>
                  MoS {formatPersen(scorecard.graham.marginOfSafetyPct, 1, true)}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500">
              {scorecard.graham
                ? `√(22,5 × EPS × BVPS), potensi ke nilai Graham ${formatPersen(
                    scorecard.graham.upsidePct,
                    1,
                    true
                  )}.`
                : scorecard.anchorsEpistemic.graham.unobservableReason ||
                  "Membutuhkan EPS dan BVPS positif."}
            </p>
          </div>

          {/* 2. Justified PBV (Gordon ROE Model) */}
          <div className="p-3 rounded-lg bg-[#080A0F] border border-white/[0.06] space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="text-slate-400 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                <span>Justified PBV (ROE)</span>
              </span>
              {scorecard.justifiedPbv ? (
                <span
                  className={`px-1.5 py-0.2 rounded border text-[9.5px] font-medium ${
                    TONE_MAP[scorecard.justifiedPbv.tone].badge
                  }`}
                >
                  {scorecard.justifiedPbv.statusLabel}
                </span>
              ) : (
                <EpistemicBadge meta={scorecard.anchorsEpistemic.justifiedPbv} compact />
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono tnum">
              <span className="text-sm font-bold text-slate-100">
                {scorecard.justifiedPbv
                  ? formatMultiple(scorecard.justifiedPbv.justifiedPbv, 2)
                  : "—"}
              </span>
              {scorecard.justifiedPbv && (
                <span
                  className={`text-xs font-semibold ${
                    TONE_MAP[scorecard.justifiedPbv.tone].text
                  }`}
                >
                  {scorecard.justifiedPbv.discountPct >= 0 ? "Diskon " : "Premi "}
                  {formatPersen(Math.abs(scorecard.justifiedPbv.discountPct), 1)}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500">
              {scorecard.justifiedPbv
                ? `Aktual ${formatMultiple(scorecard.justifiedPbv.actualPbv, 2)} · Asumsi Ke ${formatPersen(
                    scorecard.justifiedPbv.costOfEquityPct,
                    2
                  )}, g ${formatPersen(scorecard.justifiedPbv.assumedGrowthPct, 1)}.`
                : scorecard.anchorsEpistemic.justifiedPbv.unobservableReason ||
                  "Membutuhkan ROE positif dan rasio PBV aktif."}
            </p>
          </div>

          {/* 3. Earnings Yield vs SUN 10Y */}
          <div className="p-3 rounded-lg bg-[#080A0F] border border-white/[0.06] space-y-1">
            <div className="flex items-center justify-between gap-1 text-[10.5px]">
              <span className="text-slate-400 flex items-center gap-1">
                <TrendingUp className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                <span>Earnings Yield vs SUN</span>
              </span>
              {scorecard.earningsYieldSpread ? (
                <span
                  className={`px-1.5 py-0.2 rounded border text-[9.5px] font-medium ${
                    TONE_MAP[scorecard.earningsYieldSpread.tone].badge
                  }`}
                >
                  {scorecard.earningsYieldSpread.statusLabel}
                </span>
              ) : (
                <EpistemicBadge meta={scorecard.anchorsEpistemic.earningsYieldSpread} compact />
              )}
            </div>
            <div className="flex items-baseline justify-between gap-2 font-mono tnum">
              <span className="text-sm font-bold text-slate-100">
                {scorecard.earningsYieldSpread
                  ? formatPersen(scorecard.earningsYieldSpread.earningsYieldPct, 2)
                  : "—"}
              </span>
              {scorecard.earningsYieldSpread && (
                <span
                  className={`text-xs font-semibold ${
                    TONE_MAP[scorecard.earningsYieldSpread.tone].text
                  }`}
                >
                  {formatPersen(scorecard.earningsYieldSpread.spreadPct, 2, true)}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500">
              {scorecard.earningsYieldSpread
                ? `Selisih 1/PE terhadap acuan obligasi negara 10Y (${formatPersen(
                    scorecard.earningsYieldSpread.riskFreeRatePct,
                    2
                  )}).`
                : scorecard.anchorsEpistemic.earningsYieldSpread.unobservableReason ||
                  "Membutuhkan rasio P/E positif."}
            </p>
          </div>
        </div>

        {/* 5-Factor Transparent Breakdown */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10.5px] text-slate-400">
            <span className="font-semibold text-slate-300 uppercase tracking-wider text-[10px]">
              Rincian 5 Faktor Kuantitatif
            </span>
            <span>
              {scorecard.isFinancialSector
                ? "Kalibrasi khusus sektor Keuangan/Perbankan"
                : "Kalibrasi standar korporasi non-bank BEI"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            {scorecard.factors.map((factor, idx) => {
              const st = TONE_MAP[factor.tone];
              const pct = factor.available ? factor.score / factor.maxScore : 0;
              return (
                <div
                  key={factor.id}
                  className={`p-2.5 rounded-lg border flex flex-col justify-between gap-1.5 ${
                    factor.available
                      ? "bg-[#080A0F] border-white/[0.06]"
                      : "bg-[#080A0F]/50 border-white/[0.04] opacity-70"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[10px] font-medium text-slate-300 leading-tight">
                      {factor.label}
                    </span>
                    {factor.available ? (
                      <span className={`font-mono text-[10.5px] font-bold tnum shrink-0 ${st.text}`}>
                        {`${factor.score}/${factor.maxScore}`}
                      </span>
                    ) : (
                      <span
                        title={factor.epistemic?.unobservableReason || factor.rationale}
                        className="px-1 py-0 rounded border border-dashed border-white/[0.15] font-mono text-[8.5px] text-slate-400 shrink-0"
                      >
                        Tidak Terobservasi
                      </span>
                    )}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 text-[10px]">
                      <span className="font-mono font-semibold text-slate-100 tnum">
                        {factor.metricValueLabel}
                      </span>
                      <span className={`text-[9.5px] font-medium ${st.text}`}>
                        {factor.verdictLabel}
                      </span>
                    </div>
                    <div
                      className="h-1 w-full rounded-full bg-white/[0.06] overflow-hidden"
                      aria-hidden="true"
                    >
                      <motion.div
                        initial={shouldReduceMotion ? { scaleX: pct } : { scaleX: 0 }}
                        animate={{ scaleX: Math.max(factor.available ? 0.06 : 0, Math.min(1, pct)) }}
                        transition={{ duration: 0.45, delay: idx * 0.04, ease: EASE_TERMINAL }}
                        className={`h-full w-full origin-left rounded-full ${st.bar}`}
                      />
                    </div>
                  </div>

                  <p className="text-[9.5px] text-slate-500 leading-snug">
                    {factor.rationale}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

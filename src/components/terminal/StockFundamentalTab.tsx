"use client";

import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  BarChart3,
  Calendar,
  CheckCircle2,
  Info,
  MinusCircle,
  ShieldCheck,
  Target,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";
import { createEpistemicMeta } from "@/lib/epistemic";
import { formatDesimal, formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  resolveStockFundamentalEpistemic,
  type StockAnalystConsensus,
  type StockCalendarEvents,
  type StockFinancialPeriodItem,
} from "@/lib/market-data";
import type {
  PiotroskiCategory,
  PiotroskiFScoreResult,
  QuantScorecardResult,
} from "@/lib/quant-scoring";
import { EpistemicBadge } from "./EpistemicBadge";
import { StockQuantScorecard } from "./StockQuantScorecard";

export interface StockFundamentalProfile {
  ticker?: string;
  sector?: string;
  description: string;
  roe?: number;
  der?: number;
  payoutRatio?: number;
  marketCapTrillion: number;
  strengths: string[];
  risks: string[];
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  hasLivePayout?: boolean;
  financialCurrency?: string;
  financialHistoryAnnual?: StockFinancialPeriodItem[];
  financialHistoryQuarterly?: StockFinancialPeriodItem[];
  operatingCashFlow?: number;
  freeCashFlow?: number;
  netCash?: number;
  currentRatio?: number;
  evToEbitda?: number;
  grossMarginPct?: number;
  operatingMarginPct?: number;
  returnOnAssetsPct?: number;
  fcfYieldPct?: number;
  accrualRatio?: number;
  piotroski?: PiotroskiFScoreResult;
  analystConsensus?: StockAnalystConsensus;
  calendarEvents?: StockCalendarEvents;
}

interface StockFundamentalTabProps {
  stock: StockFundamentalProfile;
  activePrice: number;
  hasCuratedBands: boolean;
  isLiveValuation: boolean;
  activePbv: number;
  activeDivYield: number;
  quantScorecard: QuantScorecardResult;
  riskFreeRatePct: number;
  defaultRiskFreeRatePct?: number;
  onChangeRiskFreeRatePct: (next: number) => void;
}

function formatCompactMoney(amount: number, currency: string = "IDR"): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  const isIdr = currency.toUpperCase() === "IDR";
  const prefix = isIdr ? "Rp " : "$";

  if (abs >= 1e12) {
    return `${sign}${prefix}${formatDesimal(abs / 1e12, 1)} T`;
  }
  if (abs >= 1e9) {
    return `${sign}${prefix}${formatDesimal(abs / 1e9, 1)} ${isIdr ? "M" : "B"}`;
  }
  if (abs >= 1e6) {
    return `${sign}${prefix}${formatDesimal(abs / 1e6, 1)} ${isIdr ? "Jt" : "M"}`;
  }
  return `${sign}${prefix}${formatDesimal(abs, 0)}`;
}

function formatCalendarDateId(isoDate?: string): string {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  try {
    return new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(d);
  } catch {
    return isoDate;
  }
}

function localizeRecommendation(key?: string): { label: string; className: string } {
  const k = (key || "").toLowerCase();
  if (k === "strong_buy") {
    return {
      label: "Strong Buy",
      className: "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]",
    };
  }
  if (k === "buy" || k === "outperform") {
    return {
      label: "Buy",
      className: "bg-[#1E7B85]/20 border-[#2DD4BF]/40 text-[#2DD4BF]",
    };
  }
  if (k === "hold") {
    return {
      label: "Hold",
      className: "bg-amber-500/15 border-amber-500/40 text-amber-300",
    };
  }
  if (k === "underperform" || k === "sell" || k === "strong_sell") {
    return {
      label: "Sell / Underperform",
      className: "bg-[#EF4444]/15 border-[#EF4444]/40 text-[#F87171]",
    };
  }
  return {
    label: "Netral",
    className: "bg-white/[0.05] border-white/[0.1] text-slate-300",
  };
}

export const StockFundamentalTab: React.FC<StockFundamentalTabProps> = ({
  stock,
  activePrice,
  hasCuratedBands,
  isLiveValuation,
  activePbv,
  activeDivYield,
  quantScorecard,
  riskFreeRatePct,
  defaultRiskFreeRatePct,
  onChangeRiskFreeRatePct,
}) => {
  const hasAnnual = Boolean(stock.financialHistoryAnnual && stock.financialHistoryAnnual.length > 0);
  const hasQuarterly = Boolean(
    stock.financialHistoryQuarterly && stock.financialHistoryQuarterly.length > 0
  );
  const [finPeriodMode, setFinPeriodMode] = useState<"annual" | "quarterly">("annual");
  const [viewMode, setViewMode] = useState<"ringkas" | "institusi">("ringkas");

  const effectivePeriodMode: "annual" | "quarterly" =
    finPeriodMode === "quarterly" && hasQuarterly
      ? "quarterly"
      : hasAnnual
      ? "annual"
      : "quarterly";

  const activeFinancials = useMemo(() => {
    if (effectivePeriodMode === "quarterly") {
      return stock.financialHistoryQuarterly ?? [];
    }
    return stock.financialHistoryAnnual ?? [];
  }, [effectivePeriodMode, stock.financialHistoryAnnual, stock.financialHistoryQuarterly]);

  const maxFinancialBarValue = useMemo(() => {
    if (activeFinancials.length === 0) return 1;
    return Math.max(
      1,
      ...activeFinancials.map((f) => Math.max(Math.abs(f.revenue), Math.abs(f.netIncome)))
    );
  }, [activeFinancials]);

  const consensus = stock.analystConsensus;
  const consensusTotalVotes = consensus
    ? consensus.strongBuy + consensus.buy + consensus.hold + consensus.sell + consensus.strongSell
    : 0;

  const targetBarMetrics = useMemo(() => {
    if (!consensus || !consensus.targetMean || consensus.targetMean <= 0) return null;
    const low = consensus.targetLow ?? consensus.targetMean * 0.85;
    const high = consensus.targetHigh ?? consensus.targetMean * 1.15;
    const mean = consensus.targetMean;
    const minAxis = Math.min(low, activePrice > 0 ? activePrice : low) * 0.96;
    const maxAxis = Math.max(high, activePrice > 0 ? activePrice : high) * 1.04;
    const span = Math.max(1, maxAxis - minAxis);
    const toPct = (val: number) => Math.max(2, Math.min(98, ((val - minAxis) / span) * 100));
    const upsidePct = activePrice > 0 ? ((mean - activePrice) / activePrice) * 100 : null;
    return {
      low,
      mean,
      high,
      lowPct: toPct(low),
      meanPct: toPct(mean),
      highPct: toPct(high),
      pricePct: activePrice > 0 ? toPct(activePrice) : null,
      upsidePct,
    };
  }, [consensus, activePrice]);

  const calendar = stock.calendarEvents;
  const hasCalendar = Boolean(
    calendar && (calendar.nextEarningsDate || calendar.exDividendDate || calendar.dividendDate)
  );
  const currency = stock.financialCurrency || "IDR";

  const epistemicMap = useMemo(
    () =>
      resolveStockFundamentalEpistemic({
        ticker: stock.ticker,
        isLiveValuation,
        hasCuratedBands,
        roe: stock.roe,
        hasLiveRoe: stock.hasLiveRoe,
        pbvRatio: activePbv,
        der: stock.der,
        hasLiveDer: stock.hasLiveDer,
        dividendYield: activeDivYield,
        payoutRatio: stock.payoutRatio,
        hasLivePayout: stock.hasLivePayout,
        operatingCashFlow: stock.operatingCashFlow,
        freeCashFlow: stock.freeCashFlow,
        netCash: stock.netCash,
        currentRatio: stock.currentRatio,
        evToEbitda: stock.evToEbitda,
        grossMarginPct: stock.grossMarginPct,
        fcfYieldPct: stock.fcfYieldPct,
        piotroski: stock.piotroski,
        hasFinancialHistory: hasAnnual || hasQuarterly,
        hasAnalystConsensus: Boolean(consensus),
        hasCalendarEvents: hasCalendar,
      }),
    [
      activeDivYield,
      activePbv,
      consensus,
      hasAnnual,
      hasCalendar,
      hasCuratedBands,
      hasQuarterly,
      isLiveValuation,
      stock.currentRatio,
      stock.der,
      stock.evToEbitda,
      stock.fcfYieldPct,
      stock.freeCashFlow,
      stock.grossMarginPct,
      stock.hasLiveDer,
      stock.hasLivePayout,
      stock.hasLiveRoe,
      stock.netCash,
      stock.operatingCashFlow,
      stock.payoutRatio,
      stock.piotroski,
      stock.roe,
      stock.ticker,
    ]
  );

  const piotroskiPillars = useMemo(() => {
    const categories: PiotroskiCategory[] = [
      "Profitabilitas",
      "Leverage & Likuiditas",
      "Efisiensi Operasi",
    ];
    return categories.map((category) => {
      const items = (stock.piotroski?.criteria ?? []).filter((c) => c.category === category);
      const passed = items.filter((c) => c.status === "pass").length;
      const observable = items.filter((c) => c.status !== "not_observable").length;
      return { category, passed, observable, total: items.length };
    });
  }, [stock.piotroski]);

  const marketCapEpistemic = useMemo(
    () =>
      stock.marketCapTrillion > 0
        ? createEpistemicMeta({
            tier: isLiveValuation ? "verified_live" : "model_estimate",
            sourceLabel: isLiveValuation ? "Yahoo Finance" : "Acuan Riset StocksSense",
            methodNote: isLiveValuation
              ? "Kapitalisasi pasar terhitung dari harga & jumlah saham beredar."
              : "Nilai acuan mode ilustrasi.",
          })
        : createEpistemicMeta({
            tier: "not_observable",
            sourceLabel: isLiveValuation ? "Yahoo Finance" : "Data Pasar",
            unobservableReason: "Kapitalisasi pasar belum tersedia dari feed data.",
          }),
    [isLiveValuation, stock.marketCapTrillion]
  );

  const unobservableSections = useMemo(() => {
    const missing: Array<{ label: string; reason: string }> = [];
    if (epistemicMap.financialHistory.tier === "not_observable") {
      missing.push({
        label: "Laporan Keuangan",
        reason: epistemicMap.financialHistory.unobservableReason || "Belum tersedia.",
      });
    }
    if (epistemicMap.analystConsensus.tier === "not_observable") {
      missing.push({
        label: "Konsensus Analis",
        reason: epistemicMap.analystConsensus.unobservableReason || "Belum tersedia.",
      });
    }
    if (epistemicMap.calendarEvents.tier === "not_observable") {
      missing.push({
        label: "Agenda Korporasi",
        reason: epistemicMap.calendarEvents.unobservableReason || "Belum tersedia.",
      });
    }
    if (epistemicMap.payoutRatio.tier === "not_observable" && !hasCuratedBands) {
      missing.push({
        label: "Payout Ratio",
        reason: epistemicMap.payoutRatio.unobservableReason || "Belum tersedia.",
      });
    }
    if (
      epistemicMap.operatingCashFlow.tier === "not_observable" &&
      epistemicMap.piotroski.tier === "not_observable"
    ) {
      missing.push({
        label: "Arus Kas & Piotroski F-Score",
        reason:
          epistemicMap.piotroski.unobservableReason ||
          "Laporan arus kas & neraca tahunan belum terobservasi.",
      });
    }
    return missing;
  }, [epistemicMap, hasCuratedBands]);

  const piotroski = stock.piotroski;
  const piotroskiBadgeTone =
    piotroski?.band === "Kuat"
      ? "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]"
      : piotroski?.band === "Moderat"
      ? "bg-[#1E7B85]/20 border-[#2DD4BF]/40 text-[#2DD4BF]"
      : piotroski?.band === "Lemah"
      ? "bg-rose-500/15 border-rose-500/40 text-rose-300"
      : "bg-white/[0.05] border-white/[0.12] text-slate-300";

  return (
    <div className="p-4 md:p-5 space-y-4">
      {/* Notice data profil & Progressive Disclosure Mode Toggle (Fey-inspired) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#0C1017] border border-[#1E2736] rounded-lg p-2.5 text-xs text-slate-400">
        <div className="flex items-start space-x-2 min-w-0">
          <Info className="w-3.5 h-3.5 text-[#1E7B85] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <span className="text-slate-300 font-medium">Catatan data profil: </span>
            {!hasCuratedBands
              ? "Emiten kustom bursa: ringkasan bisnis, PBV, ROE, DER, arus kas, Piotroski, dan konsensus analis diambil langsung dari Yahoo Finance."
              : isLiveValuation
                ? "PBV, Dividend Yield, ROE, DER, arus kas, dan Piotroski F-Score diperbarui dari Yahoo Finance (fallback ke acuan riset bila tidak tersedia), dilengkapi profil bisnis kurasi."
                : "Profil bisnis, keunggulan kompetitif, dan rasio fundamental menggunakan data analitis ilustrasi (ringkasan contoh riset, belum diverifikasi bursa)."}
          </div>
        </div>

        <div
          className="inline-flex shrink-0 self-start sm:self-center bg-[#080A0F] p-0.5 rounded-lg border border-white/[0.08] text-[11px]"
          role="tablist"
          aria-label="Kedalaman tampilan riset fundamental"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "ringkas"}
            onClick={() => setViewMode("ringkas")}
            className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
              viewMode === "ringkas"
                ? "bg-[#1E7B85] text-white font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Ringkas
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === "institusi"}
            onClick={() => setViewMode("institusi")}
            className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
              viewMode === "institusi"
                ? "bg-[#1E7B85] text-white font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Detail Institusi
          </button>
        </div>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{stock.description}</p>

      {/* Metrics Key-Value Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[11px]">ROE</span>
            <EpistemicBadge meta={epistemicMap.roe} compact />
          </div>
          <span className="font-mono tnum text-slate-100 font-semibold block">
            {stock.roe !== undefined ? formatPersen(stock.roe, 1) : "—"}
          </span>
        </div>

        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[11px]">PBV Ratio</span>
            <EpistemicBadge meta={epistemicMap.pbv} compact />
          </div>
          <span className="font-mono tnum text-slate-100 font-semibold block">
            {activePbv > 0 ? formatMultiple(activePbv, 2) : "—"}
          </span>
        </div>

        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[11px]">DER</span>
            <EpistemicBadge meta={epistemicMap.der} compact />
          </div>
          <span className="font-mono tnum text-slate-100 font-semibold block">
            {stock.der !== undefined ? formatMultiple(stock.der, 2) : "—"}
          </span>
        </div>

        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[11px]">Div. Yield</span>
            <EpistemicBadge meta={epistemicMap.dividendYield} compact />
          </div>
          <span className="font-mono tnum text-slate-100 font-semibold block">
            {activeDivYield > 0 ? formatPersen(activeDivYield, 1) : "—"}
          </span>
        </div>

        <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="text-slate-400 text-[11px]">
              {hasCuratedBands || stock.payoutRatio !== undefined
                ? "Payout Ratio"
                : "Market Cap"}
            </span>
            <EpistemicBadge
              meta={
                hasCuratedBands || stock.payoutRatio !== undefined
                  ? epistemicMap.payoutRatio
                  : marketCapEpistemic
              }
              compact
            />
          </div>
          <span className="font-mono tnum text-slate-100 font-semibold block">
            {stock.payoutRatio !== undefined
              ? formatPersen(stock.payoutRatio, 1)
              : !hasCuratedBands && stock.marketCapTrillion > 0
              ? `Rp ${formatDesimal(stock.marketCapTrillion, 1)} T`
              : "—"}
          </span>
        </div>
      </div>

      {/* Kualitas Arus Kas & Struktur Neraca (CFO, FCF Yield, EV/EBITDA, Net Cash) */}
      <section aria-label="Kualitas arus kas dan neraca" className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Wallet className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
            <span>Kualitas Arus Kas &amp; Neraca ({currency})</span>
          </div>
          <span className="text-[10px] text-slate-500 font-mono">
            {stock.returnOnAssetsPct !== undefined
              ? `ROA TTM: ${formatPersen(stock.returnOnAssetsPct, 2)}`
              : "Disiplin Epistemic N/A"}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
          {/* Card 1: CFO & Accrual */}
          <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-400 text-[11px]">Operating Cash Flow</span>
              <EpistemicBadge meta={epistemicMap.operatingCashFlow} compact />
            </div>
            <span
              className={`font-mono tnum font-semibold block ${
                stock.operatingCashFlow === undefined
                  ? "text-slate-500"
                  : stock.operatingCashFlow >= 0
                  ? "text-[#22C55E]"
                  : "text-rose-400"
              }`}
            >
              {stock.operatingCashFlow !== undefined
                ? formatCompactMoney(stock.operatingCashFlow, currency)
                : "N/A"}
            </span>
            <span className="text-[10px] font-mono tnum text-slate-500 block">
              {stock.accrualRatio !== undefined
                ? `CFO / Laba: ${formatMultiple(stock.accrualRatio, 2)}`
                : "Rasio konversi kas belum tersedia"}
            </span>
          </div>

          {/* Card 2: FCF & FCF Yield */}
          <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-400 text-[11px]">Free Cash Flow</span>
              <EpistemicBadge meta={epistemicMap.freeCashFlow} compact />
            </div>
            <span
              className={`font-mono tnum font-semibold block ${
                stock.freeCashFlow === undefined
                  ? "text-slate-500"
                  : stock.freeCashFlow >= 0
                  ? "text-slate-100"
                  : "text-rose-400"
              }`}
            >
              {stock.freeCashFlow !== undefined
                ? formatCompactMoney(stock.freeCashFlow, currency)
                : "N/A"}
            </span>
            <span className="text-[10px] font-mono tnum text-slate-400 block">
              {stock.fcfYieldPct !== undefined
                ? `FCF Yield: ${formatPersen(stock.fcfYieldPct, 2)}`
                : "FCF Yield: N/A"}
            </span>
          </div>

          {/* Card 3: EV/EBITDA & Margin */}
          <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-400 text-[11px]">EV / EBITDA</span>
              <EpistemicBadge meta={epistemicMap.evToEbitda} compact />
            </div>
            <span className="font-mono tnum text-slate-100 font-semibold block">
              {stock.evToEbitda !== undefined ? formatMultiple(stock.evToEbitda, 2) : "N/A"}
            </span>
            <span className="text-[10px] font-mono tnum text-slate-500 block">
              {stock.grossMarginPct !== undefined
                ? `Gross Margin: ${formatPersen(stock.grossMarginPct, 1)}`
                : stock.operatingMarginPct !== undefined
                ? `Op. Margin: ${formatPersen(stock.operatingMarginPct, 1)}`
                : "Gross Margin: N/A"}
            </span>
          </div>

          {/* Card 4: Net Cash / Debt & Current Ratio */}
          <div className="p-2.5 bg-[#0C1017] rounded-lg border border-[#1E2736] space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-400 text-[11px]">
                {stock.netCash !== undefined && stock.netCash < 0
                  ? "Utang Bersih"
                  : "Kas Bersih (Net Cash)"}
              </span>
              <EpistemicBadge meta={epistemicMap.netCash} compact />
            </div>
            <span
              className={`font-mono tnum font-semibold block ${
                stock.netCash === undefined
                  ? "text-slate-500"
                  : stock.netCash >= 0
                  ? "text-[#2DD4BF]"
                  : "text-amber-300"
              }`}
            >
              {stock.netCash !== undefined
                ? formatCompactMoney(stock.netCash, currency)
                : "N/A"}
            </span>
            <span className="text-[10px] font-mono tnum text-slate-500 block">
              {stock.currentRatio !== undefined
                ? `Current Ratio: ${formatMultiple(stock.currentRatio, 2)}`
                : "Current Ratio: N/A"}
            </span>
          </div>
        </div>
      </section>

      {/* Institutional Multi-Factor Quant Scorecard + Interactive SUN 10Y Slider */}
      <StockQuantScorecard
        scorecard={quantScorecard}
        isLiveData={isLiveValuation}
        riskFreeRatePct={riskFreeRatePct}
        defaultRiskFreeRatePct={defaultRiskFreeRatePct}
        onChangeRiskFreeRatePct={onChangeRiskFreeRatePct}
      />

      {/* Panel Piotroski F-Score (0–9 Kriteria) */}
      <section
        aria-label="Piotroski F-Score 0 hingga 9"
        className="rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden"
      >
        <div className="px-3.5 py-2.5 border-b border-white/[0.06] bg-[#0E131C] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
            <h4 className="text-xs font-semibold text-slate-100">Piotroski F-Score (0–9)</h4>
            <EpistemicBadge meta={epistemicMap.piotroski} compact />
            {piotroski?.isFinancialSector && (
              <span className="px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-500/30 text-[9.5px] font-mono text-sky-300">
                Sektor Keuangan (Non-COGS N/A)
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {piotroski && piotroski.observableCount > 0 ? (
              <span
                className={`px-2 py-0.5 rounded border font-mono tnum text-[11px] font-bold ${piotroskiBadgeTone}`}
              >
                {piotroski.score}/{piotroski.observableCount} · {piotroski.band}
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded border border-dashed border-white/[0.15] font-mono text-[10px] text-slate-400">
                N/A
              </span>
            )}

            <button
              type="button"
              onClick={() =>
                setViewMode((prev) => (prev === "institusi" ? "ringkas" : "institusi"))
              }
              className="px-2 py-0.5 rounded bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[10.5px] text-slate-300 transition cursor-pointer"
            >
              {viewMode === "institusi" ? "Mode Ringkas" : "Lihat 9 Kriteria"}
            </button>
          </div>
        </div>

        <div className="p-3.5 space-y-3 text-xs">
          {piotroski ? (
            <>
              <p className="text-[11px] text-slate-300 leading-relaxed">{piotroski.summaryText}</p>

              {/* 3 Pillars Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {piotroskiPillars.map((pillar) => {
                  const pct =
                    pillar.observable > 0
                      ? Math.round((pillar.passed / pillar.observable) * 100)
                      : 0;
                  return (
                    <div
                      key={pillar.category}
                      className="p-2 rounded-lg bg-[#080A0F] border border-white/[0.06] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1 text-[10.5px]">
                        <span className="text-slate-400">{pillar.category}</span>
                        <span className="font-mono tnum font-semibold text-slate-200">
                          {pillar.observable > 0
                            ? `${pillar.passed}/${pillar.observable}`
                            : "N/A"}
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[#161C29] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2DD4BF] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 9-Criteria Checklist (Detail Institusi View) */}
              {viewMode === "institusi" && (
                <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                  {piotroski.criteria.map((c) => (
                    <div
                      key={c.id}
                      className="p-2 rounded-lg bg-[#080A0F] border border-white/[0.05] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {c.status === "pass" ? (
                            <CheckCircle2
                              className="w-3.5 h-3.5 text-[#22C55E] shrink-0"
                              aria-hidden="true"
                            />
                          ) : c.status === "fail" ? (
                            <XCircle
                              className="w-3.5 h-3.5 text-rose-400 shrink-0"
                              aria-hidden="true"
                            />
                          ) : (
                            <MinusCircle
                              className="w-3.5 h-3.5 text-slate-500 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <span className="font-medium text-slate-200 text-[11px]">
                            {c.label}
                          </span>
                          <span className="font-mono text-[9.5px] text-slate-500">
                            ({c.formulaHint})
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 leading-snug pl-5">
                          {c.detailNote}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 pl-5 sm:pl-0 font-mono tnum text-[10px]">
                        <span className="text-slate-500">
                          {c.priorValueLabel} →{" "}
                          <span className="text-slate-200 font-semibold">
                            {c.currentValueLabel}
                          </span>
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[9.5px] font-semibold uppercase ${
                            c.status === "pass"
                              ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[#22C55E]"
                              : c.status === "fail"
                              ? "bg-rose-500/15 border-rose-500/35 text-rose-300"
                              : "bg-white/[0.03] border-dashed border-white/[0.15] text-slate-400"
                          }`}
                        >
                          {c.status === "pass"
                            ? "Pass"
                            : c.status === "fail"
                            ? "Fail"
                            : "N/A"}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="p-2.5 rounded-lg bg-[#080A0F] border border-dashed border-white/[0.1] text-[11px] text-slate-400">
              {epistemicMap.piotroski.unobservableReason ||
                "Checklist Piotroski F-Score (0–9) membutuhkan laporan arus kas & neraca tahunan pada mode live Yahoo Finance."}
            </div>
          )}
        </div>
      </section>

      {/* Deep Yahoo Fundamental Row: Financial Trend Bar Chart + Analyst Consensus & Calendar */}
      {(hasAnnual || hasQuarterly || consensus || hasCalendar) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          {/* 1. Revenue vs Net Income 4-Period Bar Chart */}
          {(hasAnnual || hasQuarterly) && (
            <section
              aria-label="Grafik tren pendapatan dan laba bersih"
              className={`${
                consensus || hasCalendar ? "lg:col-span-7" : "lg:col-span-12"
              } rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden flex flex-col`}
            >
              <div className="px-3.5 py-2.5 border-b border-white/[0.06] bg-[#0E131C] flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <BarChart3 className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                  <h4 className="text-xs font-semibold text-slate-100">
                    Pendapatan &amp; Laba Bersih ({currency})
                  </h4>
                  <EpistemicBadge meta={epistemicMap.financialHistory} compact />
                </div>
                {hasAnnual && hasQuarterly && (
                  <div className="inline-flex bg-[#080A0F] p-0.5 rounded border border-white/[0.08] text-[10px]">
                    <button
                      type="button"
                      onClick={() => setFinPeriodMode("annual")}
                      className={`px-2 py-0.5 rounded transition ${
                        effectivePeriodMode === "annual"
                          ? "bg-[#161C29] text-[#2DD4BF] font-semibold"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Tahunan
                    </button>
                    <button
                      type="button"
                      onClick={() => setFinPeriodMode("quarterly")}
                      className={`px-2 py-0.5 rounded transition ${
                        effectivePeriodMode === "quarterly"
                          ? "bg-[#161C29] text-[#2DD4BF] font-semibold"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Kuartalan
                    </button>
                  </div>
                )}
              </div>

              <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                <div className="flex items-center gap-3 text-[10px] text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#1E7B85]" aria-hidden="true" />
                    <span>Pendapatan</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-[2px] bg-[#22C55E]" aria-hidden="true" />
                    <span>Laba Bersih</span>
                  </span>
                  <span className="ml-auto font-mono text-[10px] text-slate-500">
                    Margin Bersih (%)
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end pt-2">
                  {activeFinancials.map((item, idx) => {
                    const prevItem = idx > 0 ? activeFinancials[idx - 1] : null;
                    const revYoYPct =
                      effectivePeriodMode === "annual" && prevItem && prevItem.revenue > 0
                        ? ((item.revenue - prevItem.revenue) / Math.abs(prevItem.revenue)) * 100
                        : null;
                    const revHeightPct = Math.max(
                      12,
                      Math.round((Math.abs(item.revenue) / maxFinancialBarValue) * 100)
                    );
                    const netHeightPct = Math.max(
                      8,
                      Math.round((Math.abs(item.netIncome) / maxFinancialBarValue) * 100)
                    );
                    const isProfit = item.netIncome >= 0;

                    return (
                      <div
                        key={item.periodLabel}
                        className="rounded-lg bg-[#080A0F] border border-white/[0.06] p-2.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between text-[10px] font-mono">
                          <span className="font-semibold text-slate-200">{item.periodLabel}</span>
                          <span
                            className={`px-1 py-0.2 rounded text-[9.5px] font-semibold tnum ${
                              isProfit
                                ? "bg-[#22C55E]/15 text-[#22C55E]"
                                : "bg-[#EF4444]/15 text-[#F87171]"
                            }`}
                          >
                            {formatPersen(item.netMarginPct, 1)}
                          </span>
                        </div>
                        {revYoYPct !== null && (
                          <div className="flex items-center justify-between text-[9.5px] font-mono tnum">
                            <span className="text-slate-500">YoY Rev</span>
                            <span
                              className={
                                revYoYPct >= 0 ? "text-[#2DD4BF]" : "text-rose-400"
                              }
                            >
                              {formatPersen(revYoYPct, 1, true)}
                            </span>
                          </div>
                        )}

                        <div className="h-[92px] flex items-end justify-center gap-2 px-2 pt-1">
                          <div className="flex-1 h-full flex items-end">
                            <div
                              style={{ height: `${revHeightPct}%` }}
                              title={`Pendapatan ${item.periodLabel}: ${formatCompactMoney(
                                item.revenue,
                                currency
                              )}`}
                              className="w-full rounded-t-[3px] bg-gradient-to-t from-[#1E7B85] to-[#2DD4BF]/85 transition-all"
                            />
                          </div>
                          <div className="flex-1 h-full flex items-end">
                            <div
                              style={{ height: `${netHeightPct}%` }}
                              title={`Laba Bersih ${item.periodLabel}: ${formatCompactMoney(
                                item.netIncome,
                                currency
                              )}`}
                              className={`w-full rounded-t-[3px] transition-all ${
                                isProfit
                                  ? "bg-gradient-to-t from-[#15803D] to-[#22C55E]"
                                  : "bg-gradient-to-t from-[#991B1B] to-[#EF4444]"
                              }`}
                            />
                          </div>
                        </div>

                        <div className="space-y-0.5 text-[10px] font-mono tnum border-t border-white/[0.06] pt-1.5">
                          <div className="flex items-center justify-between text-slate-400">
                            <span>Rev</span>
                            <span className="text-slate-200 font-medium">
                              {formatCompactMoney(item.revenue, currency)}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-400">
                            <span>Laba</span>
                            <span
                              className={`font-semibold ${
                                isProfit ? "text-[#22C55E]" : "text-[#F87171]"
                              }`}
                            >
                              {formatCompactMoney(item.netIncome, currency)}
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* 2. Analyst Consensus + Target Price Range + Calendar Events */}
          {(consensus || hasCalendar) && (
            <div
              className={`${
                hasAnnual || hasQuarterly ? "lg:col-span-5" : "lg:col-span-12"
              } flex flex-col gap-3`}
            >
              {consensus && (
                <section
                  aria-label="Konsensus analis dan rentang target harga"
                  className="rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden flex-1"
                >
                  <div className="px-3.5 py-2.5 border-b border-white/[0.06] bg-[#0E131C] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Target className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                      <h4 className="text-xs font-semibold text-slate-100">
                        Konsensus Analis
                      </h4>
                      <EpistemicBadge meta={epistemicMap.analystConsensus} compact />
                    </div>
                    {consensus.recommendationKey && (
                      <span
                        className={`px-2 py-0.5 rounded border font-mono text-[10px] font-semibold ${
                          localizeRecommendation(consensus.recommendationKey).className
                        }`}
                      >
                        {localizeRecommendation(consensus.recommendationKey).label}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 space-y-3 text-xs">
                    {targetBarMetrics && (
                      <div className="space-y-2">
                        <div className="flex items-baseline justify-between gap-2 font-mono tnum">
                          <div>
                            <span className="text-[10px] text-slate-400 block font-sans">
                              Target Rata-rata{" "}
                              {consensus.analystCount
                                ? `(${consensus.analystCount} analis)`
                                : ""}
                            </span>
                            <span className="text-sm font-bold text-white">
                              {formatRupiah(targetBarMetrics.mean)}
                            </span>
                          </div>
                          {targetBarMetrics.upsidePct !== null && (
                            <span
                              className={`text-xs font-bold ${
                                targetBarMetrics.upsidePct >= 0
                                  ? "text-[#22C55E]"
                                  : "text-[#F87171]"
                              }`}
                            >
                              {formatPersen(targetBarMetrics.upsidePct, 1, true)} vs harga
                            </span>
                          )}
                        </div>

                        {/* Horizontal Target Range Bar (Low - Mean - High) */}
                        <div className="pt-2 pb-1">
                          <div className="relative h-2 rounded-full bg-white/[0.07]">
                            <div
                              style={{
                                left: `${targetBarMetrics.lowPct}%`,
                                width: `${Math.max(
                                  4,
                                  targetBarMetrics.highPct - targetBarMetrics.lowPct
                                )}%`,
                              }}
                              className="absolute top-0 bottom-0 rounded-full bg-gradient-to-r from-[#1E7B85]/70 via-[#2DD4BF]/80 to-[#22C55E]/80"
                            />
                            {/* Mean marker */}
                            <span
                              style={{ left: `${targetBarMetrics.meanPct}%` }}
                              title={`Target Mean: ${formatRupiah(targetBarMetrics.mean)}`}
                              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-[#2DD4BF] border border-[#080A0F]"
                            />
                            {/* Active Price marker */}
                            {targetBarMetrics.pricePct !== null && (
                              <span
                                style={{ left: `${targetBarMetrics.pricePct}%` }}
                                title={`Harga Aktif: ${formatRupiah(activePrice)}`}
                                className="absolute -top-1.5 -bottom-1.5 -translate-x-1/2 w-1 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
                              />
                            )}
                          </div>
                          <div className="flex items-center justify-between text-[10px] font-mono tnum text-slate-400 mt-1.5">
                            <span>Low {formatRupiah(targetBarMetrics.low)}</span>
                            <span>High {formatRupiah(targetBarMetrics.high)}</span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Stacked Analyst Distribution Bar */}
                    {consensusTotalVotes > 0 && (
                      <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                        <div className="flex items-center justify-between text-[10px] text-slate-400">
                          <span className="inline-flex items-center gap-1">
                            <Users className="w-3 h-3 text-slate-500" aria-hidden="true" />
                            <span>Distribusi Rekomendasi</span>
                          </span>
                          <span className="font-mono tnum">{consensusTotalVotes} riset</span>
                        </div>
                        <div className="h-2 w-full rounded-full overflow-hidden flex bg-white/[0.06]">
                          {consensus.strongBuy + consensus.buy > 0 && (
                            <div
                              style={{
                                width: `${
                                  ((consensus.strongBuy + consensus.buy) / consensusTotalVotes) *
                                  100
                                }%`,
                              }}
                              className="bg-[#22C55E] h-full"
                              title={`Buy: ${consensus.strongBuy + consensus.buy}`}
                            />
                          )}
                          {consensus.hold > 0 && (
                            <div
                              style={{
                                width: `${(consensus.hold / consensusTotalVotes) * 100}%`,
                              }}
                              className="bg-[#F59E0B] h-full"
                              title={`Hold: ${consensus.hold}`}
                            />
                          )}
                          {consensus.sell + consensus.strongSell > 0 && (
                            <div
                              style={{
                                width: `${
                                  ((consensus.sell + consensus.strongSell) / consensusTotalVotes) *
                                  100
                                }%`,
                              }}
                              className="bg-[#EF4444] h-full"
                              title={`Sell: ${consensus.sell + consensus.strongSell}`}
                            />
                          )}
                        </div>
                        <div className="flex items-center justify-between text-[10px] font-mono tnum">
                          <span className="text-[#22C55E]">
                            Buy {consensus.strongBuy + consensus.buy}
                          </span>
                          <span className="text-amber-300">Hold {consensus.hold}</span>
                          <span className="text-[#F87171]">
                            Sell {consensus.sell + consensus.strongSell}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {hasCalendar && calendar && (
                <section
                  aria-label="Jadwal korporasi dan dividen"
                  className="rounded-xl bg-[#0B0E15] border border-[#1E2736] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-1.5 text-xs font-semibold text-slate-100">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                      <span>Agenda Korporasi (Yahoo)</span>
                    </span>
                    <EpistemicBadge meta={epistemicMap.calendarEvents} compact />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {calendar.nextEarningsDate && (
                      <div className="p-2 rounded bg-[#080A0F] border border-white/[0.06]">
                        <span className="text-[10px] text-slate-400 block">Estimasi Rilis Laba</span>
                        <span className="font-mono font-semibold text-slate-100">
                          {formatCalendarDateId(calendar.nextEarningsDate)}
                        </span>
                      </div>
                    )}
                    {calendar.exDividendDate && (
                      <div className="p-2 rounded bg-[#080A0F] border border-white/[0.06]">
                        <span className="text-[10px] text-slate-400 block">Ex-Date Dividen</span>
                        <span className="font-mono font-semibold text-[#2DD4BF]">
                          {formatCalendarDateId(calendar.exDividendDate)}
                        </span>
                      </div>
                    )}
                    {calendar.dividendDate && (
                      <div className="p-2 rounded bg-[#080A0F] border border-white/[0.06]">
                        <span className="text-[10px] text-slate-400 block">Pembayaran Dividen</span>
                        <span className="font-mono font-semibold text-slate-100">
                          {formatCalendarDateId(calendar.dividendDate)}
                        </span>
                      </div>
                    )}
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      )}

      {/* Ringkasan Transparan Cakupan Data Fundamental Tidak Terobservasi */}
      {unobservableSections.length > 0 && (
        <section
          aria-label="Cakupan data fundamental tidak terobservasi"
          className="rounded-xl bg-[#0B0E15] border border-dashed border-[#253145] p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
              <AlertCircle className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>Cakupan Data Fundamental Tidak Terobservasi</span>
            </div>
            <span className="px-1.5 py-0.5 rounded border border-dashed border-white/[0.15] font-mono text-[9.5px] text-slate-400">
              {unobservableSections.length} bagian tidak tersedia
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {unobservableSections.map((item) => (
              <div
                key={item.label}
                className="px-2.5 py-1.5 rounded-lg bg-[#080A0F] border border-white/[0.05] text-[11px] flex items-start justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-medium text-slate-300 block">{item.label}</span>
                  <span className="text-[10px] text-slate-500 leading-snug block">
                    {item.reason}
                  </span>
                </div>
                <span className="px-1 py-0 rounded border border-dashed border-white/[0.14] font-mono text-[9px] text-slate-400 shrink-0 mt-0.5">
                  Tidak Terobservasi
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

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

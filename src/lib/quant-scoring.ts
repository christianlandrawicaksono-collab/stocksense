import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import { createEpistemicMeta, type EpistemicMeta } from "@/lib/epistemic";
import type { HealthTone } from "@/lib/stock-health";
import { snapToIdxTick } from "@/lib/trading-tools";

export type { EpistemicMeta };

/** Indonesia 10Y SUN risk-free proxy (%) and institutional equity risk premium (%) */
export const INDONESIA_RISK_FREE_RATE_PCT = 6.75;
export const INDONESIA_EQUITY_RISK_PREMIUM_PCT = 5.25;
export const INDONESIA_COST_OF_EQUITY_PCT =
  INDONESIA_RISK_FREE_RATE_PCT + INDONESIA_EQUITY_RISK_PREMIUM_PCT; // 12.0%

export interface QuantScoreInput {
  ticker: string;
  sector?: string;
  currentPrice: number;
  peRatio?: number;
  pbvRatio?: number;
  eps?: number;
  bvps?: number;
  roe?: number;
  der?: number;
  dividendYield?: number;
  payoutRatio?: number;
  historicalPeMean?: number;
  historicalPbvMean?: number;
  isLive?: boolean;
  riskFreeRatePct?: number;
}

export interface GrahamValuationResult {
  grahamPrice: number;
  rawGrahamPrice: number;
  marginOfSafetyPct: number;
  upsidePct: number;
  statusLabel: string;
  tone: HealthTone;
}

export interface JustifiedPbvResult {
  justifiedPbv: number;
  actualPbv: number;
  assumedGrowthPct: number;
  costOfEquityPct: number;
  discountPct: number;
  statusLabel: string;
  tone: HealthTone;
}

export interface EarningsYieldSpreadResult {
  earningsYieldPct: number;
  riskFreeRatePct: number;
  spreadPct: number;
  statusLabel: string;
  tone: HealthTone;
}

export type QuantFactorId =
  | "valuation"
  | "profitability"
  | "pbv_efficiency"
  | "leverage"
  | "income";

export interface QuantFactorBreakdown {
  id: QuantFactorId;
  label: string;
  score: number;
  maxScore: number;
  available: boolean;
  metricValueLabel: string;
  verdictLabel: string;
  tone: HealthTone;
  rationale: string;
  epistemic?: EpistemicMeta;
}

export type QuantGrade = "A+" | "A" | "B+" | "B" | "C" | "D" | "N/A";

export interface QuantScorecardResult {
  ticker: string;
  isFinancialSector: boolean;
  compositeScore: number | null;
  grade: QuantGrade;
  archetypeLabel: string;
  summaryText: string;
  tone: HealthTone;
  coverageCount: number;
  totalFactors: number;
  graham: GrahamValuationResult | null;
  justifiedPbv: JustifiedPbvResult | null;
  earningsYieldSpread: EarningsYieldSpreadResult | null;
  factors: QuantFactorBreakdown[];
  epistemic: EpistemicMeta;
  anchorsEpistemic: {
    graham: EpistemicMeta;
    justifiedPbv: EpistemicMeta;
    earningsYieldSpread: EpistemicMeta;
  };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function isPositiveFinite(val: number | undefined | null): val is number {
  return typeof val === "number" && Number.isFinite(val) && val > 0;
}

function isNonNegativeFinite(val: number | undefined | null): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= 0;
}

export function isFinancialIdxSector(sector?: string): boolean {
  if (!sector) return false;
  const s = sector.toLowerCase();
  return s.includes("financial") || s.includes("keuangan") || s.includes("bank");
}

/**
 * Benjamin Graham Intrinsic Value: sqrt(22.5 * EPS * BVPS), snapped to official IDX price tick.
 */
export function computeGrahamValuation(params: {
  currentPrice: number;
  eps?: number;
  bvps?: number;
}): GrahamValuationResult | null {
  const { currentPrice, eps, bvps } = params;
  if (!isPositiveFinite(currentPrice) || !isPositiveFinite(eps) || !isPositiveFinite(bvps)) {
    return null;
  }

  const rawGrahamPrice = Math.sqrt(22.5 * eps * bvps);
  if (!Number.isFinite(rawGrahamPrice) || rawGrahamPrice <= 0) return null;

  const grahamPrice = snapToIdxTick(rawGrahamPrice, "nearest");
  const marginOfSafetyPct = ((grahamPrice - currentPrice) / grahamPrice) * 100;
  const upsidePct = ((grahamPrice - currentPrice) / currentPrice) * 100;

  let statusLabel = "Mendekati Nilai Wajar";
  let tone: HealthTone = "teal";
  if (marginOfSafetyPct >= 20) {
    statusLabel = "Margin of Safety Kuat";
    tone = "emerald";
  } else if (marginOfSafetyPct >= 5) {
    statusLabel = "Diskon Moderat";
    tone = "teal";
  } else if (marginOfSafetyPct <= -25) {
    statusLabel = "Premi Signifikan";
    tone = "coral";
  } else if (marginOfSafetyPct < -8) {
    statusLabel = "Di Atas Graham";
    tone = "amber";
  }

  return {
    grahamPrice,
    rawGrahamPrice,
    marginOfSafetyPct,
    upsidePct,
    statusLabel,
    tone,
  };
}

/**
 * Gordon Growth Justified PBV = (ROE - g) / (Ke - g).
 * Compares ROE-supported book multiple against actual market PBV.
 */
export function computeJustifiedPbv(params: {
  roe?: number;
  pbvRatio?: number;
  payoutRatio?: number;
  isFinancial?: boolean;
  riskFreeRatePct?: number;
}): JustifiedPbvResult | null {
  const {
    roe,
    pbvRatio,
    payoutRatio,
    isFinancial = false,
    riskFreeRatePct = INDONESIA_RISK_FREE_RATE_PCT,
  } = params;
  if (!isPositiveFinite(roe) || !isPositiveFinite(pbvRatio)) {
    return null;
  }

  const retention =
    typeof payoutRatio === "number" && Number.isFinite(payoutRatio)
      ? clamp((100 - payoutRatio) / 100, 0.1, 0.9)
      : 0.45;

  const safeRf = Number.isFinite(riskFreeRatePct)
    ? clamp(riskFreeRatePct, 3.0, 12.0)
    : INDONESIA_RISK_FREE_RATE_PCT;
  const costOfEquityPct = Number((safeRf + INDONESIA_EQUITY_RISK_PREMIUM_PCT).toFixed(2));

  // Dampen sustainable long-term growth below Ke so multiple remains realistic for IDX
  const maxTerminalGrowth = Math.min(isFinancial ? 6.5 : 5.5, costOfEquityPct - 2.5);
  const assumedGrowthPct = clamp(roe * retention * 0.45, 2.0, Math.max(2.0, maxTerminalGrowth));

  const rawJustified = (roe - assumedGrowthPct) / Math.max(2.0, costOfEquityPct - assumedGrowthPct);
  const justifiedPbv = Math.max(0.4, Number(rawJustified.toFixed(2)));
  const discountPct = ((justifiedPbv - pbvRatio) / justifiedPbv) * 100;

  let statusLabel = "Selaras ROE";
  let tone: HealthTone = "teal";
  if (discountPct >= 20) {
    statusLabel = "Undervalued vs ROE";
    tone = "emerald";
  } else if (discountPct >= 5) {
    statusLabel = "Sedikit Diskon";
    tone = "teal";
  } else if (discountPct <= -25) {
    statusLabel = "Premi Tinggi vs ROE";
    tone = "coral";
  } else if (discountPct < -8) {
    statusLabel = "Sedikit Premi";
    tone = "amber";
  }

  return {
    justifiedPbv,
    actualPbv: pbvRatio,
    assumedGrowthPct: Number(assumedGrowthPct.toFixed(2)),
    costOfEquityPct,
    discountPct,
    statusLabel,
    tone,
  };
}

/**
 * Equity Earnings Yield (1 / PE) minus Indonesia 10Y SUN risk-free proxy.
 */
export function computeEarningsYieldSpread(params: {
  peRatio?: number;
  riskFreeRatePct?: number;
}): EarningsYieldSpreadResult | null {
  const { peRatio, riskFreeRatePct = INDONESIA_RISK_FREE_RATE_PCT } = params;
  if (!isPositiveFinite(peRatio)) return null;

  const earningsYieldPct = 100 / peRatio;
  const spreadPct = earningsYieldPct - riskFreeRatePct;

  let statusLabel = "Kompensasi Wajar";
  let tone: HealthTone = "teal";
  if (spreadPct >= 3.5) {
    statusLabel = "Spread Sangat Menarik";
    tone = "emerald";
  } else if (spreadPct >= 0.5) {
    statusLabel = "Di Atas Obligasi 10Y";
    tone = "teal";
  } else if (spreadPct < -2.0) {
    statusLabel = "Yield Tipis vs SUN";
    tone = "coral";
  } else {
    statusLabel = "Mendekati SUN 10Y";
    tone = "amber";
  }

  return {
    earningsYieldPct,
    riskFreeRatePct,
    spreadPct,
    statusLabel,
    tone,
  };
}

function resolveGrade(score: number | null): { grade: QuantGrade; tone: HealthTone } {
  if (score === null) return { grade: "N/A", tone: "muted" };
  if (score >= 85) return { grade: "A+", tone: "emerald" };
  if (score >= 75) return { grade: "A", tone: "emerald" };
  if (score >= 65) return { grade: "B+", tone: "teal" };
  if (score >= 55) return { grade: "B", tone: "teal" };
  if (score >= 42) return { grade: "C", tone: "amber" };
  return { grade: "D", tone: "coral" };
}

/**
 * Evaluates a transparent 5-factor institutional quantitative scorecard strictly from
 * real available metrics (never fabricates missing cash-flow or balance-sheet items).
 */
export function evaluateQuantScorecard(input: QuantScoreInput): QuantScorecardResult {
  const isFinancial = isFinancialIdxSector(input.sector);
  const riskFreeRatePct = input.riskFreeRatePct ?? INDONESIA_RISK_FREE_RATE_PCT;

  // Derive EPS / BVPS only when actual price & ratio exist
  const effectiveEps = isPositiveFinite(input.eps)
    ? input.eps
    : isPositiveFinite(input.currentPrice) && isPositiveFinite(input.peRatio)
    ? input.currentPrice / input.peRatio
    : undefined;

  const effectiveBvps = isPositiveFinite(input.bvps)
    ? input.bvps
    : isPositiveFinite(input.currentPrice) && isPositiveFinite(input.pbvRatio)
    ? input.currentPrice / input.pbvRatio
    : undefined;

  const graham = computeGrahamValuation({
    currentPrice: input.currentPrice,
    eps: effectiveEps,
    bvps: effectiveBvps,
  });

  const justifiedPbv = computeJustifiedPbv({
    roe: input.roe,
    pbvRatio: input.pbvRatio,
    payoutRatio: input.payoutRatio,
    isFinancial,
    riskFreeRatePct,
  });

  const earningsYieldSpread = computeEarningsYieldSpread({
    peRatio: input.peRatio,
    riskFreeRatePct,
  });

  const factors: QuantFactorBreakdown[] = [];

  // 1. VALUATION FACTOR (max 25)
  if (isPositiveFinite(input.peRatio)) {
    let valScore = 13;
    let rationale = "";

    if (isPositiveFinite(input.historicalPeMean)) {
      const peDiscountPct = ((input.historicalPeMean - input.peRatio) / input.historicalPeMean) * 100;
      const peComponent = clamp(12.5 + peDiscountPct * 0.35, 3, 25);
      if (graham) {
        const mosComponent = clamp(12.5 + graham.marginOfSafetyPct * 0.3, 3, 25);
        valScore = Math.round(peComponent * 0.6 + mosComponent * 0.4);
        rationale = `P/E ${formatMultiple(input.peRatio, 1)} vs rata-rata ${formatMultiple(
          input.historicalPeMean,
          1
        )}; Graham MoS ${formatPersen(graham.marginOfSafetyPct, 1, true)}.`;
      } else {
        valScore = Math.round(peComponent);
        rationale = `P/E ${formatMultiple(input.peRatio, 1)} dibanding rata-rata historis ${formatMultiple(
          input.historicalPeMean,
          1
        )}.`;
      }
    } else if (earningsYieldSpread) {
      valScore = Math.round(clamp(12.5 + earningsYieldSpread.spreadPct * 1.9, 3, 25));
      rationale = `Earnings yield ${formatPersen(
        earningsYieldSpread.earningsYieldPct,
        1
      )} (${formatPersen(earningsYieldSpread.spreadPct, 1, true)} vs SUN 10Y).`;
    }

    valScore = clamp(valScore, 0, 25);
    factors.push({
      id: "valuation",
      label: "Valuasi & Margin of Safety",
      score: valScore,
      maxScore: 25,
      available: true,
      metricValueLabel: graham
        ? `MoS ${formatPersen(graham.marginOfSafetyPct, 1, true)}`
        : `P/E ${formatMultiple(input.peRatio, 1)}`,
      verdictLabel: valScore >= 19 ? "Atraktif" : valScore >= 13 ? "Wajar" : "Premi",
      tone: valScore >= 19 ? "emerald" : valScore >= 13 ? "teal" : valScore >= 9 ? "amber" : "coral",
      rationale,
    });
  } else {
    factors.push({
      id: "valuation",
      label: "Valuasi & Margin of Safety",
      score: 0,
      maxScore: 25,
      available: false,
      metricValueLabel: "—",
      verdictLabel: "Data P/E negatif/kosong",
      tone: "muted",
      rationale: "Rasio P/E positif belum tersedia untuk menghitung margin of safety.",
    });
  }

  // 2. PROFITABILITY / QUALITY FACTOR (max 25)
  if (typeof input.roe === "number" && Number.isFinite(input.roe)) {
    let profScore: number;
    if (input.roe <= 0) {
      profScore = 3;
    } else if (isFinancial) {
      profScore = Math.round(clamp((input.roe / 22) * 25, 4, 25));
    } else {
      profScore = Math.round(clamp((input.roe / 20) * 25, 4, 25));
    }
    factors.push({
      id: "profitability",
      label: "Kualitas Profitabilitas (ROE)",
      score: profScore,
      maxScore: 25,
      available: true,
      metricValueLabel: formatPersen(input.roe, 1),
      verdictLabel:
        profScore >= 20 ? "Elit" : profScore >= 14 ? "Solid" : profScore >= 9 ? "Moderat" : "Lemah",
      tone:
        profScore >= 20
          ? "emerald"
          : profScore >= 14
          ? "teal"
          : profScore >= 9
          ? "amber"
          : "coral",
      rationale: isFinancial
        ? `ROE perbankan ${formatPersen(input.roe, 1)} (acuan kuat BEI >= 16%).`
        : `Pengembalian ekuitas ${formatPersen(input.roe, 1)} terhadap modal pemegang saham.`,
    });
  } else {
    factors.push({
      id: "profitability",
      label: "Kualitas Profitabilitas (ROE)",
      score: 0,
      maxScore: 25,
      available: false,
      metricValueLabel: "—",
      verdictLabel: "ROE tidak tersedia",
      tone: "muted",
      rationale: "Data ROE TTM tidak dilaporkan oleh sumber kutipan saat ini.",
    });
  }

  // 3. JUSTIFIED PBV EFFICIENCY (max 15)
  if (justifiedPbv) {
    const pbvScore = Math.round(clamp(8.5 + justifiedPbv.discountPct * 0.16, 2, 15));
    factors.push({
      id: "pbv_efficiency",
      label: "Efisiensi PBV vs ROE",
      score: pbvScore,
      maxScore: 15,
      available: true,
      metricValueLabel: `${formatMultiple(justifiedPbv.actualPbv, 2)} / ${formatMultiple(
        justifiedPbv.justifiedPbv,
        2
      )}`,
      verdictLabel: justifiedPbv.statusLabel,
      tone: justifiedPbv.tone,
      rationale: `PBV pasar ${formatMultiple(
        justifiedPbv.actualPbv,
        2
      )} vs Justified PBV ${formatMultiple(justifiedPbv.justifiedPbv, 2)} (Ke ${formatPersen(
        justifiedPbv.costOfEquityPct,
        1
      )}, g ${formatPersen(justifiedPbv.assumedGrowthPct, 1)}).`,
    });
  } else {
    factors.push({
      id: "pbv_efficiency",
      label: "Efisiensi PBV vs ROE",
      score: 0,
      maxScore: 15,
      available: false,
      metricValueLabel: "—",
      verdictLabel: "Butuh ROE & PBV",
      tone: "muted",
      rationale: "Model Gordon Growth membutuhkan ROE positif dan rasio PBV aktif.",
    });
  }

  // 4. BALANCE SHEET / LEVERAGE DISCIPLINE (max 20, sector-aware!)
  if (isNonNegativeFinite(input.der)) {
    let levScore: number;
    let verdict: string;
    let rationale: string;

    if (isFinancial) {
      if (input.der <= 5.5) {
        levScore = 18;
        verdict = "Permodalan Kuat";
      } else if (input.der <= 7.0) {
        levScore = 15;
        verdict = "Wajar Perbankan";
      } else if (input.der <= 9.0) {
        levScore = 10;
        verdict = "Leverage Menengah";
      } else {
        levScore = 5;
        verdict = "Leverage Tinggi";
      }
      rationale = `DER sektor keuangan ${formatMultiple(
        input.der,
        2
      )} (struktur dana pihak ketiga/liabilitas bank normal di 4–7x).`;
    } else {
      if (input.der <= 0.5) {
        levScore = 20;
        verdict = "Neraca Konservatif";
      } else if (input.der <= 1.0) {
        levScore = 16;
        verdict = "Utang Terkendali";
      } else if (input.der <= 1.6) {
        levScore = 11;
        verdict = "Leverage Moderat";
      } else {
        levScore = 5;
        verdict = "Utang Tinggi";
      }
      rationale = `Rasio utang terhadap ekuitas ${formatMultiple(
        input.der,
        2
      )} (ideal non-bank <= 1,0x).`;
    }

    factors.push({
      id: "leverage",
      label: "Ketahanan Neraca (DER)",
      score: levScore,
      maxScore: 20,
      available: true,
      metricValueLabel: formatMultiple(input.der, 2),
      verdictLabel: verdict,
      tone:
        levScore >= 17 ? "emerald" : levScore >= 13 ? "teal" : levScore >= 9 ? "amber" : "coral",
      rationale,
    });
  } else {
    factors.push({
      id: "leverage",
      label: "Ketahanan Neraca (DER)",
      score: 0,
      maxScore: 20,
      available: false,
      metricValueLabel: "—",
      verdictLabel: "DER tidak tersedia",
      tone: "muted",
      rationale: "Rasio utang/ekuitas belum tersedia pada ringkasan profil emiten.",
    });
  }

  // 5. DIVIDEND INCOME & SUSTAINABILITY (max 15)
  if (isNonNegativeFinite(input.dividendYield)) {
    let incScore: number;
    let verdict: string;
    const dy = input.dividendYield;
    const payout = input.payoutRatio;

    if (dy >= 6.0) {
      incScore = 14;
      verdict = "Yield Tinggi";
    } else if (dy >= 3.5) {
      incScore = 12;
      verdict = "Yield Solid";
    } else if (dy >= 1.5) {
      incScore = 9;
      verdict = "Yield Moderat";
    } else if (dy > 0) {
      incScore = 6;
      verdict = "Yield Tipis";
    } else {
      incScore = 3;
      verdict = "Tanpa Dividen";
    }

    let payoutNote = "";
    if (typeof payout === "number" && Number.isFinite(payout)) {
      if (payout > 95) {
        incScore = Math.max(4, incScore - 4);
        verdict = "Payout Terlalu Tinggi";
        payoutNote = ` Payout ${formatPersen(payout, 0)} perlu dicermati keberlanjutannya.`;
      } else if (payout >= 30 && payout <= 80 && dy >= 2.5) {
        incScore = Math.min(15, incScore + 1);
        payoutNote = ` Ditopang payout ratio sehat ${formatPersen(payout, 0)}.`;
      } else {
        payoutNote = ` Payout ratio tercatat ${formatPersen(payout, 0)}.`;
      }
    }

    factors.push({
      id: "income",
      label: "Dividen & Keberlanjutan",
      score: incScore,
      maxScore: 15,
      available: true,
      metricValueLabel: formatPersen(dy, 2),
      verdictLabel: verdict,
      tone:
        incScore >= 12 ? "emerald" : incScore >= 9 ? "teal" : incScore >= 6 ? "amber" : "coral",
      rationale: `Imbal hasil dividen ${formatPersen(dy, 2)}.${payoutNote}`,
    });
  } else {
    factors.push({
      id: "income",
      label: "Dividen & Keberlanjutan",
      score: 0,
      maxScore: 15,
      available: false,
      metricValueLabel: "—",
      verdictLabel: "Data dividen kosong",
      tone: "muted",
      rationale: "Imbal hasil dividen tahunan belum tersedia.",
    });
  }

  const availableFactors = factors.filter((f) => f.available);
  const coverageCount = availableFactors.length;
  const totalFactors = factors.length;
  const availableMax = availableFactors.reduce((sum, f) => sum + f.maxScore, 0);
  const earnedScore = availableFactors.reduce((sum, f) => sum + f.score, 0);

  const compositeScore =
    coverageCount >= 2 && availableMax > 0
      ? Math.round((earnedScore / availableMax) * 100)
      : null;

  const { grade, tone } = resolveGrade(compositeScore);

  // Archetype classification
  const valFactor = factors.find((f) => f.id === "valuation");
  const profFactor = factors.find((f) => f.id === "profitability");
  const incFactor = factors.find((f) => f.id === "income");

  let archetypeLabel = "Data Parsial";
  if (compositeScore !== null) {
    const strongValue = Boolean(valFactor?.available && valFactor.score >= 18);
    const strongProfit = Boolean(profFactor?.available && profFactor.score >= 19);
    const strongIncome = Boolean(incFactor?.available && incFactor.score >= 12);

    if (strongValue && strongIncome) {
      archetypeLabel = "Deep Value & Yield";
    } else if (strongProfit && !strongValue) {
      archetypeLabel = "Quality Compounder";
    } else if (strongProfit && strongValue) {
      archetypeLabel = "Quality at Fair Value";
    } else if (compositeScore >= 60) {
      archetypeLabel = "Balanced Core IDX";
    } else if (compositeScore >= 45) {
      archetypeLabel = "Selective / Siklikal";
    } else {
      archetypeLabel = "Defensif / Perlu Kehati-hatian";
    }
  }

  const summaryParts: string[] = [];
  if (graham) {
    summaryParts.push(
      `Nilai Graham ${formatRupiah(graham.grahamPrice)} (${formatPersen(
        graham.marginOfSafetyPct,
        1,
        true
      )} MoS)`
    );
  }
  if (justifiedPbv) {
    summaryParts.push(`Justified PBV ${formatMultiple(justifiedPbv.justifiedPbv, 2)}`);
  }
  if (earningsYieldSpread) {
    summaryParts.push(
      `Earnings Yield ${formatPersen(earningsYieldSpread.earningsYieldPct, 1)} vs SUN ${formatPersen(
        earningsYieldSpread.riskFreeRatePct,
        2
      )}`
    );
  }

  const summaryText =
    summaryParts.length > 0
      ? `${summaryParts.join(" · ")}.`
      : "Tambahkan data fundamental lengkap untuk evaluasi kuantitatif multi-faktor.";

  const nowIso = new Date().toISOString();
  const baseTier = input.isLive ? "verified_live" : "model_estimate";
  const baseSource = input.isLive ? "Yahoo Finance" : "Acuan Riset StocksSense";

  const enrichedFactors: QuantFactorBreakdown[] = factors.map((f) => ({
    ...f,
    epistemic: f.available
      ? createEpistemicMeta({
          tier: input.isLive ? "model_estimate" : "model_estimate",
          asOf: nowIso,
          sourceLabel: input.isLive ? "Kalkulasi Kuantitatif (Input Live)" : "Kalkulasi Kuantitatif (Acuan)",
          methodNote: f.rationale,
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: nowIso,
          sourceLabel: baseSource,
          unobservableReason: f.rationale,
        }),
  }));

  const anchorsEpistemic = {
    graham: graham
      ? createEpistemicMeta({
          tier: "model_estimate",
          asOf: nowIso,
          sourceLabel: input.isLive ? "Model Graham (Input Live)" : "Model Graham (Acuan)",
          methodNote: "√(22,5 × EPS × BVPS) dibulatkan ke fraksi tick BEI.",
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: nowIso,
          sourceLabel: baseSource,
          unobservableReason: "Nilai Graham tidak terobservasi karena EPS atau BVPS bernilai ≤ 0 / kosong.",
        }),
    justifiedPbv: justifiedPbv
      ? createEpistemicMeta({
          tier: "model_estimate",
          asOf: nowIso,
          sourceLabel: input.isLive ? "Gordon ROE Model (Input Live)" : "Gordon ROE Model (Acuan)",
          methodNote: `Perbandingan PBV pasar terhadap Justified PBV pada Ke ${formatPersen(
            justifiedPbv.costOfEquityPct,
            2
          )}.`,
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: nowIso,
          sourceLabel: baseSource,
          unobservableReason: "Justified PBV tidak terobservasi karena ROE ≤ 0 atau rasio PBV kosong.",
        }),
    earningsYieldSpread: earningsYieldSpread
      ? createEpistemicMeta({
          tier: "model_estimate",
          asOf: nowIso,
          sourceLabel: input.isLive ? "Earnings Yield vs SUN 10Y (Live)" : "Earnings Yield vs SUN 10Y (Acuan)",
          methodNote: `Selisih 1/PE terhadap acuan obligasi negara ${formatPersen(
            earningsYieldSpread.riskFreeRatePct,
            2
          )}.`,
        })
      : createEpistemicMeta({
          tier: "not_observable",
          asOf: nowIso,
          sourceLabel: baseSource,
          unobservableReason: "Earnings Yield tidak terobservasi karena rasio P/E kosong atau negatif.",
        }),
  };

  const scorecardEpistemic = createEpistemicMeta({
    tier:
      coverageCount === 0
        ? "not_observable"
        : input.isLive && coverageCount === totalFactors
        ? baseTier
        : "model_estimate",
    asOf: nowIso,
    sourceLabel:
      input.isLive && coverageCount === totalFactors
        ? "Yahoo Finance + Quant Engine"
        : input.isLive
        ? "Yahoo Finance (Parsial) + Quant Engine"
        : "Acuan Riset StocksSense",
    methodNote: `Skor gabungan dihitung dari ${coverageCount}/${totalFactors} faktor fundamental terukur.`,
    unobservableReason:
      coverageCount === 0
        ? "Seluruh faktor kuantitatif belum terobservasi dari sumber kutipan saat ini."
        : undefined,
  });

  return {
    ticker: input.ticker,
    isFinancialSector: isFinancial,
    compositeScore,
    grade,
    archetypeLabel,
    summaryText,
    tone,
    coverageCount,
    totalFactors,
    graham,
    justifiedPbv,
    earningsYieldSpread,
    factors: enrichedFactors,
    epistemic: scorecardEpistemic,
    anchorsEpistemic,
  };
}

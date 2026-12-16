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

export type PiotroskiCriterionStatus = "pass" | "fail" | "not_observable";

export type PiotroskiCriterionId =
  | "F_ROA"
  | "F_CFO"
  | "F_DELTA_ROA"
  | "F_ACCRUAL"
  | "F_DELTA_LEVER"
  | "F_DELTA_LIQUID"
  | "F_EQ_OFFER"
  | "F_DELTA_MARGIN"
  | "F_DELTA_TURN";

export type PiotroskiCategory = "Profitabilitas" | "Leverage & Likuiditas" | "Efisiensi Operasi";

export interface PiotroskiCriterionResult {
  id: PiotroskiCriterionId;
  category: PiotroskiCategory;
  label: string;
  formulaHint: string;
  status: PiotroskiCriterionStatus;
  currentValueLabel: string;
  priorValueLabel: string;
  detailNote: string;
}

export interface PiotroskiPeriodStatement {
  fiscalYear?: number;
  totalRevenue?: number;
  grossProfit?: number;
  netIncome?: number;
  totalAssets?: number;
  currentAssets?: number;
  currentLiabilities?: number;
  longTermDebt?: number;
  totalDebt?: number;
  shares?: number;
  operatingCashFlow?: number;
  freeCashFlow?: number;
}

export interface PiotroskiInput {
  ticker: string;
  sector?: string;
  isLive?: boolean;
  ttmRoaPct?: number;
  ttmOperatingCashFlow?: number;
  ttmNetIncome?: number;
  current?: PiotroskiPeriodStatement;
  prior?: PiotroskiPeriodStatement;
}

export interface PiotroskiFScoreResult {
  ticker: string;
  isFinancialSector: boolean;
  score: number;
  maxScore: number;
  observableCount: number;
  normalizedScorePct: number | null;
  band: "Kuat" | "Moderat" | "Lemah" | "Parsial";
  summaryText: string;
  criteria: PiotroskiCriterionResult[];
  epistemic: EpistemicMeta;
}

function isFiniteNumber(val: number | undefined | null): val is number {
  return typeof val === "number" && Number.isFinite(val);
}

function formatRatioPct(val: number | undefined): string {
  return val !== undefined && Number.isFinite(val) ? formatPersen(val, 2, true) : "N/A";
}

function formatRatioMultiple(val: number | undefined, suffix = "x"): string {
  return val !== undefined && Number.isFinite(val) ? `${formatMultiple(val).replace("x", "")}${suffix}` : "N/A";
}

function formatStatementSign(val: number | undefined): string {
  if (val === undefined || !Number.isFinite(val)) return "N/A";
  const abs = Math.abs(val);
  const sign = val < 0 ? "-" : val > 0 ? "+" : "";
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2).replace(".", ",")} T`;
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(2).replace(".", ",")} M`;
  if (abs >= 1e6) return `${sign}${(abs / 1e6).toFixed(1).replace(".", ",")} Jt`;
  return `${sign}${abs.toLocaleString("id-ID")}`;
}

/**
 * Menghitung FCF Yield (%) dengan penyelarasan mata uang terhadap kapitalisasi pasar IDR.
 * Mengembalikan null bila mata uang non-IDR tidak memiliki kurs konversi yang valid.
 */
export function computeFcfYieldPct(params: {
  freeCashFlow?: number;
  financialCurrency?: string;
  usdIdrRate?: number;
  marketCapTrillionIdr?: number;
}): number | null {
  const { freeCashFlow, financialCurrency, usdIdrRate, marketCapTrillionIdr } = params;
  if (!isFiniteNumber(freeCashFlow) || !isPositiveFinite(marketCapTrillionIdr)) {
    return null;
  }

  const currency = (financialCurrency || "IDR").toUpperCase();
  let fcfIdr = freeCashFlow;
  if (currency !== "IDR") {
    if (currency === "USD" && isPositiveFinite(usdIdrRate)) {
      fcfIdr = freeCashFlow * usdIdrRate;
    } else {
      return null;
    }
  }

  const marketCapIdr = marketCapTrillionIdr * 1_000_000_000_000;
  const yieldPct = (fcfIdr / marketCapIdr) * 100;
  return Number.isFinite(yieldPct) ? Number(yieldPct.toFixed(2)) : null;
}

/**
 * Rasio konversi kas laba (CFO / Laba Bersih). Mengembalikan null bila laba <= 0 atau data kosong.
 */
export function computeAccrualRatio(
  operatingCashFlow?: number,
  netIncome?: number
): number | null {
  if (!isFiniteNumber(operatingCashFlow) || !isPositiveFinite(netIncome)) {
    return null;
  }
  const ratio = operatingCashFlow / netIncome;
  return Number.isFinite(ratio) ? Number(ratio.toFixed(2)) : null;
}

/**
 * Piotroski F-Score (0–9 kriteria) berbasis profitabilitas kas, kesehatan neraca, & efisiensi.
 * Menangani sektor Keuangan/Bank secara jujur (Current Ratio & Gross Margin ditandai N/A tanpa penalti palsu).
 */
export function computePiotroskiFScore(input: PiotroskiInput): PiotroskiFScoreResult {
  const nowIso = new Date().toISOString();
  const isFinancial = isFinancialIdxSector(input.sector);
  const curr = input.current;
  const prior = input.prior;

  const currAnnualRoa =
    isFiniteNumber(curr?.netIncome) && isPositiveFinite(curr?.totalAssets)
      ? (curr.netIncome / curr.totalAssets) * 100
      : undefined;
  const priorAnnualRoa =
    isFiniteNumber(prior?.netIncome) && isPositiveFinite(prior?.totalAssets)
      ? (prior.netIncome / prior.totalAssets) * 100
      : undefined;

  const roaNow = currAnnualRoa ?? (isFiniteNumber(input.ttmRoaPct) ? input.ttmRoaPct : undefined);
  const cfoNow = isFiniteNumber(curr?.operatingCashFlow)
    ? curr.operatingCashFlow
    : isFiniteNumber(input.ttmOperatingCashFlow)
    ? input.ttmOperatingCashFlow
    : undefined;
  const netIncomeNow = isFiniteNumber(curr?.netIncome)
    ? curr.netIncome
    : isFiniteNumber(input.ttmNetIncome)
    ? input.ttmNetIncome
    : undefined;

  // 1. F_ROA: Return on Assets positif
  const fRoa: PiotroskiCriterionResult =
    roaNow !== undefined
      ? {
          id: "F_ROA",
          category: "Profitabilitas",
          label: "ROA Positif",
          formulaHint: "Laba Bersih / Total Aset > 0",
          status: roaNow > 0 ? "pass" : "fail",
          currentValueLabel: formatRatioPct(roaNow),
          priorValueLabel: formatRatioPct(priorAnnualRoa),
          detailNote:
            roaNow > 0
              ? "Aset menghasilkan laba bersih positif."
              : "Return on Assets masih nol atau negatif.",
        }
      : {
          id: "F_ROA",
          category: "Profitabilitas",
          label: "ROA Positif",
          formulaHint: "Laba Bersih / Total Aset > 0",
          status: "not_observable",
          currentValueLabel: "N/A",
          priorValueLabel: formatRatioPct(priorAnnualRoa),
          detailNote: "ROA dan total aset belum terobservasi.",
        };

  // 2. F_CFO: Arus Kas Operasi positif
  const fCfo: PiotroskiCriterionResult =
    cfoNow !== undefined
      ? {
          id: "F_CFO",
          category: "Profitabilitas",
          label: "Arus Kas Operasi (CFO) Positif",
          formulaHint: "Operating Cash Flow > 0",
          status: cfoNow > 0 ? "pass" : "fail",
          currentValueLabel: formatStatementSign(cfoNow),
          priorValueLabel: formatStatementSign(prior?.operatingCashFlow),
          detailNote:
            cfoNow > 0
              ? "Operasional inti menghasilkan arus kas tunai positif."
              : "Operasional inti membukukan arus kas negatif.",
        }
      : {
          id: "F_CFO",
          category: "Profitabilitas",
          label: "Arus Kas Operasi (CFO) Positif",
          formulaHint: "Operating Cash Flow > 0",
          status: "not_observable",
          currentValueLabel: "N/A",
          priorValueLabel: formatStatementSign(prior?.operatingCashFlow),
          detailNote: "Operating Cash Flow belum terobservasi.",
        };

  // 3. F_DELTA_ROA: Perubahan ROA YoY membaik
  const fDeltaRoa: PiotroskiCriterionResult =
    currAnnualRoa !== undefined && priorAnnualRoa !== undefined
      ? {
          id: "F_DELTA_ROA",
          category: "Profitabilitas",
          label: "Peningkatan ROA (YoY)",
          formulaHint: "ROA Tahun Ini > ROA Tahun Lalu",
          status: currAnnualRoa > priorAnnualRoa ? "pass" : "fail",
          currentValueLabel: formatRatioPct(currAnnualRoa),
          priorValueLabel: formatRatioPct(priorAnnualRoa),
          detailNote:
            currAnnualRoa > priorAnnualRoa
              ? `ROA naik ${formatPersen(currAnnualRoa - priorAnnualRoa, 2, true)} dibanding tahun sebelumnya.`
              : `ROA turun atau stagnan (${formatPersen(currAnnualRoa - priorAnnualRoa, 2, true)}).`,
        }
      : {
          id: "F_DELTA_ROA",
          category: "Profitabilitas",
          label: "Peningkatan ROA (YoY)",
          formulaHint: "ROA Tahun Ini > ROA Tahun Lalu",
          status: "not_observable",
          currentValueLabel: formatRatioPct(currAnnualRoa),
          priorValueLabel: formatRatioPct(priorAnnualRoa),
          detailNote: "Butuh laporan tahunan 2 periode (laba & total aset).",
        };

  // 4. F_ACCRUAL: Kualitas laba (CFO > Laba Bersih)
  const fAccrual: PiotroskiCriterionResult =
    cfoNow !== undefined && netIncomeNow !== undefined
      ? {
          id: "F_ACCRUAL",
          category: "Profitabilitas",
          label: "Kualitas Laba Tunai (Accrual)",
          formulaHint: "CFO > Laba Bersih",
          status: cfoNow > netIncomeNow ? "pass" : "fail",
          currentValueLabel: formatStatementSign(cfoNow),
          priorValueLabel: formatStatementSign(netIncomeNow),
          detailNote:
            cfoNow > netIncomeNow
              ? isFinancial
                ? "Arus kas operasi melampaui laba akuntansi (catatan: kas bank dipengaruhi perubahan DPK/kredit)."
                : "Laba bersih didukung penuh oleh kas riil tanpa agresi akrual."
              : "Arus kas operasi lebih rendah dari laba bersih akuntansi.",
        }
      : {
          id: "F_ACCRUAL",
          category: "Profitabilitas",
          label: "Kualitas Laba Tunai (Accrual)",
          formulaHint: "CFO > Laba Bersih",
          status: "not_observable",
          currentValueLabel: formatStatementSign(cfoNow),
          priorValueLabel: formatStatementSign(netIncomeNow),
          detailNote: "Butuh nilai CFO dan laba bersih pada periode setara.",
        };

  // 5. F_DELTA_LEVER: Rasio Utang Jangka Panjang / Total Aset turun (atau 0 terjaga)
  const hasConsistentLtDebt =
    isNonNegativeFinite(curr?.longTermDebt) && isNonNegativeFinite(prior?.longTermDebt);
  const hasConsistentTotalDebt =
    isNonNegativeFinite(curr?.totalDebt) && isNonNegativeFinite(prior?.totalDebt);
  const currDebtVal = hasConsistentLtDebt
    ? curr?.longTermDebt
    : hasConsistentTotalDebt
    ? curr?.totalDebt
    : undefined;
  const priorDebtVal = hasConsistentLtDebt
    ? prior?.longTermDebt
    : hasConsistentTotalDebt
    ? prior?.totalDebt
    : undefined;

  const leverCurr =
    currDebtVal !== undefined && isPositiveFinite(curr?.totalAssets)
      ? currDebtVal / curr.totalAssets
      : undefined;
  const leverPrior =
    priorDebtVal !== undefined && isPositiveFinite(prior?.totalAssets)
      ? priorDebtVal / prior.totalAssets
      : undefined;

  const fDeltaLever: PiotroskiCriterionResult =
    leverCurr !== undefined && leverPrior !== undefined
      ? {
          id: "F_DELTA_LEVER",
          category: "Leverage & Likuiditas",
          label: "Penurunan Leverage (YoY)",
          formulaHint: "Utang JP/Aset ≤ Tahun Lalu",
          status:
            leverCurr < leverPrior || (leverCurr === 0 && leverPrior === 0) ? "pass" : "fail",
          currentValueLabel: formatRatioPct(leverCurr * 100),
          priorValueLabel: formatRatioPct(leverPrior * 100),
          detailNote:
            leverCurr === 0 && leverPrior === 0
              ? "Emiten menjaga struktur tanpa utang jangka panjang."
              : leverCurr < leverPrior
              ? "Rasio utang terhadap total aset menurun."
              : "Rasio utang terhadap total aset meningkat atau tetap.",
        }
      : {
          id: "F_DELTA_LEVER",
          category: "Leverage & Likuiditas",
          label: "Penurunan Leverage (YoY)",
          formulaHint: "Utang JP/Aset ≤ Tahun Lalu",
          status: "not_observable",
          currentValueLabel: formatRatioPct(leverCurr !== undefined ? leverCurr * 100 : undefined),
          priorValueLabel: formatRatioPct(leverPrior !== undefined ? leverPrior * 100 : undefined),
          detailNote: "Data utang & total aset 2 tahun belum tersedia.",
        };

  // 6. F_DELTA_LIQUID: Current Ratio meningkat YoY (khusus non-keuangan)
  const crCurr =
    !isFinancial && isPositiveFinite(curr?.currentAssets) && isPositiveFinite(curr?.currentLiabilities)
      ? curr.currentAssets / curr.currentLiabilities
      : undefined;
  const crPrior =
    !isFinancial &&
    isPositiveFinite(prior?.currentAssets) &&
    isPositiveFinite(prior?.currentLiabilities)
      ? prior.currentAssets / prior.currentLiabilities
      : undefined;

  const fDeltaLiquid: PiotroskiCriterionResult = isFinancial
    ? {
        id: "F_DELTA_LIQUID",
        category: "Leverage & Likuiditas",
        label: "Peningkatan Current Ratio",
        formulaHint: "Current Ratio_t > Current Ratio_t-1",
        status: "not_observable",
        currentValueLabel: "N/A",
        priorValueLabel: "N/A",
        detailNote: "Struktur neraca perbankan/keuangan tidak memakai Current Ratio.",
      }
    : crCurr !== undefined && crPrior !== undefined
    ? {
        id: "F_DELTA_LIQUID",
        category: "Leverage & Likuiditas",
        label: "Peningkatan Current Ratio",
        formulaHint: "Current Ratio_t > Current Ratio_t-1",
        status: crCurr > crPrior ? "pass" : "fail",
        currentValueLabel: formatRatioMultiple(crCurr),
        priorValueLabel: formatRatioMultiple(crPrior),
        detailNote:
          crCurr > crPrior
            ? "Penyangga likuiditas jangka pendek meningkat dibanding tahun lalu."
            : "Current Ratio melemah atau stagnan dibanding tahun lalu.",
      }
    : {
        id: "F_DELTA_LIQUID",
        category: "Leverage & Likuiditas",
        label: "Peningkatan Current Ratio",
        formulaHint: "Current Ratio_t > Current Ratio_t-1",
        status: "not_observable",
        currentValueLabel: formatRatioMultiple(crCurr),
        priorValueLabel: formatRatioMultiple(crPrior),
        detailNote: "Butuh data Aset Lancar & Liabilitas Lancar 2 tahun.",
      };

  // 7. F_EQ_OFFER: Tidak ada dilusi saham baru yang signifikan (<= +0.5%)
  const sharesCurr = isPositiveFinite(curr?.shares) ? curr.shares : undefined;
  const sharesPrior = isPositiveFinite(prior?.shares) ? prior.shares : undefined;
  const dilutionPct =
    sharesCurr !== undefined && sharesPrior !== undefined
      ? ((sharesCurr - sharesPrior) / sharesPrior) * 100
      : undefined;

  const fEqOffer: PiotroskiCriterionResult =
    sharesCurr !== undefined && sharesPrior !== undefined && dilutionPct !== undefined
      ? {
          id: "F_EQ_OFFER",
          category: "Leverage & Likuiditas",
          label: "Bebas Dilusi Saham Baru",
          formulaHint: "Jumlah Saham_t ≤ Saham_t-1",
          status: sharesCurr <= sharesPrior * 1.005 ? "pass" : "fail",
          currentValueLabel: formatRatioPct(dilutionPct),
          priorValueLabel: "Batas ≤ +0,5%",
          detailNote:
            sharesCurr <= sharesPrior * 1.005
              ? "Tidak ada rights issue/private placement yang mendilusi pemegang saham."
              : `Jumlah saham beredar bertambah ${formatPersen(dilutionPct, 2, true)}.`,
        }
      : {
          id: "F_EQ_OFFER",
          category: "Leverage & Likuiditas",
          label: "Bebas Dilusi Saham Baru",
          formulaHint: "Jumlah Saham_t ≤ Saham_t-1",
          status: "not_observable",
          currentValueLabel: "N/A",
          priorValueLabel: "N/A",
          detailNote: "Jumlah saham beredar historis belum tersedia.",
        };

  // 8. F_DELTA_MARGIN: Gross Margin membaik YoY (khusus non-keuangan)
  const gmCurr =
    !isFinancial && isFiniteNumber(curr?.grossProfit) && isPositiveFinite(curr?.totalRevenue)
      ? (curr.grossProfit / curr.totalRevenue) * 100
      : undefined;
  const gmPrior =
    !isFinancial && isFiniteNumber(prior?.grossProfit) && isPositiveFinite(prior?.totalRevenue)
      ? (prior.grossProfit / prior.totalRevenue) * 100
      : undefined;

  const fDeltaMargin: PiotroskiCriterionResult = isFinancial
    ? {
        id: "F_DELTA_MARGIN",
        category: "Efisiensi Operasi",
        label: "Ekspansi Gross Margin (YoY)",
        formulaHint: "Gross Margin_t > Gross Margin_t-1",
        status: "not_observable",
        currentValueLabel: "N/A",
        priorValueLabel: "N/A",
        detailNote: "Perbankan menggunakan Net Interest Margin (NIM), bukan Gross Margin COGS.",
      }
    : gmCurr !== undefined && gmPrior !== undefined
    ? {
        id: "F_DELTA_MARGIN",
        category: "Efisiensi Operasi",
        label: "Ekspansi Gross Margin (YoY)",
        formulaHint: "Gross Margin_t > Gross Margin_t-1",
        status: gmCurr > gmPrior ? "pass" : "fail",
        currentValueLabel: formatRatioPct(gmCurr),
        priorValueLabel: formatRatioPct(gmPrior),
        detailNote:
          gmCurr > gmPrior
            ? "Margin laba kotor membaik (pricing power / efisiensi COGS meningkat)."
            : "Margin laba kotor menyempit atau stagnan YoY.",
      }
    : {
        id: "F_DELTA_MARGIN",
        category: "Efisiensi Operasi",
        label: "Ekspansi Gross Margin (YoY)",
        formulaHint: "Gross Margin_t > Gross Margin_t-1",
        status: "not_observable",
        currentValueLabel: formatRatioPct(gmCurr),
        priorValueLabel: formatRatioPct(gmPrior),
        detailNote: "Laba kotor & pendapatan 2 tahun belum tersedia.",
      };

  // 9. F_DELTA_TURN: Asset Turnover (Pendapatan / Total Aset) meningkat YoY
  const turnCurr =
    isFiniteNumber(curr?.totalRevenue) && isPositiveFinite(curr?.totalAssets)
      ? curr.totalRevenue / curr.totalAssets
      : undefined;
  const turnPrior =
    isFiniteNumber(prior?.totalRevenue) && isPositiveFinite(prior?.totalAssets)
      ? prior.totalRevenue / prior.totalAssets
      : undefined;

  const fDeltaTurn: PiotroskiCriterionResult =
    turnCurr !== undefined && turnPrior !== undefined
      ? {
          id: "F_DELTA_TURN",
          category: "Efisiensi Operasi",
          label: "Peningkatan Asset Turnover",
          formulaHint: "(Pendapatan/Aset)_t > Tahun Lalu",
          status: turnCurr > turnPrior ? "pass" : "fail",
          currentValueLabel: formatRatioMultiple(turnCurr),
          priorValueLabel: formatRatioMultiple(turnPrior),
          detailNote:
            turnCurr > turnPrior
              ? "Produktivitas aset mencetak pendapatan meningkat YoY."
              : "Perputaran aset melambat dibanding tahun sebelumnya.",
        }
      : {
          id: "F_DELTA_TURN",
          category: "Efisiensi Operasi",
          label: "Peningkatan Asset Turnover",
          formulaHint: "(Pendapatan/Aset)_t > Tahun Lalu",
          status: "not_observable",
          currentValueLabel: formatRatioMultiple(turnCurr),
          priorValueLabel: formatRatioMultiple(turnPrior),
          detailNote: "Data pendapatan & total aset 2 tahun belum tersedia.",
        };

  const criteria: PiotroskiCriterionResult[] = [
    fRoa,
    fCfo,
    fDeltaRoa,
    fAccrual,
    fDeltaLever,
    fDeltaLiquid,
    fEqOffer,
    fDeltaMargin,
    fDeltaTurn,
  ];

  const score = criteria.filter((c) => c.status === "pass").length;
  const observableCount = criteria.filter((c) => c.status !== "not_observable").length;
  const normalizedScorePct =
    observableCount > 0 ? Math.round((score / observableCount) * 100) : null;

  let band: PiotroskiFScoreResult["band"] = "Parsial";
  if (observableCount >= 4 && normalizedScorePct !== null) {
    if (normalizedScorePct >= 75) band = "Kuat";
    else if (normalizedScorePct >= 45) band = "Moderat";
    else band = "Lemah";
  }

  let summaryText = "Data historis laporan tahunan masih terbatas untuk evaluasi Piotroski penuh.";
  if (observableCount === 0) {
    summaryText = "Belum ada metrik Piotroski yang dapat diobservasi dari sumber data saat ini.";
  } else if (band === "Kuat") {
    summaryText = `Kesehatan kas & efisiensi fundamental solid (${score}/${observableCount} kriteria terobservasi terpenuhi).`;
  } else if (band === "Moderat") {
    summaryText = `Fundamental berada di zona moderat (${score}/${observableCount} kriteria terobservasi terpenuhi); pantau tren leverage & kas.`;
  } else if (band === "Lemah") {
    summaryText = `Sinyal kehati-hatian fundamental (${score}/${observableCount} kriteria terpenuhi); periksa kualitas kas & margin.`;
  }

  const epistemic = createEpistemicMeta({
    tier:
      observableCount === 0
        ? "not_observable"
        : input.isLive && observableCount >= 7
        ? "verified_live"
        : "model_estimate",
    asOf: nowIso,
    sourceLabel: input.isLive
      ? "Yahoo Finance Fundamentals + Piotroski Engine"
      : "Acuan Riset StocksSense",
    methodNote: isFinancial
      ? `Sektor Keuangan dievaluasi tanpa Current Ratio & Gross Margin COGS (${observableCount}/9 kriteria aktif).`
      : `Evaluasi ${observableCount}/9 kriteria Piotroski F-Score berbasis laporan tahunan & TTM.`,
    unobservableReason:
      observableCount === 0
        ? "Data laporan keuangan tahunan maupun arus kas TTM tidak tersedia."
        : undefined,
  });

  return {
    ticker: input.ticker,
    isFinancialSector: isFinancial,
    score,
    maxScore: 9,
    observableCount,
    normalizedScorePct,
    band,
    summaryText,
    criteria,
    epistemic,
  };
}

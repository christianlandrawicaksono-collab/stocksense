/**
 * Pure Quantitative Stock Screener & 4-Quadrant Scatter Plot Engine untuk IDX30 / LQ45.
 * Seluruh fungsi bersifat pure & deterministik sehingga mudah diuji unit-test Vitest.
 */

import { evaluateQuantScorecard, type QuantGrade } from "@/lib/quant-scoring";
import {
  getThematicBasketTickers,
  type IdxThematicBasketId,
  type IdxUniverseId,
} from "@/lib/idx-universe";

export type ScreenerPresetId =
  | "all"
  | "undervalued_quality"
  | "high_dividend"
  | "graham_mos"
  | "big_banks";

export type ScreenerSortKey =
  | "quantScore"
  | "marketCapTrillion"
  | "changePercent"
  | "peRatio"
  | "pbvRatio"
  | "roe"
  | "dividendYield"
  | "grahamMosPct"
  | "price";

export type ScreenerSortDir = "asc" | "desc";

export type ScreenerQuadrantAxisMode = "pe_vs_roe" | "mos_vs_quant";

export type ScreenerQuadrantId =
  | "undervalued_quality"
  | "premium_quality"
  | "value_trap"
  | "expensive_weak";

export interface ScreenerStockRow {
  ticker: string;
  name: string;
  sector: string;
  inIdx30: boolean;
  price: number;
  changePercent: number;
  marketCapTrillion: number;
  peRatio?: number;
  pbvRatio?: number;
  eps?: number;
  bvps?: number;
  roe?: number;
  der?: number;
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  dividendYield?: number;
  grahamPrice?: number;
  grahamMosPct?: number;
  quantScore: number | null;
  quantGrade: QuantGrade;
  isLive: boolean;
}

export interface ScreenerFilters {
  query: string;
  sector: string; // "ALL" atau nama sektor
  thematicBasket: IdxThematicBasketId | "ALL";
  preset: ScreenerPresetId;
  maxPe: number | null;
  maxPbv: number | null;
  minRoe: number | null;
  minDivYield: number | null;
  minQuantScore: number | null;
  sortKey: ScreenerSortKey;
  sortDir: ScreenerSortDir;
}

export interface ScreenerQuadrantPoint {
  ticker: string;
  name: string;
  sector: string;
  xRaw: number;
  yRaw: number;
  /** 0..100 normalized plot X coordinate */
  xPct: number;
  /** 0..100 normalized plot Y coordinate (0 = bottom, 100 = top) */
  yPct: number;
  /** Bubble radius weight 4..13 */
  radius: number;
  quadrant: ScreenerQuadrantId;
  changePercent: number;
  quantScore: number | null;
  quantGrade: QuantGrade;
  price: number;
}

export interface ScreenerQuadrantResult {
  axisMode: ScreenerQuadrantAxisMode;
  xLabel: string;
  yLabel: string;
  xMidLabel: string;
  yMidLabel: string;
  xMidPct: number;
  yMidPct: number;
  xTicks: { pct: number; label: string }[];
  yTicks: { pct: number; label: string }[];
  quadrantLabels: {
    topLeft: string;
    topRight: string;
    bottomLeft: string;
    bottomRight: string;
  };
  points: ScreenerQuadrantPoint[];
  omittedCount: number;
}

export interface ScreenerApiResponse {
  provider: "yahoo" | "illustrative";
  universe: IdxUniverseId;
  isFallback: boolean;
  rows: ScreenerStockRow[];
  timestamp: string;
}

export const DEFAULT_SCREENER_FILTERS: ScreenerFilters = {
  query: "",
  sector: "ALL",
  thematicBasket: "ALL",
  preset: "all",
  maxPe: null,
  maxPbv: null,
  minRoe: null,
  minDivYield: null,
  minQuantScore: null,
  sortKey: "quantScore",
  sortDir: "desc",
};

export interface ScreenerPresetMeta {
  id: ScreenerPresetId;
  label: string;
  description: string;
  patch: Partial<ScreenerFilters>;
}

export const SCREENER_PRESETS: readonly ScreenerPresetMeta[] = [
  {
    id: "all",
    label: "Semua Emiten",
    description: "Tampilkan seluruh konstituen tanpa batas rasio",
    patch: {
      sector: "ALL",
      maxPe: null,
      maxPbv: null,
      minRoe: null,
      minDivYield: null,
      minQuantScore: null,
      sortKey: "quantScore",
      sortDir: "desc",
    },
  },
  {
    id: "undervalued_quality",
    label: "Murah & Berkualitas",
    description: "P/E <= 16x, ROE >= 14%, Skor Quant >= 65",
    patch: {
      sector: "ALL",
      maxPe: 16,
      maxPbv: null,
      minRoe: 14,
      minDivYield: null,
      minQuantScore: 65,
      sortKey: "quantScore",
      sortDir: "desc",
    },
  },
  {
    id: "high_dividend",
    label: "Dividen Tinggi",
    description: "Dividend Yield >= 5%, P/E <= 18x",
    patch: {
      sector: "ALL",
      maxPe: 18,
      maxPbv: null,
      minRoe: null,
      minDivYield: 5,
      minQuantScore: null,
      sortKey: "dividendYield",
      sortDir: "desc",
    },
  },
  {
    id: "graham_mos",
    label: "Graham MoS > 10%",
    description: "Margin of Safety Graham positif (>= 10%) & PBV <= 2.5x",
    patch: {
      sector: "ALL",
      maxPe: 18,
      maxPbv: 2.5,
      minRoe: null,
      minDivYield: null,
      minQuantScore: null,
      sortKey: "grahamMosPct",
      sortDir: "desc",
    },
  },
  {
    id: "big_banks",
    label: "Perbankan & Keuangan",
    description: "Sektor Keuangan & Perbankan BEI diurutkan berdasarkan Market Cap",
    patch: {
      sector: "Keuangan",
      maxPe: null,
      maxPbv: null,
      minRoe: null,
      minDivYield: null,
      minQuantScore: null,
      sortKey: "marketCapTrillion",
      sortDir: "desc",
    },
  },
];

function isFinitePositive(val: number | undefined | null): val is number {
  return typeof val === "number" && Number.isFinite(val) && val > 0;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function applyScreenerPreset(
  current: ScreenerFilters,
  presetId: ScreenerPresetId
): ScreenerFilters {
  const preset = SCREENER_PRESETS.find((p) => p.id === presetId) ?? SCREENER_PRESETS[0];
  return {
    ...current,
    thematicBasket: "ALL",
    ...preset.patch,
    preset: preset.id,
  };
}

export function buildScreenerRow(params: {
  ticker: string;
  name: string;
  sector: string;
  inIdx30: boolean;
  price: number;
  changePercent: number;
  marketCapTrillion: number;
  peRatio?: number;
  pbvRatio?: number;
  eps?: number;
  bvps?: number;
  roe?: number;
  der?: number;
  hasLiveRoe?: boolean;
  hasLiveDer?: boolean;
  dividendYield?: number;
  historicalPeMean?: number;
  isLive: boolean;
  riskFreeRatePct?: number;
}): ScreenerStockRow {
  const cleanPe = isFinitePositive(params.peRatio) ? params.peRatio : undefined;
  const cleanPbv = isFinitePositive(params.pbvRatio) ? params.pbvRatio : undefined;
  const cleanRoe =
    typeof params.roe === "number" && Number.isFinite(params.roe) ? params.roe : undefined;
  const cleanDer =
    typeof params.der === "number" && Number.isFinite(params.der) && params.der >= 0
      ? params.der
      : undefined;
  const cleanDiv =
    typeof params.dividendYield === "number" &&
    Number.isFinite(params.dividendYield) &&
    params.dividendYield >= 0
      ? params.dividendYield
      : undefined;

  const scorecard = evaluateQuantScorecard({
    ticker: params.ticker,
    sector: params.sector,
    currentPrice: params.price,
    peRatio: cleanPe,
    pbvRatio: cleanPbv,
    eps: params.eps,
    bvps: params.bvps,
    roe: cleanRoe,
    der: cleanDer,
    dividendYield: cleanDiv,
    historicalPeMean: params.historicalPeMean,
    isLive: params.isLive,
    riskFreeRatePct: params.riskFreeRatePct,
  });

  return {
    ticker: params.ticker,
    name: params.name,
    sector: params.sector,
    inIdx30: params.inIdx30,
    price: params.price,
    changePercent: Number.isFinite(params.changePercent) ? params.changePercent : 0,
    marketCapTrillion:
      Number.isFinite(params.marketCapTrillion) && params.marketCapTrillion > 0
        ? params.marketCapTrillion
        : 0,
    peRatio: cleanPe,
    pbvRatio: cleanPbv,
    eps: params.eps,
    bvps: params.bvps,
    roe: cleanRoe,
    der: cleanDer,
    hasLiveRoe: cleanRoe !== undefined ? params.hasLiveRoe : false,
    hasLiveDer: cleanDer !== undefined ? params.hasLiveDer : false,
    dividendYield: cleanDiv,
    grahamPrice: scorecard.graham?.grahamPrice,
    grahamMosPct: scorecard.graham?.marginOfSafetyPct,
    quantScore: scorecard.compositeScore,
    quantGrade: scorecard.grade,
    isLive: params.isLive,
  };
}

export function getScreenerSectors(rows: readonly ScreenerStockRow[]): string[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    counts.set(row.sector, (counts.get(row.sector) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([sector]) => sector);
}

function getNumericSortValue(row: ScreenerStockRow, key: ScreenerSortKey): number | null {
  switch (key) {
    case "quantScore":
      return row.quantScore;
    case "marketCapTrillion":
      return row.marketCapTrillion > 0 ? row.marketCapTrillion : null;
    case "changePercent":
      return row.changePercent;
    case "peRatio":
      return row.peRatio ?? null;
    case "pbvRatio":
      return row.pbvRatio ?? null;
    case "roe":
      return row.roe ?? null;
    case "dividendYield":
      return row.dividendYield ?? null;
    case "grahamMosPct":
      return row.grahamMosPct ?? null;
    case "price":
      return row.price > 0 ? row.price : null;
  }
}

export function filterAndSortScreenerRows(
  rows: readonly ScreenerStockRow[],
  filters: ScreenerFilters
): ScreenerStockRow[] {
  const q = filters.query.trim().toLowerCase();
  const basketTickers = getThematicBasketTickers(filters.thematicBasket ?? "ALL");

  const filtered = rows.filter((row) => {
    if (basketTickers && !basketTickers.has(row.ticker)) {
      return false;
    }

    if (q) {
      const matchesText =
        row.ticker.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        row.sector.toLowerCase().includes(q);
      if (!matchesText) return false;
    }

    if (filters.sector !== "ALL" && row.sector !== filters.sector) {
      return false;
    }

    if (filters.maxPe !== null) {
      if (!isFinitePositive(row.peRatio) || row.peRatio > filters.maxPe) {
        return false;
      }
    }

    if (filters.maxPbv !== null) {
      if (!isFinitePositive(row.pbvRatio) || row.pbvRatio > filters.maxPbv) {
        return false;
      }
    }

    if (filters.minRoe !== null) {
      if (typeof row.roe !== "number" || !Number.isFinite(row.roe) || row.roe < filters.minRoe) {
        return false;
      }
    }

    if (filters.minDivYield !== null) {
      if (
        typeof row.dividendYield !== "number" ||
        !Number.isFinite(row.dividendYield) ||
        row.dividendYield < filters.minDivYield
      ) {
        return false;
      }
    }

    if (filters.minQuantScore !== null) {
      if (row.quantScore === null || row.quantScore < filters.minQuantScore) {
        return false;
      }
    }

    if (filters.preset === "graham_mos") {
      if (
        typeof row.grahamMosPct !== "number" ||
        !Number.isFinite(row.grahamMosPct) ||
        row.grahamMosPct < 10
      ) {
        return false;
      }
    }

    return true;
  });

  const dirMultiplier = filters.sortDir === "asc" ? 1 : -1;

  return [...filtered].sort((a, b) => {
    const valA = getNumericSortValue(a, filters.sortKey);
    const valB = getNumericSortValue(b, filters.sortKey);

    // Null/unavailable values always sink to the bottom regardless of sort direction
    if (valA === null && valB === null) {
      return b.marketCapTrillion - a.marketCapTrillion || a.ticker.localeCompare(b.ticker);
    }
    if (valA === null) return 1;
    if (valB === null) return -1;

    if (valA !== valB) {
      return (valA - valB) * dirMultiplier;
    }
    return b.marketCapTrillion - a.marketCapTrillion || a.ticker.localeCompare(b.ticker);
  });
}

/**
 * Generates normalized 0..100 coordinates and quadrant assignments for the 4-Quadrant Scatter Plot.
 * - "pe_vs_roe": X = P/E (0..35x, lower = cheaper on left), Y = ROE (0..32%, higher = better on top)
 *   -> Top-Left = Murah & Berkualitas (sweet spot)
 * - "mos_vs_quant": X = Graham MoS (-60%..+60%, higher = deeper discount on right), Y = Quant Score (25..95)
 *   -> Top-Right = Diskon & Skor Kuat (sweet spot)
 */
export function buildScreenerQuadrantPoints(
  rows: readonly ScreenerStockRow[],
  axisMode: ScreenerQuadrantAxisMode = "pe_vs_roe"
): ScreenerQuadrantResult {
  const maxCap = Math.max(
    100,
    ...rows.map((r) => (Number.isFinite(r.marketCapTrillion) ? r.marketCapTrillion : 0))
  );

  const computeRadius = (mcap: number) => {
    const ratio = clamp(Math.sqrt(Math.max(10, mcap) / maxCap), 0.15, 1);
    return Number((4.5 + ratio * 7.5).toFixed(1));
  };

  if (axisMode === "pe_vs_roe") {
    const xMin = 3;
    const xMax = 34;
    const xMid = 15;
    const yMin = 0;
    const yMax = 32;
    const yMid = 14;

    const points: ScreenerQuadrantPoint[] = [];
    let omittedCount = 0;

    for (const row of rows) {
      if (
        !isFinitePositive(row.peRatio) ||
        typeof row.roe !== "number" ||
        !Number.isFinite(row.roe)
      ) {
        omittedCount += 1;
        continue;
      }

      const xClamped = clamp(row.peRatio, xMin, xMax);
      const yClamped = clamp(row.roe, yMin, yMax);
      const xPct = Number((((xClamped - xMin) / (xMax - xMin)) * 100).toFixed(2));
      const yPct = Number((((yClamped - yMin) / (yMax - yMin)) * 100).toFixed(2));

      const isCheap = row.peRatio <= xMid;
      const isQuality = row.roe >= yMid;
      const quadrant: ScreenerQuadrantId =
        isCheap && isQuality
          ? "undervalued_quality"
          : !isCheap && isQuality
          ? "premium_quality"
          : isCheap && !isQuality
          ? "value_trap"
          : "expensive_weak";

      points.push({
        ticker: row.ticker,
        name: row.name,
        sector: row.sector,
        xRaw: row.peRatio,
        yRaw: row.roe,
        xPct,
        yPct,
        radius: computeRadius(row.marketCapTrillion),
        quadrant,
        changePercent: row.changePercent,
        quantScore: row.quantScore,
        quantGrade: row.quantGrade,
        price: row.price,
      });
    }

    return {
      axisMode,
      xLabel: "Valuasi P/E Ratio (x) — Makin kiri makin murah",
      yLabel: "Profitabilitas ROE (%) — Makin atas makin kuat",
      xMidLabel: `P/E ${xMid}x`,
      yMidLabel: `ROE ${yMid}%`,
      xMidPct: Number((((xMid - xMin) / (xMax - xMin)) * 100).toFixed(2)),
      yMidPct: Number((((yMid - yMin) / (yMax - yMin)) * 100).toFixed(2)),
      xTicks: [
        { pct: 0, label: "3x" },
        { pct: 38.7, label: "15x" },
        { pct: 71, label: "25x" },
        { pct: 100, label: "34x+" },
      ],
      yTicks: [
        { pct: 0, label: "0%" },
        { pct: 43.75, label: "14%" },
        { pct: 75, label: "24%" },
        { pct: 100, label: "32%+" },
      ],
      quadrantLabels: {
        topLeft: "Murah & Berkualitas",
        topRight: "Premium Quality",
        bottomLeft: "Diskon / Cek Value Trap",
        bottomRight: "Mahal & ROE Rendah",
      },
      points,
      omittedCount,
    };
  }

  // Mode 2: Graham Margin of Safety (%) vs Composite Quant Score (0-100)
  const xMin = -60;
  const xMax = 60;
  const xMid = 0;
  const yMin = 25;
  const yMax = 95;
  const yMid = 65;

  const points: ScreenerQuadrantPoint[] = [];
  let omittedCount = 0;

  for (const row of rows) {
    if (
      typeof row.grahamMosPct !== "number" ||
      !Number.isFinite(row.grahamMosPct) ||
      row.quantScore === null
    ) {
      omittedCount += 1;
      continue;
    }

    const xClamped = clamp(row.grahamMosPct, xMin, xMax);
    const yClamped = clamp(row.quantScore, yMin, yMax);
    const xPct = Number((((xClamped - xMin) / (xMax - xMin)) * 100).toFixed(2));
    const yPct = Number((((yClamped - yMin) / (yMax - yMin)) * 100).toFixed(2));

    const isDiscount = row.grahamMosPct >= xMid;
    const isStrongQuant = row.quantScore >= yMid;
    const quadrant: ScreenerQuadrantId =
      isDiscount && isStrongQuant
        ? "undervalued_quality"
        : !isDiscount && isStrongQuant
        ? "premium_quality"
        : isDiscount && !isStrongQuant
        ? "value_trap"
        : "expensive_weak";

    points.push({
      ticker: row.ticker,
      name: row.name,
      sector: row.sector,
      xRaw: row.grahamMosPct,
      yRaw: row.quantScore,
      xPct,
      yPct,
      radius: computeRadius(row.marketCapTrillion),
      quadrant,
      changePercent: row.changePercent,
      quantScore: row.quantScore,
      quantGrade: row.quantGrade,
      price: row.price,
    });
  }

  return {
    axisMode,
    xLabel: "Graham Margin of Safety (%) — Makin kanan makin diskon",
    yLabel: "Skor Quant Multi-Faktor — Makin atas makin solid",
    xMidLabel: "MoS 0%",
    yMidLabel: "Skor 65",
    xMidPct: 50,
    yMidPct: Number((((yMid - yMin) / (yMax - yMin)) * 100).toFixed(2)),
    xTicks: [
      { pct: 0, label: "-60%" },
      { pct: 25, label: "-30%" },
      { pct: 50, label: "0%" },
      { pct: 75, label: "+30%" },
      { pct: 100, label: "+60%" },
    ],
    yTicks: [
      { pct: 0, label: "25" },
      { pct: 35.7, label: "50" },
      { pct: 57.1, label: "65" },
      { pct: 85.7, label: "85" },
      { pct: 100, label: "95" },
    ],
    quadrantLabels: {
      topLeft: "Skor Kuat · Harga Premi",
      topRight: "Sweet Spot · Diskon & Solid",
      bottomLeft: "Premi & Fundamental Lemah",
      bottomRight: "Diskon · Skor Rendah",
    },
    points,
    omittedCount,
  };
}

export interface ScreenerLabelPlacement {
  ticker: string;
  x: number;
  y: number;
  textAnchor: "middle" | "start" | "end";
}

interface LabelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function boxesOverlap(a: LabelBox, b: LabelBox, pad: number = 3): boolean {
  return !(
    a.right + pad < b.left ||
    a.left - pad > b.right ||
    a.bottom + pad < b.top ||
    a.top - pad > b.bottom
  );
}

/**
 * Filters SVG axis ticks so adjacent tick labels maintain minimum pixel separation.
 */
export function filterNonCollidingTicks<T extends { pct: number; label: string }>(
  ticks: readonly T[],
  axisSpanPx: number,
  minGapPx: number
): T[] {
  if (ticks.length <= 1 || axisSpanPx <= 0) return [...ticks];
  const kept: T[] = [];
  let lastPos = -Infinity;
  for (const tk of ticks) {
    const pos = (tk.pct / 100) * axisSpanPx;
    if (pos - lastPos >= minGapPx) {
      kept.push(tk);
      lastPos = pos;
    }
  }
  return kept;
}

/**
 * Resolves non-overlapping SVG label coordinates for priority scatter-plot bubbles
 * while avoiding quadrant corner headers and plot bounds.
 */
export function resolveScreenerLabelPlacements(
  points: readonly ScreenerQuadrantPoint[],
  options: {
    left: number;
    top: number;
    plotW: number;
    plotH: number;
    permanentTickers: ReadonlySet<string>;
    inspectedTicker?: string | null;
    selectedTicker?: string | null;
  }
): Map<string, ScreenerLabelPlacement> {
  const {
    left,
    top,
    plotW,
    plotH,
    permanentTickers,
    inspectedTicker,
    selectedTicker,
  } = options;

  const candidates = points.filter(
    (pt) =>
      pt.ticker === inspectedTicker ||
      pt.ticker === selectedTicker ||
      permanentTickers.has(pt.ticker)
  );

  const priorityOf = (pt: ScreenerQuadrantPoint) => {
    if (pt.ticker === inspectedTicker) return 3;
    if (pt.ticker === selectedTicker) return 2;
    return 1;
  };

  const ordered = [...candidates].sort((a, b) => {
    const pDiff = priorityOf(b) - priorityOf(a);
    if (pDiff !== 0) return pDiff;
    return b.radius - a.radius;
  });

  // Seed corner quadrant captions so scatter labels avoid colliding with them
  const occupied: LabelBox[] = [
    { left: left + 4, right: left + 148, top: top + 2, bottom: top + 18 },
    {
      left: left + plotW - 152,
      right: left + plotW - 4,
      top: top + 2,
      bottom: top + 18,
    },
    {
      left: left + 4,
      right: left + 160,
      top: top + plotH - 20,
      bottom: top + plotH - 2,
    },
    {
      left: left + plotW - 148,
      right: left + plotW - 4,
      top: top + plotH - 20,
      bottom: top + plotH - 2,
    },
  ];

  // Also avoid placing labels on top of any scatter bubble circle
  for (const pt of points) {
    const px = left + (pt.xPct / 100) * plotW;
    const py = top + (1 - pt.yPct / 100) * plotH;
    occupied.push({
      left: px - pt.radius - 1,
      right: px + pt.radius + 1,
      top: py - pt.radius - 1,
      bottom: py + pt.radius + 1,
    });
  }

  const placed = new Map<string, ScreenerLabelPlacement>();

  for (const pt of ordered) {
    const cx = left + (pt.xPct / 100) * plotW;
    const cy = top + (1 - pt.yPct / 100) * plotH;
    const labelW = pt.ticker.length * 6.4 + 8;
    const labelH = 11;
    const isPriority =
      pt.ticker === inspectedTicker || pt.ticker === selectedTicker;

    const trials: Array<{
      x: number;
      y: number;
      textAnchor: ScreenerLabelPlacement["textAnchor"];
    }> = [
      { x: cx, y: cy - pt.radius - 4, textAnchor: "middle" },
      { x: cx, y: cy + pt.radius + 11, textAnchor: "middle" },
      { x: cx + pt.radius + 5, y: cy + 3, textAnchor: "start" },
      { x: cx - pt.radius - 5, y: cy + 3, textAnchor: "end" },
    ];

    let chosen: {
      placement: ScreenerLabelPlacement;
      box: LabelBox;
    } | null = null;

    for (const trial of trials) {
      let boxLeft =
        trial.textAnchor === "middle"
          ? trial.x - labelW / 2
          : trial.textAnchor === "start"
          ? trial.x
          : trial.x - labelW;
      let clampedX = trial.x;

      if (boxLeft < left + 4) {
        const shift = left + 4 - boxLeft;
        boxLeft += shift;
        clampedX += shift;
      } else if (boxLeft + labelW > left + plotW - 4) {
        const shift = left + plotW - 4 - (boxLeft + labelW);
        boxLeft += shift;
        clampedX += shift;
      }

      const clampedY = clamp(trial.y, top + 12, top + plotH - 4);
      const box: LabelBox = {
        left: boxLeft,
        right: boxLeft + labelW,
        top: clampedY - labelH,
        bottom: clampedY,
      };

      const collides = occupied.some((occ) => boxesOverlap(box, occ, 3));
      if (!collides) {
        chosen = {
          placement: {
            ticker: pt.ticker,
            x: Number(clampedX.toFixed(1)),
            y: Number(clampedY.toFixed(1)),
            textAnchor: trial.textAnchor,
          },
          box,
        };
        break;
      }
    }

    if (chosen) {
      occupied.push(chosen.box);
      placed.set(pt.ticker, chosen.placement);
    } else if (isPriority) {
      const clampedX = clamp(cx, left + labelW / 2 + 4, left + plotW - labelW / 2 - 4);
      const clampedY = clamp(cy - pt.radius - 4, top + 12, top + plotH - 4);
      const fallbackBox: LabelBox = {
        left: clampedX - labelW / 2,
        right: clampedX + labelW / 2,
        top: clampedY - labelH,
        bottom: clampedY,
      };
      occupied.push(fallbackBox);
      placed.set(pt.ticker, {
        ticker: pt.ticker,
        x: Number(clampedX.toFixed(1)),
        y: Number(clampedY.toFixed(1)),
        textAnchor: "middle",
      });
    }
  }

  return placed;
}

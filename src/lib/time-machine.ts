import type { MarketHistoryPoint } from "@/lib/market-data";
import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";

export type TimeMachineRegime = "normal" | "high_vol" | "bear_stress";

export interface TimeMachineTradeSetup {
  syncId: number;
  ticker: string;
  entryPrice: number;
  stopLossPrice: number;
  takeProfitPrice: number;
}

export interface TimeMachineInput {
  ticker: string;
  sector?: string;
  entryPrice: number;
  takeProfitPrice: number;
  stopLossPrice: number;
  horizonDays: number; // e.g. 10..40 trading days
  regime?: TimeMachineRegime;
  historyPoints?: MarketHistoryPoint[];
  numPaths?: number; // default 2500
  samplePathCount?: number; // default 96
  seed?: number;
}

export interface TimeMachineSamplePath {
  prices: Float32Array;
  outcome: 1 | -1 | 0; // 1 = TP first, -1 = SL first, 0 = still open at horizon
  hitDay: number | null;
}

export interface TimeMachineSimulationResult {
  ticker: string;
  entryPrice: number;
  takeProfitPrice: number;
  stopLossPrice: number;
  horizonDays: number;
  regime: TimeMachineRegime;
  dataSourceKind: "daily_bootstrap" | "quarterly_calibrated" | "sector_prior";
  sampleReturnCount: number;
  annualizedVolPct: number;
  annualizedDriftPct: number;
  rrRatio: number;
  tpProbPct: number;
  slProbPct: number;
  openProbPct: number;
  avgTpDay: number | null;
  avgSlDay: number | null;
  expectedR: number;
  medianFinalPrice: number;
  q10FinalPrice: number;
  q90FinalPrice: number;
  minGridPrice: number;
  maxGridPrice: number;
  gridX: number;
  gridZ: number;
  /** Length gridX * gridZ, normalized 0..1 with non-linear gamma smoothing */
  heightField: Float32Array;
  /** Length horizonDays + 1 median price per simulated trading day */
  medianCurve: Float32Array;
  samplePaths: TimeMachineSamplePath[];
}

export const TIME_MACHINE_GRID_X = 48;
export const TIME_MACHINE_GRID_Z = 58;

const SECTOR_DEFAULT_SIGMA: Array<{ tokens: string[]; vol: number; drift: number }> = [
  { tokens: ["financial", "keuangan", "bank"], vol: 0.24, drift: 0.09 },
  { tokens: ["energy", "energi", "coal", "migas"], vol: 0.36, drift: 0.08 },
  { tokens: ["material", "bahan baku", "tambang", "metal"], vol: 0.39, drift: 0.07 },
  { tokens: ["consumer staples", "konsumer primer", "consumer defensive"], vol: 0.21, drift: 0.07 },
  { tokens: ["consumer discretionary", "siklikal", "otomotif"], vol: 0.28, drift: 0.07 },
  { tokens: ["communication", "telekomunikasi", "telco"], vol: 0.25, drift: 0.06 },
  { tokens: ["technology", "teknologi"], vol: 0.48, drift: 0.04 },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNormal(rng: () => number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

/**
 * Estimates daily return dynamics from historyPoints while respecting date spacing:
 * - Daily Yahoo Finance bars (avg gap <= 7 days): uses empirical daily log-returns + bootstrap pool.
 * - Quarterly illustrative points (avg gap > 7 days): converts bar variance to daily scale (~63 trading days/qtr).
 * - Missing/short history: uses sector-calibrated IDX prior.
 */
export function extractReturnCalibration(
  historyPoints: MarketHistoryPoint[] | undefined,
  sector?: string
): {
  dataSourceKind: "daily_bootstrap" | "quarterly_calibrated" | "sector_prior";
  dailyLogReturns: number[];
  annualVol: number;
  annualDrift: number;
} {
  const sectorLower = (sector || "").toLowerCase();
  const sectorFallback = SECTOR_DEFAULT_SIGMA.find((s) =>
    s.tokens.some((tok) => sectorLower.includes(tok))
  ) ?? { vol: 0.3, drift: 0.07 };

  if (!historyPoints || historyPoints.length < 6) {
    return {
      dataSourceKind: "sector_prior",
      dailyLogReturns: [],
      annualVol: sectorFallback.vol,
      annualDrift: sectorFallback.drift,
    };
  }

  const hasIntradayBars = historyPoints.some((p) => typeof p.time === "number");
  if (hasIntradayBars) {
    return {
      dataSourceKind: "sector_prior",
      dailyLogReturns: [],
      annualVol: sectorFallback.vol,
      annualDrift: sectorFallback.drift,
    };
  }

  const valid = historyPoints.filter(
    (p): p is MarketHistoryPoint & { time: string } =>
      Number.isFinite(p.close) && p.close > 0 && typeof p.time === "string"
  );
  if (valid.length < 6) {
    return {
      dataSourceKind: "sector_prior",
      dailyLogReturns: [],
      annualVol: sectorFallback.vol,
      annualDrift: sectorFallback.drift,
    };
  }

  let daySpanSum = 0;
  let daySpanCount = 0;
  const logReturns: number[] = [];

  for (let i = 1; i < valid.length; i += 1) {
    const prev = valid[i - 1];
    const curr = valid[i];
    const lr = Math.log(curr.close / prev.close);
    if (Number.isFinite(lr) && Math.abs(lr) < 0.8) {
      logReturns.push(lr);
    }
    const t0 = Date.parse(prev.time);
    const t1 = Date.parse(curr.time);
    if (Number.isFinite(t0) && Number.isFinite(t1) && t1 > t0) {
      daySpanSum += (t1 - t0) / 86_400_000;
      daySpanCount += 1;
    }
  }

  if (logReturns.length < 5) {
    return {
      dataSourceKind: "sector_prior",
      dailyLogReturns: [],
      annualVol: sectorFallback.vol,
      annualDrift: sectorFallback.drift,
    };
  }

  const avgCalendarGap = daySpanCount > 0 ? daySpanSum / daySpanCount : 2;
  if (avgCalendarGap < 0.25) {
    return {
      dataSourceKind: "sector_prior",
      dailyLogReturns: [],
      annualVol: sectorFallback.vol,
      annualDrift: sectorFallback.drift,
    };
  }
  const mean = logReturns.reduce((s, r) => s + r, 0) / logReturns.length;
  const variance =
    logReturns.reduce((s, r) => s + (r - mean) * (r - mean), 0) /
    Math.max(1, logReturns.length - 1);
  const stdev = Math.sqrt(Math.max(1e-8, variance));

  if (avgCalendarGap <= 10 && logReturns.length >= 15) {
    // True daily bars: bootstrap recent window (up to 180 bars) + compute annualized stats
    const recentReturns = logReturns.slice(-180);
    const rMean = recentReturns.reduce((s, r) => s + r, 0) / recentReturns.length;
    const rVar =
      recentReturns.reduce((s, r) => s + (r - rMean) * (r - rMean), 0) /
      Math.max(1, recentReturns.length - 1);
    const dailyVol = Math.sqrt(Math.max(1e-8, rVar));
    const annualVol = clamp(dailyVol * Math.sqrt(252), 0.12, 0.85);
    const annualDrift = clamp(rMean * 252, -0.25, 0.3);
    return {
      dataSourceKind: "daily_bootstrap",
      dailyLogReturns: recentReturns,
      annualVol,
      annualDrift,
    };
  }

  // Quarterly or coarse illustrative bars -> scale to annualized & let generator sample smoothly
  const periodsPerYear = avgCalendarGap >= 45 ? 4 : avgCalendarGap >= 15 ? 12 : 52;
  const annualVol = clamp(stdev * Math.sqrt(periodsPerYear), 0.14, 0.72);
  const annualDrift = clamp(mean * periodsPerYear, -0.15, 0.25);

  return {
    dataSourceKind: "quarterly_calibrated",
    dailyLogReturns: [],
    annualVol,
    annualDrift,
  };
}

/**
 * Simulates N stochastic/bootstrapped IDX equity paths with BEI tick snapping and produces
 * a smooth 3D Probability Terrain heightfield + TP/SL hit-first probabilities.
 */
export function runTimeMachineSimulation(
  input: TimeMachineInput
): TimeMachineSimulationResult {
  const ticker = input.ticker || "BBCA";
  const rawEntry = Number.isFinite(input.entryPrice) && input.entryPrice > 0 ? input.entryPrice : 1000;
  const entryPrice = snapToIdxTick(rawEntry, "nearest");
  const horizonDays = Math.round(clamp(Number.isFinite(input.horizonDays) ? input.horizonDays : 20, 5, 60));
  const regime: TimeMachineRegime = input.regime ?? "normal";
  const numPaths = Math.round(clamp(input.numPaths ?? 2500, 200, 5000));
  const samplePathCount = Math.round(clamp(input.samplePathCount ?? 96, 20, 160));
  const seed = input.seed ?? 19;

  // Enforce directional sanity with IDX tick alignment
  let takeProfitPrice = snapToIdxTick(
    Number.isFinite(input.takeProfitPrice) && input.takeProfitPrice > entryPrice
      ? input.takeProfitPrice
      : entryPrice * 1.1,
    "ceil"
  );
  if (takeProfitPrice <= entryPrice) {
    takeProfitPrice = snapToIdxTick(entryPrice * 1.05, "ceil");
  }

  let stopLossPrice = snapToIdxTick(
    Number.isFinite(input.stopLossPrice) && input.stopLossPrice > 0 && input.stopLossPrice < entryPrice
      ? input.stopLossPrice
      : entryPrice * 0.94,
    "floor"
  );
  if (stopLossPrice >= entryPrice) {
    stopLossPrice = Math.max(IDX_REGULAR_MIN_PRICE, snapToIdxTick(entryPrice * 0.95, "floor"));
  }

  const cal = extractReturnCalibration(input.historyPoints, input.sector);
  const volMult = regime === "high_vol" ? 1.5 : regime === "bear_stress" ? 1.35 : 1.0;
  const effectiveAnnualVol = clamp(cal.annualVol * volMult, 0.1, 0.95);
  const effectiveAnnualDrift =
    regime === "bear_stress"
      ? Math.min(-0.18, cal.annualDrift - 0.24)
      : cal.annualDrift;

  const dt = 1 / 252;
  const muStep = (effectiveAnnualDrift - 0.5 * effectiveAnnualVol * effectiveAnnualVol) * dt;
  const sigStep = effectiveAnnualVol * Math.sqrt(dt);

  // Price vertical bounds cover comfortably around SL .. TP & 2.4-sigma dispersion
  const horizonStdMove = effectiveAnnualVol * Math.sqrt(horizonDays / 252);
  const minGridPrice = Math.max(
    IDX_REGULAR_MIN_PRICE,
    Math.min(stopLossPrice * 0.88, entryPrice * Math.exp(-2.35 * horizonStdMove))
  );
  const maxGridPrice = Math.max(
    takeProfitPrice * 1.12,
    entryPrice * Math.exp(2.35 * horizonStdMove),
    minGridPrice + 100
  );
  const priceSpan = Math.max(1, maxGridPrice - minGridPrice);

  const gridX = TIME_MACHINE_GRID_X;
  const gridZ = TIME_MACHINE_GRID_Z;
  const density = new Float32Array(gridX * gridZ);
  const finalPrices = new Float64Array(numPaths);
  const dayBuckets: Float64Array[] = Array.from(
    { length: horizonDays + 1 },
    () => new Float64Array(numPaths)
  );
  dayBuckets[0].fill(entryPrice);

  const samplePaths: TimeMachineSamplePath[] = [];
  const rng = mulberry32(seed);
  const riskUnit = Math.max(1, entryPrice - stopLossPrice);

  let tpHits = 0;
  let slHits = 0;
  let tpDaySum = 0;
  let slDaySum = 0;
  let totalR = 0;

  const hasBootstrap = cal.dataSourceKind === "daily_bootstrap" && cal.dailyLogReturns.length >= 15;
  const bootstrapPool = cal.dailyLogReturns;
  const bootstrapMean = hasBootstrap
    ? bootstrapPool.reduce((s, r) => s + r, 0) / bootstrapPool.length
    : 0;
  const targetDailyMean = effectiveAnnualDrift * dt;

  for (let p = 0; p < numPaths; p += 1) {
    let px = entryPrice;
    let outcome: 1 | -1 | 0 = 0;
    let hitDay: number | null = null;

    const recordSample = p < samplePathCount;
    const pathArr = recordSample ? new Float32Array(horizonDays + 1) : null;
    if (pathArr) pathArr[0] = entryPrice;

    const z0 = clamp(Math.floor(((entryPrice - minGridPrice) / priceSpan) * (gridZ - 1)), 0, gridZ - 1);
    density[0 * gridZ + z0] += 0.35; // keep day-0 compact so day 1..N topography pops!

    for (let d = 1; d <= horizonDays; d += 1) {
      let stepLogReturn: number;
      if (hasBootstrap) {
        const picked = bootstrapPool[Math.floor(rng() * bootstrapPool.length)];
        // Shift empirical mean slightly to match regime drift and scale demeaned shock by volMult
        stepLogReturn = targetDailyMean + (picked - bootstrapMean) * volMult;
      } else {
        // Fat-tail mixture (10% chance of 1.55x shock) matching IDX empirical kurtosis
        const shockScale = rng() < 0.1 ? 1.55 : 1.0;
        stepLogReturn = muStep + sigStep * randNormal(rng) * shockScale;
      }

      px = Math.max(IDX_REGULAR_MIN_PRICE, px * Math.exp(stepLogReturn));
      dayBuckets[d][p] = px;
      if (pathArr) pathArr[d] = px;

      if (outcome === 0) {
        if (px <= stopLossPrice) {
          outcome = -1;
          hitDay = d;
          slHits += 1;
          slDaySum += d;
          totalR += -1;
        } else if (px >= takeProfitPrice) {
          outcome = 1;
          hitDay = d;
          tpHits += 1;
          tpDaySum += d;
          totalR += (takeProfitPrice - entryPrice) / riskUnit;
        }
      }

      const xStart = clamp(Math.floor(((d - 1) / horizonDays) * (gridX - 1)), 0, gridX - 1);
      const xEnd = clamp(Math.ceil((d / horizonDays) * (gridX - 1)), 0, gridX - 1);
      const zBin = clamp(Math.floor(((px - minGridPrice) / priceSpan) * (gridZ - 1)), 0, gridZ - 1);

      for (let gx = xStart; gx <= xEnd; gx += 1) {
        density[gx * gridZ + zBin] += 1;
        if (zBin > 0) density[gx * gridZ + zBin - 1] += 0.5;
        if (zBin < gridZ - 1) density[gx * gridZ + zBin + 1] += 0.5;
      }
    }

    if (outcome === 0) {
      totalR += (px - entryPrice) / riskUnit;
    }
    finalPrices[p] = px;

    if (pathArr) {
      samplePaths.push({
        prices: pathArr,
        outcome,
        hitDay,
      });
    }
  }

  // Smooth & apply per-column energy balancing + non-linear gamma (0.68) so Day-0 cliff never flattens future ridges
  const smoothed = new Float32Array(gridX * gridZ);
  let globalMax = 1e-6;

  for (let gx = 0; gx < gridX; gx += 1) {
    let colMax = 1e-6;
    for (let gz = 0; gz < gridZ; gz += 1) {
      let acc = 0;
      let wSum = 0;
      for (let dx = -1; dx <= 1; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          const nx = gx + dx;
          const nz = gz + dz;
          if (nx >= 0 && nx < gridX && nz >= 0 && nz < gridZ) {
            const w = (dx === 0 ? 2.2 : 1.0) * (3.0 - Math.abs(dz));
            acc += density[nx * gridZ + nz] * w;
            wSum += w;
          }
        }
      }
      const val = acc / Math.max(1, wSum);
      smoothed[gx * gridZ + gz] = val;
      if (val > colMax) colMax = val;
    }

    // Blend global vs local column peak so dispersion hills in Days 5..N retain sculptural 3D volume
    const blendMax = colMax * 0.72 + (numPaths * 0.08) * 0.28;
    for (let gz = 0; gz < gridZ; gz += 1) {
      const normalized = Math.pow(clamp(smoothed[gx * gridZ + gz] / blendMax, 0, 1.35), 0.68);
      smoothed[gx * gridZ + gz] = normalized;
      if (normalized > globalMax) globalMax = normalized;
    }
  }

  for (let i = 0; i < smoothed.length; i += 1) {
    smoothed[i] = clamp(smoothed[i] / globalMax, 0, 1);
  }

  // Compute daily median curve across simulated days
  const medianCurve = new Float32Array(horizonDays + 1);
  for (let d = 0; d <= horizonDays; d += 1) {
    dayBuckets[d].sort();
    medianCurve[d] = dayBuckets[d][Math.floor(numPaths / 2)];
  }

  finalPrices.sort();
  const q10FinalPrice = snapToIdxTick(finalPrices[Math.floor(numPaths * 0.1)], "nearest");
  const medianFinalPrice = snapToIdxTick(finalPrices[Math.floor(numPaths * 0.5)], "nearest");
  const q90FinalPrice = snapToIdxTick(finalPrices[Math.floor(numPaths * 0.9)], "nearest");

  const tpProbPct = Number(((tpHits / numPaths) * 100).toFixed(1));
  const slProbPct = Number(((slHits / numPaths) * 100).toFixed(1));
  const openProbPct = Number(Math.max(0, 100 - tpProbPct - slProbPct).toFixed(1));

  return {
    ticker,
    entryPrice,
    takeProfitPrice,
    stopLossPrice,
    horizonDays,
    regime,
    dataSourceKind: cal.dataSourceKind,
    sampleReturnCount: cal.dailyLogReturns.length,
    annualizedVolPct: Number((effectiveAnnualVol * 100).toFixed(1)),
    annualizedDriftPct: Number((effectiveAnnualDrift * 100).toFixed(1)),
    rrRatio: Number(((takeProfitPrice - entryPrice) / riskUnit).toFixed(2)),
    tpProbPct,
    slProbPct,
    openProbPct,
    avgTpDay: tpHits > 0 ? Math.round(tpDaySum / tpHits) : null,
    avgSlDay: slHits > 0 ? Math.round(slDaySum / slHits) : null,
    expectedR: Number((totalR / numPaths).toFixed(2)),
    medianFinalPrice,
    q10FinalPrice,
    q90FinalPrice,
    minGridPrice,
    maxGridPrice,
    gridX,
    gridZ,
    heightField: smoothed,
    medianCurve,
    samplePaths,
  };
}

export interface CanvasAxisLabelSlot {
  id: string;
  targetY: number;
}

/**
 * Separates vertical canvas axis/threshold label Y coordinates so nearby lines
 * (e.g. TP & SL) never overlap and always remain inside the drawable bounds.
 */
export function resolveVerticalCanvasLabelPositions(
  items: readonly CanvasAxisLabelSlot[],
  bounds: { minY: number; maxY: number; minGapPx?: number }
): Record<string, number> {
  const minGap = bounds.minGapPx ?? 14;
  const sorted = [...items].sort((a, b) => a.targetY - b.targetY);
  const resolved: Array<{ id: string; y: number }> = [];

  for (const item of sorted) {
    let y = clamp(item.targetY, bounds.minY, bounds.maxY);
    if (resolved.length > 0) {
      const prev = resolved[resolved.length - 1];
      if (y - prev.y < minGap) {
        y = Math.min(bounds.maxY, prev.y + minGap);
      }
    }
    resolved.push({ id: item.id, y });
  }

  for (let i = resolved.length - 2; i >= 0; i -= 1) {
    const next = resolved[i + 1];
    if (next.y - resolved[i].y < minGap) {
      resolved[i].y = Math.max(bounds.minY, next.y - minGap);
    }
  }

  return Object.fromEntries(resolved.map((item) => [item.id, item.y]));
}

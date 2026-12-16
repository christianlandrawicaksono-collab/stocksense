export interface RsiPoint {
  time: string | number;
  value: number;
}

export interface IndicatorPoint {
  time: string | number;
  value: number;
}

export interface BollingerBandPoint {
  time: string | number;
  middle: number;
  upper: number;
  lower: number;
}

export interface MacdPoint {
  time: string | number;
  macd: number;
  signal: number;
  histogram: number;
}

function extractValidClosePoints(
  points: { time: string | number; close: number }[]
): { time: string | number; close: number }[] {
  if (!points || points.length === 0) return [];
  return points.filter(
    (p) =>
      ((typeof p.time === "string" && p.time.length > 0) ||
        (typeof p.time === "number" && Number.isFinite(p.time))) &&
      Number.isFinite(p.close) &&
      p.close > 0
  );
}

/**
 * Computes Exponential Moving Average (EMA) seeded by the initial SMA over `period` bars.
 */
export function computeEMA(
  points: { time: string | number; close: number }[],
  period: number = 20
): IndicatorPoint[] {
  const safePeriod = Math.max(2, Math.floor(period));
  const valid = extractValidClosePoints(points);
  if (valid.length < safePeriod) return [];

  let sum = 0;
  for (let i = 0; i < safePeriod; i += 1) {
    sum += valid[i].close;
  }

  let ema = sum / safePeriod;
  const k = 2 / (safePeriod + 1);
  const result: IndicatorPoint[] = [
    {
      time: valid[safePeriod - 1].time,
      value: Number(ema.toFixed(2)),
    },
  ];

  for (let i = safePeriod; i < valid.length; i += 1) {
    ema = (valid[i].close - ema) * k + ema;
    result.push({
      time: valid[i].time,
      value: Number(ema.toFixed(2)),
    });
  }

  return result;
}

/**
 * Computes Bollinger Bands (middle SMA, upper/lower ± stdDevMultiplier * σ).
 */
export function computeBollingerBands(
  points: { time: string | number; close: number }[],
  period: number = 20,
  stdDevMultiplier: number = 2
): BollingerBandPoint[] {
  const safePeriod = Math.max(2, Math.floor(period));
  const mult = Number.isFinite(stdDevMultiplier) && stdDevMultiplier > 0 ? stdDevMultiplier : 2;
  const valid = extractValidClosePoints(points);
  if (valid.length < safePeriod) return [];

  const result: BollingerBandPoint[] = [];
  for (let i = safePeriod - 1; i < valid.length; i += 1) {
    let sum = 0;
    for (let j = i - safePeriod + 1; j <= i; j += 1) {
      sum += valid[j].close;
    }
    const mean = sum / safePeriod;

    let sqDiffSum = 0;
    for (let j = i - safePeriod + 1; j <= i; j += 1) {
      const diff = valid[j].close - mean;
      sqDiffSum += diff * diff;
    }
    const stdDev = Math.sqrt(sqDiffSum / safePeriod);
    const band = stdDev * mult;

    result.push({
      time: valid[i].time,
      middle: Number(mean.toFixed(2)),
      upper: Number((mean + band).toFixed(2)),
      lower: Number(Math.max(0, mean - band).toFixed(2)),
    });
  }

  return result;
}

/**
 * Computes Moving Average Convergence Divergence (MACD 12, 26, 9 by default).
 * Returns aligned points starting once both slow EMA and signal EMA are initialized.
 */
export function computeMACD(
  points: { time: string | number; close: number }[],
  fastPeriod: number = 12,
  slowPeriod: number = 26,
  signalPeriod: number = 9
): MacdPoint[] {
  const fast = Math.max(2, Math.floor(fastPeriod));
  const slow = Math.max(fast + 1, Math.floor(slowPeriod));
  const signalLen = Math.max(2, Math.floor(signalPeriod));
  const valid = extractValidClosePoints(points);
  if (valid.length < slow + signalLen - 1) return [];

  const fastK = 2 / (fast + 1);
  const slowK = 2 / (slow + 1);
  const signalK = 2 / (signalLen + 1);

  let fastSum = 0;
  for (let i = 0; i < fast; i += 1) fastSum += valid[i].close;
  let fastEma = fastSum / fast;
  const fastValues = new Array<number>(valid.length).fill(NaN);
  fastValues[fast - 1] = fastEma;
  for (let i = fast; i < valid.length; i += 1) {
    fastEma = (valid[i].close - fastEma) * fastK + fastEma;
    fastValues[i] = fastEma;
  }

  let slowSum = 0;
  for (let i = 0; i < slow; i += 1) slowSum += valid[i].close;
  let slowEma = slowSum / slow;
  const macdSeries: { time: string | number; value: number }[] = [
    { time: valid[slow - 1].time, value: fastValues[slow - 1] - slowEma },
  ];
  for (let i = slow; i < valid.length; i += 1) {
    slowEma = (valid[i].close - slowEma) * slowK + slowEma;
    macdSeries.push({ time: valid[i].time, value: fastValues[i] - slowEma });
  }

  if (macdSeries.length < signalLen) return [];

  let sigSum = 0;
  for (let i = 0; i < signalLen; i += 1) sigSum += macdSeries[i].value;
  let sigEma = sigSum / signalLen;

  const result: MacdPoint[] = [
    {
      time: macdSeries[signalLen - 1].time,
      macd: Number(macdSeries[signalLen - 1].value.toFixed(2)),
      signal: Number(sigEma.toFixed(2)),
      histogram: Number((macdSeries[signalLen - 1].value - sigEma).toFixed(2)),
    },
  ];

  for (let i = signalLen; i < macdSeries.length; i += 1) {
    sigEma = (macdSeries[i].value - sigEma) * signalK + sigEma;
    const mVal = macdSeries[i].value;
    result.push({
      time: macdSeries[i].time,
      macd: Number(mVal.toFixed(2)),
      signal: Number(sigEma.toFixed(2)),
      histogram: Number((mVal - sigEma).toFixed(2)),
    });
  }

  return result;
}

/**
 * Computes Wilder's Relative Strength Index (RSI) from sorted OHLC close points.
 * Standard default period is 14 bars. Returns points aligned from index `period` onward.
 */
export function computeRSI(
  points: { time: string | number; close: number }[],
  period: number = 14
): RsiPoint[] {
  const safePeriod = Math.max(2, Math.floor(period));
  if (!points || points.length <= safePeriod) return [];

  const valid = extractValidClosePoints(points);
  if (valid.length <= safePeriod) return [];

  const toRsi = (avgGain: number, avgLoss: number): number => {
    if (avgLoss === 0 && avgGain === 0) return 50;
    if (avgLoss === 0) return 100;
    if (avgGain === 0) return 0;
    const rs = avgGain / avgLoss;
    return Math.min(100, Math.max(0, 100 - 100 / (1 + rs)));
  };

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= safePeriod; i += 1) {
    const diff = valid[i].close - valid[i - 1].close;
    if (diff > 0) gainSum += diff;
    else if (diff < 0) lossSum += Math.abs(diff);
  }

  let avgGain = gainSum / safePeriod;
  let avgLoss = lossSum / safePeriod;

  const result: RsiPoint[] = [
    {
      time: valid[safePeriod].time,
      value: Number(toRsi(avgGain, avgLoss).toFixed(2)),
    },
  ];

  for (let i = safePeriod + 1; i < valid.length; i += 1) {
    const diff = valid[i].close - valid[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (safePeriod - 1) + gain) / safePeriod;
    avgLoss = (avgLoss * (safePeriod - 1) + loss) / safePeriod;
    result.push({
      time: valid[i].time,
      value: Number(toRsi(avgGain, avgLoss).toFixed(2)),
    });
  }

  return result;
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  midPrice: number;
  totalVolume: number;
  upVolume: number;
  downVolume: number;
  sharePct: number;
}

export interface VolumeProfileResult {
  bins: VolumeProfileBin[];
  minPrice: number;
  maxPrice: number;
  pocPrice: number;
  vahPrice: number;
  valPrice: number;
  maxBinVolume: number;
  totalVolume: number;
}

/**
 * Menghitung distribusi Volume Profile (POC, VAH, VAL Value Area 70%) dari bar OHLCV terlihat.
 */
export function computeVisibleVolumeProfile(
  points: readonly {
    time: string | number;
    open?: number;
    high?: number;
    low?: number;
    close: number;
    volume?: number;
  }[],
  bins: number = 24
): VolumeProfileResult | null {
  if (!points || points.length === 0) return null;

  const bars = points.filter(
    (p) =>
      Number.isFinite(p.close) &&
      p.close > 0 &&
      typeof p.volume === "number" &&
      Number.isFinite(p.volume) &&
      p.volume > 0
  );
  if (bars.length === 0) return null;

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let totalVolume = 0;
  let totalUp = 0;
  let totalDown = 0;

  for (const bar of bars) {
    const low = Math.min(bar.low ?? bar.close, bar.high ?? bar.close, bar.close);
    const high = Math.max(bar.low ?? bar.close, bar.high ?? bar.close, bar.close);
    if (low < minPrice) minPrice = low;
    if (high > maxPrice) maxPrice = high;
    const vol = bar.volume ?? 0;
    totalVolume += vol;
    if (bar.close >= (bar.open ?? bar.close)) totalUp += vol;
    else totalDown += vol;
  }

  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice) || totalVolume <= 0) {
    return null;
  }

  const range = maxPrice - minPrice;
  if (range <= 1e-6) {
    return {
      bins: [
        {
          priceLow: minPrice,
          priceHigh: maxPrice,
          midPrice: minPrice,
          totalVolume,
          upVolume: totalUp,
          downVolume: totalDown,
          sharePct: 100,
        },
      ],
      minPrice,
      maxPrice,
      pocPrice: minPrice,
      vahPrice: maxPrice,
      valPrice: minPrice,
      maxBinVolume: totalVolume,
      totalVolume,
    };
  }

  const safeBins = Math.max(4, Math.min(48, Math.floor(bins)));
  const step = range / safeBins;
  const upArr = new Array<number>(safeBins).fill(0);
  const downArr = new Array<number>(safeBins).fill(0);

  for (const bar of bars) {
    const vol = bar.volume ?? 0;
    const low = Math.min(bar.low ?? bar.close, bar.high ?? bar.close, bar.close);
    const high = Math.max(bar.low ?? bar.close, bar.high ?? bar.close, bar.close);
    const isUp = bar.close >= (bar.open ?? bar.close);
    const target = isUp ? upArr : downArr;

    const span = high - low;
    if (span <= 1e-6) {
      const idx = Math.max(0, Math.min(safeBins - 1, Math.floor((bar.close - minPrice) / step)));
      target[idx] += vol;
      continue;
    }

    const startIdx = Math.max(0, Math.min(safeBins - 1, Math.floor((low - minPrice) / step)));
    const endIdx = Math.max(
      startIdx,
      Math.min(safeBins - 1, Math.floor((high - minPrice - 1e-9) / step))
    );

    let overlapSum = 0;
    const overlaps: number[] = [];
    for (let idx = startIdx; idx <= endIdx; idx += 1) {
      const bLow = minPrice + idx * step;
      const bHigh = idx === safeBins - 1 ? maxPrice : bLow + step;
      const ov = Math.max(0, Math.min(high, bHigh) - Math.max(low, bLow));
      overlaps.push(ov);
      overlapSum += ov;
    }

    if (overlapSum <= 0) {
      target[startIdx] += vol;
    } else {
      for (let k = 0; k < overlaps.length; k += 1) {
        target[startIdx + k] += (vol * overlaps[k]) / overlapSum;
      }
    }
  }

  const binList: VolumeProfileBin[] = [];
  let maxBinVolume = 0;
  let pocIdx = 0;

  for (let idx = 0; idx < safeBins; idx += 1) {
    const bLow = minPrice + idx * step;
    const bHigh = idx === safeBins - 1 ? maxPrice : bLow + step;
    const up = upArr[idx];
    const down = downArr[idx];
    const binVol = up + down;
    if (binVol > maxBinVolume) {
      maxBinVolume = binVol;
      pocIdx = idx;
    }
    binList.push({
      priceLow: Number(bLow.toFixed(2)),
      priceHigh: Number(bHigh.toFixed(2)),
      midPrice: Number(((bLow + bHigh) / 2).toFixed(2)),
      totalVolume: binVol,
      upVolume: up,
      downVolume: down,
      sharePct: Number(((binVol / totalVolume) * 100).toFixed(2)),
    });
  }

  // Value Area 70%: ekspansi dua arah dari POC ke bucket tetangga bervolume lebih besar
  let lo = pocIdx;
  let hi = pocIdx;
  let vaVolume = binList[pocIdx].totalVolume;
  const targetVa = totalVolume * 0.7;

  while (vaVolume < targetVa && (lo > 0 || hi < safeBins - 1)) {
    const downCandidate = lo > 0 ? binList[lo - 1].totalVolume : -1;
    const upCandidate = hi < safeBins - 1 ? binList[hi + 1].totalVolume : -1;

    if (upCandidate >= downCandidate && hi < safeBins - 1) {
      hi += 1;
      vaVolume += binList[hi].totalVolume;
    } else if (lo > 0) {
      lo -= 1;
      vaVolume += binList[lo].totalVolume;
    } else {
      break;
    }
  }

  return {
    bins: binList,
    minPrice: Number(minPrice.toFixed(2)),
    maxPrice: Number(maxPrice.toFixed(2)),
    pocPrice: binList[pocIdx].midPrice,
    vahPrice: binList[hi].priceHigh,
    valPrice: binList[lo].priceLow,
    maxBinVolume,
    totalVolume,
  };
}

export type ChartEventMarkerKind = "DIVIDEND" | "EARNINGS" | "RUPS" | "RIGHT_ISSUE" | "NEWS";
export type ChartEventShortCode = "D" | "E" | "R" | "H" | "N";

export interface ChartEventMarkerDetail {
  kind: ChartEventMarkerKind;
  shortCode: ChartEventShortCode;
  title: string;
  summary?: string;
  sourceUrl?: string;
  amountRp?: number;
}

export interface ChartEventMarkerItem {
  time: string | number;
  kind: ChartEventMarkerKind;
  shortCode: ChartEventShortCode;
  color: string;
  position: "aboveBar" | "belowBar";
  shape: "circle" | "arrowDown" | "arrowUp" | "square";
  text?: string;
  events: ChartEventMarkerDetail[];
}

export interface ChartMarkerCatalystInput {
  id: string;
  kind: string;
  title: string;
  dateIso: string;
  summary?: string;
  sourceUrl?: string;
}

export interface ChartMarkerNewsInput {
  id: string;
  title: string;
  publishedAt: string;
  publisher?: string;
  link?: string;
  sentiment?: string;
}

const CHART_EVENT_STYLE: Record<
  ChartEventMarkerKind,
  {
    shortCode: ChartEventShortCode;
    color: string;
    position: "aboveBar" | "belowBar";
    shape: "circle" | "arrowDown" | "arrowUp" | "square";
    priority: number;
  }
> = {
  DIVIDEND: { shortCode: "D", color: "#F59E0B", position: "aboveBar", shape: "circle", priority: 5 },
  RIGHT_ISSUE: { shortCode: "H", color: "#F43F5E", position: "aboveBar", shape: "square", priority: 4 },
  EARNINGS: { shortCode: "E", color: "#2DD4BF", position: "belowBar", shape: "arrowUp", priority: 3 },
  RUPS: { shortCode: "R", color: "#A855F7", position: "aboveBar", shape: "circle", priority: 2 },
  NEWS: { shortCode: "N", color: "#38BDF8", position: "belowBar", shape: "circle", priority: 1 },
};

function toWibDateOnly(raw: string | number): string | null {
  try {
    if (typeof raw === "string") {
      const m = raw.trim().match(/^(\d{4}-\d{2}-\d{2})/);
      if (m && raw.trim().length === 10) return m[1];
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) return null;
      return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Jakarta",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(d);
    }
    const d = new Date(raw * 1000);
    if (Number.isNaN(d.getTime())) return null;
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(d);
  } catch {
    return null;
  }
}

function dateKeyToEpochDay(dateKey: string): number {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return Math.floor(d.getTime() / 86_400_000);
}

function mapCatalystKindToChartKind(rawKind: string): ChartEventMarkerKind {
  const upper = rawKind.toUpperCase();
  if (upper === "DIVIDEND") return "DIVIDEND";
  if (upper === "EARNINGS") return "EARNINGS";
  if (upper === "RUPS") return "RUPS";
  if (upper === "RIGHT_ISSUE") return "RIGHT_ISSUE";
  return "NEWS";
}

/**
 * Menggabungkan Dividen, Katalis (Laba/RUPS/HMETD), dan Berita RSS ke marker chart v5 terurut ascending.
 */
export function buildChartEventMarkers(
  points: readonly { time: string | number; dividend?: number }[],
  catalysts: readonly ChartMarkerCatalystInput[] = [],
  liveNews: readonly ChartMarkerNewsInput[] = [],
  options?: { maxNewsMarkers?: number }
): ChartEventMarkerItem[] {
  if (!points || points.length === 0) return [];

  const sortedBars = [...points].sort((a, b) =>
    typeof a.time === "number" && typeof b.time === "number"
      ? a.time - b.time
      : String(a.time).localeCompare(String(b.time))
  );

  const dateToBarTime = new Map<string, string | number>();
  const dayIndexEntries: { day: number; dateKey: string; time: string | number }[] = [];

  for (const bar of sortedBars) {
    const dateKey = toWibDateOnly(bar.time);
    if (!dateKey) continue;
    if (!dateToBarTime.has(dateKey)) {
      dateToBarTime.set(dateKey, bar.time);
      dayIndexEntries.push({ day: dateKeyToEpochDay(dateKey), dateKey, time: bar.time });
    }
  }

  if (dayIndexEntries.length === 0) return [];
  const firstDay = dayIndexEntries[0].day;
  const lastDay = dayIndexEntries[dayIndexEntries.length - 1].day;

  const resolveBarTime = (rawDate: string): string | number | null => {
    const dk = toWibDateOnly(rawDate);
    if (!dk) return null;
    const exact = dateToBarTime.get(dk);
    if (exact !== undefined) return exact;

    const targetDay = dateKeyToEpochDay(dk);
    if (targetDay < firstDay - 3 || targetDay > lastDay + 2) return null;

    let bestTime: string | number | null = null;
    let bestDiff = Infinity;
    for (const entry of dayIndexEntries) {
      const diff = Math.abs(entry.day - targetDay);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestTime = entry.time;
      }
    }
    return bestDiff <= 6 ? bestTime : null;
  };

  const bucket = new Map<string, { time: string | number; details: ChartEventMarkerDetail[] }>();
  const pushDetail = (barTime: string | number, detail: ChartEventMarkerDetail) => {
    const key = String(barTime);
    const existing = bucket.get(key);
    if (existing) {
      const dup = existing.details.some(
        (d) => d.kind === detail.kind && d.title === detail.title
      );
      if (!dup) existing.details.push(detail);
    } else {
      bucket.set(key, { time: barTime, details: [detail] });
    }
  };

  // 1. Dividen bawaan dari OHLCV bar
  for (const bar of sortedBars) {
    if (bar.dividend && bar.dividend > 0) {
      pushDetail(bar.time, {
        kind: "DIVIDEND",
        shortCode: "D",
        title: `Dividen Tunai Rp ${bar.dividend.toLocaleString("id-ID")}/lbr`,
        amountRp: bar.dividend,
      });
    }
  }

  // 2. Katalis korporasi terjadwal / kalender
  for (const cat of catalysts) {
    const barTime = resolveBarTime(cat.dateIso);
    if (barTime === null) continue;
    const mappedKind = mapCatalystKindToChartKind(cat.kind);
    pushDetail(barTime, {
      kind: mappedKind,
      shortCode: CHART_EVENT_STYLE[mappedKind].shortCode,
      title: cat.title,
      summary: cat.summary,
      sourceUrl: cat.sourceUrl,
    });
  }

  // 3. Berita RSS terkait (dibatasi agar kanvas tetap bersih)
  const maxNews = options?.maxNewsMarkers ?? 8;
  let addedNewsDays = 0;
  const newsDaysUsed = new Set<string>();
  const sortedNews = [...liveNews].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt)
  );
  for (const item of sortedNews) {
    const barTime = resolveBarTime(item.publishedAt);
    if (barTime === null) continue;
    const tKey = String(barTime);
    if (!newsDaysUsed.has(tKey)) {
      if (addedNewsDays >= maxNews) continue;
      newsDaysUsed.add(tKey);
      addedNewsDays += 1;
    }
    pushDetail(barTime, {
      kind: "NEWS",
      shortCode: "N",
      title: item.title,
      summary: item.publisher,
      sourceUrl: item.link,
    });
  }

  return Array.from(bucket.values())
    .sort((a, b) =>
      typeof a.time === "number" && typeof b.time === "number"
        ? a.time - b.time
        : String(a.time).localeCompare(String(b.time))
    )
    .map((entry) => {
      const sortedDetails = [...entry.details].sort(
        (a, b) => CHART_EVENT_STYLE[b.kind].priority - CHART_EVENT_STYLE[a.kind].priority
      );
      const lead = sortedDetails[0];
      const style = CHART_EVENT_STYLE[lead.kind];
      const text =
        lead.kind === "DIVIDEND"
          ? undefined
          : sortedDetails.length > 1
          ? `${style.shortCode}+`
          : style.shortCode;

      return {
        time: entry.time,
        kind: lead.kind,
        shortCode: style.shortCode,
        color: style.color,
        position: style.position,
        shape: style.shape,
        text,
        events: sortedDetails,
      };
    });
}

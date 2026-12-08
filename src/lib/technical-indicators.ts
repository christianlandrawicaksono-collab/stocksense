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

import { HistoryRange, MarketHistoryPoint } from "@/lib/market-data";

export interface LiveQuoteInput {
  price: number;
  open?: number;
  dayHigh?: number;
  dayLow?: number;
  marketState?: "OPEN" | "CLOSED";
  isFallback?: boolean;
}

export interface LiveCandleUpdate {
  point: MarketHistoryPoint;
  isNewBar: boolean;
}

/**
 * Mengonversi epoch ms ke tanggal lokal Jakarta (WIB, UTC+7) dalam format "YYYY-MM-DD".
 */
export function toWibDateStringFromMs(epochMs: number): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(epochMs));
}

/**
 * Membulatkan timestamp UNIX detik ke bucket candle 15 menit (kelipatan 900 detik).
 */
export function alignTo15mBucketUnix(unixSec: number): number {
  return Math.floor(unixSec / 900) * 900;
}

/**
 * Menghitung bar candlestick/line terkini dengan menggabungkan tick quote terbaru
 * ke seri historis tanpa merusak bentuk candle historis atau menciptakan bar palsu.
 * Mengembalikan `null` jika quote tidak valid, fallback, atau selisih terlalu ekstrem (>35%).
 */
export function computeLiveCandleBar(params: {
  points: readonly MarketHistoryPoint[];
  timeframe: HistoryRange;
  liveQuote: LiveQuoteInput | null | undefined;
  nowUnixSec?: number;
  todayWib?: string;
}): LiveCandleUpdate | null {
  const { points, timeframe, liveQuote } = params;
  if (!points || points.length === 0) return null;
  if (!liveQuote || liveQuote.isFallback) return null;
  if (!Number.isFinite(liveQuote.price) || liveQuote.price <= 0) return null;

  const lastPoint = points[points.length - 1];
  if (!lastPoint || !Number.isFinite(lastPoint.close) || lastPoint.close <= 0) return null;

  // Jaga konsistensi: hindari tarikan wick ekstrem akibat data split/ilustrasi
  const diffRatio = Math.abs(liveQuote.price - lastPoint.close) / liveQuote.price;
  if (!Number.isFinite(diffRatio) || diffRatio > 0.35) return null;

  const nowUnixSec = params.nowUnixSec ?? Math.floor(Date.now() / 1000);
  const marketOpen = liveQuote.marketState === "OPEN";
  const price = liveQuote.price;

  // 1. Mode Intraday 15 Menit (time: UNIX timestamp detik)
  if (timeframe === "15m" || typeof lastPoint.time === "number") {
    if (typeof lastPoint.time !== "number") return null;

    const currentBucket = alignTo15mBucketUnix(nowUnixSec);
    const sameWibDay =
      toWibDateStringFromMs(currentBucket * 1000) === toWibDateStringFromMs(lastPoint.time * 1000);

    // Hanya buat candle 15m baru jika bursa buka, bucket sudah maju, dan masih di hari perdagangan WIB yang sama
    // (atau gap wajar sesi bursa <= 6 jam)
    if (
      marketOpen &&
      currentBucket > lastPoint.time &&
      (sameWibDay || currentBucket - lastPoint.time <= 6 * 3600)
    ) {
      const open = lastPoint.close;
      return {
        isNewBar: true,
        point: {
          time: currentBucket,
          open,
          high: Math.max(open, price),
          low: Math.min(open, price),
          close: price,
          volume: 0,
        },
      };
    }

    // Perbarui bar 15m terakhir yang sedang berjalan
    const baseOpen = lastPoint.open > 0 ? lastPoint.open : price;
    return {
      isNewBar: false,
      point: {
        ...lastPoint,
        open: baseOpen,
        high: Math.max(lastPoint.high, price),
        low: Math.min(lastPoint.low, price),
        close: price,
      },
    };
  }

  // 2. Mode Daily / Weekly (time: "YYYY-MM-DD")
  if (typeof lastPoint.time !== "string") return null;

  const todayDateStr = params.todayWib ?? toWibDateStringFromMs(nowUnixSec * 1000);
  const isWeekly = timeframe === "5Th" || timeframe === "Semua";

  const quotedHigh =
    liveQuote.dayHigh && Number.isFinite(liveQuote.dayHigh) && liveQuote.dayHigh > 0
      ? liveQuote.dayHigh
      : price;
  const quotedLow =
    liveQuote.dayLow && Number.isFinite(liveQuote.dayLow) && liveQuote.dayLow > 0
      ? liveQuote.dayLow
      : price;

  if (isWeekly) {
    // Pada grafik mingguan, Yahoo menandai bar minggu aktif di awal minggu (Senin).
    // Jika selisih hari dari bar terakhir < 6 hari, update bar minggu berjalan alih-alih membuat bar tengah minggu.
    const lastMs = Date.parse(lastPoint.time);
    const todayMs = Date.parse(todayDateStr);
    const dayDiff = Number.isFinite(lastMs) && Number.isFinite(todayMs) ? (todayMs - lastMs) / 86_400_000 : 0;

    if (dayDiff >= 7 && marketOpen) {
      const open = liveQuote.open && liveQuote.open > 0 ? liveQuote.open : lastPoint.close;
      return {
        isNewBar: true,
        point: {
          time: todayDateStr,
          open,
          high: Math.max(open, price, quotedHigh),
          low: Math.min(open, price, quotedLow),
          close: price,
          volume: 0,
        },
      };
    }

    return {
      isNewBar: false,
      point: {
        ...lastPoint,
        high: Math.max(lastPoint.high, price, quotedHigh),
        low: Math.min(lastPoint.low, price, quotedLow),
        close: price,
      },
    };
  }

  // Mode Harian (Daily): jika sudah masuk hari bursa baru & bursa sedang buka, buat bar hari ini
  if (todayDateStr > lastPoint.time && marketOpen) {
    const open = liveQuote.open && liveQuote.open > 0 ? liveQuote.open : lastPoint.close;
    return {
      isNewBar: true,
      point: {
        time: todayDateStr,
        open,
        high: Math.max(open, price, quotedHigh),
        low: Math.min(open, price, quotedLow),
        close: price,
        volume: 0,
      },
    };
  }

  // Bar hari ini sudah ada di data historis -> perbarui O/H/L/C in-place
  if (todayDateStr === lastPoint.time) {
    const baseOpen =
      lastPoint.open > 0
        ? lastPoint.open
        : liveQuote.open && liveQuote.open > 0
        ? liveQuote.open
        : price;
    return {
      isNewBar: false,
      point: {
        ...lastPoint,
        open: baseOpen,
        high: Math.max(lastPoint.high, price, quotedHigh),
        low: Math.min(lastPoint.low, price, quotedLow),
        close: price,
      },
    };
  }

  return null;
}

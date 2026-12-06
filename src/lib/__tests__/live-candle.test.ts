import { describe, expect, it } from "vitest";
import { alignTo15mBucketUnix, computeLiveCandleBar, toWibDateStringFromMs } from "@/lib/live-candle";
import type { MarketHistoryPoint } from "@/lib/market-data";

describe("live-candle merge engine", () => {
  it("aligns unix seconds down to 15-minute (900s) buckets", () => {
    expect(alignTo15mBucketUnix(1_765_000_000)).toBe(Math.floor(1_765_000_000 / 900) * 900);
    expect(alignTo15mBucketUnix(905)).toBe(900);
    expect(alignTo15mBucketUnix(1800)).toBe(1800);
  });

  it("updates active 15m candle in-place within the same bucket", () => {
    // 2026-12-04 09:30:00 WIB = 02:30:00 UTC
    const bucket = Math.floor(Date.parse("2026-12-04T02:30:00Z") / 1000);
    const points: MarketHistoryPoint[] = [
      { time: bucket - 900, open: 388, high: 392, low: 386, close: 390, volume: 120_000 },
      { time: bucket, open: 390, high: 394, low: 388, close: 392, volume: 85_000 },
    ];

    const res = computeLiveCandleBar({
      points,
      timeframe: "15m",
      nowUnixSec: bucket + 420,
      liveQuote: { price: 398, marketState: "OPEN" },
    });

    expect(res).not.toBeNull();
    expect(res?.isNewBar).toBe(false);
    expect(res?.point).toEqual({
      time: bucket,
      open: 390,
      high: 398,
      low: 388,
      close: 398,
      volume: 85_000,
    });
  });

  it("rolls over to a new 15m candle when market is OPEN and bucket advances on same WIB day", () => {
    const bucket = Math.floor(Date.parse("2026-12-04T02:30:00Z") / 1000);
    const points: MarketHistoryPoint[] = [
      { time: bucket, open: 390, high: 394, low: 388, close: 392, volume: 85_000 },
    ];

    const res = computeLiveCandleBar({
      points,
      timeframe: "15m",
      nowUnixSec: bucket + 960, // masuk bucket 09:45 WIB
      liveQuote: { price: 396, marketState: "OPEN" },
    });

    expect(res).not.toBeNull();
    expect(res?.isNewBar).toBe(true);
    expect(res?.point.time).toBe(bucket + 900);
    expect(res?.point.open).toBe(392);
    expect(res?.point.high).toBe(396);
    expect(res?.point.low).toBe(392);
    expect(res?.point.close).toBe(396);
  });

  it("does not fabricate a new 15m bar when market is CLOSED", () => {
    const bucket = Math.floor(Date.parse("2026-12-04T09:00:00Z") / 1000); // 16:00 WIB tutup
    const points: MarketHistoryPoint[] = [
      { time: bucket, open: 390, high: 394, low: 388, close: 390, volume: 85_000 },
    ];

    const res = computeLiveCandleBar({
      points,
      timeframe: "15m",
      nowUnixSec: bucket + 3600,
      liveQuote: { price: 392, marketState: "CLOSED" },
    });

    expect(res).not.toBeNull();
    expect(res?.isNewBar).toBe(false);
    expect(res?.point.time).toBe(bucket);
    expect(res?.point.close).toBe(392);
    expect(res?.point.high).toBe(394);
  });

  it("creates today's daily candle when market opens on a new WIB date and patches same-day candle", () => {
    const dailyPoints: MarketHistoryPoint[] = [
      { time: "2026-12-03", open: 9000, high: 9100, low: 8950, close: 9050, volume: 2_000_000 },
    ];

    const newDay = computeLiveCandleBar({
      points: dailyPoints,
      timeframe: "3Bl",
      todayWib: "2026-12-04",
      liveQuote: {
        price: 9125,
        open: 9075,
        dayHigh: 9150,
        dayLow: 9025,
        marketState: "OPEN",
      },
    });
    expect(newDay?.isNewBar).toBe(true);
    expect(newDay?.point).toEqual({
      time: "2026-12-04",
      open: 9075,
      high: 9150,
      low: 9025,
      close: 9125,
      volume: 0,
    });

    const sameDay = computeLiveCandleBar({
      points: [
        ...dailyPoints,
        { time: "2026-12-04", open: 9075, high: 9125, low: 9025, close: 9100, volume: 1_500_000 },
      ],
      timeframe: "3Bl",
      todayWib: "2026-12-04",
      liveQuote: {
        price: 9200,
        dayHigh: 9225,
        dayLow: 9025,
        marketState: "OPEN",
      },
    });
    expect(sameDay?.isNewBar).toBe(false);
    expect(sameDay?.point.high).toBe(9225);
    expect(sameDay?.point.close).toBe(9200);
    expect(sameDay?.point.volume).toBe(1_500_000);
  });

  it("updates weekly candle in-place mid-week instead of spawning duplicate mid-week bars", () => {
    const weekly: MarketHistoryPoint[] = [
      { time: "2026-11-30", open: 8900, high: 9100, low: 8850, close: 9000, volume: 10_000_000 },
    ];
    const midWeek = computeLiveCandleBar({
      points: weekly,
      timeframe: "Semua",
      todayWib: "2026-12-03",
      liveQuote: { price: 9175, dayHigh: 9200, dayLow: 9000, marketState: "OPEN" },
    });
    expect(midWeek?.isNewBar).toBe(false);
    expect(midWeek?.point.time).toBe("2026-11-30");
    expect(midWeek?.point.high).toBe(9200);
    expect(midWeek?.point.close).toBe(9175);
  });

  it("rejects fallback quotes, non-positive prices, and extreme >35% divergence", () => {
    const pts: MarketHistoryPoint[] = [
      { time: "2026-12-04", open: 390, high: 396, low: 388, close: 390, volume: 1_000_000 },
    ];
    expect(
      computeLiveCandleBar({
        points: pts,
        timeframe: "3Bl",
        todayWib: "2026-12-04",
        liveQuote: { price: 395, isFallback: true },
      })
    ).toBeNull();
    expect(
      computeLiveCandleBar({
        points: pts,
        timeframe: "3Bl",
        todayWib: "2026-12-04",
        liveQuote: { price: 0 },
      })
    ).toBeNull();
    expect(
      computeLiveCandleBar({
        points: pts,
        timeframe: "3Bl",
        todayWib: "2026-12-04",
        liveQuote: { price: 900 },
      })
    ).toBeNull();
    expect(toWibDateStringFromMs(Date.parse("2026-12-04T02:00:00Z"))).toBe("2026-12-04");
  });
});

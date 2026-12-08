import { describe, expect, it } from "vitest";
import {
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
} from "@/lib/technical-indicators";

describe("technical-indicators (computeRSI)", () => {
  it("returns empty array when insufficient points exist for period + 1", () => {
    const pts = Array.from({ length: 14 }, (_, idx) => ({
      time: `2026-01-${String(idx + 1).padStart(2, "0")}`,
      close: 5000 + idx * 10,
    }));
    expect(computeRSI(pts, 14)).toEqual([]);
  });

  it("returns 100 on monotonic gains, 0 on monotonic losses, and 50 on flat series", () => {
    const up = Array.from({ length: 18 }, (_, idx) => ({
      time: `2026-01-${String(idx + 1).padStart(2, "0")}`,
      close: 1000 + idx * 50,
    }));
    const upRsi = computeRSI(up, 14);
    expect(upRsi).toHaveLength(4);
    expect(upRsi.every((p) => p.value === 100)).toBe(true);

    const down = Array.from({ length: 18 }, (_, idx) => ({
      time: `2026-01-${String(idx + 1).padStart(2, "0")}`,
      close: 5000 - idx * 50,
    }));
    const downRsi = computeRSI(down, 14);
    expect(downRsi.every((p) => p.value === 0)).toBe(true);

    const flat = Array.from({ length: 16 }, (_, idx) => ({
      time: `2026-01-${String(idx + 1).padStart(2, "0")}`,
      close: 4200,
    }));
    const flatRsi = computeRSI(flat, 14);
    expect(flatRsi.every((p) => p.value === 50)).toBe(true);
  });

  it("computes standard Wilder RSI bounded inside [0, 100] on mixed price swings", () => {
    const closes = [
      44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08,
      45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64,
    ];
    const pts = closes.map((close, idx) => ({
      time: `2026-02-${String(idx + 1).padStart(2, "0")}`,
      close,
    }));

    const rsi = computeRSI(pts, 14);
    expect(rsi).toHaveLength(closes.length - 14);
    expect(rsi[0].value).toBeCloseTo(70.46, 1);
    expect(rsi.every((p) => p.value >= 0 && p.value <= 100)).toBe(true);
  });
});

describe("technical-indicators (EMA, Bollinger Bands, MACD)", () => {
  it("computes EMA seeded by initial SMA and responds faster than flat mean on jump", () => {
    const pts = Array.from({ length: 25 }, (_, i) => ({
      time: `2026-03-${String(i + 1).padStart(2, "0")}`,
      close: i < 20 ? 1000 : 1200,
    }));
    expect(computeEMA(pts.slice(0, 10), 20)).toEqual([]);

    const ema = computeEMA(pts, 20);
    expect(ema).toHaveLength(6);
    expect(ema[0].value).toBe(1000);
    // First bar after jump: 1000 + (1200 - 1000) * (2 / 21) = 1019.05
    expect(ema[1].value).toBeCloseTo(1019.05, 1);
    expect(ema[ema.length - 1].value).toBeGreaterThan(ema[1].value);
  });

  it("computes Bollinger Bands with upper > middle > lower on volatile series and equal on flat series", () => {
    const flat = Array.from({ length: 22 }, (_, i) => ({
      time: `2026-04-${String(i + 1).padStart(2, "0")}`,
      close: 5000,
    }));
    const flatBb = computeBollingerBands(flat, 20, 2);
    expect(flatBb).toHaveLength(3);
    expect(flatBb[0]).toEqual({ time: "2026-04-20", middle: 5000, upper: 5000, lower: 5000 });

    const swing = Array.from({ length: 25 }, (_, i) => ({
      time: `2026-05-${String(i + 1).padStart(2, "0")}`,
      close: 5000 + (i % 2 === 0 ? 150 : -150),
    }));
    const swingBb = computeBollingerBands(swing, 20, 2);
    expect(swingBb).toHaveLength(6);
    expect(swingBb[0].middle).toBe(5000);
    expect(swingBb[0].upper).toBeCloseTo(5300, 1);
    expect(swingBb[0].lower).toBeCloseTo(4700, 1);
  });

  it("computes MACD (12, 26, 9) with positive momentum on steady uptrend", () => {
    expect(
      computeMACD(
        Array.from({ length: 30 }, (_, i) => ({ time: i + 1, close: 1000 + i * 10 })),
        12,
        26,
        9
      )
    ).toEqual([]);

    const uptrend = Array.from({ length: 50 }, (_, i) => ({
      time: i + 1,
      close: 4000 + i * 35,
    }));
    const macd = computeMACD(uptrend, 12, 26, 9);
    // slow(26) + signal(9) - 1 = 34 minimum points -> 50 - 33 = 17 points
    expect(macd).toHaveLength(17);
    expect(macd[macd.length - 1].macd).toBeGreaterThan(0);
    expect(macd[macd.length - 1].signal).toBeGreaterThan(0);
    expect(macd[macd.length - 1].histogram).toBeCloseTo(
      macd[macd.length - 1].macd - macd[macd.length - 1].signal,
      1
    );
  });
});

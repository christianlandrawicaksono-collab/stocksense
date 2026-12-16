import { describe, expect, it } from "vitest";
import {
  buildChartEventMarkers,
  computeBollingerBands,
  computeEMA,
  computeMACD,
  computeRSI,
  computeVisibleVolumeProfile,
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

describe("technical-indicators (Volume Profile & Chart Event Markers)", () => {
  it("computes visible Volume Profile with POC, 70% Value Area (VAL..VAH), and graceful flat/empty guards", () => {
    expect(computeVisibleVolumeProfile([], 20)).toBeNull();
    expect(
      computeVisibleVolumeProfile([{ time: "2026-01-02", close: 5000, volume: 0 }], 20)
    ).toBeNull();

    const flat = computeVisibleVolumeProfile(
      [
        { time: "2026-01-02", open: 5000, high: 5000, low: 5000, close: 5000, volume: 10_000 },
        { time: "2026-01-03", open: 5000, high: 5000, low: 5000, close: 5000, volume: 5_000 },
      ],
      16
    );
    expect(flat).not.toBeNull();
    expect(flat!.pocPrice).toBe(5000);
    expect(flat!.totalVolume).toBe(15_000);

    // Clustered high volume around 5100..5200 out of 5000..5500
    const bars = [
      { time: "2026-02-02", open: 5000, high: 5080, low: 5000, close: 5060, volume: 1_000_000 },
      { time: "2026-02-03", open: 5100, high: 5220, low: 5090, close: 5200, volume: 8_000_000 },
      { time: "2026-02-04", open: 5180, high: 5210, low: 5100, close: 5120, volume: 7_000_000 },
      { time: "2026-02-05", open: 5220, high: 5500, low: 5220, close: 5480, volume: 2_000_000 },
    ];
    const vp = computeVisibleVolumeProfile(bars, 10);
    expect(vp).not.toBeNull();
    expect(vp!.bins).toHaveLength(10);
    expect(vp!.totalVolume).toBeCloseTo(18_000_000, 0);
    expect(vp!.pocPrice).toBeGreaterThanOrEqual(5050);
    expect(vp!.pocPrice).toBeLessThanOrEqual(5250);
    expect(vp!.valPrice).toBeLessThanOrEqual(vp!.pocPrice);
    expect(vp!.vahPrice).toBeGreaterThanOrEqual(vp!.pocPrice);
  });

  it("merges dividends, catalysts, and news into strictly ascending chart markers", () => {
    const bars = [
      { time: "2026-03-02", dividend: 250 },
      { time: "2026-03-04" },
      { time: "2026-03-06" },
      { time: "2026-03-09" },
    ];

    const markers = buildChartEventMarkers(
      bars,
      [
        { id: "cat-1", kind: "EARNINGS", title: "Rilis Laba FY25", dateIso: "2026-03-06" },
        // Weekend event snaps cleanly within +/-6d onto existing bar
        { id: "cat-2", kind: "RUPS", title: "RUPS Tahunan", dateIso: "2026-03-08" },
        // Distant future catalyst must not fabricate non-existent chart times
        { id: "cat-future", kind: "EARNINGS", title: "Q4 Next Year", dateIso: "2027-02-01" },
      ],
      [
        {
          id: "news-1",
          title: "Ekspansi Pabrik Baru Resmi Beroperasi",
          publishedAt: "2026-03-04T09:15:00.000Z",
          publisher: "Kontan",
          link: "https://example.com/news-1",
        },
        {
          id: "news-same-day",
          title: "Dividen Tunai Cair Hari Ini",
          publishedAt: "2026-03-02T03:00:00.000Z",
          publisher: "CNBC Indonesia",
        },
      ]
    );

    expect(markers).toHaveLength(4);
    expect(markers.map((m) => m.time)).toEqual([
      "2026-03-02",
      "2026-03-04",
      "2026-03-06",
      "2026-03-09",
    ]);
    // 2026-03-02 has both Dividend + News merged with Dividend lead priority
    expect(markers[0].kind).toBe("DIVIDEND");
    expect(markers[0].events).toHaveLength(2);
    expect(markers[1].shortCode).toBe("N");
    expect(markers[2].shortCode).toBe("E");
    expect(markers[3].shortCode).toBe("R");
  });
});

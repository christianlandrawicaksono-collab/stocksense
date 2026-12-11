import { describe, expect, it } from "vitest";
import type { MarketQuote } from "@/lib/market-data";
import {
  evaluatePriceAlerts,
  parsePriceAlertsJson,
  sanitizePriceAlertRules,
  validateAndBuildPriceAlert,
  type PriceAlertRule,
} from "@/lib/price-alerts";

const MOCK_QUOTES: Record<string, MarketQuote> = {
  BBCA: {
    ticker: "BBCA",
    name: "Bank Central Asia Tbk",
    price: 10500,
    change: 350,
    changePercent: 3.45,
    previousClose: 10150,
    lastUpdated: "11 Des 2026, 10:15 WIB",
    marketState: "OPEN",
    volume: 140_000_000,
    avgVolume3M: 60_000_000, // 2.33x spike
  },
  TLKM: {
    ticker: "TLKM",
    name: "Telkom Indonesia Tbk",
    price: 2780,
    change: -110,
    changePercent: -3.81,
    previousClose: 2890,
    lastUpdated: "11 Des 2026, 10:15 WIB",
    marketState: "OPEN",
    volume: 55_000_000,
    avgVolume3M: 70_000_000, // 0.79x normal
  },
};

describe("price-alerts rule builder & evaluator", () => {
  it("validates IDX tickers, snaps price thresholds to BEI ticks, and blocks duplicates", () => {
    const built = validateAndBuildPriceAlert({
      ticker: "bbca",
      condition: "PRICE_ABOVE",
      rawThreshold: 10412,
      note: "Breakout area",
      nowIso: "2026-12-11T03:00:00.000Z",
    });

    expect(built.ok).toBe(true);
    expect(built.wasTickSnapped).toBe(true);
    // Above 5000, IDX tick size is 25 -> 10412 snaps to 10400
    expect(built.rule?.ticker).toBe("BBCA");
    expect(built.rule?.threshold).toBe(10400);

    const dup = validateAndBuildPriceAlert({
      ticker: "BBCA",
      condition: "PRICE_ABOVE",
      rawThreshold: 10400,
      existingRules: built.rule ? [built.rule] : [],
    });
    expect(dup.ok).toBe(false);

    const badTicker = validateAndBuildPriceAlert({
      ticker: "INVALID",
      condition: "CHANGE_PCT_UP",
      rawThreshold: 3,
    });
    expect(badTicker.ok).toBe(false);

    const badVol = validateAndBuildPriceAlert({
      ticker: "BBCA",
      condition: "VOLUME_SPIKE",
      rawThreshold: 0.8,
    });
    expect(badVol.ok).toBe(false);
  });

  it("evaluates price breakout, support breakdown, daily % moves, and volume spikes accurately", () => {
    const rules: PriceAlertRule[] = [
      {
        id: "r1",
        ticker: "BBCA",
        condition: "PRICE_ABOVE",
        threshold: 10400,
        enabled: true,
        createdAt: "2026-12-11T02:00:00Z",
      },
      {
        id: "r2",
        ticker: "BBCA",
        condition: "VOLUME_SPIKE",
        threshold: 2.0,
        enabled: true,
        createdAt: "2026-12-11T02:00:00Z",
      },
      {
        id: "r3",
        ticker: "TLKM",
        condition: "CHANGE_PCT_DOWN",
        threshold: 3.0,
        enabled: true,
        createdAt: "2026-12-11T02:00:00Z",
      },
      {
        id: "r4",
        ticker: "TLKM",
        condition: "PRICE_ABOVE",
        threshold: 3100,
        enabled: true,
        createdAt: "2026-12-11T02:00:00Z",
      },
      {
        id: "r5",
        ticker: "BBCA",
        condition: "CHANGE_PCT_UP",
        threshold: 2.0,
        enabled: false, // paused
        createdAt: "2026-12-11T02:00:00Z",
      },
    ];

    const res = evaluatePriceAlerts(rules, MOCK_QUOTES, "yahoo");

    expect(res.triggered.map((t) => t.rule.id)).toEqual(["r1", "r2", "r3"]);
    expect(res.armed.map((a) => a.id)).toEqual(["r4"]);
    expect(res.paused.map((p) => p.id)).toEqual(["r5"]);
    expect(res.triggered[1].volumeRatio).toBeCloseTo(2.33, 2);
  });

  it("sanitizes persisted alert JSON by stripping malformed entries and duplicate signatures", () => {
    const sanitized = sanitizePriceAlertRules([
      { id: "a", ticker: "bbri", condition: "PRICE_BELOW", threshold: 4512, enabled: true },
      { id: "b", ticker: "BBRI", condition: "PRICE_BELOW", threshold: 4510, enabled: true }, // both snap to 4510 -> deduped
      { id: "c", ticker: "BAD12", condition: "PRICE_ABOVE", threshold: 5000 },
      { id: "d", ticker: "ANTM", condition: "VOLUME_SPIKE", threshold: 0.5 }, // invalid < 1.1
    ]);

    expect(sanitized).toHaveLength(1);
    expect(sanitized[0].ticker).toBe("BBRI");
    expect(sanitized[0].threshold).toBe(4510);

    expect(parsePriceAlertsJson("{bad json")).toEqual([]);
  });
});

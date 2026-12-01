import { describe, expect, it } from "vitest";
import {
  findTriggeredPendingOrders,
  parsePendingOrdersJson,
  validateAndBuildPendingOrder,
} from "../paper-orders";
import { getIdxTickSize } from "../trading-tools";

describe("paper-orders IDX pending Limit / TP / SL engine", () => {
  it("snaps Limit Buy trigger price to official IDX tick fraction and rejects >= market price", () => {
    // 9813 -> tick 25 -> snaps to 9825
    const valid = validateAndBuildPendingOrder({
      ticker: "BBCA",
      kind: "LIMIT_BUY",
      rawTriggerPrice: 9813,
      lots: 5,
      currentPrice: 10450,
      availableCashRp: 50_000_000,
      heldLots: 0,
      existingCount: 0,
    });

    expect(valid.ok).toBe(true);
    expect(valid.wasTickSnapped).toBe(true);
    expect(valid.order!.triggerPrice % getIdxTickSize(valid.order!.triggerPrice)).toBe(0);
    expect(valid.order!.triggerPrice).toBe(9825);

    const invalidHigh = validateAndBuildPendingOrder({
      ticker: "BBCA",
      kind: "LIMIT_BUY",
      rawTriggerPrice: 10500,
      lots: 5,
      currentPrice: 10450,
      availableCashRp: 50_000_000,
      heldLots: 0,
      existingCount: 0,
    });
    expect(invalidHigh.ok).toBe(false);
  });

  it("enforces holdings & directional sanity for Take Profit and Stop Loss orders", () => {
    const noHoldings = validateAndBuildPendingOrder({
      ticker: "BBRI",
      kind: "STOP_LOSS",
      rawTriggerPrice: 4400,
      lots: 5,
      currentPrice: 4720,
      availableCashRp: 10_000_000,
      heldLots: 0,
      existingCount: 0,
    });
    expect(noHoldings.ok).toBe(false);

    const badTp = validateAndBuildPendingOrder({
      ticker: "BBRI",
      kind: "TAKE_PROFIT",
      rawTriggerPrice: 4600,
      lots: 5,
      currentPrice: 4720,
      availableCashRp: 10_000_000,
      heldLots: 10,
      existingCount: 0,
    });
    expect(badTp.ok).toBe(false);

    const goodSl = validateAndBuildPendingOrder({
      ticker: "BBRI",
      kind: "STOP_LOSS",
      rawTriggerPrice: 4400,
      lots: 5,
      currentPrice: 4720,
      availableCashRp: 10_000_000,
      heldLots: 10,
      existingCount: 0,
    });
    expect(goodSl.ok).toBe(true);
    expect(goodSl.order!.side).toBe("SELL");
  });

  it("triggers matching Limit Buy, Take Profit, and Stop Loss orders accurately", () => {
    const limitBuy = validateAndBuildPendingOrder({
      ticker: "BBCA",
      kind: "LIMIT_BUY",
      rawTriggerPrice: 10000,
      lots: 2,
      currentPrice: 10450,
      availableCashRp: 50_000_000,
      heldLots: 0,
      existingCount: 0,
    }).order!;

    const takeProfit = validateAndBuildPendingOrder({
      ticker: "BMRI",
      kind: "TAKE_PROFIT",
      rawTriggerPrice: 7000,
      lots: 5,
      currentPrice: 6650,
      availableCashRp: 50_000_000,
      heldLots: 10,
      existingCount: 1,
    }).order!;

    const stopLoss = validateAndBuildPendingOrder({
      ticker: "BBRI",
      kind: "STOP_LOSS",
      rawTriggerPrice: 4400,
      lots: 5,
      currentPrice: 4720,
      availableCashRp: 50_000_000,
      heldLots: 10,
      existingCount: 2,
    }).order!;

    const triggered = findTriggeredPendingOrders([limitBuy, takeProfit, stopLoss], {
      BBCA: 9975, // <= 10000 -> TRIGGER
      BMRI: 6900, // < 7000 -> wait
      BBRI: 4390, // <= 4400 -> TRIGGER
    });

    expect(triggered.map((o) => o.ticker)).toEqual(["BBCA", "BBRI"]);
  });

  it("sanitizes corrupted pending order JSON gracefully", () => {
    expect(parsePendingOrdersJson("not-json")).toEqual([]);
    const parsed = parsePendingOrdersJson(
      JSON.stringify([
        { id: "1", ticker: " bbca ", kind: "LIMIT_BUY", triggerPrice: 9813, lots: 3 },
        { id: "bad", ticker: "INVALID", kind: "LIMIT_BUY", triggerPrice: 100, lots: 1 },
        { id: "bad2", ticker: "TLKM", kind: "UNKNOWN", triggerPrice: 3000, lots: 1 },
      ])
    );
    expect(parsed).toHaveLength(1);
    expect(parsed[0].ticker).toBe("BBCA");
    expect(parsed[0].triggerPrice).toBe(9825);
  });
});

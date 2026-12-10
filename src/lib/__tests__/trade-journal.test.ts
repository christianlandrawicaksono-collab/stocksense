import { describe, expect, it } from "vitest";
import type { PaperTradeRecord } from "@/lib/paper-trading";
import {
  computeStrategyPerformanceBreakdown,
  parseTradeJournalJson,
  removeTradeJournalEntry,
  upsertTradeJournalEntry,
} from "../trade-journal";

describe("trade-journal store & strategy analytics", () => {
  it("parses, upserts, trims notes, and computes per-strategy win rate and realized P/L", () => {
    let map = parseTradeJournalJson(null);
    map = upsertTradeJournalEntry(map, {
      tradeId: "t1",
      strategy: "VALUE",
      note: "  Diskon P/E -1 SD & dividend support  ",
    });
    map = upsertTradeJournalEntry(map, {
      tradeId: "t2",
      strategy: "VALUE",
      note: "Take profit di resisten",
    });
    map = upsertTradeJournalEntry(map, {
      tradeId: "t3",
      strategy: "BREAKOUT",
      note: "Stop loss kena",
    });

    expect(map["t1"].note).toBe("Diskon P/E -1 SD & dividend support");

    const history: PaperTradeRecord[] = [
      {
        id: "t1",
        side: "BUY",
        ticker: "BBCA",
        lots: 5,
        price: 9000,
        grossRp: 4_500_000,
        feeRp: 6750,
        timestamp: "2026-12-01T03:00:00Z",
      },
      {
        id: "t2",
        side: "SELL",
        ticker: "BBCA",
        lots: 5,
        price: 9600,
        grossRp: 4_800_000,
        feeRp: 12000,
        realizedPnlRp: 281_250,
        timestamp: "2026-12-05T03:00:00Z",
      },
      {
        id: "t3",
        side: "SELL",
        ticker: "ADRO",
        lots: 10,
        price: 2300,
        grossRp: 2_300_000,
        feeRp: 5750,
        realizedPnlRp: -120_000,
        timestamp: "2026-12-06T03:00:00Z",
      },
    ];

    const breakdown = computeStrategyPerformanceBreakdown(history, map);
    expect(breakdown).toHaveLength(2);

    const valRow = breakdown.find((r) => r.strategy === "VALUE")!;
    expect(valRow.totalTrades).toBe(2);
    expect(valRow.closedTrades).toBe(1);
    expect(valRow.wins).toBe(1);
    expect(valRow.winRatePct).toBe(100);
    expect(valRow.totalRealizedPnlRp).toBe(281_250);

    const brkRow = breakdown.find((r) => r.strategy === "BREAKOUT")!;
    expect(brkRow.winRatePct).toBe(0);
    expect(brkRow.totalRealizedPnlRp).toBe(-120_000);

    const removed = removeTradeJournalEntry(map, "t3");
    expect(removed["t3"]).toBeUndefined();
  });

  it("ignores invalid strategy tags or corrupt JSON", () => {
    const parsed = parseTradeJournalJson(
      JSON.stringify({
        t1: { strategy: "UNKNOWN_TAG", note: "bad" },
        t2: { strategy: "SWING", note: "Valid entry" },
      })
    );
    expect(Object.keys(parsed)).toEqual(["t2"]);
  });
});

import { describe, expect, it } from "vitest";
import {
  MAX_DRAWINGS_PER_TICKER,
  addHorizontalDrawingToMap,
  classifyDrawingKindByPrice,
  clearTickerDrawingsInMap,
  parseChartDrawingsJson,
  removeHorizontalDrawingFromMap,
  sanitizeChartDrawingsMap,
} from "../chart-drawings";

describe("chart-drawings store & IDX tick snapping", () => {
  it("classifies Support below currentPrice and Resistance above currentPrice", () => {
    expect(classifyDrawingKindByPrice(4500, 4720)).toBe("support");
    expect(classifyDrawingKindByPrice(5100, 4720)).toBe("resistance");
    expect(classifyDrawingKindByPrice(4500)).toBe("note");
  });

  it("snaps horizontal prices to IDX ticks, deduplicates, and caps per ticker", () => {
    let map = parseChartDrawingsJson(null);
    // 4718 snaps to 4720 (tick 10 for price 2000-5000)
    const res1 = addHorizontalDrawingToMap(map, "bbri", { price: 4718, currentPrice: 4800 });
    expect(res1.added).not.toBeNull();
    expect(res1.added!.price).toBe(4720);
    expect(res1.added!.kind).toBe("support");
    map = res1.map;

    // Adding duplicate snapped price does not duplicate
    const dup = addHorizontalDrawingToMap(map, "BBRI", { price: 4721, currentPrice: 4800 });
    expect(dup.added).toBeNull();

    // Fill up to MAX_DRAWINGS_PER_TICKER + 2 and verify cap
    for (let i = 0; i < MAX_DRAWINGS_PER_TICKER + 2; i += 1) {
      map = addHorizontalDrawingToMap(map, "BBRI", {
        price: 5100 + i * 50,
        currentPrice: 4800,
      }).map;
    }
    expect(map["BBRI"]).toHaveLength(MAX_DRAWINGS_PER_TICKER);

    const removed = removeHorizontalDrawingFromMap(map, "BBRI", map["BBRI"][0].id);
    expect(removed["BBRI"]).toHaveLength(MAX_DRAWINGS_PER_TICKER - 1);

    const cleared = clearTickerDrawingsInMap(removed, "BBRI");
    expect(cleared["BBRI"]).toBeUndefined();
  });

  it("sanitizes corrupted or out-of-range JSON safely", () => {
    const clean = parseChartDrawingsJson(
      JSON.stringify({
        bbca: [
          { id: "1", price: 9500, kind: "support", label: "S1" },
          { id: "2", price: -100, kind: "support" },
          { id: "3", price: "NaN" },
        ],
        INVALIDTICKER: [{ id: "x", price: 1000 }],
      })
    );
    expect(Object.keys(clean)).toEqual(["BBCA"]);
    expect(clean["BBCA"]).toHaveLength(1);
    expect(clean["BBCA"][0].price).toBe(9500);

    const directSanitized = sanitizeChartDrawingsMap({
      bmri: [
        { price: 5020, kind: "support" },
        { price: 6200, kind: "resistance" },
      ],
    });
    expect(directSanitized["BMRI"].map((l) => l.price)).toEqual([6200, 5025]);
  });
});

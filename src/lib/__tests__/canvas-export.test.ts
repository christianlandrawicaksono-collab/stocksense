import { describe, expect, it } from "vitest";
import {
  computeClampedPngDimensions,
  MAX_PNG_DIMENSION,
  MAX_PNG_PIXELS,
  serializeBoardToSvg,
  setCachedCanvasStockHistory,
} from "@/lib/canvas-export";
import {
  addMacroNodeToBoard,
  addVideoNodeToBoard,
  createStarterInvestigationBoard,
} from "@/lib/research-canvas";

describe("canvas-export SVG serializer", () => {
  it("serializes all node types, catenary threads, and XML-escapes special characters cleanly", () => {
    let board = createStarterInvestigationBoard();
    board = { ...board, title: "Riset <Bank> & Makro" };
    board = addMacroNodeToBoard(board, { symbol: "US 10Y", name: "US Treasury 10Y" });
    board = addVideoNodeToBoard(board, {
      id: "dQw4w9WgXcQ",
      title: "Bedah Suku Bunga & IHSG",
      channelName: "CNBC Indonesia",
      publishedWib: "Hari ini",
      durationLabel: "08:45",
      matchedTickers: ["BBCA"],
    });

    const result = serializeBoardToSvg(
      board,
      {
        BBCA: {
          ticker: "BBCA",
          name: "Bank Central Asia Tbk",
          price: 9800,
          change: 150,
          changePercent: 1.55,
          previousClose: 9650,
          lastUpdated: "15.00 WIB",
          marketState: "OPEN",
          peRatio: 21.4,
          dividendYield: 2.9,
        },
      },
      [
        {
          symbol: "US 10Y",
          name: "US Treasury 10Y",
          value: "4,35%",
          change: 0.45,
          isPositive: true,
        },
      ]
    );

    expect(result.width).toBeGreaterThanOrEqual(640);
    expect(result.height).toBeGreaterThanOrEqual(440);
    expect(result.svg).toContain("<svg xmlns=");
    expect(result.svg).toContain("Riset &lt;Bank&gt; &amp; Makro");
    expect(result.svg).toContain("BBCA");
    expect(result.svg).toContain("US 10Y");
    expect(result.svg).toContain("4,35%");
    expect(result.svg).toContain("VIDEO DESK");
    expect(result.svg).toContain("marker-end=");
    expect(result.svg).toContain("ss-claim-hatch");
    expect(result.svg).toContain("ss-spark-");
    expect(result.svg).toContain("Terverifikasi");
    expect(result.svg).toContain("</svg>");
  });

  it("renders stock sparklines, target/invalidation lines, and avoids fabricating missing yahoo charts", () => {
    const base = createStarterInvestigationBoard();
    const boardWithLevels = {
      ...base,
      nodes: base.nodes.map((n) =>
        n.type === "stock" && n.ticker === "BBCA"
          ? { ...n, thesisTargetPrice: 9500, invalidationPrice: 8200 }
          : n
      ),
    };

    setCachedCanvasStockHistory("yahoo", "BBCA", "3Bl", [
      { time: "2026-10-01", open: 8800, high: 8900, low: 8700, close: 8850, volume: 1000 },
      { time: "2026-11-01", open: 8850, high: 9400, low: 8800, close: 9350, volume: 1000 },
      { time: "2026-12-01", open: 9350, high: 9900, low: 9300, close: 9800, volume: 1000 },
    ]);

    const yahooSvg = serializeBoardToSvg(
      boardWithLevels,
      {
        BBCA: {
          ticker: "BBCA",
          name: "Bank Central Asia Tbk",
          price: 9800,
          change: 150,
          changePercent: 1.55,
          previousClose: 9650,
          lastUpdated: "15.00 WIB",
          marketState: "OPEN",
        },
      },
      [],
      { provider: "yahoo" }
    );

    expect(yahooSvg.svg).toContain("ss-spark-up");
    expect(yahooSvg.svg).toContain("Target Tercapai");
    expect(yahooSvg.svg).toContain(">T<");
    expect(yahooSvg.svg).toContain(">INV<");
    // BMRI has no cached Yahoo history in this test -> honest unavailable message, not fabricated chart
    expect(yahooSvg.svg).toContain("Grafik BMRI belum tersedia");
  });

  it("clamps oversized PNG export dimensions while preserving full requested scale for normal boards", () => {
    const normal = computeClampedPngDimensions(1200, 800, 2);
    expect(normal).toEqual({
      canvasWidth: 2400,
      canvasHeight: 1600,
      effectiveScale: 2,
      wasClamped: false,
    });

    const ultraWide = computeClampedPngDimensions(10_000, 1200, 2);
    expect(ultraWide.wasClamped).toBe(true);
    expect(ultraWide.canvasWidth).toBeLessThanOrEqual(MAX_PNG_DIMENSION);
    expect(ultraWide.canvasHeight).toBeLessThanOrEqual(MAX_PNG_DIMENSION);
    expect(ultraWide.canvasWidth * ultraWide.canvasHeight).toBeLessThanOrEqual(MAX_PNG_PIXELS);
    expect(ultraWide.effectiveScale).toBeCloseTo(MAX_PNG_DIMENSION / 10_000, 5);

    const hugeSquare = computeClampedPngDimensions(6000, 6000, 2);
    expect(hugeSquare.wasClamped).toBe(true);
    expect(hugeSquare.canvasWidth).toBeLessThanOrEqual(MAX_PNG_DIMENSION);
    expect(hugeSquare.canvasHeight).toBeLessThanOrEqual(MAX_PNG_DIMENSION);
    expect(hugeSquare.canvasWidth * hugeSquare.canvasHeight).toBeLessThanOrEqual(MAX_PNG_PIXELS);
  });
});

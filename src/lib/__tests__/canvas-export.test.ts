import { describe, expect, it } from "vitest";
import { serializeBoardToSvg } from "@/lib/canvas-export";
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
    expect(result.svg).toContain("Terverifikasi");
    expect(result.svg).toContain("</svg>");
  });
});

import { describe, expect, it } from "vitest";
import {
  addMacroNodeToBoard,
  addNewsNodeToBoard,
  addStockNodeToBoard,
  addVideoNodeToBoard,
  bringNodeToFrontNormalized,
  buildCanvasLedger,
  CANVAS_BOARD_TEMPLATES,
  clampCanvasZoom,
  computeAlignmentSnap,
  computeCatenaryPath,
  computeFitViewport,
  computeFocusNodeViewport,
  computeLedgerConvictionBalance,
  computeOffScreenDirectionalClusters,
  createBoardFromTemplate,
  createEmptyBoard,
  createStarterInvestigationBoard,
  createThesisBoardFromStock,
  createThesisBoardFromStory,
  createZoneWrappingNodes,
  cullCanvasViewport,
  evaluateStockThesisLevels,
  findCanvasBacklinks,
  findNextPlacement,
  getCanvasThemeServerSnapshot,
  getCollapsedZoneHiddenNodeIds,
  getEstimatedNodeHeight,
  getNodePinAnchor,
  getNodesInsideZone,
  inferEdgeEvidenceStatus,
  inferNodeEvidenceStatus,
  MAX_CANVAS_BOARDS,
  normalizeMarqueeRect,
  parseCanvasWorkspaceJson,
  sanitizeCanvasEdge,
  screenToCanvas,
  searchBoardNodes,
  selectNodesInMarqueeRect,
  zoomViewportAroundPoint,
  type CanvasNode,
  type CanvasZoneNode,
} from "../research-canvas";
import type { LiveMarketNewsItem } from "@/types/market";

const SAMPLE_NEWS: LiveMarketNewsItem = {
  id: "news-bi-rate-1",
  title: "BI Tahan Suku Bunga Acuan, Kredit Perbankan Big Caps Tetap Solid",
  summary: "Bank Indonesia mempertahankan BI-Rate dengan fokus stabilitas Rupiah.",
  link: "https://www.cnbcindonesia.com/market/sample-article",
  publisher: "CNBC Indonesia",
  sourceDomain: "cnbcindonesia.com",
  publishedAt: "2026-04-12T08:00:00.000Z",
  publishedWib: "12 Apr, 15.00 WIB",
  category: "MONETARY_CURRENCY",
  sentiment: "BULLISH",
  tickers: ["BBCA", "BMRI"],
};

describe("research-canvas geometry & catenary physics", () => {
  it("computes catenary SVG path with natural downward sag", () => {
    const geom = computeCatenaryPath({ x: 100, y: 100 }, { x: 400, y: 100 });
    expect(geom.d).toMatch(/^M 100\.0 100\.0 Q /);
    expect(geom.midX).toBeCloseTo(250, 1);
    expect(geom.midY).toBeGreaterThan(100);
    expect(geom.controlY).toBeGreaterThan(geom.midY);
    expect(geom.length).toBeCloseTo(300, 1);
  });

  it("clamps sag smoothly for very long spans", () => {
    const longGeom = computeCatenaryPath({ x: 0, y: 0 }, { x: 2500, y: 0 });
    expect(longGeom.controlY).toBeLessThanOrEqual(96);
  });

  it("calculates push-pin anchor at top center of regular cards and top-left for zone", () => {
    const stockNode: CanvasNode = {
      id: "s1",
      type: "stock",
      x: 200,
      y: 120,
      width: 280,
      zIndex: 10,
      ticker: "BBCA",
      name: "Bank Central Asia",
      sector: "Perbankan",
      range: "3Bl",
    };
    expect(getNodePinAnchor(stockNode)).toEqual({ x: 340, y: 130 });

    const zoneNode: CanvasNode = {
      id: "z1",
      type: "zone",
      x: 50,
      y: 60,
      width: 480,
      height: 300,
      zIndex: 1,
      title: "Zona Makro",
      tone: "teal",
    };
    const zoneAnchor = getNodePinAnchor(zoneNode);
    expect(zoneAnchor.x).toBeGreaterThan(50);
    expect(zoneAnchor.y).toBeGreaterThan(60);
  });

  it("preserves pointer focal point during zoomViewportAroundPoint", () => {
    const initial = { x: 80, y: 40, zoom: 1 };
    const pointerX = 500;
    const pointerY = 300;
    const beforeWorld = screenToCanvas(pointerX, pointerY, initial);

    const nextZoom = clampCanvasZoom(1.4);
    const zoomed = zoomViewportAroundPoint(initial, nextZoom, pointerX, pointerY);
    const afterWorld = screenToCanvas(pointerX, pointerY, zoomed);

    expect(afterWorld.x).toBeCloseTo(beforeWorld.x, 1);
    expect(afterWorld.y).toBeCloseTo(beforeWorld.y, 1);
  });

  it("computes Fit All viewport cleanly for starter board nodes", () => {
    const board = createStarterInvestigationBoard([SAMPLE_NEWS]);
    const vp = computeFitViewport(board.nodes, 1280, 720);
    expect(vp.zoom).toBeGreaterThanOrEqual(0.4);
    expect(vp.zoom).toBeLessThanOrEqual(1.1);
    expect(Number.isFinite(vp.x)).toBe(true);
    expect(Number.isFinite(vp.y)).toBe(true);
  });
});

describe("research-canvas board mutations & untrusted JSON sanitization", () => {
  it("builds a complete starter board with zone, news, stocks, note, and catenary edges", () => {
    const starter = createStarterInvestigationBoard([SAMPLE_NEWS]);
    expect(starter.theme).toBe("warm");
    expect(starter.nodes.some((n) => n.type === "zone")).toBe(true);
    expect(starter.nodes.some((n) => n.type === "news")).toBe(true);
    expect(starter.nodes.filter((n) => n.type === "stock").length).toBeGreaterThanOrEqual(2);
    expect(starter.nodes.some((n) => n.type === "note")).toBe(true);
    expect(starter.edges.length).toBe(3);
  });

  it("deduplicates stock & news pins on the same board", () => {
    const empty = createEmptyBoard("Riset Uji");
    const afterFirstStock = addStockNodeToBoard(empty, {
      ticker: "bbca",
      name: "Bank Central Asia",
      sector: "Perbankan",
    });
    expect(afterFirstStock.nodes).toHaveLength(1);

    const afterDupStock = addStockNodeToBoard(afterFirstStock, {
      ticker: "BBCA",
      name: "Bank Central Asia",
      sector: "Perbankan",
    });
    expect(afterDupStock.nodes).toHaveLength(1);

    const afterFirstNews = addNewsNodeToBoard(afterDupStock, SAMPLE_NEWS);
    expect(afterFirstNews.nodes).toHaveLength(2);

    const afterDupNews = addNewsNodeToBoard(afterFirstNews, SAMPLE_NEWS);
    expect(afterDupNews.nodes).toHaveLength(2);
  });

  it("sanitizes malicious URLs, invalid tickers, self-edges, and duplicate edges on JSON import", () => {
    const hostilePayload = JSON.stringify({
      id: "board-import",
      title: "Papan Impor Uji",
      theme: "warm",
      viewport: { x: 10, y: 20, zoom: 99 },
      nodes: [
        {
          id: "n1",
          type: "news",
          x: 100,
          y: 100,
          width: 300,
          zIndex: 10,
          articleId: "a1",
          title: "Judul Uji",
          summary: "Ringkasan",
          publisher: "Media",
          publishedWib: "Hari ini",
          link: "javascript:alert(1)",
          sentiment: "BULLISH",
          tickers: ["BBCA", "bad_ticker"],
        },
        {
          id: "s1",
          type: "stock",
          x: 420,
          y: 120,
          width: 280,
          zIndex: 11,
          ticker: "bmri",
          name: "Bank Mandiri",
          sector: "Perbankan",
          range: "3Bl",
        },
        {
          id: "s-bad",
          type: "stock",
          x: 500,
          y: 120,
          width: 280,
          zIndex: 12,
          ticker: "INVALID!!",
          name: "Bad",
          sector: "None",
          range: "3Bl",
        },
      ],
      edges: [
        { id: "e-self", fromNodeId: "n1", toNodeId: "n1", label: "Self", tone: "red" },
        { id: "e-valid", fromNodeId: "n1", toNodeId: "s1", label: "Kausal", tone: "teal" },
        { id: "e-dup", fromNodeId: "s1", toNodeId: "n1", label: "Duplikat", tone: "amber" },
        { id: "e-dangling", fromNodeId: "n1", toNodeId: "missing", label: "Ghost", tone: "red" },
      ],
    });

    const parsed = parseCanvasWorkspaceJson(hostilePayload);
    expect(parsed).not.toBeNull();
    const board = parsed!.boards[0];
    expect(board.theme).toBe("warm");
    expect(board.viewport.zoom).toBe(1.6);
    expect(board.nodes).toHaveLength(2);

    const newsNode = board.nodes.find((n) => n.id === "n1");
    expect(newsNode?.type).toBe("news");
    if (newsNode?.type === "news") {
      expect(newsNode.link).toBe("");
      expect(newsNode.tickers).toEqual(["BBCA"]);
    }

    const stockNode = board.nodes.find((n) => n.id === "s1");
    expect(stockNode?.type).toBe("stock");
    if (stockNode?.type === "stock") {
      expect(stockNode.ticker).toBe("BMRI");
    }

    expect(board.edges).toHaveLength(1);
    expect(board.edges[0].id).toBe("e-valid");
  });

  it("normalizes non-zone node zIndex into 1..N on bringNodeToFrontNormalized and keeps zones at 0", () => {
    const starter = createStarterInvestigationBoard([SAMPLE_NEWS]);
    // Simulasikan zIndex membengkak > 450 setelah banyak klik
    const drifted = starter.nodes.map((n, i) =>
      n.type === "zone" ? { ...n, zIndex: 99 } : { ...n, zIndex: 420 + i * 20 }
    );
    const targetCard = drifted.find((n) => n.type === "news")!;
    const normalized = bringNodeToFrontNormalized(drifted, targetCard.id);

    const zones = normalized.filter((n) => n.type === "zone");
    const cards = normalized.filter((n) => n.type !== "zone");
    expect(zones.every((z) => z.zIndex === 0)).toBe(true);
    const maxZ = Math.max(...cards.map((c) => c.zIndex));
    expect(maxZ).toBe(cards.length);
    expect(normalized.find((n) => n.id === targetCard.id)?.zIndex).toBe(cards.length);
    expect(getCanvasThemeServerSnapshot()).toBe("warm");
  });

  it("finds cards enclosed inside a Zone for group-drag and preserves edge directed/style options", () => {
    const zone: CanvasZoneNode = {
      id: "z1",
      type: "zone",
      x: 100,
      y: 100,
      width: 500,
      height: 400,
      zIndex: 0,
      title: "Zona Perbankan",
      tone: "teal",
    };
    const insideCard: CanvasNode = {
      id: "s-in",
      type: "stock",
      x: 160,
      y: 180,
      width: 260,
      zIndex: 1,
      ticker: "BBCA",
      name: "Bank Central Asia",
      sector: "Financials",
      range: "3Bl",
    };
    const outsideCard: CanvasNode = {
      id: "s-out",
      type: "stock",
      x: 800,
      y: 180,
      width: 260,
      zIndex: 2,
      ticker: "ADRO",
      name: "Adaro",
      sector: "Energy",
      range: "3Bl",
    };

    expect(getNodesInsideZone(zone, [zone, insideCard, outsideCard])).toEqual(["s-in"]);

    const parsed = parseCanvasWorkspaceJson(
      JSON.stringify({
        id: "b-edge",
        title: "Uji Edge",
        theme: "obsidian",
        viewport: { x: 0, y: 0, zoom: 1 },
        nodes: [insideCard, outsideCard],
        edges: [
          {
            id: "e1",
            fromNodeId: "s-in",
            toNodeId: "s-out",
            tone: "amber",
            label: "Hipotesis",
            directed: false,
            style: "dashed",
          },
        ],
      })
    );
    expect(parsed?.boards[0].edges[0]).toMatchObject({
      directed: false,
      style: "dashed",
      tone: "amber",
    });
  });

  it("supports Macro Pulse & Video Clipping nodes with strict sanitization and deduplication", () => {
    expect(MAX_CANVAS_BOARDS).toBe(8);
    let board = createEmptyBoard("Makro & Video");
    board = addMacroNodeToBoard(board, { symbol: "US 10Y", name: "US Treasury 10Y" });
    board = addMacroNodeToBoard(board, { symbol: "us 10y" });
    expect(board.nodes.filter((n) => n.type === "macro")).toHaveLength(1);

    board = addVideoNodeToBoard(board, {
      id: "dQw4w9WgXcQ",
      title: "Analisis IHSG Pagi Ini",
      channelName: "CNBC Indonesia",
      publishedWib: "Hari ini, 09:00 WIB",
      durationLabel: "12:34",
      matchedTickers: ["BBCA", "BMRI"],
    });
    board = addVideoNodeToBoard(board, {
      id: "invalid-id",
      title: "Bad Video",
      channelName: "Unknown",
      publishedWib: "Now",
    });
    expect(board.nodes.filter((n) => n.type === "video")).toHaveLength(1);

    const rehydrated = parseCanvasWorkspaceJson(JSON.stringify(board));
    expect(rehydrated?.boards[0].nodes).toHaveLength(2);
  });

  it("avoids AABB overlap on findNextPlacement, snaps alignment guides, and searches nodes", () => {
    const starter = createStarterInvestigationBoard([SAMPLE_NEWS]);
    const pos = findNextPlacement(starter.nodes, 420, 110, 272, 244);
    const nonZone = starter.nodes.filter((n) => n.type !== "zone");
    const overlaps = nonZone.some(
      (n) => !(pos.x + 272 <= n.x || pos.x >= n.x + n.width || pos.y + 244 <= n.y || pos.y >= n.y + 244)
    );
    expect(overlaps).toBe(false);

    const stockNode = starter.nodes.find((n) => n.type === "stock")!;
    const snapped = computeAlignmentSnap(stockNode, stockNode.x + 4, 92, starter.nodes, 8);
    expect(snapped.guides.length).toBeGreaterThanOrEqual(0);

    const found = searchBoardNodes(starter.nodes, "bbca");
    expect(found.some((n) => n.type === "stock" && n.ticker === "BBCA")).toBe(true);

    const focusVp = computeFocusNodeViewport(stockNode, 1280, 720, 1);
    expect(Number.isFinite(focusVp.x)).toBe(true);
    expect(Number.isFinite(focusVp.y)).toBe(true);
  });

  it("builds complete deterministic Thesis Boards from both a News Story and a Stock", () => {
    const fromStory = createThesisBoardFromStory(SAMPLE_NEWS);
    expect(fromStory.nodes.some((n) => n.type === "news")).toBe(true);
    expect(fromStory.nodes.some((n) => n.type === "macro")).toBe(true);
    expect(fromStory.nodes.filter((n) => n.type === "stock")).toHaveLength(2);
    expect(fromStory.nodes.filter((n) => n.type === "note")).toHaveLength(3);
    expect(fromStory.edges.length).toBeGreaterThanOrEqual(5);

    const fromStock = createThesisBoardFromStock(
      { ticker: "ADRO", name: "Alamtri Resources Indonesia Tbk", sector: "Energi" },
      [SAMPLE_NEWS]
    );
    expect(fromStock.nodes.some((n) => n.type === "stock" && n.ticker === "ADRO")).toBe(true);
    const macroNode = fromStock.nodes.find((n) => n.type === "macro");
    expect(macroNode?.type === "macro" && macroNode.symbol).toBe("BRENT");
    expect(fromStock.nodes.filter((n) => n.type === "note")).toHaveLength(3);
  });

  it("creates valid multi-board quick templates for all 4 curated BEI frameworks", () => {
    expect(CANVAS_BOARD_TEMPLATES).toHaveLength(4);
    const seenIds = new Set<string>();

    for (const tpl of CANVAS_BOARD_TEMPLATES) {
      const board = createBoardFromTemplate(tpl.id, {
        theme: "obsidian",
        liveNewsItems: [SAMPLE_NEWS],
      });
      expect(board.theme).toBe("obsidian");
      expect(board.nodes.length).toBeGreaterThanOrEqual(5);
      expect(board.edges.length).toBeGreaterThanOrEqual(3);
      expect(seenIds.has(board.id)).toBe(false);
      seenIds.add(board.id);

      const nodeIds = new Set(board.nodes.map((n) => n.id));
      for (const edge of board.edges) {
        expect(nodeIds.has(edge.fromNodeId)).toBe(true);
        expect(nodeIds.has(edge.toNodeId)).toBe(true);
      }

      const parsed = parseCanvasWorkspaceJson(
        JSON.stringify({ version: 1, activeBoardId: board.id, boards: [board] })
      );
      expect(parsed?.boards).toHaveLength(1);
    }
  });

  it("computes off-screen directional clusters, infers/sanitizes evidence status, and builds The Ledger", () => {
    let board = createStarterInvestigationBoard([SAMPLE_NEWS]);
    // Put a stock node far off top-left and a note node far off bottom-right
    board = {
      ...board,
      nodes: [
        ...board.nodes,
        {
          id: "off_nw_stock",
          type: "stock",
          x: -900,
          y: -600,
          width: 272,
          zIndex: 10,
          ticker: "TLKM",
          name: "Telkom Indonesia Tbk",
          sector: "Telekomunikasi",
          range: "3Bl",
          evidenceStatus: "claim",
        },
        {
          id: "off_se_note",
          type: "note",
          x: 2400,
          y: 1600,
          width: 280,
          zIndex: 11,
          title: "Target Dividen ASII",
          body: "Pantau RUPS ASII kuartal mendatang.",
          tone: "ivory",
          evidenceStatus: "target",
        },
      ],
    };

    const clustersAll = computeOffScreenDirectionalClusters(
      board.nodes,
      { x: 0, y: 0, zoom: 1 },
      1280,
      720,
      "all"
    );
    const nw = clustersAll.find((c) => c.direction === "nw");
    const se = clustersAll.find((c) => c.direction === "se");
    expect(nw?.count).toBe(1);
    expect(nw?.arrow).toBe("↖");
    expect(nw?.nearestNodeId).toBe("off_nw_stock");
    expect(se?.count).toBe(1);
    expect(se?.arrow).toBe("↘");

    // Filter to target only -> nw claim node should be excluded from off-screen count
    const clustersTarget = computeOffScreenDirectionalClusters(
      board.nodes,
      { x: 0, y: 0, zoom: 1 },
      1280,
      720,
      "target"
    );
    expect(clustersTarget.some((c) => c.direction === "nw")).toBe(false);
    expect(clustersTarget.find((c) => c.direction === "se")?.count).toBe(1);

    // Check Ledger cross-ticker extraction & evidence counts
    const ledger = buildCanvasLedger(board);
    expect(ledger.tickers).toContain("BBCA");
    expect(ledger.tickers).toContain("TLKM");
    expect(ledger.tickers).toContain("ASII");
    expect(ledger.countsByStatus.verified + ledger.countsByStatus.claim + ledger.countsByStatus.target).toBe(
      ledger.entries.length
    );

    // Verify sanitization preserves evidenceStatus & epistemic on nodes and edges
    const edgeTarget = {
      ...board.edges[0],
      evidenceStatus: "claim" as const,
      epistemic: {
        tier: "media_claim" as const,
        asOf: "2026-12-12T08:00:00.000Z",
        sourceLabel: "Kontan",
      },
    };
    const roundtrip = parseCanvasWorkspaceJson(
      JSON.stringify({
        version: 1,
        activeBoardId: board.id,
        boards: [{ ...board, edges: [edgeTarget, ...board.edges.slice(1)] }],
      })
    );
    expect(roundtrip).not.toBeNull();
    const rtBoard = roundtrip!.boards[0];
    expect(inferNodeEvidenceStatus(rtBoard.nodes.find((n) => n.id === "off_nw_stock")!)).toBe("claim");
    expect(inferEdgeEvidenceStatus(rtBoard.edges[0])).toBe("claim");
    expect(rtBoard.edges[0].epistemic?.sourceLabel).toBe("Kontan");
  });

  it("culls off-screen nodes & edges outside overscanned viewport while keeping pinned/crossing items", () => {
    const nodes = [
      {
        id: "in_view",
        type: "note" as const,
        x: 120,
        y: 120,
        width: 260,
        zIndex: 1,
        title: "Terlihat",
        body: "Di dalam viewport",
        tone: "ivory" as const,
      },
      {
        id: "far_left",
        type: "note" as const,
        x: -2000,
        y: 100,
        width: 260,
        zIndex: 2,
        title: "Jauh Kiri",
        body: "Di luar viewport",
        tone: "ivory" as const,
      },
      {
        id: "far_right",
        type: "note" as const,
        x: 3000,
        y: 100,
        width: 260,
        zIndex: 3,
        title: "Jauh Kanan",
        body: "Di luar viewport",
        tone: "ivory" as const,
      },
      {
        id: "far_bottom_pinned",
        type: "note" as const,
        x: 2600,
        y: 3200,
        width: 260,
        zIndex: 4,
        title: "Terpilih",
        body: "Sedang dipilih / di-drag",
        tone: "ivory" as const,
      },
    ];

    const edges = [
      {
        id: "crossing_edge",
        fromNodeId: "far_left",
        toNodeId: "far_right",
        label: "Melintasi viewport",
        tone: "red" as const,
      },
      {
        id: "hidden_edge",
        fromNodeId: "far_right",
        toNodeId: "far_bottom_pinned",
        label: "Di luar layar",
        tone: "teal" as const,
      },
    ];

    const culled = cullCanvasViewport({
      nodes,
      edges,
      viewport: { x: 0, y: 0, zoom: 1 },
      stageWidth: 1280,
      stageHeight: 720,
      overscanScreenPx: 200,
      pinnedNodeIds: new Set(["far_bottom_pinned"]),
    });

    const visibleIds = culled.visibleNodes.map((n) => n.id);
    expect(visibleIds).toContain("in_view");
    expect(visibleIds).toContain("far_bottom_pinned");
    expect(visibleIds).not.toContain("far_left");
    expect(visibleIds).not.toContain("far_right");
    expect(culled.culledNodeCount).toBe(2);

    expect(culled.visibleEdges.map((e) => e.id)).toEqual(
      expect.arrayContaining(["crossing_edge", "hidden_edge"])
    );

    const culledNoPins = cullCanvasViewport({
      nodes,
      edges,
      viewport: { x: 0, y: 0, zoom: 1 },
      stageWidth: 1280,
      stageHeight: 720,
      overscanScreenPx: 200,
    });
    expect(culledNoPins.visibleEdges.map((e) => e.id)).toEqual(["crossing_edge"]);
  });

  it("selects intersecting cards in marquee rect while requiring full enclosure for zones, and wraps selected cards into a zone", () => {
    const nodes = [
      {
        id: "zone_bg",
        type: "zone" as const,
        x: 50,
        y: 50,
        width: 700,
        height: 450,
        zIndex: 1,
        title: "Zona Makro",
        tone: "teal" as const,
      },
      {
        id: "note_a",
        type: "note" as const,
        x: 100,
        y: 120,
        width: 240,
        zIndex: 2,
        title: "Tesis A",
        body: "Isi A",
        tone: "ivory" as const,
      },
      {
        id: "note_b",
        type: "note" as const,
        x: 420,
        y: 140,
        width: 240,
        zIndex: 3,
        title: "Tesis B",
        body: "Isi B",
        tone: "ivory" as const,
      },
      {
        id: "note_far",
        type: "note" as const,
        x: 900,
        y: 600,
        width: 240,
        zIndex: 4,
        title: "Tesis Jauh",
        body: "Isi Jauh",
        tone: "ivory" as const,
      },
    ];

    const partialBox = normalizeMarqueeRect({ x: 680, y: 340 }, { x: 80, y: 100 });
    expect(partialBox).toEqual({ minX: 80, minY: 100, maxX: 680, maxY: 340 });

    const picked = selectNodesInMarqueeRect(nodes, partialBox);
    expect(picked).toEqual(["note_a", "note_b"]);

    const hugeBox = normalizeMarqueeRect({ x: 0, y: 0 }, { x: 800, y: 550 });
    expect(selectNodesInMarqueeRect(nodes, hugeBox)).toContain("zone_bg");

    const board = {
      version: 1 as const,
      id: "b1",
      title: "Board",
      theme: "warm" as const,
      viewport: { x: 0, y: 0, zoom: 1 },
      updatedAt: "2026-12-14T00:00:00.000Z",
      nodes,
      edges: [],
    };

    const wrapped = createZoneWrappingNodes(board, ["note_a", "note_b"]);
    expect(wrapped.zoneId).toBeTruthy();
    const newZone = wrapped.board.nodes.find((n) => n.id === wrapped.zoneId);
    expect(newZone?.type).toBe("zone");
    if (newZone?.type === "zone") {
      expect(newZone.x).toBeLessThanOrEqual(100);
      expect(newZone.y).toBeLessThanOrEqual(120);
      expect(newZone.x + newZone.width).toBeGreaterThanOrEqual(420 + 240);
    }
  });
});

describe("Paket 21: semantic edge relations, thesis thresholds, zone collapse & cross-mode backlinks", () => {
  it("sanitizes Paket 21 optional fields backward-compatibly while rejecting malformed values", () => {
    const payload = JSON.stringify({
      version: 1,
      activeBoardId: "b21",
      boards: [
        {
          id: "b21",
          title: "Uji Paket 21",
          theme: "warm",
          viewport: { x: 0, y: 0, zoom: 1 },
          nodes: [
            {
              id: "z1",
              type: "zone",
              x: 40,
              y: 40,
              width: 520,
              height: 360,
              zIndex: 0,
              title: "Zona Utama",
              tone: "teal",
              collapsed: true,
            },
            {
              id: "s1",
              type: "stock",
              x: 80,
              y: 90,
              width: 272,
              zIndex: 1,
              ticker: "BBCA",
              name: "Bank Central Asia",
              sector: "Keuangan",
              range: "3Bl",
              thesisTargetPrice: 11250,
              invalidationPrice: 8900,
            },
            {
              id: "s2",
              type: "stock",
              x: 400,
              y: 90,
              width: 272,
              zIndex: 2,
              ticker: "BMRI",
              name: "Bank Mandiri",
              sector: "Keuangan",
              range: "3Bl",
              thesisTargetPrice: -500,
              invalidationPrice: 99_000_000,
            },
          ],
          edges: [
            {
              id: "e1",
              fromNodeId: "s1",
              toNodeId: "s2",
              tone: "teal",
              label: "Katalis NIM",
              relation: "supports",
              evidenceStatus: "verified",
            },
            {
              id: "e-legacy",
              fromNodeId: "z1",
              toNodeId: "s2",
              tone: "red",
              label: "Legacy Edge",
              relation: "invalid_relation",
            },
          ],
        },
      ],
    });

    const parsed = parseCanvasWorkspaceJson(payload);
    expect(parsed).not.toBeNull();
    const board = parsed!.boards[0];

    const zone = board.nodes.find((n) => n.id === "z1");
    expect(zone?.type).toBe("zone");
    if (zone?.type === "zone") {
      expect(zone.collapsed).toBe(true);
      expect(zone.height).toBe(360);
      expect(getEstimatedNodeHeight(zone)).toBe(44);
    }

    const s1 = board.nodes.find((n) => n.id === "s1");
    expect(s1?.type === "stock" && s1.thesisTargetPrice).toBe(11250);
    expect(s1?.type === "stock" && s1.invalidationPrice).toBe(8900);

    const s2 = board.nodes.find((n) => n.id === "s2");
    expect(s2?.type === "stock" && s2.thesisTargetPrice).toBeUndefined();
    expect(s2?.type === "stock" && s2.invalidationPrice).toBeUndefined();

    const e1 = board.edges.find((e) => e.id === "e1");
    expect(e1?.relation).toBe("supports");

    const eLegacy = board.edges.find((e) => e.id === "e-legacy");
    expect(eLegacy?.relation).toBeUndefined();

    // Direct sanitizeCanvasEdge check
    expect(
      sanitizeCanvasEdge(
        { id: "ex", fromNodeId: "s1", toNodeId: "s2", tone: "red", relation: "contradicts" },
        new Set(["s1", "s2"])
      )?.relation
    ).toBe("contradicts");
  });

  it("computes Ledger conviction balance across supports/contradicts and evidence tiers without fabricating unclassified edges", () => {
    const board = createEmptyBoard("Neraca Tesis", "warm");
    board.nodes = [
      { id: "n1", type: "note", x: 0, y: 0, width: 240, zIndex: 1, title: "A", body: "", tone: "ivory" },
      { id: "n2", type: "note", x: 300, y: 0, width: 240, zIndex: 2, title: "B", body: "", tone: "ivory" },
      { id: "n3", type: "note", x: 600, y: 0, width: 240, zIndex: 3, title: "C", body: "", tone: "ivory" },
      { id: "n4", type: "note", x: 900, y: 0, width: 240, zIndex: 4, title: "D", body: "", tone: "ivory" },
    ];
    board.edges = [
      { id: "e-legacy", fromNodeId: "n1", toNodeId: "n2", tone: "teal", label: "Lama" },
    ];

    const emptyConviction = computeLedgerConvictionBalance(board);
    expect(emptyConviction.classifiedBalanceTotal).toBe(0);
    expect(emptyConviction.unclassifiedCount).toBe(1);
    expect(emptyConviction.supportSharePct).toBeNull();
    expect(emptyConviction.verdict).toBe("no_classified_relations");

    board.edges = [
      {
        id: "e1",
        fromNodeId: "n1",
        toNodeId: "n2",
        tone: "teal",
        label: "Laba naik",
        relation: "supports",
        evidenceStatus: "verified",
      },
      {
        id: "e2",
        fromNodeId: "n2",
        toNodeId: "n3",
        tone: "red",
        label: "Rumor dilusi",
        relation: "contradicts",
        evidenceStatus: "claim",
      },
      {
        id: "e3",
        fromNodeId: "n3",
        toNodeId: "n4",
        tone: "amber",
        label: "RUPS",
        relation: "catalyst",
        evidenceStatus: "target",
      },
      {
        id: "e4",
        fromNodeId: "n1",
        toNodeId: "n4",
        tone: "teal",
        label: "Hedge kurs",
        relation: "hedges",
        evidenceStatus: "verified",
      },
    ];

    const balance = computeLedgerConvictionBalance(board);
    expect(balance.supports).toEqual({ total: 1, verified: 1, claim: 0, target: 0 });
    expect(balance.contradicts).toEqual({ total: 1, verified: 0, claim: 1, target: 0 });
    expect(balance.catalystCount).toBe(1);
    expect(balance.hedgesCount).toBe(1);
    expect(balance.supportSharePct).toBe(50);
    // Weighted: supports(verified=2) vs contradicts(claim=1) -> 2/3 = 67% -> bullish_conviction
    expect(balance.weightedSupportPct).toBe(67);
    expect(balance.verdict).toBe("bullish_conviction");
    expect(buildCanvasLedger(board).convictionBalance.verdict).toBe("bullish_conviction");
  });

  it("evaluates stock thesis target/invalidation levels safely including empty live prices and invalid bounds", () => {
    expect(evaluateStockThesisLevels(10000, undefined, undefined).status).toBe("idle");
    expect(evaluateStockThesisLevels(0, 11000, 9000).status).toBe("tracking");
    expect(evaluateStockThesisLevels(0, 11000, 9000).badgeLabel).toBeNull();
    expect(evaluateStockThesisLevels(11200, 11000, 9000).status).toBe("target_hit");
    expect(evaluateStockThesisLevels(8900, 11000, 9000).status).toBe("invalidated");
    expect(evaluateStockThesisLevels(10000, 9000, 10500).status).toBe("invalid_bounds");
  });

  it("computes hidden child nodes for collapsed zones and finds cross-mode backlinks per unique board", () => {
    const starter = createStarterInvestigationBoard([SAMPLE_NEWS]);
    const collapsedStarter = {
      ...starter,
      nodes: starter.nodes.map((n) => (n.type === "zone" ? { ...n, collapsed: true } : n)),
    };
    const hiddenIds = getCollapsedZoneHiddenNodeIds(collapsedStarter.nodes);
    expect(hiddenIds.has("node_news_starter")).toBe(true);
    expect(hiddenIds.has("node_stock_bbca")).toBe(true);
    expect(hiddenIds.has("node_zone_starter")).toBe(false);

    const secondBoard = createEmptyBoard("Board Kedua");
    secondBoard.nodes = [
      {
        id: "s-bbca-2",
        type: "stock",
        x: 100,
        y: 100,
        width: 272,
        zIndex: 1,
        ticker: "BBCA",
        name: "Bank Central Asia Tbk",
        sector: "Keuangan",
        range: "3Bl",
      },
    ];

    const workspace = {
      version: 1 as const,
      activeBoardId: starter.id,
      boards: [starter, secondBoard],
    };

    expect(findCanvasBacklinks(null, { ticker: "BBCA" })).toEqual([]);
    const bbcaMatches = findCanvasBacklinks(workspace, { ticker: "bbca" });
    expect(bbcaMatches).toHaveLength(2);
    expect(bbcaMatches[0].boardId).toBe(starter.id);

    const newsMatches = findCanvasBacklinks(workspace, { articleId: SAMPLE_NEWS.id });
    expect(newsMatches).toHaveLength(1);
    expect(newsMatches[0].boardId).toBe(starter.id);
    expect(newsMatches[0].matchKinds).toEqual(["news"]);
  });
});

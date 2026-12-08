/**
 * Pure 2.5D Spatial Research Canvas Engine & Cloud-Ready Storage Helpers.
 * Menyediakan skema papan investigasi (News Clipping, Live Stock Chart, Thesis Note, Zone Frame),
 * matematika kurva catenary Bezier (tali merah detektif), transformasi pan/zoom, dan store localStorage.
 */

import type { LiveMarketNewsItem, SentimentType } from "@/types/market";
import type { MarketQuote } from "@/lib/market-data";

export type CanvasTheme = "obsidian" | "warm";
export type CanvasNodeType = "news" | "stock" | "note" | "zone";
export type CanvasEdgeTone = "red" | "teal" | "amber";
export type CanvasEdgeStyle = "solid" | "dashed";
export type CanvasNoteTone = "slate" | "ivory" | "emerald" | "crimson";
export type CanvasZoneTone = "teal" | "amber" | "crimson";
export type CanvasStockRange = "1Bl" | "3Bl" | "1Th";

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface CanvasViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface CanvasBaseNode {
  id: string;
  type: CanvasNodeType;
  x: number;
  y: number;
  width: number;
  height?: number;
  zIndex: number;
}

export interface CanvasNewsNode extends CanvasBaseNode {
  type: "news";
  articleId: string;
  title: string;
  publisher: string;
  publishedWib: string;
  summary: string;
  link: string;
  sentiment: SentimentType;
  tickers: string[];
  imageUrl?: string;
}

export interface CanvasStockNode extends CanvasBaseNode {
  type: "stock";
  ticker: string;
  name: string;
  sector: string;
  range: CanvasStockRange;
}

export interface CanvasNoteNode extends CanvasBaseNode {
  type: "note";
  title: string;
  body: string;
  tone: CanvasNoteTone;
}

export interface CanvasZoneNode extends CanvasBaseNode {
  type: "zone";
  title: string;
  tone: CanvasZoneTone;
  height: number;
}

export type CanvasNode =
  | CanvasNewsNode
  | CanvasStockNode
  | CanvasNoteNode
  | CanvasZoneNode;

export interface CanvasEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  tone: CanvasEdgeTone;
  label: string;
  directed?: boolean;
  style?: CanvasEdgeStyle;
}

export interface CanvasBoard {
  id: string;
  version: 1;
  title: string;
  theme: CanvasTheme;
  viewport: CanvasViewport;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  updatedAt: string;
}

export interface CanvasWorkspaceState {
  version: 1;
  activeBoardId: string;
  boards: CanvasBoard[];
}

export const CANVAS_STORAGE_KEY = "stocksense_research_canvas_v1";
export const MAX_CANVAS_BOARDS = 5;
export const MAX_CANVAS_NODES_PER_BOARD = 40;
export const MAX_CANVAS_EDGES_PER_BOARD = 80;
export const MIN_CANVAS_ZOOM = 0.4;
export const MAX_CANVAS_ZOOM = 1.6;

export function clampCanvasZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.max(MIN_CANVAS_ZOOM, Math.min(MAX_CANVAS_ZOOM, zoom));
}

export function generateCanvasId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

/**
 * Koordinat pin paku (top-center) untuk menggantung benang detektif pada sebuah node.
 */
export function getNodePinAnchor(node: Pick<CanvasBaseNode, "x" | "y" | "width">): CanvasPoint {
  return {
    x: node.x + node.width / 2,
    y: node.y + 10,
  };
}

export interface CatenaryPathGeometry {
  d: string;
  midX: number;
  midY: number;
  controlX: number;
  controlY: number;
  length: number;
}

/**
 * Menghitung path SVG Quadratic Bezier menyerupai benang detektif yang sedikit kendur oleh gravitasi (catenary),
 * beserta titik tengah tepat di atas kurva (t = 0.5) untuk meletakkan label sebab-akibat.
 */
export function computeCatenaryPath(from: CanvasPoint, to: CanvasPoint): CatenaryPathGeometry {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  const sag = Math.min(Math.max(length * 0.14, 18), 96);

  const controlX = (from.x + to.x) / 2;
  const controlY = (from.y + to.y) / 2 + sag;

  // Titik pada kurva Bezier kuadratik untuk t = 0.5: 0.25*P0 + 0.5*CP + 0.25*P1
  const midX = 0.25 * from.x + 0.5 * controlX + 0.25 * to.x;
  const midY = 0.25 * from.y + 0.5 * controlY + 0.25 * to.y;

  const d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${controlX.toFixed(1)} ${controlY.toFixed(1)} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;

  return { d, midX, midY, controlX, controlY, length };
}

/**
 * Mengonversi posisi layar (relatif terhadap kontainer canvas) ke koordinat dunia canvas.
 */
export function screenToCanvas(
  screenX: number,
  screenY: number,
  viewport: CanvasViewport
): CanvasPoint {
  const z = clampCanvasZoom(viewport.zoom);
  return {
    x: (screenX - viewport.x) / z,
    y: (screenY - viewport.y) / z,
  };
}

/**
 * Menghitung viewport baru ketika melakukan zoom dengan titik fokus di posisi pointer.
 */
export function zoomViewportAroundPoint(
  viewport: CanvasViewport,
  nextZoomRaw: number,
  focalScreenX: number,
  focalScreenY: number
): CanvasViewport {
  const nextZoom = clampCanvasZoom(nextZoomRaw);
  const worldBefore = screenToCanvas(focalScreenX, focalScreenY, viewport);
  return {
    zoom: nextZoom,
    x: focalScreenX - worldBefore.x * nextZoom,
    y: focalScreenY - worldBefore.y * nextZoom,
  };
}

/**
 * Menghitung posisi & zoom ideal agar seluruh node di papan terlihat nyaman di layar.
 */
export function computeFitViewport(
  nodes: readonly CanvasNode[],
  containerWidth: number,
  containerHeight: number,
  padding: number = 72
): CanvasViewport {
  if (nodes.length === 0 || containerWidth <= 0 || containerHeight <= 0) {
    return { x: 48, y: 48, zoom: 1 };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const n of nodes) {
    const h = n.height ?? (n.type === "stock" ? 235 : n.type === "news" ? 210 : 190);
    if (n.x < minX) minX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.x + n.width > maxX) maxX = n.x + n.width;
    if (n.y + h > maxY) maxY = n.y + h;
  }

  const contentW = Math.max(120, maxX - minX);
  const contentH = Math.max(120, maxY - minY);
  const availW = Math.max(160, containerWidth - padding * 2);
  const availH = Math.max(160, containerHeight - padding * 2);

  const zoom = clampCanvasZoom(Math.min(availW / contentW, availH / contentH, 1.05));
  const x = (containerWidth - contentW * zoom) / 2 - minX * zoom;
  const y = (containerHeight - contentH * zoom) / 2 - minY * zoom;

  return { x: Math.round(x), y: Math.round(y), zoom: Number(zoom.toFixed(3)) };
}

/**
 * Mencari koordinat penempatan baru agar kartu yang di-pin tidak menumpuk persis di atas kartu lama.
 */
export function findNextPlacement(
  nodes: readonly CanvasNode[],
  baseX: number = 140,
  baseY: number = 120
): CanvasPoint {
  const nonZone = nodes.filter((n) => n.type !== "zone");
  if (nonZone.length === 0) return { x: baseX, y: baseY };

  let candidateX = baseX;
  let candidateY = baseY;
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const collides = nonZone.some(
      (n) => Math.abs(n.x - candidateX) < 70 && Math.abs(n.y - candidateY) < 70
    );
    if (!collides) {
      return { x: candidateX, y: candidateY };
    }
    candidateX += 42;
    candidateY += 36;
  }
  return { x: baseX + nonZone.length * 28, y: baseY + nonZone.length * 24 };
}

export function createEmptyBoard(title: string = "Papan Riset Baru", theme: CanvasTheme = "warm"): CanvasBoard {
  return {
    id: generateCanvasId("board"),
    version: 1,
    title: title.trim() || "Papan Riset Baru",
    theme,
    viewport: { x: 88, y: 36, zoom: 0.95 },
    nodes: [],
    edges: [],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Membuat template papan investigasi awal siap pakai agar pengguna langsung merasakan
 * alur "Berita -> Chart Saham -> Catatan Tesis" dengan benang merah detektif.
 */
export function createStarterInvestigationBoard(
  liveNewsItems: readonly LiveMarketNewsItem[] = [],
  quotes: Record<string, MarketQuote> = {}
): CanvasBoard {
  const sampleNews =
    liveNewsItems.find((n) => n.tickers.includes("BBCA") || n.tickers.includes("BMRI")) ??
    liveNewsItems[0] ??
    null;

  const zoneId = "node_zone_starter";
  const newsId = "node_news_starter";
  const stockAId = "node_stock_bbca";
  const stockBId = "node_stock_bmri";
  const noteId = "node_note_starter";

  const bbcaQuote = quotes["BBCA"];
  const bmriQuote = quotes["BMRI"];

  const nodes: CanvasNode[] = [
    {
      id: zoneId,
      type: "zone",
      title: "Investigasi: Sektor Perbankan & Katalis Makro",
      tone: "teal",
      x: 40,
      y: 36,
      width: 1020,
      height: 550,
      zIndex: 0,
    },
    {
      id: newsId,
      type: "news",
      articleId: sampleNews?.id ?? "starter-macro-news",
      title:
        sampleNews?.title ??
        "Arah Suku Bunga & Likuiditas Perbankan Jadi Katalis Utama Pergerakan IHSG",
      publisher: sampleNews?.publisher ?? "Redaksi Pasar BEI",
      publishedWib: sampleNews?.publishedWib ?? "Hari ini",
      summary:
        sampleNews?.summary ??
        "Pelaku pasar mencermati transmisi kebijakan moneter, arus dana asing di bank big-caps, serta pertumbuhan kredit kuartalan.",
      link: sampleNews?.link ?? "https://www.cnbcindonesia.com/market",
      sentiment: sampleNews?.sentiment ?? "NEUTRAL",
      tickers: sampleNews?.tickers?.length ? [...sampleNews.tickers].slice(0, 4) : ["BBCA", "BMRI"],
      imageUrl: sampleNews?.imageUrl,
      x: 84,
      y: 104,
      width: 288,
      zIndex: 2,
    },
    {
      id: stockAId,
      type: "stock",
      ticker: "BBCA",
      name: bbcaQuote?.name ?? "Bank Central Asia Tbk",
      sector: bbcaQuote?.sector ?? "Keuangan",
      range: "3Bl",
      x: 448,
      y: 88,
      width: 272,
      zIndex: 3,
    },
    {
      id: stockBId,
      type: "stock",
      ticker: "BMRI",
      name: bmriQuote?.name ?? "Bank Mandiri (Persero) Tbk",
      sector: bmriQuote?.sector ?? "Keuangan",
      range: "3Bl",
      x: 758,
      y: 148,
      width: 272,
      zIndex: 4,
    },
    {
      id: noteId,
      type: "note",
      title: "Tesis & Checklist Pantauan",
      body: "• Pantau reaksi harga BBCA & BMRI terhadap sentimen makro & aliran dana asing.\n• Catat area akumulasi bertahap saat valuasi P/E mendekati -1 SD.\n• Tarik dari pin merah di atas kartu mana saja untuk menghubungkan bukti baru.",
      tone: "ivory",
      x: 416,
      y: 358,
      width: 310,
      zIndex: 5,
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: "edge_starter_1",
      fromNodeId: newsId,
      toNodeId: stockAId,
      tone: "red",
      label: "Katalis Utama",
    },
    {
      id: "edge_starter_2",
      fromNodeId: stockAId,
      toNodeId: stockBId,
      tone: "amber",
      label: "Korelasi Big-4 Bank",
    },
    {
      id: "edge_starter_3",
      fromNodeId: stockAId,
      toNodeId: noteId,
      tone: "teal",
      label: "Dukung Tesis Entry",
    },
  ];

  return {
    id: "board_starter_bei",
    version: 1,
    title: "Investigasi Perbankan BEI",
    theme: "warm",
    viewport: { x: 88, y: 28, zoom: 0.92 },
    nodes,
    edges,
    updatedAt: new Date().toISOString(),
  };
}

// --- Strict Sanitization for LocalStorage & JSON Import (Untrusted Input Guard) ---

function readFinite(v: unknown, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? v : fallback;
}

function readCleanStr(v: unknown, maxLen: number, fallback: string = ""): string {
  if (typeof v !== "string") return fallback;
  return v.slice(0, maxLen);
}

function sanitizeSafeUrl(raw: unknown): string {
  if (typeof raw !== "string") return "";
  try {
    const u = new URL(raw.trim());
    if (u.protocol === "https:" || u.protocol === "http:") {
      return u.toString();
    }
  } catch {
    return "";
  }
  return "";
}

export function sanitizeCanvasNode(raw: unknown, idx: number): CanvasNode | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const type = r.type;
  const id = readCleanStr(r.id, 80) || generateCanvasId("node");
  const x = Math.max(-6000, Math.min(6000, readFinite(r.x, 100 + idx * 30)));
  const y = Math.max(-6000, Math.min(6000, readFinite(r.y, 100 + idx * 30)));
  const zIndex = Math.max(0, Math.min(500, Math.floor(readFinite(r.zIndex, idx + 1))));

  if (type === "news") {
    const sentiment: SentimentType =
      r.sentiment === "BULLISH" || r.sentiment === "BEARISH" ? r.sentiment : "NEUTRAL";
    const tickers = Array.isArray(r.tickers)
      ? r.tickers
        .filter((t): t is string => typeof t === "string" && /^[A-Z]{2,5}$/.test(t.trim().toUpperCase()))
        .map((t) => t.trim().toUpperCase())
        .slice(0, 6)
      : [];
    return {
      id,
      type: "news",
      x,
      y,
      width: Math.max(230, Math.min(420, readFinite(r.width, 288))),
      zIndex,
      articleId: readCleanStr(r.articleId, 160, id),
      title: readCleanStr(r.title, 240, "Kliping Berita"),
      publisher: readCleanStr(r.publisher, 80, "Berita Pasar"),
      publishedWib: readCleanStr(r.publishedWib, 48, "Terkini"),
      summary: readCleanStr(r.summary, 400, ""),
      link: sanitizeSafeUrl(r.link),
      sentiment,
      tickers,
      imageUrl: sanitizeSafeUrl(r.imageUrl) || undefined,
    };
  }

  if (type === "stock") {
    const rawTicker = readCleanStr(r.ticker, 6).trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(rawTicker)) return null;
    const ticker = rawTicker;
    const range: CanvasStockRange =
      r.range === "1Bl" || r.range === "1Th" ? r.range : "3Bl";
    return {
      id,
      type: "stock",
      x,
      y,
      width: Math.max(240, Math.min(400, readFinite(r.width, 272))),
      zIndex,
      ticker,
      name: readCleanStr(r.name, 120, ticker),
      sector: readCleanStr(r.sector, 80, "Saham BEI"),
      range,
    };
  }

  if (type === "note") {
    const tone: CanvasNoteTone =
      r.tone === "ivory" || r.tone === "emerald" || r.tone === "crimson" ? r.tone : "slate";
    return {
      id,
      type: "note",
      x,
      y,
      width: Math.max(220, Math.min(440, readFinite(r.width, 290))),
      zIndex,
      title: readCleanStr(r.title, 120, "Catatan Tesis"),
      body: readCleanStr(r.body, 1500, ""),
      tone,
    };
  }

  if (type === "zone") {
    const tone: CanvasZoneTone =
      r.tone === "amber" || r.tone === "crimson" ? r.tone : "teal";
    return {
      id,
      type: "zone",
      x,
      y,
      width: Math.max(280, Math.min(1800, readFinite(r.width, 520))),
      height: Math.max(200, Math.min(1400, readFinite(r.height, 360))),
      zIndex: 0,
      title: readCleanStr(r.title, 120, "Area Investigasi"),
      tone,
    };
  }

  return null;
}

export function sanitizeCanvasBoard(raw: unknown): CanvasBoard | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = readCleanStr(r.id, 80) || generateCanvasId("board");
  const title = readCleanStr(r.title, 80, "Papan Riset").trim() || "Papan Riset";
  const theme: CanvasTheme = r.theme === "obsidian" ? "obsidian" : "warm";

  const rawVp = (r.viewport && typeof r.viewport === "object"
    ? (r.viewport as Record<string, unknown>)
    : {}) as Record<string, unknown>;
  const viewport: CanvasViewport = {
    x: Math.max(-8000, Math.min(8000, readFinite(rawVp.x, 40))),
    y: Math.max(-8000, Math.min(8000, readFinite(rawVp.y, 40))),
    zoom: clampCanvasZoom(readFinite(rawVp.zoom, 0.95)),
  };

  const nodes: CanvasNode[] = [];
  const nodeIds = new Set<string>();
  if (Array.isArray(r.nodes)) {
    for (let i = 0; i < r.nodes.length && nodes.length < MAX_CANVAS_NODES_PER_BOARD; i += 1) {
      const sanitized = sanitizeCanvasNode(r.nodes[i], i);
      if (sanitized && !nodeIds.has(sanitized.id)) {
        nodeIds.add(sanitized.id);
        nodes.push(sanitized);
      }
    }
  }

  const edges: CanvasEdge[] = [];
  const edgePairKeys = new Set<string>();
  if (Array.isArray(r.edges)) {
    for (let i = 0; i < r.edges.length && edges.length < MAX_CANVAS_EDGES_PER_BOARD; i += 1) {
      const er = r.edges[i] as Record<string, unknown> | null;
      if (!er || typeof er !== "object") continue;
      const fromNodeId = readCleanStr(er.fromNodeId, 80);
      const toNodeId = readCleanStr(er.toNodeId, 80);
      if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) continue;
      if (!nodeIds.has(fromNodeId) || !nodeIds.has(toNodeId)) continue;
      const pairKey =
        fromNodeId < toNodeId ? `${fromNodeId}::${toNodeId}` : `${toNodeId}::${fromNodeId}`;
      if (edgePairKeys.has(pairKey)) continue;
      edgePairKeys.add(pairKey);

      const tone: CanvasEdgeTone =
        er.tone === "teal" || er.tone === "amber" ? er.tone : "red";
      const style: CanvasEdgeStyle = er.style === "dashed" ? "dashed" : "solid";
      const directed = typeof er.directed === "boolean" ? er.directed : true;
      edges.push({
        id: readCleanStr(er.id, 80) || generateCanvasId("edge"),
        fromNodeId,
        toNodeId,
        tone,
        label: readCleanStr(er.label, 80, ""),
        directed,
        style,
      });
    }
  }

  return {
    id,
    version: 1,
    title,
    theme,
    viewport,
    nodes,
    edges,
    updatedAt: readCleanStr(r.updatedAt, 48, new Date().toISOString()),
  };
}

export function sanitizeCanvasWorkspace(raw: unknown): CanvasWorkspaceState | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const parsed = raw as Record<string, unknown>;

  // Mendukung format single-board maupun multi-board workspace
  if (Array.isArray(parsed.nodes) && !Array.isArray(parsed.boards)) {
    const single = sanitizeCanvasBoard(parsed);
    if (!single) return null;
    return {
      version: 1,
      activeBoardId: single.id,
      boards: [single],
    };
  }

  if (!Array.isArray(parsed.boards)) return null;
  const boards: CanvasBoard[] = [];
  const seenIds = new Set<string>();
  for (const b of parsed.boards) {
    if (boards.length >= MAX_CANVAS_BOARDS) break;
    const clean = sanitizeCanvasBoard(b);
    if (clean && !seenIds.has(clean.id)) {
      seenIds.add(clean.id);
      boards.push(clean);
    }
  }
  if (boards.length === 0) return null;

  const rawActive = typeof parsed.activeBoardId === "string" ? parsed.activeBoardId : "";
  const activeBoardId = seenIds.has(rawActive) ? rawActive : boards[0].id;
  return {
    version: 1,
    activeBoardId,
    boards,
  };
}

export function parseCanvasWorkspaceJson(rawJson: string | null | undefined): CanvasWorkspaceState | null {
  if (!rawJson) return null;
  try {
    return sanitizeCanvasWorkspace(JSON.parse(rawJson));
  } catch {
    return null;
  }
}

/**
 * Mengembalikan daftar ID kartu non-zona yang titik pusatnya berada di dalam bingkai sebuah Zona.
 * Dipakai saat drag Zona agar seluruh kartu di dalamnya ikut berpindah serentak (Miro/Heptabase UX).
 */
export function getNodesInsideZone(
  zone: CanvasZoneNode,
  nodes: readonly CanvasNode[]
): string[] {
  const minX = zone.x;
  const maxX = zone.x + zone.width;
  const minY = zone.y;
  const maxY = zone.y + zone.height;

  const inside: string[] = [];
  for (const node of nodes) {
    if (node.type === "zone" || node.id === zone.id) continue;
    const estH = node.height ?? (node.type === "stock" ? 230 : node.type === "news" ? 210 : 180);
    const cx = node.x + node.width / 2;
    const cy = node.y + estH / 2;
    if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) {
      inside.push(node.id);
    }
  }
  return inside;
}

// --- Pure Board Mutation Helpers (untuk Pin dari Berita / Terminal) ---

export function addNewsNodeToBoard(board: CanvasBoard, story: LiveMarketNewsItem): CanvasBoard {
  const existing = board.nodes.find((n) => n.type === "news" && n.articleId === story.id);
  if (existing) {
    return board;
  }
  if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) {
    return board;
  }

  const pos = findNextPlacement(board.nodes, 120, 110);
  const maxZ = board.nodes.reduce((m, n) => Math.max(m, n.zIndex), 1);
  const node: CanvasNewsNode = {
    id: generateCanvasId("news"),
    type: "news",
    x: pos.x,
    y: pos.y,
    width: 288,
    zIndex: maxZ + 1,
    articleId: story.id,
    title: story.title,
    publisher: story.publisher,
    publishedWib: story.publishedWib,
    summary: story.summary,
    link: story.link,
    sentiment: story.sentiment,
    tickers: [...story.tickers].slice(0, 5),
    imageUrl: story.imageUrl,
  };

  return {
    ...board,
    nodes: [...board.nodes, node],
    updatedAt: new Date().toISOString(),
  };
}

export function addStockNodeToBoard(
  board: CanvasBoard,
  stock: { ticker: string; name?: string; sector?: string }
): CanvasBoard {
  const ticker = stock.ticker.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(ticker)) return board;
  const existing = board.nodes.find((n) => n.type === "stock" && n.ticker === ticker);
  if (existing) {
    return board;
  }
  if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) {
    return board;
  }

  const pos = findNextPlacement(board.nodes, 420, 110);
  const maxZ = board.nodes.reduce((m, n) => Math.max(m, n.zIndex), 1);
  const node: CanvasStockNode = {
    id: generateCanvasId("stock"),
    type: "stock",
    x: pos.x,
    y: pos.y,
    width: 272,
    zIndex: maxZ + 1,
    ticker,
    name: stock.name || ticker,
    sector: stock.sector || "Saham BEI",
    range: "3Bl",
  };

  return {
    ...board,
    nodes: [...board.nodes, node],
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Memindahkan 1 kartu non-zona ke lapisan teratas sambil menormalisasi ulang seluruh zIndex
 * non-zona menjadi rentang padat 1..N agar zIndex tidak pernah melampaui layer tali SVG atau kartu drag.
 */
export function bringNodeToFrontNormalized(
  nodes: readonly CanvasNode[],
  nodeId: string
): CanvasNode[] {
  const target = nodes.find((n) => n.id === nodeId);
  if (!target || target.type === "zone") {
    return [...nodes];
  }
  const nonZoneOrdered = nodes
    .filter((n) => n.type !== "zone" && n.id !== nodeId)
    .sort((a, b) => a.zIndex - b.zIndex);
  const zMap = new Map<string, number>();
  nonZoneOrdered.forEach((n, idx) => {
    zMap.set(n.id, idx + 1);
  });
  zMap.set(nodeId, nonZoneOrdered.length + 1);

  return nodes.map((n) => {
    if (n.type === "zone") {
      return n.zIndex === 0 ? n : { ...n, zIndex: 0 };
    }
    const nextZ = zMap.get(n.id) ?? 1;
    return n.zIndex === nextZ ? n : { ...n, zIndex: nextZ };
  });
}

// --- Client-Side Reactive localStorage Store (useSyncExternalStore) ---

const canvasListeners = new Set<() => void>();
let lastThemeRawCache: string | null = null;
let lastThemeValueCache: CanvasTheme = "warm";

function notifyCanvasListeners() {
  for (const listener of canvasListeners) {
    listener();
  }
}

export function readCanvasStorageSnapshot(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(CANVAS_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function getCanvasServerSnapshot(): string {
  return "";
}

/**
 * Primitive theme snapshot untuk root Navbar (page.tsx):
 * Mengembalikan "warm" | "obsidian" sehingga HomeContent TIDAK ikut re-render saat drag/pan/zoom Canvas.
 */
export function readCanvasThemeSnapshot(): CanvasTheme {
  const raw = readCanvasStorageSnapshot();
  if (raw === lastThemeRawCache) {
    return lastThemeValueCache;
  }
  lastThemeRawCache = raw;
  if (!raw) {
    lastThemeValueCache = "warm";
    return lastThemeValueCache;
  }
  try {
    const parsed = JSON.parse(raw) as {
      activeBoardId?: unknown;
      boards?: Array<{ id?: unknown; theme?: unknown }>;
    };
    if (Array.isArray(parsed?.boards) && parsed.boards.length > 0) {
      const active =
        parsed.boards.find((b) => b?.id === parsed.activeBoardId) ?? parsed.boards[0];
      lastThemeValueCache = active?.theme === "obsidian" ? "obsidian" : "warm";
      return lastThemeValueCache;
    }
  } catch {
    // Fallback aman ke warm
  }
  lastThemeValueCache = "warm";
  return lastThemeValueCache;
}

export function getCanvasThemeServerSnapshot(): CanvasTheme {
  return "warm";
}

export function subscribeCanvasStorage(listener: () => void): () => void {
  canvasListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CANVAS_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    canvasListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

export function writeCanvasWorkspaceStorage(state: CanvasWorkspaceState): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CANVAS_STORAGE_KEY, JSON.stringify(state));
    notifyCanvasListeners();
  } catch {
    // Abaikan quota error
  }
}

function ensureWorkspaceInStorage(): CanvasWorkspaceState {
  const existing = parseCanvasWorkspaceJson(readCanvasStorageSnapshot());
  if (existing) return existing;
  const starter = createStarterInvestigationBoard();
  return {
    version: 1,
    activeBoardId: starter.id,
    boards: [starter],
  };
}

export function pinNewsToActiveCanvasBoard(story: LiveMarketNewsItem): {
  boardTitle: string;
  alreadyPinned: boolean;
} {
  const ws = ensureWorkspaceInStorage();
  const active = ws.boards.find((b) => b.id === ws.activeBoardId) ?? ws.boards[0];
  const alreadyPinned = active.nodes.some((n) => n.type === "news" && n.articleId === story.id);
  if (alreadyPinned) {
    return { boardTitle: active.title, alreadyPinned: true };
  }
  const updatedBoard = addNewsNodeToBoard(active, story);
  const nextWs: CanvasWorkspaceState = {
    ...ws,
    boards: ws.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
  };
  writeCanvasWorkspaceStorage(nextWs);
  return { boardTitle: active.title, alreadyPinned: false };
}

export function pinStockToActiveCanvasBoard(stock: {
  ticker: string;
  name?: string;
  sector?: string;
}): {
  boardTitle: string;
  alreadyPinned: boolean;
} {
  const ws = ensureWorkspaceInStorage();
  const active = ws.boards.find((b) => b.id === ws.activeBoardId) ?? ws.boards[0];
  const upper = stock.ticker.trim().toUpperCase();
  const alreadyPinned = active.nodes.some((n) => n.type === "stock" && n.ticker === upper);
  if (alreadyPinned) {
    return { boardTitle: active.title, alreadyPinned: true };
  }
  const updatedBoard = addStockNodeToBoard(active, stock);
  const nextWs: CanvasWorkspaceState = {
    ...ws,
    boards: ws.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
  };
  writeCanvasWorkspaceStorage(nextWs);
  return { boardTitle: active.title, alreadyPinned: false };
}

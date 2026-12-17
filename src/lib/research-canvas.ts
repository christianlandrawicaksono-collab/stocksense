/**
 * Pure 2.5D Spatial Research Canvas Engine & Cloud-Ready Storage Helpers.
 * Menyediakan skema papan investigasi (News Clipping, Live Stock Chart, Thesis Note, Zone Frame),
 * matematika kurva catenary Bezier (tali merah detektif), transformasi pan/zoom, dan store localStorage.
 */

import type { LiveMarketNewsItem, MarketTickerItem, SentimentType } from "@/types/market";
import type { MarketQuote } from "@/lib/market-data";
import { IDX_UNIVERSE_BY_TICKER } from "@/lib/idx-universe";
import {
  createEpistemicMeta,
  isCanvasEvidenceStatus,
  sanitizeEpistemicMeta,
  toCanvasEvidenceStatus,
  toDefaultEvidenceTier,
  type CanvasEvidenceStatus,
  type EpistemicMeta,
  type EvidenceTier,
} from "@/lib/epistemic";

export type { CanvasEvidenceStatus, EpistemicMeta, EvidenceTier };

export type CanvasTheme = "obsidian" | "warm";
export type CanvasNodeType = "news" | "stock" | "note" | "zone" | "macro" | "video";
export type CanvasEdgeTone = "red" | "teal" | "amber";
export type CanvasEdgeStyle = "solid" | "dashed";
export type CanvasEdgeRelation = "supports" | "contradicts" | "catalyst" | "hedges";
export type CanvasNoteTone = "slate" | "ivory" | "emerald" | "crimson";
export type CanvasZoneTone = "teal" | "amber" | "crimson";
export type CanvasStockRange = "1Bl" | "3Bl" | "1Th";

export const CANVAS_EDGE_RELATIONS: readonly CanvasEdgeRelation[] = [
  "supports",
  "contradicts",
  "catalyst",
  "hedges",
] as const;

export function isCanvasEdgeRelation(raw: unknown): raw is CanvasEdgeRelation {
  return (
    typeof raw === "string" &&
    (CANVAS_EDGE_RELATIONS as readonly string[]).includes(raw)
  );
}

export const COLLAPSED_ZONE_HEIGHT = 44;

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
  evidenceStatus?: CanvasEvidenceStatus;
  epistemic?: EpistemicMeta;
  createdAt?: string;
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
  thesisTargetPrice?: number;
  invalidationPrice?: number;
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
  collapsed?: boolean;
}

export interface CanvasMacroNode extends CanvasBaseNode {
  type: "macro";
  symbol: string;
  name: string;
  note: string;
}

export interface CanvasVideoNode extends CanvasBaseNode {
  type: "video";
  videoId: string;
  title: string;
  channelName: string;
  publishedWib: string;
  durationLabel?: string;
  isLive?: boolean;
  thumbnailUrl: string;
  watchUrl: string;
  matchedTickers: string[];
}

export type CanvasNode =
  | CanvasNewsNode
  | CanvasStockNode
  | CanvasNoteNode
  | CanvasZoneNode
  | CanvasMacroNode
  | CanvasVideoNode;

export interface CanvasAlignmentGuide {
  orientation: "vertical" | "horizontal";
  position: number;
  start: number;
  end: number;
}

export interface CanvasEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  tone: CanvasEdgeTone;
  label: string;
  directed?: boolean;
  style?: CanvasEdgeStyle;
  relation?: CanvasEdgeRelation;
  evidenceStatus?: CanvasEvidenceStatus;
  epistemic?: EpistemicMeta;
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
export const MAX_CANVAS_BOARDS = 8;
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
export function getEstimatedNodeHeight(node: CanvasNode): number {
  if (node.type === "zone" && node.collapsed) {
    return COLLAPSED_ZONE_HEIGHT;
  }
  if (typeof node.height === "number" && Number.isFinite(node.height) && node.height > 0) {
    return node.height;
  }
  switch (node.type) {
    case "stock":
      return node.thesisTargetPrice || node.invalidationPrice ? 268 : 244;
    case "news":
      return node.imageUrl ? 310 : 210;
    case "video":
      return 276;
    case "macro":
      return 168;
    case "note":
      return 190;
    case "zone":
      return 360;
  }
}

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
    const h = getEstimatedNodeHeight(n);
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
 * Menghitung viewport untuk menyorot tepat ke satu kartu (digunakan saat Jump dari In-Board Search).
 */
export function computeFocusNodeViewport(
  node: CanvasNode,
  containerWidth: number,
  containerHeight: number,
  currentZoom: number = 1
): CanvasViewport {
  const targetZoom = clampCanvasZoom(Math.max(0.88, Math.min(1.15, currentZoom)));
  const h = getEstimatedNodeHeight(node);
  const centerX = node.x + node.width / 2;
  const centerY = node.y + h / 2;
  return {
    zoom: Number(targetZoom.toFixed(3)),
    x: Math.round(containerWidth / 2 - centerX * targetZoom),
    y: Math.round(containerHeight / 2 - centerY * targetZoom),
  };
}

/**
 * Mencari koordinat penempatan baru bebas tabrakan AABB agar kartu yang di-pin
 * dari Berita / Terminal / Screener tidak menimpa kartu lama di papan.
 */
export function findNextPlacement(
  nodes: readonly CanvasNode[],
  baseX: number = 140,
  baseY: number = 120,
  cardWidth: number = 280,
  cardHeight: number = 230
): CanvasPoint {
  const nonZone = nodes.filter((n) => n.type !== "zone");
  if (nonZone.length === 0) return { x: baseX, y: baseY };

  const pad = 22;
  const overlapsAny = (cx: number, cy: number): boolean =>
    nonZone.some((n) => {
      const nh = getEstimatedNodeHeight(n);
      return !(
        cx + cardWidth + pad <= n.x ||
        cx >= n.x + n.width + pad ||
        cy + cardHeight + pad <= n.y ||
        cy >= n.y + nh + pad
      );
    });

  if (!overlapsAny(baseX, baseY)) {
    return { x: baseX, y: baseY };
  }

  // Cari kolom kosong di kanan kartu terkanan, lalu berbaris rapi ke bawah
  const minX = Math.min(...nonZone.map((n) => n.x));
  const maxRight = Math.max(...nonZone.map((n) => n.x + n.width));
  const startRowY = Math.min(baseY, ...nonZone.map((n) => n.y));
  const colStep = cardWidth + 32;
  const rowStep = cardHeight + 32;

  // Coba slot rapi di sisi kanan papan terlebih dulu (3 baris)
  for (let row = 0; row < 4; row += 1) {
    const cx = Math.round(maxRight + 32);
    const cy = Math.round(Math.max(72, startRowY + row * rowStep));
    if (!overlapsAny(cx, cy)) {
      return { x: cx, y: cy };
    }
  }

  // Fallback grid scan mulai dari kiri bawah area existing
  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 5; col += 1) {
      const cx = Math.round(Math.max(60, minX) + col * colStep);
      const cy = Math.round(Math.max(72, baseY) + row * rowStep);
      if (!overlapsAny(cx, cy)) {
        return { x: cx, y: cy };
      }
    }
  }

  return { x: Math.round(maxRight + 32), y: baseY };
}

/**
 * Menghitung magnetic snap & garis bantu alignment saat menyeret sebuah kartu terhadap kartu lain.
 */
export function computeAlignmentSnap(
  draggingNode: CanvasNode,
  proposedX: number,
  proposedY: number,
  otherNodes: readonly CanvasNode[],
  threshold: number = 8
): { x: number; y: number; guides: CanvasAlignmentGuide[] } {
  const dragW = draggingNode.width;
  const dragH = getEstimatedNodeHeight(draggingNode);
  const peers = otherNodes.filter((n) => n.id !== draggingNode.id && n.type !== "zone");
  if (peers.length === 0) {
    return { x: proposedX, y: proposedY, guides: [] };
  }

  let bestDx: number | null = null;
  let bestXGuide: CanvasAlignmentGuide | null = null;
  let bestDy: number | null = null;
  let bestYGuide: CanvasAlignmentGuide | null = null;

  const dragXs = [proposedX, proposedX + dragW / 2, proposedX + dragW];
  const dragYs = [proposedY, proposedY + dragH / 2, proposedY + dragH];

  for (const peer of peers) {
    const peerW = peer.width;
    const peerH = getEstimatedNodeHeight(peer);
    const peerXs = [peer.x, peer.x + peerW / 2, peer.x + peerW];
    const peerYs = [peer.y, peer.y + peerH / 2, peer.y + peerH];

    for (const dxAnchor of dragXs) {
      for (const pxAnchor of peerXs) {
        const delta = pxAnchor - dxAnchor;
        if (Math.abs(delta) <= threshold && (bestDx === null || Math.abs(delta) < Math.abs(bestDx))) {
          bestDx = delta;
          bestXGuide = {
            orientation: "vertical",
            position: Math.round(pxAnchor),
            start: Math.round(Math.min(proposedY, peer.y) - 20),
            end: Math.round(Math.max(proposedY + dragH, peer.y + peerH) + 20),
          };
        }
      }
    }

    for (const dyAnchor of dragYs) {
      for (const pyAnchor of peerYs) {
        const delta = pyAnchor - dyAnchor;
        if (Math.abs(delta) <= threshold && (bestDy === null || Math.abs(delta) < Math.abs(bestDy))) {
          bestDy = delta;
          bestYGuide = {
            orientation: "horizontal",
            position: Math.round(pyAnchor),
            start: Math.round(Math.min(proposedX, peer.x) - 20),
            end: Math.round(Math.max(proposedX + dragW, peer.x + peerW) + 20),
          };
        }
      }
    }
  }

  const guides: CanvasAlignmentGuide[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    x: bestDx !== null ? Math.round(proposedX + bestDx) : proposedX,
    y: bestDy !== null ? Math.round(proposedY + bestDy) : proposedY,
    guides,
  };
}

/**
 * Pencarian kartu in-board (Ctrl+F / /) berdasarkan ticker, simbol makro, judul, atau isi catatan.
 */
export function searchBoardNodes(nodes: readonly CanvasNode[], rawQuery: string): CanvasNode[] {
  const q = rawQuery.trim().toLowerCase();
  const searchable = nodes.filter((n) => n.type !== "zone");
  if (!q) {
    return searchable.slice(0, 12);
  }
  return searchable
    .filter((n) => {
      switch (n.type) {
        case "stock":
          return (
            n.ticker.toLowerCase().includes(q) ||
            n.name.toLowerCase().includes(q) ||
            n.sector.toLowerCase().includes(q)
          );
        case "news":
          return (
            n.title.toLowerCase().includes(q) ||
            n.publisher.toLowerCase().includes(q) ||
            n.summary.toLowerCase().includes(q) ||
            n.tickers.some((t) => t.toLowerCase().includes(q))
          );
        case "macro":
          return (
            n.symbol.toLowerCase().includes(q) ||
            n.name.toLowerCase().includes(q) ||
            n.note.toLowerCase().includes(q)
          );
        case "video":
          return (
            n.title.toLowerCase().includes(q) ||
            n.channelName.toLowerCase().includes(q) ||
            n.matchedTickers.some((t) => t.toLowerCase().includes(q))
          );
        case "note":
          return n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
        default:
          return false;
      }
    })
    .slice(0, 12);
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
      width: 1030,
      height: 590,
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
      x: 72,
      y: 96,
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
      x: 432,
      y: 82,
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
      x: 766,
      y: 128,
      width: 272,
      zIndex: 4,
    },
    {
      id: noteId,
      type: "note",
      title: "Tesis & Checklist Pantauan",
      body: "• Pantau reaksi harga BBCA & BMRI terhadap sentimen makro & aliran dana asing.\n• Catat area akumulasi bertahap saat valuasi P/E mendekati -1 SD.\n• Tarik dari pin di atas kartu mana saja untuk menghubungkan bukti baru.",
      tone: "ivory",
      x: 420,
      y: 410,
      width: 320,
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

function sanitizeThesisPrice(raw: unknown): number | undefined {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return undefined;
  if (raw <= 0 || raw > 10_000_000) return undefined;
  const rounded = Math.round(raw);
  return rounded >= 1 ? rounded : undefined;
}

export function sanitizeCanvasNode(raw: unknown, idx: number): CanvasNode | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const type = r.type;
  const id = readCleanStr(r.id, 80) || generateCanvasId("node");
  const x = Math.max(-6000, Math.min(6000, readFinite(r.x, 100 + idx * 30)));
  const y = Math.max(-6000, Math.min(6000, readFinite(r.y, 100 + idx * 30)));
  const zIndex = Math.max(0, Math.min(500, Math.floor(readFinite(r.zIndex, idx + 1))));

  const evidenceStatus = isCanvasEvidenceStatus(r.evidenceStatus)
    ? r.evidenceStatus
    : undefined;
  const epistemic = sanitizeEpistemicMeta(r.epistemic);
  const createdAt = readCleanStr(r.createdAt, 48) || undefined;
  const baseMeta = {
    ...(evidenceStatus ? { evidenceStatus } : {}),
    ...(epistemic ? { epistemic } : {}),
    ...(createdAt ? { createdAt } : {}),
  };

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
      ...baseMeta,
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
    const thesisTargetPrice = sanitizeThesisPrice(r.thesisTargetPrice);
    const invalidationPrice = sanitizeThesisPrice(r.invalidationPrice);
    return {
      id,
      type: "stock",
      x,
      y,
      width: Math.max(240, Math.min(400, readFinite(r.width, 272))),
      zIndex,
      ...baseMeta,
      ticker,
      name: readCleanStr(r.name, 120, ticker),
      sector: readCleanStr(r.sector, 80, "Saham BEI"),
      range,
      ...(thesisTargetPrice !== undefined ? { thesisTargetPrice } : {}),
      ...(invalidationPrice !== undefined ? { invalidationPrice } : {}),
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
      ...baseMeta,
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
      ...(r.collapsed === true ? { collapsed: true } : {}),
    };
  }

  if (type === "macro") {
    const symbol = readCleanStr(r.symbol, 20).trim().toUpperCase();
    if (!symbol || !/^[A-Z0-9/&.\-\s]{1,20}$/.test(symbol)) return null;
    return {
      id,
      type: "macro",
      x,
      y,
      width: Math.max(220, Math.min(360, readFinite(r.width, 256))),
      zIndex,
      ...baseMeta,
      symbol,
      name: readCleanStr(r.name, 100, symbol),
      note: readCleanStr(r.note, 280, ""),
    };
  }

  if (type === "video") {
    const videoId = readCleanStr(r.videoId, 16).trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return null;
    const matchedTickers = Array.isArray(r.matchedTickers)
      ? r.matchedTickers
          .filter((t): t is string => typeof t === "string" && /^[A-Z]{2,5}$/.test(t.trim().toUpperCase()))
          .map((t) => t.trim().toUpperCase())
          .slice(0, 6)
      : [];
    const safeThumb =
      sanitizeSafeUrl(r.thumbnailUrl) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
    const safeWatch =
      sanitizeSafeUrl(r.watchUrl) || `https://www.youtube.com/watch?v=${videoId}`;
    return {
      id,
      type: "video",
      x,
      y,
      width: Math.max(260, Math.min(400, readFinite(r.width, 296))),
      zIndex,
      ...baseMeta,
      videoId,
      title: readCleanStr(r.title, 200, "Kliping Video Pasar"),
      channelName: readCleanStr(r.channelName, 80, "Video Desk"),
      publishedWib: readCleanStr(r.publishedWib, 48, "Terkini"),
      durationLabel: readCleanStr(r.durationLabel, 24) || undefined,
      isLive: Boolean(r.isLive),
      thumbnailUrl: safeThumb,
      watchUrl: safeWatch,
      matchedTickers,
    };
  }

  return null;
}

export function sanitizeCanvasEdge(
  raw: unknown,
  validNodeIds?: ReadonlySet<string>,
  edgePairKeys?: Set<string>
): CanvasEdge | null {
  if (!raw || typeof raw !== "object") return null;
  const er = raw as Record<string, unknown>;
  const fromNodeId = readCleanStr(er.fromNodeId, 80);
  const toNodeId = readCleanStr(er.toNodeId, 80);
  if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return null;
  if (validNodeIds && (!validNodeIds.has(fromNodeId) || !validNodeIds.has(toNodeId))) {
    return null;
  }
  const pairKey =
    fromNodeId < toNodeId ? `${fromNodeId}::${toNodeId}` : `${toNodeId}::${fromNodeId}`;
  if (edgePairKeys) {
    if (edgePairKeys.has(pairKey)) return null;
    edgePairKeys.add(pairKey);
  }

  const tone: CanvasEdgeTone =
    er.tone === "teal" || er.tone === "amber" ? er.tone : "red";
  const style: CanvasEdgeStyle = er.style === "dashed" ? "dashed" : "solid";
  const directed = typeof er.directed === "boolean" ? er.directed : true;
  const relation = isCanvasEdgeRelation(er.relation) ? er.relation : undefined;
  const edgeStatus = isCanvasEvidenceStatus(er.evidenceStatus)
    ? er.evidenceStatus
    : undefined;
  const edgeEpistemic = sanitizeEpistemicMeta(er.epistemic);

  return {
    id: readCleanStr(er.id, 80) || generateCanvasId("edge"),
    fromNodeId,
    toNodeId,
    tone,
    label: readCleanStr(er.label, 80, ""),
    directed,
    style,
    ...(relation ? { relation } : {}),
    ...(edgeStatus ? { evidenceStatus: edgeStatus } : {}),
    ...(edgeEpistemic ? { epistemic: edgeEpistemic } : {}),
  };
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
      const sanitizedEdge = sanitizeCanvasEdge(r.edges[i], nodeIds, edgePairKeys);
      if (sanitizedEdge) {
        edges.push(sanitizedEdge);
      }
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
  const nowIso = new Date().toISOString();
  const node: CanvasNewsNode = {
    id: generateCanvasId("news"),
    type: "news",
    x: pos.x,
    y: pos.y,
    width: 288,
    zIndex: maxZ + 1,
    evidenceStatus: "claim",
    createdAt: story.publishedAt || nowIso,
    epistemic: createEpistemicMeta({
      tier: "media_claim",
      asOf: story.publishedAt || nowIso,
      sourceLabel: story.publisher || "Feed RSS Berita",
      methodNote: "Kliping liputan berita pasar modal",
    }),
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

  const pos = findNextPlacement(board.nodes, 420, 110, 272, 244);
  const maxZ = board.nodes.reduce((m, n) => Math.max(m, n.zIndex), 1);
  const nowIso = new Date().toISOString();
  const node: CanvasStockNode = {
    id: generateCanvasId("stock"),
    type: "stock",
    x: pos.x,
    y: pos.y,
    width: 272,
    zIndex: maxZ + 1,
    evidenceStatus: "verified",
    createdAt: nowIso,
    epistemic: createEpistemicMeta({
      tier: "verified_live",
      asOf: nowIso,
      sourceLabel: "Kutipan Harga BEI",
      methodNote: "Kartu harga dan rasio emiten BEI",
    }),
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

export const MACRO_TRANSMISSION_HINTS: Readonly<Record<string, string>> = {
  IHSG: "Barometer indeks komposit & selera risiko ekuitas domestik BEI.",
  "USD/IDR": "Pelemahan Rupiah menekan bank big-caps & konsumer impor, menopang eksportir USD.",
  "US 10Y": "Yield obligasi AS tinggi menyempitkan spread SUN RI & memicu foreign outflow.",
  DXY: "Penguatan indeks dolar global cenderung menekan mata uang & saham emerging markets.",
  VIX: "Lonjakan VIX menandakan fase risk-off global; investor beralih ke aset defensif.",
  BRENT: "Penguatan Brent mendongkrak margin produsen migas namun menaikkan beban inflasi.",
  COAL: "Harga batu bara menjadi penentu langsung arus kas & dividen tambang termal.",
  GOLD: "Penguatan emas menopang margin emiten tambang logam mulia & lindung nilai risk-off.",
  "S&P 500": "Reli Wall Street umumnya diikuti arus masuk asing (foreign inflow) ke proksi IHSG.",
  "BI-RATE": "Suku bunga acuan BI menentukan biaya dana perbankan & valuasi sektor properti.",
};

export function addMacroNodeToBoard(
  board: CanvasBoard,
  macro: { symbol: string; name?: string; note?: string }
): CanvasBoard {
  const symbol = macro.symbol.trim().toUpperCase();
  if (!symbol || !/^[A-Z0-9/&.\-\s]{1,20}$/.test(symbol)) return board;
  const existing = board.nodes.find((n) => n.type === "macro" && n.symbol === symbol);
  if (existing) return board;
  if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) return board;

  const pos = findNextPlacement(board.nodes, 140, 120, 256, 168);
  const maxZ = board.nodes.reduce((m, n) => Math.max(m, n.zIndex), 1);
  const nowIso = new Date().toISOString();
  const node: CanvasMacroNode = {
    id: generateCanvasId("macro"),
    type: "macro",
    x: pos.x,
    y: pos.y,
    width: 256,
    zIndex: maxZ + 1,
    evidenceStatus: "verified",
    createdAt: nowIso,
    epistemic: createEpistemicMeta({
      tier: "verified_live",
      asOf: nowIso,
      sourceLabel: "Indikator Makro Global",
      methodNote: "Snapshot makro lintas pasar",
    }),
    symbol,
    name: macro.name?.trim() || symbol,
    note: macro.note?.trim() || MACRO_TRANSMISSION_HINTS[symbol] || "Indikator makro acuan pasar.",
  };

  return {
    ...board,
    nodes: [...board.nodes, node],
    updatedAt: new Date().toISOString(),
  };
}

export function addVideoNodeToBoard(
  board: CanvasBoard,
  video: {
    id: string;
    title: string;
    channelName: string;
    publishedWib: string;
    durationLabel?: string | null;
    isLive?: boolean;
    thumbnailUrl?: string;
    watchUrl?: string;
    matchedTickers?: string[];
  }
): CanvasBoard {
  const videoId = video.id.trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(videoId)) return board;
  const existing = board.nodes.find((n) => n.type === "video" && n.videoId === videoId);
  if (existing) return board;
  if (board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) return board;

  const pos = findNextPlacement(board.nodes, 140, 120, 296, 276);
  const maxZ = board.nodes.reduce((m, n) => Math.max(m, n.zIndex), 1);
  const nowIso = new Date().toISOString();
  const node: CanvasVideoNode = {
    id: generateCanvasId("video"),
    type: "video",
    x: pos.x,
    y: pos.y,
    width: 296,
    zIndex: maxZ + 1,
    evidenceStatus: "claim",
    createdAt: nowIso,
    epistemic: createEpistemicMeta({
      tier: "media_claim",
      asOf: nowIso,
      sourceLabel: video.channelName.slice(0, 80) || "FT Video Desk",
      methodNote: "Kliping liputan video pasar modal",
    }),
    videoId,
    title: video.title.slice(0, 200),
    channelName: video.channelName.slice(0, 80),
    publishedWib: video.publishedWib.slice(0, 48),
    durationLabel: video.durationLabel || undefined,
    isLive: Boolean(video.isLive),
    thumbnailUrl:
      sanitizeSafeUrl(video.thumbnailUrl) || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    watchUrl: sanitizeSafeUrl(video.watchUrl) || `https://www.youtube.com/watch?v=${videoId}`,
    matchedTickers: (video.matchedTickers ?? [])
      .map((t) => t.trim().toUpperCase())
      .filter((t) => /^[A-Z]{2,5}$/.test(t))
      .slice(0, 6),
  };

  return {
    ...board,
    nodes: [...board.nodes, node],
    updatedAt: new Date().toISOString(),
  };
}

function resolveDominantMacroForSector(sector: string): { symbol: string; name: string } {
  const s = sector.toLowerCase();
  if (s.includes("energi") || s.includes("energy")) {
    return { symbol: "BRENT", name: "Minyak Mentah Brent (USD/bbl)" };
  }
  if (s.includes("tambang") || s.includes("material") || s.includes("bahan baku")) {
    return { symbol: "GOLD", name: "Emas Dunia COMEX (USD/oz)" };
  }
  if (s.includes("keuangan") || s.includes("financial") || s.includes("bank")) {
    return { symbol: "US 10Y", name: "Imbal Hasil US Treasury 10Y" };
  }
  return { symbol: "USD/IDR", name: "Kurs Dolar AS / Rupiah" };
}

function resolveRelevantMacroForNews(story: LiveMarketNewsItem): { symbol: string; name: string } {
  const combined = `${story.title} ${story.summary}`.toLowerCase();
  if (combined.includes("minyak") || combined.includes("brent") || combined.includes("opec")) {
    return { symbol: "BRENT", name: "Minyak Mentah Brent (USD/bbl)" };
  }
  if (combined.includes("emas") || combined.includes("gold")) {
    return { symbol: "GOLD", name: "Emas Dunia COMEX (USD/oz)" };
  }
  if (combined.includes("batu bara") || combined.includes("batubara") || combined.includes("coal")) {
    return { symbol: "COAL", name: "Batu Bara API2 (USD/t)" };
  }
  if (combined.includes("the fed") || combined.includes("treasury") || combined.includes("suku bunga") || combined.includes("bi-rate")) {
    return { symbol: "US 10Y", name: "Imbal Hasil US Treasury 10Y" };
  }
  if (combined.includes("rupiah") || combined.includes("dolar") || combined.includes("kurs")) {
    return { symbol: "USD/IDR", name: "Kurs Dolar AS / Rupiah" };
  }
  return { symbol: "IHSG", name: "Indeks Harga Saham Gabungan" };
}

/**
 * 1-Click Build Thesis Board (Deterministik / Pure Manual) dari sebuah Artikel Berita:
 * Menyusun 1 Zona + 1 Kartu Berita + 1 Kartu Makro + maks 3 Kartu Saham terdampak + 3 Catatan Tesis manual.
 */
export function createThesisBoardFromStory(
  story: LiveMarketNewsItem,
  quotes: Record<string, MarketQuote> = {},
  macroTickers: readonly MarketTickerItem[] = [],
  theme: CanvasTheme = "warm"
): CanvasBoard {
  const shortTitle = story.title.trim().slice(0, 46);
  const title = `Tesis: ${shortTitle}${story.title.length > 46 ? "…" : ""}`;

  const macroChoice = resolveRelevantMacroForNews(story);
  const liveMacro = macroTickers.find(
    (m) => m.symbol.toUpperCase() === macroChoice.symbol.toUpperCase()
  );

  const rawTickers = story.tickers.filter((t) => /^[A-Z]{4}$/.test(t)).slice(0, 3);
  const affectedTickers = rawTickers.length > 0 ? rawTickers : ["BBCA", "BMRI"];

  const zoneId = generateCanvasId("zone");
  const newsId = generateCanvasId("news");
  const macroId = generateCanvasId("macro");
  const noteCatalystId = generateCanvasId("note");
  const noteRiskId = generateCanvasId("note");
  const notePlanId = generateCanvasId("note");

  const nodes: CanvasNode[] = [
    {
      id: zoneId,
      type: "zone",
      title: `Papan Investigasi · ${story.publisher}`,
      tone: story.sentiment === "BEARISH" ? "crimson" : "teal",
      x: 36,
      y: 36,
      width: 1120,
      height: Math.max(660, 120 + affectedTickers.length * 265),
      zIndex: 0,
    },
    {
      id: macroId,
      type: "macro",
      x: 72,
      y: 96,
      width: 296,
      zIndex: 2,
      symbol: macroChoice.symbol,
      name: liveMacro?.name ?? macroChoice.name,
      note:
        MACRO_TRANSMISSION_HINTS[macroChoice.symbol] ??
        "Driver makro utama yang dipantau terkait katalis berita ini.",
    },
    {
      id: newsId,
      type: "news",
      x: 72,
      y: 292,
      width: 296,
      zIndex: 3,
      articleId: story.id,
      title: story.title,
      publisher: story.publisher,
      publishedWib: story.publishedWib,
      summary: story.summary,
      link: sanitizeSafeUrl(story.link),
      sentiment: story.sentiment,
      tickers: [...story.tickers].slice(0, 5),
      imageUrl: sanitizeSafeUrl(story.imageUrl) || undefined,
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: generateCanvasId("edge"),
      fromNodeId: macroId,
      toNodeId: newsId,
      tone: "amber",
      label: "Konteks Makro",
      directed: true,
      style: "dashed",
    },
  ];

  const stockIds: string[] = [];
  affectedTickers.forEach((ticker, idx) => {
    const stockId = generateCanvasId("stock");
    stockIds.push(stockId);
    const q = quotes[ticker];
    const u = IDX_UNIVERSE_BY_TICKER.get(ticker);
    nodes.push({
      id: stockId,
      type: "stock",
      x: 424,
      y: 100 + idx * 268,
      width: 276,
      zIndex: 4 + idx,
      ticker,
      name: q?.name || u?.name || `${ticker} Tbk`,
      sector: q?.sector || u?.sector || "Saham BEI",
      range: "3Bl",
    });

    edges.push({
      id: generateCanvasId("edge"),
      fromNodeId: newsId,
      toNodeId: stockId,
      tone: story.sentiment === "BEARISH" ? "red" : "teal",
      label: idx === 0 ? "Dampak Utama" : "Terdampak",
      directed: true,
      style: "solid",
    });
  });

  const primaryStockId = stockIds[0];

  nodes.push(
    {
      id: noteCatalystId,
      type: "note",
      x: 756,
      y: 100,
      width: 340,
      zIndex: 8,
      title: "1. Katalis Utama",
      body: `• Sumber: ${story.publisher} (${story.publishedWib})\n• Catat poin pemicu fundamental yang terkonfirmasi dari berita ini.\n• Pantau volume & reaksi harga 1–3 hari bursa.`,
      tone: "emerald",
    },
    {
      id: noteRiskId,
      type: "note",
      x: 756,
      y: 316,
      width: 340,
      zIndex: 9,
      title: "2. Risiko Pembatal Tesis",
      body: `• Apa skenario yang membatalkan tesis ini (mis. pelemahan ${macroChoice.symbol}, revisi laba, atau gagal bertahan di support)?\n• Catat batas invalidasi sebelum entry.`,
      tone: "crimson",
    },
    {
      id: notePlanId,
      type: "note",
      x: 756,
      y: 532,
      width: 340,
      zIndex: 10,
      title: "3. Rencana Harga & Eksekusi",
      body: `• Emiten fokus: ${affectedTickers.join(", ")}\n• Area akumulasi bertahap:\n• Target realistis & batas risiko (SL):`,
      tone: "ivory",
    }
  );

  if (primaryStockId) {
    edges.push(
      {
        id: generateCanvasId("edge"),
        fromNodeId: primaryStockId,
        toNodeId: noteCatalystId,
        tone: "teal",
        label: "Validasi Katalis",
        directed: true,
        style: "solid",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: primaryStockId,
        toNodeId: noteRiskId,
        tone: "red",
        label: "Risiko",
        directed: true,
        style: "dashed",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: primaryStockId,
        toNodeId: notePlanId,
        tone: "amber",
        label: "Rencana Entry",
        directed: true,
        style: "solid",
      }
    );
  }

  return {
    id: generateCanvasId("board"),
    version: 1,
    title,
    theme,
    viewport: { x: 64, y: 24, zoom: 0.86 },
    nodes,
    edges,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * 1-Click Build Thesis Board (Deterministik / Pure Manual) dari sebuah Emiten di Terminal:
 * Menyusun 1 Zona + 1 Kartu Saham Utama + 1 Kartu Makro Sektor + maks 2 Kliping Berita terkait + 3 Catatan Tesis.
 */
export function createThesisBoardFromStock(
  stock: { ticker: string; name: string; sector: string },
  liveNewsItems: readonly LiveMarketNewsItem[] = [],
  macroTickers: readonly MarketTickerItem[] = [],
  theme: CanvasTheme = "warm"
): CanvasBoard {
  const ticker = stock.ticker.trim().toUpperCase();
  const macroChoice = resolveDominantMacroForSector(stock.sector);
  const liveMacro = macroTickers.find(
    (m) => m.symbol.toUpperCase() === macroChoice.symbol.toUpperCase()
  );

  const matchingNews = liveNewsItems
    .filter((n) => n.tickers.includes(ticker))
    .slice(0, 2);

  const zoneId = generateCanvasId("zone");
  const stockId = generateCanvasId("stock");
  const macroId = generateCanvasId("macro");
  const noteCatalystId = generateCanvasId("note");
  const noteRiskId = generateCanvasId("note");
  const notePlanId = generateCanvasId("note");

  const nodes: CanvasNode[] = [
    {
      id: zoneId,
      type: "zone",
      title: `Investigasi Emiten · ${ticker} (${stock.sector})`,
      tone: "teal",
      x: 36,
      y: 36,
      width: 1120,
      height: 700,
      zIndex: 0,
    },
    {
      id: macroId,
      type: "macro",
      x: 72,
      y: 100,
      width: 280,
      zIndex: 2,
      symbol: macroChoice.symbol,
      name: liveMacro?.name ?? macroChoice.name,
      note:
        MACRO_TRANSMISSION_HINTS[macroChoice.symbol] ??
        `Driver makro utama yang memengaruhi sektor ${stock.sector}.`,
    },
    {
      id: stockId,
      type: "stock",
      x: 416,
      y: 120,
      width: 284,
      zIndex: 4,
      ticker,
      name: stock.name || `${ticker} Tbk`,
      sector: stock.sector || "Saham BEI",
      range: "3Bl",
    },
    {
      id: noteCatalystId,
      type: "note",
      x: 760,
      y: 100,
      width: 340,
      zIndex: 6,
      title: `1. Katalis & Valuasi ${ticker}`,
      body: `• Cek posisi P/E & PBV terhadap rerata historis dan nilai Graham.\n• Catat katalis pertumbuhan laba/dividen 2–4 kuartal ke depan.`,
      tone: "emerald",
    },
    {
      id: noteRiskId,
      type: "note",
      x: 760,
      y: 316,
      width: 340,
      zIndex: 7,
      title: `2. Risiko & Sensitivitas ${macroChoice.symbol}`,
      body: `• Dampak jika ${macroChoice.symbol} bergerak berlawanan dengan sektor ${stock.sector}.\n• Faktor fundamental/regulasi yang wajib diawasi.`,
      tone: "crimson",
    },
    {
      id: notePlanId,
      type: "note",
      x: 760,
      y: 532,
      width: 340,
      zIndex: 8,
      title: "3. Rencana Entry, Lot & Exit",
      body: `• Area beli bertahap (fraksi BEI):\n• Batas stop-loss / invalidasi:\n• Target ambil untung (TP):`,
      tone: "ivory",
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: generateCanvasId("edge"),
      fromNodeId: macroId,
      toNodeId: stockId,
      tone: "amber",
      label: `Transmisi ${macroChoice.symbol}`,
      directed: true,
      style: "dashed",
    },
    {
      id: generateCanvasId("edge"),
      fromNodeId: stockId,
      toNodeId: noteCatalystId,
      tone: "teal",
      label: "Katalis",
      directed: true,
      style: "solid",
    },
    {
      id: generateCanvasId("edge"),
      fromNodeId: stockId,
      toNodeId: noteRiskId,
      tone: "red",
      label: "Risiko",
      directed: true,
      style: "dashed",
    },
    {
      id: generateCanvasId("edge"),
      fromNodeId: stockId,
      toNodeId: notePlanId,
      tone: "amber",
      label: "Skenario Harga",
      directed: true,
      style: "solid",
    },
  ];

  matchingNews.forEach((story, idx) => {
    const newsId = generateCanvasId("news");
    nodes.push({
      id: newsId,
      type: "news",
      x: 72,
      y: 300 + idx * 240,
      width: 280,
      zIndex: 3 + idx,
      articleId: story.id,
      title: story.title,
      publisher: story.publisher,
      publishedWib: story.publishedWib,
      summary: story.summary,
      link: sanitizeSafeUrl(story.link),
      sentiment: story.sentiment,
      tickers: [...story.tickers].slice(0, 5),
      imageUrl: sanitizeSafeUrl(story.imageUrl) || undefined,
    });
    edges.push({
      id: generateCanvasId("edge"),
      fromNodeId: newsId,
      toNodeId: stockId,
      tone: story.sentiment === "BEARISH" ? "red" : "teal",
      label: "Berita Emiten",
      directed: true,
      style: "solid",
    });
  });

  return {
    id: generateCanvasId("board"),
    version: 1,
    title: `Tesis ${ticker} — ${stock.sector}`,
    theme,
    viewport: { x: 64, y: 24, zoom: 0.86 },
    nodes,
    edges,
    updatedAt: new Date().toISOString(),
  };
}

export type CanvasBoardTemplateId =
  | "macro-banks"
  | "commodity-cycle"
  | "dividend-value"
  | "earnings-catalyst";

export interface CanvasBoardTemplateMeta {
  id: CanvasBoardTemplateId;
  title: string;
  shortLabel: string;
  subtitle: string;
  tickers: readonly string[];
}

export const CANVAS_BOARD_TEMPLATES: readonly CanvasBoardTemplateMeta[] = [
  {
    id: "macro-banks",
    title: "Transmisi Makro -> Bank Big-4",
    shortLabel: "Makro -> Bank",
    subtitle: "US 10Y, USD/IDR & BI-Rate ke BBCA, BMRI, BBRI",
    tickers: ["BBCA", "BMRI", "BBRI"],
  },
  {
    id: "commodity-cycle",
    title: "Siklus Komoditas & Energi BEI",
    shortLabel: "Komoditas BEI",
    subtitle: "Brent, Coal & Gold ke ADRO, ANTM, MEDC",
    tickers: ["ADRO", "ANTM", "MEDC"],
  },
  {
    id: "dividend-value",
    title: "Rotasi Dividen & Value Defensif",
    shortLabel: "Dividen & Value",
    subtitle: "Kandidat imbal hasil & valuasi PBV/PER menarik",
    tickers: ["BBRI", "TLKM", "ASII"],
  },
  {
    id: "earnings-catalyst",
    title: "Katalis Laba & Aksi Korporasi",
    shortLabel: "Katalis Laba",
    subtitle: "Pantau kuartal berjalan, margin & arus dana asing",
    tickers: ["ICBP", "BBCA"],
  },
];

function buildStockNodeForTemplate(
  ticker: string,
  x: number,
  y: number,
  zIndex: number,
  quotes: Record<string, MarketQuote> = {}
): CanvasStockNode {
  const q = quotes[ticker];
  const u = IDX_UNIVERSE_BY_TICKER.get(ticker);
  return {
    id: generateCanvasId("stock"),
    type: "stock",
    x,
    y,
    width: 272,
    zIndex,
    ticker,
    name: q?.name || u?.name || `${ticker} Tbk`,
    sector: q?.sector || u?.sector || "Saham BEI",
    range: "3Bl",
  };
}

function buildMacroNodeForTemplate(
  symbol: string,
  x: number,
  y: number,
  zIndex: number,
  macroTickers: readonly MarketTickerItem[] = []
): CanvasMacroNode {
  const live = macroTickers.find((m) => m.symbol.toUpperCase() === symbol.toUpperCase());
  return {
    id: generateCanvasId("macro"),
    type: "macro",
    x,
    y,
    width: 268,
    zIndex,
    symbol,
    name: live?.name || symbol,
    note: MACRO_TRANSMISSION_HINTS[symbol] || `Pantau pergerakan ${symbol} terhadap arus dana BEI.`,
  };
}

/**
 * Membangun papan investigasi dari 4 template riset BEI terkurasi (100% deterministik & manual).
 */
export function createBoardFromTemplate(
  templateId: CanvasBoardTemplateId,
  opts: {
    theme?: CanvasTheme;
    liveNewsItems?: readonly LiveMarketNewsItem[];
    quotes?: Record<string, MarketQuote>;
    macroTickers?: readonly MarketTickerItem[];
  } = {}
): CanvasBoard {
  const theme = opts.theme ?? "warm";
  const quotes = opts.quotes ?? {};
  const macroTickers = opts.macroTickers ?? [];
  const liveNewsItems = opts.liveNewsItems ?? [];

  if (templateId === "macro-banks") {
    const zoneMacro = generateCanvasId("zone");
    const zoneBanks = generateCanvasId("zone");
    const mYield = buildMacroNodeForTemplate("US 10Y", 68, 96, 2, macroTickers);
    const mFx = buildMacroNodeForTemplate("USD/IDR", 68, 304, 3, macroTickers);
    const sBbca = buildStockNodeForTemplate("BBCA", 412, 96, 4, quotes);
    const sBmri = buildStockNodeForTemplate("BMRI", 720, 96, 5, quotes);
    const noteId = generateCanvasId("note");

    const nodes: CanvasNode[] = [
      {
        id: zoneMacro,
        type: "zone",
        title: "Jalur Transmisi Moneter",
        tone: "amber",
        x: 36,
        y: 36,
        width: 336,
        height: 492,
        zIndex: 0,
      },
      {
        id: zoneBanks,
        type: "zone",
        title: "Proxy Perbankan Big-Caps BEI",
        tone: "teal",
        x: 388,
        y: 36,
        width: 640,
        height: 492,
        zIndex: 0,
      },
      mYield,
      mFx,
      sBbca,
      sBmri,
      {
        id: noteId,
        type: "note",
        x: 412,
        y: 356,
        width: 580,
        zIndex: 6,
        title: "Checklist Tesis Perbankan (NIM, CoC & Arus Asing)",
        body: "• Pantau selisih yield SUN 10Y vs US 10Y serta stabilitas USD/IDR di level psikologis.\n• Cek ketahanan CASA (dana murah) & Cost of Credit kuartalan BBCA vs BMRI.\n• Catat area akumulasi bertahap saat foreign outflow mereda.",
        tone: "emerald",
      },
    ];

    const edges: CanvasEdge[] = [
      {
        id: generateCanvasId("edge"),
        fromNodeId: mYield.id,
        toNodeId: sBbca.id,
        tone: "red",
        label: "Tekanan Arus Asing",
        directed: true,
        style: "dashed",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: mFx.id,
        toNodeId: sBmri.id,
        tone: "amber",
        label: "Likuiditas & BI-Rate",
        directed: true,
        style: "solid",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: sBbca.id,
        toNodeId: noteId,
        tone: "teal",
        label: "Validasi Fundamental",
        directed: true,
        style: "solid",
      },
    ];

    return {
      id: generateCanvasId("board"),
      version: 1,
      title: "Transmisi Makro -> Bank Big-4",
      theme,
      viewport: { x: 48, y: 24, zoom: 0.85 },
      nodes,
      edges,
      updatedAt: new Date().toISOString(),
    };
  }

  if (templateId === "commodity-cycle") {
    const zoneId = generateCanvasId("zone");
    const mBrent = buildMacroNodeForTemplate("BRENT", 68, 96, 2, macroTickers);
    const mCoal = buildMacroNodeForTemplate("COAL", 68, 304, 3, macroTickers);
    const sAdro = buildStockNodeForTemplate("ADRO", 408, 96, 4, quotes);
    const sAntm = buildStockNodeForTemplate("ANTM", 716, 96, 5, quotes);
    const noteId = generateCanvasId("note");

    const nodes: CanvasNode[] = [
      {
        id: zoneId,
        type: "zone",
        title: "Siklus Komoditas & Eksportir USD",
        tone: "amber",
        x: 36,
        y: 36,
        width: 992,
        height: 520,
        zIndex: 0,
      },
      mBrent,
      mCoal,
      sAdro,
      sAntm,
      {
        id: noteId,
        type: "note",
        x: 408,
        y: 360,
        width: 580,
        zIndex: 6,
        title: "Asumsi ASP, Strip Ratio & Margin Komoditas",
        body: "• Konversi pendapatan USD memberi lindung nilai alami saat Rupiah melemah.\n• Bandingkan EV/EBITDA & net cash terhadap siklus harga batu bara/nikel/emas.\n• Waspadai perubahan royalti, DMO, dan cuaca operasional kuartal berjalan.",
        tone: "ivory",
      },
    ];

    const edges: CanvasEdge[] = [
      {
        id: generateCanvasId("edge"),
        fromNodeId: mCoal.id,
        toNodeId: sAdro.id,
        tone: "amber",
        label: "Driver ASP & Dividen",
        directed: true,
        style: "solid",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: mBrent.id,
        toNodeId: sAntm.id,
        tone: "teal",
        label: "Biaya Energi & Sentimen",
        directed: true,
        style: "dashed",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: sAdro.id,
        toNodeId: noteId,
        tone: "red",
        label: "Risiko Siklus",
        directed: true,
        style: "solid",
      },
    ];

    return {
      id: generateCanvasId("board"),
      version: 1,
      title: "Siklus Komoditas & Energi BEI",
      theme,
      viewport: { x: 48, y: 24, zoom: 0.85 },
      nodes,
      edges,
      updatedAt: new Date().toISOString(),
    };
  }

  if (templateId === "dividend-value") {
    const zoneId = generateCanvasId("zone");
    const sBbri = buildStockNodeForTemplate("BBRI", 68, 96, 2, quotes);
    const sTlkm = buildStockNodeForTemplate("TLKM", 376, 96, 3, quotes);
    const sAsii = buildStockNodeForTemplate("ASII", 684, 96, 4, quotes);
    const noteYield = generateCanvasId("note");
    const noteRisk = generateCanvasId("note");

    const nodes: CanvasNode[] = [
      {
        id: zoneId,
        type: "zone",
        title: "Keranjang Dividen & Value Investing BEI",
        tone: "teal",
        x: 36,
        y: 36,
        width: 960,
        height: 556,
        zIndex: 0,
      },
      sBbri,
      sTlkm,
      sAsii,
      {
        id: noteYield,
        type: "note",
        x: 68,
        y: 372,
        width: 428,
        zIndex: 5,
        title: "1. Kriteria Margin of Safety & Payout Ratio",
        body: "• Target Dividend Yield bersih > bunga deposito/SBN ritel setelah pajak.\n• Pastikan Free Cash Flow konsisten menutup pembayaran dividen tahunan.\n• Cek posisi P/E & PBV band terhadap rerata 5 tahun di Terminal.",
        tone: "emerald",
      },
      {
        id: noteRisk,
        type: "note",
        x: 528,
        y: 372,
        width: 428,
        zIndex: 6,
        title: "2. Jebakan Value (Value Trap) & Jadwal Cum-Date",
        body: "• Hindari dividen tinggi yang berasal dari penjualan aset satu kali (one-off).\n• Catat potensi volatilitas harga pasca ex-date (dividend trap).\n• Rencanakan akumulasi bertahap jauh sebelum pengumuman RUPS.",
        tone: "crimson",
      },
    ];

    const edges: CanvasEdge[] = [
      {
        id: generateCanvasId("edge"),
        fromNodeId: sBbri.id,
        toNodeId: noteYield,
        tone: "teal",
        label: "Yield Perbankan",
        directed: true,
        style: "solid",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: sTlkm.id,
        toNodeId: noteYield,
        tone: "teal",
        label: "Defensif FCF",
        directed: true,
        style: "solid",
      },
      {
        id: generateCanvasId("edge"),
        fromNodeId: sAsii.id,
        toNodeId: noteRisk,
        tone: "red",
        label: "Pantau Siklus Laba",
        directed: true,
        style: "dashed",
      },
    ];

    return {
      id: generateCanvasId("board"),
      version: 1,
      title: "Rotasi Dividen & Value Defensif",
      theme,
      viewport: { x: 48, y: 24, zoom: 0.85 },
      nodes,
      edges,
      updatedAt: new Date().toISOString(),
    };
  }

  // "earnings-catalyst"
  const zoneId = generateCanvasId("zone");
  const mIhsg = buildMacroNodeForTemplate("IHSG", 68, 96, 2, macroTickers);
  const sIcbp = buildStockNodeForTemplate("ICBP", 396, 96, 3, quotes);
  const sBbca = buildStockNodeForTemplate("BBCA", 704, 96, 4, quotes);
  const noteBull = generateCanvasId("note");
  const noteBear = generateCanvasId("note");
  const matchingStory = liveNewsItems.find(
    (n) => n.tickers.includes("ICBP") || n.tickers.includes("BBCA")
  );

  const nodes: CanvasNode[] = [
    {
      id: zoneId,
      type: "zone",
      title: "Katalis Laba Kuartalan & Aksi Korporasi",
      tone: "crimson",
      x: 36,
      y: 36,
      width: 980,
      height: 560,
      zIndex: 0,
    },
    mIhsg,
    sIcbp,
    sBbca,
    {
      id: noteBull,
      type: "note",
      x: 396,
      y: 368,
      width: 280,
      zIndex: 5,
      title: "Skenario Bull & Kejutan Margin",
      body: "• Pertumbuhan pendapatan YoY & ekspansi Gross/Operating Margin.\n• Katalis aksi korporasi (buyback, ekspansi kapasitas, atau akuisisi).",
      tone: "emerald",
    },
    {
      id: noteBear,
      type: "note",
      x: 704,
      y: 368,
      width: 280,
      zIndex: 6,
      title: "Batas Invalidasi & Stop-Loss",
      body: "• Revisi turun panduan manajemen atau kenaikan beban bahan baku/bunga.\n• Tentukan level support kunci di chart Terminal sebelum entry.",
      tone: "crimson",
    },
  ];

  const edges: CanvasEdge[] = [
    {
      id: generateCanvasId("edge"),
      fromNodeId: mIhsg.id,
      toNodeId: sIcbp.id,
      tone: "amber",
      label: "Sentimen Pasar",
      directed: true,
      style: "dashed",
    },
    {
      id: generateCanvasId("edge"),
      fromNodeId: sIcbp.id,
      toNodeId: noteBull,
      tone: "teal",
      label: "Margin & Volume",
      directed: true,
      style: "solid",
    },
    {
      id: generateCanvasId("edge"),
      fromNodeId: sBbca.id,
      toNodeId: noteBear,
      tone: "red",
      label: "Manajemen Risiko",
      directed: true,
      style: "dashed",
    },
  ];

  if (matchingStory) {
    const newsId = generateCanvasId("news");
    nodes.push({
      id: newsId,
      type: "news",
      x: 68,
      y: 296,
      width: 276,
      zIndex: 7,
      articleId: matchingStory.id,
      title: matchingStory.title,
      publisher: matchingStory.publisher,
      publishedWib: matchingStory.publishedWib,
      summary: matchingStory.summary,
      link: sanitizeSafeUrl(matchingStory.link),
      sentiment: matchingStory.sentiment,
      tickers: [...matchingStory.tickers].slice(0, 5),
      imageUrl: sanitizeSafeUrl(matchingStory.imageUrl) || undefined,
    });
    edges.push({
      id: generateCanvasId("edge"),
      fromNodeId: newsId,
      toNodeId: sIcbp.id,
      tone: "teal",
      label: "Katalis Berita",
      directed: true,
      style: "solid",
    });
  }

  return {
    id: generateCanvasId("board"),
    version: 1,
    title: "Katalis Laba & Aksi Korporasi",
    theme,
    viewport: { x: 48, y: 24, zoom: 0.85 },
    nodes,
    edges,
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

// --- Epistemic Status, Off-Screen Directional Clusters & Cross-Ticker Ledger ---

export function inferNodeEvidenceStatus(node: CanvasNode): CanvasEvidenceStatus {
  if (node.evidenceStatus) return node.evidenceStatus;
  if (node.epistemic) return toCanvasEvidenceStatus(node.epistemic.tier);
  switch (node.type) {
    case "stock":
    case "macro":
    case "zone":
      return "verified";
    case "news":
    case "video":
      return "claim";
    case "note":
      return "target";
  }
}

export function inferEdgeEvidenceStatus(edge: CanvasEdge): CanvasEvidenceStatus {
  if (edge.evidenceStatus) return edge.evidenceStatus;
  if (edge.epistemic) return toCanvasEvidenceStatus(edge.epistemic.tier);
  if (edge.style === "dashed") return "target";
  if (edge.tone === "amber") return "claim";
  return "verified";
}

export function resolveNodeEpistemic(
  node: CanvasNode,
  fallbackAsOf?: string
): EpistemicMeta {
  const status = inferNodeEvidenceStatus(node);
  const baseAsOf = node.createdAt || fallbackAsOf || new Date().toISOString();
  if (node.epistemic) {
    return node.epistemic;
  }

  let sourceLabel = "Catatan Analis";
  if (node.type === "stock") sourceLabel = `BEI (${node.ticker})`;
  else if (node.type === "macro") sourceLabel = `Makro (${node.symbol})`;
  else if (node.type === "news") sourceLabel = node.publisher || "Media Pasar";
  else if (node.type === "video") sourceLabel = node.channelName || "FT Video Desk";
  else if (node.type === "zone") sourceLabel = "Zona Pengelompokan";

  return createEpistemicMeta({
    tier: toDefaultEvidenceTier(status),
    asOf: baseAsOf,
    sourceLabel,
  });
}

export function extractNodeTickers(node: CanvasNode): string[] {
  if (node.type === "stock") return [node.ticker];
  if (node.type === "news") {
    return Array.from(
      new Set(node.tickers.filter((t) => /^[A-Z]{4}$/.test(t)))
    );
  }
  if (node.type === "video") {
    return Array.from(
      new Set(node.matchedTickers.filter((t) => /^[A-Z]{4}$/.test(t)))
    );
  }
  if (node.type === "note" || node.type === "macro") {
    const text = node.type === "note" ? `${node.title} ${node.body}` : `${node.symbol} ${node.note}`;
    const matches = text.match(/\b[A-Z]{4}\b/g) ?? [];
    return Array.from(new Set(matches.filter((tok) => IDX_UNIVERSE_BY_TICKER.has(tok))));
  }
  return [];
}

export type OffScreenDirection = "nw" | "n" | "ne" | "w" | "e" | "sw" | "s" | "se";

export interface OffScreenDirectionalCluster {
  direction: OffScreenDirection;
  arrow: string;
  count: number;
  nodeIds: string[];
  nearestNodeId: string;
}

const DIRECTION_ARROWS: Record<OffScreenDirection, string> = {
  nw: "↖",
  n: "↑",
  ne: "↗",
  w: "←",
  e: "→",
  sw: "↙",
  s: "↓",
  se: "↘",
};

const DIRECTION_ORDER: readonly OffScreenDirection[] = [
  "nw",
  "n",
  "ne",
  "w",
  "e",
  "sw",
  "s",
  "se",
];

/**
 * Mengelompokkan kartu non-zona yang berada sepenuhnya di luar area pandang layar (viewport)
 * ke dalam maksimal 8 lencana arah (↖ N node di luar layar) untuk navigasi cepat tanpa tersesat.
 */
export function computeOffScreenDirectionalClusters(
  nodes: readonly CanvasNode[],
  viewport: CanvasViewport,
  stageWidth: number,
  stageHeight: number,
  evidenceFilter: CanvasEvidenceStatus | "all" = "all"
): OffScreenDirectionalCluster[] {
  if (stageWidth <= 0 || stageHeight <= 0) return [];
  const zoom = clampCanvasZoom(viewport.zoom);
  const centerX = stageWidth / 2;
  const centerY = stageHeight / 2;

  const buckets = new Map<
    OffScreenDirection,
    { nodeIds: string[]; nearestNodeId: string; nearestDist: number }
  >();

  for (const node of nodes) {
    if (node.type === "zone") continue;
    if (evidenceFilter !== "all" && inferNodeEvidenceStatus(node) !== evidenceFilter) {
      continue;
    }

    const h = getEstimatedNodeHeight(node);
    const left = node.x * zoom + viewport.x;
    const top = node.y * zoom + viewport.y;
    const right = (node.x + node.width) * zoom + viewport.x;
    const bottom = (node.y + h) * zoom + viewport.y;

    const isOffLeft = right < 0;
    const isOffRight = left > stageWidth;
    const isOffTop = bottom < 0;
    const isOffBottom = top > stageHeight;

    if (!isOffLeft && !isOffRight && !isOffTop && !isOffBottom) {
      continue;
    }

    const horiz = isOffLeft ? "w" : isOffRight ? "e" : "";
    const vert = isOffTop ? "n" : isOffBottom ? "s" : "";
    const direction = `${vert}${horiz}` as OffScreenDirection;
    if (!DIRECTION_ARROWS[direction]) continue;

    const nodeScreenCenterX = (left + right) / 2;
    const nodeScreenCenterY = (top + bottom) / 2;
    const dist = Math.hypot(nodeScreenCenterX - centerX, nodeScreenCenterY - centerY);

    const existing = buckets.get(direction);
    if (!existing) {
      buckets.set(direction, {
        nodeIds: [node.id],
        nearestNodeId: node.id,
        nearestDist: dist,
      });
    } else {
      existing.nodeIds.push(node.id);
      if (dist < existing.nearestDist) {
        existing.nearestDist = dist;
        existing.nearestNodeId = node.id;
      }
    }
  }

  return DIRECTION_ORDER.filter((dir) => buckets.has(dir)).map((dir) => {
    const b = buckets.get(dir)!;
    return {
      direction: dir,
      arrow: DIRECTION_ARROWS[dir],
      count: b.nodeIds.length,
      nodeIds: b.nodeIds,
      nearestNodeId: b.nearestNodeId,
    };
  });
}

export interface CanvasLedgerRelation {
  edgeId: string;
  direction: "outgoing" | "incoming";
  peerNodeId: string;
  peerTitle: string;
  label: string;
  tone: CanvasEdgeTone;
  relation?: CanvasEdgeRelation;
  evidenceStatus: CanvasEvidenceStatus;
}

export interface CanvasLedgerEntry {
  nodeId: string;
  nodeType: Exclude<CanvasNodeType, "zone">;
  title: string;
  subtitle: string;
  tickers: string[];
  evidenceStatus: CanvasEvidenceStatus;
  epistemic: EpistemicMeta;
  timestampMs: number;
  timeLabel: string;
  relations: CanvasLedgerRelation[];
  node: CanvasNode;
}

export interface ConvictionEvidenceBreakdown {
  total: number;
  verified: number;
  claim: number;
  target: number;
}

export interface CanvasLedgerConvictionBalance {
  supports: ConvictionEvidenceBreakdown;
  contradicts: ConvictionEvidenceBreakdown;
  catalystCount: number;
  hedgesCount: number;
  unclassifiedCount: number;
  classifiedBalanceTotal: number;
  supportSharePct: number | null;
  weightedSupportPct: number | null;
  verdict: "no_classified_relations" | "bullish_conviction" | "balanced" | "challenged";
  verdictLabel: string;
}

export interface CanvasLedgerSummary {
  entries: CanvasLedgerEntry[];
  tickers: string[];
  countsByStatus: Record<CanvasEvidenceStatus, number>;
  totalRelations: number;
  convictionBalance: CanvasLedgerConvictionBalance;
}

function emptyEvidenceBreakdown(): ConvictionEvidenceBreakdown {
  return { total: 0, verified: 0, claim: 0, target: 0 };
}

/**
 * Menghitung neraca keyakinan tesis (Mendukung vs Membantah) berdasarkan relasi semantik
 * dan status verifikasi bukti (Terverifikasi / Klaim / Target) pada papan aktif.
 */
export function computeLedgerConvictionBalance(
  board: CanvasBoard
): CanvasLedgerConvictionBalance {
  const nodeIds = new Set(board.nodes.map((n) => n.id));
  const supports = emptyEvidenceBreakdown();
  const contradicts = emptyEvidenceBreakdown();
  let catalystCount = 0;
  let hedgesCount = 0;
  let unclassifiedCount = 0;

  for (const edge of board.edges) {
    if (!nodeIds.has(edge.fromNodeId) || !nodeIds.has(edge.toNodeId)) continue;
    const status = inferEdgeEvidenceStatus(edge);
    if (edge.relation === "supports") {
      supports.total += 1;
      supports[status] += 1;
    } else if (edge.relation === "contradicts") {
      contradicts.total += 1;
      contradicts[status] += 1;
    } else if (edge.relation === "catalyst") {
      catalystCount += 1;
    } else if (edge.relation === "hedges") {
      hedgesCount += 1;
    } else {
      unclassifiedCount += 1;
    }
  }

  const classifiedBalanceTotal = supports.total + contradicts.total;
  if (classifiedBalanceTotal === 0) {
    return {
      supports,
      contradicts,
      catalystCount,
      hedgesCount,
      unclassifiedCount,
      classifiedBalanceTotal: 0,
      supportSharePct: null,
      weightedSupportPct: null,
      verdict: "no_classified_relations",
      verdictLabel: "Belum Ada Relasi Bukti",
    };
  }

  const supportSharePct = Math.round((supports.total / classifiedBalanceTotal) * 100);
  const supportWeight = supports.verified * 2 + supports.claim + supports.target;
  const contradictWeight = contradicts.verified * 2 + contradicts.claim + contradicts.target;
  const totalWeight = supportWeight + contradictWeight;
  const weightedSupportPct =
    totalWeight > 0 ? Math.round((supportWeight / totalWeight) * 100) : supportSharePct;

  let verdict: CanvasLedgerConvictionBalance["verdict"] = "balanced";
  let verdictLabel = "Bukti Berimbang";
  if (weightedSupportPct >= 60) {
    verdict = "bullish_conviction";
    verdictLabel = "Dominan Mendukung";
  } else if (weightedSupportPct <= 40) {
    verdict = "challenged";
    verdictLabel = "Tertekan Bantahan";
  }

  return {
    supports,
    contradicts,
    catalystCount,
    hedgesCount,
    unclassifiedCount,
    classifiedBalanceTotal,
    supportSharePct,
    weightedSupportPct,
    verdict,
    verdictLabel,
  };
}

function getCanvasNodeShortTitle(node: CanvasNode): string {
  switch (node.type) {
    case "stock":
      return `${node.ticker} · ${node.name}`;
    case "macro":
      return `${node.symbol} · ${node.name}`;
    case "news":
      return node.title;
    case "video":
      return node.title;
    case "note":
      return node.title || "Catatan Tesis";
    case "zone":
      return node.title || "Zona";
  }
}

function formatLedgerTimeLabel(iso: string, fallbackWib?: string): { ms: number; label: string } {
  const parsed = Date.parse(iso);
  if (Number.isFinite(parsed)) {
    try {
      const label = new Intl.DateTimeFormat("id-ID", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Jakarta",
      }).format(new Date(parsed));
      return { ms: parsed, label: `${label} WIB` };
    } catch {
      return { ms: parsed, label: fallbackWib || iso.slice(0, 16) };
    }
  }
  return { ms: 0, label: fallbackWib || "Terkini" };
}

/**
 * Menyusun The Ledger (kronologi bukti & jaringan kausal lintas-ticker di papan aktif).
 */
export function buildCanvasLedger(board: CanvasBoard): CanvasLedgerSummary {
  const nodeMap = new Map<string, CanvasNode>(board.nodes.map((n) => [n.id, n]));
  const countsByStatus: Record<CanvasEvidenceStatus, number> = {
    verified: 0,
    claim: 0,
    target: 0,
  };
  const tickerSet = new Set<string>();

  const relationsByNode = new Map<string, CanvasLedgerRelation[]>();
  for (const edge of board.edges) {
    const fromNode = nodeMap.get(edge.fromNodeId);
    const toNode = nodeMap.get(edge.toNodeId);
    if (!fromNode || !toNode) continue;

    const edgeStatus = inferEdgeEvidenceStatus(edge);
    const outArr = relationsByNode.get(edge.fromNodeId) ?? [];
    outArr.push({
      edgeId: edge.id,
      direction: "outgoing",
      peerNodeId: edge.toNodeId,
      peerTitle: getCanvasNodeShortTitle(toNode),
      label: edge.label || "Hubungan",
      tone: edge.tone,
      ...(edge.relation ? { relation: edge.relation } : {}),
      evidenceStatus: edgeStatus,
    });
    relationsByNode.set(edge.fromNodeId, outArr);

    const inArr = relationsByNode.get(edge.toNodeId) ?? [];
    inArr.push({
      edgeId: edge.id,
      direction: "incoming",
      peerNodeId: edge.fromNodeId,
      peerTitle: getCanvasNodeShortTitle(fromNode),
      label: edge.label || "Hubungan",
      tone: edge.tone,
      ...(edge.relation ? { relation: edge.relation } : {}),
      evidenceStatus: edgeStatus,
    });
    relationsByNode.set(edge.toNodeId, inArr);
  }

  const entries: CanvasLedgerEntry[] = [];

  for (const node of board.nodes) {
    if (node.type === "zone") continue;
    const status = inferNodeEvidenceStatus(node);
    countsByStatus[status] += 1;

    const epistemic = resolveNodeEpistemic(node, board.updatedAt);
    const tickers = extractNodeTickers(node);
    for (const t of tickers) tickerSet.add(t);

    const fallbackWib =
      node.type === "news" || node.type === "video" ? node.publishedWib : undefined;
    const { ms, label: timeLabel } = formatLedgerTimeLabel(
      epistemic.asOf || node.createdAt || board.updatedAt,
      fallbackWib
    );

    let subtitle = epistemic.sourceLabel;
    if (node.type === "stock") subtitle = `${node.sector} · Range ${node.range}`;
    else if (node.type === "macro") subtitle = node.note || "Makro Pulse";
    else if (node.type === "news") subtitle = `${node.publisher} · ${node.publishedWib}`;
    else if (node.type === "video") subtitle = `${node.channelName} · ${node.publishedWib}`;
    else if (node.type === "note") subtitle = node.body.trim().slice(0, 110) || "Catatan Tesis";

    entries.push({
      nodeId: node.id,
      nodeType: node.type,
      title: getCanvasNodeShortTitle(node),
      subtitle,
      tickers,
      evidenceStatus: status,
      epistemic,
      timestampMs: ms,
      timeLabel,
      relations: relationsByNode.get(node.id) ?? [],
      node,
    });
  }

  entries.sort((a, b) => {
    if (b.timestampMs !== a.timestampMs) return b.timestampMs - a.timestampMs;
    return b.node.zIndex - a.node.zIndex;
  });

  return {
    entries,
    tickers: Array.from(tickerSet).sort(),
    countsByStatus,
    totalRelations: board.edges.length,
    convictionBalance: computeLedgerConvictionBalance(board),
  };
}

export interface CanvasWorldRect {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function getViewportWorldBounds(
  viewport: CanvasViewport,
  stageWidth: number,
  stageHeight: number,
  overscanScreenPx: number = 280
): CanvasWorldRect | null {
  if (stageWidth <= 0 || stageHeight <= 0) return null;
  const zoom = clampCanvasZoom(viewport.zoom);
  const worldPad = Math.max(0, overscanScreenPx) / zoom;
  return {
    minX: -viewport.x / zoom - worldPad,
    minY: -viewport.y / zoom - worldPad,
    maxX: (stageWidth - viewport.x) / zoom + worldPad,
    maxY: (stageHeight - viewport.y) / zoom + worldPad,
  };
}

export function rectsIntersect(a: CanvasWorldRect, b: CanvasWorldRect): boolean {
  return a.maxX >= b.minX && a.minX <= b.maxX && a.maxY >= b.minY && a.minY <= b.maxY;
}

export interface CanvasCullResult {
  visibleNodes: CanvasNode[];
  visibleEdges: CanvasEdge[];
  culledNodeCount: number;
  culledEdgeCount: number;
}

/**
 * Menyaring kartu & tali di luar area pandang layar (dengan margin overscan)
 * agar papan investigasi padat (>40 kartu) tetap berjalan 60 FPS saat pan/zoom.
 */
export function cullCanvasViewport(options: {
  nodes: readonly CanvasNode[];
  edges: readonly CanvasEdge[];
  viewport: CanvasViewport;
  stageWidth: number;
  stageHeight: number;
  overscanScreenPx?: number;
  pinnedNodeIds?: ReadonlySet<string>;
  pinnedEdgeIds?: ReadonlySet<string>;
}): CanvasCullResult {
  const {
    nodes,
    edges,
    viewport,
    stageWidth,
    stageHeight,
    overscanScreenPx = 280,
    pinnedNodeIds,
    pinnedEdgeIds,
  } = options;

  const worldBounds = getViewportWorldBounds(viewport, stageWidth, stageHeight, overscanScreenPx);
  if (!worldBounds) {
    return {
      visibleNodes: [...nodes],
      visibleEdges: [...edges],
      culledNodeCount: 0,
      culledEdgeCount: 0,
    };
  }

  const nodeById = new Map<string, CanvasNode>();
  const visibleNodes: CanvasNode[] = [];
  const visibleNodeIdSet = new Set<string>();

  for (const node of nodes) {
    nodeById.set(node.id, node);
    const isPinned = pinnedNodeIds?.has(node.id) ?? false;
    const h = getEstimatedNodeHeight(node);
    const nodeRect: CanvasWorldRect = {
      minX: node.x,
      minY: node.y,
      maxX: node.x + node.width,
      maxY: node.y + h,
    };

    if (isPinned || rectsIntersect(nodeRect, worldBounds)) {
      visibleNodes.push(node);
      visibleNodeIdSet.add(node.id);
    }
  }

  const visibleEdges: CanvasEdge[] = [];
  for (const edge of edges) {
    if (
      pinnedEdgeIds?.has(edge.id) ||
      visibleNodeIdSet.has(edge.fromNodeId) ||
      visibleNodeIdSet.has(edge.toNodeId)
    ) {
      visibleEdges.push(edge);
      continue;
    }

    const fromNode = nodeById.get(edge.fromNodeId);
    const toNode = nodeById.get(edge.toNodeId);
    if (!fromNode || !toNode) continue;

    const fromPt = getNodePinAnchor(fromNode);
    const toPt = getNodePinAnchor(toNode);
    const dist = Math.hypot(toPt.x - fromPt.x, toPt.y - fromPt.y);
    const sagPad = Math.min(72, Math.max(20, dist * 0.14));
    const edgeRect: CanvasWorldRect = {
      minX: Math.min(fromPt.x, toPt.x),
      minY: Math.min(fromPt.y, toPt.y),
      maxX: Math.max(fromPt.x, toPt.x),
      maxY: Math.max(fromPt.y, toPt.y) + sagPad,
    };

    if (rectsIntersect(edgeRect, worldBounds)) {
      visibleEdges.push(edge);
    }
  }

  return {
    visibleNodes,
    visibleEdges,
    culledNodeCount: nodes.length - visibleNodes.length,
    culledEdgeCount: edges.length - visibleEdges.length,
  };
}

export function normalizeMarqueeRect(start: CanvasPoint, end: CanvasPoint): CanvasWorldRect {
  return {
    minX: Math.min(start.x, end.x),
    minY: Math.min(start.y, end.y),
    maxX: Math.max(start.x, end.x),
    maxY: Math.max(start.y, end.y),
  };
}

export function rectContainsRect(outer: CanvasWorldRect, inner: CanvasWorldRect): boolean {
  return (
    inner.minX >= outer.minX &&
    inner.maxX <= outer.maxX &&
    inner.minY >= outer.minY &&
    inner.maxY <= outer.maxY
  );
}

/**
 * Memilih node di dalam kotak marquee world-space.
 * Kartu biasa dipilih saat beririsan dengan kotak seleksi; Zona hanya dipilih jika terlingkup penuh
 * agar drag di dalam zona tidak ikut menyeret bingkai zona secara tidak sengaja.
 */
export function selectNodesInMarqueeRect(
  nodes: readonly CanvasNode[],
  marqueeRect: CanvasWorldRect,
  options?: { includeZonesIfContained?: boolean }
): string[] {
  const includeZones = options?.includeZonesIfContained ?? true;
  const selected: string[] = [];

  for (const node of nodes) {
    const h = getEstimatedNodeHeight(node);
    const nodeRect: CanvasWorldRect = {
      minX: node.x,
      minY: node.y,
      maxX: node.x + node.width,
      maxY: node.y + h,
    };
    if (node.type === "zone") {
      if (includeZones && rectContainsRect(marqueeRect, nodeRect)) {
        selected.push(node.id);
      }
    } else if (rectsIntersect(marqueeRect, nodeRect)) {
      selected.push(node.id);
    }
  }

  return selected;
}

/**
 * Membungkus kumpulan node terpilih ke dalam satu Zona Riset baru dengan padding rapi.
 */
export function createZoneWrappingNodes(
  board: CanvasBoard,
  nodeIds: readonly string[],
  options?: { padding?: number; title?: string; tone?: CanvasZoneTone }
): { board: CanvasBoard; zoneId: string | null } {
  const idSet = new Set(nodeIds);
  const targets = board.nodes.filter((n) => idSet.has(n.id) && n.type !== "zone");
  if (targets.length === 0 || board.nodes.length >= MAX_CANVAS_NODES_PER_BOARD) {
    return { board, zoneId: null };
  }

  const padX = Math.max(16, options?.padding ?? 28);
  const padTop = 44;
  const padBottom = Math.max(20, options?.padding ?? 28);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const node of targets) {
    const h = getEstimatedNodeHeight(node);
    minX = Math.min(minX, node.x);
    minY = Math.min(minY, node.y);
    maxX = Math.max(maxX, node.x + node.width);
    maxY = Math.max(maxY, node.y + h);
  }

  const width = Math.max(280, Math.min(1800, Math.round(maxX - minX + padX * 2)));
  const height = Math.max(200, Math.min(1400, Math.round(maxY - minY + padTop + padBottom)));

  const zoneNode: CanvasZoneNode = {
    id: generateCanvasId("zone"),
    type: "zone",
    x: Math.round(minX - padX),
    y: Math.round(minY - padTop),
    width,
    height,
    zIndex: 1,
    title: options?.title?.trim() || "KLUSTER TESIS",
    tone: options?.tone ?? "teal",
  };

  return {
    board: {
      ...board,
      updatedAt: new Date().toISOString(),
      nodes: [zoneNode, ...board.nodes],
    },
    zoneId: zoneNode.id,
  };
}

// --- Live Thesis Levels, Collapsed Zones & Cross-Mode Backlinks ---

export type StockThesisLevelStatus =
  | "idle"
  | "tracking"
  | "target_hit"
  | "invalidated"
  | "invalid_bounds";

export interface StockThesisLevelEvaluation {
  status: StockThesisLevelStatus;
  hasTarget: boolean;
  hasInvalidation: boolean;
  targetPrice?: number;
  invalidationPrice?: number;
  targetDistancePct: number | null;
  invalidationDistancePct: number | null;
  badgeLabel: string | null;
}

/**
 * Mengevaluasi status harga live terhadap level Target & Invalidasi manual pada CanvasStockNode.
 * Tidak memfabrikasi pemicu saat harga live kosong (<= 0).
 */
export function evaluateStockThesisLevels(
  livePrice: number | undefined,
  targetPrice: number | undefined,
  invalidationPrice: number | undefined
): StockThesisLevelEvaluation {
  const cleanTarget = sanitizeThesisPrice(targetPrice);
  const cleanInvalidation = sanitizeThesisPrice(invalidationPrice);
  const hasTarget = cleanTarget !== undefined;
  const hasInvalidation = cleanInvalidation !== undefined;

  if (!hasTarget && !hasInvalidation) {
    return {
      status: "idle",
      hasTarget: false,
      hasInvalidation: false,
      targetDistancePct: null,
      invalidationDistancePct: null,
      badgeLabel: null,
    };
  }

  if (cleanTarget !== undefined && cleanInvalidation !== undefined && cleanInvalidation >= cleanTarget) {
    return {
      status: "invalid_bounds",
      hasTarget,
      hasInvalidation,
      targetPrice: cleanTarget,
      invalidationPrice: cleanInvalidation,
      targetDistancePct: null,
      invalidationDistancePct: null,
      badgeLabel: "Target harus > Invalidasi",
    };
  }

  if (typeof livePrice !== "number" || !Number.isFinite(livePrice) || livePrice <= 0) {
    return {
      status: "tracking",
      hasTarget,
      hasInvalidation,
      targetPrice: cleanTarget,
      invalidationPrice: cleanInvalidation,
      targetDistancePct: null,
      invalidationDistancePct: null,
      badgeLabel: null,
    };
  }

  const targetDistancePct =
    cleanTarget !== undefined ? ((cleanTarget - livePrice) / livePrice) * 100 : null;
  const invalidationDistancePct =
    cleanInvalidation !== undefined ? ((livePrice - cleanInvalidation) / livePrice) * 100 : null;

  if (cleanInvalidation !== undefined && livePrice <= cleanInvalidation) {
    return {
      status: "invalidated",
      hasTarget,
      hasInvalidation,
      targetPrice: cleanTarget,
      invalidationPrice: cleanInvalidation,
      targetDistancePct,
      invalidationDistancePct,
      badgeLabel: "Invalidasi Tersentuh",
    };
  }

  if (cleanTarget !== undefined && livePrice >= cleanTarget) {
    return {
      status: "target_hit",
      hasTarget,
      hasInvalidation,
      targetPrice: cleanTarget,
      invalidationPrice: cleanInvalidation,
      targetDistancePct,
      invalidationDistancePct,
      badgeLabel: "Target Tercapai",
    };
  }

  return {
    status: "tracking",
    hasTarget,
    hasInvalidation,
    targetPrice: cleanTarget,
    invalidationPrice: cleanInvalidation,
    targetDistancePct,
    invalidationDistancePct,
    badgeLabel: null,
  };
}

/**
 * Memetakan ID kartu yang berada di dalam zona terlipat ke node Zona induknya.
 */
export function getCollapsedEnclosingZoneByNodeId(
  nodes: readonly CanvasNode[]
): Map<string, CanvasZoneNode> {
  const enclosing = new Map<string, CanvasZoneNode>();
  for (const node of nodes) {
    if (node.type === "zone" && node.collapsed) {
      for (const childId of getNodesInsideZone(node, nodes)) {
        if (!enclosing.has(childId)) {
          enclosing.set(childId, node);
        }
      }
    }
  }
  return enclosing;
}

/**
 * Mengembalikan himpunan ID kartu non-zona yang sedang tersembunyi akibat zona terlipat.
 */
export function getCollapsedZoneHiddenNodeIds(nodes: readonly CanvasNode[]): Set<string> {
  return new Set(getCollapsedEnclosingZoneByNodeId(nodes).keys());
}

/**
 * Menghitung jumlah kartu di dalam setiap node Zona pada papan.
 */
export function getZoneChildCounts(nodes: readonly CanvasNode[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const node of nodes) {
    if (node.type === "zone") {
      counts.set(node.id, getNodesInsideZone(node, nodes).length);
    }
  }
  return counts;
}

export interface CanvasBacklinkQuery {
  ticker?: string;
  articleId?: string;
}

export type CanvasBacklinkMatchKind = "stock" | "news" | "mention";

export interface CanvasBacklinkMatch {
  boardId: string;
  boardTitle: string;
  boardTheme: CanvasTheme;
  updatedAt: string;
  matchedNodeIds: string[];
  matchKinds: CanvasBacklinkMatchKind[];
}

/**
 * Mencari papan Canvas yang memuat emiten BEI atau artikel berita tertentu untuk backlink lintas mode.
 */
export function findCanvasBacklinks(
  workspace: CanvasWorkspaceState | null | undefined,
  query: CanvasBacklinkQuery
): CanvasBacklinkMatch[] {
  if (!workspace || !Array.isArray(workspace.boards) || workspace.boards.length === 0) {
    return [];
  }

  const rawTicker = query.ticker?.trim().toUpperCase() ?? "";
  const ticker = /^[A-Z]{4}$/.test(rawTicker) ? rawTicker : "";
  const articleId = query.articleId?.trim() ?? "";

  if (!ticker && !articleId) return [];

  const matches: CanvasBacklinkMatch[] = [];

  for (const board of workspace.boards) {
    const matchedNodeIds: string[] = [];
    const kindSet = new Set<CanvasBacklinkMatchKind>();

    for (const node of board.nodes) {
      if (articleId && node.type === "news" && node.articleId === articleId) {
        matchedNodeIds.push(node.id);
        kindSet.add("news");
        continue;
      }

      if (ticker) {
        if (node.type === "stock" && node.ticker === ticker) {
          matchedNodeIds.push(node.id);
          kindSet.add("stock");
        } else if (extractNodeTickers(node).includes(ticker)) {
          matchedNodeIds.push(node.id);
          kindSet.add("mention");
        }
      }
    }

    if (matchedNodeIds.length > 0) {
      matches.push({
        boardId: board.id,
        boardTitle: board.title,
        boardTheme: board.theme,
        updatedAt: board.updatedAt,
        matchedNodeIds,
        matchKinds: Array.from(kindSet),
      });
    }
  }

  matches.sort((a, b) => {
    const aDirect = a.matchKinds.includes("stock") || a.matchKinds.includes("news") ? 1 : 0;
    const bDirect = b.matchKinds.includes("stock") || b.matchKinds.includes("news") ? 1 : 0;
    if (bDirect !== aDirect) return bDirect - aDirect;
    const aActive = a.boardId === workspace.activeBoardId ? 1 : 0;
    const bActive = b.boardId === workspace.activeBoardId ? 1 : 0;
    if (bActive !== aActive) return bActive - aActive;
    return Date.parse(b.updatedAt || "") - Date.parse(a.updatedAt || "");
  });

  return matches;
}

export interface MiniSparklineThresholdLine {
  y: number;
  clampedHigh: boolean;
  clampedLow: boolean;
}

export interface MiniSparklineGeometry {
  w: number;
  h: number;
  linePath: string;
  areaPath: string;
  min: number;
  max: number;
  pctChange: number;
  isUp: boolean;
  lastPt: CanvasPoint;
  targetLine: MiniSparklineThresholdLine | null;
  invalidationLine: MiniSparklineThresholdLine | null;
}

/**
 * Menghitung path SVG area + garis harga & garis threshold Target/Invalidasi untuk mini-chart Canvas
 * agar tampilan UI live dan hasil ekspor SVG/PNG konsisten 100%.
 */
export function buildMiniSparklineGeometry(options: {
  points: ReadonlyArray<{ close: number }>;
  width?: number;
  height?: number;
  padY?: number;
  thesisTargetPrice?: number;
  invalidationPrice?: number;
}): MiniSparklineGeometry | null {
  const closes = options.points
    .map((p) => p.close)
    .filter((c) => Number.isFinite(c) && c > 0);
  if (closes.length < 2) return null;

  const seriesMin = Math.min(...closes);
  const seriesMax = Math.max(...closes);
  const validTarget = sanitizeThesisPrice(options.thesisTargetPrice);
  const validInvalidation = sanitizeThesisPrice(options.invalidationPrice);

  let domainMin = seriesMin;
  let domainMax = seriesMax;
  if (
    validTarget !== undefined &&
    validTarget >= seriesMin * 0.5 &&
    validTarget <= seriesMax * 1.6
  ) {
    domainMin = Math.min(domainMin, validTarget);
    domainMax = Math.max(domainMax, validTarget);
  }
  if (
    validInvalidation !== undefined &&
    validInvalidation >= seriesMin * 0.5 &&
    validInvalidation <= seriesMax * 1.6
  ) {
    domainMin = Math.min(domainMin, validInvalidation);
    domainMax = Math.max(domainMax, validInvalidation);
  }

  const span = Math.max(1e-6, domainMax - domainMin);
  const w = options.width ?? 236;
  const h = options.height ?? 66;
  const padY = options.padY ?? 6;

  const toY = (val: number) => h - padY - ((val - domainMin) / span) * (h - padY * 2);
  const clampY = (y: number) => Math.max(padY, Math.min(h - padY, y));

  const coords = closes.map((val, idx) => ({
    x: (idx / (closes.length - 1)) * w,
    y: toY(val),
  }));

  const linePath = coords
    .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");
  const areaPath = `${linePath} L ${w} ${h} L 0 ${h} Z`;
  const first = closes[0];
  const last = closes[closes.length - 1];
  const pctChange = ((last - first) / first) * 100;

  return {
    w,
    h,
    linePath,
    areaPath,
    min: seriesMin,
    max: seriesMax,
    pctChange,
    isUp: pctChange >= 0,
    lastPt: coords[coords.length - 1],
    targetLine:
      validTarget !== undefined
        ? {
            y: clampY(toY(validTarget)),
            clampedHigh: toY(validTarget) < padY,
            clampedLow: toY(validTarget) > h - padY,
          }
        : null,
    invalidationLine:
      validInvalidation !== undefined
        ? {
            y: clampY(toY(validInvalidation)),
            clampedHigh: toY(validInvalidation) < padY,
            clampedLow: toY(validInvalidation) > h - padY,
          }
        : null,
  };
}

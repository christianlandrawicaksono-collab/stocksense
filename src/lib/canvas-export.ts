/**
 * Pure High-Resolution Vector (SVG) & Raster (2x HiDPI PNG) Exporter untuk Research Canvas.
 * Bebas CORS taint & tanpa dependensi eksternal — merender latar tema Warm/Obsidian,
 * zona bingkai, 6 tipe kartu, pin merah, serta tali catenary berpanah & berlabel.
 */

import { CANVAS_EVIDENCE_META } from "@/lib/epistemic";
import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import type { MarketQuote } from "@/lib/market-data";
import type { MarketTickerItem } from "@/types/market";
import {
  computeCatenaryPath,
  getEstimatedNodeHeight,
  getNodePinAnchor,
  inferEdgeEvidenceStatus,
  inferNodeEvidenceStatus,
  type CanvasBoard,
  type CanvasEdgeTone,
  type CanvasNode,
} from "@/lib/research-canvas";

function escapeXml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function wrapTextLines(raw: string, maxCharsPerLine: number, maxLines: number): string[] {
  const paragraphs = raw.replace(/\r/g, "").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length <= maxCharsPerLine) {
        current = candidate;
      } else {
        if (current) lines.push(current);
        current = word.slice(0, maxCharsPerLine);
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  if (lines.length === maxLines && raw.length > maxCharsPerLine * maxLines) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = `${last.slice(0, Math.max(4, maxCharsPerLine - 1))}…`;
  }

  return lines;
}

function getEdgeStrokeColor(tone: CanvasEdgeTone, isWarm: boolean): string {
  if (tone === "teal") return isWarm ? "#0D7680" : "#2DD4BF";
  if (tone === "amber") return isWarm ? "#B45309" : "#F59E0B";
  return isWarm ? "#C81E4B" : "#E11D48";
}

export interface SerializedCanvasSvgResult {
  svg: string;
  width: number;
  height: number;
}

/**
 * Mengonversi sebuah CanvasBoard menjadi dokumen SVG standalone yang tajam.
 */
export function serializeBoardToSvg(
  board: CanvasBoard,
  quotes: Record<string, MarketQuote> = {},
  macroTickers: readonly MarketTickerItem[] = []
): SerializedCanvasSvgResult {
  const isWarm = board.theme === "warm";
  const pad = 56;
  const headerH = 52;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  if (board.nodes.length === 0) {
    minX = 0;
    minY = 0;
    maxX = 860;
    maxY = 480;
  } else {
    for (const n of board.nodes) {
      const h = getEstimatedNodeHeight(n);
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y + h > maxY) maxY = n.y + h;
    }
  }

  const width = Math.max(640, Math.round(maxX - minX + pad * 2));
  const height = Math.max(440, Math.round(maxY - minY + pad * 2 + headerH));
  const offsetX = Math.round(pad - minX);
  const offsetY = Math.round(pad + headerH - minY);

  const bgColor = isWarm ? "#F2EFE7" : "#090C12";
  const dotColor = isWarm ? "rgba(29, 27, 24, 0.14)" : "rgba(148, 163, 184, 0.16)";
  const titleInk = isWarm ? "#1D1B18" : "#F1F5F9";
  const mutedInk = isWarm ? "#676E7E" : "#94A3B8";
  const cardBg = isWarm ? "#FCFBF7" : "#111622";
  const cardBorder = isWarm ? "#D8D1C2" : "#223045";

  const macroBySymbol = new Map(
    macroTickers.map((m) => [m.symbol.trim().toUpperCase(), m])
  );

  const sortedNodes = [...board.nodes].sort((a, b) => {
    if (a.type === "zone" && b.type !== "zone") return -1;
    if (b.type === "zone" && a.type !== "zone") return 1;
    return a.zIndex - b.zIndex;
  });

  const nodeMap = new Map<string, CanvasNode>(board.nodes.map((n) => [n.id, n]));

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`
  );
  parts.push(`<defs>`);
  parts.push(
    `<pattern id="ss-dot-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.1" fill="${dotColor}"/></pattern>`
  );
  parts.push(
    `<pattern id="ss-claim-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="${
      isWarm ? "#D97706" : "#F59E0B"
    }" stroke-opacity="0.45" stroke-width="3"/></pattern>`
  );
  for (const tone of ["red", "teal", "amber"] as const) {
    const col = getEdgeStrokeColor(tone, isWarm);
    parts.push(
      `<marker id="ss-arrow-${tone}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="${col}"/></marker>`
    );
  }
  parts.push(`</defs>`);

  // Background + subtle dot grid
  parts.push(`<rect width="${width}" height="${height}" fill="${bgColor}"/>`);
  parts.push(`<rect width="${width}" height="${height}" fill="url(#ss-dot-grid)"/>`);

  // Header Brand Watermark
  parts.push(
    `<text x="${pad}" y="34" font-family="Georgia, serif" font-size="18" font-weight="700" fill="${titleInk}">${escapeXml(
      board.title
    )}</text>`
  );
  parts.push(
    `<text x="${width - pad}" y="32" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="11" fill="${mutedInk}">StocksSense Research Canvas · ${board.nodes.length} kartu · ${board.edges.length} tautan</text>`
  );
  parts.push(
    `<line x1="${pad}" y1="46" x2="${width - pad}" y2="46" stroke="${cardBorder}" stroke-width="1"/>`
  );

  // 1. Zones first
  for (const node of sortedNodes) {
    if (node.type !== "zone") continue;
    const x = Math.round(node.x + offsetX);
    const y = Math.round(node.y + offsetY);
    const h = getEstimatedNodeHeight(node);
    const zoneFill =
      node.tone === "amber"
        ? isWarm
          ? "rgba(217, 119, 6, 0.07)"
          : "rgba(245, 158, 11, 0.08)"
        : node.tone === "crimson"
        ? isWarm
          ? "rgba(185, 28, 28, 0.07)"
          : "rgba(225, 29, 72, 0.08)"
        : isWarm
        ? "rgba(13, 118, 128, 0.07)"
        : "rgba(45, 212, 191, 0.08)";
    const zoneStroke =
      node.tone === "amber"
        ? isWarm
          ? "#B45309"
          : "#F59E0B"
        : node.tone === "crimson"
        ? isWarm
          ? "#990F3D"
          : "#FB7185"
        : isWarm
        ? "#0D7680"
        : "#2DD4BF";

    parts.push(
      `<rect x="${x}" y="${y}" width="${node.width}" height="${h}" rx="6" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="1.5" stroke-dasharray="6 4"/>`
    );
    parts.push(
      `<text x="${x + 14}" y="${y + 22}" font-family="ui-monospace, Consolas, monospace" font-size="11" font-weight="700" fill="${zoneStroke}">${escapeXml(
        node.title.toUpperCase()
      )}</text>`
    );
  }

  // 2. Non-zone Cards
  for (const node of sortedNodes) {
    if (node.type === "zone") continue;
    const x = Math.round(node.x + offsetX);
    const y = Math.round(node.y + offsetY);
    const w = node.width;
    const h = getEstimatedNodeHeight(node);

    let fill = cardBg;
    let stroke = cardBorder;
    if (node.type === "note") {
      if (node.tone === "ivory") {
        fill = isWarm ? "#FFFBEB" : "#1D1B14";
        stroke = isWarm ? "#D97706" : "#854D0E";
      } else if (node.tone === "emerald") {
        fill = isWarm ? "#ECFDF5" : "#0F221C";
        stroke = isWarm ? "#059669" : "#15803D";
      } else if (node.tone === "crimson") {
        fill = isWarm ? "#FFF1F2" : "#241118";
        stroke = isWarm ? "#BE123C" : "#9F1239";
      }
    }

    const nodeEvidence = inferNodeEvidenceStatus(node);
    const dashCardAttr = nodeEvidence === "target" ? ` stroke-dasharray="6 4"` : "";
    parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="1.2"${dashCardAttr}/>`
    );
    if (nodeEvidence === "claim") {
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="6" rx="2" fill="url(#ss-claim-hatch)"/>`
      );
    }
    const evMeta = CANVAS_EVIDENCE_META[nodeEvidence];
    parts.push(
      `<text x="${x + w - 12}" y="${y + 16}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="9" font-weight="700" fill="${mutedInk}">${escapeXml(
        `${evMeta.symbol} ${evMeta.shortLabel}`
      )}</text>`
    );

    // Push-pin dot
    const pin = getNodePinAnchor(node);
    parts.push(
      `<circle cx="${Math.round(pin.x + offsetX)}" cy="${Math.round(
        pin.y + offsetY
      )}" r="4.5" fill="#E11D48" stroke="${fill}" stroke-width="1.5"/>`
    );

    if (node.type === "news") {
      parts.push(
        `<text x="${x + 14}" y="${y + 28}" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${
          isWarm ? "#990F3D" : "#F87171"
        }">${escapeXml(node.publisher.slice(0, 28))} · ${escapeXml(node.publishedWib)}</text>`
      );
      const titleLines = wrapTextLines(node.title, 34, 3);
      titleLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 48 + idx * 17}" font-family="Georgia, serif" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
            line
          )}</text>`
        );
      });
      const sumLines = wrapTextLines(node.summary, 42, 4);
      sumLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 106 + idx * 15}" font-family="system-ui, sans-serif" font-size="11" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
      if (node.tickers.length > 0) {
        parts.push(
          `<text x="${x + 14}" y="${y + h - 14}" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${
            isWarm ? "#0D7680" : "#2DD4BF"
          }">${escapeXml(node.tickers.join("  ·  "))}</text>`
        );
      }
    } else if (node.type === "stock") {
      const q = quotes[node.ticker];
      const priceLabel = q && q.price > 0 ? formatRupiah(q.price) : "—";
      const chg = q?.changePercent ?? 0;
      const chgLabel = q ? formatPersen(chg, 1, true) : "—";
      const chgColor = chg >= 0 ? (isWarm ? "#0D6343" : "#22C55E") : isWarm ? "#990F3D" : "#EF4444";
      const peLabel = q?.peRatio && q.peRatio > 0 ? formatMultiple(q.peRatio, 1) : "—";
      const divLabel =
        q?.dividendYield !== undefined && q.dividendYield > 0
          ? formatPersen(q.dividendYield, 1)
          : "—";

      parts.push(
        `<text x="${x + 14}" y="${y + 30}" font-family="ui-monospace, Consolas, monospace" font-size="15" font-weight="700" fill="${titleInk}">${escapeXml(
          node.ticker
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 28}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          priceLabel
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 44}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="10.5" font-weight="700" fill="${chgColor}">${escapeXml(
          chgLabel
        )}</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + 46}" font-family="system-ui, sans-serif" font-size="10.5" fill="${mutedInk}">${escapeXml(
          node.name.slice(0, 26)
        )}</text>`
      );
      parts.push(
        `<rect x="${x + 14}" y="${y + 62}" width="${w - 28}" height="82" rx="3" fill="${
          isWarm ? "#F3EFE6" : "#080B11"
        }" stroke="${cardBorder}" stroke-width="1"/>`
      );
      parts.push(
        `<text x="${x + w / 2}" y="${y + 108}" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="10.5" fill="${mutedInk}">${escapeXml(
          `${node.sector} · Rentang ${node.range}`
        )}</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + h - 18}" font-family="ui-monospace, Consolas, monospace" font-size="10.5" fill="${mutedInk}">${escapeXml(
          `P/E ${peLabel}   ·   Div ${divLabel}`
        )}</text>`
      );
    } else if (node.type === "macro") {
      const m = macroBySymbol.get(node.symbol.toUpperCase());
      const valLabel = m?.value ?? "—";
      const chg = m?.change ?? 0;
      const chgLabel = m ? formatPersen(chg, 2, true) : "—";
      const chgColor = chg >= 0 ? (isWarm ? "#0D6343" : "#22C55E") : isWarm ? "#990F3D" : "#EF4444";

      parts.push(
        `<text x="${x + 14}" y="${y + 28}" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${
          isWarm ? "#0D7680" : "#2DD4BF"
        }">MAKRO PULSE</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + 50}" font-family="ui-monospace, Consolas, monospace" font-size="15" font-weight="700" fill="${titleInk}">${escapeXml(
          node.symbol
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 48}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          valLabel
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 64}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="10.5" font-weight="700" fill="${chgColor}">${escapeXml(
          chgLabel
        )}</text>`
      );
      const noteLines = wrapTextLines(node.note || node.name, 34, 4);
      noteLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 88 + idx * 15}" font-family="system-ui, sans-serif" font-size="10.5" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
    } else if (node.type === "video") {
      parts.push(
        `<text x="${x + 14}" y="${y + 28}" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${
          isWarm ? "#990F3D" : "#FB7185"
        }">VIDEO DESK · ${escapeXml(node.channelName.slice(0, 22))}</text>`
      );
      parts.push(
        `<rect x="${x + 14}" y="${y + 38}" width="${w - 28}" height="100" rx="4" fill="${
          isWarm ? "#1D1B18" : "#07090E"
        }"/>`
      );
      parts.push(
        `<polygon points="${x + w / 2 - 8},${y + 76} ${x + w / 2 - 8},${y + 100} ${
          x + w / 2 + 12
        },${y + 88}" fill="#FFFFFF"/>`
      );
      const vLines = wrapTextLines(node.title, 36, 3);
      vLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 158 + idx * 16}" font-family="Georgia, serif" font-size="12.5" font-weight="700" fill="${titleInk}">${escapeXml(
            line
          )}</text>`
        );
      });
      parts.push(
        `<text x="${x + 14}" y="${y + h - 14}" font-family="ui-monospace, Consolas, monospace" font-size="10" fill="${mutedInk}">${escapeXml(
          node.publishedWib
        )}${node.durationLabel ? ` · ${escapeXml(node.durationLabel)}` : ""}</text>`
      );
    } else if (node.type === "note") {
      parts.push(
        `<text x="${x + 14}" y="${y + 30}" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          node.title.slice(0, 36)
        )}</text>`
      );
      const bodyLines = wrapTextLines(node.body, 40, 7);
      bodyLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 52 + idx * 16}" font-family="system-ui, sans-serif" font-size="11" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
    }
  }

  // 3. Catenary Edges on top
  for (const edge of board.edges) {
    const fromNode = nodeMap.get(edge.fromNodeId);
    const toNode = nodeMap.get(edge.toNodeId);
    if (!fromNode || !toNode) continue;
    const fromPt = getNodePinAnchor(fromNode);
    const toPt = getNodePinAnchor(toNode);
    const geom = computeCatenaryPath(
      { x: fromPt.x + offsetX, y: fromPt.y + offsetY },
      { x: toPt.x + offsetX, y: toPt.y + offsetY }
    );
    const stroke = getEdgeStrokeColor(edge.tone, isWarm);
    const edgeEvidence = inferEdgeEvidenceStatus(edge);
    const isDashed = edgeEvidence === "target" || edge.style === "dashed";
    const dashAttr = isDashed ? ` stroke-dasharray="6 4"` : "";
    const markerAttr = edge.directed !== false ? ` marker-end="url(#ss-arrow-${edge.tone})"` : "";
    if (edgeEvidence === "claim") {
      parts.push(
        `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-opacity="0.35" stroke-width="2.2"${markerAttr}/>`
      );
      parts.push(
        `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-width="4.2" stroke-dasharray="2.5 4.5" stroke-linecap="butt"/>`
      );
    } else {
      parts.push(
        `<path d="${geom.d}" fill="none" stroke="${stroke}" stroke-width="2.2"${dashAttr}${markerAttr}/>`
      );
    }

    if (edge.label.trim()) {
      const evSym = CANVAS_EVIDENCE_META[edgeEvidence].symbol;
      const fullLabel = `${evSym} ${edge.label.trim().slice(0, 24)}`;
      const pillW = Math.min(196, Math.max(62, fullLabel.length * 6.5 + 16));
      const rx = Math.round(geom.midX - pillW / 2);
      const ry = Math.round(geom.midY - 10);
      parts.push(
        `<rect x="${rx}" y="${ry}" width="${pillW}" height="20" rx="10" fill="${cardBg}" stroke="${stroke}" stroke-width="1"${
          edgeEvidence === "target" ? ` stroke-dasharray="4 3"` : ""
        }/>`
      );
      parts.push(
        `<text x="${Math.round(geom.midX)}" y="${Math.round(
          geom.midY + 3.5
        )}" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="600" fill="${titleInk}">${escapeXml(
          fullLabel
        )}</text>`
      );
    }
  }

  parts.push(`</svg>`);
  return { svg: parts.join("\n"), width, height };
}

function buildExportSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 48) || "papan-investigasi"
  );
}

export function downloadCanvasSvg(
  board: CanvasBoard,
  quotes: Record<string, MarketQuote> = {},
  macroTickers: readonly MarketTickerItem[] = []
): void {
  if (typeof window === "undefined") return;
  const { svg } = serializeBoardToSvg(board, quotes, macroTickers);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `stocksense-${buildExportSlug(board.title)}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadCanvasPng(
  board: CanvasBoard,
  quotes: Record<string, MarketQuote> = {},
  macroTickers: readonly MarketTickerItem[] = [],
  scale: number = 2
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const { svg, width, height } = serializeBoardToSvg(board, quotes, macroTickers);
  const svgBlob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Gagal merender gambar SVG papan"));
      image.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    const safeScale = Math.min(2, Math.max(1, scale));
    canvas.width = Math.round(width * safeScale);
    canvas.height = Math.round(height * safeScale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;

    ctx.scale(safeScale, safeScale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((blob) => resolve(blob), "image/png")
    );
    if (!pngBlob) return false;

    const pngUrl = URL.createObjectURL(pngBlob);
    const a = document.createElement("a");
    a.href = pngUrl;
    a.download = `stocksense-${buildExportSlug(board.title)}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
    return true;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

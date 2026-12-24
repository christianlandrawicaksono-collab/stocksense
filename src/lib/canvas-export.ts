/**
 * Pure High-Resolution Vector (SVG) & Raster (2x HiDPI PNG) Exporter untuk Research Canvas.
 * Bebas CORS taint & tanpa dependensi eksternal — merender latar tema Warm/Obsidian,
 * zona bingkai, 6 tipe kartu, pin merah, serta tali catenary berpanah & berlabel.
 */

import { STOCKS_DATA } from "@/data/stocksData";
import { CANVAS_EVIDENCE_META } from "@/lib/epistemic";
import { formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  type MarketHistoryPoint,
  type MarketProvider,
  type MarketQuote,
} from "@/lib/market-data";
import type { MarketTickerItem } from "@/types/market";
import {
  buildMiniSparklineGeometry,
  computeCatenaryPath,
  evaluateStockThesisLevels,
  getCollapsedEnclosingZoneByNodeId,
  getEstimatedNodeHeight,
  getNodePinAnchor,
  getZoneChildCounts,
  inferEdgeEvidenceStatus,
  inferNodeEvidenceStatus,
  type CanvasBoard,
  type CanvasEdgeRelation,
  type CanvasEdgeTone,
  type CanvasNode,
  type CanvasStockRange,
} from "@/lib/research-canvas";

const canvasStockHistoryCache = new Map<string, MarketHistoryPoint[]>();
const MAX_CANVAS_HISTORY_CACHE = 80;

export function getCachedCanvasStockHistory(
  provider: MarketProvider,
  ticker: string,
  range: CanvasStockRange
): MarketHistoryPoint[] | undefined {
  return canvasStockHistoryCache.get(`${provider}:${ticker.trim().toUpperCase()}:${range}`);
}

export function setCachedCanvasStockHistory(
  provider: MarketProvider,
  ticker: string,
  range: CanvasStockRange,
  points: MarketHistoryPoint[]
): void {
  if (points.length < 2) return;
  const key = `${provider}:${ticker.trim().toUpperCase()}:${range}`;
  if (canvasStockHistoryCache.has(key)) {
    canvasStockHistoryCache.delete(key);
  } else if (canvasStockHistoryCache.size >= MAX_CANVAS_HISTORY_CACHE) {
    const oldestKey = canvasStockHistoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      canvasStockHistoryCache.delete(oldestKey);
    }
  }
  canvasStockHistoryCache.set(key, points);
}

export interface CanvasExportOptions {
  provider?: MarketProvider;
  historyByKey?: Readonly<Record<string, MarketHistoryPoint[]>>;
}

const SVG_RELATION_PREFIX: Record<CanvasEdgeRelation, string> = {
  supports: "[+] ",
  contradicts: "[≠] ",
  catalyst: "[⚡] ",
  hedges: "[◈] ",
};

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
  macroTickers: readonly MarketTickerItem[] = [],
  options: CanvasExportOptions = {}
): SerializedCanvasSvgResult {
  const isWarm = board.theme === "warm";
  const provider: MarketProvider = options.provider ?? "illustrative";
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

  const collapsedEnclosing = getCollapsedEnclosingZoneByNodeId(board.nodes);
  const zoneChildCounts = getZoneChildCounts(board.nodes);
  const visibleNodes = sortedNodes.filter((n) => !collapsedEnclosing.has(n.id));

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
  const upColor = isWarm ? "#0D6343" : "#22C55E";
  const downColor = isWarm ? "#990F3D" : "#EF4444";
  const gradOpacity = isWarm ? "0.22" : "0.26";
  parts.push(
    `<linearGradient id="ss-spark-up" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${upColor}" stop-opacity="${gradOpacity}"/><stop offset="100%" stop-color="${upColor}" stop-opacity="0"/></linearGradient>`
  );
  parts.push(
    `<linearGradient id="ss-spark-down" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${downColor}" stop-opacity="${gradOpacity}"/><stop offset="100%" stop-color="${downColor}" stop-opacity="0"/></linearGradient>`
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
  for (const node of visibleNodes) {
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
    const zoneTitle = node.collapsed
      ? `${node.title.toUpperCase()} (${zoneChildCounts.get(node.id) ?? 0} kartu terlipat)`
      : node.title.toUpperCase();
    parts.push(
      `<text x="${x + 14}" y="${y + (node.collapsed ? 26 : 22)}" font-family="ui-monospace, Consolas, monospace" font-size="11" font-weight="700" fill="${zoneStroke}">${escapeXml(
        zoneTitle
      )}</text>`
    );
  }

  // 2. Non-zone Cards
  for (const node of visibleNodes) {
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
    } else if (nodeEvidence === "verified") {
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="2" rx="1" fill="${
          isWarm ? "#0D6343" : "#22C55E"
        }" fill-opacity="0.72"/>`
      );
    }

    const evMeta = CANVAS_EVIDENCE_META[nodeEvidence];
    const evBadgeText = `${evMeta.symbol} ${evMeta.shortLabel}`;
    const evBadgeW = Math.min(108, Math.max(58, evBadgeText.length * 5.8 + 14));
    const evBadgeBg =
      nodeEvidence === "verified"
        ? isWarm
          ? "#ECFDF5"
          : "#0B241E"
        : nodeEvidence === "claim"
        ? isWarm
          ? "#FFFBEB"
          : "#261B0A"
        : isWarm
        ? "#F0FDFA"
        : "#0B2126";
    const evBadgeStroke =
      nodeEvidence === "verified"
        ? isWarm
          ? "#0D6343"
          : "#22C55E"
        : nodeEvidence === "claim"
        ? isWarm
          ? "#D97706"
          : "#F59E0B"
        : isWarm
        ? "#1E7B85"
        : "#2DD4BF";
    parts.push(
      `<rect x="${x + 12}" y="${y + 10}" width="${evBadgeW}" height="16" rx="3" fill="${evBadgeBg}" stroke="${evBadgeStroke}" stroke-opacity="0.45" stroke-width="0.9"${
        nodeEvidence === "target" ? ` stroke-dasharray="3 2"` : ""
      }/>`
    );
    parts.push(
      `<text x="${x + 18}" y="${y + 21}" font-family="ui-monospace, Consolas, monospace" font-size="8.5" font-weight="700" fill="${evBadgeStroke}">${escapeXml(
        evBadgeText
      )}</text>`
    );

    // Push-pin dot di atas tengah area header bersih
    const pin = getNodePinAnchor(node);
    parts.push(
      `<circle cx="${Math.round(pin.x + offsetX)}" cy="${Math.round(
        pin.y + offsetY
      )}" r="4.5" fill="#E11D48" stroke="${fill}" stroke-width="1.5"/>`
    );

    if (node.type === "news") {
      parts.push(
        `<text x="${x + 14}" y="${y + 42}" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="700" fill="${
          isWarm ? "#990F3D" : "#F87171"
        }">${escapeXml(node.publisher.slice(0, 20))}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 42}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="9" fill="${mutedInk}">${escapeXml(
          node.publishedWib.slice(0, 20)
        )}</text>`
      );
      const titleLines = wrapTextLines(node.title, 34, 3);
      titleLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 62 + idx * 17}" font-family="Georgia, serif" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
            line
          )}</text>`
        );
      });
      const sumLines = wrapTextLines(node.summary, 42, 3);
      sumLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 118 + idx * 15}" font-family="system-ui, sans-serif" font-size="11" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
      if (node.tickers.length > 0) {
        parts.push(
          `<text x="${x + 14}" y="${y + h - 14}" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${
            isWarm ? "#0D7680" : "#2DD4BF"
          }">${escapeXml(node.tickers.slice(0, 4).join("  ·  "))}</text>`
        );
      }
    } else if (node.type === "stock") {
      const q = quotes[node.ticker];
      const curated =
        provider !== "yahoo" ? STOCKS_DATA.find((s) => s.ticker === node.ticker) : undefined;
      const price = q && q.price > 0 ? q.price : curated?.currentPrice ?? 0;
      const priceLabel = price > 0 ? formatRupiah(price) : "—";
      const chg = q?.changePercent ?? curated?.change1D ?? 0;
      const chgLabel = q || curated ? formatPersen(chg, 1, true) : "—";
      const chgColor = chg >= 0 ? upColor : downColor;
      const pe = q?.peRatio && q.peRatio > 0 ? q.peRatio : curated?.peRatio ?? 0;
      const peLabel = pe > 0 ? formatMultiple(pe, 1) : "—";
      const div =
        q?.dividendYield !== undefined && q.dividendYield >= 0
          ? q.dividendYield
          : curated?.dividendYield ?? 0;
      const divLabel = div > 0 ? formatPersen(div, 1) : "—";

      parts.push(
        `<text x="${x + 14}" y="${y + 42}" font-family="ui-monospace, Consolas, monospace" font-size="14" font-weight="700" fill="${titleInk}">${escapeXml(
          node.ticker
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 42}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          priceLabel
        )}</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + 56}" font-family="system-ui, sans-serif" font-size="10" fill="${mutedInk}">${escapeXml(
          (q?.name || node.name).slice(0, 22)
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 56}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${chgColor}">${escapeXml(
          chgLabel
        )}</text>`
      );

      // Kotak Sparkline Saham Live / Ilustrasi
      const chartX = x + 14;
      const chartY = y + 64;
      const chartW = w - 28;
      const chartH = 84;
      parts.push(
        `<rect x="${chartX}" y="${chartY}" width="${chartW}" height="${chartH}" rx="3" fill="${
          isWarm ? "#F3EFE6" : "#080B11"
        }" stroke="${cardBorder}" stroke-width="1"/>`
      );

      const historyKey = `${node.ticker}:${node.range}`;
      const historyPoints =
        options.historyByKey?.[historyKey] ??
        options.historyByKey?.[node.ticker] ??
        getCachedCanvasStockHistory(provider, node.ticker, node.range) ??
        (provider !== "yahoo" ? getIllustrativeHistoryPoints(node.ticker, node.range) : []);

      const spark = buildMiniSparklineGeometry({
        points: historyPoints,
        thesisTargetPrice: node.thesisTargetPrice,
        invalidationPrice: node.invalidationPrice,
      });

      if (spark) {
        const sparkStroke = spark.isUp ? upColor : downColor;
        const sparkGradId = spark.isUp ? "ss-spark-up" : "ss-spark-down";
        parts.push(
          `<text x="${chartX + 6}" y="${chartY + 12}" font-family="ui-monospace, Consolas, monospace" font-size="8.5" fill="${mutedInk}">${escapeXml(
            `${node.range} (${formatRupiah(spark.min)} – ${formatRupiah(spark.max)})`
          )}</text>`
        );
        parts.push(
          `<text x="${chartX + chartW - 6}" y="${chartY + 12}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="8.5" font-weight="700" fill="${sparkStroke}">${escapeXml(
            formatPersen(spark.pctChange, 1, true)
          )}</text>`
        );

        const plotX = chartX + 6;
        const plotY = chartY + 16;
        const plotW = chartW - 12;
        const plotH = chartH - 20;
        parts.push(
          `<svg x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" viewBox="0 0 ${spark.w} ${spark.h}" preserveAspectRatio="none">`
        );
        parts.push(`<path d="${spark.areaPath}" fill="url(#${sparkGradId})"/>`);
        if (spark.targetLine) {
          parts.push(
            `<line x1="0" y1="${spark.targetLine.y.toFixed(1)}" x2="${spark.w}" y2="${spark.targetLine.y.toFixed(
              1
            )}" stroke="${upColor}" stroke-width="1.2" stroke-dasharray="3 3" stroke-opacity="0.9"/>`
          );
          parts.push(
            `<text x="${spark.w - 2}" y="${Math.max(8, spark.targetLine.y - 2).toFixed(
              1
            )}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="7.5" font-weight="700" fill="${upColor}">${
              spark.targetLine.clampedHigh ? "↑T" : spark.targetLine.clampedLow ? "↓T" : "T"
            }</text>`
          );
        }
        if (spark.invalidationLine) {
          parts.push(
            `<line x1="0" y1="${spark.invalidationLine.y.toFixed(1)}" x2="${spark.w}" y2="${spark.invalidationLine.y.toFixed(
              1
            )}" stroke="${downColor}" stroke-width="1.2" stroke-dasharray="3 3" stroke-opacity="0.9"/>`
          );
          parts.push(
            `<text x="2" y="${Math.min(spark.h - 2, spark.invalidationLine.y + 8).toFixed(
              1
            )}" text-anchor="start" font-family="ui-monospace, Consolas, monospace" font-size="7.5" font-weight="700" fill="${downColor}">${
              spark.invalidationLine.clampedLow
                ? "↓INV"
                : spark.invalidationLine.clampedHigh
                ? "↑INV"
                : "INV"
            }</text>`
          );
        }
        parts.push(
          `<path d="${spark.linePath}" fill="none" stroke="${sparkStroke}" stroke-width="1.8" stroke-linejoin="round"/>`
        );
        parts.push(
          `<circle cx="${spark.lastPt.x.toFixed(1)}" cy="${spark.lastPt.y.toFixed(
            1
          )}" r="2.8" fill="${sparkStroke}"/>`
        );
        parts.push(`</svg>`);
      } else {
        parts.push(
          `<text x="${x + w / 2}" y="${chartY + 46}" text-anchor="middle" font-family="ui-monospace, Consolas, monospace" font-size="9.5" fill="${mutedInk}">${escapeXml(
            `Grafik ${node.ticker} belum tersedia · ${node.range}`
          )}</text>`
        );
      }

      if (node.thesisTargetPrice || node.invalidationPrice) {
        const targetText = node.thesisTargetPrice
          ? `Target ${formatRupiah(node.thesisTargetPrice)}`
          : "Target —";
        const invalText = node.invalidationPrice
          ? `Inval ${formatRupiah(node.invalidationPrice)}`
          : "Inval —";
        parts.push(
          `<text x="${x + 14}" y="${y + 164}" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="600" fill="${upColor}">${escapeXml(
            targetText
          )}</text>`
        );
        parts.push(
          `<text x="${x + w - 14}" y="${y + 164}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="600" fill="${downColor}">${escapeXml(
            invalText
          )}</text>`
        );
        const thesisEval = evaluateStockThesisLevels(
          price,
          node.thesisTargetPrice,
          node.invalidationPrice
        );
        if (thesisEval.badgeLabel) {
          const badgeFill =
            thesisEval.status === "target_hit"
              ? upColor
              : thesisEval.status === "invalidated"
              ? downColor
              : isWarm
              ? "#B45309"
              : "#F59E0B";
          parts.push(
            `<text x="${x + 14}" y="${y + 180}" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="700" fill="${badgeFill}">${escapeXml(
              thesisEval.badgeLabel
            )}</text>`
          );
        }
      }

      parts.push(
        `<text x="${x + 14}" y="${y + h - 14}" font-family="ui-monospace, Consolas, monospace" font-size="10" fill="${mutedInk}">${escapeXml(
          `P/E ${peLabel} · Div ${divLabel}`
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + h - 14}" text-anchor="end" font-family="system-ui, sans-serif" font-size="9.5" fill="${mutedInk}">${escapeXml(
          (q?.sector || node.sector).slice(0, 16)
        )}</text>`
      );
    } else if (node.type === "macro") {
      const m = macroBySymbol.get(node.symbol.toUpperCase());
      const valLabel = m?.value ?? "—";
      const chg = m?.change ?? 0;
      const chgLabel = m ? formatPersen(chg, 2, true) : "—";
      const chgColor = chg >= 0 ? upColor : downColor;

      parts.push(
        `<text x="${x + 14}" y="${y + 40}" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="700" fill="${
          isWarm ? "#0D7680" : "#2DD4BF"
        }">MAKRO PULSE</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + 58}" font-family="ui-monospace, Consolas, monospace" font-size="14" font-weight="700" fill="${titleInk}">${escapeXml(
          node.symbol
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 58}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          valLabel
        )}</text>`
      );
      parts.push(
        `<text x="${x + 14}" y="${y + 73}" font-family="system-ui, sans-serif" font-size="10" fill="${mutedInk}">${escapeXml(
          (m?.name || node.name).slice(0, 20)
        )}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 73}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="10" font-weight="700" fill="${chgColor}">${escapeXml(
          chgLabel
        )}</text>`
      );
      const noteLines = wrapTextLines(node.note || node.name, 34, 3);
      noteLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 94 + idx * 15}" font-family="system-ui, sans-serif" font-size="10.5" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
    } else if (node.type === "video") {
      parts.push(
        `<text x="${x + 14}" y="${y + 40}" font-family="ui-monospace, Consolas, monospace" font-size="9.5" font-weight="700" fill="${
          isWarm ? "#990F3D" : "#FB7185"
        }">VIDEO DESK · ${escapeXml(node.channelName.slice(0, 14))}</text>`
      );
      parts.push(
        `<text x="${x + w - 14}" y="${y + 40}" text-anchor="end" font-family="ui-monospace, Consolas, monospace" font-size="9" fill="${mutedInk}">${escapeXml(
          node.publishedWib.slice(0, 16)
        )}</text>`
      );
      parts.push(
        `<rect x="${x + 14}" y="${y + 48}" width="${w - 28}" height="92" rx="4" fill="${
          isWarm ? "#1D1B18" : "#07090E"
        }"/>`
      );
      parts.push(
        `<polygon points="${x + w / 2 - 8},${y + 82} ${x + w / 2 - 8},${y + 106} ${
          x + w / 2 + 12
        },${y + 94}" fill="#FFFFFF"/>`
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
          node.matchedTickers.slice(0, 3).join(" · ") || node.publishedWib
        )}${node.durationLabel ? ` · ${escapeXml(node.durationLabel)}` : ""}</text>`
      );
    } else if (node.type === "note") {
      parts.push(
        `<text x="${x + 14}" y="${y + 42}" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="${titleInk}">${escapeXml(
          node.title.slice(0, 32)
        )}</text>`
      );
      const bodyLines = wrapTextLines(node.body, 40, 6);
      bodyLines.forEach((line, idx) => {
        parts.push(
          `<text x="${x + 14}" y="${y + 62 + idx * 15.5}" font-family="system-ui, sans-serif" font-size="11" fill="${mutedInk}">${escapeXml(
            line
          )}</text>`
        );
      });
    }
  }

  // 3. Catenary Edges on top
  for (const edge of board.edges) {
    const fromZone = collapsedEnclosing.get(edge.fromNodeId);
    const toZone = collapsedEnclosing.get(edge.toNodeId);
    if (fromZone && toZone && fromZone.id === toZone.id) continue;
    const fromNode = fromZone ?? nodeMap.get(edge.fromNodeId);
    const toNode = toZone ?? nodeMap.get(edge.toNodeId);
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

    if (edge.label.trim() || edge.relation) {
      const evSym = CANVAS_EVIDENCE_META[edgeEvidence].symbol;
      const relPrefix = edge.relation ? SVG_RELATION_PREFIX[edge.relation] : "";
      const fullLabel = `${evSym} ${relPrefix}${(edge.label.trim() || "Hubungan").slice(0, 24)}`;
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
  macroTickers: readonly MarketTickerItem[] = [],
  options: CanvasExportOptions = {}
): void {
  if (typeof window === "undefined") return;
  const { svg } = serializeBoardToSvg(board, quotes, macroTickers, options);
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `stocksense-${buildExportSlug(board.title)}.svg`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function ensureCanvasStockHistories(
  board: CanvasBoard,
  provider: MarketProvider
): Promise<void> {
  if (provider !== "yahoo") return;
  const collapsedEnclosing = getCollapsedEnclosingZoneByNodeId(board.nodes);
  const missingPairs: Array<{ ticker: string; range: CanvasStockRange }> = [];
  const seen = new Set<string>();

  for (const node of board.nodes) {
    if (node.type !== "stock" || collapsedEnclosing.has(node.id)) continue;
    const key = `${node.ticker}:${node.range}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!getCachedCanvasStockHistory(provider, node.ticker, node.range)) {
      missingPairs.push({ ticker: node.ticker, range: node.range });
    }
  }

  if (missingPairs.length === 0) return;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 2500);
  try {
    await Promise.allSettled(
      missingPairs.map(async ({ ticker, range }) => {
        const res = await getHistory(ticker, range, controller.signal);
        if (res.points.length > 1) {
          setCachedCanvasStockHistory(provider, ticker, range, res.points);
        }
      })
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

export const MAX_PNG_DIMENSION = 4096;
export const MAX_PNG_PIXELS = 16_777_216;

export interface ClampedPngDimensions {
  canvasWidth: number;
  canvasHeight: number;
  effectiveScale: number;
  wasClamped: boolean;
}

/**
 * Membatasi ukuran raster canvas PNG agar tidak melebihi batas aman browser
 * dengan menurunkan faktor skala secara proporsional sehingga seluruh papan tetap utuh.
 */
export function computeClampedPngDimensions(
  width: number,
  height: number,
  requestedScale: number = 2
): ClampedPngDimensions {
  const safeW = Number.isFinite(width) && width > 0 ? width : 640;
  const safeH = Number.isFinite(height) && height > 0 ? height : 440;
  const baseScale =
    Number.isFinite(requestedScale) ? Math.min(2, Math.max(1, requestedScale)) : 2;

  const dimScale = Math.min(MAX_PNG_DIMENSION / safeW, MAX_PNG_DIMENSION / safeH);
  const pixelScale = Math.sqrt(MAX_PNG_PIXELS / (safeW * safeH));
  const effectiveScale = Math.min(baseScale, dimScale, pixelScale);

  const canvasWidth = Math.max(
    1,
    Math.min(MAX_PNG_DIMENSION, Math.floor(safeW * effectiveScale))
  );
  const canvasHeight = Math.max(
    1,
    Math.min(MAX_PNG_DIMENSION, Math.floor(safeH * effectiveScale))
  );

  return {
    canvasWidth,
    canvasHeight,
    effectiveScale,
    wasClamped: effectiveScale < baseScale,
  };
}

export async function downloadCanvasPng(
  board: CanvasBoard,
  quotes: Record<string, MarketQuote> = {},
  macroTickers: readonly MarketTickerItem[] = [],
  scale: number = 2,
  options: CanvasExportOptions = {}
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const provider: MarketProvider = options.provider ?? "illustrative";
  await ensureCanvasStockHistories(board, provider);
  const { svg, width, height } = serializeBoardToSvg(board, quotes, macroTickers, options);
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
    const clamped = computeClampedPngDimensions(width, height, scale);
    canvas.width = clamped.canvasWidth;
    canvas.height = clamped.canvasHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return false;

    ctx.scale(clamped.effectiveScale, clamped.effectiveScale);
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

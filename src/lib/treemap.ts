import type { SectorHeatmapGroup, SectorHeatmapTile } from "@/lib/market-overview";

export interface TreemapRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TreemapItemInput<T> {
  weight: number;
  data: T;
}

export interface TreemapPlaced<T> extends TreemapRect {
  weight: number;
  data: T;
}

export interface SectorTreemapTileRect extends TreemapRect {
  sector: string;
  tile: SectorHeatmapTile;
}

export interface SectorTreemapGroupRect extends TreemapRect {
  sector: string;
  avgChangePercent: number;
  totalWeight: number;
  headerHeight: number;
  tiles: SectorTreemapTileRect[];
}

export interface SectorTreemapLayout {
  width: number;
  height: number;
  groups: SectorTreemapGroupRect[];
  tiles: SectorTreemapTileRect[];
}

export interface HeatmapCanvasPalette {
  fill: string;
  hoverFill: string;
  border: string;
  tickerColor: string;
  changeColor: string;
  subtextColor: string;
}

function worstAspectRatio(rowAreas: number[], sideLength: number): number {
  if (rowAreas.length === 0 || sideLength <= 0) return Infinity;
  let sum = 0;
  let minArea = Infinity;
  let maxArea = 0;

  for (const area of rowAreas) {
    sum += area;
    if (area < minArea) minArea = area;
    if (area > maxArea) maxArea = area;
  }

  if (sum <= 0 || minArea <= 0) return Infinity;
  const s2 = sideLength * sideLength;
  const sum2 = sum * sum;
  return Math.max((s2 * maxArea) / sum2, sum2 / (s2 * minArea));
}

/**
 * Deterministic Bruls-Huizing-van Wijk Squarified Treemap layout algorithm.
 * Produces low-aspect-ratio rectangles filling `bounds` proportionally to positive `weight`.
 */
export function computeSquarifiedRects<T>(
  items: TreemapItemInput<T>[],
  bounds: TreemapRect
): TreemapPlaced<T>[] {
  if (bounds.w <= 0 || bounds.h <= 0 || items.length === 0) return [];

  const valid = items
    .filter((item) => Number.isFinite(item.weight) && item.weight > 0)
    .sort((a, b) => b.weight - a.weight);

  if (valid.length === 0) return [];

  const totalWeight = valid.reduce((sum, item) => sum + item.weight, 0);
  if (totalWeight <= 0) return [];

  const totalArea = bounds.w * bounds.h;
  const scaled = valid.map((item) => ({
    ...item,
    area: (item.weight / totalWeight) * totalArea,
  }));

  const placed: TreemapPlaced<T>[] = [];
  let rx = bounds.x;
  let ry = bounds.y;
  let rw = bounds.w;
  let rh = bounds.h;

  let index = 0;

  while (index < scaled.length && rw > 0.001 && rh > 0.001) {
    const shortSide = Math.min(rw, rh);
    const row: typeof scaled = [scaled[index]];
    const rowAreas: number[] = [scaled[index].area];
    index += 1;

    while (index < scaled.length) {
      const candidate = scaled[index];
      const currentWorst = worstAspectRatio(rowAreas, shortSide);
      const nextWorst = worstAspectRatio([...rowAreas, candidate.area], shortSide);
      if (nextWorst <= currentWorst) {
        row.push(candidate);
        rowAreas.push(candidate.area);
        index += 1;
      } else {
        break;
      }
    }

    const rowSum = rowAreas.reduce((sum, a) => sum + a, 0);

    if (rw >= rh) {
      // Lay out a vertical strip along the left edge (height = rh)
      const stripW = Math.min(rw, rowSum / rh);
      let cursorY = ry;
      for (let i = 0; i < row.length; i += 1) {
        const entry = row[i];
        const isLast = i === row.length - 1;
        const itemH = isLast ? Math.max(0, ry + rh - cursorY) : stripW > 0 ? entry.area / stripW : 0;
        placed.push({
          x: rx,
          y: cursorY,
          w: stripW,
          h: itemH,
          weight: entry.weight,
          data: entry.data,
        });
        cursorY += itemH;
      }
      rx += stripW;
      rw = Math.max(0, rw - stripW);
    } else {
      // Lay out a horizontal strip along the top edge (width = rw)
      const stripH = Math.min(rh, rowSum / rw);
      let cursorX = rx;
      for (let i = 0; i < row.length; i += 1) {
        const entry = row[i];
        const isLast = i === row.length - 1;
        const itemW = isLast ? Math.max(0, rx + rw - cursorX) : stripH > 0 ? entry.area / stripH : 0;
        placed.push({
          x: cursorX,
          y: ry,
          w: itemW,
          h: stripH,
          weight: entry.weight,
          data: entry.data,
        });
        cursorX += itemW;
      }
      ry += stripH;
      rh = Math.max(0, rh - stripH);
    }
  }

  return placed;
}

/**
 * Builds a two-level hierarchical IDX Sector -> Stock squarified treemap layout.
 */
export function buildSectorTreemapLayout(
  sectorGroups: SectorHeatmapGroup[],
  width: number,
  height: number,
  options?: {
    outerPadding?: number;
    sectorGap?: number;
    sectorHeaderHeight?: number;
    tileGap?: number;
  }
): SectorTreemapLayout {
  const outerPadding = options?.outerPadding ?? 4;
  const sectorGap = options?.sectorGap ?? 4;
  const baseHeaderH = options?.sectorHeaderHeight ?? 18;
  const tileGap = options?.tileGap ?? 2;

  if (width <= outerPadding * 2 || height <= outerPadding * 2 || sectorGroups.length === 0) {
    return { width, height, groups: [], tiles: [] };
  }

  const rootBounds: TreemapRect = {
    x: outerPadding,
    y: outerPadding,
    w: width - outerPadding * 2,
    h: height - outerPadding * 2,
  };

  const placedSectors = computeSquarifiedRects(
    sectorGroups.map((group) => ({
      weight: Math.max(1, group.totalWeight),
      data: group,
    })),
    rootBounds
  );

  const groups: SectorTreemapGroupRect[] = [];
  const allTiles: SectorTreemapTileRect[] = [];

  for (const sectorBox of placedSectors) {
    const halfGap = sectorGap / 2;
    const gx = sectorBox.x + halfGap;
    const gy = sectorBox.y + halfGap;
    const gw = Math.max(0, sectorBox.w - sectorGap);
    const gh = Math.max(0, sectorBox.h - sectorGap);

    if (gw < 8 || gh < 8) continue;

    const headerHeight = gh >= 46 && gw >= 54 ? baseHeaderH : 0;
    const innerBounds: TreemapRect = {
      x: gx + tileGap,
      y: gy + headerHeight + tileGap,
      w: Math.max(0, gw - tileGap * 2),
      h: Math.max(0, gh - headerHeight - tileGap * 2),
    };

    const placedTiles = computeSquarifiedRects(
      sectorBox.data.tiles.map((tile) => ({
        weight: Math.max(1, tile.weightValue),
        data: tile,
      })),
      innerBounds
    );

    const sectorTileRects: SectorTreemapTileRect[] = [];
    for (const tileBox of placedTiles) {
      const halfTileGap = tileGap / 2;
      const tx = tileBox.x + halfTileGap;
      const ty = tileBox.y + halfTileGap;
      const tw = Math.max(0, tileBox.w - tileGap);
      const th = Math.max(0, tileBox.h - tileGap);
      if (tw < 2 || th < 2) continue;

      const tileRect: SectorTreemapTileRect = {
        x: tx,
        y: ty,
        w: tw,
        h: th,
        sector: sectorBox.data.sector,
        tile: tileBox.data,
      };
      sectorTileRects.push(tileRect);
      allTiles.push(tileRect);
    }

    groups.push({
      x: gx,
      y: gy,
      w: gw,
      h: gh,
      sector: sectorBox.data.sector,
      avgChangePercent: sectorBox.data.avgChangePercent,
      totalWeight: sectorBox.data.totalWeight,
      headerHeight,
      tiles: sectorTileRects,
    });
  }

  return { width, height, groups, tiles: allTiles };
}

/**
 * Constant-time-style mathematical hit test from CSS pointer coordinates to a placed stock tile.
 */
export function hitTestSectorTreemap(
  layout: SectorTreemapLayout,
  x: number,
  y: number
): SectorTreemapTileRect | null {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (let i = layout.tiles.length - 1; i >= 0; i -= 1) {
    const t = layout.tiles[i];
    if (x >= t.x && x <= t.x + t.w && y >= t.y && y <= t.y + t.h) {
      return t;
    }
  }
  return null;
}

/**
 * Institutional Matte Obsidian diverging color scale calibrated for IDX 1D % moves.
 */
export function getHeatmapCanvasColors(changePercent: number): HeatmapCanvasPalette {
  if (!Number.isFinite(changePercent)) {
    return {
      fill: "#151D2B",
      hoverFill: "#1C2638",
      border: "rgba(148, 163, 184, 0.20)",
      tickerColor: "#F1F5F9",
      changeColor: "#CBD5E1",
      subtextColor: "rgba(203, 213, 225, 0.72)",
    };
  }

  if (changePercent >= 3) {
    return {
      fill: "#0B6B46",
      hoverFill: "#0F8054",
      border: "rgba(34, 197, 94, 0.62)",
      tickerColor: "#FFFFFF",
      changeColor: "#DCFCE7",
      subtextColor: "rgba(220, 252, 231, 0.80)",
    };
  }
  if (changePercent >= 1.25) {
    return {
      fill: "#0E5239",
      hoverFill: "#136848",
      border: "rgba(34, 197, 94, 0.45)",
      tickerColor: "#F8FAFC",
      changeColor: "#BBF7D0",
      subtextColor: "rgba(187, 247, 208, 0.76)",
    };
  }
  if (changePercent > 0.05) {
    return {
      fill: "#10392D",
      hoverFill: "#154A3B",
      border: "rgba(46, 184, 134, 0.34)",
      tickerColor: "#F1F5F9",
      changeColor: "#86EFAC",
      subtextColor: "rgba(167, 243, 208, 0.72)",
    };
  }
  if (changePercent <= -3) {
    return {
      fill: "#881E2B",
      hoverFill: "#A32434",
      border: "rgba(239, 68, 68, 0.62)",
      tickerColor: "#FFFFFF",
      changeColor: "#FFE4E6",
      subtextColor: "rgba(255, 228, 230, 0.80)",
    };
  }
  if (changePercent <= -1.25) {
    return {
      fill: "#661B26",
      hoverFill: "#7E222F",
      border: "rgba(239, 68, 68, 0.45)",
      tickerColor: "#F8FAFC",
      changeColor: "#FECDD3",
      subtextColor: "rgba(254, 205, 211, 0.76)",
    };
  }
  if (changePercent < -0.05) {
    return {
      fill: "#431822",
      hoverFill: "#551F2C",
      border: "rgba(220, 82, 95, 0.35)",
      tickerColor: "#F1F5F9",
      changeColor: "#FDA4AF",
      subtextColor: "rgba(254, 205, 211, 0.72)",
    };
  }

  return {
    fill: "#151D2B",
    hoverFill: "#1C273A",
    border: "rgba(148, 163, 184, 0.22)",
    tickerColor: "#F1F5F9",
    changeColor: "#CBD5E1",
    subtextColor: "rgba(203, 213, 225, 0.70)",
  };
}

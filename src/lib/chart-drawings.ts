/**
 * Client-side persistence store (useSyncExternalStore) untuk garis Horizontal Support / Resistance
 * per ticker saham BEI, lengkap dengan fraksi tick IDX resmi.
 */

import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";
import { normalizeIdxTicker } from "@/lib/watchlist";

export const CHART_DRAWINGS_STORAGE_KEY = "stocksense:chart-drawings:v1";
export const MAX_DRAWINGS_PER_TICKER = 8;
export const MAX_DRAWING_TICKERS = 60;

export type ChartDrawingKind = "support" | "resistance" | "note";

export interface ChartHorizontalLine {
  id: string;
  price: number;
  kind: ChartDrawingKind;
  label: string;
  createdAt: string;
}

export type ChartDrawingsMap = Record<string, ChartHorizontalLine[]>;

const drawingListeners = new Set<() => void>();

function notifyDrawingListeners() {
  for (const listener of drawingListeners) {
    listener();
  }
}

export function classifyDrawingKindByPrice(
  price: number,
  currentPrice?: number
): ChartDrawingKind {
  if (typeof currentPrice === "number" && Number.isFinite(currentPrice) && currentPrice > 0) {
    return price <= currentPrice ? "support" : "resistance";
  }
  return "note";
}

export function defaultDrawingLabel(kind: ChartDrawingKind): string {
  if (kind === "support") return "Support";
  if (kind === "resistance") return "Resistance";
  return "Level";
}

export function sanitizeChartDrawingsMap(raw: unknown): ChartDrawingsMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};

  const clean: ChartDrawingsMap = {};
  let tickerCount = 0;
  for (const [rawTicker, rawLines] of Object.entries(raw as Record<string, unknown>)) {
    if (tickerCount >= MAX_DRAWING_TICKERS) break;
    const ticker = normalizeIdxTicker(rawTicker);
    if (!ticker || !Array.isArray(rawLines)) continue;

    const items: ChartHorizontalLine[] = [];
    const seenPrices = new Set<number>();

    for (const item of rawLines) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const rawPrice = Number(r.price);
      if (!Number.isFinite(rawPrice) || rawPrice < IDX_REGULAR_MIN_PRICE || rawPrice > 10_000_000) continue;

      const price = snapToIdxTick(rawPrice, "nearest");
      if (seenPrices.has(price)) continue;
      seenPrices.add(price);

      const kind: ChartDrawingKind =
        r.kind === "support" || r.kind === "resistance" ? r.kind : "note";
      const label =
        typeof r.label === "string" && r.label.trim()
          ? r.label.trim().slice(0, 24)
          : defaultDrawingLabel(kind);

      items.push({
        id:
          typeof r.id === "string" && r.id.trim()
            ? r.id.trim().slice(0, 64)
            : `sr-${ticker}-${price}`,
        price,
        kind,
        label,
        createdAt: typeof r.createdAt === "string" ? r.createdAt : "",
      });

      if (items.length >= MAX_DRAWINGS_PER_TICKER) break;
    }

    if (items.length > 0) {
      items.sort((a, b) => b.price - a.price);
      clean[ticker] = items;
      tickerCount += 1;
    }
  }

  return clean;
}

export function parseChartDrawingsJson(raw: string | null | undefined): ChartDrawingsMap {
  if (!raw) return {};
  try {
    return sanitizeChartDrawingsMap(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

export function addHorizontalDrawingToMap(
  map: ChartDrawingsMap,
  rawTicker: string,
  params: {
    price: number;
    currentPrice?: number;
    kind?: ChartDrawingKind;
    label?: string;
    timestamp?: string;
  }
): { map: ChartDrawingsMap; added: ChartHorizontalLine | null } {
  const ticker = normalizeIdxTicker(rawTicker);
  if (!ticker || !Number.isFinite(params.price) || params.price < IDX_REGULAR_MIN_PRICE) {
    return { map, added: null };
  }

  const snappedPrice = snapToIdxTick(params.price, "nearest");
  const existing = map[ticker] ?? [];
  if (existing.some((line) => line.price === snappedPrice)) {
    return { map, added: null };
  }

  const kind = params.kind ?? classifyDrawingKindByPrice(snappedPrice, params.currentPrice);
  const label = params.label?.trim().slice(0, 24) || defaultDrawingLabel(kind);

  const line: ChartHorizontalLine = {
    id: `${ticker}-${snappedPrice}-${Math.random().toString(36).slice(2, 6)}`,
    price: snappedPrice,
    kind,
    label,
    createdAt: params.timestamp || new Date().toISOString(),
  };

  const nextLines = [...existing, line]
    .slice(-MAX_DRAWINGS_PER_TICKER)
    .sort((a, b) => b.price - a.price);

  return {
    map: {
      ...map,
      [ticker]: nextLines,
    },
    added: line,
  };
}

export function removeHorizontalDrawingFromMap(
  map: ChartDrawingsMap,
  rawTicker: string,
  lineId: string
): ChartDrawingsMap {
  const ticker = normalizeIdxTicker(rawTicker);
  if (!ticker || !map[ticker]) return map;

  const nextLines = map[ticker].filter((l) => l.id !== lineId);
  if (nextLines.length === 0) {
    const rest = { ...map };
    delete rest[ticker];
    return rest;
  }

  return {
    ...map,
    [ticker]: nextLines,
  };
}

export function clearTickerDrawingsInMap(
  map: ChartDrawingsMap,
  rawTicker: string
): ChartDrawingsMap {
  const ticker = normalizeIdxTicker(rawTicker);
  if (!ticker || !map[ticker]) return map;
  const rest = { ...map };
  delete rest[ticker];
  return rest;
}

// --- Client-Side Reactive Store Helpers ---

export function readChartDrawingsStorageSnapshot(): string {
  if (typeof window === "undefined") return "{}";
  try {
    return window.localStorage.getItem(CHART_DRAWINGS_STORAGE_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

export function getChartDrawingsServerSnapshot(): string {
  return "{}";
}

export function subscribeChartDrawingsStorage(listener: () => void): () => void {
  drawingListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === CHART_DRAWINGS_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    drawingListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

export function writeChartDrawingsStorage(map: ChartDrawingsMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CHART_DRAWINGS_STORAGE_KEY, JSON.stringify(map));
    notifyDrawingListeners();
  } catch {
    // Abaikan quota error
  }
}

export function addChartHorizontalLine(
  ticker: string,
  params: { price: number; currentPrice?: number; kind?: ChartDrawingKind; label?: string }
): ChartHorizontalLine | null {
  const current = parseChartDrawingsJson(readChartDrawingsStorageSnapshot());
  const { map, added } = addHorizontalDrawingToMap(current, ticker, params);
  if (added) {
    writeChartDrawingsStorage(map);
  }
  return added;
}

export function removeChartHorizontalLine(ticker: string, lineId: string): void {
  const current = parseChartDrawingsJson(readChartDrawingsStorageSnapshot());
  const next = removeHorizontalDrawingFromMap(current, ticker, lineId);
  writeChartDrawingsStorage(next);
}

export function clearChartHorizontalLines(ticker: string): void {
  const current = parseChartDrawingsJson(readChartDrawingsStorageSnapshot());
  const next = clearTickerDrawingsInMap(current, ticker);
  writeChartDrawingsStorage(next);
}

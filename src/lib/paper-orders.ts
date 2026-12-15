import { IDX_BUY_FEE_RATE } from "@/lib/paper-trading";
import { IDX_LOT_SIZE, IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "@/lib/trading-tools";
import { normalizeIdxTicker } from "@/lib/watchlist";

export const PAPER_PENDING_ORDERS_STORAGE_KEY = "stocksense:paper-pending-orders:v1";
export const MAX_PENDING_ORDERS = 15;
const PENDING_ORDERS_EVENT = "stocksense:paper-pending-orders-updated";

export type PendingOrderKind = "LIMIT_BUY" | "TAKE_PROFIT" | "STOP_LOSS";

export interface PaperPendingOrder {
  id: string;
  ticker: string;
  kind: PendingOrderKind;
  side: "BUY" | "SELL";
  triggerPrice: number;
  lots: number;
  createdAt: string;
}

export interface PendingOrderValidationOutcome {
  ok: boolean;
  order?: PaperPendingOrder;
  wasTickSnapped?: boolean;
  error?: string;
}

/**
 * Validates a simulated IDX Limit Buy, Take Profit, or Stop Loss order and snaps
 * the trigger price to the official IDX price fraction tick.
 */
export function validateAndBuildPendingOrder(params: {
  ticker: string;
  kind: PendingOrderKind;
  rawTriggerPrice: number;
  lots: number;
  currentPrice: number;
  availableCashRp: number;
  heldLots: number;
  existingCount: number;
  nowIso?: string;
}): PendingOrderValidationOutcome {
  const ticker = normalizeIdxTicker(params.ticker);
  if (!ticker) {
    return { ok: false, error: "Kode emiten tidak valid." };
  }
  if (params.existingCount >= MAX_PENDING_ORDERS) {
    return {
      ok: false,
      error: `Maksimal ${MAX_PENDING_ORDERS} order pending aktif secara bersamaan.`,
    };
  }
  if (!Number.isFinite(params.currentPrice) || params.currentPrice <= 0) {
    return { ok: false, error: "Harga pasar aktif belum tersedia." };
  }
  const lots = Math.floor(params.lots);
  if (!Number.isFinite(lots) || lots <= 0) {
    return { ok: false, error: "Jumlah lot minimal 1 lot." };
  }
  if (!Number.isFinite(params.rawTriggerPrice) || params.rawTriggerPrice < IDX_REGULAR_MIN_PRICE) {
    return {
      ok: false,
      error: `Harga pemicu minimal Rp ${IDX_REGULAR_MIN_PRICE} (batas papan reguler BEI).`,
    };
  }

  const triggerPrice = snapToIdxTick(params.rawTriggerPrice, "nearest");
  const wasTickSnapped = triggerPrice !== Math.round(params.rawTriggerPrice);
  const side: "BUY" | "SELL" = params.kind === "LIMIT_BUY" ? "BUY" : "SELL";

  if (params.kind === "LIMIT_BUY") {
    if (triggerPrice >= params.currentPrice) {
      return {
        ok: false,
        error:
          "Harga Limit Beli harus di bawah harga pasar saat ini (gunakan Beli instan untuk order market).",
      };
    }
    const estCost = Math.round(lots * IDX_LOT_SIZE * triggerPrice * (1 + IDX_BUY_FEE_RATE));
    if (estCost > params.availableCashRp) {
      return {
        ok: false,
        error: "Kas virtual tidak mencukupi untuk estimasi Limit Beli + fee 0,15%.",
      };
    }
  } else {
    if (params.heldLots <= 0) {
      return { ok: false, error: `Anda belum memiliki posisi ${ticker} untuk pasang TP/SL.` };
    }
    if (lots > params.heldLots) {
      return {
        ok: false,
        error: `Jumlah lot melebihi kepemilikan aktif (${params.heldLots} lot).`,
      };
    }
    if (params.kind === "TAKE_PROFIT" && triggerPrice <= params.currentPrice) {
      return {
        ok: false,
        error: "Harga Take Profit harus di atas harga pasar saat ini.",
      };
    }
    if (params.kind === "STOP_LOSS" && triggerPrice >= params.currentPrice) {
      return {
        ok: false,
        error: "Harga Stop Loss harus di bawah harga pasar saat ini.",
      };
    }
  }

  const createdAt = params.nowIso || new Date().toISOString();
  const order: PaperPendingOrder = {
    id: `${ticker}-${params.kind}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    ticker,
    kind: params.kind,
    side,
    triggerPrice,
    lots,
    createdAt,
  };

  return { ok: true, order, wasTickSnapped };
}

/**
 * Evaluates which pending orders have crossed their trigger price under current live prices.
 */
export function findTriggeredPendingOrders(
  orders: PaperPendingOrder[],
  livePriceByTicker: Record<string, number>
): PaperPendingOrder[] {
  const triggered: PaperPendingOrder[] = [];
  for (const order of orders) {
    const live = livePriceByTicker[order.ticker];
    if (!Number.isFinite(live) || live <= 0) continue;

    if (order.kind === "LIMIT_BUY" && live <= order.triggerPrice) {
      triggered.push(order);
    } else if (order.kind === "TAKE_PROFIT" && live >= order.triggerPrice) {
      triggered.push(order);
    } else if (order.kind === "STOP_LOSS" && live <= order.triggerPrice) {
      triggered.push(order);
    }
  }
  return triggered;
}

export function parsePendingOrdersJson(raw: string | null | undefined): PaperPendingOrder[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: PaperPendingOrder[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const ticker = normalizeIdxTicker(String(item.ticker || ""));
      const kind = item.kind as PendingOrderKind;
      const lots = Math.floor(Number(item.lots));
      const triggerPrice = Number(item.triggerPrice);
      if (
        !ticker ||
        (kind !== "LIMIT_BUY" && kind !== "TAKE_PROFIT" && kind !== "STOP_LOSS") ||
        !Number.isFinite(lots) ||
        lots <= 0 ||
        !Number.isFinite(triggerPrice) ||
        triggerPrice < IDX_REGULAR_MIN_PRICE
      ) {
        continue;
      }
      clean.push({
        id: typeof item.id === "string" && item.id ? item.id : `${ticker}-${kind}-${clean.length}`,
        ticker,
        kind,
        side: kind === "LIMIT_BUY" ? "BUY" : "SELL",
        triggerPrice: snapToIdxTick(triggerPrice, "nearest"),
        lots,
        createdAt: typeof item.createdAt === "string" ? item.createdAt : "",
      });
      if (clean.length >= MAX_PENDING_ORDERS) break;
    }
    return clean;
  } catch {
    return [];
  }
}

export function readPendingOrdersSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(PAPER_PENDING_ORDERS_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function getPendingOrdersServerSnapshot(): string {
  return "[]";
}

export function subscribePendingOrders(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === PAPER_PENDING_ORDERS_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(PENDING_ORDERS_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(PENDING_ORDERS_EVENT, callback);
  };
}

export function savePendingOrders(orders: PaperPendingOrder[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PAPER_PENDING_ORDERS_STORAGE_KEY,
      JSON.stringify(orders.slice(0, MAX_PENDING_ORDERS))
    );
    window.dispatchEvent(new Event(PENDING_ORDERS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

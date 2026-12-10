/**
 * Client-side Trade Journal & Strategy Tagging store (useSyncExternalStore).
 * Melapis di atas paper_trades berdasarkan tradeId sehingga 100% kompatibel dengan sinkronisasi Neon.
 */

import type { PaperTradeRecord } from "@/lib/paper-trading";

export const TRADE_JOURNAL_STORAGE_KEY = "stocksense:trade-journal:v1";
export const MAX_JOURNAL_ENTRIES = 150;
export const MAX_JOURNAL_NOTE_LENGTH = 180;

export type TradeStrategyTag = "VALUE" | "BREAKOUT" | "DIVIDEND" | "SWING" | "MACRO";

export const TRADE_STRATEGY_OPTIONS: readonly {
  id: TradeStrategyTag;
  label: string;
  badgeClass: string;
}[] = [
  {
    id: "VALUE",
    label: "Value",
    badgeClass: "bg-[#1E7B85]/20 border-[#2DD4BF]/40 text-[#2DD4BF]",
  },
  {
    id: "BREAKOUT",
    label: "Breakout",
    badgeClass: "bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]",
  },
  {
    id: "DIVIDEND",
    label: "Dividen",
    badgeClass: "bg-amber-500/15 border-amber-500/40 text-amber-300",
  },
  {
    id: "SWING",
    label: "Swing",
    badgeClass: "bg-sky-500/15 border-sky-500/40 text-sky-300",
  },
  {
    id: "MACRO",
    label: "Makro",
    badgeClass: "bg-rose-500/15 border-rose-500/40 text-rose-300",
  },
];

const STRATEGY_LABEL_MAP = new Map(TRADE_STRATEGY_OPTIONS.map((o) => [o.id, o.label]));

export interface TradeJournalEntry {
  tradeId: string;
  strategy: TradeStrategyTag;
  note: string;
  updatedAt: string;
}

export type TradeJournalMap = Record<string, TradeJournalEntry>;

export interface StrategyPerformanceRow {
  strategy: TradeStrategyTag;
  label: string;
  totalTrades: number;
  closedTrades: number;
  wins: number;
  winRatePct: number | null;
  totalRealizedPnlRp: number;
}

const journalListeners = new Set<() => void>();

function notifyJournalListeners() {
  for (const listener of journalListeners) {
    listener();
  }
}

function isValidStrategy(raw: unknown): raw is TradeStrategyTag {
  return (
    raw === "VALUE" ||
    raw === "BREAKOUT" ||
    raw === "DIVIDEND" ||
    raw === "SWING" ||
    raw === "MACRO"
  );
}

export function getStrategyLabel(strategy: TradeStrategyTag): string {
  return STRATEGY_LABEL_MAP.get(strategy) ?? strategy;
}

export function getStrategyBadgeClass(strategy: TradeStrategyTag): string {
  return (
    TRADE_STRATEGY_OPTIONS.find((o) => o.id === strategy)?.badgeClass ??
    "bg-white/[0.06] border-white/[0.1] text-slate-300"
  );
}

export function parseTradeJournalJson(raw: string | null | undefined): TradeJournalMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const clean: TradeJournalMap = {};
    let count = 0;
    for (const [key, item] of Object.entries(parsed as Record<string, unknown>)) {
      if (count >= MAX_JOURNAL_ENTRIES) break;
      const tradeId = key.trim().slice(0, 120);
      if (!tradeId || !item || typeof item !== "object") continue;

      const rec = item as Record<string, unknown>;
      if (!isValidStrategy(rec.strategy)) continue;

      const note =
        typeof rec.note === "string" ? rec.note.trim().slice(0, MAX_JOURNAL_NOTE_LENGTH) : "";
      clean[tradeId] = {
        tradeId,
        strategy: rec.strategy,
        note,
        updatedAt: typeof rec.updatedAt === "string" ? rec.updatedAt : "",
      };
      count += 1;
    }

    return clean;
  } catch {
    return {};
  }
}

export function upsertTradeJournalEntry(
  map: TradeJournalMap,
  params: { tradeId: string; strategy: TradeStrategyTag; note?: string; timestamp?: string }
): TradeJournalMap {
  const tradeId = params.tradeId.trim().slice(0, 120);
  if (!tradeId) return map;

  const entry: TradeJournalEntry = {
    tradeId,
    strategy: params.strategy,
    note: (params.note ?? "").trim().slice(0, MAX_JOURNAL_NOTE_LENGTH),
    updatedAt: params.timestamp || new Date().toISOString(),
  };

  const next: TradeJournalMap = {
    ...map,
    [tradeId]: entry,
  };

  const keys = Object.keys(next);
  if (keys.length > MAX_JOURNAL_ENTRIES) {
    keys
      .sort((a, b) => (next[b].updatedAt > next[a].updatedAt ? 1 : -1))
      .slice(MAX_JOURNAL_ENTRIES)
      .forEach((oldKey) => {
        delete next[oldKey];
      });
  }

  return next;
}

export function removeTradeJournalEntry(map: TradeJournalMap, tradeId: string): TradeJournalMap {
  if (!map[tradeId]) return map;
  const next = { ...map };
  delete next[tradeId];
  return next;
}

export function computeStrategyPerformanceBreakdown(
  history: readonly PaperTradeRecord[],
  journalMap: TradeJournalMap
): StrategyPerformanceRow[] {
  const grouped = new Map<
    TradeStrategyTag,
    { totalTrades: number; closedTrades: number; wins: number; totalRealizedPnlRp: number }
  >();

  for (const trade of history) {
    const entry = journalMap[trade.id];
    if (!entry) continue;

    const acc = grouped.get(entry.strategy) ?? {
      totalTrades: 0,
      closedTrades: 0,
      wins: 0,
      totalRealizedPnlRp: 0,
    };

    acc.totalTrades += 1;
    if (
      trade.side === "SELL" &&
      typeof trade.realizedPnlRp === "number" &&
      Number.isFinite(trade.realizedPnlRp)
    ) {
      acc.closedTrades += 1;
      acc.totalRealizedPnlRp += Math.round(trade.realizedPnlRp);
      if (trade.realizedPnlRp > 0) {
        acc.wins += 1;
      }
    }

    grouped.set(entry.strategy, acc);
  }

  return Array.from(grouped.entries())
    .map(([strategy, acc]) => ({
      strategy,
      label: getStrategyLabel(strategy),
      totalTrades: acc.totalTrades,
      closedTrades: acc.closedTrades,
      wins: acc.wins,
      winRatePct:
        acc.closedTrades > 0 ? Number(((acc.wins / acc.closedTrades) * 100).toFixed(1)) : null,
      totalRealizedPnlRp: acc.totalRealizedPnlRp,
    }))
    .sort((a, b) => b.totalTrades - a.totalTrades || b.totalRealizedPnlRp - a.totalRealizedPnlRp);
}

// --- Client-Side Reactive Store Helpers ---

export function readTradeJournalStorageSnapshot(): string {
  if (typeof window === "undefined") return "{}";
  try {
    return window.localStorage.getItem(TRADE_JOURNAL_STORAGE_KEY) ?? "{}";
  } catch {
    return "{}";
  }
}

export function getTradeJournalServerSnapshot(): string {
  return "{}";
}

export function subscribeTradeJournalStorage(listener: () => void): () => void {
  journalListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === TRADE_JOURNAL_STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    journalListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function writeTradeJournalStorage(map: TradeJournalMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRADE_JOURNAL_STORAGE_KEY, JSON.stringify(map));
    notifyJournalListeners();
  } catch {
    // Abaikan quota error
  }
}

export function saveTradeJournalEntry(params: {
  tradeId: string;
  strategy: TradeStrategyTag;
  note?: string;
}): void {
  const current = parseTradeJournalJson(readTradeJournalStorageSnapshot());
  const next = upsertTradeJournalEntry(current, params);
  writeTradeJournalStorage(next);
}

export function removeTradeJournalEntryStorage(tradeId: string): void {
  const current = parseTradeJournalJson(readTradeJournalStorageSnapshot());
  const next = removeTradeJournalEntry(current, tradeId);
  if (next !== current) {
    writeTradeJournalStorage(next);
  }
}

import type { ChartDrawingKind, ChartDrawingsMap, ChartHorizontalLine } from "@/lib/chart-drawings";
import type { MarketQuote } from "@/lib/market-data";
import type { NewsVideoItem } from "@/lib/news-video";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import { createDefaultPaperPortfolio, type PaperPortfolioState, type PaperTradeOutcome } from "@/lib/paper-trading";
import type {
  AlertRuleCondition,
  BuildPriceAlertOutcome,
  PriceAlertRule,
} from "@/lib/price-alerts";
import type { CanvasBoard, CanvasTheme, CanvasWorkspaceState } from "@/lib/research-canvas";
import type { TradeJournalMap, TradeStrategyTag } from "@/lib/trade-journal";
import type { WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export type CloudSyncStatus = "guest" | "loading" | "synced" | "saving" | "error";

export interface AuthUserProfile {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

export interface GuestDataPresence {
  hasAny: boolean;
  watchlistCount: number;
  bookmarksCount: number;
  hasPaperActivity: boolean;
  pendingOrdersCount: number;
  hasCanvasWorkspace: boolean;
  chartDrawingsCount: number;
  tradeJournalCount: number;
  priceAlertsCount: number;
}

export interface CanvasConflictInfo {
  serverWorkspace: CanvasWorkspaceState;
  serverUpdatedAt: string;
}

export interface CloudDataSlice {
  ownerId: string | null;
  watchlist: string[];
  notes: Record<string, WatchlistEntryMeta>;
  paper: PaperPortfolioState;
  pendingOrders: PaperPendingOrder[];
  bookmarks: LiveMarketNewsItem[];
  canvas: CanvasWorkspaceState | null;
  canvasUpdatedAt: string | null;
  canvasConflict: CanvasConflictInfo | null;
  chartDrawings: ChartDrawingsMap;
  tradeJournal: TradeJournalMap;
  priceAlerts: PriceAlertRule[];
  status: CloudSyncStatus;
  error: string | null;
}

export interface UserCloudDataContextValue {
  user: AuthUserProfile | null;
  isAuthenticated: boolean;
  isSessionPending: boolean;
  syncStatus: CloudSyncStatus;
  syncError: string | null;
  isSyncingGuest: boolean;
  guestDataPresence: GuestDataPresence;
  showGuestSyncBanner: boolean;
  // Watchlist
  customWatchlist: string[];
  watchlistNotes: Record<string, WatchlistEntryMeta>;
  addToWatchlist: (ticker: string) => void;
  toggleWatchlist: (ticker: string) => void;
  saveWatchlistMeta: (ticker: string, meta: WatchlistEntryMeta | null) => void;
  // Paper trading
  paperPortfolio: PaperPortfolioState;
  isPaperBusy: boolean;
  executePaperOrder: (params: {
    side: "BUY" | "SELL";
    ticker: string;
    lots: number;
    price: number;
  }) => Promise<PaperTradeOutcome>;
  resetPaperPortfolio: () => Promise<{ ok: boolean; error?: string }>;
  // Paper pending orders
  paperPendingOrders: PaperPendingOrder[];
  savePaperPendingOrders: (orders: PaperPendingOrder[]) => void;
  // Custom price/volume alert rules
  priceAlerts: PriceAlertRule[];
  addPriceAlertRule: (params: {
    ticker: string;
    condition: AlertRuleCondition;
    rawThreshold: number;
    note?: string;
  }) => BuildPriceAlertOutcome;
  togglePriceAlertRule: (ruleId: string) => void;
  removePriceAlertRule: (ruleId: string) => void;
  // News bookmarks
  bookmarkedItems: LiveMarketNewsItem[];
  toggleBookmark: (story: LiveMarketNewsItem) => void;
  // Chart S/R Drawings
  chartDrawings: ChartDrawingsMap;
  addChartDrawing: (
    ticker: string,
    params: { price: number; currentPrice?: number; kind?: ChartDrawingKind; label?: string }
  ) => ChartHorizontalLine | null;
  removeChartDrawing: (ticker: string, lineId: string) => void;
  clearChartDrawings: (ticker: string) => void;
  // Trade Journal
  tradeJournal: TradeJournalMap;
  saveTradeJournal: (params: {
    tradeId: string;
    strategy: TradeStrategyTag;
    note?: string;
  }) => void;
  deleteTradeJournal: (tradeId: string) => void;
  // Research Canvas
  canvasWorkspace: CanvasWorkspaceState | null;
  canvasConflict: CanvasConflictInfo | null;
  canvasTheme: CanvasTheme;
  saveCanvasWorkspace: (next: CanvasWorkspaceState, opts?: { immediate?: boolean }) => void;
  resolveCanvasConflictWithCloud: () => void;
  forceSaveCanvasConflictLocal: (localWorkspace?: CanvasWorkspaceState) => void;
  importBoardIntoCanvasWorkspace: (board: CanvasBoard) => {
    imported: boolean;
    boardTitle: string;
    isFull?: boolean;
  };
  pinNewsToCanvas: (story: LiveMarketNewsItem) => { boardTitle: string; alreadyPinned: boolean };
  pinStockToCanvas: (stock: {
    ticker: string;
    name?: string;
    sector?: string;
  }) => { boardTitle: string; alreadyPinned: boolean };
  pinVideoToCanvas: (video: NewsVideoItem) => { boardTitle: string; alreadyPinned: boolean };
  buildThesisBoardFromNews: (
    story: LiveMarketNewsItem,
    quotes?: Record<string, MarketQuote>,
    macroTickers?: readonly MarketTickerItem[]
  ) => { created: boolean; boardTitle: string; isFull?: boolean };
  buildThesisBoardFromStock: (
    stock: { ticker: string; name: string; sector: string },
    liveNewsItems?: readonly LiveMarketNewsItem[],
    macroTickers?: readonly MarketTickerItem[]
  ) => { created: boolean; boardTitle: string; isFull?: boolean };
  // Sync & Auth actions
  syncGuestDataToCloud: () => Promise<{ ok: boolean; message: string }>;
  dismissGuestSyncBanner: () => void;
  refreshCloudData: () => Promise<void>;
  signOutAccount: () => Promise<void>;
}

const DISMISSED_SYNC_STORAGE_KEY = "stocksense:guest-sync-dismissed-uids";
const dismissListeners = new Set<() => void>();

export function subscribeDismissedSync(listener: () => void): () => void {
  dismissListeners.add(listener);
  return () => {
    dismissListeners.delete(listener);
  };
}

export function readDismissedSyncSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.sessionStorage.getItem(DISMISSED_SYNC_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

export function getDismissedSyncServerSnapshot(): string {
  return "[]";
}

export function markUserSyncDismissed(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    const raw = window.sessionStorage.getItem(DISMISSED_SYNC_STORAGE_KEY) || "[]";
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
    if (!list.includes(userId)) {
      list.push(userId);
      window.sessionStorage.setItem(DISMISSED_SYNC_STORAGE_KEY, JSON.stringify(list));
    }
  } catch {
    // Abaikan error sessionStorage di private mode
  }
  for (const listener of dismissListeners) listener();
}

export function createEmptyCloudSlice(): CloudDataSlice {
  return {
    ownerId: null,
    watchlist: [],
    notes: {},
    paper: createDefaultPaperPortfolio(),
    pendingOrders: [],
    bookmarks: [],
    canvas: null,
    canvasUpdatedAt: null,
    canvasConflict: null,
    chartDrawings: {},
    tradeJournal: {},
    priceAlerts: [],
    status: "guest",
    error: null,
  };
}

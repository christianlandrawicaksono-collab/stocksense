"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { authClient, useSession } from "@/lib/auth-client";
import {
  addChartHorizontalLine,
  addHorizontalDrawingToMap,
  clearChartHorizontalLines,
  clearTickerDrawingsInMap,
  getChartDrawingsServerSnapshot,
  parseChartDrawingsJson,
  readChartDrawingsStorageSnapshot,
  removeChartHorizontalLine,
  removeHorizontalDrawingFromMap,
  subscribeChartDrawingsStorage,
  type ChartDrawingKind,
  type ChartDrawingsMap,
  type ChartHorizontalLine,
} from "@/lib/chart-drawings";
import {
  getNewsBookmarksServerSnapshot,
  parseNewsBookmarksJson,
  readNewsBookmarksStorageSnapshot,
  subscribeNewsBookmarksStorage,
  toggleNewsBookmark,
  writeNewsBookmarksStorage,
} from "@/lib/news-bookmarks";
import {
  getPendingOrdersServerSnapshot,
  parsePendingOrdersJson,
  readPendingOrdersSnapshot,
  savePendingOrders,
  subscribePendingOrders,
  type PaperPendingOrder,
} from "@/lib/paper-orders";
import {
  getPriceAlertsServerSnapshot,
  parsePriceAlertsJson,
  readPriceAlertsSnapshot,
  savePriceAlertsStorage,
  subscribePriceAlerts,
  validateAndBuildPriceAlert,
  type AlertRuleCondition,
  type BuildPriceAlertOutcome,
  type PriceAlertRule,
} from "@/lib/price-alerts";
import {
  DEFAULT_PAPER_CASH_RP,
  createDefaultPaperPortfolio,
  executePaperBuy,
  executePaperSell,
  getPaperPortfolioServerSnapshot,
  parsePaperPortfolioJson,
  readPaperPortfolioStorageSnapshot,
  subscribePaperPortfolioStorage,
  writePaperPortfolioStorage,
  type PaperPortfolioState,
  type PaperTradeOutcome,
} from "@/lib/paper-trading";
import {
  addNewsNodeToBoard,
  addStockNodeToBoard,
  addVideoNodeToBoard,
  createStarterInvestigationBoard,
  createThesisBoardFromStock,
  createThesisBoardFromStory,
  generateCanvasId,
  getCanvasServerSnapshot,
  MAX_CANVAS_BOARDS,
  parseCanvasWorkspaceJson,
  pinNewsToActiveCanvasBoard,
  pinStockToActiveCanvasBoard,
  readCanvasStorageSnapshot,
  sanitizeCanvasBoard,
  subscribeCanvasStorage,
  writeCanvasWorkspaceStorage,
  type CanvasBoard,
  type CanvasTheme,
  type CanvasWorkspaceState,
} from "@/lib/research-canvas";
import {
  getTradeJournalServerSnapshot,
  parseTradeJournalJson,
  readTradeJournalStorageSnapshot,
  removeTradeJournalEntry,
  removeTradeJournalEntryStorage,
  saveTradeJournalEntry,
  subscribeTradeJournalStorage,
  upsertTradeJournalEntry,
  type TradeJournalMap,
  type TradeStrategyTag,
} from "@/lib/trade-journal";
import type { MarketQuote } from "@/lib/market-data";
import type { NewsVideoItem } from "@/lib/news-video";
import {
  addTickerToWatchlist,
  getWatchlistNotesServerSnapshot,
  getWatchlistServerSnapshot,
  parseWatchlistJson,
  parseWatchlistNotesJson,
  readWatchlistNotesStorageSnapshot,
  readWatchlistStorageSnapshot,
  saveWatchlistEntryMetaStorage,
  subscribeWatchlistNotesStorage,
  subscribeWatchlistStorage,
  toggleTickerInWatchlist,
  writeCustomWatchlistStorage,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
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

interface CloudDataSlice {
  ownerId: string | null;
  watchlist: string[];
  notes: Record<string, WatchlistEntryMeta>;
  paper: PaperPortfolioState;
  pendingOrders: PaperPendingOrder[];
  bookmarks: LiveMarketNewsItem[];
  canvas: CanvasWorkspaceState | null;
  chartDrawings: ChartDrawingsMap;
  tradeJournal: TradeJournalMap;
  priceAlerts: PriceAlertRule[];
  status: CloudSyncStatus;
  error: string | null;
}

interface UserCloudDataContextValue {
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
  canvasTheme: CanvasTheme;
  saveCanvasWorkspace: (next: CanvasWorkspaceState, opts?: { immediate?: boolean }) => void;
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

const UserCloudDataContext = createContext<UserCloudDataContextValue | null>(null);

const DISMISSED_SYNC_STORAGE_KEY = "stocksense:guest-sync-dismissed-uids";
const dismissListeners = new Set<() => void>();

function subscribeDismissedSync(listener: () => void): () => void {
  dismissListeners.add(listener);
  return () => {
    dismissListeners.delete(listener);
  };
}

function readDismissedSyncSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.sessionStorage.getItem(DISMISSED_SYNC_STORAGE_KEY) || "[]";
  } catch {
    return "[]";
  }
}

function getDismissedSyncServerSnapshot(): string {
  return "[]";
}

function markUserSyncDismissed(userId: string): void {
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

function createEmptyCloudSlice(): CloudDataSlice {
  return {
    ownerId: null,
    watchlist: [],
    notes: {},
    paper: createDefaultPaperPortfolio(),
    pendingOrders: [],
    bookmarks: [],
    canvas: null,
    chartDrawings: {},
    tradeJournal: {},
    priceAlerts: [],
    status: "guest",
    error: null,
  };
}

export function UserDataProvider({ children }: { children: React.ReactNode }) {
  const { data: sessionData, isPending: isSessionPending } = useSession();

  const user: AuthUserProfile | null = useMemo(() => {
    if (!sessionData?.user?.id) return null;
    return {
      id: sessionData.user.id,
      name: sessionData.user.name || "Pengguna",
      email: sessionData.user.email || "",
      image: sessionData.user.image ?? null,
    };
  }, [sessionData]);

  const userId = user?.id ?? null;
  const isAuthenticated = Boolean(userId);

  // --- Guest localStorage reactive stores (SSR-safe) ---
  const guestWatchlistJson = useSyncExternalStore(
    subscribeWatchlistStorage,
    readWatchlistStorageSnapshot,
    getWatchlistServerSnapshot
  );
  const guestWatchlistNotesJson = useSyncExternalStore(
    subscribeWatchlistNotesStorage,
    readWatchlistNotesStorageSnapshot,
    getWatchlistNotesServerSnapshot
  );
  const guestPaperJson = useSyncExternalStore(
    subscribePaperPortfolioStorage,
    readPaperPortfolioStorageSnapshot,
    getPaperPortfolioServerSnapshot
  );
  const guestBookmarksJson = useSyncExternalStore(
    subscribeNewsBookmarksStorage,
    readNewsBookmarksStorageSnapshot,
    getNewsBookmarksServerSnapshot
  );
  const guestPendingOrdersJson = useSyncExternalStore(
    subscribePendingOrders,
    readPendingOrdersSnapshot,
    getPendingOrdersServerSnapshot
  );
  const guestCanvasJson = useSyncExternalStore(
    subscribeCanvasStorage,
    readCanvasStorageSnapshot,
    getCanvasServerSnapshot
  );
  const guestChartDrawingsJson = useSyncExternalStore(
    subscribeChartDrawingsStorage,
    readChartDrawingsStorageSnapshot,
    getChartDrawingsServerSnapshot
  );
  const guestTradeJournalJson = useSyncExternalStore(
    subscribeTradeJournalStorage,
    readTradeJournalStorageSnapshot,
    getTradeJournalServerSnapshot
  );
  const guestPriceAlertsJson = useSyncExternalStore(
    subscribePriceAlerts,
    readPriceAlertsSnapshot,
    getPriceAlertsServerSnapshot
  );
  const dismissedSyncJson = useSyncExternalStore(
    subscribeDismissedSync,
    readDismissedSyncSnapshot,
    getDismissedSyncServerSnapshot
  );

  const guestWatchlist = useMemo(
    () => parseWatchlistJson(guestWatchlistJson),
    [guestWatchlistJson]
  );
  const guestWatchlistNotes = useMemo(
    () => parseWatchlistNotesJson(guestWatchlistNotesJson),
    [guestWatchlistNotesJson]
  );
  const guestPaper = useMemo(
    () => parsePaperPortfolioJson(guestPaperJson),
    [guestPaperJson]
  );
  const guestBookmarks = useMemo(
    () => parseNewsBookmarksJson(guestBookmarksJson),
    [guestBookmarksJson]
  );
  const guestPendingOrders = useMemo(
    () => parsePendingOrdersJson(guestPendingOrdersJson),
    [guestPendingOrdersJson]
  );
  const guestCanvas = useMemo(
    () => parseCanvasWorkspaceJson(guestCanvasJson),
    [guestCanvasJson]
  );
  const guestChartDrawings = useMemo(
    () => parseChartDrawingsJson(guestChartDrawingsJson),
    [guestChartDrawingsJson]
  );
  const guestTradeJournal = useMemo(
    () => parseTradeJournalJson(guestTradeJournalJson),
    [guestTradeJournalJson]
  );
  const guestPriceAlerts = useMemo(
    () => parsePriceAlertsJson(guestPriceAlertsJson),
    [guestPriceAlertsJson]
  );
  const dismissedUserIds = useMemo(() => {
    try {
      const parsed = JSON.parse(dismissedSyncJson);
      return new Set<string>(
        Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []
      );
    } catch {
      return new Set<string>();
    }
  }, [dismissedSyncJson]);

  // --- Authenticated Cloud state (in-memory only: zero leakage into localStorage on sign-out!) ---
  const [cloud, setCloud] = useState<CloudDataSlice>(() => createEmptyCloudSlice());
  const [isPaperBusy, setIsPaperBusy] = useState<boolean>(false);
  const [isSyncingGuest, setIsSyncingGuest] = useState<boolean>(false);

  const fetchAbortRef = useRef<AbortController | null>(null);
  const canvasSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCanvasSaveRef = useRef<{ userId: string; workspace: CanvasWorkspaceState } | null>(
    null
  );

  const guestDataPresence: GuestDataPresence = useMemo(() => {
    const hasPaperActivity =
      guestPaper.history.length > 0 ||
      Object.keys(guestPaper.positions).length > 0 ||
      guestPaper.cashRp !== DEFAULT_PAPER_CASH_RP;
    const watchlistCount = guestWatchlist.length;
    const bookmarksCount = guestBookmarks.length;
    const pendingOrdersCount = guestPendingOrders.length;
    const hasCanvasWorkspace = Boolean(guestCanvas);
    const chartDrawingsCount = Object.values(guestChartDrawings).reduce(
      (sum, list) => sum + list.length,
      0
    );
    const tradeJournalCount = Object.keys(guestTradeJournal).length;
    const priceAlertsCount = guestPriceAlerts.length;
    return {
      hasAny:
        watchlistCount > 0 ||
        Object.keys(guestWatchlistNotes).length > 0 ||
        bookmarksCount > 0 ||
        hasPaperActivity ||
        pendingOrdersCount > 0 ||
        hasCanvasWorkspace ||
        chartDrawingsCount > 0 ||
        tradeJournalCount > 0 ||
        priceAlertsCount > 0,
      watchlistCount,
      bookmarksCount,
      hasPaperActivity,
      pendingOrdersCount,
      hasCanvasWorkspace,
      chartDrawingsCount,
      tradeJournalCount,
      priceAlertsCount,
    };
  }, [
    guestWatchlist,
    guestWatchlistNotes,
    guestBookmarks,
    guestPaper,
    guestPendingOrders,
    guestCanvas,
    guestChartDrawings,
    guestTradeJournal,
    guestPriceAlerts,
  ]);

  const fetchCloudForUser = useCallback(async (targetUserId: string) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const [wlRes, paperRes, bmRes, poRes, canvasRes, drawingsRes, journalRes, alertsRes] =
        await Promise.all([
          fetch("/api/user/watchlist", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/paper-trading", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/bookmarks", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/paper-orders", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/canvas", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/chart-drawings", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/trade-journal", { signal: controller.signal, cache: "no-store" }),
          fetch("/api/user/alerts", { signal: controller.signal, cache: "no-store" }),
        ]);

      if (controller.signal.aborted) return;

      if (
        !wlRes.ok ||
        !paperRes.ok ||
        !bmRes.ok ||
        !poRes.ok ||
        !canvasRes.ok ||
        !drawingsRes.ok ||
        !journalRes.ok
      ) {
        throw new Error("Sebagian data cloud gagal dimuat.");
      }

      const [wlData, paperData, bmData, poData, canvasData, drawingsData, journalData, alertsData] =
        await Promise.all([
          wlRes.json() as Promise<{ tickers: string[]; notes: Record<string, WatchlistEntryMeta> }>,
          paperRes.json() as Promise<{ state: PaperPortfolioState }>,
          bmRes.json() as Promise<{ items: LiveMarketNewsItem[] }>,
          poRes.json() as Promise<{ orders: PaperPendingOrder[] }>,
          canvasRes.json() as Promise<{ workspace: CanvasWorkspaceState | null }>,
          drawingsRes.json() as Promise<{ drawings: ChartDrawingsMap }>,
          journalRes.json() as Promise<{ entries: TradeJournalMap }>,
          alertsRes.ok
            ? (alertsRes.json() as Promise<{ rules: PriceAlertRule[] }>)
            : Promise.resolve({ rules: [] as PriceAlertRule[] }),
        ]);

      if (controller.signal.aborted) return;

      setCloud({
        ownerId: targetUserId,
        watchlist: Array.isArray(wlData.tickers) ? wlData.tickers : [],
        notes: wlData.notes ?? {},
        paper: paperData.state ?? createDefaultPaperPortfolio(),
        pendingOrders: Array.isArray(poData.orders) ? poData.orders : [],
        bookmarks: Array.isArray(bmData.items) ? bmData.items : [],
        canvas: canvasData.workspace ?? null,
        chartDrawings: drawingsData.drawings ?? {},
        tradeJournal: journalData.entries ?? {},
        priceAlerts: Array.isArray(alertsData.rules) ? alertsData.rules : [],
        status: "synced",
        error: null,
      });
    } catch (err: unknown) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : "Gagal terhubung ke database cloud.";
      setCloud((prev) => ({
        ...(prev.ownerId === targetUserId ? prev : createEmptyCloudSlice()),
        ownerId: targetUserId,
        status: "error",
        error: msg,
      }));
    }
  }, []);

  const refreshCloudData = useCallback(async () => {
    if (!userId) return;
    setCloud((prev) => ({ ...prev, ownerId: userId, status: "loading", error: null }));
    await fetchCloudForUser(userId);
  }, [userId, fetchCloudForUser]);

  useEffect(() => {
    if (isSessionPending || !userId) {
      fetchAbortRef.current?.abort();
      return;
    }

    void fetchCloudForUser(userId);

    return () => {
      fetchAbortRef.current?.abort();
    };
  }, [userId, isSessionPending, fetchCloudForUser]);

  // Derivasi aman untuk mencegah kebocoran data lintas-user & menghindari setState sinkron di effect
  const activeCloud = useMemo<CloudDataSlice>(() => {
    if (!userId) return createEmptyCloudSlice();
    if (cloud.ownerId !== userId) {
      return { ...createEmptyCloudSlice(), ownerId: userId, status: "loading" };
    }
    return cloud;
  }, [userId, cloud]);

  const syncStatus: CloudSyncStatus = isAuthenticated ? activeCloud.status : "guest";
  const syncError: string | null = isAuthenticated ? activeCloud.error : null;

  // --- Active state (Cloud when signed in, localStorage when Guest) ---
  const customWatchlist = isAuthenticated ? activeCloud.watchlist : guestWatchlist;
  const watchlistNotes = isAuthenticated ? activeCloud.notes : guestWatchlistNotes;
  const paperPortfolio = isAuthenticated ? activeCloud.paper : guestPaper;
  const paperPendingOrders = isAuthenticated ? activeCloud.pendingOrders : guestPendingOrders;
  const bookmarkedItems = isAuthenticated ? activeCloud.bookmarks : guestBookmarks;
  const canvasWorkspace = isAuthenticated ? activeCloud.canvas : guestCanvas;
  const chartDrawings = isAuthenticated ? activeCloud.chartDrawings : guestChartDrawings;
  const tradeJournal = isAuthenticated ? activeCloud.tradeJournal : guestTradeJournal;
  const priceAlerts = isAuthenticated ? activeCloud.priceAlerts : guestPriceAlerts;
  const canvasTheme: CanvasTheme = useMemo(() => {
    if (!canvasWorkspace || canvasWorkspace.boards.length === 0) return "warm";
    const active =
      canvasWorkspace.boards.find((b) => b.id === canvasWorkspace.activeBoardId) ??
      canvasWorkspace.boards[0];
    return active.theme === "obsidian" ? "obsidian" : "warm";
  }, [canvasWorkspace]);

  // --- Watchlist Mutations ---
  const persistCloudWatchlist = useCallback(
    async (
      targetUserId: string,
      nextTickers: string[],
      nextNotes: Record<string, WatchlistEntryMeta>,
      prevTickers: string[],
      prevNotes: Record<string, WatchlistEntryMeta>
    ) => {
      setCloud((prev) => ({
        ...prev,
        ownerId: targetUserId,
        watchlist: nextTickers,
        notes: nextNotes,
        status: "saving",
        error: null,
      }));
      try {
        const res = await fetch("/api/user/watchlist", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ tickers: nextTickers, notes: nextNotes }),
        });
        const data = (await res.json()) as {
          tickers?: string[];
          notes?: Record<string, WatchlistEntryMeta>;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyimpan Watchlist ke cloud.");
        }
        setCloud((prev) => ({
          ...prev,
          ownerId: targetUserId,
          watchlist: Array.isArray(data.tickers) ? data.tickers : nextTickers,
          notes: data.notes ?? nextNotes,
          status: "synced",
          error: null,
        }));
      } catch (err: unknown) {
        setCloud((prev) => ({
          ...prev,
          ownerId: targetUserId,
          watchlist: prevTickers,
          notes: prevNotes,
          status: "error",
          error: err instanceof Error ? err.message : "Gagal menyimpan Watchlist.",
        }));
      }
    },
    []
  );

  const addToWatchlist = useCallback(
    (ticker: string) => {
      if (!userId) {
        const updated = addTickerToWatchlist(guestWatchlist, ticker);
        if (updated !== guestWatchlist) writeCustomWatchlistStorage(updated);
        return;
      }
      const prevTickers = activeCloud.watchlist;
      const updated = addTickerToWatchlist(prevTickers, ticker);
      if (updated === prevTickers) return;
      void persistCloudWatchlist(
        userId,
        updated,
        activeCloud.notes,
        prevTickers,
        activeCloud.notes
      );
    },
    [userId, guestWatchlist, activeCloud.watchlist, activeCloud.notes, persistCloudWatchlist]
  );

  const toggleWatchlist = useCallback(
    (ticker: string) => {
      if (!userId) {
        const updated = toggleTickerInWatchlist(guestWatchlist, ticker);
        if (updated !== guestWatchlist) writeCustomWatchlistStorage(updated);
        return;
      }
      const prevTickers = activeCloud.watchlist;
      const updated = toggleTickerInWatchlist(prevTickers, ticker);
      if (updated === prevTickers) return;
      const nextNotes = { ...activeCloud.notes };
      if (!updated.includes(ticker)) {
        delete nextNotes[ticker];
      }
      void persistCloudWatchlist(userId, updated, nextNotes, prevTickers, activeCloud.notes);
    },
    [userId, guestWatchlist, activeCloud.watchlist, activeCloud.notes, persistCloudWatchlist]
  );

  const saveWatchlistMeta = useCallback(
    (ticker: string, meta: WatchlistEntryMeta | null) => {
      if (!userId) {
        saveWatchlistEntryMetaStorage(ticker, meta);
        if (meta && (meta.targetBuyPrice || meta.note) && !guestWatchlist.includes(ticker)) {
          const updated = addTickerToWatchlist(guestWatchlist, ticker);
          if (updated !== guestWatchlist) writeCustomWatchlistStorage(updated);
        }
        return;
      }

      const prevTickers = activeCloud.watchlist;
      const prevNotes = activeCloud.notes;
      const nextNotes = { ...prevNotes };
      if (meta && (meta.targetBuyPrice || meta.note)) {
        nextNotes[ticker] = {
          ...(meta.targetBuyPrice ? { targetBuyPrice: Math.round(meta.targetBuyPrice) } : {}),
          ...(meta.note ? { note: meta.note.trim().slice(0, 120) } : {}),
        };
      } else {
        delete nextNotes[ticker];
      }

      let nextTickers = prevTickers;
      if (nextNotes[ticker] && !prevTickers.includes(ticker)) {
        nextTickers = addTickerToWatchlist(prevTickers, ticker);
      }

      void persistCloudWatchlist(userId, nextTickers, nextNotes, prevTickers, prevNotes);
    },
    [userId, guestWatchlist, activeCloud.watchlist, activeCloud.notes, persistCloudWatchlist]
  );

  // --- Paper Trading Mutations ---
  const executePaperOrder = useCallback(
    async (params: {
      side: "BUY" | "SELL";
      ticker: string;
      lots: number;
      price: number;
    }): Promise<PaperTradeOutcome> => {
      if (!userId) {
        const res =
          params.side === "BUY"
            ? executePaperBuy(guestPaper, params)
            : executePaperSell(guestPaper, params);
        if (res.ok) writePaperPortfolioStorage(res.state);
        return res;
      }

      const preview =
        params.side === "BUY"
          ? executePaperBuy(activeCloud.paper, params)
          : executePaperSell(activeCloud.paper, params);
      if (!preview.ok) return preview;

      setIsPaperBusy(true);
      setCloud((prev) => ({ ...prev, ownerId: userId, status: "saving", error: null }));
      try {
        const res = await fetch("/api/user/paper-trading", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(params),
        });
        const data = (await res.json()) as PaperTradeOutcome;
        if (!res.ok || !data.ok) {
          setCloud((prev) => ({ ...prev, ownerId: userId, status: "synced" }));
          return {
            ok: false,
            state: data.state ?? activeCloud.paper,
            error: data.error || "Order ditolak oleh server.",
          };
        }
        setCloud((prev) => ({
          ...prev,
          ownerId: userId,
          paper: data.state,
          status: "synced",
          error: null,
        }));
        return data;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Koneksi server terputus.";
        setCloud((prev) => ({ ...prev, ownerId: userId, status: "error", error: msg }));
        return { ok: false, state: activeCloud.paper, error: msg };
      } finally {
        setIsPaperBusy(false);
      }
    },
    [userId, guestPaper, activeCloud.paper]
  );

  const resetPaperPortfolio = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (!userId) {
      writePaperPortfolioStorage(createDefaultPaperPortfolio());
      return { ok: true };
    }

    setIsPaperBusy(true);
    setCloud((prev) => ({ ...prev, ownerId: userId, status: "saving", error: null }));
    try {
      const res = await fetch("/api/user/paper-trading", { method: "DELETE" });
      const data = (await res.json()) as {
        ok?: boolean;
        state?: PaperPortfolioState;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "Gagal mereset portofolio cloud.");
      }
      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        paper: data.state ?? createDefaultPaperPortfolio(),
        tradeJournal: {},
        status: "synced",
        error: null,
      }));
      return { ok: true };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mereset portofolio.";
      setCloud((prev) => ({ ...prev, ownerId: userId, status: "error", error: msg }));
      return { ok: false, error: msg };
    } finally {
      setIsPaperBusy(false);
    }
  }, [userId]);

  // --- Paper Pending Orders Mutations ---
  const savePaperPendingOrders = useCallback(
    (nextOrders: PaperPendingOrder[]) => {
      if (!userId) {
        savePendingOrders(nextOrders);
        return;
      }

      const prevOrders = activeCloud.pendingOrders;
      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        pendingOrders: nextOrders,
        status: "saving",
        error: null,
      }));

      void (async () => {
        try {
          const res = await fetch("/api/user/paper-orders", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ orders: nextOrders }),
          });
          const data = (await res.json()) as {
            orders?: PaperPendingOrder[];
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || "Gagal menyimpan order pending ke cloud.");
          }
          setCloud((prev) => ({
            ...prev,
            ownerId: userId,
            pendingOrders: Array.isArray(data.orders) ? data.orders : nextOrders,
            status: "synced",
            error: null,
          }));
        } catch (err: unknown) {
          setCloud((prev) => ({
            ...prev,
            ownerId: userId,
            pendingOrders: prevOrders,
            status: "error",
            error: err instanceof Error ? err.message : "Gagal menyimpan order pending.",
          }));
        }
      })();
    },
    [userId, activeCloud.pendingOrders]
  );

  // --- Custom Price/Volume Alert Rules Mutations ---
  const persistCloudPriceAlerts = useCallback(
    async (
      targetUserId: string,
      nextRules: PriceAlertRule[],
      prevRules: PriceAlertRule[]
    ) => {
      setCloud((prev) => ({
        ...prev,
        ownerId: targetUserId,
        priceAlerts: nextRules,
        status: "saving",
        error: null,
      }));
      try {
        const res = await fetch("/api/user/alerts", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rules: nextRules }),
        });
        const data = (await res.json()) as {
          rules?: PriceAlertRule[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyimpan aturan alert ke cloud.");
        }
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                priceAlerts: Array.isArray(data.rules) ? data.rules : nextRules,
                status: "synced",
                error: null,
              }
            : prev
        );
      } catch (err: unknown) {
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                priceAlerts: prevRules,
                status: "error",
                error: err instanceof Error ? err.message : "Gagal menyimpan aturan alert.",
              }
            : prev
        );
      }
    },
    []
  );

  const addPriceAlertRule = useCallback(
    (params: {
      ticker: string;
      condition: AlertRuleCondition;
      rawThreshold: number;
      note?: string;
    }): BuildPriceAlertOutcome => {
      const baseRules = userId ? activeCloud.priceAlerts : guestPriceAlerts;
      const outcome = validateAndBuildPriceAlert({
        ...params,
        existingRules: baseRules,
      });
      if (!outcome.ok || !outcome.rule) {
        return outcome;
      }

      const nextRules = [outcome.rule, ...baseRules];
      if (!userId) {
        savePriceAlertsStorage(nextRules);
        return outcome;
      }

      void persistCloudPriceAlerts(userId, nextRules, baseRules);
      return outcome;
    },
    [userId, activeCloud.priceAlerts, guestPriceAlerts, persistCloudPriceAlerts]
  );

  const togglePriceAlertRule = useCallback(
    (ruleId: string) => {
      const baseRules = userId ? activeCloud.priceAlerts : guestPriceAlerts;
      const nextRules = baseRules.map((r) =>
        r.id === ruleId ? { ...r, enabled: !r.enabled } : r
      );
      if (!userId) {
        savePriceAlertsStorage(nextRules);
        return;
      }
      void persistCloudPriceAlerts(userId, nextRules, baseRules);
    },
    [userId, activeCloud.priceAlerts, guestPriceAlerts, persistCloudPriceAlerts]
  );

  const removePriceAlertRule = useCallback(
    (ruleId: string) => {
      const baseRules = userId ? activeCloud.priceAlerts : guestPriceAlerts;
      const nextRules = baseRules.filter((r) => r.id !== ruleId);
      if (nextRules.length === baseRules.length) return;
      if (!userId) {
        savePriceAlertsStorage(nextRules);
        return;
      }
      void persistCloudPriceAlerts(userId, nextRules, baseRules);
    },
    [userId, activeCloud.priceAlerts, guestPriceAlerts, persistCloudPriceAlerts]
  );

  // --- Chart S/R Drawings Mutations ---
  const persistCloudChartDrawings = useCallback(
    async (
      targetUserId: string,
      nextDrawings: ChartDrawingsMap,
      prevDrawings: ChartDrawingsMap
    ) => {
      setCloud((prev) => ({
        ...prev,
        ownerId: targetUserId,
        chartDrawings: nextDrawings,
        status: "saving",
        error: null,
      }));
      try {
        const res = await fetch("/api/user/chart-drawings", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ drawings: nextDrawings }),
        });
        const data = (await res.json()) as {
          drawings?: ChartDrawingsMap;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyimpan garis S/R chart ke cloud.");
        }
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                chartDrawings: data.drawings ?? nextDrawings,
                status: "synced",
                error: null,
              }
            : prev
        );
      } catch (err: unknown) {
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                chartDrawings: prevDrawings,
                status: "error",
                error: err instanceof Error ? err.message : "Gagal menyimpan garis S/R chart.",
              }
            : prev
        );
      }
    },
    []
  );

  const addChartDrawing = useCallback(
    (
      ticker: string,
      params: { price: number; currentPrice?: number; kind?: ChartDrawingKind; label?: string }
    ): ChartHorizontalLine | null => {
      if (!userId) {
        return addChartHorizontalLine(ticker, params);
      }
      const prevMap = activeCloud.chartDrawings;
      const { map: nextMap, added } = addHorizontalDrawingToMap(prevMap, ticker, params);
      if (!added) return null;
      void persistCloudChartDrawings(userId, nextMap, prevMap);
      return added;
    },
    [userId, activeCloud.chartDrawings, persistCloudChartDrawings]
  );

  const removeChartDrawing = useCallback(
    (ticker: string, lineId: string) => {
      if (!userId) {
        removeChartHorizontalLine(ticker, lineId);
        return;
      }
      const prevMap = activeCloud.chartDrawings;
      const nextMap = removeHorizontalDrawingFromMap(prevMap, ticker, lineId);
      if (nextMap === prevMap) return;
      void persistCloudChartDrawings(userId, nextMap, prevMap);
    },
    [userId, activeCloud.chartDrawings, persistCloudChartDrawings]
  );

  const clearChartDrawings = useCallback(
    (ticker: string) => {
      if (!userId) {
        clearChartHorizontalLines(ticker);
        return;
      }
      const prevMap = activeCloud.chartDrawings;
      const nextMap = clearTickerDrawingsInMap(prevMap, ticker);
      if (nextMap === prevMap) return;
      void persistCloudChartDrawings(userId, nextMap, prevMap);
    },
    [userId, activeCloud.chartDrawings, persistCloudChartDrawings]
  );

  // --- Trade Journal Mutations ---
  const saveTradeJournal = useCallback(
    (params: { tradeId: string; strategy: TradeStrategyTag; note?: string }) => {
      if (!userId) {
        saveTradeJournalEntry(params);
        return;
      }
      const prevJournal = activeCloud.tradeJournal;
      const nextJournal = upsertTradeJournalEntry(prevJournal, params);
      const entry = nextJournal[params.tradeId.trim().slice(0, 120)];
      if (!entry) return;

      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        tradeJournal: nextJournal,
        status: "saving",
        error: null,
      }));

      void (async () => {
        try {
          const res = await fetch("/api/user/trade-journal", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ entry }),
          });
          const data = (await res.json()) as {
            entries?: TradeJournalMap;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || "Gagal menyimpan jurnal trading ke cloud.");
          }
          setCloud((prev) =>
            prev.ownerId === userId
              ? {
                  ...prev,
                  tradeJournal: data.entries ?? nextJournal,
                  status: "synced",
                  error: null,
                }
              : prev
          );
        } catch (err: unknown) {
          setCloud((prev) =>
            prev.ownerId === userId
              ? {
                  ...prev,
                  tradeJournal: prevJournal,
                  status: "error",
                  error: err instanceof Error ? err.message : "Gagal menyimpan jurnal trading.",
                }
              : prev
          );
        }
      })();
    },
    [userId, activeCloud.tradeJournal]
  );

  const deleteTradeJournal = useCallback(
    (tradeId: string) => {
      if (!userId) {
        removeTradeJournalEntryStorage(tradeId);
        return;
      }
      const prevJournal = activeCloud.tradeJournal;
      const nextJournal = removeTradeJournalEntry(prevJournal, tradeId);
      if (nextJournal === prevJournal) return;

      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        tradeJournal: nextJournal,
        status: "saving",
        error: null,
      }));

      void (async () => {
        try {
          const res = await fetch(
            `/api/user/trade-journal?tradeId=${encodeURIComponent(tradeId)}`,
            { method: "DELETE" }
          );
          const data = (await res.json()) as {
            entries?: TradeJournalMap;
            error?: string;
          };
          if (!res.ok) {
            throw new Error(data.error || "Gagal menghapus catatan jurnal dari cloud.");
          }
          setCloud((prev) =>
            prev.ownerId === userId
              ? {
                  ...prev,
                  tradeJournal: data.entries ?? nextJournal,
                  status: "synced",
                  error: null,
                }
              : prev
          );
        } catch (err: unknown) {
          setCloud((prev) =>
            prev.ownerId === userId
              ? {
                  ...prev,
                  tradeJournal: prevJournal,
                  status: "error",
                  error: err instanceof Error ? err.message : "Gagal menghapus catatan jurnal.",
                }
              : prev
          );
        }
      })();
    },
    [userId, activeCloud.tradeJournal]
  );

  // --- Research Canvas Mutations (Debounced Cloud PUT for 60 FPS editing) ---
  const flushCloudCanvasSave = useCallback(async (targetUserId: string, next: CanvasWorkspaceState) => {
    setCloud((prev) =>
      prev.ownerId === targetUserId ? { ...prev, status: "saving", error: null } : prev
    );
    try {
      const res = await fetch("/api/user/canvas", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workspace: next }),
      });
      const data = (await res.json()) as { workspace?: CanvasWorkspaceState; error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Gagal menyimpan papan Research Canvas ke cloud.");
      }
      setCloud((prev) =>
        prev.ownerId === targetUserId
          ? {
              ...prev,
              status: "synced",
              error: null,
            }
          : prev
      );
    } catch (err: unknown) {
      setCloud((prev) =>
        prev.ownerId === targetUserId
          ? {
              ...prev,
              status: "error",
              error: err instanceof Error ? err.message : "Gagal menyimpan papan Research Canvas.",
            }
          : prev
      );
    }
  }, []);

  useEffect(() => {
    return () => {
      if (canvasSaveTimerRef.current) {
        clearTimeout(canvasSaveTimerRef.current);
        canvasSaveTimerRef.current = null;
      }
    };
  }, []);

  const saveCanvasWorkspace = useCallback(
    (next: CanvasWorkspaceState, opts?: { immediate?: boolean }) => {
      if (!userId) {
        writeCanvasWorkspaceStorage(next);
        return;
      }

      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        canvas: next,
      }));

      pendingCanvasSaveRef.current = { userId, workspace: next };
      if (canvasSaveTimerRef.current) {
        clearTimeout(canvasSaveTimerRef.current);
        canvasSaveTimerRef.current = null;
      }

      if (opts?.immediate) {
        pendingCanvasSaveRef.current = null;
        void flushCloudCanvasSave(userId, next);
        return;
      }

      canvasSaveTimerRef.current = setTimeout(() => {
        canvasSaveTimerRef.current = null;
        const pending = pendingCanvasSaveRef.current;
        if (!pending) return;
        pendingCanvasSaveRef.current = null;
        void flushCloudCanvasSave(pending.userId, pending.workspace);
      }, 750);
    },
    [userId, flushCloudCanvasSave]
  );

  const pinNewsToCanvas = useCallback(
    (story: LiveMarketNewsItem): { boardTitle: string; alreadyPinned: boolean } => {
      if (!userId) {
        return pinNewsToActiveCanvasBoard(story);
      }
      const baseWs: CanvasWorkspaceState = activeCloud.canvas ?? (() => {
        const starter = createStarterInvestigationBoard();
        return { version: 1, activeBoardId: starter.id, boards: [starter] };
      })();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const alreadyPinned = active.nodes.some(
        (n) => n.type === "news" && n.articleId === story.id
      );
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addNewsNodeToBoard(active, story);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [userId, activeCloud.canvas, saveCanvasWorkspace]
  );

  const pinStockToCanvas = useCallback(
    (stock: { ticker: string; name?: string; sector?: string }): {
      boardTitle: string;
      alreadyPinned: boolean;
    } => {
      if (!userId) {
        return pinStockToActiveCanvasBoard(stock);
      }
      const baseWs: CanvasWorkspaceState = activeCloud.canvas ?? (() => {
        const starter = createStarterInvestigationBoard();
        return { version: 1, activeBoardId: starter.id, boards: [starter] };
      })();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const upper = stock.ticker.trim().toUpperCase();
      const alreadyPinned = active.nodes.some((n) => n.type === "stock" && n.ticker === upper);
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addStockNodeToBoard(active, stock);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [userId, activeCloud.canvas, saveCanvasWorkspace]
  );

  const resolveActiveWorkspaceForMutation = useCallback((): CanvasWorkspaceState => {
    const existing = userId
      ? activeCloud.canvas
      : parseCanvasWorkspaceJson(readCanvasStorageSnapshot());
    if (existing && existing.boards.length > 0) return existing;
    const starter = createStarterInvestigationBoard();
    return { version: 1, activeBoardId: starter.id, boards: [starter] };
  }, [userId, activeCloud.canvas]);

  const pinVideoToCanvas = useCallback(
    (video: NewsVideoItem): { boardTitle: string; alreadyPinned: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const alreadyPinned = active.nodes.some(
        (n) => n.type === "video" && n.videoId === video.id
      );
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addVideoNodeToBoard(active, video);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const buildThesisBoardFromNews = useCallback(
    (
      story: LiveMarketNewsItem,
      quotes: Record<string, MarketQuote> = {},
      macroTickers: readonly MarketTickerItem[] = []
    ): { created: boolean; boardTitle: string; isFull?: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { created: false, boardTitle: "", isFull: true };
      }
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const newBoard = createThesisBoardFromStory(story, quotes, macroTickers, active.theme);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: newBoard.id,
        boards: [...baseWs.boards, newBoard],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { created: true, boardTitle: newBoard.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const buildThesisBoardFromStock = useCallback(
    (
      stock: { ticker: string; name: string; sector: string },
      liveNewsItems: readonly LiveMarketNewsItem[] = [],
      macroTickers: readonly MarketTickerItem[] = []
    ): { created: boolean; boardTitle: string; isFull?: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { created: false, boardTitle: "", isFull: true };
      }
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const newBoard = createThesisBoardFromStock(stock, liveNewsItems, macroTickers, active.theme);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: newBoard.id,
        boards: [...baseWs.boards, newBoard],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { created: true, boardTitle: newBoard.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const importBoardIntoCanvasWorkspace = useCallback(
    (board: CanvasBoard): { imported: boolean; boardTitle: string; isFull?: boolean } => {
      const sanitized = sanitizeCanvasBoard(board);
      if (!sanitized) {
        return { imported: false, boardTitle: "" };
      }
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { imported: false, boardTitle: "", isFull: true };
      }
      const cloned: CanvasBoard = {
        ...sanitized,
        id: generateCanvasId("board"),
        title: sanitized.title.slice(0, 72),
        updatedAt: new Date().toISOString(),
      };
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: cloned.id,
        boards: [...baseWs.boards, cloned],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { imported: true, boardTitle: cloned.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  // --- News Bookmark Mutations ---
  const toggleBookmark = useCallback(
    (story: LiveMarketNewsItem) => {
      if (!userId) {
        const updated = toggleNewsBookmark(guestBookmarks, story);
        writeNewsBookmarksStorage(updated);
        return;
      }

      const prevBookmarks = activeCloud.bookmarks;
      const optimistic = toggleNewsBookmark(prevBookmarks, story);
      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        bookmarks: optimistic,
        status: "saving",
        error: null,
      }));

      void (async () => {
        try {
          const res = await fetch("/api/user/bookmarks", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ item: story }),
          });
          const data = (await res.json()) as { items?: LiveMarketNewsItem[]; error?: string };
          if (!res.ok) {
            throw new Error(data.error || "Gagal memperbarui bookmark cloud.");
          }
          setCloud((prev) => ({
            ...prev,
            ownerId: userId,
            bookmarks: Array.isArray(data.items) ? data.items : optimistic,
            status: "synced",
            error: null,
          }));
        } catch (err: unknown) {
          setCloud((prev) => ({
            ...prev,
            ownerId: userId,
            bookmarks: prevBookmarks,
            status: "error",
            error: err instanceof Error ? err.message : "Gagal menyimpan bookmark.",
          }));
        }
      })();
    },
    [userId, guestBookmarks, activeCloud.bookmarks]
  );

  // --- One-time Guest -> Cloud Sync ---
  const dismissGuestSyncBanner = useCallback(() => {
    if (!userId) return;
    markUserSyncDismissed(userId);
  }, [userId]);

  const syncGuestDataToCloud = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (!userId) {
      return { ok: false, message: "Silakan masuk terlebih dahulu." };
    }

    setIsSyncingGuest(true);
    setCloud((prev) => ({ ...prev, ownerId: userId, status: "saving", error: null }));

    try {
      const res = await fetch("/api/user/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlist: guestWatchlist,
          watchlistNotes: guestWatchlistNotes,
          paperPortfolio: guestDataPresence.hasPaperActivity ? guestPaper : undefined,
          pendingOrders: guestPendingOrders,
          bookmarks: guestBookmarks,
          canvasWorkspace: guestCanvas ?? undefined,
          chartDrawings: guestChartDrawings,
          tradeJournal: guestTradeJournal,
          priceAlerts: guestPriceAlerts,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        watchlist?: { tickers: string[]; notes: Record<string, WatchlistEntryMeta> };
        paperPortfolio?: PaperPortfolioState;
        pendingOrders?: PaperPendingOrder[];
        bookmarks?: LiveMarketNewsItem[];
        canvasWorkspace?: CanvasWorkspaceState | null;
        chartDrawings?: ChartDrawingsMap;
        tradeJournal?: TradeJournalMap;
        priceAlerts?: PriceAlertRule[];
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyinkronkan data lokal.");
      }

      setCloud((prev) => ({
        ownerId: userId,
        watchlist: data.watchlist?.tickers ?? prev.watchlist,
        notes: data.watchlist?.notes ?? prev.notes,
        paper: data.paperPortfolio ?? prev.paper,
        pendingOrders: Array.isArray(data.pendingOrders)
          ? data.pendingOrders
          : prev.pendingOrders,
        bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : prev.bookmarks,
        canvas: data.canvasWorkspace !== undefined ? data.canvasWorkspace : prev.canvas,
        chartDrawings: data.chartDrawings ?? prev.chartDrawings,
        tradeJournal: data.tradeJournal ?? prev.tradeJournal,
        priceAlerts: Array.isArray(data.priceAlerts) ? data.priceAlerts : prev.priceAlerts,
        status: "synced",
        error: null,
      }));

      markUserSyncDismissed(userId);
      return {
        ok: true,
        message: "Data lokal berhasil disinkronkan ke akun Neon PostgreSQL Anda.",
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal sinkronisasi data lokal.";
      setCloud((prev) => ({ ...prev, ownerId: userId, status: "error", error: msg }));
      return { ok: false, message: msg };
    } finally {
      setIsSyncingGuest(false);
    }
  }, [
    userId,
    guestWatchlist,
    guestWatchlistNotes,
    guestDataPresence.hasPaperActivity,
    guestPaper,
    guestPendingOrders,
    guestBookmarks,
    guestCanvas,
    guestChartDrawings,
    guestTradeJournal,
    guestPriceAlerts,
  ]);

  const signOutAccount = useCallback(async () => {
    if (canvasSaveTimerRef.current) {
      clearTimeout(canvasSaveTimerRef.current);
      canvasSaveTimerRef.current = null;
    }
    pendingCanvasSaveRef.current = null;
    try {
      await authClient.signOut();
    } finally {
      fetchAbortRef.current?.abort();
      setCloud(createEmptyCloudSlice());
    }
  }, []);

  const showGuestSyncBanner = Boolean(
    isAuthenticated &&
      userId &&
      guestDataPresence.hasAny &&
      !dismissedUserIds.has(userId) &&
      syncStatus !== "loading"
  );

  const value = useMemo<UserCloudDataContextValue>(
    () => ({
      user,
      isAuthenticated,
      isSessionPending,
      syncStatus,
      syncError,
      isSyncingGuest,
      guestDataPresence,
      showGuestSyncBanner,
      customWatchlist,
      watchlistNotes,
      addToWatchlist,
      toggleWatchlist,
      saveWatchlistMeta,
      paperPortfolio,
      isPaperBusy,
      executePaperOrder,
      resetPaperPortfolio,
      paperPendingOrders,
      savePaperPendingOrders,
      priceAlerts,
      addPriceAlertRule,
      togglePriceAlertRule,
      removePriceAlertRule,
      bookmarkedItems,
      toggleBookmark,
      chartDrawings,
      addChartDrawing,
      removeChartDrawing,
      clearChartDrawings,
      tradeJournal,
      saveTradeJournal,
      deleteTradeJournal,
      canvasWorkspace,
      canvasTheme,
      saveCanvasWorkspace,
      importBoardIntoCanvasWorkspace,
      pinNewsToCanvas,
      pinStockToCanvas,
      pinVideoToCanvas,
      buildThesisBoardFromNews,
      buildThesisBoardFromStock,
      syncGuestDataToCloud,
      dismissGuestSyncBanner,
      refreshCloudData,
      signOutAccount,
    }),
    [
      user,
      isAuthenticated,
      isSessionPending,
      syncStatus,
      syncError,
      isSyncingGuest,
      guestDataPresence,
      showGuestSyncBanner,
      customWatchlist,
      watchlistNotes,
      addToWatchlist,
      toggleWatchlist,
      saveWatchlistMeta,
      paperPortfolio,
      isPaperBusy,
      executePaperOrder,
      resetPaperPortfolio,
      paperPendingOrders,
      savePaperPendingOrders,
      priceAlerts,
      addPriceAlertRule,
      togglePriceAlertRule,
      removePriceAlertRule,
      bookmarkedItems,
      toggleBookmark,
      chartDrawings,
      addChartDrawing,
      removeChartDrawing,
      clearChartDrawings,
      tradeJournal,
      saveTradeJournal,
      deleteTradeJournal,
      canvasWorkspace,
      canvasTheme,
      saveCanvasWorkspace,
      importBoardIntoCanvasWorkspace,
      pinNewsToCanvas,
      pinStockToCanvas,
      pinVideoToCanvas,
      buildThesisBoardFromNews,
      buildThesisBoardFromStock,
      syncGuestDataToCloud,
      dismissGuestSyncBanner,
      refreshCloudData,
      signOutAccount,
    ]
  );

  return (
    <UserCloudDataContext.Provider value={value}>{children}</UserCloudDataContext.Provider>
  );
}

export function useUserCloudData(): UserCloudDataContextValue {
  const ctx = useContext(UserCloudDataContext);
  if (!ctx) {
    throw new Error("useUserCloudData harus dipakai di dalam <UserDataProvider>.");
  }
  return ctx;
}

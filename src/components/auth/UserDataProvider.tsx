"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { authClient, useSession } from "@/lib/auth-client";
import type { ChartDrawingsMap } from "@/lib/chart-drawings";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import { createDefaultPaperPortfolio, type PaperPortfolioState } from "@/lib/paper-trading";
import type { PriceAlertRule } from "@/lib/price-alerts";
import type { CanvasTheme, CanvasWorkspaceState } from "@/lib/research-canvas";
import type { TradeJournalMap } from "@/lib/trade-journal";
import type { WatchlistEntryMeta } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";
import { useCanvasCloudActions } from "./useCanvasCloudActions";
import { useGuestStorageSlices } from "./useGuestStorageSlices";
import { usePortfolioAndAlertsActions } from "./usePortfolioAndAlertsActions";
import {
  createEmptyCloudSlice,
  markUserSyncDismissed,
  type AuthUserProfile,
  type CanvasConflictInfo,
  type CloudDataSlice,
  type CloudSyncStatus,
  type GuestDataPresence,
  type UserCloudDataContextValue,
} from "./userDataTypes";

export type {
  AuthUserProfile,
  CanvasConflictInfo,
  CloudSyncStatus,
  GuestDataPresence,
};

const UserCloudDataContext = createContext<UserCloudDataContextValue | null>(null);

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

  const {
    guestWatchlist,
    guestWatchlistNotes,
    guestPaper,
    guestBookmarks,
    guestPendingOrders,
    guestCanvas,
    guestChartDrawings,
    guestTradeJournal,
    guestPriceAlerts,
    dismissedUserIds,
    guestDataPresence,
  } = useGuestStorageSlices();

  // --- Authenticated Cloud state (in-memory only: zero leakage into localStorage on sign-out!) ---
  const [cloud, setCloud] = useState<CloudDataSlice>(() => createEmptyCloudSlice());
  const [isPaperBusy, setIsPaperBusy] = useState<boolean>(false);
  const [isSyncingGuest, setIsSyncingGuest] = useState<boolean>(false);
  const fetchAbortRef = useRef<AbortController | null>(null);

  // Derivasi aman untuk mencegah kebocoran data lintas-user & menghindari setState sinkron di effect
  const activeCloud = useMemo<CloudDataSlice>(() => {
    if (!userId) return createEmptyCloudSlice();
    if (cloud.ownerId !== userId) {
      return { ...createEmptyCloudSlice(), ownerId: userId, status: "loading" };
    }
    return cloud;
  }, [userId, cloud]);

  const canvasActions = useCanvasCloudActions({
    userId,
    activeCloud,
    setCloud,
  });
  const { syncLoadedCanvasMeta, clearCanvasTimersAndRefs } = canvasActions;

  const portfolioActions = usePortfolioAndAlertsActions({
    userId,
    activeCloud,
    guestWatchlist,
    guestPaper,
    guestBookmarks,
    guestPriceAlerts,
    setCloud,
    setIsPaperBusy,
  });

  const fetchCloudForUser = useCallback(
    async (targetUserId: string) => {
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

        const [
          wlData,
          paperData,
          bmData,
          poData,
          canvasData,
          drawingsData,
          journalData,
          alertsData,
        ] = await Promise.all([
          wlRes.json() as Promise<{ tickers: string[]; notes: Record<string, WatchlistEntryMeta> }>,
          paperRes.json() as Promise<{ state: PaperPortfolioState }>,
          bmRes.json() as Promise<{ items: LiveMarketNewsItem[] }>,
          poRes.json() as Promise<{ orders: PaperPendingOrder[] }>,
          canvasRes.json() as Promise<{
            workspace: CanvasWorkspaceState | null;
            updatedAt?: string | null;
          }>,
          drawingsRes.json() as Promise<{ drawings: ChartDrawingsMap }>,
          journalRes.json() as Promise<{ entries: TradeJournalMap }>,
          alertsRes.ok
            ? (alertsRes.json() as Promise<{ rules: PriceAlertRule[] }>)
            : Promise.resolve({ rules: [] as PriceAlertRule[] }),
        ]);

        if (controller.signal.aborted) return;

        syncLoadedCanvasMeta(canvasData.updatedAt ?? null);
        setCloud({
          ownerId: targetUserId,
          watchlist: Array.isArray(wlData.tickers) ? wlData.tickers : [],
          notes: wlData.notes ?? {},
          paper: paperData.state ?? createDefaultPaperPortfolio(),
          pendingOrders: Array.isArray(poData.orders) ? poData.orders : [],
          bookmarks: Array.isArray(bmData.items) ? bmData.items : [],
          canvas: canvasData.workspace ?? null,
          canvasUpdatedAt: canvasData.updatedAt ?? null,
          canvasConflict: null,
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
    },
    [syncLoadedCanvasMeta]
  );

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

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        return fetchCloudForUser(userId);
      }
    });

    return () => {
      cancelled = true;
      fetchAbortRef.current?.abort();
    };
  }, [userId, isSessionPending, fetchCloudForUser]);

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

      clearCanvasTimersAndRefs(false);
      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        watchlist: data.watchlist?.tickers ?? prev.watchlist,
        notes: data.watchlist?.notes ?? prev.notes,
        paper: data.paperPortfolio ?? prev.paper,
        pendingOrders: Array.isArray(data.pendingOrders)
          ? data.pendingOrders
          : prev.pendingOrders,
        bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : prev.bookmarks,
        canvas: data.canvasWorkspace !== undefined ? data.canvasWorkspace : prev.canvas,
        canvasUpdatedAt: prev.canvasUpdatedAt,
        canvasConflict: null,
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
    clearCanvasTimersAndRefs,
  ]);

  const signOutAccount = useCallback(async () => {
    clearCanvasTimersAndRefs(true);
    try {
      await authClient.signOut();
    } finally {
      fetchAbortRef.current?.abort();
      clearCanvasTimersAndRefs(true);
      setCloud(createEmptyCloudSlice());
    }
  }, [clearCanvasTimersAndRefs]);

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
      addToWatchlist: portfolioActions.addToWatchlist,
      toggleWatchlist: portfolioActions.toggleWatchlist,
      saveWatchlistMeta: portfolioActions.saveWatchlistMeta,
      paperPortfolio,
      isPaperBusy,
      executePaperOrder: portfolioActions.executePaperOrder,
      resetPaperPortfolio: portfolioActions.resetPaperPortfolio,
      paperPendingOrders,
      savePaperPendingOrders: portfolioActions.savePaperPendingOrders,
      priceAlerts,
      addPriceAlertRule: portfolioActions.addPriceAlertRule,
      togglePriceAlertRule: portfolioActions.togglePriceAlertRule,
      removePriceAlertRule: portfolioActions.removePriceAlertRule,
      bookmarkedItems,
      toggleBookmark: portfolioActions.toggleBookmark,
      chartDrawings,
      addChartDrawing: portfolioActions.addChartDrawing,
      removeChartDrawing: portfolioActions.removeChartDrawing,
      clearChartDrawings: portfolioActions.clearChartDrawings,
      tradeJournal,
      saveTradeJournal: portfolioActions.saveTradeJournal,
      deleteTradeJournal: portfolioActions.deleteTradeJournal,
      canvasWorkspace,
      canvasConflict: isAuthenticated ? activeCloud.canvasConflict : null,
      canvasTheme,
      saveCanvasWorkspace: canvasActions.saveCanvasWorkspace,
      resolveCanvasConflictWithCloud: canvasActions.resolveCanvasConflictWithCloud,
      forceSaveCanvasConflictLocal: canvasActions.forceSaveCanvasConflictLocal,
      importBoardIntoCanvasWorkspace: canvasActions.importBoardIntoCanvasWorkspace,
      pinNewsToCanvas: canvasActions.pinNewsToCanvas,
      pinStockToCanvas: canvasActions.pinStockToCanvas,
      pinVideoToCanvas: canvasActions.pinVideoToCanvas,
      buildThesisBoardFromNews: canvasActions.buildThesisBoardFromNews,
      buildThesisBoardFromStock: canvasActions.buildThesisBoardFromStock,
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
      portfolioActions,
      paperPortfolio,
      isPaperBusy,
      paperPendingOrders,
      priceAlerts,
      bookmarkedItems,
      chartDrawings,
      tradeJournal,
      canvasWorkspace,
      activeCloud.canvasConflict,
      canvasTheme,
      canvasActions,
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

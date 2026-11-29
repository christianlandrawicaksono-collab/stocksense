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
  getNewsBookmarksServerSnapshot,
  parseNewsBookmarksJson,
  readNewsBookmarksStorageSnapshot,
  subscribeNewsBookmarksStorage,
  toggleNewsBookmark,
  writeNewsBookmarksStorage,
} from "@/lib/news-bookmarks";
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
import type { LiveMarketNewsItem } from "@/types/market";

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
}

interface CloudDataSlice {
  ownerId: string | null;
  watchlist: string[];
  notes: Record<string, WatchlistEntryMeta>;
  paper: PaperPortfolioState;
  bookmarks: LiveMarketNewsItem[];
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
  // News bookmarks
  bookmarkedItems: LiveMarketNewsItem[];
  toggleBookmark: (story: LiveMarketNewsItem) => void;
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
    bookmarks: [],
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

  const guestDataPresence: GuestDataPresence = useMemo(() => {
    const hasPaperActivity =
      guestPaper.history.length > 0 ||
      Object.keys(guestPaper.positions).length > 0 ||
      guestPaper.cashRp !== DEFAULT_PAPER_CASH_RP;
    const watchlistCount = guestWatchlist.length;
    const bookmarksCount = guestBookmarks.length;
    return {
      hasAny:
        watchlistCount > 0 ||
        Object.keys(guestWatchlistNotes).length > 0 ||
        bookmarksCount > 0 ||
        hasPaperActivity,
      watchlistCount,
      bookmarksCount,
      hasPaperActivity,
    };
  }, [guestWatchlist, guestWatchlistNotes, guestBookmarks, guestPaper]);

  const fetchCloudForUser = useCallback(async (targetUserId: string) => {
    fetchAbortRef.current?.abort();
    const controller = new AbortController();
    fetchAbortRef.current = controller;

    try {
      const [wlRes, paperRes, bmRes] = await Promise.all([
        fetch("/api/user/watchlist", { signal: controller.signal, cache: "no-store" }),
        fetch("/api/user/paper-trading", { signal: controller.signal, cache: "no-store" }),
        fetch("/api/user/bookmarks", { signal: controller.signal, cache: "no-store" }),
      ]);

      if (controller.signal.aborted) return;

      if (!wlRes.ok || !paperRes.ok || !bmRes.ok) {
        throw new Error("Sebagian data cloud gagal dimuat.");
      }

      const [wlData, paperData, bmData] = await Promise.all([
        wlRes.json() as Promise<{ tickers: string[]; notes: Record<string, WatchlistEntryMeta> }>,
        paperRes.json() as Promise<{ state: PaperPortfolioState }>,
        bmRes.json() as Promise<{ items: LiveMarketNewsItem[] }>,
      ]);

      if (controller.signal.aborted) return;

      setCloud({
        ownerId: targetUserId,
        watchlist: Array.isArray(wlData.tickers) ? wlData.tickers : [],
        notes: wlData.notes ?? {},
        paper: paperData.state ?? createDefaultPaperPortfolio(),
        bookmarks: Array.isArray(bmData.items) ? bmData.items : [],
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
  const bookmarkedItems = isAuthenticated ? activeCloud.bookmarks : guestBookmarks;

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
          bookmarks: guestBookmarks,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        watchlist?: { tickers: string[]; notes: Record<string, WatchlistEntryMeta> };
        paperPortfolio?: PaperPortfolioState;
        bookmarks?: LiveMarketNewsItem[];
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyinkronkan data lokal.");
      }

      setCloud((prev) => ({
        ownerId: userId,
        watchlist: data.watchlist?.tickers ?? prev.watchlist,
        notes: data.watchlist?.notes ?? prev.notes,
        paper: data.paperPortfolio ?? prev.paper,
        bookmarks: Array.isArray(data.bookmarks) ? data.bookmarks : prev.bookmarks,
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
    guestBookmarks,
  ]);

  const signOutAccount = useCallback(async () => {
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
      bookmarkedItems,
      toggleBookmark,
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
      bookmarkedItems,
      toggleBookmark,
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

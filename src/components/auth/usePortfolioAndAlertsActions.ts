"use client";

import { useCallback, type Dispatch, type SetStateAction } from "react";
import {
  addChartHorizontalLine,
  addHorizontalDrawingToMap,
  clearChartHorizontalLines,
  clearTickerDrawingsInMap,
  removeChartHorizontalLine,
  removeHorizontalDrawingFromMap,
  type ChartDrawingKind,
  type ChartDrawingsMap,
  type ChartHorizontalLine,
} from "@/lib/chart-drawings";
import { toggleNewsBookmark, writeNewsBookmarksStorage } from "@/lib/news-bookmarks";
import { savePendingOrders, type PaperPendingOrder } from "@/lib/paper-orders";
import {
  createDefaultPaperPortfolio,
  executePaperBuy,
  executePaperSell,
  writePaperPortfolioStorage,
  type PaperPortfolioState,
  type PaperTradeOutcome,
} from "@/lib/paper-trading";
import {
  savePriceAlertsStorage,
  validateAndBuildPriceAlert,
  type AlertRuleCondition,
  type BuildPriceAlertOutcome,
  type PriceAlertRule,
} from "@/lib/price-alerts";
import {
  removeTradeJournalEntry,
  removeTradeJournalEntryStorage,
  saveTradeJournalEntry,
  upsertTradeJournalEntry,
  type TradeJournalMap,
  type TradeStrategyTag,
} from "@/lib/trade-journal";
import {
  addTickerToWatchlist,
  saveWatchlistEntryMetaStorage,
  toggleTickerInWatchlist,
  writeCustomWatchlistStorage,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";
import type { CloudDataSlice } from "./userDataTypes";

interface UsePortfolioAndAlertsActionsArgs {
  userId: string | null;
  activeCloud: CloudDataSlice;
  guestWatchlist: string[];
  guestPaper: PaperPortfolioState;
  guestBookmarks: LiveMarketNewsItem[];
  guestPriceAlerts: PriceAlertRule[];
  setCloud: Dispatch<SetStateAction<CloudDataSlice>>;
  setIsPaperBusy: Dispatch<SetStateAction<boolean>>;
}

export function usePortfolioAndAlertsActions({
  userId,
  activeCloud,
  guestWatchlist,
  guestPaper,
  guestBookmarks,
  guestPriceAlerts,
  setCloud,
  setIsPaperBusy,
}: UsePortfolioAndAlertsActionsArgs) {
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
    [setCloud]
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
    [userId, guestPaper, activeCloud.paper, setCloud, setIsPaperBusy]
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
  }, [userId, setCloud, setIsPaperBusy]);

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
    [userId, activeCloud.pendingOrders, setCloud]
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
    [setCloud]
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
    [setCloud]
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
    [userId, activeCloud.tradeJournal, setCloud]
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
    [userId, activeCloud.tradeJournal, setCloud]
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
    [userId, guestBookmarks, activeCloud.bookmarks, setCloud]
  );

  return {
    addToWatchlist,
    toggleWatchlist,
    saveWatchlistMeta,
    executePaperOrder,
    resetPaperPortfolio,
    savePaperPendingOrders,
    addPriceAlertRule,
    togglePriceAlertRule,
    removePriceAlertRule,
    addChartDrawing,
    removeChartDrawing,
    clearChartDrawings,
    saveTradeJournal,
    deleteTradeJournal,
    toggleBookmark,
  };
}

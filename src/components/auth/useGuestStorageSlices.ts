"use client";

import { useMemo, useSyncExternalStore } from "react";
import {
  getChartDrawingsServerSnapshot,
  parseChartDrawingsJson,
  readChartDrawingsStorageSnapshot,
  subscribeChartDrawingsStorage,
} from "@/lib/chart-drawings";
import {
  getNewsBookmarksServerSnapshot,
  parseNewsBookmarksJson,
  readNewsBookmarksStorageSnapshot,
  subscribeNewsBookmarksStorage,
} from "@/lib/news-bookmarks";
import {
  getPendingOrdersServerSnapshot,
  parsePendingOrdersJson,
  readPendingOrdersSnapshot,
  subscribePendingOrders,
} from "@/lib/paper-orders";
import {
  DEFAULT_PAPER_CASH_RP,
  getPaperPortfolioServerSnapshot,
  parsePaperPortfolioJson,
  readPaperPortfolioStorageSnapshot,
  subscribePaperPortfolioStorage,
} from "@/lib/paper-trading";
import {
  getPriceAlertsServerSnapshot,
  parsePriceAlertsJson,
  readPriceAlertsSnapshot,
  subscribePriceAlerts,
} from "@/lib/price-alerts";
import {
  getCanvasServerSnapshot,
  parseCanvasWorkspaceJson,
  readCanvasStorageSnapshot,
  subscribeCanvasStorage,
} from "@/lib/research-canvas";
import {
  getTradeJournalServerSnapshot,
  parseTradeJournalJson,
  readTradeJournalStorageSnapshot,
  subscribeTradeJournalStorage,
} from "@/lib/trade-journal";
import {
  getWatchlistNotesServerSnapshot,
  getWatchlistServerSnapshot,
  parseWatchlistJson,
  parseWatchlistNotesJson,
  readWatchlistNotesStorageSnapshot,
  readWatchlistStorageSnapshot,
  subscribeWatchlistNotesStorage,
  subscribeWatchlistStorage,
} from "@/lib/watchlist";
import {
  getDismissedSyncServerSnapshot,
  readDismissedSyncSnapshot,
  subscribeDismissedSync,
  type GuestDataPresence,
} from "./userDataTypes";

export function useGuestStorageSlices() {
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

  return {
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
  };
}

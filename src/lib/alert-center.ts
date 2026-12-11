/**
 * Aggregator Pusat Sinyal & Alert Terpadu (Target Beli Watchlist + Order Pending + Berita Watchlist)
 * serta opt-in Browser Notifications yang aman dari error di browser/headless.
 */

import type { PaperPendingOrder } from "@/lib/paper-orders";
import type { TriggeredPriceAlert } from "@/lib/price-alerts";
import type { WatchlistTargetSummary } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";

export const BROWSER_ALERTS_PREF_KEY = "stocksense:browser-alerts-enabled:v1";

export interface AlertCenterSummary {
  buyHitCount: number;
  buyNearCount: number;
  pendingOrdersCount: number;
  triggeredPriceAlertsCount: number;
  watchlistNewsCount: number;
  totalBadgeCount: number;
  watchlistNewsItems: LiveMarketNewsItem[];
  triggeredPriceAlerts: TriggeredPriceAlert[];
}

export function buildAlertCenterSummary(params: {
  watchlistBuySummary?: WatchlistTargetSummary;
  pendingOrders?: readonly PaperPendingOrder[];
  liveNewsItems?: readonly LiveMarketNewsItem[];
  customWatchlist?: readonly string[];
  triggeredPriceAlerts?: readonly TriggeredPriceAlert[];
}): AlertCenterSummary {
  const buyHitCount = params.watchlistBuySummary?.hitItems.length ?? 0;
  const buyNearCount = params.watchlistBuySummary?.nearItems.length ?? 0;
  const pendingOrdersCount = params.pendingOrders?.length ?? 0;
  const triggeredPriceAlerts = [...(params.triggeredPriceAlerts ?? [])];
  const triggeredPriceAlertsCount = triggeredPriceAlerts.length;

  const watchSet = new Set(
    (params.customWatchlist ?? []).map((t) => t.trim().toUpperCase()).filter(Boolean)
  );
  const watchlistNewsItems = (params.liveNewsItems ?? [])
    .filter((item) => item.tickers.some((t) => watchSet.has(t.toUpperCase())))
    .slice(0, 6);

  const watchlistNewsCount = watchlistNewsItems.length;
  const totalBadgeCount =
    buyHitCount +
    buyNearCount +
    pendingOrdersCount +
    triggeredPriceAlertsCount +
    (watchlistNewsCount > 0 ? 1 : 0);

  return {
    buyHitCount,
    buyNearCount,
    pendingOrdersCount,
    triggeredPriceAlertsCount,
    watchlistNewsCount,
    totalBadgeCount,
    watchlistNewsItems,
    triggeredPriceAlerts,
  };
}

// --- Client-Side Reactive Browser Notification Opt-In Store ---

const browserAlertListeners = new Set<() => void>();

export function readBrowserAlertsPrefSnapshot(): string {
  if (typeof window === "undefined") return "0";
  try {
    return window.localStorage.getItem(BROWSER_ALERTS_PREF_KEY) === "1" ? "1" : "0";
  } catch {
    return "0";
  }
}

export function getBrowserAlertsPrefServerSnapshot(): string {
  return "0";
}

export function subscribeBrowserAlertsPref(listener: () => void): () => void {
  browserAlertListeners.add(listener);
  const handleStorage = (e: StorageEvent) => {
    if (e.key === BROWSER_ALERTS_PREF_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }
  return () => {
    browserAlertListeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

export function writeBrowserAlertsPref(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BROWSER_ALERTS_PREF_KEY, enabled ? "1" : "0");
    for (const listener of browserAlertListeners) {
      listener();
    }
  } catch {
    // Abaikan quota error
  }
}

export function triggerSafeBrowserNotification(title: string, body: string): boolean {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return false;
  }
  if (Notification.permission !== "granted") {
    return false;
  }
  try {
    new Notification(title, { body });
    return true;
  } catch {
    return false;
  }
}

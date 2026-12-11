import { describe, expect, it } from "vitest";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import type { LiveMarketNewsItem } from "@/types/market";
import { buildAlertCenterSummary, triggerSafeBrowserNotification } from "../alert-center";

describe("alert-center unified signal aggregator", () => {
  it("aggregates buy-zone signals, pending orders, and watchlist news cleanly", () => {
    const pendingOrders: PaperPendingOrder[] = [
      {
        id: "po-1",
        ticker: "BBCA",
        kind: "LIMIT_BUY",
        side: "BUY",
        triggerPrice: 5750,
        lots: 2,
        createdAt: "2026-12-09T03:00:00Z",
      },
    ];

    const liveNewsItems: LiveMarketNewsItem[] = [
      {
        id: "n1",
        title: "BBCA Bagikan Dividen Interim",
        summary: "Laba tumbuh solid.",
        link: "https://example.com/1",
        publisher: "Kontan",
        publishedAt: "2026-12-10T02:00:00Z",
        publishedWib: "09.00 WIB",
        category: "CORPORATE",
        sentiment: "BULLISH",
        tickers: ["BBCA"],
      },
      {
        id: "n2",
        title: "Berita Emiten Lain",
        summary: "Tidak masuk watchlist.",
        link: "https://example.com/2",
        publisher: "Antara",
        publishedAt: "2026-12-10T01:00:00Z",
        publishedWib: "08.00 WIB",
        category: "CORPORATE",
        sentiment: "NEUTRAL",
        tickers: ["UNVR"],
      },
    ];

    const summary = buildAlertCenterSummary({
      watchlistBuySummary: {
        hitItems: [
          {
            ticker: "BBRI",
            price: 4600,
            targetBuyPrice: 4700,
            status: "hit",
            diffPercent: -2.1,
          },
        ],
        nearItems: [],
        totalActionable: 1,
      },
      pendingOrders,
      liveNewsItems,
      customWatchlist: ["BBCA", "BBRI"],
    });

    expect(summary.buyHitCount).toBe(1);
    expect(summary.pendingOrdersCount).toBe(1);
    expect(summary.triggeredPriceAlertsCount).toBe(0);
    expect(summary.watchlistNewsCount).toBe(1);
    expect(summary.watchlistNewsItems[0].id).toBe("n1");
    expect(summary.totalBadgeCount).toBe(3); // 1 buy + 1 pending + 1 news group

    const withCustomTriggered = buildAlertCenterSummary({
      pendingOrders,
      triggeredPriceAlerts: [
        {
          rule: {
            id: "al-1",
            ticker: "ANTM",
            condition: "VOLUME_SPIKE",
            threshold: 2,
            enabled: true,
            createdAt: "2026-12-10T02:00:00Z",
          },
          currentPrice: 1550,
          changePercent: 4.2,
          volume: 120_000_000,
          avgVolume3M: 50_000_000,
          volumeRatio: 2.4,
          metricSummary: "2,4× Avg (120 jt)",
          thresholdSummary: "Vol ≥ 2,0× Avg 3B",
        },
      ],
    });
    expect(withCustomTriggered.triggeredPriceAlertsCount).toBe(1);
    expect(withCustomTriggered.totalBadgeCount).toBe(2);

    // Safe no-op in Node/headless environment without Notification API
    expect(triggerSafeBrowserNotification("Test", "Body")).toBe(false);
  });
});

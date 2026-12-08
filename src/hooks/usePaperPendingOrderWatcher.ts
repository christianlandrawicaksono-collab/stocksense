"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { STOCKS_DATA } from "@/data/stocksData";
import { formatRupiah } from "@/lib/format";
import type { MarketQuote } from "@/lib/market-data";
import {
  findTriggeredPendingOrders,
  getPendingOrdersServerSnapshot,
  parsePendingOrdersJson,
  readPendingOrdersSnapshot,
  savePendingOrders,
  subscribePendingOrders,
} from "@/lib/paper-orders";
import { useUserCloudData } from "@/components/auth/UserDataProvider";

export interface PendingOrderExecutionToast {
  kind: "ok" | "err";
  text: string;
}

/**
 * Headless watcher untuk Pending Order (Limit Buy, Take Profit, Stop Loss):
 * Berjalan di level page.tsx selama Mode Terminal aktif sehingga order tetap tereksekusi
 * meskipun panel kanan tertutup, di layar <1280px (mobile/tablet), preset Focus, atau saat panel AI aktif.
 */
export function usePaperPendingOrderWatcher(
  quotes: Record<string, MarketQuote>,
  enabled: boolean
): {
  toast: PendingOrderExecutionToast | null;
  dismissToast: () => void;
} {
  const { isPaperBusy, executePaperOrder } = useUserCloudData();
  const [toast, setToast] = useState<PendingOrderExecutionToast | null>(null);
  const processingIdsRef = useRef<Set<string>>(new Set());

  const pendingJson = useSyncExternalStore(
    subscribePendingOrders,
    readPendingOrdersSnapshot,
    getPendingOrdersServerSnapshot
  );

  const pendingOrders = useMemo(() => parsePendingOrdersJson(pendingJson), [pendingJson]);

  const livePriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const s of STOCKS_DATA) {
      map[s.ticker] = s.currentPrice;
    }
    for (const [ticker, q] of Object.entries(quotes)) {
      if (q && q.price > 0) {
        map[ticker] = q.price;
      }
    }
    return map;
  }, [quotes]);

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!enabled || isPaperBusy || pendingOrders.length === 0) return;

    const triggered = findTriggeredPendingOrders(pendingOrders, livePriceMap).filter(
      (o) => !processingIdsRef.current.has(o.id)
    );
    if (triggered.length === 0) return;

    const first = triggered[0];
    processingIdsRef.current.add(first.id);
    const livePx = livePriceMap[first.ticker] || first.triggerPrice;

    void executePaperOrder({
      side: first.side,
      ticker: first.ticker,
      price: livePx,
      lots: first.lots,
    }).then((res) => {
      const remaining = parsePendingOrdersJson(readPendingOrdersSnapshot()).filter(
        (o) => o.id !== first.id
      );
      savePendingOrders(remaining);
      processingIdsRef.current.delete(first.id);

      if (res.ok) {
        const label =
          first.kind === "LIMIT_BUY"
            ? "Limit Beli"
            : first.kind === "TAKE_PROFIT"
            ? "Take Profit"
            : "Stop Loss";
        setToast({
          kind: "ok",
          text: `${label} ${first.ticker} terpicu (${first.lots} lot @ ${formatRupiah(livePx)})`,
        });
      } else {
        setToast({
          kind: "err",
          text: `Order ${first.ticker} dibatalkan: ${res.error || "syarat tidak terpenuhi"}`,
        });
      }
    });
  }, [enabled, isPaperBusy, pendingOrders, livePriceMap, executePaperOrder]);

  return { toast, dismissToast };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  GlobalMarketHubSnapshot,
  GlobalMarketsResponse,
  buildFallbackGlobalMarkets,
} from "@/lib/global-markets";
import type { MarketProvider } from "@/lib/market-data";
import { isDocumentHidden, subscribeDocumentVisible } from "@/lib/polling-visibility";

const INITIAL_FALLBACK_HUBS: GlobalMarketHubSnapshot[] = buildFallbackGlobalMarkets(
  new Date("2026-01-01T00:00:00Z")
);
const GLOBAL_MARKETS_POLL_INTERVAL_MS = 180_000;
const GLOBAL_MARKETS_RESUME_STALE_MS = 60_000;

export function useGlobalMarkets(provider: MarketProvider, enabled: boolean) {
  const [state, setState] = useState<{
    hubs: GlobalMarketHubSnapshot[];
    isFallback: boolean;
    isLoading: boolean;
    updatedAt: string | null;
    error: string | null;
  }>({
    hubs: INITIAL_FALLBACK_HUBS,
    isFallback: true,
    isLoading: enabled,
    updatedAt: null,
    error: null,
  });

  const etagRef = useRef<string | null>(null);
  const lastAttemptAtRef = useRef<number>(0);
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(() => {
    lastAttemptAtRef.current = 0;
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let activeController: AbortController | null = null;
    let inFlight = false;

    async function loadGlobalMarkets() {
      if (inFlight || isDocumentHidden()) return;
      inFlight = true;
      lastAttemptAtRef.current = Date.now();
      activeController?.abort();
      const controller = new AbortController();
      activeController = controller;

      try {
        const headers: Record<string, string> = {};
        if (etagRef.current) {
          headers["If-None-Match"] = etagRef.current;
        }
        const res = await fetch("/api/global-markets", {
          cache: "no-cache",
          headers,
          signal: controller.signal,
        });
        if (cancelled) return;

        if (res.status === 304) {
          setState((prev) => ({
            ...prev,
            isLoading: false,
            error: null,
          }));
          return;
        }

        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const nextEtag = res.headers.get("etag");
        if (nextEtag) etagRef.current = nextEtag;

        const json = (await res.json()) as GlobalMarketsResponse;
        if (cancelled) return;
        if (Array.isArray(json.hubs) && json.hubs.length > 0) {
          setState({
            hubs: json.hubs,
            isFallback: Boolean(json.isFallback),
            isLoading: false,
            updatedAt: json.timestamp || null,
            error: null,
          });
          return;
        }
        throw new Error("Data pasar global kosong.");
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        const msg = err instanceof Error ? err.message : "Gagal memuat indeks pasar global.";
        setState((prev) => ({
          hubs: prev.hubs.length > 0 ? prev.hubs : buildFallbackGlobalMarkets(new Date()),
          isFallback: true,
          isLoading: false,
          updatedAt: prev.updatedAt ?? new Date().toISOString(),
          error: msg,
        }));
      } finally {
        inFlight = false;
      }
    }

    if (!isDocumentHidden()) {
      void loadGlobalMarkets();
    }

    // Auto-refresh setiap 3 menit hanya saat tab browser aktif/terlihat
    const timer = window.setInterval(() => {
      if (!isDocumentHidden()) {
        void loadGlobalMarkets();
      }
    }, GLOBAL_MARKETS_POLL_INTERVAL_MS);

    const unsubscribeVisibility = subscribeDocumentVisible(() => {
      if (
        lastAttemptAtRef.current === 0 ||
        Date.now() - lastAttemptAtRef.current >= GLOBAL_MARKETS_RESUME_STALE_MS
      ) {
        void loadGlobalMarkets();
      }
    });

    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(timer);
      unsubscribeVisibility();
    };
  }, [provider, enabled, refreshTick]);

  return {
    hubs: state.hubs,
    isFallback: state.isFallback,
    isLoading: state.isLoading,
    updatedAt: state.updatedAt,
    error: state.error,
    refresh,
  };
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildFallbackPhysicalSnapshot,
  type PhysicalFeedsSnapshot,
} from "@/lib/corridor-trackers";
import { isDocumentHidden, subscribeDocumentVisible } from "@/lib/polling-visibility";

const INITIAL_CORRIDOR_SNAPSHOT: PhysicalFeedsSnapshot = buildFallbackPhysicalSnapshot(
  "2026-01-01T00:00:00.000Z"
);
const CORRIDOR_POLL_INTERVAL_MS = 300_000;
const CORRIDOR_RESUME_STALE_MS = 60_000;

export function useCorridors(enabled: boolean) {
  const [state, setState] = useState<{
    snapshot: PhysicalFeedsSnapshot;
    isLoading: boolean;
    error: string | null;
  }>({
    snapshot: INITIAL_CORRIDOR_SNAPSHOT,
    isLoading: enabled,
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

    async function loadCorridors() {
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
        const res = await fetch("/api/corridors", {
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

        const json = (await res.json()) as PhysicalFeedsSnapshot;
        if (cancelled) return;

        if (Array.isArray(json.corridors) && Array.isArray(json.hubs)) {
          setState({
            snapshot: json,
            isLoading: false,
            error: null,
          });
          return;
        }
        throw new Error("Payload koridor fisik tidak valid.");
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
        const msg = err instanceof Error ? err.message : "Gagal memuat data koridor fisik.";
        setState((prev) => ({
          snapshot: prev.snapshot.corridors.length
            ? prev.snapshot
            : buildFallbackPhysicalSnapshot(new Date().toISOString()),
          isLoading: false,
          error: msg,
        }));
        return;
      } finally {
        inFlight = false;
      }
    }

    if (!isDocumentHidden()) {
      void loadCorridors();
    }

    const timer = window.setInterval(() => {
      if (!isDocumentHidden()) {
        void loadCorridors();
      }
    }, CORRIDOR_POLL_INTERVAL_MS);

    const unsubscribeVisibility = subscribeDocumentVisible(() => {
      if (
        lastAttemptAtRef.current === 0 ||
        Date.now() - lastAttemptAtRef.current >= CORRIDOR_RESUME_STALE_MS
      ) {
        void loadCorridors();
      }
    });

    return () => {
      cancelled = true;
      activeController?.abort();
      window.clearInterval(timer);
      unsubscribeVisibility();
    };
  }, [enabled, refreshTick]);

  return {
    snapshot: state.snapshot,
    isLoading: state.isLoading,
    error: state.error,
    refresh,
  };
}

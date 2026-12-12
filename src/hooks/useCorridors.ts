"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  buildFallbackPhysicalSnapshot,
  type PhysicalFeedsSnapshot,
} from "@/lib/corridor-trackers";

const INITIAL_CORRIDOR_SNAPSHOT: PhysicalFeedsSnapshot = buildFallbackPhysicalSnapshot(
  "2026-01-01T00:00:00.000Z"
);

export function useCorridors(enabled: boolean) {
  const [state, setState] = useState<{
    snapshot: PhysicalFeedsSnapshot;
    isLoading: boolean;
  }>({
    snapshot: INITIAL_CORRIDOR_SNAPSHOT,
    isLoading: enabled,
  });

  const etagRef = useRef<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const refresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    const controller = new AbortController();

    async function loadCorridors() {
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
          });
          return;
        }
      } catch (err) {
        if (cancelled || (err instanceof DOMException && err.name === "AbortError")) {
          return;
        }
      }

      if (!cancelled) {
        setState((prev) => ({
          snapshot: prev.snapshot.corridors.length
            ? prev.snapshot
            : buildFallbackPhysicalSnapshot(new Date().toISOString()),
          isLoading: false,
        }));
      }
    }

    void loadCorridors();

    const timer = window.setInterval(() => {
      void loadCorridors();
    }, 300_000);

    return () => {
      cancelled = true;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [enabled, refreshTick]);

  return {
    snapshot: state.snapshot,
    isLoading: state.isLoading,
    refresh,
  };
}

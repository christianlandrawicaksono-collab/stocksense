/**
 * Thresholded Smart Loading Engine (200ms activation delay + 450ms min-dwell + 3500ms safety timeout).
 * Digunakan untuk initial load & perpindahan mode Terminal <-> Berita agar:
 * - Fast/cached transitions (< 200ms) tidak memunculkan curtain full-screen (0 flash).
 * - Slow transitions (>= 200ms) menahan curtain minimal 450ms supaya keluar halus tanpa kedipan 15ms.
 */

export type LoadingGateTarget = "terminal" | "berita" | "canvas";
export type LoadingGateSource = "initial" | "switch";
export type LoadingGatePhase = "idle" | "arming" | "visible";

export interface LoadingGateSnapshot {
  phase: LoadingGatePhase;
  targetMode: LoadingGateTarget;
  source: LoadingGateSource;
  shownAt: number | null;
}

export interface LoadingGateOptions {
  thresholdMs?: number;
  minDisplayMs?: number;
  maxTimeoutMs?: number;
  now?: () => number;
}

export const DEFAULT_LOADING_THRESHOLD_MS = 200;
export const DEFAULT_LOADING_MIN_DISPLAY_MS = 450;
export const DEFAULT_LOADING_MAX_TIMEOUT_MS = 3500;

export interface LoadingGateController {
  begin: (targetMode: LoadingGateTarget, source: LoadingGateSource) => void;
  markReady: (readyMode?: LoadingGateTarget) => void;
  dismissNow: () => void;
  getSnapshot: () => LoadingGateSnapshot;
  subscribe: (listener: () => void) => () => void;
  dispose: () => void;
}

export function createLoadingGate(options?: LoadingGateOptions): LoadingGateController {
  const thresholdMs = Math.max(0, options?.thresholdMs ?? DEFAULT_LOADING_THRESHOLD_MS);
  const minDisplayMs = Math.max(0, options?.minDisplayMs ?? DEFAULT_LOADING_MIN_DISPLAY_MS);
  const maxTimeoutMs = Math.max(thresholdMs + 200, options?.maxTimeoutMs ?? DEFAULT_LOADING_MAX_TIMEOUT_MS);
  const now = options?.now ?? (() => Date.now());

  let snapshot: LoadingGateSnapshot = {
    phase: "idle",
    targetMode: "berita",
    source: "initial",
    shownAt: null,
  };

  let delayTimer: ReturnType<typeof setTimeout> | null = null;
  let dwellTimer: ReturnType<typeof setTimeout> | null = null;
  let safetyTimer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;

  const listeners = new Set<() => void>();

  const emit = () => {
    for (const listener of listeners) {
      listener();
    }
  };

  const clearTimers = () => {
    if (delayTimer) {
      clearTimeout(delayTimer);
      delayTimer = null;
    }
    if (dwellTimer) {
      clearTimeout(dwellTimer);
      dwellTimer = null;
    }
    if (safetyTimer) {
      clearTimeout(safetyTimer);
      safetyTimer = null;
    }
  };

  const transitionToIdle = () => {
    clearTimers();
    if (snapshot.phase === "idle") return;
    snapshot = {
      ...snapshot,
      phase: "idle",
      shownAt: null,
    };
    emit();
  };

  const begin = (targetMode: LoadingGateTarget, source: LoadingGateSource) => {
    // Jika target sama dan sudah aktif (misal fallback + handleModeChange terpanggil berurutan),
    // pertahankan siklus yang sedang berjalan agar timer threshold tidak tereset terus-menerus.
    if (
      snapshot.phase !== "idle" &&
      snapshot.targetMode === targetMode &&
      snapshot.source === source
    ) {
      return;
    }

    clearTimers();
    generation += 1;
    const token = generation;

    if (snapshot.phase === "visible") {
      // Sudah tampil -> pertahankan agar transisi berlanjut mulus ke mode baru
      snapshot = {
        phase: "visible",
        targetMode,
        source,
        shownAt: now(),
      };
      emit();
    } else if (thresholdMs === 0) {
      snapshot = {
        phase: "visible",
        targetMode,
        source,
        shownAt: now(),
      };
      emit();
    } else {
      snapshot = {
        phase: "arming",
        targetMode,
        source,
        shownAt: null,
      };
      emit();

      delayTimer = setTimeout(() => {
        delayTimer = null;
        if (generation !== token || snapshot.phase !== "arming") return;
        snapshot = {
          phase: "visible",
          targetMode,
          source,
          shownAt: now(),
        };
        emit();
      }, thresholdMs);
    }

    safetyTimer = setTimeout(() => {
      safetyTimer = null;
      if (generation !== token) return;
      transitionToIdle();
    }, maxTimeoutMs);
  };

  const markReady = (readyMode?: LoadingGateTarget) => {
    if (snapshot.phase === "idle") return;
    if (readyMode && readyMode !== snapshot.targetMode) return;

    if (snapshot.phase === "arming") {
      // Selesai sebelum threshold (< 200ms): batalkan tanpa pernah menampilkan curtain penuh
      transitionToIdle();
      return;
    }

    // Phase === "visible": hormati minimum dwell time (450ms) untuk mencegah kedipan visual
    const elapsed = now() - (snapshot.shownAt ?? now());
    const remaining = Math.max(0, minDisplayMs - elapsed);

    if (remaining === 0) {
      transitionToIdle();
      return;
    }

    if (!dwellTimer) {
      const token = generation;
      dwellTimer = setTimeout(() => {
        dwellTimer = null;
        if (generation !== token) return;
        transitionToIdle();
      }, remaining);
    }
  };

  const dismissNow = () => {
    generation += 1;
    transitionToIdle();
  };

  return {
    begin,
    markReady,
    dismissNow,
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose: () => {
      clearTimers();
      listeners.clear();
    },
  };
}

export const globalLoadingGate = createLoadingGate();

let hasCompletedInitialRender = false;

export function resetInitialRenderTrackingForTest() {
  hasCompletedInitialRender = false;
}

export function beginModeChunkLoading(
  targetMode: LoadingGateTarget,
  explicitSource?: LoadingGateSource
) {
  const source: LoadingGateSource =
    explicitSource ?? (hasCompletedInitialRender ? "switch" : "initial");
  globalLoadingGate.begin(targetMode, source);
}

export function completeModeChunkLoading(readyMode: LoadingGateTarget) {
  hasCompletedInitialRender = true;
  globalLoadingGate.markReady(readyMode);
}


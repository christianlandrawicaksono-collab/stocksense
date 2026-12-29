"use client";

import React, {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";

interface HoverLinkStore {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => string | null;
  getServerSnapshot: () => null;
  setHoveredTicker: (ticker: string | null) => void;
}

function normalizeTicker(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase();
  return cleaned.length > 0 ? cleaned : null;
}

function createHoverLinkStore(): HoverLinkStore {
  let currentTicker: string | null = null;
  const listeners = new Set<() => void>();

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => currentTicker,
    getServerSnapshot: () => null,
    setHoveredTicker: (raw: string | null) => {
      const next = normalizeTicker(raw);
      if (next === currentTicker) return;
      currentTicker = next;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

const NOOP_STORE: HoverLinkStore = {
  subscribe: () => () => {},
  getSnapshot: () => null,
  getServerSnapshot: () => null,
  setHoveredTicker: () => {},
};

const TerminalHoverLinkContext = createContext<HoverLinkStore>(NOOP_STORE);

interface TerminalHoverLinkProviderProps {
  children: React.ReactNode;
}

/**
 * Store ringan lintas panel berbasis `useSyncExternalStore` untuk `hoveredTicker`.
 * Menghindari re-render seluruh `TerminalWorkspaceShell` saat kursor menyapu baris
 * Watchlist, Screener, atau Treemap; hanya komponen yang memanggil `useHoveredTicker()`
 * yang ikut di-update.
 */
export const TerminalHoverLinkProvider: React.FC<TerminalHoverLinkProviderProps> = ({
  children,
}) => {
  const [store] = useState<HoverLinkStore>(() => createHoverLinkStore());
  return (
    <TerminalHoverLinkContext.Provider value={store}>
      {children}
    </TerminalHoverLinkContext.Provider>
  );
};

export function useHoveredTicker(): string | null {
  const store = useContext(TerminalHoverLinkContext);
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot
  );
}

export function useSetHoveredTicker(): (ticker: string | null) => void {
  const store = useContext(TerminalHoverLinkContext);
  return store.setHoveredTicker;
}

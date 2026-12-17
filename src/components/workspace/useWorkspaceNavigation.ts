"use client";

import { useCallback, useEffect, type Dispatch, type SetStateAction } from "react";
import type { ReadonlyURLSearchParams } from "next/navigation";
import type { AppMode } from "@/components/layout/Navbar";
import { buildWorkspacePath } from "@/lib/auth-ui";
import { beginModeChunkLoading } from "@/lib/loading-gate";
import type { LiveMarketNewsItem } from "@/types/market";

interface AppRouterLike {
  replace: (href: string, options?: { scroll?: boolean }) => void;
}

interface UseWorkspaceNavigationArgs {
  pathname: string;
  searchParams: ReadonlyURLSearchParams;
  router: AppRouterLike;
  currentMode: AppMode;
  selectedTicker: string;
  requestedBoardId: string | null;
  isGlobalDeckOpen: boolean;
  setGlobalDeckPref: Dispatch<SetStateAction<boolean | null>>;
  isCommandSearchOpen: boolean;
  setIsCommandSearchOpen: Dispatch<SetStateAction<boolean>>;
  isWatchlistCollapsed: boolean;
  setIsWatchlistCollapsed: Dispatch<SetStateAction<boolean>>;
  isQuickRailOpen: boolean;
  setIsQuickRailOpen: Dispatch<SetStateAction<boolean>>;
  isMobileDeskDrawerOpen: boolean;
  setIsMobileDeskDrawerOpen: Dispatch<SetStateAction<boolean>>;
  isXlDesktop: boolean;
  isMobileViewport: boolean;
  setIsAiModalOpen: Dispatch<SetStateAction<boolean>>;
  setOriginLiveNews: Dispatch<SetStateAction<LiveMarketNewsItem | null>>;
}

export function useWorkspaceNavigation({
  pathname,
  searchParams,
  router,
  currentMode,
  selectedTicker,
  requestedBoardId,
  isGlobalDeckOpen,
  setGlobalDeckPref,
  isCommandSearchOpen,
  setIsCommandSearchOpen,
  isWatchlistCollapsed,
  setIsWatchlistCollapsed,
  isQuickRailOpen,
  setIsQuickRailOpen,
  isMobileDeskDrawerOpen,
  setIsMobileDeskDrawerOpen,
  isXlDesktop,
  isMobileViewport,
  setIsAiModalOpen,
  setOriginLiveNews,
}: UseWorkspaceNavigationArgs) {
  const toggleGlobalDeck = useCallback(() => {
    setGlobalDeckPref((prev) => !(prev ?? !isMobileViewport));
  }, [isMobileViewport, setGlobalDeckPref]);

  const updateUrlParams = useCallback(
    (updates: {
      mode?: AppMode;
      ticker?: string | null;
      board?: string | null;
      view?: "riset" | "pasar" | null;
    }) => {
      const targetUrl = buildWorkspacePath({
        pathname,
        currentSearchParams: searchParams,
        mode: updates.mode,
        ticker: updates.ticker,
        board: updates.board,
        view: updates.view,
      });
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const handleCanvasBoardChange = useCallback(
    (boardId: string) => {
      updateUrlParams({
        mode: "canvas",
        board: boardId,
      });
    },
    [updateUrlParams]
  );

  const handleOpenCanvasBoard = useCallback(
    (boardId?: string) => {
      if (currentMode !== "canvas") {
        beginModeChunkLoading("canvas", "switch");
      }
      setIsAiModalOpen(false);
      updateUrlParams({
        mode: "canvas",
        board: boardId ?? requestedBoardId,
        view: null,
      });
    },
    [currentMode, requestedBoardId, setIsAiModalOpen, updateUrlParams]
  );

  const handleModeChange = useCallback(
    (mode: AppMode) => {
      if (mode !== currentMode) {
        beginModeChunkLoading(mode, "switch");
      }
      if (mode === "canvas") {
        setIsAiModalOpen(false);
        updateUrlParams({
          mode: "canvas",
          board: requestedBoardId,
          view: null,
        });
      } else if (mode === "terminal") {
        updateUrlParams({
          mode: "terminal",
          ticker: selectedTicker,
          board: null,
        });
      } else {
        setOriginLiveNews(null);
        updateUrlParams({
          mode: "berita",
          board: null,
          view: null,
        });
      }
    },
    [
      currentMode,
      requestedBoardId,
      selectedTicker,
      setIsAiModalOpen,
      setOriginLiveNews,
      updateUrlParams,
    ]
  );

  const scrollToResearchWorkstation = useCallback(() => {
    document
      .getElementById("terminal-research-workstation")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToGlobalDeck = useCallback(() => {
    if (!isGlobalDeckOpen) {
      setGlobalDeckPref(true);
      setTimeout(() => {
        document
          .getElementById("terminal-global-deck")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    } else {
      document
        .getElementById("terminal-global-deck")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [isGlobalDeckOpen, setGlobalDeckPref]);

  const scrollToEditorialPaper = useCallback(() => {
    document
      .getElementById("editorial-paper-section")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const scrollToNewsWorldHero = useCallback(() => {
    document
      .getElementById("news-world-hero")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const handleSelectStockFromNews = useCallback(
    (
      ticker: string,
      _newsId: string,
      _newsTitle: string,
      liveItem?: LiveMarketNewsItem
    ) => {
      if (currentMode !== "terminal") {
        beginModeChunkLoading("terminal", "switch");
      }
      setOriginLiveNews(liveItem || null);
      updateUrlParams({
        mode: "terminal",
        ticker,
        board: null,
        view: null,
      });
      setTimeout(() => {
        document
          .getElementById("terminal-research-workstation")
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 80);
    },
    [currentMode, setOriginLiveNews, updateUrlParams]
  );

  const handleSelectTicker = useCallback(
    (ticker: string) => {
      if (currentMode !== "terminal") {
        beginModeChunkLoading("terminal", "switch");
      }
      updateUrlParams({
        mode: "terminal",
        ticker,
        board: null,
        view: null,
      });
      setTimeout(() => {
        if (typeof window !== "undefined" && window.innerWidth < 1024) {
          document
            .getElementById("terminal-chart-section")
            ?.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 40);
    },
    [currentMode, updateUrlParams]
  );

  const handleBackToLiveNews = useCallback(() => {
    if (currentMode !== "berita") {
      beginModeChunkLoading("berita", "switch");
    }
    setOriginLiveNews(null);
    updateUrlParams({
      mode: "berita",
    });
  }, [currentMode, setOriginLiveNews, updateUrlParams]);

  // Pintasan keyboard Terminal Workstation (⌘K/Ctrl+K, S, G, [, ], F)
  useEffect(() => {
    if (currentMode !== "terminal") return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();

      if ((event.metaKey || event.ctrlKey) && key === "k") {
        event.preventDefault();
        setIsCommandSearchOpen((prev) => !prev);
        return;
      }

      if (event.metaKey || event.ctrlKey || event.altKey || isCommandSearchOpen) return;

      const target = event.target as HTMLElement | null;
      const tagName = target?.tagName?.toUpperCase();
      if (
        tagName === "INPUT" ||
        tagName === "TEXTAREA" ||
        tagName === "SELECT" ||
        target?.isContentEditable
      ) {
        return;
      }

      if (key === "escape" && isMobileDeskDrawerOpen) {
        event.preventDefault();
        setIsMobileDeskDrawerOpen(false);
        return;
      }

      if (key === "s") {
        event.preventDefault();
        setIsCommandSearchOpen(true);
      } else if (key === "g") {
        event.preventDefault();
        toggleGlobalDeck();
      } else if (key === "[") {
        event.preventDefault();
        setIsWatchlistCollapsed((prev) => !prev);
      } else if (key === "]") {
        event.preventDefault();
        if (isXlDesktop) {
          setIsQuickRailOpen((prev) => !prev);
        } else {
          setIsMobileDeskDrawerOpen((prev) => !prev);
        }
      } else if (key === "f") {
        event.preventDefault();
        if (isWatchlistCollapsed && !isQuickRailOpen) {
          setIsWatchlistCollapsed(false);
          setIsQuickRailOpen(true);
        } else {
          setIsWatchlistCollapsed(true);
          setIsQuickRailOpen(false);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    currentMode,
    isCommandSearchOpen,
    setIsCommandSearchOpen,
    isWatchlistCollapsed,
    setIsWatchlistCollapsed,
    isQuickRailOpen,
    setIsQuickRailOpen,
    isMobileDeskDrawerOpen,
    setIsMobileDeskDrawerOpen,
    isXlDesktop,
    toggleGlobalDeck,
  ]);

  return {
    toggleGlobalDeck,
    handleCanvasBoardChange,
    handleOpenCanvasBoard,
    handleModeChange,
    scrollToResearchWorkstation,
    scrollToGlobalDeck,
    scrollToEditorialPaper,
    scrollToNewsWorldHero,
    handleSelectStockFromNews,
    handleSelectTicker,
    handleBackToLiveNews,
  };
}

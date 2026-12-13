"use client";

import { useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import type { MarketQuote } from "@/lib/market-data";
import type { NewsVideoItem } from "@/lib/news-video";
import {
  addNewsNodeToBoard,
  addStockNodeToBoard,
  addVideoNodeToBoard,
  createStarterInvestigationBoard,
  createThesisBoardFromStock,
  createThesisBoardFromStory,
  generateCanvasId,
  MAX_CANVAS_BOARDS,
  parseCanvasWorkspaceJson,
  pinNewsToActiveCanvasBoard,
  pinStockToActiveCanvasBoard,
  readCanvasStorageSnapshot,
  sanitizeCanvasBoard,
  writeCanvasWorkspaceStorage,
  type CanvasBoard,
  type CanvasWorkspaceState,
} from "@/lib/research-canvas";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import type { CanvasConflictInfo, CloudDataSlice } from "./userDataTypes";

interface UseCanvasCloudActionsArgs {
  userId: string | null;
  activeCloud: CloudDataSlice;
  setCloud: Dispatch<SetStateAction<CloudDataSlice>>;
}

export function useCanvasCloudActions({
  userId,
  activeCloud,
  setCloud,
}: UseCanvasCloudActionsArgs) {
  const canvasSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingCanvasSaveRef = useRef<{ userId: string; workspace: CanvasWorkspaceState } | null>(
    null
  );
  const canvasUpdatedAtRef = useRef<string | null>(null);
  const canvasConflictRef = useRef<CanvasConflictInfo | null>(null);

  useEffect(() => {
    return () => {
      if (canvasSaveTimerRef.current) {
        clearTimeout(canvasSaveTimerRef.current);
        canvasSaveTimerRef.current = null;
      }
    };
  }, []);

  const syncLoadedCanvasMeta = useCallback((updatedAt: string | null) => {
    canvasUpdatedAtRef.current = updatedAt;
    canvasConflictRef.current = null;
  }, []);

  const clearCanvasTimersAndRefs = useCallback((resetUpdatedAt = false) => {
    if (canvasSaveTimerRef.current) {
      clearTimeout(canvasSaveTimerRef.current);
      canvasSaveTimerRef.current = null;
    }
    pendingCanvasSaveRef.current = null;
    canvasConflictRef.current = null;
    if (resetUpdatedAt) {
      canvasUpdatedAtRef.current = null;
    }
  }, []);

  const flushCloudCanvasSave = useCallback(
    async (
      targetUserId: string,
      next: CanvasWorkspaceState,
      opts?: { forceOverwrite?: boolean }
    ) => {
      setCloud((prev) =>
        prev.ownerId === targetUserId ? { ...prev, status: "saving", error: null } : prev
      );
      try {
        const expectedUpdatedAt = opts?.forceOverwrite
          ? undefined
          : canvasUpdatedAtRef.current ?? undefined;
        const res = await fetch("/api/user/canvas", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspace: next,
            ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}),
            ...(opts?.forceOverwrite ? { forceOverwrite: true } : {}),
          }),
        });
        const data = (await res.json()) as {
          workspace?: CanvasWorkspaceState;
          updatedAt?: string;
          code?: string;
          serverWorkspace?: CanvasWorkspaceState;
          serverUpdatedAt?: string;
          error?: string;
        };
        if (
          res.status === 409 &&
          data.code === "CANVAS_CONFLICT" &&
          data.serverWorkspace &&
          data.serverUpdatedAt
        ) {
          const conflictInfo: CanvasConflictInfo = {
            serverWorkspace: data.serverWorkspace,
            serverUpdatedAt: data.serverUpdatedAt,
          };
          canvasConflictRef.current = conflictInfo;
          setCloud((prev) =>
            prev.ownerId === targetUserId
              ? {
                  ...prev,
                  status: "error",
                  error:
                    data.error ||
                    "Papan Canvas diubah di tab/perangkat lain. Pilih versi untuk melanjutkan.",
                  canvasConflict: conflictInfo,
                }
              : prev
          );
          return;
        }
        if (!res.ok) {
          throw new Error(data.error || "Gagal menyimpan papan Research Canvas ke cloud.");
        }
        if (data.updatedAt) {
          canvasUpdatedAtRef.current = data.updatedAt;
        }
        canvasConflictRef.current = null;
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                canvasUpdatedAt: data.updatedAt ?? prev.canvasUpdatedAt,
                canvasConflict: null,
                status: "synced",
                error: null,
              }
            : prev
        );
      } catch (err: unknown) {
        setCloud((prev) =>
          prev.ownerId === targetUserId
            ? {
                ...prev,
                status: "error",
                error:
                  err instanceof Error ? err.message : "Gagal menyimpan papan Research Canvas.",
              }
            : prev
        );
      }
    },
    [setCloud]
  );

  const saveCanvasWorkspace = useCallback(
    (next: CanvasWorkspaceState, opts?: { immediate?: boolean }) => {
      if (!userId) {
        writeCanvasWorkspaceStorage(next);
        return;
      }

      setCloud((prev) => ({
        ...prev,
        ownerId: userId,
        canvas: next,
      }));

      // Saat konflik aktif, tahan auto-save latar agar perubahan lokal/server tidak saling menimpa diam-diam
      if (canvasConflictRef.current) {
        return;
      }

      pendingCanvasSaveRef.current = { userId, workspace: next };
      if (canvasSaveTimerRef.current) {
        clearTimeout(canvasSaveTimerRef.current);
        canvasSaveTimerRef.current = null;
      }

      if (opts?.immediate) {
        pendingCanvasSaveRef.current = null;
        void flushCloudCanvasSave(userId, next);
        return;
      }

      canvasSaveTimerRef.current = setTimeout(() => {
        canvasSaveTimerRef.current = null;
        const pending = pendingCanvasSaveRef.current;
        if (!pending) return;
        pendingCanvasSaveRef.current = null;
        void flushCloudCanvasSave(pending.userId, pending.workspace);
      }, 750);
    },
    [userId, setCloud, flushCloudCanvasSave]
  );

  const resolveCanvasConflictWithCloud = useCallback(() => {
    if (!userId) return;
    const conflict = canvasConflictRef.current ?? activeCloud.canvasConflict;
    if (!conflict) return;
    clearCanvasTimersAndRefs(false);
    canvasUpdatedAtRef.current = conflict.serverUpdatedAt;
    setCloud((prev) =>
      prev.ownerId === userId
        ? {
            ...prev,
            canvas: conflict.serverWorkspace,
            canvasUpdatedAt: conflict.serverUpdatedAt,
            canvasConflict: null,
            status: "synced",
            error: null,
          }
        : prev
    );
  }, [userId, activeCloud.canvasConflict, clearCanvasTimersAndRefs, setCloud]);

  const forceSaveCanvasConflictLocal = useCallback(
    (localWorkspace?: CanvasWorkspaceState) => {
      if (!userId) return;
      const targetWs = localWorkspace ?? activeCloud.canvas;
      if (!targetWs) return;
      clearCanvasTimersAndRefs(false);
      setCloud((prev) =>
        prev.ownerId === userId
          ? {
              ...prev,
              canvas: targetWs,
              canvasConflict: null,
            }
          : prev
      );
      void flushCloudCanvasSave(userId, targetWs, { forceOverwrite: true });
    },
    [userId, activeCloud.canvas, clearCanvasTimersAndRefs, setCloud, flushCloudCanvasSave]
  );

  const pinNewsToCanvas = useCallback(
    (story: LiveMarketNewsItem): { boardTitle: string; alreadyPinned: boolean } => {
      if (!userId) {
        return pinNewsToActiveCanvasBoard(story);
      }
      const baseWs: CanvasWorkspaceState = activeCloud.canvas ?? (() => {
        const starter = createStarterInvestigationBoard();
        return { version: 1, activeBoardId: starter.id, boards: [starter] };
      })();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const alreadyPinned = active.nodes.some(
        (n) => n.type === "news" && n.articleId === story.id
      );
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addNewsNodeToBoard(active, story);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [userId, activeCloud.canvas, saveCanvasWorkspace]
  );

  const pinStockToCanvas = useCallback(
    (stock: { ticker: string; name?: string; sector?: string }): {
      boardTitle: string;
      alreadyPinned: boolean;
    } => {
      if (!userId) {
        return pinStockToActiveCanvasBoard(stock);
      }
      const baseWs: CanvasWorkspaceState = activeCloud.canvas ?? (() => {
        const starter = createStarterInvestigationBoard();
        return { version: 1, activeBoardId: starter.id, boards: [starter] };
      })();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const upper = stock.ticker.trim().toUpperCase();
      const alreadyPinned = active.nodes.some((n) => n.type === "stock" && n.ticker === upper);
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addStockNodeToBoard(active, stock);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [userId, activeCloud.canvas, saveCanvasWorkspace]
  );

  const resolveActiveWorkspaceForMutation = useCallback((): CanvasWorkspaceState => {
    const existing = userId
      ? activeCloud.canvas
      : parseCanvasWorkspaceJson(readCanvasStorageSnapshot());
    if (existing && existing.boards.length > 0) return existing;
    const starter = createStarterInvestigationBoard();
    return { version: 1, activeBoardId: starter.id, boards: [starter] };
  }, [userId, activeCloud.canvas]);

  const pinVideoToCanvas = useCallback(
    (video: NewsVideoItem): { boardTitle: string; alreadyPinned: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const alreadyPinned = active.nodes.some(
        (n) => n.type === "video" && n.videoId === video.id
      );
      if (alreadyPinned) {
        return { boardTitle: active.title, alreadyPinned: true };
      }
      const updatedBoard = addVideoNodeToBoard(active, video);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        boards: baseWs.boards.map((b) => (b.id === active.id ? updatedBoard : b)),
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { boardTitle: active.title, alreadyPinned: false };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const buildThesisBoardFromNews = useCallback(
    (
      story: LiveMarketNewsItem,
      quotes: Record<string, MarketQuote> = {},
      macroTickers: readonly MarketTickerItem[] = []
    ): { created: boolean; boardTitle: string; isFull?: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { created: false, boardTitle: "", isFull: true };
      }
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const newBoard = createThesisBoardFromStory(story, quotes, macroTickers, active.theme);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: newBoard.id,
        boards: [...baseWs.boards, newBoard],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { created: true, boardTitle: newBoard.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const buildThesisBoardFromStock = useCallback(
    (
      stock: { ticker: string; name: string; sector: string },
      liveNewsItems: readonly LiveMarketNewsItem[] = [],
      macroTickers: readonly MarketTickerItem[] = []
    ): { created: boolean; boardTitle: string; isFull?: boolean } => {
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { created: false, boardTitle: "", isFull: true };
      }
      const active =
        baseWs.boards.find((b) => b.id === baseWs.activeBoardId) ?? baseWs.boards[0];
      const newBoard = createThesisBoardFromStock(stock, liveNewsItems, macroTickers, active.theme);
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: newBoard.id,
        boards: [...baseWs.boards, newBoard],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { created: true, boardTitle: newBoard.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  const importBoardIntoCanvasWorkspace = useCallback(
    (board: CanvasBoard): { imported: boolean; boardTitle: string; isFull?: boolean } => {
      const sanitized = sanitizeCanvasBoard(board);
      if (!sanitized) {
        return { imported: false, boardTitle: "" };
      }
      const baseWs = resolveActiveWorkspaceForMutation();
      if (baseWs.boards.length >= MAX_CANVAS_BOARDS) {
        return { imported: false, boardTitle: "", isFull: true };
      }
      const cloned: CanvasBoard = {
        ...sanitized,
        id: generateCanvasId("board"),
        title: sanitized.title.slice(0, 72),
        updatedAt: new Date().toISOString(),
      };
      const nextWs: CanvasWorkspaceState = {
        ...baseWs,
        activeBoardId: cloned.id,
        boards: [...baseWs.boards, cloned],
      };
      saveCanvasWorkspace(nextWs, { immediate: true });
      return { imported: true, boardTitle: cloned.title };
    },
    [resolveActiveWorkspaceForMutation, saveCanvasWorkspace]
  );

  return {
    syncLoadedCanvasMeta,
    clearCanvasTimersAndRefs,
    saveCanvasWorkspace,
    resolveCanvasConflictWithCloud,
    forceSaveCanvasConflictLocal,
    pinNewsToCanvas,
    pinStockToCanvas,
    pinVideoToCanvas,
    buildThesisBoardFromNews,
    buildThesisBoardFromStock,
    importBoardIntoCanvasWorkspace,
  };
}

"use client";

import type React from "react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { downloadCanvasPng, downloadCanvasSvg } from "@/lib/canvas-export";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import type { CanvasSharedSnapshotSummary } from "@/lib/user-data-server";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import {
  createBoardFromTemplate,
  createEmptyBoard,
  createStarterInvestigationBoard,
  generateCanvasId,
  MAX_CANVAS_BOARDS,
  parseCanvasWorkspaceJson,
  type CanvasBoard,
  type CanvasBoardTemplateId,
  type CanvasWorkspaceState,
} from "@/lib/research-canvas";
import type { CanvasToastState } from "./canvasConstants";

interface UseCanvasHistoryAndPersistenceParams {
  storedWorkspace: CanvasWorkspaceState | null;
  saveCanvasWorkspace: (next: CanvasWorkspaceState, opts?: { immediate?: boolean }) => void;
  resolveCanvasConflictWithCloud: () => void;
  forceSaveCanvasConflictLocal: (localWorkspace?: CanvasWorkspaceState) => void;
  requestedBoardId: string | null;
  isAuthenticated: boolean;
  isSessionPending: boolean;
  syncStatus: string;
  onActiveBoardChange?: (boardId: string) => void;
  liveNewsItems: LiveMarketNewsItem[];
  provider?: MarketProvider;
  quotes: Record<string, MarketQuote>;
  macroTickers: readonly MarketTickerItem[];
  flashToast: (message: string, options?: { canUndo?: boolean }) => void;
  setStatusToast: React.Dispatch<React.SetStateAction<CanvasToastState | null>>;
  clearSelection: () => void;
  closeMenus: () => void;
  boardTitleDraft: string;
  setIsRenamingBoard: React.Dispatch<React.SetStateAction<boolean>>;
}

export function useCanvasHistoryAndPersistence({
  storedWorkspace,
  saveCanvasWorkspace,
  resolveCanvasConflictWithCloud,
  forceSaveCanvasConflictLocal,
  requestedBoardId,
  isAuthenticated,
  isSessionPending,
  syncStatus,
  onActiveBoardChange,
  liveNewsItems,
  provider = "illustrative",
  quotes,
  macroTickers,
  flashToast,
  setStatusToast,
  clearSelection,
  closeMenus,
  boardTitleDraft,
  setIsRenamingBoard,
}: UseCanvasHistoryAndPersistenceParams) {
  const fallbackStarterWorkspace = useMemo<CanvasWorkspaceState>(() => {
    const starterBoard = createStarterInvestigationBoard(liveNewsItems, quotes);
    return {
      version: 1,
      activeBoardId: starterBoard.id,
      boards: [starterBoard],
    };
  }, [liveNewsItems, quotes]);

  const [draftWorkspace, setDraftWorkspace] = useState<CanvasWorkspaceState | null>(null);
  const dirtyWorkspaceRef = useRef<CanvasWorkspaceState | null>(null);
  const persistDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const persistedWorkspace =
    storedWorkspace && storedWorkspace.boards.length > 0
      ? storedWorkspace
      : fallbackStarterWorkspace;

  const workspace = draftWorkspace ?? persistedWorkspace;

  const [prevRequestedBoardId, setPrevRequestedBoardId] = useState<string | null>(
    requestedBoardId
  );
  const [boardNavOverrideId, setBoardNavOverrideId] = useState<string | null>(
    requestedBoardId
  );
  if (requestedBoardId !== prevRequestedBoardId) {
    setPrevRequestedBoardId(requestedBoardId);
    setBoardNavOverrideId(requestedBoardId);
  }

  const activeBoard = useMemo<CanvasBoard>(() => {
    const preferredId = boardNavOverrideId ?? workspace.activeBoardId;
    return (
      workspace.boards.find((b) => b.id === preferredId) ??
      workspace.boards.find((b) => b.id === workspace.activeBoardId) ??
      workspace.boards[0]
    );
  }, [boardNavOverrideId, workspace]);

  useEffect(() => {
    if (isSessionPending || syncStatus === "loading") return;
    if (requestedBoardId !== activeBoard.id) {
      onActiveBoardChange?.(activeBoard.id);
    }
  }, [isSessionPending, syncStatus, requestedBoardId, activeBoard.id, onActiveBoardChange]);

  const workspaceRef = useRef<CanvasWorkspaceState>(workspace);
  const activeBoardRef = useRef<CanvasBoard>(activeBoard);

  useEffect(() => {
    workspaceRef.current = workspace;
    activeBoardRef.current = activeBoard;
  }, [workspace, activeBoard]);

  const [undoStack, setUndoStack] = useState<CanvasWorkspaceState[]>([]);
  const undoStackRef = useRef<CanvasWorkspaceState[]>([]);
  useEffect(() => {
    undoStackRef.current = undoStack;
  }, [undoStack]);

  const [redoStack, setRedoStack] = useState<CanvasWorkspaceState[]>([]);
  const redoStackRef = useRef<CanvasWorkspaceState[]>([]);
  useEffect(() => {
    redoStackRef.current = redoStack;
  }, [redoStack]);

  const [sharedSnapshots, setSharedSnapshots] = useState<CanvasSharedSnapshotSummary[]>([]);
  const [isLoadingSnapshots, setIsLoadingSnapshots] = useState(false);
  const [isPublishingSnapshot, setIsPublishingSnapshot] = useState(false);
  const [revokingSnapshotId, setRevokingSnapshotId] = useState<string | null>(null);
  const [copiedSnapshotId, setCopiedSnapshotId] = useState<string | null>(null);

  const flushDirtyWorkspace = useCallback(() => {
    if (persistDebounceRef.current) {
      clearTimeout(persistDebounceRef.current);
      persistDebounceRef.current = null;
    }
    const dirty = dirtyWorkspaceRef.current;
    if (!dirty) return;
    dirtyWorkspaceRef.current = null;
    saveCanvasWorkspace(dirty);
    setDraftWorkspace(null);
  }, [saveCanvasWorkspace]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (dirtyWorkspaceRef.current) {
        saveCanvasWorkspace(dirtyWorkspaceRef.current, { immediate: true });
        dirtyWorkspaceRef.current = null;
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      if (persistDebounceRef.current) {
        clearTimeout(persistDebounceRef.current);
        persistDebounceRef.current = null;
      }
      if (dirtyWorkspaceRef.current) {
        saveCanvasWorkspace(dirtyWorkspaceRef.current, { immediate: true });
        dirtyWorkspaceRef.current = null;
      }
    };
  }, [saveCanvasWorkspace]);

  const commitWorkspace = useCallback(
    (
      next: CanvasWorkspaceState,
      options?: { recordUndo?: boolean; persist?: "immediate" | "debounced" | "memory" }
    ) => {
      const mode = options?.persist ?? "immediate";
      if (options?.recordUndo) {
        const prev = workspaceRef.current;
        const nextStack = [...undoStackRef.current.slice(-24), prev];
        undoStackRef.current = nextStack;
        setUndoStack(nextStack);
        redoStackRef.current = [];
        setRedoStack([]);
      }

      workspaceRef.current = next;
      const nextActive =
        next.boards.find((b) => b.id === next.activeBoardId) ?? next.boards[0];
      if (nextActive) {
        if (nextActive.id !== activeBoardRef.current.id) {
          setBoardNavOverrideId(nextActive.id);
        }
        activeBoardRef.current = nextActive;
      }

      if (mode === "memory") {
        if (persistDebounceRef.current) {
          clearTimeout(persistDebounceRef.current);
          persistDebounceRef.current = null;
        }
        dirtyWorkspaceRef.current = next;
        setDraftWorkspace(next);
        return;
      }

      if (mode === "debounced") {
        dirtyWorkspaceRef.current = next;
        setDraftWorkspace(next);
        if (persistDebounceRef.current) {
          clearTimeout(persistDebounceRef.current);
        }
        persistDebounceRef.current = setTimeout(() => {
          persistDebounceRef.current = null;
          const pending = dirtyWorkspaceRef.current;
          if (pending) {
            dirtyWorkspaceRef.current = null;
            saveCanvasWorkspace(pending);
            setDraftWorkspace(null);
          }
        }, 250);
        return;
      }

      if (persistDebounceRef.current) {
        clearTimeout(persistDebounceRef.current);
        persistDebounceRef.current = null;
      }
      dirtyWorkspaceRef.current = null;
      saveCanvasWorkspace(next);
      setDraftWorkspace(null);
    },
    [saveCanvasWorkspace]
  );

  const mutateActiveBoard = useCallback(
    (
      updater: (board: CanvasBoard) => CanvasBoard,
      options?: { recordUndo?: boolean; persist?: "immediate" | "debounced" | "memory" }
    ) => {
      const current = workspaceRef.current;
      const targetId = activeBoardRef.current.id;
      const nextBoards = current.boards.map((b) => (b.id === targetId ? updater(b) : b));
      commitWorkspace(
        {
          ...current,
          activeBoardId: targetId,
          boards: nextBoards,
        },
        options
      );
    },
    [commitWorkspace]
  );

  const pushUndoSnapshot = useCallback((snapshot: CanvasWorkspaceState) => {
    const nextStack = [...undoStackRef.current.slice(-24), snapshot];
    undoStackRef.current = nextStack;
    setUndoStack(nextStack);
    redoStackRef.current = [];
    setRedoStack([]);
  }, []);

  const handleUndo = useCallback(() => {
    const stack = undoStackRef.current;
    if (stack.length === 0) return;
    const current = workspaceRef.current;
    const previous = stack[stack.length - 1];
    const nextUndo = stack.slice(0, -1);
    const nextRedo = [...redoStackRef.current.slice(-24), current];
    undoStackRef.current = nextUndo;
    redoStackRef.current = nextRedo;
    setUndoStack(nextUndo);
    setRedoStack(nextRedo);
    commitWorkspace(previous, { persist: "immediate" });
    setStatusToast({ message: "Perubahan terakhir dibatalkan" });
  }, [commitWorkspace, setStatusToast]);

  const handleRedo = useCallback(() => {
    const stack = redoStackRef.current;
    if (stack.length === 0) return;
    const current = workspaceRef.current;
    const restored = stack[stack.length - 1];
    const nextRedo = stack.slice(0, -1);
    const nextUndo = [...undoStackRef.current.slice(-24), current];
    redoStackRef.current = nextRedo;
    undoStackRef.current = nextUndo;
    setRedoStack(nextRedo);
    setUndoStack(nextUndo);
    commitWorkspace(restored, { persist: "immediate" });
    setStatusToast({ message: "Perubahan dikembalikan (Redo)" });
  }, [commitWorkspace, setStatusToast]);

  const handleResolveConflictCloud = useCallback(() => {
    if (persistDebounceRef.current) {
      clearTimeout(persistDebounceRef.current);
      persistDebounceRef.current = null;
    }
    dirtyWorkspaceRef.current = null;
    setDraftWorkspace(null);
    resolveCanvasConflictWithCloud();
    flashToast("Memuat versi terbaru dari cloud");
  }, [flashToast, resolveCanvasConflictWithCloud]);

  const handleForceOverwriteConflictLocal = useCallback(() => {
    const latestLocal = dirtyWorkspaceRef.current ?? workspaceRef.current;
    if (persistDebounceRef.current) {
      clearTimeout(persistDebounceRef.current);
      persistDebounceRef.current = null;
    }
    dirtyWorkspaceRef.current = null;
    setDraftWorkspace(null);
    forceSaveCanvasConflictLocal(latestLocal);
    flashToast("Menimpa cloud dengan versi lokal");
  }, [flashToast, forceSaveCanvasConflictLocal]);

  const handleExportSvg = useCallback(() => {
    try {
      downloadCanvasSvg(activeBoardRef.current, quotes, macroTickers, { provider });
      flashToast("File vektor .svg papan berhasil diekspor");
    } catch {
      flashToast("Gagal mengekspor SVG papan");
    }
  }, [flashToast, macroTickers, provider, quotes]);

  const handleExportPng = useCallback(() => {
    void downloadCanvasPng(activeBoardRef.current, quotes, macroTickers, 2, { provider })
      .then((ok) => {
        flashToast(
          ok ? "Gambar papan resolusi tinggi (.png) berhasil diekspor" : "Gagal mengekspor PNG papan"
        );
      })
      .catch(() => {
        flashToast("Gagal mengekspor PNG papan");
      });
  }, [flashToast, macroTickers, provider, quotes]);

  const handleSelectBoard = useCallback(
    (boardId: string) => {
      commitWorkspace({
        ...workspaceRef.current,
        activeBoardId: boardId,
      });
      clearSelection();
      closeMenus();
    },
    [clearSelection, closeMenus, commitWorkspace]
  );

  const handleCreateNewBoard = useCallback(() => {
    const current = workspaceRef.current;
    if (current.boards.length >= MAX_CANVAS_BOARDS) {
      flashToast(`Maksimal ${MAX_CANVAS_BOARDS} papan lokal tersimpan`);
      return;
    }
    const nextBoard = createEmptyBoard(
      `Investigasi #${current.boards.length + 1}`,
      activeBoardRef.current.theme
    );
    commitWorkspace(
      {
        ...current,
        activeBoardId: nextBoard.id,
        boards: [...current.boards, nextBoard],
      },
      { recordUndo: true }
    );
    clearSelection();
    closeMenus();
    flashToast(`Papan "${nextBoard.title}" dibuat`);
  }, [clearSelection, closeMenus, commitWorkspace, flashToast]);

  const handleCreateBoardFromTemplate = useCallback(
    (templateId: CanvasBoardTemplateId) => {
      const current = workspaceRef.current;
      if (current.boards.length >= MAX_CANVAS_BOARDS) {
        flashToast(`Maksimal ${MAX_CANVAS_BOARDS} papan tersimpan`);
        return;
      }
      const nextBoard = createBoardFromTemplate(templateId, {
        theme: activeBoardRef.current.theme,
        liveNewsItems,
        quotes,
        macroTickers,
      });
      commitWorkspace(
        {
          ...current,
          activeBoardId: nextBoard.id,
          boards: [...current.boards, nextBoard],
        },
        { recordUndo: true }
      );
      clearSelection();
      closeMenus();
      flashToast(`Template "${nextBoard.title}" dibuat`, { canUndo: true });
    },
    [clearSelection, closeMenus, commitWorkspace, flashToast, liveNewsItems, macroTickers, quotes]
  );

  const loadSharedSnapshots = useCallback(async () => {
    if (!isAuthenticated) return;
    setIsLoadingSnapshots(true);
    try {
      const res = await fetch("/api/user/canvas/share", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as { snapshots?: CanvasSharedSnapshotSummary[] };
      if (Array.isArray(data.snapshots)) {
        setSharedSnapshots(data.snapshots);
      }
    } catch {
      // Abaikan gangguan sementara saat memuat daftar tautan
    } finally {
      setIsLoadingSnapshots(false);
    }
  }, [isAuthenticated]);

  const handleCopySnapshotLink = useCallback(
    (snapshotId: string) => {
      const url = `${window.location.origin}/canvas/share/${snapshotId}`;
      void navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedSnapshotId(snapshotId);
      flashToast("Tautan snapshot read-only disalin");
      window.setTimeout(() => {
        setCopiedSnapshotId((cur) => (cur === snapshotId ? null : cur));
      }, 2200);
    },
    [flashToast]
  );

  const handlePublishSnapshot = useCallback(async () => {
    if (!isAuthenticated) return;
    const board = activeBoardRef.current;
    if (board.nodes.length === 0) {
      flashToast("Tambahkan minimal 1 kartu sebelum membagikan snapshot");
      return;
    }
    setIsPublishingSnapshot(true);
    try {
      const res = await fetch("/api/user/canvas/share", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ board }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        snapshot?: CanvasSharedSnapshotSummary;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.snapshot) {
        throw new Error(data.error || "Gagal menerbitkan snapshot Canvas.");
      }
      setSharedSnapshots((prev) => [data.snapshot!, ...prev]);
      handleCopySnapshotLink(data.snapshot.id);
    } catch (err: unknown) {
      flashToast(err instanceof Error ? err.message : "Gagal membagikan snapshot");
    } finally {
      setIsPublishingSnapshot(false);
    }
  }, [flashToast, handleCopySnapshotLink, isAuthenticated]);

  const handleRevokeSnapshot = useCallback(
    async (snapshotId: string) => {
      if (!isAuthenticated) return;
      setRevokingSnapshotId(snapshotId);
      try {
        const res = await fetch(
          `/api/user/canvas/share?id=${encodeURIComponent(snapshotId)}`,
          { method: "DELETE" }
        );
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || "Gagal mencabut tautan snapshot.");
        }
        setSharedSnapshots((prev) => prev.filter((s) => s.id !== snapshotId));
        flashToast("Tautan snapshot dicabut");
      } catch (err: unknown) {
        flashToast(err instanceof Error ? err.message : "Gagal mencabut tautan snapshot");
      } finally {
        setRevokingSnapshotId(null);
      }
    },
    [flashToast, isAuthenticated]
  );

  const handleLoadStarterTemplate = useCallback(() => {
    const starter = createStarterInvestigationBoard(liveNewsItems, quotes);
    mutateActiveBoard(
      (b) => ({
        ...starter,
        id: b.id,
        theme: b.theme,
      }),
      { recordUndo: true }
    );
    clearSelection();
    closeMenus();
    flashToast("Template investigasi awal dimuat", { canUndo: true });
  }, [clearSelection, closeMenus, flashToast, liveNewsItems, mutateActiveBoard, quotes]);

  const handleDeleteCurrentBoard = useCallback(() => {
    const current = workspaceRef.current;
    if (current.boards.length <= 1) {
      const fresh = createEmptyBoard("Papan Riset Baru", activeBoardRef.current.theme);
      commitWorkspace(
        {
          version: 1,
          activeBoardId: fresh.id,
          boards: [fresh],
        },
        { recordUndo: true }
      );
      closeMenus();
      flashToast("Papan dikosongkan", { canUndo: true });
      return;
    }
    const remaining = current.boards.filter((b) => b.id !== activeBoardRef.current.id);
    commitWorkspace(
      {
        ...current,
        activeBoardId: remaining[0].id,
        boards: remaining,
      },
      { recordUndo: true }
    );
    clearSelection();
    closeMenus();
    flashToast("Papan dihapus", { canUndo: true });
  }, [clearSelection, closeMenus, commitWorkspace, flashToast]);

  const handleCommitRenameBoard = useCallback(() => {
    const trimmed = boardTitleDraft.trim();
    setIsRenamingBoard(false);
    if (!trimmed) return;
    mutateActiveBoard((b) => ({
      ...b,
      title: trimmed.slice(0, 60),
      updatedAt: new Date().toISOString(),
    }));
  }, [boardTitleDraft, mutateActiveBoard, setIsRenamingBoard]);

  const handleExportJson = useCallback(() => {
    try {
      const payload = JSON.stringify(activeBoardRef.current, null, 2);
      const blob = new Blob([payload], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeName = activeBoardRef.current.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      a.href = url;
      a.download = `stocksense-canvas-${safeName || "board"}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flashToast("File .json papan berhasil diekspor");
    } catch {
      flashToast("Gagal mengekspor JSON papan");
    }
  }, [flashToast]);

  const handleImportJsonFile = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      if (file.size > 1_500_000) {
        flashToast("Ukuran file terlalu besar (maks. 1.5 MB)");
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === "string" ? reader.result : "";
        const parsed = parseCanvasWorkspaceJson(text);
        if (!parsed || parsed.boards.length === 0) {
          flashToast("Format JSON Canvas tidak valid");
          return;
        }
        const importedBoard = parsed.boards[0];
        const current = workspaceRef.current;
        if (parsed.boards.length > 1) {
          commitWorkspace(parsed, { recordUndo: true });
          flashToast(`${parsed.boards.length} papan berhasil diimpor`);
        } else if (current.boards.length < MAX_CANVAS_BOARDS) {
          const freshBoard: CanvasBoard = {
            ...importedBoard,
            id: generateCanvasId("board"),
            updatedAt: new Date().toISOString(),
          };
          commitWorkspace(
            {
              ...current,
              activeBoardId: freshBoard.id,
              boards: [...current.boards, freshBoard],
            },
            { recordUndo: true }
          );
          flashToast(`Papan "${freshBoard.title}" ditambahkan`);
        } else {
          mutateActiveBoard(
            (b) => ({
              ...importedBoard,
              id: b.id,
              updatedAt: new Date().toISOString(),
            }),
            { recordUndo: true }
          );
          flashToast(`Papan aktif diganti dengan "${importedBoard.title}"`);
        }
      };
      reader.readAsText(file);
    },
    [commitWorkspace, flashToast, mutateActiveBoard]
  );

  return {
    workspace,
    activeBoard,
    workspaceRef,
    activeBoardRef,
    undoStack,
    redoStack,
    sharedSnapshots,
    isLoadingSnapshots,
    isPublishingSnapshot,
    revokingSnapshotId,
    copiedSnapshotId,
    flushDirtyWorkspace,
    commitWorkspace,
    mutateActiveBoard,
    pushUndoSnapshot,
    handleUndo,
    handleRedo,
    handleResolveConflictCloud,
    handleForceOverwriteConflictLocal,
    handleExportSvg,
    handleExportPng,
    handleSelectBoard,
    handleCreateNewBoard,
    handleCreateBoardFromTemplate,
    loadSharedSnapshots,
    handleCopySnapshotLink,
    handlePublishSnapshot,
    handleRevokeSnapshot,
    handleLoadStarterTemplate,
    handleDeleteCurrentBoard,
    handleCommitRenameBoard,
    handleExportJson,
    handleImportJsonFile,
  };
}

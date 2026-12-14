"use client";

import React from "react";
import { AnimatePresence, motion, type Transition } from "framer-motion";
import {
  Activity,
  BoxSelect,
  Check,
  ChevronRight,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FilePlus2,
  FolderKanban,
  GitBranch,
  ImageDown,
  LayoutTemplate,
  Link2,
  Loader2,
  Moon,
  MousePointer2,
  Newspaper,
  PanelLeftClose,
  PanelLeftOpen,
  Redo2,
  RotateCcw,
  ScrollText,
  Search,
  Share2,
  SquareDashed,
  StickyNote,
  Sun,
  Trash2,
  TrendingUp,
  Undo2,
  Upload,
  Video,
} from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { buildLoginRedirectHref } from "@/lib/auth-client";
import type { CloudSyncStatus } from "@/components/auth/UserDataProvider";
import { CANVAS_EVIDENCE_STATUSES } from "@/lib/epistemic";
import type { CanvasSharedSnapshotSummary } from "@/lib/user-data-server";
import {
  CANVAS_BOARD_TEMPLATES,
  MAX_CANVAS_BOARDS,
  type CanvasBoard,
  type CanvasBoardTemplateId,
  type CanvasEvidenceStatus,
} from "@/lib/research-canvas";
import type { CanvasInsertTab } from "./CanvasInsertDrawer";
import {
  EVIDENCE_UI_META,
  FLYOUT_VARIANTS,
  LABEL_VARIANTS,
  RAIL_FOCUS_RING,
  type CanvasToolMode,
} from "./canvasConstants";

interface CanvasLeftRailProps {
  isWarm: boolean;
  isAuthenticated: boolean;
  syncStatus: CloudSyncStatus;
  boards: CanvasBoard[];
  activeBoard: CanvasBoard;
  isRailExpanded: boolean;
  isRailPinned: boolean;
  railTransition: Transition;
  flyoutTransition: Transition;
  isBoardMenuOpen: boolean;
  isShareFlyoutOpen: boolean;
  isRenamingBoard: boolean;
  boardTitleDraft: string;
  toolMode: CanvasToolMode;
  insertDrawer: { open: boolean; tab: CanvasInsertTab };
  isSearchOpen: boolean;
  isLedgerOpen: boolean;
  evidenceFilter: CanvasEvidenceStatus | "all";
  evidenceCounts: Record<CanvasEvidenceStatus, number>;
  canUndo: boolean;
  canRedo: boolean;
  sharedSnapshots: CanvasSharedSnapshotSummary[];
  isLoadingSnapshots: boolean;
  isPublishingSnapshot: boolean;
  revokingSnapshotId: string | null;
  copiedSnapshotId: string | null;
  onRailMouseEnter: () => void;
  onRailMouseLeave: () => void;
  onRailFocusCapture: () => void;
  onRailBlurCapture: (e: React.FocusEvent<HTMLElement>) => void;
  onToggleBoardMenu: () => void;
  onToggleShareFlyout: () => void;
  onPublishSnapshot: () => void;
  onCopySnapshotLink: (snapshotId: string) => void;
  onRevokeSnapshot: (snapshotId: string) => void;
  onStartRenameBoard: () => void;
  onChangeBoardTitleDraft: (val: string) => void;
  onCommitRenameBoard: () => void;
  onCancelRenameBoard: () => void;
  onTogglePinRail: () => void;
  onSelectTool: (mode: CanvasToolMode) => void;
  onToggleInsertDrawer: (tab: CanvasInsertTab) => void;
  onToggleSearch: () => void;
  onToggleLedger: () => void;
  onChangeEvidenceFilter: (filter: CanvasEvidenceStatus | "all") => void;
  onAddNoteNode: () => void;
  onAddZoneNode: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleTheme: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  onExportJson: () => void;
  onRequestImportJson: () => void;
  onSelectBoard: (boardId: string) => void;
  onCreateNewBoard: () => void;
  onCreateBoardFromTemplate: (templateId: CanvasBoardTemplateId) => void;
  onLoadStarterTemplate: () => void;
  onDeleteCurrentBoard: () => void;
}

export const CanvasLeftRail: React.FC<CanvasLeftRailProps> = ({
  isWarm,
  isAuthenticated,
  syncStatus,
  boards,
  activeBoard,
  isRailExpanded,
  isRailPinned,
  railTransition,
  flyoutTransition,
  isBoardMenuOpen,
  isShareFlyoutOpen,
  isRenamingBoard,
  boardTitleDraft,
  toolMode,
  insertDrawer,
  isSearchOpen,
  isLedgerOpen,
  evidenceFilter,
  evidenceCounts,
  canUndo,
  canRedo,
  sharedSnapshots,
  isLoadingSnapshots,
  isPublishingSnapshot,
  revokingSnapshotId,
  copiedSnapshotId,
  onRailMouseEnter,
  onRailMouseLeave,
  onRailFocusCapture,
  onRailBlurCapture,
  onToggleBoardMenu,
  onToggleShareFlyout,
  onPublishSnapshot,
  onCopySnapshotLink,
  onRevokeSnapshot,
  onStartRenameBoard,
  onChangeBoardTitleDraft,
  onCommitRenameBoard,
  onCancelRenameBoard,
  onTogglePinRail,
  onSelectTool,
  onToggleInsertDrawer,
  onToggleSearch,
  onToggleLedger,
  onChangeEvidenceFilter,
  onAddNoteNode,
  onAddZoneNode,
  onUndo,
  onRedo,
  onToggleTheme,
  onExportPng,
  onExportSvg,
  onExportJson,
  onRequestImportJson,
  onSelectBoard,
  onCreateNewBoard,
  onCreateBoardFromTemplate,
  onLoadStarterTemplate,
  onDeleteCurrentBoard,
}) => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const canvasLoginHref = buildLoginRedirectHref(pathname, searchParams, {
    mode: "canvas",
    board: activeBoard.id,
  });

  return (
    <div
      className="absolute left-3 top-3 z-40 flex items-start gap-2.5 pointer-events-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <motion.aside
        layout
        layoutDependency={isRailExpanded}
        transition={railTransition}
        aria-label="Alat Canvas Investigasi"
        data-canvas-scrollable="true"
        onMouseEnter={onRailMouseEnter}
        onMouseLeave={onRailMouseLeave}
        onFocusCapture={onRailFocusCapture}
        onBlurCapture={onRailBlurCapture}
        className={`pointer-events-auto rounded-[10px] border backdrop-blur-md flex flex-col py-2 px-1.5 select-none overflow-x-hidden overflow-y-auto terminal-scroll max-h-[calc(100dvh-80px)] ${
          isRailExpanded ? "w-[216px]" : "w-[52px]"
        } ${
          isWarm
            ? "bg-[#FCFBF7]/94 border-[#D8D1C2] text-[#1D1B18] shadow-[0_12px_32px_rgba(24,22,18,0.12)]"
            : "bg-[#0D121C]/94 border-[#1F2B3E] text-slate-100 shadow-[0_16px_40px_rgba(0,0,0,0.55)]"
        }`}
      >
        {/* 1. Header Papan + Tombol Lock/Minimize Rail */}
        <div className="flex flex-col gap-1">
          {isRenamingBoard ? (
            <div className="flex items-center gap-1 px-0.5">
              <input
                id="canvas-board-title-input"
                name="canvas-board-title"
                type="text"
                autoFocus
                value={boardTitleDraft}
                onChange={(e) => onChangeBoardTitleDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") onCommitRenameBoard();
                  if (e.key === "Escape") onCancelRenameBoard();
                }}
                onBlur={onCommitRenameBoard}
                className={`h-8 flex-1 min-w-0 px-2 rounded-[6px] border text-xs font-medium ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "bg-white border-[#1E7B85] text-[#1D1B18]"
                    : "bg-[#111622] border-[#2DD4BF] text-slate-100"
                }`}
              />
              <button
                type="button"
                onClick={onCommitRenameBoard}
                className={`h-8 w-8 shrink-0 rounded-[6px] bg-[#1E7B85] text-white flex items-center justify-center ${RAIL_FOCUS_RING}`}
                title="Simpan nama papan"
                aria-label="Simpan nama papan"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onToggleBoardMenu}
                className={`relative h-9 flex-1 min-w-0 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-semibold transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  isBoardMenuOpen
                    ? isWarm
                      ? "bg-[#1E7B85]/14 text-[#115E59]"
                      : "bg-[#1E7B85]/22 text-[#2DD4BF]"
                    : isWarm
                      ? "hover:bg-[#EFECE3] text-[#1D1B18]"
                      : "hover:bg-[#161F2E] text-slate-100"
                }`}
                title={`Kelola papan: ${activeBoard.title} (${activeBoard.nodes.length} item)`}
                aria-expanded={isBoardMenuOpen}
                aria-haspopup="dialog"
                aria-label={`Kelola papan ${activeBoard.title}`}
              >
                <span className="relative w-5 h-5 shrink-0 flex items-center justify-center">
                  <FolderKanban className="w-4 h-4 text-[#1E7B85]" aria-hidden="true" />
                  {!isRailExpanded && (
                    <span
                      className={`absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-0.5 rounded-full text-[9px] font-mono font-bold flex items-center justify-center tnum ${
                        isWarm
                          ? "bg-[#1E7B85] text-white"
                          : "bg-[#2DD4BF] text-[#080A0F]"
                      }`}
                    >
                      {activeBoard.nodes.length}
                    </span>
                  )}
                </span>

                <AnimatePresence initial={false}>
                  {isRailExpanded && (
                    <motion.span
                      key="rail-board-label"
                      variants={LABEL_VARIANTS}
                      initial="hidden"
                      animate="visible"
                      exit="exit"
                      transition={flyoutTransition}
                      className="flex-1 min-w-0 flex items-center justify-between gap-1.5"
                    >
                      <span className="truncate text-left">{activeBoard.title}</span>
                      <span className="flex items-center gap-1 shrink-0">
                        <span
                          className={`font-mono text-[10px] tnum px-1.5 py-0.5 rounded-[4px] ${
                            isWarm
                              ? "bg-[#EFECE3] text-[#5C564C]"
                              : "bg-[#172030] text-slate-300"
                          }`}
                        >
                          {activeBoard.nodes.length}
                        </span>
                        <ChevronRight
                          className={`w-3.5 h-3.5 opacity-60 transition-transform ${
                            isBoardMenuOpen ? "rotate-90" : ""
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                    </motion.span>
                  )}
                </AnimatePresence>
              </button>

              {isRailExpanded && (
                <button
                  type="button"
                  onClick={onTogglePinRail}
                  className={`h-9 sm:h-8 w-8 sm:w-7 shrink-0 rounded-[6px] flex items-center justify-center transition-colors ${RAIL_FOCUS_RING} ${
                    isRailPinned
                      ? isWarm
                        ? "bg-[#1E7B85]/14 text-[#1E7B85]"
                        : "bg-[#1E7B85]/22 text-[#2DD4BF]"
                      : isWarm
                        ? "text-[#787165] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                        : "text-slate-400 hover:bg-[#161F2E] hover:text-slate-100"
                  }`}
                  title={
                    isRailPinned
                      ? "Lepas kunci panel samping (otomatis mengecil)"
                      : "Kunci panel samping tetap terbuka"
                  }
                  aria-label={isRailPinned ? "Lepas kunci panel samping" : "Kunci panel samping"}
                >
                  {isRailPinned ? (
                    <PanelLeftClose className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <PanelLeftOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
          )}
          {!isRailExpanded && !isRenamingBoard && (
            <button
              type="button"
              onClick={onTogglePinRail}
              className={`md:hidden h-9 w-full rounded-[7px] flex items-center justify-center transition-colors ${RAIL_FOCUS_RING} ${
                isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                  : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
              }`}
              title="Buka label alat Canvas"
              aria-label="Buka panel alat"
            >
              <PanelLeftOpen className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`} />

        {/* 2. Mode Alat: Geser, Pilih Area (Marquee) & Tali Merah */}
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onSelectTool("select")}
            className={`min-h-[40px] sm:min-h-0 sm:h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              toolMode === "select"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                  : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
            }`}
            title="Mode Geser & Pilih Kartu (tahan Shift+Drag untuk seleksi area)"
            aria-label="Geser"
            aria-pressed={toolMode === "select"}
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <MousePointer2 className="w-4 h-4" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Geser</span>}
          </button>

          <button
            type="button"
            onClick={() => onSelectTool("marquee")}
            className={`min-h-[40px] sm:min-h-0 sm:h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              toolMode === "marquee"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                  : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
            }`}
            title="Mode Pilih Area: seret kotak untuk memilih banyak kartu (ideal di layar sentuh)"
            aria-label="Pilih Area"
            aria-pressed={toolMode === "marquee"}
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <BoxSelect className="w-4 h-4" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Pilih Area</span>}
          </button>

          <button
            type="button"
            onClick={() => onSelectTool("connect")}
            className={`min-h-[40px] sm:min-h-0 sm:h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              toolMode === "connect"
                ? "bg-[#E11D48] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3] hover:text-[#1D1B18]"
                  : "text-slate-300 hover:bg-[#161F2E] hover:text-white"
            }`}
            title="Mode Tali Merah: hubungkan dua kartu"
            aria-label="Tali Merah"
            aria-pressed={toolMode === "connect"}
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <GitBranch className="w-4 h-4" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Tali Merah</span>}
          </button>
        </div>

        <div className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`} />

        {/* 3. Tambah Kartu: Chart, Berita, Catatan, Zona */}
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={() => onToggleInsertDrawer("stock")}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              insertDrawer.open && insertDrawer.tab === "stock"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#2A2723] hover:bg-[#EFECE3]"
                  : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Mini-Chart Saham BEI"
            aria-label="Tambah Chart"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <TrendingUp
                className={`w-4 h-4 ${
                  insertDrawer.open && insertDrawer.tab === "stock"
                    ? "text-white"
                    : "text-[#1E7B85]"
                }`}
                aria-hidden="true"
              />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Chart</span>}
          </button>

          <button
            type="button"
            onClick={() => onToggleInsertDrawer("news")}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              insertDrawer.open && insertDrawer.tab === "news"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#2A2723] hover:bg-[#EFECE3]"
                  : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Kliping Berita Live"
            aria-label="Tambah Berita"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Newspaper
                className={`w-4 h-4 ${
                  insertDrawer.open && insertDrawer.tab === "news"
                    ? "text-white"
                    : "text-amber-600"
                }`}
                aria-hidden="true"
              />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Berita</span>}
          </button>

          <button
            type="button"
            onClick={() => onToggleInsertDrawer("macro")}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              insertDrawer.open && insertDrawer.tab === "macro"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#2A2723] hover:bg-[#EFECE3]"
                  : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Kartu Makro Pulse Live (US 10Y, DXY, Brent, IHSG)"
            aria-label="Tambah Makro"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Activity
                className={`w-4 h-4 ${
                  insertDrawer.open && insertDrawer.tab === "macro"
                    ? "text-white"
                    : "text-cyan-500"
                }`}
                aria-hidden="true"
              />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Makro</span>}
          </button>

          <button
            type="button"
            onClick={() => onToggleInsertDrawer("video")}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              insertDrawer.open && insertDrawer.tab === "video"
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#2A2723] hover:bg-[#EFECE3]"
                  : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Kliping Video FT Desk (CNBC ID / IDX Channel)"
            aria-label="Tambah Video"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Video
                className={`w-4 h-4 ${
                  insertDrawer.open && insertDrawer.tab === "video"
                    ? "text-white"
                    : "text-rose-500"
                }`}
                aria-hidden="true"
              />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Video</span>}
          </button>

          <button
            type="button"
            onClick={onAddNoteNode}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#2A2723] hover:bg-[#EFECE3]"
                : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Catatan Tesis"
            aria-label="Tambah Catatan"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <StickyNote className="w-4 h-4 text-amber-500" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Catatan</span>}
          </button>

          <button
            type="button"
            onClick={onAddZoneNode}
            className={`h-9 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#2A2723] hover:bg-[#EFECE3]"
                : "text-slate-200 hover:bg-[#161F2E]"
            }`}
            title="Tambah Zona Pengelompokan"
            aria-label="Tambah Zona"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <SquareDashed className="w-4 h-4 text-slate-500" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">+ Zona</span>}
          </button>
        </div>

        <div className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`} />

        {/* 3B. Filter Bukti 1-Klik (tinggi header tetap konsisten agar tombol di bawah tidak bergeser saat rail melebar) */}
        <div className="flex flex-col gap-1" role="group" aria-label="Filter status bukti">
          <div className="h-4 px-2 flex items-center justify-between text-[9.5px] font-mono uppercase tracking-wider opacity-70">
            <span>{isRailExpanded ? "Filter Bukti" : "Bukti"}</span>
            {isRailExpanded && evidenceFilter !== "all" && (
              <button
                type="button"
                onClick={() => onChangeEvidenceFilter("all")}
                className="text-[#1E7B85] hover:underline normal-case font-sans font-semibold"
              >
                Reset
              </button>
            )}
          </div>

          {CANVAS_EVIDENCE_STATUSES.map((status) => {
            const ui = EVIDENCE_UI_META[status];
            const active = evidenceFilter === status;
            const count = evidenceCounts[status] ?? 0;

            return (
              <button
                key={status}
                type="button"
                onClick={() => onChangeEvidenceFilter(active ? "all" : status)}
                aria-pressed={active}
                title={`Filter ${ui.label} (${count}) — klik lagi untuk tampilkan semua`}
                aria-label={`Filter ${ui.label} (${count})`}
                className={`h-8 px-2 rounded-[7px] border flex items-center gap-2 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
                  active
                    ? isWarm
                      ? ui.filterActiveWarm
                      : ui.filterActiveDark
                    : isWarm
                    ? "border-transparent text-[#4D473E] hover:bg-[#EFECE3]"
                    : "border-transparent text-slate-300 hover:bg-[#161F2E]"
                }`}
              >
                <span className="w-5 h-5 shrink-0 flex items-center justify-center font-mono text-xs font-bold">
                  {ui.symbol}
                </span>
                {isRailExpanded && (
                  <span className="flex-1 min-w-0 flex items-center justify-between gap-1">
                    <span className="truncate">{ui.shortLabel}</span>
                    <span className="font-mono text-[10px] opacity-75 tnum">{count}</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className={`my-2 h-px w-full ${isWarm ? "bg-[#E6E0D2]" : "bg-[#1C2536]"}`} />

        {/* 4. Utilitas Meja: Ledger, Cari Kartu, Undo, Redo, Tema, Ekspor PNG/SVG/JSON */}
        <div className="flex flex-col gap-1">
          <button
            type="button"
            onClick={onToggleLedger}
            aria-pressed={isLedgerOpen}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isLedgerOpen
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3]"
                  : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Buka The Ledger — Kronologi & Lintas-Ticker (L)"
            aria-label="The Ledger"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <ScrollText className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">The Ledger</span>}
          </button>

          <button
            type="button"
            onClick={onToggleSearch}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isSearchOpen
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3]"
                  : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Cari & lompat ke kartu di papan ini (Ctrl+F atau /)"
            aria-label="Cari di Papan"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Cari Kartu</span>}
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden disabled:opacity-35 ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Batalkan perubahan terakhir (Ctrl+Z)"
            aria-label="Undo"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Undo</span>}
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden disabled:opacity-35 ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Ulangi perubahan yang dibatalkan (Ctrl+Shift+Z / Ctrl+Y)"
            aria-label="Redo"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Redo</span>}
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Ganti tema meja Canvas (Warm Desk / Obsidian)"
            aria-label={isWarm ? "Ganti ke tema Obsidian" : "Ganti ke tema Warm Desk"}
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              {isWarm ? (
                <Moon className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              )}
            </span>
            {isRailExpanded && (
              <span className="whitespace-nowrap">{isWarm ? "Obsidian" : "Warm Desk"}</span>
            )}
          </button>

          <button
            type="button"
            onClick={onExportPng}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Ekspor gambar papan resolusi tinggi (.png)"
            aria-label="Ekspor PNG"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <ImageDown className="w-3.5 h-3.5 text-[#1E7B85]" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Ekspor PNG</span>}
          </button>

          <button
            type="button"
            onClick={onExportSvg}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Ekspor vektor papan (.svg)"
            aria-label="Ekspor SVG"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Ekspor SVG</span>}
          </button>

          <button
            type="button"
            onClick={onExportJson}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Ekspor papan ke file .json"
            aria-label="Ekspor JSON"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Ekspor JSON</span>}
          </button>

          <button
            type="button"
            onClick={onRequestImportJson}
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isWarm
                ? "text-[#4D473E] hover:bg-[#EFECE3]"
                : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Impor papan dari file .json"
            aria-label="Impor JSON"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Impor JSON</span>}
          </button>

          <button
            type="button"
            onClick={onToggleShareFlyout}
            aria-expanded={isShareFlyoutOpen}
            aria-haspopup="dialog"
            className={`h-8 px-2 rounded-[7px] flex items-center gap-2.5 text-xs font-medium transition-colors overflow-hidden ${RAIL_FOCUS_RING} ${
              isShareFlyoutOpen
                ? "bg-[#1E7B85] text-white shadow-sm"
                : isWarm
                  ? "text-[#4D473E] hover:bg-[#EFECE3]"
                  : "text-slate-300 hover:bg-[#161F2E]"
            }`}
            title="Bagikan tautan snapshot read-only"
            aria-label="Bagikan Snapshot"
          >
            <span className="w-5 h-5 shrink-0 flex items-center justify-center">
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            </span>
            {isRailExpanded && <span className="whitespace-nowrap">Bagikan</span>}
          </button>
        </div>
      </motion.aside>

      {/* BOARD MANAGER FLYOUT — Sibling di samping kanan rail, 100% bebas clipping & scrollbar terisolasi */}
      <AnimatePresence>
        {isBoardMenuOpen && (
          <motion.div
            key="board-manager-flyout"
            role="dialog"
            aria-label="Kelola Papan Investigasi"
            data-canvas-scrollable="true"
            variants={FLYOUT_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={flyoutTransition}
            className={`pointer-events-auto w-[min(272px,calc(100vw-88px))] max-h-[calc(100vh-92px)] rounded-[10px] border shadow-2xl overflow-hidden flex flex-col text-xs ${
              isWarm
                ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
                : "bg-[#111622] border-[#233044] text-slate-100"
            }`}
          >
            <div
              className={`px-3 py-2.5 border-b flex items-center justify-between text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                isWarm
                  ? "bg-[#F4F0E6] border-[#E4DEC9] text-[#6B6456]"
                  : "bg-[#0B0F17] border-[#1C2536] text-slate-400"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {isAuthenticated && (
                  <Cloud
                    className={`w-3 h-3 ${
                      syncStatus === "error"
                        ? "text-rose-500"
                        : syncStatus === "saving"
                          ? "text-amber-500 animate-pulse"
                          : "text-[#1E7B85]"
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isAuthenticated ? "Papan Cloud" : "Papan Lokal"} ({boards.length}/
                  {MAX_CANVAS_BOARDS})
                </span>
              </span>
              <button
                type="button"
                onClick={onStartRenameBoard}
                className={`text-[#1E7B85] hover:underline font-sans normal-case font-semibold rounded px-1 ${RAIL_FOCUS_RING}`}
              >
                Ubah Nama
              </button>
            </div>

            <div
              className="max-h-52 overflow-y-auto py-1"
              style={{ colorScheme: isWarm ? "light" : "dark" }}
            >
              {boards.map((board) => {
                const isActive = board.id === activeBoard.id;
                return (
                  <button
                    key={board.id}
                    type="button"
                    onClick={() => onSelectBoard(board.id)}
                    title={board.title}
                    className={`w-full px-3 py-2 flex items-center justify-between text-left transition-colors ${RAIL_FOCUS_RING} ${
                      isActive
                        ? isWarm
                          ? "bg-[#1E7B85]/12 text-[#115E59] font-semibold"
                          : "bg-[#1E7B85]/20 text-[#2DD4BF] font-semibold"
                        : isWarm
                          ? "hover:bg-[#F3EFE4]"
                          : "hover:bg-[#172030]"
                    }`}
                  >
                    <span className="truncate pr-2">{board.title}</span>
                    <span className="font-mono text-[10px] opacity-70 shrink-0 tnum">
                      {board.nodes.length} item
                    </span>
                  </button>
                );
              })}
            </div>

            <div
              className={`p-1.5 border-t space-y-1 shrink-0 ${
                isWarm ? "border-[#E4DEC9] bg-[#F8F5EC]" : "border-[#1C2536] bg-[#0B0F17]"
              }`}
            >
              <button
                type="button"
                onClick={onCreateNewBoard}
                disabled={boards.length >= MAX_CANVAS_BOARDS}
                className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors disabled:opacity-40 ${RAIL_FOCUS_RING} ${
                  isWarm ? "hover:bg-[#ECE7DA]" : "hover:bg-[#172030]"
                }`}
              >
                <FilePlus2 className="w-3.5 h-3.5 text-[#1E7B85] shrink-0" aria-hidden="true" />
                <span>
                  {boards.length >= MAX_CANVAS_BOARDS
                    ? `Slot Papan Penuh (${MAX_CANVAS_BOARDS}/${MAX_CANVAS_BOARDS})`
                    : "+ Papan Investigasi Baru"}
                </span>
              </button>

              {/* Multi-Board Quick Templates BEI */}
              <div
                className={`px-2 pt-1.5 pb-1 border-t ${
                  isWarm ? "border-[#E4DEC9]" : "border-[#1C2536]"
                }`}
              >
                <p
                  className={`text-[9.5px] font-mono uppercase tracking-wider mb-1 flex items-center gap-1 ${
                    isWarm ? "text-[#6B6456]" : "text-slate-400"
                  }`}
                >
                  <LayoutTemplate className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                  <span>Template Cepat BEI</span>
                </p>
                <div className="grid grid-cols-1 gap-0.5">
                  {CANVAS_BOARD_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      disabled={boards.length >= MAX_CANVAS_BOARDS}
                      onClick={() => onCreateBoardFromTemplate(tpl.id)}
                      title={tpl.subtitle}
                      className={`w-full px-2 py-1.5 rounded-[5px] text-left transition-colors disabled:opacity-40 ${RAIL_FOCUS_RING} ${
                        isWarm ? "hover:bg-[#ECE7DA]" : "hover:bg-[#172030]"
                      }`}
                    >
                      <div className="font-medium text-[11px] truncate">{tpl.title}</div>
                      <div
                        className={`text-[9.5px] truncate ${
                          isWarm ? "text-[#6B6456]" : "text-slate-400"
                        }`}
                      >
                        {tpl.subtitle}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onLoadStarterTemplate}
                className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors ${RAIL_FOCUS_RING} ${
                  isWarm ? "hover:bg-[#ECE7DA]" : "hover:bg-[#172030]"
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5 text-amber-600 shrink-0" aria-hidden="true" />
                <span>Muat Template Contoh</span>
              </button>
              <button
                type="button"
                onClick={onDeleteCurrentBoard}
                className={`w-full px-2.5 py-2 rounded-[6px] flex items-center gap-2 transition-colors ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "text-rose-700 hover:bg-rose-50"
                    : "text-rose-400 hover:bg-rose-950/40"
                }`}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{boards.length > 1 ? "Hapus Papan Ini" : "Bersihkan Papan"}</span>
              </button>
            </div>
          </motion.div>
        )}

        {/* SHARE SNAPSHOT FLYOUT — Sibling bebas clipping untuk publikasi tautan read-only */}
        {isShareFlyoutOpen && (
          <motion.div
            key="share-snapshot-flyout"
            role="dialog"
            aria-label="Bagikan Snapshot Read-Only"
            data-canvas-scrollable="true"
            variants={FLYOUT_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={flyoutTransition}
            className={`pointer-events-auto w-[min(300px,calc(100vw-88px))] max-h-[calc(100vh-92px)] rounded-[10px] border shadow-2xl overflow-hidden flex flex-col text-xs ${
              isWarm
                ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
                : "bg-[#111622] border-[#233044] text-slate-100"
            }`}
          >
            <div
              className={`px-3 py-2.5 border-b flex items-center justify-between text-[10px] font-mono uppercase tracking-wider shrink-0 ${
                isWarm
                  ? "bg-[#F4F0E6] border-[#E4DEC9] text-[#6B6456]"
                  : "bg-[#0B0F17] border-[#1C2536] text-slate-400"
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                <Share2 className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                <span>Bagikan Snapshot</span>
              </span>
              <span className="font-mono text-[9.5px] opacity-75">Read-Only</span>
            </div>

            <div className="p-3 space-y-3 overflow-y-auto">
              {!isAuthenticated ? (
                <div className="space-y-2.5">
                  <p
                    className={`text-[11px] leading-relaxed ${
                      isWarm ? "text-[#5C564C]" : "text-slate-300"
                    }`}
                  >
                    Masuk ke akun gratis untuk menerbitkan tautan snapshot papan investigasi ke
                    cloud agar bisa dilihat atau disalin oleh orang lain.
                  </p>
                  <Link
                    href={canvasLoginHref}
                    className="w-full px-3 py-2 rounded-[6px] bg-[#1E7B85] hover:bg-[#17646D] text-white font-semibold flex items-center justify-center gap-1.5 transition"
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Masuk untuk Bagikan Link</span>
                  </Link>
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={onExportPng}
                      className={`px-2 py-1.5 rounded-[5px] border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                        isWarm
                          ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                          : "bg-[#0B0F17] border-[#233044] hover:bg-[#172030]"
                      }`}
                    >
                      <ImageDown className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                      <span>Ekspor PNG</span>
                    </button>
                    <button
                      type="button"
                      onClick={onExportJson}
                      className={`px-2 py-1.5 rounded-[5px] border text-[11px] font-medium flex items-center justify-center gap-1 transition ${
                        isWarm
                          ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                          : "bg-[#0B0F17] border-[#233044] hover:bg-[#172030]"
                      }`}
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      <span>Ekspor JSON</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <p
                      className={`text-[11px] leading-relaxed ${
                        isWarm ? "text-[#5C564C]" : "text-slate-300"
                      }`}
                    >
                      Buat salinan read-only untuk papan{" "}
                      <span className="font-semibold">{activeBoard.title}</span> (
                      {activeBoard.nodes.length} kartu).
                    </p>
                    <button
                      type="button"
                      disabled={isPublishingSnapshot || activeBoard.nodes.length === 0}
                      onClick={onPublishSnapshot}
                      className="w-full px-3 py-2 rounded-[6px] bg-[#1E7B85] hover:bg-[#17646D] text-white font-semibold flex items-center justify-center gap-1.5 transition disabled:opacity-50"
                    >
                      {isPublishingSnapshot ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {isPublishingSnapshot
                          ? "Menerbitkan Snapshot..."
                          : "Buat Tautan Read-Only"}
                      </span>
                    </button>
                  </div>

                  <div
                    className={`pt-2 border-t space-y-1.5 ${
                      isWarm ? "border-[#E4DEC9]" : "border-[#1C2536]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-wider opacity-75">
                      <span>Tautan Aktif ({sharedSnapshots.length}/20)</span>
                      {isLoadingSnapshots && (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      )}
                    </div>

                    {sharedSnapshots.length === 0 && !isLoadingSnapshots ? (
                      <p
                        className={`text-[10.5px] py-2 ${
                          isWarm ? "text-[#787165]" : "text-slate-500"
                        }`}
                      >
                        Belum ada tautan snapshot yang diterbitkan.
                      </p>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-1.5 pr-0.5">
                        {sharedSnapshots.map((snap) => (
                          <div
                            key={snap.id}
                            className={`rounded-[6px] border p-2 space-y-1.5 ${
                              isWarm
                                ? "bg-[#F8F5EC] border-[#E4DEC9]"
                                : "bg-[#0B0F17] border-[#1C2536]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-semibold text-[11px] truncate">{snap.title}</p>
                                <p
                                  className={`text-[9.5px] font-mono tnum ${
                                    isWarm ? "text-[#6B6456]" : "text-slate-400"
                                  }`}
                                >
                                  {snap.nodeCount} kartu · /canvas/share/{snap.id}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onCopySnapshotLink(snap.id)}
                                className={`flex-1 px-2 py-1 rounded-[4px] border text-[10.5px] font-medium flex items-center justify-center gap-1 transition ${
                                  copiedSnapshotId === snap.id
                                    ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                                    : isWarm
                                      ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                                      : "bg-[#111622] border-[#253247] hover:bg-[#192334]"
                                }`}
                              >
                                {copiedSnapshotId === snap.id ? (
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                ) : (
                                  <Copy className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>
                                  {copiedSnapshotId === snap.id ? "Tersalin" : "Salin Link"}
                                </span>
                              </button>
                              <Link
                                href={`/canvas/share/${snap.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Buka pratinjau snapshot di tab baru"
                                className={`p-1.5 rounded-[4px] border transition ${
                                  isWarm
                                    ? "bg-white border-[#D8D1C2] hover:bg-[#EFECE3]"
                                    : "bg-[#111622] border-[#253247] hover:bg-[#192334]"
                                }`}
                              >
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </Link>
                              <button
                                type="button"
                                disabled={revokingSnapshotId === snap.id}
                                onClick={() => onRevokeSnapshot(snap.id)}
                                title="Cabut tautan snapshot ini"
                                aria-label={`Cabut snapshot ${snap.title}`}
                                className={`p-1.5 rounded-[4px] border transition disabled:opacity-50 ${
                                  isWarm
                                    ? "bg-white border-[#D8D1C2] text-rose-700 hover:bg-rose-50"
                                    : "bg-[#111622] border-[#253247] text-rose-400 hover:bg-rose-950/40"
                                }`}
                              >
                                <Trash2 className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

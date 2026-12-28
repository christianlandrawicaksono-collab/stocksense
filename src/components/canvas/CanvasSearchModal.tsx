"use client";

import React, { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  Newspaper,
  Search,
  StickyNote,
  TrendingUp,
  Video,
  X,
} from "lucide-react";
import type { CanvasNode } from "@/lib/research-canvas";
import { useDialogFocusTrap } from "./useDialogFocusTrap";

interface CanvasSearchModalProps {
  isOpen: boolean;
  isWarm: boolean;
  shouldReduceMotion: boolean;
  query: string;
  results: CanvasNode[];
  onChangeQuery: (value: string) => void;
  onFocusNode: (node: CanvasNode) => void;
  onClose: () => void;
}

export const CanvasSearchModal: React.FC<CanvasSearchModalProps> = ({
  isOpen,
  isWarm,
  shouldReduceMotion,
  query,
  results,
  onChangeQuery,
  onFocusNode,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useDialogFocusTrap({
    isOpen,
    containerRef: dialogRef,
    initialFocusRef: searchInputRef,
    onEscape: (event) => {
      event.preventDefault();
      onClose();
    },
  });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          ref={dialogRef}
          tabIndex={-1}
          key="canvas-inboard-search"
          data-canvas-scrollable="true"
          onPointerDown={(e) => e.stopPropagation()}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={{ duration: 0.16 }}
          role="dialog"
          aria-modal="true"
          aria-label="Cari kartu di papan Canvas"
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-50 w-[min(420px,calc(100vw-88px))] rounded-[8px] border shadow-2xl overflow-hidden ${
            isWarm
              ? "bg-[#FCFBF7] border-[#D8D1C2] text-[#1D1B18]"
              : "bg-[#111622] border-[#253349] text-slate-100"
          }`}
        >
          <div
            className={`px-3 py-2 border-b flex items-center gap-2 ${
              isWarm ? "border-[#E6E0D2]" : "border-[#1E2A3C]"
            }`}
          >
            <Search className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
            <input
              ref={searchInputRef}
              id="canvas-inboard-search-input"
              name="canvasInboardSearch"
              type="text"
              value={query}
              onChange={(e) => onChangeQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results.length > 0) {
                  e.preventDefault();
                  onFocusNode(results[0]);
                }
              }}
              placeholder="Cari kode saham, berita, makro, atau catatan di papan ini..."
              className="flex-1 bg-transparent text-xs focus:outline-none placeholder:opacity-50"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup pencarian papan"
              className="p-1 rounded hover:bg-current/10"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="max-h-[260px] overflow-y-auto terminal-scroll divide-y divide-current/10">
            {results.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs opacity-60">
                Tidak ada kartu yang cocok di papan ini.
              </div>
            ) : (
              results.map((node) => {
                const icon =
                  node.type === "stock" ? (
                    <TrendingUp className="w-3.5 h-3.5 text-[#1E7B85] shrink-0" />
                  ) : node.type === "news" ? (
                    <Newspaper className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  ) : node.type === "macro" ? (
                    <Activity className="w-3.5 h-3.5 text-cyan-500 shrink-0" />
                  ) : node.type === "video" ? (
                    <Video className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                  ) : (
                    <StickyNote className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  );
                const primary =
                  node.type === "stock"
                    ? `${node.ticker} · ${node.name}`
                    : node.type === "macro"
                      ? `${node.symbol} · ${node.name}`
                      : node.type === "news" || node.type === "video" || node.type === "note"
                        ? node.title
                        : "";
                const secondary =
                  node.type === "stock"
                    ? node.sector
                    : node.type === "news"
                      ? `${node.publisher} · ${node.publishedWib}`
                      : node.type === "macro"
                        ? "Makro Pulse"
                        : node.type === "video"
                          ? node.channelName
                          : "Catatan Tesis";

                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => onFocusNode(node)}
                    className={`w-full px-3 py-2 flex items-center gap-2.5 text-left text-xs transition ${
                      isWarm ? "hover:bg-[#F3EFE4]" : "hover:bg-[#172133]"
                    }`}
                  >
                    {icon}
                    <div className="min-w-0 flex-1">
                      <div className="font-medium truncate">{primary}</div>
                      <div className="text-[10px] opacity-60 truncate">{secondary}</div>
                    </div>
                    <span className="font-mono text-[9.5px] opacity-50 shrink-0">Fokus ↵</span>
                  </button>
                );
              })
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

"use client";

import React from "react";
import { AnimatePresence, motion, type Transition } from "framer-motion";
import { Maximize2, Minus, Plus, X } from "lucide-react";
import {
  CANVAS_BOARD_TEMPLATES,
  type CanvasBoardTemplateId,
  type CanvasNode,
} from "@/lib/research-canvas";
import { RAIL_FOCUS_RING, TOAST_VARIANTS, type CanvasToastState } from "./canvasConstants";

export interface CanvasMinimapProjection {
  mapW: number;
  mapH: number;
  scale: number;
  offsetX: number;
  offsetY: number;
  viewportRect: { x: number; y: number; w: number; h: number };
}

interface CanvasOverlaysAndMinimapProps {
  isWarm: boolean;
  nodes: CanvasNode[];
  zoom: number;
  connectSourceNodeId: string | null;
  draggingZoneChildCount: number;
  statusToast: CanvasToastState | null;
  canUndo: boolean;
  flyoutTransition: Transition;
  minimapData: CanvasMinimapProjection;
  onLoadStarterTemplate: () => void;
  onCreateBoardFromTemplate: (templateId: CanvasBoardTemplateId) => void;
  onOpenStockInsert: () => void;
  onCancelConnect: () => void;
  onUndo: () => void;
  onMinimapClick: (e: React.MouseEvent<HTMLDivElement>) => void;
  onStepZoom: (factor: number) => void;
  onResetZoom: () => void;
  onFitAll: () => void;
}

export const CanvasOverlaysAndMinimap: React.FC<CanvasOverlaysAndMinimapProps> = ({
  isWarm,
  nodes,
  zoom,
  connectSourceNodeId,
  draggingZoneChildCount,
  statusToast,
  canUndo,
  flyoutTransition,
  minimapData,
  onLoadStarterTemplate,
  onCreateBoardFromTemplate,
  onOpenStockInsert,
  onCancelConnect,
  onUndo,
  onMinimapClick,
  onStepZoom,
  onResetZoom,
  onFitAll,
}) => {
  return (
    <>
      {/* Empty State saat papan kosong */}
      {nodes.length === 0 && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
          <div
            className={`pointer-events-auto max-w-md w-full rounded-[4px] border p-6 text-center space-y-3 shadow-xl ${
              isWarm
                ? "bg-[#FCFBF7]/95 border-[#DDD7C9]"
                : "bg-[#111622]/95 border-[#223045]"
            }`}
          >
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#2DD4BF]">
              Meja Investigasi Kosong
            </p>
            <h2 className="text-base font-semibold">Mulai rangkai benang merah riset pasar</h2>
            <p
              className={`text-xs leading-relaxed ${
                isWarm ? "text-[#5C564C]" : "text-slate-400"
              }`}
            >
              Tambahkan kliping berita, mini-chart saham BEI, dan catatan tesis — lalu tarik dari
              pin merah di atas kartu untuk menghubungkannya.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={onLoadStarterTemplate}
                className="px-3 py-1.5 rounded-[3px] bg-[#1E7B85] hover:bg-[#186870] text-white text-xs font-medium transition"
              >
                Muat Contoh Investigasi
              </button>
              <button
                type="button"
                onClick={onOpenStockInsert}
                className={`px-3 py-1.5 rounded-[3px] border text-xs font-medium transition ${
                  isWarm
                    ? "bg-white hover:bg-[#F3EFE4] border-[#D8D1C2]"
                    : "bg-[#0D131E] hover:bg-[#172030] border-[#253247]"
                }`}
              >
                + Tambah Chart Saham
              </button>
            </div>
            <div
              className={`pt-3 mt-1 border-t ${
                isWarm ? "border-[#E6E0D2]" : "border-[#1C2536]"
              }`}
            >
              <p
                className={`font-mono text-[9.5px] uppercase tracking-wider mb-1.5 ${
                  isWarm ? "text-[#6B6456]" : "text-slate-400"
                }`}
              >
                Atau buka Template Cepat BEI:
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5">
                {CANVAS_BOARD_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => onCreateBoardFromTemplate(tpl.id)}
                    title={tpl.subtitle}
                    className={`px-2 py-1 rounded-[3px] border text-[11px] font-medium transition ${
                      isWarm
                        ? "bg-white hover:bg-[#EFECE3] border-[#D8D1C2] text-[#1D1B18]"
                        : "bg-[#0D131E] hover:bg-[#172030] border-[#253247] text-slate-200"
                    }`}
                  >
                    {tpl.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Active Connect Banner */}
      {connectSourceNodeId && (
        <div
          data-edge-ui="true"
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full bg-[#E11D48] text-white text-xs font-medium shadow-xl flex items-center gap-2"
        >
          <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
          <span>Pilih pin atau kartu tujuan untuk menarik tali merah</span>
          <button
            type="button"
            onClick={onCancelConnect}
            className="ml-1 rounded-full p-0.5 hover:bg-white/20"
            aria-label="Batalkan sambung tali"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Zone Group-Drag Indicator */}
      {draggingZoneChildCount > 0 && (
        <div
          className={`pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-full border text-[11px] font-medium shadow-lg flex items-center gap-1.5 ${
            isWarm
              ? "bg-[#FCFBF7]/95 border-[#D8D1C2] text-[#1D1B18]"
              : "bg-[#111622]/95 border-[#253349] text-slate-100"
          }`}
        >
          <span className="w-2 h-2 rounded-full bg-[#1E7B85]" />
          <span>
            Zona + {draggingZoneChildCount} kartu ikut · tahan{" "}
            <kbd className="font-mono font-semibold">Alt</kbd> untuk bingkai saja
          </span>
        </div>
      )}

      {/* Toast feedback ringan dengan tombol Urungkan (Undo) inline untuk aksi destruktif */}
      <AnimatePresence>
        {statusToast && (
          <motion.div
            key="canvas-status-toast"
            role="status"
            variants={TOAST_VARIANTS}
            initial="hidden"
            animate="visible"
            exit="exit"
            transition={flyoutTransition}
            onPointerDown={(e) => e.stopPropagation()}
            className={`pointer-events-auto absolute ${
              connectSourceNodeId ? "top-14" : "top-3"
            } left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-full border text-xs shadow-lg whitespace-nowrap flex items-center gap-2.5 ${
              isWarm
                ? "bg-[#FCFBF7]/96 border-[#D8D1C2] text-[#2A2723]"
                : "bg-[#111622]/96 border-[#253349] text-slate-200"
            }`}
          >
            <span>{statusToast.message}</span>
            {statusToast.canUndo && canUndo && (
              <button
                type="button"
                onClick={onUndo}
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold transition-colors ${RAIL_FOCUS_RING} ${
                  isWarm
                    ? "bg-[#1E7B85] hover:bg-[#17646D] text-white"
                    : "bg-[#2DD4BF] hover:bg-[#14B8A6] text-[#080A0F]"
                }`}
              >
                Urungkan
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom-Left Subtle Keyboard Hint */}
      <div
        className={`hidden md:flex items-center gap-3 absolute bottom-3 left-[76px] z-20 px-2.5 py-1 rounded-[5px] border text-[10px] font-mono ${
          isWarm
            ? "bg-[#FAF8F2]/88 border-[#DDD7C9] text-[#6B6456]"
            : "bg-[#0B0F17]/82 border-[#1A2230] text-slate-400"
        }`}
      >
        <span>Seret latar: Geser</span>
        <span>•</span>
        <span>Scroll: Zoom</span>
        <span>•</span>
        <span>Tarik pin merah: Sambung tali</span>
      </div>

      {/* Bottom-Right Minimap & Zoom Controls */}
      <div className="absolute bottom-3 right-3 z-30 flex flex-col items-end gap-2">
        {/* Minimap (desktop & tablet) */}
        <div
          onClick={onMinimapClick}
          title="Klik minimap untuk loncat ke area papan"
          className={`hidden sm:block relative rounded-[4px] border overflow-hidden cursor-pointer shadow-xl ${
            isWarm
              ? "bg-[#FAF8F2]/92 border-[#D8D1C2]"
              : "bg-[#0B0F17]/92 border-[#1F2A3C]"
          }`}
          style={{ width: minimapData.mapW, height: minimapData.mapH }}
        >
          {nodes.map((n) => {
            const x = n.x * minimapData.scale + minimapData.offsetX;
            const y = n.y * minimapData.scale + minimapData.offsetY;
            const w = Math.max(4, n.width * minimapData.scale);
            const h = Math.max(
              3,
              (n.type === "zone" ? n.height : n.type === "stock" ? 220 : 185) * minimapData.scale
            );
            const colorClass =
              n.type === "zone"
                ? isWarm
                  ? "border border-[#1E7B85]/50 bg-[#1E7B85]/10"
                  : "border border-[#2DD4BF]/40 bg-[#2DD4BF]/10"
                : n.type === "stock"
                  ? "bg-[#2DD4BF]/80"
                  : n.type === "news"
                    ? "bg-[#E11D48]/80"
                    : "bg-amber-400/80";
            return (
              <div
                key={`mm-${n.id}`}
                className={`absolute rounded-[1px] ${colorClass}`}
                style={{ left: x, top: y, width: w, height: h }}
              />
            );
          })}

          {/* Viewport frame indicator */}
          <div
            className="absolute border border-[#2DD4BF] bg-[#2DD4BF]/10 pointer-events-none"
            style={{
              left: minimapData.viewportRect.x,
              top: minimapData.viewportRect.y,
              width: Math.max(12, minimapData.viewportRect.w),
              height: Math.max(10, minimapData.viewportRect.h),
            }}
          />
        </div>

        {/* Zoom Pill + Fit All */}
        <div
          className={`flex items-center rounded-[4px] border shadow-lg overflow-hidden text-xs font-mono tnum ${
            isWarm
              ? "bg-[#FAF8F2]/95 border-[#D8D1C2] text-[#2A2723]"
              : "bg-[#0B0F17]/95 border-[#1F2A3C] text-slate-200"
          }`}
        >
          <button
            type="button"
            onClick={() => onStepZoom(0.88)}
            className={`h-8 w-8 flex items-center justify-center transition ${
              isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#172030]"
            }`}
            title="Perkecil"
            aria-label="Zoom out"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onResetZoom}
            className={`h-8 px-2 text-[11px] border-x transition ${
              isWarm
                ? "border-[#DDD7C9] hover:bg-[#EFECE3]"
                : "border-[#1F2A3C] hover:bg-[#172030]"
            }`}
            title="Reset zoom 100%"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => onStepZoom(1.14)}
            className={`h-8 w-8 flex items-center justify-center transition ${
              isWarm ? "hover:bg-[#EFECE3]" : "hover:bg-[#172030]"
            }`}
            title="Perbesar"
            aria-label="Zoom in"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onFitAll}
            className={`h-8 px-2.5 border-l flex items-center gap-1 font-sans text-[11px] font-medium transition ${
              isWarm
                ? "border-[#DDD7C9] hover:bg-[#EFECE3]"
                : "border-[#1F2A3C] hover:bg-[#172030]"
            }`}
            title="Sesuaikan tampilan ke semua kartu"
          >
            <Maximize2 className="w-3 h-3 text-[#2DD4BF]" />
            <span>Fit All</span>
          </button>
        </div>
      </div>
    </>
  );
};

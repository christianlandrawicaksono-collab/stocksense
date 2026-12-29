"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatDesimal, formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import type { SectorHeatmapGroup } from "@/lib/market-overview";
import {
  buildSectorTreemapLayout,
  getHeatmapCanvasColors,
  hitTestSectorTreemap,
  type SectorTreemapTileRect,
} from "@/lib/treemap";
import { useHoveredTicker, useSetHoveredTicker } from "./TerminalHoverLinkContext";

interface SectorTreemapCanvasProps {
  sectorGroups: SectorHeatmapGroup[];
  onSelectStock: (ticker: string) => void;
  height?: number;
  compact?: boolean;
}

interface HoverState {
  tileRect: SectorTreemapTileRect;
  pointerX: number;
  pointerY: number;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (maxWidth <= 0) return "";
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return trimmed.length > 1 ? `${trimmed}…` : "";
}

/**
 * 60 FPS Canvas 2D Squarified IDX Sector Treemap Heatmap.
 * Tile area reflects market cap / weight; diverging color reflects 1D % change.
 */
export const SectorTreemapCanvas: React.FC<SectorTreemapCanvasProps> = ({
  sectorGroups,
  onSelectStock,
  height = 320,
  compact = false,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(compact ? 360 : 520);
  const [hoverState, setHoverState] = useState<HoverState | null>(null);
  const externalHoveredTicker = useHoveredTicker();
  const setExternalHoveredTicker = useSetHoveredTicker();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.round(el.clientWidth);
      if (next > 0) {
        setCanvasWidth((prev) => (prev === next ? prev : next));
      }
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const layout = useMemo(
    () =>
      buildSectorTreemapLayout(sectorGroups, canvasWidth, height, {
        outerPadding: compact ? 3 : 4,
        sectorGap: compact ? 3 : 4,
        sectorHeaderHeight: compact ? 16 : 18,
        tileGap: compact ? 1.5 : 2,
      }),
    [sectorGroups, canvasWidth, height, compact]
  );

  const hoveredTicker = hoverState?.tileRect.tile.ticker ?? externalHoveredTicker;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvasWidth <= 0 || height <= 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(canvasWidth * dpr);
    const targetH = Math.round(height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Matte Obsidian canvas backdrop
    ctx.fillStyle = "#080A0F";
    ctx.fillRect(0, 0, canvasWidth, height);

    const monoFont =
      'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace';
    const sansFont = "system-ui, -apple-system, BlinkMacSystemFont, sans-serif";

    // Draw sector containers & headers
    for (const group of layout.groups) {
      drawRoundedRect(ctx, group.x, group.y, group.w, group.h, 5);
      ctx.fillStyle = "#0D121B";
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.075)";
      ctx.stroke();

      if (group.headerHeight > 0) {
        const pctLabel = formatPersen(group.avgChangePercent, 1, true);
        ctx.font = `600 ${compact ? 9.5 : 10}px ${monoFont}`;
        const pctWidth = ctx.measureText(pctLabel).width;
        const padX = 5;
        const headerMidY = group.y + group.headerHeight / 2 + 3;

        // Sector average % on right
        ctx.fillStyle = group.avgChangePercent >= 0 ? "#22C55E" : "#EF4444";
        ctx.textAlign = "right";
        if (group.w >= pctWidth + padX * 2 + 18) {
          ctx.fillText(pctLabel, group.x + group.w - padX, headerMidY);
        }

        // Sector name on left
        ctx.font = `600 ${compact ? 9.5 : 10}px ${sansFont}`;
        ctx.fillStyle = "#94A3B8";
        ctx.textAlign = "left";
        const availNameW = group.w - pctWidth - padX * 3 - 4;
        if (availNameW > 18) {
          const title = truncateCanvasText(ctx, group.sector.toUpperCase(), availNameW);
          ctx.fillText(title, group.x + padX, headerMidY);
        }
      }
    }

    // Draw proportional stock tiles
    for (const rect of layout.tiles) {
      const { tile } = rect;
      const isHovered = hoveredTicker === tile.ticker;
      const palette = getHeatmapCanvasColors(tile.changePercent);

      drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 3.5);
      ctx.fillStyle = isHovered ? palette.hoverFill : palette.fill;
      ctx.fill();

      ctx.lineWidth = isHovered ? 1.5 : 1;
      ctx.strokeStyle = isHovered ? "#2DD4BF" : palette.border;
      ctx.stroke();

      // Micro indicators (top-right corner): Buy Zone emerald or Watchlist teal
      if (rect.w >= 26 && rect.h >= 20) {
        if (tile.targetStatus === "hit") {
          ctx.beginPath();
          ctx.arc(rect.x + rect.w - 6, rect.y + 6, 2.7, 0, Math.PI * 2);
          ctx.fillStyle = "#22C55E";
          ctx.fill();
        } else if (tile.isInWatchlist) {
          ctx.beginPath();
          ctx.arc(rect.x + rect.w - 6, rect.y + 6, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = "#2DD4BF";
          ctx.fill();
        }
      }

      // Adaptive labels based on rectangle dimensions
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      ctx.textAlign = "center";

      const pctText = formatPersen(tile.changePercent, 1, true);

      if (rect.w >= 84 && rect.h >= 56) {
        ctx.font = `700 ${compact ? 12 : 13.5}px ${monoFont}`;
        ctx.fillStyle = palette.tickerColor;
        ctx.fillText(tile.ticker, cx, cy - 8);

        ctx.font = `600 ${compact ? 10.5 : 11.5}px ${monoFont}`;
        ctx.fillStyle = palette.changeColor;
        ctx.fillText(pctText, cx, cy + 7);

        ctx.font = `500 9.5px ${monoFont}`;
        ctx.fillStyle = palette.subtextColor;
        ctx.fillText(
          truncateCanvasText(ctx, formatRupiah(tile.price), rect.w - 10),
          cx,
          cy + 21
        );
      } else if (rect.w >= 48 && rect.h >= 34) {
        ctx.font = `700 ${compact ? 10.5 : 11.5}px ${monoFont}`;
        ctx.fillStyle = palette.tickerColor;
        ctx.fillText(tile.ticker, cx, cy - 2);

        ctx.font = `600 ${compact ? 9.5 : 10}px ${monoFont}`;
        ctx.fillStyle = palette.changeColor;
        ctx.fillText(pctText, cx, cy + 11);
      } else if (rect.w >= 28 && rect.h >= 18) {
        ctx.font = `700 9px ${monoFont}`;
        ctx.fillStyle = palette.tickerColor;
        ctx.fillText(truncateCanvasText(ctx, tile.ticker, rect.w - 4), cx, cy + 3);
      }
    }

    ctx.restore();
  }, [layout, canvasWidth, height, hoveredTicker, compact]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = hitTestSectorTreemap(layout, x, y);
      if (hit) {
        setHoverState({ tileRect: hit, pointerX: x, pointerY: y });
        setExternalHoveredTicker(hit.tile.ticker);
      } else {
        setHoverState((prev) => (prev ? null : prev));
        setExternalHoveredTicker(null);
      }
    },
    [layout, setExternalHoveredTicker]
  );

  const handlePointerLeave = useCallback(() => {
    setHoverState(null);
    setExternalHoveredTicker(null);
  }, [setExternalHoveredTicker]);

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const hit = hitTestSectorTreemap(layout, x, y);
      if (hit) {
        onSelectStock(hit.tile.ticker);
      }
    },
    [layout, onSelectStock]
  );

  if (sectorGroups.length === 0) {
    return (
      <div
        style={{ height }}
        className="w-full rounded-lg bg-[var(--term-bg)] border border-[var(--term-border)] flex items-center justify-center text-slate-400 text-xs"
      >
        Belum ada data emiten untuk divisualisasikan pada Treemap.
      </div>
    );
  }

  // Clamp tooltip position inside container
  const tooltipW = 205;
  const tooltipH = 112;
  const tooltipLeft = hoverState
    ? hoverState.pointerX + 12 + tooltipW > canvasWidth
      ? Math.max(6, hoverState.pointerX - tooltipW - 12)
      : hoverState.pointerX + 12
    : 0;
  const tooltipTop = hoverState
    ? hoverState.pointerY + 12 + tooltipH > height
      ? Math.max(6, hoverState.pointerY - tooltipH - 12)
      : hoverState.pointerY + 12
    : 0;

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="relative w-full rounded-lg overflow-hidden border border-[var(--term-border)] bg-[var(--term-bg)] select-none"
        style={{ height }}
      >
        <canvas
          ref={canvasRef}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleClick}
          style={{ width: "100%", height }}
          role="img"
          aria-label={`Treemap kapitalisasi dan perubahan harian ${layout.tiles.length} saham BEI`}
          className={`block ${hoverState ? "cursor-pointer" : "cursor-default"}`}
        />

        {/* Floating 60 FPS hit-tested glass tooltip */}
        {hoverState && (
          <div
            style={{
              left: tooltipLeft,
              top: tooltipTop,
              width: tooltipW,
            }}
            className="pointer-events-none absolute z-20 rounded-lg bg-[#0B1018]/95 backdrop-blur-md border border-[#2DD4BF]/40 shadow-xl px-2.5 py-2 text-[11px] font-sans"
          >
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-mono font-bold text-white text-xs">
                  {hoverState.tileRect.tile.ticker}
                </span>
                <span className="text-[9.5px] px-1.5 py-0.2 rounded bg-white/[0.06] text-slate-300 truncate">
                  {hoverState.tileRect.sector}
                </span>
              </div>
              <span
                className={`font-mono font-bold tnum shrink-0 ${
                  hoverState.tileRect.tile.changePercent >= 0
                    ? "text-[var(--term-bull)]"
                    : "text-[var(--term-bear)]"
                }`}
              >
                {formatPersen(hoverState.tileRect.tile.changePercent, 2, true)}
              </span>
            </div>

            <div className="text-[10px] text-slate-400 truncate mt-0.5">
              {hoverState.tileRect.tile.name}
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 mt-1.5 pt-1.5 border-t border-[var(--term-border)] font-mono text-[10px] tnum">
              <div className="text-slate-400">
                Harga:{" "}
                <span className="text-slate-100 font-semibold">
                  {formatRupiah(hoverState.tileRect.tile.price)}
                </span>
              </div>
              <div className="text-slate-400 text-right">
                P/E:{" "}
                <span className="text-slate-100 font-semibold">
                  {hoverState.tileRect.tile.peRatio > 0
                    ? formatMultiple(hoverState.tileRect.tile.peRatio, 1)
                    : "—"}
                </span>
              </div>
              <div className="text-slate-400 col-span-2 flex items-center justify-between">
                <span>
                  Bobot:{" "}
                  <span className="text-slate-200">
                    Rp {formatDesimal(hoverState.tileRect.tile.weightValue, 1)} T
                  </span>
                </span>
                {hoverState.tileRect.tile.targetStatus === "hit" ? (
                  <span className="text-[var(--term-bull)] font-semibold">● Area Beli</span>
                ) : hoverState.tileRect.tile.isInWatchlist ? (
                  <span className="text-[var(--term-teal-bright)]">● Watchlist</span>
                ) : (
                  <span className="text-slate-500">Klik buka</span>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Screen-reader & keyboard accessible stock selection parity */}
        <ul className="sr-only" aria-label="Daftar saham pada Treemap BEI">
          {layout.tiles.map((item) => (
            <li key={item.tile.ticker}>
              <button type="button" onClick={() => onSelectStock(item.tile.ticker)}>
                {item.tile.ticker} ({item.sector}): {formatRupiah(item.tile.price)},{" "}
                {formatPersen(item.tile.changePercent, 2, true)}
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* Color Scale & Indicator Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[10px] text-slate-400">
        <div className="flex items-center gap-1 font-mono tnum">
          <span className="text-rose-300">-3%</span>
          <span className="w-3 h-2 rounded-[2px] bg-[#881E2B]" />
          <span className="w-3 h-2 rounded-[2px] bg-[#661B26]" />
          <span className="w-3 h-2 rounded-[2px] bg-[#151D2B] border border-white/10" />
          <span className="w-3 h-2 rounded-[2px] bg-[#0E5239]" />
          <span className="w-3 h-2 rounded-[2px] bg-[#0B6B46]" />
          <span className="text-emerald-300">+3%</span>
          <span className="text-slate-500 font-sans ml-1">&middot; Ukuran = Market Cap</span>
        </div>

        <div className="flex items-center gap-2.5 text-[10px]">
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--term-teal-bright)]" />
            <span>Watchlist</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-[var(--term-bull)]" />
            <span>Area Beli</span>
          </span>
        </div>
      </div>
    </div>
  );
};

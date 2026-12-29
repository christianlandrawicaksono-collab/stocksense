"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Award } from "lucide-react";
import { formatDesimal, formatNumber, formatPersen, formatRupiah } from "@/lib/format";
import type { PaperTradeRecord } from "@/lib/paper-trading";
import type {
  EquityCurvePoint,
  PaperPortfolioAnalytics,
  SectorExposureSlice,
} from "@/lib/portfolio-analytics";
import {
  computeStrategyPerformanceBreakdown,
  getStrategyBadgeClass,
  type TradeJournalMap,
} from "@/lib/trade-journal";

interface PortfolioAnalyticsPanelProps {
  analytics: PaperPortfolioAnalytics;
  initialCashRp: number;
  onSelectTicker: (ticker: string) => void;
  journalMap?: TradeJournalMap;
  tradeHistory?: readonly PaperTradeRecord[];
  totalReturnPct?: number;
  ihsgChangePercent?: number;
}

const CHART_HEIGHT = 126;

export const PortfolioAnalyticsPanel: React.FC<PortfolioAnalyticsPanelProps> = ({
  analytics,
  initialCashRp,
  onSelectTicker,
  journalMap = {},
  tradeHistory = [],
  totalReturnPct = 0,
  ihsgChangePercent,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [canvasWidth, setCanvasWidth] = useState<number>(260);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const w = Math.round(el.clientWidth);
      if (w > 0) setCanvasWidth((prev) => (prev === w ? prev : w));
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const points = analytics.equityCurve;

  const coords = useMemo(() => {
    const padL = 6;
    const padR = 6;
    const padT = 10;
    const eqBottom = 82;
    const ddTop = 92;
    const ddBottom = CHART_HEIGHT - 6;

    const plotW = Math.max(10, canvasWidth - padL - padR);
    const eqH = eqBottom - padT;
    const ddH = ddBottom - ddTop;

    const equities = points.map((p) => p.equityRp);
    const rawMin = Math.min(initialCashRp, ...equities);
    const rawMax = Math.max(initialCashRp, ...equities);
    const span = Math.max(rawMax - rawMin, initialCashRp * 0.015);
    const minEq = rawMin - span * 0.12;
    const maxEq = rawMax + span * 0.12;

    const maxDdAbs = Math.max(2, analytics.maxDrawdownPct * 1.15);

    const mapped = points.map((p, idx) => {
      const x =
        points.length <= 1
          ? padL + plotW / 2
          : padL + (idx / (points.length - 1)) * plotW;
      const eqRatio = (p.equityRp - minEq) / Math.max(1, maxEq - minEq);
      const y = eqBottom - eqRatio * eqH;
      const ddHeight = (Math.abs(p.drawdownPct) / maxDdAbs) * ddH;
      return { x, y, ddHeight, point: p };
    });

    const baselineRatio = (initialCashRp - minEq) / Math.max(1, maxEq - minEq);
    const baselineY = eqBottom - baselineRatio * eqH;

    return {
      padL,
      padR,
      eqBottom,
      ddTop,
      ddBottom,
      baselineY,
      mapped,
    };
  }, [points, canvasWidth, initialCashRp, analytics.maxDrawdownPct]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvasWidth <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(canvasWidth * dpr);
    const targetH = Math.round(CHART_HEIGHT * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Background
    ctx.fillStyle = "#080A0F";
    ctx.fillRect(0, 0, canvasWidth, CHART_HEIGHT);

    // Subtle divider between Equity & Underwater Drawdown strip
    ctx.strokeStyle = "rgba(255,255,255,0.06)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, coords.ddTop - 4);
    ctx.lineTo(canvasWidth, coords.ddTop - 4);
    ctx.stroke();

    // Baseline (initial capital) dashed line
    ctx.save();
    ctx.setLineDash([3, 3]);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.beginPath();
    ctx.moveTo(coords.padL, coords.baselineY);
    ctx.lineTo(canvasWidth - coords.padR, coords.baselineY);
    ctx.stroke();
    ctx.restore();

    const lastEq = points[points.length - 1]?.equityRp ?? initialCashRp;
    const isPositive = lastEq >= initialCashRp;
    const strokeColor = isPositive ? "#22C55E" : "#EF4444";

    if (coords.mapped.length >= 2) {
      // Gradient area fill
      const grad = ctx.createLinearGradient(0, 8, 0, coords.eqBottom);
      if (isPositive) {
        grad.addColorStop(0, "rgba(34, 197, 94, 0.28)");
        grad.addColorStop(1, "rgba(34, 197, 94, 0.01)");
      } else {
        grad.addColorStop(0, "rgba(239, 68, 68, 0.28)");
        grad.addColorStop(1, "rgba(239, 68, 68, 0.01)");
      }

      ctx.beginPath();
      ctx.moveTo(coords.mapped[0].x, coords.eqBottom);
      for (const item of coords.mapped) {
        ctx.lineTo(item.x, item.y);
      }
      ctx.lineTo(coords.mapped[coords.mapped.length - 1].x, coords.eqBottom);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Equity line
      ctx.beginPath();
      coords.mapped.forEach((item, idx) => {
        if (idx === 0) ctx.moveTo(item.x, item.y);
        else ctx.lineTo(item.x, item.y);
      });
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.75;
      ctx.lineJoin = "round";
      ctx.stroke();

      // Underwater Drawdown area
      ctx.beginPath();
      ctx.moveTo(coords.mapped[0].x, coords.ddTop);
      for (const item of coords.mapped) {
        ctx.lineTo(item.x, coords.ddTop + item.ddHeight);
      }
      ctx.lineTo(coords.mapped[coords.mapped.length - 1].x, coords.ddTop);
      ctx.closePath();
      ctx.fillStyle = "rgba(239, 68, 68, 0.26)";
      ctx.fill();

      ctx.beginPath();
      coords.mapped.forEach((item, idx) => {
        if (idx === 0) ctx.moveTo(item.x, coords.ddTop + item.ddHeight);
        else ctx.lineTo(item.x, coords.ddTop + item.ddHeight);
      });
      ctx.strokeStyle = "rgba(248, 113, 113, 0.75)";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    } else if (coords.mapped.length === 1) {
      // Single initial point -> draw calm teal horizontal baseline dot
      ctx.beginPath();
      ctx.arc(coords.mapped[0].x, coords.mapped[0].y, 3, 0, Math.PI * 2);
      ctx.fillStyle = "#2DD4BF";
      ctx.fill();
    }

    // Active hover crosshair & highlight node
    if (hoveredIdx !== null && coords.mapped[hoveredIdx]) {
      const active = coords.mapped[hoveredIdx];
      ctx.save();
      ctx.setLineDash([2, 2]);
      ctx.strokeStyle = "rgba(45, 212, 191, 0.55)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(active.x, 4);
      ctx.lineTo(active.x, CHART_HEIGHT - 4);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(active.x, active.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = "#2DD4BF";
      ctx.fill();
      ctx.strokeStyle = "#080A0F";
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Tiny labels inside canvas
    ctx.font = '600 8.5px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.fillStyle = "rgba(148, 163, 184, 0.7)";
    ctx.textAlign = "left";
    ctx.fillText("EKUITAS", 6, 11);
    ctx.fillStyle = "rgba(248, 113, 113, 0.75)";
    ctx.fillText("DRAWDOWN", 6, coords.ddTop + 8);

    ctx.restore();
  }, [coords, canvasWidth, points, initialCashRp, hoveredIdx]);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (coords.mapped.length === 0) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      let bestIdx = 0;
      let bestDist = Infinity;
      coords.mapped.forEach((m, idx) => {
        const d = Math.abs(m.x - x);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = idx;
        }
      });
      setHoveredIdx(bestIdx);
    },
    [coords.mapped]
  );

  const inspectedPoint: EquityCurvePoint | null =
    hoveredIdx !== null
      ? points[hoveredIdx] ?? null
      : points[points.length - 1] ?? null;

  // SVG Donut geometry
  const donutRadius = 24;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutSegments = useMemo(() => {
    return analytics.exposureSlices.reduce<
      Array<
        SectorExposureSlice & {
          length: number;
          offset: number;
          endPct: number;
        }
      >
    >((acc, slice) => {
      const startPct = acc.length > 0 ? acc[acc.length - 1].endPct : 0;
      const pct = Math.max(0, slice.sharePct);
      const length = (pct / 100) * donutCircumference;
      const offset = -((startPct / 100) * donutCircumference);
      acc.push({ ...slice, length, offset, endPct: startPct + pct });
      return acc;
    }, []);
  }, [analytics.exposureSlices, donutCircumference]);

  const strategyRows = useMemo(
    () => computeStrategyPerformanceBreakdown(tradeHistory, journalMap),
    [tradeHistory, journalMap]
  );

  const hasIhsg = typeof ihsgChangePercent === "number" && Number.isFinite(ihsgChangePercent);
  const relativeAlphaPct = hasIhsg ? totalReturnPct - ihsgChangePercent : null;

  return (
    <div className="p-2 space-y-2.5 text-[10.5px] font-sans">
      {/* 1. Equity Curve & Underwater Drawdown Canvas */}
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-1 font-mono tnum text-[9.5px]">
          <span className="text-slate-300 font-semibold truncate">
            {inspectedPoint ? inspectedPoint.label : "Modal Awal"}
          </span>
          {inspectedPoint && (
            <span className="text-slate-200 shrink-0">
              {formatRupiah(inspectedPoint.equityRp)}
              {inspectedPoint.drawdownPct < 0 && (
                <span className="text-[#F87171] ml-1">
                  ({formatPersen(inspectedPoint.drawdownPct, 1)})
                </span>
              )}
            </span>
          )}
        </div>

        <div
          ref={containerRef}
          className="relative w-full rounded-md overflow-hidden border border-[var(--term-border)] bg-[var(--term-bg)]"
          style={{ height: CHART_HEIGHT }}
        >
          <canvas
            ref={canvasRef}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoveredIdx(null)}
            style={{ width: "100%", height: CHART_HEIGHT }}
            role="img"
            aria-label={`Kurva ekuitas dan drawdown portofolio paper trading (${points.length} titik)`}
            className="block cursor-crosshair"
          />
        </div>
      </div>

      {/* 2. Quantitative Trading KPI Grid (2x2) */}
      <div className="grid grid-cols-2 gap-1.5 font-mono tnum">
        <div className="p-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)]">
          <span className="block text-[9px] font-sans text-slate-500">Win Rate</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span
              className={`font-bold text-[11px] ${
                analytics.winRatePct === null
                  ? "text-slate-400"
                  : analytics.winRatePct >= 50
                  ? "text-[var(--term-bull)]"
                  : "text-[#F87171]"
              }`}
            >
              {analytics.winRatePct !== null ? formatPersen(analytics.winRatePct, 1) : "—"}
            </span>
            <span className="text-[9px] text-slate-500">
              {analytics.winCount}W/{analytics.lossCount}L
            </span>
          </div>
        </div>

        <div className="p-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)]">
          <span className="block text-[9px] font-sans text-slate-500">Profit Factor</span>
          <div className="flex items-baseline justify-between gap-1 mt-0.5">
            <span
              className={`font-bold text-[11px] ${
                analytics.isInfiniteProfitFactor ||
                (analytics.profitFactor !== null && analytics.profitFactor >= 1.5)
                  ? "text-[var(--term-bull)]"
                  : analytics.profitFactor !== null && analytics.profitFactor >= 1
                  ? "text-[var(--term-teal-bright)]"
                  : analytics.profitFactor !== null
                  ? "text-[#F87171]"
                  : "text-slate-400"
              }`}
            >
              {analytics.isInfiniteProfitFactor
                ? "∞"
                : analytics.profitFactor !== null
                ? `${formatDesimal(analytics.profitFactor, 2)}x`
                : "—"}
            </span>
            {analytics.payoffRatio !== null && (
              <span className="text-[9px] text-slate-500" title="Payoff Ratio (Avg Win / Avg Loss)">
                R {formatDesimal(analytics.payoffRatio, 1)}
              </span>
            )}
          </div>
        </div>

        <div className="p-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)]">
          <span className="block text-[9px] font-sans text-slate-500">Max Drawdown</span>
          <span
            className={`font-bold text-[11px] block mt-0.5 ${
              analytics.maxDrawdownPct <= 1
                ? "text-[var(--term-teal-bright)]"
                : analytics.maxDrawdownPct <= 8
                ? "text-amber-300"
                : "text-[#F87171]"
            }`}
          >
            {analytics.maxDrawdownPct > 0
              ? `-${formatPersen(analytics.maxDrawdownPct, 2)}`
              : "0,00%"}
          </span>
        </div>

        <div className="p-1.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)]">
          <span className="block text-[9px] font-sans text-slate-500">Total Fee BEI</span>
          <span className="font-bold text-[11px] text-slate-200 block mt-0.5 truncate">
            Rp {formatNumber(analytics.totalFeesPaidRp)}
          </span>
        </div>
      </div>

      {/* 3. Sector Exposure Donut + Breakdown */}
      <div className="p-2 rounded bg-[var(--term-bg)] border border-[var(--term-border)] space-y-2">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="font-semibold text-slate-300">Eksposur Sektor</span>
          <span className="font-mono text-slate-400 tnum">
            Saham {formatPersen(analytics.investedPct, 0)} &middot; Kas{" "}
            {formatPersen(analytics.cashPct, 0)}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {/* SVG Donut */}
          <div className="relative w-14 h-14 shrink-0 flex items-center justify-center">
            <svg viewBox="0 0 60 60" className="w-14 h-14 -rotate-90" aria-hidden="true">
              <circle
                cx="30"
                cy="30"
                r={donutRadius}
                fill="none"
                stroke="#1E293B"
                strokeWidth="7"
              />
              {donutSegments.map((seg) => (
                <circle
                  key={seg.id}
                  cx="30"
                  cy="30"
                  r={donutRadius}
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="7"
                  strokeDasharray={`${seg.length} ${donutCircumference}`}
                  strokeDashoffset={seg.offset}
                />
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center font-mono tnum leading-none">
              <span className="text-[10px] font-bold text-slate-100">
                {Math.round(analytics.investedPct)}%
              </span>
              <span className="text-[7.5px] text-slate-500 mt-0.5">EQ</span>
            </div>
          </div>

          {/* Compact Legend */}
          <div className="flex-1 min-w-0 space-y-1">
            {analytics.exposureSlices.slice(0, 4).map((slice) => (
              <div
                key={slice.id}
                className="flex items-center justify-between gap-1.5 text-[9.5px]"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: slice.color }}
                  />
                  {slice.tickers.length > 0 ? (
                    <button
                      type="button"
                      onClick={() => onSelectTicker(slice.tickers[0])}
                      className="text-slate-300 hover:text-[var(--term-teal-bright)] truncate text-left transition"
                      title={`Buka ${slice.tickers.join(", ")}`}
                    >
                      {slice.label}
                    </button>
                  ) : (
                    <span className="text-slate-400 truncate">{slice.label}</span>
                  )}
                </div>
                <span className="font-mono text-slate-200 tnum shrink-0">
                  {formatPersen(slice.sharePct, 1)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {analytics.concentrationWarning && (
          <div className="flex items-start gap-1.5 px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-[9.5px] text-amber-200 leading-snug">
            <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
            <span>{analytics.concentrationWarning}</span>
          </div>
        )}
      </div>

      {/* 4. Benchmark vs IHSG (Harian) */}
      {hasIhsg && relativeAlphaPct !== null && (
        <div className="p-2 rounded bg-[var(--term-bg)] border border-[var(--term-border)] flex items-center justify-between gap-2 font-mono tnum text-[9.5px]">
          <div>
            <span className="font-sans font-semibold text-slate-300 block">
              vs Benchmark IHSG
            </span>
            <span className="text-slate-500">
              Porto {formatPersen(totalReturnPct, 2, true)} &middot; IHSG{" "}
              {formatPersen(ihsgChangePercent!, 2, true)}
            </span>
          </div>
          <span
            className={`px-1.5 py-0.5 rounded border font-bold ${
              relativeAlphaPct >= 0
                ? "bg-[#22C55E]/15 border-[#22C55E]/35 text-[var(--term-bull)]"
                : "bg-[#EF4444]/15 border-[#EF4444]/35 text-[#F87171]"
            }`}
          >
            Alpha {formatPersen(relativeAlphaPct, 2, true)}
          </span>
        </div>
      )}

      {/* 5. Breakdown Performa per Strategi (Trade Journal) */}
      <div className="p-2 rounded bg-[var(--term-bg)] border border-[var(--term-border)] space-y-1.5">
        <div className="flex items-center justify-between text-[9.5px]">
          <span className="font-semibold text-slate-300 flex items-center gap-1">
            <Award className="w-3 h-3 text-[var(--term-teal-bright)]" aria-hidden="true" />
            <span>Performa Strategi Jurnal</span>
          </span>
          <span className="font-mono text-slate-500">{strategyRows.length} tag</span>
        </div>

        {strategyRows.length === 0 ? (
          <p className="text-[9.5px] text-slate-500 leading-snug">
            Pilih tag strategi saat Beli/Jual atau tambah catatan di tab <strong className="text-slate-300">Log</strong>.
          </p>
        ) : (
          <div className="space-y-1">
            {strategyRows.map((row) => (
              <div
                key={row.strategy}
                className="flex items-center justify-between gap-1.5 px-1.5 py-1 rounded bg-[var(--term-surface)] border border-[var(--term-border)] text-[9.5px] font-mono tnum"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`px-1 py-0.2 rounded border text-[8.5px] font-semibold font-sans ${getStrategyBadgeClass(
                      row.strategy
                    )}`}
                  >
                    {row.label}
                  </span>
                  <span className="text-slate-400">{row.totalTrades}x</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-300">
                    {row.winRatePct !== null ? `WR ${formatPersen(row.winRatePct, 0)}` : "Open"}
                  </span>
                  {row.closedTrades > 0 && (
                    <span
                      className={
                        row.totalRealizedPnlRp >= 0 ? "text-[var(--term-bull)]" : "text-[#F87171]"
                      }
                    >
                      {row.totalRealizedPnlRp >= 0 ? "+" : "-"}
                      {formatNumber(Math.abs(row.totalRealizedPnlRp))}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

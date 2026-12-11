"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ColorType,
  CrosshairMode,
  IChartApi,
  LineSeries,
  Time,
  createChart,
} from "lightweight-charts";
import {
  Activity,
  ArrowRight,
  Info,
  Pause,
  Play,
  RotateCcw,
} from "lucide-react";
import {
  STRATEGY_RULE_SPECS,
  runStrategyReplay,
  type ReplayExitReason,
  type StrategyRuleId,
} from "@/lib/strategy-replay";
import {
  getHistory,
  getIllustrativeHistoryPoints,
  type HistoryRange,
  type MarketHistoryPoint,
  type MarketProvider,
} from "@/lib/market-data";
import { formatDesimal, formatNumber, formatPersen, formatRupiah } from "@/lib/format";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";

interface StrategyReplayPanelProps {
  ticker: string;
  provider: MarketProvider;
  onApplySetupToRiskDesk?: (setup: TimeMachineTradeSetup) => void;
}

const REPLAY_RANGES: readonly ("6Bl" | "1Th" | "3Th" | "Semua")[] = [
  "6Bl",
  "1Th",
  "3Th",
  "Semua",
];

function formatExitReason(reason: ReplayExitReason): { label: string; className: string } {
  switch (reason) {
    case "TAKE_PROFIT":
      return {
        label: "TP Hit",
        className: "bg-[#22C55E]/15 text-[#22C55E] border-[#22C55E]/35",
      };
    case "STOP_LOSS":
      return {
        label: "SL Hit",
        className: "bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/35",
      };
    case "END_MARK_TO_MARKET":
      return {
        label: "Masih Terbuka",
        className: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      };
    default:
      return {
        label: "Sinyal Keluar",
        className: "bg-[#1E7B85]/20 text-[#2DD4BF] border-[#2DD4BF]/35",
      };
  }
}

export const StrategyReplayPanel: React.FC<StrategyReplayPanelProps> = ({
  ticker,
  provider,
  onApplySetupToRiskDesk,
}) => {
  const [ruleId, setRuleId] = useState<StrategyRuleId>("EMA_CROSS");
  const [range, setRange] = useState<"6Bl" | "1Th" | "3Th" | "Semua">("1Th");
  const [stopLossPct, setStopLossPct] = useState<number>(6);
  const [takeProfitPct, setTakeProfitPct] = useState<number>(15);
  const [initialCapitalRp, setInitialCapitalRp] = useState<number>(100_000_000);
  const [historyState, setHistoryState] = useState<{
    key: string;
    points: MarketHistoryPoint[];
    isFallback: boolean;
  }>({ key: "", points: [], isFallback: false });

  const [replayCursorState, setReplayCursorState] = useState<{
    key: string;
    step: number;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  const fetchKey = `${provider}|${ticker}|${range}`;
  const isLoading = provider === "yahoo" && historyState.key !== fetchKey;

  useEffect(() => {
    if (provider !== "yahoo") return;
    let cancelled = false;
    getHistory(ticker, range as HistoryRange).then((res) => {
      if (cancelled) return;
      setHistoryState({
        key: fetchKey,
        points: res.points,
        isFallback: res.isFallback,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [provider, ticker, range, fetchKey]);

  const effectivePoints = useMemo(() => {
    if (provider !== "yahoo") {
      return getIllustrativeHistoryPoints(ticker, range === "6Bl" ? "3Th" : (range as HistoryRange));
    }
    return historyState.key === fetchKey ? historyState.points : [];
  }, [provider, ticker, range, historyState, fetchKey]);

  const replayResult = useMemo(
    () =>
      runStrategyReplay(
        effectivePoints,
        {
          ticker,
          ruleId,
          initialCapitalRp,
          stopLossPct,
          takeProfitPct,
        },
        provider === "yahoo" && !historyState.isFallback
          ? "Yahoo Finance Historis"
          : "Dataset Historis Ilustrasi"
      ),
    [effectivePoints, ticker, ruleId, initialCapitalRp, stopLossPct, takeProfitPct, provider, historyState.isFallback]
  );

  const totalSteps = replayResult.equityCurve.length;
  const replayKey = `${fetchKey}|${ruleId}|${stopLossPct}|${takeProfitPct}|${initialCapitalRp}`;
  const activeStep =
    replayCursorState && replayCursorState.key === replayKey
      ? Math.max(1, Math.min(totalSteps, replayCursorState.step))
      : totalSteps;

  useEffect(() => {
    if (!isPlaying || totalSteps < 2) return;
    const timer = window.setInterval(() => {
      setReplayCursorState((prev) => {
        const cur = prev && prev.key === replayKey ? prev.step : 1;
        if (cur >= totalSteps) {
          setIsPlaying(false);
          return { key: replayKey, step: totalSteps };
        }
        return { key: replayKey, step: Math.min(totalSteps, cur + Math.max(1, Math.ceil(totalSteps / 60))) };
      });
    }, 75);
    return () => window.clearInterval(timer);
  }, [isPlaying, totalSteps, replayKey]);

  const visibleCurve = useMemo(
    () => replayResult.equityCurve.slice(0, activeStep),
    [replayResult.equityCurve, activeStep]
  );

  const visibleTrades = useMemo(() => {
    const cutoffTime = visibleCurve[visibleCurve.length - 1]?.time;
    if (!cutoffTime) return [];
    return replayResult.trades.filter((t) => t.exitTime <= cutoffTime);
  }, [replayResult.trades, visibleCurve]);

  const chartContainerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container || visibleCurve.length < 2) {
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
      return;
    }

    if (chartRef.current) {
      chartRef.current.remove();
      chartRef.current = null;
    }

    const chart = createChart(container, {
      width: container.clientWidth || 560,
      height: 215,
      layout: {
        background: { type: ColorType.Solid, color: "#0B0E15" },
        textColor: "#94A3B8",
        fontFamily: "var(--font-sans), system-ui, sans-serif",
        fontSize: 11,
      },
      localization: {
        priceFormatter: (v: number) => formatPersen(v, 1, true),
      },
      grid: {
        vertLines: { color: "rgba(255,255,255,0.04)", style: 2 },
        horzLines: { color: "rgba(255,255,255,0.04)", style: 2 },
      },
      rightPriceScale: { borderColor: "#1E2736" },
      timeScale: { borderColor: "#1E2736", timeVisible: false },
      crosshair: { mode: CrosshairMode.Normal },
    });

    chartRef.current = chart;

    const stratLine = chart.addSeries(LineSeries, {
      color: "#2DD4BF",
      lineWidth: 2,
      title: "Strategi",
      priceFormat: {
        type: "custom",
        formatter: (v: number) => formatPersen(v, 1, true),
      },
    });
    stratLine.setData(
      visibleCurve.map((p) => ({
        time: p.time as Time,
        value: p.strategyReturnPct,
      }))
    );

    const bhLine = chart.addSeries(LineSeries, {
      color: "#F59E0B",
      lineWidth: 1,
      title: "Buy & Hold",
      priceFormat: {
        type: "custom",
        formatter: (v: number) => formatPersen(v, 1, true),
      },
    });
    bhLine.setData(
      visibleCurve.map((p) => ({
        time: p.time as Time,
        value: p.buyHoldReturnPct,
      }))
    );

    chart.timeScale().fitContent();

    const ro = new ResizeObserver((entries) => {
      const w = Math.round(entries[0]?.contentRect.width ?? 0);
      if (w > 0 && chartRef.current) {
        chartRef.current.applyOptions({ width: w });
      }
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      if (chartRef.current) {
        chartRef.current.remove();
        chartRef.current = null;
      }
    };
  }, [visibleCurve]);

  const currentPoint = visibleCurve[visibleCurve.length - 1] ?? null;
  const activeRuleSpec = STRATEGY_RULE_SPECS.find((s) => s.id === ruleId) ?? STRATEGY_RULE_SPECS[0];

  return (
    <div className="p-4 md:p-5 space-y-4">
      {/* Info Banner + Epistemic Note */}
      <div className="bg-[#0C1017] border border-[#1E2736] rounded-lg p-2.5 flex flex-wrap items-start justify-between gap-2 text-xs text-slate-400">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="w-3.5 h-3.5 text-[#2DD4BF] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="leading-relaxed">
            <span className="text-slate-200 font-medium">Simulasi Aturan Sistematis ({replayResult.windowLabel}): </span>
            <span>{activeRuleSpec.description} Biaya beli 0,15%, jual 0,25%, lot 100 lbr, dan fraksi harga BEI.</span>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded bg-[#080A0F] border border-white/[0.08] font-mono text-[10px] text-slate-300 shrink-0">
          ◇ Model Estimate
        </span>
      </div>

      {/* Controls: Pilih Aturan, Parameter Risk & Rentang */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 bg-[#0C1017] rounded-xl border border-[#1E2736] text-xs">
        <div className="lg:col-span-4 space-y-1.5">
          <span className="text-slate-400 block text-[11px]">Aturan Strategi:</span>
          <div className="grid grid-cols-3 gap-1 bg-[#080B10] p-1 rounded-lg border border-[#1E2736]">
            {STRATEGY_RULE_SPECS.map((spec) => (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setRuleId(spec.id);
                }}
                className={`py-1.5 px-1.5 rounded text-[11px] font-medium transition ${
                  ruleId === spec.id
                    ? "bg-[#1E7B85] text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {spec.shortLabel}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-12 gap-2">
          <div className="col-span-6">
            <label htmlFor="replay-capital-select" className="text-slate-400 block mb-1 text-[11px]">
              Modal Awal:
            </label>
            <select
              id="replay-capital-select"
              name="replayCapital"
              value={initialCapitalRp}
              onChange={(e) => {
                setIsPlaying(false);
                setInitialCapitalRp(Number(e.target.value));
              }}
              className="w-full px-2 py-1.5 rounded bg-[#080B10] border border-[#1E2736] text-slate-100 font-mono text-[11px] focus:outline-none focus:border-[#2DD4BF]"
            >
              <option value={25_000_000}>Rp 25 Jt</option>
              <option value={50_000_000}>Rp 50 Jt</option>
              <option value={100_000_000}>Rp 100 Jt</option>
              <option value={250_000_000}>Rp 250 Jt</option>
            </select>
          </div>
          <div className="col-span-3">
            <label htmlFor="replay-sl-input" className="text-slate-400 block mb-1 text-[11px] truncate">
              SL (%):
            </label>
            <input
              id="replay-sl-input"
              name="replayStopLossPct"
              type="number"
              min={2}
              max={25}
              value={stopLossPct}
              onChange={(e) => {
                setIsPlaying(false);
                setStopLossPct(Math.max(2, Math.min(25, Number(e.target.value) || 6)));
              }}
              className="w-full px-2 py-1.5 rounded bg-[#080B10] border border-[#1E2736] text-slate-100 font-mono text-[11px] tnum focus:outline-none focus:border-[#2DD4BF]"
            />
          </div>
          <div className="col-span-3">
            <label htmlFor="replay-tp-input" className="text-slate-400 block mb-1 text-[11px] truncate">
              TP (%):
            </label>
            <input
              id="replay-tp-input"
              name="replayTakeProfitPct"
              type="number"
              min={4}
              max={60}
              value={takeProfitPct}
              onChange={(e) => {
                setIsPlaying(false);
                setTakeProfitPct(Math.max(4, Math.min(60, Number(e.target.value) || 15)));
              }}
              className="w-full px-2 py-1.5 rounded bg-[#080B10] border border-[#1E2736] text-slate-100 font-mono text-[11px] tnum focus:outline-none focus:border-[#2DD4BF]"
            />
          </div>
        </div>

        <div className="lg:col-span-3 space-y-1.5">
          <span className="text-slate-400 block text-[11px]">Rentang Uji:</span>
          <div className="flex items-center gap-1 bg-[#080B10] p-1 rounded-lg border border-[#1E2736]">
            {REPLAY_RANGES.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  setRange(r);
                }}
                className={`flex-1 py-1.5 rounded text-[11px] font-mono transition ${
                  range === r
                    ? "bg-[#161E2B] text-[#2DD4BF] font-semibold border border-[#2DD4BF]/35"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Ringkasan Backtest */}
      {isLoading && effectivePoints.length === 0 ? (
        <div className="h-[240px] rounded-xl bg-[#0B0E15] border border-[#1E2736] flex items-center justify-center text-xs text-slate-400">
          Memuat seri historis {ticker} untuk replay strategi...
        </div>
      ) : !replayResult.hasEnoughBars ? (
        <div className="p-6 rounded-xl bg-[#0B0E15] border border-[#1E2736] text-center text-xs text-slate-400">
          {replayResult.emptyReason}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 font-mono tnum">
            <div className="p-3 rounded-xl bg-[#0B0E15] border border-[#1E2736]">
              <span className="text-[10.5px] font-sans text-slate-400 block">
                Return Strategi ({activeStep}/{totalSteps} bar)
              </span>
              <span
                className={`text-base font-bold block mt-0.5 ${
                  (currentPoint?.strategyReturnPct ?? replayResult.totalReturnPct) >= 0
                    ? "text-[#22C55E]"
                    : "text-[#EF4444]"
                }`}
              >
                {formatPersen(currentPoint?.strategyReturnPct ?? replayResult.totalReturnPct, 2, true)}
              </span>
              <span className="text-[10px] text-slate-500">
                Ekuitas {formatRupiah(currentPoint?.equityRp ?? replayResult.finalEquityRp)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#0B0E15] border border-[#1E2736]">
              <span className="text-[10.5px] font-sans text-slate-400 block">
                vs Buy &amp; Hold ({ticker})
              </span>
              <span
                className={`text-base font-bold block mt-0.5 ${
                  replayResult.alphaVsBuyHoldPct >= 0 ? "text-[#2DD4BF]" : "text-amber-300"
                }`}
              >
                Alpha {formatPersen(replayResult.alphaVsBuyHoldPct, 2, true)}
              </span>
              <span className="text-[10px] text-slate-500">
                B&amp;H {formatPersen(currentPoint?.buyHoldReturnPct ?? replayResult.buyHoldReturnPct, 2, true)}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#0B0E15] border border-[#1E2736]">
              <span className="text-[10.5px] font-sans text-slate-400 block">
                Win Rate &amp; Profit Factor
              </span>
              <span className="text-base font-bold text-slate-100 block mt-0.5">
                {replayResult.winRatePct !== null
                  ? formatPersen(replayResult.winRatePct, 0)
                  : "0 Selesai"}
              </span>
              <span className="text-[10px] text-slate-500">
                {replayResult.closedTradeCount} tutup &middot; PF{" "}
                {replayResult.profitFactor !== null ? formatDesimal(replayResult.profitFactor, 2) : "—"}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#0B0E15] border border-[#1E2736]">
              <span className="text-[10.5px] font-sans text-slate-400 block">
                Max Drawdown Historis
              </span>
              <span className="text-base font-bold text-[#F87171] block mt-0.5">
                -{formatPersen(replayResult.maxDrawdownPct, 2)}
              </span>
              <span className="text-[10px] text-slate-500">
                {replayResult.isShortHorizonMode ? "Skala bar pendek/kuartalan" : `${replayResult.barCount} bar harian`}
              </span>
            </div>
          </div>

          {/* Interactive Equity Curve vs Buy & Hold + Replay Scrubber */}
          <div className="rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-white/[0.06] bg-[#0E131C] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-3">
                <span className="font-semibold text-slate-100 flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-[#2DD4BF]" aria-hidden="true" />
                  <span>Kurva Replay Ekuitas (%)</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-[#2DD4BF]" />
                  <span>Strategi</span>
                </span>
                <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-[#F59E0B]" />
                  <span>Buy &amp; Hold</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isPlaying) {
                      setIsPlaying(false);
                    } else {
                      if (activeStep >= totalSteps) {
                        setReplayCursorState({ key: replayKey, step: 2 });
                      }
                      setIsPlaying(true);
                    }
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#1E7B85] hover:bg-[#176169] text-white text-[11px] font-semibold transition"
                >
                  {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                  <span>{isPlaying ? "Jeda" : "Putar Replay"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setReplayCursorState({ key: replayKey, step: totalSteps });
                  }}
                  className="p-1.5 rounded bg-[#080B10] hover:bg-[#161E2B] border border-[#1E2736] text-slate-300 transition"
                  title="Tampilkan seluruh bar"
                  aria-label="Reset replay ke bar akhir"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
                {onApplySetupToRiskDesk && replayResult.suggestedSetup && (
                  <button
                    type="button"
                    onClick={() => onApplySetupToRiskDesk(replayResult.suggestedSetup!)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#161E2B] hover:bg-[#1E7B85] border border-[#2DD4BF]/35 text-[#2DD4BF] hover:text-white text-[11px] font-medium transition"
                  >
                    <span>Kirim ke R/R Desk</span>
                    <ArrowRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            <div className="p-2.5">
              <div ref={chartContainerRef} className="w-full h-[215px]" />
            </div>

            {/* Scrubber Bar */}
            {totalSteps >= 2 && (
              <div className="px-3.5 py-2 border-t border-white/[0.06] bg-[#080A0F] flex items-center gap-3 text-[10.5px] font-mono tnum">
                <span className="text-slate-400 shrink-0">
                  {currentPoint?.time || "-"}
                </span>
                <input
                  id="replay-bar-scrubber"
                  name="replayBarScrubber"
                  type="range"
                  min={2}
                  max={totalSteps}
                  value={activeStep}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setReplayCursorState({ key: replayKey, step: Number(e.target.value) });
                  }}
                  aria-label="Scrubber langkah waktu replay strategi"
                  className="flex-1 accent-[#2DD4BF] cursor-pointer"
                />
                <span className="text-slate-300 shrink-0">
                  Bar {activeStep}/{totalSteps}
                </span>
              </div>
            )}
          </div>

          {/* Log Transaksi Replay */}
          <div className="rounded-xl bg-[#0B0E15] border border-[#1E2736] overflow-hidden">
            <div className="px-3.5 py-2 border-b border-white/[0.06] bg-[#0E131C] flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Log Simulasi Transaksi ({visibleTrades.length})
              </span>
              <span className="text-[10.5px] font-mono text-slate-400">
                Harga sesuai fraksi BEI &amp; fee bersih
              </span>
            </div>

            {visibleTrades.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-400">
                Tidak ada sinyal masuk yang terpicu hingga posisi bar saat ini. Coba geser scrubber, ubah aturan strategi, atau perpanjang rentang uji.
              </div>
            ) : (
              <div className="overflow-x-auto max-h-[230px] overflow-y-auto terminal-scroll">
                <table className="w-full text-left border-collapse text-[11px] font-mono tnum">
                  <thead className="bg-[#080A0F] text-slate-400 sticky top-0">
                    <tr>
                      <th className="px-3 py-2 font-sans font-medium">Masuk → Keluar</th>
                      <th className="px-3 py-2 font-sans font-medium">Harga Beli / Jual</th>
                      <th className="px-3 py-2 font-sans font-medium">Lot</th>
                      <th className="px-3 py-2 font-sans font-medium">P&amp;L Bersih</th>
                      <th className="px-3 py-2 font-sans font-medium">Alasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {visibleTrades.map((t) => {
                      const badge = formatExitReason(t.exitReason);
                      return (
                        <tr key={t.id} className="hover:bg-[#131926]/60">
                          <td className="px-3 py-2 text-slate-200 whitespace-nowrap">
                            {t.entryTime} → {t.exitTime}
                          </td>
                          <td className="px-3 py-2 text-slate-300 whitespace-nowrap">
                            {formatNumber(t.entryPrice)} / {formatNumber(t.exitPrice)}
                          </td>
                          <td className="px-3 py-2 text-slate-300">{t.lots}</td>
                          <td
                            className={`px-3 py-2 font-semibold whitespace-nowrap ${
                              t.netPnlRp >= 0 ? "text-[#22C55E]" : "text-[#F87171]"
                            }`}
                          >
                            {t.netPnlRp >= 0 ? "+" : "-"}
                            {formatRupiah(Math.abs(t.netPnlRp))} ({formatPersen(t.netReturnPct, 1, true)})
                          </td>
                          <td className="px-3 py-2 font-sans">
                            <span className={`px-1.5 py-0.5 rounded border text-[9.5px] ${badge.className}`}>
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

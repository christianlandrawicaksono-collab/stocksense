"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Calendar, ExternalLink, Filter } from "lucide-react";
import {
  extractCatalystsFromNews,
  getCatalystKindMeta,
  getIllustrativeCatalystFixtures,
  mergeAndSortCatalysts,
  type EvidenceTier,
  type IdxCatalystEvent,
  type IdxCatalystKind,
} from "@/lib/catalyst-ledger";
import { getCatalystsLedger, type MarketProvider } from "@/lib/market-data";
import type { LiveMarketNewsItem } from "@/types/market";

interface CatalystCalendarPanelProps {
  provider: MarketProvider;
  customWatchlist: string[];
  liveNewsItems: LiveMarketNewsItem[];
  onSelectStock: (ticker: string) => void;
  compact?: boolean;
}

const KIND_FILTERS: readonly { id: IdxCatalystKind | "ALL"; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "DIVIDEND", label: "Dividen" },
  { id: "EARNINGS", label: "Laba" },
  { id: "RUPS", label: "RUPS" },
  { id: "RIGHT_ISSUE", label: "HMETD" },
];

function getTierBadge(tier: EvidenceTier): { label: string; className: string } {
  switch (tier) {
    case "verified_live":
      return {
        label: "● Terverifikasi",
        className: "text-[var(--term-bull)] bg-[#22C55E]/10 border-[#22C55E]/30",
      };
    case "scheduled_catalyst":
      return {
        label: "◌ Estimasi Kalender",
        className: "text-[var(--term-teal-bright)] bg-[#1E7B85]/15 border-[#2DD4BF]/30",
      };
    case "media_claim":
      return {
        label: "○ Sinyal Berita",
        className: "text-amber-300 bg-amber-500/10 border-amber-500/30",
      };
    default:
      return {
        label: "◇ Acuan Ilustrasi",
        className: "text-slate-300 bg-white/[0.04] border-white/[0.10]",
      };
  }
}

function getKindClass(tone: "emerald" | "teal" | "amber" | "crimson"): string {
  if (tone === "emerald") return "bg-[#22C55E]/15 text-[var(--term-bull)] border-[#22C55E]/30";
  if (tone === "amber") return "bg-amber-500/15 text-amber-300 border-amber-500/30";
  if (tone === "crimson") return "bg-[#EF4444]/15 text-[#F87171] border-[#EF4444]/30";
  return "bg-[#1E7B85]/20 text-[var(--term-teal-bright)] border-[#2DD4BF]/30";
}

export const CatalystCalendarPanel: React.FC<CatalystCalendarPanelProps> = ({
  provider,
  customWatchlist,
  liveNewsItems,
  onSelectStock,
  compact = false,
}) => {
  const [scope, setScope] = useState<"all" | "watchlist">("all");
  const [kindFilter, setKindFilter] = useState<IdxCatalystKind | "ALL">("ALL");
  const [fetchedState, setFetchedState] = useState<{
    key: string;
    events: IdxCatalystEvent[];
    isFallback: boolean;
  }>({ key: "", events: [], isFallback: false });

  const watchlistKey = useMemo(
    () => [...customWatchlist].sort().join(","),
    [customWatchlist]
  );
  const fetchKey = `${provider}|${watchlistKey}`;
  const isLoading = fetchedState.key !== fetchKey;

  useEffect(() => {
    const controller = new AbortController();
    getCatalystsLedger(customWatchlist, undefined, controller.signal).then((res) => {
      if (controller.signal.aborted) return;
      setFetchedState({
        key: fetchKey,
        events: res.events,
        isFallback: res.isFallback,
      });
    });

    return () => {
      controller.abort();
    };
  }, [fetchKey, customWatchlist]);

  const newsDerivedEvents = useMemo(
    () => extractCatalystsFromNews(liveNewsItems),
    [liveNewsItems]
  );

  const mergedEvents = useMemo(() => {
    const baseEvents =
      fetchedState.key === fetchKey && fetchedState.events.length > 0
        ? fetchedState.events
        : provider === "illustrative"
        ? getIllustrativeCatalystFixtures()
        : [];

    return mergeAndSortCatalysts([baseEvents, newsDerivedEvents], {
      tickersFilter: scope === "watchlist" ? customWatchlist : undefined,
      kindFilter,
      limit: compact ? 14 : 24,
    });
  }, [fetchedState, fetchKey, provider, newsDerivedEvents, scope, customWatchlist, kindFilter, compact]);

  const watchlistEmpty = scope === "watchlist" && customWatchlist.length === 0;

  return (
    <div className="flex flex-col space-y-2 h-full min-h-0">
      {/* Toolbar Filter Scope & Jenis Katalis */}
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="inline-flex bg-[var(--term-bg)] p-0.5 rounded-md border border-[var(--term-border)] text-[10px]">
          <button
            type="button"
            onClick={() => setScope("all")}
            className={`px-2 py-0.5 rounded transition ${
              scope === "all"
                ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            IDX30 &amp; Berita
          </button>
          <button
            type="button"
            onClick={() => setScope("watchlist")}
            className={`px-2 py-0.5 rounded transition ${
              scope === "watchlist"
                ? "bg-[var(--term-hover)] text-[var(--term-teal-bright)] font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Watchlist ({customWatchlist.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Filter className="w-3 h-3 text-slate-500 hidden sm:inline" aria-hidden="true" />
          {KIND_FILTERS.map((kf) => (
            <button
              key={kf.id}
              type="button"
              onClick={() => setKindFilter(kf.id)}
              className={`px-1.5 py-0.5 rounded border text-[10px] transition ${
                kindFilter === kf.id
                  ? "bg-[#1E7B85]/25 border-[#2DD4BF]/45 text-[var(--term-teal-bright)] font-semibold"
                  : "bg-[var(--term-bg)] border-[var(--term-border)] text-slate-400 hover:text-slate-200"
              }`}
            >
              {kf.label}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Katalis Kronologis */}
      <div
        className={`divide-y divide-[var(--term-border)] overflow-y-auto terminal-scroll rounded-lg border border-[var(--term-border)] bg-[var(--term-elevated)] ${
          compact ? "max-h-[268px]" : "max-h-[340px]"
        }`}
      >
        {isLoading && mergedEvents.length === 0 ? (
          <div className="p-4 space-y-2">
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className="h-11 rounded bg-[var(--term-surface)] border border-white/[0.04] animate-pulse"
              />
            ))}
          </div>
        ) : watchlistEmpty ? (
          <div className="p-5 text-center text-[11px] text-slate-400">
            Watchlist Anda masih kosong. Tambahkan emiten ke Pantauan Saya untuk memfilter jadwal katalis pribadi.
          </div>
        ) : mergedEvents.length === 0 ? (
          <div className="p-5 text-center text-[11px] text-slate-400 flex flex-col items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span>Belum ada agenda korporasi atau sinyal aksi korporasi yang cocok dengan filter ini.</span>
          </div>
        ) : (
          mergedEvents.map((ev) => {
            const kindMeta = getCatalystKindMeta(ev.kind);
            const tierBadge = getTierBadge(ev.epistemic.tier);
            return (
              <div
                key={ev.id}
                className="px-3 py-2 hover:bg-[#131926]/80 transition flex items-start justify-between gap-2.5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectStock(ev.ticker)}
                      className="px-1.5 py-0.5 rounded bg-[var(--term-hover)] hover:bg-[var(--term-teal)] border border-white/[0.10] font-mono text-[10.5px] font-bold text-white transition"
                      title={`Buka ${ev.ticker} di Terminal`}
                    >
                      {ev.ticker}
                    </button>
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[9.5px] font-medium ${getKindClass(
                        kindMeta.tone
                      )}`}
                    >
                      {kindMeta.shortLabel}
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[9px] font-mono ${tierBadge.className}`}
                      title={ev.epistemic.methodNote || ev.epistemic.sourceLabel}
                    >
                      {tierBadge.label}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectStock(ev.ticker)}
                    className="block text-left text-[11.5px] font-medium text-slate-100 hover:text-[var(--term-teal-bright)] leading-snug transition line-clamp-1"
                  >
                    {ev.title}
                  </button>

                  <div className="flex items-center gap-2 text-[10px] text-slate-400">
                    <span className="truncate">{ev.epistemic.sourceLabel}</span>
                    {ev.sourceUrl && (
                      <a
                        href={ev.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-[var(--term-teal-bright)] hover:underline shrink-0"
                      >
                        <span>Sumber</span>
                        <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0 font-mono tnum">
                  <span className="inline-block px-2 py-0.5 rounded bg-[var(--term-bg)] border border-[var(--term-border)] text-[10px] font-semibold text-slate-200">
                    {ev.dateLabel}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ExternalLink,
  Newspaper,
  Star,
  Target,
} from "lucide-react";
import {
  classifyCatalystRecency,
  getCatalystKindMeta,
  sanitizeHttpUrl,
  type EvidenceTier,
} from "@/lib/catalyst-ledger";
import { formatNewsTimestamp, formatPersen, formatRupiah } from "@/lib/format";
import type {
  WatchlistCatalystDigestSummary,
  WatchlistCatalystGroup,
} from "@/lib/morning-brief";
import type { LiveMarketNewsItem } from "@/types/market";
import { EASE_PREMIUM, SpotlightSurface } from "./newsMotion";

interface WatchlistCatalystDigestProps {
  digest: WatchlistCatalystDigestSummary;
  isLoading?: boolean;
  todayWibKey?: string;
  selectedTickerFilter: string | null;
  onFilterByTicker: (ticker: string) => void;
  onOpenStoryPreview: (story: LiveMarketNewsItem) => void;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onOpenTerminalWatchlist?: () => void;
}

type GroupFilterMode = "ALL" | "WITH_CATALYST" | "BUY_ZONE";

function getLightTierMeta(tier: EvidenceTier): { label: string; textClass: string } {
  switch (tier) {
    case "verified_live":
      return {
        label: "● Terverifikasi",
        textClass: "text-[#0D6343]",
      };
    case "scheduled_catalyst":
      return {
        label: "◌ Estimasi",
        textClass: "text-[#0D7680]",
      };
    case "media_claim":
      return {
        label: "○ Sinyal Berita",
        textClass: "text-amber-800",
      };
    default:
      return {
        label: "◇ Ilustrasi",
        textClass: "text-[#5A6068]",
      };
  }
}

function getLightKindAccent(tone: "emerald" | "teal" | "amber" | "crimson"): {
  borderClass: string;
  labelClass: string;
} {
  if (tone === "emerald") {
    return { borderClass: "border-l-[#0D6343]", labelClass: "text-[#0D6343]" };
  }
  if (tone === "amber") {
    return { borderClass: "border-l-amber-600", labelClass: "text-amber-800" };
  }
  if (tone === "crimson") {
    return { borderClass: "border-l-[#B91C1C]", labelClass: "text-[#B91C1C]" };
  }
  return { borderClass: "border-l-[#0D7680]", labelClass: "text-[#0D7680]" };
}

function getChangeColorClass(changePercent: number): string {
  if (changePercent > 0) return "text-[#0D6343]";
  if (changePercent < 0) return "text-[#B91C1C]";
  return "text-[#5A6068]";
}

function hasActiveGroupSignals(group: WatchlistCatalystGroup): boolean {
  return (
    group.catalysts.length > 0 ||
    group.newsItems.length > 0 ||
    group.targetStatus === "hit" ||
    group.targetStatus === "near"
  );
}

export const WatchlistCatalystDigest: React.FC<WatchlistCatalystDigestProps> = ({
  digest,
  isLoading = false,
  todayWibKey,
  selectedTickerFilter,
  onFilterByTicker,
  onOpenStoryPreview,
  onSelectStockFromNews,
  onOpenTerminalWatchlist,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [isExpanded, setIsExpanded] = useState<boolean>(true);
  const [filterMode, setFilterMode] = useState<GroupFilterMode>("ALL");
  const [showAllGroups, setShowAllGroups] = useState<boolean>(false);

  const filteredGroups = useMemo(() => {
    if (filterMode === "WITH_CATALYST") {
      return digest.groups.filter((g) => g.catalysts.length > 0);
    }
    if (filterMode === "BUY_ZONE") {
      return digest.groups.filter(
        (g) => g.targetStatus === "hit" || g.targetStatus === "near"
      );
    }
    return digest.groups;
  }, [digest.groups, filterMode]);

  const { activeGroups, quietGroups } = useMemo(() => {
    const active: WatchlistCatalystGroup[] = [];
    const quiet: WatchlistCatalystGroup[] = [];
    for (const group of filteredGroups) {
      if (hasActiveGroupSignals(group)) {
        active.push(group);
      } else {
        quiet.push(group);
      }
    }
    return { activeGroups: active, quietGroups: quiet };
  }, [filteredGroups]);

  const visibleActiveGroups = useMemo(
    () => (showAllGroups ? activeGroups : activeGroups.slice(0, 6)),
    [activeGroups, showAllGroups]
  );

  const buyZoneCount = useMemo(
    () =>
      digest.groups.filter(
        (g) => g.targetStatus === "hit" || g.targetStatus === "near"
      ).length,
    [digest.groups]
  );

  if (digest.groups.length === 0 && !isLoading) return null;

  const activeGridClass =
    visibleActiveGroups.length <= 2
      ? "grid grid-cols-1 md:grid-cols-2 gap-3"
      : "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3";

  return (
    <SpotlightSurface className="bg-[#FBFBFA] border border-[#D5D7DC] text-xs overflow-hidden">
      <section aria-label="Pengelompokan katalis dan berita Watchlist" className="relative z-10">
        {/* Editorial Header */}
        <div className="px-3.5 py-2.5 bg-[#F4F3EE]/85 border-b border-[#E5E5DC] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#1E7B85] text-white font-mono text-[10px] uppercase tracking-[0.1em] font-bold">
              <Calendar className="w-3 h-3" aria-hidden="true" />
              <span>
                {digest.scope === "watchlist" ? "Katalis Watchlist" : "Radar Katalis IDX30"}
              </span>
            </span>
            <h2 className="font-serif font-bold text-sm sm:text-[15px] text-[#1D1F23]">
              Pengelompokan agenda &amp; berita per emiten
            </h2>
            <span className="font-mono text-[10.5px] text-[#5A6068] tnum">
              {digest.totalUpcomingCatalysts} katalis &bull; {digest.totalMatchedNews} berita terkait
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {digest.scope === "preview" && onOpenTerminalWatchlist && (
              <button
                type="button"
                onClick={onOpenTerminalWatchlist}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-[#1E7B85]/40 bg-[#1E7B85]/8 hover:bg-[#1E7B85] text-[#0D7680] hover:text-white text-[11px] font-semibold transition"
              >
                <Star className="w-3 h-3" aria-hidden="true" />
                <span>Atur Watchlist</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-expanded={isExpanded}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#1D1F23] hover:text-[#0D7680] transition"
            >
              <span>{isExpanded ? "Sembunyikan" : "Tampilkan"}</span>
              <motion.span
                animate={{ rotate: isExpanded ? 180 : 0 }}
                transition={{ duration: 0.22, ease: EASE_PREMIUM }}
                className="inline-flex"
                aria-hidden="true"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </motion.span>
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="watchlist-catalyst-body"
              initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={shouldReduceMotion ? { opacity: 1 } : { opacity: 1, height: "auto" }}
              exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: shouldReduceMotion ? 0.12 : 0.28, ease: EASE_PREMIUM }}
              className="overflow-hidden"
            >
              <div className="p-3.5 space-y-3">
                {/* Filter Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {[
                      {
                        id: "ALL" as GroupFilterMode,
                        label: `Semua (${digest.groups.length})`,
                      },
                      {
                        id: "WITH_CATALYST" as GroupFilterMode,
                        label: `Ada Katalis (${digest.groups.filter((g) => g.catalysts.length > 0).length})`,
                      },
                      ...(buyZoneCount > 0
                        ? [
                            {
                              id: "BUY_ZONE" as GroupFilterMode,
                              label: `Area Beli (${buyZoneCount})`,
                            },
                          ]
                        : []),
                    ].map((tab) => {
                      const active = filterMode === tab.id;
                      const isFilteringTab = active && tab.id !== "ALL";
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setFilterMode(tab.id)}
                          className={`px-2.5 py-1 border font-medium transition ${
                            active
                              ? isFilteringTab
                                ? "bg-[#1E7B85] text-white border-[#1E7B85] font-semibold"
                                : "bg-[#1D1F23] text-white border-[#1D1F23] font-semibold"
                              : "bg-[#F4F3EE] text-[#4E5563] border-[#D5D7DC] hover:border-[#1E7B85] hover:text-[#1D1F23]"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </div>

                  {digest.scope === "preview" && (
                    <span className="text-[11px] text-[#5A6068]">
                      Watchlist Anda belum diisi — menampilkan sorotan emiten utama BEI.
                    </span>
                  )}
                </div>

                {isLoading && filteredGroups.length === 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                    {[0, 1, 2].map((idx) => (
                      <div
                        key={idx}
                        className="h-32 border border-[#E5E5DC] bg-[#F4F3EE]/60 animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredGroups.length === 0 ? (
                  <div className="py-5 px-4 text-center bg-[#F4F3EE]/60 border border-[#E5E5DC] text-[#5A6068]">
                    Belum ada emiten pada filter ini.{" "}
                    <button
                      type="button"
                      onClick={() => setFilterMode("ALL")}
                      className="font-semibold text-[#0D7680] hover:underline"
                    >
                      Tampilkan semua
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {visibleActiveGroups.length > 0 && (
                      <div className={activeGridClass}>
                        {visibleActiveGroups.map((group) => {
                          const isFiltered = selectedTickerFilter === group.ticker;
                          const changeClass = getChangeColorClass(group.changePercent);
                          return (
                            <article
                              key={group.ticker}
                              className="bg-[#FBFBFA] border border-[#D5D7DC] hover:border-[#1E7B85]/70 transition-colors flex flex-col justify-between"
                            >
                              <div>
                                {/* Card Header: Ticker + Price + Buy Target */}
                                <div className="px-3 py-2 border-b border-[#E5E5DC] bg-[#F4F3EE]/55 flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-mono font-bold text-sm text-[#1D1F23]">
                                        {group.ticker}
                                      </span>
                                      {group.targetStatus === "hit" && (
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[9.5px] font-mono font-bold bg-[#2EB886]/15 text-[#0D6343] border border-[#2EB886]/40">
                                          <Target className="w-2.5 h-2.5" aria-hidden="true" />
                                          Area Beli
                                        </span>
                                      )}
                                      {group.targetStatus === "near" && (
                                        <span className="px-1.5 py-0.5 text-[9.5px] font-mono font-semibold bg-amber-500/12 text-amber-800 border border-amber-500/35">
                                          Dekat Target
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[11px] text-[#5A6068] truncate">
                                      {group.companyName}
                                    </p>
                                  </div>

                                  <div className="text-right font-mono tnum shrink-0">
                                    {group.price > 0 ? (
                                      <>
                                        <div className="font-bold text-xs text-[#1D1F23]">
                                          {formatRupiah(group.price)}
                                        </div>
                                        <div className={`text-[10.5px] font-semibold ${changeClass}`}>
                                          {formatPersen(group.changePercent, 2, true)}
                                        </div>
                                      </>
                                    ) : (
                                      <span className="text-[10px] text-[#5A6068]">-</span>
                                    )}
                                  </div>
                                </div>

                                {/* Body: Slim Catalyst Lines + Headlines */}
                                <div className="p-3 space-y-2">
                                  {group.catalysts.length > 0 && (
                                    <div className="space-y-1.5">
                                      <div className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#5A6068] flex items-center gap-1 font-medium">
                                        <Calendar className="w-2.5 h-2.5 text-[#0D7680]" aria-hidden="true" />
                                        <span>Katalis Korporasi ({group.catalysts.length})</span>
                                      </div>
                                      <div className="space-y-1.5">
                                        {group.catalysts.slice(0, 2).map((ev) => {
                                          const kindMeta = getCatalystKindMeta(ev.kind);
                                          const kindAccent = getLightKindAccent(kindMeta.tone);
                                          const tierMeta = getLightTierMeta(ev.epistemic.tier);
                                          const recency = classifyCatalystRecency(
                                            ev.dateIso,
                                            todayWibKey
                                          );
                                          const safeSourceUrl = sanitizeHttpUrl(ev.sourceUrl);
                                          return (
                                            <div
                                              key={ev.id}
                                              className={`pl-2.5 py-1 border-l-2 ${kindAccent.borderClass} bg-[#F4F3EE]/45 pr-2 space-y-0.5`}
                                            >
                                              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] font-mono tnum">
                                                <div className="flex flex-wrap items-center gap-1.5">
                                                  <span className={`font-bold ${kindAccent.labelClass}`}>
                                                    {kindMeta.shortLabel}
                                                  </span>
                                                  <span className="text-[#9CA3AF]">&bull;</span>
                                                  <span className="font-semibold text-[#1D1F23]">
                                                    {ev.dateLabel}
                                                  </span>
                                                  {recency === "past" && (
                                                    <span className="px-1 py-[1px] bg-[#E5E5DC] text-[#4E5563] text-[9px] font-semibold uppercase tracking-wide">
                                                      Riwayat
                                                    </span>
                                                  )}
                                                  {recency === "today" && (
                                                    <span className="px-1 py-[1px] bg-[#1E7B85]/12 text-[#0D7680] text-[9px] font-semibold uppercase tracking-wide">
                                                      Hari ini
                                                    </span>
                                                  )}
                                                </div>

                                                <div className="flex items-center gap-2 text-[9.5px]">
                                                  <span
                                                    className={`font-medium ${tierMeta.textClass}`}
                                                    title={
                                                      ev.epistemic.methodNote ||
                                                      ev.epistemic.sourceLabel
                                                    }
                                                  >
                                                    {tierMeta.label}
                                                  </span>
                                                  {safeSourceUrl && (
                                                    <a
                                                      href={safeSourceUrl}
                                                      target="_blank"
                                                      rel="noopener noreferrer"
                                                      className="inline-flex items-center gap-0.5 text-[#0D7680] hover:underline"
                                                    >
                                                      <span>Sumber</span>
                                                      <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                                                    </a>
                                                  )}
                                                </div>
                                              </div>
                                              <p
                                                className={`text-[11px] font-medium leading-snug line-clamp-2 ${
                                                  recency === "past"
                                                    ? "text-[#4E5563]"
                                                    : "text-[#1D1F23]"
                                                }`}
                                              >
                                                {ev.title}
                                              </p>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  )}

                                  {group.newsItems.length > 0 && (
                                    <div className="space-y-1">
                                      <div className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[#5A6068] flex items-center gap-1 font-medium">
                                        <Newspaper className="w-2.5 h-2.5 text-[#0D7680]" aria-hidden="true" />
                                        <span>Berita Terkini ({group.totalNewsCount})</span>
                                      </div>
                                      <div className="divide-y divide-[#E5E5DC] border-t border-b border-[#E5E5DC]">
                                        {group.newsItems.slice(0, 2).map((story) => (
                                          <button
                                            key={story.id}
                                            type="button"
                                            onClick={() => onOpenStoryPreview(story)}
                                            className="w-full py-1.5 text-left group flex items-start justify-between gap-2 hover:bg-[#F4F3EE]/60 transition"
                                          >
                                            <div className="min-w-0 space-y-0.5">
                                              <p className="text-[11px] font-medium text-[#1D1F23] group-hover:text-[#0D7680] leading-snug line-clamp-2">
                                                {story.title}
                                              </p>
                                              <div className="flex items-center gap-1.5 text-[9.5px] font-mono text-[#5A6068] tnum">
                                                <span
                                                  className={
                                                    story.sentiment === "BULLISH"
                                                      ? "text-[#0D6343] font-semibold"
                                                      : story.sentiment === "BEARISH"
                                                        ? "text-[#B91C1C] font-semibold"
                                                        : "font-medium"
                                                  }
                                                >
                                                  {story.sentiment === "BULLISH"
                                                    ? "Positif"
                                                    : story.sentiment === "BEARISH"
                                                      ? "Negatif"
                                                      : "Netral"}
                                                </span>
                                                <span>&bull;</span>
                                                <span className="truncate">{story.publisher}</span>
                                                <span>&bull;</span>
                                                <span>
                                                  {formatNewsTimestamp(
                                                    story.publishedAt,
                                                    story.publishedWib,
                                                    todayWibKey,
                                                    true
                                                  )}
                                                </span>
                                              </div>
                                            </div>
                                            <ArrowUpRight
                                              className="w-3 h-3 text-[#5A6068] group-hover:text-[#0D7680] shrink-0 mt-0.5"
                                              aria-hidden="true"
                                            />
                                          </button>
                                        ))}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Card Footer Actions */}
                              <div className="px-3 py-1.5 border-t border-[#E5E5DC] bg-[#F4F3EE]/40 flex items-center justify-between gap-2 text-[11px]">
                                {group.totalNewsCount > 0 || isFiltered ? (
                                  <button
                                    type="button"
                                    onClick={() => onFilterByTicker(group.ticker)}
                                    aria-pressed={isFiltered}
                                    className={`font-medium transition ${
                                      isFiltered
                                        ? "text-[#0D7680] font-bold underline"
                                        : "text-[#4E5563] hover:text-[#0D7680]"
                                    }`}
                                  >
                                    {isFiltered
                                      ? "Filter aktif"
                                      : `Saring berita (${group.totalNewsCount})`}
                                  </button>
                                ) : (
                                  <span
                                    aria-disabled="true"
                                    className="font-mono text-[10.5px] text-[#5A6068] select-none"
                                  >
                                    0 berita
                                  </span>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    onSelectStockFromNews(
                                      group.ticker,
                                      "",
                                      group.newsItems[0]?.title || `Riset ${group.ticker}`,
                                      group.newsItems[0]
                                    )
                                  }
                                  className="inline-flex items-center gap-1 font-semibold text-[#0D7680] hover:underline"
                                >
                                  <span>Terminal {group.ticker}</span>
                                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                </button>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    )}

                    {/* Compact Quiet-Ticker Strip untuk emiten tanpa katalis/berita agar bebas ruang kosong */}
                    {quietGroups.length > 0 && (
                      <div
                        data-testid="quiet-watchlist-strip"
                        className="pt-2 border-t border-[#E5E5DC] flex flex-wrap items-center gap-2 text-[11px]"
                      >
                        <span className="font-mono text-[10px] uppercase tracking-[0.08em] text-[#5A6068] font-medium shrink-0">
                          Belum ada katalis / berita 3 hari terakhir:
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {quietGroups.map((group) => {
                            const changeClass = getChangeColorClass(group.changePercent);
                            return (
                              <button
                                key={group.ticker}
                                type="button"
                                onClick={() =>
                                  onSelectStockFromNews(
                                    group.ticker,
                                    "",
                                    `Riset ${group.ticker}`
                                  )
                                }
                                title={`${group.companyName} — Buka di Terminal ${group.ticker}`}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#F4F3EE] hover:bg-[#EAE8E0] border border-[#D5D7DC] hover:border-[#1E7B85] transition text-[#1D1F23]"
                              >
                                <span className="font-mono font-bold">{group.ticker}</span>
                                {group.price > 0 && (
                                  <>
                                    <span className="font-mono text-[10.5px] text-[#4E5563] tnum">
                                      {formatRupiah(group.price)}
                                    </span>
                                    <span
                                      className={`font-mono text-[10.5px] font-semibold tnum ${changeClass}`}
                                    >
                                      {formatPersen(group.changePercent, 2, true)}
                                    </span>
                                  </>
                                )}
                                <span className="text-[#5A6068] text-[10px]">&bull; 0 berita</span>
                                <ArrowRight
                                  className="w-3 h-3 text-[#0D7680]"
                                  aria-hidden="true"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {activeGroups.length > 6 && (
                  <div className="flex justify-center pt-1">
                    <button
                      type="button"
                      onClick={() => setShowAllGroups((prev) => !prev)}
                      className="px-4 py-1.5 border border-[#D5D7DC] bg-[#F4F3EE] hover:border-[#1E7B85] text-[11px] font-semibold text-[#1D1F23] transition"
                    >
                      {showAllGroups
                        ? "Tampilkan lebih sedikit"
                        : `Lihat semua ${activeGroups.length} emiten aktif`}
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </SpotlightSurface>
  );
};

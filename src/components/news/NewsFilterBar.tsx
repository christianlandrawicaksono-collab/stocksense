"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bookmark, Film, Star, X } from "lucide-react";
import type { LiveMarketNewsItem, MacroCategory, SentimentType } from "@/types/market";
import type { MarketProvider } from "@/lib/market-data";
import type { NewsPublisherGroup, NewsTimeRange } from "@/lib/news-brief";
import { EASE_PREMIUM, SPRING_INDICATOR } from "./newsMotion";

export type NewsFilterCategory = "ALL" | MacroCategory | "CORPORATE";
export type NewsFilterSentiment = "ALL" | SentimentType;

const PUBLISHER_PILLS: readonly { id: NewsPublisherGroup; label: string }[] = [
  { id: "ALL", label: "Semua media" },
  { id: "CNBC", label: "CNBC" },
  { id: "ANTARA", label: "ANTARA" },
  { id: "CNN", label: "CNN" },
  { id: "KONTAN", label: "Kontan" },
  { id: "OTHER", label: "Lainnya" },
];

const CATEGORY_TABS: readonly { id: NewsFilterCategory; label: string }[] = [
  { id: "ALL", label: "Semua" },
  { id: "CORPORATE", label: "Korporasi & bursa" },
  { id: "MONETARY_CURRENCY", label: "Moneter dan FX" },
  { id: "GLOBAL_MACRO", label: "Makro global" },
  { id: "DOMESTIC_POLITICS", label: "Politik dan fiskal" },
  { id: "COMMODITIES", label: "Komoditas & energi" },
];

interface NewsFilterBarProps {
  provider: MarketProvider;
  totalLiveNewsCount: number;
  todayNewsCount: number;
  categoryCounts: Record<string, number>;
  publisherCounts: Record<NewsPublisherGroup, number>;
  selectedCategory: NewsFilterCategory;
  onSelectCategory: (cat: NewsFilterCategory) => void;
  selectedTimeRange: NewsTimeRange;
  onSelectTimeRange: (range: NewsTimeRange) => void;
  watchlistSize: number;
  liveWatchlistCount: number;
  onlyWatchlist: boolean;
  onToggleWatchlist: () => void;
  onOpenTerminalWatchlist?: () => void;
  selectedSentiment: NewsFilterSentiment;
  onSelectSentiment: (sentiment: NewsFilterSentiment) => void;
  selectedPublisherGroup: NewsPublisherGroup;
  onSelectPublisherGroup: (group: NewsPublisherGroup) => void;
  onlyVideoView: boolean;
  onToggleVideoView: () => void;
  onlyBookmarked: boolean;
  bookmarkedCount: number;
  onToggleBookmarkedView: () => void;
  selectedTickerFilter: string | null;
  filteredLiveNewsCount: number;
  activeBriefHeadline: string;
  onClearTickerFilter: () => void;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
}

export const NewsFilterBar: React.FC<NewsFilterBarProps> = ({
  provider,
  totalLiveNewsCount,
  todayNewsCount,
  categoryCounts,
  publisherCounts,
  selectedCategory,
  onSelectCategory,
  selectedTimeRange,
  onSelectTimeRange,
  watchlistSize,
  liveWatchlistCount,
  onlyWatchlist,
  onToggleWatchlist,
  onOpenTerminalWatchlist,
  selectedSentiment,
  onSelectSentiment,
  selectedPublisherGroup,
  onSelectPublisherGroup,
  onlyVideoView,
  onToggleVideoView,
  onlyBookmarked,
  bookmarkedCount,
  onToggleBookmarkedView,
  selectedTickerFilter,
  filteredLiveNewsCount,
  activeBriefHeadline,
  onClearTickerFilter,
  onSelectStockFromNews,
}) => {
  return (
    <>
      {/* Interactive Broadsheet Filter Bar (Sliding layoutId Tabs + Hari ini/3 Hari + Watchlist + Sentiment) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D5D7DC] text-xs">
        <div
          role="tablist"
          aria-label="Kategori berita pasar"
          className="w-full lg:w-auto flex items-center gap-x-4 sm:gap-x-5 overflow-x-auto scrollbar-none news-tabs-fade pr-5 lg:pr-0"
        >
          {CATEGORY_TABS.map((cat) => {
            const count = categoryCounts[cat.id] ?? 0;
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectCategory(cat.id)}
                className={`relative min-h-[42px] inline-flex items-center gap-1.5 px-0.5 transition-colors whitespace-nowrap -mb-px ${
                  isSelected
                    ? "text-[#1D1F23] font-bold"
                    : count === 0
                      ? "text-[#848B99]/70 hover:text-[#676E7E] font-medium"
                      : "text-[#676E7E] hover:text-[#1D1F23] font-medium"
                }`}
              >
                <span>{cat.label}</span>
                {totalLiveNewsCount > 0 && (
                  <span
                    className={`font-mono text-[10px] tnum ${
                      isSelected
                        ? "text-[#1E7B85]"
                        : count === 0
                          ? "text-[#848B99]/60"
                          : "text-[#848B99]"
                    }`}
                  >
                    ({count})
                  </span>
                )}
                {isSelected && (
                  <motion.span
                    layoutId="news-category-underline"
                    transition={SPRING_INDICATOR}
                    aria-hidden="true"
                    className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#1E7B85]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2 pb-2">
          {/* Filter Rentang Waktu: Semua (3 hari) vs Hari ini (berita terbaru) */}
          <div
            role="group"
            aria-label="Rentang waktu berita"
            className="flex items-center bg-[#F4F3EE] border border-[#D5D7DC] text-[11px] p-0.5"
          >
            {[
              {
                id: "ALL" as NewsTimeRange,
                label: "3 Hari",
                count: totalLiveNewsCount,
                title: "Tampilkan seluruh berita maksimal 3 hari terakhir",
              },
              {
                id: "TODAY" as NewsTimeRange,
                label: "Hari ini",
                count: todayNewsCount,
                title: "Saring hanya berita baru yang terbit hari ini (WIB)",
              },
            ].map((opt) => {
              const isActive = selectedTimeRange === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-pressed={isActive}
                  onClick={() => onSelectTimeRange(opt.id)}
                  className={`relative h-[30px] px-2.5 inline-flex items-center gap-1.5 font-medium transition-colors z-10 ${
                    isActive ? "text-white font-semibold" : "text-[#676E7E] hover:text-[#1D1F23]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="news-time-pill"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute inset-0 bg-[#1D1F23] -z-10"
                    />
                  )}
                  {opt.id === "TODAY" && opt.count > 0 && (
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive ? "bg-[#5EEAD4]" : "bg-[#2EB886]"
                      }`}
                    />
                  )}
                  <span>{opt.label}</span>
                  {totalLiveNewsCount > 0 && (
                    <span
                      className={`font-mono text-[10px] tnum ${
                        isActive ? "text-white/80" : "text-[#848B99]"
                      }`}
                    >
                      ({opt.count})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {watchlistSize > 0 ? (
            <button
              type="button"
              aria-pressed={onlyWatchlist}
              onClick={onToggleWatchlist}
              className={`h-[34px] inline-flex items-center space-x-1.5 px-2.5 border text-[11px] font-semibold transition active:scale-[0.98] ${
                onlyWatchlist
                  ? "bg-[#1E7B85] text-white border-[#1E7B85]"
                  : "bg-[#F4F3EE] text-[#1D1F23] hover:border-[#1E7B85] border-[#D5D7DC]"
              }`}
              title="Saring hanya berita saham Watchlist Saya"
            >
              <Bookmark className="w-3 h-3" aria-hidden="true" />
              <span>Watchlist ({liveWatchlistCount})</span>
            </button>
          ) : (
            onOpenTerminalWatchlist && (
              <button
                type="button"
                onClick={onOpenTerminalWatchlist}
                className="h-[34px] inline-flex items-center space-x-1.5 px-2.5 border border-[#D5D7DC] bg-[#F4F3EE] hover:border-[#1E7B85] text-[#676E7E] hover:text-[#1E7B85] text-[11px] font-medium transition"
                title="Pilih saham favorit di Watchlist Terminal agar beritanya diprioritaskan di sini"
              >
                <Star className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                <span>Atur Watchlist</span>
              </button>
            )
          )}

          {/* Toggle Sentimen dengan sliding layoutId pill */}
          <div
            role="group"
            aria-label="Filter sentimen berita"
            className="flex items-center bg-[#F4F3EE] border border-[#D5D7DC] text-[11px] p-0.5"
          >
            {[
              { id: "ALL" as NewsFilterSentiment, label: "Semua", title: "Tampilkan semua sentimen" },
              {
                id: "BULLISH" as NewsFilterSentiment,
                label: "Positif",
                title: "Hanya berita sentimen positif",
              },
              {
                id: "BEARISH" as NewsFilterSentiment,
                label: "Negatif",
                title: "Hanya berita sentimen negatif",
              },
            ].map((opt) => {
              const isActive = selectedSentiment === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  aria-pressed={isActive}
                  onClick={() => onSelectSentiment(opt.id)}
                  className={`relative h-[30px] px-2.5 font-medium transition-colors z-10 ${
                    isActive ? "text-white font-semibold" : "text-[#676E7E] hover:text-[#1D1F23]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="news-sentiment-pill"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute inset-0 bg-[#1E7B85] -z-10"
                    />
                  )}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Strip Filter Sumber Media Terpercaya + Berita Tersimpan + Pintasan Keyboard */}
      {provider === "yahoo" && (totalLiveNewsCount > 0 || bookmarkedCount > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 text-[11px]">
          <div
            role="group"
            aria-label="Filter sumber media"
            className="flex flex-wrap items-center gap-1"
          >
            <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#848B99] mr-1">
              Media:
            </span>
            {PUBLISHER_PILLS.filter(
              (pill) =>
                pill.id === "ALL" ||
                publisherCounts[pill.id] > 0 ||
                selectedPublisherGroup === pill.id
            ).map((pill) => {
              const isActive = selectedPublisherGroup === pill.id;
              const count = publisherCounts[pill.id] ?? 0;
              return (
                <button
                  key={pill.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelectPublisherGroup(pill.id)}
                  className={`relative px-2.5 py-1 border font-medium transition-colors z-10 ${
                    isActive
                      ? "text-white border-[#1D1F23] font-semibold"
                      : "bg-[#FBFBFA] border-[#D5D7DC] text-[#4E5563] hover:border-[#1E7B85] hover:text-[#1D1F23]"
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="news-publisher-pill"
                      transition={SPRING_INDICATOR}
                      aria-hidden="true"
                      className="absolute inset-0 bg-[#1D1F23] -z-10"
                    />
                  )}
                  <span>{pill.label}</span>
                  <span
                    className={`ml-1 font-mono text-[10px] tnum ${
                      isActive ? "text-white/75" : "text-[#848B99]"
                    }`}
                  >
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {provider === "yahoo" && (
              <button
                type="button"
                aria-pressed={onlyVideoView}
                onClick={onToggleVideoView}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 border font-semibold transition ${
                  onlyVideoView
                    ? "bg-[#1D1F23] text-white border-[#1D1F23]"
                    : "bg-[#F4F3EE] text-[#1D1F23] hover:border-[#1E7B85] border-[#D5D7DC]"
                }`}
                title="Tampilkan koleksi berita video & siaran TV pasar secara terpisah"
              >
                <Film
                  className={`w-3 h-3 ${onlyVideoView ? "text-[#2DD4BF]" : "text-[#1E7B85]"}`}
                  aria-hidden="true"
                />
                <span>Video</span>
              </button>
            )}

            <button
              type="button"
              aria-pressed={onlyBookmarked}
              onClick={onToggleBookmarkedView}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border font-semibold transition ${
                onlyBookmarked
                  ? "bg-[#1E7B85] text-white border-[#1E7B85]"
                  : "bg-[#F4F3EE] text-[#1D1F23] hover:border-[#1E7B85] border-[#D5D7DC]"
              }`}
              title="Tampilkan daftar berita yang Anda simpan di perangkat ini"
            >
              <Bookmark
                className={`w-3 h-3 ${
                  onlyBookmarked
                    ? "fill-white"
                    : bookmarkedCount > 0
                      ? "text-[#1E7B85] fill-[#1E7B85]/20"
                      : "text-[#676E7E]"
                }`}
                aria-hidden="true"
              />
              <span>Tersimpan ({bookmarkedCount})</span>
            </button>

            <span className="hidden xl:inline-flex items-center gap-1.5 font-mono text-[10px] text-[#848B99]">
              <kbd className="px-1 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                /
              </kbd>
              <span>Cari</span>
              <span className="text-[#C5C7CE]">&bull;</span>
              <kbd className="px-1 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                J
              </kbd>
              <kbd className="px-1 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                K
              </kbd>
              <span>Navigasi</span>
              <span className="text-[#C5C7CE]">&bull;</span>
              <kbd className="px-1 py-0.5 bg-[#F4F3EE] border border-[#D5D7DC] text-[#1D1F23]">
                Enter
              </kbd>
              <span>Baca</span>
            </span>
          </div>
        </div>
      )}

      {/* Active Ticker Filter Banner from "Disorot" */}
      <AnimatePresence>
        {selectedTickerFilter && (
          <motion.div
            key="active-ticker-banner"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: EASE_PREMIUM }}
            className="bg-[#1E7B85]/[0.06] border border-[#1E7B85]/35 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[#676E7E]">Menyaring berita emiten:</span>
              <button
                type="button"
                onClick={onClearTickerFilter}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#1E7B85] hover:bg-[#166068] text-white font-mono font-semibold text-[11px] transition"
                title={`Hapus filter ${selectedTickerFilter}`}
              >
                <span>{selectedTickerFilter}</span>
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
              <span className="text-[11px] text-[#676E7E]">
                ({filteredLiveNewsCount} berita)
              </span>
            </div>

            <div className="flex items-center gap-3 text-[11px]">
              <button
                type="button"
                onClick={() =>
                  onSelectStockFromNews(selectedTickerFilter, "", activeBriefHeadline)
                }
                className="inline-flex items-center space-x-1 font-semibold text-[#1E7B85] hover:underline"
              >
                <span>Buka {selectedTickerFilter} di Terminal</span>
                <ArrowRight className="w-3 h-3" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onClearTickerFilter}
                className="text-[#676E7E] hover:text-[#1D1F23] hover:underline"
              >
                Tampilkan semua
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

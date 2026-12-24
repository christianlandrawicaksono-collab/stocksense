"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Activity, Newspaper, Plus, Search, TrendingUp, Video, X } from "lucide-react";
import { LIVE_MARKET_TICKERS } from "@/data/macroData";
import { STOCKS_DATA } from "@/data/stocksData";
import { formatPersen, formatRupiah } from "@/lib/format";
import { IDX_LQ45_UNIVERSE } from "@/lib/idx-universe";
import {
  searchStocks,
  type MarketProvider,
  type MarketQuote,
  type StockSearchItem,
} from "@/lib/market-data";
import type { NewsVideoItem } from "@/lib/news-video";
import { MACRO_TRANSMISSION_HINTS, type CanvasTheme } from "@/lib/research-canvas";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export type CanvasInsertTab = "stock" | "news" | "macro" | "video";

interface CanvasInsertDrawerProps {
  isOpen: boolean;
  initialTab: CanvasInsertTab;
  boardTheme: CanvasTheme;
  provider?: MarketProvider;
  quotes: Record<string, MarketQuote>;
  liveNewsItems: LiveMarketNewsItem[];
  macroTickers?: readonly MarketTickerItem[];
  videoItems?: readonly NewsVideoItem[];
  pinnedTickers: ReadonlySet<string>;
  pinnedArticleIds: ReadonlySet<string>;
  pinnedMacroSymbols: ReadonlySet<string>;
  pinnedVideoIds: ReadonlySet<string>;
  onAddStock: (stock: { ticker: string; name: string; sector: string }) => void;
  onAddNews: (story: LiveMarketNewsItem) => void;
  onAddMacro: (macro: { symbol: string; name?: string; note?: string }) => void;
  onAddVideo: (video: NewsVideoItem) => void;
  onClose: () => void;
}

export const CanvasInsertDrawer: React.FC<CanvasInsertDrawerProps> = ({
  isOpen,
  initialTab,
  boardTheme,
  provider = "illustrative",
  quotes,
  liveNewsItems,
  macroTickers = [],
  videoItems = [],
  pinnedTickers,
  pinnedArticleIds,
  pinnedMacroSymbols,
  pinnedVideoIds,
  onAddStock,
  onAddNews,
  onAddMacro,
  onAddVideo,
  onClose,
}) => {
  const [tab, setTab] = useState<CanvasInsertTab>(initialTab);
  const [query, setQuery] = useState<string>("");
  const [remoteSearchState, setRemoteSearchState] = useState<{
    query: string;
    items: StockSearchItem[];
  }>({ query: "", items: [] });

  const isWarm = boardTheme === "warm";
  const trimmedLowerQuery = query.trim().toLowerCase();
  const shouldRemoteSearch =
    isOpen && tab === "stock" && provider === "yahoo" && trimmedLowerQuery.length >= 2;
  const isRemoteSearching =
    shouldRemoteSearch && remoteSearchState.query !== trimmedLowerQuery;

  useEffect(() => {
    if (!shouldRemoteSearch) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void searchStocks(trimmedLowerQuery, controller.signal)
        .then((items) => {
          if (controller.signal.aborted) return;
          setRemoteSearchState({
            query: trimmedLowerQuery,
            items,
          });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setRemoteSearchState({
            query: trimmedLowerQuery,
            items: [],
          });
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [shouldRemoteSearch, trimmedLowerQuery]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const stockCandidates = useMemo(() => {
    const map = new Map<
      string,
      { ticker: string; name: string; sector: string; price: number; changePct: number }
    >();
    for (const s of STOCKS_DATA) {
      const q = quotes[s.ticker];
      map.set(s.ticker, {
        ticker: s.ticker,
        name: q?.name || s.name,
        sector: q?.sector || s.sector,
        price: q?.price ?? s.currentPrice,
        changePct: q?.changePercent ?? s.change1D,
      });
    }
    for (const entry of IDX_LQ45_UNIVERSE) {
      if (!map.has(entry.ticker)) {
        const q = quotes[entry.ticker];
        map.set(entry.ticker, {
          ticker: entry.ticker,
          name: q?.name || entry.name,
          sector: entry.sector,
          price: q?.price ?? entry.fallback.price,
          changePct: q?.changePercent ?? entry.fallback.changePercent,
        });
      }
    }
    for (const [ticker, q] of Object.entries(quotes)) {
      if (!map.has(ticker) && /^[A-Z]{4}$/.test(ticker)) {
        map.set(ticker, {
          ticker,
          name: q.name || ticker,
          sector: q.sector || "Saham BEI",
          price: q.price,
          changePct: q.changePercent,
        });
      }
    }
    if (shouldRemoteSearch && remoteSearchState.query === trimmedLowerQuery) {
      for (const r of remoteSearchState.items) {
        const ticker = r.ticker.trim().toUpperCase();
        if (!/^[A-Z]{4}$/.test(ticker) || map.has(ticker)) continue;
        const q = quotes[ticker];
        map.set(ticker, {
          ticker,
          name: q?.name || r.name || ticker,
          sector: q?.sector || r.sector || "Saham BEI",
          price: q?.price ?? 0,
          changePct: q?.changePercent ?? 0,
        });
      }
    }
    const list = Array.from(map.values());
    if (!trimmedLowerQuery) return list;
    return list.filter(
      (item) =>
        item.ticker.toLowerCase().includes(trimmedLowerQuery) ||
        item.name.toLowerCase().includes(trimmedLowerQuery) ||
        item.sector.toLowerCase().includes(trimmedLowerQuery)
    );
  }, [quotes, trimmedLowerQuery, shouldRemoteSearch, remoteSearchState]);

  const customTickerCandidate = useMemo(() => {
    const upper = query.trim().toUpperCase();
    if (!/^[A-Z]{4}$/.test(upper)) return null;
    if (stockCandidates.some((s) => s.ticker === upper)) return null;
    return upper;
  }, [query, stockCandidates]);

  const filteredNews = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return liveNewsItems.slice(0, 24);
    return liveNewsItems
      .filter(
        (n) =>
          n.title.toLowerCase().includes(trimmed) ||
          n.publisher.toLowerCase().includes(trimmed) ||
          n.tickers.some((t) => t.toLowerCase().includes(trimmed))
      )
      .slice(0, 24);
  }, [liveNewsItems, query]);

  const filteredMacros = useMemo(() => {
    const source = macroTickers.length > 0 ? macroTickers : LIVE_MARKET_TICKERS;
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return source;
    return source.filter(
      (m) =>
        m.symbol.toLowerCase().includes(trimmed) || m.name.toLowerCase().includes(trimmed)
    );
  }, [macroTickers, query]);

  const filteredVideos = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return videoItems.slice(0, 16);
    return videoItems
      .filter(
        (v) =>
          v.title.toLowerCase().includes(trimmed) ||
          v.channelName.toLowerCase().includes(trimmed) ||
          v.matchedTickers.some((t) => t.toLowerCase().includes(trimmed))
      )
      .slice(0, 16);
  }, [videoItems, query]);

  if (!isOpen) return null;

  const tabs: { id: CanvasInsertTab; label: string; icon: React.ReactNode }[] = [
    { id: "stock", label: "Saham", icon: <TrendingUp className="w-3 h-3" /> },
    { id: "news", label: "Berita", icon: <Newspaper className="w-3 h-3" /> },
    { id: "macro", label: "Makro", icon: <Activity className="w-3 h-3" /> },
    { id: "video", label: "Video", icon: <Video className="w-3 h-3" /> },
  ];

  return (
    <div
      role="dialog"
      aria-label="Tambah kartu ke Canvas"
      data-canvas-scrollable="true"
      onPointerDown={(e) => e.stopPropagation()}
      className={`absolute top-3 right-3 bottom-3 z-40 w-[348px] max-w-[calc(100%-24px)] rounded-[8px] border flex flex-col overflow-hidden shadow-2xl ${
        isWarm
          ? "bg-[#FBFBFA] border-[#D5D2C9] text-[#1D1F23]"
          : "bg-[#0D1118] border-[#253145] text-slate-100"
      }`}
    >
      {/* Header */}
      <div
        className={`px-2.5 py-2 border-b flex items-center justify-between gap-1.5 ${
          isWarm ? "bg-[#F3F1EA] border-[#DFDAD0]" : "bg-[#0A0E15] border-[#1B2230]"
        }`}
      >
        <div
          role="tablist"
          aria-label="Jenis kartu Canvas"
          className="flex items-center gap-0.5 flex-wrap"
        >
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-[3px] text-[10.5px] font-medium transition ${
                tab === item.id
                  ? isWarm
                    ? "bg-[#1D1F23] text-white"
                    : "bg-[#161E2B] text-[#2DD4BF] border border-[#2A3446]"
                  : isWarm
                  ? "text-[#5A6068] hover:text-[#1D1F23]"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel tambah kartu"
          className={`p-1 rounded-[2px] transition shrink-0 ${
            isWarm
              ? "text-[#5A6068] hover:bg-[#E5E2D9] hover:text-[#1D1F23]"
              : "text-slate-400 hover:bg-[#161E2B] hover:text-white"
          }`}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Search */}
      <div
        className={`p-2 border-b ${isWarm ? "border-[#E6E3DA]" : "border-[#1B2230]"}`}
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            id="canvas-insert-search"
            name="canvasInsertSearch"
            type="text"
            aria-label="Cari kartu untuk ditambahkan ke Canvas"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === "stock"
                ? "Cari kode IDX30/LQ45 atau 4 huruf BEI..."
                : tab === "news"
                ? "Cari judul berita atau ticker..."
                : tab === "macro"
                ? "Cari indikator makro (US 10Y, DXY, BRENT)..."
                : "Cari klip video CNBC ID / IDX Channel..."
            }
            className={`w-full pl-8 pr-2.5 py-1.5 rounded-[3px] border text-xs focus:outline-none ${
              isWarm
                ? "bg-[#F4F3EE] border-[#D5D2C9] text-[#1D1F23] focus:border-[#1E7B85]"
                : "bg-[#080B11] border-[#1F293B] text-slate-100 focus:border-[#2DD4BF]/60"
            }`}
          />
        </div>
      </div>

      {/* Results List */}
      <div
        data-testid="canvas-insert-results"
        className={`flex-1 overflow-y-auto divide-y divide-current/10 ${
          isWarm ? "warm-scroll" : "terminal-scroll"
        }`}
      >
        {tab === "stock" && (
          <>
            {isRemoteSearching && (
              <div className="px-3 py-2 text-[11px] font-mono opacity-65">
                Mencari emiten BEI...
              </div>
            )}
            {customTickerCandidate && (
              <button
                type="button"
                onClick={() =>
                  onAddStock({
                    ticker: customTickerCandidate,
                    name: `Emiten ${customTickerCandidate}`,
                    sector: "Saham BEI",
                  })
                }
                className={`w-full px-3 py-2.5 flex items-center justify-between text-left text-xs transition ${
                  isWarm ? "hover:bg-[#F3F1EA]" : "hover:bg-[#141B27]"
                }`}
              >
                <div>
                  <span
                    className={`font-mono font-bold ${
                      isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"
                    }`}
                  >
                    + {customTickerCandidate}
                  </span>
                  <span className="block text-[10.5px] opacity-65">
                    Tambahkan kartu chart kode BEI kustom
                  </span>
                </div>
                <Plus
                  className={`w-3.5 h-3.5 ${
                    isWarm ? "text-[#0D7680]" : "text-[#2DD4BF]"
                  }`}
                />
              </button>
            )}
            {stockCandidates.map((s) => {
              const pinned = pinnedTickers.has(s.ticker);
              return (
                <button
                  key={s.ticker}
                  type="button"
                  disabled={pinned}
                  onClick={() =>
                    onAddStock({ ticker: s.ticker, name: s.name, sector: s.sector })
                  }
                  className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left text-xs transition disabled:opacity-45 ${
                    isWarm ? "hover:bg-[#F3F1EA]" : "hover:bg-[#141B27]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold">{s.ticker}</span>
                      <span className="text-[10px] opacity-55 truncate">{s.sector}</span>
                    </div>
                    <span className="text-[10.5px] opacity-70 truncate block">{s.name}</span>
                  </div>
                  <div className="text-right font-mono tnum shrink-0">
                    <div className="text-[11px] font-semibold">
                      {s.price > 0 ? formatRupiah(s.price) : "-"}
                    </div>
                    <div
                      className={`text-[10px] ${
                        pinned
                          ? "opacity-60"
                          : s.changePct >= 0
                          ? isWarm
                            ? "text-[#0D6343]"
                            : "text-[#22C55E]"
                          : isWarm
                          ? "text-[#990F3D]"
                          : "text-[#EF4444]"
                      }`}
                    >
                      {pinned ? "Sudah di papan" : formatPersen(s.changePct, 1, true)}
                    </div>
                  </div>
                </button>
              );
            })}
            {!isRemoteSearching &&
              !customTickerCandidate &&
              stockCandidates.length === 0 && (
                <div className="p-6 text-center text-xs opacity-60">
                  Emiten tidak ditemukan. Ketik 4 huruf kode saham BEI atau kata kunci lain.
                </div>
              )}
          </>
        )}

        {tab === "news" &&
          (filteredNews.length === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">
              Belum ada berita live yang cocok untuk disematkan.
            </div>
          ) : (
            filteredNews.map((story) => {
              const pinned = pinnedArticleIds.has(story.id);
              return (
                <button
                  key={story.id}
                  type="button"
                  disabled={pinned}
                  onClick={() => onAddNews(story)}
                  className={`w-full px-3 py-2.5 text-left space-y-1 transition disabled:opacity-45 ${
                    isWarm ? "hover:bg-[#F3F1EA]" : "hover:bg-[#141B27]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                    <span
                      className={
                        isWarm ? "text-[#990F3D] font-semibold" : "text-[#F87171] font-semibold"
                      }
                    >
                      {story.publisher}
                    </span>
                    <span className="opacity-60">
                      {pinned ? "Sudah dipin" : story.publishedWib}
                    </span>
                  </div>
                  <p className="text-xs font-serif font-semibold leading-snug line-clamp-2">
                    {story.title}
                  </p>
                </button>
              );
            })
          ))}

        {tab === "macro" &&
          (filteredMacros.length === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">
              Indikator makro tidak ditemukan.
            </div>
          ) : (
            filteredMacros.map((m) => {
              const upper = m.symbol.trim().toUpperCase();
              const pinned = pinnedMacroSymbols.has(upper);
              const isUp = m.change >= 0;
              return (
                <button
                  key={m.symbol}
                  type="button"
                  disabled={pinned}
                  onClick={() =>
                    onAddMacro({
                      symbol: upper,
                      name: m.name,
                      note: MACRO_TRANSMISSION_HINTS[upper],
                    })
                  }
                  className={`w-full px-3 py-2.5 flex items-start justify-between gap-2 text-left text-xs transition disabled:opacity-45 ${
                    isWarm ? "hover:bg-[#F3F1EA]" : "hover:bg-[#141B27]"
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold">{m.symbol}</span>
                      <span className="text-[10px] opacity-60 truncate">{m.name}</span>
                    </div>
                    <p className="text-[10.5px] opacity-65 line-clamp-2 leading-snug">
                      {MACRO_TRANSMISSION_HINTS[upper] || "Driver makro acuan pasar."}
                    </p>
                  </div>
                  <div className="text-right font-mono tnum shrink-0">
                    <div className="text-[11px] font-semibold">{m.value}</div>
                    <div
                      className={`text-[10px] ${
                        pinned
                          ? "opacity-60"
                          : isUp
                          ? isWarm
                            ? "text-[#0D6343]"
                            : "text-[#22C55E]"
                          : isWarm
                          ? "text-[#990F3D]"
                          : "text-[#EF4444]"
                      }`}
                    >
                      {pinned ? "Sudah di papan" : formatPersen(m.change, 2, true)}
                    </div>
                  </div>
                </button>
              );
            })
          ))}

        {tab === "video" &&
          (filteredVideos.length === 0 ? (
            <div className="p-6 text-center text-xs opacity-60">
              Belum ada klip Video Desk tersedia saat ini.
            </div>
          ) : (
            filteredVideos.map((video) => {
              const pinned = pinnedVideoIds.has(video.id);
              return (
                <button
                  key={video.id}
                  type="button"
                  disabled={pinned}
                  onClick={() => onAddVideo(video)}
                  className={`w-full px-3 py-2.5 flex items-start gap-2.5 text-left transition disabled:opacity-45 ${
                    isWarm ? "hover:bg-[#F3F1EA]" : "hover:bg-[#141B27]"
                  }`}
                >
                  <div className="relative w-20 h-12 rounded-[3px] overflow-hidden bg-black shrink-0 mt-0.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={video.thumbnailUrl}
                      alt={video.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {(video.isLive || video.durationLabel) && (
                      <span
                        className={`absolute bottom-0.5 right-0.5 px-1 rounded text-[8.5px] font-mono font-bold ${
                          video.isLive ? "bg-[#E11D48] text-white" : "bg-black/80 text-white"
                        }`}
                      >
                        {video.isLive ? "LIVE" : video.durationLabel}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center justify-between gap-1 text-[9.5px] font-mono">
                      <span
                        className={
                          isWarm ? "text-[#990F3D] font-semibold" : "text-[#FB7185] font-semibold"
                        }
                      >
                        {video.channelName}
                      </span>
                      <span className="opacity-60">
                        {pinned ? "Sudah dipin" : video.publishedWib}
                      </span>
                    </div>
                    <p className="text-[11.5px] font-serif font-semibold leading-snug line-clamp-2">
                      {video.title}
                    </p>
                  </div>
                </button>
              );
            })
          ))}
      </div>
    </div>
  );
};

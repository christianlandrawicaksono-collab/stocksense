"use client";

import React, { useMemo, useState } from "react";
import { Newspaper, Plus, Search, TrendingUp, X } from "lucide-react";
import { STOCKS_DATA } from "@/data/stocksData";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { MarketQuote } from "@/lib/market-data";
import type { LiveMarketNewsItem } from "@/types/market";
import type { CanvasTheme } from "@/lib/research-canvas";

interface CanvasInsertDrawerProps {
  isOpen: boolean;
  initialTab: "stock" | "news";
  boardTheme: CanvasTheme;
  quotes: Record<string, MarketQuote>;
  liveNewsItems: LiveMarketNewsItem[];
  pinnedTickers: ReadonlySet<string>;
  pinnedArticleIds: ReadonlySet<string>;
  onAddStock: (stock: { ticker: string; name: string; sector: string }) => void;
  onAddNews: (story: LiveMarketNewsItem) => void;
  onClose: () => void;
}

export const CanvasInsertDrawer: React.FC<CanvasInsertDrawerProps> = ({
  isOpen,
  initialTab,
  boardTheme,
  quotes,
  liveNewsItems,
  pinnedTickers,
  pinnedArticleIds,
  onAddStock,
  onAddNews,
  onClose,
}) => {
  const [tab, setTab] = useState<"stock" | "news">(initialTab);
  const [query, setQuery] = useState<string>("");

  const isWarm = boardTheme === "warm";

  const stockCandidates = useMemo(() => {
    const map = new Map<string, { ticker: string; name: string; sector: string; price: number; changePct: number }>();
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
    const list = Array.from(map.values());
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return list;
    return list.filter(
      (item) =>
        item.ticker.toLowerCase().includes(trimmed) ||
        item.name.toLowerCase().includes(trimmed) ||
        item.sector.toLowerCase().includes(trimmed)
    );
  }, [quotes, query]);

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

  if (!isOpen) return null;

  return (
    <div
      className={`absolute top-12 right-3 bottom-3 z-40 w-[330px] max-w-[calc(100%-24px)] rounded-[4px] border flex flex-col overflow-hidden shadow-2xl ${
        isWarm
          ? "bg-[#FBFBFA] border-[#D5D2C9] text-[#1D1F23]"
          : "bg-[#0D1118] border-[#253145] text-slate-100"
      }`}
    >
      {/* Header */}
      <div
        className={`px-3 py-2 border-b flex items-center justify-between gap-2 ${
          isWarm ? "bg-[#F3F1EA] border-[#DFDAD0]" : "bg-[#0A0E15] border-[#1B2230]"
        }`}
      >
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("stock")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition ${
              tab === "stock"
                ? isWarm
                  ? "bg-[#1D1F23] text-white"
                  : "bg-[#161E2B] text-[#2DD4BF] border border-[#2A3446]"
                : isWarm
                ? "text-[#5A6068] hover:text-[#1D1F23]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <TrendingUp className="w-3 h-3" />
            <span>Chart Saham</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("news")}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition ${
              tab === "news"
                ? isWarm
                  ? "bg-[#1D1F23] text-white"
                  : "bg-[#161E2B] text-[#2DD4BF] border border-[#2A3446]"
                : isWarm
                ? "text-[#5A6068] hover:text-[#1D1F23]"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Newspaper className="w-3 h-3" />
            <span>Berita ({liveNewsItems.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel tambah kartu"
          className={`p-1 rounded-[2px] transition ${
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
        className={`p-2 border-b ${
          isWarm ? "border-[#E6E3DA]" : "border-[#1B2230]"
        }`}
      >
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              tab === "stock"
                ? "Cari kode 4 huruf BEI (mis. BBCA, BBRI)..."
                : "Cari judul berita atau ticker..."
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
      <div className="flex-1 overflow-y-auto terminal-scroll divide-y divide-current/10">
        {tab === "stock" ? (
          <>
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
                  <span className="font-mono font-bold text-[#2DD4BF]">
                    + {customTickerCandidate}
                  </span>
                  <span className="block text-[10.5px] opacity-65">
                    Tambahkan kartu chart kode BEI kustom
                  </span>
                </div>
                <Plus className="w-3.5 h-3.5 text-[#2DD4BF]" />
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
                    <span className="text-[10.5px] opacity-70 truncate block">
                      {s.name}
                    </span>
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
          </>
        ) : filteredNews.length === 0 ? (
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
                  <span className={isWarm ? "text-[#990F3D] font-semibold" : "text-[#F87171] font-semibold"}>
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
        )}
      </div>
    </div>
  );
};

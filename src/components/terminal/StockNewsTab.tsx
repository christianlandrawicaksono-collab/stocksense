"use client";

import React from "react";
import { ExternalLink, RotateCcw, Sparkles } from "lucide-react";
import type { LiveMarketNewsItem, SentimentType } from "@/types/market";
import type { MarketProvider } from "@/lib/market-data";
import { formatNewsCategoryLabel } from "@/lib/format";

function renderDarkSentimentBadge(sentiment: SentimentType) {
  switch (sentiment) {
    case "BULLISH":
      return (
        <span className="px-1.5 py-0.5 rounded bg-[#2EB886]/15 text-[#2EB886] border border-[#2EB886]/30 text-[10px] font-medium">
          Positif
        </span>
      );
    case "BEARISH":
      return (
        <span className="px-1.5 py-0.5 rounded bg-[#DC525F]/15 text-[#DC525F] border border-[#DC525F]/30 text-[10px] font-medium">
          Negatif
        </span>
      );
    case "NEUTRAL":
    default:
      return (
        <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-medium">
          Netral
        </span>
      );
  }
}

interface StockNewsTabProps {
  selectedTicker: string;
  provider: MarketProvider;
  needsTickerNewsFetch: boolean;
  combinedTickerLiveNews: LiveMarketNewsItem[];
  onRefreshTickerNews: () => void;
  onSelectTicker?: (ticker: string) => void;
  onAskAiTerminalNews?: (item: LiveMarketNewsItem) => void;
}

export const StockNewsTab: React.FC<StockNewsTabProps> = ({
  selectedTicker,
  provider,
  needsTickerNewsFetch,
  combinedTickerLiveNews,
  onRefreshTickerNews,
  onSelectTicker,
  onAskAiTerminalNews,
}) => {
  return (
    <div className="p-4 md:p-5 space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#1E2736]">
        <div>
          <span className="text-slate-200 font-semibold block">
            Warta &amp; sentimen untuk {selectedTicker}
          </span>
          <span className="text-[11px] text-slate-400">
            {provider === "yahoo"
              ? "Gabungan feed pasar modal terkini dan pencarian Google News emiten."
              : "Berita pasar modal live aktif pada mode Yahoo Finance."}
          </span>
        </div>
        {provider === "yahoo" && (
          <button
            type="button"
            onClick={onRefreshTickerNews}
            disabled={needsTickerNewsFetch}
            className="min-h-[34px] inline-flex items-center space-x-1.5 px-2.5 py-1 rounded bg-[#171F2C] hover:bg-[#1E2736] text-slate-200 border border-[#232F42] transition disabled:opacity-50"
          >
            <RotateCcw
              className={`w-3 h-3 text-[#2DD4BF] ${needsTickerNewsFetch ? "animate-spin" : ""}`}
            />
            <span>Cari ulang</span>
          </button>
        )}
      </div>

      {provider === "yahoo" && (
        <>
          {needsTickerNewsFetch && combinedTickerLiveNews.length === 0 ? (
            <div className="space-y-2.5" aria-label={`Memuat berita terkait ${selectedTicker}`}>
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl bg-[#0C1017] border border-[#1E2736] space-y-2.5 animate-pulse"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="h-3 w-36 rounded bg-[#1A2230]" />
                    <div className="h-3 w-16 rounded bg-[#1A2230]" />
                  </div>
                  <div className="h-4 w-11/12 rounded bg-[#1E2736]" />
                  <div className="h-3 w-3/4 rounded bg-[#171F2C]" />
                  <div className="flex items-center justify-between pt-1">
                    <div className="h-4 w-14 rounded bg-[#1A2230]" />
                    <div className="h-3 w-24 rounded bg-[#1A2230]" />
                  </div>
                </div>
              ))}
            </div>
          ) : combinedTickerLiveNews.length === 0 ? (
            <div className="p-5 rounded-xl bg-[#0C1017] border border-[#1E2736] text-center text-slate-400">
              Belum ditemukan berita live terbaru yang menyinggung {selectedTicker}.
            </div>
          ) : (
            <div className="space-y-2.5">
              {combinedTickerLiveNews.map((item) => (
                <div
                  key={item.id}
                  className="p-3 rounded-xl bg-[#0C1017] border border-[#1E2736] hover:border-[#2B384E] transition space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#2DD4BF]">{item.publisher}</span>
                      <span>&bull;</span>
                      <span>{formatNewsCategoryLabel(item.category)}</span>
                      {renderDarkSentimentBadge(item.sentiment || "NEUTRAL")}
                    </div>
                    <span>{item.publishedWib}</span>
                  </div>

                  <h4 className="text-sm font-semibold text-slate-100 leading-snug">
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:text-[#2DD4BF] transition"
                    >
                      {item.title}
                    </a>
                  </h4>

                  {item.summary && (
                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {item.summary}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                      {item.tickers.slice(0, 4).map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => onSelectTicker?.(t)}
                          className={`px-1.5 py-0.5 rounded border transition ${
                            t === selectedTicker
                              ? "bg-[#1E7B85]/25 border-[#1E7B85]/50 text-[#2DD4BF]"
                              : "bg-[#171F2C] border-[#25354A] text-slate-300 hover:text-white"
                          }`}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-3">
                      {onAskAiTerminalNews && (
                        <button
                          type="button"
                          onClick={() => onAskAiTerminalNews(item)}
                          className="inline-flex items-center space-x-1 text-[#2DD4BF] hover:underline font-medium"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Bedah AI</span>
                        </button>
                      )}
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center space-x-1 text-slate-400 hover:text-slate-200 hover:underline"
                      >
                        <span>Baca</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {provider !== "yahoo" && (
        <div className="p-5 rounded-xl bg-[#0C1017] border border-[#1E2736] text-center text-slate-400">
          Mode data ilustrasi aktif. Aktifkan mode Yahoo Finance untuk memuat berita terkini
          terkait {selectedTicker}.
        </div>
      )}
    </div>
  );
};

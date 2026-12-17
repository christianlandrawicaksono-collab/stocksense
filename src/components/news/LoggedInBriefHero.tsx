"use client";

import React from "react";
import { motion } from "framer-motion";
import { ArrowDown, ArrowUpRight, Compass, Network, RotateCcw } from "lucide-react";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { GlobalNewsChapterId } from "@/lib/global-news";
import type { PersonalDeskHeroData, PersonalDeskRadarRow } from "@/lib/personal-desk";

const EASE_CINEMATIC: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface LoggedInBriefHeroProps {
  data: PersonalDeskHeroData;
  isLoading: boolean;
  prefersReducedMotion: boolean;
  onRefresh: () => void;
  onJumpToEditorial: () => void;
  onSelectBeiStock: (ticker: string) => void;
  onJumpToChapter: (chapterId: GlobalNewsChapterId) => void;
  onOpenCanvasBoard?: (boardId: string) => void;
  onOpenTerminalWatchlist?: () => void;
}

function getBadgeClass(row: PersonalDeskRadarRow): string {
  if (row.statusTone === "buy") {
    return "bg-[#0D6343]/12 border-[#0D6343]/35 text-[#0D6343] hover:bg-[#0D6343] hover:text-white";
  }
  if (row.statusTone === "near") {
    return "bg-[#B45309]/10 border-[#B45309]/35 text-[#92400E] hover:bg-[#B45309] hover:text-white";
  }
  if (row.statusTone === "catalyst") {
    return "bg-[#0D7680]/10 border-[#0D7680]/30 text-[#0D7680] hover:bg-[#0D7680] hover:text-white";
  }
  if (row.statusTone === "news") {
    return "bg-[#0F5499]/8 border-[#0F5499]/28 text-[#0F5499] hover:bg-[#0F5499] hover:text-white";
  }
  return "bg-[#F4F2EC] border-[#DCD7CC] text-[#4E5563] hover:border-[#1D1F23] hover:text-[#1D1F23]";
}

/**
 * Personal Editorial Desk (Konsep 1: myFT × FirstFT) untuk pengguna yang sudah login.
 * Menyajikan orientasi 3 detik (sesi BEI WIB, ringkasan personal, maks 3 baris Radar Pantauanmu
 * yang terhubung langsung ke Terminal & 3D Globe, serta aksi dinamis Lanjut Canvas / Terminal).
 */
export const LoggedInBriefHero: React.FC<LoggedInBriefHeroProps> = ({
  data,
  isLoading,
  prefersReducedMotion,
  onRefresh,
  onJumpToEditorial,
  onSelectBeiStock,
  onJumpToChapter,
  onOpenCanvasBoard,
  onOpenTerminalWatchlist,
}) => {
  const greetingPrefix = data.greetingLine.endsWith(`${data.userName}.`)
    ? data.greetingLine.slice(0, data.greetingLine.length - data.userName.length - 1)
    : null;

  const handleSecondaryClick = () => {
    if (data.secondaryAction.kind === "canvas" && data.secondaryAction.boardId && onOpenCanvasBoard) {
      onOpenCanvasBoard(data.secondaryAction.boardId);
      return;
    }
    onOpenTerminalWatchlist?.();
  };

  return (
    <div className="space-y-3">
      {/* Eyebrow Sesi BEI WIB + Pill Portofolio Opsional */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[9.5px] sm:text-[10px] font-mono uppercase tracking-[0.09em] text-[#676E7E] min-w-0">
          <span
            aria-hidden="true"
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              data.isMarketOpen ? "bg-[#0D6343] animate-pulse" : "bg-[#0D7680]"
            }`}
          />
          <span className="truncate">{data.editionEyebrow}</span>
        </div>

        {data.portfolioPill && (
          <span
            className={`shrink-0 px-1.5 py-0.5 border text-[9.5px] font-mono font-semibold tnum ${
              data.portfolioPill.tone === "positive"
                ? "bg-[#0D6343]/10 border-[#0D6343]/30 text-[#0D6343]"
                : data.portfolioPill.tone === "negative"
                ? "bg-[#990F3D]/10 border-[#990F3D]/30 text-[#990F3D]"
                : "bg-[#F4F2EC] border-[#DCD7CC] text-[#4E5563]"
            }`}
          >
            {data.portfolioPill.label}
          </span>
        )}
      </div>

      {/* Sapaan Editorial Serif */}
      <div className="space-y-1.5">
        <div className="overflow-hidden">
          <motion.h1
            initial={prefersReducedMotion ? false : { y: "100%", opacity: 0 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{ duration: 0.5, ease: EASE_CINEMATIC }}
            className="text-[24px] sm:text-[30px] font-serif font-bold tracking-tight text-[#1D1F23] leading-[1.12]"
          >
            {greetingPrefix !== null ? (
              <>
                {greetingPrefix}
                <span className="italic text-[#0D7680]">{data.userName}.</span>
              </>
            ) : (
              data.greetingLine
            )}
          </motion.h1>
        </div>

        <p className="text-xs sm:text-[12.5px] text-[#4E5563] leading-relaxed">
          {data.summarySentence}
        </p>
      </div>

      {/* Radar Pantauanmu / Radar Global × BEI (Maks 3 Baris Hairline) */}
      <div className="pt-2 border-t border-[#E3DFD5] space-y-1">
        <div className="flex items-center justify-between gap-2 text-[9.5px] font-mono uppercase tracking-[0.11em] text-[#787F8D]">
          <span>
            {data.scope === "watchlist" ? "Radar Pantauanmu" : "Radar Global × BEI"}
          </span>
          {data.scope === "discovery" && onOpenTerminalWatchlist ? (
            <button
              type="button"
              onClick={onOpenTerminalWatchlist}
              className="text-[#0D7680] hover:text-[#1D1F23] font-semibold transition"
            >
              Atur Watchlist &rarr;
            </button>
          ) : (
            <span className="text-[#848B99]">Klik baris &rarr; Terminal / Globe</span>
          )}
        </div>

        {data.isCloudLoading ? (
          <div className="space-y-1.5 py-1" aria-label="Memuat radar pantauan akun">
            <div className="h-6 bg-[#EFECE4]/80 animate-pulse" />
            <div className="h-6 bg-[#EFECE4]/65 animate-pulse" />
            <div className="h-6 bg-[#EFECE4]/50 animate-pulse" />
          </div>
        ) : (
          <ul className="divide-y divide-[#ECE8DF]">
            {data.rows.map((row) => {
              const isUp = row.changePercent >= 0;
              const isCatalystJump = row.statusTone === "catalyst" && row.linkedChapterId !== null;
              return (
                <li
                  key={row.ticker}
                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => onSelectBeiStock(row.ticker)}
                    data-cursor-hint="Buka Terminal"
                    title={`Buka analisis ${row.ticker} di Terminal`}
                    className="group/row flex items-center gap-2 min-w-0 text-left"
                  >
                    <span className="font-mono font-bold text-[#1D1F23] group-hover/row:text-[#0D7680] transition-colors">
                      {row.ticker}
                    </span>
                    <span className="font-mono text-[11px] tnum text-[#353A44]">
                      {row.hasLivePrice ? formatRupiah(row.price, false) : "-"}
                    </span>
                    {row.hasLivePrice && (
                      <span
                        className={`font-mono text-[10.5px] font-semibold tnum ${
                          isUp ? "text-[#0D6343]" : "text-[#990F3D]"
                        }`}
                      >
                        {formatPersen(row.changePercent, 1, true)}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (isCatalystJump && row.linkedChapterId) {
                        onJumpToChapter(row.linkedChapterId);
                      } else {
                        onSelectBeiStock(row.ticker);
                      }
                    }}
                    data-cursor-hint={isCatalystJump ? "Sorot Globe" : "Buka Terminal"}
                    title={
                      isCatalystJump
                        ? `Sorot kawasan ${row.linkedChapterLabel ?? ""} di 3D Globe`
                        : `Lihat detail ${row.ticker} di Terminal`
                    }
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 border text-[10px] font-mono font-semibold transition ${getBadgeClass(
                      row
                    )}`}
                  >
                    {isCatalystJump && <Compass className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />}
                    <span>{row.statusLabel}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Baris Aksi Editorial */}
      <div className="flex flex-wrap items-center gap-2.5 pt-0.5 text-[11.5px]">
        <button
          type="button"
          onClick={onJumpToEditorial}
          data-cursor-hint="Berita BEI"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1D1F23] hover:bg-[#0D7680] text-[#FBFBFA] font-semibold transition active:scale-[0.98]"
        >
          <span>Langsung ke Berita BEI</span>
          <ArrowDown className="w-3 h-3" aria-hidden="true" />
        </button>

        {(onOpenTerminalWatchlist || onOpenCanvasBoard) && (
          <button
            type="button"
            onClick={handleSecondaryClick}
            title={data.secondaryAction.title}
            data-cursor-hint={data.secondaryAction.kind === "canvas" ? "Buka Canvas" : "Buka Terminal"}
            className="group/sec inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#F4F2EC] hover:bg-[#1D1F23] text-[#1D1F23] hover:text-white border border-[#D4CFC5] hover:border-[#1D1F23] font-medium transition active:scale-[0.98]"
          >
            {data.secondaryAction.kind === "canvas" ? (
              <Network
                className="w-3 h-3 text-[#0D7680] group-hover/sec:text-[#5EEAD4] transition-colors"
                aria-hidden="true"
              />
            ) : (
              <ArrowUpRight
                className="w-3 h-3 text-[#0D7680] group-hover/sec:text-[#5EEAD4] transition-colors"
                aria-hidden="true"
              />
            )}
            <span>{data.secondaryAction.label}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          data-cursor-hint="Muat Ulang"
          className="inline-flex items-center gap-1 text-[#4E5563] hover:text-[#0D7680] font-medium transition disabled:opacity-50"
          title="Muat ulang berita global RSS"
        >
          <RotateCcw
            className={`w-3 h-3 text-[#0D7680] ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>
    </div>
  );
};

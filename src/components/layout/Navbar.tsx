"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import {
  Bell,
  BellOff,
  Bot,
  ChevronDown,
  Clock,
  Network,
  Newspaper,
  Target,
  Terminal as TerminalIcon,
} from "lucide-react";
import { UserAccountMenu } from "@/components/auth/UserAccountMenu";
import { StocksSenseLogo } from "@/components/brand/StocksSenseLogo";
import type { AlertCenterSummary } from "@/lib/alert-center";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import type { WatchlistTargetSummary } from "@/lib/watchlist";
import type { LiveMarketNewsItem } from "@/types/market";

export type AppMode = "berita" | "terminal" | "canvas";

interface NavbarProps {
  currentMode: AppMode;
  onModeChange: (mode: AppMode) => void;
  onOpenAiModal?: () => void;
  watchlistBuySummary?: WatchlistTargetSummary;
  alertSummary?: AlertCenterSummary;
  pendingOrders?: readonly PaperPendingOrder[];
  onSelectBuySignalTicker?: (ticker: string) => void;
  onSelectAlertNews?: (item: LiveMarketNewsItem) => void;
  browserAlertsEnabled?: boolean;
  onToggleBrowserAlerts?: () => void;
  surfaceTheme?: "dark" | "light";
}

export const Navbar: React.FC<NavbarProps> = ({
  currentMode,
  onModeChange,
  onOpenAiModal,
  watchlistBuySummary,
  alertSummary,
  pendingOrders = [],
  onSelectBuySignalTicker,
  onSelectAlertNews,
  browserAlertsEnabled = false,
  onToggleBrowserAlerts,
  surfaceTheme,
}) => {
  const isLight = surfaceTheme ? surfaceTheme === "light" : currentMode === "berita";
  const [isBuyMenuOpen, setIsBuyMenuOpen] = useState(false);
  const buyMenuRef = useRef<HTMLDivElement>(null);

  const hitItems = watchlistBuySummary?.hitItems ?? [];
  const nearItems = watchlistBuySummary?.nearItems ?? [];
  const totalActionable = watchlistBuySummary?.totalActionable ?? 0;
  const watchlistNewsItems = alertSummary?.watchlistNewsItems ?? [];
  const totalSignals =
    alertSummary?.totalBadgeCount ??
    (totalActionable + pendingOrders.length + (watchlistNewsItems.length > 0 ? 1 : 0));
  const hasHit = hitItems.length > 0;
  const isBuyPopoverVisible = isBuyMenuOpen;

  useEffect(() => {
    if (!isBuyPopoverVisible) return;

    const handleOutsideClick = (e: MouseEvent) => {
      if (buyMenuRef.current && !buyMenuRef.current.contains(e.target as Node)) {
        setIsBuyMenuOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsBuyMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [isBuyPopoverVisible]);

  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors border-b ${isLight
          ? "bg-[#FBFBFA]/95 border-[#E5E5DC] text-[#1A1C1E]"
          : "bg-[#0A0D14]/95 border-[#1A2230] text-slate-100"
        } backdrop-blur-md`}
    >
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-2 h-14">
          {/* Logo 'StocksSense' (The Diamond Seal #11) */}
          <div className="flex items-center space-x-2 sm:space-x-2.5 min-w-0">
            <StocksSenseLogo
              theme={isLight ? "light" : "dark"}
              size={30}
              className="w-7 h-7 sm:w-[30px] sm:h-[30px] shrink-0"
            />
            <div className="flex items-baseline space-x-2 min-w-0">
              <span
                className={`hidden min-[460px]:inline-block font-serif font-semibold text-base sm:text-[17px] tracking-[0.01em] shrink-0 ${isLight ? "text-[#1A1C1E]" : "text-[#F5F2EB]"
                  }`}
              >
                StocksSense
              </span>
              <span
                className={`hidden xl:inline-block truncate text-xs font-sans ${isLight ? "text-[#5A6068]" : "text-slate-400"
                  }`}
              >
                Riset pasar modal Indonesia
              </span>
            </div>
          </div>

          {/* Right section: Pusat Sinyal & Alert Bell + 'Konsultasi AI' + Toggle Berita/Terminal */}
          <div className="flex items-center space-x-1.5 sm:space-x-3 shrink-0">
            <div ref={buyMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setIsBuyMenuOpen((prev) => !prev)}
                aria-expanded={isBuyPopoverVisible}
                aria-haspopup="menu"
                aria-label="Pusat Sinyal dan Notifikasi"
                className={`min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded text-xs font-sans font-semibold border transition ${
                  hasHit
                    ? isLight
                      ? "bg-[#2EB886]/12 hover:bg-[#2EB886]/20 text-[#0D6343] border-[#2EB886]/45"
                      : "bg-[#2EB886]/15 hover:bg-[#2EB886]/25 text-[#2EB886] border-[#2EB886]/40"
                    : totalSignals > 0
                    ? isLight
                      ? "bg-amber-500/12 hover:bg-amber-500/20 text-amber-800 border-amber-500/45"
                      : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40"
                    : isLight
                    ? "bg-[#EFEFEA] hover:bg-[#E5E5DC] text-[#5A6068] border-[#D5D5CA]"
                    : "bg-[#111622] hover:bg-[#1A2230] text-slate-300 border-[#1E2736]"
                }`}
                title="Pusat Sinyal: Target Beli Watchlist, Order Pending, & Berita Emiten Pantauan"
              >
                {hasHit ? (
                  <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                {currentMode !== "canvas" && totalSignals > 0 && (
                  <span className="hidden sm:inline">
                    {hasHit
                      ? `${hitItems.length} Area Beli`
                      : `${totalSignals} Sinyal`}
                  </span>
                )}
                {totalSignals > 0 && (
                  <span
                    className={`px-1 rounded-full font-mono text-[10px] tnum ${
                      currentMode === "canvas" ? "inline" : "sm:hidden"
                    } ${
                      hasHit
                        ? "bg-[#2EB886] text-white"
                        : "bg-amber-500 text-[#080A0F] font-bold"
                    }`}
                  >
                    {totalSignals}
                  </span>
                )}
                {currentMode !== "canvas" && (
                  <ChevronDown
                    className={`hidden sm:block w-3 h-3 transition-transform ${
                      isBuyPopoverVisible ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                )}
              </button>

              {isBuyPopoverVisible && (
                <div
                  role="menu"
                  aria-label="Pusat Sinyal dan Alert StocksSense"
                  className={`absolute right-0 mt-2 w-[min(320px,calc(100vw-24px))] z-50 rounded-lg border shadow-xl overflow-hidden text-xs ${
                    isLight
                      ? "bg-[#FBFBFA] border-[#D5D7DC] text-[#1D1F23]"
                      : "bg-[#111622] border-[#232F42] text-slate-100"
                  }`}
                >
                  <div
                    className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 ${
                      isLight
                        ? "bg-[#F4F3EE] border-[#E5E5DC]"
                        : "bg-[#0C1017] border-[#1E2736]"
                    }`}
                  >
                    <div>
                      <span className="font-semibold block leading-tight">
                        Pusat Sinyal &amp; Alert
                      </span>
                      <span
                        className={`text-[10px] font-mono tnum ${
                          isLight ? "text-[#676E7E]" : "text-slate-400"
                        }`}
                      >
                        {totalSignals > 0 ? `${totalSignals} sinyal aktif` : "Terpantau otomatis"}
                      </span>
                    </div>

                    {onToggleBrowserAlerts && (
                      <button
                        type="button"
                        onClick={onToggleBrowserAlerts}
                        title={
                          browserAlertsEnabled
                            ? "Matikan notifikasi desktop browser"
                            : "Aktifkan notifikasi desktop saat order/target beli tersentuh"
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[10px] font-medium transition ${
                          browserAlertsEnabled
                            ? isLight
                              ? "bg-[#1E7B85]/12 border-[#1E7B85] text-[#0D7680]"
                              : "bg-[#1E7B85]/25 border-[#2DD4BF]/50 text-[#2DD4BF]"
                            : isLight
                            ? "bg-white border-[#D5D7DC] text-[#5A6068] hover:text-[#1D1F23]"
                            : "bg-[#080A0F] border-white/[0.08] text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        {browserAlertsEnabled ? (
                          <Bell className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <BellOff className="w-3 h-3" aria-hidden="true" />
                        )}
                        <span>{browserAlertsEnabled ? "Notif On" : "Notif Off"}</span>
                      </button>
                    )}
                  </div>

                  <div
                    className={`max-h-[360px] overflow-y-auto divide-y ${
                      isLight ? "divide-[#E5E5DC]" : "divide-[#1E2736]"
                    }`}
                  >
                    {hitItems.length > 0 && (
                      <div>
                        <div
                          className={`px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
                            isLight
                              ? "bg-[#2EB886]/10 text-[#0D6343]"
                              : "bg-[#2EB886]/10 text-[#2EB886]"
                          }`}
                        >
                          Masuk Area Beli (&le; Target)
                        </div>
                        {hitItems.map((item) => (
                          <button
                            key={item.ticker}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsBuyMenuOpen(false);
                              onSelectBuySignalTicker?.(item.ticker);
                            }}
                            className={`w-full px-3.5 py-2 flex items-center justify-between text-left transition ${
                              isLight ? "hover:bg-[#F4F3EE]" : "hover:bg-[#172030]"
                            }`}
                          >
                            <div>
                              <div className="font-mono font-bold text-xs">{item.ticker}</div>
                              <div
                                className={`text-[11px] font-mono tnum ${
                                  isLight ? "text-[#676E7E]" : "text-slate-400"
                                }`}
                              >
                                Target {formatRupiah(item.targetBuyPrice)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-semibold tnum">
                                {formatRupiah(item.price)}
                              </div>
                              <div
                                className={`text-[10px] font-mono tnum font-semibold ${
                                  isLight ? "text-[#0D6343]" : "text-[#2EB886]"
                                }`}
                              >
                                {formatPersen(item.diffPercent, 1, true)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {nearItems.length > 0 && (
                      <div>
                        <div
                          className={`px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${
                            isLight
                              ? "bg-amber-500/10 text-amber-800"
                              : "bg-amber-500/10 text-amber-300"
                          }`}
                        >
                          Mendekati Target (+5%)
                        </div>
                        {nearItems.map((item) => (
                          <button
                            key={item.ticker}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsBuyMenuOpen(false);
                              onSelectBuySignalTicker?.(item.ticker);
                            }}
                            className={`w-full px-3.5 py-2 flex items-center justify-between text-left transition ${
                              isLight ? "hover:bg-[#F4F3EE]" : "hover:bg-[#172030]"
                            }`}
                          >
                            <div>
                              <div className="font-mono font-bold text-xs">{item.ticker}</div>
                              <div
                                className={`text-[11px] font-mono tnum ${
                                  isLight ? "text-[#676E7E]" : "text-slate-400"
                                }`}
                              >
                                Target {formatRupiah(item.targetBuyPrice)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono font-semibold tnum">
                                {formatRupiah(item.price)}
                              </div>
                              <div
                                className={`text-[10px] font-mono tnum font-semibold ${
                                  isLight ? "text-amber-700" : "text-amber-400"
                                }`}
                              >
                                {formatPersen(item.diffPercent, 1, true)}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    {pendingOrders.length > 0 && (
                      <div>
                        <div
                          className={`px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                            isLight
                              ? "bg-[#1E7B85]/10 text-[#0D7680]"
                              : "bg-[#1E7B85]/15 text-[#2DD4BF]"
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>Order Pending Aktif ({pendingOrders.length})</span>
                        </div>
                        {pendingOrders.slice(0, 5).map((ord) => (
                          <button
                            key={ord.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsBuyMenuOpen(false);
                              onSelectBuySignalTicker?.(ord.ticker);
                            }}
                            className={`w-full px-3.5 py-2 flex items-center justify-between text-left transition ${
                              isLight ? "hover:bg-[#F4F3EE]" : "hover:bg-[#172030]"
                            }`}
                          >
                            <div className="flex items-center gap-1.5 font-mono">
                              <span
                                className={`px-1 py-0.2 rounded text-[9px] font-bold ${
                                  ord.kind === "LIMIT_BUY"
                                    ? isLight
                                      ? "bg-[#0D6343]/15 text-[#0D6343]"
                                      : "bg-[#22C55E]/15 text-[#22C55E]"
                                    : ord.kind === "TAKE_PROFIT"
                                    ? isLight
                                      ? "bg-[#0D7680]/15 text-[#0D7680]"
                                      : "bg-[#1E7B85]/25 text-[#2DD4BF]"
                                    : isLight
                                    ? "bg-[#990F3D]/15 text-[#990F3D]"
                                    : "bg-[#EF4444]/15 text-[#F87171]"
                                }`}
                              >
                                {ord.kind === "LIMIT_BUY"
                                  ? "LMT"
                                  : ord.kind === "TAKE_PROFIT"
                                  ? "TP"
                                  : "SL"}
                              </span>
                              <span className="font-bold">{ord.ticker}</span>
                              <span className={isLight ? "text-[#676E7E]" : "text-slate-400"}>
                                {ord.lots}L
                              </span>
                            </div>
                            <span className="font-mono font-semibold tnum">
                              @ {formatRupiah(ord.triggerPrice)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {watchlistNewsItems.length > 0 && (
                      <div>
                        <div
                          className={`px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                            isLight
                              ? "bg-[#EFECE4] text-[#4E5563]"
                              : "bg-[#0C1017] text-slate-300"
                          }`}
                        >
                          <Newspaper className="w-3 h-3" aria-hidden="true" />
                          <span>Berita Watchlist ({watchlistNewsItems.length})</span>
                        </div>
                        {watchlistNewsItems.slice(0, 4).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setIsBuyMenuOpen(false);
                              if (onSelectAlertNews) {
                                onSelectAlertNews(item);
                              } else {
                                const firstTicker = item.tickers[0];
                                if (firstTicker) onSelectBuySignalTicker?.(firstTicker);
                              }
                            }}
                            className={`w-full px-3.5 py-2 text-left space-y-0.5 transition ${
                              isLight ? "hover:bg-[#F4F3EE]" : "hover:bg-[#172030]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                              <span className={isLight ? "text-[#990F3D] font-semibold" : "text-[#2DD4BF] font-semibold"}>
                                {item.tickers.slice(0, 2).join(", ") || item.publisher}
                              </span>
                              <span className={isLight ? "text-[#676E7E]" : "text-slate-500"}>
                                {item.publishedWib}
                              </span>
                            </div>
                            <p className="text-[11px] font-medium leading-snug line-clamp-2">
                              {item.title}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}

                    {totalSignals === 0 && (
                      <div
                        className={`p-4 text-center text-[11px] leading-relaxed ${
                          isLight ? "text-[#676E7E]" : "text-slate-400"
                        }`}
                      >
                        Belum ada sinyal aktif. Pasang Target Beli di Watchlist atau Order Pending di Terminal untuk pemantauan otomatis.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {onOpenAiModal && currentMode === "berita" && (
              <button
                type="button"
                onClick={onOpenAiModal}
                aria-label="Buka asisten konsultasi AI"
                className={`min-h-[38px] sm:min-h-[44px] flex items-center space-x-1 sm:space-x-1.5 px-2 sm:px-3 py-1.5 sm:py-2 rounded text-xs font-sans transition ${isLight
                    ? "text-[#2D3339] bg-[#EFEFEA] hover:bg-[#E5E5DC] border border-[#D5D5CA]"
                    : "text-slate-300 bg-[#111622] hover:bg-[#1A2230] border border-[#1E2736]"
                  }`}
                title="Buka asisten konsultasi AI"
              >
                <Bot className="w-3.5 h-3.5 text-[#1E7B85]" />
                <span className="hidden sm:inline">Konsultasi AI</span>
                <span className="hidden min-[430px]:inline sm:hidden">AI</span>
              </button>
            )}

            {/* Toggle Berita / Terminal / Canvas permanen */}
            <div
              className={`flex items-center p-0.5 rounded border ${isLight
                  ? "bg-[#EFEFEA] border-[#D8D8CF]"
                  : "bg-[#111622] border-[#1E2736]"
                }`}
            >
              <button
                type="button"
                onClick={() => onModeChange("berita")}
                className={`min-h-[36px] sm:min-h-[40px] flex items-center space-x-1 sm:space-x-1.5 px-1.5 min-[430px]:px-2 sm:px-3 py-1.5 sm:py-2 rounded text-xs font-sans font-medium transition ${currentMode === "berita"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isLight
                      ? "text-[#5A6068] hover:text-[#1A1C1E]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
              >
                <Newspaper className="hidden min-[430px]:block w-3.5 h-3.5" />
                <span>Berita</span>
              </button>

              <button
                type="button"
                onClick={() => onModeChange("terminal")}
                className={`relative min-h-[36px] sm:min-h-[40px] flex items-center space-x-1 sm:space-x-1.5 px-1.5 min-[430px]:px-2 sm:px-3 py-1.5 sm:py-2 rounded text-xs font-sans font-medium transition ${currentMode === "terminal"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isLight
                      ? "text-[#5A6068] hover:text-[#1A1C1E]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
              >
                <TerminalIcon className="hidden min-[430px]:block w-3.5 h-3.5" />
                <span>Terminal</span>
                {totalActionable > 0 && currentMode === "berita" && (
                  <span
                    className={`sm:hidden absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full ring-2 ring-[#FBFBFA] ${
                      hasHit ? "bg-[#2EB886]" : "bg-amber-400"
                    }`}
                    aria-label="Ada saham watchlist mendekati atau masuk Area Beli"
                  />
                )}
              </button>

              <button
                type="button"
                onClick={() => onModeChange("canvas")}
                className={`min-h-[36px] sm:min-h-[40px] flex items-center space-x-1 sm:space-x-1.5 px-1.5 min-[430px]:px-2 sm:px-3 py-1.5 sm:py-2 rounded text-xs font-sans font-medium transition ${currentMode === "canvas"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isLight
                      ? "text-[#5A6068] hover:text-[#1A1C1E]"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                title="Mode Canvas — Papan Investigasi 2.5D"
              >
                <Network className="hidden min-[430px]:block w-3.5 h-3.5" />
                <span>Canvas</span>
              </button>
            </div>

            {/* Menu Akun / Login GitHub (Neon Cloud Sync) */}
            <Suspense fallback={null}>
              <UserAccountMenu isLight={isLight} />
            </Suspense>
          </div>
        </div>
      </div>
    </header>
  );
};

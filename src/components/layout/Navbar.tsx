"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import {
  Activity,
  Bell,
  BellOff,
  Bot,
  ChevronDown,
  Clock,
  Network,
  Newspaper,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  Target,
  Terminal as TerminalIcon,
  Trash2,
} from "lucide-react";
import { UserAccountMenu } from "@/components/auth/UserAccountMenu";
import { StocksSenseLogo } from "@/components/brand/StocksSenseLogo";
import type { AlertCenterSummary } from "@/lib/alert-center";
import { formatPersen, formatRupiah } from "@/lib/format";
import type { MarketQuote } from "@/lib/market-data";
import type { PaperPendingOrder } from "@/lib/paper-orders";
import {
  ALERT_CONDITION_OPTIONS,
  formatAlertThresholdLabel,
  getAlertConditionMeta,
  type AlertRuleCondition,
  type BuildPriceAlertOutcome,
  type PriceAlertRule,
} from "@/lib/price-alerts";
import { snapToIdxTick } from "@/lib/trading-tools";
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
  priceAlerts?: readonly PriceAlertRule[];
  triggeredAlertRuleIds?: ReadonlySet<string>;
  activeTicker?: string;
  quotes?: Record<string, MarketQuote>;
  onAddPriceAlert?: (params: {
    ticker: string;
    condition: AlertRuleCondition;
    rawThreshold: number;
    note?: string;
  }) => BuildPriceAlertOutcome;
  onTogglePriceAlert?: (ruleId: string) => void;
  onRemovePriceAlert?: (ruleId: string) => void;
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
  priceAlerts = [],
  triggeredAlertRuleIds,
  activeTicker = "BBCA",
  quotes,
  onAddPriceAlert,
  onTogglePriceAlert,
  onRemovePriceAlert,
  onSelectBuySignalTicker,
  onSelectAlertNews,
  browserAlertsEnabled = false,
  onToggleBrowserAlerts,
  surfaceTheme,
}) => {
  const isLight = surfaceTheme ? surfaceTheme === "light" : currentMode === "berita";
  const [isBuyMenuOpen, setIsBuyMenuOpen] = useState(false);
  const [activePopoverTab, setActivePopoverTab] = useState<"signals" | "rules">("signals");
  const [draftTicker, setDraftTicker] = useState<string>("");
  const [draftCondition, setDraftCondition] = useState<AlertRuleCondition>("PRICE_ABOVE");
  const [draftThreshold, setDraftThreshold] = useState<string>("");
  const [draftNote, setDraftNote] = useState<string>("");
  const [ruleFeedback, setRuleFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const buyMenuRef = useRef<HTMLDivElement>(null);

  const hitItems = watchlistBuySummary?.hitItems ?? [];
  const nearItems = watchlistBuySummary?.nearItems ?? [];
  const totalActionable = watchlistBuySummary?.totalActionable ?? 0;
  const triggeredPriceAlerts = alertSummary?.triggeredPriceAlerts ?? [];
  const watchlistNewsItems = alertSummary?.watchlistNewsItems ?? [];
  const totalSignals =
    alertSummary?.totalBadgeCount ??
    (totalActionable +
      pendingOrders.length +
      triggeredPriceAlerts.length +
      (watchlistNewsItems.length > 0 ? 1 : 0));
  const hasHit = hitItems.length > 0;
  const hasTriggeredCustomAlert = triggeredPriceAlerts.length > 0;
  const isBuyPopoverVisible = isBuyMenuOpen;

  const effectiveDraftTicker = (draftTicker || activeTicker || "BBCA").toUpperCase();
  const activeDraftQuotePrice = quotes?.[effectiveDraftTicker]?.price ?? 0;
  const activeConditionMeta = getAlertConditionMeta(draftCondition);

  const handleOpenTogglePopover = () => {
    setIsBuyMenuOpen((prev) => {
      const next = !prev;
      if (next) {
        setRuleFeedback(null);
        if (!draftTicker) setDraftTicker(activeTicker || "BBCA");
      }
      return next;
    });
  };

  const handleSubmitAlertRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddPriceAlert) return;

    const normalizedStr = draftThreshold.trim().replace(",", ".");
    const rawNum = Number(
      draftCondition === "PRICE_ABOVE" || draftCondition === "PRICE_BELOW"
        ? normalizedStr.replace(/[^\d.]/g, "")
        : normalizedStr.replace(/[^0-9.]/g, "")
    );

    const outcome = onAddPriceAlert({
      ticker: effectiveDraftTicker,
      condition: draftCondition,
      rawThreshold: rawNum,
      note: draftNote,
    });

    if (!outcome.ok || !outcome.rule) {
      setRuleFeedback({ ok: false, text: outcome.error || "Gagal membuat aturan alert." });
      return;
    }

    setDraftThreshold("");
    setDraftNote("");
    setRuleFeedback({
      ok: true,
      text: outcome.wasTickSnapped
        ? `Aturan ${outcome.rule.ticker} disimpan (disesuaikan ke fraksi BEI ${formatRupiah(
            outcome.rule.threshold
          )}).`
        : `Aturan ${outcome.rule.ticker} aktif dipantau.`,
    });
  };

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
      className={`canvas-navbar sticky top-0 z-40 w-full transition-colors border-b ${isLight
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
                className={`canvas-navbar-brand hidden min-[460px]:inline-block font-serif font-semibold text-base sm:text-[17px] tracking-[0.01em] shrink-0 ${isLight ? "text-[#1A1C1E]" : "text-[#F5F2EB]"
                  }`}
              >
                StocksSense
              </span>
              <span
                className={`canvas-navbar-subtitle hidden xl:inline-block truncate text-xs font-sans ${isLight ? "text-[#5A6068]" : "text-slate-400"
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
                onClick={handleOpenTogglePopover}
                aria-expanded={isBuyPopoverVisible}
                aria-haspopup="dialog"
                aria-label="Pusat Sinyal dan Notifikasi"
                className={`min-h-[38px] sm:min-h-[42px] inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded text-xs font-sans font-semibold border transition ${
                  hasHit
                    ? isLight
                      ? "bg-[#2EB886]/12 hover:bg-[#2EB886]/20 text-[#0D6343] border-[#2EB886]/45"
                      : "bg-[#2EB886]/15 hover:bg-[#2EB886]/25 text-[#2EB886] border-[#2EB886]/40"
                    : hasTriggeredCustomAlert
                    ? isLight
                      ? "bg-[#1E7B85]/12 hover:bg-[#1E7B85]/20 text-[#0D7680] border-[#1E7B85]/45"
                      : "bg-[#1E7B85]/25 hover:bg-[#1E7B85]/35 text-[#2DD4BF] border-[#2DD4BF]/45"
                    : totalSignals > 0
                    ? isLight
                      ? "bg-amber-500/12 hover:bg-amber-500/20 text-amber-800 border-amber-500/45"
                      : "bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40"
                    : isLight
                    ? "canvas-navbar-surface bg-[#EFEFEA] hover:bg-[#E5E5DC] text-[#5A6068] border-[#D5D5CA]"
                    : "bg-[#111622] hover:bg-[#1A2230] text-slate-300 border-[#1E2736]"
                }`}
                title="Pusat Sinyal: Alert Harga/Volume, Target Beli Watchlist, Order Pending, & Berita"
              >
                {hasHit ? (
                  <Target className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : hasTriggeredCustomAlert ? (
                  <Activity className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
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
                        : hasTriggeredCustomAlert
                        ? "bg-[#1E7B85] text-white"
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
                  role="dialog"
                  aria-label="Pusat Sinyal dan Alert StocksSense"
                  className={`absolute right-0 mt-2 w-[min(372px,calc(100vw-24px))] z-50 rounded-lg border shadow-xl overflow-hidden text-xs ${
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
                        {totalSignals > 0 ? `${totalSignals} sinyal` : "Terpantau otomatis"} &bull;{" "}
                        {priceAlerts.length} aturan
                      </span>
                    </div>

                    {onToggleBrowserAlerts && (
                      <button
                        type="button"
                        onClick={onToggleBrowserAlerts}
                        title={
                          browserAlertsEnabled
                            ? "Matikan notifikasi desktop browser"
                            : "Aktifkan notifikasi desktop saat order/target/alert tersentuh"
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

                  {/* Tab Switcher: Sinyal vs Aturan */}
                  <div
                    role="tablist"
                    aria-label="Navigasi Pusat Sinyal"
                    className={`grid grid-cols-2 border-b text-[11px] font-semibold ${
                      isLight
                        ? "bg-[#F4F3EE]/60 border-[#E5E5DC]"
                        : "bg-[#0C1017]/80 border-[#1E2736]"
                    }`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activePopoverTab === "signals"}
                      onClick={() => setActivePopoverTab("signals")}
                      className={`py-2 px-3 inline-flex items-center justify-center gap-1.5 border-b-2 transition ${
                        activePopoverTab === "signals"
                          ? isLight
                            ? "border-[#1E7B85] text-[#0D7680] bg-[#FBFBFA]"
                            : "border-[#2DD4BF] text-[#2DD4BF] bg-[#111622]"
                          : isLight
                          ? "border-transparent text-[#676E7E] hover:text-[#1D1F23]"
                          : "border-transparent text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <Bell className="w-3 h-3" aria-hidden="true" />
                      <span>Sinyal ({totalSignals})</span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activePopoverTab === "rules"}
                      onClick={() => {
                        setActivePopoverTab("rules");
                        if (!draftTicker) setDraftTicker(activeTicker || "BBCA");
                      }}
                      className={`py-2 px-3 inline-flex items-center justify-center gap-1.5 border-b-2 transition ${
                        activePopoverTab === "rules"
                          ? isLight
                            ? "border-[#1E7B85] text-[#0D7680] bg-[#FBFBFA]"
                            : "border-[#2DD4BF] text-[#2DD4BF] bg-[#111622]"
                          : isLight
                          ? "border-transparent text-[#676E7E] hover:text-[#1D1F23]"
                          : "border-transparent text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>Aturan ({priceAlerts.length})</span>
                    </button>
                  </div>

                  {activePopoverTab === "signals" ? (
                    <div
                      className={`max-h-[380px] overflow-y-auto divide-y ${
                        isLight ? "divide-[#E5E5DC]" : "divide-[#1E2736]"
                      }`}
                    >
                      {triggeredPriceAlerts.length > 0 && (
                        <div>
                          <div
                            className={`px-3.5 py-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 ${
                              isLight
                                ? "bg-[#1E7B85]/12 text-[#0D7680]"
                                : "bg-[#1E7B85]/20 text-[#2DD4BF]"
                            }`}
                          >
                            <Activity className="w-3 h-3" aria-hidden="true" />
                            <span>Alert Harga &amp; Volume Terpicu ({triggeredPriceAlerts.length})</span>
                          </div>
                          {triggeredPriceAlerts.map((item) => (
                            <div
                              key={item.rule.id}
                              className={`px-3.5 py-2 flex items-start justify-between gap-2 transition ${
                                isLight ? "hover:bg-[#F4F3EE]" : "hover:bg-[#172030]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  setIsBuyMenuOpen(false);
                                  onSelectBuySignalTicker?.(item.rule.ticker);
                                }}
                                className="flex-1 min-w-0 text-left"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono font-bold text-xs">
                                    {item.rule.ticker}
                                  </span>
                                  <span
                                    className={`text-[10px] font-mono tnum ${
                                      isLight ? "text-[#0D7680]" : "text-[#2DD4BF]"
                                    }`}
                                  >
                                    {item.thresholdSummary}
                                  </span>
                                </div>
                                <div
                                  className={`text-[11px] font-mono tnum ${
                                    isLight ? "text-[#4E5563]" : "text-slate-300"
                                  }`}
                                >
                                  Saat ini: {item.metricSummary}
                                </div>
                                {item.rule.note && (
                                  <p
                                    className={`text-[10px] truncate mt-0.5 ${
                                      isLight ? "text-[#676E7E]" : "text-slate-400"
                                    }`}
                                  >
                                    {item.rule.note}
                                  </p>
                                )}
                              </button>

                              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                                {onTogglePriceAlert && (
                                  <button
                                    type="button"
                                    onClick={() => onTogglePriceAlert(item.rule.id)}
                                    title="Jeda aturan alert ini"
                                    aria-label={`Jeda alert ${item.rule.ticker}`}
                                    className={`p-1 rounded border transition ${
                                      isLight
                                        ? "border-[#D5D7DC] text-[#5A6068] hover:text-[#1D1F23] hover:bg-white"
                                        : "border-white/[0.08] text-slate-400 hover:text-white hover:bg-white/10"
                                    }`}
                                  >
                                    <Pause className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                                {onRemovePriceAlert && (
                                  <button
                                    type="button"
                                    onClick={() => onRemovePriceAlert(item.rule.id)}
                                    title="Hapus aturan alert"
                                    aria-label={`Hapus alert ${item.rule.ticker}`}
                                    className={`p-1 rounded border transition ${
                                      isLight
                                        ? "border-[#D5D7DC] text-[#5A6068] hover:text-[#B91C1C] hover:bg-white"
                                        : "border-white/[0.08] text-slate-400 hover:text-[#F87171] hover:bg-red-950/30"
                                    }`}
                                  >
                                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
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
                        className={`p-4 text-center text-[11px] leading-relaxed space-y-2.5 ${
                          isLight ? "text-[#676E7E]" : "text-slate-400"
                        }`}
                      >
                        <p>
                          Belum ada sinyal terpicu. Pasang Target Beli di Watchlist, Order Pending, atau aturan alert harga &amp; volume kustom.
                        </p>
                        {onAddPriceAlert && (
                          <button
                            type="button"
                            onClick={() => {
                              setActivePopoverTab("rules");
                              if (!draftTicker) setDraftTicker(activeTicker || "BBCA");
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-[#1E7B85] hover:bg-[#17646D] text-white font-semibold transition"
                          >
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>Pasang Aturan Alert</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  ) : (
                    <div className="max-h-[410px] overflow-y-auto p-3 space-y-3">
                      {onAddPriceAlert && (
                        <form
                          onSubmit={handleSubmitAlertRule}
                          className={`p-2.5 rounded border space-y-2 ${
                            isLight
                              ? "bg-[#F4F3EE]/80 border-[#E5E5DC]"
                              : "bg-[#0C1017] border-[#1E2736]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[11px]">
                              Buat Alert Harga / Volume
                            </span>
                            {activeDraftQuotePrice > 0 && (
                              <span
                                className={`font-mono text-[10px] tnum ${
                                  isLight ? "text-[#676E7E]" : "text-slate-400"
                                }`}
                              >
                                {effectiveDraftTicker}: {formatRupiah(activeDraftQuotePrice)}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-12 gap-1.5">
                            <input
                              id="alert-rule-ticker"
                              name="alertRuleTicker"
                              type="text"
                              aria-label="Kode emiten IDX"
                              maxLength={4}
                              value={effectiveDraftTicker}
                              onChange={(e) =>
                                setDraftTicker(
                                  e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4)
                                )
                              }
                              placeholder="BBCA"
                              className={`col-span-4 px-2 py-1.5 rounded border font-mono font-bold uppercase text-xs focus:outline-none ${
                                isLight
                                  ? "bg-white border-[#D5D7DC] text-[#1D1F23] focus:border-[#1E7B85]"
                                  : "bg-[#080A0F] border-white/[0.1] text-white focus:border-[#2DD4BF]"
                              }`}
                            />
                            <select
                              id="alert-rule-condition"
                              name="alertRuleCondition"
                              aria-label="Kondisi alert"
                              value={draftCondition}
                              onChange={(e) => {
                                setDraftCondition(e.target.value as AlertRuleCondition);
                                setDraftThreshold("");
                                setRuleFeedback(null);
                              }}
                              className={`col-span-8 px-2 py-1.5 rounded border text-[11px] focus:outline-none ${
                                isLight
                                  ? "bg-white border-[#D5D7DC] text-[#1D1F23] focus:border-[#1E7B85]"
                                  : "bg-[#080A0F] border-white/[0.1] text-slate-100 focus:border-[#2DD4BF]"
                              }`}
                            >
                              {ALERT_CONDITION_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-12 gap-1.5 items-center">
                            <div className="col-span-7 relative">
                              <input
                                id="alert-rule-threshold"
                                name="alertRuleThreshold"
                                type="text"
                                inputMode="decimal"
                                aria-label="Nilai ambang alert"
                                value={draftThreshold}
                                onChange={(e) => setDraftThreshold(e.target.value)}
                                placeholder={activeConditionMeta.placeholder}
                                className={`w-full pl-2.5 pr-8 py-1.5 rounded border font-mono text-xs tnum focus:outline-none ${
                                  isLight
                                    ? "bg-white border-[#D5D7DC] text-[#1D1F23] focus:border-[#1E7B85]"
                                    : "bg-[#080A0F] border-white/[0.1] text-white focus:border-[#2DD4BF]"
                                }`}
                              />
                              <span
                                className={`absolute right-2 top-1/2 -translate-y-1/2 font-mono text-[10px] ${
                                  isLight ? "text-[#676E7E]" : "text-slate-400"
                                }`}
                              >
                                {activeConditionMeta.unitLabel}
                              </span>
                            </div>

                            <button
                              type="submit"
                              className="col-span-5 py-1.5 px-2.5 rounded bg-[#1E7B85] hover:bg-[#17646D] text-white font-semibold inline-flex items-center justify-center gap-1 transition"
                            >
                              <Plus className="w-3 h-3" aria-hidden="true" />
                              <span>Pasang</span>
                            </button>
                          </div>

                          {/* Quick preset chips */}
                          <div className="flex flex-wrap items-center gap-1 font-mono text-[10px] tnum">
                            {draftCondition === "PRICE_ABOVE" || draftCondition === "PRICE_BELOW" ? (
                              activeDraftQuotePrice > 0 ? (
                                (draftCondition === "PRICE_ABOVE" ? [1.03, 1.05, 1.1] : [0.97, 0.95, 0.9]).map(
                                  (mult) => {
                                    const px = snapToIdxTick(activeDraftQuotePrice * mult, "nearest");
                                    const pct = Math.round((mult - 1) * 100);
                                    return (
                                      <button
                                        key={mult}
                                        type="button"
                                        onClick={() => setDraftThreshold(String(px))}
                                        className={`px-1.5 py-0.5 rounded border transition ${
                                          isLight
                                            ? "bg-white border-[#D5D7DC] text-[#4E5563] hover:border-[#1E7B85]"
                                            : "bg-[#080A0F] border-white/[0.08] text-slate-300 hover:border-[#2DD4BF]"
                                        }`}
                                      >
                                        {pct > 0 ? `+${pct}%` : `${pct}%`} ({px})
                                      </button>
                                    );
                                  }
                                )
                              ) : null
                            ) : draftCondition === "VOLUME_SPIKE" ? (
                              [1.5, 2, 3].map((mult) => (
                                <button
                                  key={mult}
                                  type="button"
                                  onClick={() => setDraftThreshold(String(mult))}
                                  className={`px-1.5 py-0.5 rounded border transition ${
                                    isLight
                                      ? "bg-white border-[#D5D7DC] text-[#4E5563] hover:border-[#1E7B85]"
                                      : "bg-[#080A0F] border-white/[0.08] text-slate-300 hover:border-[#2DD4BF]"
                                  }`}
                                >
                                  {mult}× Vol
                                </button>
                              ))
                            ) : (
                              [2, 3, 5].map((pct) => (
                                <button
                                  key={pct}
                                  type="button"
                                  onClick={() => setDraftThreshold(String(pct))}
                                  className={`px-1.5 py-0.5 rounded border transition ${
                                    isLight
                                      ? "bg-white border-[#D5D7DC] text-[#4E5563] hover:border-[#1E7B85]"
                                      : "bg-[#080A0F] border-white/[0.08] text-slate-300 hover:border-[#2DD4BF]"
                                  }`}
                                >
                                  {draftCondition === "CHANGE_PCT_UP" ? `+${pct}%` : `-${pct}%`}
                                </button>
                              ))
                            )}
                          </div>

                          <input
                            id="alert-rule-note"
                            name="alertRuleNote"
                            type="text"
                            aria-label="Catatan aturan alert (opsional)"
                            maxLength={80}
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            placeholder="Catatan singkat (opsional, mis. Breakout MA20)"
                            className={`w-full px-2 py-1 rounded border text-[11px] focus:outline-none ${
                              isLight
                                ? "bg-white border-[#D5D7DC] text-[#1D1F23] placeholder-[#848B99] focus:border-[#1E7B85]"
                                : "bg-[#080A0F] border-white/[0.08] text-slate-200 placeholder-slate-500 focus:border-[#2DD4BF]"
                            }`}
                          />

                          {ruleFeedback && (
                            <p
                              className={`text-[10.5px] leading-snug ${
                                ruleFeedback.ok
                                  ? isLight
                                    ? "text-[#0D6343]"
                                    : "text-[#2DD4BF]"
                                  : isLight
                                  ? "text-[#B91C1C]"
                                  : "text-[#F87171]"
                              }`}
                            >
                              {ruleFeedback.text}
                            </p>
                          )}
                        </form>
                      )}

                      {priceAlerts.length === 0 ? (
                        <p
                          className={`text-center py-4 text-[11px] ${
                            isLight ? "text-[#676E7E]" : "text-slate-400"
                          }`}
                        >
                          Belum ada aturan alert kustom. Tambahkan di atas untuk memantau harga atau lonjakan volume otomatis.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {priceAlerts.map((rule) => {
                            const isTriggered = Boolean(triggeredAlertRuleIds?.has(rule.id));
                            return (
                              <div
                                key={rule.id}
                                className={`px-2.5 py-2 rounded border flex items-center justify-between gap-2 ${
                                  isLight
                                    ? "bg-[#FBFBFA] border-[#E5E5DC]"
                                    : "bg-[#0C1017] border-[#1E2736]"
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setIsBuyMenuOpen(false);
                                    onSelectBuySignalTicker?.(rule.ticker);
                                  }}
                                  className="min-w-0 flex-1 text-left"
                                >
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-mono font-bold text-xs">
                                      {rule.ticker}
                                    </span>
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono font-semibold ${
                                        !rule.enabled
                                          ? isLight
                                            ? "bg-[#EFECE4] text-[#676E7E]"
                                            : "bg-white/[0.06] text-slate-400"
                                          : isTriggered
                                          ? isLight
                                            ? "bg-[#2EB886]/15 text-[#0D6343]"
                                            : "bg-[#22C55E]/15 text-[#22C55E]"
                                          : isLight
                                          ? "bg-[#1E7B85]/12 text-[#0D7680]"
                                          : "bg-[#1E7B85]/20 text-[#2DD4BF]"
                                      }`}
                                    >
                                      {!rule.enabled
                                        ? "Dijeda"
                                        : isTriggered
                                        ? "Terpicu"
                                        : "Memantau"}
                                    </span>
                                  </div>
                                  <div
                                    className={`text-[11px] font-mono tnum mt-0.5 ${
                                      isLight ? "text-[#4E5563]" : "text-slate-300"
                                    }`}
                                  >
                                    {formatAlertThresholdLabel(rule.condition, rule.threshold)}
                                  </div>
                                  {rule.note && (
                                    <p
                                      className={`text-[10px] truncate ${
                                        isLight ? "text-[#676E7E]" : "text-slate-400"
                                      }`}
                                    >
                                      {rule.note}
                                    </p>
                                  )}
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  {onTogglePriceAlert && (
                                    <button
                                      type="button"
                                      onClick={() => onTogglePriceAlert(rule.id)}
                                      title={rule.enabled ? "Jeda aturan" : "Aktifkan aturan"}
                                      aria-label={
                                        rule.enabled
                                          ? `Jeda aturan ${rule.ticker}`
                                          : `Aktifkan aturan ${rule.ticker}`
                                      }
                                      className={`p-1 rounded border transition ${
                                        isLight
                                          ? "border-[#D5D7DC] text-[#5A6068] hover:text-[#1D1F23]"
                                          : "border-white/[0.08] text-slate-400 hover:text-white"
                                      }`}
                                    >
                                      {rule.enabled ? (
                                        <Pause className="w-3 h-3" aria-hidden="true" />
                                      ) : (
                                        <Play className="w-3 h-3" aria-hidden="true" />
                                      )}
                                    </button>
                                  )}
                                  {onRemovePriceAlert && (
                                    <button
                                      type="button"
                                      onClick={() => onRemovePriceAlert(rule.id)}
                                      title="Hapus aturan"
                                      aria-label={`Hapus aturan ${rule.ticker}`}
                                      className={`p-1 rounded border transition ${
                                        isLight
                                          ? "border-[#D5D7DC] text-[#5A6068] hover:text-[#B91C1C]"
                                          : "border-white/[0.08] text-slate-400 hover:text-[#F87171]"
                                      }`}
                                    >
                                      <Trash2 className="w-3 h-3" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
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
                  ? "canvas-navbar-surface bg-[#EFEFEA] border-[#D8D8CF]"
                  : "bg-[#111622] border-[#1E2736]"
                }`}
            >
              <button
                type="button"
                onClick={() => onModeChange("berita")}
                className={`min-h-[36px] sm:min-h-[40px] flex items-center space-x-1 sm:space-x-1.5 px-1.5 min-[430px]:px-2 sm:px-3 py-1.5 sm:py-2 rounded text-xs font-sans font-medium transition ${currentMode === "berita"
                    ? "bg-[#1E7B85] text-white shadow-sm"
                    : isLight
                      ? "canvas-navbar-tab-inactive text-[#5A6068] hover:text-[#1A1C1E]"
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
                      ? "canvas-navbar-tab-inactive text-[#5A6068] hover:text-[#1A1C1E]"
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

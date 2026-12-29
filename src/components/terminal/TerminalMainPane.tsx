"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { motion, useReducedMotion } from "framer-motion";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import { updateChartPreferencesStorage } from "@/lib/chart-prefs";
import { formatNumber } from "@/lib/format";
import type {
  MarketHistoryPoint,
  MarketProvider,
  MarketQuote,
} from "@/lib/market-data";
import type { MarketStatus } from "@/lib/market-hours";
import { parseSun10yRateFromTickers } from "@/lib/macro-sensitivity";
import { detectIdxNotationAndFca } from "@/lib/idx-notations";
import { INDONESIA_RISK_FREE_RATE_PCT } from "@/lib/quant-scoring";
import { findCanvasBacklinks } from "@/lib/research-canvas";
import { buildStockResearchMarkdown } from "@/lib/research-export";
import type { ChartMarkerCatalystInput } from "@/lib/technical-indicators";
import type { StockHealthPillar } from "@/lib/stock-health";
import type { TimeMachineTradeSetup } from "@/lib/time-machine";
import {
  evaluateTargetBuyStatus,
  MAX_WATCHLIST_NOTE_LENGTH,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";
import { IdxScreenerPane } from "./IdxScreenerPane";
import { LightweightPriceChart } from "./LightweightPriceChart";
import { StockAllocationTab } from "./StockAllocationTab";
import { StockCompareTab } from "./StockCompareTab";
import { StockDcaSimulatorTab } from "./StockDcaSimulatorTab";
import { StockFundamentalTab } from "./StockFundamentalTab";
import { StockNewsTab } from "./StockNewsTab";
import { StockValuationTab } from "./StockValuationTab";
import { StrategyReplayPanel } from "./StrategyReplayPanel";
import { TerminalAssetHeader } from "./TerminalAssetHeader";
import { EASE_TERMINAL, TerminalSpotlightCard } from "./terminalMotion";
import { TerminalOriginNewsBanner } from "./TerminalOriginNewsBanner";
import { TerminalTabsBar } from "./TerminalTabsBar";
import { useStockAnalysisData } from "./useStockAnalysisData";
import { WorkspaceErrorBoundary } from "@/components/layout/WorkspaceErrorBoundary";

const TimeMachine3DPane = dynamic(
  () => import("./TimeMachine3DPane").then((m) => m.TimeMachine3DPane),
  {
    ssr: false,
    loading: () => (
      <div className="p-4">
        <div className="h-[465px] rounded-xl bg-[#080A0F] border border-white/[0.08] flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
          <div className="w-7 h-7 rounded-full border-2 border-[#2DD4BF]/30 border-t-[#2DD4BF] animate-spin" />
          <span>Menyiapkan kanvas Time Machine 3D WebGL...</span>
        </div>
      </div>
    ),
  }
);

export interface CustomStockAiMetrics {
  ticker: string;
  sector?: string;
  roe?: number;
  der?: number;
  historicalPeMean?: number;
  targetMeanPrice?: number;
}

interface TerminalMainPaneProps {
  selectedTicker: string;
  originLiveNews?: LiveMarketNewsItem | null;
  liveNewsItems?: LiveMarketNewsItem[];
  onSelectTicker?: (ticker: string) => void;
  onBackToLiveNews?: () => void;
  onCloseOriginPanel?: () => void;
  onAskAiStock?: (ticker: string) => void;
  onAskAiTerminalNews?: (item: LiveMarketNewsItem) => void;
  onAskAiCompare?: (tickers: string[]) => void;
  onAskAiAllocation?: (allocationSummary: string) => void;
  onCustomAiMetrics?: (metrics: CustomStockAiMetrics | null) => void;
  onActiveHistoryChange?: (ticker: string, points: MarketHistoryPoint[]) => void;
  isInWatchlist?: boolean;
  isWatchlistFull?: boolean;
  onToggleWatchlist?: (ticker: string) => void;
  quote?: MarketQuote;
  allQuotes?: Record<string, MarketQuote>;
  customWatchlist?: string[];
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  onSaveWatchlistMeta?: (ticker: string, meta: WatchlistEntryMeta | null) => void;
  isQuickRailOpen?: boolean;
  onToggleQuickRail?: () => void;
  provider?: MarketProvider;
  marketStatus?: MarketStatus;
  syncedTradeSetup?: TimeMachineTradeSetup | null;
  onApplySetupToRiskDesk?: (setup: TimeMachineTradeSetup) => void;
  tabJumpSignal?: { tab: TerminalTab; seq: number } | null;
  macroTickers?: readonly MarketTickerItem[];
  onOpenCanvas?: (boardId?: string) => void;
}

export type TerminalTab =
  | "valuation"
  | "simulator"
  | "timemachine"
  | "fundamental"
  | "screener"
  | "news"
  | "compare"
  | "allocation";

export const TerminalMainPane: React.FC<TerminalMainPaneProps> = ({
  selectedTicker,
  originLiveNews = null,
  liveNewsItems = [],
  onSelectTicker,
  onBackToLiveNews,
  onCloseOriginPanel,
  onAskAiStock,
  onAskAiTerminalNews,
  onAskAiCompare,
  onAskAiAllocation,
  onCustomAiMetrics,
  onActiveHistoryChange,
  isInWatchlist = false,
  isWatchlistFull = false,
  onToggleWatchlist,
  quote,
  allQuotes,
  customWatchlist = [],
  watchlistNotes = {},
  onSaveWatchlistMeta,
  isQuickRailOpen = false,
  onToggleQuickRail,
  provider = "illustrative",
  marketStatus,
  syncedTradeSetup = null,
  onApplySetupToRiskDesk,
  tabJumpSignal = null,
  macroTickers = [],
  onOpenCanvas,
}) => {
  const macroSun10yPct = useMemo(
    () => parseSun10yRateFromTickers(macroTickers) ?? INDONESIA_RISK_FREE_RATE_PCT,
    [macroTickers]
  );
  const [manualRiskFreeRatePct, setManualRiskFreeRatePct] = useState<number | null>(null);
  const riskFreeRatePct = manualRiskFreeRatePct ?? macroSun10yPct;
  const handleChangeRiskFreeRatePct = useCallback(
    (next: number) => {
      setManualRiskFreeRatePct(Math.abs(next - macroSun10yPct) < 0.005 ? null : next);
    },
    [macroSun10yPct]
  );
  const [manualTabState, setManualTabState] = useState<{
    tab: TerminalTab;
    forJumpSeq: number;
  }>({ tab: "valuation", forJumpSeq: 0 });
  const activeJumpSeq = tabJumpSignal?.seq ?? 0;
  const activeTab: TerminalTab =
    tabJumpSignal && manualTabState.forJumpSeq !== activeJumpSeq
      ? tabJumpSignal.tab
      : manualTabState.tab;
  const setActiveTab = useCallback(
    (tab: TerminalTab) => {
      setManualTabState({ tab, forJumpSeq: activeJumpSeq });
    },
    [activeJumpSeq]
  );

  const [isMarketStatsOpen, setIsMarketStatsOpen] = useState<boolean>(false);
  const [simulatorSubMode, setSimulatorSubMode] = useState<"dca" | "replay">("dca");
  const tabsDeckRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion() ?? false;

  const activeEntryMeta = watchlistNotes[selectedTicker];

  const {
    chartTf,
    historyPoints,
    isHistoryLoading,
    isHistoryFallback,
    effectiveHistoryError,
    handleRetry,
    dailyCalibration,
    otherSupportedTickers,
    stock,
    hasCuratedBands,
    isLiveValuation,
    isMissingYahooTicker,
    activePrice,
    activeEps,
    activeBvps,
    activePe,
    activePbv,
    activeDivYield,
    effectiveBands,
    targetMeanPrice,
    targetSd1MinusPrice,
    targetSd2MinusPrice,
    targetSd1PlusPrice,
    targetSd2PlusPrice,
    grahamNumber,
    grahamUpside,
    meanUpside,
    quantScorecard,
    primaryComparableMetrics,
    valuationDiagnosis,
    healthPillars,
    valuationGauge,
    quarterlyDCA,
    dcaInputStr,
    lumpSumInputStr,
    handleDcaChange,
    handleLumpSumChange,
    simYearOptions,
    effectiveSimStartYear,
    setSimStartYear,
    reinvestDividends,
    setReinvestDividends,
    simSourcePref,
    setSimSourcePref,
    useYahooSimulator,
    isSimLoading,
    simYahooData,
    handleSimRetry,
    simulationResults,
    needsTickerNewsFetch,
    combinedTickerLiveNews,
    handleRefreshTickerNews,
    relatedNewsBadgeCount,
  } = useStockAnalysisData({
    selectedTicker,
    provider,
    quote,
    marketStatus,
    activeTab,
    originLiveNews,
    liveNewsItems,
    targetBuyPrice: activeEntryMeta?.targetBuyPrice,
    riskFreeRatePct,
    onCustomAiMetrics,
    onActiveHistoryChange,
  });

  const targetBuyEval = evaluateTargetBuyStatus(activePrice, activeEntryMeta?.targetBuyPrice);

  const [targetEditorState, setTargetEditorState] = useState<{
    isOpen: boolean;
    ticker: string;
    priceStr: string;
    noteStr: string;
  }>({ isOpen: false, ticker: "", priceStr: "", noteStr: "" });
  const [copiedResearchTicker, setCopiedResearchTicker] = useState<string | null>(null);

  const isTargetEditorOpen =
    targetEditorState.isOpen && targetEditorState.ticker === selectedTicker;

  const handleToggleTargetEditor = () => {
    if (isTargetEditorOpen) {
      setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
      return;
    }
    setTargetEditorState({
      isOpen: true,
      ticker: selectedTicker,
      priceStr: activeEntryMeta?.targetBuyPrice
        ? formatNumber(activeEntryMeta.targetBuyPrice)
        : "",
      noteStr: activeEntryMeta?.note || "",
    });
  };

  const handleTargetPriceInput = (rawVal: string) => {
    const parsed = parseFloat(rawVal.replace(/[^0-9]/g, "")) || 0;
    setTargetEditorState((prev) => ({
      ...prev,
      priceStr: parsed > 0 ? formatNumber(parsed) : "",
    }));
  };

  const handleSaveTargetEditor = () => {
    const parsedPrice = parseFloat(targetEditorState.priceStr.replace(/[^0-9]/g, "")) || 0;
    const cleanedNote = targetEditorState.noteStr.trim().slice(0, MAX_WATCHLIST_NOTE_LENGTH);
    if (parsedPrice <= 0 && !cleanedNote) {
      onSaveWatchlistMeta?.(selectedTicker, null);
    } else {
      onSaveWatchlistMeta?.(selectedTicker, {
        ...(parsedPrice > 0 ? { targetBuyPrice: parsedPrice } : {}),
        ...(cleanedNote ? { note: cleanedNote } : {}),
      });
    }
    setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
  };

  const chartCatalystEvents = useMemo<ChartMarkerCatalystInput[]>(() => {
    const items: ChartMarkerCatalystInput[] = [];
    const cal = stock.calendarEvents;
    if (cal?.nextEarningsDate) {
      items.push({
        id: `${stock.ticker}-next-earnings`,
        kind: "EARNINGS",
        title: `Jadwal Rilis Laba (${cal.nextEarningsDate})`,
        dateIso: cal.nextEarningsDate,
      });
    }
    if (cal?.exDividendDate) {
      items.push({
        id: `${stock.ticker}-ex-div`,
        kind: "DIVIDEND",
        title: `Ex-Date Dividen (${cal.exDividendDate})`,
        dateIso: cal.exDividendDate,
      });
    }
    if (cal?.dividendDate) {
      items.push({
        id: `${stock.ticker}-div-pay`,
        kind: "DIVIDEND",
        title: `Pembayaran Dividen (${cal.dividendDate})`,
        dateIso: cal.dividendDate,
      });
    }
    return items;
  }, [stock.ticker, stock.calendarEvents]);

  const notationAssessment = useMemo(
    () =>
      detectIdxNotationAndFca({
        ticker: stock.ticker,
        price: activePrice,
        liveNews: combinedTickerLiveNews,
        sector: stock.sector,
      }),
    [stock.ticker, activePrice, combinedTickerLiveNews, stock.sector]
  );

  const handleCopyResearch = async () => {
    if (activePrice <= 0) return;
    const targetTicker = stock.ticker;
    const markdown = buildStockResearchMarkdown({
      ticker: stock.ticker,
      name: stock.name,
      sector: stock.sector,
      price: activePrice,
      changePercent: quote?.changePercent ?? stock.change1D,
      sourceLabel: isLiveValuation ? "Yahoo Finance" : "Data Ilustrasi",
      updatedAt: quote?.lastUpdated || marketStatus?.formattedTime,
      valuationLabel: valuationDiagnosis.label,
      valuationVerdict: valuationDiagnosis.verdict,
      peRatio: activePe,
      pbvRatio: activePbv,
      dividendYield: activeDivYield,
      roe: stock.roe,
      der: stock.der,
      marketCapTrillion: quote?.marketCapTrillion ?? stock.marketCapTrillion,
      payoutRatio: hasCuratedBands ? stock.payoutRatio : undefined,
      grahamNumber,
      grahamUpsidePct: grahamNumber > 0 && activePrice > 0 ? grahamUpside : undefined,
      bands: effectiveBands
        ? {
            kind: effectiveBands.kind,
            historicalPeMean: effectiveBands.historicalPeMean,
            peSd1Minus: effectiveBands.peSd1Minus,
            peSd2Minus: effectiveBands.peSd2Minus,
            targetMeanPrice,
            targetSd1MinusPrice,
            targetSd2MinusPrice,
            meanUpsidePct: meanUpside,
          }
        : null,
      targetBuyPrice: activeEntryMeta?.targetBuyPrice,
      note: activeEntryMeta?.note,
    });

    try {
      await navigator.clipboard.writeText(markdown);
      setCopiedResearchTicker(targetTicker);
      setTimeout(() => {
        setCopiedResearchTicker((cur) => (cur === targetTicker ? null : cur));
      }, 2000);
    } catch {
      // Abaikan jika Clipboard API tidak tersedia di lingkungan terbatas
    }
  };

  const { canvasWorkspace, pinStockToCanvas, buildThesisBoardFromStock } = useUserCloudData();

  const stockCanvasBacklinks = useMemo(
    () => findCanvasBacklinks(canvasWorkspace, { ticker: stock.ticker }),
    [canvasWorkspace, stock.ticker]
  );

  const isPinnedInCanvas = useMemo(() => {
    if (!canvasWorkspace || canvasWorkspace.boards.length === 0) return false;
    const active =
      canvasWorkspace.boards.find((b) => b.id === canvasWorkspace.activeBoardId) ??
      canvasWorkspace.boards[0];
    return active.nodes.some((n) => n.type === "stock" && n.ticker === stock.ticker);
  }, [canvasWorkspace, stock.ticker]);

  const [pinnedCanvasTicker, setPinnedCanvasTicker] = useState<string | null>(null);
  const [thesisBoardFullNotice, setThesisBoardFullNotice] = useState<boolean>(false);
  const showPinnedCanvasState = isPinnedInCanvas || pinnedCanvasTicker === stock.ticker;

  const handlePinStockToCanvas = useCallback(() => {
    const targetTicker = stock.ticker;
    pinStockToCanvas({
      ticker: targetTicker,
      name: stock.name,
      sector: stock.sector,
    });
    setPinnedCanvasTicker(targetTicker);
    setTimeout(() => {
      setPinnedCanvasTicker((cur) => (cur === targetTicker ? null : cur));
    }, 2000);
  }, [pinStockToCanvas, stock.name, stock.sector, stock.ticker]);

  const handleBuildThesisBoardForStock = useCallback(() => {
    const res = buildThesisBoardFromStock(
      {
        ticker: stock.ticker,
        name: stock.name,
        sector: stock.sector,
      },
      liveNewsItems,
      macroTickers
    );
    if (!res.created && res.isFull) {
      setThesisBoardFullNotice(true);
      setTimeout(() => setThesisBoardFullNotice(false), 3000);
      return;
    }
    if (res.created) {
      onOpenCanvas?.();
    }
  }, [
    buildThesisBoardFromStock,
    liveNewsItems,
    macroTickers,
    onOpenCanvas,
    stock.name,
    stock.sector,
    stock.ticker,
  ]);

  const handlePillarAction = useCallback(
    (action: StockHealthPillar["targetAction"]) => {
      if (action === "target") {
        setTargetEditorState({
          ticker: selectedTicker,
          isOpen: true,
          priceStr: activeEntryMeta?.targetBuyPrice
            ? formatNumber(activeEntryMeta.targetBuyPrice)
            : "",
          noteStr: activeEntryMeta?.note || "",
        });
        return;
      }
      setActiveTab(action);
      tabsDeckRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    },
    [selectedTicker, activeEntryMeta, setActiveTab]
  );

  return (
    <div className="flex flex-col space-y-1.5 font-sans">
      {originLiveNews && (
        <TerminalOriginNewsBanner
          label="Berita pasar asal:"
          title={originLiveNews.title}
          meta={`${originLiveNews.publisher}${originLiveNews.publishedWib ? ` • ${originLiveNews.publishedWib}` : ""}`}
          externalLink={originLiveNews.link}
          otherSupportedTickers={otherSupportedTickers}
          onBack={onBackToLiveNews}
          onClose={onCloseOriginPanel}
          onSelectTicker={onSelectTicker}
        />
      )}

      {/* 1. TOP SECTION: FOCAL SPOTLIGHT SURFACES — ASSET HEADER & LIGHTWEIGHT CHART (NO overflow-hidden!) */}
      <TerminalSpotlightCard interactive className="rounded-[6px] relative z-30">
        <div className="relative z-10">
          <TerminalAssetHeader
            selectedTicker={selectedTicker}
            stock={stock}
            quote={quote}
            provider={provider}
            marketStatus={marketStatus}
            activePrice={activePrice}
            activePbv={activePbv}
            isMissingYahooTicker={isMissingYahooTicker}
            healthPillars={healthPillars}
            onTriggerPillarAction={handlePillarAction}
            isInWatchlist={isInWatchlist}
            isWatchlistFull={isWatchlistFull}
            onToggleWatchlist={onToggleWatchlist}
            activeEntryMeta={activeEntryMeta}
            targetBuyEval={targetBuyEval}
            isTargetEditorOpen={isTargetEditorOpen}
            targetEditorPriceStr={targetEditorState.priceStr}
            targetEditorNoteStr={targetEditorState.noteStr}
            onToggleTargetEditor={handleToggleTargetEditor}
            onTargetPriceInput={handleTargetPriceInput}
            onTargetNoteInput={(val) =>
              setTargetEditorState((prev) => ({ ...prev, noteStr: val }))
            }
            onSaveTargetEditor={handleSaveTargetEditor}
            onDeleteTargetMeta={() => {
              onSaveWatchlistMeta?.(selectedTicker, null);
              setTargetEditorState((prev) => ({ ...prev, isOpen: false }));
            }}
            onCloseTargetEditor={() =>
              setTargetEditorState((prev) => ({ ...prev, isOpen: false }))
            }
            hasSaveWatchlistMeta={Boolean(onSaveWatchlistMeta)}
            onAskAiStock={onAskAiStock}
            copiedResearchTicker={copiedResearchTicker}
            onCopyResearch={() => void handleCopyResearch()}
            showPinnedCanvasState={showPinnedCanvasState}
            onPinStockToCanvas={handlePinStockToCanvas}
            onBuildThesisBoard={handleBuildThesisBoardForStock}
            thesisBoardFullNotice={thesisBoardFullNotice}
            canvasBacklinks={stockCanvasBacklinks}
            onOpenCanvasBoard={onOpenCanvas}
            isMarketStatsOpen={isMarketStatsOpen}
            onToggleMarketStats={() => setIsMarketStatsOpen((prev) => !prev)}
            isQuickRailOpen={isQuickRailOpen}
            onToggleQuickRail={onToggleQuickRail}
            notationAssessment={notationAssessment}
          />
        </div>
      </TerminalSpotlightCard>

      <TerminalSpotlightCard interactive className="rounded-[6px] relative z-10">
        <div className="relative z-10 rounded-[6px] overflow-hidden">
          <WorkspaceErrorBoundary
            label="Grafik Harga"
            theme="dark"
            compact
            resetKey={`${selectedTicker}-${chartTf}`}
          >
            <LightweightPriceChart
              ticker={selectedTicker}
              points={historyPoints}
              timeframe={chartTf}
              onTimeframeChange={(tf) => updateChartPreferencesStorage({ timeframe: tf })}
              provider={provider}
              isFallback={isHistoryFallback}
              isLoading={isHistoryLoading}
              currentPrice={quote?.price ?? stock.currentPrice}
              quoteOpen={quote?.open}
              quoteDayHigh={quote?.dayHigh}
              quoteDayLow={quote?.dayLow}
              marketState={quote?.marketState ?? (marketStatus?.isOpen ? "OPEN" : "CLOSED")}
              changePercent={quote?.changePercent ?? stock.change1D}
              lastUpdated={quote?.lastUpdated || marketStatus?.formattedTime}
              fairValuePrice={targetMeanPrice}
              targetBuyPrice={activeEntryMeta?.targetBuyPrice}
              catalystEvents={chartCatalystEvents}
              liveNewsItems={combinedTickerLiveNews}
              error={effectiveHistoryError}
              onRetry={handleRetry}
              onApplyTradeSetup={onApplySetupToRiskDesk}
              customWatchlist={customWatchlist}
              hoverPreviewQuotes={allQuotes}
              onSelectTicker={onSelectTicker}
            />
          </WorkspaceErrorBoundary>
        </div>
      </TerminalSpotlightCard>

      {/* 2. BOTTOM SECTION: TABBED MULTI-PANEL (MATTE FLAT — NON-SPOTLIGHT) */}
      <div id="terminal-tabs-deck" ref={tabsDeckRef} className="scroll-mt-16 flex-1 flex flex-col">
        <TerminalSpotlightCard className="rounded-[6px] overflow-hidden flex-1 flex flex-col">
          <div className="relative z-10 flex-1 flex flex-col">
            <TerminalTabsBar
              activeTab={activeTab}
              onSelectTab={setActiveTab}
              quantGrade={quantScorecard.compositeScore !== null ? quantScorecard.grade : null}
              relatedNewsBadgeCount={relatedNewsBadgeCount}
            />

            <motion.div
              key={activeTab}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: EASE_TERMINAL }}
              className="flex-1 flex flex-col"
            >

            {/* TAB 1: VALUASI & P/E BAND */}
            {activeTab === "valuation" && (
              <StockValuationTab
                ticker={stock.ticker}
                isLiveValuation={isLiveValuation}
                activePrice={activePrice}
                activeEps={activeEps}
                activeBvps={activeBvps}
                activePe={activePe}
                activePbv={activePbv}
                activeDivYield={activeDivYield}
                financialCurrency={quote?.financialCurrency}
                valuationGauge={valuationGauge}
                effectiveBands={effectiveBands}
                valuationDiagnosis={valuationDiagnosis}
                targetMeanPrice={targetMeanPrice}
                targetSd1PlusPrice={targetSd1PlusPrice}
                targetSd2PlusPrice={targetSd2PlusPrice}
                targetSd1MinusPrice={targetSd1MinusPrice}
                targetSd2MinusPrice={targetSd2MinusPrice}
                meanUpside={meanUpside}
                grahamNumber={grahamNumber}
                grahamUpside={grahamUpside}
              />
            )}

            {/* TAB 2: SIMULASI DCA & REPLAY STRATEGI */}
            {activeTab === "simulator" && (
              <div>
                <div className="px-4 md:px-5 pt-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="inline-flex bg-[#080A0F] p-0.5 rounded-lg border border-[#1E2736] text-xs"
                    role="tablist"
                    aria-label="Mode simulasi dan backtest"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={simulatorSubMode === "dca"}
                      onClick={() => setSimulatorSubMode("dca")}
                      className={`px-3 py-1.5 rounded-md transition ${
                        simulatorSubMode === "dca"
                          ? "bg-[#1E7B85] text-white font-semibold"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      DCA &amp; Lump-Sum
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={simulatorSubMode === "replay"}
                      onClick={() => setSimulatorSubMode("replay")}
                      className={`px-3 py-1.5 rounded-md transition ${
                        simulatorSubMode === "replay"
                          ? "bg-[#1E7B85] text-white font-semibold"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      Replay Strategi (Backtest)
                    </button>
                  </div>
                </div>

                {simulatorSubMode === "dca" ? (
                  <StockDcaSimulatorTab
                    selectedTicker={selectedTicker}
                    provider={provider}
                    useYahooSimulator={useYahooSimulator}
                    simSourcePref={simSourcePref}
                    onChangeSimSourcePref={setSimSourcePref}
                    dcaInputStr={dcaInputStr}
                    quarterlyDCA={quarterlyDCA}
                    onDcaChange={handleDcaChange}
                    lumpSumInputStr={lumpSumInputStr}
                    onLumpSumChange={handleLumpSumChange}
                    effectiveSimStartYear={effectiveSimStartYear}
                    simYearOptions={simYearOptions}
                    onChangeSimStartYear={setSimStartYear}
                    reinvestDividends={reinvestDividends}
                    onToggleReinvestDividends={() => setReinvestDividends(!reinvestDividends)}
                    isSimLoading={isSimLoading}
                    simError={simYahooData.error}
                    onSimRetry={handleSimRetry}
                    simulationResults={simulationResults}
                  />
                ) : (
                  <StrategyReplayPanel
                    ticker={selectedTicker}
                    provider={provider}
                    onApplySetupToRiskDesk={onApplySetupToRiskDesk}
                  />
                )}
              </div>
            )}

            {/* TAB 3: TIME MACHINE 3D PROBABILITY TERRAIN */}
            {activeTab === "timemachine" && (
              <WorkspaceErrorBoundary
                label="Time Machine 3D"
                theme="dark"
                compact
                resetKey={selectedTicker}
              >
                <TimeMachine3DPane
                  ticker={selectedTicker}
                  sector={stock.sector}
                  currentPrice={activePrice}
                  fairValuePrice={targetMeanPrice > 0 ? targetMeanPrice : undefined}
                  historyPoints={
                    chartTf === "15m"
                      ? dailyCalibration?.ticker === selectedTicker
                        ? dailyCalibration.points
                        : simYahooData.ticker === selectedTicker
                        ? simYahooData.stockPoints
                        : historyPoints
                      : historyPoints
                  }
                  provider={provider}
                  syncedSetup={syncedTradeSetup}
                  onApplySetupToRiskDesk={onApplySetupToRiskDesk}
                />
              </WorkspaceErrorBoundary>
            )}

            {/* TAB 4: PROFIL FUNDAMENTAL */}
            {activeTab === "fundamental" && (
              <StockFundamentalTab
                stock={stock}
                activePrice={activePrice}
                hasCuratedBands={hasCuratedBands}
                isLiveValuation={isLiveValuation}
                activePbv={activePbv}
                activeDivYield={activeDivYield}
                quantScorecard={quantScorecard}
                riskFreeRatePct={riskFreeRatePct}
                defaultRiskFreeRatePct={macroSun10yPct}
                onChangeRiskFreeRatePct={handleChangeRiskFreeRatePct}
              />
            )}

            {/* TAB 4B: SCREENER KUANTITATIF IDX30 / LQ45 */}
            {activeTab === "screener" && (
              <IdxScreenerPane
                provider={provider}
                selectedTicker={selectedTicker}
                customWatchlist={customWatchlist}
                isWatchlistFull={isWatchlistFull}
                onSelectTicker={onSelectTicker}
                onToggleWatchlist={onToggleWatchlist}
                onOpenCanvas={onOpenCanvas}
              />
            )}

            {/* TAB 5: BERITA TERKAIT EMITEN */}
            {activeTab === "news" && (
              <StockNewsTab
                selectedTicker={selectedTicker}
                provider={provider}
                needsTickerNewsFetch={needsTickerNewsFetch}
                combinedTickerLiveNews={combinedTickerLiveNews}
                onRefreshTickerNews={handleRefreshTickerNews}
                onSelectTicker={onSelectTicker}
                onAskAiTerminalNews={onAskAiTerminalNews}
              />
            )}

            {/* TAB 5: BANDINGKAN (MULTI-SAHAM HEAD-TO-HEAD & KURVA PERFORMA %) */}
            {activeTab === "compare" && (
              <StockCompareTab
                primaryTicker={selectedTicker}
                primaryMetrics={primaryComparableMetrics}
                quotes={allQuotes}
                provider={provider}
                customWatchlist={customWatchlist}
                watchlistNotes={watchlistNotes}
                onSelectTicker={onSelectTicker}
                onAskAiCompare={onAskAiCompare}
              />
            )}

            {/* TAB 6: ALOKASI MODAL WATCHLIST (LOT BEI, DIVIDEN, SEKTOR) */}
            {activeTab === "allocation" && (
              <StockAllocationTab
                quotes={allQuotes}
                provider={provider}
                customWatchlist={customWatchlist}
                watchlistNotes={watchlistNotes}
                onSelectTicker={onSelectTicker}
                onAskAiAllocation={onAskAiAllocation}
              />
            )}
            </motion.div>
          </div>
        </TerminalSpotlightCard>
      </div>
    </div>
  );
};

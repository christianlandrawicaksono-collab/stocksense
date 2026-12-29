"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { STOCKS_DATA } from "@/data/stocksData";
import { useIsTickerHovered, useSetHoveredTicker } from "./TerminalHoverLinkContext";
import { SPRING_SNAP } from "./terminalMotion";
import { formatNumber, formatMultiple, formatPersen, formatRupiah } from "@/lib/format";
import {
  MAX_CUSTOM_WATCHLIST,
  applyWatchlistImport,
  buildWatchlistBackupJson,
  evaluateTargetBuyStatus,
  matchesWatchlistFilterPreset,
  parseWatchlistBackupInput,
  replaceWatchlistAndNotesStorage,
  type WatchlistEntryMeta,
  type WatchlistFilterPreset,
  type WatchlistImportMode,
} from "@/lib/watchlist";
import {
  Search,
  ArrowUpDown,
  Plus,
  Loader2,
  Star,
  Bookmark,
  Target,
  StickyNote,
  X,
  Download,
  Upload,
  Check,
} from "lucide-react";
import {
  MarketQuote,
  MarketProvider,
  searchStocks,
  StockSearchItem,
} from "@/lib/market-data";

interface TerminalWatchlistProps {
  selectedTicker: string;
  onSelectTicker: (ticker: string) => void;
  quotes?: Record<string, MarketQuote>;
  provider?: MarketProvider;
  customWatchlist?: string[];
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  onToggleWatchlist?: (ticker: string) => void;
  onAddToWatchlist?: (ticker: string) => void;
  maxWatchlistSize?: number;
}

type WatchlistTab = "watchlist" | "curated";
type SortField = "ticker" | "currentPrice" | "change1D" | "peRatio" | "dividendYield";

interface WatchlistRowItem {
  ticker: string;
  name: string;
  sector: string;
  currentPrice: number;
  change1D: number;
  peRatio: number;
  pbvRatio: number;
  dividendYield: number;
  roe?: number;
  der?: number;
  isLive: boolean;
  isCurated: boolean;
  hasQuoteData: boolean;
}

const CURATED_BY_TICKER = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));
const CURATED_TICKERS = STOCKS_DATA.map((s) => s.ticker);

function buildWatchlistRow(
  ticker: string,
  quotes: Record<string, MarketQuote> | undefined,
  provider: MarketProvider
): WatchlistRowItem {
  const curated = CURATED_BY_TICKER.get(ticker);
  const q = quotes?.[ticker];
  const isLive = Boolean(provider === "yahoo" && q && !q.isFallback);

  if (curated) {
    return {
      ticker: curated.ticker,
      name: curated.name,
      sector: curated.sector,
      currentPrice: q ? q.price : curated.currentPrice,
      change1D: q ? q.changePercent : curated.change1D,
      peRatio: isLive && q?.peRatio && q.peRatio > 0 ? q.peRatio : curated.peRatio,
      pbvRatio: isLive && q?.pbvRatio && q.pbvRatio > 0 ? q.pbvRatio : curated.pbvRatio,
      dividendYield:
        isLive && q?.dividendYield !== undefined && q.dividendYield >= 0
          ? q.dividendYield
          : curated.dividendYield,
      roe: curated.roe,
      der: curated.der,
      isLive,
      isCurated: true,
      hasQuoteData: true,
    };
  }

  const hasCustomQuote = Boolean(provider === "yahoo" && q && !q.isFallback && q.price > 0);
  return {
    ticker,
    name: hasCustomQuote && q?.name ? q.name : "Saham BEI",
    sector: hasCustomQuote && q?.sector ? q.sector : "Saham BEI",
    currentPrice: hasCustomQuote && q ? q.price : 0,
    change1D: hasCustomQuote && q ? q.changePercent : 0,
    peRatio: hasCustomQuote && q?.peRatio ? q.peRatio : 0,
    pbvRatio: hasCustomQuote && q?.pbvRatio ? q.pbvRatio : 0,
    dividendYield: hasCustomQuote && q?.dividendYield ? q.dividendYield : 0,
    roe: hasCustomQuote ? q?.roe : undefined,
    der: hasCustomQuote ? q?.der : undefined,
    isLive: hasCustomQuote,
    isCurated: false,
    hasQuoteData: hasCustomQuote,
  };
}

interface WatchlistRowShellProps {
  ticker: string;
  isSelected: boolean;
  targetStatus: string;
  onSelect: () => void;
  onHover: (ticker: string | null) => void;
  children: React.ReactNode;
}

const WatchlistRowShell: React.FC<WatchlistRowShellProps> = ({
  ticker,
  isSelected,
  targetStatus,
  onSelect,
  onHover,
  children,
}) => {
  const isLinkedHovered = useIsTickerHovered(ticker);
  const stateClasses = isSelected
    ? "bg-[var(--term-elevated)] border-l-2 border-[var(--term-teal-bright)]"
    : targetStatus === "hit"
    ? `bg-[#22C55E]/[0.05] hover:bg-[#22C55E]/[0.09] border-l-2 border-[var(--term-bull)] ${
        isLinkedHovered ? "bg-[#2DD4BF]/[0.08] ring-1 ring-inset ring-[#2DD4BF]/40" : ""
      }`
    : targetStatus === "near"
    ? `bg-amber-500/[0.03] hover:bg-[var(--term-hover)] border-l-2 border-amber-400/70 ${
        isLinkedHovered ? "bg-[#2DD4BF]/[0.08] ring-1 ring-inset ring-[#2DD4BF]/40" : ""
      }`
    : isLinkedHovered
    ? "bg-[#2DD4BF]/[0.08] border-l-2 border-[#2DD4BF]/75 ring-1 ring-inset ring-[#2DD4BF]/35"
    : "hover:bg-[var(--term-hover)] border-l-2 border-transparent";

  return (
    <div
      data-linked-hover={isLinkedHovered ? "true" : undefined}
      onClick={onSelect}
      onMouseEnter={() => onHover(ticker)}
      onMouseLeave={() => onHover(null)}
      className={`grid grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)_minmax(0,0.72fr)_minmax(0,0.88fr)] gap-1 px-2.5 py-1.5 min-h-[44px] sm:min-h-[38px] items-center cursor-pointer transition-colors select-none text-xs ${stateClasses}`}
    >
      {children}
    </div>
  );
};

export const TerminalWatchlist: React.FC<TerminalWatchlistProps> = ({
  selectedTicker,
  onSelectTicker,
  quotes,
  provider = "illustrative",
  customWatchlist = [],
  watchlistNotes = {},
  onToggleWatchlist,
  onAddToWatchlist,
  maxWatchlistSize = MAX_CUSTOM_WATCHLIST,
}) => {
  const setHoveredTicker = useSetHoveredTicker();
  const [listTabPref, setListTabPref] = useState<WatchlistTab | null>(null);
  const [search, setSearch] = useState<string>("");
  const [filterPreset, setFilterPreset] = useState<WatchlistFilterPreset>("ALL");
  const [selectedSector, setSelectedSector] = useState<string>("ALL");
  const [sortField, setSortField] = useState<SortField>("ticker");
  const [sortAsc, setSortAsc] = useState<boolean>(true);
  const [remoteState, setRemoteState] = useState<{
    query: string;
    items: StockSearchItem[];
  }>({ query: "", items: [] });
  const [isImportOpen, setIsImportOpen] = useState<boolean>(false);
  const [importText, setImportText] = useState<string>("");
  const [importMode, setImportMode] = useState<WatchlistImportMode>("merge");
  const [transferNotice, setTransferNotice] = useState<{
    kind: "success" | "error";
    text: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const importPreview = useMemo(() => {
    if (!importText.trim()) return null;
    return parseWatchlistBackupInput(importText);
  }, [importText]);

  const watchlistSet = useMemo(() => new Set(customWatchlist), [customWatchlist]);
  const isWatchlistFull = customWatchlist.length >= maxWatchlistSize;

  // Tampilkan "Watchlist Saya" otomatis jika user sudah punya daftar tersimpan, kecuali user memilih tab lain
  const activeTab: WatchlistTab =
    listTabPref ?? (customWatchlist.length > 0 ? "watchlist" : "curated");

  const trimmedSearch = search.trim();
  const isRemoteSearching =
    provider === "yahoo" &&
    trimmedSearch.length >= 2 &&
    remoteState.query !== trimmedSearch;

  useEffect(() => {
    if (provider !== "yahoo" || trimmedSearch.length < 2) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      searchStocks(trimmedSearch)
        .then((results) => {
          if (!cancelled) {
            setRemoteState({ query: trimmedSearch, items: results });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setRemoteState({ query: trimmedSearch, items: [] });
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedSearch, provider]);

  const activeTickers = activeTab === "watchlist" ? customWatchlist : CURATED_TICKERS;

  const activeRows = useMemo(
    () => activeTickers.map((t) => buildWatchlistRow(t, quotes, provider)),
    [activeTickers, quotes, provider]
  );

  const enrichedRows = useMemo(() => {
    return activeRows.map((row) => {
      const entryMeta = watchlistNotes[row.ticker];
      const targetEval = evaluateTargetBuyStatus(
        row.hasQuoteData ? row.currentPrice : 0,
        entryMeta?.targetBuyPrice
      );
      return {
        ...row,
        entryMeta,
        targetEval,
      };
    });
  }, [activeRows, watchlistNotes]);

  const availableSectors = useMemo(() => {
    const set = new Set<string>();
    for (const row of activeRows) {
      if (row.sector && row.sector !== "Saham BEI") {
        set.add(row.sector);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [activeRows]);

  const effectiveSector =
    selectedSector !== "ALL" && availableSectors.includes(selectedSector)
      ? selectedSector
      : "ALL";

  const targetOpportunityCount = useMemo(
    () =>
      enrichedRows.filter(
        (r) => r.targetEval.status === "hit" || r.targetEval.status === "near"
      ).length,
    [enrichedRows]
  );

  const filteredAndSortedStocks = useMemo(() => {
    return enrichedRows
      .filter((s) => {
        if (trimmedSearch) {
          const q = trimmedSearch.toLowerCase();
          const match =
            s.ticker.toLowerCase().includes(q) ||
            s.name.toLowerCase().includes(q) ||
            s.sector.toLowerCase().includes(q);
          if (!match) return false;
        }

        if (effectiveSector !== "ALL" && s.sector !== effectiveSector) {
          return false;
        }

        return matchesWatchlistFilterPreset(
          { ...s, targetStatus: s.targetEval.status },
          filterPreset
        );
      })
      .sort((a, b) => {
        const valA = a[sortField];
        const valB = b[sortField];
        if (typeof valA === "string" && typeof valB === "string") {
          return sortAsc ? valA.localeCompare(valB) : valB.localeCompare(valA);
        }
        return sortAsc ? Number(valA) - Number(valB) : Number(valB) - Number(valA);
      });
  }, [enrichedRows, trimmedSearch, effectiveSector, filterPreset, sortField, sortAsc]);

  // Hasil pencarian Yahoo eksternal yang belum ada di tab aktif saat ini
  const externalSearchResults = useMemo(() => {
    if (provider !== "yahoo" || trimmedSearch.length < 2 || remoteState.query !== trimmedSearch) {
      return [];
    }
    const existingTickers = new Set(activeRows.map((m) => m.ticker));
    return remoteState.items.filter((item) => !existingTickers.has(item.ticker));
  }, [provider, trimmedSearch, remoteState, activeRows]);

  const isViewingTemporaryExternal =
    !watchlistSet.has(selectedTicker) && !CURATED_BY_TICKER.has(selectedTicker);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const handleAddAndOpenFromSearch = (ticker: string) => {
    if (!isWatchlistFull || watchlistSet.has(ticker)) {
      onAddToWatchlist?.(ticker);
      setListTabPref("watchlist");
    }
    onSelectTicker(ticker);
  };

  const handleStarClick = (e: React.MouseEvent, ticker: string) => {
    e.stopPropagation();
    // Kunci tab agar daftar tidak melompat saat user menambah bintang pertama dari tab Kurasi
    if (!listTabPref) {
      setListTabPref(activeTab);
    }
    onToggleWatchlist?.(ticker);
  };

  const handleExportWatchlist = () => {
    if (customWatchlist.length === 0) return;
    try {
      const jsonStr = buildWatchlistBackupJson(customWatchlist, watchlistNotes);
      const blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const dateStr = new Date().toISOString().slice(0, 10);
      const link = document.createElement("a");
      link.href = url;
      link.download = `stocksense-watchlist-${dateStr}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setTransferNotice({
        kind: "success",
        text: `Terekspor (${customWatchlist.length} emiten)`,
      });
      setTimeout(() => {
        setTransferNotice((cur) => (cur?.kind === "success" ? null : cur));
      }, 2500);
    } catch {
      setTransferNotice({
        kind: "error",
        text: "Gagal mengekspor file backup watchlist.",
      });
    }
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    file
      .text()
      .then((content) => {
        setImportText(content);
        setTransferNotice(null);
      })
      .catch(() => {
        setTransferNotice({
          kind: "error",
          text: "Gagal membaca file JSON yang dipilih.",
        });
      });
  };

  const handleApplyImport = () => {
    const parsed = parseWatchlistBackupInput(importText);
    if (!parsed.ok) {
      setTransferNotice({ kind: "error", text: parsed.error });
      return;
    }

    const outcome = applyWatchlistImport({
      currentTickers: customWatchlist,
      currentNotes: watchlistNotes,
      importedTickers: parsed.tickers,
      importedNotes: parsed.notes,
      mode: importMode,
    });

    replaceWatchlistAndNotesStorage(outcome.tickers, outcome.notes);
    setListTabPref("watchlist");
    setIsImportOpen(false);
    setImportText("");

    const msg =
      importMode === "replace"
        ? `Diimpor (${outcome.tickers.length} emiten)`
        : `Digabung (+${outcome.addedCount} baru${
            outcome.updatedCount > 0 ? `, ${outcome.updatedCount} catatan` : ""
          }${outcome.skippedDueToLimit > 0 ? `, ${outcome.skippedDueToLimit} lewat batas` : ""})`;
    setTransferNotice({ kind: "success", text: msg });
    setTimeout(() => {
      setTransferNotice((cur) => (cur?.kind === "success" ? null : cur));
    }, 3500);
  };

  return (
    <div className="h-full flex flex-col bg-[var(--term-surface)] border border-[var(--term-border)] rounded-[4px] overflow-hidden font-sans">
      {/* Pane Header, Tab Pemisah & Search */}
      <div className="p-2 border-b border-[var(--term-border)] bg-[var(--term-elevated)] space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                provider === "yahoo" ? "bg-[var(--term-bull)]" : "bg-[var(--term-teal-bright)]"
              }`}
            ></span>
            <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-slate-300">
              Watchlist &amp; Screener
            </span>
          </div>
          <span className="text-[10.5px] text-slate-400 font-mono tnum">
            {filteredAndSortedStocks.length}/{activeRows.length}
          </span>
        </div>

        {/* Pemisah Tegas: Watchlist Saya vs Saham Kurasi dengan layoutId */}
        <div className="grid grid-cols-2 gap-0.5 bg-[var(--term-bg)] p-0.5 rounded-[3px] border border-[var(--term-border)] text-[11px]">
          <button
            type="button"
            onClick={() => setListTabPref("watchlist")}
            className={`relative z-10 px-1.5 py-1 rounded-[2px] font-medium transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === "watchlist"
                ? "text-slate-100 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {activeTab === "watchlist" && (
              <motion.span
                layoutId="watchlist-tab-pill"
                transition={SPRING_SNAP}
                aria-hidden="true"
                className="absolute inset-0 rounded-[2px] bg-[var(--term-hover)] border border-[var(--term-border-strong)] -z-10"
              />
            )}
            <Star
              className={`w-3 h-3 shrink-0 ${
                activeTab === "watchlist"
                  ? "fill-amber-400 text-amber-400"
                  : customWatchlist.length > 0
                  ? "text-amber-400"
                  : "text-slate-500"
              }`}
            />
            <span>Watchlist</span>
            <span className="font-mono text-[10px] opacity-90 tnum">
              ({customWatchlist.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setListTabPref("curated")}
            className={`relative z-10 px-1.5 py-1 rounded-[2px] font-medium transition-colors flex items-center justify-center space-x-1 whitespace-nowrap ${
              activeTab === "curated"
                ? "text-slate-100 font-semibold"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {activeTab === "curated" && (
              <motion.span
                layoutId="watchlist-tab-pill"
                transition={SPRING_SNAP}
                aria-hidden="true"
                className="absolute inset-0 rounded-[2px] bg-[var(--term-hover)] border border-[var(--term-border-strong)] -z-10"
              />
            )}
            <Bookmark className="w-3 h-3 shrink-0" />
            <span>Kurasi IDX</span>
            <span className="font-mono text-[10px] opacity-90 tnum">
              ({CURATED_TICKERS.length})
            </span>
          </button>
        </div>

        {/* Info singkat jika membuka emiten sementara dari Berita */}
        {isViewingTemporaryExternal && (
          <div className="px-2.5 py-1.5 rounded-lg bg-[#172332]/70 border border-[#1E7B85]/40 flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-300 truncate">
              Dibuka: <strong className="font-mono text-[var(--term-teal-bright)]">{selectedTicker}</strong>
            </span>
            {onAddToWatchlist && (
              <button
                type="button"
                disabled={isWatchlistFull}
                onClick={() => {
                  onAddToWatchlist(selectedTicker);
                  setListTabPref("watchlist");
                }}
                className="shrink-0 inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[#1E7B85]/25 hover:bg-[var(--term-teal)] text-[var(--term-teal-bright)] hover:text-white border border-[#1E7B85]/50 font-medium transition disabled:opacity-50"
              >
                <Plus className="w-3 h-3" />
                <span>{isWatchlistFull ? "Penuh" : "Simpan ke Watchlist"}</span>
              </button>
            )}
          </div>
        )}

        {/* Search input & Sector Dropdown */}
        <div className="flex items-center gap-1">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              id="watchlist-search-input"
              name="watchlistSearch"
              type="text"
              aria-label="Cari kode saham atau emiten"
              placeholder={
                provider === "yahoo"
                  ? "Cari kode BEI..."
                  : "Cari saham / sektor..."
              }
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-7 pr-6 py-1 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-[3px] text-[11px] text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#2DD4BF]/60"
            />
            {search.length > 0 && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Bersihkan pencarian"
                title="Bersihkan pencarian"
                className="p-0.5 absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200 transition rounded-[2px]"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          {availableSectors.length > 1 && (
            <select
              id="watchlist-sector-select"
              name="watchlistSector"
              value={effectiveSector}
              onChange={(e) => setSelectedSector(e.target.value)}
              aria-label="Filter sektor saham"
              title="Filter berdasarkan sektor"
              className="max-w-[106px] px-1.5 py-1 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-[3px] text-[11px] text-slate-300 focus:outline-none focus:border-[#2DD4BF]/60 truncate"
            >
              <option value="ALL">Semua Sektor</option>
              {availableSectors.map((sector) => (
                <option key={sector} value={sector}>
                  {sector}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Filter Presets Chips */}
        <div className="flex flex-wrap gap-1 pt-0.5">
          {[
            { id: "ALL", label: "Semua", title: "Tampilkan semua saham" },
            {
              id: "TARGET_BUY",
              label:
                targetOpportunityCount > 0
                  ? `Area Beli (${targetOpportunityCount})`
                  : "Area Beli",
              title: "Saham di Area Beli atau mendekati Target Beli (+5%)",
            },
            { id: "DIVIDEND", label: "Div > 5%", title: "Dividen Yield ≥ 5%" },
            { id: "UNDERVALUED", label: "P/E < 12", title: "Rasio P/E ≤ 12x" },
            { id: "PROFITABLE", label: "ROE > 18%", title: "Return on Equity ≥ 18%" },
            { id: "LOW_DEBT", label: "DER < 1", title: "Debt to Equity Ratio ≤ 1,0x" },
          ].map((preset) => {
            const isTargetChip = preset.id === "TARGET_BUY";
            const isActive = filterPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.title}
                onClick={() => setFilterPreset(preset.id as WatchlistFilterPreset)}
                className={`min-h-[32px] sm:min-h-0 px-2 sm:px-1.5 py-1 sm:py-0.5 rounded-[3px] text-[10.5px] border transition inline-flex items-center gap-1 ${
                  isActive
                    ? isTargetChip
                      ? "bg-[#22C55E]/20 border-[#22C55E]/45 text-[var(--term-bull)] font-semibold"
                      : "bg-[var(--term-hover)] border-[var(--term-border-strong)] text-[var(--term-teal-bright)] font-medium"
                    : isTargetChip && targetOpportunityCount > 0
                    ? "bg-[#22C55E]/10 text-[var(--term-bull)] hover:bg-[#22C55E]/18 border-[#22C55E]/30"
                    : "bg-[var(--term-surface)] text-slate-400 hover:text-slate-200 border-[var(--term-border)]"
                }`}
              >
                {isTargetChip && <Target className="w-2.5 h-2.5 shrink-0" />}
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Table Column Headers */}
      <div className="grid grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)_minmax(0,0.72fr)_minmax(0,0.88fr)] gap-1 px-2.5 py-1 bg-[var(--term-elevated)] border-b border-[var(--term-border)] text-[10px] font-mono uppercase tracking-wider text-slate-500 select-none">
        <button
          onClick={() => handleSort("ticker")}
          className="flex items-center space-x-1 text-left hover:text-slate-200"
        >
          <span>Emiten</span>
          <ArrowUpDown className="w-2.5 h-2.5" />
        </button>
        <button
          onClick={() => handleSort("currentPrice")}
          className="text-right flex items-center justify-end space-x-1 hover:text-slate-200"
        >
          <span>Harga</span>
          <ArrowUpDown className="w-2.5 h-2.5" />
        </button>
        <button
          onClick={() => handleSort("change1D")}
          className="text-right flex items-center justify-end space-x-0.5 hover:text-slate-200"
          title={
            provider === "yahoo"
              ? "Perubahan harga hari ini (Yahoo Finance, tertunda ~10 menit)"
              : "Perubahan harga hari ini (data ilustrasi)"
          }
        >
          <span className="truncate">1H</span>
          <ArrowUpDown className="w-2.5 h-2.5 shrink-0" />
        </button>
        <button
          onClick={() => handleSort("peRatio")}
          className="text-right flex items-center justify-end space-x-1 hover:text-slate-200"
          title={
            provider === "yahoo"
              ? "Rasio P/E (TTM) dan Dividen Yield (Yahoo Finance)"
              : "Rasio P/E dan Dividen Yield (data fundamental ilustrasi)"
          }
        >
          <span className="truncate">P/E</span>
          <ArrowUpDown className="w-2.5 h-2.5 shrink-0" />
        </button>
      </div>

      {/* Table Rows (Dense 2-Line Institutional Rows) */}
      <div
        onMouseLeave={() => setHoveredTicker(null)}
        className="flex-1 overflow-y-auto terminal-scroll divide-y divide-[var(--term-border)]"
      >
        {filteredAndSortedStocks.map((stock) => {
          const isSelected = selectedTicker === stock.ticker;
          const inWatchlist = watchlistSet.has(stock.ticker);
          const { entryMeta, targetEval } = stock;
          const isUp = stock.change1D > 0;
          const isDown = stock.change1D < 0;

          return (
            <WatchlistRowShell
              key={stock.ticker}
              ticker={stock.ticker}
              isSelected={isSelected}
              targetStatus={targetEval.status}
              onSelect={() => onSelectTicker(stock.ticker)}
              onHover={setHoveredTicker}
            >
              <div className="flex items-center space-x-1.5 min-w-0 pr-1">
                {onToggleWatchlist && (
                  <button
                    type="button"
                    onClick={(e) => handleStarClick(e, stock.ticker)}
                    disabled={!inWatchlist && isWatchlistFull}
                    title={
                      inWatchlist
                        ? `Hapus ${stock.ticker} dari Watchlist Saya`
                        : isWatchlistFull
                        ? `Watchlist Saya penuh (maks. ${maxWatchlistSize} saham)`
                        : `Simpan ${stock.ticker} ke Watchlist Saya`
                    }
                    aria-label={
                      inWatchlist
                        ? `Hapus ${stock.ticker} dari Watchlist Saya`
                        : `Simpan ${stock.ticker} ke Watchlist Saya`
                    }
                    className="min-h-[36px] min-w-[36px] sm:min-h-0 sm:min-w-0 inline-flex items-center justify-center p-1.5 sm:p-0.5 -ml-1.5 sm:-ml-0.5 rounded-[2px] hover:bg-[var(--term-hover)] transition disabled:opacity-35 shrink-0"
                  >
                    <Star
                      className={`w-3 h-3 ${
                        inWatchlist
                          ? "fill-amber-400 text-amber-400"
                          : "text-slate-600 hover:text-amber-300"
                      }`}
                    />
                  </button>
                )}

                <div className="flex flex-col justify-center min-w-0">
                  <div className="flex items-center space-x-1 min-w-0 leading-tight">
                    <span
                      className={`font-mono font-bold text-[11.5px] shrink-0 ${
                        isSelected ? "text-white" : "text-slate-200"
                      }`}
                    >
                      {stock.ticker}
                    </span>
                    {!stock.isCurated && (
                      <span className="text-[8.5px] font-sans px-1 py-0 rounded-[2px] bg-[var(--term-hover)] text-[var(--term-teal-bright)] border border-[var(--term-border-strong)] shrink-0">
                        BEI
                      </span>
                    )}
                    {provider === "yahoo" && stock.isCurated && !stock.isLive && (
                      <span
                        className="text-[8.5px] font-sans px-1 py-0 rounded-[2px] bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0"
                        title="Quote Yahoo gagal diambil; menggunakan data acuan ilustrasi sementara"
                      >
                        ilus
                      </span>
                    )}
                    {entryMeta?.note && (
                      <span title={entryMeta.note} className="shrink-0 text-[#2DD4BF]/80">
                        <StickyNote className="w-2.5 h-2.5" />
                      </span>
                    )}
                    <span
                      className="text-[10px] text-slate-500 truncate min-w-0"
                      title={stock.sector}
                    >
                      {stock.sector}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 min-w-0 leading-tight">
                    <span
                      className="text-[10px] text-slate-400 truncate"
                      title={`${stock.name} (${stock.sector})`}
                    >
                      {entryMeta?.targetBuyPrice ? (
                        <span
                          className={`font-mono tnum ${
                            targetEval.status === "hit"
                              ? "text-[#2EB886] font-semibold"
                              : targetEval.status === "near"
                              ? "text-amber-300"
                              : "text-slate-400"
                          }`}
                          title={`Target beli: ${formatRupiah(entryMeta.targetBuyPrice)}`}
                        >
                          {targetEval.status === "hit"
                            ? `Beli ≤${formatNumber(entryMeta.targetBuyPrice)}`
                            : `Target ${formatNumber(entryMeta.targetBuyPrice)}`}
                        </span>
                      ) : (
                        stock.name
                      )}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-right flex flex-col justify-center leading-tight">
                <span className="font-mono font-semibold text-slate-100 text-[11.5px] tnum">
                  {stock.hasQuoteData && stock.currentPrice > 0
                    ? formatNumber(stock.currentPrice)
                    : "-"}
                </span>
                <span className="text-[10px] text-slate-500 font-mono tnum">
                  {stock.hasQuoteData && stock.pbvRatio > 0
                    ? `PBV ${formatMultiple(stock.pbvRatio, 1)}`
                    : !stock.isCurated && provider !== "yahoo"
                    ? "Yahoo"
                    : "PBV -"}
                </span>
              </div>

              <div className="text-right flex items-center justify-end">
                {stock.hasQuoteData ? (
                  <span
                    className={`text-[10.5px] font-mono font-medium tnum px-1 py-0.5 rounded-[2px] ${
                      isUp
                        ? "text-[#2EB886] bg-[#2EB886]/10"
                        : isDown
                        ? "text-[#DC525F] bg-[#DC525F]/10"
                        : "text-slate-400 bg-slate-800/40"
                    }`}
                  >
                    {formatPersen(stock.change1D, 1, true)}
                  </span>
                ) : (
                  <span className="text-[10.5px] font-mono text-slate-500">-</span>
                )}
              </div>

              <div className="text-right flex flex-col justify-center leading-tight">
                <span className="font-mono text-[11px] text-slate-200 tnum">
                  {stock.hasQuoteData && stock.peRatio > 0
                    ? formatMultiple(stock.peRatio, 1)
                    : "-"}
                </span>
                <span className="text-[10px] text-slate-500 font-mono tnum">
                  {filterPreset === "PROFITABLE"
                    ? stock.roe !== undefined
                      ? `ROE ${formatPersen(stock.roe, 1)}`
                      : "ROE -"
                    : filterPreset === "LOW_DEBT"
                    ? stock.der !== undefined
                      ? `DER ${formatMultiple(stock.der, 2)}`
                      : "DER -"
                    : stock.hasQuoteData && stock.dividendYield > 0
                    ? `Div ${formatPersen(stock.dividendYield, 1)}`
                    : "Div -"}
                </span>
              </div>
            </WatchlistRowShell>
          );
        })}

        {/* Empty state Watchlist Saya saat belum ada saham dipilih */}
        {activeTab === "watchlist" && customWatchlist.length === 0 && !trimmedSearch && (
          <div className="p-6 text-center space-y-3">
            <div className="w-9 h-9 mx-auto rounded-full bg-[var(--term-hover)] border border-[var(--term-border-strong)] flex items-center justify-center">
              <Star className="w-4 h-4 text-amber-400" />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-200">
                Watchlist Saya masih kosong
              </p>
              <p className="text-[11px] text-slate-400 leading-relaxed max-w-xs mx-auto">
                Simpan hingga {maxWatchlistSize} saham pilihan Anda secara permanen. Klik ikon bintang di{" "}
                <strong className="text-slate-300">Saham Kurasi</strong> atau cari kode BEI di atas.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setListTabPref("curated")}
                className="px-3 py-1.5 rounded-lg bg-[var(--term-teal)] hover:bg-[#1E7B85]/85 text-white text-xs font-medium transition"
              >
                Pilih dari Saham Kurasi
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsImportOpen(true);
                  setTransferNotice(null);
                }}
                className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[var(--term-hover)] hover:bg-[var(--term-hover)] text-slate-200 border border-[var(--term-border-strong)] text-xs font-medium transition"
              >
                <Upload className="w-3.5 h-3.5 text-[var(--term-teal-bright)]" />
                <span>Impor JSON</span>
              </button>
            </div>
          </div>
        )}

        {/* Pencarian Live Bursa BEI (Yahoo) */}
        {provider === "yahoo" && trimmedSearch.length >= 2 && (
          <div className="bg-[#0C111B]">
            <div className="px-3 py-1.5 text-[10px] font-mono uppercase tracking-wider text-slate-400 border-b border-[var(--term-border)] flex items-center justify-between">
              <span>Pencarian Saham BEI (Yahoo)</span>
              {isRemoteSearching && <Loader2 className="w-3 h-3 animate-spin text-[var(--term-teal-bright)]" />}
            </div>

            {externalSearchResults.map((item) => {
              const alreadySaved = watchlistSet.has(item.ticker);
              return (
                <button
                  key={item.ticker}
                  type="button"
                  onClick={() => handleAddAndOpenFromSearch(item.ticker)}
                  className="w-full px-3 py-2.5 flex items-center justify-between hover:bg-[var(--term-hover)] text-left transition text-xs border-b border-[#171F2C]/60"
                >
                  <div className="min-w-0 pr-2">
                    <div className="flex items-center space-x-1.5">
                      <span className="font-mono font-bold text-[var(--term-teal-bright)]">{item.ticker}</span>
                      {item.sector && (
                        <span className="text-[10px] text-slate-400 truncate">&bull; {item.sector}</span>
                      )}
                    </div>
                    <span className="text-[11px] text-slate-300 truncate block">{item.name}</span>
                  </div>
                  <span className="inline-flex items-center space-x-1 px-2 py-1 rounded bg-[#1E7B85]/20 text-[var(--term-teal-bright)] border border-[#1E7B85]/40 text-[11px] shrink-0">
                    {alreadySaved ? (
                      <span>Buka</span>
                    ) : isWatchlistFull ? (
                      <span>Buka (penuh)</span>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        <span>Watchlist</span>
                      </>
                    )}
                  </span>
                </button>
              );
            })}

            {!isRemoteSearching &&
              externalSearchResults.length === 0 &&
              filteredAndSortedStocks.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-500">
                  Tidak ditemukan emiten BEI yang cocok untuk &ldquo;{trimmedSearch}&rdquo;.
                </div>
              )}
          </div>
        )}

        {filteredAndSortedStocks.length === 0 &&
          !(activeTab === "watchlist" && customWatchlist.length === 0 && !trimmedSearch) &&
          !(provider === "yahoo" && trimmedSearch.length >= 2) && (
            <div className="p-8 text-center text-xs text-slate-500 space-y-2.5">
              <p>
                {filterPreset === "TARGET_BUY"
                  ? "Belum ada emiten di Area Beli atau mendekati Target Beli (+5%)."
                  : "Tidak ada emiten yang sesuai kriteria filter."}
              </p>
              {(filterPreset !== "ALL" || effectiveSector !== "ALL" || trimmedSearch.length > 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterPreset("ALL");
                    setSelectedSector("ALL");
                    setSearch("");
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[var(--term-hover)] hover:bg-[var(--term-hover)] text-slate-200 border border-[var(--term-border-strong)] text-[11px] font-medium transition"
                >
                  Reset Filter
                </button>
              )}
            </div>
          )}
      </div>

      {/* Drawer Impor Watchlist JSON */}
      {activeTab === "watchlist" && isImportOpen && (
        <div className="p-3 border-t border-[var(--term-border)] bg-[#0B1018] space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-200">Impor Backup Watchlist</span>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center space-x-1 px-2 py-1 rounded bg-[var(--term-hover)] hover:bg-[var(--term-hover)] text-[var(--term-teal-bright)] border border-[var(--term-border-strong)] text-[11px] font-medium transition"
            >
              <Upload className="w-3 h-3" />
              <span>Pilih File .json</span>
            </button>
            <input
              ref={fileInputRef}
              id="watchlist-import-file"
              name="watchlistImportFile"
              type="file"
              accept=".json,application/json"
              aria-label="Pilih file JSON backup watchlist"
              onChange={handleImportFileChange}
              className="hidden"
            />
          </div>

          <textarea
            id="watchlist-import-json"
            name="watchlistImportJson"
            aria-label="Isi JSON backup watchlist"
            rows={3}
            value={importText}
            onChange={(e) => {
              setImportText(e.target.value);
              if (transferNotice?.kind === "error") setTransferNotice(null);
            }}
            placeholder='Tempel isi JSON backup (atau ["BBCA","BBRI"])...'
            className="w-full px-2.5 py-1.5 bg-[var(--term-bg)] border border-[var(--term-border)] rounded-lg text-[11px] font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-[#1E7B85]"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-slate-400">Mode impor:</span>
            <div className="inline-flex rounded-lg bg-[var(--term-bg)] p-0.5 border border-[var(--term-border)] text-[11px]">
              <button
                type="button"
                onClick={() => setImportMode("merge")}
                className={`px-2 py-0.5 rounded-md transition ${
                  importMode === "merge"
                    ? "bg-[var(--term-teal)] text-white font-medium"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Gabung
              </button>
              <button
                type="button"
                onClick={() => setImportMode("replace")}
                className={`px-2 py-0.5 rounded-md transition ${
                  importMode === "replace"
                    ? "bg-amber-600 text-white font-medium"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Ganti Semua
              </button>
            </div>
          </div>

          {importPreview && (
            <div
              className={`px-2.5 py-1.5 rounded text-[11px] border ${
                importPreview.ok
                  ? "bg-[#2EB886]/10 border-[#2EB886]/30 text-[#2EB886]"
                  : "bg-red-950/40 border-red-700/40 text-red-300"
              }`}
            >
              {importPreview.ok
                ? `Siap impor: ${importPreview.tickers.length} emiten (${Object.keys(importPreview.notes).length} ada target/catatan)${
                    importPreview.ignoredCount > 0 ? ` • ${importPreview.ignoredCount} duplikat/tidak valid diabaikan` : ""
                  }`
                : importPreview.error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setIsImportOpen(false);
                setTransferNotice(null);
              }}
              className="px-2.5 py-1 rounded-lg bg-[var(--term-surface)] hover:bg-[var(--term-hover)] text-slate-400 hover:text-slate-200 border border-[var(--term-border)] text-[11px] transition"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={!importPreview?.ok}
              onClick={handleApplyImport}
              className="px-3 py-1 rounded-lg bg-[var(--term-teal)] hover:bg-[#1E7B85]/85 disabled:bg-slate-800 disabled:text-slate-500 text-white font-medium text-[11px] transition"
            >
              Terapkan Impor
            </button>
          </div>
        </div>
      )}

      {/* Pane Footer Note */}
      <div className="p-2.5 border-t border-[var(--term-border)] bg-[var(--term-elevated)] text-[11px] text-slate-400 flex flex-col gap-1.5">
        {transferNotice && !isImportOpen && (
          <div
            className={`px-2 py-1 rounded text-[11px] flex items-center justify-between gap-2 ${
              transferNotice.kind === "success"
                ? "bg-[#2EB886]/15 text-[#2EB886] border border-[#2EB886]/30"
                : "bg-red-950/40 text-red-300 border border-red-700/40"
            }`}
          >
            <span className="truncate">{transferNotice.text}</span>
            <button
              type="button"
              onClick={() => setTransferNotice(null)}
              aria-label="Tutup pemberitahuan"
              className="shrink-0 opacity-75 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {activeTab === "watchlist" ? (
            <>
              <span className="font-mono tnum text-slate-400">
                Lokal: {customWatchlist.length}/{maxWatchlistSize} saham
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={customWatchlist.length === 0}
                  onClick={handleExportWatchlist}
                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-[var(--term-hover)] hover:bg-[var(--term-hover)] disabled:opacity-45 disabled:pointer-events-none text-slate-300 hover:text-white border border-[var(--term-border-strong)] text-[11px] transition"
                  title="Ekspor Watchlist & Target Beli ke file JSON"
                >
                  {transferNotice?.kind === "success" && transferNotice.text.startsWith("Terekspor") ? (
                    <Check className="w-3 h-3 text-[#2EB886]" />
                  ) : (
                    <Download className="w-3 h-3 text-[var(--term-teal-bright)]" />
                  )}
                  <span>Ekspor</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsImportOpen((prev) => !prev);
                    setTransferNotice(null);
                  }}
                  className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded border text-[11px] transition ${
                    isImportOpen
                      ? "bg-[#1E7B85]/25 border-[#1E7B85] text-[var(--term-teal-bright)]"
                      : "bg-[var(--term-hover)] hover:bg-[var(--term-hover)] text-slate-300 hover:text-white border-[var(--term-border-strong)]"
                  }`}
                  title="Impor daftar Watchlist & Target Beli dari file JSON"
                >
                  <Upload className="w-3 h-3 text-[var(--term-teal-bright)]" />
                  <span>Impor</span>
                </button>
              </div>
            </>
          ) : provider === "yahoo" ? (
            <>
              <span>Harga, P/E, PBV, Div: Yahoo (~10 mnt)</span>
              <span>Filter ROE &amp; DER: kurasi + Yahoo</span>
            </>
          ) : (
            <>
              <span>Basis data: 9 emiten IDX</span>
              <span>*Data ilustrasi, bukan harga pasar</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/**
 * Pure builder untuk Stage 0 Personal Editorial Desk (Mode Berita saat user sudah login).
 * Menggabungkan konteks sesi BEI WIB, sinyal Watchlist / Area Beli, irisan katalis 3D Global,
 * posisi Paper Portfolio aktif, dan Research Canvas terakhir tanpa request jaringan tambahan.
 */

import { STOCKS_DATA } from "@/data/stocksData";
import type { PhysicalFeedsSnapshot } from "@/lib/corridor-trackers";
import { formatPersen, getJakartaDateKey } from "@/lib/format";
import type {
  GlobalNewsChapterData,
  GlobalNewsChapterId,
  GlobalNewsPinId,
} from "@/lib/global-news";
import type { MarketProvider, MarketQuote } from "@/lib/market-data";
import { getIdxMarketStatus, type MarketStatus } from "@/lib/market-hours";
import { countTodayNewsItems, filterNewsByTicker } from "@/lib/news-brief";
import {
  evaluatePaperPortfolio,
  type PaperPortfolioState,
} from "@/lib/paper-trading";
import type { CanvasWorkspaceState } from "@/lib/research-canvas";
import {
  evaluateTargetBuyStatus,
  sanitizeWatchlistTickers,
  type WatchlistEntryMeta,
} from "@/lib/watchlist";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export type PersonalDeskRadarTone = "buy" | "near" | "catalyst" | "news" | "neutral";

export interface PersonalDeskRadarRow {
  ticker: string;
  price: number;
  changePercent: number;
  hasLivePrice: boolean;
  statusLabel: string;
  statusTone: PersonalDeskRadarTone;
  linkedChapterId: GlobalNewsChapterId | null;
  linkedChapterLabel: string | null;
  isHeldPosition: boolean;
}

export interface PersonalDeskSecondaryAction {
  kind: "canvas" | "terminal";
  label: string;
  title?: string;
  boardId?: string;
}

export interface PersonalDeskPortfolioPill {
  label: string;
  tone: "positive" | "negative" | "neutral";
}

export interface PersonalDeskHeroData {
  userName: string;
  editionEyebrow: string;
  isMarketOpen: boolean;
  greetingLine: string;
  summarySentence: string;
  scope: "watchlist" | "discovery";
  isCloudLoading: boolean;
  hitCount: number;
  nearCount: number;
  matchedChapterCount: number;
  rows: PersonalDeskRadarRow[];
  portfolioPill: PersonalDeskPortfolioPill | null;
  secondaryAction: PersonalDeskSecondaryAction;
}

export interface BuildPersonalDeskParams {
  userName: string;
  now?: Date;
  isCloudLoading?: boolean;
  customWatchlist?: readonly string[];
  watchlistNotes?: Record<string, WatchlistEntryMeta>;
  quotes?: Record<string, MarketQuote>;
  provider?: MarketProvider;
  macroTickers?: readonly MarketTickerItem[];
  chapters?: readonly GlobalNewsChapterData[];
  domesticItems?: readonly LiveMarketNewsItem[];
  corridorSnapshot?: PhysicalFeedsSnapshot | null;
  paperPortfolio?: PaperPortfolioState;
  canvasWorkspace?: CanvasWorkspaceState | null;
  triggeredAlertCount?: number;
  todayWibKey?: string;
}

const CURATED_PRICE_BY_TICKER = new Map(STOCKS_DATA.map((s) => [s.ticker, s]));
const DEFAULT_DISCOVERY_TICKERS = ["BBCA", "ADRO", "BBRI"] as const;

function getWibGreetingPrefix(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  const hour = parseInt(map.hour ?? "12", 10) % 24;
  const minute = parseInt(map.minute ?? "0", 10);

  if (hour >= 4 && hour < 11) return "Selamat Pagi";
  if (hour >= 11 && hour < 15) return "Selamat Siang";
  if ((hour >= 15 && hour < 18) || (hour === 18 && minute < 30)) return "Selamat Sore";
  return "Selamat Malam";
}

function resolveSessionTag(status: MarketStatus): string {
  const s = status.sessionText.toLowerCase();
  if (status.isOpen) {
    return s.includes("sesi i ") ? "SESI I BEI" : "SESI II BEI";
  }
  if (s.includes("pra-pembukaan")) return "PRA-PEMBUKAAN BEI";
  if (s.includes("istirahat")) return "JEDA SIANG BEI";
  if (s.includes("akhir pekan")) return "AKHIR PEKAN";
  if (s.includes("libur bursa")) return "LIBUR BURSA";
  return "PASCA-TUTUP BEI";
}

function formatWibShortDate(date: Date): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    weekday: "long",
    day: "numeric",
    month: "short",
  }).format(date);
}

function mapPinToChapterId(pinId: GlobalNewsPinId): GlobalNewsChapterId {
  return pinId === "CN" || pinId === "JP" ? "ASIA" : pinId;
}

function resolveTickerPrice(
  ticker: string,
  quotes: Record<string, MarketQuote>,
  provider: MarketProvider
): { price: number; changePercent: number; companyName: string } {
  const curated = CURATED_PRICE_BY_TICKER.get(ticker);
  const q = quotes[ticker];
  const hasUsableQuote = Boolean(q && q.price > 0 && (provider === "yahoo" || q.isFallback));
  const price = hasUsableQuote
    ? q!.price
    : provider !== "yahoo"
    ? curated?.currentPrice ?? 0
    : 0;
  const changePercent = hasUsableQuote
    ? q!.changePercent
    : provider !== "yahoo"
    ? curated?.change1D ?? 0
    : 0;

  return {
    price,
    changePercent,
    companyName: curated?.name ?? q?.name ?? ticker,
  };
}

function findBestChapterForTicker(
  ticker: string,
  chapters: readonly GlobalNewsChapterData[],
  corridorSnapshot?: PhysicalFeedsSnapshot | null
): GlobalNewsChapterData | null {
  if (chapters.length === 0) return null;

  let best: GlobalNewsChapterData | null = null;
  let bestScore = -1;

  for (const ch of chapters) {
    const inChapterSensitive = ch.sensitiveBeiTickers.includes(ticker);
    const inChapterItems = ch.items.some((it) => it.impactTickers.includes(ticker));
    if (!inChapterSensitive && !inChapterItems) continue;

    let score = 10;
    if (ch.id !== "ID") score += 25; // Prioritaskan sorotan global di 3D Globe
    if (inChapterItems) score += 12;
    if (ch.dominantSentiment !== "NEUTRAL") score += 8;
    score += Math.min(8, ch.liveCount);

    if (score > bestScore) {
      bestScore = score;
      best = ch;
    }
  }

  if (best) return best;

  if (corridorSnapshot) {
    for (const corridor of corridorSnapshot.corridors) {
      const alertState = corridorSnapshot.activeCorridorAlerts[corridor.id] ?? "normal";
      if (alertState === "normal") continue;
      if (!corridor.affectedTickers.some((t) => t.ticker === ticker)) continue;
      const firstPin = corridor.linkedNewsPinIds[0];
      if (!firstPin) continue;
      const mappedId = mapPinToChapterId(firstPin);
      const matched = chapters.find((ch) => ch.id === mappedId);
      if (matched) return matched;
    }
  }

  return null;
}

function truncateBoardTitle(title: string, maxLen: number = 22): string {
  const clean = title.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function resolveSecondaryAction(params: {
  canvasWorkspace?: CanvasWorkspaceState | null;
  hitCount: number;
  hasWatchlistOrPositions: boolean;
}): PersonalDeskSecondaryAction {
  const boards = params.canvasWorkspace?.boards ?? [];
  if (boards.length > 0) {
    const activeBoard =
      boards.find((b) => b.id === params.canvasWorkspace?.activeBoardId) ?? boards[0];
    const hasMeaningfulWork =
      boards.length > 1 ||
      (activeBoard && (activeBoard.nodes.length > 0 || activeBoard.edges.length > 0));
    if (activeBoard && hasMeaningfulWork) {
      return {
        kind: "canvas",
        boardId: activeBoard.id,
        label: `Lanjut Canvas: ${truncateBoardTitle(activeBoard.title)}`,
        title: `Buka papan riset "${activeBoard.title}" di Mode Canvas`,
      };
    }
  }

  if (params.hitCount > 0) {
    return {
      kind: "terminal",
      label: `Buka Terminal (${params.hitCount} Area Beli)`,
      title: "Lihat saham yang masuk Area Beli di Terminal",
    };
  }

  if (params.hasWatchlistOrPositions) {
    return {
      kind: "terminal",
      label: "Buka Terminal",
      title: "Buka analisis saham & watchlist di Terminal",
    };
  }

  return {
    kind: "terminal",
    label: "Atur Watchlist",
    title: "Tambahkan saham pantauanmu di Terminal",
  };
}

export function buildPersonalDeskHeroData(params: BuildPersonalDeskParams): PersonalDeskHeroData {
  const now = params.now ?? new Date();
  const status = getIdxMarketStatus(now);
  const todayWibKey = params.todayWibKey ?? getJakartaDateKey(now);
  const provider: MarketProvider = params.provider ?? "illustrative";
  const quotes = params.quotes ?? {};
  const watchlistNotes = params.watchlistNotes ?? {};
  const chapters = params.chapters ?? [];
  const domesticItems = params.domesticItems ?? [];
  const cleanName = params.userName.trim() || "Investor";

  const editionEyebrow = `${resolveSessionTag(status)} · ${formatWibShortDate(now)} · ${status.timeWib.replace(":", ".")}`;
  const greetingLine = `${getWibGreetingPrefix(now)}, ${cleanName}.`;

  if (params.isCloudLoading) {
    return {
      userName: cleanName,
      editionEyebrow,
      isMarketOpen: status.isOpen,
      greetingLine,
      summarySentence: "Menyinkronkan watchlist, target beli, dan katalis global untuk akunmu…",
      scope: "watchlist",
      isCloudLoading: true,
      hitCount: 0,
      nearCount: 0,
      matchedChapterCount: 0,
      rows: [],
      portfolioPill: null,
      secondaryAction: {
        kind: "terminal",
        label: "Buka Terminal",
      },
    };
  }

  const cleanWatchlist = sanitizeWatchlistTickers(params.customWatchlist ?? [], 15);
  const heldTickers = Object.keys(params.paperPortfolio?.positions ?? {}).filter(
    (t) => (params.paperPortfolio?.positions[t]?.lots ?? 0) > 0
  );
  const combinedPersonalTickers = sanitizeWatchlistTickers([...cleanWatchlist, ...heldTickers], 18);
  const heldSet = new Set(heldTickers);

  const scope: "watchlist" | "discovery" =
    combinedPersonalTickers.length > 0 ? "watchlist" : "discovery";

  let hitCount = 0;
  let nearCount = 0;
  const matchedChapters = new Set<GlobalNewsChapterId>();

  interface ScoredRow {
    score: number;
    row: PersonalDeskRadarRow;
  }

  const scoredPersonalRows: ScoredRow[] = [];

  for (const ticker of combinedPersonalTickers) {
    const snap = resolveTickerPrice(ticker, quotes, provider);
    const meta = watchlistNotes[ticker];
    const targetEval = evaluateTargetBuyStatus(snap.price, meta?.targetBuyPrice);
    const linkedChapter = findBestChapterForTicker(ticker, chapters, params.corridorSnapshot);
    const matchedNews = filterNewsByTicker([...domesticItems], ticker, snap.companyName);
    const todayNewsCount = countTodayNewsItems(matchedNews, todayWibKey);
    const isHeldPosition = heldSet.has(ticker);

    if (targetEval.status === "hit") hitCount += 1;
    else if (targetEval.status === "near") nearCount += 1;
    if (linkedChapter) matchedChapters.add(linkedChapter.id);

    let score = 100 + Math.abs(snap.changePercent);
    let statusLabel = matchedNews.length > 0 ? `${matchedNews.length} berita` : "Pantauan";
    let statusTone: PersonalDeskRadarTone = "neutral";

    if (targetEval.status === "hit") {
      score = 1000 - targetEval.diffPercent;
      statusLabel = "Area Beli";
      statusTone = "buy";
    } else if (targetEval.status === "near") {
      score = 800 - targetEval.diffPercent;
      statusLabel = "Dekat Target";
      statusTone = "near";
    } else if (linkedChapter) {
      score =
        600 +
        (linkedChapter.id !== "ID" ? 45 : 0) +
        (linkedChapter.dominantSentiment !== "NEUTRAL" ? 20 : 0) +
        Math.min(15, linkedChapter.liveCount);
      statusLabel = `Katalis: ${linkedChapter.shortLabel}`;
      statusTone = "catalyst";
    } else if (todayNewsCount > 0) {
      score = 450 + todayNewsCount * 10;
      statusLabel = `${todayNewsCount} berita hari ini`;
      statusTone = "news";
    } else if (isHeldPosition) {
      score = 320 + Math.abs(snap.changePercent);
      statusLabel = "Posisi Aktif";
      statusTone = "neutral";
    }

    scoredPersonalRows.push({
      score,
      row: {
        ticker,
        price: snap.price,
        changePercent: snap.changePercent,
        hasLivePrice: snap.price > 0,
        statusLabel,
        statusTone,
        linkedChapterId: linkedChapter?.id ?? null,
        linkedChapterLabel: linkedChapter?.shortLabel ?? null,
        isHeldPosition,
      },
    });
  }

  scoredPersonalRows.sort((a, b) => b.score - a.score);

  let rows: PersonalDeskRadarRow[] = scoredPersonalRows.slice(0, 3).map((item) => item.row);

  if (scope === "discovery") {
    const orderedChapters = [...chapters].sort((a, b) => {
      const aGlobal = a.id !== "ID" ? 1 : 0;
      const bGlobal = b.id !== "ID" ? 1 : 0;
      if (aGlobal !== bGlobal) return bGlobal - aGlobal;
      const aBias = a.dominantSentiment !== "NEUTRAL" ? 1 : 0;
      const bBias = b.dominantSentiment !== "NEUTRAL" ? 1 : 0;
      if (aBias !== bBias) return bBias - aBias;
      return b.liveCount - a.liveCount;
    });

    const discoveryTickers: string[] = [];
    for (const ch of orderedChapters) {
      const candidate = ch.sensitiveBeiTickers[0];
      if (candidate && !discoveryTickers.includes(candidate)) {
        discoveryTickers.push(candidate);
      }
      if (discoveryTickers.length >= 3) break;
    }
    for (const fallbackTicker of DEFAULT_DISCOVERY_TICKERS) {
      if (discoveryTickers.length >= 3) break;
      if (!discoveryTickers.includes(fallbackTicker)) {
        discoveryTickers.push(fallbackTicker);
      }
    }

    rows = discoveryTickers.map((ticker) => {
      const snap = resolveTickerPrice(ticker, quotes, provider);
      const linkedChapter = findBestChapterForTicker(ticker, chapters, params.corridorSnapshot);
      return {
        ticker,
        price: snap.price,
        changePercent: snap.changePercent,
        hasLivePrice: snap.price > 0,
        statusLabel: linkedChapter ? `Katalis: ${linkedChapter.shortLabel}` : "Big-Caps BEI",
        statusTone: linkedChapter ? "catalyst" : "neutral",
        linkedChapterId: linkedChapter?.id ?? null,
        linkedChapterLabel: linkedChapter?.shortLabel ?? null,
        isHeldPosition: false,
      };
    });
  }

  // Susun 1 kalimat ringkasan kontekstual bergaya FirstFT
  const summaryParts: string[] = [];
  if (scope === "discovery") {
    summaryParts.push(
      "Watchlist masih kosong — ini 3 emiten BEI paling sensitif terhadap isu global hari ini."
    );
  } else {
    if (hitCount > 0) {
      summaryParts.push(`${hitCount} saham masuk Area Beli`);
    } else if (nearCount > 0) {
      summaryParts.push(`${nearCount} pantauan mendekati Target Beli`);
    }

    const globalChapterLabels = Array.from(matchedChapters)
      .filter((id) => id !== "ID")
      .map((id) => chapters.find((ch) => ch.id === id)?.shortLabel)
      .filter((v): v is string => Boolean(v));

    if (globalChapterLabels.length > 0) {
      const firstLabel = globalChapterLabels[0];
      summaryParts.push(
        `${
          summaryParts.length > 0 ? "dan pantauanmu" : "Pantauanmu"
        } terhubung ke isu ${firstLabel}${
          globalChapterLabels.length > 1 ? ` & ${globalChapterLabels[1]}` : ""
        } global`
      );
    }

    if ((params.triggeredAlertCount ?? 0) > 0) {
      summaryParts.push(`${params.triggeredAlertCount} alert harga terpicu`);
    }
  }

  let summarySentence =
    summaryParts.length > 0
      ? `${summaryParts.join(" · ").replace(" · dan pantauanmu", " & pantauanmu")}.`
      : `${combinedPersonalTickers.length} emiten pantauan aktif dipantau terhadap pergerakan IHSG & bursa global.`;

  if (scope === "watchlist" && hitCount === 0 && nearCount === 0 && summaryParts.length === 0) {
    const ihsg = (params.macroTickers ?? []).find((m) => m.symbol.toUpperCase().includes("IHSG"));
    if (ihsg) {
      summarySentence = `${combinedPersonalTickers.length} emiten pantauan aktif · acuan IHSG di ${ihsg.value} (${formatPersen(
        ihsg.change,
        2,
        true
      )}).`;
    }
  }

  let portfolioPill: PersonalDeskPortfolioPill | null = null;
  if (heldTickers.length > 0 && params.paperPortfolio) {
    const livePriceByTicker: Record<string, number> = {};
    for (const t of heldTickers) {
      const snap = resolveTickerPrice(t, quotes, provider);
      if (snap.price > 0) livePriceByTicker[t] = snap.price;
    }
    const evalPorto = evaluatePaperPortfolio(params.paperPortfolio, livePriceByTicker);
    if (Math.abs(evalPorto.totalReturnPct) >= 0.05) {
      portfolioPill = {
        label: `Porto ${formatPersen(evalPorto.totalReturnPct, 1, true)}`,
        tone: evalPorto.totalReturnPct > 0 ? "positive" : "negative",
      };
    } else {
      portfolioPill = {
        label: `${heldTickers.length} Posisi Aktif`,
        tone: "neutral",
      };
    }
  }

  const secondaryAction = resolveSecondaryAction({
    canvasWorkspace: params.canvasWorkspace,
    hitCount,
    hasWatchlistOrPositions: combinedPersonalTickers.length > 0,
  });

  return {
    userName: cleanName,
    editionEyebrow,
    isMarketOpen: status.isOpen,
    greetingLine,
    summarySentence,
    scope,
    isCloudLoading: false,
    hitCount,
    nearCount,
    matchedChapterCount: matchedChapters.size,
    rows,
    portfolioPill,
    secondaryAction,
  };
}

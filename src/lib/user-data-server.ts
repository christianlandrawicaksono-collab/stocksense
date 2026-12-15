import { randomBytes, randomUUID } from "crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb, isDatabaseConfigured, runDbTransaction } from "@/db";
import {
  canvasSharedSnapshots,
  chartDrawings,
  newsBookmarks,
  paperPendingOrders,
  paperPortfolios,
  paperPositions,
  paperTrades,
  priceAlertRules,
  researchCanvasWorkspaces,
  tradeJournalEntries,
  watchlistItems,
} from "@/db/schema";
import {
  defaultDrawingLabel,
  MAX_DRAWINGS_PER_TICKER,
  MAX_DRAWING_TICKERS,
  type ChartDrawingKind,
  type ChartDrawingsMap,
  type ChartHorizontalLine,
} from "./chart-drawings";
import { MAX_BOOKMARKED_NEWS } from "./news-bookmarks";
import { MAX_PENDING_ORDERS, type PaperPendingOrder, type PendingOrderKind } from "./paper-orders";
import {
  MAX_PRICE_ALERTS,
  sanitizePriceAlertRules,
  type PriceAlertRule,
} from "./price-alerts";
import {
  DEFAULT_PAPER_CASH_RP,
  MAX_PAPER_HISTORY,
  createDefaultPaperPortfolio,
  executePaperBuy,
  executePaperSell,
  type PaperPortfolioState,
  type PaperPosition,
  type PaperTradeOutcome,
  type PaperTradeRecord,
} from "./paper-trading";
import {
  MAX_CANVAS_BOARDS,
  sanitizeCanvasBoard,
  sanitizeCanvasWorkspace,
  type CanvasBoard,
  type CanvasTheme,
  type CanvasWorkspaceState,
} from "./research-canvas";
import {
  MAX_JOURNAL_ENTRIES,
  MAX_JOURNAL_NOTE_LENGTH,
  type TradeJournalMap,
  type TradeStrategyTag,
} from "./trade-journal";
import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "./trading-tools";
import {
  MAX_CUSTOM_WATCHLIST,
  normalizeIdxTicker,
  sanitizeWatchlistNotes,
  type WatchlistEntryMeta,
} from "./watchlist";
import type { LiveMarketNewsItem, LiveNewsCategory, SentimentType } from "@/types/market";
import {
  canvasShareSlugSchema,
  type GuestSyncPayloadInput,
  type PaperTradeActionInput,
} from "./user-schemas";

// ============================================================================
// Watchlist DAL (semua query terkunci ke userId dari server session)
// ============================================================================

export interface UserWatchlistSnapshot {
  tickers: string[];
  notes: Record<string, WatchlistEntryMeta>;
}

export async function getUserWatchlist(userId: string): Promise<UserWatchlistSnapshot> {
  const db = getDb();
  const rows = await db
    .select()
    .from(watchlistItems)
    .where(eq(watchlistItems.userId, userId))
    .orderBy(asc(watchlistItems.sortOrder), asc(watchlistItems.createdAt));

  const tickers: string[] = [];
  const notes: Record<string, WatchlistEntryMeta> = {};

  for (const row of rows) {
    tickers.push(row.ticker);
    if (row.targetBuyPrice !== null || (row.note && row.note.trim().length > 0)) {
      notes[row.ticker] = {
        ...(row.targetBuyPrice !== null ? { targetBuyPrice: row.targetBuyPrice } : {}),
        ...(row.note && row.note.trim().length > 0 ? { note: row.note.trim() } : {}),
      };
    }
  }

  return { tickers, notes };
}

export async function replaceUserWatchlist(
  userId: string,
  tickers: string[],
  rawNotes: Record<string, WatchlistEntryMeta> = {}
): Promise<UserWatchlistSnapshot> {
  const db = getDb();
  const cleanNotes = sanitizeWatchlistNotes(rawNotes);
  const mergedTickers = Array.from(
    new Set([
      ...tickers.map((t) => normalizeIdxTicker(t)).filter((t): t is string => Boolean(t)),
      ...Object.keys(cleanNotes),
    ])
  ).slice(0, MAX_CUSTOM_WATCHLIST);

  const now = new Date();

  if (mergedTickers.length === 0) {
    await db.delete(watchlistItems).where(eq(watchlistItems.userId, userId));
    return { tickers: [], notes: {} };
  }

  const values = mergedTickers.map((ticker, idx) => ({
    id: randomUUID(),
    userId,
    ticker,
    targetBuyPrice: cleanNotes[ticker]?.targetBuyPrice ?? null,
    note: cleanNotes[ticker]?.note ?? null,
    sortOrder: idx,
    createdAt: now,
    updatedAt: now,
  }));

  await db.batch([
    db.delete(watchlistItems).where(eq(watchlistItems.userId, userId)),
    db.insert(watchlistItems).values(values),
  ]);

  const keptNotes: Record<string, WatchlistEntryMeta> = {};
  for (const ticker of mergedTickers) {
    if (cleanNotes[ticker]) keptNotes[ticker] = cleanNotes[ticker];
  }

  return { tickers: mergedTickers, notes: keptNotes };
}

// ============================================================================
// Paper Trading DAL (kalkulasi BEI 0,15%/0,25% dilakukan ulang di server!)
// ============================================================================

function mapPaperPortfolioRows(
  portfolio: typeof paperPortfolios.$inferSelect | undefined,
  positionRows: Array<typeof paperPositions.$inferSelect>,
  tradeRows: Array<typeof paperTrades.$inferSelect>
): PaperPortfolioState {
  if (!portfolio) {
    return createDefaultPaperPortfolio();
  }

  const positions: Record<string, PaperPosition> = {};
  for (const row of positionRows) {
    if (row.lots > 0) {
      positions[row.ticker] = {
        ticker: row.ticker,
        lots: row.lots,
        avgPrice: row.avgPrice,
        updatedAt: row.updatedAt.toISOString(),
      };
    }
  }

  const history: PaperTradeRecord[] = tradeRows.map((row) => ({
    id: row.id,
    side: row.side === "SELL" ? "SELL" : "BUY",
    ticker: row.ticker,
    lots: row.lots,
    price: row.price,
    grossRp: row.grossRp,
    feeRp: row.feeRp,
    ...(row.realizedPnlRp !== null ? { realizedPnlRp: row.realizedPnlRp } : {}),
    timestamp: row.executedAt.toISOString(),
  }));

  return {
    initialCashRp: portfolio.initialCashRp,
    cashRp: portfolio.cashRp,
    realizedPnlRp: portfolio.realizedPnlRp,
    positions,
    history,
  };
}

export async function getUserPaperPortfolio(userId: string): Promise<PaperPortfolioState> {
  const db = getDb();
  const [portfolioRows, positionRows, tradeRows] = await Promise.all([
    db.select().from(paperPortfolios).where(eq(paperPortfolios.userId, userId)).limit(1),
    db.select().from(paperPositions).where(eq(paperPositions.userId, userId)),
    db
      .select()
      .from(paperTrades)
      .where(eq(paperTrades.userId, userId))
      .orderBy(desc(paperTrades.executedAt))
      .limit(MAX_PAPER_HISTORY),
  ]);

  return mapPaperPortfolioRows(portfolioRows[0], positionRows, tradeRows);
}

export interface PaperTradeLockContext {
  loadLockedPortfolioState: (userId: string) => Promise<PaperPortfolioState>;
  persistTradeOutcome: (params: {
    userId: string;
    input: PaperTradeActionInput;
    next: PaperPortfolioState;
    now: Date;
  }) => Promise<void>;
  resetLockedPortfolioState: (userId: string, now: Date) => Promise<void>;
}

export interface PaperTradeExecutionDeps {
  runTransaction?: <T>(fn: (ctx: PaperTradeLockContext) => Promise<T>) => Promise<T>;
}

async function runDefaultPaperTransaction<T>(
  fn: (ctx: PaperTradeLockContext) => Promise<T>
): Promise<T> {
  return runDbTransaction(async (tx) => {
    const ctx: PaperTradeLockContext = {
      loadLockedPortfolioState: async (userId) => {
        const now = new Date();
        await tx
          .insert(paperPortfolios)
          .values({
            userId,
            initialCashRp: DEFAULT_PAPER_CASH_RP,
            cashRp: DEFAULT_PAPER_CASH_RP,
            realizedPnlRp: 0,
            updatedAt: now,
          })
          .onConflictDoNothing();

        const portfolioRows = await tx
          .select()
          .from(paperPortfolios)
          .where(eq(paperPortfolios.userId, userId))
          .for("update")
          .limit(1);

        const positionRows = await tx
          .select()
          .from(paperPositions)
          .where(eq(paperPositions.userId, userId))
          .for("update");

        const tradeRows = await tx
          .select()
          .from(paperTrades)
          .where(eq(paperTrades.userId, userId))
          .orderBy(desc(paperTrades.executedAt))
          .limit(MAX_PAPER_HISTORY);

        return mapPaperPortfolioRows(portfolioRows[0], positionRows, tradeRows);
      },
      persistTradeOutcome: async ({ userId, input, next, now }) => {
        const newestTrade = next.history[0];
        const nextPos = next.positions[input.ticker];

        await tx
          .update(paperPortfolios)
          .set({
            cashRp: next.cashRp,
            realizedPnlRp: next.realizedPnlRp,
            updatedAt: now,
          })
          .where(eq(paperPortfolios.userId, userId));

        if (nextPos) {
          await tx
            .insert(paperPositions)
            .values({
              id: randomUUID(),
              userId,
              ticker: nextPos.ticker,
              lots: nextPos.lots,
              avgPrice: nextPos.avgPrice,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: [paperPositions.userId, paperPositions.ticker],
              set: {
                lots: nextPos.lots,
                avgPrice: nextPos.avgPrice,
                updatedAt: now,
              },
            });
        } else {
          await tx
            .delete(paperPositions)
            .where(and(eq(paperPositions.userId, userId), eq(paperPositions.ticker, input.ticker)));
        }

        await tx.insert(paperTrades).values({
          id: newestTrade?.id || randomUUID(),
          userId,
          side: input.side,
          ticker: input.ticker,
          lots: input.lots,
          price: input.price,
          grossRp: newestTrade?.grossRp ?? 0,
          feeRp: newestTrade?.feeRp ?? 0,
          realizedPnlRp: newestTrade?.realizedPnlRp ?? null,
          executedAt: now,
        });
      },
      resetLockedPortfolioState: async (userId, now) => {
        await tx
          .insert(paperPortfolios)
          .values({
            userId,
            initialCashRp: DEFAULT_PAPER_CASH_RP,
            cashRp: DEFAULT_PAPER_CASH_RP,
            realizedPnlRp: 0,
            updatedAt: now,
          })
          .onConflictDoNothing();

        await tx
          .select({ userId: paperPortfolios.userId })
          .from(paperPortfolios)
          .where(eq(paperPortfolios.userId, userId))
          .for("update");

        await tx
          .update(paperPortfolios)
          .set({
            initialCashRp: DEFAULT_PAPER_CASH_RP,
            cashRp: DEFAULT_PAPER_CASH_RP,
            realizedPnlRp: 0,
            updatedAt: now,
          })
          .where(eq(paperPortfolios.userId, userId));

        await tx.delete(paperPositions).where(eq(paperPositions.userId, userId));
        await tx.delete(paperTrades).where(eq(paperTrades.userId, userId));
        await tx.delete(tradeJournalEntries).where(eq(tradeJournalEntries.userId, userId));
      },
    };
    return fn(ctx);
  });
}

export async function executeUserPaperTrade(
  userId: string,
  input: PaperTradeActionInput,
  deps?: PaperTradeExecutionDeps
): Promise<PaperTradeOutcome> {
  const runTx = deps?.runTransaction ?? runDefaultPaperTransaction;

  return runTx(async (ctx) => {
    const current = await ctx.loadLockedPortfolioState(userId);
    const nowIso = new Date().toISOString();

    const outcome =
      input.side === "BUY"
        ? executePaperBuy(current, {
            ticker: input.ticker,
            lots: input.lots,
            price: input.price,
            timestamp: nowIso,
          })
        : executePaperSell(current, {
            ticker: input.ticker,
            lots: input.lots,
            price: input.price,
            timestamp: nowIso,
          });

    if (!outcome.ok) {
      return outcome;
    }

    await ctx.persistTradeOutcome({
      userId,
      input,
      next: outcome.state,
      now: new Date(nowIso),
    });

    return outcome;
  });
}

export async function resetUserPaperPortfolio(
  userId: string,
  deps?: PaperTradeExecutionDeps
): Promise<PaperPortfolioState> {
  const runTx = deps?.runTransaction ?? runDefaultPaperTransaction;
  const now = new Date();

  await runTx(async (ctx) => {
    await ctx.resetLockedPortfolioState(userId, now);
  });

  return createDefaultPaperPortfolio();
}

// ============================================================================
// News Bookmarks DAL
// ============================================================================

export async function getUserNewsBookmarks(userId: string): Promise<LiveMarketNewsItem[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(newsBookmarks)
    .where(eq(newsBookmarks.userId, userId))
    .orderBy(desc(newsBookmarks.savedAt))
    .limit(MAX_BOOKMARKED_NEWS);

  return rows.map((row) => {
    let tickers: string[] = [];
    try {
      const parsed = JSON.parse(row.tickersJson);
      if (Array.isArray(parsed)) {
        tickers = parsed.filter((t): t is string => typeof t === "string");
      }
    } catch {
      tickers = [];
    }

    return {
      id: row.articleId,
      title: row.title,
      link: row.link,
      publisher: row.publisher,
      sourceDomain: row.sourceDomain ?? undefined,
      imageUrl: row.imageUrl ?? undefined,
      publishedAt: row.publishedAt,
      publishedWib: row.publishedWib,
      summary: row.summary,
      category: row.category as LiveNewsCategory,
      sentiment: row.sentiment as SentimentType,
      tickers,
    };
  });
}

export async function toggleUserNewsBookmark(
  userId: string,
  item: LiveMarketNewsItem
): Promise<LiveMarketNewsItem[]> {
  const db = getDb();
  const existing = await db
    .select({ id: newsBookmarks.id })
    .from(newsBookmarks)
    .where(and(eq(newsBookmarks.userId, userId), eq(newsBookmarks.articleId, item.id)))
    .limit(1);

  if (existing.length > 0) {
    await db
      .delete(newsBookmarks)
      .where(and(eq(newsBookmarks.userId, userId), eq(newsBookmarks.articleId, item.id)));
  } else {
    await db
      .insert(newsBookmarks)
      .values({
        id: randomUUID(),
        userId,
        articleId: item.id,
        title: item.title,
        link: item.link,
        publisher: item.publisher,
        sourceDomain: item.sourceDomain ?? null,
        imageUrl: item.imageUrl ?? null,
        publishedAt: item.publishedAt,
        publishedWib: item.publishedWib,
        summary: item.summary,
        category: item.category,
        sentiment: item.sentiment,
        tickersJson: JSON.stringify(item.tickers),
        savedAt: new Date(),
      })
      .onConflictDoNothing();
  }

  return getUserNewsBookmarks(userId);
}

// ============================================================================
// Paper Pending Orders DAL
// ============================================================================

export async function getUserPaperPendingOrders(userId: string): Promise<PaperPendingOrder[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(paperPendingOrders)
    .where(eq(paperPendingOrders.userId, userId))
    .orderBy(desc(paperPendingOrders.createdAt))
    .limit(MAX_PENDING_ORDERS);

  return rows.map((row) => {
    const kind: PendingOrderKind =
      row.kind === "TAKE_PROFIT" || row.kind === "STOP_LOSS" ? row.kind : "LIMIT_BUY";
    return {
      id: row.id,
      ticker: row.ticker,
      kind,
      side: kind === "LIMIT_BUY" ? "BUY" : "SELL",
      triggerPrice: snapToIdxTick(row.triggerPrice, "nearest"),
      lots: row.lots,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

export async function replaceUserPaperPendingOrders(
  userId: string,
  orders: PaperPendingOrder[]
): Promise<PaperPendingOrder[]> {
  const db = getDb();
  const deduped: PaperPendingOrder[] = [];
  const seenIds = new Set<string>();
  const now = new Date();

  for (const item of orders) {
    if (deduped.length >= MAX_PENDING_ORDERS) break;
    const id = item.id.trim() || randomUUID();
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    const kind: PendingOrderKind =
      item.kind === "TAKE_PROFIT" || item.kind === "STOP_LOSS" ? item.kind : "LIMIT_BUY";
    const parsedDate = item.createdAt ? new Date(item.createdAt) : now;
    const validDate = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;
    deduped.push({
      id,
      ticker: item.ticker,
      kind,
      side: kind === "LIMIT_BUY" ? "BUY" : "SELL",
      triggerPrice: snapToIdxTick(item.triggerPrice, "nearest"),
      lots: Math.max(1, Math.floor(item.lots)),
      createdAt: validDate.toISOString(),
    });
  }

  if (deduped.length === 0) {
    await db.delete(paperPendingOrders).where(eq(paperPendingOrders.userId, userId));
    return [];
  }

  await db.batch([
    db.delete(paperPendingOrders).where(eq(paperPendingOrders.userId, userId)),
    db.insert(paperPendingOrders).values(
      deduped.map((o) => ({
        id: o.id,
        userId,
        ticker: o.ticker,
        kind: o.kind,
        side: o.side,
        triggerPrice: o.triggerPrice,
        lots: o.lots,
        createdAt: new Date(o.createdAt),
      }))
    ),
  ]);

  return deduped;
}

// ============================================================================
// Research Canvas Workspace DAL
// ============================================================================

export interface CanvasWorkspaceRecord {
  workspace: CanvasWorkspaceState;
  updatedAt: string;
}

export class CanvasConflictError extends Error {
  readonly code = "CANVAS_CONFLICT";
  readonly serverWorkspace: CanvasWorkspaceState;
  readonly serverUpdatedAt: string;

  constructor(serverWorkspace: CanvasWorkspaceState, serverUpdatedAt: string) {
    super("Papan Research Canvas telah diperbarui dari tab atau sesi lain.");
    this.name = "CanvasConflictError";
    this.serverWorkspace = serverWorkspace;
    this.serverUpdatedAt = serverUpdatedAt;
  }
}

export interface ResearchCanvasPersistenceDeps {
  loadExisting: (
    userId: string
  ) => Promise<{ workspace: CanvasWorkspaceState; updatedAt: Date } | null>;
  insertWorkspace: (
    userId: string,
    workspace: CanvasWorkspaceState,
    now: Date
  ) => Promise<void>;
  conditionalUpdate: (
    userId: string,
    workspace: CanvasWorkspaceState,
    now: Date,
    expectedUpdatedAt: Date
  ) => Promise<boolean>;
  forceUpsert: (
    userId: string,
    workspace: CanvasWorkspaceState,
    now: Date
  ) => Promise<void>;
}

function buildDefaultCanvasPersistenceDeps(): ResearchCanvasPersistenceDeps {
  return {
    loadExisting: async (userId) => {
      const db = getDb();
      const rows = await db
        .select()
        .from(researchCanvasWorkspaces)
        .where(eq(researchCanvasWorkspaces.userId, userId))
        .limit(1);
      const row = rows[0];
      if (!row) return null;
      const sanitized = sanitizeCanvasWorkspace(row.workspaceJson);
      if (!sanitized) return null;
      return {
        workspace: sanitized,
        updatedAt: row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt),
      };
    },
    insertWorkspace: async (userId, sanitized, now) => {
      const db = getDb();
      await db.insert(researchCanvasWorkspaces).values({
        userId,
        activeBoardId: sanitized.activeBoardId,
        workspaceJson: sanitized,
        updatedAt: now,
      });
    },
    conditionalUpdate: async (userId, sanitized, now, expectedUpdatedAt) => {
      const db = getDb();
      const updated = await db
        .update(researchCanvasWorkspaces)
        .set({
          activeBoardId: sanitized.activeBoardId,
          workspaceJson: sanitized,
          updatedAt: now,
        })
        .where(
          and(
            eq(researchCanvasWorkspaces.userId, userId),
            eq(researchCanvasWorkspaces.updatedAt, expectedUpdatedAt)
          )
        )
        .returning({ userId: researchCanvasWorkspaces.userId });
      return updated.length > 0;
    },
    forceUpsert: async (userId, sanitized, now) => {
      const db = getDb();
      await db
        .insert(researchCanvasWorkspaces)
        .values({
          userId,
          activeBoardId: sanitized.activeBoardId,
          workspaceJson: sanitized,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: researchCanvasWorkspaces.userId,
          set: {
            activeBoardId: sanitized.activeBoardId,
            workspaceJson: sanitized,
            updatedAt: now,
          },
        });
    },
  };
}

export async function getUserResearchCanvasWithMeta(
  userId: string
): Promise<CanvasWorkspaceRecord | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(researchCanvasWorkspaces)
    .where(eq(researchCanvasWorkspaces.userId, userId))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  const sanitized = sanitizeCanvasWorkspace(row.workspaceJson);
  if (!sanitized) return null;
  const updatedDate = row.updatedAt instanceof Date ? row.updatedAt : new Date(row.updatedAt);
  return {
    workspace: sanitized,
    updatedAt: updatedDate.toISOString(),
  };
}

export async function getUserResearchCanvas(
  userId: string
): Promise<CanvasWorkspaceState | null> {
  const record = await getUserResearchCanvasWithMeta(userId);
  return record ? record.workspace : null;
}

export async function upsertUserResearchCanvasWithMeta(
  userId: string,
  workspace: CanvasWorkspaceState,
  options?: {
    expectedUpdatedAt?: string;
    forceOverwrite?: boolean;
  },
  deps?: ResearchCanvasPersistenceDeps
): Promise<CanvasWorkspaceRecord> {
  const sanitized = sanitizeCanvasWorkspace(workspace);
  if (!sanitized) {
    throw new Error("Struktur papan Research Canvas tidak valid.");
  }

  const resolvedDeps = deps ?? buildDefaultCanvasPersistenceDeps();
  const now = new Date();
  const forceOverwrite = Boolean(options?.forceOverwrite);
  const expectedRaw = options?.expectedUpdatedAt?.trim();

  if (!forceOverwrite && expectedRaw) {
    const expectedDate = new Date(expectedRaw);
    if (Number.isNaN(expectedDate.getTime())) {
      throw new Error("Format expectedUpdatedAt tidak valid.");
    }

    const updated = await resolvedDeps.conditionalUpdate(userId, sanitized, now, expectedDate);
    if (updated) {
      return { workspace: sanitized, updatedAt: now.toISOString() };
    }

    const existing = await resolvedDeps.loadExisting(userId);
    if (existing) {
      throw new CanvasConflictError(existing.workspace, existing.updatedAt.toISOString());
    }

    // Jika baris cloud belum ada atau baru dihapus, coba insert; bila race condition kalah -> cek ulang konflik
    try {
      await resolvedDeps.insertWorkspace(userId, sanitized, now);
      return { workspace: sanitized, updatedAt: now.toISOString() };
    } catch {
      const raced = await resolvedDeps.loadExisting(userId);
      if (raced) {
        throw new CanvasConflictError(raced.workspace, raced.updatedAt.toISOString());
      }
      throw new Error("Gagal menyimpan papan Research Canvas ke database cloud.");
    }
  }

  await resolvedDeps.forceUpsert(userId, sanitized, now);
  return { workspace: sanitized, updatedAt: now.toISOString() };
}

export async function upsertUserResearchCanvas(
  userId: string,
  workspace: CanvasWorkspaceState
): Promise<CanvasWorkspaceState> {
  const record = await upsertUserResearchCanvasWithMeta(userId, workspace, {
    forceOverwrite: true,
  });
  return record.workspace;
}

// ============================================================================
// Chart S/R Drawings DAL
// ============================================================================

export async function getUserChartDrawings(userId: string): Promise<ChartDrawingsMap> {
  const db = getDb();
  const rows = await db
    .select()
    .from(chartDrawings)
    .where(eq(chartDrawings.userId, userId))
    .orderBy(asc(chartDrawings.ticker), desc(chartDrawings.price));

  const map: ChartDrawingsMap = {};
  for (const row of rows) {
    const ticker = normalizeIdxTicker(row.ticker);
    if (!ticker) continue;
    const kind: ChartDrawingKind =
      row.kind === "support" || row.kind === "resistance" ? row.kind : "note";
    const line: ChartHorizontalLine = {
      id: row.id,
      price: snapToIdxTick(row.price, "nearest"),
      kind,
      label: row.label?.trim() || defaultDrawingLabel(kind),
      createdAt: row.createdAt.toISOString(),
    };
    if (!map[ticker]) {
      if (Object.keys(map).length >= MAX_DRAWING_TICKERS) continue;
      map[ticker] = [];
    }
    if (map[ticker].length < MAX_DRAWINGS_PER_TICKER) {
      map[ticker].push(line);
    }
  }

  return map;
}

export async function replaceUserChartDrawings(
  userId: string,
  rawDrawings: ChartDrawingsMap
): Promise<ChartDrawingsMap> {
  const db = getDb();
  const now = new Date();
  const cleanMap: ChartDrawingsMap = {};
  const rowsToInsert: Array<{
    id: string;
    userId: string;
    ticker: string;
    price: number;
    kind: ChartDrawingKind;
    label: string;
    createdAt: Date;
  }> = [];

  for (const [rawTicker, lines] of Object.entries(rawDrawings)) {
    if (Object.keys(cleanMap).length >= MAX_DRAWING_TICKERS) break;
    const ticker = normalizeIdxTicker(rawTicker);
    if (!ticker || !Array.isArray(lines)) continue;

    const seenPrices = new Set<number>();
    const cleanLines: ChartHorizontalLine[] = [];

    for (const line of lines) {
      if (cleanLines.length >= MAX_DRAWINGS_PER_TICKER) break;
      if (!Number.isFinite(line.price) || line.price < IDX_REGULAR_MIN_PRICE || line.price > 10_000_000) continue;
      const price = snapToIdxTick(line.price, "nearest");
      if (seenPrices.has(price)) continue;
      seenPrices.add(price);

      const kind: ChartDrawingKind =
        line.kind === "support" || line.kind === "resistance" ? line.kind : "note";
      const label = line.label?.trim().slice(0, 24) || defaultDrawingLabel(kind);
      const parsedDate = line.createdAt ? new Date(line.createdAt) : now;
      const createdAt = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;
      const id = randomUUID();

      cleanLines.push({
        id,
        price,
        kind,
        label,
        createdAt: createdAt.toISOString(),
      });
      rowsToInsert.push({
        id,
        userId,
        ticker,
        price,
        kind,
        label,
        createdAt,
      });
    }

    if (cleanLines.length > 0) {
      cleanLines.sort((a, b) => b.price - a.price);
      cleanMap[ticker] = cleanLines;
    }
  }

  if (rowsToInsert.length === 0) {
    await db.delete(chartDrawings).where(eq(chartDrawings.userId, userId));
    return {};
  }

  await db.batch([
    db.delete(chartDrawings).where(eq(chartDrawings.userId, userId)),
    db.insert(chartDrawings).values(rowsToInsert),
  ]);

  return cleanMap;
}

// ============================================================================
// Trade Journal DAL
// ============================================================================

function normalizeTradeStrategy(raw: string): TradeStrategyTag {
  if (
    raw === "VALUE" ||
    raw === "BREAKOUT" ||
    raw === "DIVIDEND" ||
    raw === "SWING" ||
    raw === "MACRO"
  ) {
    return raw;
  }
  return "VALUE";
}

export async function getUserTradeJournal(userId: string): Promise<TradeJournalMap> {
  const db = getDb();
  const rows = await db
    .select()
    .from(tradeJournalEntries)
    .where(eq(tradeJournalEntries.userId, userId))
    .orderBy(desc(tradeJournalEntries.updatedAt))
    .limit(MAX_JOURNAL_ENTRIES);

  const map: TradeJournalMap = {};
  for (const row of rows) {
    map[row.tradeId] = {
      tradeId: row.tradeId,
      strategy: normalizeTradeStrategy(row.strategy),
      note: row.note ?? "",
      updatedAt: row.updatedAt.toISOString(),
    };
  }
  return map;
}

export async function upsertUserTradeJournalEntry(
  userId: string,
  input: { tradeId: string; strategy: TradeStrategyTag; note?: string; updatedAt?: string }
): Promise<TradeJournalMap> {
  const db = getDb();
  const tradeId = input.tradeId.trim().slice(0, 120);
  if (!tradeId) {
    return getUserTradeJournal(userId);
  }
  const strategy = normalizeTradeStrategy(input.strategy);
  const note = (input.note ?? "").trim().slice(0, MAX_JOURNAL_NOTE_LENGTH);
  const parsedDate = input.updatedAt ? new Date(input.updatedAt) : new Date();
  const updatedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

  await db
    .insert(tradeJournalEntries)
    .values({
      id: randomUUID(),
      userId,
      tradeId,
      strategy,
      note,
      updatedAt,
    })
    .onConflictDoUpdate({
      target: [tradeJournalEntries.userId, tradeJournalEntries.tradeId],
      set: {
        strategy,
        note,
        updatedAt,
      },
    });

  return getUserTradeJournal(userId);
}

export async function deleteUserTradeJournalEntry(
  userId: string,
  tradeId: string
): Promise<TradeJournalMap> {
  const db = getDb();
  const cleanId = tradeId.trim().slice(0, 120);
  if (cleanId) {
    await db
      .delete(tradeJournalEntries)
      .where(
        and(eq(tradeJournalEntries.userId, userId), eq(tradeJournalEntries.tradeId, cleanId))
      );
  }
  return getUserTradeJournal(userId);
}

// ============================================================================
// Price & Volume Alert Rules DAL
// ============================================================================

export async function getUserPriceAlerts(userId: string): Promise<PriceAlertRule[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(priceAlertRules)
    .where(eq(priceAlertRules.userId, userId))
    .orderBy(desc(priceAlertRules.createdAt))
    .limit(MAX_PRICE_ALERTS);

  return sanitizePriceAlertRules(
    rows.map((r) => ({
      id: r.id,
      ticker: r.ticker,
      condition: r.condition,
      threshold: r.threshold,
      note: r.note ?? undefined,
      enabled: r.enabled,
      createdAt: r.createdAt.toISOString(),
    }))
  );
}

export async function replaceUserPriceAlerts(
  userId: string,
  rules: readonly PriceAlertRule[]
): Promise<PriceAlertRule[]> {
  const db = getDb();
  const now = new Date();
  const cleaned = sanitizePriceAlertRules(rules).slice(0, MAX_PRICE_ALERTS);

  if (cleaned.length === 0) {
    await db.delete(priceAlertRules).where(eq(priceAlertRules.userId, userId));
    return [];
  }

  const normalized = cleaned.map((r) => {
    const parsedDate = r.createdAt ? new Date(r.createdAt) : now;
    const createdAt = Number.isNaN(parsedDate.getTime()) ? now : parsedDate;
    return {
      ...r,
      id: r.id || randomUUID(),
      createdAt: createdAt.toISOString(),
    };
  });

  await db.batch([
    db.delete(priceAlertRules).where(eq(priceAlertRules.userId, userId)),
    db.insert(priceAlertRules).values(
      normalized.map((r) => ({
        id: r.id,
        userId,
        ticker: r.ticker,
        condition: r.condition,
        threshold: r.threshold,
        note: r.note ?? null,
        enabled: r.enabled,
        createdAt: new Date(r.createdAt),
      }))
    ),
  ]);

  return normalized;
}

// ============================================================================
// Canvas Shared Snapshots DAL (Read-Only Public Links)
// ============================================================================

export const MAX_CANVAS_SHARED_SNAPSHOTS_PER_USER = 20;

export interface CanvasSharedSnapshotSummary {
  id: string;
  boardId: string;
  title: string;
  theme: CanvasTheme;
  authorLabel: string;
  nodeCount: number;
  edgeCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicCanvasSnapshot {
  id: string;
  title: string;
  theme: CanvasTheme;
  authorLabel: string;
  board: CanvasBoard;
  createdAt: string;
  updatedAt: string;
}

function sanitizeSnapshotAuthorLabel(raw: string | undefined): string {
  const trimmed = (raw ?? "").replace(/[\r\n\t]+/g, " ").trim();
  if (!trimmed || trimmed.includes("@")) return "Analis StocksSense";
  return trimmed.slice(0, 48);
}

export async function listUserCanvasSnapshots(
  userId: string
): Promise<CanvasSharedSnapshotSummary[]> {
  const db = getDb();
  const rows = await db
    .select()
    .from(canvasSharedSnapshots)
    .where(eq(canvasSharedSnapshots.userId, userId))
    .orderBy(desc(canvasSharedSnapshots.createdAt))
    .limit(MAX_CANVAS_SHARED_SNAPSHOTS_PER_USER);

  return rows.map((row) => {
    const board = sanitizeCanvasBoard(row.boardJson);
    return {
      id: row.id,
      boardId: row.boardId,
      title: row.title,
      theme: row.theme === "obsidian" ? "obsidian" : "warm",
      authorLabel: row.authorLabel,
      nodeCount: board?.nodes.length ?? 0,
      edgeCount: board?.edges.length ?? 0,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  });
}

export async function createUserCanvasSnapshot(
  userId: string,
  input: { board: CanvasBoard; authorLabel?: string }
): Promise<CanvasSharedSnapshotSummary> {
  const sanitized = sanitizeCanvasBoard(input.board);
  if (!sanitized) {
    throw new Error("Struktur papan Research Canvas tidak valid.");
  }

  const db = getDb();
  const existing = await db
    .select({ id: canvasSharedSnapshots.id })
    .from(canvasSharedSnapshots)
    .where(eq(canvasSharedSnapshots.userId, userId));

  if (existing.length >= MAX_CANVAS_SHARED_SNAPSHOTS_PER_USER) {
    throw new Error(
      `Maksimum ${MAX_CANVAS_SHARED_SNAPSHOTS_PER_USER} tautan snapshot aktif. Cabut tautan lama terlebih dahulu.`
    );
  }

  const slug = randomBytes(9).toString("base64url");
  const now = new Date();
  const authorLabel = sanitizeSnapshotAuthorLabel(input.authorLabel);
  const title = sanitized.title.slice(0, 120) || "Papan Riset IDX";

  await db.insert(canvasSharedSnapshots).values({
    id: slug,
    userId,
    boardId: sanitized.id.slice(0, 80),
    title,
    theme: sanitized.theme,
    authorLabel,
    boardJson: sanitized,
    createdAt: now,
    updatedAt: now,
  });

  return {
    id: slug,
    boardId: sanitized.id.slice(0, 80),
    title,
    theme: sanitized.theme,
    authorLabel,
    nodeCount: sanitized.nodes.length,
    edgeCount: sanitized.edges.length,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export async function deleteUserCanvasSnapshot(
  userId: string,
  snapshotId: string
): Promise<boolean> {
  const parsed = canvasShareSlugSchema.safeParse(snapshotId);
  if (!parsed.success) return false;
  const db = getDb();
  const deleted = await db
    .delete(canvasSharedSnapshots)
    .where(
      and(eq(canvasSharedSnapshots.id, parsed.data), eq(canvasSharedSnapshots.userId, userId))
    )
    .returning({ id: canvasSharedSnapshots.id });
  return deleted.length > 0;
}

export async function getPublicCanvasSnapshot(
  snapshotId: string
): Promise<PublicCanvasSnapshot | null> {
  const parsed = canvasShareSlugSchema.safeParse(snapshotId);
  if (!parsed.success || !isDatabaseConfigured()) {
    return null;
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(canvasSharedSnapshots)
    .where(eq(canvasSharedSnapshots.id, parsed.data))
    .limit(1);

  const row = rows[0];
  if (!row) return null;

  const board = sanitizeCanvasBoard(row.boardJson);
  if (!board) return null;

  return {
    id: row.id,
    title: row.title,
    theme: row.theme === "obsidian" ? "obsidian" : "warm",
    authorLabel: sanitizeSnapshotAuthorLabel(row.authorLabel),
    board,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// ============================================================================
// One-time Guest -> Cloud Merge (Idempotent)
// ============================================================================

export interface GuestSyncSummary {
  watchlistCount: number;
  bookmarksCount: number;
  paperImported: boolean;
  pendingOrdersCount: number;
  canvasSynced: boolean;
  chartDrawingsCount: number;
  tradeJournalCount: number;
  priceAlertsCount: number;
}

export async function mergeGuestDataIntoUserAccount(
  userId: string,
  payload: GuestSyncPayloadInput
): Promise<GuestSyncSummary> {
  const [
    cloudWatchlist,
    cloudPaper,
    cloudBookmarks,
    cloudPendingOrders,
    cloudCanvas,
    cloudDrawings,
    cloudJournal,
    cloudPriceAlerts,
  ] = await Promise.all([
    getUserWatchlist(userId),
    getUserPaperPortfolio(userId),
    getUserNewsBookmarks(userId),
    getUserPaperPendingOrders(userId),
    getUserResearchCanvas(userId),
    getUserChartDrawings(userId),
    getUserTradeJournal(userId),
    getUserPriceAlerts(userId),
  ]);

  // 1. Merge Watchlist + Notes (preserve existing cloud data, fill missing from guest)
  const mergedTickers = Array.from(
    new Set([...cloudWatchlist.tickers, ...payload.watchlist])
  ).slice(0, MAX_CUSTOM_WATCHLIST);
  const mergedNotes: Record<string, WatchlistEntryMeta> = {
    ...sanitizeWatchlistNotes(payload.watchlistNotes),
    ...cloudWatchlist.notes,
  };
  const finalWatchlist = await replaceUserWatchlist(userId, mergedTickers, mergedNotes);

  // 2. Merge News Bookmarks without duplicates
  const db = getDb();
  const existingArticleIds = new Set(cloudBookmarks.map((b) => b.id));
  const toInsertBookmarks = payload.bookmarks
    .filter((b) => !existingArticleIds.has(b.id))
    .slice(0, Math.max(0, MAX_BOOKMARKED_NEWS - cloudBookmarks.length));

  if (toInsertBookmarks.length > 0) {
    const now = new Date();
    await db
      .insert(newsBookmarks)
      .values(
        toInsertBookmarks.map((item, idx) => ({
          id: randomUUID(),
          userId,
          articleId: item.id,
          title: item.title,
          link: item.link,
          publisher: item.publisher,
          sourceDomain: item.sourceDomain ?? null,
          imageUrl: item.imageUrl ?? null,
          publishedAt: item.publishedAt,
          publishedWib: item.publishedWib,
          summary: item.summary,
          category: item.category,
          sentiment: item.sentiment,
          tickersJson: JSON.stringify(item.tickers),
          savedAt: new Date(now.getTime() - idx * 1000),
        }))
      )
      .onConflictDoNothing();
  }

  // 3. Import Guest Paper Trading ONLY if cloud portfolio is still untouched default
  const isCloudPaperUntouched =
    cloudPaper.history.length === 0 &&
    Object.keys(cloudPaper.positions).length === 0 &&
    cloudPaper.cashRp === DEFAULT_PAPER_CASH_RP &&
    cloudPaper.realizedPnlRp === 0;

  const guestPaper = payload.paperPortfolio;
  const hasGuestPaperActivity = Boolean(
    guestPaper &&
      (guestPaper.history.length > 0 ||
        Object.keys(guestPaper.positions).length > 0 ||
        guestPaper.cashRp !== DEFAULT_PAPER_CASH_RP)
  );

  let paperImported = false;
  const importedTradeIdMap = new Map<string, string>();
  if (isCloudPaperUntouched && hasGuestPaperActivity && guestPaper) {
    const now = new Date();
    const posEntries = Object.values(guestPaper.positions).filter((p) => p.lots > 0);
    const tradeEntries = guestPaper.history.slice(0, MAX_PAPER_HISTORY);

    await db
      .insert(paperPortfolios)
      .values({
        userId,
        initialCashRp: guestPaper.initialCashRp,
        cashRp: guestPaper.cashRp,
        realizedPnlRp: guestPaper.realizedPnlRp,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: paperPortfolios.userId,
        set: {
          initialCashRp: guestPaper.initialCashRp,
          cashRp: guestPaper.cashRp,
          realizedPnlRp: guestPaper.realizedPnlRp,
          updatedAt: now,
        },
      });

    if (posEntries.length > 0) {
      await db
        .insert(paperPositions)
        .values(
          posEntries.map((pos) => ({
            id: randomUUID(),
            userId,
            ticker: pos.ticker,
            lots: pos.lots,
            avgPrice: pos.avgPrice,
            updatedAt: pos.updatedAt ? new Date(pos.updatedAt) : now,
          }))
        )
        .onConflictDoNothing();
    }

    if (tradeEntries.length > 0) {
      const mappedTrades = tradeEntries.map((t) => {
        const nextId = randomUUID();
        importedTradeIdMap.set(t.id, nextId);
        return {
          id: nextId,
          userId,
          side: t.side,
          ticker: t.ticker,
          lots: t.lots,
          price: t.price,
          grossRp: Math.round(t.grossRp),
          feeRp: Math.round(t.feeRp),
          realizedPnlRp:
            typeof t.realizedPnlRp === "number" ? Math.round(t.realizedPnlRp) : null,
          executedAt: t.timestamp ? new Date(t.timestamp) : now,
        };
      });

      await db.insert(paperTrades).values(mappedTrades).onConflictDoNothing();
    }

    paperImported = true;
  }

  // 4. Merge Paper Pending Orders without duplicate IDs
  const existingOrderIds = new Set(cloudPendingOrders.map((o) => o.id));
  const mergedPendingOrders: PaperPendingOrder[] = [
    ...cloudPendingOrders,
    ...payload.pendingOrders
      .filter((o) => !existingOrderIds.has(o.id))
      .map((o) => ({
        id: o.id,
        ticker: o.ticker,
        kind: o.kind,
        side: o.side,
        triggerPrice: o.triggerPrice,
        lots: o.lots,
        createdAt: o.createdAt || new Date().toISOString(),
      })),
  ].slice(0, MAX_PENDING_ORDERS);

  const finalPendingOrders =
    mergedPendingOrders.length !== cloudPendingOrders.length
      ? await replaceUserPaperPendingOrders(userId, mergedPendingOrders)
      : cloudPendingOrders;

  // 5. Merge Guest Research Canvas boards into Cloud workspace (preserve cloud boards, append unique guest boards up to limit)
  let canvasSynced = false;
  if (payload.canvasWorkspace) {
    if (!cloudCanvas) {
      await upsertUserResearchCanvas(userId, payload.canvasWorkspace);
      canvasSynced = true;
    } else {
      const existingIds = new Set(cloudCanvas.boards.map((b) => b.id));
      const extraGuestBoards = payload.canvasWorkspace.boards.filter(
        (b) => !existingIds.has(b.id)
      );
      if (extraGuestBoards.length > 0 && cloudCanvas.boards.length < MAX_CANVAS_BOARDS) {
        const mergedBoards = [...cloudCanvas.boards, ...extraGuestBoards].slice(
          0,
          MAX_CANVAS_BOARDS
        );
        await upsertUserResearchCanvas(userId, {
          version: 1,
          activeBoardId: cloudCanvas.activeBoardId,
          boards: mergedBoards,
        });
        canvasSynced = true;
      }
    }
  }

  // 6. Merge Chart S/R Drawings (preserve cloud lines, append non-duplicate prices per ticker)
  const mergedDrawings: ChartDrawingsMap = {};
  for (const [ticker, lines] of Object.entries(cloudDrawings)) {
    mergedDrawings[ticker] = [...lines];
  }
  let drawingsChanged = false;
  for (const [rawTicker, guestLines] of Object.entries(payload.chartDrawings ?? {})) {
    const ticker = normalizeIdxTicker(rawTicker);
    if (!ticker || !Array.isArray(guestLines) || guestLines.length === 0) continue;
    const currentLines = mergedDrawings[ticker] ?? [];
    if (!mergedDrawings[ticker] && Object.keys(mergedDrawings).length >= MAX_DRAWING_TICKERS) {
      continue;
    }
    const seenPrices = new Set(currentLines.map((l) => l.price));
    const additions: ChartHorizontalLine[] = [];
    for (const line of guestLines) {
      if (currentLines.length + additions.length >= MAX_DRAWINGS_PER_TICKER) break;
      const snapped = snapToIdxTick(line.price, "nearest");
      if (seenPrices.has(snapped)) continue;
      seenPrices.add(snapped);
      additions.push({ ...line, price: snapped });
    }
    if (additions.length > 0) {
      mergedDrawings[ticker] = [...currentLines, ...additions].sort((a, b) => b.price - a.price);
      drawingsChanged = true;
    }
  }
  const finalDrawings = drawingsChanged
    ? await replaceUserChartDrawings(userId, mergedDrawings)
    : cloudDrawings;
  const chartDrawingsCount = Object.values(finalDrawings).reduce((sum, list) => sum + list.length, 0);

  // 7. Merge Trade Journal entries (remap imported paper trade IDs so notes stay attached)
  const existingJournalIds = new Set(Object.keys(cloudJournal));
  const journalInsertRows: Array<{
    id: string;
    userId: string;
    tradeId: string;
    strategy: TradeStrategyTag;
    note: string;
    updatedAt: Date;
  }> = [];
  const nowJournal = new Date();
  for (const entry of Object.values(payload.tradeJournal ?? {})) {
    if (existingJournalIds.size + journalInsertRows.length >= MAX_JOURNAL_ENTRIES) break;
    const targetTradeId = (importedTradeIdMap.get(entry.tradeId) ?? entry.tradeId).trim().slice(0, 120);
    if (!targetTradeId || existingJournalIds.has(targetTradeId)) continue;
    existingJournalIds.add(targetTradeId);
    const parsedUpdated = entry.updatedAt ? new Date(entry.updatedAt) : nowJournal;
    journalInsertRows.push({
      id: randomUUID(),
      userId,
      tradeId: targetTradeId,
      strategy: normalizeTradeStrategy(entry.strategy),
      note: (entry.note ?? "").trim().slice(0, MAX_JOURNAL_NOTE_LENGTH),
      updatedAt: Number.isNaN(parsedUpdated.getTime()) ? nowJournal : parsedUpdated,
    });
  }
  if (journalInsertRows.length > 0) {
    await db.insert(tradeJournalEntries).values(journalInsertRows).onConflictDoNothing();
  }
  const tradeJournalCount = Object.keys(cloudJournal).length + journalInsertRows.length;

  // 8. Merge Custom Price/Volume Alert Rules (dedupe by signature ticker:condition:threshold)
  const existingAlertSignatures = new Set(
    cloudPriceAlerts.map((r) => `${r.ticker}:${r.condition}:${r.threshold}`)
  );
  const existingAlertIds = new Set(cloudPriceAlerts.map((r) => r.id));
  const mergedAlerts: PriceAlertRule[] = [...cloudPriceAlerts];
  for (const guestRule of payload.priceAlerts ?? []) {
    if (mergedAlerts.length >= MAX_PRICE_ALERTS) break;
    const sig = `${guestRule.ticker}:${guestRule.condition}:${guestRule.threshold}`;
    if (existingAlertSignatures.has(sig)) continue;
    existingAlertSignatures.add(sig);
    const id = existingAlertIds.has(guestRule.id) ? randomUUID() : guestRule.id;
    existingAlertIds.add(id);
    mergedAlerts.push({
      ...guestRule,
      id,
      createdAt: guestRule.createdAt || new Date().toISOString(),
    });
  }
  const finalAlerts =
    mergedAlerts.length !== cloudPriceAlerts.length
      ? await replaceUserPriceAlerts(userId, mergedAlerts)
      : cloudPriceAlerts;

  return {
    watchlistCount: finalWatchlist.tickers.length,
    bookmarksCount: cloudBookmarks.length + toInsertBookmarks.length,
    paperImported,
    pendingOrdersCount: finalPendingOrders.length,
    canvasSynced,
    chartDrawingsCount,
    tradeJournalCount,
    priceAlertsCount: finalAlerts.length,
  };
}

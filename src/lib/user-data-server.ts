import { randomUUID } from "crypto";
import { and, asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  newsBookmarks,
  paperPortfolios,
  paperPositions,
  paperTrades,
  watchlistItems,
} from "@/db/schema";
import { MAX_BOOKMARKED_NEWS } from "./news-bookmarks";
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
  MAX_CUSTOM_WATCHLIST,
  normalizeIdxTicker,
  sanitizeWatchlistNotes,
  type WatchlistEntryMeta,
} from "./watchlist";
import type { LiveMarketNewsItem, LiveNewsCategory, SentimentType } from "@/types/market";
import type { GuestSyncPayloadInput, PaperTradeActionInput } from "./user-schemas";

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

  const portfolio = portfolioRows[0];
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

export async function executeUserPaperTrade(
  userId: string,
  input: PaperTradeActionInput
): Promise<PaperTradeOutcome> {
  const current = await getUserPaperPortfolio(userId);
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

  const db = getDb();
  const next = outcome.state;
  const newestTrade = next.history[0];
  const now = new Date(nowIso);
  const nextPos = next.positions[input.ticker];

  const portfolioUpsert = db
    .insert(paperPortfolios)
    .values({
      userId,
      initialCashRp: next.initialCashRp,
      cashRp: next.cashRp,
      realizedPnlRp: next.realizedPnlRp,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: paperPortfolios.userId,
      set: {
        cashRp: next.cashRp,
        realizedPnlRp: next.realizedPnlRp,
        updatedAt: now,
      },
    });

  const positionMutation = nextPos
    ? db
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
        })
    : db
        .delete(paperPositions)
        .where(and(eq(paperPositions.userId, userId), eq(paperPositions.ticker, input.ticker)));

  const tradeInsert = db.insert(paperTrades).values({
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

  await db.batch([portfolioUpsert, positionMutation, tradeInsert]);

  return outcome;
}

export async function resetUserPaperPortfolio(userId: string): Promise<PaperPortfolioState> {
  const db = getDb();
  const now = new Date();

  await db.batch([
    db
      .insert(paperPortfolios)
      .values({
        userId,
        initialCashRp: DEFAULT_PAPER_CASH_RP,
        cashRp: DEFAULT_PAPER_CASH_RP,
        realizedPnlRp: 0,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: paperPortfolios.userId,
        set: {
          initialCashRp: DEFAULT_PAPER_CASH_RP,
          cashRp: DEFAULT_PAPER_CASH_RP,
          realizedPnlRp: 0,
          updatedAt: now,
        },
      }),
    db.delete(paperPositions).where(eq(paperPositions.userId, userId)),
    db.delete(paperTrades).where(eq(paperTrades.userId, userId)),
  ]);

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
// One-time Guest -> Cloud Merge (Idempotent)
// ============================================================================

export interface GuestSyncSummary {
  watchlistCount: number;
  bookmarksCount: number;
  paperImported: boolean;
}

export async function mergeGuestDataIntoUserAccount(
  userId: string,
  payload: GuestSyncPayloadInput
): Promise<GuestSyncSummary> {
  const [cloudWatchlist, cloudPaper, cloudBookmarks] = await Promise.all([
    getUserWatchlist(userId),
    getUserPaperPortfolio(userId),
    getUserNewsBookmarks(userId),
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
      await db
        .insert(paperTrades)
        .values(
          tradeEntries.map((t) => ({
            id: randomUUID(),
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
          }))
        )
        .onConflictDoNothing();
    }

    paperImported = true;
  }

  return {
    watchlistCount: finalWatchlist.tickers.length,
    bookmarksCount: cloudBookmarks.length + toInsertBookmarks.length,
    paperImported,
  };
}

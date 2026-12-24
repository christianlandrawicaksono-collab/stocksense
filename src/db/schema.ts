import {
  bigint,
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { DEFAULT_PAPER_CASH_RP } from "../lib/paper-trading";
import type { CanvasBoard, CanvasWorkspaceState } from "../lib/research-canvas";

// ============================================================================
// Better Auth Core Tables (aligned with better-auth v1.7.x Drizzle adapter)
// ============================================================================

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)]
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at"),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)]
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)]
);

// ============================================================================
// StocksSense User-Owned Domain Tables
// ============================================================================

export const watchlistItems = pgTable(
  "watchlist_items",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticker: varchar("ticker", { length: 4 }).notNull(),
    targetBuyPrice: integer("target_buy_price"),
    note: varchar("note", { length: 120 }),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("watchlist_items_user_ticker_uidx").on(table.userId, table.ticker),
    index("watchlist_items_user_sort_idx").on(table.userId, table.sortOrder),
  ]
);

export const paperPortfolios = pgTable("paper_portfolios", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  initialCashRp: bigint("initial_cash_rp", { mode: "number" })
    .notNull()
    .default(DEFAULT_PAPER_CASH_RP),
  cashRp: bigint("cash_rp", { mode: "number" }).notNull().default(DEFAULT_PAPER_CASH_RP),
  realizedPnlRp: bigint("realized_pnl_rp", { mode: "number" }).notNull().default(0),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const paperPositions = pgTable(
  "paper_positions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticker: varchar("ticker", { length: 4 }).notNull(),
    lots: integer("lots").notNull(),
    avgPrice: doublePrecision("avg_price").notNull(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("paper_positions_user_ticker_uidx").on(table.userId, table.ticker),
    index("paper_positions_user_idx").on(table.userId),
  ]
);

export const paperTrades = pgTable(
  "paper_trades",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    side: varchar("side", { length: 4 }).notNull(), // "BUY" | "SELL"
    ticker: varchar("ticker", { length: 4 }).notNull(),
    lots: integer("lots").notNull(),
    price: doublePrecision("price").notNull(),
    grossRp: bigint("gross_rp", { mode: "number" }).notNull(),
    feeRp: bigint("fee_rp", { mode: "number" }).notNull(),
    realizedPnlRp: bigint("realized_pnl_rp", { mode: "number" }),
    executedAt: timestamp("executed_at").notNull().defaultNow(),
  },
  (table) => [index("paper_trades_user_executed_idx").on(table.userId, table.executedAt)]
);

export const newsBookmarks = pgTable(
  "news_bookmarks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    articleId: varchar("article_id", { length: 160 }).notNull(),
    title: text("title").notNull(),
    link: text("link").notNull(),
    publisher: varchar("publisher", { length: 120 }).notNull(),
    sourceDomain: varchar("source_domain", { length: 160 }),
    imageUrl: text("image_url"),
    publishedAt: varchar("published_at", { length: 64 }).notNull().default(""),
    publishedWib: varchar("published_wib", { length: 64 }).notNull().default(""),
    summary: text("summary").notNull().default(""),
    category: varchar("category", { length: 32 }).notNull().default("CORPORATE"),
    sentiment: varchar("sentiment", { length: 16 }).notNull().default("NEUTRAL"),
    tickersJson: text("tickers_json").notNull().default("[]"),
    savedAt: timestamp("saved_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("news_bookmarks_user_article_uidx").on(table.userId, table.articleId),
    index("news_bookmarks_user_saved_idx").on(table.userId, table.savedAt),
  ]
);

export const paperPendingOrders = pgTable(
  "paper_pending_orders",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticker: varchar("ticker", { length: 4 }).notNull(),
    kind: varchar("kind", { length: 16 }).notNull(), // "LIMIT_BUY" | "TAKE_PROFIT" | "STOP_LOSS"
    side: varchar("side", { length: 4 }).notNull(), // "BUY" | "SELL"
    triggerPrice: integer("trigger_price").notNull(),
    lots: integer("lots").notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("paper_pending_orders_user_created_idx").on(table.userId, table.createdAt)]
);

export const researchCanvasWorkspaces = pgTable("research_canvas_workspaces", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  activeBoardId: varchar("active_board_id", { length: 80 }).notNull(),
  workspaceJson: jsonb("workspace_json").$type<CanvasWorkspaceState>().notNull(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const chartDrawings = pgTable(
  "chart_drawings",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticker: varchar("ticker", { length: 4 }).notNull(),
    price: integer("price").notNull(),
    kind: varchar("kind", { length: 16 }).notNull(), // "support" | "resistance" | "note"
    label: varchar("label", { length: 24 }).notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("chart_drawings_user_ticker_price_uidx").on(
      table.userId,
      table.ticker,
      table.price
    ),
    index("chart_drawings_user_ticker_idx").on(table.userId, table.ticker),
  ]
);

export const tradeJournalEntries = pgTable(
  "trade_journal_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    tradeId: varchar("trade_id", { length: 120 }).notNull(),
    strategy: varchar("strategy", { length: 16 }).notNull(), // "VALUE" | "BREAKOUT" | "DIVIDEND" | "SWING" | "MACRO"
    note: varchar("note", { length: 180 }).notNull().default(""),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("trade_journal_entries_user_trade_uidx").on(table.userId, table.tradeId),
    index("trade_journal_entries_user_updated_idx").on(table.userId, table.updatedAt),
  ]
);

export const canvasSharedSnapshots = pgTable(
  "canvas_shared_snapshots",
  {
    id: varchar("id", { length: 32 }).primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    boardId: varchar("board_id", { length: 80 }).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    theme: varchar("theme", { length: 16 }).notNull().default("warm"),
    authorLabel: varchar("author_label", { length: 64 }).notNull().default("Analis StocksSense"),
    boardJson: jsonb("board_json").$type<CanvasBoard>().notNull(),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    index("canvas_shared_snapshots_user_created_idx").on(table.userId, table.createdAt),
  ]
);

export const priceAlertRules = pgTable(
  "price_alert_rules",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    ticker: varchar("ticker", { length: 4 }).notNull(),
    condition: varchar("condition", { length: 24 }).notNull(),
    threshold: doublePrecision("threshold").notNull(),
    note: varchar("note", { length: 80 }),
    enabled: boolean("enabled").notNull().default(true),
    createdAt: timestamp("created_at").notNull().defaultNow(),
  },
  (table) => [index("price_alert_rules_user_created_idx").on(table.userId, table.createdAt)]
);

// ============================================================================
// Security: Serverless Sliding-Window Rate Limiter Storage
// ============================================================================

export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    key: varchar("key", { length: 160 }).primaryKey(),
    windowStart: timestamp("window_start").notNull().defaultNow(),
    count: integer("count").notNull().default(1),
  },
  (table) => [index("api_rate_limits_window_start_idx").on(table.windowStart)]
);

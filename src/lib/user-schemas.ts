import { z } from "zod";
import {
  defaultDrawingLabel,
  MAX_DRAWINGS_PER_TICKER,
  MAX_DRAWING_TICKERS,
  type ChartDrawingsMap,
  type ChartHorizontalLine,
} from "./chart-drawings";
import { MAX_BOOKMARKED_NEWS } from "./news-bookmarks";
import { MAX_PENDING_ORDERS } from "./paper-orders";
import { MAX_PAPER_HISTORY } from "./paper-trading";
import {
  MAX_ALERT_NOTE_LENGTH,
  MAX_PRICE_ALERTS,
  normalizeAlertThreshold,
  type PriceAlertRule,
} from "./price-alerts";
import {
  sanitizeCanvasBoard,
  sanitizeCanvasWorkspace,
  type CanvasBoard,
  type CanvasWorkspaceState,
} from "./research-canvas";
import { MAX_JOURNAL_ENTRIES, MAX_JOURNAL_NOTE_LENGTH, type TradeJournalMap } from "./trade-journal";
import { IDX_REGULAR_MIN_PRICE, snapToIdxTick } from "./trading-tools";
import { MAX_CUSTOM_WATCHLIST, MAX_WATCHLIST_NOTE_LENGTH, normalizeIdxTicker } from "./watchlist";

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export const idxTickerSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{4}$/, "Kode emiten IDX harus terdiri dari 4 huruf kapital."));

export const watchlistEntryMetaSchema = z.object({
  targetBuyPrice: z.number().int().positive().max(10_000_000).optional(),
  note: z
    .string()
    .trim()
    .max(MAX_WATCHLIST_NOTE_LENGTH)
    .transform((val) => (val.length > 0 ? val : undefined))
    .optional(),
});

export const watchlistPutSchema = z.object({
  tickers: z
    .array(idxTickerSchema)
    .max(MAX_CUSTOM_WATCHLIST, `Maksimum ${MAX_CUSTOM_WATCHLIST} emiten di Watchlist.`)
    .transform((arr) => Array.from(new Set(arr))),
  notes: z.record(z.string(), watchlistEntryMetaSchema).optional().default({}),
});

export const paperTradeActionSchema = z.object({
  side: z.enum(["BUY", "SELL"]),
  ticker: idxTickerSchema,
  lots: z.number().int().min(1, "Minimal 1 lot.").max(1_000_000, "Jumlah lot terlalu besar."),
  price: z.number().finite().positive("Harga pasar tidak valid.").max(10_000_000),
});

export const newsBookmarkItemSchema = z.object({
  id: z.string().trim().min(1).max(160),
  title: z.string().trim().min(1).max(400),
  link: z
    .string()
    .trim()
    .max(1000)
    .refine(isSafeHttpUrl, "URL berita harus menggunakan protokol http:// atau https://."),
  publisher: z.string().trim().min(1).max(120),
  sourceDomain: z.string().trim().max(160).optional(),
  imageUrl: z
    .string()
    .trim()
    .max(1000)
    .refine(isSafeHttpsUrl, "URL gambar harus menggunakan https://.")
    .optional(),
  publishedAt: z.string().trim().max(64).default(""),
  publishedWib: z.string().trim().max(64).default(""),
  summary: z
    .string()
    .trim()
    .transform((s) => s.slice(0, 320))
    .default(""),
  category: z
    .enum([
      "CORPORATE",
      "MONETARY_CURRENCY",
      "GLOBAL_MACRO",
      "DOMESTIC_POLITICS",
      "COMMODITIES",
    ])
    .default("CORPORATE"),
  sentiment: z.enum(["BULLISH", "BEARISH", "NEUTRAL"]).default("NEUTRAL"),
  tickers: z.array(idxTickerSchema).max(6).default([]),
});

export const bookmarkToggleSchema = z.object({
  item: newsBookmarkItemSchema,
});

const guestPaperPositionSchema = z.object({
  ticker: idxTickerSchema,
  lots: z.number().int().min(1).max(1_000_000),
  avgPrice: z.number().finite().positive().max(10_000_000),
  updatedAt: z.string().max(64).optional().default(""),
});

const guestPaperTradeSchema = z.object({
  id: z.string().trim().min(1).max(120),
  side: z.enum(["BUY", "SELL"]),
  ticker: idxTickerSchema,
  lots: z.number().int().min(1).max(1_000_000),
  price: z.number().finite().positive().max(10_000_000),
  grossRp: z.number().finite().nonnegative(),
  feeRp: z.number().finite().nonnegative(),
  realizedPnlRp: z.number().finite().optional(),
  timestamp: z.string().max(64).optional().default(""),
});

export const guestPaperPortfolioSchema = z.object({
  initialCashRp: z.number().finite().positive().max(10_000_000_000),
  cashRp: z.number().finite().nonnegative().max(10_000_000_000),
  realizedPnlRp: z.number().finite().min(-10_000_000_000).max(10_000_000_000),
  positions: z.record(z.string(), guestPaperPositionSchema).default({}),
  history: z.array(guestPaperTradeSchema).max(MAX_PAPER_HISTORY).default([]),
});

export const paperPendingOrderSchema = z.object({
  id: z.string().trim().min(1).max(120),
  ticker: idxTickerSchema,
  kind: z.enum(["LIMIT_BUY", "TAKE_PROFIT", "STOP_LOSS"]),
  side: z.enum(["BUY", "SELL"]).optional(),
  triggerPrice: z
    .number()
    .finite()
    .min(IDX_REGULAR_MIN_PRICE, `Harga pemicu minimal Rp ${IDX_REGULAR_MIN_PRICE}.`)
    .max(10_000_000)
    .transform((val) => snapToIdxTick(val, "nearest")),
  lots: z.number().int().min(1, "Minimal 1 lot.").max(1_000_000),
  createdAt: z.string().max(64).optional().default(""),
}).transform((o) => ({
  ...o,
  side: (o.kind === "LIMIT_BUY" ? "BUY" : "SELL") as "BUY" | "SELL",
}));

export const paperPendingOrdersPutSchema = z.object({
  orders: z
    .array(paperPendingOrderSchema)
    .max(MAX_PENDING_ORDERS, `Maksimum ${MAX_PENDING_ORDERS} order pending aktif.`),
});

export const canvasWorkspaceSchema = z.unknown().transform((raw, ctx): CanvasWorkspaceState => {
  const sanitized = sanitizeCanvasWorkspace(raw);
  if (!sanitized) {
    ctx.addIssue({
      code: "custom",
      message: "Struktur papan Research Canvas tidak valid.",
    });
    return z.NEVER;
  }
  return sanitized;
});

export const canvasWorkspacePutSchema = z.object({
  workspace: canvasWorkspaceSchema,
  expectedUpdatedAt: z
    .string()
    .trim()
    .max(64)
    .refine((val) => !Number.isNaN(Date.parse(val)), "Format expectedUpdatedAt tidak valid.")
    .optional(),
  forceOverwrite: z.boolean().optional().default(false),
});

export const chartHorizontalLineSchema = z.object({
  id: z.string().trim().max(64).optional().default(""),
  price: z
    .number()
    .finite()
    .min(IDX_REGULAR_MIN_PRICE, `Harga garis minimal Rp ${IDX_REGULAR_MIN_PRICE}.`)
    .max(10_000_000)
    .transform((val) => snapToIdxTick(val, "nearest")),
  kind: z.enum(["support", "resistance", "note"]).default("note"),
  label: z.string().trim().max(24).optional().default(""),
  createdAt: z.string().trim().max(64).optional().default(""),
});

export const chartDrawingsMapSchema = z
  .record(
    z.string(),
    z
      .array(chartHorizontalLineSchema)
      .max(MAX_DRAWINGS_PER_TICKER, `Maksimum ${MAX_DRAWINGS_PER_TICKER} garis per saham.`)
  )
  .transform((raw, ctx): ChartDrawingsMap => {
    const clean: ChartDrawingsMap = {};
    const entries = Object.entries(raw);
    if (entries.length > MAX_DRAWING_TICKERS) {
      ctx.addIssue({
        code: "custom",
        message: `Maksimum ${MAX_DRAWING_TICKERS} saham dengan garis S/R tersimpan.`,
      });
      return z.NEVER;
    }

    for (const [rawTicker, lines] of entries) {
      const ticker = normalizeIdxTicker(rawTicker);
      if (!ticker) {
        ctx.addIssue({
          code: "custom",
          message: "Kode emiten IDX pada garis chart tidak valid.",
        });
        return z.NEVER;
      }

      const seenPrices = new Set<number>();
      const deduped: ChartHorizontalLine[] = [];
      for (const line of lines) {
        if (seenPrices.has(line.price)) continue;
        seenPrices.add(line.price);
        deduped.push({
          id: line.id || `sr-${ticker}-${line.price}`,
          price: line.price,
          kind: line.kind,
          label: line.label || defaultDrawingLabel(line.kind),
          createdAt: line.createdAt,
        });
      }

      if (deduped.length > 0) {
        deduped.sort((a, b) => b.price - a.price);
        clean[ticker] = deduped;
      }
    }

    return clean;
  });

export const chartDrawingsPutSchema = z.object({
  drawings: chartDrawingsMapSchema,
});

export const tradeStrategyTagSchema = z.enum(["VALUE", "BREAKOUT", "DIVIDEND", "SWING", "MACRO"]);

export const tradeJournalEntryInputSchema = z.object({
  tradeId: z.string().trim().min(1, "ID transaksi wajib diisi.").max(120),
  strategy: tradeStrategyTagSchema,
  note: z.string().trim().max(MAX_JOURNAL_NOTE_LENGTH).optional().default(""),
  updatedAt: z.string().trim().max(64).optional().default(""),
});

export const tradeJournalPutSchema = z.object({
  entry: tradeJournalEntryInputSchema,
});

export const tradeJournalMapSchema = z
  .record(z.string(), tradeJournalEntryInputSchema)
  .transform((raw, ctx): TradeJournalMap => {
    const entries = Object.entries(raw);
    if (entries.length > MAX_JOURNAL_ENTRIES) {
      ctx.addIssue({
        code: "custom",
        message: `Maksimum ${MAX_JOURNAL_ENTRIES} catatan jurnal tersimpan.`,
      });
      return z.NEVER;
    }
    const clean: TradeJournalMap = {};
    for (const [key, item] of entries) {
      const tradeId = (item.tradeId || key).trim().slice(0, 120);
      if (!tradeId) continue;
      clean[tradeId] = {
        tradeId,
        strategy: item.strategy,
        note: item.note,
        updatedAt: item.updatedAt,
      };
    }
    return clean;
  });

export const canvasBoardSchema = z.unknown().transform((raw, ctx): CanvasBoard => {
  const sanitized = sanitizeCanvasBoard(raw);
  if (!sanitized) {
    ctx.addIssue({
      code: "custom",
      message: "Struktur papan Research Canvas tidak valid.",
    });
    return z.NEVER;
  }
  return sanitized;
});

export const canvasShareCreateSchema = z.object({
  board: canvasBoardSchema,
  authorLabel: z.string().trim().max(64).optional(),
});

export const canvasShareSlugSchema = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_-]{8,32}$/, "Kode snapshot tidak valid.");

export const alertRuleConditionSchema = z.enum([
  "PRICE_ABOVE",
  "PRICE_BELOW",
  "CHANGE_PCT_UP",
  "CHANGE_PCT_DOWN",
  "VOLUME_SPIKE",
]);

export const priceAlertRuleSchema = z
  .object({
    id: z.string().trim().min(1).max(120),
    ticker: idxTickerSchema,
    condition: alertRuleConditionSchema,
    threshold: z.number().finite().positive("Ambang alert harus bernilai positif."),
    note: z
      .string()
      .trim()
      .max(MAX_ALERT_NOTE_LENGTH)
      .transform((v) => (v.length > 0 ? v : undefined))
      .optional(),
    enabled: z.boolean().optional().default(true),
    createdAt: z.string().trim().max(64).optional().default(""),
  })
  .transform((rule, ctx): PriceAlertRule => {
    const normalized = normalizeAlertThreshold(rule.condition, rule.threshold);
    if (normalized === null) {
      ctx.addIssue({
        code: "custom",
        message: "Nilai ambang alert berada di luar rentang valid BEI.",
      });
      return z.NEVER;
    }
    return {
      id: rule.id,
      ticker: rule.ticker,
      condition: rule.condition,
      threshold: normalized,
      ...(rule.note ? { note: rule.note } : {}),
      enabled: rule.enabled,
      createdAt: rule.createdAt,
    };
  });

export const priceAlertsPutSchema = z.object({
  rules: z
    .array(priceAlertRuleSchema)
    .max(MAX_PRICE_ALERTS, `Maksimum ${MAX_PRICE_ALERTS} aturan alert aktif/tersimpan.`),
});

export const guestSyncPayloadSchema = z.object({
  watchlist: z.array(idxTickerSchema).max(MAX_CUSTOM_WATCHLIST).optional().default([]),
  watchlistNotes: z.record(z.string(), watchlistEntryMetaSchema).optional().default({}),
  paperPortfolio: guestPaperPortfolioSchema.optional(),
  pendingOrders: z.array(paperPendingOrderSchema).max(MAX_PENDING_ORDERS).optional().default([]),
  bookmarks: z.array(newsBookmarkItemSchema).max(MAX_BOOKMARKED_NEWS).optional().default([]),
  canvasWorkspace: canvasWorkspaceSchema.optional(),
  chartDrawings: chartDrawingsMapSchema.optional().default({}),
  tradeJournal: tradeJournalMapSchema.optional().default({}),
  priceAlerts: z.array(priceAlertRuleSchema).max(MAX_PRICE_ALERTS).optional().default([]),
});

export const aiAnalyzeRequestSchema = z.object({
  prompt: z
    .string()
    .trim()
    .min(1, "Pertanyaan analisis tidak boleh kosong.")
    .max(2000, "Pertanyaan terlalu panjang (maksimum 2.000 karakter)."),
  messages: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(4000),
      })
    )
    .max(16)
    .optional(),
  customApiKey: z.string().trim().max(200).optional(),
  context: z.unknown().optional(),
});

export type PaperTradeActionInput = z.infer<typeof paperTradeActionSchema>;
export type PaperPendingOrderInput = z.infer<typeof paperPendingOrderSchema>;
export type GuestSyncPayloadInput = z.infer<typeof guestSyncPayloadSchema>;

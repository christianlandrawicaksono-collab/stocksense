import { z } from "zod";
import { MAX_BOOKMARKED_NEWS } from "./news-bookmarks";
import { MAX_PENDING_ORDERS } from "./paper-orders";
import { MAX_PAPER_HISTORY } from "./paper-trading";
import { sanitizeCanvasWorkspace, type CanvasWorkspaceState } from "./research-canvas";
import { snapToIdxTick } from "./trading-tools";
import { MAX_CUSTOM_WATCHLIST, MAX_WATCHLIST_NOTE_LENGTH } from "./watchlist";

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
    .min(50, "Harga pemicu minimal Rp 50.")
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
});

export const guestSyncPayloadSchema = z.object({
  watchlist: z.array(idxTickerSchema).max(MAX_CUSTOM_WATCHLIST).optional().default([]),
  watchlistNotes: z.record(z.string(), watchlistEntryMetaSchema).optional().default({}),
  paperPortfolio: guestPaperPortfolioSchema.optional(),
  pendingOrders: z.array(paperPendingOrderSchema).max(MAX_PENDING_ORDERS).optional().default([]),
  bookmarks: z.array(newsBookmarkItemSchema).max(MAX_BOOKMARKED_NEWS).optional().default([]),
  canvasWorkspace: canvasWorkspaceSchema.optional(),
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

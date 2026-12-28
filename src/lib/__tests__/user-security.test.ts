import { beforeEach, describe, expect, it } from "vitest";
import { createDefaultPaperPortfolio, type PaperPortfolioState } from "../paper-trading";
import { resolveAuthoritativePaperPrice } from "../paper-trading-server";
import {
  buildRateLimitKey,
  checkMemoryRateLimit,
  extractClientIp,
  pruneExpiredRateLimits,
  resetMemoryRateLimitsForTest,
} from "../rate-limit";
import {
  CanvasConflictError,
  executeUserPaperTrade,
  resetUserPaperPortfolio,
  upsertUserResearchCanvasWithMeta,
  type PaperTradeExecutionDeps,
  type ResearchCanvasPersistenceDeps,
} from "../user-data-server";
import { createStarterInvestigationBoard } from "../research-canvas";
import {
  aiAnalyzeRequestSchema,
  bookmarkToggleSchema,
  canvasShareCreateSchema,
  canvasShareSlugSchema,
  canvasWorkspacePutSchema,
  chartDrawingsPutSchema,
  guestSyncPayloadSchema,
  isSafeHttpUrl,
  paperPendingOrdersPutSchema,
  paperTradeActionSchema,
  priceAlertsPutSchema,
  tradeJournalPutSchema,
  watchlistPutSchema,
} from "../user-schemas";

describe("User payload validation & security schemas", () => {
  it("normalizes valid IDX tickers and rejects invalid watchlist tickers", () => {
    const ok = watchlistPutSchema.safeParse({
      tickers: ["bbca", "BMRI", "bbca"],
      notes: {
        BBCA: { targetBuyPrice: 8500, note: "Akumulasi bertahap" },
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.tickers).toEqual(["BBCA", "BMRI"]);
      expect(ok.data.notes.BBCA?.targetBuyPrice).toBe(8500);
    }

    const bad = watchlistPutSchema.safeParse({
      tickers: ["BBCA; DROP TABLE user;"],
    });
    expect(bad.success).toBe(false);
  });

  it("enforces positive integer lots and valid side for paper trading orders", () => {
    const valid = paperTradeActionSchema.safeParse({
      side: "BUY",
      ticker: "tlkm",
      lots: 10,
      price: 2950,
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.ticker).toBe("TLKM");
    }

    expect(
      paperTradeActionSchema.safeParse({
        side: "BUY",
        ticker: "BBCA",
        lots: -5,
        price: 9000,
      }).success
    ).toBe(false);

    expect(
      paperTradeActionSchema.safeParse({
        side: "SHORT",
        ticker: "BBCA",
        lots: 5,
        price: 9000,
      }).success
    ).toBe(false);
  });

  it("blocks dangerous non-HTTP(S) URLs in news bookmarks (XSS protection)", () => {
    expect(isSafeHttpUrl("https://www.cnbcindonesia.com/market/berita")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);

    const xssPayload = bookmarkToggleSchema.safeParse({
      item: {
        id: "rss-xss-1",
        title: "Test XSS",
        link: "javascript:alert(document.cookie)",
        publisher: "Evil",
      },
    });
    expect(xssPayload.success).toBe(false);

    const safePayload = bookmarkToggleSchema.safeParse({
      item: {
        id: "rss-safe-1",
        title: "IHSG Menguat di Sesi Pagi",
        link: "https://market.bisnis.com/read/123",
        publisher: "Bisnis.com",
        tickers: ["bbca", "bmri"],
      },
    });
    expect(safePayload.success).toBe(true);
    if (safePayload.success) {
      expect(safePayload.data.item.tickers).toEqual(["BBCA", "BMRI"]);
    }
  });

  it("validates guest-to-cloud sync payload bounds and rejects over-limit arrays", () => {
    const validSync = guestSyncPayloadSchema.safeParse({
      watchlist: ["BBCA", "BBRI"],
      bookmarks: [],
    });
    expect(validSync.success).toBe(true);

    const tooManyTickers = Array.from({ length: 20 }, (_, i) => `AAA${String.fromCharCode(65 + i)}`);
    expect(guestSyncPayloadSchema.safeParse({ watchlist: tooManyTickers }).success).toBe(false);
  });

  it("validates AI analyze prompt length bounds", () => {
    expect(aiAnalyzeRequestSchema.safeParse({ prompt: "   " }).success).toBe(false);
    expect(aiAnalyzeRequestSchema.safeParse({ prompt: "a".repeat(2001) }).success).toBe(false);
    expect(
      aiAnalyzeRequestSchema.safeParse({ prompt: "Analisis valuasi BBCA saat ini" }).success
    ).toBe(true);
  });

  it("validates paper pending orders with IDX tick snapping and rejects malformed payloads", () => {
    const parsed = paperPendingOrdersPutSchema.safeParse({
      orders: [
        {
          id: "ord-1",
          ticker: "bbca",
          kind: "LIMIT_BUY",
          triggerPrice: 6012,
          lots: 5,
          createdAt: "2026-12-08T01:00:00.000Z",
        },
      ],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.orders[0].ticker).toBe("BBCA");
      expect(parsed.data.orders[0].side).toBe("BUY");
      // >= 5000 tick fraction is Rp 25 -> 6012 snaps to 6000
      expect(parsed.data.orders[0].triggerPrice).toBe(6000);
    }

    const bad = paperPendingOrdersPutSchema.safeParse({
      orders: [
        {
          id: "ord-bad",
          ticker: "BBCA",
          kind: "LIMIT_BUY",
          triggerPrice: 0, // below Rp 1 IDX regular floor
          lots: 5,
        },
      ],
    });
    expect(bad.success).toBe(false);
  });

  it("sanitizes Research Canvas workspace payloads on cloud PUT", () => {
    const ok = canvasWorkspacePutSchema.safeParse({
      workspace: {
        version: 1,
        activeBoardId: "b1",
        boards: [
          {
            id: "b1",
            title: "Riset Cloud",
            theme: "warm",
            viewport: { x: 0, y: 0, zoom: 1 },
            nodes: [
              {
                id: "n1",
                type: "news",
                x: 10,
                y: 20,
                width: 280,
                zIndex: 1,
                articleId: "a1",
                title: "Berita Uji",
                publisher: "CNBC",
                publishedWib: "Hari ini",
                summary: "Ringkas",
                link: "javascript:alert(1)",
                sentiment: "BULLISH",
                tickers: ["BBCA"],
              },
            ],
            edges: [],
            updatedAt: "2026-12-08T01:00:00.000Z",
          },
        ],
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      const node = ok.data.workspace.boards[0].nodes[0];
      expect(node.type === "news" && node.link).toBe("");
    }

    const invalid = canvasWorkspacePutSchema.safeParse({ workspace: { boards: [] } });
    expect(invalid.success).toBe(false);
  });

  it("validates chart drawings PUT payloads with IDX tick snapping and ticker checks", () => {
    const ok = chartDrawingsPutSchema.safeParse({
      drawings: {
        bbca: [
          { price: 6010, kind: "support", label: "Support Utama" },
          { price: 6012, kind: "support", label: "Duplikat snap" },
          { price: 8500, kind: "resistance" },
        ],
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.drawings.BBCA).toHaveLength(2);
      expect(ok.data.drawings.BBCA[0].price).toBe(8500);
      expect(ok.data.drawings.BBCA[1].price).toBe(6000);
    }

    const badTicker = chartDrawingsPutSchema.safeParse({
      drawings: {
        INVALID99: [{ price: 1000, kind: "support" }],
      },
    });
    expect(badTicker.success).toBe(false);
  });

  it("validates trade journal entry payloads and rejects invalid strategy tags", () => {
    const ok = tradeJournalPutSchema.safeParse({
      entry: {
        tradeId: "trade-123",
        strategy: "DIVIDEND",
        note: "  Akumulasi menjelang RUPS  ",
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.entry.note).toBe("Akumulasi menjelang RUPS");
    }

    const bad = tradeJournalPutSchema.safeParse({
      entry: {
        tradeId: "trade-123",
        strategy: "YOLO",
      },
    });
    expect(bad.success).toBe(false);
  });

  it("sanitizes Research Canvas shared snapshot payloads and validates slug format", () => {
    const ok = canvasShareCreateSchema.safeParse({
      board: {
        id: "b-share",
        title: "Snapshot BBCA",
        theme: "obsidian",
        viewport: { x: 0, y: 0, zoom: 1 },
        nodes: [
          {
            id: "n1",
            type: "news",
            x: 10,
            y: 20,
            width: 280,
            zIndex: 1,
            articleId: "a1",
            title: "Berita Uji",
            publisher: "Bisnis",
            publishedWib: "Hari ini",
            summary: "Ringkas",
            link: "javascript:alert(1)",
            sentiment: "NEUTRAL",
            tickers: ["BBCA"],
          },
        ],
        edges: [],
      },
    });
    expect(ok.success).toBe(true);
    if (ok.success) {
      const node = ok.data.board.nodes[0];
      expect(node.type === "news" && node.link).toBe("");
    }

    expect(canvasShareSlugSchema.safeParse("AbCdEf123456").success).toBe(true);
    expect(canvasShareSlugSchema.safeParse("../etc/passwd").success).toBe(false);
    expect(canvasShareSlugSchema.safeParse("short").success).toBe(false);
  });
});

describe("Rate limiter hashing & sliding window", () => {
  beforeEach(() => {
    resetMemoryRateLimitsForTest();
  });

  it("hashes client IP so raw IP never appears in storage key", () => {
    const rawIp = "203.0.113.42";
    const key = buildRateLimitKey("ai-analyze", `ip:${rawIp}`);
    expect(key.startsWith("ai-analyze:")).toBe(true);
    expect(key.includes(rawIp)).toBe(false);
  });

  it("extracts first client IP from x-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": "198.51.100.7, 10.0.0.1",
    });
    expect(extractClientIp(headers)).toBe("198.51.100.7");
  });

  it("enforces limit within window and resets after window expires", () => {
    const key = buildRateLimitKey("ai-analyze", "user:u1");
    const t0 = 1_700_000_000_000;

    const r1 = checkMemoryRateLimit(key, 2, 60, t0);
    const r2 = checkMemoryRateLimit(key, 2, 60, t0 + 1000);
    const r3 = checkMemoryRateLimit(key, 2, 60, t0 + 2000);
    expect(r1.allowed).toBe(true);
    expect(r1.remaining).toBe(1);
    expect(r2.allowed).toBe(true);
    expect(r2.remaining).toBe(0);
    expect(r3.allowed).toBe(false);
    expect(r3.retryAfterSeconds).toBeGreaterThan(0);

    // Setelah window 60 detik berlalu, counter harus reset
    const r4 = checkMemoryRateLimit(key, 2, 60, t0 + 61_000);
    expect(r4.allowed).toBe(true);
    expect(r4.remaining).toBe(1);
  });

  it("falls back to x-real-ip and anonymous-local in extractClientIp", () => {
    expect(extractClientIp(new Headers({ "x-real-ip": "203.0.113.9" }))).toBe("203.0.113.9");
    expect(extractClientIp(new Headers())).toBe("anonymous-local");
  });

  it("prunes expired memory rate-limit buckets once size exceeds 500 while preserving active ones", () => {
    resetMemoryRateLimitsForTest();
    const t0 = 1_700_000_000_000;
    const expiredKey = buildRateLimitKey("prune-test", "expired-0");
    checkMemoryRateLimit(expiredKey, 1, 60, t0);

    for (let i = 1; i <= 500; i += 1) {
      checkMemoryRateLimit(buildRateLimitKey("prune-test", `u-${i}`), 1, 60, t0 + 5_000);
    }

    const activeKey = buildRateLimitKey("prune-test", "active-keep");
    checkMemoryRateLimit(activeKey, 1, 60, t0 + 30_000);

    // Triggers prune (> 500 entries) at t0 + 61s: expiredKey should reset while activeKey stays blocked
    checkMemoryRateLimit(buildRateLimitKey("prune-test", "trigger"), 1, 60, t0 + 61_000);

    expect(checkMemoryRateLimit(expiredKey, 1, 60, t0 + 61_000).allowed).toBe(true);
    expect(checkMemoryRateLimit(activeKey, 1, 60, t0 + 61_000).allowed).toBe(false);
    resetMemoryRateLimitsForTest();
  });

  it("returns 0 from pruneExpiredRateLimits safely when DATABASE_URL is unset", async () => {
    const prevDbUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;
    try {
      expect(await pruneExpiredRateLimits(3600)).toBe(0);
    } finally {
      if (prevDbUrl !== undefined) {
        process.env.DATABASE_URL = prevDbUrl;
      }
    }
  });
});

describe("Paper Trading server-side authoritative price verification (anti-cheat)", () => {
  it("uses live server Yahoo quote when provider=yahoo is healthy", async () => {
    const result = await resolveAuthoritativePaperPrice("BBCA", "yahoo", {
      fetchLivePrice: async () => 9425,
      fetchReferencePrice: () => 8900,
    });
    expect(result).toEqual({
      ok: true,
      price: 9425,
      source: "yahoo-live",
    });
  });

  it("falls back to curated server reference price in illustrative mode or when Yahoo fails", async () => {
    const illus = await resolveAuthoritativePaperPrice("BBCA", "illustrative", {
      fetchLivePrice: async () => 99999,
      fetchReferencePrice: () => 8900,
    });
    expect(illus).toEqual({
      ok: true,
      price: 8900,
      source: "illustrative-reference",
    });

    const yahooDown = await resolveAuthoritativePaperPrice("BBCA", "yahoo", {
      fetchLivePrice: async () => null,
      fetchReferencePrice: () => 8900,
    });
    expect(yahooDown).toEqual({
      ok: true,
      price: 8900,
      source: "illustrative-reference",
    });
  });

  it("rejects execution when neither live quote nor reference price exists on server", async () => {
    const missing = await resolveAuthoritativePaperPrice("ZZZZ", "yahoo", {
      fetchLivePrice: async () => null,
      fetchReferencePrice: () => null,
    });
    expect(missing.ok).toBe(false);
  });
});

describe("Custom Price & Volume Alert rules schema validation", () => {
  it("normalizes ticker, snaps price thresholds to BEI ticks, and rejects invalid thresholds", () => {
    const valid = priceAlertsPutSchema.safeParse({
      rules: [
        {
          id: "al-1",
          ticker: "bbca",
          condition: "PRICE_ABOVE",
          threshold: 10312,
          note: "Breakout level",
          enabled: true,
        },
        {
          id: "al-2",
          ticker: "antm",
          condition: "VOLUME_SPIKE",
          threshold: 2.5,
        },
      ],
    });

    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.rules[0].ticker).toBe("BBCA");
      expect(valid.data.rules[0].threshold).toBe(10300);
      expect(valid.data.rules[1].ticker).toBe("ANTM");
      expect(valid.data.rules[1].enabled).toBe(true);
    }

    expect(
      priceAlertsPutSchema.safeParse({
        rules: [
          {
            id: "bad-1",
            ticker: "BBCA",
            condition: "PRICE_BELOW",
            threshold: 0, // below Rp 1 IDX regular floor
          },
        ],
      }).success
    ).toBe(false);

    expect(
      priceAlertsPutSchema.safeParse({
        rules: [
          {
            id: "bad-2",
            ticker: "BAD1",
            condition: "CHANGE_PCT_UP",
            threshold: 5,
          },
        ],
      }).success
    ).toBe(false);
  });
});

describe("Atomic Paper Trading transaction lock (anti-double-spend)", () => {
  it("serializes concurrent BUY orders via transactional lock and prevents double spending", async () => {
    let dbState: PaperPortfolioState = createDefaultPaperPortfolio();
    let tailLock: Promise<void> = Promise.resolve();

    const deps: PaperTradeExecutionDeps = {
      runTransaction: async (fn) => {
        const prev = tailLock;
        let release!: () => void;
        tailLock = new Promise<void>((resolve) => {
          release = resolve;
        });
        await prev;
        try {
          return await fn({
            loadLockedPortfolioState: async () => {
              await new Promise((r) => setTimeout(r, 15));
              return structuredClone(dbState);
            },
            persistTradeOutcome: async ({ next }) => {
              dbState = structuredClone(next);
            },
            resetLockedPortfolioState: async () => {
              dbState = createDefaultPaperPortfolio();
            },
          });
        } finally {
          release();
        }
      },
    };

    // 70 lot @ Rp 9.000 = Rp 63.000.000 + fee -> hanya 1 order yang muat di kas Rp 100.000.000
    const [res1, res2] = await Promise.all([
      executeUserPaperTrade(
        "user-concurrent",
        { side: "BUY", ticker: "BBCA", lots: 70, price: 9000 },
        deps
      ),
      executeUserPaperTrade(
        "user-concurrent",
        { side: "BUY", ticker: "BBCA", lots: 70, price: 9000 },
        deps
      ),
    ]);

    const outcomes = [res1, res2];
    expect(outcomes.filter((r) => r.ok)).toHaveLength(1);
    expect(outcomes.filter((r) => !r.ok)).toHaveLength(1);
    expect(dbState.cashRp).toBeGreaterThan(0);
    expect(dbState.positions.BBCA?.lots).toBe(70);
    expect(dbState.history).toHaveLength(1);

    // Transactional reset clears positions & history cleanly
    const resetState = await resetUserPaperPortfolio("user-concurrent", deps);
    expect(resetState.cashRp).toBe(100_000_000);
    expect(Object.keys(dbState.positions)).toHaveLength(0);
    expect(dbState.history).toHaveLength(0);
  });

  it("enforces optimistic updatedAt conflict guard on upsertUserResearchCanvasWithMeta", async () => {
    const starter = createStarterInvestigationBoard();
    const initialWs = { version: 1 as const, activeBoardId: starter.id, boards: [starter] };
    let storedUpdatedAt = new Date("2026-12-01T10:00:00.000Z");
    let storedWs = structuredClone(initialWs);

    const deps: ResearchCanvasPersistenceDeps = {
      loadExisting: async () => ({
        workspace: structuredClone(storedWs),
        updatedAt: storedUpdatedAt,
      }),
      insertWorkspace: async (_userId, ws, now) => {
        storedWs = structuredClone(ws);
        storedUpdatedAt = now;
      },
      conditionalUpdate: async (_userId, ws, now, expected) => {
        if (expected.getTime() !== storedUpdatedAt.getTime()) return false;
        storedWs = structuredClone(ws);
        storedUpdatedAt = now;
        return true;
      },
      forceUpsert: async (_userId, ws, now) => {
        storedWs = structuredClone(ws);
        storedUpdatedAt = now;
      },
    };

    // Tab B saves with current timestamp -> succeeds
    const tabBRes = await upsertUserResearchCanvasWithMeta(
      "user-1",
      {
        ...initialWs,
        boards: [{ ...starter, title: "Versi Tab B" }],
      },
      { expectedUpdatedAt: "2026-12-01T10:00:00.000Z" },
      deps
    );
    expect(tabBRes.workspace.boards[0].title).toBe("Versi Tab B");

    // Stale Tab A tries saving with old expectedUpdatedAt -> throws CanvasConflictError (409)
    await expect(
      upsertUserResearchCanvasWithMeta(
        "user-1",
        {
          ...initialWs,
          boards: [{ ...starter, title: "Versi Tab A Stale" }],
        },
        { expectedUpdatedAt: "2026-12-01T10:00:00.000Z" },
        deps
      )
    ).rejects.toBeInstanceOf(CanvasConflictError);

    // Explicit forceOverwrite succeeds cleanly
    const forced = await upsertUserResearchCanvasWithMeta(
      "user-1",
      {
        ...initialWs,
        boards: [{ ...starter, title: "Versi Paksa Lokal" }],
      },
      { forceOverwrite: true },
      deps
    );
    expect(forced.workspace.boards[0].title).toBe("Versi Paksa Lokal");
  });
});

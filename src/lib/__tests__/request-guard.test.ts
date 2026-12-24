import { describe, expect, it } from "vitest";
import { readJsonWithSizeLimit } from "../request-guard";
import { writeRssCacheEntry, type RssTextCacheEntry } from "../yahoo-cache";

describe("readJsonWithSizeLimit", () => {
  it("parses valid JSON payload within size limit", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker: "BBCA", lots: 5 }),
    });

    const result = await readJsonWithSizeLimit(req, 1024);
    expect(result).toEqual({
      ok: true,
      data: { ticker: "BBCA", lots: 5 },
    });
  });

  it("fast-rejects with 413 when Content-Length exceeds maxBytes", async () => {
    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Content-Length": "4096",
      },
      body: JSON.stringify({ ok: true }),
    });

    const result = await readJsonWithSizeLimit(req, 128);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(413);
    }
  });

  it("rejects chunked streaming body with 413 when total bytes exceed limit without Content-Length", async () => {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(encoder.encode('{"data":"' + "a".repeat(80)));
        controller.enqueue(encoder.encode("b".repeat(80) + '"}'));
        controller.close();
      },
    });

    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: stream,
      duplex: "half",
    } as RequestInit & { duplex: "half" });

    const result = await readJsonWithSizeLimit(req, 120);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(413);
    }
  });

  it("counts UTF-8 multibyte bytes accurately instead of string length", async () => {
    // Each euro sign is 3 bytes in UTF-8; 20 chars = 60 bytes -> JSON > 64 bytes
    const payload = JSON.stringify({ note: "€".repeat(22) });
    expect(payload.length).toBeLessThan(64);
    expect(new TextEncoder().encode(payload).byteLength).toBeGreaterThan(64);

    const req = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
    });

    const result = await readJsonWithSizeLimit(req, 64);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.status).toBe(413);
    }
  });

  it("returns 400 on malformed JSON and handles empty body via allowEmptyObject option", async () => {
    const badJson = new Request("http://localhost/api/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not-json",
    });
    const badResult = await readJsonWithSizeLimit(badJson, 1024);
    expect(badResult.ok).toBe(false);
    if (!badResult.ok) {
      expect(badResult.status).toBe(400);
    }

    const emptyStrict = new Request("http://localhost/api/test", { method: "POST" });
    const strictResult = await readJsonWithSizeLimit(emptyStrict, 1024);
    expect(strictResult.ok).toBe(false);
    if (!strictResult.ok) {
      expect(strictResult.status).toBe(400);
    }

    const emptyAllowed = new Request("http://localhost/api/test", { method: "POST" });
    const allowedResult = await readJsonWithSizeLimit(emptyAllowed, 1024, {
      allowEmptyObject: true,
    });
    expect(allowedResult).toEqual({ ok: true, data: {} });
  });
});

describe("writeRssCacheEntry TTL sweep & LRU eviction", () => {
  it("sweeps expired entries first and evicts the oldest entry when full", () => {
    const cache = new Map<string, RssTextCacheEntry>();
    const t0 = 1_000_000;

    writeRssCacheEntry(cache, "https://a.test/rss", "a", 1_000, 3, t0);
    writeRssCacheEntry(cache, "https://b.test/rss", "b", 10_000, 3, t0);
    writeRssCacheEntry(cache, "https://c.test/rss", "c", 10_000, 3, t0);
    expect(cache.size).toBe(3);

    // At t0 + 2000, "a" is expired and must be swept before adding "d"
    writeRssCacheEntry(cache, "https://d.test/rss", "d", 10_000, 3, t0 + 2_000);
    expect(cache.has("https://a.test/rss")).toBe(false);
    expect(cache.has("https://b.test/rss")).toBe(true);
    expect(cache.has("https://c.test/rss")).toBe(true);
    expect(cache.has("https://d.test/rss")).toBe(true);

    // Refresh "b" as most recently used, then insert "e" -> "c" should be evicted
    const bEntry = cache.get("https://b.test/rss")!;
    cache.delete("https://b.test/rss");
    cache.set("https://b.test/rss", bEntry);

    writeRssCacheEntry(cache, "https://e.test/rss", "e", 10_000, 3, t0 + 2_500);
    expect(cache.size).toBe(3);
    expect(cache.has("https://c.test/rss")).toBe(false);
    expect(cache.has("https://b.test/rss")).toBe(true);
    expect(cache.has("https://d.test/rss")).toBe(true);
    expect(cache.has("https://e.test/rss")).toBe(true);
  });
});

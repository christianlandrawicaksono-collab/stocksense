import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateWithGeminiFallback,
  type GeminiContentTurn,
} from "../gemini-client";

const SAMPLE_CONTENTS: GeminiContentTurn[] = [
  { role: "user", parts: [{ text: "Ringkas valuasi BBCA" }] },
];

describe("generateWithGeminiFallback", () => {
  const originalGeminiModel = process.env.GEMINI_MODEL;

  beforeEach(() => {
    delete process.env.GEMINI_MODEL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    if (originalGeminiModel === undefined) {
      delete process.env.GEMINI_MODEL;
    } else {
      process.env.GEMINI_MODEL = originalGeminiModel;
    }
  });

  it("returns generated text from the primary model on HTTP 200", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "  Valuasi solid.  " }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    );

    const result = await generateWithGeminiFallback(SAMPLE_CONTENTS, "test-key");
    expect(result).toEqual({
      ok: true,
      text: "Valuasi solid.",
      model: "gemini-3-flash-preview",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] ?? [];
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("falls back to the secondary model when the primary model returns HTTP 503", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response("Service Unavailable", { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [{ content: { parts: [{ text: "Fallback berhasil." }] } }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )
      );

    const result = await generateWithGeminiFallback(SAMPLE_CONTENTS, "test-key");
    expect(result).toEqual({
      ok: true,
      text: "Fallback berhasil.",
      model: "gemini-3.1-flash-lite",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("stops immediately without fallback on HTTP 401 or 403", async () => {
    for (const status of [401, 403]) {
      const fetchMock = vi
        .spyOn(globalThis, "fetch")
        .mockResolvedValueOnce(new Response("Denied", { status }));

      const result = await generateWithGeminiFallback(SAMPLE_CONTENTS, "secret-key-xyz");
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe("http_error");
        expect(result.status).toBe(status);
        expect(result.error).toContain(`HTTP ${status}`);
        expect(result.error).not.toContain("secret-key-xyz");
      }
      expect(fetchMock).toHaveBeenCalledTimes(1);
      fetchMock.mockRestore();
    }
  });

  it("aborts hanging fetch calls on timeout and does not burn multiple model budgets", async () => {
    vi.useFakeTimers();

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      return new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (signal) {
          signal.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        }
      });
    });

    const promise = generateWithGeminiFallback(SAMPLE_CONTENTS, "test-key", {
      timeoutMs: 200,
    });
    await vi.advanceTimersByTimeAsync(250);
    const result = await promise;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("timeout");
      expect(result.error.toLowerCase()).toContain("timeout");
    }
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborts when response.json() hangs past the timeout budget", async () => {
    vi.useFakeTimers();

    vi.spyOn(globalThis, "fetch").mockImplementation((_url, init) => {
      const signal = init?.signal;
      const hangingResponse = {
        ok: true,
        status: 200,
        json: () =>
          new Promise((_resolve, reject) => {
            signal?.addEventListener("abort", () => {
              const abortErr = new Error("Body aborted");
              abortErr.name = "AbortError";
              reject(abortErr);
            });
          }),
      } as Response;
      return Promise.resolve(hangingResponse);
    });

    const promise = generateWithGeminiFallback(SAMPLE_CONTENTS, "test-key", {
      timeoutMs: 150,
    });
    await vi.advanceTimersByTimeAsync(200);
    const result = await promise;

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("timeout");
    }
  });

  it("sanitizes raw network errors so secrets or internal messages are never returned", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("boom secret-api-key-123 internal host"));

    const result = await generateWithGeminiFallback(SAMPLE_CONTENTS, "secret-api-key-123");
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe("network_error");
      expect(result.error).not.toContain("secret-api-key-123");
      expect(result.error).not.toContain("internal host");
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

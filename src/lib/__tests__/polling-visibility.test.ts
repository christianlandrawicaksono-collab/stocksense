import { afterEach, describe, expect, it, vi } from "vitest";
import { getMacroTickers, getQuotes } from "@/lib/market-data";
import { isDocumentHidden, subscribeDocumentVisible } from "@/lib/polling-visibility";

describe("polling-visibility & degraded market-data reporting", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("detects hidden/visible document state and notifies visibilitychange listeners only when visible", () => {
    const listeners = new Map<string, Set<() => void>>();
    const mockDoc = {
      hidden: true,
      visibilityState: "hidden",
      addEventListener: vi.fn((evt: string, cb: () => void) => {
        if (!listeners.has(evt)) listeners.set(evt, new Set());
        listeners.get(evt)!.add(cb);
      }),
      removeEventListener: vi.fn((evt: string, cb: () => void) => {
        listeners.get(evt)?.delete(cb);
      }),
    };
    vi.stubGlobal("document", mockDoc);

    expect(isDocumentHidden()).toBe(true);

    const onVisible = vi.fn();
    const unsubscribe = subscribeDocumentVisible(onVisible);

    // Still hidden -> callback must not fire
    for (const cb of listeners.get("visibilitychange") ?? []) cb();
    expect(onVisible).not.toHaveBeenCalled();

    // Becomes visible -> callback fires once
    mockDoc.hidden = false;
    mockDoc.visibilityState = "visible";
    expect(isDocumentHidden()).toBe(false);
    for (const cb of listeners.get("visibilitychange") ?? []) cb();
    expect(onVisible).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(mockDoc.removeEventListener).toHaveBeenCalledTimes(1);
  });

  it("marks QuotesResponse and MacroResponse as degraded with error details when endpoints fail", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("Service Unavailable", { status: 503 }))
    );
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const quotesRes = await getQuotes(["BBCA"]);
    expect(quotesRes.isDegraded).toBe(true);
    expect(quotesRes.error).toContain("503");
    expect(quotesRes.quotes.BBCA).toBeDefined();

    const macroRes = await getMacroTickers();
    expect(macroRes.isDegraded).toBe(true);
    expect(macroRes.error).toContain("503");
    expect(macroRes.tickers.length).toBeGreaterThan(0);

    warnSpy.mockRestore();
  });
});

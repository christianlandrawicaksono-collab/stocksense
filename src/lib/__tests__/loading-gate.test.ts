import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  beginModeChunkLoading,
  completeModeChunkLoading,
  createLoadingGate,
  globalLoadingGate,
  resetInitialRenderTrackingForTest,
} from "@/lib/loading-gate";

describe("loading-gate threshold & anti-flicker engine", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
    resetInitialRenderTrackingForTest();
    globalLoadingGate.dismissNow();
  });

  afterEach(() => {
    globalLoadingGate.dismissNow();
    vi.useRealTimers();
  });

  it("never triggers visible curtain when chunk resolves before 200ms threshold", () => {
    const gate = createLoadingGate({
      thresholdMs: 200,
      minDisplayMs: 450,
      maxTimeoutMs: 3500,
      now: () => Date.now(),
    });
    const phases: string[] = [];
    gate.subscribe(() => phases.push(gate.getSnapshot().phase));

    gate.begin("terminal", "switch");
    expect(gate.getSnapshot().phase).toBe("arming");

    vi.advanceTimersByTime(140);
    gate.markReady("terminal");

    expect(gate.getSnapshot().phase).toBe("idle");
    expect(phases).not.toContain("visible");
    gate.dispose();
  });

  it("holds curtain for minimum 450ms dwell time once threshold is crossed", () => {
    const gate = createLoadingGate({
      thresholdMs: 200,
      minDisplayMs: 450,
      maxTimeoutMs: 3500,
      now: () => Date.now(),
    });

    gate.begin("berita", "switch");
    expect(gate.getSnapshot().phase).toBe("arming");

    vi.advanceTimersByTime(200);
    expect(gate.getSnapshot().phase).toBe("visible");
    expect(gate.getSnapshot().targetMode).toBe("berita");

    // Ready hanya 30ms setelah visible -> ditahan sampai total 450ms
    vi.advanceTimersByTime(30);
    gate.markReady("berita");
    expect(gate.getSnapshot().phase).toBe("visible");

    vi.advanceTimersByTime(419);
    expect(gate.getSnapshot().phase).toBe("visible");

    vi.advanceTimersByTime(1);
    expect(gate.getSnapshot().phase).toBe("idle");
    gate.dispose();
  });

  it("auto-dismisses at maxTimeoutMs safety cap even if ready signal never fires", () => {
    const gate = createLoadingGate({
      thresholdMs: 200,
      minDisplayMs: 450,
      maxTimeoutMs: 3500,
      now: () => Date.now(),
    });

    gate.begin("terminal", "initial");
    vi.advanceTimersByTime(200);
    expect(gate.getSnapshot().phase).toBe("visible");

    vi.advanceTimersByTime(3299);
    expect(gate.getSnapshot().phase).toBe("visible");

    vi.advanceTimersByTime(1);
    expect(gate.getSnapshot().phase).toBe("idle");
    gate.dispose();
  });

  it("ignores stale ready signal from wrong mode and supports manual dismiss", () => {
    const gate = createLoadingGate({ thresholdMs: 200, minDisplayMs: 450, now: () => Date.now() });

    gate.begin("terminal", "switch");
    vi.advanceTimersByTime(200);
    expect(gate.getSnapshot().phase).toBe("visible");

    // Signal selesai dari mode lama ("berita") harus diabaikan
    gate.markReady("berita");
    vi.advanceTimersByTime(500);
    expect(gate.getSnapshot().phase).toBe("visible");

    gate.dismissNow();
    expect(gate.getSnapshot().phase).toBe("idle");
    gate.dispose();
  });

  it("tracks initial vs switch source cleanly across mode mounts", () => {
    beginModeChunkLoading("berita");
    expect(globalLoadingGate.getSnapshot().source).toBe("initial");
    expect(globalLoadingGate.getSnapshot().targetMode).toBe("berita");

    completeModeChunkLoading("berita");
    expect(globalLoadingGate.getSnapshot().phase).toBe("idle");

    beginModeChunkLoading("terminal");
    expect(globalLoadingGate.getSnapshot().source).toBe("switch");
    expect(globalLoadingGate.getSnapshot().targetMode).toBe("terminal");
  });
});

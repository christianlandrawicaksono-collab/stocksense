import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const getSearchParamMock = vi.fn<(key: string) => string | null>(() => null);

vi.mock("next/navigation", () => ({
  useSearchParams: () => ({
    get: getSearchParamMock,
  }),
}));

import { globalLoadingGate } from "@/lib/loading-gate";
import { CANVAS_STORAGE_KEY } from "@/lib/research-canvas";
import { SmartTransitionCurtain } from "../SmartTransitionCurtain";

function seedCanvasTheme(theme: "warm" | "obsidian") {
  window.localStorage.setItem(
    CANVAS_STORAGE_KEY,
    JSON.stringify({
      activeBoardId: "b1",
      boards: [{ id: "b1", theme }],
    })
  );
  window.dispatchEvent(
    new StorageEvent("storage", {
      key: CANVAS_STORAGE_KEY,
    })
  );
}

describe("SmartTransitionCurtain canvas theme sync and Escape dismissal", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    getSearchParamMock.mockReturnValue(null);
    window.localStorage.clear();
    window.sessionStorage.clear();
    globalLoadingGate.dismissNow();
  });

  afterEach(() => {
    globalLoadingGate.dismissNow();
    vi.useRealTimers();
  });

  it("uses dark obsidian surface for Canvas when stored canvas theme is obsidian", () => {
    seedCanvasTheme("obsidian");

    render(<SmartTransitionCurtain />);

    act(() => {
      globalLoadingGate.begin("canvas", "initial");
      vi.advanceTimersByTime(250);
    });

    const curtain = screen.getByTestId("smart-transition-curtain");
    expect(curtain.className).toContain("bg-[#080A0F]/[0.96]");
    expect(curtain.className).not.toContain("bg-[#F2EFE7]/[0.97]");
  });

  it("uses Warm Desk surface for Canvas when stored canvas theme is warm", () => {
    seedCanvasTheme("warm");

    render(<SmartTransitionCurtain />);

    act(() => {
      globalLoadingGate.begin("canvas", "switch");
      vi.advanceTimersByTime(250);
    });

    const curtain = screen.getByTestId("smart-transition-curtain");
    expect(curtain.className).toContain("bg-[#F2EFE7]/[0.97]");
    expect(curtain.className).not.toContain("bg-[#080A0F]/[0.96]");
  });

  it("dismisses visible curtain via Escape key and focusable skip button", () => {
    seedCanvasTheme("warm");
    const dismissSpy = vi.spyOn(globalLoadingGate, "dismissNow");

    render(<SmartTransitionCurtain />);

    act(() => {
      globalLoadingGate.begin("canvas", "switch");
      vi.advanceTimersByTime(250);
    });

    expect(screen.getByTestId("smart-transition-curtain")).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(dismissSpy).toHaveBeenCalledTimes(1);

    act(() => {
      globalLoadingGate.begin("terminal", "switch");
      vi.advanceTimersByTime(250);
    });

    const skipButton = screen.getByRole("button", {
      name: /Ketuk di mana saja atau tekan Esc untuk lewati/i,
    });
    fireEvent.click(skipButton);
    expect(dismissSpy).toHaveBeenCalledTimes(2);
    expect(globalLoadingGate.getSnapshot().phase).toBe("idle");

    dismissSpy.mockRestore();
  });
});

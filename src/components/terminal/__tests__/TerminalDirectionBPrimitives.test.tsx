import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TerminalHoverLinkProvider,
  useHoveredTicker,
  useIsTickerHovered,
  useSetHoveredTicker,
} from "../TerminalHoverLinkContext";
import { PriceTickFlash, TerminalSpotlightCard } from "../terminalMotion";

let mockedReduceMotion = false;
vi.mock("framer-motion", async (importOriginal) => {
  const actual = await importOriginal<typeof import("framer-motion")>();
  return {
    ...actual,
    useReducedMotion: () => mockedReduceMotion,
  };
});

function HoverConsumer({ label }: { label: string }) {
  const hovered = useHoveredTicker();
  return <div data-testid={`consumer-${label}`}>{hovered ?? "NONE"}</div>;
}

function HoverController() {
  const setHovered = useSetHoveredTicker();
  return (
    <div>
      <button type="button" onClick={() => setHovered("  bbca ")}>
        Hover BBCA
      </button>
      <button type="button" onClick={() => setHovered("BBCA")}>
        Hover BBCA Again
      </button>
      <button type="button" onClick={() => setHovered(null)}>
        Clear Hover
      </button>
    </div>
  );
}

describe("Terminal Direction B primitives", () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    mockedReduceMotion = false;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes("hover: hover") && query.includes("pointer: fine"),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("renders TerminalSpotlightCard as flat matte by default without spotlight class", () => {
    const { container } = render(
      <TerminalSpotlightCard>
        <span>Matte panel</span>
      </TerminalSpotlightCard>
    );
    const card = container.firstElementChild as HTMLElement;
    expect(card.getAttribute("data-spotlight")).toBe("matte");
    expect(card.className).not.toContain("term-spotlight-card");
    expect(card.className).not.toContain("overflow-hidden");
  });

  it("updates CSS custom properties on pointer move/leave when interactive=true", () => {
    const { container } = render(
      <TerminalSpotlightCard interactive className="rounded-[6px]">
        <span>Focal panel</span>
      </TerminalSpotlightCard>
    );
    const card = container.firstElementChild as HTMLElement;
    expect(card.getAttribute("data-spotlight")).toBe("interactive");
    expect(card.className).toContain("term-spotlight-card");

    vi.spyOn(card, "getBoundingClientRect").mockReturnValue({
      left: 100,
      top: 50,
      width: 400,
      height: 200,
      right: 500,
      bottom: 250,
      x: 100,
      y: 50,
      toJSON: () => ({}),
    });

    fireEvent.pointerMove(card, { clientX: 220, clientY: 110 });
    expect(card.style.getPropertyValue("--mx")).toBe("120.0px");
    expect(card.style.getPropertyValue("--my")).toBe("60.0px");
    expect(card.style.getPropertyValue("--sp-opacity")).toBe("1");

    fireEvent.pointerLeave(card);
    expect(card.style.getPropertyValue("--sp-opacity")).toBe("0");
  });

  it("disables interactive spotlight cleanly when prefers-reduced-motion is active", () => {
    mockedReduceMotion = true;
    const { container } = render(
      <TerminalSpotlightCard interactive>
        <span>Reduced panel</span>
      </TerminalSpotlightCard>
    );
    const card = container.firstElementChild as HTMLElement;
    expect(card.getAttribute("data-spotlight")).toBe("reduced");
    expect(card.className).not.toContain("term-spotlight-card");
  });

  it("syncs normalized hoveredTicker across subscribers and dedupes identical values", () => {
    const renderSpy = vi.fn();
    function CountingConsumer() {
      const hovered = useHoveredTicker();
      renderSpy(hovered);
      return <span data-testid="counted">{hovered ?? "EMPTY"}</span>;
    }

    render(
      <TerminalHoverLinkProvider>
        <CountingConsumer />
        <HoverConsumer label="chart" />
        <HoverController />
      </TerminalHoverLinkProvider>
    );

    expect(screen.getByTestId("counted").textContent).toBe("EMPTY");
    expect(screen.getByTestId("consumer-chart").textContent).toBe("NONE");
    expect(renderSpy).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Hover BBCA" }));
    });
    expect(screen.getByTestId("counted").textContent).toBe("BBCA");
    expect(screen.getByTestId("consumer-chart").textContent).toBe("BBCA");
    expect(renderSpy).toHaveBeenCalledTimes(2);

    // Identical normalized value should not notify subscribers again.
    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Hover BBCA Again" }));
    });
    expect(renderSpy).toHaveBeenCalledTimes(2);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Clear Hover" }));
    });
    expect(screen.getByTestId("counted").textContent).toBe("EMPTY");
    expect(renderSpy).toHaveBeenCalledTimes(3);
  });

  it("notifies only affected subscribers via useIsTickerHovered (O(2) updates)", () => {
    const spies = { BBCA: vi.fn(), BBRI: vi.fn(), TLKM: vi.fn() };

    function Row({ ticker }: { ticker: keyof typeof spies }) {
      const isHovered = useIsTickerHovered(ticker);
      spies[ticker](isHovered);
      return (
        <span data-testid={`row-${ticker}`}>
          {isHovered ? "ON" : "OFF"}
        </span>
      );
    }

    function Controller() {
      const setHovered = useSetHoveredTicker();
      return (
        <>
          <button type="button" onClick={() => setHovered("bbca")}>
            Set BBCA
          </button>
          <button type="button" onClick={() => setHovered("BBRI")}>
            Set BBRI
          </button>
          <button type="button" onClick={() => setHovered(null)}>
            Clear All
          </button>
        </>
      );
    }

    render(
      <TerminalHoverLinkProvider>
        <Row ticker="BBCA" />
        <Row ticker="BBRI" />
        <Row ticker="TLKM" />
        <Controller />
      </TerminalHoverLinkProvider>
    );

    expect(spies.BBCA).toHaveBeenCalledTimes(1);
    expect(spies.BBRI).toHaveBeenCalledTimes(1);
    expect(spies.TLKM).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Set BBCA" }));
    });
    expect(screen.getByTestId("row-BBCA").textContent).toBe("ON");
    expect(screen.getByTestId("row-BBRI").textContent).toBe("OFF");
    expect(screen.getByTestId("row-TLKM").textContent).toBe("OFF");
    expect(spies.BBCA).toHaveBeenCalledTimes(2);
    expect(spies.BBRI).toHaveBeenCalledTimes(1);
    expect(spies.TLKM).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Set BBRI" }));
    });
    expect(screen.getByTestId("row-BBCA").textContent).toBe("OFF");
    expect(screen.getByTestId("row-BBRI").textContent).toBe("ON");
    expect(spies.BBCA).toHaveBeenCalledTimes(3);
    expect(spies.BBRI).toHaveBeenCalledTimes(2);
    expect(spies.TLKM).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(screen.getByRole("button", { name: "Clear All" }));
    });
    expect(spies.BBCA).toHaveBeenCalledTimes(3);
    expect(spies.BBRI).toHaveBeenCalledTimes(3);
    expect(spies.TLKM).toHaveBeenCalledTimes(1);
  });

  it("safely returns null outside TerminalHoverLinkProvider and renders PriceTickFlash under reduced motion", () => {
    mockedReduceMotion = true;
    render(
      <>
        <HoverConsumer label="standalone" />
        <PriceTickFlash valueKey="BBCA-9500" isPositive>
          <span>Rp 9.500</span>
        </PriceTickFlash>
      </>
    );
    expect(screen.getByTestId("consumer-standalone").textContent).toBe("NONE");
    expect(screen.getByText("Rp 9.500")).toBeInTheDocument();
  });
});

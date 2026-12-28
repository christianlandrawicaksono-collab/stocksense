import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WorkspaceErrorBoundary } from "../WorkspaceErrorBoundary";

function FlakyPanel({ shouldThrow }: { shouldThrow: boolean }) {
  if (shouldThrow) {
    throw new Error("Simulated WebGL render failure");
  }
  return <div data-testid="healthy-panel">Panel sehat</div>;
}

describe("WorkspaceErrorBoundary", () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleErrorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  it("renders light editorial fallback without leaking raw error stack and recovers on retry", () => {
    let shouldThrow = true;
    const DynamicFlakyPanel = () => <FlakyPanel shouldThrow={shouldThrow} />;
    const onReset = vi.fn(() => {
      shouldThrow = false;
    });

    render(
      <WorkspaceErrorBoundary
        label="Globe 3D"
        theme="light"
        compact
        onReset={onReset}
      >
        <DynamicFlakyPanel />
      </WorkspaceErrorBoundary>
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-theme", "light");
    expect(alert.className).toContain("bg-[#FCFBF7]");
    expect(alert.className).toContain("min-h-[240px]");
    expect(alert).toHaveTextContent("Globe 3D mengalami gangguan tampilan");
    expect(alert).not.toHaveTextContent("Simulated WebGL render failure");
    expect(consoleErrorSpy).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Coba Muat Ulang" }));
    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("healthy-panel")).toBeInTheDocument();
  });

  it("renders dark obsidian fallback and auto-resets when resetKey changes", () => {
    const { rerender } = render(
      <WorkspaceErrorBoundary
        label="Grafik Harga"
        theme="dark"
        resetKey="BBCA"
      >
        <FlakyPanel shouldThrow={true} />
      </WorkspaceErrorBoundary>
    );

    const alert = screen.getByRole("alert");
    expect(alert).toHaveAttribute("data-theme", "dark");
    expect(alert.className).toContain("bg-[#0D1118]");
    expect(alert.className).toContain("min-h-[55vh]");
    expect(alert).toHaveTextContent("Grafik Harga mengalami gangguan tampilan");

    rerender(
      <WorkspaceErrorBoundary
        label="Grafik Harga"
        theme="dark"
        resetKey="BBRI"
      >
        <FlakyPanel shouldThrow={false} />
      </WorkspaceErrorBoundary>
    );

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("healthy-panel")).toBeInTheDocument();
  });
});

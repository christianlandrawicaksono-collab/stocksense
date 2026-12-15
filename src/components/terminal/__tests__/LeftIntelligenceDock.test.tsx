import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MarketQuote } from "@/lib/market-data";
import { LeftIntelligenceDock } from "../LeftIntelligenceDock";

const LIVE_BBCA_QUOTE: MarketQuote = {
  ticker: "BBCA",
  name: "Bank Central Asia Tbk",
  price: 10000,
  change: 0,
  changePercent: 0,
  previousClose: 10000,
  lastUpdated: "15 Des 2026, 09:50 WIB",
  marketState: "OPEN",
  isFallback: false,
  peRatio: 20,
  pbvRatio: 4.5,
  roe: 27.4, // Differs clearly from static STOCKS_DATA 21.8%
  der: 4.2,
  dividendYield: 3.1,
};

describe("LeftIntelligenceDock live ROE/DER priority & BEI 2026 ARA/ARB regime switcher", () => {
  it("prioritizes live Yahoo ROE/DER over static curated values in Snowflake", () => {
    render(
      <LeftIntelligenceDock
        ticker="BBCA"
        quote={LIVE_BBCA_QUOTE}
        historyPoints={[]}
        onSetTargetBuyPrice={vi.fn()}
      />
    );

    // Click the ROE axis button in the 5-axis readout to inspect its live valueLabel ("ROE 27,4%")
    fireEvent.click(screen.getByRole("button", { name: /ROE/i }));
    expect(screen.getByText(/27,4%/)).toBeInTheDocument();
  });

  it("switches ARA/ARB limits cleanly between Reg 7%, Reg 15%, and FCA 10%", () => {
    render(
      <LeftIntelligenceDock
        ticker="BBCA"
        quote={LIVE_BBCA_QUOTE}
        historyPoints={[]}
        onSetTargetBuyPrice={vi.fn()}
      />
    );

    // Default: Reg 7% -> ARB (-7%) Rp 9.300, ARA (+20%) Rp 12.000
    expect(screen.getByText(/ARB \(-7%\) Rp 9\.300/i)).toBeInTheDocument();
    expect(screen.getByText(/ARA \(\+20%\) Rp 12\.000/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Reg 15%" }));
    expect(screen.getByText(/ARB \(-15%\) Rp 8\.500/i)).toBeInTheDocument();
    expect(screen.getByText(/ARA \(\+20%\) Rp 12\.000/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "FCA 10%" }));
    expect(screen.getByText(/ARB \(-10%\) Rp 9\.000/i)).toBeInTheDocument();
    expect(screen.getByText(/ARA \(\+10%\) Rp 11\.000/i)).toBeInTheDocument();
  });
});

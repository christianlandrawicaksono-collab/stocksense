import { NextResponse, connection } from "next/server";
import { getMacroTickersServer } from "@/lib/market-server";
import { LIVE_MARKET_TICKERS } from "@/data/macroData";
import { createEpistemicMeta } from "@/lib/epistemic";
import { getIdxMarketStatus } from "@/lib/market-hours";

export async function GET() {
  await connection();
  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";
  const marketStatus = getIdxMarketStatus();

  try {
    if (providerEnv === "yahoo") {
      const result = await getMacroTickersServer();
      const ts = new Date().toISOString();
      const hasTickers = result.tickers.length > 0 && !result.isFallback;
      return NextResponse.json(
        {
          provider: "yahoo",
          tickers: result.tickers,
          isFallback: result.isFallback,
          marketStatus,
          timestamp: ts,
          epistemic: createEpistemicMeta({
            tier: hasTickers ? "verified_live" : "not_observable",
            asOf: ts,
            sourceLabel: "Yahoo Finance Macro",
            unobservableReason: hasTickers
              ? undefined
              : "Feed indikator makro Yahoo Finance sedang tidak tersedia.",
          }),
        },
        {
          headers: {
            "Cache-Control": "no-store, no-cache, must-revalidate",
          },
        }
      );
    }

    const ts = new Date().toISOString();
    return NextResponse.json(
      {
        provider: "illustrative",
        tickers: LIVE_MARKET_TICKERS,
        isFallback: true,
        marketStatus,
        timestamp: ts,
        epistemic: createEpistemicMeta({
          tier: "model_estimate",
          asOf: ts,
          sourceLabel: "Data Acuan Makro StocksSense",
          methodNote: "Mode data ilustrasi (bukan kutipan live makro).",
        }),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to load macro tickers";
    console.error("[API /api/macro] Error:", errorMsg);

    if (providerEnv === "yahoo") {
      return NextResponse.json(
        {
          provider: "yahoo",
          tickers: [],
          isFallback: true,
          marketStatus,
          error: errorMsg,
          timestamp: new Date().toISOString(),
        },
        {
          status: 200,
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    return NextResponse.json(
      {
        provider: "illustrative",
        tickers: LIVE_MARKET_TICKERS,
        isFallback: true,
        marketStatus,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

import { NextRequest, NextResponse, connection } from "next/server";
import { getScreenerUniverseServer } from "@/lib/market-server";
import type { IdxUniverseId } from "@/lib/idx-universe";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const rawUniverse = (searchParams.get("universe") || "idx30").trim().toLowerCase();
    const universe: IdxUniverseId = rawUniverse === "lq45" ? "lq45" : "idx30";
    const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

    const { rows, isFallback } = await getScreenerUniverseServer(universe, providerEnv);

    return NextResponse.json(
      {
        provider: providerEnv === "yahoo" ? "yahoo" : "illustrative",
        universe,
        isFallback,
        rows,
        timestamp: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      }
    );
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load screener universe";
    console.error("[API /api/screener] Error:", msg);
    const fallback = await getScreenerUniverseServer("idx30", "illustrative");
    return NextResponse.json(
      {
        provider: "illustrative",
        universe: "idx30",
        isFallback: true,
        error: msg,
        rows: fallback.rows,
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

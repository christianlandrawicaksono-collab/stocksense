import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_SYNC, readJsonWithSizeLimit } from "@/lib/request-guard";
import {
  getUserChartDrawings,
  getUserNewsBookmarks,
  getUserPaperPendingOrders,
  getUserPaperPortfolio,
  getUserPriceAlerts,
  getUserResearchCanvas,
  getUserTradeJournal,
  getUserWatchlist,
  mergeGuestDataIntoUserAccount,
} from "@/lib/user-data-server";
import { guestSyncPayloadSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function POST(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk sinkronisasi data lokal." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-sync",
    identifier: `user:${auth.user.id}`,
    limit: 6,
    windowSeconds: 600,
    errorMessage: "Terlalu banyak permintaan sinkronisasi dalam 10 menit. Coba lagi sebentar.",
  });
  if (rateLimited) return rateLimited;

  const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_SYNC);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = guestSyncPayloadSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data lokal tidak memenuhi format valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const summary = await mergeGuestDataIntoUserAccount(auth.user.id, parsed.data);
    const [
      watchlist,
      paperPortfolio,
      pendingOrders,
      bookmarks,
      canvasWorkspace,
      chartDrawings,
      tradeJournal,
      priceAlerts,
    ] = await Promise.all([
      getUserWatchlist(auth.user.id),
      getUserPaperPortfolio(auth.user.id),
      getUserPaperPendingOrders(auth.user.id),
      getUserNewsBookmarks(auth.user.id),
      getUserResearchCanvas(auth.user.id),
      getUserChartDrawings(auth.user.id),
      getUserTradeJournal(auth.user.id),
      getUserPriceAlerts(auth.user.id),
    ]);

    return NextResponse.json(
      {
        ok: true,
        summary,
        watchlist,
        paperPortfolio,
        pendingOrders,
        bookmarks,
        canvasWorkspace,
        chartDrawings,
        tradeJournal,
        priceAlerts,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    console.error("[API /api/user/sync POST]", error);
    return NextResponse.json(
      { error: "Gagal menyinkronkan data lokal ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

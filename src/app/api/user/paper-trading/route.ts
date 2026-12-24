import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { resolveAuthoritativePaperPrice } from "@/lib/paper-trading-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import {
  executeUserPaperTrade,
  getUserPaperPortfolio,
  resetUserPaperPortfolio,
} from "@/lib/user-data-server";
import { paperTradeActionSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses portofolio virtual." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "paper-trading-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const state = await getUserPaperPortfolio(auth.user.id);
    return NextResponse.json({ state }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/paper-trading GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat portofolio Paper Trading dari database." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengeksekusi transaksi." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "paper-trading",
    identifier: `user:${auth.user.id}`,
    limit: 25,
    windowSeconds: 60,
    errorMessage: "Terlalu banyak order Paper Trading dalam 1 menit. Tunggu sebentar sebelum mengeksekusi lagi.",
  });
  if (rateLimited) return rateLimited;

  const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_DEFAULT);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = paperTradeActionSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Parameter order tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    // Anti-cheat: selalu gunakan harga pasar otoritatif dari server (bukan harga mentah dari client)
    const verifiedPrice = await resolveAuthoritativePaperPrice(parsed.data.ticker);
    if (!verifiedPrice.ok) {
      return NextResponse.json(
        { ok: false, error: verifiedPrice.error },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    }

    const outcome = await executeUserPaperTrade(auth.user.id, {
      ...parsed.data,
      price: verifiedPrice.price,
    });
    if (!outcome.ok) {
      return NextResponse.json(
        { ok: false, error: outcome.error || "Order ditolak.", state: outcome.state },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      {
        ...outcome,
        executionPrice: verifiedPrice.price,
        priceSource: verifiedPrice.source,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    console.error("[API /api/user/paper-trading POST]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan transaksi Paper Trading." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mereset portofolio." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "paper-trading",
    identifier: `user:${auth.user.id}`,
    limit: 25,
    windowSeconds: 60,
    errorMessage: "Terlalu banyak permintaan reset portofolio. Tunggu sebentar.",
  });
  if (rateLimited) return rateLimited;

  try {
    const state = await resetUserPaperPortfolio(auth.user.id);
    return NextResponse.json({ ok: true, state }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/paper-trading DELETE]", error);
    return NextResponse.json(
      { error: "Gagal mereset portofolio Paper Trading." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

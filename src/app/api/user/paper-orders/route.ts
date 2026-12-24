import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import {
  getUserPaperPendingOrders,
  replaceUserPaperPendingOrders,
} from "@/lib/user-data-server";
import { paperPendingOrdersPutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses order pending." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-paper-orders-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const orders = await getUserPaperPendingOrders(auth.user.id);
    return NextResponse.json({ orders }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/paper-orders GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat order pending Paper Trading dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan order pending." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-paper-orders-write",
    identifier: `user:${auth.user.id}`,
    limit: 30,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_DEFAULT);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = paperPendingOrdersPutSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Daftar order pending tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const orders = await replaceUserPaperPendingOrders(auth.user.id, parsed.data.orders);
    return NextResponse.json({ ok: true, orders }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/paper-orders PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan order pending ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

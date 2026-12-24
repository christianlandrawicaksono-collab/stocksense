import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import { getUserPriceAlerts, replaceUserPriceAlerts } from "@/lib/user-data-server";
import { priceAlertsPutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses aturan alert." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-alerts-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const rules = await getUserPriceAlerts(auth.user.id);
    return NextResponse.json({ rules }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/alerts GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat aturan alert dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan aturan alert." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-alerts-write",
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

  const parsed = priceAlertsPutSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Daftar aturan alert tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const rules = await replaceUserPriceAlerts(auth.user.id, parsed.data.rules);
    return NextResponse.json({ ok: true, rules }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/alerts PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan aturan alert ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import { getUserChartDrawings, replaceUserChartDrawings } from "@/lib/user-data-server";
import { chartDrawingsPutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses garis S/R chart." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-drawings-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const drawings = await getUserChartDrawings(auth.user.id);
    return NextResponse.json({ drawings }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/chart-drawings GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat garis S/R chart dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan garis S/R chart." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-drawings-write",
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

  const parsed = chartDrawingsPutSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Format garis S/R chart tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const drawings = await replaceUserChartDrawings(auth.user.id, parsed.data.drawings);
    return NextResponse.json({ ok: true, drawings }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/chart-drawings PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan garis S/R chart ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

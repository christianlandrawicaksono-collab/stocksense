import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import { getUserNewsBookmarks, toggleUserNewsBookmark } from "@/lib/user-data-server";
import { bookmarkToggleSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses bookmark berita." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-bookmarks-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const items = await getUserNewsBookmarks(auth.user.id);
    return NextResponse.json({ items }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/bookmarks GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat bookmark berita dari database." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan bookmark." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-bookmarks-write",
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

  const parsed = bookmarkToggleSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data artikel bookmark tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const items = await toggleUserNewsBookmark(auth.user.id, parsed.data.item);
    return NextResponse.json({ items }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/bookmarks POST]", error);
    return NextResponse.json(
      { error: "Gagal memperbarui bookmark berita." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { getUserNewsBookmarks, toggleUserNewsBookmark } from "@/lib/user-data-server";
import { bookmarkToggleSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET() {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses bookmark berita." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Format payload JSON tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = bookmarkToggleSchema.safeParse(body);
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

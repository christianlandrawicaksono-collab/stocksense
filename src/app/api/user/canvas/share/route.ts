import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createUserCanvasSnapshot,
  deleteUserCanvasSnapshot,
  listUserCanvasSnapshots,
} from "@/lib/user-data-server";
import { canvasShareCreateSchema, canvasShareSlugSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET() {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk melihat tautan snapshot." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const snapshots = await listUserCanvasSnapshots(auth.user.id);
    return NextResponse.json({ snapshots }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/canvas/share GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat daftar snapshot papan Canvas." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk membagikan snapshot Canvas." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rl = await checkRateLimit({
    namespace: "canvas-share-create",
    identifier: `user:${auth.user.id}`,
    limit: 15,
    windowSeconds: 600,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      {
        error: `Terlalu banyak pembuatan tautan snapshot. Coba lagi dalam ${rl.retryAfterSeconds} detik.`,
      },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rl.retryAfterSeconds),
        },
      }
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

  const parsed = canvasShareCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Struktur papan Research Canvas tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const firstName = auth.user.name?.trim().split(/\s+/)[0];
    const safeAuthorLabel = parsed.data.authorLabel || firstName || "Analis StocksSense";
    const snapshot = await createUserCanvasSnapshot(auth.user.id, {
      board: parsed.data.board,
      authorLabel: safeAuthorLabel,
    });
    return NextResponse.json(
      {
        ok: true,
        snapshot,
        sharePath: `/canvas/share/${snapshot.id}`,
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Gagal membuat tautan snapshot Research Canvas.";
    const status = message.includes("Maksimum") ? 400 : 500;
    if (status === 500) {
      console.error("[API /api/user/canvas/share POST]", error);
    }
    return NextResponse.json({ error: message }, { status, headers: NO_STORE_HEADERS });
  }
}

export async function DELETE(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mencabut tautan snapshot." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
  const parsedSlug = canvasShareSlugSchema.safeParse(id);
  if (!parsedSlug.success) {
    return NextResponse.json(
      { error: "Kode snapshot tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const deleted = await deleteUserCanvasSnapshot(auth.user.id, parsedSlug.data);
    if (!deleted) {
      return NextResponse.json(
        { error: "Snapshot tidak ditemukan atau bukan milik akun ini." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { ok: true, deletedId: parsedSlug.data },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    console.error("[API /api/user/canvas/share DELETE]", error);
    return NextResponse.json(
      { error: "Gagal mencabut tautan snapshot." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

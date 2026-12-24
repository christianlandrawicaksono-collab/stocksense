import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_DEFAULT, readJsonWithSizeLimit } from "@/lib/request-guard";
import {
  deleteUserTradeJournalEntry,
  getUserTradeJournal,
  upsertUserTradeJournalEntry,
} from "@/lib/user-data-server";
import { tradeJournalPutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses jurnal trading." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-journal-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const entries = await getUserTradeJournal(auth.user.id);
    return NextResponse.json({ entries }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/trade-journal GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat jurnal trading dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan jurnal trading." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-journal-write",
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

  const parsed = tradeJournalPutSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data entri jurnal tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const entries = await upsertUserTradeJournalEntry(auth.user.id, parsed.data.entry);
    return NextResponse.json({ ok: true, entries }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/trade-journal PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan jurnal trading ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menghapus catatan jurnal." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-journal-write",
    identifier: `user:${auth.user.id}`,
    limit: 30,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const tradeId = request.nextUrl.searchParams.get("tradeId")?.trim() ?? "";
  if (!tradeId || tradeId.length > 120) {
    return NextResponse.json(
      { error: "Parameter tradeId tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const entries = await deleteUserTradeJournalEntry(auth.user.id, tradeId);
    return NextResponse.json({ ok: true, entries }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/trade-journal DELETE]", error);
    return NextResponse.json(
      { error: "Gagal menghapus catatan jurnal dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

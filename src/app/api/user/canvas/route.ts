import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { getUserResearchCanvas, upsertUserResearchCanvas } from "@/lib/user-data-server";
import { canvasWorkspacePutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET() {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses papan Research Canvas." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const workspace = await getUserResearchCanvas(auth.user.id);
    return NextResponse.json({ workspace }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/canvas GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat papan Research Canvas dari database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PUT(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk menyimpan papan Research Canvas." },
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

  const parsed = canvasWorkspacePutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Struktur papan Research Canvas tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const workspace = await upsertUserResearchCanvas(auth.user.id, parsed.data.workspace);
    return NextResponse.json({ ok: true, workspace }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/user/canvas PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan papan Research Canvas ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

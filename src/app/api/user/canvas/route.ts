import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_CANVAS, readJsonWithSizeLimit } from "@/lib/request-guard";
import {
  CanvasConflictError,
  getUserResearchCanvasWithMeta,
  upsertUserResearchCanvasWithMeta,
} from "@/lib/user-data-server";
import { canvasWorkspacePutSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(request: NextRequest) {
  await connection();
  const auth = await getServerSession();
  if (!auth) {
    return NextResponse.json(
      { error: "Silakan masuk terlebih dahulu untuk mengakses papan Research Canvas." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-canvas-read",
    identifier: `user:${auth.user.id}`,
    limit: 60,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const record = await getUserResearchCanvasWithMeta(auth.user.id);
    return NextResponse.json(
      {
        workspace: record?.workspace ?? null,
        updatedAt: record?.updatedAt ?? null,
      },
      { headers: NO_STORE_HEADERS }
    );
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

  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "user-canvas-write",
    identifier: `user:${auth.user.id}`,
    limit: 45,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_CANVAS);
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = canvasWorkspacePutSchema.safeParse(bodyResult.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Struktur papan Research Canvas tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const record = await upsertUserResearchCanvasWithMeta(
      auth.user.id,
      parsed.data.workspace,
      {
        expectedUpdatedAt: parsed.data.expectedUpdatedAt,
        forceOverwrite: parsed.data.forceOverwrite,
      }
    );
    return NextResponse.json(
      {
        ok: true,
        workspace: record.workspace,
        updatedAt: record.updatedAt,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error: unknown) {
    if (error instanceof CanvasConflictError) {
      return NextResponse.json(
        {
          error: error.message,
          code: error.code,
          serverWorkspace: error.serverWorkspace,
          serverUpdatedAt: error.serverUpdatedAt,
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    console.error("[API /api/user/canvas PUT]", error);
    return NextResponse.json(
      { error: "Gagal menyimpan papan Research Canvas ke database cloud." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

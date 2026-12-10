import { NextRequest, NextResponse, connection } from "next/server";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { getPublicCanvasSnapshot } from "@/lib/user-data-server";
import { canvasShareSlugSchema } from "@/lib/user-schemas";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, no-cache, must-revalidate" };

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  await connection();
  const ip = extractClientIp(request.headers);
  const rl = await checkRateLimit({
    namespace: "canvas-share-read",
    identifier: `ip:${ip}`,
    limit: 60,
    windowSeconds: 60,
  });

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan snapshot. Coba lagi sebentar." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rl.retryAfterSeconds),
        },
      }
    );
  }

  const { slug } = await params;
  const parsedSlug = canvasShareSlugSchema.safeParse(slug);
  if (!parsedSlug.success) {
    return NextResponse.json(
      { error: "Tautan snapshot tidak valid." },
      { status: 404, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const snapshot = await getPublicCanvasSnapshot(parsedSlug.data);
    if (!snapshot) {
      return NextResponse.json(
        { error: "Snapshot Research Canvas tidak ditemukan atau sudah dicabut." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ snapshot }, { headers: NO_STORE_HEADERS });
  } catch (error: unknown) {
    console.error("[API /api/canvas/share/[slug] GET]", error);
    return NextResponse.json(
      { error: "Gagal memuat snapshot Research Canvas." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

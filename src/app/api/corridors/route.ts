import { NextRequest, NextResponse, connection } from "next/server";
import { buildFallbackPhysicalSnapshot } from "@/lib/corridor-trackers";
import { matchesIfNoneMatch } from "@/lib/http-etag";
import { buildCorridorsEtag, getPhysicalCorridorsServer } from "@/lib/physical-feeds-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "physical-corridors",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  try {
    const { snapshot, etag } = await getPhysicalCorridorsServer();
    const headers = {
      ETag: etag,
      "Cache-Control": "private, max-age=30, stale-while-revalidate=60",
    };

    const ifNoneMatch = request.headers.get("if-none-match");
    if (matchesIfNoneMatch(ifNoneMatch, etag)) {
      return new NextResponse(null, { status: 304, headers });
    }

    return NextResponse.json(snapshot, { headers });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to load corridor feeds";
    console.error("[API /api/corridors] Error:", msg);

    const fallback = buildFallbackPhysicalSnapshot();
    const fallbackEtag = buildCorridorsEtag(fallback);
    return NextResponse.json(
      { ...fallback, error: msg },
      {
        status: 200,
        headers: {
          ETag: fallbackEtag,
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

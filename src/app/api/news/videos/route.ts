import { NextResponse, connection } from "next/server";
import { getNewsVideoDeskServer } from "@/lib/news-video-server";

export async function GET() {
  await connection();
  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  if (providerEnv !== "yahoo") {
    return NextResponse.json(
      {
        provider: "illustrative",
        channels: [],
        videos: [],
        isFallback: true,
        timestamp: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const desk = await getNewsVideoDeskServer();
    return NextResponse.json(desk, {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Failed to fetch news videos";
    return NextResponse.json(
      {
        provider: "yahoo",
        channels: [],
        videos: [],
        isFallback: true,
        error: msg,
        timestamp: new Date().toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  }
}

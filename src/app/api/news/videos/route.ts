import { NextRequest, NextResponse, connection } from "next/server";
import {
  DEFAULT_ETAG_CACHE_CONTROL,
  FALLBACK_ETAG_CACHE_CONTROL,
  respondWithWeakEtag,
} from "@/lib/http-etag";
import { getNewsVideoDeskServer } from "@/lib/news-video-server";
import { enforceApiRateLimit } from "@/lib/rate-limit";

export async function GET(request: NextRequest) {
  await connection();
  const rateLimited = await enforceApiRateLimit({
    headers: request.headers,
    namespace: "news-videos",
    limit: 90,
    windowSeconds: 60,
  });
  if (rateLimited) return rateLimited;

  const providerEnv = process.env.MARKET_DATA_PROVIDER || "illustrative";

  if (providerEnv !== "yahoo") {
    return respondWithWeakEtag(request, {
      domain: "news-videos",
      fingerprint: {
        provider: "illustrative",
        isFallback: true,
        channels: [],
        videos: [],
      },
      payload: {
        provider: "illustrative",
        channels: [],
        videos: [],
        isFallback: true,
        timestamp: new Date().toISOString(),
      },
      cacheControl: DEFAULT_ETAG_CACHE_CONTROL,
    });
  }

  try {
    const desk = await getNewsVideoDeskServer();
    return respondWithWeakEtag(request, {
      domain: "news-videos",
      fingerprint: {
        provider: "yahoo",
        isFallback: desk.isFallback,
        channels: desk.channels.map((c) => [
          c.channelSlug,
          c.isLiveNow,
          c.liveVideoId,
          c.liveTitle,
        ]),
        videos: desk.videos.map((v) => [
          v.id,
          v.publishedAt,
          v.isLive,
          v.durationSeconds,
        ]),
      },
      payload: desk,
      cacheControl: desk.isFallback
        ? FALLBACK_ETAG_CACHE_CONTROL
        : DEFAULT_ETAG_CACHE_CONTROL,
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

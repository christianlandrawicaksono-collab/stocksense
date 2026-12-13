import { cacheLife } from "next/cache";
import {
  extractChannelLiveStatusFromHtml,
  extractVideoMetadataFromWatchHtml,
  formatVideoDuration,
  NEWS_VIDEO_CHANNELS,
  parseYouTubeAtomFeed,
  type NewsVideoChannelConfig,
  type NewsVideoChannelFeed,
  type NewsVideoDeskResponse,
  type NewsVideoItem,
} from "./news-video";

const USER_AGENT = "Mozilla/5.0 (compatible; StocksSense/1.0)";
const MAX_VIDEOS_PER_CHANNEL = 8;
const MAX_WATCH_META_ENRICHMENT = 6;

async function fetchYouTubeText(url: string, accept: string, timeoutMs: number): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: accept,
      "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`YouTube HTTP ${res.status} for ${url}`);
  }
  const text = await res.text();
  if (!text) {
    throw new Error(`Empty response body for ${url}`);
  }
  return text;
}

/**
 * Mengambil XML Atom feed channel YouTube dengan Next.js 16 `"use cache"`
 * agar hasil terbagi lintas-instance di Vercel Serverless (error tidak ter-cache).
 */
export async function fetchYouTubeFeedXmlCached(feedUrl: string): Promise<string> {
  "use cache";
  cacheLife({ stale: 120, revalidate: 180, expire: 900 });
  return fetchYouTubeText(
    feedUrl,
    "application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
    5500
  );
}

/**
 * Memeriksa status livestream channel (`/live`) dengan Next.js 16 `"use cache"`.
 */
export async function fetchYouTubeChannelLiveStatusCached(
  livePageUrl: string
): Promise<{ isLiveNow: boolean; liveVideoId: string | null; liveTitle: string | null }> {
  "use cache";
  cacheLife({ stale: 90, revalidate: 180, expire: 900 });
  const html = await fetchYouTubeText(
    livePageUrl,
    "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    4500
  );
  return extractChannelLiveStatusFromHtml(html.slice(0, 2_500_000));
}

/**
 * Mengambil durasi & status live satu video YouTube (`/watch?v=...`) dengan cache 15 menit.
 */
export async function fetchYouTubeWatchMetaCached(
  videoId: string
): Promise<{ durationSeconds: number | null; isLive: boolean }> {
  "use cache";
  cacheLife({ stale: 600, revalidate: 900, expire: 3600 });
  const html = await fetchYouTubeText(
    `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`,
    "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
    4000
  );
  // ytInitialPlayerResponse (lengthSeconds, approxDurationMs, isLive) sering muncul di ~900KB+
  return extractVideoMetadataFromWatchHtml(html.slice(0, 2_500_000));
}

async function getSafeWatchMetadata(
  videoId: string
): Promise<{ durationSeconds: number | null; isLive: boolean }> {
  try {
    return await fetchYouTubeWatchMetaCached(videoId);
  } catch {
    return { durationSeconds: null, isLive: false };
  }
}

async function fetchSingleChannelFeed(
  channel: NewsVideoChannelConfig
): Promise<NewsVideoChannelFeed> {
  const [xmlResult, liveResult] = await Promise.allSettled([
    fetchYouTubeFeedXmlCached(channel.feedUrl),
    fetchYouTubeChannelLiveStatusCached(channel.livePageUrl),
  ]);

  const xmlText = xmlResult.status === "fulfilled" ? xmlResult.value : "";
  const rawVideos = parseYouTubeAtomFeed(xmlText, channel).slice(0, MAX_VIDEOS_PER_CHANNEL);
  const liveStatus =
    liveResult.status === "fulfilled"
      ? liveResult.value
      : { isLiveNow: false, liveVideoId: null, liveTitle: null };

  // Ambil durasi untuk maks 6 klip teratas secara paralel agar cold start tetap ringan
  const metaResults = await Promise.allSettled(
    rawVideos.slice(0, MAX_WATCH_META_ENRICHMENT).map((item) => getSafeWatchMetadata(item.id))
  );

  const enrichedVideos: NewsVideoItem[] = rawVideos.map((item, idx) => {
    const metaRes = metaResults[idx];
    const meta =
      metaRes && metaRes.status === "fulfilled"
        ? metaRes.value
        : { durationSeconds: null, isLive: false };
    const isLive = meta.isLive || (liveStatus.isLiveNow && liveStatus.liveVideoId === item.id);
    const durationSeconds = isLive ? null : meta.durationSeconds;
    return {
      ...item,
      isLive,
      durationSeconds,
      durationLabel: isLive ? null : formatVideoDuration(durationSeconds),
    };
  });

  // Bila /live tidak mengembalikan liveVideoId, tetapi salah satu video di Atom RSS berstatus LIVE
  const liveFromFeed = enrichedVideos.find((v) => v.isLive);
  let resolvedLiveVideoId = liveStatus.liveVideoId ?? liveFromFeed?.id ?? null;
  let resolvedIsLiveNow = liveStatus.isLiveNow || Boolean(liveFromFeed);
  if (!resolvedIsLiveNow && resolvedLiveVideoId) {
    const liveWatchMeta = await getSafeWatchMetadata(resolvedLiveVideoId);
    if (liveWatchMeta.isLive) {
      resolvedIsLiveNow = true;
    }
  }
  if (!resolvedLiveVideoId && liveFromFeed) {
    resolvedLiveVideoId = liveFromFeed.id;
  }

  // Siaran terkini fallback jika saat ini tidak sedang live (mis. akhir pekan)
  const fallbackLatest = enrichedVideos[0];
  const primaryVideoId = resolvedLiveVideoId ?? fallbackLatest?.id ?? null;
  const primaryTitle =
    (resolvedIsLiveNow ? liveStatus.liveTitle || liveFromFeed?.title : null) ??
    fallbackLatest?.title ??
    null;
  const primaryThumb = primaryVideoId
    ? `https://i.ytimg.com/vi/${primaryVideoId}/hqdefault.jpg`
    : fallbackLatest?.thumbnailUrl ?? null;

  return {
    channelSlug: channel.slug,
    channelId: channel.channelId,
    channelName: channel.name,
    livePageUrl: channel.livePageUrl,
    isLiveNow: resolvedIsLiveNow,
    liveVideoId: primaryVideoId,
    liveTitle: primaryTitle,
    liveThumbnailUrl: primaryThumb,
    videos: enrichedVideos,
  };
}

let deskInFlight: Promise<NewsVideoDeskResponse> | null = null;

export async function getNewsVideoDeskServer(): Promise<NewsVideoDeskResponse> {
  if (deskInFlight) {
    return deskInFlight;
  }

  deskInFlight = (async () => {
    try {
      const channels = await Promise.all(
        NEWS_VIDEO_CHANNELS.map((ch) => fetchSingleChannelFeed(ch))
      );

      const mergedVideos = channels
        .flatMap((c) => c.videos)
        .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
        .slice(0, 12);

      return {
        provider: "yahoo",
        channels,
        videos: mergedVideos,
        isFallback: mergedVideos.length === 0 && channels.every((c) => !c.liveVideoId),
        timestamp: new Date().toISOString(),
      };
    } finally {
      deskInFlight = null;
    }
  })();

  return deskInFlight;
}

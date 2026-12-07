import { fetchRssTextCached } from "./yahoo-cache";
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

const VIDEO_DESK_CACHE_TTL_MS = 180_000; // 3 menit cache server-side
const WATCH_META_TTL_MS = 900_000; // 15 menit cache durasi per videoId

interface CachedDeskEntry {
  data: NewsVideoDeskResponse;
  expiresAt: number;
}

interface CachedWatchMeta {
  durationSeconds: number | null;
  isLive: boolean;
  expiresAt: number;
}

let cachedDesk: CachedDeskEntry | null = null;
let deskInFlight: Promise<NewsVideoDeskResponse> | null = null;
const watchMetaCache = new Map<string, CachedWatchMeta>();

async function fetchHtmlSnippet(url: string, timeoutMs: number = 5500): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; StocksSense/1.0)",
        Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "id-ID,id;q=0.9,en;q=0.8",
      },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const text = await res.text();
    // ytInitialPlayerResponse (lengthSeconds, approxDurationMs, isLive) sering muncul di ~900KB+
    return text.slice(0, 2_500_000);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function getWatchMetadata(videoId: string): Promise<{ durationSeconds: number | null; isLive: boolean }> {
  const cached = watchMetaCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return { durationSeconds: cached.durationSeconds, isLive: cached.isLive };
  }

  const html = await fetchHtmlSnippet(`https://www.youtube.com/watch?v=${videoId}`, 3800);
  if (!html) {
    return { durationSeconds: null, isLive: false };
  }
  const meta = extractVideoMetadataFromWatchHtml(html);
  watchMetaCache.set(videoId, {
    durationSeconds: meta.durationSeconds,
    isLive: meta.isLive,
    expiresAt: Date.now() + WATCH_META_TTL_MS,
  });
  return meta;
}

async function fetchSingleChannelFeed(
  channel: NewsVideoChannelConfig
): Promise<NewsVideoChannelFeed> {
  const [xmlResult, liveHtml] = await Promise.all([
    fetchRssTextCached(channel.feedUrl).catch(() => ""),
    fetchHtmlSnippet(channel.livePageUrl, 4000),
  ]);

  const rawVideos = parseYouTubeAtomFeed(xmlResult, channel).slice(0, 8);
  const liveStatus = liveHtml
    ? extractChannelLiveStatusFromHtml(liveHtml)
    : { isLiveNow: false, liveVideoId: null, liveTitle: null };

  // Ambil durasi (lengthSeconds / approxDurationMs) untuk maksimal 8 klip teratas secara paralel
  const enrichedVideos: NewsVideoItem[] = await Promise.all(
    rawVideos.map(async (item, idx) => {
      if (idx >= 8) return item;
      const meta = await getWatchMetadata(item.id);
      const isLive = meta.isLive || (liveStatus.isLiveNow && liveStatus.liveVideoId === item.id);
      const durationSeconds = isLive ? null : meta.durationSeconds;
      return {
        ...item,
        isLive,
        durationSeconds,
        durationLabel: isLive ? null : formatVideoDuration(durationSeconds),
      };
    })
  );

  // Bila /live tidak mengembalikan liveVideoId, tetapi salah satu video di Atom RSS berstatus LIVE
  const liveFromFeed = enrichedVideos.find((v) => v.isLive);
  let resolvedLiveVideoId = liveStatus.liveVideoId ?? liveFromFeed?.id ?? null;
  let resolvedIsLiveNow = liveStatus.isLiveNow || Boolean(liveFromFeed);
  if (!resolvedIsLiveNow && resolvedLiveVideoId) {
    const liveWatchMeta = await getWatchMetadata(resolvedLiveVideoId);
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

export async function getNewsVideoDeskServer(): Promise<NewsVideoDeskResponse> {
  const now = Date.now();
  if (cachedDesk && cachedDesk.expiresAt > now) {
    return cachedDesk.data;
  }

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

      const result: NewsVideoDeskResponse = {
        provider: "yahoo",
        channels,
        videos: mergedVideos,
        isFallback: mergedVideos.length === 0 && channels.every((c) => !c.liveVideoId),
        timestamp: new Date().toISOString(),
      };

      cachedDesk = {
        data: result,
        expiresAt: Date.now() + VIDEO_DESK_CACHE_TTL_MS,
      };
      return result;
    } finally {
      deskInFlight = null;
    }
  })();

  return deskInFlight;
}

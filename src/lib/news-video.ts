/**
 * Pure parser, validator, dan pencocokan video berita pasar modal Indonesia (YouTube official RSS & live status).
 * Seluruh input XML/HTML diperlakukan sebagai untrusted content dengan sanitasi ketat.
 */

export type NewsVideoChannelId = "idx-channel" | "cnbc-indonesia";

export interface NewsVideoChannelConfig {
  slug: NewsVideoChannelId;
  channelId: string;
  name: string;
  shortName: string;
  handleUrl: string;
  livePageUrl: string;
  feedUrl: string;
}

export const NEWS_VIDEO_CHANNELS: readonly NewsVideoChannelConfig[] = [
  {
    slug: "cnbc-indonesia",
    channelId: "UCGN9JsnkvK05v2lnTI_-uGA",
    name: "CNBC Indonesia",
    shortName: "CNBC ID",
    handleUrl: "https://www.youtube.com/@CNBC_ID",
    livePageUrl: "https://www.youtube.com/channel/UCGN9JsnkvK05v2lnTI_-uGA/live",
    feedUrl: "https://www.youtube.com/feeds/videos.xml?channel_id=UCGN9JsnkvK05v2lnTI_-uGA",
  },
  {
    slug: "idx-channel",
    channelId: "UCQA6NejSxQguRkD3L8eXHzA",
    name: "IDX Channel",
    shortName: "IDX Channel",
    handleUrl: "https://www.youtube.com/@IDXChannel",
    livePageUrl: "https://www.youtube.com/channel/UCQA6NejSxQguRkD3L8eXHzA/live",
    feedUrl: "https://www.youtube.com/feeds/videos.xml?channel_id=UCQA6NejSxQguRkD3L8eXHzA",
  },
];

export interface NewsVideoItem {
  id: string;
  channelId: string;
  channelSlug: NewsVideoChannelId;
  channelName: string;
  title: string;
  description: string;
  publishedAt: string;
  publishedWib: string;
  thumbnailUrl: string;
  watchUrl: string;
  durationSeconds: number | null;
  durationLabel: string | null;
  isLive: boolean;
  matchedTickers: string[];
}

export interface NewsVideoChannelFeed {
  channelSlug: NewsVideoChannelId;
  channelId: string;
  channelName: string;
  livePageUrl: string;
  isLiveNow: boolean;
  liveVideoId: string | null;
  liveTitle: string | null;
  liveThumbnailUrl: string | null;
  videos: NewsVideoItem[];
}

export interface NewsVideoDeskResponse {
  provider: "yahoo" | "illustrative";
  channels: NewsVideoChannelFeed[];
  videos: NewsVideoItem[];
  isFallback: boolean;
  timestamp: string;
}

const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;

const KNOWN_MARKET_TOKENS = [
  "IHSG",
  "BBCA",
  "BBRI",
  "BMRI",
  "BBNI",
  "BRIS",
  "BBTN",
  "BNGA",
  "BDMN",
  "BTPS",
  "ARTO",
  "TLKM",
  "ISAT",
  "EXCL",
  "TOWR",
  "TBIG",
  "ASII",
  "UNTR",
  "ADRO",
  "PTBA",
  "ITMG",
  "HRUM",
  "ANTM",
  "INCO",
  "MDKA",
  "MBMA",
  "NCKL",
  "TINS",
  "MEDC",
  "AKRA",
  "ELSA",
  "PGAS",
  "PGEO",
  "BREN",
  "AMMN",
  "TPIA",
  "BRPT",
  "ICBP",
  "INDF",
  "MYOR",
  "UNVR",
  "KLBF",
  "CPIN",
  "JPFA",
  "AMRT",
  "ACES",
  "MAPI",
  "SMGR",
  "INTP",
  "BSDE",
  "CTRA",
  "PWON",
  "SMRA",
  "JSMR",
  "MIKA",
  "HEAL",
  "SILO",
  "GOTO",
  "BUKA",
  "BELI",
  "EMTK",
  "SCMA",
  "MNCN",
  "INKP",
  "TKIM",
  "CUAN",
  "PTRO",
  "RAJA",
  "PANI",
];

export function isValidYouTubeVideoId(raw: string | null | undefined): raw is string {
  return typeof raw === "string" && YOUTUBE_ID_REGEX.test(raw.trim());
}

export function extractYouTubeIdFromUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      host === "youtu.be" ||
      host.endsWith(".youtube.com") ||
      host === "youtube.com" ||
      host.endsWith(".youtube-nocookie.com") ||
      host === "youtube-nocookie.com"
    ) {
      if (host === "youtu.be") {
        const seg = parsed.pathname.replace(/^\/+/, "").split("/")[0];
        return isValidYouTubeVideoId(seg) ? seg : null;
      }
      const vParam = parsed.searchParams.get("v");
      if (isValidYouTubeVideoId(vParam)) return vParam;

      const embedMatch = parsed.pathname.match(/\/(?:embed|live|shorts|v)\/([a-zA-Z0-9_-]{11})/);
      if (embedMatch && isValidYouTubeVideoId(embedMatch[1])) return embedMatch[1];
    }
  } catch {
    return null;
  }
  return null;
}

export function buildSafeYouTubeEmbedUrl(
  videoId: string,
  options?: {
    autoplay?: boolean;
    muted?: boolean;
    enableJsApi?: boolean;
    origin?: string;
  }
): string {
  if (!isValidYouTubeVideoId(videoId)) return "";
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
    playsinline: "1",
  });
  if (options?.autoplay) params.set("autoplay", "1");
  if (options?.muted) params.set("mute", "1");
  if (options?.enableJsApi !== false) params.set("enablejsapi", "1");
  if (options?.origin) params.set("origin", options.origin);
  return `https://www.youtube-nocookie.com/embed/${videoId}?${params.toString()}`;
}

export function formatVideoDuration(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) {
    return null;
  }
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const pad2 = (n: number) => String(n).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${pad2(mins)}:${pad2(secs)}`;
  }
  return `${mins}:${pad2(secs)}`;
}

export function formatVideoMinutesBadge(seconds: number | null | undefined): string | null {
  const clock = formatVideoDuration(seconds);
  if (!clock) return null;
  const total = Math.floor(seconds!);
  if (total < 60) return `${clock} (1 mnt)`;
  const mins = Math.max(1, Math.round(total / 60));
  return `${clock} · ${mins} mnt`;
}

function decodeXmlEntities(raw: string): string {
  return raw
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) =>
      String.fromCharCode(parseInt(hex, 16) || 32)
    )
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCharCode(parseInt(dec, 10) || 32));
}

function sanitizeXmlText(raw: string): string {
  return decodeXmlEntities(raw)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function readXmlTag(block: string, tagName: string): string {
  const escapedTag = tagName.replace(":", "\\:");
  const match = block.match(new RegExp(`<${escapedTag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escapedTag}>`, "i"));
  return match ? sanitizeXmlText(match[1]) : "";
}

function sanitizeHttpsThumbnail(rawUrl: string, fallbackVideoId: string): string {
  if (rawUrl) {
    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol === "https:") {
        return u.toString();
      }
    } catch {
      // Fallback below
    }
  }
  return `https://i.ytimg.com/vi/${fallbackVideoId}/hqdefault.jpg`;
}

function formatWibTimestamp(isoDate: string): string {
  const d = new Date(isoDate);
  if (isNaN(d.getTime())) return "Terkini";
  return (
    new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "Asia/Jakarta",
    }).format(d) + " WIB"
  );
}

export function extractTickersFromVideoText(title: string, description: string): string[] {
  const combined = `${title} ${description}`.toUpperCase();
  const found: string[] = [];
  for (const token of KNOWN_MARKET_TOKENS) {
    if (new RegExp(`\\b${token}\\b`).test(combined)) {
      found.push(token);
    }
  }
  return found.slice(0, 5);
}

export function parseYouTubeAtomFeed(
  xml: string,
  channel: Pick<NewsVideoChannelConfig, "slug" | "channelId" | "name">
): NewsVideoItem[] {
  if (!xml || typeof xml !== "string") return [];
  const entries = xml.match(/<entry>[\s\S]*?<\/entry>/gi) ?? [];
  const items: NewsVideoItem[] = [];
  const seen = new Set<string>();

  for (const entry of entries) {
    const rawId = readXmlTag(entry, "yt:videoId").trim();
    if (!isValidYouTubeVideoId(rawId) || seen.has(rawId)) continue;
    seen.add(rawId);

    const title = readXmlTag(entry, "title") || readXmlTag(entry, "media:title");
    if (!title) continue;

    const description = readXmlTag(entry, "media:description").slice(0, 260);
    const publishedRaw = readXmlTag(entry, "published") || new Date().toISOString();
    const publishedDate = new Date(publishedRaw);
    const publishedAt = isNaN(publishedDate.getTime())
      ? new Date().toISOString()
      : publishedDate.toISOString();

    const thumbMatch = entry.match(/<media:thumbnail\s+[^>]*url=["']([^"']+)["']/i);
    const thumbnailUrl = sanitizeHttpsThumbnail(thumbMatch?.[1] ?? "", rawId);

    items.push({
      id: rawId,
      channelId: channel.channelId,
      channelSlug: channel.slug,
      channelName: channel.name,
      title,
      description,
      publishedAt,
      publishedWib: formatWibTimestamp(publishedAt),
      thumbnailUrl,
      watchUrl: `https://www.youtube.com/watch?v=${rawId}`,
      durationSeconds: null,
      durationLabel: null,
      isLive: false,
      matchedTickers: extractTickersFromVideoText(title, description),
    });
  }

  return items;
}

export function extractVideoMetadataFromWatchHtml(html: string): {
  durationSeconds: number | null;
  isLive: boolean;
} {
  if (!html || typeof html !== "string") {
    return { durationSeconds: null, isLive: false };
  }
  const isLive =
    /"isLive"\s*:\s*true/i.test(html) || /"isLiveNow"\s*:\s*true/i.test(html);

  const lengthMatch = html.match(/"lengthSeconds"\s*:\s*"(\d+)"/);
  let parsedSeconds = lengthMatch ? parseInt(lengthMatch[1], 10) : NaN;
  if (!Number.isFinite(parsedSeconds) || parsedSeconds <= 0) {
    const approxMatch = html.match(/"approxDurationMs"\s*:\s*"(\d+)"/);
    if (approxMatch) {
      parsedSeconds = Math.round(parseInt(approxMatch[1], 10) / 1000);
    }
  }
  const durationSeconds =
    !isLive && Number.isFinite(parsedSeconds) && parsedSeconds > 0 ? parsedSeconds : null;

  return { durationSeconds, isLive };
}

export function extractChannelLiveStatusFromHtml(html: string): {
  isLiveNow: boolean;
  liveVideoId: string | null;
  liveTitle: string | null;
} {
  if (!html || typeof html !== "string") {
    return { isLiveNow: false, liveVideoId: null, liveTitle: null };
  }

  const isLiveNow =
    /"isLiveNow"\s*:\s*true/i.test(html) ||
    (/"isLive"\s*:\s*true/i.test(html) && /"isLiveContent"\s*:\s*true/i.test(html));

  const videoIdMatch = html.match(/"videoId"\s*:\s*"([a-zA-Z0-9_-]{11})"/);
  const candidateId = videoIdMatch?.[1] ?? null;
  const liveVideoId = isValidYouTubeVideoId(candidateId) ? candidateId : null;

  const titleMatch = html.match(/<meta\s+(?:name|property)=["'](?:og:title|title)["']\s+content=["']([^"']+)["']/i);
  const liveTitle = titleMatch ? sanitizeXmlText(titleMatch[1]).replace(/\s*-\s*YouTube$/i, "") : null;

  return { isLiveNow, liveVideoId, liveTitle };
}

/**
 * Mengurutkan video agar yang relevan dengan berita aktif/emiten naik, serta memberi
 * flag kecocokan berita bila ada artikel RSS di layar yang berhubungan atau menyertakan video.
 */
export const YOUTUBE_READY_TIMEOUT_MS = 8_000;

export function describeYouTubeEmbedError(errorCode?: number | null): string {
  if (errorCode === 101 || errorCode === 150) {
    return "Pemilik saluran menonaktifkan pemutaran sematan untuk video ini.";
  }
  if (errorCode === 100) {
    return "Video tidak ditemukan atau sedang bersifat privat.";
  }
  if (errorCode === 2 || errorCode === 5) {
    return "Pemutar video YouTube mengalami gangguan teknis sementara.";
  }
  return "Pemutar YouTube tidak merespons (kemungkinan diblokir ekstensi browser atau jaringan).";
}

export function matchVideosToNewsContext(
  videos: readonly NewsVideoItem[],
  newsItems: readonly { id: string; title: string; link: string; tickers: readonly string[] }[]
): {
  directArticleVideos: NewsVideoItem[];
  relatedByVideoId: Map<string, string>;
} {
  const relatedByVideoId = new Map<string, string>();
  const directArticleVideos: NewsVideoItem[] = [];
  const seenDirect = new Set<string>();

  for (const article of newsItems) {
    const ytId = extractYouTubeIdFromUrl(article.link);
    if (ytId && !seenDirect.has(ytId)) {
      seenDirect.add(ytId);
      directArticleVideos.push({
        id: ytId,
        channelId: "article",
        channelSlug: "cnbc-indonesia",
        channelName: "Video Artikel",
        title: article.title,
        description: "",
        publishedAt: new Date().toISOString(),
        publishedWib: "Artikel",
        thumbnailUrl: `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${ytId}`,
        durationSeconds: null,
        durationLabel: null,
        isLive: false,
        matchedTickers: [...article.tickers].slice(0, 4),
      });
    }
  }

  for (const video of videos) {
    if (video.matchedTickers.length > 0) {
      const hit = newsItems.find((n) =>
        n.tickers.some((t) => video.matchedTickers.includes(t))
      );
      if (hit) {
        relatedByVideoId.set(video.id, hit.title);
        continue;
      }
    }

    const vWords = video.title
      .toLowerCase()
      .split(/\W+/)
      .filter((w) => w.length >= 4 && !/^(yang|dengan|untuk|dari|akan|pada|atau|hari|cnbc|channel|indonesia)$/.test(w));

    if (vWords.length >= 2) {
      const hit = newsItems.find((n) => {
        const tLower = n.title.toLowerCase();
        let overlap = 0;
        for (const w of vWords) {
          if (tLower.includes(w)) overlap += 1;
        }
        return overlap >= 2;
      });
      if (hit) {
        relatedByVideoId.set(video.id, hit.title);
      }
    }
  }

  return { directArticleVideos, relatedByVideoId };
}

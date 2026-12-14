import { describe, expect, it } from "vitest";
import {
  buildSafeYouTubeEmbedUrl,
  describeYouTubeEmbedError,
  extractChannelLiveStatusFromHtml,
  extractVideoMetadataFromWatchHtml,
  extractYouTubeIdFromUrl,
  formatVideoDuration,
  formatVideoMinutesBadge,
  isValidYouTubeVideoId,
  matchVideosToNewsContext,
  parseYouTubeAtomFeed,
  YOUTUBE_READY_TIMEOUT_MS,
} from "@/lib/news-video";

const SAMPLE_ATOM_XML = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
  <entry>
    <yt:videoId>uU4D4hPtgYU</yt:videoId>
    <title>IHSG Menguat &amp; Saham BBCA Diburu Asing &lt;script&gt;alert(1)&lt;/script&gt;</title>
    <published>2026-12-07T03:00:00+00:00</published>
    <media:group>
      <media:thumbnail url="https://i2.ytimg.com/vi/uU4D4hPtgYU/hqdefault.jpg" />
      <media:description>Ulasan penutupan IHSG dan akumulasi BBCA sesi II.</media:description>
    </media:group>
  </entry>
  <entry>
    <yt:videoId>INVALID_ID</yt:videoId>
    <title>Entry rusak</title>
  </entry>
</feed>`;

describe("news-video parser, validator, and context matcher", () => {
  it("validates YouTube video IDs and extracts safe IDs from URLs", () => {
    expect(isValidYouTubeVideoId("EiSeAW10CEA")).toBe(true);
    expect(isValidYouTubeVideoId("bad")).toBe(false);
    expect(isValidYouTubeVideoId("../evil")).toBe(false);

    expect(extractYouTubeIdFromUrl("https://www.youtube.com/watch?v=uU4D4hPtgYU")).toBe(
      "uU4D4hPtgYU"
    );
    expect(extractYouTubeIdFromUrl("https://youtu.be/ep2uuAtnP0g?t=15")).toBe("ep2uuAtnP0g");
    expect(extractYouTubeIdFromUrl("https://www.youtube-nocookie.com/embed/EiSeAW10CEA")).toBe(
      "EiSeAW10CEA"
    );
    expect(extractYouTubeIdFromUrl("https://evil.example.com/watch?v=uU4D4hPtgYU")).toBeNull();
  });

  it("builds privacy-safe youtube-nocookie embed URLs with autoplay/mute flags", () => {
    const mutedAuto = buildSafeYouTubeEmbedUrl("uU4D4hPtgYU", {
      autoplay: true,
      muted: true,
    });
    expect(mutedAuto).toContain("https://www.youtube-nocookie.com/embed/uU4D4hPtgYU");
    expect(mutedAuto).toContain("autoplay=1");
    expect(mutedAuto).toContain("mute=1");
    expect(mutedAuto).toContain("enablejsapi=1");

    expect(buildSafeYouTubeEmbedUrl("invalid")).toBe("");
  });

  it("formats video durations cleanly into clock & minute badges", () => {
    expect(formatVideoDuration(734)).toBe("12:14");
    expect(formatVideoDuration(3725)).toBe("1:02:05");
    expect(formatVideoDuration(0)).toBeNull();
    expect(formatVideoDuration(null)).toBeNull();

    expect(formatVideoMinutesBadge(734)).toBe("12:14 · 12 mnt");
    expect(formatVideoMinutesBadge(45)).toBe("0:45 (1 mnt)");
  });

  it("parses Atom XML safely, strips unsafe tags, and detects IDX tickers", () => {
    const parsed = parseYouTubeAtomFeed(SAMPLE_ATOM_XML, {
      slug: "cnbc-indonesia",
      channelId: "UCGN9JsnkvK05v2lnTI_-uGA",
      name: "CNBC Indonesia",
    });

    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe("uU4D4hPtgYU");
    expect(parsed[0].title).not.toContain("<script>");
    expect(parsed[0].matchedTickers).toEqual(["IHSG", "BBCA"]);
    expect(parsed[0].thumbnailUrl).toBe("https://i2.ytimg.com/vi/uU4D4hPtgYU/hqdefault.jpg");
  });

  it("extracts durationSeconds and live status flags accurately", () => {
    const recorded = extractVideoMetadataFromWatchHtml(
      '{"videoDetails":{"lengthSeconds":"734","isLive":false}}'
    );
    expect(recorded).toEqual({ durationSeconds: 734, isLive: false });

    const liveWatch = extractVideoMetadataFromWatchHtml(
      '{"videoDetails":{"lengthSeconds":"0","isLive":true}}'
    );
    expect(liveWatch).toEqual({ durationSeconds: null, isLive: true });

    const liveChannel = extractChannelLiveStatusFromHtml(
      '<meta property="og:title" content="CNBC Indonesia Live TV - YouTube">{"videoId":"EiSeAW10CEA","isLiveNow":true}'
    );
    expect(liveChannel).toEqual({
      isLiveNow: true,
      liveVideoId: "EiSeAW10CEA",
      liveTitle: "CNBC Indonesia Live TV",
    });
  });

  it("matches direct YouTube news links and correlates stories with video clips", () => {
    const clips = parseYouTubeAtomFeed(SAMPLE_ATOM_XML, {
      slug: "cnbc-indonesia",
      channelId: "UCGN9JsnkvK05v2lnTI_-uGA",
      name: "CNBC Indonesia",
    });

    const match = matchVideosToNewsContext(clips, [
      {
        id: "n1",
        title: "Bank BCA Catat Pertumbuhan Kredit Solid",
        link: "https://www.cnbcindonesia.com/market/berita-bbca",
        tickers: ["BBCA"],
      },
      {
        id: "n2",
        title: "Cuplikan Wawancara Emiten",
        link: "https://youtu.be/ep2uuAtnP0g",
        tickers: ["BMRI"],
      },
    ]);

    expect(match.directArticleVideos).toHaveLength(1);
    expect(match.directArticleVideos[0].id).toBe("ep2uuAtnP0g");
    expect(match.relatedByVideoId.get("uU4D4hPtgYU")).toBe(
      "Bank BCA Catat Pertumbuhan Kredit Solid"
    );
  });

  it("exposes YouTube onReady timeout constant and human-friendly Indonesian error descriptions", () => {
    expect(YOUTUBE_READY_TIMEOUT_MS).toBe(8_000);
    expect(describeYouTubeEmbedError(101)).toContain("menonaktifkan pemutaran sematan");
    expect(describeYouTubeEmbedError(150)).toContain("menonaktifkan pemutaran sematan");
    expect(describeYouTubeEmbedError(100)).toContain("tidak ditemukan");
    expect(describeYouTubeEmbedError(2)).toContain("gangguan teknis");
    expect(describeYouTubeEmbedError(null)).toContain("tidak merespons");
  });
});

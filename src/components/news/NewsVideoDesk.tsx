"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  ExternalLink,
  Pause,
  Pin,
  Play,
  Radio,
  RefreshCw,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import type { LiveMarketNewsItem } from "@/types/market";
import { getNewsVideoDesk, type MarketProvider } from "@/lib/market-data";
import type { NewsPublisherGroup } from "@/lib/news-brief";
import {
  buildSafeYouTubeEmbedUrl,
  describeYouTubeEmbedError,
  formatVideoDuration,
  formatVideoMinutesBadge,
  matchVideosToNewsContext,
  YOUTUBE_READY_TIMEOUT_MS,
  type NewsVideoChannelId,
  type NewsVideoDeskResponse,
  type NewsVideoItem,
} from "@/lib/news-video";
import { isDocumentHidden, subscribeDocumentVisible } from "@/lib/polling-visibility";
import { EASE_PREMIUM } from "./newsMotion";

interface NewsVideoDeskProps {
  provider: MarketProvider;
  publisherGroup: NewsPublisherGroup;
  liveNewsItems: LiveMarketNewsItem[];
  watchlistSet: ReadonlySet<string>;
  mode?: "spotlight" | "archive";
  onOpenArchive?: () => void;
  onCloseArchive?: () => void;
  onSelectStockFromNews?: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
}

const DEFAULT_UNMUTED_VOLUME = 75;
const RING_SIZE = 44;
const RING_STROKE = 2.2;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function sendYouTubeCommand(
  iframe: HTMLIFrameElement | null,
  isReady: boolean,
  func: string,
  args: unknown[] = []
) {
  if (!isReady || !iframe?.contentWindow) return;
  try {
    iframe.contentWindow.postMessage(
      JSON.stringify({ event: "command", func, args }),
      "https://www.youtube-nocookie.com"
    );
  } catch {
    // Abaikan noise jika iframe sedang navigasi ulang
  }
}

export const NewsVideoDesk: React.FC<NewsVideoDeskProps> = ({
  provider,
  publisherGroup,
  liveNewsItems,
  watchlistSet,
  mode = "spotlight",
  onOpenArchive,
  onCloseArchive,
  onSelectStockFromNews,
}) => {
  const shouldReduceMotion = useReducedMotion() ?? false;
  const { canvasWorkspace, pinVideoToCanvas } = useUserCloudData();
  const [pinnedVideoId, setPinnedVideoId] = useState<string | null>(null);
  const containerRef = useRef<HTMLElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const isIframeLoadedRef = useRef<boolean>(false);

  const [fetchState, setFetchState] = useState<{
    loaded: boolean;
    desk: NewsVideoDeskResponse | null;
  }>({
    loaded: false,
    desk: null,
  });

  const [activeTab, setActiveTab] = useState<"videos" | "live">("videos");
  const [selectedChannelPref, setSelectedChannelPref] =
    useState<NewsVideoChannelId>("cnbc-indonesia");
  const [archiveChannelFilter, setArchiveChannelFilter] = useState<
    "ALL" | NewsVideoChannelId
  >("ALL");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);

  // Video berita: auto-play muted dulu.
  // Livestream / klik manual / klik speaker: langsung bersuara dengan volume default 75%.
  const [isMuted, setIsMuted] = useState<boolean>(true);
  const [volume, setVolume] = useState<number>(DEFAULT_UNMUTED_VOLUME);
  const [liveActivated, setLiveActivated] = useState<boolean>(false);
  const [userPausedAutoPlay, setUserPausedAutoPlay] = useState<boolean>(false);
  const [hasApproachedViewport, setHasApproachedViewport] = useState<boolean>(
    mode === "archive"
  );
  const [isInViewport, setIsInViewport] = useState<boolean>(mode === "archive");
  const [isSpeakerHovered, setIsSpeakerHovered] = useState<boolean>(false);

  const [playerDurations, setPlayerDurations] = useState<Record<string, number>>({});
  const [playbackProgress, setPlaybackProgress] = useState<{
    videoId: string;
    ratio: number;
  }>({ videoId: "", ratio: 0 });
  const [retryNonce, setRetryNonce] = useState<number>(0);
  const [embedStatus, setEmbedStatus] = useState<{
    key: string;
    status: "ready" | "timed_out" | "error";
    errorCode: number | null;
  } | null>(null);

  useEffect(() => {
    if (provider !== "yahoo") return;
    let cancelled = false;
    const controller = new AbortController();

    void getNewsVideoDesk(controller.signal).then((data) => {
      if (!cancelled) {
        setFetchState({ loaded: true, desk: data });
      }
    });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [provider]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      return;
    }

    const approachObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setHasApproachedViewport(true);
          approachObserver.disconnect();
        }
      },
      { rootMargin: "220px 0px" }
    );
    approachObserver.observe(el);

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const visible = entries.some(
          (e) => e.isIntersecting && e.intersectionRatio >= 0.25
        );
        setIsInViewport(visible);
      },
      { threshold: [0, 0.25, 0.6] }
    );
    activeObserver.observe(el);

    return () => {
      approachObserver.disconnect();
      activeObserver.disconnect();
    };
  }, []);

  const effectiveChannelSlug: NewsVideoChannelId =
    publisherGroup === "CNBC" ? "cnbc-indonesia" : selectedChannelPref;

  const desk = fetchState.desk;
  const channels = useMemo(() => desk?.channels ?? [], [desk]);

  const activeChannel = useMemo(() => {
    if (channels.length === 0) return null;
    return channels.find((c) => c.channelSlug === effectiveChannelSlug) ?? channels[0];
  }, [channels, effectiveChannelSlug]);

  const contextMatches = useMemo(() => {
    const baseVideos = desk?.videos ?? [];
    return matchVideosToNewsContext(baseVideos, liveNewsItems);
  }, [desk, liveNewsItems]);

  const queueVideos = useMemo(() => {
    const rawPool = [...contextMatches.directArticleVideos, ...(desk?.videos ?? [])];
    const filteredByChannel =
      publisherGroup === "CNBC"
        ? rawPool.filter((v) => v.channelSlug === "cnbc-indonesia")
        : rawPool;

    const seen = new Set<string>();
    const nonLiveFirst: NewsVideoItem[] = [];
    const liveLast: NewsVideoItem[] = [];
    for (const item of filteredByChannel) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (item.isLive) liveLast.push(item);
      else nonLiveFirst.push(item);
    }
    return [...nonLiveFirst, ...liveLast];
  }, [contextMatches.directArticleVideos, desk, publisherGroup]);

  const activeClip = useMemo(() => {
    if (queueVideos.length === 0) return null;
    if (selectedClipId) {
      const matched = queueVideos.find((v) => v.id === selectedClipId);
      if (matched) return matched;
    }
    return queueVideos[0];
  }, [queueVideos, selectedClipId]);

  const companionClips = useMemo(() => {
    return queueVideos
      .filter((v) => v.id !== activeClip?.id)
      .slice(0, 2);
  }, [queueVideos, activeClip?.id]);

  const archiveFilteredVideos = useMemo(() => {
    if (archiveChannelFilter === "ALL") return queueVideos;
    return queueVideos.filter((v) => v.channelSlug === archiveChannelFilter);
  }, [queueVideos, archiveChannelFilter]);

  const stageVideoId =
    activeTab === "live"
      ? activeChannel?.liveVideoId ?? activeClip?.id ?? null
      : activeClip?.id ?? activeChannel?.liveVideoId ?? null;

  const stageIsLive =
    activeTab === "live"
      ? Boolean(activeChannel?.isLiveNow)
      : Boolean(activeClip?.isLive);

  const stageTitle =
    activeTab === "live"
      ? activeChannel?.liveTitle || activeChannel?.channelName || "Siaran Pasar"
      : activeClip?.title || activeChannel?.liveTitle || "Video Berita Pasar";

  const stageChannelName =
    activeTab === "live"
      ? activeChannel?.channelName ?? "IDX / CNBC"
      : activeClip?.channelName ?? activeChannel?.channelName ?? "Video Pasar";

  const stageDescription = useMemo(() => {
    if (activeTab === "live") {
      return activeChannel?.isLiveNow
        ? `Siaran langsung liputan perdagangan saham BEI, indeks sektoral, dan berita makro dari studio ${stageChannelName}.`
        : `Siaran terkini dari ${stageChannelName}. Klik putar untuk menyimak liputan pasar terbaru.`;
    }
    if (!activeClip) return "";
    const related = contextMatches.relatedByVideoId.get(activeClip.id);
    if (related) return `Terkait berita: ${related}`;
    if (activeClip.description) return activeClip.description;
    return `Liputan video pasar modal & ekonomi terkini dari ${stageChannelName}.`;
  }, [activeTab, activeChannel, stageChannelName, activeClip, contextMatches]);

  const stagePublishedLabel =
    activeTab === "live"
      ? stageIsLive
        ? "SIARAN LANGSUNG"
        : "TERKINI"
      : activeClip?.publishedWib ?? "TERKINI";

  const stageDurationSeconds = useMemo(() => {
    if (stageIsLive || !stageVideoId) return null;
    if (playerDurations[stageVideoId] && playerDurations[stageVideoId] > 0) {
      return playerDurations[stageVideoId];
    }
    return activeClip?.durationSeconds ?? null;
  }, [stageIsLive, stageVideoId, playerDurations, activeClip]);

  const stageDurationBadge = stageIsLive
    ? null
    : formatVideoMinutesBadge(stageDurationSeconds);

  const stageWatchUrl = stageVideoId
    ? `https://www.youtube.com/watch?v=${stageVideoId}`
    : activeChannel?.livePageUrl ?? "https://www.youtube.com/@CNBC_ID";

  const shouldMountIframe =
    Boolean(stageVideoId) &&
    (activeTab === "live"
      ? liveActivated
      : hasApproachedViewport || Boolean(selectedClipId));

  const embedSrc = useMemo(() => {
    if (!stageVideoId || !shouldMountIframe) return "";
    const shouldAutoplay =
      activeTab === "live"
        ? liveActivated
        : !shouldReduceMotion && !userPausedAutoPlay;
    return buildSafeYouTubeEmbedUrl(stageVideoId, {
      autoplay: shouldAutoplay,
      muted: activeTab === "videos" ? isMuted : false,
      enableJsApi: true,
    });
  }, [
    stageVideoId,
    shouldMountIframe,
    activeTab,
    liveActivated,
    shouldReduceMotion,
    userPausedAutoPlay,
    isMuted,
  ]);

  const activeRequestKey = shouldMountIframe && embedSrc ? `${embedSrc}#r=${retryNonce}` : "";
  const effectiveEmbedStatus: "idle" | "loading" | "ready" | "timed_out" | "error" =
    !activeRequestKey
      ? "idle"
      : embedStatus?.key === activeRequestKey
        ? embedStatus.status
        : "loading";
  const activeEmbedErrorCode =
    embedStatus?.key === activeRequestKey ? embedStatus.errorCode : null;

  // Reset iframe readiness saat sumber video berubah agar tidak postMessage ke about:blank
  useEffect(() => {
    isIframeLoadedRef.current = false;
  }, [activeRequestKey]);

  const isMutedRef = useRef(isMuted);
  const volumeRef = useRef(volume);
  const stageVideoIdRef = useRef(stageVideoId);
  const activeRequestKeyRef = useRef(activeRequestKey);
  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);
  useEffect(() => {
    stageVideoIdRef.current = stageVideoId;
  }, [stageVideoId]);
  useEffect(() => {
    activeRequestKeyRef.current = activeRequestKey;
  }, [activeRequestKey]);

  useEffect(() => {
    if (!activeRequestKey || effectiveEmbedStatus !== "loading") return;

    let timer: number | null = null;
    const armTimer = () => {
      if (timer !== null || isDocumentHidden()) return;
      timer = window.setTimeout(() => {
        setEmbedStatus((prev) => {
          if (prev?.key === activeRequestKey && prev.status === "ready") return prev;
          return { key: activeRequestKey, status: "timed_out", errorCode: null };
        });
      }, YOUTUBE_READY_TIMEOUT_MS);
    };

    armTimer();
    const unsubVisible = subscribeDocumentVisible(armTimer);
    return () => {
      if (timer !== null) window.clearTimeout(timer);
      unsubVisible();
    };
  }, [activeRequestKey, effectiveEmbedStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        event.origin !== "https://www.youtube-nocookie.com" &&
        event.origin !== "https://www.youtube.com"
      ) {
        return;
      }
      if (typeof event.data !== "string") return;
      try {
        const payload = JSON.parse(event.data) as {
          event?: string;
          info?:
            | number
            | { duration?: number; currentTime?: number; playerState?: number };
        };
        const reqKey = activeRequestKeyRef.current;

        if (payload.event === "onReady") {
          isIframeLoadedRef.current = true;
          if (reqKey) {
            setEmbedStatus({ key: reqKey, status: "ready", errorCode: null });
          }
          sendYouTubeCommand(iframeRef.current, true, "setVolume", [volumeRef.current]);
          sendYouTubeCommand(
            iframeRef.current,
            true,
            isMutedRef.current ? "mute" : "unMute"
          );
        } else if (payload.event === "onError") {
          const errorCode = typeof payload.info === "number" ? payload.info : null;
          if (reqKey) {
            setEmbedStatus({ key: reqKey, status: "error", errorCode });
          }
        } else if (
          payload.event === "infoDelivery" &&
          payload.info &&
          typeof payload.info === "object"
        ) {
          if (reqKey) {
            setEmbedStatus((prev) =>
              prev?.key === reqKey && prev.status === "ready"
                ? prev
                : { key: reqKey, status: "ready", errorCode: null }
            );
          }
          const vid = stageVideoIdRef.current;
          const dur = payload.info.duration ? Math.floor(payload.info.duration) : 0;
          if (vid && dur > 0 && dur < 36_000) {
            setPlayerDurations((prev) =>
              prev[vid] === dur ? prev : { ...prev, [vid]: dur }
            );
          }
          if (
            vid &&
            dur > 0 &&
            typeof payload.info.currentTime === "number" &&
            Number.isFinite(payload.info.currentTime)
          ) {
            const nextRatio = Math.max(0, Math.min(1, payload.info.currentTime / dur));
            setPlaybackProgress({ videoId: vid, ratio: nextRatio });
          }
        }
      } catch {
        // Abaikan pesan non-JSON
      }
    };

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (!shouldMountIframe) return;

    const handleVisibility = () => {
      if (!isIframeLoadedRef.current) return;
      if (document.hidden) {
        sendYouTubeCommand(iframeRef.current, true, "pauseVideo");
      } else if (isInViewport && !userPausedAutoPlay && !shouldReduceMotion) {
        sendYouTubeCommand(iframeRef.current, true, "playVideo");
      }
    };

    if (isIframeLoadedRef.current) {
      if (!isInViewport || document.hidden) {
        sendYouTubeCommand(iframeRef.current, true, "pauseVideo");
      } else if (activeTab === "videos" && !userPausedAutoPlay && !shouldReduceMotion) {
        sendYouTubeCommand(iframeRef.current, true, "playVideo");
      }
    }

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [
    isInViewport,
    shouldMountIframe,
    activeTab,
    userPausedAutoPlay,
    shouldReduceMotion,
  ]);

  const handleToggleSpeaker = useCallback(() => {
    setIsMuted((prev) => {
      const nextMuted = !prev;
      const targetVol = volume > 0 ? volume : DEFAULT_UNMUTED_VOLUME;
      if (!nextMuted && volume === 0) {
        setVolume(DEFAULT_UNMUTED_VOLUME);
      }
      if (nextMuted) {
        sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "mute");
      } else {
        sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "unMute");
        sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "setVolume", [
          targetVol,
        ]);
      }
      return nextMuted;
    });
  }, [volume]);

  const handleVolumeSliderChange = useCallback((nextVal: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(nextVal)));
    setVolume(clamped);
    if (clamped === 0) {
      setIsMuted(true);
      sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "mute");
    } else {
      setIsMuted(false);
      sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "unMute");
      sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "setVolume", [
        clamped,
      ]);
    }
  }, []);

  const handleActivateLiveWithSound = useCallback((slug: NewsVideoChannelId) => {
    setSelectedChannelPref(slug);
    setActiveTab("live");
    setLiveActivated(true);
    setUserPausedAutoPlay(false);
    setIsMuted(false);
    setVolume(DEFAULT_UNMUTED_VOLUME);
    sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "unMute");
    sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "setVolume", [
      DEFAULT_UNMUTED_VOLUME,
    ]);
  }, []);

  const handleSelectQueueClip = useCallback((video: NewsVideoItem) => {
    setSelectedClipId(video.id);
    setActiveTab("videos");
    setUserPausedAutoPlay(false);
    setIsMuted(false);
    setVolume(DEFAULT_UNMUTED_VOLUME);
    sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "unMute");
    sendYouTubeCommand(iframeRef.current, isIframeLoadedRef.current, "setVolume", [
      DEFAULT_UNMUTED_VOLUME,
    ]);
  }, []);

  const handleTogglePlayPause = useCallback(() => {
    if (activeTab === "live" && !liveActivated) {
      handleActivateLiveWithSound(effectiveChannelSlug);
      return;
    }
    setUserPausedAutoPlay((prev) => {
      const nextPaused = !prev;
      sendYouTubeCommand(
        iframeRef.current,
        isIframeLoadedRef.current,
        nextPaused ? "pauseVideo" : "playVideo"
      );
      return nextPaused;
    });
  }, [activeTab, liveActivated, effectiveChannelSlug, handleActivateLiveWithSound]);

  const handleRetryEmbed = useCallback(() => {
    isIframeLoadedRef.current = false;
    setRetryNonce((n) => n + 1);
  }, []);

  const handleIframeLoad = useCallback(() => {
    const frame = iframeRef.current;
    if (!frame?.contentWindow) return;
    isIframeLoadedRef.current = true;
    try {
      frame.contentWindow.postMessage(
        JSON.stringify({ event: "listening", id: "stocksense-video" }),
        "https://www.youtube-nocookie.com"
      );
      sendYouTubeCommand(frame, true, "setVolume", [volumeRef.current]);
      sendYouTubeCommand(frame, true, isMutedRef.current ? "mute" : "unMute");
    } catch {
      // Abaikan cross-origin sebelum siap
    }
  }, []);

  const handleIframeError = useCallback(() => {
    const reqKey = activeRequestKeyRef.current;
    if (reqKey) {
      setEmbedStatus({ key: reqKey, status: "error", errorCode: null });
    }
  }, []);

  if (provider !== "yahoo") return null;
  if (mode === "spotlight" && publisherGroup !== "ALL" && publisherGroup !== "CNBC") {
    return null;
  }

  const activeProgressRatio =
    stageVideoId && playbackProgress.videoId === stageVideoId
      ? playbackProgress.ratio
      : 0;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - activeProgressRatio);
  const isPlayingNow =
    shouldMountIframe && !userPausedAutoPlay && (activeTab === "videos" || liveActivated);

  return (
    <section
      ref={containerRef}
      aria-label="Sorotan video pasar dan siaran langsung"
      className="py-2 space-y-6"
    >
      {/* 1. Double Hairline Dotted Rules + Centered FT SPOTLIGHT Header */}
      <div className="space-y-3">
        <div className="border-t border-b border-dotted border-[#BEB9AF] h-[3px]" />

        <div className="flex flex-wrap items-center justify-between gap-3 px-0.5">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="font-bold tracking-[0.12em] text-[#1E7B85]">01 /</span>
            {mode === "archive" && onCloseArchive && (
              <button
                type="button"
                onClick={onCloseArchive}
                className="inline-flex items-center gap-1 text-[#5A6068] hover:text-[#1D1F23] font-sans font-medium transition"
              >
                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                <span>Kembali ke Berita</span>
              </button>
            )}
          </div>

          <span className="font-sans text-[11px] font-bold tracking-[0.24em] text-[#1D1F23] uppercase">
            {activeTab === "live" ? "SIARAN LANGSUNG PASAR" : "SPOTLIGHT"}
          </span>

          {/* Editorial Livestream Wire Switcher (Tanpa pill box AI) */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-sans">
            <button
              type="button"
              onClick={() => setActiveTab("videos")}
              className={`pb-0.5 border-b-2 transition-colors ${
                activeTab === "videos"
                  ? "border-[#1D1F23] text-[#1D1F23] font-semibold"
                  : "border-transparent text-[#676E7E] hover:text-[#1D1F23]"
              }`}
            >
              Video Berita
            </button>

            {channels.map((ch) => {
              const isSelectedLive =
                activeTab === "live" && activeChannel?.channelSlug === ch.channelSlug;
              return (
                <button
                  key={ch.channelSlug}
                  type="button"
                  onClick={() => handleActivateLiveWithSound(ch.channelSlug)}
                  className={`inline-flex items-center gap-1.5 pb-0.5 border-b-2 transition-colors ${
                    isSelectedLive
                      ? "border-[#990F3D] text-[#1D1F23] font-semibold"
                      : "border-transparent text-[#676E7E] hover:text-[#1D1F23]"
                  }`}
                  title={`Putar siaran ${ch.channelName} dengan suara default 75%`}
                >
                  {ch.isLiveNow ? (
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full bg-[#990F3D] animate-pulse"
                    />
                  ) : (
                    <Radio className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                  )}
                  <span>{ch.channelName}</span>
                  {ch.isLiveNow && (
                    <span className="font-mono text-[9.5px] font-bold tracking-wider text-[#990F3D]">
                      LIVE
                    </span>
                  )}
                  {/* 3-bar Audio Equalizer saat suara Live aktif */}
                  {isSelectedLive && !isMuted && !shouldReduceMotion && (
                    <span className="inline-flex items-end gap-[2px] h-2.5 ml-0.5" aria-hidden="true">
                      <span className="w-[2px] bg-[#990F3D] animate-[pulse_0.8s_ease-in-out_infinite] h-2" />
                      <span className="w-[2px] bg-[#990F3D] animate-[pulse_0.55s_ease-in-out_infinite] h-2.5" />
                      <span className="w-[2px] bg-[#990F3D] animate-[pulse_0.95s_ease-in-out_infinite] h-1.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <div className="border-t border-dotted border-[#BEB9AF]" />
      </div>

      {/* 2. Stage Utama FT Spotlight 3 - 6 - 3 */}
      {!fetchState.loaded ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center py-4 animate-pulse">
          <div className="lg:col-span-3 space-y-3">
            <div className="h-3 w-24 bg-[#E9E8E2]" />
            <div className="h-7 w-full bg-[#E3E2DA]" />
            <div className="h-7 w-4/5 bg-[#E3E2DA]" />
            <div className="h-4 w-full bg-[#EFEFEA]" />
          </div>
          <div className="lg:col-span-6 aspect-video bg-[#E9E8E2]" />
          <div className="lg:col-span-3 space-y-3 lg:border-l lg:border-[#D5D7DC] lg:pl-6">
            <div className="aspect-video bg-[#E9E8E2]" />
            <div className="h-4 w-3/4 bg-[#E3E2DA]" />
          </div>
        </div>
      ) : !stageVideoId && queueVideos.length === 0 ? (
        <div className="py-8 text-center text-xs text-[#676E7E] border-b border-dotted border-[#BEB9AF]">
          <p className="font-serif font-semibold text-sm text-[#1D1F23]">
            Siaran video sedang tidak tersedia saat ini.
          </p>
          <p className="mt-1">
            Tonton langsung via{" "}
            <a
              href="https://www.youtube.com/@CNBC_ID/live"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1E7B85] underline font-medium"
            >
              CNBC Indonesia
            </a>{" "}
            atau{" "}
            <a
              href="https://www.youtube.com/@IDXChannel/live"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1E7B85] underline font-medium"
            >
              IDX Channel
            </a>
            .
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center py-1">
          {/* KOLOM KIRI (3 Col): Kicker, Judul Serif Tajam, Deck & Durasi / Timestamp */}
          <div className="lg:col-span-3 order-2 lg:order-1">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${stageVideoId}-${activeTab}`}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
                transition={{ duration: 0.22, ease: EASE_PREMIUM }}
                className="space-y-2.5 lg:text-center px-1"
              >
                <div className="flex flex-wrap items-center lg:justify-center gap-2 text-[11px] font-semibold text-[#990F3D]">
                  <span>{stageChannelName}</span>
                  {stageIsLive && (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider">
                      <Radio className="w-3 h-3 animate-pulse" aria-hidden="true" />
                      <span>LIVE</span>
                    </span>
                  )}
                </div>

                <h3 className="font-serif font-bold text-xl sm:text-[22px] leading-[1.2] text-[#1D1F23] tracking-[-0.01em]">
                  <a
                    href={stageWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="editorial-link-sweep hover:text-[#1E7B85] transition-colors"
                  >
                    {stageTitle}
                  </a>
                </h3>

                <p className="text-[13px] text-[#4E5563] leading-relaxed line-clamp-3">
                  {stageDescription}
                </p>

                <div className="pt-1 flex flex-wrap items-center lg:justify-center gap-x-2.5 gap-y-1 text-[10.5px] font-mono uppercase tracking-[0.06em] text-[#676E7E] tnum">
                  <span>{stagePublishedLabel}</span>
                  {stageDurationBadge && (
                    <>
                      <span>&bull;</span>
                      <span className="inline-flex items-center gap-1 text-[#1D1F23] font-semibold">
                        <Clock className="w-3 h-3 text-[#1E7B85]" aria-hidden="true" />
                        <span>{stageDurationBadge}</span>
                      </span>
                    </>
                  )}
                </div>

                {activeClip && activeClip.matchedTickers.length > 0 && onSelectStockFromNews && (
                  <div className="pt-1 flex flex-wrap items-center lg:justify-center gap-1.5">
                    {activeClip.matchedTickers
                      .filter((t) => /^[A-Z]{4}$/.test(t) && t !== "IHSG")
                      .slice(0, 3)
                      .map((ticker) => (
                        <button
                          key={ticker}
                          type="button"
                          onClick={() =>
                            onSelectStockFromNews(ticker, activeClip.id, activeClip.title)
                          }
                          className={`px-1.5 py-0.5 text-[10px] font-mono font-semibold border transition ${
                            watchlistSet.has(ticker)
                              ? "bg-[#1E7B85] border-[#1E7B85] text-white"
                              : "bg-[#FBFBFA] border-[#D5D7DC] text-[#1D1F23] hover:border-[#1E7B85]"
                          }`}
                        >
                          {ticker}
                        </button>
                      ))}
                  </div>
                )}

                {stageVideoId && (() => {
                  const activeBoard =
                    canvasWorkspace?.boards.find((b) => b.id === canvasWorkspace.activeBoardId) ??
                    canvasWorkspace?.boards[0];
                  const isStageVideoPinned =
                    pinnedVideoId === stageVideoId ||
                    Boolean(
                      activeBoard?.nodes.some(
                        (n) => n.type === "video" && n.videoId === stageVideoId
                      )
                    );
                  return (
                    <div className="pt-1.5 flex lg:justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          pinVideoToCanvas({
                            id: stageVideoId,
                            channelId: activeClip?.channelId ?? activeChannel?.channelId ?? "",
                            channelSlug:
                              activeClip?.channelSlug ??
                              activeChannel?.channelSlug ??
                              "cnbc-indonesia",
                            channelName: stageChannelName,
                            title: stageTitle,
                            description: stageDescription,
                            publishedAt: activeClip?.publishedAt ?? new Date().toISOString(),
                            publishedWib: stagePublishedLabel,
                            thumbnailUrl:
                              activeClip?.thumbnailUrl ??
                              `https://i.ytimg.com/vi/${stageVideoId}/hqdefault.jpg`,
                            watchUrl: stageWatchUrl,
                            durationSeconds: stageDurationSeconds,
                            durationLabel: activeClip?.durationLabel ?? stageDurationBadge,
                            isLive: stageIsLive,
                            matchedTickers: activeClip?.matchedTickers ?? [],
                          });
                          setPinnedVideoId(stageVideoId);
                        }}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium border transition ${
                          isStageVideoPinned
                            ? "bg-[#2EB886]/15 border-[#2EB886] text-[#0D6343]"
                            : "bg-[#FBFBFA] hover:bg-[#EFECE4] border-[#D5D7DC] text-[#4E5563] hover:text-[#1D1F23]"
                        }`}
                        title={
                          isStageVideoPinned
                            ? "Video ini sudah disematkan di papan Canvas aktif"
                            : "Sematkan video ini sebagai kartu di papan investigasi Canvas"
                        }
                      >
                        {isStageVideoPinned ? (
                          <>
                            <Check className="w-3 h-3 text-[#0D6343]" aria-hidden="true" />
                            <span>Disematkan ke Canvas</span>
                          </>
                        ) : (
                          <>
                            <Pin className="w-3 h-3 text-[#E11D48]" aria-hidden="true" />
                            <span>Pin ke Canvas</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })()}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* KOLOM TENGAH (6 Col): Kanvas Video 16:9 Bersih + SVG Progress Ring & Floating Speaker */}
          <div className="lg:col-span-6 order-1 lg:order-2">
            <div className="relative aspect-video w-full bg-[#0B0E15] overflow-hidden border border-[#D5D7DC]/80 group/player">
              {effectiveEmbedStatus === "timed_out" || effectiveEmbedStatus === "error" ? (
                <div
                  role="alert"
                  className="relative w-full h-full flex flex-col items-center justify-center p-5 text-center text-[#FBFBFA] overflow-hidden"
                >
                  {stageVideoId && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`https://i.ytimg.com/vi/${stageVideoId}/hqdefault.jpg`}
                      alt={stageTitle}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-[#0B0E15]/80 backdrop-blur-[2px]"
                  />
                  <div className="relative z-10 max-w-sm space-y-3">
                    <div className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-[#990F3D]/25 border border-[#FB7185]/40 text-[#FDA4AF] mx-auto">
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-serif font-bold text-sm sm:text-base text-white">
                        Pemutar video tidak dapat dimuat
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {describeYouTubeEmbedError(activeEmbedErrorCode)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleRetryEmbed}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1E7B85] hover:bg-[#17646D] text-white text-xs font-semibold transition"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Coba Muat Ulang</span>
                      </button>
                      <a
                        href={stageWatchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/25 text-white text-xs font-medium transition"
                      >
                        <span>Tonton di YouTube</span>
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                </div>
              ) : shouldMountIframe && embedSrc ? (
                <>
                  <iframe
                    ref={iframeRef}
                    key={`${stageVideoId}-${activeTab}-${retryNonce}`}
                    src={embedSrc}
                    title={stageTitle}
                    onLoad={handleIframeLoad}
                    onError={handleIframeError}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full border-0"
                  />
                  {effectiveEmbedStatus === "loading" && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="pointer-events-none absolute top-3 left-3 z-20 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0D1118]/80 border border-white/15 text-[10.5px] font-mono text-slate-200"
                    >
                      <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-[#2DD4BF]/35 border-t-[#2DD4BF] animate-spin" />
                      <span>Menghubungkan pemutar YouTube...</span>
                    </div>
                  )}
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === "live") {
                      handleActivateLiveWithSound(effectiveChannelSlug);
                    } else if (activeClip) {
                      handleSelectQueueClip(activeClip);
                    }
                  }}
                  aria-label={`Putar ${stageTitle}`}
                  className="relative w-full h-full block overflow-hidden text-left"
                >
                  {stageVideoId && (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={`https://i.ytimg.com/vi/${stageVideoId}/hqdefault.jpg`}
                      alt={stageTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover/player:scale-[1.02] transition-transform duration-500"
                    />
                  )}
                  <div className="absolute inset-0 bg-black/18 group-hover/player:bg-black/10 transition-colors" />
                </button>
              )}

              {effectiveEmbedStatus !== "timed_out" && effectiveEmbedStatus !== "error" && (
                <>
                  {/* Kontrol Kiri Bawah: Lingkaran Play/Pause + Animated SVG Progress Ring */}
                  <button
                    type="button"
                    onClick={handleTogglePlayPause}
                    aria-label={isPlayingNow ? "Jeda video" : "Putar video"}
                    title={
                      activeTab === "live" && !liveActivated
                        ? "Putar siaran langsung (Suara 75%)"
                        : isPlayingNow
                        ? "Jeda pemutaran"
                        : "Lanjutkan pemutaran"
                    }
                    className="absolute bottom-3 left-3 z-20 w-11 h-11 rounded-full flex items-center justify-center focus:outline-none"
                  >
                    <svg
                      width={RING_SIZE}
                      height={RING_SIZE}
                      viewBox={`0 0 ${RING_SIZE} ${RING_SIZE}`}
                      className="-rotate-90 absolute inset-0 pointer-events-none"
                      aria-hidden="true"
                    >
                      <circle
                        cx={RING_SIZE / 2}
                        cy={RING_SIZE / 2}
                        r={RING_RADIUS}
                        fill="rgba(13, 17, 24, 0.76)"
                        stroke="rgba(255, 255, 255, 0.28)"
                        strokeWidth={RING_STROKE}
                      />
                      {stageIsLive ? (
                        <circle
                          cx={RING_SIZE / 2}
                          cy={RING_SIZE / 2}
                          r={RING_RADIUS}
                          fill="none"
                          stroke="#E11D48"
                          strokeWidth={RING_STROKE}
                          className={isPlayingNow ? "animate-pulse" : "opacity-65"}
                        />
                      ) : (
                        <circle
                          cx={RING_SIZE / 2}
                          cy={RING_SIZE / 2}
                          r={RING_RADIUS}
                          fill="none"
                          stroke="#FFFFFF"
                          strokeWidth={RING_STROKE}
                          strokeLinecap="round"
                          strokeDasharray={RING_CIRCUMFERENCE}
                          strokeDashoffset={strokeDashoffset}
                          className="transition-[stroke-dashoffset] duration-300 ease-linear"
                        />
                      )}
                    </svg>
                    <span className="relative z-10 text-white">
                      {isPlayingNow ? (
                        <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                      ) : (
                        <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
                      )}
                    </span>
                  </button>

                  {/* Kontrol Kanan Bawah: Ikon Speaker + Volume Scrubber ramah hover, klik/sentuh & keyboard */}
                  <div
                    onMouseEnter={() => setIsSpeakerHovered(true)}
                    onMouseLeave={() => setIsSpeakerHovered(false)}
                    onFocus={() => setIsSpeakerHovered(true)}
                    onBlur={(e) => {
                      const next = e.relatedTarget as Node | null;
                      if (!next || !e.currentTarget.contains(next)) {
                        setIsSpeakerHovered(false);
                      }
                    }}
                    className="absolute bottom-3 right-3 z-20 flex items-center gap-2 rounded-full bg-[#0D1118]/78 backdrop-blur-xs border border-white/15 px-2.5 h-10 text-white transition-all duration-200"
                  >
                    {(isSpeakerHovered || !isMuted) && shouldMountIframe && (
                      <div className="flex items-center gap-2 pl-1 pr-0.5">
                        <input
                          id="spotlight-video-volume"
                          name="spotlight-video-volume"
                          type="range"
                          aria-label="Atur volume"
                          min={0}
                          max={100}
                          step={5}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => handleVolumeSliderChange(Number(e.target.value))}
                          className="w-16 h-1 accent-[#2DD4BF] cursor-pointer"
                        />
                        <span className="font-mono text-[10.5px] text-slate-200 tnum w-7 text-right">
                          {isMuted ? "0%" : `${volume}%`}
                        </span>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={handleToggleSpeaker}
                      aria-label={isMuted ? "Nyalakan suara 75%" : "Bisukan suara"}
                      title={isMuted ? "Klik untuk suara 75%" : `Suara aktif (${volume}%)`}
                      className="inline-flex items-center gap-1.5 text-white hover:text-[#2DD4BF] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2DD4BF] rounded-full"
                    >
                      {isMuted ? (
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Volume2 className="w-4 h-4 text-[#2DD4BF]" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* KOLOM KANAN (3 Col): Kartu Pendamping Bergaya Kolom FT (Tanpa Kotak Playlist SaaS) */}
          <div className="lg:col-span-3 order-3 lg:border-l lg:border-[#D5D7DC] lg:pl-6 space-y-4">
            <div className="divide-y divide-[#E3DFD5] space-y-4">
              {companionClips.map((clip, idx) => {
                const durSec =
                  playerDurations[clip.id] && playerDurations[clip.id] > 0
                    ? playerDurations[clip.id]
                    : clip.durationSeconds;
                const durLabel = clip.isLive ? null : formatVideoDuration(durSec);

                return (
                  <article
                    key={clip.id}
                    className={`${idx > 0 ? "pt-4" : ""} group/card`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectQueueClip(clip)}
                      className="w-full text-left space-y-2 block"
                    >
                      <div className="relative aspect-video w-full overflow-hidden bg-[#E9E8E2] border border-[#E3DFD5]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={clip.thumbnailUrl}
                          alt={clip.title}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover/card:scale-[1.03] transition-transform duration-300"
                        />
                        {clip.isLive ? (
                          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#990F3D] text-white font-mono text-[9.5px] font-bold">
                            LIVE
                          </span>
                        ) : durLabel ? (
                          <span className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#0D1118]/80 text-white font-mono text-[10px] tnum">
                            <Clock className="w-2.5 h-2.5 text-[#2DD4BF]" aria-hidden="true" />
                            <span>{durLabel}</span>
                          </span>
                        ) : null}
                      </div>

                      <div className="space-y-1">
                        <span className="block text-[10.5px] font-semibold text-[#990F3D]">
                          {clip.channelName}
                        </span>
                        <h4 className="font-serif font-bold text-[14.5px] leading-snug text-[#1D1F23] group-hover/card:text-[#1E7B85] transition-colors line-clamp-2">
                          {clip.title}
                        </h4>
                        <span className="block font-mono text-[10px] uppercase tracking-[0.06em] text-[#676E7E]">
                          {clip.publishedWib}
                        </span>
                      </div>
                    </button>
                  </article>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#E3DFD5] flex items-center justify-between gap-2 text-[11px]">
              {mode === "spotlight" && onOpenArchive && queueVideos.length > 2 ? (
                <button
                  type="button"
                  onClick={onOpenArchive}
                  className="inline-flex items-center gap-1 font-semibold text-[#1E7B85] hover:text-[#1D1F23] transition"
                >
                  <span>Semua video ({queueVideos.length})</span>
                  <ArrowRight className="w-3 h-3" aria-hidden="true" />
                </button>
              ) : (
                <span className="text-[#676E7E] font-mono text-[10px]">
                  {queueVideos.length} klip tersedia
                </span>
              )}

              <a
                href={stageWatchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#676E7E] hover:text-[#1D1F23] font-mono text-[10px] transition"
                title="Buka di YouTube"
              >
                <span>YouTube</span>
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 3. Mode Arsip Video Terpisah (Ketika user klik pill "Video" di Media Bar) */}
      {mode === "archive" && fetchState.loaded && queueVideos.length > 0 && (
        <div className="pt-6 border-t-2 border-[#1D1F23] space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-[11px] font-bold tracking-[0.12em] text-[#1E7B85]">
                VIDEO /
              </span>
              <h3 className="font-serif font-bold text-lg text-[#1D1F23]">
                Seluruh liputan video pasar ({archiveFilteredVideos.length})
              </h3>
            </div>

            <div className="flex items-center gap-2 text-[11px]">
              {(
                [
                  { id: "ALL", label: "Semua Saluran" },
                  { id: "cnbc-indonesia", label: "CNBC Indonesia" },
                  { id: "idx-channel", label: "IDX Channel" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setArchiveChannelFilter(opt.id)}
                  className={`px-2.5 py-1 border font-medium transition ${
                    archiveChannelFilter === opt.id
                      ? "bg-[#1D1F23] border-[#1D1F23] text-white"
                      : "bg-[#FBFBFA] border-[#D5D7DC] text-[#5A6068] hover:border-[#1E7B85] hover:text-[#1D1F23]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-7 gap-y-8">
            {archiveFilteredVideos.map((clip) => {
              const isSelected = activeTab === "videos" && activeClip?.id === clip.id;
              const durSec =
                playerDurations[clip.id] && playerDurations[clip.id] > 0
                  ? playerDurations[clip.id]
                  : clip.durationSeconds;
              const durLabel = clip.isLive ? null : formatVideoDuration(durSec);
              const relatedHeadline = contextMatches.relatedByVideoId.get(clip.id);

              return (
                <article
                  key={clip.id}
                  className={`group/grid flex flex-col justify-between pb-4 border-b transition ${
                    isSelected ? "border-[#1E7B85]" : "border-[#D5D7DC]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      handleSelectQueueClip(clip);
                      containerRef.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                    className="text-left space-y-2.5 block"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-[#E9E8E2] border border-[#E3DFD5]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={clip.thumbnailUrl}
                        alt={clip.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover/grid:scale-[1.03] transition-transform duration-300"
                      />
                      {clip.isLive ? (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-[#990F3D] text-white font-mono text-[10px] font-bold">
                          <Radio className="w-3 h-3" aria-hidden="true" />
                          <span>LIVE</span>
                        </span>
                      ) : durLabel ? (
                        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 bg-[#0D1118]/82 text-white font-mono text-[10.5px] tnum">
                          <Clock className="w-3 h-3 text-[#2DD4BF]" aria-hidden="true" />
                          <span>{durLabel}</span>
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[10.5px]">
                      <span className="font-semibold text-[#990F3D]">{clip.channelName}</span>
                      <span className="font-mono text-[#676E7E]">{clip.publishedWib}</span>
                    </div>

                    <h4
                      className={`font-serif font-bold text-base leading-snug transition-colors line-clamp-2 ${
                        isSelected
                          ? "text-[#1E7B85]"
                          : "text-[#1D1F23] group-hover/grid:text-[#1E7B85]"
                      }`}
                    >
                      {clip.title}
                    </h4>

                    {relatedHeadline && (
                      <p className="text-[11px] text-[#0D7680] line-clamp-1">
                        Terkait: {relatedHeadline}
                      </p>
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* Penutup Double Dotted Hairline FT Spotlight */}
      <div className="border-t border-b border-dotted border-[#BEB9AF] h-[3px]" />
    </section>
  );
};

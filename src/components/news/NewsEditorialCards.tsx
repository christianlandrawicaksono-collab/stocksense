"use client";

import React, { useContext, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  Building2,
  Check,
  ExternalLink,
  Eye,
  Flame,
  Globe,
  Landmark,
  Newspaper,
  Pin,
  Scale,
  Sparkles,
  Star,
} from "lucide-react";
import type { LiveMarketNewsItem, MacroCategory, SentimentType } from "@/types/market";
import type { MarketQuote } from "@/lib/market-data";
import {
  formatNewsCategoryLabel,
  formatNewsTimestamp,
  formatPersen,
  formatRupiah,
} from "@/lib/format";
import { isNewsFromToday } from "@/lib/news-brief";
import { useUserCloudData } from "@/components/auth/UserDataProvider";
import {
  EASE_PREMIUM,
  EditorialTiltFrame,
  ParallaxMediaFrame,
  SpotlightSurface,
} from "./newsMotion";

export const NewsQuotesContext = React.createContext<Record<string, MarketQuote>>({});

export function renderCategoryTag(category: MacroCategory | "CORPORATE", onDark = false) {
  const iconClass = "w-3.5 h-3.5 shrink-0";
  let icon: React.ReactNode = <Newspaper className={iconClass} aria-hidden="true" />;
  if (category === "CORPORATE") icon = <Building2 className={iconClass} aria-hidden="true" />;
  else if (category === "MONETARY_CURRENCY")
    icon = <Landmark className={iconClass} aria-hidden="true" />;
  else if (category === "GLOBAL_MACRO") icon = <Globe className={iconClass} aria-hidden="true" />;
  else if (category === "DOMESTIC_POLITICS")
    icon = <Scale className={iconClass} aria-hidden="true" />;
  else if (category === "COMMODITIES") icon = <Flame className={iconClass} aria-hidden="true" />;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.07em] ${
        onDark ? "text-white/90" : "text-[#676E7E]"
      }`}
    >
      {icon}
      <span>{formatNewsCategoryLabel(category)}</span>
    </span>
  );
}

export function renderSentimentText(sentiment: SentimentType, onDark = false) {
  switch (sentiment) {
    case "BULLISH":
      return (
        <span className={onDark ? "text-[#5EEAD4] font-semibold" : "text-[#0D6343] font-semibold"}>
          Positif
        </span>
      );
    case "BEARISH":
      return (
        <span className={onDark ? "text-[#FCA5A5] font-semibold" : "text-[#B91C1C] font-semibold"}>
          Negatif
        </span>
      );
    case "NEUTRAL":
    default:
      return (
        <span className={onDark ? "text-white/75 font-medium" : "text-[#676E7E] font-medium"}>
          Netral
        </span>
      );
  }
}

interface NewsArticleImageProps {
  src: string;
  alt: string;
  publisher: string;
  sourceDomain?: string;
  variant: "lead" | "grid" | "thumb" | "wire";
  onOpenPreview?: () => void;
  onErrorFallback?: () => void;
}

export const NewsArticleImage: React.FC<NewsArticleImageProps> = ({
  src,
  alt,
  publisher,
  sourceDomain,
  variant,
  onOpenPreview,
  onErrorFallback,
}) => {
  const [hasError, setHasError] = useState(false);
  if (hasError) return null;

  const handleError = () => {
    setHasError(true);
    onErrorFallback?.();
  };

  if (variant === "lead") {
    return (
      <figure className="h-full flex flex-col overflow-hidden bg-[#E9E8E2] border border-[#E5E5DC]">
        <button
          type="button"
          onClick={onOpenPreview}
          aria-label={`Buka pratinjau cepat: ${alt}`}
          className="relative block flex-1 min-h-0 group overflow-hidden text-left w-full"
        >
          <ParallaxMediaFrame
            offsetPx={15}
            className="w-full aspect-[16/10] lg:h-full lg:max-h-[390px]"
          >
            {/* Dynamic RSS CDN hosts vary by publisher; native img prevents remotePatterns errors */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={src}
              alt={alt}
              loading="eager"
              referrerPolicy="no-referrer"
              onError={handleError}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500 ease-out"
            />
          </ParallaxMediaFrame>
          <span className="absolute bottom-3 right-3 z-10 inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#1D1F23]/85 text-white text-[11px] font-medium opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all duration-200">
            <Eye className="w-3 h-3 text-[#5EEAD4]" aria-hidden="true" />
            <span>Pratinjau cepat</span>
          </span>
        </button>
        <figcaption className="px-3 py-1.5 text-[11px] text-[#676E7E] bg-[#F4F3EE] border-t border-[#E5E5DC] flex items-center justify-between gap-2">
          <span>Foto: {publisher}</span>
          {sourceDomain && <span className="font-mono text-[#848B99]">{sourceDomain}</span>}
        </figcaption>
      </figure>
    );
  }

  if (variant === "thumb") {
    return (
      <button
        type="button"
        onClick={onOpenPreview}
        aria-label={`Pratinjau foto berita: ${alt}`}
        className="block shrink-0 w-28 sm:w-36 aspect-[3/2] overflow-hidden bg-[#E9E8E2] border border-[#E5E5DC] group"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleError}
          className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
        />
      </button>
    );
  }

  if (variant === "wire") {
    return (
      <button
        type="button"
        onClick={onOpenPreview}
        aria-label={`Pratinjau berita: ${alt}`}
        className="block shrink-0 w-20 sm:w-24 aspect-[3/2] overflow-hidden bg-[#E9E8E2] border border-[#E5E5DC] group"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleError}
          className="w-full h-full object-cover group-hover:scale-[1.05] transition-transform duration-300"
        />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpenPreview}
      aria-label={`Pratinjau cepat: ${alt}`}
      className="relative block w-full overflow-hidden bg-[#E9E8E2] border border-[#E5E5DC] group text-left"
    >
      <ParallaxMediaFrame offsetPx={9} className="w-full aspect-[3/2]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={handleError}
          className="w-full h-full object-cover group-hover:scale-[1.035] transition-transform duration-500 ease-out"
        />
      </ParallaxMediaFrame>
      <span className="absolute bottom-2 right-2 z-10 inline-flex items-center gap-1 px-2 py-0.5 bg-[#1D1F23]/80 text-white text-[10px] font-medium opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-200">
        <Eye className="w-2.5 h-2.5 text-[#5EEAD4]" aria-hidden="true" />
        <span>Pratinjau</span>
      </span>
    </button>
  );
};

interface EditorialCardActionsProps {
  story: LiveMarketNewsItem;
  watchlistSet: ReadonlySet<string>;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onAskAiLiveNews?: (item: LiveMarketNewsItem) => void;
  onOpenPreview: (story: LiveMarketNewsItem) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (story: LiveMarketNewsItem) => void;
  onDark?: boolean;
  compact?: boolean;
}

export const EditorialCardActions: React.FC<EditorialCardActionsProps> = ({
  story,
  watchlistSet,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
  onDark = false,
  compact = false,
}) => {
  const { pinNewsToCanvas } = useUserCloudData();
  const quotesMap = useContext(NewsQuotesContext);
  const [pinned, setPinned] = useState(false);
  const maxTickers = compact ? 3 : 4;

  const handlePinStory = () => {
    pinNewsToCanvas(story);
    setPinned(true);
    window.setTimeout(() => setPinned(false), 1800);
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
      <div className="flex flex-wrap items-center gap-1.5 font-mono tnum">
        {story.tickers.slice(0, maxTickers).map((t) => {
          const isMatchedTicker = watchlistSet.has(t);
          const quote = quotesMap[t];
          const hasQuote = Boolean(quote && Number.isFinite(quote.changePercent) && quote.price > 0);
          const pct = hasQuote ? quote!.changePercent : 0;
          const pctColorClass = onDark
            ? pct > 0
              ? "text-[#6EE7B7]"
              : pct < 0
                ? "text-[#FDA4AF]"
                : "text-white/75"
            : pct > 0
              ? "text-[#0D6343] group-hover/chip:text-white"
              : pct < 0
                ? "text-[#990F3D] group-hover/chip:text-white"
                : "text-[#676E7E] group-hover/chip:text-white";
          const quoteTooltip = hasQuote
            ? `${t} · ${formatRupiah(quote!.price)} (${formatPersen(pct, 1, true)}) • Buka di Terminal`
            : isMatchedTicker
              ? `${t} ada di Watchlist Anda • Buka di Terminal`
              : `Buka ${t} di Terminal`;

          return (
            <button
              key={t}
              type="button"
              data-cursor-hint="Buka Terminal"
              onClick={() => onSelectStockFromNews(t, "", story.title, story)}
              className={`group/chip inline-flex items-center gap-1 px-1.5 py-0.5 border text-[11px] font-semibold transition active:scale-95 ${
                onDark
                  ? isMatchedTicker
                    ? "bg-[#1E7B85] text-white border-[#2DD4BF]/60"
                    : "bg-white/10 hover:bg-[#1E7B85] text-white border-white/25"
                  : isMatchedTicker
                    ? "bg-[#1E7B85]/12 hover:bg-[#1E7B85] text-[#1E7B85] hover:text-white border-[#1E7B85]/50"
                    : "bg-[#F4F3EE] hover:bg-[#1E7B85] text-[#1D1F23] hover:text-white border-[#D5D7DC] hover:border-[#1E7B85]"
              }`}
              title={quoteTooltip}
            >
              <span>{t}</span>
              {hasQuote && (
                <span className={`text-[10px] font-medium tabular-nums ${pctColorClass}`}>
                  {formatPersen(pct, 1, true)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-center gap-2.5 text-[11px]">
        {onToggleBookmark && (
          <button
            type="button"
            aria-pressed={isBookmarked}
            onClick={() => onToggleBookmark(story)}
            title={isBookmarked ? "Hapus dari tersimpan" : "Simpan berita"}
            aria-label={isBookmarked ? "Hapus dari tersimpan" : "Simpan berita"}
            className={`inline-flex items-center space-x-1 font-medium transition ${
              onDark
                ? isBookmarked
                  ? "text-[#5EEAD4]"
                  : "text-white/75 hover:text-white"
                : isBookmarked
                  ? "text-[#1E7B85] font-semibold"
                  : "text-[#676E7E] hover:text-[#1E7B85]"
            }`}
          >
            <Bookmark
              className={`w-3 h-3 ${
                isBookmarked ? (onDark ? "fill-[#5EEAD4]" : "fill-[#1E7B85]") : ""
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{isBookmarked ? "Tersimpan" : "Simpan"}</span>
          </button>
        )}

        <button
          type="button"
          onClick={handlePinStory}
          title="Sematkan kliping berita ke papan investigasi Canvas"
          aria-label="Pin ke Canvas"
          className={`inline-flex items-center space-x-1 font-medium transition ${
            pinned
              ? onDark
                ? "text-[#5EEAD4]"
                : "text-[#0D6343] font-semibold"
              : onDark
                ? "text-white/75 hover:text-white"
                : "text-[#676E7E] hover:text-[#E11D48]"
          }`}
        >
          {pinned ? (
            <Check className="w-3 h-3" aria-hidden="true" />
          ) : (
            <Pin className="w-3 h-3" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">{pinned ? "Di Canvas" : "Canvas"}</span>
        </button>

        <button
          type="button"
          data-cursor-hint="Pratinjau"
          onClick={() => onOpenPreview(story)}
          className={`inline-flex items-center space-x-1 font-medium hover:underline ${
            onDark ? "text-white/90 hover:text-white" : "text-[#4E5563] hover:text-[#1E7B85]"
          }`}
        >
          <Eye className="w-3 h-3" aria-hidden="true" />
          <span>Pratinjau</span>
        </button>

        {onAskAiLiveNews && (
          <button
            type="button"
            data-cursor-hint="Bedah AI"
            onClick={() => onAskAiLiveNews(story)}
            className={`inline-flex items-center space-x-1 font-semibold hover:underline ${
              onDark ? "text-[#5EEAD4]" : "text-[#1E7B85]"
            }`}
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Bedah AI</span>
          </button>
        )}

        <a
          href={story.link}
          target="_blank"
          rel="noopener noreferrer"
          data-cursor-hint="Baca Sumber"
          className={`group/ext inline-flex items-center space-x-0.5 hover:underline ${
            onDark ? "text-white/80 hover:text-white" : "text-[#676E7E] hover:text-[#1D1F23]"
          }`}
        >
          <span>Baca</span>
          <ExternalLink
            className="w-3 h-3 group-hover/ext:translate-x-0.5 group-hover/ext:-translate-y-0.5 transition-transform"
            aria-hidden="true"
          />
        </a>
      </div>
    </div>
  );
};

interface EditorialCardBaseProps {
  story: LiveMarketNewsItem;
  watchlistSet: ReadonlySet<string>;
  todayWibKey?: string;
  onSelectStockFromNews: (
    ticker: string,
    newsId: string,
    newsTitle: string,
    liveItem?: LiveMarketNewsItem
  ) => void;
  onAskAiLiveNews?: (item: LiveMarketNewsItem) => void;
  onOpenPreview: (story: LiveMarketNewsItem) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (story: LiveMarketNewsItem) => void;
}

export const LeadBroadsheetHero: React.FC<EditorialCardBaseProps> = ({
  story,
  watchlistSet,
  todayWibKey,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const [imageFailed, setImageFailed] = useState(false);
  const showImage = Boolean(story.imageUrl && !imageFailed);
  const isWatchlistMatch =
    watchlistSet.size > 0 && story.tickers.some((t) => watchlistSet.has(t));
  const isToday = isNewsFromToday(story, todayWibKey);
  const formattedTime = formatNewsTimestamp(story.publishedAt, story.publishedWib, todayWibKey);

  return (
    <article className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch group/lead">
      <SpotlightSurface
        className={`${
          showImage ? "lg:col-span-5" : "lg:col-span-12 max-w-4xl"
        } flex flex-col justify-between pb-4 pt-2 px-3 -mx-3 sm:mx-0 border-b-2 transition-colors ${
          isWatchlistMatch
            ? "border-[#1E7B85] border-l-[3px] border-l-[#1E7B85] pl-4 bg-[#1E7B85]/[0.05]"
            : "border-[#1D1F23] group-hover/lead:border-[#1E7B85] bg-[#FBFBFA]/80 backdrop-blur-[1px]"
        }`}
      >
        <div className="relative z-10 space-y-3.5 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {renderCategoryTag(story.category)}
              {isToday && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1E7B85]/10 text-[#1E7B85] border border-[#1E7B85]/25 font-mono text-[10px] font-bold uppercase tracking-wider">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#2EB886]" aria-hidden="true" />
                  Baru
                </span>
              )}
            </div>
            {isWatchlistMatch && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#1E7B85] text-white text-[10px] font-bold uppercase tracking-wider">
                <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
                <span>Watchlist</span>
              </span>
            )}
          </div>

          <h2
            className="text-2xl sm:text-3xl lg:text-[36px] font-serif font-bold text-[#1D1F23] leading-[1.16]"
            style={{ textWrap: "balance" }}
          >
            <button
              type="button"
              onClick={() => onOpenPreview(story)}
              className="text-left editorial-link-sweep hover:text-[#1E7B85] transition-colors"
            >
              {story.title}
            </button>
          </h2>

          {story.summary && (
            <p className="text-[15px] sm:text-base text-[#4E5563] leading-[1.65] line-clamp-5">
              {story.summary}
            </p>
          )}
        </div>

        <div className="relative z-10 space-y-3 pt-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#676E7E]">
            <span className="font-mono text-[11px] tnum">{formattedTime}</span>
            <span className="text-[#C5C7CE]">|</span>
            <span className="font-semibold text-[#1D1F23]">{story.publisher}</span>
            <span className="text-[#C5C7CE]">|</span>
            {renderSentimentText(story.sentiment || "NEUTRAL")}
          </div>

          <EditorialCardActions
            story={story}
            watchlistSet={watchlistSet}
            onSelectStockFromNews={onSelectStockFromNews}
            onAskAiLiveNews={onAskAiLiveNews}
            onOpenPreview={onOpenPreview}
            isBookmarked={isBookmarked}
            onToggleBookmark={onToggleBookmark}
          />
        </div>
      </SpotlightSurface>

      {showImage && story.imageUrl && (
        <EditorialTiltFrame className="lg:col-span-7">
          <NewsArticleImage
            key={story.imageUrl}
            src={story.imageUrl}
            alt={story.title}
            publisher={story.publisher}
            sourceDomain={story.sourceDomain}
            variant="lead"
            onOpenPreview={() => onOpenPreview(story)}
            onErrorFallback={() => setImageFailed(true)}
          />
        </EditorialTiltFrame>
      )}
    </article>
  );
};

export const EditorialGridCard: React.FC<EditorialCardBaseProps> = ({
  story,
  watchlistSet,
  todayWibKey,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const isWatchlistMatch =
    watchlistSet.size > 0 && story.tickers.some((t) => watchlistSet.has(t));
  const isToday = isNewsFromToday(story, todayWibKey);
  const formattedTime = formatNewsTimestamp(story.publishedAt, story.publishedWib, todayWibKey);

  return (
    <motion.article
      whileHover={shouldReduceMotion ? undefined : { y: -3 }}
      transition={{ duration: 0.24, ease: EASE_PREMIUM }}
      className="h-full"
    >
      <SpotlightSurface
        className={`group h-full flex flex-col justify-between pb-4 pt-1.5 px-2 -mx-2 sm:mx-0 border-b-2 transition-colors ${
          isWatchlistMatch
            ? "border-[#1E7B85] border-l-[3px] border-l-[#1E7B85] pl-3.5 bg-[#1E7B85]/[0.05]"
            : "border-[#1D1F23] hover:border-[#1E7B85] bg-[#FBFBFA]/82 backdrop-blur-[1px]"
        }`}
      >
        <div className="relative z-10 space-y-3">
          {story.imageUrl && (
            <NewsArticleImage
              src={story.imageUrl}
              alt={story.title}
              publisher={story.publisher}
              sourceDomain={story.sourceDomain}
              variant="grid"
              onOpenPreview={() => onOpenPreview(story)}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              {renderCategoryTag(story.category)}
              {isToday && (
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1E7B85]">
                  &bull; Baru
                </span>
              )}
            </div>
            {isWatchlistMatch && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1E7B85] text-white text-[10px] font-bold uppercase tracking-wider">
                <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
                <span>Watchlist</span>
              </span>
            )}
          </div>

          <h3
            className="text-lg sm:text-[21px] font-serif font-bold text-[#1D1F23] leading-[1.28]"
            style={{ textWrap: "balance" }}
          >
            <button
              type="button"
              onClick={() => onOpenPreview(story)}
              className="text-left editorial-link-sweep hover:text-[#1E7B85] transition-colors"
            >
              {story.title}
            </button>
          </h3>

          {story.summary && (
            <p className="text-xs sm:text-[13px] text-[#676E7E] leading-relaxed line-clamp-3">
              {story.summary}
            </p>
          )}
        </div>

        <div className="relative z-10 space-y-2 pt-4">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#676E7E]">
            <span className="font-mono text-[10.5px] tnum">{formattedTime}</span>
            <span className="text-[#C5C7CE]">|</span>
            <span className="font-medium text-[#1D1F23]">{story.publisher}</span>
            <span className="text-[#C5C7CE]">|</span>
            {renderSentimentText(story.sentiment || "NEUTRAL")}
          </div>

          <EditorialCardActions
            story={story}
            watchlistSet={watchlistSet}
            onSelectStockFromNews={onSelectStockFromNews}
            onAskAiLiveNews={onAskAiLiveNews}
            onOpenPreview={onOpenPreview}
            isBookmarked={isBookmarked}
            onToggleBookmark={onToggleBookmark}
          />
        </div>
      </SpotlightSurface>
    </motion.article>
  );
};

export const EditorialOverlayFeature: React.FC<EditorialCardBaseProps> = ({
  story,
  watchlistSet,
  todayWibKey,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const shouldReduceMotion = useReducedMotion();
  const [imageFailed, setImageFailed] = useState(false);
  const isWatchlistMatch =
    watchlistSet.size > 0 && story.tickers.some((t) => watchlistSet.has(t));
  const formattedTime = formatNewsTimestamp(story.publishedAt, story.publishedWib, todayWibKey);

  if (!story.imageUrl || imageFailed) {
    return (
      <EditorialGridCard
        story={story}
        watchlistSet={watchlistSet}
        todayWibKey={todayWibKey}
        onSelectStockFromNews={onSelectStockFromNews}
        onAskAiLiveNews={onAskAiLiveNews}
        onOpenPreview={onOpenPreview}
        isBookmarked={isBookmarked}
        onToggleBookmark={onToggleBookmark}
      />
    );
  }

  return (
    <motion.article
      whileHover={shouldReduceMotion ? undefined : { y: -3 }}
      transition={{ duration: 0.28, ease: EASE_PREMIUM }}
      className="h-full"
    >
      <SpotlightSurface
        tone="dark"
        className={`relative min-h-[360px] lg:min-h-[430px] h-full flex flex-col justify-end overflow-hidden bg-[#1D1F23] group ${
          isWatchlistMatch ? "ring-2 ring-inset ring-[#1E7B85]" : ""
        }`}
      >
        <ParallaxMediaFrame offsetPx={16} className="absolute inset-0 w-full h-full">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={story.imageUrl}
            alt={story.title}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover opacity-75 group-hover:scale-[1.04] transition-transform duration-500 ease-out"
          />
        </ParallaxMediaFrame>
        <div className="absolute inset-0 bg-gradient-to-t from-[#1D1F23] via-[#1D1F23]/65 to-[#1D1F23]/20" />

        <div className="relative z-10 p-5 space-y-3 text-white">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {renderCategoryTag(story.category, true)}
            {isWatchlistMatch && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-[#1E7B85] text-white text-[10px] font-bold uppercase tracking-wider">
                <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
                <span>Watchlist</span>
              </span>
            )}
          </div>

          <h3
            className="text-xl sm:text-2xl font-serif font-bold text-white leading-snug"
            style={{ textWrap: "balance" }}
          >
            <button
              type="button"
              onClick={() => onOpenPreview(story)}
              className="text-left hover:text-[#5EEAD4] transition-colors"
            >
              {story.title}
            </button>
          </h3>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-white/80">
            <span className="font-mono text-[10.5px] tnum">{formattedTime}</span>
            <span className="text-white/40">|</span>
            <span className="font-semibold text-white">{story.publisher}</span>
            <span className="text-white/40">|</span>
            {renderSentimentText(story.sentiment || "NEUTRAL", true)}
          </div>

          <EditorialCardActions
            story={story}
            watchlistSet={watchlistSet}
            onSelectStockFromNews={onSelectStockFromNews}
            onAskAiLiveNews={onAskAiLiveNews}
            onOpenPreview={onOpenPreview}
            isBookmarked={isBookmarked}
            onToggleBookmark={onToggleBookmark}
            onDark
          />
        </div>
      </SpotlightSurface>
    </motion.article>
  );
};

export const EditorialStackedItem: React.FC<EditorialCardBaseProps> = ({
  story,
  watchlistSet,
  todayWibKey,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
}) => {
  const isWatchlistMatch =
    watchlistSet.size > 0 && story.tickers.some((t) => watchlistSet.has(t));
  const isToday = isNewsFromToday(story, todayWibKey);
  const formattedTime = formatNewsTimestamp(story.publishedAt, story.publishedWib, todayWibKey);

  return (
    <article
      className={`group flex items-start justify-between gap-4 pb-4 border-b border-[#D5D7DC] hover:border-[#1E7B85] transition-colors ${
        isWatchlistMatch
          ? "border-l-[3px] border-l-[#1E7B85] pl-3.5 bg-[#1E7B85]/[0.04] py-2 pr-2"
          : ""
      }`}
    >
      <div className="min-w-0 flex-1 flex flex-col justify-between space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {renderCategoryTag(story.category)}
            {isToday && (
              <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[#1E7B85]">
                &bull; Baru
              </span>
            )}
          </div>
          {isWatchlistMatch && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1E7B85] text-white text-[10px] font-bold uppercase tracking-wider">
              <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
              <span>Watchlist</span>
            </span>
          )}
        </div>

        <h3
          className="text-lg sm:text-[19px] font-serif font-bold text-[#1D1F23] leading-[1.28]"
          style={{ textWrap: "balance" }}
        >
          <button
            type="button"
            onClick={() => onOpenPreview(story)}
            className="text-left editorial-link-sweep hover:text-[#1E7B85] transition-colors"
          >
            {story.title}
          </button>
        </h3>

        {story.summary && (
          <p className="text-xs text-[#676E7E] leading-relaxed line-clamp-2">{story.summary}</p>
        )}

        <div className="space-y-1.5 pt-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#676E7E]">
            <span className="font-mono text-[10.5px] tnum">{formattedTime}</span>
            <span className="text-[#C5C7CE]">|</span>
            <span className="font-medium text-[#1D1F23]">{story.publisher}</span>
            <span className="text-[#C5C7CE]">|</span>
            {renderSentimentText(story.sentiment || "NEUTRAL")}
          </div>

          <EditorialCardActions
            story={story}
            watchlistSet={watchlistSet}
            onSelectStockFromNews={onSelectStockFromNews}
            onAskAiLiveNews={onAskAiLiveNews}
            onOpenPreview={onOpenPreview}
            isBookmarked={isBookmarked}
            onToggleBookmark={onToggleBookmark}
          />
        </div>
      </div>

      {story.imageUrl && (
        <NewsArticleImage
          src={story.imageUrl}
          alt={story.title}
          publisher={story.publisher}
          sourceDomain={story.sourceDomain}
          variant="thumb"
          onOpenPreview={() => onOpenPreview(story)}
        />
      )}
    </article>
  );
};

interface EditorialWireRowProps extends EditorialCardBaseProps {
  index: number;
  isKeyboardFocused?: boolean;
  onHoverStart?: (story: LiveMarketNewsItem) => void;
  onHoverEnd?: () => void;
}

export const EditorialWireRow: React.FC<EditorialWireRowProps> = ({
  index,
  story,
  watchlistSet,
  todayWibKey,
  onSelectStockFromNews,
  onAskAiLiveNews,
  onOpenPreview,
  isBookmarked = false,
  onToggleBookmark,
  isKeyboardFocused = false,
  onHoverStart,
  onHoverEnd,
}) => {
  const quotesMap = useContext(NewsQuotesContext);
  const isWatchlistMatch =
    watchlistSet.size > 0 && story.tickers.some((t) => watchlistSet.has(t));
  const isToday = isNewsFromToday(story, todayWibKey);
  const formattedTime = formatNewsTimestamp(
    story.publishedAt,
    story.publishedWib,
    todayWibKey,
    true
  );

  return (
    <article
      data-wire-index={index}
      onMouseEnter={() => onHoverStart?.(story)}
      onMouseLeave={() => onHoverEnd?.()}
      className={`group relative grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 items-center py-4 px-3 -mx-3 border-b border-[#D5D7DC] hover:bg-[#FBFBFA] transition-colors ${
        isKeyboardFocused
          ? "bg-[#F4F3EE] ring-1 ring-inset ring-[#1E7B85] border-l-[3px] border-l-[#1E7B85]"
          : isWatchlistMatch
            ? "bg-[#1E7B85]/[0.04] border-l-[3px] border-l-[#1E7B85]"
            : ""
      }`}
    >
      {/* Left accent reveal bar on hover */}
      {!isWatchlistMatch && !isKeyboardFocused && (
        <span
          aria-hidden="true"
          className="hidden lg:block absolute left-0 top-2 bottom-2 w-[2px] bg-[#1E7B85] scale-y-0 group-hover:scale-y-100 origin-top transition-transform duration-200"
        />
      )}

      {/* Col 1: Indeks Monospace + Waktu */}
      <div className="lg:col-span-2 flex lg:flex-col items-center lg:items-start justify-between lg:justify-center gap-1 font-mono tnum">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-[#1E7B85]">
            {String(index + 1).padStart(2, "0")}
          </span>
          {isToday && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 bg-[#1E7B85]/10 text-[#1E7B85] text-[9px] font-bold uppercase tracking-wider">
              <span className="w-1 h-1 rounded-full bg-[#2EB886]" aria-hidden="true" />
              Hari ini
            </span>
          )}
          {isKeyboardFocused && (
            <kbd className="px-1.5 py-0.5 bg-[#1E7B85] text-white text-[9px] font-mono uppercase">
              Enter ↵
            </kbd>
          )}
        </div>
        <span className="text-[11px] text-[#676E7E]">{formattedTime}</span>
      </div>

      {/* Col 2: Thumbnail Opsional + Tajuk + Ringkasan 1 baris */}
      <div className="lg:col-span-6 flex items-start gap-3.5 min-w-0">
        {story.imageUrl && (
          <NewsArticleImage
            src={story.imageUrl}
            alt={story.title}
            publisher={story.publisher}
            sourceDomain={story.sourceDomain}
            variant="wire"
            onOpenPreview={() => onOpenPreview(story)}
          />
        )}

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-[#848B99]">
            <span>{formatNewsCategoryLabel(story.category)}</span>
            <span>&bull;</span>
            {renderSentimentText(story.sentiment || "NEUTRAL")}
            {isWatchlistMatch && (
              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#1E7B85] text-white text-[9px] font-bold tracking-wider">
                <Star className="w-2.5 h-2.5 fill-white" aria-hidden="true" />
                Watchlist
              </span>
            )}
          </div>

          <h3 className="text-[15px] sm:text-[16px] font-serif font-bold text-[#1D1F23] leading-[1.32]">
            <button
              type="button"
              onClick={() => onOpenPreview(story)}
              className="text-left editorial-link-sweep hover:text-[#1E7B85] transition-colors"
            >
              {story.title}
            </button>
          </h3>

          {story.summary && (
            <p className="text-xs text-[#676E7E] line-clamp-1 hidden sm:block">{story.summary}</p>
          )}
        </div>
      </div>

      {/* Col 3: Penerbit & Chip Ticker */}
      <div className="lg:col-span-2 flex flex-wrap lg:flex-col items-center lg:items-start gap-1.5">
        <span className="text-[11px] font-semibold text-[#1D1F23] truncate max-w-full">
          {story.publisher}
        </span>
        {story.tickers.length > 0 && (
          <div className="flex flex-wrap items-center gap-1 font-mono tnum">
            {story.tickers.slice(0, 3).map((t) => {
              const isMatchedTicker = watchlistSet.has(t);
              const quote = quotesMap[t];
              const hasQuote = Boolean(
                quote && Number.isFinite(quote.changePercent) && quote.price > 0
              );
              const pct = hasQuote ? quote!.changePercent : 0;
              const pctClass =
                pct > 0
                  ? "text-[#0D6343] group-hover/wchip:text-white"
                  : pct < 0
                    ? "text-[#990F3D] group-hover/wchip:text-white"
                    : "text-[#676E7E] group-hover/wchip:text-white";
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => onSelectStockFromNews(t, "", story.title, story)}
                  className={`group/wchip inline-flex items-center gap-1 px-1.5 py-0.5 border text-[10px] font-semibold transition ${
                    isMatchedTicker
                      ? "bg-[#1E7B85]/12 hover:bg-[#1E7B85] text-[#1E7B85] hover:text-white border-[#1E7B85]/50"
                      : "bg-[#FBFBFA] hover:bg-[#1E7B85] text-[#1D1F23] hover:text-white border-[#D5D7DC]"
                  }`}
                  title={
                    hasQuote
                      ? `${t} · ${formatRupiah(quote!.price)} (${formatPersen(pct, 1, true)}) • Buka di Terminal`
                      : `Buka ${t} di Terminal`
                  }
                >
                  <span>{t}</span>
                  {hasQuote && (
                    <span className={`text-[9.5px] font-medium tabular-nums ${pctClass}`}>
                      {formatPersen(pct, 1, true)}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Col 4: Aksi Cepat + Simpan + Arrow Slide */}
      <div className="lg:col-span-2 flex items-center lg:justify-end gap-2.5 text-[11px]">
        {onToggleBookmark && (
          <button
            type="button"
            aria-pressed={isBookmarked}
            onClick={() => onToggleBookmark(story)}
            title={isBookmarked ? "Hapus dari tersimpan" : "Simpan berita"}
            aria-label={isBookmarked ? "Hapus dari tersimpan" : "Simpan berita"}
            className={`p-1.5 border transition ${
              isBookmarked
                ? "bg-[#1E7B85]/12 border-[#1E7B85] text-[#1E7B85]"
                : "bg-[#FBFBFA] border-[#D5D7DC] text-[#676E7E] hover:border-[#1E7B85] hover:text-[#1E7B85]"
            }`}
          >
            <Bookmark
              className={`w-3 h-3 ${isBookmarked ? "fill-[#1E7B85]" : ""}`}
              aria-hidden="true"
            />
          </button>
        )}

        {onAskAiLiveNews && (
          <button
            type="button"
            onClick={() => onAskAiLiveNews(story)}
            className="inline-flex items-center gap-1 font-semibold text-[#1E7B85] hover:underline"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>Bedah AI</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onOpenPreview(story)}
          className="inline-flex items-center gap-1 px-2 py-1 border border-[#D5D7DC] bg-[#FBFBFA] group-hover:border-[#1E7B85] group-hover:text-[#1E7B85] text-[#1D1F23] font-medium transition"
        >
          <span>Baca</span>
          <ArrowUpRight
            className="w-3 h-3 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
            aria-hidden="true"
          />
        </button>
      </div>
    </article>
  );
};

export const BroadsheetNewsSkeleton: React.FC = () => {
  return (
    <div className="space-y-8 pt-2 animate-pulse" aria-label="Memuat berita pasar modal terkini">
      <div className="border-b border-[#D5D7DC] pb-2">
        <div className="h-5 w-72 bg-[#E9E8E2]" />
      </div>

      {/* Lead Story Skeleton */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7">
        <div className="lg:col-span-5 flex flex-col justify-between pb-4 border-b-2 border-[#D5D7DC] space-y-4">
          <div className="space-y-3">
            <div className="h-3.5 w-32 bg-[#E9E8E2]" />
            <div className="h-8 w-full bg-[#E3E2DA]" />
            <div className="h-8 w-4/5 bg-[#E3E2DA]" />
            <div className="h-4 w-full bg-[#EFEFEA]" />
            <div className="h-4 w-5/6 bg-[#EFEFEA]" />
          </div>
          <div className="flex items-center justify-between pt-4">
            <div className="h-3.5 w-40 bg-[#E9E8E2]" />
            <div className="h-3.5 w-24 bg-[#E9E8E2]" />
          </div>
        </div>
        <div className="lg:col-span-7 aspect-[16/10] bg-[#E9E8E2]" />
      </div>

      {/* 3-Column Photo Cards Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
        {[0, 1, 2].map((idx) => (
          <div key={idx} className="space-y-3 pb-4 border-b-2 border-[#D5D7DC]">
            <div className="aspect-[3/2] bg-[#E9E8E2]" />
            <div className="h-3 w-28 bg-[#E9E8E2]" />
            <div className="h-5 w-full bg-[#E3E2DA]" />
            <div className="h-5 w-4/5 bg-[#E3E2DA]" />
            <div className="h-3.5 w-3/4 bg-[#EFEFEA]" />
          </div>
        ))}
      </div>
    </div>
  );
};

import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { formatPersen } from "@/lib/format";
import { generateWithGeminiFallback } from "@/lib/gemini-client";
import { createEpistemicMeta } from "@/lib/epistemic";
import { buildLiveMarketBrief, buildMarketBriefPrompt } from "@/lib/news-brief";
import { getLiveMarketNewsServer } from "@/lib/news-server";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { fetchGeminiMarketBriefCached } from "@/lib/yahoo-cache";
import type { LiveMarketNewsItem, MarketTickerItem } from "@/types/market";

export async function POST(request: NextRequest) {
  await connection();

  try {
    const auth = await getServerSession();
    const rate = await checkRateLimit({
      namespace: "news-brief",
      identifier: auth ? `user:${auth.user.id}` : `ip:${extractClientIp(request.headers)}`,
      limit: auth ? 40 : 20,
      windowSeconds: 600,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Batas permintaan ringkasan AI sementara tercapai. Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(rate.retryAfterSeconds),
          },
        }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      items?: LiveMarketNewsItem[];
      macroTickers?: MarketTickerItem[];
      customApiKey?: string;
    };

    const customApiKey = typeof body.customApiKey === "string" ? body.customApiKey.trim() : "";
    const serverApiKey = process.env.GEMINI_API_KEY?.trim() || "";

    // Saat menggunakan GEMINI_API_KEY server + shared cache, selalu ambil feed berita
    // server-authoritative agar client tidak bisa melakukan prompt injection / cache poisoning.
    const sanitizeClientItems = (raw: unknown): LiveMarketNewsItem[] => {
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((x): x is LiveMarketNewsItem => Boolean(x && typeof x === "object"))
        .slice(0, 12)
        .map((item) => ({
          ...item,
          title: typeof item.title === "string" ? item.title.replace(/[\r\n]+/g, " ").slice(0, 200) : "",
          publisher:
            typeof item.publisher === "string"
              ? item.publisher.replace(/[\r\n]+/g, " ").slice(0, 60)
              : "Berita Pasar",
          sentiment: (
            item.sentiment === "BULLISH" || item.sentiment === "BEARISH"
              ? item.sentiment
              : "NEUTRAL"
          ) as LiveMarketNewsItem["sentiment"],
          tickers: Array.isArray(item.tickers)
            ? item.tickers
                .filter((t): t is string => typeof t === "string" && /^[A-Z]{2,5}$/.test(t))
                .slice(0, 6)
            : [],
        }))
        .filter((item) => item.title.length > 0);
    };

    const rawClientItems = customApiKey ? sanitizeClientItems(body.items) : [];
    const items = rawClientItems.length > 0 ? rawClientItems : await getLiveMarketNewsServer();

    const macroTickers: MarketTickerItem[] = Array.isArray(body.macroTickers)
      ? body.macroTickers
          .filter((m): m is MarketTickerItem => Boolean(m && typeof m === "object"))
          .slice(0, 6)
          .map((m) => ({
            symbol: typeof m.symbol === "string" ? m.symbol.replace(/[\r\n]+/g, " ").slice(0, 24) : "",
            name: typeof m.name === "string" ? m.name.replace(/[\r\n]+/g, " ").slice(0, 40) : "",
            value: typeof m.value === "string" ? m.value.replace(/[\r\n]+/g, " ").slice(0, 32) : "",
            change: typeof m.change === "number" && Number.isFinite(m.change) ? m.change : 0,
            isPositive: Boolean(m.isPositive),
          }))
          .filter((m) => m.symbol.length > 0 && m.value.length > 0)
      : [];

    const baseBrief = buildLiveMarketBrief(items, macroTickers);
    if (items.length === 0) {
      return NextResponse.json({ brief: baseBrief }, { headers: { "Cache-Control": "no-store" } });
    }

    if (!customApiKey && !serverApiKey) {
      return NextResponse.json(
        {
          brief: baseBrief,
          warning:
            "GEMINI_API_KEY server belum tersedia; menampilkan ringkasan statistik langsung dari feed berita.",
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const headlinesDigest = items
      .slice(0, 8)
      .map(
        (item, idx) =>
          `${idx + 1}. [${item.publisher} | ${item.sentiment}] ${item.title}${
            item.tickers.length > 0 ? ` (${item.tickers.join(", ")})` : ""
          }`
      )
      .join("\n");

    const macroDigest = macroTickers
      .slice(0, 5)
      .map((m) => `${m.symbol}: ${m.value} (${formatPersen(m.change, 2, true)})`)
      .join(" | ");

    try {
      if (customApiKey) {
        const prompt = buildMarketBriefPrompt(headlinesDigest, macroDigest);

        const directResult = await generateWithGeminiFallback(
          [{ role: "user", parts: [{ text: prompt }] }],
          customApiKey
        );
        if (!directResult.ok) {
          throw new Error(directResult.error);
        }

        return NextResponse.json(
          {
            brief: {
              ...baseBrief,
              summary: directResult.text,
              source: "gemini",
              model: directResult.model,
              epistemic: createEpistemicMeta({
                tier: "model_estimate",
                sourceLabel: `Gemini AI (${directResult.model}) + RSS`,
                methodNote: "Sintesis AI dari headline berita pasar modal terkini dan indikator makro.",
              }),
            },
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      const cachedResult = await fetchGeminiMarketBriefCached(headlinesDigest, macroDigest);
      return NextResponse.json(
        {
          brief: {
            ...baseBrief,
            summary: cachedResult.summary,
            source: "gemini",
            model: cachedResult.model,
            epistemic: createEpistemicMeta({
              tier: "model_estimate",
              sourceLabel: `Gemini AI (${cachedResult.model}) + RSS`,
              methodNote: "Sintesis AI dari headline berita pasar modal terkini dan indikator makro.",
            }),
          },
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    } catch (aiErr: unknown) {
      const msg = aiErr instanceof Error ? aiErr.message : String(aiErr);
      return NextResponse.json(
        {
          brief: baseBrief,
          warning: `Ringkasan AI belum tersedia (${msg}); menampilkan sintesis langsung.`,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
  } catch (error: unknown) {
    const errMsg = error instanceof Error ? error.message : "Invalid request payload";
    return NextResponse.json({ error: errMsg }, { status: 400 });
  }
}

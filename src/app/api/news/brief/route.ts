import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { formatPersen } from "@/lib/format";
import { generateWithGeminiFallback } from "@/lib/gemini-client";
import { createEpistemicMeta } from "@/lib/epistemic";
import { getMacroTickersServer } from "@/lib/market-server";
import { buildLiveMarketBrief, buildMarketBriefPrompt } from "@/lib/news-brief";
import { getLiveMarketNewsServer } from "@/lib/news-server";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_AI, readJsonWithSizeLimit } from "@/lib/request-guard";
import { newsBriefRequestSchema } from "@/lib/user-schemas";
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

    const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_AI, {
      allowEmptyObject: true,
    });
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const parsed = newsBriefRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Payload ringkasan berita tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const customApiKey = parsed.data.customApiKey || "";
    const serverApiKey = process.env.GEMINI_API_KEY?.trim() || "";

    // Saat menggunakan GEMINI_API_KEY server + shared cache, selalu ambil berita & indikator makro
    // server-authoritative agar client tidak bisa melakukan prompt injection / cache poisoning.
    let items: LiveMarketNewsItem[];
    let macroTickers: MarketTickerItem[];

    if (customApiKey) {
      items =
        parsed.data.items.length > 0
          ? parsed.data.items
          : await getLiveMarketNewsServer();
      macroTickers = parsed.data.macroTickers.slice(0, 6);
    } else {
      const [serverItems, serverMacro] = await Promise.all([
        getLiveMarketNewsServer(),
        getMacroTickersServer(),
      ]);
      items = serverItems;
      macroTickers = serverMacro.tickers.slice(0, 6);
    }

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
          console.warn(
            "[API /api/news/brief] Direct Gemini API failed:",
            directResult.error
          );
          const warning =
            directResult.code === "timeout"
              ? "Ringkasan AI melewati batas waktu; menampilkan sintesis langsung."
              : directResult.status === 401 || directResult.status === 403
              ? "API Key Gemini tidak valid atau ditolak; menampilkan sintesis langsung."
              : "Ringkasan AI sedang tidak tersedia; menampilkan sintesis langsung.";
          return NextResponse.json(
            {
              brief: baseBrief,
              warning,
            },
            { headers: { "Cache-Control": "no-store" } }
          );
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
      console.warn("[API /api/news/brief] Cached Gemini brief failed:", aiErr);
      return NextResponse.json(
        {
          brief: baseBrief,
          warning: "Ringkasan AI sedang tidak tersedia; menampilkan sintesis langsung.",
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }
  } catch (error: unknown) {
    console.error("[API /api/news/brief] Unexpected request error:", error);
    return NextResponse.json(
      { error: "Permintaan ringkasan berita tidak dapat diproses." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

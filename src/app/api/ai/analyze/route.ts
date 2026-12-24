import { NextRequest, NextResponse, connection } from "next/server";
import { getServerSession } from "@/lib/auth-server";
import { generateWithGeminiFallback } from "@/lib/gemini-client";
import { checkRateLimit, extractClientIp } from "@/lib/rate-limit";
import { MAX_JSON_BYTES_AI, readJsonWithSizeLimit } from "@/lib/request-guard";
import { aiAnalyzeRequestSchema } from "@/lib/user-schemas";
import {
  buildBuiltinSynthesis,
  buildContextSummary,
  type AiArticleContext,
  type AiMacroContextItem,
  type AiMarketContext,
  type AiPeerContextItem,
  type AiStockContext,
  type AiTurnInput,
} from "@/lib/ai-context";

export type {
  AiArticleContext,
  AiMacroContextItem,
  AiMarketContext,
  AiPeerContextItem,
  AiStockContext,
  AiTurnInput,
};

function buildGeminiContents(history: AiTurnInput[], latestPromptWithContext: string) {
  const normalized: { role: "user" | "model"; parts: { text: string }[] }[] = [];

  for (const turn of history) {
    const role = turn.role === "assistant" ? "model" : "user";
    if (normalized.length === 0 && role === "model") {
      continue;
    }
    if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
      normalized[normalized.length - 1].parts[0].text += `\n\n${turn.content}`;
    } else {
      normalized.push({ role, parts: [{ text: turn.content }] });
    }
  }

  if (normalized.length > 0 && normalized[normalized.length - 1].role === "user") {
    normalized[normalized.length - 1].parts[0].text += `\n\n${latestPromptWithContext}`;
  } else {
    normalized.push({ role: "user", parts: [{ text: latestPromptWithContext }] });
  }

  return normalized;
}

export async function POST(request: NextRequest) {
  await connection();

  try {
    const auth = await getServerSession();
    const rate = await checkRateLimit({
      namespace: "ai-analyze",
      identifier: auth ? `user:${auth.user.id}` : `ip:${extractClientIp(request.headers)}`,
      limit: auth ? 30 : 12,
      windowSeconds: 600,
    });

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: auth
            ? `Batas permintaan AI sementara tercapai (${rate.limit}/10 menit). Coba lagi dalam ${rate.retryAfterSeconds} detik.`
            : `Batas permintaan AI tamu tercapai (${rate.limit}/10 menit). Masuk dengan akun cloud (GitHub/Google) untuk kuota lebih tinggi atau coba lagi dalam ${rate.retryAfterSeconds} detik.`,
        },
        {
          status: 429,
          headers: {
            "Cache-Control": "no-store",
            "Retry-After": String(rate.retryAfterSeconds),
            "X-RateLimit-Limit": String(rate.limit),
            "X-RateLimit-Remaining": "0",
          },
        }
      );
    }

    const bodyResult = await readJsonWithSizeLimit(request, MAX_JSON_BYTES_AI);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status, headers: { "Cache-Control": "no-store" } }
      );
    }

    const parsed = aiAnalyzeRequestSchema.safeParse(bodyResult.data);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Payload pertanyaan analisis tidak valid." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const context = parsed.data.context;
    const prompt = parsed.data.prompt;
    const sanitizedHistory: AiTurnInput[] = (parsed.data.messages ?? [])
      .slice(-8)
      .map((m) => ({
        role: m.role,
        content: m.content.slice(0, 2000),
      }));

    const customApiKey = parsed.data.customApiKey || "";
    const serverApiKey = process.env.GEMINI_API_KEY?.trim() || "";
    const activeApiKey = customApiKey || serverApiKey;

    const contextBlock = buildContextSummary(context);

    if (activeApiKey) {
      const systemDirectives = `Kamu adalah Senior Macro & Equity Analyst untuk Pasar Modal Indonesia (IDX / IHSG) di panel samping StocksSense.
Aturan jawaban:
1. Jawab padat, objektif, dan langsung ke inti dalam bahasa Indonesia (maksimal 3-4 bagian singkat / ~180-230 kata).
2. Gunakan format Markdown sederhana (### untuk sub-judul, **tebal** untuk angka kunci, dan poin bullet *).
3. Selalu bedakan tegas mana angka DATA PASAR LIVE (Yahoo Finance & Berita RSS) dan mana angka DATA PROFIL ACUAN (Ilustrasi) bila keduanya dikutip; jangan mengarang angka lain.
4. JANGAN menulis paragraf Disclaimer atau Catatan Penutup panjang di akhir jawaban karena disclaimer permanen sudah terpasang di antarmuka aplikasi.`;

      const latestTurnText = `${systemDirectives}

${contextBlock || "(Tidak ada konteks saham spesifik yang dibuka saat ini.)"}

Pertanyaan pengguna saat ini: ${prompt}`;

      const contents = buildGeminiContents(sanitizedHistory, latestTurnText);
      const result = await generateWithGeminiFallback(contents, activeApiKey);

      if (result.ok) {
        return NextResponse.json(
          {
            reply: result.text,
            source: "gemini",
            model: result.model,
          },
          { headers: { "Cache-Control": "no-store" } }
        );
      }

      console.warn(
        "[API /api/ai/analyze] Gemini API failed, using built-in synthesis:",
        result.error
      );
      const fallbackReply = buildBuiltinSynthesis(prompt, context);
      const warning =
        result.code === "timeout"
          ? "Koneksi ke layanan Gemini AI melewati batas waktu; menampilkan analisis kontekstual bawaan."
          : result.status === 401 || result.status === 403
          ? "API Key Gemini tidak valid atau ditolak; menampilkan analisis kontekstual bawaan."
          : "Koneksi ke layanan Gemini AI sedang terkendala; menampilkan analisis kontekstual bawaan.";
      return NextResponse.json(
        {
          reply: fallbackReply,
          source: "builtin",
          warning,
        },
        { headers: { "Cache-Control": "no-store" } }
      );
    }

    const builtinReply = buildBuiltinSynthesis(prompt, context);
    return NextResponse.json(
      {
        reply: builtinReply,
        source: "builtin",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error: unknown) {
    console.error("[API /api/ai/analyze] Unexpected request error:", error);
    return NextResponse.json(
      { error: "Permintaan analisis tidak dapat diproses. Pastikan format JSON valid." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

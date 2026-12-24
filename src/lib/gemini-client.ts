export const DEFAULT_GEMINI_TIMEOUT_MS = 15_000;

export type GeminiErrorCode =
  | "timeout"
  | "http_error"
  | "empty_response"
  | "network_error";

export interface GeminiContentTurn {
  role: "user" | "model";
  parts: { text: string }[];
}

export interface GeminiGenerateOptions {
  timeoutMs?: number;
}

export type GeminiGenerateResult =
  | { ok: true; text: string; model: string }
  | { ok: false; error: string; code?: GeminiErrorCode; status?: number };

function resolveTimeoutMs(raw?: number): number {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return Math.max(1, Math.floor(raw));
  }
  return DEFAULT_GEMINI_TIMEOUT_MS;
}

function redactSecret(message: string, apiKey: string): string {
  if (!apiKey) return message;
  return message.split(apiKey).join("[REDACTED]");
}

/**
 * Memanggil Google Gemini API dengan fallback otomatis antar model yang dikonfigurasi
 * dan budget deadline timeout total agar request serverless tidak pernah hang.
 */
export async function generateWithGeminiFallback(
  contents: GeminiContentTurn[],
  apiKey: string,
  options?: GeminiGenerateOptions
): Promise<GeminiGenerateResult> {
  const configuredModel = process.env.GEMINI_MODEL?.trim() || "gemini-3-flash-preview";
  const candidateModels = Array.from(
    new Set([configuredModel, "gemini-3-flash-preview", "gemini-3.1-flash-lite"])
  );

  const effectiveTimeoutMs = resolveTimeoutMs(options?.timeoutMs);
  const deadlineMs = Date.now() + effectiveTimeoutMs;

  let lastErrMsg = "Gemini API error";
  let lastCode: GeminiErrorCode = "network_error";
  let lastStatus: number | undefined;

  for (const model of candidateModels) {
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 0) {
      lastErrMsg = `Gemini API (${model}) timeout setelah ${effectiveTimeoutMs}ms`;
      lastCode = "timeout";
      lastStatus = undefined;
      break;
    }

    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, remainingMs);

    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-goog-api-key": apiKey,
          },
          body: JSON.stringify({ contents }),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        lastErrMsg = `Gemini API (${model}) HTTP ${res.status}`;
        lastCode = "http_error";
        lastStatus = res.status;
        if (res.status === 400 || res.status === 401 || res.status === 403) {
          break;
        }
        continue;
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
      };

      if (timedOut) {
        lastErrMsg = `Gemini API (${model}) timeout setelah ${effectiveTimeoutMs}ms`;
        lastCode = "timeout";
        lastStatus = undefined;
        break;
      }

      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;

      if (text && text.trim()) {
        return { ok: true, text: text.trim(), model };
      }

      lastErrMsg = `Respons kosong dari model ${model}`;
      lastCode = "empty_response";
      lastStatus = undefined;
    } catch (apiErr: unknown) {
      const isTimeoutErr =
        timedOut ||
        (apiErr instanceof Error &&
          (apiErr.name === "TimeoutError" || (apiErr.name === "AbortError" && timedOut)));

      if (isTimeoutErr) {
        lastErrMsg = `Gemini API (${model}) timeout setelah ${effectiveTimeoutMs}ms`;
        lastCode = "timeout";
        lastStatus = undefined;
        break;
      }

      lastErrMsg = `Koneksi ke Gemini API (${model}) gagal`;
      lastCode = "network_error";
      lastStatus = undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    ok: false,
    error: redactSecret(lastErrMsg, apiKey),
    code: lastCode,
    ...(lastStatus !== undefined ? { status: lastStatus } : {}),
  };
}

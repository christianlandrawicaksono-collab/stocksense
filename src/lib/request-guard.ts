export const MAX_JSON_BYTES_DEFAULT = 64 * 1024;
export const MAX_JSON_BYTES_AI = 64 * 1024;
export const MAX_JSON_BYTES_CANVAS = 2 * 1024 * 1024;
export const MAX_JSON_BYTES_SYNC = 2 * 1024 * 1024;

export interface ReadJsonOptions {
  allowEmptyObject?: boolean;
}

export type ReadJsonResult =
  | { ok: true; data: unknown }
  | { ok: false; status: 400 | 413; error: string };

function formatMaxBytesLabel(maxBytes: number): string {
  if (maxBytes >= 1024 * 1024) {
    const mb = maxBytes / (1024 * 1024);
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
  }
  const kb = Math.max(1, Math.round(maxBytes / 1024));
  return `${kb} KB`;
}

function payloadTooLargeResult(maxBytes: number): ReadJsonResult {
  return {
    ok: false,
    status: 413,
    error: `Ukuran payload JSON melebihi batas maksimum (${formatMaxBytesLabel(maxBytes)}).`,
  };
}

function invalidJsonResult(): ReadJsonResult {
  return {
    ok: false,
    status: 400,
    error: "Format payload JSON tidak valid.",
  };
}

function concatUint8Arrays(chunks: Uint8Array[], totalBytes: number): Uint8Array {
  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/**
 * Membaca dan mem-parse body JSON secara aman dengan batas ukuran byte UTF-8.
 * Menolak cepat via header `Content-Length` serta tetap membatasi stream chunked
 * agar request besar tidak menghabiskan memori serverless.
 */
export async function readJsonWithSizeLimit(
  request: Request,
  maxBytes: number = MAX_JSON_BYTES_DEFAULT,
  options?: ReadJsonOptions
): Promise<ReadJsonResult> {
  const safeMaxBytes =
    Number.isFinite(maxBytes) && maxBytes > 0 ? Math.floor(maxBytes) : MAX_JSON_BYTES_DEFAULT;

  const contentLengthHeader = request.headers.get("content-length")?.trim();
  if (contentLengthHeader && /^\d+$/.test(contentLengthHeader)) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > safeMaxBytes) {
      return payloadTooLargeResult(safeMaxBytes);
    }
  }

  let rawText: string;

  try {
    if (request.body && typeof request.body.getReader === "function") {
      const reader = request.body.getReader();
      const chunks: Uint8Array[] = [];
      let totalBytes = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (!value || value.byteLength === 0) continue;

          totalBytes += value.byteLength;
          if (totalBytes > safeMaxBytes) {
            await reader.cancel().catch(() => {});
            return payloadTooLargeResult(safeMaxBytes);
          }
          chunks.push(value);
        }
      } finally {
        try {
          reader.releaseLock();
        } catch {
          // Ignore lock release errors after cancellation
        }
      }

      rawText = new TextDecoder("utf-8").decode(concatUint8Arrays(chunks, totalBytes));
    } else {
      rawText = await request.text();
      if (new TextEncoder().encode(rawText).byteLength > safeMaxBytes) {
        return payloadTooLargeResult(safeMaxBytes);
      }
    }
  } catch {
    return invalidJsonResult();
  }

  if (rawText.trim() === "") {
    if (options?.allowEmptyObject) {
      return { ok: true, data: {} };
    }
    return invalidJsonResult();
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return invalidJsonResult();
  }
}

const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(["http:", "https:"]);
const HTTPS_PROTOCOLS: ReadonlySet<string> = new Set(["https:"]);
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;

function parseAllowedUrl(
  raw: unknown,
  allowedProtocols: ReadonlySet<string>
): URL | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (CONTROL_CHAR_REGEX.test(trimmed)) return null;
  if (trimmed.startsWith("//")) return null;

  try {
    const parsed = new URL(trimmed);
    return allowedProtocols.has(parsed.protocol) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * Normalizes and validates an untrusted URL allowing only `http:` or `https:`.
 * Rejects control characters, protocol-relative URLs (`//...`), and dangerous schemes.
 */
export function sanitizeHttpUrl(raw: unknown): string | undefined {
  return parseAllowedUrl(raw, HTTP_PROTOCOLS)?.toString();
}

/**
 * Normalizes and validates an untrusted URL allowing only `https:`.
 */
export function sanitizeHttpsUrl(raw: unknown): string | undefined {
  return parseAllowedUrl(raw, HTTPS_PROTOCOLS)?.toString();
}

export function isSafeHttpUrl(raw: unknown): boolean {
  return sanitizeHttpUrl(raw) !== undefined;
}

export function isSafeHttpsUrl(raw: unknown): boolean {
  return sanitizeHttpsUrl(raw) !== undefined;
}

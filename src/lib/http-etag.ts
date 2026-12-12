import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export const DEFAULT_ETAG_CACHE_CONTROL =
  "private, max-age=30, stale-while-revalidate=60";

export const FALLBACK_ETAG_CACHE_CONTROL = "private, no-cache";

/**
 * Generates a deterministic Weak ETag (`W/"<domain>:v1:<sha1_16>"`)
 * from a normalized state fingerprint (excluding volatile response timestamps).
 */
export function buildWeakEtag(domain: string, fingerprintPayload: unknown): string {
  const safeDomain = domain.replace(/[^a-z0-9_-]/gi, "").toLowerCase() || "api";
  const serialized = JSON.stringify(fingerprintPayload) ?? "null";
  const hash = createHash("sha1").update(serialized).digest("hex").slice(0, 16);
  return `W/"${safeDomain}:v1:${hash}"`;
}

function stripWeakPrefix(tag: string): string {
  const trimmed = tag.trim();
  return trimmed.startsWith("W/") || trimmed.startsWith("w/")
    ? trimmed.slice(2).trim()
    : trimmed;
}

/**
 * Evaluates an HTTP `If-None-Match` header against the current Weak ETag
 * following RFC 9110 weak comparison (supports comma-separated tags and `*`).
 */
export function matchesIfNoneMatch(
  ifNoneMatchHeader: string | null | undefined,
  currentEtag: string
): boolean {
  if (!ifNoneMatchHeader) return false;
  const trimmed = ifNoneMatchHeader.trim();
  if (!trimmed) return false;
  if (trimmed === "*") return true;

  const targetOpaque = stripWeakPrefix(currentEtag);
  return trimmed
    .split(",")
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .some(
      (candidate) =>
        candidate === "*" ||
        candidate === currentEtag ||
        stripWeakPrefix(candidate) === targetOpaque
    );
}

/**
 * Returns `304 Not Modified` when `If-None-Match` matches the computed Weak ETag;
 * otherwise returns `200 OK` JSON with `ETag` and `Cache-Control` headers.
 */
export function respondWithWeakEtag<T>(
  request: Pick<NextRequest, "headers"> | Request,
  options: {
    domain: string;
    fingerprint: unknown;
    payload: T;
    cacheControl?: string;
    status?: number;
  }
): NextResponse {
  const etag = buildWeakEtag(options.domain, options.fingerprint);
  const headers: Record<string, string> = {
    ETag: etag,
    "Cache-Control": options.cacheControl ?? DEFAULT_ETAG_CACHE_CONTROL,
  };

  const ifNoneMatch = request.headers.get("if-none-match");
  if (matchesIfNoneMatch(ifNoneMatch, etag)) {
    return new NextResponse(null, { status: 304, headers });
  }

  return NextResponse.json(options.payload, {
    status: options.status ?? 200,
    headers,
  });
}

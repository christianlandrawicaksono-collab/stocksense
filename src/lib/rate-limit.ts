import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { lt, sql } from "drizzle-orm";
import { getDb, isDatabaseConfigured } from "@/db";
import { apiRateLimits } from "@/db/schema";

export interface RateLimitCheckOptions {
  namespace: string;
  identifier: string;
  limit: number;
  windowSeconds: number;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  retryAfterSeconds: number;
}

// Fallback in-memory window store untuk mode lokal tanpa DATABASE_URL atau unit test
const memoryBuckets = new Map<string, { windowStartMs: number; count: number }>();

/**
 * Meng-hash identifier (terutama alamat IP) dengan SHA-256 agar PII/IP mentah
 * tidak pernah tersimpan di database PostgreSQL.
 */
export function buildRateLimitKey(namespace: string, identifier: string): string {
  const cleanNs = namespace.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "api";
  const digest = createHash("sha256").update(`${cleanNs}:${identifier}`).digest("hex").slice(0, 40);
  return `${cleanNs}:${digest}`;
}

export function extractClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "anonymous-local";
}

export function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  nowMs: number = Date.now()
): RateLimitResult {
  const windowMs = windowSeconds * 1000;
  const existing = memoryBuckets.get(key);

  if (!existing || nowMs - existing.windowStartMs >= windowMs) {
    memoryBuckets.set(key, { windowStartMs: nowMs, count: 1 });
    // Prune ringan bila map tumbuh besar
    if (memoryBuckets.size > 500) {
      for (const [k, v] of memoryBuckets.entries()) {
        if (nowMs - v.windowStartMs >= windowMs) memoryBuckets.delete(k);
      }
    }
    return {
      allowed: true,
      limit,
      remaining: Math.max(0, limit - 1),
      retryAfterSeconds: windowSeconds,
    };
  }

  existing.count += 1;
  const elapsedSeconds = Math.floor((nowMs - existing.windowStartMs) / 1000);
  const retryAfterSeconds = Math.max(1, windowSeconds - elapsedSeconds);
  const allowed = existing.count <= limit;

  return {
    allowed,
    limit,
    remaining: Math.max(0, limit - existing.count),
    retryAfterSeconds,
  };
}

export function resetMemoryRateLimitsForTest(): void {
  memoryBuckets.clear();
}

/**
 * Menghapus baris rate limit yang sudah kadaluarsa dari tabel PostgreSQL `api_rate_limits`.
 * Aman dipanggil oleh cron / endpoint maintenance tanpa melempar error ke jalur request normal.
 */
export async function pruneExpiredRateLimits(maxAgeSeconds: number = 3600): Promise<number> {
  if (!isDatabaseConfigured()) {
    return 0;
  }

  const safeAgeSeconds =
    Number.isFinite(maxAgeSeconds) && maxAgeSeconds > 0 ? maxAgeSeconds : 3600;

  try {
    const db = getDb();
    const cutoff = new Date(Date.now() - safeAgeSeconds * 1000);
    const deleted = await db
      .delete(apiRateLimits)
      .where(lt(apiRateLimits.windowStart, cutoff))
      .returning({ key: apiRateLimits.key });
    return deleted.length;
  } catch {
    return 0;
  }
}

/**
 * Serverless rate limiter berbasis PostgreSQL Neon (atomic upsert per key).
 * Otomatis jatuh ke memory limiter bila DATABASE_URL tidak tersedia atau DB sementara tak terjangkau.
 */
export async function checkRateLimit(options: RateLimitCheckOptions): Promise<RateLimitResult> {
  const { namespace, identifier, limit, windowSeconds } = options;
  const key = buildRateLimitKey(namespace, identifier);

  if (!isDatabaseConfigured()) {
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }

  try {
    const db = getDb();
    const now = new Date();
    const cutoff = new Date(now.getTime() - windowSeconds * 1000);

    const rows = await db
      .insert(apiRateLimits)
      .values({
        key,
        windowStart: now,
        count: 1,
      })
      .onConflictDoUpdate({
        target: apiRateLimits.key,
        set: {
          count: sql`CASE WHEN ${apiRateLimits.windowStart} < ${cutoff} THEN 1 ELSE ${apiRateLimits.count} + 1 END`,
          windowStart: sql`CASE WHEN ${apiRateLimits.windowStart} < ${cutoff} THEN ${now} ELSE ${apiRateLimits.windowStart} END`,
        },
      })
      .returning({
        count: apiRateLimits.count,
        windowStart: apiRateLimits.windowStart,
      });

    const row = rows[0];
    if (!row) {
      return checkMemoryRateLimit(key, limit, windowSeconds);
    }

    const elapsedSeconds = Math.max(0, Math.floor((now.getTime() - row.windowStart.getTime()) / 1000));
    const retryAfterSeconds = Math.max(1, windowSeconds - elapsedSeconds);

    return {
      allowed: row.count <= limit,
      limit,
      remaining: Math.max(0, limit - row.count),
      retryAfterSeconds,
    };
  } catch {
    // Fail-safe ke memory limiter agar gangguan jaringan DB tidak menjatuhkan API publik
    return checkMemoryRateLimit(key, limit, windowSeconds);
  }
}

export interface ApiRateLimitGuardOptions {
  headers: Headers;
  namespace: string;
  identifier?: string;
  limit: number;
  windowSeconds: number;
  errorMessage?: string;
}

/**
 * Guard helper untuk Route Handler Next.js: mengembalikan `NextResponse` HTTP 429
 * lengkap dengan header `Retry-After` & `X-RateLimit-*` jika kuota terlampaui, atau `null`.
 */
export async function enforceApiRateLimit(
  options: ApiRateLimitGuardOptions
): Promise<NextResponse | null> {
  const identifier = options.identifier ?? `ip:${extractClientIp(options.headers)}`;
  const rate = await checkRateLimit({
    namespace: options.namespace,
    identifier,
    limit: options.limit,
    windowSeconds: options.windowSeconds,
  });

  if (rate.allowed) {
    return null;
  }

  return NextResponse.json(
    {
      error:
        options.errorMessage ??
        `Terlalu banyak permintaan ke layanan ini (${rate.limit}/${options.windowSeconds} dtk). Coba lagi dalam ${rate.retryAfterSeconds} detik.`,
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

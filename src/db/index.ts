import { Pool, neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import { drizzle as drizzlePool, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type AppDatabase = NeonHttpDatabase<typeof schema>;
export type AppPoolDatabase = NeonDatabase<typeof schema>;
export type AppPoolTransaction = Parameters<Parameters<AppPoolDatabase["transaction"]>[0]>[0];

let cachedDb: AppDatabase | null = null;

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL?.trim();
  return Boolean(url && (url.startsWith("postgres://") || url.startsWith("postgresql://")));
}

export function getDb(): AppDatabase {
  if (cachedDb) return cachedDb;

  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL belum dikonfigurasi. Tambahkan connection string Neon PostgreSQL di .env.local."
    );
  }

  const sql = neon(url);
  cachedDb = drizzle(sql, { schema });
  return cachedDb;
}

/**
 * Menjalankan callback di dalam interactive PostgreSQL transaction (`BEGIN ... COMMIT`)
 * menggunakan Neon WebSocket `Pool`, lalu menutup pool agar aman di lingkungan serverless.
 */
export async function runDbTransaction<T>(
  callback: (tx: AppPoolTransaction) => Promise<T>
): Promise<T> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      "DATABASE_URL belum dikonfigurasi. Tambahkan connection string Neon PostgreSQL di .env.local."
    );
  }

  const pool = new Pool({ connectionString: url });
  try {
    const poolDb = drizzlePool(pool, { schema });
    return await poolDb.transaction(callback);
  } finally {
    await pool.end().catch(() => {});
  }
}

export * as dbSchema from "./schema";

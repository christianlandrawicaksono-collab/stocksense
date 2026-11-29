import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { getDb, isDatabaseConfigured } from "@/db";
import { account, session, user, verification } from "@/db/schema";

export function isGithubOAuthConfigured(): boolean {
  return Boolean(
    process.env.GITHUB_CLIENT_ID?.trim() && process.env.GITHUB_CLIENT_SECRET?.trim()
  );
}

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

export function isAuthConfigured(): boolean {
  return Boolean(
    isDatabaseConfigured() &&
      process.env.BETTER_AUTH_SECRET?.trim() &&
      process.env.BETTER_AUTH_SECRET.trim().length >= 16
  );
}

function resolveBaseUrl(): string {
  if (process.env.BETTER_AUTH_URL?.trim()) {
    return process.env.BETTER_AUTH_URL.trim().replace(/\/+$/, "");
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`;
  }
  if (process.env.VERCEL_URL?.trim()) {
    return `https://${process.env.VERCEL_URL.trim()}`;
  }
  return "http://localhost:3000";
}

function resolveTrustedOrigins(): string[] {
  const origins = new Set<string>([resolveBaseUrl()]);
  if (process.env.VERCEL_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_URL.trim()}`);
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()) {
    origins.add(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`);
  }
  if (process.env.NODE_ENV !== "production") {
    origins.add("http://localhost:3000");
    origins.add("http://127.0.0.1:3000");
  }
  return Array.from(origins);
}

function createAuthInstance() {
  const db = getDb();
  const baseURL = resolveBaseUrl();
  const isProd = process.env.NODE_ENV === "production";

  return betterAuth({
    appName: "StocksSense",
    baseURL,
    secret: process.env.BETTER_AUTH_SECRET?.trim(),
    trustedOrigins: resolveTrustedOrigins(),
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user,
        session,
        account,
        verification,
      },
    }),
    account: {
      accountLinking: {
        enabled: true,
        trustedProviders: ["google", "github"],
      },
    },
    socialProviders: {
      ...(isGithubOAuthConfigured()
        ? {
            github: {
              clientId: process.env.GITHUB_CLIENT_ID!.trim(),
              clientSecret: process.env.GITHUB_CLIENT_SECRET!.trim(),
            },
          }
        : {}),
      ...(isGoogleOAuthConfigured()
        ? {
            google: {
              clientId: process.env.GOOGLE_CLIENT_ID!.trim(),
              clientSecret: process.env.GOOGLE_CLIENT_SECRET!.trim(),
            },
          }
        : {}),
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 hari
      updateAge: 60 * 60 * 24, // Perbarui session setiap 24 jam
      cookieCache: {
        enabled: true,
        maxAge: 5 * 60, // Signed cookie cache 5 menit untuk performa serverless
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 60,
    },
    advanced: {
      useSecureCookies: isProd,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
      },
    },
    plugins: [nextCookies()],
  });
}

export type StocksSenseAuth = ReturnType<typeof createAuthInstance>;

let cachedAuth: StocksSenseAuth | null = null;

export function getAuth(): StocksSenseAuth {
  if (!cachedAuth) {
    cachedAuth = createAuthInstance();
  }
  return cachedAuth;
}

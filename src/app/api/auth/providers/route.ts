import { NextResponse, connection } from "next/server";
import {
  isAuthConfigured,
  isGithubOAuthConfigured,
  isGoogleOAuthConfigured,
} from "@/lib/auth";

export async function GET() {
  await connection();
  const authEnabled = isAuthConfigured();
  return NextResponse.json(
    {
      authEnabled,
      github: authEnabled && isGithubOAuthConfigured(),
      google: authEnabled && isGoogleOAuthConfigured(),
    },
    {
      headers: {
        "Cache-Control": "no-store, no-cache, must-revalidate",
      },
    }
  );
}

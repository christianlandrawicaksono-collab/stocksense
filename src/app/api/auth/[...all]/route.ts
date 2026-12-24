import { NextRequest, NextResponse, connection } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth, isAuthConfigured } from "@/lib/auth";

let cachedAuthHandler: ReturnType<typeof toNextJsHandler> | null = null;

function getAuthHandler() {
  if (!cachedAuthHandler) {
    cachedAuthHandler = toNextJsHandler(getAuth());
  }
  return cachedAuthHandler;
}

export async function GET(request: NextRequest) {
  await connection();
  if (!isAuthConfigured()) {
    const pathname = request.nextUrl.pathname;
    if (pathname.endsWith("/get-session")) {
      return NextResponse.json(null, {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      });
    }
    return NextResponse.json(
      { error: "Autentikasi cloud belum dikonfigurasi pada server ini." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  return getAuthHandler().GET(request);
}

export async function POST(request: NextRequest) {
  await connection();
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Autentikasi cloud belum dikonfigurasi pada server ini." },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
  return getAuthHandler().POST(request);
}

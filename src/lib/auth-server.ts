import { headers } from "next/headers";
import { getAuth, isAuthConfigured } from "./auth";

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  image?: string | null;
}

export interface ServerSessionResult {
  user: AuthenticatedUser;
  sessionId: string;
}

/**
 * Membaca dan memverifikasi sesi Better Auth di sisi server dari HttpOnly cookie.
 * Mengembalikan null secara aman jika pengguna dalam Guest Mode atau DB/Auth belum aktif.
 */
export async function getServerSession(): Promise<ServerSessionResult | null> {
  if (!isAuthConfigured()) return null;
  try {
    const reqHeaders = await headers();
    const result = await getAuth().api.getSession({ headers: reqHeaders });
    if (!result?.user?.id || !result?.session?.id) return null;
    return {
      user: {
        id: result.user.id,
        name: result.user.name,
        email: result.user.email,
        image: result.user.image ?? null,
      },
      sessionId: result.session.id,
    };
  } catch {
    return null;
  }
}

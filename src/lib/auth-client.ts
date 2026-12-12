"use client";

import { createAuthClient } from "better-auth/react";
import {
  appendWelcomeFlag,
  buildLoginRedirectHref,
  sanitizeCallbackPath,
} from "./auth-ui";

export const authClient = createAuthClient();

export const { useSession, signIn, signOut } = authClient;

export { appendWelcomeFlag, buildLoginRedirectHref, sanitizeCallbackPath };

/**
 * Initiates OAuth sign-in while preserving sanitized internal deep-link query params
 * (`?mode=...&ticker=...&board=...`) across the OAuth callback roundtrip.
 */
export function signInSocialWithDeepLink(
  provider: "github" | "google",
  rawCallbackPath: string | null | undefined
) {
  const safeCallbackURL = appendWelcomeFlag(sanitizeCallbackPath(rawCallbackPath));
  return authClient.signIn.social({
    provider,
    callbackURL: safeCallbackURL,
  });
}

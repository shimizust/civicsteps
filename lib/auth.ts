export type LoginErrorCode = "cancelled" | "oauth" | "link";

export const DEFAULT_POST_LOGIN_PATH = "/feed";

const AUTH_LOOP_PATH = /^\/(?:login|auth)(?:$|[/?#])/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Validates a post-login redirect target as a safe relative app path. */
export function safeNextPath(raw: string | null | undefined): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\") ||
    CONTROL_CHARS.test(raw) ||
    AUTH_LOOP_PATH.test(raw)
  ) {
    return DEFAULT_POST_LOGIN_PATH;
  }
  return raw;
}

/** Builds the Supabase Auth callback URL preserving the validated `next` path. */
export function buildCallbackUrl(origin: string, next: string, provider?: "google"): string {
  const url = new URL("/auth/callback", origin);
  url.searchParams.set("next", safeNextPath(next));
  if (provider) url.searchParams.set("provider", provider);
  return url.toString();
}

/** Maps callback query parameters from a failed auth attempt to a safe error code. */
export function callbackErrorCode(params: { error?: string | null; provider?: string | null }): LoginErrorCode {
  if (params.error === "access_denied") return "cancelled";
  if (params.error || params.provider === "google") return "oauth";
  return "link";
}

/** Builds the `/login` error redirect path without carrying default or unsafe `next` values. */
export function buildLoginErrorPath(code: LoginErrorCode, next: string): string {
  const params = new URLSearchParams({ error: code });
  const safeNext = safeNextPath(next);
  if (safeNext !== DEFAULT_POST_LOGIN_PATH) params.set("next", safeNext);
  return `/login?${params.toString()}`;
}

/** Returns user-facing copy for a login error code without reflecting raw URL params. */
export function loginErrorMessage(error: string | null | undefined): string | null {
  if (!error) return null;
  switch (error) {
    case "cancelled":
      return "Google sign-in was cancelled. Try again or use your email instead.";
    case "oauth":
      return "We couldn't sign you in with Google. Try again or use your email instead.";
    case "link":
      return "That sign-in link didn't work or has expired. Try again.";
    default:
      return "Couldn't sign you in. Try again.";
  }
}

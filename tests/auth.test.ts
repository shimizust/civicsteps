import { describe, expect, it } from "vitest";
import {
  buildCallbackUrl,
  buildLoginErrorPath,
  callbackErrorCode,
  DEFAULT_POST_LOGIN_PATH,
  loginErrorMessage,
  safeNextPath,
} from "@/lib/auth";

describe("safeNextPath", () => {
  it("defaults to /feed when missing or empty", () => {
    expect(safeNextPath(undefined)).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath(null)).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("")).toBe(DEFAULT_POST_LOGIN_PATH);
  });

  it("keeps valid relative app paths including query strings and fragments", () => {
    expect(safeNextPath("/feed")).toBe("/feed");
    expect(safeNextPath("/items/123?tab=summary#details")).toBe("/items/123?tab=summary#details");
    expect(safeNextPath("/onboarding?step=3")).toBe("/onboarding?step=3");
  });

  it("rejects external, protocol-relative, backslash, and control-character paths", () => {
    expect(safeNextPath("https://evil.example/feed")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("http://localhost:3000/feed")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("//evil.example")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/\\evil.example")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("feed")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/feed\r\nSet-Cookie: a=1")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/feed\u0000")).toBe(DEFAULT_POST_LOGIN_PATH);
  });

  it("rejects /login and /auth paths to prevent redirect loops", () => {
    expect(safeNextPath("/login")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/login?next=/feed")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/login/extra")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/auth")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/auth/callback?code=123")).toBe(DEFAULT_POST_LOGIN_PATH);
    expect(safeNextPath("/auth/signout")).toBe(DEFAULT_POST_LOGIN_PATH);
  });
});

describe("buildCallbackUrl", () => {
  it("builds a magic-link callback URL without provider", () => {
    expect(buildCallbackUrl("http://localhost:3000", "/profile")).toBe(
      "http://localhost:3000/auth/callback?next=%2Fprofile",
    );
  });

  it("builds a Google callback URL with provider=google", () => {
    expect(buildCallbackUrl("https://civicsteps.org", "/onboarding?step=2", "google")).toBe(
      "https://civicsteps.org/auth/callback?next=%2Fonboarding%3Fstep%3D2&provider=google",
    );
  });

  it("sanitizes unsafe next targets", () => {
    expect(buildCallbackUrl("https://civicsteps.org", "//evil.example", "google")).toBe(
      "https://civicsteps.org/auth/callback?next=%2Ffeed&provider=google",
    );
  });
});

describe("callbackErrorCode", () => {
  it("maps access_denied to cancelled", () => {
    expect(callbackErrorCode({ error: "access_denied", provider: "google" })).toBe("cancelled");
  });

  it("maps other OAuth errors and failed Google callbacks to oauth", () => {
    expect(callbackErrorCode({ error: "server_error", provider: "google" })).toBe("oauth");
    expect(callbackErrorCode({ error: "temporarily_unavailable" })).toBe("oauth");
    expect(callbackErrorCode({ provider: "google" })).toBe("oauth");
  });

  it("falls back to link for magic-link failures", () => {
    expect(callbackErrorCode({})).toBe("link");
    expect(callbackErrorCode({ error: null, provider: null })).toBe("link");
  });
});

describe("buildLoginErrorPath", () => {
  it("omits next when targeting the default /feed path", () => {
    expect(buildLoginErrorPath("oauth", "/feed")).toBe("/login?error=oauth");
  });

  it("preserves safe non-default next paths", () => {
    expect(buildLoginErrorPath("cancelled", "/items/42?level=city")).toBe(
      "/login?error=cancelled&next=%2Fitems%2F42%3Flevel%3Dcity",
    );
  });

  it("drops unsafe next targets", () => {
    expect(buildLoginErrorPath("link", "https://evil.example")).toBe("/login?error=link");
  });
});

describe("loginErrorMessage", () => {
  it("returns null when there is no error", () => {
    expect(loginErrorMessage(undefined)).toBeNull();
    expect(loginErrorMessage(null)).toBeNull();
    expect(loginErrorMessage("")).toBeNull();
  });

  it("maps known error codes to clear messages", () => {
    expect(loginErrorMessage("cancelled")).toBe("Google sign-in was cancelled. Try again or use your email instead.");
    expect(loginErrorMessage("oauth")).toBe("We couldn't sign you in with Google. Try again or use your email instead.");
    expect(loginErrorMessage("link")).toBe("That sign-in link didn't work or has expired. Try again.");
  });

  it("returns a generic fallback without reflecting unknown strings", () => {
    const msg = loginErrorMessage("<script>alert(1)</script>");
    expect(msg).toBe("Couldn't sign you in. Try again.");
    expect(msg).not.toContain("script");
  });
});

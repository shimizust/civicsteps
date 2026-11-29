import { NextResponse, type NextRequest } from "next/server";
import { buildLoginErrorPath, callbackErrorCode, safeNextPath } from "@/lib/auth";
import { createRouteClient } from "@/lib/supabase/route";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const oauthError = searchParams.get("error");
  const provider = searchParams.get("provider");

  // Prefer the deployment host behind Vercel's proxy so cookies are set for the URL the user sees.
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocal = process.env.NODE_ENV === "development";
  const redirectOrigin = !isLocal && forwardedHost ? `https://${forwardedHost}` : origin;

  if (code && !oauthError) {
    const redirect = NextResponse.redirect(`${redirectOrigin}${next}`);
    const supabase = createRouteClient(request, redirect);
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return redirect;
  }

  const errorCode = callbackErrorCode({ error: oauthError, provider });
  return NextResponse.redirect(`${redirectOrigin}${buildLoginErrorPath(errorCode, next)}`);
}

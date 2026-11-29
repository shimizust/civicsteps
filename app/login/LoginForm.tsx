"use client";
import { useEffect, useState } from "react";
import { MailCheck, RefreshCw } from "lucide-react";
import { buildCallbackUrl } from "@/lib/auth";
import { createClient } from "@/lib/supabase/browser";
import { Button, Card, Input } from "@/components/ui";

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function LoginForm({ next }: { next: string }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "oauth" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");
  const [resent, setResent] = useState(false);

  // Reset OAuth loading state if the user navigates back from Google via browser BFCache.
  useEffect(() => {
    const resetOAuth = () => setState((current) => (current === "oauth" ? "idle" : current));
    window.addEventListener("pageshow", resetOAuth);
    return () => window.removeEventListener("pageshow", resetOAuth);
  }, []);

  async function signInWithGoogle() {
    setState("oauth");
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: buildCallbackUrl(window.location.origin, next, "google"),
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setState("error");
        setMessage(error.message);
      }
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error && err.message ? err.message : "Couldn't start Google sign-in. Try again.");
    }
  }

  async function sendLink(): Promise<boolean> {
    setState("sending");
    setMessage("");
    setResent(false);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: buildCallbackUrl(window.location.origin, next) },
      });
      if (error) {
        setState("error");
        setMessage(error.message);
        return false;
      }
      setState("sent");
      return true;
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error && err.message ? err.message : "Couldn't send the sign-in link. Try again.");
      return false;
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await sendLink();
  }

  if (state === "sent")
    return (
      <Card className="space-y-4 p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
            <MailCheck className="h-5 w-5" aria-hidden />
          </span>
          <div>
            <p className="font-medium">Check your email</p>
            <p className="mt-1 text-sm text-muted">We sent a sign-in link to {email}.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <Button
            type="button"
            variant="secondary"
            onClick={async () => {
              if (await sendLink()) setResent(true);
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden />
            Resend link
          </Button>
          <Button type="button" variant="ghost" onClick={() => setState("idle")}>
            Use a different email
          </Button>
        </div>
        {resent && <p role="status" className="text-xs font-medium text-accent">Sent another sign-in link.</p>}
      </Card>
    );

  const busy = state === "sending" || state === "oauth";

  return (
    <div className="space-y-5">
      <Button type="button" variant="secondary" disabled={busy} onClick={signInWithGoogle} className="w-full py-2.5">
        <GoogleMark className="h-[18px] w-[18px] shrink-0" />
        {state === "oauth" ? "Redirecting to Google…" : "Continue with Google"}
      </Button>

      <div role="separator" className="flex items-center gap-3">
        <div className="flex-1 border-t border-line" aria-hidden="true" />
        <span className="text-xs font-medium uppercase tracking-wider text-muted">or email</span>
        <div className="flex-1 border-t border-line" aria-hidden="true" />
      </div>

      <form onSubmit={submit} className="space-y-3">
        <label className="block text-sm font-medium" htmlFor="email">
          Email
        </label>
        <Input
          id="email"
          type="email"
          required
          autoComplete="email"
          disabled={busy}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
        <Button type="submit" disabled={busy} className="w-full">
          {state === "sending" ? "Sending…" : "Email me a sign-in link"}
        </Button>
        {state === "error" && (
          <p role="alert" className="text-sm text-cost">
            {message}
          </p>
        )}
      </form>
    </div>
  );
}

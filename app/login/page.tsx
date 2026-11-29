import { redirect } from "next/navigation";
import { LoginForm } from "./LoginForm";
import { PageTitle } from "@/components/ui";
import { loginErrorMessage, safeNextPath } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const safeNext = safeNextPath(next);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(safeNext);

  const errorMessage = loginErrorMessage(error);

  return (
    <div className="mx-auto max-w-md">
      <PageTitle sub="Continue with Google or get a one-time link by email — no password needed.">Sign in</PageTitle>
      {errorMessage && (
        <p role="alert" className="mb-4 rounded-lg bg-cost-soft p-3 text-sm text-cost">
          {errorMessage}
        </p>
      )}
      <LoginForm next={safeNext} />
    </div>
  );
}

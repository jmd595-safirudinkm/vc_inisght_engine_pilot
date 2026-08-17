import Link from "next/link";
import { redirect } from "next/navigation";

import { login } from "./actions";
import { resolveSafeRedirectPath } from "@/lib/security/auth-redirect";
import { getAuthenticatedActor } from "@/lib/security/session";

interface LoginPageProps {
  readonly searchParams: Promise<{
    readonly error?: string;
    readonly next?: string;
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (await getAuthenticatedActor()) redirect("/dashboard");
  const parameters = await searchParams;
  const next = resolveSafeRedirectPath(parameters.next);

  return (
    <section className="workspace-page auth-card">
      <div className="eyebrow">Secure workspace</div>
      <h1>Sign in</h1>
      <p className="muted-copy">
        Use the email and password configured for your Supabase account.
      </p>
      {parameters.error ? (
        <p className="form-error" role="alert">
          Sign-in failed. Check your credentials or try again.
        </p>
      ) : null}
      <form action={login} className="stacked-form">
        <input type="hidden" name="next" value={next} />
        <label>
          Email
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </label>
        <button type="submit">Sign in</button>
      </form>
      <Link href="/">Return home</Link>
    </section>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getAuthenticatedActor } from "@/lib/security/session";

export const dynamic = "force-dynamic";

export default async function WorkspaceLayout({
  children,
}: Readonly<{ children: ReactNode }>) {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/login");

  return (
    <>
      <nav className="workspace-nav" aria-label="Workspace navigation">
        <Link href="/dashboard">Projects</Link>
        <span className="actor-label">{actor.userId}</span>
        <form action="/logout" method="post">
          <button className="button-secondary" type="submit">
            Sign out
          </button>
        </form>
      </nav>
      {children}
    </>
  );
}

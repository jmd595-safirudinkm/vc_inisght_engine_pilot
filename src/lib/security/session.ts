import "@/lib/server-only";

import { redirect } from "next/navigation";
import { z } from "zod";

import { userIdSchema } from "@/lib/domain/value-objects/identifiers";
import type { AuthenticatedActor } from "@/lib/security/authorize";
import { createSupabaseServerClient } from "@/lib/security/supabase-server";

const verifiedClaimsSchema = z.object({
  sub: userIdSchema,
});

export function actorFromVerifiedClaims(
  claims: unknown,
): AuthenticatedActor | null {
  const result = verifiedClaimsSchema.safeParse(claims);
  return result.success ? { userId: result.data.sub } : null;
}

export async function getAuthenticatedActor(): Promise<AuthenticatedActor | null> {
  const supabase = await createSupabaseServerClient(false);
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data) return null;
  return actorFromVerifiedClaims(data.claims);
}

export async function requireServerActor(): Promise<AuthenticatedActor> {
  const actor = await getAuthenticatedActor();
  if (!actor) redirect("/login");
  return actor;
}

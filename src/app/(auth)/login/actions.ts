"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { resolveSafeRedirectPath } from "@/lib/security/auth-redirect";
import { createSupabaseServerClient } from "@/lib/security/supabase-server";

const loginSchema = z.object({
  email: z.email().trim(),
  password: z.string().min(1).max(1_024),
  next: z.string().max(2_048).optional(),
});

function loginErrorLocation(next: string): string {
  const query = new URLSearchParams({ error: "invalid-credentials", next });
  return `/login?${query.toString()}`;
}

export async function login(formData: FormData): Promise<never> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  const next = resolveSafeRedirectPath(
    parsed.success ? parsed.data.next : null,
  );
  if (!parsed.success) redirect(loginErrorLocation(next));

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) redirect(loginErrorLocation(next));
  redirect(next);
}

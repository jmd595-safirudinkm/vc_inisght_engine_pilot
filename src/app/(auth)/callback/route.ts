import { type NextRequest, NextResponse } from "next/server";

import { resolveSafeRedirectPath } from "@/lib/security/auth-redirect";
import { createSupabaseRouteClient } from "@/lib/security/supabase-server";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const code = request.nextUrl.searchParams.get("code");
  const flowId = request.nextUrl.searchParams.get("sb_flow_id");
  const next = resolveSafeRedirectPath(
    request.nextUrl.searchParams.get("next"),
  );
  if (!code) {
    return NextResponse.redirect(new URL("/login?error=callback", request.url));
  }

  const response = NextResponse.redirect(new URL(next, request.url));
  const supabase = createSupabaseRouteClient(request, response);
  const { error } = await supabase.auth.exchangeCodeForSession(
    code,
    flowId ? { flowId } : undefined,
  );
  if (error) {
    return NextResponse.redirect(new URL("/login?error=callback", request.url));
  }
  return response;
}

import { type NextRequest, NextResponse } from "next/server";

import { createSupabaseRouteClient } from "@/lib/security/supabase-server";

export async function POST(request: NextRequest): Promise<NextResponse> {
  const response = NextResponse.redirect(new URL("/login", request.url), 303);
  const supabase = createSupabaseRouteClient(request, response);
  await supabase.auth.signOut({ scope: "local" });
  return response;
}

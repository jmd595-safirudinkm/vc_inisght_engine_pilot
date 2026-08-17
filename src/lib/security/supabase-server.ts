import "@/lib/server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";

import { publicEnvironmentSchema } from "@/config/env";

function publicConfiguration(): {
  readonly url: string;
  readonly key: string;
} {
  const environment = publicEnvironmentSchema.parse(process.env);
  return {
    url: environment.NEXT_PUBLIC_SUPABASE_URL,
    key: environment.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  };
}

export async function createSupabaseServerClient(canSetCookies = true) {
  const cookieStore = await cookies();
  const configuration = publicConfiguration();
  return createServerClient(configuration.url, configuration.key, {
    cookies: canSetCookies
      ? {
          getAll: () => cookieStore.getAll(),
          setAll: (cookiesToSet) => {
            for (const { name, value, options } of cookiesToSet) {
              cookieStore.set(name, value, options);
            }
          },
        }
      : { getAll: () => cookieStore.getAll() },
  });
}

export function createSupabaseRouteClient(
  request: NextRequest,
  response: NextResponse,
) {
  const configuration = publicConfiguration();
  return createServerClient(configuration.url, configuration.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet, responseHeaders) => {
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [name, value] of Object.entries(responseHeaders)) {
          response.headers.set(name, value);
        }
      },
    },
  });
}

export function getSupabasePublicConfiguration(): {
  readonly url: string;
  readonly key: string;
} {
  return publicConfiguration();
}

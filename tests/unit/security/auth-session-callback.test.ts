import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { resolveSafeRedirectPath } from "@/lib/security/auth-redirect";
import { actorFromVerifiedClaims } from "@/lib/security/session";

const exchangeCodeForSession = vi.fn();

vi.mock("@/lib/security/supabase-server", () => ({
  createSupabaseRouteClient: () => ({
    auth: { exchangeCodeForSession },
  }),
}));

describe("Phase 02 session and callback security", () => {
  beforeEach(() => {
    exchangeCodeForSession.mockReset();
    exchangeCodeForSession.mockResolvedValue({ error: null });
  });

  it("accepts only a verified UUID subject as an authenticated actor", () => {
    expect(
      actorFromVerifiedClaims({ sub: "20000000-0000-4000-8000-000000000001" }),
    ).toEqual({ userId: "20000000-0000-4000-8000-000000000001" });
    expect(actorFromVerifiedClaims({ sub: "not-a-uuid" })).toBeNull();
    expect(actorFromVerifiedClaims(null)).toBeNull();
  });

  it("allows local redirects and rejects external, encoded, and backslash forms", () => {
    expect(resolveSafeRedirectPath("/projects/one?tab=members")).toBe(
      "/projects/one?tab=members",
    );
    for (const unsafe of [
      "https://attacker.test",
      "//attacker.test/path",
      "/%5c%5cattacker.test",
      "/\\attacker.test",
      "%2f%2fattacker.test",
    ]) {
      expect(resolveSafeRedirectPath(unsafe)).toBe("/dashboard");
    }
  });

  it("exchanges the PKCE code and preserves only a safe callback target", async () => {
    const { GET } = await import("@/app/(auth)/callback/route");
    const response = await GET(
      new NextRequest(
        "https://advisor.test/callback?code=code-value&sb_flow_id=flow-value&next=%2Fprojects%2Fnew",
      ),
    );
    expect(exchangeCodeForSession).toHaveBeenCalledWith("code-value", {
      flowId: "flow-value",
    });
    expect(response.headers.get("location")).toBe(
      "https://advisor.test/projects/new",
    );
  });

  it("rejects a callback without a code and fails closed on exchange errors", async () => {
    const { GET } = await import("@/app/(auth)/callback/route");
    const missing = await GET(new NextRequest("https://advisor.test/callback"));
    expect(missing.headers.get("location")).toContain("/login?error=callback");

    exchangeCodeForSession.mockResolvedValueOnce({
      error: new Error("invalid"),
    });
    const failed = await GET(
      new NextRequest("https://advisor.test/callback?code=invalid"),
    );
    expect(failed.headers.get("location")).toContain("/login?error=callback");
  });
});

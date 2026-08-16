import { describe, expect, it } from "vitest";

import { parseServerEnvironment } from "@/config/env";
import {
  AuthorizationError,
  DomainError,
  toApiErrorEnvelope,
} from "@/lib/domain/errors";
import { RetryPolicy } from "@/lib/jobs/retry-policy";
import { correlationIdSchema } from "@/lib/observability/correlation-id";
import { redactLogContext } from "@/lib/observability/logger";

const correlationId = correlationIdSchema.parse(
  "00000000-0000-4000-8000-000000000001",
);

describe("environment, errors, retry, and logging", () => {
  it("validates a complete server environment and rejects missing secrets", () => {
    const valid = {
      NODE_ENV: "test",
      DATABASE_URL: "postgresql://postgres@localhost/test",
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "a-public-placeholder-key",
      SUPABASE_SERVICE_ROLE_KEY: "a-server-only-placeholder-key",
      STORAGE_UPLOAD_BUCKET: "uploads",
      STORAGE_REPORT_BUCKET: "reports",
      LOG_LEVEL: "info",
      JOB_WORKER_ID: "test-worker",
      JOB_POLL_INTERVAL_MS: "1000",
      JOB_LEASE_SECONDS: "60",
    };
    expect(parseServerEnvironment(valid).JOB_LEASE_SECONDS).toBe(60);
    expect(() =>
      parseServerEnvironment({ ...valid, DATABASE_URL: undefined }),
    ).toThrow();
  });

  it("turns known errors into safe API envelopes", () => {
    const envelope = toApiErrorEnvelope(
      new AuthorizationError(),
      correlationId,
    );
    expect(envelope.error.code).toBe("FORBIDDEN");
    expect(envelope.error.retryable).toBe(false);

    const unknown = toApiErrorEnvelope(
      new Error("unsafe internal detail"),
      correlationId,
    );
    expect(unknown.error.message).toBe("An unexpected error occurred");
    expect(JSON.stringify(unknown)).not.toContain("unsafe internal detail");
  });

  it("retries only explicitly retryable errors within the attempt bound", () => {
    const policy = new RetryPolicy({
      baseDelayMs: 1000,
      maxDelayMs: 10_000,
      jitterRatio: 0.2,
      random: () => 0.5,
    });
    const transient = new DomainError({
      code: "TRANSIENT_INFRASTRUCTURE_ERROR",
      message: "temporary",
      retryable: true,
      statusCode: 503,
    });
    expect(policy.decide(transient, 2, 3)).toEqual({
      retryable: true,
      errorCode: "TRANSIENT_INFRASTRUCTURE_ERROR",
      delayMs: 2200,
    });
    expect(policy.decide(transient, 3, 3).retryable).toBe(false);
    expect(policy.decide(new Error("unknown"), 1, 3).retryable).toBe(false);
  });

  it("redacts nested secret-bearing log keys", () => {
    const redacted = redactLogContext({
      correlationId,
      projectId: "project-hash",
      nested: { accessToken: "synthetic-sensitive-marker", safe: "visible" },
    });
    const serialized = JSON.stringify(redacted);
    expect(serialized).not.toContain("synthetic-sensitive-marker");
    expect(serialized).toContain("[REDACTED]");
    expect(serialized).toContain("visible");
  });
});

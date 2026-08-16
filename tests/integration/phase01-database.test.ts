import { randomUUID } from "node:crypto";

import type { Pool } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { EnqueueJobInput } from "@/lib/application/ports/job-runner";
import { PostgresJobStore } from "@/lib/db/postgres-job-store";
import {
  projectIdSchema,
  userIdSchema,
  type ProjectId,
  type UserId,
} from "@/lib/domain/value-objects/identifiers";
import {
  correlationIdSchema,
  type CorrelationId,
} from "@/lib/observability/correlation-id";
import {
  applyPhaseOneMigrations,
  applyPhaseOneSeed,
  startTemporaryPostgres,
} from "../support/temporary-postgres";

let pool: Pool;
let stopPostgres: (() => Promise<void>) | undefined;
let store: PostgresJobStore;
let userId: UserId;
let projectId: ProjectId;

function correlationId(): CorrelationId {
  return correlationIdSchema.parse(randomUUID());
}

function maintenanceJob(key: string, maxAttempts = 3): EnqueueJobInput {
  const trace = correlationId();
  return {
    projectId,
    type: "MAINTENANCE",
    idempotencyKey: key,
    payload: {
      type: "MAINTENANCE",
      projectId,
      requestedBy: userId,
      correlationId: trace,
      operation: "RECOVER_STALE_LEASES",
    },
    priority: 0,
    requestedBy: userId,
    correlationId: trace,
    maxAttempts,
  };
}

beforeAll(async () => {
  const postgres = await startTemporaryPostgres();
  pool = postgres.pool;
  stopPostgres = postgres.stop;
  await applyPhaseOneMigrations(pool);
  await applyPhaseOneSeed(pool);
  await applyPhaseOneSeed(pool);

  userId = userIdSchema.parse(randomUUID());
  projectId = projectIdSchema.parse(randomUUID());
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [
    userId,
    "owner@example.test",
  ]);
  await pool.query(
    "insert into public.projects (id, name, created_by) values ($1, 'Phase 01 Test', $2)",
    [projectId, userId],
  );
  await pool.query(
    `insert into public.project_members (project_id, user_id, role, status, joined_at)
     values ($1, $2, 'OWNER', 'ACTIVE', now())`,
    [projectId, userId],
  );
  store = new PostgresJobStore(pool);
}, 120_000);

afterAll(async () => {
  await stopPostgres?.();
});

describe("Phase 01 database baseline", () => {
  it("applies every authoritative table and enables project-scoped RLS", async () => {
    const expectedTables = [
      "projects",
      "project_members",
      "business_context_versions",
      "storage_objects",
      "data_sources",
      "datasets",
      "dataset_versions",
      "dataset_profiles",
      "column_profiles",
      "analysis_runs",
      "analysis_run_datasets",
      "opportunity_types",
      "opportunities",
      "stage_artifacts",
      "artifact_dependencies",
      "artifact_reviews",
      "agent_calls",
      "jobs",
      "job_attempts",
      "source_operations",
      "audit_events",
      "report_exports",
    ];
    const tables = await pool.query<{
      readonly tablename: string;
      readonly rowsecurity: boolean;
    }>(
      "select tablename, rowsecurity from pg_tables where schemaname = 'public'",
    );
    const byName = new Map(
      tables.rows.map((row) => [row.tablename, row.rowsecurity]),
    );
    for (const table of expectedTables)
      expect(byName.has(table), table).toBe(true);
    for (const table of expectedTables.filter(
      (name) => name !== "opportunity_types",
    )) {
      expect(byName.get(table), `${table} RLS`).toBe(true);
    }
    const opportunityTypes = await pool.query<{ readonly count: string }>(
      "select count(*) from public.opportunity_types",
    );
    expect(Number(opportunityTypes.rows[0]?.count)).toBe(8);
  });

  it("enforces immutable versions and duplicate membership constraints", async () => {
    await expect(
      pool.query(
        `insert into public.project_members (project_id, user_id, role, status, joined_at)
         values ($1, $2, 'VIEWER', 'ACTIVE', now())`,
        [projectId, userId],
      ),
    ).rejects.toMatchObject({ code: "23505" });

    const context = await pool.query<{ readonly id: string }>(
      `insert into public.business_context_versions
       (project_id, version, payload, summary, source, content_hash, created_by)
       values ($1, 1, '{}'::jsonb, 'Initial', 'USER_INPUT', '0123456789abcdef', $2)
       returning id`,
      [projectId, userId],
    );
    await expect(
      pool.query(
        "update public.business_context_versions set summary = 'Changed' where id = $1",
        [context.rows[0]?.id],
      ),
    ).rejects.toMatchObject({ code: "55000" });
  });

  it("deduplicates enqueue and permits only one concurrent claimant", async () => {
    const input = maintenanceJob(`atomic-${randomUUID()}`);
    const first = await store.enqueue(input);
    const duplicate = await store.enqueue(input);
    expect(duplicate.id).toBe(first.id);

    const claims = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        store.claimNext(`worker-${index}`, 30),
      ),
    );
    const winners = claims.filter((claim) => claim?.id === first.id);
    expect(winners).toHaveLength(1);

    const winner = winners[0];
    expect(winner).toBeDefined();
    if (!winner) return;
    expect(
      await store.complete(winner.id, winner.leaseOwner, winner.attemptNumber, {
        outputReferences: [],
        metrics: { completed: true },
      }),
    ).toBe(true);
  });

  it("creates a new attempt for an approved bounded retry", async () => {
    const queued = await store.enqueue(
      maintenanceJob(`retry-${randomUUID()}`, 2),
    );
    const first = await store.claimNext("retry-worker-1", 30);
    expect(first?.id).toBe(queued.id);
    if (!first) return;
    expect(
      await store.fail(
        first.id,
        first.leaseOwner,
        first.attemptNumber,
        {
          code: "TRANSIENT",
          retryable: true,
          safeDetails: { category: "network" },
        },
        new Date(),
      ),
    ).toBe("RETRY_SCHEDULED");

    const second = await store.claimNext("retry-worker-2", 30);
    expect(second?.id).toBe(queued.id);
    expect(second?.attemptNumber).toBe(2);
    if (!second) return;
    await store.complete(second.id, second.leaseOwner, second.attemptNumber, {
      outputReferences: [],
      metrics: {},
    });

    const attempts = await pool.query<{ readonly status: string }>(
      "select status from public.job_attempts where job_id = $1 order by attempt_number",
      [queued.id],
    );
    expect(attempts.rows.map((row) => row.status)).toEqual([
      "FAILED",
      "SUCCEEDED",
    ]);
  });

  it("persists a non-retryable terminal failure", async () => {
    const queued = await store.enqueue(
      maintenanceJob(`failed-${randomUUID()}`, 3),
    );
    const claim = await store.claimNext("failure-worker", 30);
    expect(claim?.id).toBe(queued.id);
    if (!claim) return;
    expect(
      await store.fail(
        claim.id,
        claim.leaseOwner,
        claim.attemptNumber,
        {
          code: "VALIDATION_ERROR",
          retryable: false,
          safeDetails: { category: "input" },
        },
        null,
      ),
    ).toBe("FAILED");
    const failed = await pool.query<{
      readonly status: string;
      readonly completed_at: Date | null;
      readonly last_error: { readonly code?: string } | null;
    }>(
      "select status, completed_at, last_error from public.jobs where id = $1",
      [queued.id],
    );
    expect(failed.rows[0]?.status).toBe("FAILED");
    expect(failed.rows[0]?.completed_at).toBeInstanceOf(Date);
    expect(failed.rows[0]?.last_error?.code).toBe("VALIDATION_ERROR");
  });

  it("supports immediate and cooperative cancellation", async () => {
    const pending = await store.enqueue(
      maintenanceJob(`cancel-pending-${randomUUID()}`),
    );
    expect(await store.requestCancellation(projectId, pending.id)).toBe(true);
    const pendingState = await pool.query<{ readonly status: string }>(
      "select status from public.jobs where id = $1",
      [pending.id],
    );
    expect(pendingState.rows[0]?.status).toBe("CANCELLED");

    const running = await store.enqueue(
      maintenanceJob(`cancel-running-${randomUUID()}`),
    );
    const claim = await store.claimNext("cancel-worker", 30);
    expect(claim?.id).toBe(running.id);
    if (!claim) return;
    expect(await store.requestCancellation(projectId, running.id)).toBe(true);
    expect(await store.heartbeat(running.id, claim.leaseOwner, 30)).toBe(
      "CANCEL_REQUESTED",
    );
    expect(
      await store.cancel(running.id, claim.leaseOwner, claim.attemptNumber),
    ).toBe(true);
  });

  it("abandons an expired attempt and recovers the job without exposing partial output", async () => {
    const queued = await store.enqueue(
      maintenanceJob(`stale-${randomUUID()}`, 2),
    );
    const first = await store.claimNext("stale-worker", 30);
    expect(first?.id).toBe(queued.id);
    if (!first) return;
    expect(
      await store.saveCheckpoint(first.id, first.leaseOwner, {
        completedBatches: 2,
      }),
    ).toBe(true);
    await pool.query(
      "update public.jobs set locked_until = now() - interval '1 second' where id = $1",
      [queued.id],
    );

    expect(await store.recoverStaleLeases()).toBe(1);
    const recovered = await pool.query<{
      readonly status: string;
      readonly result: unknown;
      readonly checkpoint: unknown;
    }>("select status, result, checkpoint from public.jobs where id = $1", [
      queued.id,
    ]);
    expect(recovered.rows[0]?.status).toBe("PENDING");
    expect(recovered.rows[0]?.result).toBeNull();
    expect(recovered.rows[0]?.checkpoint).toEqual({ completedBatches: 2 });

    const second = await store.claimNext("recovery-worker", 30);
    expect(second?.attemptNumber).toBe(2);
    const abandoned = await pool.query<{ readonly status: string }>(
      "select status from public.job_attempts where job_id = $1 and attempt_number = 1",
      [queued.id],
    );
    expect(abandoned.rows[0]?.status).toBe("ABANDONED");
    if (second)
      await store.cancel(second.id, second.leaseOwner, second.attemptNumber);
  });
});

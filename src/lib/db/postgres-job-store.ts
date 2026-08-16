import "@/lib/server-only";

import type { Pool, QueryResultRow } from "pg";

import type {
  ClaimedJob,
  DurableJobStore,
  EnqueueJobInput,
  HeartbeatResult,
  JobFailure,
} from "@/lib/application/ports/job-runner";
import {
  jobHandlerResultSchema,
  jobPayloadSchema,
  jobRecordSchema,
  type JobHandlerResult,
  type JobRecord,
} from "@/lib/domain/entities/job";
import {
  jobIdSchema,
  projectIdSchema,
  type JobId,
  type ProjectId,
} from "@/lib/domain/value-objects/identifiers";
import {
  safeMetadataSchema,
  type SafeMetadata,
} from "@/lib/domain/value-objects/safe-metadata";

interface JobRow extends QueryResultRow {
  readonly id: string;
  readonly project_id: string;
  readonly analysis_run_id: string | null;
  readonly job_type: string;
  readonly status: string;
  readonly idempotency_key: string;
  readonly payload: unknown;
  readonly priority: number;
  readonly requested_by: string;
  readonly correlation_id: string;
  readonly attempt_count: number;
  readonly max_attempts: number;
  readonly available_at: Date | string;
  readonly locked_by: string | null;
  readonly locked_until: Date | string | null;
  readonly cancel_requested_at: Date | string | null;
  readonly checkpoint: unknown;
}

function toIso(value: Date | string): string {
  return value instanceof Date
    ? value.toISOString()
    : new Date(value).toISOString();
}

function toNullableIso(value: Date | string | null): string | null {
  return value === null ? null : toIso(value);
}

function mapJob(row: JobRow): JobRecord {
  return jobRecordSchema.parse({
    id: row.id,
    projectId: row.project_id,
    analysisRunId: row.analysis_run_id,
    type: row.job_type,
    status: row.status,
    idempotencyKey: row.idempotency_key,
    payload: jobPayloadSchema.parse(row.payload),
    priority: row.priority,
    requestedBy: row.requested_by,
    correlationId: row.correlation_id,
    attemptCount: row.attempt_count,
    maxAttempts: row.max_attempts,
    availableAt: toIso(row.available_at),
    lockedBy: row.locked_by,
    lockedUntil: toNullableIso(row.locked_until),
    cancelRequestedAt: toNullableIso(row.cancel_requested_at),
    checkpoint: safeMetadataSchema.parse(row.checkpoint),
  });
}

export class PostgresJobStore implements DurableJobStore {
  readonly #pool: Pool;

  constructor(pool: Pool) {
    this.#pool = pool;
  }

  async enqueue(input: EnqueueJobInput): Promise<JobRecord> {
    const result = await this.#pool.query<JobRow>(
      `select * from app_private.enqueue_job($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        input.projectId,
        input.analysisRunId ?? null,
        input.type,
        input.idempotencyKey,
        input.payload,
        input.priority,
        input.requestedBy,
        input.correlationId,
        input.maxAttempts,
        input.availableAt ?? null,
      ],
    );
    const row = result.rows[0];
    if (!row) throw new Error("enqueue_job did not return a job");
    return mapJob(row);
  }

  async claimNext(
    workerId: string,
    leaseSeconds: number,
  ): Promise<ClaimedJob | null> {
    const result = await this.#pool.query<JobRow>(
      "select * from app_private.claim_job($1, $2)",
      [workerId, leaseSeconds],
    );
    const row = result.rows[0];
    if (!row) return null;
    if (row.locked_by === null || row.locked_until === null) {
      throw new Error("Claimed job is missing its lease");
    }
    return {
      ...mapJob(row),
      attemptNumber: row.attempt_count,
      leaseOwner: row.locked_by,
      leaseExpiresAt: toIso(row.locked_until),
    };
  }

  async heartbeat(
    jobId: JobId,
    workerId: string,
    leaseSeconds: number,
  ): Promise<HeartbeatResult> {
    const result = await this.#pool.query<{ readonly heartbeat_job: string }>(
      "select app_private.heartbeat_job($1, $2, $3)",
      [jobId, workerId, leaseSeconds],
    );
    const heartbeat = result.rows[0]?.heartbeat_job;
    if (
      heartbeat === "ACTIVE" ||
      heartbeat === "CANCEL_REQUESTED" ||
      heartbeat === "LEASE_LOST"
    ) {
      return heartbeat;
    }
    throw new Error("heartbeat_job returned an unknown state");
  }

  async saveCheckpoint(
    jobId: JobId,
    workerId: string,
    checkpoint: SafeMetadata,
  ): Promise<boolean> {
    const safeCheckpoint = safeMetadataSchema.parse(checkpoint);
    const result = await this.#pool.query<{
      readonly save_job_checkpoint: boolean;
    }>("select app_private.save_job_checkpoint($1, $2, $3)", [
      jobId,
      workerId,
      safeCheckpoint,
    ]);
    return result.rows[0]?.save_job_checkpoint ?? false;
  }

  async complete(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
    result: JobHandlerResult,
  ): Promise<boolean> {
    const safeResult = jobHandlerResultSchema.parse(result);
    const completed = await this.#pool.query<{
      readonly complete_job: boolean;
    }>("select app_private.complete_job($1, $2, $3, $4, $5)", [
      jobId,
      workerId,
      attemptNumber,
      safeResult,
      safeResult.metrics,
    ]);
    return completed.rows[0]?.complete_job ?? false;
  }

  async fail(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
    failure: JobFailure,
    retryAt: Date | null,
  ): Promise<"RETRY_SCHEDULED" | "FAILED" | "LEASE_LOST"> {
    const safeDetails = safeMetadataSchema.parse(failure.safeDetails);
    const result = await this.#pool.query<{ readonly fail_job: string }>(
      "select app_private.fail_job($1, $2, $3, $4, $5, $6, $7)",
      [
        jobId,
        workerId,
        attemptNumber,
        failure.retryable,
        failure.code,
        safeDetails,
        retryAt,
      ],
    );
    const state = result.rows[0]?.fail_job;
    if (
      state === "RETRY_SCHEDULED" ||
      state === "FAILED" ||
      state === "LEASE_LOST"
    ) {
      return state;
    }
    throw new Error("fail_job returned an unknown state");
  }

  async cancel(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
  ): Promise<boolean> {
    const result = await this.#pool.query<{
      readonly cancel_claimed_job: boolean;
    }>("select app_private.cancel_claimed_job($1, $2, $3)", [
      jobId,
      workerId,
      attemptNumber,
    ]);
    return result.rows[0]?.cancel_claimed_job ?? false;
  }

  async requestCancellation(
    projectId: ProjectId,
    jobId: JobId,
  ): Promise<boolean> {
    projectIdSchema.parse(projectId);
    jobIdSchema.parse(jobId);
    const result = await this.#pool.query<{
      readonly request_job_cancellation: boolean;
    }>("select app_private.request_job_cancellation($1, $2)", [
      projectId,
      jobId,
    ]);
    return result.rows[0]?.request_job_cancellation ?? false;
  }

  async recoverStaleLeases(): Promise<number> {
    const result = await this.#pool.query<{
      readonly recover_stale_job_leases: number;
    }>("select app_private.recover_stale_job_leases()");
    return result.rows[0]?.recover_stale_job_leases ?? 0;
  }
}

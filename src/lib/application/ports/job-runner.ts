import type {
  JobHandlerResult,
  JobPayload,
  JobRecord,
} from "@/lib/domain/entities/job";
import type { JobType } from "@/lib/domain/enums";
import type {
  AnalysisRunId,
  JobId,
  ProjectId,
  UserId,
} from "@/lib/domain/value-objects/identifiers";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";
import type { CorrelationId } from "@/lib/observability/correlation-id";

export interface EnqueueJobInput {
  readonly projectId: ProjectId;
  readonly analysisRunId?: AnalysisRunId;
  readonly type: JobType;
  readonly idempotencyKey: string;
  readonly payload: JobPayload;
  readonly priority: number;
  readonly requestedBy: UserId;
  readonly correlationId: CorrelationId;
  readonly maxAttempts: number;
  readonly availableAt?: Date;
}

export interface ClaimedJob extends JobRecord {
  readonly attemptNumber: number;
  readonly leaseOwner: string;
  readonly leaseExpiresAt: string;
}

export type HeartbeatResult = "ACTIVE" | "CANCEL_REQUESTED" | "LEASE_LOST";

export interface JobFailure {
  readonly code: string;
  readonly retryable: boolean;
  readonly safeDetails: SafeMetadata;
}

export interface DurableJobStore {
  enqueue(input: EnqueueJobInput): Promise<JobRecord>;
  claimNext(workerId: string, leaseSeconds: number): Promise<ClaimedJob | null>;
  heartbeat(
    jobId: JobId,
    workerId: string,
    leaseSeconds: number,
  ): Promise<HeartbeatResult>;
  saveCheckpoint(
    jobId: JobId,
    workerId: string,
    checkpoint: SafeMetadata,
  ): Promise<boolean>;
  complete(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
    result: JobHandlerResult,
  ): Promise<boolean>;
  fail(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
    failure: JobFailure,
    retryAt: Date | null,
  ): Promise<"RETRY_SCHEDULED" | "FAILED" | "LEASE_LOST">;
  cancel(
    jobId: JobId,
    workerId: string,
    attemptNumber: number,
  ): Promise<boolean>;
  requestCancellation(projectId: ProjectId, jobId: JobId): Promise<boolean>;
  recoverStaleLeases(): Promise<number>;
}

export interface JobHandlerContext {
  readonly signal: AbortSignal;
  readonly jobId: JobId;
  readonly attemptNumber: number;
  readonly checkpoint: SafeMetadata;
  saveCheckpoint(checkpoint: SafeMetadata): Promise<void>;
}

export interface JobHandler<TPayload extends JobPayload = JobPayload> {
  readonly type: TPayload["type"];
  execute(
    payload: TPayload,
    context: JobHandlerContext,
  ): Promise<JobHandlerResult>;
}

export interface JobRunner {
  runOnce(signal: AbortSignal): Promise<boolean>;
}

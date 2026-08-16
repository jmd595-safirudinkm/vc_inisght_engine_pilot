import type {
  DurableJobStore,
  JobHandler,
  JobRunner,
} from "@/lib/application/ports/job-runner";
import { DomainError } from "@/lib/domain/errors";
import type { JobType } from "@/lib/domain/enums";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";
import { claimJob } from "@/lib/jobs/claim-job";
import { defaultRetryPolicy, type RetryPolicy } from "@/lib/jobs/retry-policy";

export class JobHandlerRegistry {
  readonly #handlers = new Map<JobType, JobHandler>();

  register(handler: JobHandler): void {
    if (this.#handlers.has(handler.type)) {
      throw new Error(`A handler is already registered for ${handler.type}`);
    }
    this.#handlers.set(handler.type, handler);
  }

  resolve(type: JobType): JobHandler {
    const handler = this.#handlers.get(type);
    if (!handler) {
      throw new DomainError({
        code: "POLICY_VIOLATION",
        message: `No job handler is registered for ${type}`,
        retryable: false,
        statusCode: 422,
      });
    }
    return handler;
  }

  registeredTypes(): readonly JobType[] {
    return [...this.#handlers.keys()].sort();
  }
}

export interface DurableJobRunnerOptions {
  readonly store: DurableJobStore;
  readonly registry: JobHandlerRegistry;
  readonly workerId: string;
  readonly leaseSeconds: number;
  readonly heartbeatIntervalMs: number;
  readonly retryPolicy?: RetryPolicy;
}

function safeFailureDetails(error: unknown): SafeMetadata {
  if (error instanceof DomainError) {
    return { domainError: true, statusCode: error.statusCode };
  }
  return { domainError: false };
}

export class DurableJobRunner implements JobRunner {
  readonly #store: DurableJobStore;
  readonly #registry: JobHandlerRegistry;
  readonly #workerId: string;
  readonly #leaseSeconds: number;
  readonly #heartbeatIntervalMs: number;
  readonly #retryPolicy: RetryPolicy;

  constructor(options: DurableJobRunnerOptions) {
    this.#store = options.store;
    this.#registry = options.registry;
    this.#workerId = options.workerId;
    this.#leaseSeconds = options.leaseSeconds;
    this.#heartbeatIntervalMs = options.heartbeatIntervalMs;
    this.#retryPolicy = options.retryPolicy ?? defaultRetryPolicy;
  }

  async runOnce(signal: AbortSignal): Promise<boolean> {
    const job = await claimJob(this.#store, this.#workerId, this.#leaseSeconds);
    if (!job) return false;

    const execution = new AbortController();
    const abortFromWorker = () => execution.abort(signal.reason);
    signal.addEventListener("abort", abortFromWorker, { once: true });

    const heartbeat = setInterval(() => {
      void this.#store
        .heartbeat(job.id, this.#workerId, this.#leaseSeconds)
        .then((result) => {
          if (result !== "ACTIVE") execution.abort(result);
        })
        .catch(() => execution.abort("HEARTBEAT_FAILED"));
    }, this.#heartbeatIntervalMs);

    try {
      const handler = this.#registry.resolve(job.type);
      const result = await handler.execute(job.payload, {
        signal: execution.signal,
        jobId: job.id,
        attemptNumber: job.attemptNumber,
        checkpoint: job.checkpoint,
        saveCheckpoint: async (checkpoint) => {
          const saved = await this.#store.saveCheckpoint(
            job.id,
            this.#workerId,
            checkpoint,
          );
          if (!saved)
            throw new Error("Job lease was lost while saving a checkpoint");
        },
      });

      if (execution.signal.aborted) {
        await this.#store.cancel(job.id, this.#workerId, job.attemptNumber);
      } else {
        await this.#store.complete(
          job.id,
          this.#workerId,
          job.attemptNumber,
          result,
        );
      }
    } catch (error) {
      if (execution.signal.aborted) {
        await this.#store.cancel(job.id, this.#workerId, job.attemptNumber);
      } else {
        const decision = this.#retryPolicy.decide(
          error,
          job.attemptNumber,
          job.maxAttempts,
        );
        const retryAt = decision.retryable
          ? new Date(Date.now() + decision.delayMs)
          : null;
        await this.#store.fail(
          job.id,
          this.#workerId,
          job.attemptNumber,
          {
            code: decision.errorCode,
            retryable: decision.retryable,
            safeDetails: safeFailureDetails(error),
          },
          retryAt,
        );
      }
    } finally {
      clearInterval(heartbeat);
      signal.removeEventListener("abort", abortFromWorker);
    }

    return true;
  }
}

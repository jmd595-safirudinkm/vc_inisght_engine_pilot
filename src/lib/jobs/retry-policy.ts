import { DomainError } from "@/lib/domain/errors";

export interface RetryDecision {
  readonly retryable: boolean;
  readonly errorCode: string;
  readonly delayMs: number;
}

export interface RetryPolicyOptions {
  readonly baseDelayMs: number;
  readonly maxDelayMs: number;
  readonly jitterRatio: number;
  readonly random?: () => number;
}

export class RetryPolicy {
  readonly #baseDelayMs: number;
  readonly #maxDelayMs: number;
  readonly #jitterRatio: number;
  readonly #random: () => number;

  constructor(options: RetryPolicyOptions) {
    this.#baseDelayMs = options.baseDelayMs;
    this.#maxDelayMs = options.maxDelayMs;
    this.#jitterRatio = options.jitterRatio;
    this.#random = options.random ?? Math.random;
  }

  decide(
    error: unknown,
    attemptNumber: number,
    maxAttempts: number,
  ): RetryDecision {
    const retryable =
      error instanceof DomainError &&
      error.retryable &&
      attemptNumber < maxAttempts;
    const errorCode =
      error instanceof DomainError ? error.code : "INTERNAL_ERROR";

    if (!retryable) {
      return { retryable: false, errorCode, delayMs: 0 };
    }

    const exponentialDelay = Math.min(
      this.#maxDelayMs,
      this.#baseDelayMs * 2 ** Math.max(0, attemptNumber - 1),
    );
    const jitter = exponentialDelay * this.#jitterRatio * this.#random();
    return {
      retryable: true,
      errorCode,
      delayMs: Math.round(
        Math.min(this.#maxDelayMs, exponentialDelay + jitter),
      ),
    };
  }
}

export const defaultRetryPolicy = new RetryPolicy({
  baseDelayMs: 1_000,
  maxDelayMs: 15 * 60_000,
  jitterRatio: 0.2,
});

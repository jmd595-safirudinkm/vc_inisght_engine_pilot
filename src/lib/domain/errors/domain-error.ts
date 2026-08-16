import { z } from "zod";

import { errorCodeSchema, type ErrorCode } from "./error-codes";
import {
  correlationIdSchema,
  type CorrelationId,
} from "@/lib/observability/correlation-id";
import type { JsonObject } from "@/types/json";

export type FieldErrors = Readonly<Record<string, readonly string[]>>;

export interface DomainErrorOptions {
  readonly code: ErrorCode;
  readonly message: string;
  readonly retryable: boolean;
  readonly statusCode: number;
  readonly fieldErrors?: FieldErrors;
  readonly details?: JsonObject;
}

export class DomainError extends Error {
  readonly code: ErrorCode;
  readonly retryable: boolean;
  readonly statusCode: number;
  readonly fieldErrors: FieldErrors;
  readonly details: JsonObject;

  constructor(options: DomainErrorOptions) {
    super(options.message);
    this.name = "DomainError";
    this.code = options.code;
    this.retryable = options.retryable;
    this.statusCode = options.statusCode;
    this.fieldErrors = options.fieldErrors ?? {};
    this.details = options.details ?? {};
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, fieldErrors: FieldErrors = {}) {
    super({
      code: "VALIDATION_ERROR",
      message,
      retryable: false,
      statusCode: 400,
      fieldErrors,
    });
    this.name = "ValidationError";
  }
}

export class NotFoundError extends DomainError {
  constructor(message: string) {
    super({ code: "NOT_FOUND", message, retryable: false, statusCode: 404 });
    this.name = "NotFoundError";
  }
}

export class ConflictError extends DomainError {
  constructor(message: string) {
    super({ code: "CONFLICT", message, retryable: false, statusCode: 409 });
    this.name = "ConflictError";
  }
}

export class AuthorizationError extends DomainError {
  constructor(message = "You are not authorized to perform this action") {
    super({ code: "FORBIDDEN", message, retryable: false, statusCode: 403 });
    this.name = "AuthorizationError";
  }
}

export class PolicyViolationError extends DomainError {
  constructor(message: string, details: JsonObject = {}) {
    super({
      code: "POLICY_VIOLATION",
      message,
      retryable: false,
      statusCode: 422,
      details,
    });
    this.name = "PolicyViolationError";
  }
}

export const apiErrorEnvelopeSchema = z.object({
  error: z.object({
    code: errorCodeSchema,
    message: z.string().min(1),
    retryable: z.boolean(),
    fieldErrors: z.record(z.string(), z.array(z.string())),
    details: z.record(z.string(), z.json()),
  }),
  correlationId: correlationIdSchema,
});

export type ApiErrorEnvelope = z.infer<typeof apiErrorEnvelopeSchema>;

export function toApiErrorEnvelope(
  error: unknown,
  correlationId: CorrelationId,
): ApiErrorEnvelope {
  const safeError =
    error instanceof DomainError
      ? error
      : new DomainError({
          code: "INTERNAL_ERROR",
          message: "An unexpected error occurred",
          retryable: false,
          statusCode: 500,
        });

  return {
    error: {
      code: safeError.code,
      message: safeError.message,
      retryable: safeError.retryable,
      fieldErrors: Object.fromEntries(
        Object.entries(safeError.fieldErrors).map(([key, messages]) => [
          key,
          [...messages],
        ]),
      ),
      details: safeError.details,
    },
    correlationId,
  };
}

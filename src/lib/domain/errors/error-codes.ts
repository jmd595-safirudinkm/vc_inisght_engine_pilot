import { z } from "zod";

export const ERROR_CODES = [
  "VALIDATION_ERROR",
  "AUTHENTICATION_REQUIRED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "POLICY_VIOLATION",
  "CANCELLED",
  "LEASE_LOST",
  "DEPENDENCY_UNAVAILABLE",
  "TRANSIENT_INFRASTRUCTURE_ERROR",
  "INTERNAL_ERROR",
] as const;

export const errorCodeSchema = z.enum(ERROR_CODES);
export type ErrorCode = z.infer<typeof errorCodeSchema>;

import { z } from "zod";

import { correlationIdSchema } from "@/lib/observability/correlation-id";

export const idempotencyKeySchema = z
  .string()
  .trim()
  .min(8)
  .max(200)
  .regex(/^[A-Za-z0-9._:-]+$/);

export const paginationRequestSchema = z.object({
  cursor: z.string().trim().min(1).max(1_024).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export const asynchronousAcceptedSchema = z.object({
  jobId: z.uuid(),
  status: z.literal("PENDING"),
  statusUrl: z.string().startsWith("/api/jobs/"),
  correlationId: correlationIdSchema,
});

export type PaginationRequest = z.infer<typeof paginationRequestSchema>;
export type AsynchronousAccepted = z.infer<typeof asynchronousAcceptedSchema>;

import { randomUUID } from "node:crypto";

import { z } from "zod";

export const correlationIdSchema = z.uuid().brand<"CorrelationId">();
export type CorrelationId = z.infer<typeof correlationIdSchema>;

export function createCorrelationId(): CorrelationId {
  return correlationIdSchema.parse(randomUUID());
}

export function resolveCorrelationId(
  candidate: string | null | undefined,
): CorrelationId {
  const result = correlationIdSchema.safeParse(candidate);
  return result.success ? result.data : createCorrelationId();
}

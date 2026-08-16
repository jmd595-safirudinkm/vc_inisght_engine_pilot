import { z } from "zod";

import { scanModeSchema } from "@/lib/domain/enums";

export const profilePolicySchema = z.object({
  policyVersion: z.string().trim().min(1).max(64),
  preferredScanMode: scanModeSchema,
  rowBudget: z.number().int().positive(),
  byteBudget: z.number().int().positive(),
  durationBudgetMs: z.number().int().min(1_000).max(86_400_000),
  memoryBudgetBytes: z.number().int().positive(),
  diskBudgetBytes: z.number().int().positive(),
  columnBatchSize: z.number().int().min(1).max(20),
  topValuesLimit: z.number().int().min(0).max(100),
  allowMaskedSamples: z.boolean().default(false),
  sampleSeed: z.number().int().nonnegative().optional(),
});

export type ProfilePolicy = z.infer<typeof profilePolicySchema>;

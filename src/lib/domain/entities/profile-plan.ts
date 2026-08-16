import { z } from "zod";

import { profileEngineSchema, scanModeSchema } from "@/lib/domain/enums";
import { profilePolicySchema } from "@/lib/domain/policies/profile-policy";
import { datasetFingerprintSchema } from "@/lib/domain/value-objects/dataset-fingerprint";
import { datasetLocatorSchema } from "@/lib/domain/value-objects/dataset-locator";
import { safeMetadataSchema } from "@/lib/domain/value-objects/safe-metadata";

export const profileEstimateSchema = z.object({
  estimatedRows: z.number().int().nonnegative().nullable(),
  estimatedBytes: z.number().int().nonnegative().nullable(),
  estimationMethod: z.string().trim().min(1).max(128),
  costClass: z.enum(["LOW", "MEDIUM", "HIGH", "UNKNOWN"]),
  canCompleteWithinPolicy: z.boolean(),
  warnings: z.array(z.string().trim().min(1).max(1_000)).max(100),
  metadata: safeMetadataSchema,
});

export const profilePlanBatchSchema = z.object({
  batchId: z.string().trim().min(1).max(128),
  kind: z.enum(["DATASET", "UNIVERSAL", "NUMERIC", "CATEGORICAL", "TEMPORAL"]),
  columnNames: z.array(z.string().trim().min(1).max(256)).max(20),
  metricNames: z.array(z.string().trim().min(1).max(128)).min(1).max(100),
});

export const profilePlanSchema = z.object({
  planVersion: z.string().trim().min(1).max(64),
  deterministicHash: z.string().trim().min(16).max(512),
  locator: datasetLocatorSchema,
  fingerprint: datasetFingerprintSchema,
  engine: profileEngineSchema,
  scanMode: scanModeSchema,
  policy: profilePolicySchema,
  estimate: profileEstimateSchema,
  batches: z.array(profilePlanBatchSchema).min(1),
});

export const profileBatchMetricSchema = z.object({
  columnName: z.string().trim().min(1).max(256).optional(),
  metricName: z.string().trim().min(1).max(128),
  value: z.json(),
  exactness: z.enum([
    "EXACT",
    "APPROXIMATE",
    "INFERRED",
    "SUPPRESSED",
    "UNAVAILABLE",
  ]),
  method: z.string().trim().min(1).max(128),
});

export const profileBatchResultSchema = z.object({
  batchId: z.string().trim().min(1).max(128),
  status: z.enum(["SUCCEEDED", "FAILED", "CANCELLED"]),
  rowsObserved: z.number().int().nonnegative(),
  metrics: z.array(profileBatchMetricSchema).max(10_000),
  warnings: z.array(z.string().trim().min(1).max(1_000)).max(100),
  cost: safeMetadataSchema,
  errorCode: z.string().trim().min(1).max(128).optional(),
});

export type ProfileEstimate = z.infer<typeof profileEstimateSchema>;
export type ProfilePlan = z.infer<typeof profilePlanSchema>;
export type ProfilePlanBatch = z.infer<typeof profilePlanBatchSchema>;
export type ProfileBatchResult = z.infer<typeof profileBatchResultSchema>;

import { z } from "zod";

import { jobStatusSchema, stageCodeSchema } from "@/lib/domain/enums";
import { correlationIdSchema } from "@/lib/observability/correlation-id";
import {
  analysisRunIdSchema,
  datasetIdSchema,
  datasetVersionIdSchema,
  jobIdSchema,
  opportunityIdSchema,
  projectIdSchema,
  userIdSchema,
} from "@/lib/domain/value-objects/identifiers";
import { safeMetadataSchema } from "@/lib/domain/value-objects/safe-metadata";

const jobScopeSchema = z.strictObject({
  projectId: projectIdSchema,
  requestedBy: userIdSchema,
  correlationId: correlationIdSchema,
});

export const jobPayloadSchema = z.discriminatedUnion("type", [
  jobScopeSchema.extend({
    type: z.literal("DISCOVER_DATASETS"),
    dataSourceId: z.uuid(),
  }),
  jobScopeSchema.extend({
    type: z.literal("PROFILE_DATASET"),
    datasetId: datasetIdSchema,
    datasetVersionId: datasetVersionIdSchema,
    profilePolicyVersion: z.string().trim().min(1).max(64),
  }),
  jobScopeSchema.extend({
    type: z.literal("DISCOVER_OPPORTUNITIES"),
    analysisRunId: analysisRunIdSchema,
  }),
  jobScopeSchema.extend({
    type: z.literal("RUN_STAGE"),
    analysisRunId: analysisRunIdSchema,
    opportunityId: opportunityIdSchema,
    stage: stageCodeSchema.exclude(["OPPORTUNITY_DISCOVERY"]),
    inputSignature: z.string().trim().min(16).max(512),
  }),
  jobScopeSchema.extend({
    type: z.literal("EXPORT_REPORT"),
    analysisRunId: analysisRunIdSchema,
    opportunityId: opportunityIdSchema.optional(),
    reportType: z.enum([
      "RUN_SUMMARY",
      "OPPORTUNITY_DETAIL",
      "FULL_RECOMMENDATION",
    ]),
  }),
  jobScopeSchema.extend({
    type: z.literal("MAINTENANCE"),
    operation: z.enum(["RECOVER_STALE_LEASES", "CLEAN_ORPHANED_TEMP_FILES"]),
  }),
]);

export const jobRecordSchema = z.object({
  id: jobIdSchema,
  projectId: projectIdSchema,
  analysisRunId: analysisRunIdSchema.nullable(),
  type: z.enum([
    "DISCOVER_DATASETS",
    "PROFILE_DATASET",
    "DISCOVER_OPPORTUNITIES",
    "RUN_STAGE",
    "EXPORT_REPORT",
    "MAINTENANCE",
  ]),
  status: jobStatusSchema,
  idempotencyKey: z.string().trim().min(8).max(200),
  payload: jobPayloadSchema,
  priority: z.number().int().min(-100).max(100),
  requestedBy: userIdSchema,
  correlationId: correlationIdSchema,
  attemptCount: z.number().int().nonnegative(),
  maxAttempts: z.number().int().min(1).max(20),
  availableAt: z.iso.datetime({ offset: true }),
  lockedBy: z.string().nullable(),
  lockedUntil: z.iso.datetime({ offset: true }).nullable(),
  cancelRequestedAt: z.iso.datetime({ offset: true }).nullable(),
  checkpoint: safeMetadataSchema,
});

const outputReferenceSchema = z.object({
  resourceType: z.enum([
    "DATASET_PROFILE",
    "OPPORTUNITY",
    "STAGE_ARTIFACT",
    "REPORT_EXPORT",
    "SOURCE_OPERATION",
  ]),
  resourceId: z.uuid(),
});

export const jobHandlerResultSchema = z.object({
  outputReferences: z.array(outputReferenceSchema).max(10_000),
  metrics: safeMetadataSchema,
});

export const jobResultSchema = z.discriminatedUnion("status", [
  z.object({
    jobId: jobIdSchema,
    status: z.literal("SUCCEEDED"),
    outputReferences: z.array(outputReferenceSchema).max(10_000),
    completedAt: z.iso.datetime({ offset: true }),
  }),
  z.object({
    jobId: jobIdSchema,
    status: z.literal("FAILED"),
    errorCode: z.string().trim().min(1).max(128),
    retryable: z.literal(false),
    completedAt: z.iso.datetime({ offset: true }),
  }),
  z.object({
    jobId: jobIdSchema,
    status: z.literal("CANCELLED"),
    completedAt: z.iso.datetime({ offset: true }),
  }),
]);

export type JobPayload = z.infer<typeof jobPayloadSchema>;
export type JobRecord = z.infer<typeof jobRecordSchema>;
export type JobHandlerResult = z.infer<typeof jobHandlerResultSchema>;
export type JobResult = z.infer<typeof jobResultSchema>;

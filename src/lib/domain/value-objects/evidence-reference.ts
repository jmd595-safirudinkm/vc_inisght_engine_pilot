import { z } from "zod";

import {
  artifactIdSchema,
  columnProfileIdSchema,
  datasetProfileIdSchema,
  datasetVersionIdSchema,
} from "./identifiers";

const factPathSchema = z.string().trim().min(1).max(512).startsWith("/");

export const evidenceReferenceSchema = z.discriminatedUnion("refType", [
  z.object({
    refType: z.literal("BUSINESS_CONTEXT"),
    refId: z.uuid(),
    factPath: factPathSchema,
  }),
  z.object({
    refType: z.literal("DATASET_PROFILE"),
    refId: datasetProfileIdSchema,
    datasetVersionId: datasetVersionIdSchema,
    factPath: factPathSchema,
  }),
  z.object({
    refType: z.literal("COLUMN_PROFILE"),
    refId: columnProfileIdSchema,
    datasetProfileId: datasetProfileIdSchema,
    datasetVersionId: datasetVersionIdSchema,
    columnName: z.string().trim().min(1).max(256),
    factPath: factPathSchema,
  }),
  z.object({
    refType: z.literal("STAGE_ARTIFACT"),
    refId: artifactIdSchema,
    factPath: factPathSchema,
  }),
]);

export type EvidenceReference = z.infer<typeof evidenceReferenceSchema>;

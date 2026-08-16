import { z } from "zod";

import { safeMetadataSchema } from "./safe-metadata";

export const datasetFingerprintSchema = z.object({
  value: z.string().trim().min(16).max(512),
  strategy: z.string().trim().min(1).max(128),
  strategyVersion: z.string().trim().min(1).max(64),
  observedAt: z.iso.datetime({ offset: true }),
  sourceSnapshot: safeMetadataSchema,
});

export type DatasetFingerprint = z.infer<typeof datasetFingerprintSchema>;

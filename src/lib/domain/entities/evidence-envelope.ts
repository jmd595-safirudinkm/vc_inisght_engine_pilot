import { z } from "zod";

import { stageCodeSchema } from "@/lib/domain/enums";
import { evidenceReferenceSchema } from "@/lib/domain/value-objects/evidence-reference";

export const assumptionSchema = z.object({
  statement: z.string().trim().min(1).max(2_000),
  impact: z.string().trim().min(1).max(2_000),
  validationNeeded: z.string().trim().min(1).max(2_000),
});

export const blockerSchema = z.object({
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  statement: z.string().trim().min(1).max(2_000),
  evidenceRefs: z.array(evidenceReferenceSchema).max(100),
});

export const confidenceSchema = z.object({
  score: z.number().min(0).max(1),
  label: z.enum(["LOW", "MEDIUM", "HIGH"]),
  rationale: z.string().trim().min(1).max(2_000),
});

export const evidenceEnvelopeSchema = z.object({
  artifactMeta: z.object({
    stage: stageCodeSchema,
    schemaVersion: z.string().trim().min(1).max(64),
    factualCutoff: z.iso.datetime({ offset: true }),
    evidenceRefs: z.array(evidenceReferenceSchema).max(1_000),
    assumptions: z.array(assumptionSchema).max(100),
    blockers: z.array(blockerSchema).max(100),
    confidence: confidenceSchema,
    generatedAt: z.iso.datetime({ offset: true }),
  }),
  recommendations: z.array(z.json()).max(1_000),
});

export type EvidenceEnvelope = z.infer<typeof evidenceEnvelopeSchema>;

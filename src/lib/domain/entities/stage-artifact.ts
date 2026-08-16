import { z } from "zod";

import {
  artifactStatusSchema,
  dependencyTypeSchema,
  stageCodeSchema,
} from "@/lib/domain/enums";
import { evidenceEnvelopeSchema } from "@/lib/domain/entities/evidence-envelope";
import {
  agentCallIdSchema,
  analysisRunIdSchema,
  artifactIdSchema,
  opportunityIdSchema,
} from "@/lib/domain/value-objects/identifiers";

export const stageArtifactSchema = z
  .object({
    id: artifactIdSchema,
    analysisRunId: analysisRunIdSchema,
    opportunityId: opportunityIdSchema,
    stage: stageCodeSchema.exclude(["OPPORTUNITY_DISCOVERY"]),
    version: z.number().int().positive(),
    status: artifactStatusSchema,
    content: evidenceEnvelopeSchema,
    summary: z.string().trim().min(1).max(10_000),
    promptVersion: z.string().trim().min(1).max(64),
    contextPolicyVersion: z.string().trim().min(1).max(64),
    schemaVersion: z.string().trim().min(1).max(64),
    inputSignature: z.string().trim().min(16).max(512),
    createdByAgentCallId: agentCallIdSchema,
    supersedesArtifactId: artifactIdSchema.optional(),
    staleReason: z.string().trim().min(1).max(2_000).optional(),
    createdAt: z.iso.datetime({ offset: true }),
  })
  .superRefine((artifact, context) => {
    if (artifact.content.artifactMeta.stage !== artifact.stage) {
      context.addIssue({
        code: "custom",
        path: ["content", "artifactMeta", "stage"],
        message: "Artifact content stage must match the artifact stage",
      });
    }
    if (artifact.status === "STALE" && artifact.staleReason === undefined) {
      context.addIssue({
        code: "custom",
        path: ["staleReason"],
        message: "Stale artifacts require a reason",
      });
    }
  });

export const artifactDependencySchema = z
  .object({
    artifactId: artifactIdSchema,
    dependsOnArtifactId: artifactIdSchema,
    dependencyType: dependencyTypeSchema,
    createdAt: z.iso.datetime({ offset: true }),
  })
  .refine(
    (dependency) => dependency.artifactId !== dependency.dependsOnArtifactId,
    {
      message: "An artifact cannot depend on itself",
    },
  );

export type StageArtifact = z.infer<typeof stageArtifactSchema>;
export type ArtifactDependency = z.infer<typeof artifactDependencySchema>;

import { describe, expect, it } from "vitest";

import { profileResultSchema } from "@/lib/domain/entities/dataset-profile";
import { jobPayloadSchema } from "@/lib/domain/entities/job";
import { datasetLocatorSchema } from "@/lib/domain/value-objects/dataset-locator";
import { projectIdSchema } from "@/lib/domain/value-objects/identifiers";
import { safeMetadataSchema } from "@/lib/domain/value-objects/safe-metadata";
import { boundedProfileFixture } from "../fixtures/profiles/profile-result";

describe("foundation domain contracts", () => {
  it("brands only UUID identifiers", () => {
    expect(
      projectIdSchema.safeParse("00000000-0000-4000-8000-000000000001").success,
    ).toBe(true);
    expect(projectIdSchema.safeParse("project-1").success).toBe(false);
  });

  it("accepts CSV and requires worksheet identity for XLSX", () => {
    expect(
      datasetLocatorSchema.safeParse({
        sourceKind: "FILE",
        storageObjectId: "00000000-0000-4000-8000-000000000004",
        objectVersion: "1",
        format: "CSV",
      }).success,
    ).toBe(true);
    expect(
      datasetLocatorSchema.safeParse({
        sourceKind: "FILE",
        storageObjectId: "00000000-0000-4000-8000-000000000004",
        objectVersion: "1",
        format: "XLSX",
      }).success,
    ).toBe(false);
    expect(
      datasetLocatorSchema.safeParse({
        sourceKind: "FILE",
        storageObjectId: "00000000-0000-4000-8000-000000000004",
        objectVersion: "1",
        format: "XLS",
      }).success,
    ).toBe(false);
  });

  it("rejects sensitive keys in safe metadata at any depth", () => {
    expect(
      safeMetadataSchema.safeParse({ endpoint: "db.example.test" }).success,
    ).toBe(true);
    expect(
      safeMetadataSchema.safeParse({
        nested: { accessToken: "synthetic-sensitive-marker" },
      }).success,
    ).toBe(false);
  });

  it("accepts a truthful bounded profile", () => {
    expect(profileResultSchema.safeParse(boundedProfileFixture).success).toBe(
      true,
    );
  });

  it("rejects exact column facts from an incomplete scan", () => {
    const candidate = structuredClone(boundedProfileFixture);
    const column = candidate.columns[0];
    if (!column) throw new Error("Profile fixture is missing its column");
    column.nullCount = {
      exactness: "EXACT",
      value: 0,
      method: "incorrect-full-claim",
      evidence: {},
    };
    expect(profileResultSchema.safeParse(candidate).success).toBe(false);
  });

  it("rejects exposed SECRET top values", () => {
    const candidate = structuredClone(boundedProfileFixture);
    const column = candidate.columns[0];
    if (!column) throw new Error("Profile fixture is missing its column");
    column.classification = "SECRET";
    expect(profileResultSchema.safeParse(candidate).success).toBe(false);
  });

  it("rejects a profiling engine that does not match its source path", () => {
    const candidate = structuredClone(boundedProfileFixture);
    candidate.dataset.engine = "SNOWFLAKE_SQL";
    expect(profileResultSchema.safeParse(candidate).success).toBe(false);
  });

  it("rejects undeclared fields in a job payload", () => {
    const result = jobPayloadSchema.safeParse({
      type: "PROFILE_DATASET",
      projectId: "00000000-0000-4000-8000-000000000001",
      requestedBy: "00000000-0000-4000-8000-000000000006",
      correlationId: "00000000-0000-4000-8000-000000000007",
      datasetId: "00000000-0000-4000-8000-000000000008",
      datasetVersionId: "00000000-0000-4000-8000-000000000009",
      profilePolicyVersion: "v1",
      password: "synthetic-sensitive-marker",
    });
    expect(result.success).toBe(false);
  });
});

import { profileResultSchema } from "@/lib/domain/entities/dataset-profile";

const evidence = {};
const approximateCount = (value: number) => ({
  exactness: "APPROXIMATE" as const,
  value,
  method: "bounded-sample-v1",
  evidence,
});
const approximateScalar = (value: string | number | boolean) => ({
  exactness: "APPROXIMATE" as const,
  value,
  method: "bounded-sample-v1",
  evidence,
});

export const boundedProfileFixture = profileResultSchema.parse({
  dataset: {
    id: "00000000-0000-4000-8000-000000000003",
    datasetId: "00000000-0000-4000-8000-000000000001",
    datasetVersionId: "00000000-0000-4000-8000-000000000002",
    sourceKind: "FILE",
    locator: {
      sourceKind: "FILE",
      storageObjectId: "00000000-0000-4000-8000-000000000004",
      objectVersion: "object-version-1",
      format: "CSV",
    },
    fingerprint: {
      value: "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef",
      strategy: "sha256-parser",
      strategyVersion: "1.0.0",
      observedAt: "2026-08-16T12:00:00.000Z",
      sourceSnapshot: {},
    },
    profileVersion: "profile-v1",
    engine: "DUCKDB",
    engineVersion: "1.4.0",
    plannerVersion: "planner-v1",
    executionLocation: "WORKER",
    scanMode: "BOUNDED_SAMPLE",
    sampling: { strategy: "HEAD", rowBudget: 1000 },
    rowCount: approximateCount(100_000),
    rowsObserved: 1_000,
    completeScan: false,
    columnCount: {
      exactness: "EXACT",
      value: 1,
      method: "schema-metadata",
      evidence,
    },
    observedAt: "2026-08-16T12:00:00.000Z",
    warnings: ["Sample-derived statistics"],
    cost: { rowsObserved: 1000 },
  },
  columns: [
    {
      id: "00000000-0000-4000-8000-000000000005",
      datasetProfileId: "00000000-0000-4000-8000-000000000003",
      ordinalPosition: 1,
      columnName: "customer_id",
      sourceDataType: "VARCHAR",
      normalizedDataType: "STRING",
      isNullable: false,
      nullCount: approximateCount(0),
      nullRate: {
        exactness: "APPROXIMATE",
        value: 0,
        method: "bounded-sample-v1",
        evidence,
      },
      distinctCount: approximateCount(995),
      minimum: approximateScalar("C0001"),
      maximum: approximateScalar("C9999"),
      mean: {
        exactness: "UNAVAILABLE",
        value: null,
        method: "type-policy",
        reason: "Mean is not defined for strings",
        evidence,
      },
      topValues: {
        exactness: "APPROXIMATE",
        value: [],
        method: "bounded-top-k",
        evidence,
      },
      likelyKey: {
        exactness: "INFERRED",
        value: true,
        method: "key-detector-v1",
        evidence,
      },
      semanticType: {
        exactness: "INFERRED",
        value: "IDENTIFIER",
        method: "semantic-detector-v1",
        evidence,
      },
      classification: "INTERNAL",
    },
  ],
});

import { describe, expect, it } from "vitest";

import type { DataSourceConnector } from "@/lib/application/ports/connector";
import { connectorCapabilitiesSchema } from "@/lib/domain/entities/connector-capabilities";
import {
  profileBatchResultSchema,
  profileEstimateSchema,
  profilePlanSchema,
} from "@/lib/domain/entities/profile-plan";
import { datasetFingerprintSchema } from "@/lib/domain/value-objects/dataset-fingerprint";

const locator = {
  sourceKind: "POSTGRES" as const,
  namespace: ["public"],
  relation: "customers",
  relationKind: "TABLE" as const,
};

const fingerprint = datasetFingerprintSchema.parse({
  value: "0123456789abcdef0123456789abcdef",
  strategy: "schema-hash-observation",
  strategyVersion: "1",
  observedAt: "2026-08-16T12:00:00.000Z",
  sourceSnapshot: {},
});

const estimate = profileEstimateSchema.parse({
  estimatedRows: 1000,
  estimatedBytes: 100_000,
  estimationMethod: "metadata",
  costClass: "LOW",
  canCompleteWithinPolicy: true,
  warnings: [],
  metadata: {},
});

const policy = {
  policyVersion: "v1",
  preferredScanMode: "EXACT_FULL_SCAN" as const,
  rowBudget: 10_000,
  byteBudget: 10_000_000,
  durationBudgetMs: 60_000,
  memoryBudgetBytes: 100_000_000,
  diskBudgetBytes: 200_000_000,
  columnBatchSize: 10,
  topValuesLimit: 10,
  allowMaskedSamples: false,
};

const plan = profilePlanSchema.parse({
  planVersion: "v1",
  deterministicHash: "0123456789abcdef0123456789abcdef",
  locator,
  fingerprint,
  engine: "POSTGRES_SQL",
  scanMode: "EXACT_FULL_SCAN",
  policy,
  estimate,
  batches: [
    {
      batchId: "dataset",
      kind: "DATASET",
      columnNames: [],
      metricNames: ["row_count"],
    },
  ],
});

function createContractConnector(): DataSourceConnector {
  return {
    kind: "POSTGRES",
    getCapabilities: () =>
      connectorCapabilitiesSchema.parse({
        catalogDiscovery: true,
        schemaRead: true,
        aggregateProfile: true,
        maskedSample: false,
        cancellation: true,
        costEstimate: "HEURISTIC",
        fingerprint: true,
        maxConcurrentOperations: 2,
        preferredColumnBatchSize: 10,
      }),
    testConnection: async (signal) => ({
      succeeded: !signal.aborted,
      checkedAt: "2026-08-16T12:00:00.000Z",
      latencyMs: 1,
      warnings: [],
      metadata: {},
    }),
    listNamespaces: async () => [{ path: ["public"], displayName: "public" }],
    listRelations: async () => [
      { locator, displayName: "customers", metadata: {} },
    ],
    getSchemas: async () => [
      {
        locator,
        columns: [
          {
            ordinalPosition: 1,
            name: "customer_id",
            sourceDataType: "uuid",
            normalizedDataType: "STRING",
            nullable: false,
            metadata: {},
          },
        ],
        observedAt: "2026-08-16T12:00:00.000Z",
        metadata: {},
      },
    ],
    fingerprint: async () => fingerprint,
    estimateProfile: async () => estimate,
    executeProfilePlan: async (_plan, signal) => [
      profileBatchResultSchema.parse({
        batchId: "dataset",
        status: signal.aborted ? "CANCELLED" : "SUCCEEDED",
        rowsObserved: signal.aborted ? 0 : 1000,
        metrics: [],
        warnings: [],
        cost: {},
      }),
    ],
  };
}

describe("DataSourceConnector contract", () => {
  it("supports discovery, schema, fingerprint, estimate, and deterministic execution", async () => {
    const connector = createContractConnector();
    const signal = new AbortController().signal;
    expect(
      connector.getCapabilities().preferredColumnBatchSize,
    ).toBeLessThanOrEqual(20);
    expect(
      await connector.listNamespaces(
        { allowedNamespaces: [["public"]], includeViews: true },
        signal,
      ),
    ).toHaveLength(1);
    expect(await connector.getSchemas([locator], signal)).toHaveLength(1);
    expect(await connector.fingerprint(locator, signal)).toEqual(fingerprint);
    expect(await connector.estimateProfile(locator, policy, signal)).toEqual(
      estimate,
    );
    expect(await connector.executeProfilePlan(plan, signal)).toHaveLength(1);
  });

  it("cooperates with cancellation without leaking vendor errors", async () => {
    const connector = createContractConnector();
    const controller = new AbortController();
    controller.abort();
    const [result] = await connector.executeProfilePlan(
      plan,
      controller.signal,
    );
    expect(result?.status).toBe("CANCELLED");
  });
});

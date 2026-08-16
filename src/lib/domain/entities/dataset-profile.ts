import { z } from "zod";

import {
  classificationSchema,
  dataSourceKindSchema,
  profileEngineSchema,
  scanModeSchema,
} from "@/lib/domain/enums";
import { datasetFingerprintSchema } from "@/lib/domain/value-objects/dataset-fingerprint";
import { datasetLocatorSchema } from "@/lib/domain/value-objects/dataset-locator";
import {
  columnProfileIdSchema,
  datasetIdSchema,
  datasetProfileIdSchema,
  datasetVersionIdSchema,
} from "@/lib/domain/value-objects/identifiers";
import { safeMetadataSchema } from "@/lib/domain/value-objects/safe-metadata";

const availableExactnessSchema = z.enum(["EXACT", "APPROXIMATE", "INFERRED"]);
const absentExactnessSchema = z.enum(["SUPPRESSED", "UNAVAILABLE"]);

export function profileMetricSchema<T extends z.ZodType>(valueSchema: T) {
  return z.discriminatedUnion("exactness", [
    z.object({
      exactness: availableExactnessSchema,
      value: valueSchema,
      method: z.string().trim().min(1).max(128),
      evidence: safeMetadataSchema,
    }),
    z.object({
      exactness: absentExactnessSchema,
      value: z.null(),
      method: z.string().trim().min(1).max(128),
      reason: z.string().trim().min(1).max(1_000),
      evidence: safeMetadataSchema,
    }),
  ]);
}

export const countMetricSchema = profileMetricSchema(
  z.number().int().nonnegative(),
);
export const ratioMetricSchema = profileMetricSchema(z.number().min(0).max(1));
export const scalarMetricSchema = profileMetricSchema(
  z.union([z.string(), z.number().finite(), z.boolean()]),
);

export const topValueSchema = z.object({
  value: z.union([
    z.string().max(1_000),
    z.number().finite(),
    z.boolean(),
    z.null(),
  ]),
  frequency: countMetricSchema,
  masked: z.boolean(),
});

export const topValuesMetricSchema = profileMetricSchema(
  z.array(topValueSchema).max(100),
);

export const datasetProfileSchema = z.object({
  id: datasetProfileIdSchema,
  datasetId: datasetIdSchema,
  datasetVersionId: datasetVersionIdSchema,
  sourceKind: dataSourceKindSchema,
  locator: datasetLocatorSchema,
  fingerprint: datasetFingerprintSchema,
  profileVersion: z.string().trim().min(1).max(64),
  engine: profileEngineSchema,
  engineVersion: z.string().trim().min(1).max(64),
  plannerVersion: z.string().trim().min(1).max(64),
  executionLocation: z.enum(["WORKER", "SOURCE"]),
  scanMode: scanModeSchema,
  sampling: safeMetadataSchema,
  rowCount: countMetricSchema,
  rowsObserved: z.number().int().nonnegative(),
  completeScan: z.boolean(),
  columnCount: countMetricSchema,
  observedAt: z.iso.datetime({ offset: true }),
  warnings: z.array(z.string().trim().min(1).max(1_000)).max(1_000),
  cost: safeMetadataSchema,
});

export const columnProfileSchema = z.object({
  id: columnProfileIdSchema,
  datasetProfileId: datasetProfileIdSchema,
  ordinalPosition: z.number().int().positive(),
  columnName: z.string().trim().min(1).max(256),
  sourceDataType: z.string().trim().min(1).max(256),
  normalizedDataType: z.enum([
    "STRING",
    "INTEGER",
    "DECIMAL",
    "BOOLEAN",
    "DATE",
    "TIMESTAMP",
    "BINARY",
    "SEMISTRUCTURED",
    "UNKNOWN",
  ]),
  isNullable: z.boolean(),
  nullCount: countMetricSchema,
  nullRate: ratioMetricSchema,
  distinctCount: countMetricSchema,
  minimum: scalarMetricSchema,
  maximum: scalarMetricSchema,
  mean: profileMetricSchema(z.number().finite()),
  topValues: topValuesMetricSchema,
  likelyKey: profileMetricSchema(z.boolean()),
  semanticType: profileMetricSchema(z.string().trim().min(1).max(128)),
  classification: classificationSchema,
});

const fullScanOnlyMetricNames = [
  "nullCount",
  "nullRate",
  "distinctCount",
  "minimum",
  "maximum",
  "mean",
  "topValues",
] as const;

export const profileResultSchema = z
  .object({
    dataset: datasetProfileSchema,
    columns: z.array(columnProfileSchema).max(10_000),
  })
  .superRefine((profile, context) => {
    if (profile.dataset.locator.sourceKind !== profile.dataset.sourceKind) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "locator", "sourceKind"],
        message: "Dataset source kind must match its locator",
      });
    }

    const expectedEngine = {
      FILE: "DUCKDB",
      SNOWFLAKE: "SNOWFLAKE_SQL",
      FABRIC_SQL: "FABRIC_TSQL",
      DATABRICKS_SQL: "DATABRICKS_SQL",
      POSTGRES: "POSTGRES_SQL",
    } as const;
    if (profile.dataset.engine !== expectedEngine[profile.dataset.sourceKind]) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "engine"],
        message: "Profile engine must match the dataset source path",
      });
    }
    const expectedLocation =
      profile.dataset.sourceKind === "FILE" ? "WORKER" : "SOURCE";
    if (profile.dataset.executionLocation !== expectedLocation) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "executionLocation"],
        message: "Execution location must match the dataset source path",
      });
    }

    if (
      profile.dataset.scanMode === "EXACT_FULL_SCAN" &&
      !profile.dataset.completeScan
    ) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "completeScan"],
        message: "EXACT_FULL_SCAN requires a complete scan",
      });
    }
    if (
      profile.dataset.scanMode !== "EXACT_FULL_SCAN" &&
      profile.dataset.completeScan
    ) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "completeScan"],
        message: "Only EXACT_FULL_SCAN may be marked complete",
      });
    }
    if (
      profile.dataset.scanMode === "SCHEMA_ONLY" &&
      profile.dataset.rowsObserved !== 0
    ) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "rowsObserved"],
        message: "SCHEMA_ONLY cannot claim observed data rows",
      });
    }

    if (profile.columns.length !== profile.dataset.columnCount.value) {
      context.addIssue({
        code: "custom",
        path: ["columns"],
        message: "Column profiles must match the declared column count",
      });
    }

    const seenNames = new Set<string>();
    const seenOrdinals = new Set<number>();
    for (const [index, column] of profile.columns.entries()) {
      if (
        seenNames.has(column.columnName) ||
        seenOrdinals.has(column.ordinalPosition)
      ) {
        context.addIssue({
          code: "custom",
          path: ["columns", index],
          message:
            "Column names and ordinal positions must be unique within a profile",
        });
      }
      seenNames.add(column.columnName);
      seenOrdinals.add(column.ordinalPosition);
      if (column.datasetProfileId !== profile.dataset.id) {
        context.addIssue({
          code: "custom",
          path: ["columns", index, "datasetProfileId"],
          message: "Column profile belongs to a different dataset profile",
        });
      }
      if (
        column.classification === "SECRET" &&
        !["SUPPRESSED", "UNAVAILABLE"].includes(column.topValues.exactness)
      ) {
        context.addIssue({
          code: "custom",
          path: ["columns", index, "topValues"],
          message: "SECRET top values must be suppressed or unavailable",
        });
      }
      if (!profile.dataset.completeScan) {
        for (const metricName of fullScanOnlyMetricNames) {
          if (column[metricName].exactness === "EXACT") {
            context.addIssue({
              code: "custom",
              path: ["columns", index, metricName, "exactness"],
              message:
                "Incomplete scans cannot claim exact full-dataset column metrics",
            });
          }
        }
      }
    }

    if (
      !profile.dataset.completeScan &&
      profile.dataset.rowCount.exactness === "EXACT"
    ) {
      context.addIssue({
        code: "custom",
        path: ["dataset", "rowCount", "exactness"],
        message:
          "Incomplete scans cannot claim an exact full-dataset row count",
      });
    }
  });

export type ProfileMetric<T> =
  | {
      readonly exactness: "EXACT" | "APPROXIMATE" | "INFERRED";
      readonly value: T;
      readonly method: string;
      readonly evidence: Readonly<Record<string, unknown>>;
    }
  | {
      readonly exactness: "SUPPRESSED" | "UNAVAILABLE";
      readonly value: null;
      readonly method: string;
      readonly reason: string;
      readonly evidence: Readonly<Record<string, unknown>>;
    };

export type DatasetProfile = z.infer<typeof datasetProfileSchema>;
export type ColumnProfile = z.infer<typeof columnProfileSchema>;
export type ProfileResult = z.infer<typeof profileResultSchema>;

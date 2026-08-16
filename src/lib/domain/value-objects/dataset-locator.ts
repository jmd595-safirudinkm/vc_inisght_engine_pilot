import { z } from "zod";

import { dataSourceKindSchema } from "@/lib/domain/enums";
import { storageObjectIdSchema } from "@/lib/domain/value-objects/identifiers";

const qualifiedIdentifierSchema = z.string().trim().min(1).max(256);

export const fileDatasetLocatorSchema = z
  .object({
    sourceKind: z.literal("FILE"),
    storageObjectId: storageObjectIdSchema,
    objectVersion: z.string().trim().min(1).max(512),
    format: z.enum(["CSV", "XLSX"]),
    worksheet: qualifiedIdentifierSchema.optional(),
  })
  .superRefine((locator, context) => {
    if (locator.format === "CSV" && locator.worksheet !== undefined) {
      context.addIssue({
        code: "custom",
        path: ["worksheet"],
        message: "CSV locators cannot include a worksheet",
      });
    }
    if (locator.format === "XLSX" && locator.worksheet === undefined) {
      context.addIssue({
        code: "custom",
        path: ["worksheet"],
        message: "XLSX locators require a visible worksheet identity",
      });
    }
  });

export const relationDatasetLocatorSchema = z.object({
  sourceKind: dataSourceKindSchema.exclude(["FILE"]),
  namespace: z.array(qualifiedIdentifierSchema).min(1).max(4),
  relation: qualifiedIdentifierSchema,
  relationKind: z.enum(["TABLE", "VIEW"]),
});

export const datasetLocatorSchema = z.union([
  fileDatasetLocatorSchema,
  relationDatasetLocatorSchema,
]);

export type FileDatasetLocator = z.infer<typeof fileDatasetLocatorSchema>;
export type RelationDatasetLocator = z.infer<
  typeof relationDatasetLocatorSchema
>;
export type DatasetLocator = z.infer<typeof datasetLocatorSchema>;

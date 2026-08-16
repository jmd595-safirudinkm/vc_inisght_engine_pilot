import { z } from "zod";

import type { JsonObject, JsonValue } from "@/types/json";

const prohibitedMetadataKey =
  /authorization|cookie|credential|password|private.?key|raw.?row|secret|service.?role|token/i;

function inspectMetadata(
  value: JsonValue,
  path: readonly string[],
): string | undefined {
  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      const prohibitedPath = inspectMetadata(item, [...path, String(index)]);
      if (prohibitedPath) return prohibitedPath;
    }
    return undefined;
  }

  if (value === null || typeof value !== "object") {
    return undefined;
  }

  for (const [key, child] of Object.entries(value)) {
    const childPath = [...path, key];
    if (prohibitedMetadataKey.test(key)) {
      return childPath.join(".");
    }
    const prohibitedPath = inspectMetadata(child, childPath);
    if (prohibitedPath) return prohibitedPath;
  }
  return undefined;
}

export const safeMetadataSchema = z
  .record(z.string().min(1).max(128), z.json())
  .superRefine((value, context) => {
    const prohibitedPath = inspectMetadata(value, []);
    if (prohibitedPath) {
      context.addIssue({
        code: "custom",
        message: `Sensitive metadata key is prohibited at ${prohibitedPath}`,
      });
    }
  });

export type SafeMetadata = JsonObject;

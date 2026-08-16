import { describe, expect, it } from "vitest";

import type { JobHandler } from "@/lib/application/ports/job-runner";
import { JobHandlerRegistry } from "@/lib/jobs/runner";

const handler: JobHandler = {
  type: "MAINTENANCE",
  execute: async () => ({ outputReferences: [], metrics: {} }),
};

describe("JobHandlerRegistry", () => {
  it("resolves one registered handler and rejects duplicates", () => {
    const registry = new JobHandlerRegistry();
    registry.register(handler);
    expect(registry.resolve("MAINTENANCE")).toBe(handler);
    expect(registry.registeredTypes()).toEqual(["MAINTENANCE"]);
    expect(() => registry.register(handler)).toThrow(/already registered/);
  });

  it("fails non-retryably when a later-phase handler is absent", () => {
    const registry = new JobHandlerRegistry();
    expect(() => registry.resolve("PROFILE_DATASET")).toThrow(/No job handler/);
  });
});

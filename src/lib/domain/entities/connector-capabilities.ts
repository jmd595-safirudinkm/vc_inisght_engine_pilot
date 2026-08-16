import { z } from "zod";

export const connectorCapabilitiesSchema = z.object({
  catalogDiscovery: z.boolean(),
  schemaRead: z.literal(true),
  aggregateProfile: z.boolean(),
  maskedSample: z.boolean(),
  cancellation: z.boolean(),
  costEstimate: z.enum(["NATIVE", "HEURISTIC", "UNAVAILABLE"]),
  fingerprint: z.literal(true),
  maxConcurrentOperations: z.number().int().min(1).max(64),
  preferredColumnBatchSize: z.number().int().min(1).max(20),
});

export type ConnectorCapabilities = z.infer<typeof connectorCapabilitiesSchema>;

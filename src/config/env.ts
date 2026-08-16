import { z } from "zod";

const nonEmptySecretReferenceSchema = z.string().trim().min(20);

export const publicEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: nonEmptySecretReferenceSchema,
});

export const serverEnvironmentSchema = publicEnvironmentSchema.extend({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  DATABASE_URL: z.string().trim().startsWith("postgresql://"),
  SUPABASE_SERVICE_ROLE_KEY: nonEmptySecretReferenceSchema,
  STORAGE_UPLOAD_BUCKET: z.string().trim().min(1),
  STORAGE_REPORT_BUCKET: z.string().trim().min(1),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  JOB_WORKER_ID: z.string().trim().min(1).max(128),
  JOB_POLL_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(100)
    .max(60_000)
    .default(1_000),
  JOB_LEASE_SECONDS: z.coerce.number().int().min(15).max(3_600).default(60),
});

export type PublicEnvironment = z.infer<typeof publicEnvironmentSchema>;
export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

let cachedServerEnvironment: ServerEnvironment | undefined;

export function parseServerEnvironment(
  source: Readonly<Record<string, string | undefined>>,
): ServerEnvironment {
  return serverEnvironmentSchema.parse(source);
}

export function getServerEnvironment(): ServerEnvironment {
  cachedServerEnvironment ??= parseServerEnvironment(process.env);
  return cachedServerEnvironment;
}

export function resetEnvironmentCacheForTests(): void {
  cachedServerEnvironment = undefined;
}

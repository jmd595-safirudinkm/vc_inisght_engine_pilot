import "@/lib/server-only";

import { Pool } from "pg";

import { getServerEnvironment } from "@/config/env";

let pool: Pool | undefined;

export function getDatabasePool(): Pool {
  pool ??= new Pool({
    connectionString: getServerEnvironment().DATABASE_URL,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    application_name: "vc-insight-engine",
  });
  return pool;
}

export async function closeDatabasePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

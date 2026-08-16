import "@/lib/server-only";

import type { Pool, PoolClient } from "pg";

export type TransactionIsolation =
  "READ COMMITTED" | "REPEATABLE READ" | "SERIALIZABLE";

export async function withTransaction<T>(
  pool: Pool,
  work: (client: PoolClient) => Promise<T>,
  isolation: TransactionIsolation = "READ COMMITTED",
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(`SET TRANSACTION ISOLATION LEVEL ${isolation}`);
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

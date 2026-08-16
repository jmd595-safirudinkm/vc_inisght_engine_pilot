import { getServerEnvironment } from "@/config/env";
import type { JobHandler } from "@/lib/application/ports/job-runner";
import { DomainError } from "@/lib/domain/errors";
import { closeDatabasePool, getDatabasePool } from "@/lib/db/client";
import { PostgresJobStore } from "@/lib/db/postgres-job-store";
import { DurableJobRunner, JobHandlerRegistry } from "@/lib/jobs/runner";

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timeout = setTimeout(resolve, milliseconds);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timeout);
        resolve();
      },
      { once: true },
    );
  });
}

function registerPhaseOneHandlers(
  registry: JobHandlerRegistry,
  store: PostgresJobStore,
): void {
  const maintenanceHandler: JobHandler = {
    type: "MAINTENANCE",
    async execute(payload) {
      if (
        payload.type !== "MAINTENANCE" ||
        payload.operation !== "RECOVER_STALE_LEASES"
      ) {
        throw new DomainError({
          code: "POLICY_VIOLATION",
          message: "This maintenance operation is not available in Phase 01",
          retryable: false,
          statusCode: 422,
        });
      }
      const recovered = await store.recoverStaleLeases();
      return { outputReferences: [], metrics: { recoveredLeases: recovered } };
    },
  };
  registry.register(maintenanceHandler);
}

async function main(): Promise<void> {
  const validateOnly = process.argv.includes("--validate-only");
  if (validateOnly) {
    console.log(
      "Worker entry point is valid. Runtime environment and database are loaded on start.",
    );
    return;
  }

  const environment = getServerEnvironment();
  const store = new PostgresJobStore(getDatabasePool());
  const registry = new JobHandlerRegistry();
  registerPhaseOneHandlers(registry, store);
  const runner = new DurableJobRunner({
    store,
    registry,
    workerId: environment.JOB_WORKER_ID,
    leaseSeconds: environment.JOB_LEASE_SECONDS,
    heartbeatIntervalMs: Math.max(
      5_000,
      Math.floor((environment.JOB_LEASE_SECONDS * 1_000) / 3),
    ),
  });

  const shutdown = new AbortController();
  const stop = () => shutdown.abort("WORKER_SHUTDOWN");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  const runOnce = process.argv.includes("--once");
  try {
    do {
      const claimed = await runner.runOnce(shutdown.signal);
      if (runOnce) break;
      if (!claimed)
        await wait(environment.JOB_POLL_INTERVAL_MS, shutdown.signal);
    } while (!shutdown.signal.aborted);
  } finally {
    await closeDatabasePool();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Worker failed");
  process.exitCode = 1;
});

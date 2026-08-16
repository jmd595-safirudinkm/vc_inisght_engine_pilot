import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";

import { Pool } from "pg";

interface TemporaryPostgres {
  readonly connectionString: string;
  readonly pool: Pool;
  stop(): Promise<void>;
}

function runExecutable(
  executable: string,
  arguments_: readonly string[],
): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(executable, [...arguments_], {
      stdio: "ignore",
      windowsHide: true,
    });
    child.once("error", reject);
    child.once("exit", (code) => {
      if (code === 0) {
        resolvePromise();
      } else {
        reject(
          new Error(`${executable} exited with code ${code ?? "unknown"}`),
        );
      }
    });
  });
}

async function findFreePort(): Promise<number> {
  const server = createServer();
  return new Promise((resolvePromise, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        server.close();
        reject(new Error("Could not allocate a PostgreSQL test port"));
        return;
      }
      server.close((error) =>
        error ? reject(error) : resolvePromise(address.port),
      );
    });
  });
}

async function findPostgresBin(): Promise<string | null> {
  if (process.env.POSTGRES_BIN) {
    return process.env.POSTGRES_BIN;
  }

  if (process.platform !== "win32") {
    return null;
  }

  const programFiles = process.env.ProgramFiles ?? "C:\\Program Files";
  const root = join(programFiles, "PostgreSQL");
  if (!existsSync(root)) return null;

  const versions = (await readdir(root)).sort((left, right) =>
    right.localeCompare(left, undefined, { numeric: true }),
  );
  for (const version of versions) {
    const bin = join(root, version, "bin");
    if (
      existsSync(join(bin, "initdb.exe")) &&
      existsSync(join(bin, "pg_ctl.exe"))
    ) {
      return bin;
    }
  }
  return null;
}

function executable(bin: string | null, name: "initdb" | "pg_ctl"): string {
  if (!bin) return name;
  return join(bin, process.platform === "win32" ? `${name}.exe` : name);
}

async function safelyRemoveTemporaryCluster(root: string): Promise<void> {
  const resolvedRoot = resolve(root);
  const resolvedTemp = resolve(tmpdir());
  if (
    dirname(resolvedRoot) !== resolvedTemp ||
    !basename(resolvedRoot).startsWith("vc-insight-pg-")
  ) {
    throw new Error(
      `Refusing to remove unexpected PostgreSQL path: ${resolvedRoot}`,
    );
  }
  await rm(resolvedRoot, { recursive: true, force: true });
}

export async function startTemporaryPostgres(): Promise<TemporaryPostgres> {
  const postgresBin = await findPostgresBin();
  const root = await mkdtemp(join(tmpdir(), "vc-insight-pg-"));
  const dataDirectory = join(root, "data");
  const logFile = join(root, "postgres.log");
  const port = await findFreePort();
  const initdb = executable(postgresBin, "initdb");
  const pgCtl = executable(postgresBin, "pg_ctl");

  try {
    await runExecutable(initdb, [
      "-D",
      dataDirectory,
      "--auth=trust",
      "--username=postgres",
      "--encoding=UTF8",
      "--no-locale",
    ]);
    await runExecutable(pgCtl, [
      "-D",
      dataDirectory,
      "-l",
      logFile,
      "-o",
      `-p ${port} -h 127.0.0.1 -F`,
      "-w",
      "start",
    ]);
  } catch (error) {
    await safelyRemoveTemporaryCluster(root);
    throw error;
  }

  const connectionString = `postgresql://postgres@127.0.0.1:${port}/postgres`;
  const pool = new Pool({ connectionString, max: 20 });

  return {
    connectionString,
    pool,
    async stop() {
      await pool.end();
      try {
        await runExecutable(pgCtl, [
          "-D",
          dataDirectory,
          "-m",
          "fast",
          "-w",
          "stop",
        ]);
      } finally {
        await safelyRemoveTemporaryCluster(root);
      }
    },
  };
}

export async function applyPhaseOneMigrations(pool: Pool): Promise<void> {
  await pool.query("create schema auth");
  await pool.query(`
    create table auth.users (
      id uuid primary key,
      email text,
      created_at timestamptz not null default now()
    )
  `);

  const migrationDirectory = resolve("supabase", "migrations");
  const migrations = (await readdir(migrationDirectory))
    .filter((filename) => filename.endsWith(".sql"))
    .sort();

  for (const migration of migrations) {
    const sql = await readFile(join(migrationDirectory, migration), "utf8");
    await pool.query(sql);
  }
}

export async function applyPhaseOneSeed(pool: Pool): Promise<void> {
  const sql = await readFile(resolve("supabase", "seed.sql"), "utf8");
  await pool.query(sql);
}

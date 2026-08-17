import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { startTemporaryPostgres } from "../support/temporary-postgres";

const phaseOneMigrations = [
  "202608160001_phase01_foundation.sql",
  "202608160002_phase01_durable_jobs.sql",
] as const;

const phaseTwoMigrations = [
  "202608160003_phase02_project_rls.sql",
  "202608160004_phase02_owner_bootstrap_policy.sql",
  "202608160005_phase02_project_bootstrap_visibility.sql",
] as const;

async function migrationSql(filename: string): Promise<string> {
  return readFile(resolve("supabase", "migrations", filename), "utf8");
}

describe("Phase 02 migration upgrade", () => {
  it("upgrades populated Phase 01 state without changing project identity", async () => {
    const postgres = await startTemporaryPostgres();
    try {
      await postgres.pool.query("create schema auth");
      await postgres.pool.query(`
        create table auth.users (
          id uuid primary key,
          email text,
          created_at timestamptz not null default now()
        )
      `);
      for (const migration of phaseOneMigrations) {
        await postgres.pool.query(await migrationSql(migration));
      }

      const userId = randomUUID();
      const projectId = randomUUID();
      await postgres.pool.query(
        "insert into auth.users (id, email) values ($1, 'upgrade@example.test')",
        [userId],
      );
      await postgres.pool.query(
        "insert into public.projects (id, name, created_by) values ($1, 'Before Phase 02', $2)",
        [projectId, userId],
      );
      await postgres.pool.query(
        `insert into public.project_members
           (project_id, user_id, role, status, joined_at)
         values ($1, $2, 'OWNER', 'ACTIVE', now())`,
        [projectId, userId],
      );

      for (const migration of phaseTwoMigrations) {
        await postgres.pool.query(await migrationSql(migration));
      }

      const preserved = await postgres.pool.query<{
        readonly id: string;
        readonly name: string;
        readonly role: string;
      }>(
        `select project.id, project.name, member.role
         from public.projects project
         join public.project_members member on member.project_id = project.id
         where project.id = $1 and member.user_id = $2`,
        [projectId, userId],
      );
      expect(preserved.rows).toEqual([
        { id: projectId, name: "Before Phase 02", role: "OWNER" },
      ]);

      const policies = await postgres.pool.query<{ readonly count: string }>(
        `select count(*)::text as count
         from pg_policies
         where schemaname = 'public' and tablename in ('projects', 'project_members')`,
      );
      expect(Number(policies.rows[0]?.count)).toBeGreaterThanOrEqual(7);
    } finally {
      await postgres.stop();
    }
  }, 120_000);
});

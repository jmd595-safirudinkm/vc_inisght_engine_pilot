import { randomUUID } from "node:crypto";

import type { Pool, PoolClient } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ProjectService } from "@/lib/application/services/project-service";
import { PostgresProjectRepository } from "@/lib/db/repositories/project-repository";
import { AuthorizationError, NotFoundError } from "@/lib/domain/errors";
import {
  projectIdSchema,
  userIdSchema,
  type ProjectId,
  type UserId,
} from "@/lib/domain/value-objects/identifiers";
import { PostgresAuditRecorder } from "@/lib/observability/audit";
import { correlationIdSchema } from "@/lib/observability/correlation-id";
import {
  applyPhaseOneMigrations,
  applyPhaseOneSeed,
  startTemporaryPostgres,
} from "../support/temporary-postgres";

let pool: Pool;
let stopPostgres: (() => Promise<void>) | undefined;
let repository: PostgresProjectRepository;
let service: ProjectService;

const ownerA = userIdSchema.parse(randomUUID());
const editorA = userIdSchema.parse(randomUUID());
const viewerA = userIdSchema.parse(randomUUID());
const ownerB = userIdSchema.parse(randomUUID());
const outsider = userIdSchema.parse(randomUUID());
const targetUser = userIdSchema.parse(randomUUID());
const projectA = projectIdSchema.parse(randomUUID());
const projectB = projectIdSchema.parse(randomUUID());

function context(userId: UserId) {
  return {
    actor: { userId },
    correlationId: correlationIdSchema.parse(randomUUID()),
  };
}

async function asRlsUser<T>(
  userId: UserId,
  work: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    await client.query("set local role phase02_app_user");
    await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
      userId,
    ]);
    const result = await work(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
}

async function insertUser(userId: UserId, email: string): Promise<void> {
  await pool.query("insert into auth.users (id, email) values ($1, $2)", [
    userId,
    email,
  ]);
}

async function insertProject(
  projectId: ProjectId,
  ownerId: UserId,
  name: string,
): Promise<void> {
  await pool.query(
    "insert into public.projects (id, name, created_by) values ($1, $2, $3)",
    [projectId, name, ownerId],
  );
  await pool.query(
    `insert into public.project_members
       (project_id, user_id, role, status, joined_at)
     values ($1, $2, 'OWNER', 'ACTIVE', now())`,
    [projectId, ownerId],
  );
}

beforeAll(async () => {
  const postgres = await startTemporaryPostgres();
  pool = postgres.pool;
  stopPostgres = postgres.stop;
  await applyPhaseOneMigrations(pool);
  await applyPhaseOneSeed(pool);

  await pool.query("create role phase02_app_user noinherit nologin");
  await pool.query("grant usage on schema public, auth to phase02_app_user");
  await pool.query(
    "grant select, insert, update, delete on all tables in schema public to phase02_app_user",
  );
  await pool.query("grant select on auth.users to phase02_app_user");
  await pool.query(
    "grant execute on all functions in schema public to phase02_app_user",
  );

  await insertUser(ownerA, "owner-a@example.test");
  await insertUser(editorA, "editor-a@example.test");
  await insertUser(viewerA, "viewer-a@example.test");
  await insertUser(ownerB, "owner-b@example.test");
  await insertUser(outsider, "outsider@example.test");
  await insertUser(targetUser, "target@example.test");
  await insertProject(projectA, ownerA, "Project A");
  await insertProject(projectB, ownerB, "Project B");
  await pool.query(
    `insert into public.project_members
       (project_id, user_id, role, status, joined_at)
     values ($1, $2, 'EDITOR', 'ACTIVE', now()),
            ($1, $3, 'VIEWER', 'ACTIVE', now())`,
    [projectA, editorA, viewerA],
  );

  repository = new PostgresProjectRepository(pool);
  service = new ProjectService(repository, new PostgresAuditRecorder(pool));
}, 120_000);

afterAll(async () => {
  await stopPostgres?.();
});

describe("Phase 02 project repository and RLS", () => {
  it("installs RLS policies on every project-scoped table", async () => {
    const result = await pool.query<{
      readonly tablename: string;
      readonly policy_count: string;
    }>(`
      select table_info.tablename, count(policy.policyname)::text as policy_count
      from pg_tables table_info
      left join pg_policies policy
        on policy.schemaname = table_info.schemaname
       and policy.tablename = table_info.tablename
      where table_info.schemaname = 'public'
        and table_info.rowsecurity
      group by table_info.tablename
      order by table_info.tablename
    `);
    expect(result.rows.length).toBeGreaterThan(20);
    for (const row of result.rows) {
      expect(Number(row.policy_count), row.tablename).toBeGreaterThan(0);
    }
  });

  it("shows only projects for the active caller and limits roster visibility", async () => {
    const viewerProjects = await asRlsUser(viewerA, (client) =>
      client.query<{ readonly id: string }>(
        "select id from public.projects order by id",
      ),
    );
    expect(viewerProjects.rows.map((row) => row.id)).toEqual([projectA]);

    const unrelatedProjects = await asRlsUser(outsider, (client) =>
      client.query("select id from public.projects"),
    );
    expect(unrelatedProjects.rowCount).toBe(0);

    const viewerRoster = await asRlsUser(viewerA, (client) =>
      client.query<{ readonly user_id: string }>(
        "select user_id from public.project_members where project_id = $1",
        [projectA],
      ),
    );
    expect(viewerRoster.rows.map((row) => row.user_id)).toEqual([viewerA]);

    const ownerRoster = await asRlsUser(ownerA, (client) =>
      client.query(
        "select user_id from public.project_members where project_id = $1",
        [projectA],
      ),
    );
    expect(ownerRoster.rowCount).toBe(3);
  });

  it("allows editor content updates but reserves archive state for owners", async () => {
    const editorUpdate = await asRlsUser(editorA, (client) =>
      client.query(
        "update public.projects set name = 'Editor update' where id = $1",
        [projectA],
      ),
    );
    expect(editorUpdate.rowCount).toBe(1);

    await expect(
      asRlsUser(editorA, (client) =>
        client.query(
          `update public.projects
           set status = 'ARCHIVED', archived_at = now()
           where id = $1`,
          [projectA],
        ),
      ),
    ).rejects.toMatchObject({ code: "42501" });

    const viewerUpdate = await asRlsUser(viewerA, (client) =>
      client.query(
        "update public.projects set name = 'Viewer update' where id = $1",
        [projectA],
      ),
    );
    expect(viewerUpdate.rowCount).toBe(0);
  });

  it("prevents self-promotion and preserves at least one active owner", async () => {
    const selfPromotion = await asRlsUser(editorA, (client) =>
      client.query(
        `update public.project_members set role = 'OWNER'
         where project_id = $1 and user_id = $2`,
        [projectA, editorA],
      ),
    );
    expect(selfPromotion.rowCount).toBe(0);

    const role = await pool.query<{ readonly role: string }>(
      "select role from public.project_members where project_id = $1 and user_id = $2",
      [projectA, editorA],
    );
    expect(role.rows[0]?.role).toBe("EDITOR");

    await expect(
      asRlsUser(ownerB, (client) =>
        client.query(
          `update public.project_members set status = 'REMOVED'
           where project_id = $1 and user_id = $2`,
          [projectB, ownerB],
        ),
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("lets a creator bootstrap exactly one active owner under RLS", async () => {
    const bootstrapProjectId = projectIdSchema.parse(randomUUID());
    const createdId = await asRlsUser(outsider, async (client) => {
      const created = await client.query(
        `insert into public.projects (id, name, created_by)
         values ($1, 'Bootstrap', $2)`,
        [bootstrapProjectId, outsider],
      );
      expect(created.rowCount).toBe(1);
      await client.query(
        `insert into public.project_members
           (project_id, user_id, role, status, joined_at)
         values ($1, $2, 'OWNER', 'ACTIVE', now())`,
        [bootstrapProjectId, outsider],
      );
      return bootstrapProjectId;
    });
    expect(createdId).toBeDefined();
    const visible = await asRlsUser(outsider, (client) =>
      client.query("select id from public.projects where id = $1", [createdId]),
    );
    expect(visible.rowCount).toBe(1);
  });

  it("keeps repository reads scoped by both project and actor", async () => {
    expect(await repository.findProjectForActor(projectA, ownerB)).toBeNull();
    expect(await repository.findProjectForActor(projectB, ownerA)).toBeNull();
    expect((await repository.findProjectForActor(projectA, ownerA))?.id).toBe(
      projectA,
    );
  });

  it("creates owner membership transactionally and audits success and denial", async () => {
    const created = await service.create(context(ownerA), {
      name: "Service project",
      description: "Phase 02",
    });
    const membership = await pool.query<{
      readonly role: string;
      readonly status: string;
    }>(
      "select role, status from public.project_members where project_id = $1 and user_id = $2",
      [created.id, ownerA],
    );
    expect(membership.rows[0]).toEqual({ role: "OWNER", status: "ACTIVE" });

    await expect(
      service.get(context(outsider), created.id),
    ).rejects.toBeInstanceOf(NotFoundError);
    await service.addMember(context(ownerA), created.id, targetUser, "VIEWER");
    expect((await service.get(context(targetUser), created.id)).role).toBe(
      "VIEWER",
    );
    await expect(
      service.update(context(targetUser), created.id, {
        name: "Forbidden",
        description: null,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      service.changeMemberRole(
        context(targetUser),
        created.id,
        targetUser,
        "OWNER",
      ),
    ).rejects.toBeInstanceOf(AuthorizationError);
    await expect(
      service.archive(context(targetUser), created.id),
    ).rejects.toBeInstanceOf(AuthorizationError);

    const audits = await pool.query<{
      readonly action: string;
      readonly outcome: string;
    }>(
      "select action, outcome from public.audit_events where project_id = $1 order by occurred_at",
      [created.id],
    );
    expect(audits.rows).toEqual(
      expect.arrayContaining([
        { action: "PROJECT.CREATED", outcome: "SUCCESS" },
        { action: "PROJECT.MEMBER_ADDED", outcome: "SUCCESS" },
        { action: "AUTHORIZATION.DENIED", outcome: "FAILURE" },
      ]),
    );
  });
});

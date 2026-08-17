import "@/lib/server-only";

import type { Pool, PoolClient } from "pg";

import type {
  ActorMutationContext,
  CreateProjectRepositoryInput,
  MemberMutationInput,
  ProjectMemberRecord,
  ProjectRecord,
  ProjectRepository,
  ProjectWithRole,
  UpdateProjectRepositoryInput,
} from "@/lib/application/ports/project-repository";
import type { ProjectRole } from "@/lib/domain/enums";
import { ConflictError } from "@/lib/domain/errors";
import {
  projectIdSchema,
  userIdSchema,
  type ProjectId,
  type UserId,
} from "@/lib/domain/value-objects/identifiers";
import {
  insertAuditEvent,
  type AuditEventInput,
} from "@/lib/observability/audit";
import { withTransaction } from "@/lib/db/transaction";

interface ProjectRow {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: "ACTIVE" | "ARCHIVED";
  readonly created_by: string;
  readonly created_at: Date;
  readonly updated_at: Date;
  readonly archived_at: Date | null;
}

interface ProjectWithRoleRow extends ProjectRow {
  readonly role: ProjectRole;
}

interface ProjectMemberRow {
  readonly project_id: string;
  readonly user_id: string;
  readonly role: ProjectRole;
  readonly status: "ACTIVE" | "INVITED" | "REMOVED";
  readonly joined_at: Date | null;
  readonly created_at: Date;
}

function mapProject(row: ProjectRow): ProjectRecord {
  return {
    id: projectIdSchema.parse(row.id),
    name: row.name,
    description: row.description,
    status: row.status,
    createdBy: userIdSchema.parse(row.created_by),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

function mapProjectWithRole(row: ProjectWithRoleRow): ProjectWithRole {
  return { ...mapProject(row), role: row.role };
}

function mapMember(row: ProjectMemberRow): ProjectMemberRecord {
  return {
    projectId: projectIdSchema.parse(row.project_id),
    userId: userIdSchema.parse(row.user_id),
    role: row.role,
    status: row.status,
    joinedAt: row.joined_at,
    createdAt: row.created_at,
  };
}

function databaseCode(error: unknown): string | null {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return null;
  }
  const code = Reflect.get(error, "code");
  return typeof code === "string" ? code : null;
}

function throwSafeMutationError(error: unknown): never {
  const code = databaseCode(error);
  if (["23503", "23505", "23514", "42501", "P0001"].includes(code ?? "")) {
    throw new ConflictError(
      "The requested project state conflicts with current state",
    );
  }
  throw error;
}

async function setLocalActor(
  client: PoolClient,
  actorId: UserId,
): Promise<void> {
  await client.query("select set_config('request.jwt.claim.sub', $1, true)", [
    actorId,
  ]);
}

function successAudit(
  context: ActorMutationContext,
  projectId: ProjectId,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: AuditEventInput["metadata"],
): AuditEventInput {
  return {
    projectId,
    actorId: context.actorId,
    action,
    resourceType,
    resourceId,
    outcome: "SUCCESS",
    metadata,
    correlationId: context.correlationId,
  };
}

const projectColumns = `
  id, name, description, status, created_by, created_at, updated_at, archived_at
`;

const memberColumns = `
  project_id, user_id, role, status, joined_at, created_at
`;

export class PostgresProjectRepository implements ProjectRepository {
  constructor(private readonly pool: Pool) {}

  async createProject(
    input: CreateProjectRepositoryInput,
  ): Promise<ProjectRecord> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, input.actorId);
        const created = await client.query<ProjectRow>(
          `insert into public.projects (name, description, created_by)
           values ($1, $2, $3)
           returning ${projectColumns}`,
          [input.name, input.description, input.actorId],
        );
        const row = created.rows[0];
        if (!row) throw new Error("Project insert returned no row");
        const project = mapProject(row);
        await client.query(
          `insert into public.project_members
             (project_id, user_id, role, status, invited_by, joined_at)
           values ($1, $2, 'OWNER', 'ACTIVE', $2, now())`,
          [project.id, input.actorId],
        );
        await insertAuditEvent(
          client,
          successAudit(
            input,
            project.id,
            "PROJECT.CREATED",
            "PROJECT",
            project.id,
            {},
          ),
        );
        return project;
      });
    } catch (error) {
      throwSafeMutationError(error);
    }
  }

  async listProjectsForActor(
    actorId: UserId,
  ): Promise<readonly ProjectWithRole[]> {
    const result = await this.pool.query<ProjectWithRoleRow>(
      `select ${projectColumns
        .split(",")
        .map((column) => `p.${column.trim()}`)
        .join(", ")}, pm.role
       from public.projects p
       join public.project_members pm on pm.project_id = p.id
       where pm.user_id = $1 and pm.status = 'ACTIVE'
       order by p.updated_at desc, p.id`,
      [actorId],
    );
    return result.rows.map(mapProjectWithRole);
  }

  async findProjectForActor(
    projectId: ProjectId,
    actorId: UserId,
  ): Promise<ProjectWithRole | null> {
    const result = await this.pool.query<ProjectWithRoleRow>(
      `select ${projectColumns
        .split(",")
        .map((column) => `p.${column.trim()}`)
        .join(", ")}, pm.role
       from public.projects p
       join public.project_members pm
         on pm.project_id = p.id and pm.user_id = $2 and pm.status = 'ACTIVE'
       where p.id = $1`,
      [projectId, actorId],
    );
    const row = result.rows[0];
    return row ? mapProjectWithRole(row) : null;
  }

  async findActiveRole(
    projectId: ProjectId,
    actorId: UserId,
  ): Promise<ProjectRole | null> {
    const result = await this.pool.query<{ readonly role: ProjectRole }>(
      `select role
       from public.project_members
       where project_id = $1 and user_id = $2 and status = 'ACTIVE'`,
      [projectId, actorId],
    );
    return result.rows[0]?.role ?? null;
  }

  async updateProject(
    input: UpdateProjectRepositoryInput,
  ): Promise<ProjectRecord> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, input.actorId);
        const updated = await client.query<ProjectRow>(
          `update public.projects
           set name = $2, description = $3, updated_at = now()
           where id = $1 and status = 'ACTIVE'
           returning ${projectColumns}`,
          [input.projectId, input.name, input.description],
        );
        const row = updated.rows[0];
        if (!row) {
          throw new ConflictError("Only active projects can be updated");
        }
        const project = mapProject(row);
        await insertAuditEvent(
          client,
          successAudit(
            input,
            input.projectId,
            "PROJECT.SETTINGS_CHANGED",
            "PROJECT",
            input.projectId,
            { changedFields: ["name", "description"] },
          ),
        );
        return project;
      });
    } catch (error) {
      if (error instanceof ConflictError) throw error;
      throwSafeMutationError(error);
    }
  }

  async archiveProject(
    projectId: ProjectId,
    context: ActorMutationContext,
  ): Promise<ProjectRecord | null> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, context.actorId);
        const archived = await client.query<ProjectRow>(
          `update public.projects
           set status = 'ARCHIVED', archived_at = now(), updated_at = now()
           where id = $1 and status = 'ACTIVE'
           returning ${projectColumns}`,
          [projectId],
        );
        const row = archived.rows[0];
        if (!row) return null;
        await insertAuditEvent(
          client,
          successAudit(
            context,
            projectId,
            "PROJECT.ARCHIVED",
            "PROJECT",
            projectId,
            {},
          ),
        );
        return mapProject(row);
      });
    } catch (error) {
      throwSafeMutationError(error);
    }
  }

  async listMembers(
    projectId: ProjectId,
  ): Promise<readonly ProjectMemberRecord[]> {
    const result = await this.pool.query<ProjectMemberRow>(
      `select ${memberColumns}
       from public.project_members
       where project_id = $1
       order by created_at, user_id`,
      [projectId],
    );
    return result.rows.map(mapMember);
  }

  async findMember(
    projectId: ProjectId,
    userId: UserId,
  ): Promise<ProjectMemberRecord | null> {
    const result = await this.pool.query<ProjectMemberRow>(
      `select ${memberColumns}
       from public.project_members
       where project_id = $1 and user_id = $2`,
      [projectId, userId],
    );
    const row = result.rows[0];
    return row ? mapMember(row) : null;
  }

  async userExists(userId: UserId): Promise<boolean> {
    const result = await this.pool.query(
      "select 1 from auth.users where id = $1",
      [userId],
    );
    return result.rowCount === 1;
  }

  async addMember(
    input: MemberMutationInput & { readonly role: ProjectRole },
  ): Promise<ProjectMemberRecord> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, input.actorId);
        const inserted = await client.query<ProjectMemberRow>(
          `insert into public.project_members
             (project_id, user_id, role, status, invited_by, joined_at)
           values ($1, $2, $3, 'ACTIVE', $4, now())
           returning ${memberColumns}`,
          [input.projectId, input.targetUserId, input.role, input.actorId],
        );
        const row = inserted.rows[0];
        if (!row) throw new Error("Membership insert returned no row");
        await insertAuditEvent(
          client,
          successAudit(
            input,
            input.projectId,
            "PROJECT.MEMBER_ADDED",
            "PROJECT_MEMBER",
            input.targetUserId,
            { role: input.role },
          ),
        );
        return mapMember(row);
      });
    } catch (error) {
      throwSafeMutationError(error);
    }
  }

  async changeMemberRole(
    input: MemberMutationInput & { readonly role: ProjectRole },
  ): Promise<ProjectMemberRecord | null> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, input.actorId);
        const updated = await client.query<ProjectMemberRow>(
          `update public.project_members
           set role = $3
           where project_id = $1 and user_id = $2 and status = 'ACTIVE'
           returning ${memberColumns}`,
          [input.projectId, input.targetUserId, input.role],
        );
        const row = updated.rows[0];
        if (!row) return null;
        await insertAuditEvent(
          client,
          successAudit(
            input,
            input.projectId,
            "PROJECT.MEMBER_ROLE_CHANGED",
            "PROJECT_MEMBER",
            input.targetUserId,
            { role: input.role },
          ),
        );
        return mapMember(row);
      });
    } catch (error) {
      throwSafeMutationError(error);
    }
  }

  async removeMember(
    input: MemberMutationInput,
  ): Promise<ProjectMemberRecord | null> {
    try {
      return await withTransaction(this.pool, async (client) => {
        await setLocalActor(client, input.actorId);
        const removed = await client.query<ProjectMemberRow>(
          `update public.project_members
           set status = 'REMOVED'
           where project_id = $1 and user_id = $2 and status = 'ACTIVE'
           returning ${memberColumns}`,
          [input.projectId, input.targetUserId],
        );
        const row = removed.rows[0];
        if (!row) return null;
        await insertAuditEvent(
          client,
          successAudit(
            input,
            input.projectId,
            "PROJECT.MEMBER_REMOVED",
            "PROJECT_MEMBER",
            input.targetUserId,
            {},
          ),
        );
        return mapMember(row);
      });
    } catch (error) {
      throwSafeMutationError(error);
    }
  }
}

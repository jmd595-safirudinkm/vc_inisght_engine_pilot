import type {
  ProjectMemberRecord,
  ProjectRecord,
  ProjectRepository,
  ProjectWithRole,
} from "@/lib/application/ports/project-repository";
import {
  createProject,
  type CreateProjectInput,
} from "@/lib/application/commands/create-project";
import { getProject } from "@/lib/application/queries/get-project";
import type { ProjectRole } from "@/lib/domain/enums";
import { ConflictError, NotFoundError } from "@/lib/domain/errors";
import type { ProjectId, UserId } from "@/lib/domain/value-objects/identifiers";
import type { AuditRecorder } from "@/lib/observability/audit";
import type { CorrelationId } from "@/lib/observability/correlation-id";
import {
  authorizeProjectAccess,
  type AuthenticatedActor,
} from "@/lib/security/authorize";

export interface ProjectRequestContext {
  readonly actor: AuthenticatedActor;
  readonly correlationId: CorrelationId;
}

export interface UpdateProjectInput {
  readonly name: string;
  readonly description: string | null;
}

export class ProjectService {
  constructor(
    private readonly repository: ProjectRepository,
    private readonly audit: AuditRecorder,
  ) {}

  create(
    context: ProjectRequestContext,
    input: Omit<CreateProjectInput, "actorId" | "correlationId">,
  ): Promise<ProjectRecord> {
    return createProject(this.repository, {
      ...input,
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
  }

  list(context: ProjectRequestContext): Promise<readonly ProjectWithRole[]> {
    return this.repository.listProjectsForActor(context.actor.userId);
  }

  async get(
    context: ProjectRequestContext,
    projectId: ProjectId,
  ): Promise<ProjectWithRole> {
    await authorizeProjectAccess(this.repository, this.audit, {
      ...context,
      projectId,
      action: "PROJECT_READ",
      resourceType: "PROJECT",
      resourceId: projectId,
    });
    const project = await getProject(
      this.repository,
      projectId,
      context.actor.userId,
    );
    if (!project) throw new NotFoundError("Project not found");
    return project;
  }

  async update(
    context: ProjectRequestContext,
    projectId: ProjectId,
    input: UpdateProjectInput,
  ): Promise<ProjectRecord> {
    await authorizeProjectAccess(this.repository, this.audit, {
      ...context,
      projectId,
      action: "PROJECT_UPDATE",
      resourceType: "PROJECT",
      resourceId: projectId,
    });
    return this.repository.updateProject({
      ...input,
      projectId,
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
  }

  async archive(
    context: ProjectRequestContext,
    projectId: ProjectId,
  ): Promise<ProjectRecord> {
    await authorizeProjectAccess(this.repository, this.audit, {
      ...context,
      projectId,
      action: "PROJECT_ARCHIVE",
      resourceType: "PROJECT",
      resourceId: projectId,
      auditDenied: true,
    });
    const project = await this.repository.archiveProject(projectId, {
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
    if (!project) throw new ConflictError("Project is already archived");
    return project;
  }

  async members(
    context: ProjectRequestContext,
    projectId: ProjectId,
  ): Promise<readonly ProjectMemberRecord[]> {
    await this.authorizeMembership(
      context,
      projectId,
      "MEMBER_READ",
      projectId,
    );
    return this.repository.listMembers(projectId);
  }

  async addMember(
    context: ProjectRequestContext,
    projectId: ProjectId,
    targetUserId: UserId,
    role: ProjectRole,
  ): Promise<ProjectMemberRecord> {
    await this.authorizeMembership(
      context,
      projectId,
      "MEMBER_MANAGE",
      targetUserId,
    );
    if (await this.repository.findMember(projectId, targetUserId)) {
      throw new ConflictError("A membership already exists for this user");
    }
    if (!(await this.repository.userExists(targetUserId))) {
      throw new ConflictError(
        "The target user is not available for membership",
      );
    }
    return this.repository.addMember({
      projectId,
      targetUserId,
      role,
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
  }

  async changeMemberRole(
    context: ProjectRequestContext,
    projectId: ProjectId,
    targetUserId: UserId,
    role: ProjectRole,
  ): Promise<ProjectMemberRecord> {
    await this.authorizeMembership(
      context,
      projectId,
      "MEMBER_MANAGE",
      targetUserId,
    );
    const member = await this.repository.findMember(projectId, targetUserId);
    if (!member || member.status !== "ACTIVE") {
      throw new ConflictError("Only active memberships can change role");
    }
    if (member.role === role) {
      throw new ConflictError("The member already has the requested role");
    }
    const updated = await this.repository.changeMemberRole({
      projectId,
      targetUserId,
      role,
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
    if (!updated) throw new ConflictError("Membership state changed");
    return updated;
  }

  async removeMember(
    context: ProjectRequestContext,
    projectId: ProjectId,
    targetUserId: UserId,
  ): Promise<ProjectMemberRecord> {
    await this.authorizeMembership(
      context,
      projectId,
      "MEMBER_MANAGE",
      targetUserId,
    );
    const removed = await this.repository.removeMember({
      projectId,
      targetUserId,
      actorId: context.actor.userId,
      correlationId: context.correlationId,
    });
    if (!removed) throw new ConflictError("Membership is not active");
    return removed;
  }

  private authorizeMembership(
    context: ProjectRequestContext,
    projectId: ProjectId,
    action: "MEMBER_READ" | "MEMBER_MANAGE",
    target: string,
  ): Promise<ProjectRole> {
    return authorizeProjectAccess(this.repository, this.audit, {
      ...context,
      projectId,
      action,
      resourceType: "PROJECT_MEMBER",
      resourceId: target,
      auditDenied: true,
    });
  }
}

import type { ProjectRole } from "@/lib/domain/enums";
import type { ProjectId, UserId } from "@/lib/domain/value-objects/identifiers";
import type { CorrelationId } from "@/lib/observability/correlation-id";

export type ProjectStatus = "ACTIVE" | "ARCHIVED";
export type MembershipStatus = "ACTIVE" | "INVITED" | "REMOVED";

export interface ProjectRecord {
  readonly id: ProjectId;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly createdBy: UserId;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly archivedAt: Date | null;
}

export interface ProjectWithRole extends ProjectRecord {
  readonly role: ProjectRole;
}

export interface ProjectMemberRecord {
  readonly projectId: ProjectId;
  readonly userId: UserId;
  readonly role: ProjectRole;
  readonly status: MembershipStatus;
  readonly joinedAt: Date | null;
  readonly createdAt: Date;
}

export interface ActorMutationContext {
  readonly actorId: UserId;
  readonly correlationId: CorrelationId;
}

export interface CreateProjectRepositoryInput extends ActorMutationContext {
  readonly name: string;
  readonly description: string | null;
}

export interface UpdateProjectRepositoryInput extends ActorMutationContext {
  readonly projectId: ProjectId;
  readonly name: string;
  readonly description: string | null;
}

export interface MemberMutationInput extends ActorMutationContext {
  readonly projectId: ProjectId;
  readonly targetUserId: UserId;
}

export interface ProjectRepository {
  createProject(input: CreateProjectRepositoryInput): Promise<ProjectRecord>;
  listProjectsForActor(actorId: UserId): Promise<readonly ProjectWithRole[]>;
  findProjectForActor(
    projectId: ProjectId,
    actorId: UserId,
  ): Promise<ProjectWithRole | null>;
  findActiveRole(
    projectId: ProjectId,
    actorId: UserId,
  ): Promise<ProjectRole | null>;
  updateProject(input: UpdateProjectRepositoryInput): Promise<ProjectRecord>;
  archiveProject(
    projectId: ProjectId,
    context: ActorMutationContext,
  ): Promise<ProjectRecord | null>;
  listMembers(projectId: ProjectId): Promise<readonly ProjectMemberRecord[]>;
  findMember(
    projectId: ProjectId,
    userId: UserId,
  ): Promise<ProjectMemberRecord | null>;
  userExists(userId: UserId): Promise<boolean>;
  addMember(
    input: MemberMutationInput & { readonly role: ProjectRole },
  ): Promise<ProjectMemberRecord>;
  changeMemberRole(
    input: MemberMutationInput & { readonly role: ProjectRole },
  ): Promise<ProjectMemberRecord | null>;
  removeMember(input: MemberMutationInput): Promise<ProjectMemberRecord | null>;
}

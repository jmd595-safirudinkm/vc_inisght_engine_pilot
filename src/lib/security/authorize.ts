import type { ProjectRole } from "@/lib/domain/enums";
import {
  AuthorizationError,
  DomainError,
  NotFoundError,
} from "@/lib/domain/errors";
import type { ProjectId, UserId } from "@/lib/domain/value-objects/identifiers";
import type { AuditRecorder } from "@/lib/observability/audit";
import type { CorrelationId } from "@/lib/observability/correlation-id";
import {
  canRolePerform,
  type ProjectAction,
} from "@/lib/security/role-permissions";

export interface AuthenticatedActor {
  readonly userId: UserId;
}

export interface ProjectMembershipReader {
  findActiveRole(
    projectId: ProjectId,
    actorId: UserId,
  ): Promise<ProjectRole | null>;
}

export function requireAuthenticatedActor(
  actor: AuthenticatedActor | null,
): AuthenticatedActor {
  if (!actor) {
    throw new DomainError({
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentication is required",
      retryable: false,
      statusCode: 401,
    });
  }
  return actor;
}

export interface AuthorizeProjectInput {
  readonly actor: AuthenticatedActor;
  readonly projectId: ProjectId;
  readonly action: ProjectAction;
  readonly correlationId: CorrelationId;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly resourceProjectId?: ProjectId;
  readonly auditDenied?: boolean;
}

export async function authorizeProjectAccess(
  memberships: ProjectMembershipReader,
  audit: AuditRecorder,
  input: AuthorizeProjectInput,
): Promise<ProjectRole> {
  const role = await memberships.findActiveRole(
    input.projectId,
    input.actor.userId,
  );
  const resourceMatches =
    !input.resourceProjectId || input.resourceProjectId === input.projectId;
  const permitted = role ? canRolePerform(role, input.action) : false;

  if ((!role || !resourceMatches || !permitted) && input.auditDenied) {
    await audit.record({
      projectId: input.projectId,
      actorId: input.actor.userId,
      action: "AUTHORIZATION.DENIED",
      resourceType: input.resourceType,
      resourceId: input.resourceId,
      outcome: "FAILURE",
      metadata: { requestedAction: input.action },
      correlationId: input.correlationId,
    });
  }

  if (!role || !resourceMatches) {
    throw new NotFoundError("Project not found");
  }
  if (!permitted) {
    throw new AuthorizationError();
  }
  return role;
}

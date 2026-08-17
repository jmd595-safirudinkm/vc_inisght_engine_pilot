import { z } from "zod";

import type { ProjectService } from "@/lib/application/services/project-service";
import { projectRoleSchema } from "@/lib/domain/enums";
import {
  DomainError,
  ValidationError,
  toApiErrorEnvelope,
  type FieldErrors,
} from "@/lib/domain/errors";
import {
  projectIdSchema,
  userIdSchema,
  type ProjectId,
} from "@/lib/domain/value-objects/identifiers";
import {
  resolveCorrelationId,
  type CorrelationId,
} from "@/lib/observability/correlation-id";
import {
  requireAuthenticatedActor,
  type AuthenticatedActor,
} from "@/lib/security/authorize";
import { getAuthenticatedActor } from "@/lib/security/session";
import { getProjectService } from "@/features/projects/server";
import type { ProjectMemberView, ProjectView } from "@/features/projects/types";

const projectInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5_000).nullable().default(null),
});

const addMemberSchema = z.object({
  userId: userIdSchema,
  role: projectRoleSchema,
});

const changeMemberSchema = addMemberSchema;
const removeMemberSchema = z.object({ userId: userIdSchema });

export interface ProjectApiDependencies {
  getActor(): Promise<AuthenticatedActor | null>;
  getService(): Pick<
    ProjectService,
    | "create"
    | "list"
    | "get"
    | "update"
    | "archive"
    | "members"
    | "addMember"
    | "changeMemberRole"
    | "removeMember"
  >;
}

const defaultDependencies: ProjectApiDependencies = {
  getActor: getAuthenticatedActor,
  getService: getProjectService,
};

function fieldErrors(error: z.ZodError): FieldErrors {
  const flattened = z.flattenError(error).fieldErrors;
  return Object.fromEntries(
    Object.entries(flattened).filter((entry): entry is [string, string[]] =>
      Array.isArray(entry[1]),
    ),
  );
}

async function jsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ValidationError("Request body must be valid JSON");
  }
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      "Request validation failed",
      fieldErrors(result.error),
    );
  }
  return result.data;
}

function parseProjectId(value: unknown): ProjectId {
  const result = projectIdSchema.safeParse(value);
  if (!result.success) {
    throw new ValidationError(
      "Request validation failed",
      fieldErrors(result.error),
    );
  }
  return result.data;
}

function projectView(
  project: Awaited<ReturnType<ProjectService["get"]>>,
  role = project.role,
): ProjectView {
  return {
    id: project.id,
    name: project.name,
    description: project.description,
    status: project.status,
    role,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
    archivedAt: project.archivedAt?.toISOString() ?? null,
  };
}

function memberView(
  member: Awaited<ReturnType<ProjectService["addMember"]>>,
): ProjectMemberView {
  return {
    userId: member.userId,
    role: member.role,
    status: member.status,
    joinedAt: member.joinedAt?.toISOString() ?? null,
    createdAt: member.createdAt.toISOString(),
  };
}

function jsonResponse(
  data: unknown,
  correlationId: CorrelationId,
  status = 200,
): Response {
  return Response.json(
    { data, correlationId },
    { status, headers: { "x-correlation-id": correlationId } },
  );
}

async function execute(
  request: Request,
  dependencies: ProjectApiDependencies,
  operation: (
    service: ReturnType<ProjectApiDependencies["getService"]>,
    context: {
      readonly actor: AuthenticatedActor;
      readonly correlationId: CorrelationId;
    },
  ) => Promise<Response>,
): Promise<Response> {
  const correlationId = resolveCorrelationId(
    request.headers.get("x-correlation-id"),
  );
  try {
    const actor = requireAuthenticatedActor(await dependencies.getActor());
    return await operation(dependencies.getService(), { actor, correlationId });
  } catch (error) {
    const safe = toApiErrorEnvelope(error, correlationId);
    return Response.json(safe, {
      status: error instanceof DomainError ? error.statusCode : 500,
      headers: { "x-correlation-id": correlationId },
    });
  }
}

export function handleProjectsCollection(
  request: Request,
  method: "GET" | "POST",
  dependencies: ProjectApiDependencies = defaultDependencies,
): Promise<Response> {
  return execute(request, dependencies, async (service, context) => {
    if (method === "GET") {
      const projects = await service.list(context);
      return jsonResponse(
        projects.map((project) => projectView(project, project.role)),
        context.correlationId,
      );
    }
    const input = parse(projectInputSchema, await jsonBody(request));
    const project = await service.create(context, input);
    return jsonResponse(
      projectView({ ...project, role: "OWNER" }),
      context.correlationId,
      201,
    );
  });
}

export function handleProject(
  request: Request,
  method: "GET" | "PATCH" | "DELETE",
  projectIdCandidate: string,
  dependencies: ProjectApiDependencies = defaultDependencies,
): Promise<Response> {
  return execute(request, dependencies, async (service, context) => {
    const projectId = parseProjectId(projectIdCandidate);
    if (method === "GET") {
      return jsonResponse(
        projectView(await service.get(context, projectId)),
        context.correlationId,
      );
    }
    if (method === "PATCH") {
      const input = parse(projectInputSchema, await jsonBody(request));
      const current = await service.get(context, projectId);
      const updated = await service.update(context, projectId, input);
      return jsonResponse(
        projectView({ ...updated, role: current.role }),
        context.correlationId,
      );
    }
    const current = await service.get(context, projectId);
    const archived = await service.archive(context, projectId);
    return jsonResponse(
      projectView({ ...archived, role: current.role }),
      context.correlationId,
    );
  });
}

export function handleProjectMembers(
  request: Request,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  projectIdCandidate: string,
  dependencies: ProjectApiDependencies = defaultDependencies,
): Promise<Response> {
  return execute(request, dependencies, async (service, context) => {
    const projectId = parseProjectId(projectIdCandidate);
    if (method === "GET") {
      const members = await service.members(context, projectId);
      return jsonResponse(members.map(memberView), context.correlationId);
    }
    if (method === "POST") {
      const input = parse(addMemberSchema, await jsonBody(request));
      return jsonResponse(
        memberView(
          await service.addMember(context, projectId, input.userId, input.role),
        ),
        context.correlationId,
        201,
      );
    }
    if (method === "PATCH") {
      const input = parse(changeMemberSchema, await jsonBody(request));
      return jsonResponse(
        memberView(
          await service.changeMemberRole(
            context,
            projectId,
            input.userId,
            input.role,
          ),
        ),
        context.correlationId,
      );
    }
    const input = parse(removeMemberSchema, await jsonBody(request));
    return jsonResponse(
      memberView(await service.removeMember(context, projectId, input.userId)),
      context.correlationId,
    );
  });
}

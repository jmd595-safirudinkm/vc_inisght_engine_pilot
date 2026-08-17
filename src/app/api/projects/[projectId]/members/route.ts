import { handleProjectMembers } from "@/features/projects/api";

interface ProjectMembersRouteContext {
  readonly params: Promise<{ readonly projectId: string }>;
}

export async function GET(
  request: Request,
  context: ProjectMembersRouteContext,
): Promise<Response> {
  return handleProjectMembers(request, "GET", (await context.params).projectId);
}

export async function POST(
  request: Request,
  context: ProjectMembersRouteContext,
): Promise<Response> {
  return handleProjectMembers(
    request,
    "POST",
    (await context.params).projectId,
  );
}

export async function PATCH(
  request: Request,
  context: ProjectMembersRouteContext,
): Promise<Response> {
  return handleProjectMembers(
    request,
    "PATCH",
    (await context.params).projectId,
  );
}

export async function DELETE(
  request: Request,
  context: ProjectMembersRouteContext,
): Promise<Response> {
  return handleProjectMembers(
    request,
    "DELETE",
    (await context.params).projectId,
  );
}

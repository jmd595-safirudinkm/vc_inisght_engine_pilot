import { handleProject } from "@/features/projects/api";

interface ProjectRouteContext {
  readonly params: Promise<{ readonly projectId: string }>;
}

export async function GET(
  request: Request,
  context: ProjectRouteContext,
): Promise<Response> {
  return handleProject(request, "GET", (await context.params).projectId);
}

export async function PATCH(
  request: Request,
  context: ProjectRouteContext,
): Promise<Response> {
  return handleProject(request, "PATCH", (await context.params).projectId);
}

export async function DELETE(
  request: Request,
  context: ProjectRouteContext,
): Promise<Response> {
  return handleProject(request, "DELETE", (await context.params).projectId);
}

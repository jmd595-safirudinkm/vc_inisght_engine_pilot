import { handleProjectsCollection } from "@/features/projects/api";

export function GET(request: Request): Promise<Response> {
  return handleProjectsCollection(request, "GET");
}

export function POST(request: Request): Promise<Response> {
  return handleProjectsCollection(request, "POST");
}

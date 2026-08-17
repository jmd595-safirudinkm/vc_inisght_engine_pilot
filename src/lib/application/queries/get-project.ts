import type {
  ProjectRepository,
  ProjectWithRole,
} from "@/lib/application/ports/project-repository";
import type { ProjectId, UserId } from "@/lib/domain/value-objects/identifiers";

export function getProject(
  repository: ProjectRepository,
  projectId: ProjectId,
  actorId: UserId,
): Promise<ProjectWithRole | null> {
  return repository.findProjectForActor(projectId, actorId);
}

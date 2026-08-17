import type {
  ProjectRecord,
  ProjectRepository,
} from "@/lib/application/ports/project-repository";
import type { UserId } from "@/lib/domain/value-objects/identifiers";
import type { CorrelationId } from "@/lib/observability/correlation-id";

export interface CreateProjectInput {
  readonly actorId: UserId;
  readonly name: string;
  readonly description: string | null;
  readonly correlationId: CorrelationId;
}

export function createProject(
  repository: ProjectRepository,
  input: CreateProjectInput,
): Promise<ProjectRecord> {
  return repository.createProject(input);
}

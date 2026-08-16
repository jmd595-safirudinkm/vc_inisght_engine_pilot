import type {
  ArtifactDependency,
  StageArtifact,
} from "@/lib/domain/entities/stage-artifact";
import type { StageCode } from "@/lib/domain/enums";
import type {
  ArtifactId,
  OpportunityId,
  ProjectId,
} from "@/lib/domain/value-objects/identifiers";

export interface SaveArtifactInput {
  readonly artifact: StageArtifact;
  readonly dependencies: readonly ArtifactDependency[];
}

export interface ArtifactRepository {
  findById(
    projectId: ProjectId,
    artifactId: ArtifactId,
  ): Promise<StageArtifact | null>;
  findCurrent(
    projectId: ProjectId,
    opportunityId: OpportunityId,
    stage: StageCode,
  ): Promise<StageArtifact | null>;
  saveImmutable(projectId: ProjectId, input: SaveArtifactInput): Promise<void>;
  markDescendantsStale(
    projectId: ProjectId,
    artifactId: ArtifactId,
    reason: string,
  ): Promise<readonly ArtifactId[]>;
}

import type { DataSourceKind } from "@/lib/domain/enums";
import type {
  DataSourceId,
  ProjectId,
  UserId,
} from "@/lib/domain/value-objects/identifiers";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";

export interface ConnectionRecord {
  readonly id: DataSourceId;
  readonly projectId: ProjectId;
  readonly kind: DataSourceKind;
  readonly displayName: string;
  readonly config: SafeMetadata;
  readonly credentialReference?: string;
  readonly status: "DRAFT" | "ACTIVE" | "ERROR" | "DISABLED";
  readonly createdBy: UserId;
}

export interface SaveConnectionInput {
  readonly projectId: ProjectId;
  readonly kind: DataSourceKind;
  readonly displayName: string;
  readonly config: SafeMetadata;
  readonly credentialReference?: string;
  readonly createdBy: UserId;
}

export interface ConnectionRepository {
  findById(
    projectId: ProjectId,
    connectionId: DataSourceId,
  ): Promise<ConnectionRecord | null>;
  listByProject(projectId: ProjectId): Promise<readonly ConnectionRecord[]>;
  save(input: SaveConnectionInput): Promise<ConnectionRecord>;
}

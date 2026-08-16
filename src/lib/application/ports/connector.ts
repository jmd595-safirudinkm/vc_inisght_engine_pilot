import type { ConnectorCapabilities } from "@/lib/domain/entities/connector-capabilities";
import type {
  ProfileBatchResult,
  ProfileEstimate,
  ProfilePlan,
} from "@/lib/domain/entities/profile-plan";
import type { DataSourceKind } from "@/lib/domain/enums";
import type { ProfilePolicy } from "@/lib/domain/policies/profile-policy";
import type { DatasetFingerprint } from "@/lib/domain/value-objects/dataset-fingerprint";
import type {
  DatasetLocator,
  RelationDatasetLocator,
} from "@/lib/domain/value-objects/dataset-locator";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";

export interface ConnectionTest {
  readonly succeeded: boolean;
  readonly checkedAt: string;
  readonly latencyMs: number;
  readonly serverVersion?: string;
  readonly warnings: readonly string[];
  readonly metadata: SafeMetadata;
}

export interface SourceScope {
  readonly allowedNamespaces: readonly (readonly string[])[];
  readonly includeViews: boolean;
}

export interface NamespaceDescriptor {
  readonly path: readonly string[];
  readonly displayName: string;
}

export interface RelationDescriptor {
  readonly locator: RelationDatasetLocator;
  readonly displayName: string;
  readonly description?: string;
  readonly metadata: SafeMetadata;
}

export interface ColumnSchema {
  readonly ordinalPosition: number;
  readonly name: string;
  readonly sourceDataType: string;
  readonly normalizedDataType:
    | "STRING"
    | "INTEGER"
    | "DECIMAL"
    | "BOOLEAN"
    | "DATE"
    | "TIMESTAMP"
    | "BINARY"
    | "SEMISTRUCTURED"
    | "UNKNOWN";
  readonly nullable: boolean;
  readonly description?: string;
  readonly metadata: SafeMetadata;
}

export interface RelationSchema {
  readonly locator: DatasetLocator;
  readonly columns: readonly ColumnSchema[];
  readonly observedAt: string;
  readonly metadata: SafeMetadata;
}

/**
 * The stable connector boundary. Implementations own identifier quoting and
 * deterministic execution; callers can never provide SQL through this port.
 */
export interface DataSourceConnector {
  readonly kind: DataSourceKind;
  getCapabilities(): ConnectorCapabilities;
  testConnection(signal: AbortSignal): Promise<ConnectionTest>;
  listNamespaces(
    scope: SourceScope,
    signal: AbortSignal,
  ): Promise<readonly NamespaceDescriptor[]>;
  listRelations(
    scope: SourceScope,
    signal: AbortSignal,
  ): Promise<readonly RelationDescriptor[]>;
  getSchemas(
    locators: readonly DatasetLocator[],
    signal: AbortSignal,
  ): Promise<readonly RelationSchema[]>;
  fingerprint(
    locator: DatasetLocator,
    signal: AbortSignal,
  ): Promise<DatasetFingerprint>;
  estimateProfile(
    locator: DatasetLocator,
    policy: ProfilePolicy,
    signal: AbortSignal,
  ): Promise<ProfileEstimate>;
  executeProfilePlan(
    plan: ProfilePlan,
    signal: AbortSignal,
  ): Promise<readonly ProfileBatchResult[]>;
}

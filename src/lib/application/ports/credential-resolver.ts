import type {
  DataSourceId,
  ProjectId,
} from "@/lib/domain/value-objects/identifiers";

export type SecretMaterial = ReadonlyMap<string, string>;

/**
 * Secret values are exposed only inside a short-lived callback and must never
 * be returned, persisted, or logged by the consumer.
 */
export interface CredentialLease {
  readonly reference: string;
  readonly expiresAt?: string;
  use<T>(consumer: (material: SecretMaterial) => Promise<T>): Promise<T>;
  dispose(): Promise<void>;
}

export interface CredentialResolver {
  resolve(
    projectId: ProjectId,
    dataSourceId: DataSourceId,
    credentialReference: string,
    signal: AbortSignal,
  ): Promise<CredentialLease>;
}

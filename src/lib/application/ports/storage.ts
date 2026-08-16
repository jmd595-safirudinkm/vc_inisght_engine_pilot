import type {
  ProjectId,
  StorageObjectId,
  UserId,
} from "@/lib/domain/value-objects/identifiers";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";

export interface StorageObjectReference {
  readonly id: StorageObjectId;
  readonly projectId: ProjectId;
  readonly bucket: string;
  readonly objectPath: string;
  readonly objectVersion: string;
  readonly checksumSha256: string;
  readonly sizeBytes: number;
  readonly mimeType: string;
  readonly metadata: SafeMetadata;
}

export interface UploadIntent {
  readonly object: StorageObjectReference;
  readonly uploadUrl: string;
  readonly expiresAt: string;
}

export interface CreateUploadIntentInput {
  readonly projectId: ProjectId;
  readonly filename: string;
  readonly mimeType: string;
  readonly expectedSizeBytes: number;
  readonly requestedBy: UserId;
}

export interface StoragePort {
  createUploadIntent(input: CreateUploadIntentInput): Promise<UploadIntent>;
  stat(
    projectId: ProjectId,
    objectId: StorageObjectId,
  ): Promise<StorageObjectReference | null>;
  openReadStream(
    projectId: ProjectId,
    objectId: StorageObjectId,
    signal: AbortSignal,
  ): Promise<ReadableStream<Uint8Array>>;
  writeGeneratedObject(
    projectId: ProjectId,
    purpose: "REPORT_EXPORT",
    content: ReadableStream<Uint8Array>,
    metadata: SafeMetadata,
    signal: AbortSignal,
  ): Promise<StorageObjectReference>;
  deleteObject(projectId: ProjectId, objectId: StorageObjectId): Promise<void>;
}

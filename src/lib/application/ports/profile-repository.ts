import type { ProfileResult } from "@/lib/domain/entities/dataset-profile";
import type { ProfilePolicy } from "@/lib/domain/policies/profile-policy";
import type { DatasetFingerprint } from "@/lib/domain/value-objects/dataset-fingerprint";
import type {
  DatasetProfileId,
  DatasetVersionId,
  JobId,
  ProjectId,
} from "@/lib/domain/value-objects/identifiers";
import type { SafeMetadata } from "@/lib/domain/value-objects/safe-metadata";

export interface ProfileRepository {
  findReusable(
    projectId: ProjectId,
    datasetVersionId: DatasetVersionId,
    fingerprint: DatasetFingerprint,
    policy: ProfilePolicy,
  ): Promise<ProfileResult | null>;
  createPending(
    projectId: ProjectId,
    datasetVersionId: DatasetVersionId,
    jobId: JobId,
    policy: ProfilePolicy,
  ): Promise<DatasetProfileId>;
  commitCompleted(
    projectId: ProjectId,
    profileId: DatasetProfileId,
    result: ProfileResult,
  ): Promise<void>;
  markFailed(
    projectId: ProjectId,
    profileId: DatasetProfileId,
    errorCode: string,
    safeDetails: SafeMetadata,
  ): Promise<void>;
}

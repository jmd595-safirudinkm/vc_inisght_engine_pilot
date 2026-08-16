import type {
  ClaimedJob,
  DurableJobStore,
} from "@/lib/application/ports/job-runner";

export async function claimJob(
  store: DurableJobStore,
  workerId: string,
  leaseSeconds: number,
): Promise<ClaimedJob | null> {
  if (!workerId.trim()) {
    throw new Error("A non-empty worker ID is required to claim a job");
  }
  if (
    !Number.isInteger(leaseSeconds) ||
    leaseSeconds < 15 ||
    leaseSeconds > 3_600
  ) {
    throw new Error("Lease duration must be between 15 and 3600 seconds");
  }
  return store.claimNext(workerId, leaseSeconds);
}

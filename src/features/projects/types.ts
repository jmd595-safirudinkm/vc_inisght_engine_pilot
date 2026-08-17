import type { ProjectRole } from "@/lib/domain/enums";

export type ProjectStatus = "ACTIVE" | "ARCHIVED";
export type MembershipStatus = "ACTIVE" | "INVITED" | "REMOVED";

export interface ProjectView {
  readonly id: string;
  readonly name: string;
  readonly description: string | null;
  readonly status: ProjectStatus;
  readonly role: ProjectRole;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly archivedAt: string | null;
}

export interface ProjectMemberView {
  readonly userId: string;
  readonly role: ProjectRole;
  readonly status: MembershipStatus;
  readonly joinedAt: string | null;
  readonly createdAt: string;
}

import type { ProjectRole } from "@/lib/domain/enums";

export const PROJECT_ACTIONS = [
  "PROJECT_READ",
  "PROJECT_UPDATE",
  "PROJECT_ARCHIVE",
  "PROJECT_OPERATE",
  "MEMBER_READ",
  "MEMBER_MANAGE",
] as const;

export type ProjectAction = (typeof PROJECT_ACTIONS)[number];

export const ROLE_PERMISSIONS: Readonly<
  Record<ProjectRole, ReadonlySet<ProjectAction>>
> = {
  OWNER: new Set(PROJECT_ACTIONS),
  EDITOR: new Set(["PROJECT_READ", "PROJECT_UPDATE", "PROJECT_OPERATE"]),
  VIEWER: new Set(["PROJECT_READ"]),
};

export function canRolePerform(
  role: ProjectRole,
  action: ProjectAction,
): boolean {
  return ROLE_PERMISSIONS[role].has(action);
}

import { describe, expect, it } from "vitest";

import type { ProjectRole } from "@/lib/domain/enums";
import { AuthorizationError, NotFoundError } from "@/lib/domain/errors";
import {
  projectIdSchema,
  userIdSchema,
} from "@/lib/domain/value-objects/identifiers";
import type { AuditEventInput, AuditRecorder } from "@/lib/observability/audit";
import { correlationIdSchema } from "@/lib/observability/correlation-id";
import {
  authorizeProjectAccess,
  requireAuthenticatedActor,
  type ProjectMembershipReader,
} from "@/lib/security/authorize";
import {
  PROJECT_ACTIONS,
  canRolePerform,
} from "@/lib/security/role-permissions";

const projectId = projectIdSchema.parse("10000000-0000-4000-8000-000000000001");
const otherProjectId = projectIdSchema.parse(
  "10000000-0000-4000-8000-000000000002",
);
const actorId = userIdSchema.parse("20000000-0000-4000-8000-000000000001");
const correlationId = correlationIdSchema.parse(
  "30000000-0000-4000-8000-000000000001",
);

class MemoryAudit implements AuditRecorder {
  readonly events: AuditEventInput[] = [];

  async record(event: AuditEventInput): Promise<boolean> {
    this.events.push(event);
    return true;
  }
}

function memberships(role: ProjectRole | null): ProjectMembershipReader {
  return {
    async findActiveRole() {
      return role;
    },
  };
}

describe("Phase 02 project permission matrix", () => {
  it("freezes OWNER, EDITOR, and VIEWER permissions", () => {
    expect(
      PROJECT_ACTIONS.filter((action) => canRolePerform("OWNER", action)),
    ).toEqual(PROJECT_ACTIONS);
    expect(
      PROJECT_ACTIONS.filter((action) => canRolePerform("EDITOR", action)),
    ).toEqual(["PROJECT_READ", "PROJECT_UPDATE", "PROJECT_OPERATE"]);
    expect(
      PROJECT_ACTIONS.filter((action) => canRolePerform("VIEWER", action)),
    ).toEqual(["PROJECT_READ"]);
  });

  it("rejects missing authentication before project authorization", () => {
    expect(() => requireAuthenticatedActor(null)).toThrowError(
      expect.objectContaining({
        code: "AUTHENTICATION_REQUIRED",
        statusCode: 401,
      }),
    );
  });

  it("returns not found for unrelated users and audits sensitive denials", async () => {
    const audit = new MemoryAudit();
    await expect(
      authorizeProjectAccess(memberships(null), audit, {
        actor: { userId: actorId },
        projectId,
        action: "MEMBER_MANAGE",
        correlationId,
        resourceType: "PROJECT_MEMBER",
        resourceId: actorId,
        auditDenied: true,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(audit.events).toHaveLength(1);
    expect(audit.events[0]).toMatchObject({
      action: "AUTHORIZATION.DENIED",
      outcome: "FAILURE",
      metadata: { requestedAction: "MEMBER_MANAGE" },
    });
  });

  it("returns forbidden for a known member without permission", async () => {
    const audit = new MemoryAudit();
    await expect(
      authorizeProjectAccess(memberships("EDITOR"), audit, {
        actor: { userId: actorId },
        projectId,
        action: "PROJECT_ARCHIVE",
        correlationId,
        resourceType: "PROJECT",
        resourceId: projectId,
        auditDenied: true,
      }),
    ).rejects.toBeInstanceOf(AuthorizationError);
    expect(audit.events).toHaveLength(1);
  });

  it("rejects a resource belonging to a different project", async () => {
    await expect(
      authorizeProjectAccess(memberships("OWNER"), new MemoryAudit(), {
        actor: { userId: actorId },
        projectId,
        action: "PROJECT_UPDATE",
        correlationId,
        resourceType: "PROJECT_RESOURCE",
        resourceId: "resource-id",
        resourceProjectId: otherProjectId,
      }),
    ).rejects.toBeInstanceOf(NotFoundError);
  });
});

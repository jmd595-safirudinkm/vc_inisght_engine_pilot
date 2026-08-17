import { describe, expect, it } from "vitest";

import type {
  ProjectMemberRecord,
  ProjectRecord,
  ProjectWithRole,
} from "@/lib/application/ports/project-repository";
import type { ProjectApiDependencies } from "@/features/projects/api";
import {
  handleProject,
  handleProjectsCollection,
} from "@/features/projects/api";
import {
  AuthorizationError,
  ConflictError,
  NotFoundError,
} from "@/lib/domain/errors";
import {
  projectIdSchema,
  userIdSchema,
} from "@/lib/domain/value-objects/identifiers";

const actorId = userIdSchema.parse("20000000-0000-4000-8000-000000000001");
const projectId = projectIdSchema.parse("10000000-0000-4000-8000-000000000001");
const now = new Date("2026-08-16T12:00:00.000Z");

const project: ProjectRecord = {
  id: projectId,
  name: "Authorized project",
  description: null,
  status: "ACTIVE",
  createdBy: actorId,
  createdAt: now,
  updatedAt: now,
  archivedAt: null,
};

const projectWithRole: ProjectWithRole = { ...project, role: "OWNER" };
const member: ProjectMemberRecord = {
  projectId,
  userId: actorId,
  role: "OWNER",
  status: "ACTIVE",
  joinedAt: now,
  createdAt: now,
};

type ApiService = ReturnType<ProjectApiDependencies["getService"]>;

function apiService(overrides: Partial<ApiService> = {}): ApiService {
  return {
    async create() {
      return project;
    },
    async list() {
      return [projectWithRole];
    },
    async get() {
      return projectWithRole;
    },
    async update() {
      return project;
    },
    async archive() {
      return { ...project, status: "ARCHIVED", archivedAt: now };
    },
    async members() {
      return [member];
    },
    async addMember() {
      return member;
    },
    async changeMemberRole() {
      return member;
    },
    async removeMember() {
      return { ...member, status: "REMOVED" };
    },
    ...overrides,
  };
}

function dependencies(
  service: ApiService = apiService(),
  authenticated = true,
): ProjectApiDependencies {
  return {
    async getActor() {
      return authenticated ? { userId: actorId } : null;
    },
    getService() {
      return service;
    },
  };
}

describe("Phase 02 project API status contracts", () => {
  it("returns 401 with the Phase 01 envelope when authentication is missing", async () => {
    const response = await handleProjectsCollection(
      new Request("https://advisor.test/api/projects"),
      "GET",
      dependencies(apiService(), false),
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({
      error: { code: "AUTHENTICATION_REQUIRED" },
    });
  });

  it("returns 403 for an authenticated member denied an owner action", async () => {
    const response = await handleProject(
      new Request(`https://advisor.test/api/projects/${projectId}`, {
        method: "DELETE",
      }),
      "DELETE",
      projectId,
      dependencies(
        apiService({
          async archive() {
            throw new AuthorizationError();
          },
        }),
      ),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });

  it("returns 404 without disclosing an unrelated project", async () => {
    const response = await handleProject(
      new Request(`https://advisor.test/api/projects/${projectId}`),
      "GET",
      projectId,
      dependencies(
        apiService({
          async get() {
            throw new NotFoundError("Project not found");
          },
        }),
      ),
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("returns 409 for a conflicting project or membership state", async () => {
    const response = await handleProjectsCollection(
      new Request("https://advisor.test/api/projects", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Duplicate", description: null }),
      }),
      "POST",
      dependencies(
        apiService({
          async create() {
            throw new ConflictError("Conflict");
          },
        }),
      ),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({
      error: { code: "CONFLICT" },
    });
  });

  it("validates JSON inputs and creates projects with a correlation ID", async () => {
    const invalid = await handleProjectsCollection(
      new Request("https://advisor.test/api/projects", {
        method: "POST",
        body: "not-json",
      }),
      "POST",
      dependencies(),
    );
    expect(invalid.status).toBe(400);

    const created = await handleProjectsCollection(
      new Request("https://advisor.test/api/projects", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-correlation-id": "30000000-0000-4000-8000-000000000001",
        },
        body: JSON.stringify({ name: "Authorized project", description: null }),
      }),
      "POST",
      dependencies(),
    );
    expect(created.status).toBe(201);
    expect(created.headers.get("x-correlation-id")).toBe(
      "30000000-0000-4000-8000-000000000001",
    );
    expect(await created.json()).toMatchObject({
      data: { id: projectId, role: "OWNER" },
    });
  });
});

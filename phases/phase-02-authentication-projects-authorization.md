---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 02 of 10
title: Authentication, Projects, Membership, and Authorization
status: implementation-ready
depends_on: [phase-01]
---

# Phase 02 - Authentication, Projects, Membership, and Authorization

## 1. Purpose

Implement Supabase authentication and the complete project workspace security model. A signed-in user must be able to create a project, manage allowed members, and access only projects for which they have a role.

This phase establishes the security boundary used by every dataset, connector, profile, run, artifact, and report added later.

## 2. Stable modules - do not redesign

- Phase 01 domain types, error model, environment validation, database schema, ports, job runner, and test setup.
- Revision 3 stack and recommendation-only boundary.
- Existing database migrations. Add a new migration for policy corrections; never edit an applied migration.

## 3. Frozen after this phase

- Supabase Auth integration and session retrieval pattern;
- `projects` and `project_members` ownership model;
- `OWNER`, `EDITOR`, and `VIEWER` permission meanings;
- project-scoped authorization service and repository filters;
- RLS policy shape for project-scoped records;
- login, callback, logout, dashboard, and project CRUD route contracts.

Later phases consume these modules. They may add permission checks for new actions but must not replace the model.

## 4. Interface extension rule

Do not change Phase 01 ports or project-role semantics. If an essential capability is absent, write the Interface Extension Note defined in Phase 01 before modifying code. Prefer a new application command or policy function over extending a stable entity.

## 5. Phase-owned files

```text
src/app/(auth)/login/page.tsx
src/app/(auth)/callback/route.ts
src/app/(workspace)/dashboard/page.tsx
src/app/(workspace)/projects/new/page.tsx
src/app/(workspace)/projects/[projectId]/page.tsx
src/app/(workspace)/projects/[projectId]/settings/page.tsx
src/app/(workspace)/projects/[projectId]/members/page.tsx
src/app/api/projects/route.ts
src/app/api/projects/[projectId]/route.ts
src/app/api/projects/[projectId]/members/route.ts
src/features/projects/
src/lib/application/services/project-service.ts
src/lib/application/commands/create-project.ts
src/lib/application/queries/get-project.ts
src/lib/db/repositories/project-repository.ts
src/lib/security/authorize.ts
src/lib/security/role-permissions.ts
src/lib/observability/audit.ts
supabase/migrations/<next>_project_rls.sql
tests/unit/security/
tests/integration/projects/
tests/e2e/auth-projects.spec.ts
```

## 6. Required behavior

### Authentication

- Email/password or approved configured Supabase provider login.
- Server-side session validation for protected layouts, Route Handlers, and Server Actions.
- Safe callback handling and redirect validation.
- Logout and expired-session behavior.
- No service-role key or secret exposed to the browser.

### Projects

- Create, read, update, archive, and list projects.
- Project creator becomes `OWNER` transactionally.
- Only owners can manage membership or archive the project.
- Editors can change project content and start allowed operations.
- Viewers have read-only access.
- A user's role is stored on `project_members`, because the same user can have different roles in different projects.

### Authorization

Implement one reusable authorization path that checks:

1. authenticated actor;
2. project membership;
3. required action permission;
4. resource belongs to the same project;
5. audit requirement for sensitive actions.

Repositories must always scope queries by project. UI hiding is not authorization.

### RLS

- Users can read rows only for projects they belong to.
- Only allowed roles can insert/update/delete project-scoped rows.
- Membership-management policies prevent privilege escalation.
- Service/worker access uses an explicitly separated server identity and still applies application authorization to user-initiated jobs.

## 7. APIs and responses

- `POST /api/projects` - create project.
- `GET /api/projects` - list caller's projects.
- `GET/PATCH/DELETE /api/projects/[projectId]` - read/update/archive according to role.
- `GET/POST/PATCH/DELETE /api/projects/[projectId]/members` - owner-only membership management.

Use the Phase 01 error envelope. Return 401 for missing authentication, 403 for authenticated but forbidden actions, 404 when project/resource visibility must not be disclosed, and 409 for membership or state conflicts.

## 8. Audit events

Record project creation, project setting changes, member addition/removal, role changes, archive action, and denied sensitive actions. Store actor, project, action, target identity, timestamp, correlation identifier, and safe metadata. Do not log tokens or personal secrets.

## 9. Tests

- Session and callback tests.
- OWNER/EDITOR/VIEWER permission matrix unit tests.
- RLS integration tests with two projects and unrelated users.
- Tests proving users cannot assign themselves owner access.
- Repository tests proving every query is project-scoped.
- API tests for 401/403/404/409 behavior.
- E2E: login -> create project -> open project -> add member -> role-restricted action -> logout.

## 10. Definition of done

- An authenticated user can manage only authorized projects.
- OWNER, EDITOR, and VIEWER behavior matches the approved matrix in UI, application service, repository, and RLS layers.
- Cross-project access fails even when a user guesses IDs or calls the API directly.
- Audit events exist for security-sensitive project actions.
- Phase 01 tests remain unchanged and passing.
- Create `.implementation/phase-02-completion.md` with the permission matrix, RLS evidence, routes, tests, and frozen module list.

## 11. Coding-agent instruction

```text
Implement only Phase 02 after reading the Phase 01 completion report.

Authentication, project membership, authorization, and RLS are the only product scope. Inspect existing code before edits. Do not redesign Phase 01 contracts, jobs, errors, database conventions, or layer boundaries.

If a frozen interface truly cannot support this phase, stop and write the required Interface Extension Note before making the smallest backward-compatible change.

Run unit, integration, RLS, API, and E2E tests. Write .implementation/phase-02-completion.md and stop when the definition of done passes.
```


# Phase 02 Completion - Authentication, Projects, Membership, and Authorization

Date: 2026-08-16

Status: Repository implementation complete. Live two-user Supabase E2E validation is credential-gated as documented below.

## Scope implemented

Phase 02 adds Supabase email/password authentication, verified server-side session retrieval, project workspaces, active project membership, role authorization, project-scoped repositories, audit events, API/UI routes, and RLS for every project-owned table already created by Phase 01.

No upload, dataset workflow, connector, profiling, AI, analytical execution, recommendation stage, or reporting behavior was added.

## Frozen permission matrix

| Action | OWNER | EDITOR | VIEWER |
| --- | --- | --- | --- |
| Read a project | Allow | Allow | Allow |
| Change project name/description | Allow | Allow | Deny |
| Start an allowed project operation | Allow | Allow | Deny |
| Archive a project | Allow | Deny | Deny |
| Read the project membership roster | Allow | Deny | Deny |
| Add/remove a member or change a member role | Allow | Deny | Deny |

Any authenticated user may create a project. Creation inserts the project and the creator's active `OWNER` membership in one transaction. A user's role is stored independently for each project.

## Authentication and session pattern

- Added pinned `@supabase/ssr` 0.12.4 and `@supabase/supabase-js` 2.112.3 dependencies.
- `src/proxy.ts` refreshes cookie-backed PKCE sessions with `getClaims()` and forwards Supabase's private/no-store response headers.
- Server Components use a request-local, read-only Supabase SSR client and accept identity only from verified JWT claims.
- Server Actions and auth Route Handlers receive a write-capable cookie adapter.
- Email/password login validates input with Zod and returns only a generic credential failure.
- The callback exchanges only an authorization code and accepts only a decoded, same-origin relative redirect.
- Logout uses local-session scope and a POST route.
- Workspace pages independently check the session close to their data access and redirect expired or missing sessions to `/login`.
- API routes independently check the session and return the Phase 01 `AUTHENTICATION_REQUIRED` envelope with HTTP 401.
- No service-role key is imported by a browser module or used for user authentication.

## Project application and repository behavior

- Added the Phase 02 `ProjectRepository` port without changing any Phase 01 port.
- Added the concrete PostgreSQL repository with an explicit project identifier in every project/resource query and an actor filter on project reads/lists.
- Added one `ProjectService` authorization path that checks membership, role permission, optional resource-project equality, and denied-action auditing.
- Project creation, project mutation, member mutation, and their success audit rows are committed transactionally inside repository operations.
- Membership removal preserves history with `REMOVED` status rather than deleting the row.
- Cross-project or unrelated-user reads return `NOT_FOUND`; a known member lacking permission receives `FORBIDDEN`.
- Membership and project state conflicts return `CONFLICT`.
- Safe audit events record actor, project, action, target resource, outcome, correlation ID, timestamp, and non-secret metadata.

## API and UI routes

Implemented route contracts:

- `POST /api/projects` - create a project and owner membership.
- `GET /api/projects` - list the caller's active memberships.
- `GET /api/projects/[projectId]` - read an authorized project.
- `PATCH /api/projects/[projectId]` - owner/editor content update.
- `DELETE /api/projects/[projectId]` - owner-only logical archive.
- `GET /api/projects/[projectId]/members` - owner-only roster.
- `POST /api/projects/[projectId]/members` - owner-only active membership addition.
- `PATCH /api/projects/[projectId]/members` - owner-only role change.
- `DELETE /api/projects/[projectId]/members` - owner-only logical removal.

Implemented pages/routes:

- `/login`, `/callback`, and `/logout`.
- `/dashboard`.
- `/projects/new`.
- `/projects/[projectId]`.
- `/projects/[projectId]/settings`.
- `/projects/[projectId]/members`.

Client Components contain presentation state and call the authenticated APIs. They do not import Supabase, PostgreSQL, repositories, workers, connectors, storage, DuckDB, or AI modules.

## Database migrations and RLS evidence

Added, without editing the applied Phase 01 migrations:

- `supabase/migrations/202608160003_phase02_project_rls.sql`
- `supabase/migrations/202608160004_phase02_owner_bootstrap_policy.sql`
- `supabase/migrations/202608160005_phase02_project_bootstrap_visibility.sql`

Controls include:

- active-membership and allowed-role predicates hardened with an empty `search_path`;
- boolean `SECURITY DEFINER` predicates that avoid recursive `project_members` RLS without exposing rows or project identifiers;
- member-only select and owner/editor mutation policies for direct and nested project resources;
- owner-or-self membership visibility and owner-only membership mutation;
- no user mutation policy for append-only audit events;
- editor project-content updates with a trigger-enforced owner-only archive transition;
- immutable project identity/creator fields;
- membership identity immutability;
- explicit self-promotion denial;
- prevention of removing or demoting the last active owner;
- a narrow first-owner bootstrap path limited to a creator's membership-free project;
- continued reliance on a separated server/service database identity for trusted application and worker operations, with application authorization retained for user-initiated work.

The direct RLS project-creation pattern pre-generates the project UUID, inserts the project, then inserts the first owner in the same transaction. The application repository uses its trusted server transaction and returns the generated UUID normally.

## Files added

Authentication and presentation:

- `src/proxy.ts`
- `src/app/(auth)/callback/route.ts`
- `src/app/(auth)/login/actions.ts`
- `src/app/(auth)/login/page.tsx`
- `src/app/(auth)/logout/route.ts`
- `src/app/(auth)/template.tsx`
- `src/app/(workspace)/layout.tsx`
- `src/app/(workspace)/template.tsx`
- `src/app/(workspace)/workspace.css`
- `src/app/(workspace)/dashboard/page.tsx`
- `src/app/(workspace)/projects/new/page.tsx`
- `src/app/(workspace)/projects/[projectId]/page.tsx`
- `src/app/(workspace)/projects/[projectId]/settings/page.tsx`
- `src/app/(workspace)/projects/[projectId]/members/page.tsx`
- all three project API Route Handler files
- `src/features/projects/api.ts`
- `src/features/projects/project-forms.tsx`
- `src/features/projects/server.ts`
- `src/features/projects/types.ts`

Application, security, persistence, and observability:

- `src/lib/application/commands/create-project.ts`
- `src/lib/application/queries/get-project.ts`
- `src/lib/application/ports/project-repository.ts`
- `src/lib/application/services/project-service.ts`
- `src/lib/db/repositories/project-repository.ts`
- `src/lib/security/auth-redirect.ts`
- `src/lib/security/authorize.ts`
- `src/lib/security/role-permissions.ts`
- `src/lib/security/session.ts`
- `src/lib/security/supabase-server.ts`
- `src/lib/observability/audit.ts`

Tests:

- `tests/unit/security/role-permissions.test.ts`
- `tests/unit/security/auth-session-callback.test.ts`
- `tests/unit/security/project-api.test.ts`
- `tests/integration/phase02-projects-rls.test.ts`
- `tests/integration/phase02-migration-upgrade.test.ts`
- `tests/e2e/auth-projects.spec.ts`

Modified dependency manifests only:

- `package.json`
- `package-lock.json`

The pre-existing changes to `.gitignore`, the `worker` script line in `package.json`, and `supabase/.temp/` were preserved and are not Phase 02 work. The generated `next-env.d.ts` development-path change was returned to its tracked production-build form by `next build`; it contains no hand-authored Phase 02 change.

## Verification evidence

Successful commands:

- `npm ci` - passed; 415 packages installed, 416 audited, 0 vulnerabilities.
- `npm run check` - final consolidated run passed:
  - environment template validation passed;
  - Prettier check passed;
  - ESLint passed;
  - strict TypeScript passed;
  - Vitest unit/contract/architecture: 8 files, 33 tests passed;
  - disposable PostgreSQL integration/RLS/upgrade: 3 files, 15 tests passed;
  - Next.js 16.3.1 production build passed with all Phase 02 routes dynamic where required.
- `npm run format; npm run typecheck; npm run test:integration; npm run worker -- --validate-only` - focused verification passed:
  - strict TypeScript passed;
  - disposable PostgreSQL integration/RLS/upgrade: 3 files, 15 tests passed;
  - worker entry point validation passed.
- `npm run test:e2e` - 4 Chromium tests passed and 1 live two-user test skipped.

Test coverage proves:

- the exact OWNER/EDITOR/VIEWER matrix;
- missing/expired session handling and verified UUID claims;
- safe callback redirects and PKCE exchange behavior;
- API 401/403/404/409 envelopes;
- all project-scoped RLS tables have policies;
- two projects and unrelated users cannot cross-read;
- viewers cannot read another member's roster row;
- editors can change content but cannot archive;
- viewers cannot mutate content;
- editors cannot promote themselves;
- the last active owner cannot be removed;
- project creation and owner membership are transactional;
- repository reads are scoped by project and actor;
- security-sensitive success and denial audits exist;
- a populated Phase 01 database upgrades to all Phase 02 migrations without changing project identity or membership.

## Frozen after Phase 02

- Supabase SSR PKCE/session retrieval and refresh pattern.
- `AuthenticatedActor` identity boundary.
- Project and active-membership ownership model.
- OWNER, EDITOR, and VIEWER permission meanings above.
- `ProjectRepository`, scoped PostgreSQL filters, and `ProjectService` authorization path.
- RLS helper/policy shape for direct and nested project-owned records.
- Security-sensitive audit event shape.
- Login, callback, logout, dashboard, project, membership, and project API route contracts.

No Phase 01 frozen interface, migration, job behavior, error code, or domain semantic was changed. No Interface Extension Note was required.

## Known limitations and deployment validation

- The live Playwright journey `login -> create -> add viewer -> enforce viewer restriction -> logout` is implemented but skipped because `SUPABASE_E2E_OWNER_EMAIL`, `SUPABASE_E2E_OWNER_PASSWORD`, `SUPABASE_E2E_VIEWER_EMAIL`, `SUPABASE_E2E_VIEWER_PASSWORD`, and `SUPABASE_E2E_VIEWER_USER_ID` were not supplied to Playwright. No external Supabase users or project data were created without explicit test credentials.
- RLS and migrations were tested on isolated PostgreSQL 18 clusters, including empty install and populated Phase 01 upgrade. Applying them to a live Supabase project was not authorized in this task.
- Membership addition accepts an existing Supabase user UUID. Email invitation delivery and Auth admin user discovery are intentionally outside the Phase 02 route contract and were not added.

## Next allowed phase

Phase 03 only: Storage, File Uploads, and Dataset Registry. Do not begin it in this task. Run the credential-gated live Supabase E2E journey before production deployment.

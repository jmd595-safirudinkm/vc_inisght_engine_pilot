---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 01 of 10
title: Foundation, Contracts, Database, and Durable Jobs
status: implementation-ready
depends_on: []
---

# Phase 01 - Foundation, Contracts, Database, and Durable Jobs

## 1. Purpose

Build the foundation that every later phase must use without redesigning it. This phase establishes the Next.js and strict TypeScript application, architectural boundaries, shared domain contracts, complete database migrations, environment validation, error conventions, testing framework, and generic durable-job infrastructure.

Do not implement authentication screens, project features, uploads, data-source SDK logic, profiling, or AI recommendations in this phase.

## 2. Ten-phase implementation map

1. Foundation, contracts, database, and durable jobs.
2. Authentication, projects, membership, and authorization.
3. Storage, CSV/XLSX uploads, and dataset registry.
4. Snowflake, Fabric SQL, Databricks SQL, and PostgreSQL connectors/discovery.
5. Unified DuckDB/native-SQL profiling and stable DatasetProfile.
6. Business context, analysis runs, AI foundation, and opportunity discovery.
7. Generic runStage, Target + Grain, and Join/Feasibility.
8. Hypothesis, EDA, and Feature Recommendations.
9. Model and Improvement Recommendations, review, lineage, and staleness.
10. Reporting, security hardening, observability, full testing, and deployment.

Implement phases strictly in order. A phase is complete only when its definition of done passes and its `.implementation/phase-XX-completion.md` exists. The Revision 3 architecture remains the master source of truth; these documents define bounded implementation scope and handoff rules.

## 3. Architecture rules that are already fixed

- One Next.js + React + strict TypeScript codebase.
- No Python backend, Python worker, notebook runtime, or Python microservice.
- PostgreSQL/Supabase is authoritative persistent state.
- Supabase Storage holds uploaded files and generated reports, never database rows.
- Supabase Auth will provide identity in Phase 02.
- Azure AI Foundry/Azure OpenAI will generate recommendations in later phases.
- Zod validates requests and AI structures; semantic validators check references against factual project state.
- Long-running work uses durable jobs. Route handlers authorize, validate, enqueue, and normally return HTTP 202.
- The application is recommendation-only: it never executes joins, EDA, feature engineering, hypothesis validation, model training, deployment, or source writes.
- AI never generates SQL that the application executes.

## 4. Stability rule for this phase

### Stable modules and decisions before this phase

The Revision 3 architecture decisions listed above are stable. Do not replace the technology stack or recommendation-only boundary.

### Frozen after this phase

After acceptance, later phases must not redesign:

- directory and dependency boundaries;
- environment-variable validation;
- error envelope and domain-error conventions;
- database naming, identifiers, enums, primary/foreign keys, immutable-version pattern, and migration policy;
- `DataSourceConnector`, profile, evidence, artifact, job, and storage port contracts declared here;
- job state machine, leasing, idempotency, retry, and cancellation semantics;
- test tooling and required CI checks.

An additive database migration is allowed later. Editing an already-applied migration is forbidden.

## 5. Interface extension rule

Do not extend a frozen interface during implementation. If a later phase proves that an extension is essential, stop before coding and create `docs/decisions/interface-extension-<date>-<name>.md` containing:

1. the missing capability and concrete failing use case;
2. why adapters or composition cannot solve it;
3. the smallest backward-compatible change;
4. every producer and consumer affected;
5. database/migration and security impact;
6. tests proving existing behavior is preserved;
7. approval status.

No explanation means no interface change.

## 6. Phase-owned files

```text
package.json
tsconfig.json
next.config.ts
eslint.config.*
vitest.config.*
playwright.config.*
.env.example
src/app/layout.tsx
src/app/page.tsx
src/app/error.tsx
src/app/not-found.tsx
src/config/env.ts
src/types/
src/lib/domain/
  entities/
  value-objects/
  enums/
  policies/
  errors/
src/lib/application/ports/
  connector.ts
  connection-repository.ts
  credential-resolver.ts
  profile-repository.ts
  artifact-repository.ts
  job-runner.ts
  storage.ts
  ai-client.ts
src/lib/db/client.ts
src/lib/db/transaction.ts
src/lib/jobs/
  runner.ts
  claim-job.ts
  retry-policy.ts
src/lib/validation/request-schemas.ts
src/lib/observability/correlation-id.ts
src/lib/observability/logger.ts
supabase/migrations/
supabase/seed.sql
tests/unit/
tests/contract/
tests/integration/
tests/e2e/
scripts/worker.ts
```

## 7. Required domain contracts

Create strict TypeScript and Zod definitions for at least:

- identifiers: `ProjectId`, `DatasetId`, `DatasetVersionId`, `DatasetProfileId`, `AnalysisRunId`, `OpportunityId`, `ArtifactId`, `JobId`;
- enums: project role, data-source kind, dataset kind, profile status, job status, stage code, artifact status, analysis family, exactness, scan mode, profile engine, classification;
- `DatasetLocator` and `DatasetFingerprint`;
- `ConnectorCapabilities`;
- `ProfilePolicy`, `ProfileEstimate`, `ProfilePlan`, `ProfileBatchResult`, and normalized `ProfileResult`;
- `DatasetProfile` and `ColumnProfile`;
- `EvidenceReference` and evidence envelope;
- `StageArtifact` and `ArtifactDependency`;
- generic `JobPayload` discriminated union and `JobResult`;
- typed application errors and API error envelope.

The connector contract must support connection testing, discovery, schema retrieval, capability reporting, fingerprinting, profile estimation, and deterministic profile-plan execution. Do not put vendor-specific fields into the common contract; use safe connector metadata bags only where unavoidable.

## 8. Complete database baseline

Create version-controlled SQL migrations for the authoritative entities from Revision 3:

- `projects`, `project_members`, `business_context_versions`;
- `storage_objects`, `data_sources`, `datasets`, `dataset_versions`;
- `dataset_profiles`, `column_profiles`;
- `analysis_runs`, `analysis_run_datasets`;
- `opportunity_types`, `opportunities`;
- `stage_artifacts`, `artifact_dependencies`, `artifact_reviews`;
- `agent_calls`;
- `jobs`, `job_attempts`;
- `source_operations`, `audit_events`, `report_exports`;
- `prompt_templates` when prompts are database-selectable; otherwise keep prompts version-controlled and store only their version identifiers.

Required database rules:

- UUID primary keys and explicit foreign keys;
- timestamps stored as `timestamptz`;
- immutable dataset versions and immutable stage-artifact versions;
- uniqueness for fingerprints, artifact versions, dependency edges, membership, and idempotency keys;
- check constraints for statuses/enums/ranges;
- indexes for project scope, job claiming, current artifact lookup, dataset/profile lookup, and lineage traversal;
- JSONB only for evolving payloads, not for relational ownership or lookup keys;
- RLS enabled on every project-scoped table, with policies completed in Phase 02;
- no plaintext source credentials or secrets in application tables.

## 9. Durable job state machine

Implement the generic state model:

```text
PENDING -> RUNNING -> SUCCEEDED
                  -> FAILED
                  -> CANCELLED
RUNNING -> PENDING only through an approved retry with a new job_attempt
```

Required behaviors:

- atomic claim using a lease owner and lease expiry;
- idempotency key scoped to project + job type + immutable input identity;
- bounded attempts with retryable/non-retryable classification;
- heartbeat/lease renewal;
- cancellation request and cooperative cancellation signal;
- checkpoint metadata without exposing partial results as completed domain state;
- stale lease recovery;
- job and attempt audit timestamps;
- handler registry so later phases add job handlers without changing the runner.

The worker may have placeholder handlers in this phase, but job claiming and state transitions must be tested against PostgreSQL.

## 10. Layer dependency rules

- `domain` imports no Next.js, Supabase, Azure, DuckDB, parser, or vendor SDK.
- `application` depends on domain and ports, not concrete adapters.
- connector, database, storage, and AI adapters implement application ports.
- route handlers and Server Actions call application commands/queries; they do not contain business logic.
- Client Components never import server-only modules.
- secrets and database service clients are server-only.

Add lint rules or import-boundary tests where practical.

## 11. Tests

- Type checking succeeds with strict mode and no ignored errors.
- Unit tests cover value objects, enums, Zod schemas, domain errors, and retry decisions.
- Database integration tests create all migrations from an empty database.
- Constraint tests prove invalid references/statuses/duplicates fail.
- Job tests prove only one worker claims a job, retries create attempts, cancellation works, and expired leases recover.
- Architecture tests detect forbidden imports from domain/client modules.
- A minimal Playwright smoke test renders the application shell and error page.

## 12. Definition of done

- A clean checkout can install, validate environment variables, migrate a fresh database, run the worker, type-check, lint, and execute tests.
- All authoritative tables, constraints, indexes, and enum values exist.
- Shared contracts compile and have contract fixtures.
- A test job can be enqueued, claimed, completed, failed, retried, and cancelled.
- No feature from a later phase has been partially implemented.
- Create `.implementation/phase-01-completion.md` listing commands run, migrations created, stable interfaces, test evidence, and known non-blocking limitations.

## 13. Coding-agent instruction

```text
Implement only Phase 01.

First inspect the repository and report any existing files that overlap this phase. Preserve correct existing work and unrelated user changes. Treat the Revision 3 architecture and this phase document as authoritative.

Do not implement later product features. Do not redesign the fixed stack or recommendation-only boundary. Do not extend a declared interface unless you first stop and write the required Interface Extension Note.

Implement the phase-owned files, migrations, contracts, generic job runner, and tests. Run all verification commands. Finish by writing .implementation/phase-01-completion.md. Stop after the Phase 01 definition of done passes.
```

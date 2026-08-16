---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 05 of 10
title: Unified Profiling with DuckDB and Native Source SQL
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03, phase-04]
---

# Phase 05 - Unified Profiling with DuckDB and Native Source SQL

## 1. Purpose

Implement the complete profiling lifecycle for both data paths:

```text
CSV/XLSX in Supabase Storage -> durable Node worker -> DuckDB
Snowflake/Fabric/Databricks/PostgreSQL -> deterministic native aggregate SQL
Both -> normalized DatasetProfile/ColumnProfile -> PostgreSQL
```

This is the final data-inspection layer before AI workflows. It must produce factual, versioned, provenance-rich summaries without sending raw data to AI.

## 2. Stable modules - do not redesign

- Phase 01 database, job runner, connector/profile contracts, error model, and architectural boundaries.
- Phase 02 authentication, project roles, authorization, and RLS.
- Phase 03 storage, uploads, datasets, dataset versions, and file-discovery identity.
- Phase 04 live connector registry, credential resolution, discovery, fingerprints, dialect planners, and native SQL adapters.

## 3. Frozen after this phase

The following modules become stable and must not be redesigned in Phases 06-10:

- authentication;
- projects and project authorization;
- datasets and immutable dataset versions;
- storage and uploaded-object lifecycle;
- live data-source connectors and discovery contracts;
- `DatasetProfile`, `ColumnProfile`, normalized `ProfileResult`, exactness, and provenance semantics;
- profile policy, planner/executor/normalizer boundaries;
- profile job/API contracts and profile repository behavior.

This directly establishes the stable set referenced by later AI implementation phases.

## 4. Interface extension rule

Do not add fields to the stable normalized profile merely to simplify one prompt. AI context selectors must adapt to the factual contract. An essential change requires the Interface Extension Note before coding, backward-compatible defaults, updated fixtures for DuckDB and every live connector, migration analysis, and proof that older stored profiles remain readable.

## 5. Phase-owned files

```text
src/app/(workspace)/projects/[projectId]/datasets/[datasetId]/profile/page.tsx
src/app/api/datasets/[datasetId]/profile/route.ts
src/features/datasets/profile/
src/lib/application/services/profiling-service.ts
src/lib/application/commands/profile-dataset.ts
src/lib/application/queries/get-profile.ts
src/lib/profiling/profiler.ts
src/lib/profiling/plan-profile.ts
src/lib/profiling/plan-file-profile.ts
src/lib/profiling/plan-table-profile.ts
src/lib/profiling/plan-column-batches.ts
src/lib/profiling/execute-profile-plan.ts
src/lib/profiling/normalize-profile.ts
src/lib/profiling/schema-profiler.ts
src/lib/profiling/column-profiler.ts
src/lib/profiling/temporal-profiler.ts
src/lib/profiling/key-detector.ts
src/lib/profiling/semantic-type-detector.ts
src/lib/profiling/sampling/
src/lib/profiling/policies/
src/lib/profiling/fingerprints/
src/lib/connectors/files/duckdb/query-builder.ts
src/lib/connectors/files/duckdb/executor.ts
src/lib/jobs/handlers/profile-dataset.ts
src/lib/db/repositories/profile-repository.ts
tests/fixtures/profiles/
tests/contract/profiles/
tests/integration/profiling/
tests/e2e/profile-dataset.spec.ts
```

## 6. File profiling with DuckDB

- Use the current server-only DuckDB Node Neo package (`@duckdb/node-api`) pinned in the lockfile.
- Use Node runtime only; never import it into Client Components or edge/browser bundles.
- Run inside the durable worker, never within the HTTP request lifetime.
- Use an isolated connection with configured threads, `memory_limit`, `temp_directory`, disk quota, timeout, and cancellation.
- Read CSV safely using discovered/validated settings.
- Read a selected XLSX worksheet/range; reject XLS.
- Original file remains in Supabase Storage. A job-scoped temporary copy is allowed and must be cleaned.
- Do not load the whole file into a JavaScript array or pandas DataFrame.

## 7. Profile modes and truthfulness

### `EXACT_FULL_SCAN`

Use only when the file/source and policy permit a complete scan. Exact dataset/column metrics may be labeled exact only when the chosen computation is exact across all successfully parsed rows. An approximate distinct function remains approximate even during a full scan.

### `BOUNDED_SAMPLE`

Default for large/unknown files or costly sources. Record sample strategy, seed where relevant, row/byte budget, rows observed, temporal windows, and `complete_scan=false`. Sample-derived metrics must be approximate.

### `SCHEMA_ONLY`

Use for preview, policy restriction, unsupported data, or exhausted budgets. Return schema and warnings only; do not imply distribution statistics.

Every metric must be labeled `EXACT`, `APPROXIMATE`, `INFERRED`, `SUPPRESSED`, or `UNAVAILABLE`.

## 8. Required profile facts

### Dataset level

- row count or estimate;
- rows observed and complete-scan flag;
- column count, size/scan estimate, source freshness;
- profile engine, engine version, planner version, execution location, scan mode;
- sample policy, parser/query warnings, rejected rows where available;
- duration, rows/bytes scanned where available, cost/spill/batch signals.

### Every column

- name and source/normalized data type;
- null count/percentage;
- distinct count or estimate;
- min/max/mean where applicable;
- bounded top values for eligible columns;
- likely-key evidence;
- semantic type and classification;
- exactness/suppression/provenance per metric.

### Temporal

- candidate business/event-time columns;
- distinguish event time from ingestion/update time;
- min/max, timezone/type evidence, coverage and freshness;
- bounded frequency/gap signals;
- entity-time duplication evidence;
- leakage warnings when future/ingestion fields appear unsuitable.

## 9. Planning multiple tables and wide schemas

- One profile job per immutable dataset version and profile policy.
- Each selected table/worksheet/file is profiled independently.
- Group compatible columns into deterministic batches, normally 10-20 columns, adjusted for SQL length, expression count, source estimate, and memory.
- Bound active profile queries per connection, initially around two unless configuration says otherwise.
- Use pre-execution estimates and thresholds.
- Checkpoint completed batches but expose a profile as completed only after validation and transactional commit.
- Cache/reuse only when dataset fingerprint, profile version, and policy are compatible and not expired.

Do not join tables for profiling.

## 10. Persistence and transactional behavior

- Create `dataset_profiles` in `PENDING`, then `RUNNING` under the job lease.
- Store engine/scan configuration in `strategy` JSONB.
- Store duration, scanned/cost/spill and approximation facts in `query_cost` JSONB.
- Save normalized dataset summary and `column_profiles` transactionally.
- Validate structure and semantics before marking `COMPLETED`.
- Partial or invalid output becomes `FAILED` with redacted error details.
- A new profile never mutates an old completed profile.
- Profile points to exactly one immutable `dataset_version`.

## 11. API and UI

- `POST /api/datasets/[datasetId]/profile` authorizes, validates policy, creates/reuses an idempotent job, and returns 202 + job ID.
- `GET /api/datasets/[datasetId]/profile` returns current and historical profile metadata allowed by project role.
- Profile page displays job status, dataset version/fingerprint, engine, scan mode, exactness, rows observed, warnings, dataset facts, per-column facts, temporal candidates, and refresh/staleness state.
- UI must clearly distinguish exact from approximate facts.

## 12. Privacy and classification

- Raw rows and original files never enter AI context or logs.
- Top values obey classification policy; sensitive values are suppressed or protected before persistence according to policy.
- `SECRET` values never enter prompts, logs, error payloads, or audit metadata.
- Bounded samples used internally are ephemeral unless an explicitly approved masked sample policy exists.

## 13. Tests

- One normalized profile contract suite for DuckDB and all four live connectors.
- Golden fixtures for exact, approximate, inferred, suppressed, and unavailable metrics.
- CSV/XLSX large-file, malformed-data, mixed-type, wide-column, temporal, cancellation, timeout, spill, and cleanup tests.
- Live-source batch planning and result normalization tests.
- 42, 67, 100+, and 118-column planning tests prove bounded batch counts.
- Multiple dataset jobs honor per-source/global concurrency.
- Same compatible fingerprint/policy can reuse; changed fingerprint creates a new profile.
- No raw rows or secrets appear in stored profiles, logs, prompts, or error fixtures.
- API returns 202 and does not block for profiling completion.

## 14. Definition of done

- Uploaded CSV/XLSX and all mandatory live sources produce the same normalized profile contract.
- Profiles are immutable, truthful about exactness, tied to dataset versions, and visible in the UI.
- Large files/sources remain within configured memory, disk, time, cost, and concurrency limits.
- No joins or AI calls occur.
- Phases 01-04 pass without stable-module redesign.
- Write `.implementation/phase-05-completion.md` with profile examples from every engine, cost/limit evidence, exactness proof, and the final frozen stable-module list.

## 15. Coding-agent instruction

```text
Implement only Phase 05 after reading completion reports for Phases 01-04.

Preserve authentication, projects, storage, datasets, versions, jobs, connector contracts, and all four live adapters. Implement DuckDB file profiling and unified orchestration/persistence without redesigning those modules.

Do not execute joins or call AI. Do not claim exact statistics from incomplete scans. Do not store or log raw rows. Use the Interface Extension Note rule before any frozen contract change.

Run contract tests across DuckDB and every live connector, plus large-file, wide-table, concurrency, security, integration, and E2E tests. Write .implementation/phase-05-completion.md and stop.
```


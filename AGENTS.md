# AGENTS.md

## Scope

These instructions apply to the entire Data Science Use-Case Advisor repository.
Use a nested `AGENTS.md` only when a directory needs stricter local rules. Do not
use a nested file to weaken the architecture, security, stability, or testing
rules in this file.

## Project goal

Build a recommendation-only Data Science Use-Case Advisor. The product inspects
authorized dataset metadata and profiles, then produces structured,
evidence-backed recommendations. It does not execute the recommended analytical
work.

## Sources of truth

Use this order when instructions conflict:

1. The user's current explicit request.
2. The latest approved architecture: Revision 3, DuckDB dual-path architecture.
3. The current phase document in `docs/implementation-phases/`.
4. Completion reports in `.implementation/`.
5. Existing code, tests, migrations, and repository conventions.

Expected phase documents are named `phase-01-*.md` through `phase-10-*.md`.
If they are stored elsewhere, locate them by exact filename before coding. Do
not use the older architecture PDF when Revision 3 is available.

## Work one phase at a time

- Implement phases 01 through 10 in order.
- Determine the active phase from the user's request or the lowest phase that
  does not have `.implementation/phase-XX-completion.md`.
- Before editing, read the active phase document and all earlier completion
  reports. Read other phase documents only when needed to confirm a contract or
  future boundary.
- Modify only the active phase's owned files plus the smallest necessary
  integration points.
- Do not partially implement later phases.
- Stop after the active phase definition of done passes.
- Write `.implementation/phase-XX-completion.md` before moving to the next
  phase.

## Progressive stability

After a phase is accepted, its public contracts and owned modules are frozen:

- Phase 01: domain contracts, database conventions, errors, ports, jobs, and
  test tooling.
- Phase 02: authentication, projects, membership, authorization, and RLS.
- Phase 03: storage, uploads, datasets, dataset versions, and fingerprints.
- Phase 04: live connector contract, credential resolution, discovery,
  dialect adapters, and native SQL planners.
- Phase 05: `DatasetProfile`, `ColumnProfile`, normalized profile results,
  exactness, profiling policies, repositories, and APIs.
- Phase 06: business context, frozen analysis runs, Context Builder foundation,
  AI executor, registries, agent-call audit, and opportunities.
- Phase 07: `runStage`, stage transitions, artifacts, reviews, lineage,
  staleness, Target + Grain, and Join/Feasibility.
- Phase 08: Hypothesis, EDA, and Feature Recommendation contracts.
- Phase 09: Model and Improvement Recommendation contracts and the complete
  workflow graph.
- Phase 10: reporting, production controls, and deployment behavior.

Do not redesign a frozen module, rename its public concepts, edit its applied
migration, or change its semantics for the convenience of a later phase.
Prefer adapters, composition, selectors, new application commands/queries, and
additive migrations.

## Interface extension protocol

Do not extend a frozen interface unless it is essential. Before changing it,
stop and create `docs/decisions/interface-extension-<date>-<name>.md` with:

1. the concrete failing use case;
2. why an adapter, composition, selector, or new command cannot solve it;
3. the smallest backward-compatible change;
4. every producer and consumer affected;
5. database, migration, security, privacy, and deployment impact;
6. tests proving old and new behavior;
7. approval status.

Do not implement an unapproved interface extension. Prompt convenience,
reporting convenience, or vendor-specific SDK behavior is not sufficient
justification.

## Non-negotiable architecture

- Use one Next.js + React + strict TypeScript codebase.
- No Python backend, Python worker, notebook runtime, PySpark service, or Python
  microservice may be added.
- Use PostgreSQL/Supabase as authoritative persistent state.
- Use Supabase Auth for identity and Supabase Storage for uploaded files and
  generated reports.
- Keep raw file/report bytes out of PostgreSQL.
- Use Zod for request and structured AI output validation, followed by semantic
  validation against factual project state.
- Use Azure AI Foundry/Azure OpenAI only through the server-side AI adapter.
- Keep vendor SDK types behind infrastructure adapters and application ports.
- Client Components must not import database, credential, storage-service,
  connector, DuckDB, worker, or Azure AI modules.

## Recommendation-only boundary

The application may recommend but must not execute:

- physical joins or materialized analytical datasets;
- EDA queries, charts, or findings;
- hypothesis validation;
- feature engineering;
- model training, evaluation, deployment, or monitoring;
- writes, updates, or deletes in connected source systems.

Persist a versioned Join/Feasibility artifact and analytical-dataset
description instead of joined rows. Label unexecuted recommendations clearly.
Never present a proposed check or model as an observed result.

## Data access and profiling

### Uploaded files

- Support CSV and XLSX only; reject legacy XLS.
- Store the immutable original in Supabase Storage.
- Profile through server-only `@duckdb/node-api` in a durable Node worker.
- Do not load the entire file into a JavaScript array or DataFrame.
- A job-scoped temporary copy is allowed; apply memory, disk, time, cell, and
  expansion limits and delete it on success, failure, timeout, or cancellation.
- One CSV is one logical dataset. Each visible XLSX worksheet is a separate
  logical dataset tied to the same storage object.

### Live enterprise sources

- Required connectors: Snowflake, Microsoft Fabric Warehouse/Lakehouse SQL
  endpoint, Databricks SQL Warehouse, and PostgreSQL.
- Use read-only identities and explicit namespace allowlists.
- Discover metadata first and profile selected relations in place with
  deterministic, version-controlled, dialect-specific aggregate SQL.
- Never download full warehouse tables for profiling.
- Never accept arbitrary SQL from the browser or execute AI-generated SQL.
- Quote only discovered identifiers and parameterize values.
- Profile tables independently; do not join them for profiling.
- Batch compatible columns, normally 10-20 per query, and enforce per-source
  concurrency, timeout, cancellation, and cost budgets.

### Profile truthfulness

- Both paths must normalize into the same versioned `DatasetProfile` and
  `ColumnProfile` contracts.
- Attach profiles to exact immutable dataset versions and fingerprints.
- Label every metric `EXACT`, `APPROXIMATE`, `INFERRED`, `SUPPRESSED`, or
  `UNAVAILABLE`.
- Record scan mode, rows observed, complete-scan status, engine/planner version,
  warnings, and cost/provenance.
- Never claim exact full-dataset facts from a bounded sample.
- Raw rows and unrestricted sensitive top values must not enter prompts or logs.

## AI workflow and context

Preserve this workflow order:

1. Business Context.
2. Profiling.
3. Opportunity Discovery.
4. Selected Opportunity.
5. Target + Grain.
6. Join / Feasibility.
7. Hypotheses.
8. EDA Recommendations.
9. Feature Recommendations.
10. Model Recommendations.
11. Improvement Recommendations.

Use the single generic `runStage` path for recommendation stages:

1. load the frozen run and approved dependencies;
2. resolve prompt, schema, selector, and semantic validator from registries;
3. build minimum stage-specific redacted context;
4. call Azure AI;
5. validate Zod structure and semantic references;
6. save an immutable versioned artifact, dependencies, audit, and status.

Store full versioned project state, but send only the active stage's required
facts and compact approved artifacts. Never pass full conversations, original
files, unrestricted samples, credentials, unrelated artifacts, or stale inputs
to the model. Record prompt/schema/model versions, context hash or approved
redacted snapshot, usage, and validation outcomes.

Target + Grain approval gates Join/Feasibility. Temporal targets require entity
keys, business/event time, frequency, horizon, timezone, and cutoff/as-of rules.
Future information and post-outcome fields are leakage risks and must be
rejected or explicitly qualified.

## Jobs and API behavior

- Long-running profiling, AI, and report work must use idempotent durable jobs.
- Route Handlers authorize, validate, enqueue, and normally return HTTP 202 with
  a job identifier. Do not keep a browser request open for long work.
- Preserve atomic claims, leases, heartbeats, bounded retries, attempts,
  cancellation, stale-lease recovery, and transactional final commits.
- Partial job output must not appear as completed domain state.
- A new dataset/profile/artifact version never overwrites history.
- Changed dependencies mark descendants stale rather than silently changing
  past recommendations.

## Security and privacy

- Enforce project membership and `OWNER`, `EDITOR`, `VIEWER` permissions in UI,
  application services, repositories, and RLS. UI hiding is not authorization.
- Scope every project-owned repository query and storage path by project.
- Store credential references only; never store plaintext secrets in project
  rows, JSONB, logs, prompts, errors, fixtures, or browser responses.
- Redact driver and AI errors before persistence or display.
- Classify values before persisting top values or selecting AI context.
- `SECRET` values must never enter prompts, logs, reports, or metrics.
- Record safe audit events for project, source, profiling, AI, review, and report
  operations using correlation identifiers.

## Layering and repository structure

- `src/app/` and `src/features/`: presentation and thin server boundaries.
- `src/lib/domain/`: entities, value objects, enums, policies, and errors; no
  framework or vendor imports.
- `src/lib/application/`: commands, queries, services, and ports.
- `src/lib/connectors/`, `db/`, `storage/`, and `ai/`: infrastructure adapters.
- `src/lib/profiling/`, `workflow/`, and `context/`: deterministic application
  logic controlled through stable contracts.
- `src/lib/jobs/`, `security/`, `validation/`, and `observability/`:
  cross-cutting modules.
- `supabase/migrations/`: append-only SQL migrations.
- `tests/unit`, `contract`, `integration`, `e2e`, `security`, `load`, and
  `resilience`: verification by concern.

Domain code imports no Next.js, Supabase, Azure, DuckDB, parser, or vendor SDK.
Route Handlers and Server Actions call application commands/queries and contain
no business logic.

## Database and migration rules

- Use UUID primary keys, explicit foreign keys, `timestamptz`, check constraints,
  and indexes for ownership, jobs, current artifacts, profiles, and lineage.
- Use relational columns for identity, ownership, status, and lookup keys. Use
  JSONB only for evolving payloads and strategy/metadata documents.
- Dataset versions and stage artifacts are immutable.
- Add a new migration for every schema change. Never edit an applied migration.
- Test migrations from an empty database and from the previous release state.
- Keep RLS enabled on every project-scoped table and test with unrelated users.

## Coding workflow

Before editing:

1. Read this file, the active phase document, earlier completion reports, and
   the files/tests that own the behavior.
2. Inspect the working tree and preserve unrelated user changes.
3. State the bounded plan, files expected to change, and verification commands.
4. Search for existing abstractions before adding new ones.

While editing:

- Make the smallest coherent change that completes the active phase/task.
- Do not perform unrelated refactors, rename stable concepts, or duplicate
  services/runners/validators.
- Prefer strict types and discriminated unions; avoid `any`, unchecked casts,
  ignored errors, and silent fallbacks.
- Validate all external input at the boundary.
- Add a production dependency only when necessary; explain its role, security,
  runtime, and deployment impact first.
- Use new additive files/migrations rather than modifying frozen modules when a
  stable extension point exists.

## Build and test commands

Use the package manager selected by the repository lockfile. Inspect
`package.json` before running commands; do not invent missing scripts. Run every
applicable existing command, normally including:

- install with the frozen lockfile;
- formatting check;
- lint;
- strict TypeScript type-check;
- unit tests;
- contract tests;
- integration/database/RLS tests;
- Playwright E2E tests;
- production build.

Also run focused suites required by the active phase:

- connector/dialect golden tests for source changes;
- CSV/XLSX and profile fixtures for file/profiling changes;
- schema, semantic, evidence, leakage, and privacy fixtures for AI stages;
- job concurrency, idempotency, cancellation, and recovery tests for workers;
- migration tests for database changes;
- security/load/resilience tests for production controls.

Do not claim tests passed if they were not run. Report the exact command and
reason for every skipped or blocked check.

## Definition of done

A task or phase is done only when:

- requested behavior and active phase acceptance criteria are implemented;
- stable modules were not redesigned without an approved extension note;
- relevant tests were added and all applicable checks pass;
- security, privacy, exactness, lineage, and recommendation-only boundaries are
  preserved;
- migrations and operational documentation are updated when relevant;
- the final diff is reviewed for regressions, secrets, raw-data leakage,
  unbounded work, and unrelated changes;
- `.implementation/phase-XX-completion.md` records changed files, migrations,
  interfaces, commands/results, acceptance evidence, frozen modules, known
  limitations, and the next allowed phase.

Do not begin the next phase in the same task unless the user explicitly asks.

## Code review rules

Flag as blocking:

- any Python/PySpark backend or second-language worker;
- raw warehouse downloads, physical joins, EDA/feature/model execution, or
  source writes;
- arbitrary or AI-generated SQL execution;
- raw files, rows, secrets, or `SECRET` values entering prompts/logs/reports;
- cross-project access or missing application/RLS authorization;
- exact claims from incomplete scans;
- long work performed inside a request instead of a durable job;
- mutation of immutable versions/artifacts or edits to applied migrations;
- a second AI runner, connector bypass, or duplicated stable abstraction;
- unapproved changes to frozen interfaces/modules;
- fabricated test results or unreported skipped checks.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

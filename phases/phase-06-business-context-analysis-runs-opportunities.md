---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 06 of 10
title: Business Context, Analysis Runs, AI Foundation, and Opportunity Discovery
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03, phase-04, phase-05]
---

# Phase 06 - Business Context, Analysis Runs, AI Foundation, and Opportunity Discovery

## 1. Purpose

Create versioned business context, freeze selected completed profiles into an analysis run, establish the controlled Azure AI boundary, and generate evidence-backed data-science opportunities for the user to review and select.

This is the first AI phase. It must consume only normalized profile facts and safe business context. It must never read original files, query sources, or execute generated SQL.

## 2. Stable modules - do not redesign

- Authentication, projects, roles, authorization, and RLS.
- Storage, uploads, datasets, dataset versions, and fingerprints.
- All live connectors and file discovery.
- Durable job runner.
- `DatasetProfile`, `ColumnProfile`, exactness, profile persistence, and profile APIs.
- Shared evidence/reference contracts from Phase 01.

## 3. Frozen after this phase

- versioned `business_context_versions` contract;
- analysis-run creation, frozen input, and status model;
- `analysis_run_datasets` linkage to exact dataset versions and profiles;
- Azure AI client port/adapter, prompt registry, schema registry, and agent-call audit pattern;
- Context Builder pipeline, redaction, token budget, and opportunity selector;
- opportunity type and opportunity persistence/selection contracts;
- first AI job handler and bounded repair behavior.

Later stages must use this AI foundation, not create separate AI call paths.

## 4. Interface extension rule

Do not extend DatasetProfile for prompt convenience. Create stage-specific selectors that derive compact context. Any change to frozen data/profile/auth modules requires the Interface Extension Note and must prove why a selector or adapter cannot solve the need.

## 5. Phase-owned files

```text
src/app/(workspace)/projects/[projectId]/context/page.tsx
src/app/(workspace)/projects/[projectId]/runs/new/page.tsx
src/app/(workspace)/projects/[projectId]/runs/[runId]/page.tsx
src/app/(workspace)/projects/[projectId]/runs/[runId]/opportunities/page.tsx
src/app/api/analysis-runs/route.ts
src/app/api/analysis-runs/[runId]/route.ts
src/app/api/analysis-runs/[runId]/opportunities/route.ts
src/app/api/opportunities/[opportunityId]/select/route.ts
src/features/analysis-runs/
src/features/opportunities/
src/lib/application/services/analysis-run-service.ts
src/lib/application/services/opportunity-service.ts
src/lib/application/commands/create-analysis-run.ts
src/lib/application/commands/select-opportunity.ts
src/lib/application/queries/get-run.ts
src/lib/workflow/orchestrator.ts
src/lib/workflow/freeze-run-inputs.ts
src/lib/context/builder.ts
src/lib/context/policies.ts
src/lib/context/budget.ts
src/lib/context/redaction.ts
src/lib/context/selectors/business.ts
src/lib/context/selectors/profile.ts
src/lib/ai/client.ts
src/lib/ai/executor.ts
src/lib/ai/prompt-registry.ts
src/lib/ai/schema-registry.ts
src/lib/ai/prompts/base.ts
src/lib/ai/prompts/stages/opportunity-discovery.ts
src/lib/ai/schemas/opportunity.ts
src/lib/validation/semantic/evidence-validator.ts
src/lib/validation/semantic/dataset-reference-validator.ts
src/lib/validation/semantic/column-reference-validator.ts
src/lib/jobs/handlers/discover-opportunities.ts
src/lib/db/repositories/run-repository.ts
src/lib/db/repositories/opportunity-repository.ts
src/lib/db/repositories/agent-call-repository.ts
tests/fixtures/ai/
tests/integration/opportunities/
tests/e2e/opportunity-discovery.spec.ts
```

## 6. Business context

Capture and version:

- business objective/problem;
- domain/process description;
- desired outcomes and decision/action to improve;
- unit/entity of interest;
- constraints, excluded uses, regulatory/privacy limits;
- known target concepts and time horizon when available;
- stakeholder notes and assumptions.

Never overwrite history. Starting a run freezes one `business_context_version`.

## 7. Analysis run

Run creation must:

1. authorize editor/owner;
2. require at least one selected dataset;
3. require a completed, usable profile for every required dataset version;
4. freeze exact dataset version and profile IDs in `analysis_run_datasets`;
5. freeze business context version, workflow/policy versions, and classification policy;
6. create an idempotent opportunity-discovery job;
7. prevent later uploads/reprofiles from silently changing the run.

A changed dependency marks future recommendations stale but does not rewrite the historical run.

## 8. AI foundation

Implement one controlled executor that accepts:

- resolved model/deployment configuration;
- versioned system/base prompt and stage prompt;
- Zod-derived JSON schema/structured output contract;
- already-built redacted context snapshot;
- timeout, retry/repair, and token policy;
- correlation/run/stage identifiers.

Persist `agent_calls` with model/deployment identifier, prompt/schema versions, redacted context snapshot or approved digest/reference, token usage, latency, status, validation errors, repair attempt, and response. Never persist secrets or unrestricted raw samples.

Allow at most one bounded repair attempt for structural validation errors. Semantic failure after repair fails the job; do not silently accept it.

## 9. Context Builder

Pipeline:

1. load the frozen run and permitted dependencies;
2. apply stage policy;
3. select compact relevant fields/columns/datasets;
4. remove/suppress sensitive content;
5. attach evidence identifiers and exactness;
6. enforce deterministic token/item budgets;
7. serialize and hash the exact redacted context.

For opportunity discovery, context includes business context plus compact dataset/profile characteristics. It excludes original files, source rows, credentials, unrestricted top values, unrelated project history, and future stage artifacts.

## 10. Opportunity output

Support at least:

- churn/subscription renewal;
- upsell/cross-sell;
- revenue or demand forecasting;
- connection/conversion prediction;
- segmentation.

Each opportunity must contain stable type/code, title, business value, analysis family, candidate target concepts, required grain considerations, supporting evidence references, data gaps, feasibility, assumptions, limitations, and ranking rationale.

Semantic validation must reject unknown datasets/columns, unsupported factual claims, missing evidence, and contradictions with exactness/classification rules.

The user explicitly selects one opportunity before Target + Grain.

## 11. Tests

- Run creation refuses missing/failed/stale-required profiles.
- Frozen input IDs do not change when a file/table is updated later.
- Context snapshots contain only policy-allowed fields and stay within budget.
- Secret-classified values never enter prompts/logs/fixtures.
- Valid, malformed, hallucinated-column, unsupported-opportunity, and privacy-violating AI fixtures.
- One structural repair attempt only.
- Agent call audit links model/prompt/schema/context/run correctly.
- Opportunity selection is authorized, idempotent, and required before next stage.
- Existing profile and connector tests remain unchanged.

## 12. Definition of done

- User can version business context, select profiled datasets, start a run, receive ranked validated opportunities, and select one.
- Every opportunity claim is evidence-backed or explicitly labeled recommendation/assumption.
- AI sees minimum redacted context only and performs no source operations.
- Analysis runs are reproducible from frozen inputs and exact prompt/schema/model audit information.
- Write `.implementation/phase-06-completion.md` with context-policy examples, AI fixtures, run freeze evidence, opportunity schema, and stable-module list.

## 13. Coding-agent instruction

```text
Implement only Phase 06 after reading completion reports for Phases 01-05.

Authentication, projects, datasets, storage, connectors, DatasetProfile, jobs, and profile contracts are stable. Do not redesign or extend them for AI convenience. Use selectors and adapters.

Implement versioned business context, frozen analysis runs, one controlled Azure AI execution path, Context Builder, opportunity discovery, validation, audit, and selection. Do not implement Target/Grain or later stages. Do not let AI query sources or execute SQL.

Use the Interface Extension Note rule for any frozen contract change. Run AI fixture, semantic validation, privacy, run-freeze, integration, and E2E tests. Write .implementation/phase-06-completion.md and stop.
```


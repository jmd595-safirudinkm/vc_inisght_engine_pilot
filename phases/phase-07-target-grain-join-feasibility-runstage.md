---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 07 of 10
title: Generic runStage, Target and Grain, and Join Feasibility
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03, phase-04, phase-05, phase-06]
---

# Phase 07 - Generic runStage, Target and Grain, and Join Feasibility

## 1. Purpose

Implement the generic controlled stage runner and the two stages that determine whether every later recommendation is logically valid:

1. Target + Grain.
2. Join / Feasibility.

Target defines what is predicted or analyzed. Grain defines what one analytical row would represent. Join/Feasibility recommends how selected datasets could be related while preserving that grain. The application does not execute or materialize a join.

## 2. Stable modules - do not redesign

- All Phases 01-05 modules, especially authentication, projects, datasets, storage, connectors, and DatasetProfile.
- Phase 06 business-context versions, analysis-run freezing, selected opportunity, AI executor, prompt/schema registries, Context Builder pipeline, redaction/budget, `agent_calls`, and opportunity contracts.

## 3. Frozen after this phase

- generic `runStage()` execution path;
- complete stage status, transition, idempotency, versioning, dependency, review, version-listing/comparison input, current-version resolution, and stale semantics;
- `stage_artifacts`, `artifact_dependencies`, and `artifact_reviews` repository contract, including methods later UI can use without extending it;
- Target + Grain output contract and approval gate;
- Join/Feasibility output contract and no-physical-join boundary;
- target/grain and join context selectors, prompts, schemas, and semantic validators;
- temporal specification and leakage/cutoff requirements.

Phases 08-09 add stages through registries and stage-owned files. They must not create a second runner.

## 4. Interface extension rule

Do not change stable profiles, runs, opportunities, or AI executor. New stage needs belong in stage policy, selector, prompt, schema, and semantic validator. Any required `runStage` extension must be justified before coding and remain generic across all later stages.

## 5. Phase-owned files

```text
src/app/(workspace)/projects/[projectId]/runs/[runId]/stages/[stageCode]/page.tsx
src/app/api/stages/[stageCode]/run/route.ts
src/app/api/stage-artifacts/[artifactId]/review/route.ts
src/features/stages/
src/lib/application/services/stage-service.ts
src/lib/application/services/review-service.ts
src/lib/application/commands/run-stage.ts
src/lib/application/commands/review-artifact.ts
src/lib/application/queries/get-artifact.ts
src/lib/workflow/run-stage.ts
src/lib/workflow/stages.ts
src/lib/workflow/transitions.ts
src/lib/workflow/stale-propagation.ts
src/lib/context/selectors/target-grain.ts
src/lib/context/selectors/join.ts
src/lib/ai/prompts/stages/target-grain.ts
src/lib/ai/prompts/stages/join.ts
src/lib/ai/schemas/target-grain.ts
src/lib/ai/schemas/join.ts
src/lib/validation/semantic/target-grain-validator.ts
src/lib/validation/semantic/temporal-validator.ts
src/lib/db/repositories/artifact-repository.ts
src/lib/jobs/handlers/run-stage.ts
tests/integration/stages/
tests/e2e/target-grain-join.spec.ts
```

## 6. Generic `runStage` algorithm

Implement one path:

1. authenticate and authorize actor/project/run;
2. load frozen run, selected opportunity, and current approved dependencies;
3. verify stage transition and prerequisite state;
4. resolve stage prompt, schema, semantic validator, and context policy by versioned registry;
5. build the minimum redacted context snapshot;
6. create/reuse idempotent durable `RUN_STAGE` job;
7. call the Phase 06 AI executor;
8. validate Zod structure;
9. perform dataset/column/evidence/domain/temporal semantic validation;
10. save immutable artifact version, dependency edges, agent-call link, and status transactionally;
11. allow review/approval/rejection/regeneration according to policy;
12. propagate stale state to descendants when an approved dependency changes.

Do not pass full conversations or every previous artifact to the model.

## 7. Stage dependency policy

### Target + Grain context

- business context;
- selected opportunity;
- relevant compact profile facts and data characteristics.

### Join / Feasibility context

- business context;
- selected opportunity;
- approved Target + Grain artifact;
- relevant schema, key/cardinality, temporal, and profile evidence for selected datasets.

Join cannot run until Target + Grain is approved.

## 8. Target + Grain output

Required fields:

- target definition;
- analysis family/type;
- grain statement describing one hypothetical analytical row;
- entity key(s);
- outcome window/prediction horizon where applicable;
- observation/as-of time;
- feasibility: `HIGH`, `MEDIUM`, or `LOW`;
- assumptions, limitations, evidence references, and required data gaps.

For temporal analysis, approval requires:

- entity keys;
- event/business-time column;
- frequency;
- horizon;
- lookback window where needed;
- timezone;
- cutoff/as-of policy;
- future-data rule set to false.

The semantic validator rejects unknown columns, incompatible target types, ambiguous grain, and temporal specifications that permit leakage.

## 9. Join / Feasibility output

For each proposed relationship:

- left/right dataset and columns;
- join type recommendation;
- expected cardinality and evidence;
- relationship confidence/feasibility;
- effect on approved grain;
- required deduplication/aggregation recommendation;
- unmatched-row/null/key risks;
- temporal semantics: left/right event time, effective-from/to, as-of condition, aggregation window, availability lag, and cutoff;
- warnings, assumptions, evidence, and validation checks a future implementation should run.

Also produce an analytical-dataset description: a specification of the proposed final columns, target, grain, relationships, time rules, exclusions, and quality gates. It is metadata in the artifact, not a materialized table or file.

## 10. Strict non-execution boundary

This phase must not:

- execute a join;
- create joined rows or a derived analytical file/table;
- download warehouse tables;
- validate actual overlap using unrestricted data unless an existing approved bounded profiling operation already produced the fact;
- present proposed EDA or join findings as observed results;
- allow AI-generated SQL to execute.

## 11. Artifact behavior

- Artifacts are immutable and versioned.
- A new generation creates a new version; it does not overwrite prior content.
- Dependencies record exact artifact/profile/business/run input versions.
- Approval state is separate from artifact content.
- When Target + Grain changes, Join and all descendants become stale.
- Stale artifacts remain readable for audit but cannot be treated as current prerequisites.
- Reviews record actor, decision, timestamp, and optional comments.
- The stable artifact repository/service contract includes listing versions, loading two exact versions, resolving current valid versions, recording reviews, and marking descendants stale. Later phases consume these methods without changing the interface.

## 12. Tests

- `runStage` registry/transition tests for allowed and forbidden stages.
- Target schema and semantic fixtures: valid binary, forecasting, segmentation, ambiguous grain, unknown column, and leakage cases.
- Join fixtures: one-to-one, one-to-many, many-to-many risk, duplicate key, incompatible type, temporal as-of, effective-dated table, and missing evidence.
- Approval gate prevents Join before Target + Grain approval.
- No code path executes source SQL or writes joined data.
- Artifact versioning, dependency edges, reviews, regeneration, and stale propagation tests.
- Context policy excludes unrelated artifacts and sensitive values.
- Idempotent job behavior and bounded AI repair remain intact.

## 13. Definition of done

- User can generate, review, revise, and approve Target + Grain.
- Join/Feasibility becomes available only after approval and produces a validated recommendation artifact.
- Temporal opportunities cannot advance with missing horizon/cutoff/entity-time rules.
- Generic `runStage` is reusable without stage-specific branching outside registries/policies.
- No physical join or derived rows exist.
- Write `.implementation/phase-07-completion.md` with stage graph, contracts, prompt/schema versions, semantic fixtures, lineage/staleness evidence, and frozen modules.

## 14. Coding-agent instruction

```text
Implement only Phase 07 after reading completion reports for Phases 01-06.

All earlier modules are stable. Add one generic runStage path plus Target/Grain and Join/Feasibility through registries, selectors, prompts, schemas, semantic validators, artifacts, reviews, and jobs.

Do not redesign DatasetProfile, analysis runs, opportunity discovery, Context Builder, or AI executor. Do not execute joins or create joined data. Use the Interface Extension Note before any frozen contract change.

Run stage transition, schema, semantic, privacy, lineage, staleness, job, integration, and E2E tests. Write .implementation/phase-07-completion.md and stop.
```

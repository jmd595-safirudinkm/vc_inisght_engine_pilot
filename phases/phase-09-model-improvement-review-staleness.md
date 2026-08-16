---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 09 of 10
title: Model and Improvement Recommendations, Review, and Staleness Completion
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03, phase-04, phase-05, phase-06, phase-07, phase-08]
---

# Phase 09 - Model and Improvement Recommendations, Review, and Staleness Completion

## 1. Purpose

Complete the recommendation workflow with:

1. Model Recommendations.
2. Improvement Recommendations.
3. System-wide artifact history/comparison and stale-state user experience using the already-stable Phase 07 review, lineage, and staleness services.

The application recommends models and improvements but does not train, evaluate, deploy, or monitor a model.

## 2. Stable modules - do not redesign

- All modules and contracts from Phases 01-08.
- In particular: DatasetProfile, Context Builder, AI executor, `runStage`, stage registry shape, artifacts, dependencies, Target + Grain, Join/Feasibility, Hypotheses, EDA, and Features.

## 3. Frozen after this phase

- complete workflow graph and dependency policies from Business Context through Improvements;
- Model and Improvements schemas/prompts/selectors/semantic validators;
- artifact version comparison, approval, regeneration, stale propagation, and current-version resolution;
- final recommendation-domain contracts consumed by reporting in Phase 10.

Phase 10 may render/export these artifacts but must not change their meaning.

## 4. Interface extension rule

Add both stages through existing registries. Reporting needs in Phase 10 do not justify changing artifact content; report adapters must read existing contracts. Any generic change requires the Interface Extension Note before implementation.

## 5. Phase-owned files

```text
src/lib/context/selectors/models.ts
src/lib/context/selectors/improvements.ts
src/lib/ai/prompts/stages/models.ts
src/lib/ai/prompts/stages/improvements.ts
src/lib/ai/schemas/models.ts
src/lib/ai/schemas/improvements.ts
src/lib/validation/semantic/models-validator.ts
src/lib/validation/semantic/improvements-validator.ts
src/features/stages/models/
src/features/stages/improvements/
src/features/stages/artifact-history/
src/lib/application/queries/compare-artifact-versions.ts
src/lib/application/queries/list-artifact-versions.ts
src/lib/application/view-models/artifact-comparison.ts
tests/fixtures/ai/models/
tests/fixtures/ai/improvements/
tests/integration/artifact-lineage/
tests/e2e/models-improvements-review.spec.ts
```

Changes to Phase 07 generic files are limited to new stage registry/policy entries. Artifact-history UI must consume the stable Phase 07 repository/service methods rather than extending them.

## 6. Model recommendation context

Use only:

- business context and selected opportunity;
- approved Target + Grain;
- compact data characteristics from profiles;
- current validated Feature Recommendations;
- relevant feasibility/leakage/temporal constraints;
- compact prior-stage summaries only where the stage policy explicitly allows.

Do not send the original files, raw rows, complete profiles for every column, entire conversations, or unrelated artifacts.

## 7. Model recommendation output

For each candidate model/approach:

- analysis family and model family;
- suitability for target, grain, sample/row count evidence, data types, sparsity/cardinality, time horizon, and class balance where known;
- required feature form and preprocessing recommendations;
- baseline model;
- validation design;
- metrics linked to business objective;
- interpretability, uncertainty/calibration, fairness, privacy, and operational considerations;
- complexity/cost and data-volume requirements;
- risks, assumptions, evidence, feasibility, and priority;
- `execution_status: NOT_TRAINED`.

Temporal use cases must recommend time-based holdout/backtesting, horizon-aware folds, leakage-safe cutoff, and suitable baselines. Random splits must be rejected for temporal observations unless explicitly justified for a non-temporal subproblem.

Do not invent accuracy, lift, RMSE, feature importance, or comparison results.

## 8. Improvement recommendation context and output

Inputs may include:

- business objective and selected opportunity;
- approved Target + Grain;
- profile gaps and stale/approximate facts;
- join risks;
- hypothesis limitations;
- EDA checks still required;
- feature gaps/leakage risks;
- model data/validation/operational requirements.

Output categories:

- data acquisition and coverage;
- schema/type/key/quality correction;
- temporal history/frequency/cutoff improvements;
- entity resolution and relationship quality;
- target labeling and observation design;
- feature availability and leakage prevention;
- experiment/validation design;
- privacy/governance/access controls;
- operational readiness and monitoring prerequisites.

Each improvement includes priority, expected benefit, reason/evidence, owner role, effort band, dependency, acceptance signal, and whether it blocks implementation. These are recommendations, not automatically created tasks or source mutations.

## 9. Review, versioning, and stale user experience

- Use the Phase 07 behavior where every regeneration creates a new immutable artifact version.
- UI lists version, status, creator/job, prompt/schema/model versions, created time, review state, and stale reason.
- Reviewers can compare two versions using schema-aware field comparison.
- Approval/rejection is recorded separately in `artifact_reviews`.
- Current artifact resolution uses the stable Phase 07 policy to select the valid approved/current version, never simply the highest version number.
- Changing business context, selected opportunity, frozen profile inputs, Target + Grain, or another dependency uses the Phase 07 stale service to mark descendants according to the graph.
- Stale artifacts remain readable but cannot be used as current prerequisites.
- Regenerating a stale ancestor does not automatically make descendants current; descendants must be regenerated/revalidated.

## 10. Complete stage graph

```text
Business Context
  -> Profiling
  -> Opportunity Discovery
  -> Selected Opportunity
  -> Target + Grain (approval gate)
  -> Join / Feasibility
  -> Hypotheses
  -> EDA Recommendations
  -> Feature Recommendations
  -> Model Recommendations
  -> Improvement Recommendations
```

The graph controls allowed transitions and stale propagation. It does not execute analytical work.

## 11. Tests

- Model fixtures cover classification, regression, forecasting, segmentation, imbalance, small samples, high cardinality, interpretability, and temporal backtesting.
- Reject fabricated performance results, missing `NOT_TRAINED`, temporal random split, unknown features, and unsupported evidence.
- Improvements reference real upstream gaps/risks and reject invented factual deficiencies.
- Full dependency graph tests mark exactly the correct descendants stale for each changed input.
- Version comparison and current-resolution tests.
- Approval/rejection/regeneration authorization and audit tests.
- Context budgets and privacy tests for Models and Improvements.
- End-to-end run completes all recommendation stages without any join/EDA/feature/model execution.

## 12. Definition of done

- Entire recommendation workflow is available and correctly gated.
- Model and Improvement artifacts are evidence-backed, validated, versioned, reviewable, and truthfully unexecuted.
- Lineage and stale propagation work for all inputs and stages.
- No model training, evaluation, deployment, monitoring, or source write-back exists.
- Phase 10 can consume stable final artifacts without modifying them.
- Write `.implementation/phase-09-completion.md` with the final stage graph, contracts, stale matrix, comparison behavior, fixtures, and frozen final-domain modules.

## 13. Coding-agent instruction

```text
Implement only Phase 09 after reading completion reports for Phases 01-08.

Add Models and Improvements through the existing runStage framework. Complete review, comparison, regeneration, current-version selection, lineage, and stale propagation without redesigning existing modules.

Do not train/evaluate/deploy models, calculate performance, execute features/EDA/joins, mutate sources, or create external tasks. Use the Interface Extension Note before any frozen contract change.

Run model/improvement semantic fixtures, full stale-graph tests, review/version tests, privacy tests, and end-to-end workflow tests. Write .implementation/phase-09-completion.md and stop.
```

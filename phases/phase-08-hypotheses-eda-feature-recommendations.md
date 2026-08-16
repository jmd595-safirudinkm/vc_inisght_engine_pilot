---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 08 of 10
title: Hypothesis, EDA, and Feature Recommendations
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03, phase-04, phase-05, phase-06, phase-07]
---

# Phase 08 - Hypothesis, EDA, and Feature Recommendations

## 1. Purpose

Add three downstream recommendation stages to the frozen `runStage` framework:

1. Hypotheses.
2. EDA Recommendations.
3. Feature Recommendations.

These are planning artifacts only. The application does not validate hypotheses, calculate EDA results/charts, or engineer features.

## 2. Stable modules - do not redesign

- All modules from Phases 01-06.
- Phase 07 `runStage`, stage registry, transitions, artifacts, dependencies, reviews, stale propagation, Target + Grain, Join/Feasibility, temporal rules, and AI execution path.

Do not create separate services or AI executors for these stages.

## 3. Frozen after this phase

- Hypotheses, EDA, and Feature stage codes, contracts, prompts, schemas, context selectors, and semantic validators;
- their dependency rules and review behavior;
- explicit distinction between observed profile facts and proposed future analyses;
- feature as-of, availability, window, leakage, and evidence rules.

## 4. Interface extension rule

Implement each stage through the existing registries. A new stage-specific output field belongs in that stage's schema, not in DatasetProfile or generic StageArtifact. Any claimed generic-runner limitation requires the Phase 01 Interface Extension Note before code.

## 5. Phase-owned files

```text
src/lib/context/selectors/hypotheses.ts
src/lib/context/selectors/eda.ts
src/lib/context/selectors/features.ts
src/lib/ai/prompts/stages/hypotheses.ts
src/lib/ai/prompts/stages/eda.ts
src/lib/ai/prompts/stages/features.ts
src/lib/ai/schemas/hypotheses.ts
src/lib/ai/schemas/eda.ts
src/lib/ai/schemas/features.ts
src/lib/validation/semantic/hypotheses-validator.ts
src/lib/validation/semantic/eda-validator.ts
src/lib/validation/semantic/features-validator.ts
src/features/stages/hypotheses/
src/features/stages/eda/
src/features/stages/features/
tests/fixtures/ai/hypotheses/
tests/fixtures/ai/eda/
tests/fixtures/ai/features/
tests/e2e/hypotheses-eda-features.spec.ts
```

Only minimal registry/policy entries may be added to Phase 07 files. Do not refactor their structure.

## 6. Dependencies and context

### Hypotheses

- business context;
- selected opportunity;
- approved Target + Grain;
- relevant profile facts;
- approved/current Join/Feasibility.

### EDA Recommendations

- business context;
- opportunity;
- approved Target + Grain;
- relevant profiles;
- current Join/Feasibility;
- current Hypotheses.

### Feature Recommendations

- business context;
- opportunity;
- approved Target + Grain;
- relevant profiles;
- current Join/Feasibility;
- current Hypotheses.

Feature context does not require the entire EDA artifact unless a specific versioned policy says a compact approved portion is relevant.

## 7. Hypotheses output

Each hypothesis must include:

- clear proposition linked to the target/outcome;
- direction or relationship expected, without presenting it as validated;
- business rationale;
- required datasets and columns;
- population/segment and time window;
- availability lag and whether the driver is knowable before prediction time;
- confounders and alternative explanations;
- recommended validation method and metric;
- evidence references, assumptions, limitations, and priority.

Reject hypotheses referencing unknown columns, post-outcome/future information, incompatible grain, or claims already stated as proven without evidence.

## 8. EDA recommendation output

Recommend checks rather than calculate findings. Each item includes:

- objective and question;
- datasets/columns and grain;
- proposed statistic/visual/check;
- segmentation and time window;
- expected decision/use;
- prerequisites and quality warnings;
- evidence motivating the check;
- explicit `execution_status: NOT_EXECUTED` or equivalent contract field.

Temporal recommendations may include trend, seasonality, gaps, structural breaks, autocorrelation, cohort stability, target drift, and time-based missingness. Non-temporal recommendations may include distributions, missingness, cardinality, outliers, class balance, associations, segment comparisons, and quality checks.

Never state that a chart showed, a correlation exists, or a trend was observed unless that fact is already present in the frozen profile evidence.

## 9. Feature recommendation output

Each feature specification includes:

- feature name and description;
- source datasets/columns;
- transformation/aggregation logic as a recommendation;
- resulting grain and data type;
- lookback window, lag, recency, frequency, and as-of rule where applicable;
- availability time/lag and leakage assessment;
- null/default/unknown handling;
- categorical encoding or scaling recommendation where relevant;
- expected relationship to target;
- feasibility, risks, evidence, and required validation;
- `execution_status: NOT_EXECUTED`.

Feature recommendations must preserve approved Target + Grain. Many-to-one aggregations must state the aggregation window and cutoff. Effective-dated attributes require an as-of condition. Future information is forbidden.

## 10. UI behavior

- Use the generic stage page/status/review controls from Phase 07.
- Present facts, assumptions, and recommendations with distinct labels.
- Show evidence links back to dataset/profile/artifact inputs.
- Show `NOT_EXECUTED` prominently for EDA and features.
- Allow review comments, approval/rejection where policy requires, and regeneration as a new version.
- Display stale status and blocking dependency when upstream changes.

## 11. Tests

- Registry resolves correct prompt/schema/selector/validator for all three stages.
- Dependency policy blocks missing/stale prerequisites.
- Hypothesis fixtures cover future leakage, wrong grain, unknown fields, unsupported causal certainty, and valid time-aware cases.
- EDA fixtures reject fabricated observed results and missing `NOT_EXECUTED` state.
- Feature fixtures cover lags, rolling windows, recency, effective-dated joins, aggregation grain, categorical features, leakage, and unavailable-at-cutoff fields.
- Evidence validator rejects unknown dataset/column/artifact references.
- Context budgets include only allowed stage-specific dependencies.
- Regeneration/versioning and stale propagation remain correct.
- No source query, EDA computation, chart computation, or feature materialization occurs.

## 12. Definition of done

- User can generate, review, and version Hypotheses, EDA Recommendations, and Feature Recommendations in order.
- Every item is evidence-backed and truthfully labeled as unexecuted.
- Temporal availability/cutoff/leakage rules are explicit where relevant.
- Existing `runStage` and stable modules were extended only through approved registries/policies.
- Write `.implementation/phase-08-completion.md` with contracts, dependency policies, leakage fixtures, examples, test results, and stable modules.

## 13. Coding-agent instruction

```text
Implement only Phase 08 after reading completion reports for Phases 01-07.

Use the existing generic runStage, Context Builder, AI executor, artifact, review, lineage, and stale systems. Add Hypotheses, EDA Recommendations, and Feature Recommendations only through stage-owned selectors, prompts, schemas, validators, UI components, and minimal registry entries.

Do not execute hypotheses, EDA, charts, joins, or feature engineering. Do not present recommendations as observed facts. Do not redesign stable modules. Use the Interface Extension Note rule before any generic contract change.

Run registry, dependency, semantic, evidence, leakage, privacy, lineage, and E2E tests. Write .implementation/phase-08-completion.md and stop.
```


---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 04 of 10
title: Live Data-Source Connectors, Discovery, and Native SQL Adapters
status: implementation-ready
depends_on: [phase-01, phase-02, phase-03]
---

# Phase 04 - Live Data-Source Connectors, Discovery, and Native SQL Adapters

## 1. Purpose

Implement the mandatory live-source path for Snowflake, Microsoft Fabric SQL, Databricks SQL, and PostgreSQL. Users must be able to register a read-only connection, test it, browse only authorized namespaces/relations, select multiple tables/views, and register immutable dataset versions.

This phase also implements deterministic vendor-specific profiling plan builders/executors behind the already-frozen connector contract so Phase 05 can orchestrate them without redesign.

## 2. Stable modules - do not redesign

- Phase 01 shared connector, profile, job, error, database, and security contracts.
- Phase 02 authentication, projects, roles, authorization, and RLS.
- Phase 03 storage, FILE source identity, datasets, dataset versions, and fingerprint conventions.

Do not change `datasets` merely because the source is live. File datasets and warehouse relations share the same logical dataset/version model.

## 3. Frozen after this phase

- `DataSourceConnector` common contract;
- connector registry and capability negotiation;
- credential-reference and server-only credential resolution pattern;
- connection test and discovery API contracts;
- source locator and fingerprint strategy per platform;
- read-only namespace/allowlist behavior;
- deterministic dialect query builders and native result adapters;
- supported scope: Snowflake, Fabric Warehouse/Lakehouse SQL analytics endpoint, Databricks SQL Warehouse, and PostgreSQL.

Phase 05 may call these adapters but must not redesign them.

## 4. Interface extension rule

The common connector interface was frozen in Phase 01. Platform differences belong in `ConnectorCapabilities`, dialect planners, and adapter-local metadata. If the interface cannot represent a mandatory operation, stop and write the Interface Extension Note with evidence from all four connectors before changing it.

## 5. Phase-owned files

```text
src/app/(workspace)/projects/[projectId]/data-sources/page.tsx
src/app/(workspace)/projects/[projectId]/data-sources/new/[kind]/page.tsx
src/app/(workspace)/projects/[projectId]/data-sources/[sourceId]/page.tsx
src/app/api/data-sources/route.ts
src/app/api/data-sources/[sourceId]/route.ts
src/app/api/data-sources/[sourceId]/test/route.ts
src/app/api/data-sources/[sourceId]/discover/route.ts
src/features/data-sources/
src/lib/application/services/connection-service.ts
src/lib/application/services/discovery-service.ts
src/lib/application/commands/create-data-source.ts
src/lib/application/commands/test-data-source.ts
src/lib/application/commands/discover-relations.ts
src/lib/security/credential-resolver.ts
src/lib/security/secret-reference.ts
src/lib/connectors/base.ts
src/lib/connectors/registry.ts
src/lib/connectors/capabilities.ts
src/lib/connectors/identifiers.ts
src/lib/connectors/dialects/
src/lib/connectors/snowflake/
src/lib/connectors/databricks/
src/lib/connectors/fabric-sql/
src/lib/connectors/postgres/
src/lib/db/repositories/data-source-repository.ts
src/lib/db/repositories/dataset-repository.ts
src/lib/db/repositories/source-operation-repository.ts
tests/contract/connectors/
tests/integration/connectors/
```

## 6. Connector requirements

Every connector must implement:

- `testConnection()`;
- `getCapabilities()`;
- authorized namespace listing;
- table/view and column discovery;
- normalized schema retrieval;
- stable dataset fingerprinting where source metadata allows, otherwise versioned observed schema/metadata hash;
- `estimateProfile()`;
- deterministic `executeProfilePlan()` with timeout and cancellation;
- disconnect/pool cleanup;
- safe `source_operations` audit information.

Never accept arbitrary SQL from the browser or AI. Identifiers must come from discovered allowlisted metadata and be quoted by the dialect adapter. Values must be parameterized.

## 7. Platform scope

### Snowflake

- Official Node-compatible driver.
- Read-only role, warehouse, database/schema allowlist.
- `INFORMATION_SCHEMA` discovery.
- Deterministic aggregate SQL, query tags, timeout, cancellation, and safe cost signals.

### Microsoft Fabric

- Warehouse or Lakehouse SQL analytics endpoint only.
- Microsoft Entra credential reference and TDS-compatible Node access.
- T-SQL/`INFORMATION_SCHEMA` discovery and deterministic aggregate batches.
- Do not add Spark execution or arbitrary OneLake traversal.

### Databricks

- Approved SQL Warehouse using `@databricks/sql`.
- OAuth/service-principal or token reference, never plaintext project data.
- Unity Catalog catalogs, schemas, tables, views, and columns.
- Databricks SQL aggregates, tags, timeout, and cancellation.

### PostgreSQL

- `pg` pool with TLS and read-only credentials.
- `information_schema` plus approved `pg_catalog` metadata.
- `statement_timeout`, read-only transaction behavior, safe estimates, and cancellation.

## 8. Multi-table discovery and registration

- User selects one or many discovered relations.
- Create one logical dataset for each table/view.
- Create immutable `dataset_versions` from source locator, schema snapshot, safe source metadata, fingerprint strategy, and observation time.
- Do not download table rows.
- Do not join selected relations.
- Discovery is metadata-first and paginated/bounded.
- A relation disappearing or changing creates warnings/new versions; it does not mutate history.

## 9. Native profiling adapter behavior

Implement reusable deterministic planners that can later produce:

- dataset counts/estimates;
- universal per-column null/distinct/key evidence;
- numeric min/max/mean and approved optional quantiles;
- temporal min/max and bounded time characteristics;
- bounded top-K for eligible categorical columns;
- metric-level exactness and cost/provenance.

Plan 10-20 compatible columns per batch according to SQL length, expression count, source estimate, and capability. Do not execute 100 independent queries merely because a table has 100 columns. Use a default small per-connection concurrency such as two active profile queries, configurable by policy.

## 10. APIs and security

- `POST /api/data-sources` - register connection metadata and secret reference.
- `POST /api/data-sources/[sourceId]/test` - test authorized connection.
- `POST/GET /api/data-sources/[sourceId]/discover` - browse allowed namespaces/relations and register selections.
- `GET/PATCH/DELETE /api/data-sources/[sourceId]` - view/update safe metadata or disable connection.

Only owners/editors can create, test, or change connections. Viewers may see safe registered metadata when allowed. Responses and logs must never contain tokens, passwords, private keys, connection strings, or unredacted driver errors.

## 11. Tests

- One contract suite runs against every connector adapter.
- Golden tests compare generated SQL/quoted identifiers for all four dialects.
- Injection attempts through identifiers or filters fail.
- Connection scopes cannot escape configured catalogs/schemas.
- Credential values never appear in database rows, logs, API responses, or snapshots.
- Multi-table selection creates independent datasets/versions without downloading or joining rows.
- Timeout, cancellation, driver failure, expired credentials, missing relation, and changed schema are normalized.
- Per-source concurrency limit is enforced.
- Existing FILE datasets remain unaffected.

## 12. Definition of done

- All four mandatory live sources can be created, tested, browsed read-only, and used to register selected tables/views.
- Deterministic native profile planners/executors exist behind the common contract and pass golden tests.
- Source rows stay in the source; only metadata and compact test/operation results enter the app.
- Phases 01-03 remain passing without stable-module redesign.
- Write `.implementation/phase-04-completion.md` with each connector's capabilities, authentication mode, discovery coverage, SQL golden tests, and known source-specific limitations.

## 13. Coding-agent instruction

```text
Implement only Phase 04 after reading completion reports for Phases 01-03.

All four connectors are mandatory: Snowflake, Fabric SQL endpoint, Databricks SQL, and PostgreSQL. Implement real read-only connection/discovery adapters and deterministic native profiling planners; do not leave placeholder connectors.

Do not redesign authentication, projects, storage, datasets, versions, jobs, or shared connector/profile contracts. Do not download warehouse tables, execute joins, accept arbitrary SQL, or let AI generate executed SQL.

Use the Interface Extension Note rule for any claimed contract gap. Run connector contract, golden SQL, security, integration, and concurrency tests. Write .implementation/phase-04-completion.md and stop.
```


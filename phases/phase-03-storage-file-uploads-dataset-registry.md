---
project: Data Science Use-Case Advisor
architecture: Revision 3 - DuckDB dual-path architecture
phase: 03 of 10
title: Storage, CSV/XLSX Uploads, and Dataset Registry
status: implementation-ready
depends_on: [phase-01, phase-02]
---

# Phase 03 - Storage, CSV/XLSX Uploads, and Dataset Registry

## 1. Purpose

Implement the uploaded-file intake path from authorized project upload through immutable dataset registration. Original CSV/XLSX objects must remain in Supabase Storage. PostgreSQL stores only object metadata, logical datasets, immutable versions, fingerprints, parse manifests, and status.

This phase performs file validation and worksheet discovery. It does not calculate full DatasetProfile statistics; that belongs to Phase 05.

## 2. Stable modules - do not redesign

- Phase 01 contracts, database conventions, error envelope, jobs, and dependency boundaries.
- Phase 02 authentication, projects, membership, authorization, and RLS.
- Project roles: owners/editors may upload; viewers may only inspect authorized metadata.

## 3. Frozen after this phase

- storage-object identity and immutable-object rules;
- upload initiation/completion API contracts;
- CSV/XLSX validation policy and supported formats;
- `datasets` and `dataset_versions` repository behavior;
- one logical dataset per CSV and per visible XLSX worksheet;
- file fingerprint strategy: object checksum + parser/discovery version + worksheet identity;
- file storage port and Supabase Storage adapter;
- dataset list/detail and upload UI contracts.

Later profiling code reads these records but must not redesign them.

## 4. Interface extension rule

Use the Phase 01 storage and connector ports as declared. A file-processing field may be added to an evolving manifest JSONB only when it does not change ownership or lookup semantics. Any public TypeScript interface change requires the Interface Extension Note before code.

## 5. Phase-owned files

```text
src/app/(workspace)/projects/[projectId]/datasets/page.tsx
src/app/(workspace)/projects/[projectId]/datasets/[datasetId]/page.tsx
src/app/(workspace)/projects/[projectId]/uploads/page.tsx
src/app/api/uploads/route.ts
src/app/api/uploads/[uploadId]/complete/route.ts
src/app/api/datasets/route.ts
src/app/api/datasets/[datasetId]/route.ts
src/features/uploads/
src/features/datasets/
src/lib/application/services/upload-service.ts
src/lib/application/services/dataset-service.ts
src/lib/application/commands/register-upload.ts
src/lib/application/queries/list-datasets.ts
src/lib/db/repositories/storage-object-repository.ts
src/lib/db/repositories/data-source-repository.ts
src/lib/db/repositories/dataset-repository.ts
src/lib/storage/supabase-storage.ts
src/lib/storage/upload-policy.ts
src/lib/connectors/files/file-connector.ts
src/lib/connectors/files/duckdb/database.ts
src/lib/connectors/files/duckdb/file-source.ts
src/lib/connectors/files/duckdb/worksheet-discovery.ts
src/lib/connectors/files/parse-manifest.ts
tests/fixtures/csv/
tests/fixtures/xlsx/
tests/integration/uploads/
tests/contract/files/
tests/e2e/upload-dataset.spec.ts
```

## 6. Supported inputs

- CSV.
- XLSX.
- Explicitly reject legacy XLS.
- Each CSV is one logical dataset.
- Each visible worksheet in XLSX is one logical dataset tied to the same `storage_object`.

Do not add Parquet, JSON, XLS, Google Sheets, or arbitrary archives in this phase.

## 7. Upload lifecycle

### Initiate

1. Authenticate and authorize project editor/owner.
2. Validate extension, declared content type, configured byte limit, and filename.
3. Create an upload intent and restricted destination path.
4. Return only the short-lived upload information required by the client.

### Complete

1. Re-authorize the actor.
2. Verify that the expected storage object exists.
3. Verify byte size and content type; calculate or validate SHA-256.
4. Run approved malware/content and archive-expansion controls.
5. Create `storage_objects` and a FILE `data_sources` record transactionally.
6. Discover logical datasets.
7. Create immutable `dataset_versions` with schema/source snapshot and fingerprint.
8. Mark the upload complete and emit audit events.

An incomplete, failed, or quarantined upload must not become selectable for analysis.

## 8. DuckDB usage in this phase

Use server-only `@duckdb/node-api` only for safe file discovery needed to register datasets:

- CSV header/schema preview under bounded settings;
- XLSX visible worksheet discovery and bounded schema preview;
- no full distribution profiling;
- no file row arrays in application memory;
- isolated connection, `memory_limit`, worker temp directory, and allowlisted extensions;
- job-scoped temporary materialization when direct remote read is not suitable;
- guaranteed cleanup on success, failure, timeout, and cancellation.

The original object remains in Supabase Storage. A temporary worker copy is processing state, not a second authoritative store.

## 9. Parse manifest and version identity

Persist safe details including:

- object checksum/version, bytes, MIME, validation result;
- detected CSV delimiter, quote/header/encoding settings and warnings;
- workbook and worksheet identity, visibility, selected range/header position, and warnings;
- discovery engine and parser version;
- observed schema and unresolved type conflicts;
- truncation, malformed-row, maximum-cell, decompression, and formula-handling warnings.

The fingerprint must change when file bytes, worksheet identity, or the versioned fingerprint strategy changes. Re-uploading a new file creates a new dataset version; it does not mutate the earlier version.

## 10. Security and RLS

- Storage paths are project-scoped and non-guessable.
- Upload and read URLs are short-lived.
- Only server code can finalize objects or create dataset versions.
- Validate actual content; do not trust browser MIME/extension alone.
- Prevent path traversal, formula injection in previews, zip bombs, excessive worksheet/cell counts, oversized fields, and unrestricted error samples.
- Users can access object/dataset metadata only through their project membership.
- Raw file data is never logged or sent to AI.

## 11. Tests

- Valid CSV, quoted CSV, alternate delimiter, malformed rows, Unicode text, wide file, and empty file.
- XLSX with one/multiple/hidden sheets, blank sheet, mixed types, formulas, merged headers, oversized cells, and corrupt archive.
- XLS is rejected with a clear validation error.
- Duplicate completion is idempotent.
- Failed upload cannot create selectable datasets.
- One CSV creates one dataset; visible worksheets create stable independent datasets.
- New bytes create a new version; old version remains unchanged.
- Cross-project object and dataset access fails in API and RLS.
- Temporary files are cleaned after success, failure, cancellation, and timeout.

## 12. Definition of done

- Authorized users can upload CSV/XLSX and see correct logical datasets and immutable versions.
- Original bytes exist only in object storage; Postgres contains metadata and versions only.
- Dataset detail displays schema preview, file/worksheet identity, fingerprint, warnings, and profile-not-started status.
- File discovery is bounded and server-only.
- Phases 01-02 tests remain passing without changes to stable contracts.
- Write `.implementation/phase-03-completion.md` with storage policy, supported fixtures, dataset/version examples, test evidence, and frozen modules.

## 13. Coding-agent instruction

```text
Implement only Phase 03 after reading completion reports for Phases 01 and 02.

Do not redesign authentication, projects, authorization, database conventions, jobs, errors, or shared ports. Implement storage-backed CSV/XLSX intake, immutable dataset registration, and bounded discovery only. Do not implement full profiling or any AI stage.

If a frozen interface requires change, stop and write an Interface Extension Note before coding. Run file-security, repository, RLS, API, and E2E tests. Write .implementation/phase-03-completion.md and stop.
```


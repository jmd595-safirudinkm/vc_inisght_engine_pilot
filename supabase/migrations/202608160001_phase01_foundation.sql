begin;

create extension if not exists pgcrypto;

create type public.project_status as enum ('ACTIVE', 'ARCHIVED');
create type public.project_role as enum ('OWNER', 'EDITOR', 'VIEWER');
create type public.membership_status as enum ('INVITED', 'ACTIVE', 'REMOVED');
create type public.context_source as enum ('USER_INPUT', 'IMPORTED', 'GENERATED_DRAFT');
create type public.object_purpose as enum ('DATA_UPLOAD', 'REPORT_EXPORT', 'OTHER');
create type public.scan_status as enum ('PENDING', 'CLEAN', 'REJECTED', 'FAILED');
create type public.data_source_kind as enum ('FILE', 'SNOWFLAKE', 'FABRIC_SQL', 'DATABRICKS_SQL', 'POSTGRES');
create type public.access_mode as enum ('READ_ONLY');
create type public.data_source_status as enum ('DRAFT', 'ACTIVE', 'ERROR', 'DISABLED');
create type public.dataset_kind as enum ('TABLE', 'VIEW', 'CSV_FILE', 'WORKSHEET');
create type public.profile_status as enum ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');
create type public.data_classification as enum ('PUBLIC', 'INTERNAL', 'CONFIDENTIAL', 'PII', 'SECRET');
create type public.ai_usage_policy as enum ('ALLOW_AGGREGATE', 'ALLOW_MASKED_SAMPLE', 'DENY');
create type public.analysis_run_status as enum ('DRAFT', 'PROFILING', 'READY', 'IN_PROGRESS', 'COMPLETED', 'FAILED', 'CANCELLED');
create type public.dataset_role as enum ('PRIMARY', 'SUPPORTING', 'EXCLUDED_AFTER_REVIEW');
create type public.analysis_family as enum ('CLASSIFICATION', 'REGRESSION', 'FORECASTING', 'SEGMENTATION', 'ANOMALY', 'OTHER');
create type public.opportunity_status as enum ('DISCOVERED', 'SELECTED', 'REJECTED', 'ARCHIVED');
create type public.confidence_label as enum ('LOW', 'MEDIUM', 'HIGH');
create type public.stage_code as enum ('OPPORTUNITY_DISCOVERY', 'TARGET_GRAIN', 'JOIN', 'HYPOTHESES', 'EDA', 'FEATURES', 'MODELS', 'IMPROVEMENTS');
create type public.artifact_status as enum ('CURRENT', 'STALE', 'SUPERSEDED', 'INVALID');
create type public.dependency_type as enum ('REQUIRED', 'OPTIONAL_CONTEXT', 'SUPERSEDES');
create type public.review_decision as enum ('APPROVED', 'CHANGES_REQUESTED', 'REJECTED');
create type public.agent_call_status as enum ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');
create type public.job_type as enum ('DISCOVER_DATASETS', 'PROFILE_DATASET', 'DISCOVER_OPPORTUNITIES', 'RUN_STAGE', 'EXPORT_REPORT', 'MAINTENANCE');
create type public.job_status as enum ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED');
create type public.attempt_status as enum ('RUNNING', 'SUCCEEDED', 'FAILED', 'CANCELLED', 'ABANDONED');
create type public.source_operation_type as enum ('TEST', 'DISCOVER', 'SCHEMA', 'FINGERPRINT', 'PROFILE', 'MASKED_SAMPLE');
create type public.operation_status as enum ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');
create type public.actor_type as enum ('USER', 'SERVICE', 'SYSTEM');
create type public.audit_outcome as enum ('SUCCESS', 'FAILURE');
create type public.report_type as enum ('RUN_SUMMARY', 'OPPORTUNITY_DETAIL', 'FULL_RECOMMENDATION');
create type public.report_status as enum ('PENDING', 'COMPLETED', 'FAILED');
create type public.profile_engine as enum ('DUCKDB', 'SNOWFLAKE_SQL', 'FABRIC_TSQL', 'DATABRICKS_SQL', 'POSTGRES_SQL');
create type public.scan_mode as enum ('EXACT_FULL_SCAN', 'BOUNDED_SAMPLE', 'SCHEMA_ONLY');
create type public.metric_exactness as enum ('EXACT', 'APPROXIMATE', 'INFERRED', 'SUPPRESSED', 'UNAVAILABLE');

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 200),
  description text,
  status public.project_status not null default 'ACTIVE',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz,
  constraint projects_archive_state_check check (
    (status = 'ARCHIVED' and archived_at is not null) or
    (status = 'ACTIVE' and archived_at is null)
  )
);

create table public.project_members (
  project_id uuid not null references public.projects(id) on delete cascade,
  user_id uuid not null references auth.users(id),
  role public.project_role not null,
  status public.membership_status not null default 'INVITED',
  invited_by uuid references auth.users(id),
  joined_at timestamptz,
  last_accessed_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (project_id, user_id),
  constraint project_members_joined_state_check check (
    status <> 'ACTIVE' or joined_at is not null
  )
);

create table public.business_context_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  version integer not null check (version > 0),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  summary text not null check (length(btrim(summary)) > 0),
  source public.context_source not null,
  content_hash text not null check (length(content_hash) >= 16),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (project_id, version),
  unique (project_id, content_hash)
);

create table public.storage_objects (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  bucket text not null check (length(btrim(bucket)) > 0),
  object_path text not null check (length(btrim(object_path)) > 0 and object_path !~ '(^|/)\.\.(/|$)'),
  object_version text not null check (length(btrim(object_version)) > 0),
  object_purpose public.object_purpose not null,
  original_filename text not null check (length(btrim(original_filename)) > 0),
  mime_type text not null check (length(btrim(mime_type)) > 0),
  size_bytes bigint not null check (size_bytes >= 0),
  checksum_sha256 text not null check (checksum_sha256 ~ '^[a-fA-F0-9]{64}$'),
  scan_status public.scan_status not null default 'PENDING',
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  uploaded_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  retention_until timestamptz,
  deleted_at timestamptz,
  unique (bucket, object_path, object_version)
);

create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  kind public.data_source_kind not null,
  display_name text not null check (length(btrim(display_name)) between 1 and 200),
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  credential_reference text check (credential_reference is null or length(btrim(credential_reference)) > 0),
  access_mode public.access_mode not null default 'READ_ONLY',
  status public.data_source_status not null default 'DRAFT',
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_tested_at timestamptz,
  last_test_status public.operation_status,
  constraint data_sources_file_credential_check check (
    (kind = 'FILE' and credential_reference is null) or kind <> 'FILE'
  )
);

create table public.datasets (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid not null references public.data_sources(id) on delete cascade,
  storage_object_id uuid references public.storage_objects(id),
  qualified_name text not null check (length(btrim(qualified_name)) > 0),
  display_name text not null check (length(btrim(display_name)) > 0),
  dataset_kind public.dataset_kind not null,
  source_locator jsonb not null check (jsonb_typeof(source_locator) = 'object'),
  is_active boolean not null default true,
  discovered_at timestamptz not null,
  last_seen_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (data_source_id, qualified_name),
  constraint datasets_storage_backing_check check (
    (dataset_kind in ('CSV_FILE', 'WORKSHEET') and storage_object_id is not null) or
    (dataset_kind in ('TABLE', 'VIEW') and storage_object_id is null)
  ),
  constraint datasets_seen_order_check check (last_seen_at >= discovered_at)
);

create table public.dataset_versions (
  id uuid primary key default gen_random_uuid(),
  dataset_id uuid not null references public.datasets(id) on delete cascade,
  fingerprint text not null check (length(fingerprint) >= 16),
  fingerprint_strategy text not null check (length(btrim(fingerprint_strategy)) > 0),
  schema_snapshot jsonb not null check (jsonb_typeof(schema_snapshot) = 'object'),
  source_snapshot jsonb not null check (jsonb_typeof(source_snapshot) = 'object'),
  observed_at timestamptz not null,
  row_count_estimate bigint check (row_count_estimate is null or row_count_estimate >= 0),
  byte_size_estimate bigint check (byte_size_estimate is null or byte_size_estimate >= 0),
  watermark jsonb check (watermark is null or jsonb_typeof(watermark) = 'object'),
  created_at timestamptz not null default now(),
  unique (dataset_id, fingerprint),
  constraint dataset_versions_observation_time_check check (observed_at <= created_at + interval '5 minutes')
);

create table public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  business_context_version_id uuid not null references public.business_context_versions(id),
  name text not null check (length(btrim(name)) between 1 and 200),
  status public.analysis_run_status not null default 'DRAFT',
  workflow_version text not null check (length(btrim(workflow_version)) > 0),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  input_signature text not null check (length(input_signature) >= 16),
  started_by uuid not null references auth.users(id),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, input_signature),
  constraint analysis_runs_terminal_time_check check (
    (status in ('COMPLETED', 'FAILED', 'CANCELLED') and completed_at is not null) or
    (status not in ('COMPLETED', 'FAILED', 'CANCELLED') and completed_at is null)
  )
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  analysis_run_id uuid references public.analysis_runs(id) on delete cascade,
  job_type public.job_type not null,
  status public.job_status not null default 'PENDING',
  idempotency_key text not null check (length(idempotency_key) between 8 and 200),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  priority smallint not null default 0 check (priority between -100 and 100),
  requested_by uuid not null references auth.users(id),
  correlation_id uuid not null,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  max_attempts integer not null default 3 check (max_attempts between 1 and 20),
  available_at timestamptz not null default now(),
  locked_by text,
  locked_until timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancel_requested_at timestamptz,
  checkpoint jsonb not null default '{}'::jsonb check (jsonb_typeof(checkpoint) = 'object'),
  result jsonb check (result is null or jsonb_typeof(result) = 'object'),
  last_error jsonb check (last_error is null or jsonb_typeof(last_error) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, job_type, idempotency_key),
  constraint jobs_payload_type_check check (payload ->> 'type' = job_type::text),
  constraint jobs_payload_project_check check ((payload ->> 'projectId')::uuid = project_id),
  constraint jobs_attempt_limit_check check (attempt_count <= max_attempts),
  constraint jobs_lease_pair_check check ((locked_by is null) = (locked_until is null)),
  constraint jobs_running_lease_check check (status <> 'RUNNING' or locked_by is not null),
  constraint jobs_terminal_time_check check (
    (status in ('SUCCEEDED', 'FAILED', 'CANCELLED') and completed_at is not null) or
    (status not in ('SUCCEEDED', 'FAILED', 'CANCELLED') and completed_at is null)
  ),
  constraint jobs_success_result_check check (status <> 'SUCCEEDED' or result is not null)
);

create table public.job_attempts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.jobs(id) on delete cascade,
  attempt_number integer not null check (attempt_number > 0),
  status public.attempt_status not null,
  worker_id text not null check (length(btrim(worker_id)) between 1 and 200),
  started_at timestamptz not null default now(),
  heartbeat_at timestamptz,
  completed_at timestamptz,
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  error_code text,
  error_detail jsonb check (error_detail is null or jsonb_typeof(error_detail) = 'object'),
  metrics jsonb not null default '{}'::jsonb check (jsonb_typeof(metrics) = 'object'),
  unique (job_id, attempt_number),
  constraint job_attempts_terminal_time_check check (
    (status in ('SUCCEEDED', 'FAILED', 'CANCELLED', 'ABANDONED') and completed_at is not null) or
    (status = 'RUNNING' and completed_at is null)
  )
);

create table public.dataset_profiles (
  id uuid primary key default gen_random_uuid(),
  dataset_version_id uuid not null references public.dataset_versions(id) on delete cascade,
  profile_version text not null check (length(btrim(profile_version)) > 0),
  strategy jsonb not null check (jsonb_typeof(strategy) = 'object'),
  status public.profile_status not null default 'PENDING',
  summary jsonb check (summary is null or jsonb_typeof(summary) = 'object'),
  quality_score numeric(5,4) check (quality_score is null or quality_score between 0 and 1),
  profiled_by_job_id uuid references public.jobs(id),
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  query_cost jsonb not null default '{}'::jsonb check (jsonb_typeof(query_cost) = 'object'),
  error jsonb check (error is null or jsonb_typeof(error) = 'object'),
  created_at timestamptz not null default now(),
  unique (dataset_version_id, profile_version, strategy),
  constraint dataset_profiles_terminal_content_check check (
    (status = 'COMPLETED' and summary is not null and completed_at is not null and error is null) or
    (status = 'FAILED' and error is not null and completed_at is not null) or
    (status = 'CANCELLED' and completed_at is not null) or
    (status in ('PENDING', 'RUNNING') and completed_at is null)
  )
);

create table public.column_profiles (
  id uuid primary key default gen_random_uuid(),
  dataset_profile_id uuid not null references public.dataset_profiles(id) on delete cascade,
  ordinal_position integer not null check (ordinal_position > 0),
  column_name text not null check (length(btrim(column_name)) > 0),
  data_type text not null check (length(btrim(data_type)) > 0),
  is_nullable boolean not null,
  statistics jsonb not null check (jsonb_typeof(statistics) = 'object'),
  semantic_type text,
  classification public.data_classification not null,
  ai_usage_policy public.ai_usage_policy not null,
  likely_key boolean not null default false,
  high_cardinality boolean not null default false,
  created_at timestamptz not null default now(),
  unique (dataset_profile_id, ordinal_position),
  unique (dataset_profile_id, column_name),
  constraint column_profiles_secret_policy_check check (
    classification <> 'SECRET' or ai_usage_policy = 'DENY'
  )
);

create table public.analysis_run_datasets (
  analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
  dataset_version_id uuid not null references public.dataset_versions(id),
  dataset_profile_id uuid not null references public.dataset_profiles(id),
  role public.dataset_role not null,
  included_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  primary key (analysis_run_id, dataset_version_id)
);

create table public.opportunity_types (
  code text primary key check (code ~ '^[A-Z][A-Z0-9_]{1,63}$'),
  display_name text not null check (length(btrim(display_name)) > 0),
  description text not null check (length(btrim(description)) > 0),
  analysis_family public.analysis_family not null,
  stage_extension_key text,
  config jsonb not null default '{}'::jsonb check (jsonb_typeof(config) = 'object'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
  opportunity_type_code text not null references public.opportunity_types(code),
  display_name text not null check (length(btrim(display_name)) > 0),
  problem_statement text not null check (length(btrim(problem_statement)) > 0),
  rank integer not null check (rank > 0),
  score numeric(5,4) not null check (score between 0 and 1),
  confidence_label public.confidence_label not null,
  status public.opportunity_status not null default 'DISCOVERED',
  evidence_refs jsonb not null check (jsonb_typeof(evidence_refs) = 'array'),
  assumptions jsonb not null check (jsonb_typeof(assumptions) = 'array'),
  discovery_agent_call_id uuid not null,
  selected_by uuid references auth.users(id),
  selected_at timestamptz,
  created_at timestamptz not null default now(),
  unique (analysis_run_id, rank),
  constraint opportunities_selection_state_check check (
    (status = 'SELECTED' and selected_by is not null and selected_at is not null) or
    (status <> 'SELECTED')
  )
);

create table public.agent_calls (
  id uuid primary key default gen_random_uuid(),
  analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete cascade,
  stage public.stage_code not null,
  status public.agent_call_status not null default 'PENDING',
  provider text not null check (length(btrim(provider)) > 0),
  model text not null check (length(btrim(model)) > 0),
  deployment text not null check (length(btrim(deployment)) > 0),
  model_parameters jsonb not null check (jsonb_typeof(model_parameters) = 'object'),
  prompt_version text not null check (length(btrim(prompt_version)) > 0),
  prompt_hash text not null check (length(prompt_hash) >= 16),
  context_policy_version text not null check (length(btrim(context_policy_version)) > 0),
  schema_version text not null check (length(btrim(schema_version)) > 0),
  context_payload jsonb not null check (jsonb_typeof(context_payload) = 'object'),
  context_hash text not null check (length(context_hash) >= 16),
  redaction_summary jsonb not null check (jsonb_typeof(redaction_summary) = 'object'),
  request_metadata jsonb not null check (jsonb_typeof(request_metadata) = 'object'),
  response_payload jsonb,
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  estimated_cost numeric(14,6) check (estimated_cost is null or estimated_cost >= 0),
  latency_ms integer check (latency_ms is null or latency_ms >= 0),
  attempt_number integer not null check (attempt_number > 0),
  error_code text,
  error_detail jsonb check (error_detail is null or jsonb_typeof(error_detail) = 'object'),
  output_artifact_id uuid,
  correlation_id uuid not null,
  started_at timestamptz,
  completed_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  unique (analysis_run_id, stage, attempt_number, context_hash),
  constraint agent_calls_terminal_check check (
    (status = 'COMPLETED' and completed_at is not null and error_code is null) or
    (status = 'FAILED' and completed_at is not null and error_code is not null) or
    (status = 'CANCELLED' and completed_at is not null) or
    (status in ('PENDING', 'RUNNING') and completed_at is null)
  )
);

create table public.stage_artifacts (
  id uuid primary key default gen_random_uuid(),
  analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
  opportunity_id uuid not null references public.opportunities(id) on delete cascade,
  stage public.stage_code not null check (stage <> 'OPPORTUNITY_DISCOVERY'),
  version integer not null check (version > 0),
  status public.artifact_status not null default 'CURRENT',
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  summary text not null check (length(btrim(summary)) > 0),
  evidence_refs jsonb not null check (jsonb_typeof(evidence_refs) = 'array'),
  assumptions jsonb not null check (jsonb_typeof(assumptions) = 'array'),
  confidence numeric(5,4) not null check (confidence between 0 and 1),
  prompt_version text not null check (length(btrim(prompt_version)) > 0),
  context_policy_version text not null check (length(btrim(context_policy_version)) > 0),
  schema_version text not null check (length(btrim(schema_version)) > 0),
  input_signature text not null check (length(input_signature) >= 16),
  created_by_agent_call_id uuid not null references public.agent_calls(id),
  supersedes_artifact_id uuid references public.stage_artifacts(id),
  stale_reason text,
  created_at timestamptz not null default now(),
  unique (opportunity_id, stage, version),
  unique (opportunity_id, stage, input_signature),
  constraint stage_artifacts_no_self_supersedes check (supersedes_artifact_id is null or supersedes_artifact_id <> id),
  constraint stage_artifacts_stale_reason_check check (status <> 'STALE' or stale_reason is not null)
);

alter table public.agent_calls
  add constraint agent_calls_output_artifact_fk
  foreign key (output_artifact_id) references public.stage_artifacts(id);

alter table public.opportunities
  add constraint opportunities_discovery_agent_call_fk
  foreign key (discovery_agent_call_id) references public.agent_calls(id);

create table public.artifact_dependencies (
  artifact_id uuid not null references public.stage_artifacts(id) on delete cascade,
  depends_on_artifact_id uuid not null references public.stage_artifacts(id),
  dependency_type public.dependency_type not null,
  created_at timestamptz not null default now(),
  primary key (artifact_id, depends_on_artifact_id),
  constraint artifact_dependencies_no_self_check check (artifact_id <> depends_on_artifact_id)
);

create table public.artifact_reviews (
  id uuid primary key default gen_random_uuid(),
  artifact_id uuid not null references public.stage_artifacts(id) on delete cascade,
  reviewer_id uuid not null references auth.users(id),
  decision public.review_decision not null,
  comment text,
  created_at timestamptz not null default now()
);

create table public.source_operations (
  id uuid primary key default gen_random_uuid(),
  data_source_id uuid not null references public.data_sources(id) on delete cascade,
  job_id uuid references public.jobs(id) on delete set null,
  dataset_id uuid references public.datasets(id) on delete set null,
  operation_type public.source_operation_type not null,
  status public.operation_status not null default 'PENDING',
  plan_hash text not null check (length(plan_hash) >= 16),
  objects jsonb not null check (jsonb_typeof(objects) = 'array'),
  rows_scanned bigint check (rows_scanned is null or rows_scanned >= 0),
  bytes_scanned bigint check (bytes_scanned is null or bytes_scanned >= 0),
  duration_ms bigint check (duration_ms is null or duration_ms >= 0),
  cost_metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(cost_metadata) = 'object'),
  error_code text,
  error_detail jsonb check (error_detail is null or jsonb_typeof(error_detail) = 'object'),
  correlation_id uuid not null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint source_operations_terminal_check check (
    (status in ('COMPLETED', 'FAILED', 'CANCELLED') and completed_at is not null) or
    (status in ('PENDING', 'RUNNING') and completed_at is null)
  )
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id) on delete cascade,
  actor_type public.actor_type not null,
  actor_id text not null check (length(btrim(actor_id)) > 0),
  action text not null check (action ~ '^[A-Z][A-Z0-9_.]{1,127}$'),
  resource_type text not null check (length(btrim(resource_type)) > 0),
  resource_id text not null check (length(btrim(resource_id)) > 0),
  outcome public.audit_outcome not null,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  correlation_id uuid not null,
  occurred_at timestamptz not null default now()
);

create table public.report_exports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  analysis_run_id uuid not null references public.analysis_runs(id) on delete cascade,
  opportunity_id uuid references public.opportunities(id) on delete set null,
  storage_object_id uuid not null references public.storage_objects(id),
  report_type public.report_type not null,
  version integer not null check (version > 0),
  artifact_manifest jsonb not null check (jsonb_typeof(artifact_manifest) = 'array'),
  generator_version text not null check (length(btrim(generator_version)) > 0),
  status public.report_status not null default 'PENDING',
  generated_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (analysis_run_id, opportunity_id, report_type, version),
  constraint report_exports_terminal_check check (
    (status in ('COMPLETED', 'FAILED') and completed_at is not null) or
    (status = 'PENDING' and completed_at is null)
  )
);

create index project_members_user_status_idx on public.project_members(user_id, status);
create index business_context_versions_project_created_idx on public.business_context_versions(project_id, created_at desc);
create index storage_objects_project_created_idx on public.storage_objects(project_id, created_at desc);
create index data_sources_project_status_idx on public.data_sources(project_id, status);
create index datasets_source_active_idx on public.datasets(data_source_id, is_active);
create index dataset_versions_dataset_observed_idx on public.dataset_versions(dataset_id, observed_at desc);
create index dataset_profiles_version_status_idx on public.dataset_profiles(dataset_version_id, status, completed_at desc);
create index column_profiles_profile_name_idx on public.column_profiles(dataset_profile_id, column_name);
create index analysis_runs_project_created_idx on public.analysis_runs(project_id, created_at desc);
create index analysis_run_datasets_profile_idx on public.analysis_run_datasets(dataset_profile_id);
create index opportunities_run_status_rank_idx on public.opportunities(analysis_run_id, status, rank);
create index stage_artifacts_opportunity_stage_version_idx on public.stage_artifacts(opportunity_id, stage, version desc);
create unique index stage_artifacts_one_current_idx on public.stage_artifacts(opportunity_id, stage) where status = 'CURRENT';
create index artifact_dependencies_upstream_idx on public.artifact_dependencies(depends_on_artifact_id);
create index artifact_reviews_artifact_created_idx on public.artifact_reviews(artifact_id, created_at desc);
create index agent_calls_run_created_idx on public.agent_calls(analysis_run_id, created_at desc);
create index agent_calls_correlation_idx on public.agent_calls(correlation_id);
create index jobs_claim_idx on public.jobs(status, available_at, priority desc, created_at) where status = 'PENDING';
create index jobs_project_created_idx on public.jobs(project_id, created_at desc);
create index jobs_running_lease_idx on public.jobs(locked_until) where status = 'RUNNING';
create index job_attempts_job_started_idx on public.job_attempts(job_id, started_at desc);
create index source_operations_source_created_idx on public.source_operations(data_source_id, created_at desc);
create index audit_events_project_occurred_idx on public.audit_events(project_id, occurred_at desc);
create index report_exports_run_created_idx on public.report_exports(analysis_run_id, created_at desc);

create function public.reject_row_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception using errcode = '55000', message = format('%I rows are immutable', tg_table_name);
end;
$$;

create trigger business_context_versions_immutable
before update or delete on public.business_context_versions
for each row execute function public.reject_row_mutation();

create trigger dataset_versions_immutable
before update or delete on public.dataset_versions
for each row execute function public.reject_row_mutation();

create trigger artifact_reviews_append_only
before update or delete on public.artifact_reviews
for each row execute function public.reject_row_mutation();

create trigger audit_events_append_only
before update or delete on public.audit_events
for each row execute function public.reject_row_mutation();

create function public.protect_stage_artifact_content()
returns trigger
language plpgsql
as $$
begin
  if new.id <> old.id
    or new.analysis_run_id <> old.analysis_run_id
    or new.opportunity_id <> old.opportunity_id
    or new.stage <> old.stage
    or new.version <> old.version
    or new.payload is distinct from old.payload
    or new.summary <> old.summary
    or new.evidence_refs is distinct from old.evidence_refs
    or new.assumptions is distinct from old.assumptions
    or new.confidence <> old.confidence
    or new.prompt_version <> old.prompt_version
    or new.context_policy_version <> old.context_policy_version
    or new.schema_version <> old.schema_version
    or new.input_signature <> old.input_signature
    or new.created_by_agent_call_id <> old.created_by_agent_call_id
    or new.supersedes_artifact_id is distinct from old.supersedes_artifact_id
    or new.created_at <> old.created_at
  then
    raise exception using errcode = '55000', message = 'stage artifact content and identity are immutable';
  end if;
  return new;
end;
$$;

create trigger stage_artifacts_content_immutable
before update on public.stage_artifacts
for each row execute function public.protect_stage_artifact_content();

create function public.protect_terminal_profile()
returns trigger
language plpgsql
as $$
begin
  if old.status in ('COMPLETED', 'FAILED', 'CANCELLED') then
    raise exception using errcode = '55000', message = 'terminal dataset profiles are immutable';
  end if;
  return new;
end;
$$;

create trigger dataset_profiles_terminal_immutable
before update or delete on public.dataset_profiles
for each row execute function public.protect_terminal_profile();

create function public.validate_analysis_run_dataset_profile()
returns trigger
language plpgsql
as $$
declare
  profile_version_id uuid;
  profile_state public.profile_status;
begin
  select dataset_version_id, status
    into profile_version_id, profile_state
  from public.dataset_profiles
  where id = new.dataset_profile_id;

  if profile_version_id is distinct from new.dataset_version_id then
    raise exception using errcode = '23514', message = 'profile does not belong to the selected dataset version';
  end if;
  if profile_state <> 'COMPLETED' then
    raise exception using errcode = '23514', message = 'only completed profiles may be frozen into an analysis run';
  end if;
  return new;
end;
$$;

create trigger analysis_run_datasets_profile_match
before insert or update on public.analysis_run_datasets
for each row execute function public.validate_analysis_run_dataset_profile();

create function public.validate_artifact_dependency()
returns trigger
language plpgsql
as $$
declare
  downstream_run uuid;
  downstream_opportunity uuid;
  upstream_run uuid;
  upstream_opportunity uuid;
begin
  select analysis_run_id, opportunity_id into downstream_run, downstream_opportunity
  from public.stage_artifacts where id = new.artifact_id;
  select analysis_run_id, opportunity_id into upstream_run, upstream_opportunity
  from public.stage_artifacts where id = new.depends_on_artifact_id;

  if downstream_run is distinct from upstream_run or downstream_opportunity is distinct from upstream_opportunity then
    raise exception using errcode = '23514', message = 'artifact dependencies must remain in one run and opportunity';
  end if;

  if exists (
    with recursive ancestors(id) as (
      select new.depends_on_artifact_id
      union
      select dependencies.depends_on_artifact_id
      from public.artifact_dependencies dependencies
      join ancestors on dependencies.artifact_id = ancestors.id
    )
    select 1 from ancestors where id = new.artifact_id
  ) then
    raise exception using errcode = '23514', message = 'artifact dependency would create a cycle';
  end if;

  return new;
end;
$$;

create trigger artifact_dependencies_validate
before insert or update on public.artifact_dependencies
for each row execute function public.validate_artifact_dependency();

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.business_context_versions enable row level security;
alter table public.storage_objects enable row level security;
alter table public.data_sources enable row level security;
alter table public.datasets enable row level security;
alter table public.dataset_versions enable row level security;
alter table public.dataset_profiles enable row level security;
alter table public.column_profiles enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.analysis_run_datasets enable row level security;
alter table public.opportunities enable row level security;
alter table public.agent_calls enable row level security;
alter table public.stage_artifacts enable row level security;
alter table public.artifact_dependencies enable row level security;
alter table public.artifact_reviews enable row level security;
alter table public.jobs enable row level security;
alter table public.job_attempts enable row level security;
alter table public.source_operations enable row level security;
alter table public.audit_events enable row level security;
alter table public.report_exports enable row level security;

comment on table public.opportunity_types is 'Global reference data; project-scoped RLS does not apply.';
comment on column public.data_sources.credential_reference is 'Opaque secret-manager reference only; plaintext credentials are prohibited.';
comment on column public.jobs.checkpoint is 'Operational progress only; never completed domain output.';
comment on column public.jobs.result is 'Safe references committed only after successful domain work.';

commit;

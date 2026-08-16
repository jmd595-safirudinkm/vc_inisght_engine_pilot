begin;

create schema if not exists app_private;
revoke all on schema app_private from public;

create function app_private.enqueue_job(
  p_project_id uuid,
  p_analysis_run_id uuid,
  p_job_type public.job_type,
  p_idempotency_key text,
  p_payload jsonb,
  p_priority smallint,
  p_requested_by uuid,
  p_correlation_id uuid,
  p_max_attempts integer,
  p_available_at timestamptz default now()
)
returns public.jobs
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  selected_job public.jobs;
begin
  insert into public.jobs (
    project_id, analysis_run_id, job_type, idempotency_key, payload, priority,
    requested_by, correlation_id, max_attempts, available_at
  ) values (
    p_project_id, p_analysis_run_id, p_job_type, p_idempotency_key, p_payload, p_priority,
    p_requested_by, p_correlation_id, p_max_attempts, coalesce(p_available_at, now())
  )
  on conflict (project_id, job_type, idempotency_key) do nothing
  returning * into selected_job;

  if selected_job.id is null then
    select * into strict selected_job
    from public.jobs
    where project_id = p_project_id
      and job_type = p_job_type
      and idempotency_key = p_idempotency_key;
  end if;

  return selected_job;
end;
$$;

create function app_private.recover_stale_job_leases()
returns integer
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  recovered_count integer;
begin
  update public.job_attempts attempts
  set status = 'ABANDONED',
      completed_at = now(),
      duration_ms = greatest(0, floor(extract(epoch from (now() - attempts.started_at)) * 1000)::bigint),
      error_code = 'LEASE_EXPIRED',
      error_detail = jsonb_build_object('reason', 'worker lease expired')
  from public.jobs jobs
  where attempts.job_id = jobs.id
    and attempts.attempt_number = jobs.attempt_count
    and attempts.status = 'RUNNING'
    and jobs.status = 'RUNNING'
    and jobs.locked_until < now();

  update public.jobs
  set status = case
        when cancel_requested_at is not null then 'CANCELLED'::public.job_status
        when attempt_count >= max_attempts then 'FAILED'::public.job_status
        else 'PENDING'::public.job_status
      end,
      available_at = case when attempt_count < max_attempts then now() else available_at end,
      completed_at = case
        when cancel_requested_at is not null or attempt_count >= max_attempts then now()
        else null
      end,
      locked_by = null,
      locked_until = null,
      last_error = jsonb_build_object('code', 'LEASE_EXPIRED', 'retryable', attempt_count < max_attempts),
      updated_at = now()
  where status = 'RUNNING'
    and locked_until < now();

  get diagnostics recovered_count = row_count;
  return recovered_count;
end;
$$;

create function app_private.claim_job(p_worker_id text, p_lease_seconds integer)
returns setof public.jobs
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if length(btrim(p_worker_id)) = 0 then
    raise exception using errcode = '22023', message = 'worker id cannot be empty';
  end if;
  if p_lease_seconds not between 15 and 3600 then
    raise exception using errcode = '22023', message = 'lease seconds must be between 15 and 3600';
  end if;

  perform app_private.recover_stale_job_leases();

  return query
  with candidate as (
    select jobs.id
    from public.jobs
    where jobs.status = 'PENDING'
      and jobs.available_at <= now()
      and jobs.cancel_requested_at is null
      and jobs.attempt_count < jobs.max_attempts
    order by jobs.priority desc, jobs.available_at, jobs.created_at, jobs.id
    for update skip locked
    limit 1
  ), claimed as (
    update public.jobs jobs
    set status = 'RUNNING',
        attempt_count = jobs.attempt_count + 1,
        locked_by = p_worker_id,
        locked_until = now() + make_interval(secs => p_lease_seconds),
        started_at = coalesce(jobs.started_at, now()),
        updated_at = now()
    from candidate
    where jobs.id = candidate.id
    returning jobs.*
  ), inserted_attempt as (
    insert into public.job_attempts (
      job_id, attempt_number, status, worker_id, started_at, heartbeat_at, metrics
    )
    select id, attempt_count, 'RUNNING', p_worker_id, now(), now(), '{}'::jsonb
    from claimed
    returning job_id
  )
  select claimed.*
  from claimed
  join inserted_attempt on inserted_attempt.job_id = claimed.id;
end;
$$;

create function app_private.heartbeat_job(
  p_job_id uuid,
  p_worker_id text,
  p_lease_seconds integer
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  cancellation_time timestamptz;
  current_attempt integer;
begin
  update public.jobs
  set locked_until = now() + make_interval(secs => p_lease_seconds),
      updated_at = now()
  where id = p_job_id
    and status = 'RUNNING'
    and locked_by = p_worker_id
    and locked_until >= now()
  returning cancel_requested_at, attempt_count into cancellation_time, current_attempt;

  if not found then
    return 'LEASE_LOST';
  end if;

  update public.job_attempts
  set heartbeat_at = now()
  where job_id = p_job_id
    and attempt_number = current_attempt
    and status = 'RUNNING';

  if cancellation_time is not null then
    return 'CANCEL_REQUESTED';
  end if;
  return 'ACTIVE';
end;
$$;

create function app_private.save_job_checkpoint(
  p_job_id uuid,
  p_worker_id text,
  p_checkpoint jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.jobs
  set checkpoint = p_checkpoint,
      updated_at = now()
  where id = p_job_id
    and status = 'RUNNING'
    and locked_by = p_worker_id
    and locked_until >= now();
  return found;
end;
$$;

create function app_private.complete_job(
  p_job_id uuid,
  p_worker_id text,
  p_attempt_number integer,
  p_result jsonb,
  p_metrics jsonb
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  attempt_started_at timestamptz;
begin
  select started_at into attempt_started_at
  from public.job_attempts
  where job_id = p_job_id and attempt_number = p_attempt_number
  for update;

  update public.jobs
  set status = 'SUCCEEDED',
      result = p_result,
      completed_at = now(),
      locked_by = null,
      locked_until = null,
      updated_at = now()
  where id = p_job_id
    and status = 'RUNNING'
    and locked_by = p_worker_id
    and attempt_count = p_attempt_number
    and cancel_requested_at is null;

  if not found then
    return false;
  end if;

  update public.job_attempts
  set status = 'SUCCEEDED',
      heartbeat_at = now(),
      completed_at = now(),
      duration_ms = greatest(0, floor(extract(epoch from (now() - attempt_started_at)) * 1000)::bigint),
      metrics = p_metrics
  where job_id = p_job_id
    and attempt_number = p_attempt_number
    and status = 'RUNNING';
  return true;
end;
$$;

create function app_private.fail_job(
  p_job_id uuid,
  p_worker_id text,
  p_attempt_number integer,
  p_retryable boolean,
  p_error_code text,
  p_error_detail jsonb,
  p_retry_at timestamptz
)
returns text
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  selected_job public.jobs;
  next_status public.job_status;
begin
  select * into selected_job
  from public.jobs
  where id = p_job_id
    and status = 'RUNNING'
    and locked_by = p_worker_id
    and attempt_count = p_attempt_number
  for update;

  if selected_job.id is null then
    return 'LEASE_LOST';
  end if;

  if selected_job.cancel_requested_at is not null then
    next_status := 'CANCELLED';
  elsif p_retryable and selected_job.attempt_count < selected_job.max_attempts then
    next_status := 'PENDING';
  else
    next_status := 'FAILED';
  end if;

  update public.job_attempts
  set status = case when next_status = 'CANCELLED' then 'CANCELLED'::public.attempt_status else 'FAILED'::public.attempt_status end,
      heartbeat_at = now(),
      completed_at = now(),
      duration_ms = greatest(0, floor(extract(epoch from (now() - started_at)) * 1000)::bigint),
      error_code = p_error_code,
      error_detail = p_error_detail
  where job_id = p_job_id and attempt_number = p_attempt_number and status = 'RUNNING';

  update public.jobs
  set status = next_status,
      available_at = case when next_status = 'PENDING' then coalesce(p_retry_at, now()) else available_at end,
      completed_at = case when next_status in ('FAILED', 'CANCELLED') then now() else null end,
      locked_by = null,
      locked_until = null,
      last_error = jsonb_build_object('code', p_error_code, 'retryable', next_status = 'PENDING', 'details', p_error_detail),
      updated_at = now()
  where id = p_job_id;

  if next_status = 'PENDING' then
    return 'RETRY_SCHEDULED';
  end if;
  return 'FAILED';
end;
$$;

create function app_private.request_job_cancellation(p_project_id uuid, p_job_id uuid)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.jobs
  set status = case when status = 'PENDING' then 'CANCELLED'::public.job_status else status end,
      cancel_requested_at = coalesce(cancel_requested_at, now()),
      completed_at = case when status = 'PENDING' then now() else completed_at end,
      updated_at = now()
  where id = p_job_id
    and project_id = p_project_id
    and status in ('PENDING', 'RUNNING');
  return found;
end;
$$;

create function app_private.cancel_claimed_job(
  p_job_id uuid,
  p_worker_id text,
  p_attempt_number integer
)
returns boolean
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  update public.jobs
  set status = 'CANCELLED',
      cancel_requested_at = coalesce(cancel_requested_at, now()),
      completed_at = now(),
      locked_by = null,
      locked_until = null,
      updated_at = now()
  where id = p_job_id
    and status = 'RUNNING'
    and locked_by = p_worker_id
    and attempt_count = p_attempt_number;

  if not found then
    return false;
  end if;

  update public.job_attempts
  set status = 'CANCELLED',
      heartbeat_at = now(),
      completed_at = now(),
      duration_ms = greatest(0, floor(extract(epoch from (now() - started_at)) * 1000)::bigint)
  where job_id = p_job_id and attempt_number = p_attempt_number and status = 'RUNNING';
  return true;
end;
$$;

revoke all on all functions in schema app_private from public;

commit;

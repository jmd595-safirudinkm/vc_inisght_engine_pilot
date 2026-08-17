begin;

create function public.current_actor_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create function public.is_active_project_member(target_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members member
    where member.project_id = target_project_id
      and member.user_id = public.current_actor_id()
      and member.status = 'ACTIVE'
  )
$$;

create function public.has_project_role(
  target_project_id uuid,
  allowed_roles public.project_role[]
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.project_members member
    where member.project_id = target_project_id
      and member.user_id = public.current_actor_id()
      and member.status = 'ACTIVE'
      and member.role = any(allowed_roles)
  )
$$;

create function public.can_access_project_resource(
  resource_kind text,
  resource_id uuid,
  write_access boolean default false
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owning_project_id uuid;
begin
  owning_project_id := case resource_kind
    when 'DATA_SOURCE' then (
      select source.project_id
      from public.data_sources source
      where source.id = resource_id
    )
    when 'DATASET' then (
      select source.project_id
      from public.datasets dataset
      join public.data_sources source on source.id = dataset.data_source_id
      where dataset.id = resource_id
    )
    when 'DATASET_VERSION' then (
      select source.project_id
      from public.dataset_versions version
      join public.datasets dataset on dataset.id = version.dataset_id
      join public.data_sources source on source.id = dataset.data_source_id
      where version.id = resource_id
    )
    when 'DATASET_PROFILE' then (
      select source.project_id
      from public.dataset_profiles profile
      join public.dataset_versions version on version.id = profile.dataset_version_id
      join public.datasets dataset on dataset.id = version.dataset_id
      join public.data_sources source on source.id = dataset.data_source_id
      where profile.id = resource_id
    )
    when 'ANALYSIS_RUN' then (
      select run.project_id
      from public.analysis_runs run
      where run.id = resource_id
    )
    when 'ARTIFACT' then (
      select run.project_id
      from public.stage_artifacts artifact
      join public.analysis_runs run on run.id = artifact.analysis_run_id
      where artifact.id = resource_id
    )
    when 'JOB' then (
      select job.project_id
      from public.jobs job
      where job.id = resource_id
    )
    else null
  end;

  if owning_project_id is null then
    return false;
  end if;

  if write_access then
    return public.has_project_role(
      owning_project_id,
      array['OWNER', 'EDITOR']::public.project_role[]
    );
  end if;
  return public.is_active_project_member(owning_project_id);
end;
$$;

create policy projects_select_member on public.projects
for select
using (public.is_active_project_member(id));

create policy projects_insert_creator on public.projects
for insert
with check (created_by = public.current_actor_id());

create policy projects_update_content on public.projects
for update
using (
  public.has_project_role(
    id,
    array['OWNER', 'EDITOR']::public.project_role[]
  )
)
with check (
  public.has_project_role(
    id,
    array['OWNER', 'EDITOR']::public.project_role[]
  )
);

create policy project_members_select_owner_or_self on public.project_members
for select
using (
  user_id = public.current_actor_id()
  or public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
);

create policy project_members_insert_owner on public.project_members
for insert
with check (
  public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
  or (
    user_id = public.current_actor_id()
    and role = 'OWNER'
    and status = 'ACTIVE'
    and exists (
      select 1
      from public.projects project
      where project.id = project_id
        and project.created_by = public.current_actor_id()
        and not exists (
          select 1
          from public.project_members existing
          where existing.project_id = project_id
        )
    )
  )
);

create policy project_members_update_owner on public.project_members
for update
using (
  public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
)
with check (
  public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
);

create policy project_members_delete_owner on public.project_members
for delete
using (
  public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'business_context_versions',
    'storage_objects',
    'data_sources',
    'analysis_runs',
    'jobs',
    'report_exports'
  ]
  loop
    execute format(
      'create policy %1$I_select_member on public.%1$I for select using (public.is_active_project_member(project_id))',
      table_name
    );
    execute format(
      'create policy %1$I_insert_editor on public.%1$I for insert with check (public.has_project_role(project_id, array[''OWNER'', ''EDITOR'']::public.project_role[]))',
      table_name
    );
    execute format(
      'create policy %1$I_update_editor on public.%1$I for update using (public.has_project_role(project_id, array[''OWNER'', ''EDITOR'']::public.project_role[])) with check (public.has_project_role(project_id, array[''OWNER'', ''EDITOR'']::public.project_role[]))',
      table_name
    );
    execute format(
      'create policy %1$I_delete_editor on public.%1$I for delete using (public.has_project_role(project_id, array[''OWNER'', ''EDITOR'']::public.project_role[]))',
      table_name
    );
  end loop;
end;
$$;

create policy audit_events_select_member on public.audit_events
for select
using (public.is_active_project_member(project_id));

create policy datasets_select_member on public.datasets
for select
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, false)
);
create policy datasets_insert_editor on public.datasets
for insert
with check (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);
create policy datasets_update_editor on public.datasets
for update
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
)
with check (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);
create policy datasets_delete_editor on public.datasets
for delete
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);

create policy dataset_versions_select_member on public.dataset_versions
for select
using (public.can_access_project_resource('DATASET', dataset_id, false));
create policy dataset_versions_insert_editor on public.dataset_versions
for insert
with check (public.can_access_project_resource('DATASET', dataset_id, true));
create policy dataset_versions_update_editor on public.dataset_versions
for update
using (public.can_access_project_resource('DATASET', dataset_id, true))
with check (public.can_access_project_resource('DATASET', dataset_id, true));
create policy dataset_versions_delete_editor on public.dataset_versions
for delete
using (public.can_access_project_resource('DATASET', dataset_id, true));

create policy dataset_profiles_select_member on public.dataset_profiles
for select
using (
  public.can_access_project_resource('DATASET_VERSION', dataset_version_id, false)
);
create policy dataset_profiles_insert_editor on public.dataset_profiles
for insert
with check (
  public.can_access_project_resource('DATASET_VERSION', dataset_version_id, true)
);
create policy dataset_profiles_update_editor on public.dataset_profiles
for update
using (
  public.can_access_project_resource('DATASET_VERSION', dataset_version_id, true)
)
with check (
  public.can_access_project_resource('DATASET_VERSION', dataset_version_id, true)
);
create policy dataset_profiles_delete_editor on public.dataset_profiles
for delete
using (
  public.can_access_project_resource('DATASET_VERSION', dataset_version_id, true)
);

create policy column_profiles_select_member on public.column_profiles
for select
using (
  public.can_access_project_resource('DATASET_PROFILE', dataset_profile_id, false)
);
create policy column_profiles_insert_editor on public.column_profiles
for insert
with check (
  public.can_access_project_resource('DATASET_PROFILE', dataset_profile_id, true)
);
create policy column_profiles_update_editor on public.column_profiles
for update
using (
  public.can_access_project_resource('DATASET_PROFILE', dataset_profile_id, true)
)
with check (
  public.can_access_project_resource('DATASET_PROFILE', dataset_profile_id, true)
);
create policy column_profiles_delete_editor on public.column_profiles
for delete
using (
  public.can_access_project_resource('DATASET_PROFILE', dataset_profile_id, true)
);

create policy analysis_run_datasets_select_member on public.analysis_run_datasets
for select
using (
  public.can_access_project_resource('ANALYSIS_RUN', analysis_run_id, false)
);
create policy analysis_run_datasets_insert_editor on public.analysis_run_datasets
for insert
with check (
  public.can_access_project_resource('ANALYSIS_RUN', analysis_run_id, true)
);
create policy analysis_run_datasets_update_editor on public.analysis_run_datasets
for update
using (
  public.can_access_project_resource('ANALYSIS_RUN', analysis_run_id, true)
)
with check (
  public.can_access_project_resource('ANALYSIS_RUN', analysis_run_id, true)
);
create policy analysis_run_datasets_delete_editor on public.analysis_run_datasets
for delete
using (
  public.can_access_project_resource('ANALYSIS_RUN', analysis_run_id, true)
);

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'opportunities',
    'agent_calls',
    'stage_artifacts'
  ]
  loop
    execute format(
      'create policy %1$I_select_member on public.%1$I for select using (public.can_access_project_resource(''ANALYSIS_RUN'', analysis_run_id, false))',
      table_name
    );
    execute format(
      'create policy %1$I_insert_editor on public.%1$I for insert with check (public.can_access_project_resource(''ANALYSIS_RUN'', analysis_run_id, true))',
      table_name
    );
    execute format(
      'create policy %1$I_update_editor on public.%1$I for update using (public.can_access_project_resource(''ANALYSIS_RUN'', analysis_run_id, true)) with check (public.can_access_project_resource(''ANALYSIS_RUN'', analysis_run_id, true))',
      table_name
    );
    execute format(
      'create policy %1$I_delete_editor on public.%1$I for delete using (public.can_access_project_resource(''ANALYSIS_RUN'', analysis_run_id, true))',
      table_name
    );
  end loop;
end;
$$;

create policy artifact_dependencies_select_member on public.artifact_dependencies
for select
using (public.can_access_project_resource('ARTIFACT', artifact_id, false));
create policy artifact_dependencies_insert_editor on public.artifact_dependencies
for insert
with check (public.can_access_project_resource('ARTIFACT', artifact_id, true));
create policy artifact_dependencies_update_editor on public.artifact_dependencies
for update
using (public.can_access_project_resource('ARTIFACT', artifact_id, true))
with check (public.can_access_project_resource('ARTIFACT', artifact_id, true));
create policy artifact_dependencies_delete_editor on public.artifact_dependencies
for delete
using (public.can_access_project_resource('ARTIFACT', artifact_id, true));

create policy artifact_reviews_select_member on public.artifact_reviews
for select
using (public.can_access_project_resource('ARTIFACT', artifact_id, false));
create policy artifact_reviews_insert_editor on public.artifact_reviews
for insert
with check (public.can_access_project_resource('ARTIFACT', artifact_id, true));
create policy artifact_reviews_update_editor on public.artifact_reviews
for update
using (public.can_access_project_resource('ARTIFACT', artifact_id, true))
with check (public.can_access_project_resource('ARTIFACT', artifact_id, true));
create policy artifact_reviews_delete_editor on public.artifact_reviews
for delete
using (public.can_access_project_resource('ARTIFACT', artifact_id, true));

create policy job_attempts_select_member on public.job_attempts
for select
using (public.can_access_project_resource('JOB', job_id, false));
create policy job_attempts_insert_editor on public.job_attempts
for insert
with check (public.can_access_project_resource('JOB', job_id, true));
create policy job_attempts_update_editor on public.job_attempts
for update
using (public.can_access_project_resource('JOB', job_id, true))
with check (public.can_access_project_resource('JOB', job_id, true));
create policy job_attempts_delete_editor on public.job_attempts
for delete
using (public.can_access_project_resource('JOB', job_id, true));

create policy source_operations_select_member on public.source_operations
for select
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, false)
);
create policy source_operations_insert_editor on public.source_operations
for insert
with check (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);
create policy source_operations_update_editor on public.source_operations
for update
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
)
with check (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);
create policy source_operations_delete_editor on public.source_operations
for delete
using (
  public.can_access_project_resource('DATA_SOURCE', data_source_id, true)
);

create function public.enforce_project_security_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor_id uuid := public.current_actor_id();
begin
  if new.id <> old.id
    or new.created_by <> old.created_by
    or new.created_at <> old.created_at
  then
    raise exception using
      errcode = '42501',
      message = 'project identity and creator are immutable';
  end if;

  if actor_id is not null
    and new.status is distinct from old.status
    and not public.has_project_role(
      old.id,
      array['OWNER']::public.project_role[]
    )
  then
    raise exception using
      errcode = '42501',
      message = 'only project owners may change archive state';
  end if;
  return new;
end;
$$;

create trigger projects_security_changes
before update on public.projects
for each row execute function public.enforce_project_security_changes();

create function public.enforce_project_membership_changes()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  actor_id uuid := public.current_actor_id();
  target_project_id uuid := coalesce(new.project_id, old.project_id);
  other_owner_exists boolean;
begin
  if tg_op = 'UPDATE'
    and (new.project_id <> old.project_id or new.user_id <> old.user_id)
  then
    raise exception using
      errcode = '42501',
      message = 'membership identity is immutable';
  end if;

  if actor_id is not null then
    if tg_op = 'INSERT'
      and new.user_id = actor_id
      and new.role = 'OWNER'
      and new.status = 'ACTIVE'
      and exists (
        select 1
        from public.projects project
        where project.id = new.project_id
          and project.created_by = actor_id
      )
      and not exists (
        select 1
        from public.project_members existing
        where existing.project_id = new.project_id
      )
    then
      return new;
    end if;

    if not public.has_project_role(
      target_project_id,
      array['OWNER']::public.project_role[]
    )
    then
      raise exception using
        errcode = '42501',
        message = 'only project owners may manage membership';
    end if;

    if tg_op = 'UPDATE'
      and new.user_id = actor_id
      and old.role <> 'OWNER'
      and new.role = 'OWNER'
    then
      raise exception using
        errcode = '42501',
        message = 'users cannot promote themselves to owner';
    end if;
  end if;

  if tg_op in ('UPDATE', 'DELETE')
    and old.role = 'OWNER'
    and old.status = 'ACTIVE'
    and (
      tg_op = 'DELETE'
      or new.role <> 'OWNER'
      or new.status <> 'ACTIVE'
    )
  then
    select exists (
      select 1
      from public.project_members member
      where member.project_id = old.project_id
        and member.user_id <> old.user_id
        and member.role = 'OWNER'
        and member.status = 'ACTIVE'
    ) into other_owner_exists;
    if not other_owner_exists then
      raise exception using
        errcode = '23514',
        message = 'a project must retain an active owner';
    end if;
  end if;

  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger project_members_security_changes
before insert or update or delete on public.project_members
for each row execute function public.enforce_project_membership_changes();

comment on function public.is_active_project_member(uuid) is
  'Phase 02 RLS predicate. SECURITY DEFINER avoids recursive project_members policies and returns only caller membership.';
comment on function public.can_access_project_resource(text, uuid, boolean) is
  'Maps existing project-owned foreign keys to the Phase 02 membership model without exposing project identifiers.';
comment on table public.audit_events is
  'User-generated audit rows are written through the server audit adapter; RLS grants project members read-only visibility.';

commit;

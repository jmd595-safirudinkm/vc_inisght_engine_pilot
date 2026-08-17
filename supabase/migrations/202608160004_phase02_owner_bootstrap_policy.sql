begin;

create function public.can_bootstrap_project_owner(
  target_project_id uuid,
  target_user_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.projects project
    where project.id = target_project_id
      and project.created_by = public.current_actor_id()
      and target_user_id = public.current_actor_id()
      and not exists (
        select 1
        from public.project_members existing
        where existing.project_id = target_project_id
      )
  )
$$;

drop policy project_members_insert_owner on public.project_members;

create policy project_members_insert_owner on public.project_members
for insert
with check (
  public.has_project_role(
    project_id,
    array['OWNER']::public.project_role[]
  )
  or (
    role = 'OWNER'
    and status = 'ACTIVE'
    and public.can_bootstrap_project_owner(project_id, user_id)
  )
);

commit;

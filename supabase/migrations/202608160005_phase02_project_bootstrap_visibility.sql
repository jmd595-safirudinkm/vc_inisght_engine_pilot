begin;

drop policy projects_select_member on public.projects;

create policy projects_select_member on public.projects
for select
using (
  public.is_active_project_member(id)
  or public.can_bootstrap_project_owner(id, public.current_actor_id())
);

commit;

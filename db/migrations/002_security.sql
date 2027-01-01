do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_runtime') then
    create role app_runtime nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end;
$$;

create or replace function public.current_app_user_id()
returns uuid language sql stable as $$
  select nullif(current_setting('app.user_id', true), '')::uuid;
$$;

create or replace function public.current_user_has_role(p_role public.staff_role)
returns boolean language sql stable security definer set search_path = public set row_security = off as $$
  select exists (
    select 1 from public.staff_profiles sp
    join public.user_roles ur on ur.user_id = sp.user_id
    where sp.user_id = public.current_app_user_id() and sp.active and ur.active and ur.role = p_role
  );
$$;

create or replace function public.current_user_is_active_staff()
returns boolean language sql stable as $$
  select public.current_user_has_role('data_entry') or public.current_user_has_role('super_admin');
$$;

create or replace function public.current_user_is_super_admin()
returns boolean language sql stable as $$
  select public.current_user_has_role('super_admin');
$$;

do $$
declare t text;
begin
  foreach t in array array['roles','staff_profiles','user_roles','reference_options','members','addresses','education','spiritual_education','professional','contacts','gubae_rsvp','custom_option_requests','member_files','audit_logs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
  end loop;
end;
$$;

create or replace function public.prevent_audit_log_mutation()
returns trigger language plpgsql set search_path = public as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

create trigger audit_logs_append_only before update or delete on public.audit_logs
for each row execute function public.prevent_audit_log_mutation();

revoke all on all tables in schema public from public;
revoke all on all sequences in schema public from public;
grant usage on schema public to app_runtime;
grant select on public.roles, public.staff_profiles, public.user_roles, public.reference_options,
  public.members, public.addresses, public.education, public.spiritual_education, public.professional,
  public.contacts, public.gubae_rsvp, public.custom_option_requests, public.member_files, public.audit_logs to app_runtime;
grant insert on public.member_files, public.audit_logs to app_runtime;
grant usage, select on sequence public.member_reference_seq to app_runtime;

create policy roles_staff_read on public.roles for select using (public.current_user_is_active_staff());
create policy staff_profiles_self_read on public.staff_profiles for select
using (user_id = public.current_app_user_id() or public.current_user_is_super_admin());
create policy staff_profiles_super_admin_write on public.staff_profiles for all
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());
create policy user_roles_self_read on public.user_roles for select
using (user_id = public.current_app_user_id() or public.current_user_is_super_admin());
create policy user_roles_super_admin_write on public.user_roles for all
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());
create policy reference_options_staff_read on public.reference_options for select
using (public.current_user_is_active_staff());
create policy reference_options_super_admin_write on public.reference_options for all
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());

create policy members_staff_read_active on public.members for select
using (public.current_user_is_active_staff() and deleted_at is null);
create policy members_staff_insert on public.members for insert
with check (public.current_user_is_active_staff() and created_by_user_id = public.current_app_user_id()
  and status = 'Inactive' and membership_type is null and document_number is null and deleted_at is null);
create policy members_super_admin_update on public.members for update
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());

create policy addresses_staff_read_active on public.addresses for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy addresses_staff_insert on public.addresses for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy education_staff_read_active on public.education for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy education_staff_insert on public.education for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy spiritual_staff_read_active on public.spiritual_education for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy spiritual_staff_insert on public.spiritual_education for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy professional_staff_read_active on public.professional for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy professional_staff_insert on public.professional for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy contacts_staff_read_active on public.contacts for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy contacts_staff_insert on public.contacts for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy gubae_staff_read_active on public.gubae_rsvp for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy gubae_staff_insert on public.gubae_rsvp for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));
create policy custom_options_staff_read_active on public.custom_option_requests for select
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy custom_options_staff_insert on public.custom_option_requests for insert
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.created_by_user_id = public.current_app_user_id()));

create policy member_files_staff_read_active on public.member_files for select
using (public.current_user_is_active_staff() and deleted_at is null and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy member_files_staff_insert on public.member_files for insert
with check (public.current_user_is_active_staff() and created_by_user_id = public.current_app_user_id()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));
create policy member_files_super_admin_update on public.member_files for update
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());

create policy audit_logs_staff_insert on public.audit_logs for insert
with check (actor_user_id = public.current_app_user_id() and public.current_user_is_active_staff());
create policy audit_logs_super_admin_read on public.audit_logs for select
using (public.current_user_is_super_admin());

grant execute on function public.current_app_user_id() to app_runtime;
grant execute on function public.current_user_has_role(public.staff_role) to app_runtime;
grant execute on function public.current_user_is_active_staff() to app_runtime;
grant execute on function public.current_user_is_super_admin() to app_runtime;

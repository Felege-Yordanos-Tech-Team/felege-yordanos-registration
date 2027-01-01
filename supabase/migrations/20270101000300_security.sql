create or replace function public.current_user_has_role(p_role public.staff_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.staff_profiles sp
    join public.user_roles ur on ur.user_id = sp.user_id
    where sp.user_id = auth.uid()
      and sp.active
      and ur.active
      and ur.role = p_role
  );
$$;

create or replace function public.current_user_is_active_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_has_role('data_entry')
    or (public.current_user_has_role('super_admin') and public.current_user_has_mfa());
$$;

create or replace function public.current_user_has_mfa()
returns boolean
language sql
stable
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

create or replace function public.current_user_is_mfa_super_admin()
returns boolean
language sql
stable
as $$
  select public.current_user_has_role('super_admin') and public.current_user_has_mfa();
$$;

alter table public.roles enable row level security;
alter table public.staff_profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.reference_options enable row level security;
alter table public.members enable row level security;
alter table public.addresses enable row level security;
alter table public.education enable row level security;
alter table public.spiritual_education enable row level security;
alter table public.professional enable row level security;
alter table public.contacts enable row level security;
alter table public.gubae_rsvp enable row level security;
alter table public.custom_option_requests enable row level security;
alter table public.member_files enable row level security;
alter table public.audit_logs enable row level security;

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'audit_logs is append-only';
end;
$$;

create trigger audit_logs_append_only
before update or delete on public.audit_logs
for each row execute function public.prevent_audit_log_mutation();

revoke all on all tables in schema public from anon;
grant select on public.roles to authenticated;
grant select on public.reference_options to authenticated;
grant select on public.members to authenticated;
grant select on public.addresses to authenticated;
grant select on public.education to authenticated;
grant select on public.spiritual_education to authenticated;
grant select on public.professional to authenticated;
grant select on public.contacts to authenticated;
grant select on public.gubae_rsvp to authenticated;
grant select on public.custom_option_requests to authenticated;
grant select on public.member_files to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.staff_profiles to authenticated;
grant select on public.user_roles to authenticated;

create policy staff_profiles_self_read on public.staff_profiles
for select to authenticated
using (user_id = auth.uid() or public.current_user_has_role('super_admin'));

create policy roles_staff_read on public.roles
for select to authenticated
using (public.current_user_is_active_staff());

create policy user_roles_self_read on public.user_roles
for select to authenticated
using (user_id = auth.uid() or public.current_user_has_role('super_admin'));

create policy reference_options_staff_read on public.reference_options
for select to authenticated
using (public.current_user_is_active_staff());

create policy reference_options_super_admin_write on public.reference_options
for all to authenticated
using (public.current_user_is_mfa_super_admin())
with check (public.current_user_is_mfa_super_admin());

create policy members_staff_read_active on public.members
for select to authenticated
using (public.current_user_is_active_staff() and deleted_at is null);

create policy addresses_staff_read_active on public.addresses
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy education_staff_read_active on public.education
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy spiritual_education_staff_read_active on public.spiritual_education
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy professional_staff_read_active on public.professional
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy contacts_staff_read_active on public.contacts
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy gubae_rsvp_staff_read_active on public.gubae_rsvp
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy custom_options_staff_read_active on public.custom_option_requests
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
);

create policy member_files_staff_read_active on public.member_files
for select to authenticated
using (
  public.current_user_is_active_staff()
  and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null)
  and deleted_at is null
);

create policy audit_logs_super_admin_read on public.audit_logs
for select to authenticated
using (public.current_user_is_mfa_super_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('member-photos', 'member-photos', false, 10485760, array['image/jpeg', 'image/png']),
  ('member-forms', 'member-forms', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy storage_staff_upload_staging on storage.objects
for insert to authenticated
with check (
  public.current_user_is_active_staff()
  and bucket_id in ('member-photos', 'member-forms')
  and name like ('staging/' || auth.uid()::text || '/%')
);

create policy storage_staff_read_member_files on storage.objects
for select to authenticated
using (
  public.current_user_is_active_staff()
  and bucket_id in ('member-photos', 'member-forms')
  and name ~ '^members/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|jpeg|png|pdf)$'
  and exists (
    select 1
      from public.member_files mf
      join public.members m on m.id = mf.member_id
     where mf.storage_path = name
       and mf.bucket_name = bucket_id
       and mf.deleted_at is null
       and m.deleted_at is null
  )
);

create policy storage_staff_read_own_staging on storage.objects
for select to authenticated
using (
  public.current_user_is_active_staff()
  and bucket_id in ('member-photos', 'member-forms')
  and name like ('staging/' || auth.uid()::text || '/%')
);

create policy storage_staff_delete_own_staging on storage.objects
for delete to authenticated
using (
  public.current_user_is_active_staff()
  and bucket_id in ('member-photos', 'member-forms')
  and name like ('staging/' || auth.uid()::text || '/%')
);


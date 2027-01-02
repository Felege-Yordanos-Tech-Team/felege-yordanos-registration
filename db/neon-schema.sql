-- Gubae application schema for Neon Postgres.
-- Run this script once on an empty target database using an owner/migration role.
-- It creates the application tables, RLS policies, functions, and rate limiter.
-- It creates local PostgreSQL staff credentials and sessions; it does not provision external auth users.

begin;

-- BEGIN 001_foundation_schema.sql
create extension if not exists pgcrypto;

create type public.staff_role as enum ('super_admin', 'data_entry');
create type public.contact_type as enum ('confessor', 'emergency', 'gubae_former_member');
create type public.gubae_attendance as enum ('yes', 'no', 'not_sure');
create type public.custom_option_status as enum ('unverified', 'approved', 'merged', 'rejected');
create type public.member_file_kind as enum ('photo', 'form');

create table public.roles (
  code public.staff_role primary key,
  description text not null,
  created_at timestamptz not null default timezone('utc', now())
);

insert into public.roles (code, description) values
  ('super_admin', 'Full administration, verification, export, staff management, and soft-delete access'),
  ('data_entry', 'Member entry and read access without privileged administration')
on conflict (code) do nothing;

create table public.staff_profiles (
  user_id uuid primary key,
  display_name text,
  active boolean not null default true,
  mfa_required boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table public.user_roles (
  user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  role public.staff_role not null references public.roles(code),
  active boolean not null default true,
  granted_by uuid references public.staff_profiles(user_id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, role)
);

create index user_roles_active_idx on public.user_roles (user_id, role) where active;

create table public.reference_options (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in (
    'rank', 'gender', 'marital_status', 'membership_type', 'status',
    'registration_type', 'city', 'sub_city', 'education_level',
    'education_field', 'education_institution', 'spiritual_education',
    'spiritual_place', 'spiritual_teacher'
  )),
  code text not null,
  label_am text not null,
  label_en text not null,
  active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (category, code)
);

insert into public.reference_options (category, code, label_am, label_en, sort_order) values
  ('status', 'active', 'Active', 'Active', 1),
  ('status', 'inactive', 'Inactive', 'Inactive', 2)
on conflict (category, code) do nothing;

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.is_valid_ethiopian_date(p_year integer, p_month integer, p_day integer)
returns boolean language sql immutable as $$
  select p_year between 1900 and 2100 and p_month between 1 and 13 and p_day between 1 and
    case when p_month = 13 then case when mod(p_year, 4) = 3 then 6 else 5 end else 30 end;
$$;

create or replace function public.ethiopian_to_gregorian(p_year integer, p_month integer, p_day integer)
returns date language plpgsql immutable as $$
declare
  epoch_jdn integer := 1723856; jdn integer; r integer; n integer; r2 integer;
  i integer; r3 integer; j integer; l integer; g_day integer; g_month integer; g_year integer;
begin
  if not public.is_valid_ethiopian_date(p_year, p_month, p_day) then
    raise exception 'Invalid Ethiopian date: %-%-%', p_year, p_month, p_day;
  end if;
  jdn := epoch_jdn + 365 + 365 * (p_year - 1) + floor(p_year / 4.0)::integer
    + 30 * (p_month - 1) + (p_day - 1);
  r := jdn + 68569; n := floor((4 * r) / 146097.0)::integer;
  r2 := r - floor((146097 * n + 3) / 4.0)::integer;
  i := floor((4000 * (r2 + 1)) / 1461001.0)::integer;
  r3 := r2 - floor((1461 * i) / 4.0)::integer + 31;
  j := floor((80 * r3) / 2447.0)::integer; g_day := r3 - floor((2447 * j) / 80.0)::integer;
  l := floor(j / 11.0)::integer; g_month := j + 2 - 12 * l; g_year := 100 * (n - 49) + i + l;
  return make_date(g_year, g_month, g_day);
end;
$$;

create sequence public.member_reference_seq;

create table public.members (
  id uuid primary key default gen_random_uuid(), submission_id uuid not null unique,
  reference_code text not null unique, document_number text unique,
  first_name text not null check (char_length(first_name) between 1 and 80),
  father_name text not null check (char_length(father_name) between 1 and 80),
  email text check (email is null or char_length(email) <= 160),
  phone_normalized text not null check (char_length(phone_normalized) between 10 and 24),
  phone_display text not null, grandfather_name text not null check (char_length(grandfather_name) between 1 and 80),
  rank text not null default '', mother_full_name text not null check (char_length(mother_full_name) between 1 and 120),
  birth_ec_year integer not null check (birth_ec_year between 1920 and 2019), birth_ec_month integer not null,
  birth_ec_day integer not null, birth_date_gregorian date not null, baptism_name text not null default '',
  baptism_church text not null default '', registration_ec_year integer not null check (registration_ec_year between 1972 and 2019),
  registration_ec_month integer not null, registration_ec_day integer not null, registration_date_gregorian date not null,
  gender text not null, marital_status text not null, registration_type text not null,
  status text not null default 'Inactive' check (status in ('Active', 'Inactive')),
  membership_type text, consent_accepted_at timestamptz not null, consent_version text not null default 'v1',
  source text not null default 'staff' check (source = 'staff'),
  created_by_user_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  version bigint not null default 1 check (version > 0), created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()), submitted_at timestamptz not null default timezone('utc', now()),
  deleted_at timestamptz, deleted_by_user_id uuid references public.staff_profiles(user_id) on delete set null,
  deletion_reason text,
  check (public.is_valid_ethiopian_date(birth_ec_year, birth_ec_month, birth_ec_day)),
  check (public.is_valid_ethiopian_date(registration_ec_year, registration_ec_month, registration_ec_day)),
  check (birth_date_gregorian = public.ethiopian_to_gregorian(birth_ec_year, birth_ec_month, birth_ec_day)),
  check (registration_date_gregorian = public.ethiopian_to_gregorian(registration_ec_year, registration_ec_month, registration_ec_day)),
  check (birth_date_gregorian <= registration_date_gregorian)
);

create table public.addresses (
  id uuid primary key default gen_random_uuid(), member_id uuid not null unique references public.members(id) on delete cascade,
  country text not null check (char_length(country) <= 80), region text not null default '' check (char_length(region) <= 80),
  zone text not null default '' check (char_length(zone) <= 80), location_id text not null default '' check (char_length(location_id) <= 40),
  city text not null check (char_length(city) <= 120),
  city_unverified boolean not null default false, sub_city text not null default '' check (char_length(sub_city) <= 120),
  sub_city_unverified boolean not null default false, woreda text not null default '' check (char_length(woreda) <= 40),
  sefer text not null default '' check (char_length(sefer) <= 80), house_number text not null default '' check (char_length(house_number) <= 40),
  secondary_phone_normalized text, secondary_phone_display text, version bigint not null default 1 check (version > 0),
  created_at timestamptz not null default timezone('utc', now()), updated_at timestamptz not null default timezone('utc', now())
);

create table public.education (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id) on delete cascade,
  level text not null default '', field text not null default '' check (char_length(field) <= 120), field_unverified boolean not null default false,
  institution text not null default '' check (char_length(institution) <= 120), institution_unverified boolean not null default false,
  start_ec_year integer, start_ec_month integer, start_ec_day integer, start_date_gregorian date,
  end_ec_year integer, end_ec_month integer, end_ec_day integer, end_date_gregorian date, till_present boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0), created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  check ((start_date_gregorian is null and start_ec_year is null and start_ec_month is null and start_ec_day is null) or
    (start_date_gregorian is not null and public.is_valid_ethiopian_date(start_ec_year, start_ec_month, start_ec_day) and start_date_gregorian = public.ethiopian_to_gregorian(start_ec_year, start_ec_month, start_ec_day))),
  check ((end_date_gregorian is null and end_ec_year is null and end_ec_month is null and end_ec_day is null) or
    (end_date_gregorian is not null and public.is_valid_ethiopian_date(end_ec_year, end_ec_month, end_ec_day) and end_date_gregorian = public.ethiopian_to_gregorian(end_ec_year, end_ec_month, end_ec_day))),
  check (till_present or end_date_gregorian is null or start_date_gregorian is null or end_date_gregorian >= start_date_gregorian)
);

create table public.spiritual_education (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id) on delete cascade,
  spiritual_education text not null default '' check (char_length(spiritual_education) <= 120), spiritual_education_unverified boolean not null default false,
  place text not null default '' check (char_length(place) <= 120), place_unverified boolean not null default false,
  granted_by text not null default '' check (char_length(granted_by) <= 120), granted_by_unverified boolean not null default false,
  start_ec_year integer, start_ec_month integer, start_ec_day integer, start_date_gregorian date,
  end_ec_year integer, end_ec_month integer, end_ec_day integer, end_date_gregorian date, sort_order integer not null default 0 check (sort_order >= 0),
  created_at timestamptz not null default timezone('utc', now()), updated_at timestamptz not null default timezone('utc', now()),
  check ((start_date_gregorian is null and start_ec_year is null and start_ec_month is null and start_ec_day is null) or
    (start_date_gregorian is not null and public.is_valid_ethiopian_date(start_ec_year, start_ec_month, start_ec_day) and start_date_gregorian = public.ethiopian_to_gregorian(start_ec_year, start_ec_month, start_ec_day))),
  check ((end_date_gregorian is null and end_ec_year is null and end_ec_month is null and end_ec_day is null) or
    (end_date_gregorian is not null and public.is_valid_ethiopian_date(end_ec_year, end_ec_month, end_ec_day) and end_date_gregorian = public.ethiopian_to_gregorian(end_ec_year, end_ec_month, end_ec_day))),
  check (end_date_gregorian is null or start_date_gregorian is null or end_date_gregorian >= start_date_gregorian)
);

create table public.professional (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id) on delete cascade,
  occupation text not null default '' check (char_length(occupation) <= 120), employer text not null default '' check (char_length(employer) <= 120),
  role text not null default '' check (char_length(role) <= 120), work_location text not null default '' check (char_length(work_location) <= 120),
  start_ec_year integer, start_ec_month integer, start_ec_day integer, start_date_gregorian date,
  end_ec_year integer, end_ec_month integer, end_ec_day integer, end_date_gregorian date, currently_working boolean not null default false,
  sort_order integer not null default 0 check (sort_order >= 0), created_at timestamptz not null default timezone('utc', now()), updated_at timestamptz not null default timezone('utc', now()),
  check ((start_date_gregorian is null and start_ec_year is null and start_ec_month is null and start_ec_day is null) or
    (start_date_gregorian is not null and public.is_valid_ethiopian_date(start_ec_year, start_ec_month, start_ec_day) and start_date_gregorian = public.ethiopian_to_gregorian(start_ec_year, start_ec_month, start_ec_day))),
  check ((end_date_gregorian is null and end_ec_year is null and end_ec_month is null and end_ec_day is null) or
    (end_date_gregorian is not null and public.is_valid_ethiopian_date(end_ec_year, end_ec_month, end_ec_day) and end_date_gregorian = public.ethiopian_to_gregorian(end_ec_year, end_ec_month, end_ec_day))),
  check (currently_working or end_date_gregorian is null or start_date_gregorian is null or end_date_gregorian >= start_date_gregorian),
  check (not currently_working or end_date_gregorian is null)
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id) on delete cascade,
  contact_type public.contact_type not null, name text not null default '' check (char_length(name) <= 120),
  relationship text not null default '' check (char_length(relationship) <= 40), phone_normalized text not null check (char_length(phone_normalized) between 10 and 24),
  phone_display text not null, sort_order integer not null default 0 check (sort_order >= 0), created_at timestamptz not null default timezone('utc', now()), updated_at timestamptz not null default timezone('utc', now())
);

create table public.gubae_rsvp (
  id uuid primary key default gen_random_uuid(), member_id uuid not null unique references public.members(id) on delete cascade,
  will_attend public.gubae_attendance not null, family_members_count integer not null check (family_members_count between 0 and 50),
  created_at timestamptz not null default timezone('utc', now()), updated_at timestamptz not null default timezone('utc', now()), version bigint not null default 1 check (version > 0),
  check (will_attend <> 'no' or family_members_count = 0)
);

create table public.custom_option_requests (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.members(id) on delete cascade,
  field_key text not null check (field_key in ('educationField', 'educationInstitution', 'spiritualEducation', 'spiritualPlace', 'spiritualTeacher', 'city', 'subCity')),
  raw_value text not null check (char_length(raw_value) <= 120), normalized_value text not null check (char_length(normalized_value) <= 120),
  status public.custom_option_status not null default 'unverified', merged_into_option_id uuid references public.reference_options(id) on delete set null,
  review_note text check (review_note is null or char_length(review_note) <= 200), reviewed_by_user_id uuid references public.staff_profiles(user_id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()), reviewed_at timestamptz
);

create table public.member_files (
  id uuid primary key default gen_random_uuid(), upload_id uuid not null unique, member_id uuid not null references public.members(id) on delete cascade,
  file_kind public.member_file_kind not null, bucket_name text not null check (bucket_name in ('member-photos', 'member-forms')), storage_path text not null unique,
  original_file_name text not null check (char_length(original_file_name) <= 120), detected_mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0), original_size_bytes bigint not null check (original_size_bytes >= size_bytes), width integer, height integer, sha256 text,
  validated_at timestamptz, created_by_user_id uuid not null references public.staff_profiles(user_id) on delete restrict,
  created_at timestamptz not null default timezone('utc', now()), deleted_at timestamptz,
  check ((file_kind = 'photo' and bucket_name = 'member-photos') or (file_kind = 'form' and bucket_name = 'member-forms'))
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(), actor_user_id uuid references public.staff_profiles(user_id) on delete set null,
  action text not null, target_table text not null, target_id uuid, request_id uuid, changed_fields jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create unique index custom_option_pending_unique_idx on public.custom_option_requests (member_id, field_key, lower(normalized_value)) where status = 'unverified';
create unique index member_files_one_current_photo_idx on public.member_files (member_id) where file_kind = 'photo' and deleted_at is null;
create unique index member_files_one_current_form_idx on public.member_files (member_id) where file_kind = 'form' and deleted_at is null;
create index members_active_submitted_idx on public.members (submitted_at desc, id desc) where deleted_at is null;
create index members_status_idx on public.members (status) where deleted_at is null;
create index members_registration_year_idx on public.members (registration_ec_year) where deleted_at is null;
create index members_phone_idx on public.members (phone_normalized) where deleted_at is null;
create index members_document_idx on public.members (document_number) where document_number is not null;
create index addresses_member_idx on public.addresses (member_id);
create index education_member_idx on public.education (member_id, sort_order);
create index spiritual_education_member_idx on public.spiritual_education (member_id, sort_order);
create index professional_member_idx on public.professional (member_id, sort_order);
create index contacts_member_idx on public.contacts (member_id, sort_order);
create index audit_logs_target_idx on public.audit_logs (target_table, target_id, created_at desc);

create trigger staff_profiles_touch_updated_at before update on public.staff_profiles for each row execute function public.touch_updated_at();
create trigger reference_options_touch_updated_at before update on public.reference_options for each row execute function public.touch_updated_at();
create trigger members_touch_updated_at before update on public.members for each row execute function public.touch_updated_at();
create trigger addresses_touch_updated_at before update on public.addresses for each row execute function public.touch_updated_at();
create trigger education_touch_updated_at before update on public.education for each row execute function public.touch_updated_at();
create trigger spiritual_education_touch_updated_at before update on public.spiritual_education for each row execute function public.touch_updated_at();
create trigger professional_touch_updated_at before update on public.professional for each row execute function public.touch_updated_at();
create trigger contacts_touch_updated_at before update on public.contacts for each row execute function public.touch_updated_at();
create trigger gubae_rsvp_touch_updated_at before update on public.gubae_rsvp for each row execute function public.touch_updated_at();
-- END 001_foundation_schema.sql
-- BEGIN 002_security.sql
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
-- END 002_security.sql
-- BEGIN 003_functions.sql
create or replace function public.write_audit_log(
  p_action text, p_target_table text, p_target_id uuid,
  p_changed_fields jsonb default '{}'::jsonb, p_request_id uuid default null
)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  insert into public.audit_logs (actor_user_id, action, target_table, target_id, request_id, changed_fields)
  values (public.current_app_user_id(), p_action, p_target_table, p_target_id, p_request_id, coalesce(p_changed_fields, '{}'::jsonb));
end;
$$;

create or replace function public.register_staff_member(p_payload jsonb)
returns table (member_id uuid, reference_code text, duplicate_warnings jsonb)
language plpgsql security definer set search_path = public set row_security = on as $$
declare
  v_member_id uuid; v_reference_code text; v_submission_id uuid; v_phone_normalized text;
  v_will_attend public.gubae_attendance; v_family_count integer; v_item jsonb; v_index integer;
begin
  if not public.current_user_is_active_staff() then raise exception using errcode = '42501', message = 'Active staff role required'; end if;
  v_submission_id := (p_payload ->> 'submission_id')::uuid;
  if v_submission_id is null then raise exception 'submission_id is required'; end if;
  select m.id, m.reference_code into v_member_id, v_reference_code from public.members m where m.submission_id = v_submission_id;
  if v_member_id is not null then
    return query select v_member_id, v_reference_code, jsonb_build_object('idempotent_retry', true); return;
  end if;
  v_phone_normalized := regexp_replace(coalesce(p_payload ->> 'phone', ''), '[^0-9+]', '', 'g');
  if v_phone_normalized = '' then raise exception 'phone is required'; end if;
  if nullif(btrim(p_payload ->> 'membership_type'), '') is null then raise exception 'membership_type is required'; end if;
  if char_length(p_payload ->> 'membership_type') > 120 then raise exception 'membership_type is invalid'; end if;
  if coalesce(p_payload ->> 'will_attend', '') not in ('yes', 'no', 'not_sure') then raise exception 'will_attend is invalid'; end if;
  v_will_attend := (p_payload ->> 'will_attend')::public.gubae_attendance;
  v_family_count := greatest(0, least(50, coalesce((p_payload ->> 'family_members_count')::integer, 0)));
  if v_will_attend = 'no' then v_family_count := 0; end if;
  v_member_id := gen_random_uuid();
  v_reference_code := format('FY-%s-%s', (p_payload ->> 'registration_ec_year')::integer, lpad(nextval('public.member_reference_seq')::text, 4, '0'));

  insert into public.members (
    id, submission_id, reference_code, first_name, father_name, email, phone_normalized, phone_display,
    grandfather_name, rank, mother_full_name, birth_ec_year, birth_ec_month, birth_ec_day, birth_date_gregorian,
    baptism_name, baptism_church, registration_ec_year, registration_ec_month, registration_ec_day, registration_date_gregorian,
    gender, marital_status, registration_type, status, membership_type, document_number, consent_accepted_at,
    consent_version, source, created_by_user_id
  ) values (
    v_member_id, v_submission_id, v_reference_code, btrim(p_payload ->> 'first_name'), btrim(p_payload ->> 'father_name'),
    nullif(lower(btrim(p_payload ->> 'email')), ''), v_phone_normalized, btrim(p_payload ->> 'phone'),
    btrim(p_payload ->> 'grandfather_name'), coalesce(p_payload ->> 'rank', ''), btrim(p_payload ->> 'mother_full_name'),
    (p_payload ->> 'birth_ec_year')::integer, (p_payload ->> 'birth_ec_month')::integer, (p_payload ->> 'birth_ec_day')::integer,
    (p_payload ->> 'birth_date_gregorian')::date, coalesce(p_payload ->> 'baptism_name', ''), coalesce(p_payload ->> 'baptism_church', ''),
    (p_payload ->> 'registration_ec_year')::integer, (p_payload ->> 'registration_ec_month')::integer,
    (p_payload ->> 'registration_ec_day')::integer, (p_payload ->> 'registration_date_gregorian')::date,
    btrim(p_payload ->> 'gender'), btrim(p_payload ->> 'marital_status'), btrim(p_payload ->> 'registration_type'),
    'Inactive', nullif(btrim(p_payload ->> 'membership_type'), ''), null, coalesce((p_payload ->> 'consent_accepted_at')::timestamptz, timezone('utc', now())),
    coalesce(nullif(p_payload ->> 'consent_version', ''), 'v1'), 'staff', public.current_app_user_id()
  );

  insert into public.addresses (member_id, country, city, city_unverified, sub_city, sub_city_unverified, woreda, sefer, house_number, secondary_phone_normalized, secondary_phone_display)
  values (v_member_id, coalesce(p_payload ->> 'country', 'Ethiopia'), coalesce(p_payload ->> 'city', ''), coalesce((p_payload ->> 'city_unverified')::boolean, false), coalesce(p_payload ->> 'sub_city', ''), coalesce((p_payload ->> 'sub_city_unverified')::boolean, false), coalesce(p_payload ->> 'woreda', ''), coalesce(p_payload ->> 'sefer', ''), coalesce(p_payload ->> 'house_number', ''), nullif(regexp_replace(coalesce(p_payload ->> 'secondary_phone', ''), '[^0-9+]', '', 'g'), ''), nullif(btrim(p_payload ->> 'secondary_phone'), ''));

  v_index := 0;
  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'education', '[]'::jsonb)) loop
    insert into public.education (member_id, level, field, field_unverified, institution, institution_unverified, start_ec_year, start_ec_month, start_ec_day, start_date_gregorian, end_ec_year, end_ec_month, end_ec_day, end_date_gregorian, till_present, sort_order)
    values (v_member_id, coalesce(v_item ->> 'level', ''), coalesce(v_item ->> 'field', ''), coalesce((v_item ->> 'field_unverified')::boolean, false), coalesce(v_item ->> 'institution', ''), coalesce((v_item ->> 'institution_unverified')::boolean, false), nullif(v_item ->> 'start_year', '')::integer, nullif(v_item ->> 'start_month', '')::integer, nullif(v_item ->> 'start_day', '')::integer, nullif(v_item ->> 'start_date_gregorian', '')::date, nullif(v_item ->> 'end_year', '')::integer, nullif(v_item ->> 'end_month', '')::integer, nullif(v_item ->> 'end_day', '')::integer, nullif(v_item ->> 'end_date_gregorian', '')::date, coalesce((v_item ->> 'till_present')::boolean, false), v_index);
    v_index := v_index + 1;
  end loop;

  v_index := 0;
  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'spiritual_education', '[]'::jsonb)) loop
    insert into public.spiritual_education (member_id, spiritual_education, spiritual_education_unverified, place, place_unverified, granted_by, granted_by_unverified, start_ec_year, start_ec_month, start_ec_day, start_date_gregorian, end_ec_year, end_ec_month, end_ec_day, end_date_gregorian, sort_order)
    values (v_member_id, coalesce(v_item ->> 'spiritual_education', ''), coalesce((v_item ->> 'spiritual_education_unverified')::boolean, false), coalesce(v_item ->> 'place', ''), coalesce((v_item ->> 'place_unverified')::boolean, false), coalesce(v_item ->> 'granted_by', ''), coalesce((v_item ->> 'granted_by_unverified')::boolean, false), nullif(v_item ->> 'start_year', '')::integer, nullif(v_item ->> 'start_month', '')::integer, nullif(v_item ->> 'start_day', '')::integer, nullif(v_item ->> 'start_date_gregorian', '')::date, nullif(v_item ->> 'end_year', '')::integer, nullif(v_item ->> 'end_month', '')::integer, nullif(v_item ->> 'end_day', '')::integer, nullif(v_item ->> 'end_date_gregorian', '')::date, v_index);
    v_index := v_index + 1;
  end loop;

  v_index := 0;
  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'professional', '[]'::jsonb)) loop
    insert into public.professional (member_id, occupation, employer, role, work_location, start_ec_year, start_ec_month, start_ec_day, start_date_gregorian, end_ec_year, end_ec_month, end_ec_day, end_date_gregorian, currently_working, sort_order)
    values (v_member_id, coalesce(v_item ->> 'occupation', ''), coalesce(v_item ->> 'employer', ''), coalesce(v_item ->> 'role', ''), coalesce(v_item ->> 'work_location', ''), nullif(v_item ->> 'start_year', '')::integer, nullif(v_item ->> 'start_month', '')::integer, nullif(v_item ->> 'start_day', '')::integer, nullif(v_item ->> 'start_date_gregorian', '')::date, nullif(v_item ->> 'end_year', '')::integer, nullif(v_item ->> 'end_month', '')::integer, nullif(v_item ->> 'end_day', '')::integer, nullif(v_item ->> 'end_date_gregorian', '')::date, coalesce((v_item ->> 'currently_working')::boolean, false), v_index);
    v_index := v_index + 1;
  end loop;

  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'contacts', '[]'::jsonb)) loop
    insert into public.contacts (member_id, contact_type, name, relationship, phone_normalized, phone_display, sort_order)
    values (v_member_id, (v_item ->> 'contact_type')::public.contact_type, coalesce(v_item ->> 'name', ''), coalesce(v_item ->> 'relationship', ''), regexp_replace(coalesce(v_item ->> 'phone', ''), '[^0-9+]', '', 'g'), coalesce(v_item ->> 'phone', ''), coalesce((v_item ->> 'sort_order')::integer, 0));
  end loop;

  insert into public.gubae_rsvp (member_id, will_attend, family_members_count) values (v_member_id, v_will_attend, v_family_count);
  for v_item in select value from jsonb_array_elements(coalesce(p_payload -> 'custom_options', '[]'::jsonb)) loop
    insert into public.custom_option_requests (member_id, field_key, raw_value, normalized_value)
    values (v_member_id, v_item ->> 'field', btrim(v_item ->> 'raw_value'), regexp_replace(lower(btrim(v_item ->> 'raw_value')), '\\s+', ' ', 'g'));
  end loop;
  perform public.write_audit_log('member_created', 'members', v_member_id, jsonb_build_object('source', 'staff'));
  return query select v_member_id, v_reference_code, jsonb_build_object(
    'phone', coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'reference_code', m.reference_code)) from public.members m where m.deleted_at is null and m.phone_normalized = v_phone_normalized and m.id <> v_member_id), '[]'::jsonb),
    'name_birth', coalesce((select jsonb_agg(jsonb_build_object('member_id', m.id, 'reference_code', m.reference_code)) from public.members m where m.deleted_at is null and lower(m.first_name || ' ' || m.father_name || ' ' || m.grandfather_name) = lower((p_payload ->> 'first_name') || ' ' || (p_payload ->> 'father_name') || ' ' || (p_payload ->> 'grandfather_name')) and m.birth_date_gregorian = (p_payload ->> 'birth_date_gregorian')::date and m.id <> v_member_id), '[]'::jsonb));
end;
$$;

create or replace function public.super_admin_set_verification(p_member_id uuid, p_document_number text, p_membership_type text, p_status text, p_expected_version bigint)
returns public.members language plpgsql security definer set search_path = public set row_security = on as $$
declare v_member public.members;
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  update public.members set document_number = nullif(btrim(p_document_number), ''), membership_type = nullif(btrim(p_membership_type), ''), status = p_status, version = version + 1 where id = p_member_id and version = p_expected_version and deleted_at is null;
  if not found then raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying'; end if;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_verification_updated', 'members', p_member_id, jsonb_build_object('status', p_status, 'membership_type_changed', true, 'document_number_changed', true));
  return v_member;
end;
$$;

create or replace function public.super_admin_soft_delete_member(p_member_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  update public.members set deleted_at = timezone('utc', now()), deleted_by_user_id = public.current_app_user_id(), deletion_reason = p_reason, version = version + 1 where id = p_member_id and deleted_at is null;
  if not found then raise exception 'Member not found or already deleted'; end if;
  perform public.write_audit_log('member_soft_deleted', 'members', p_member_id, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.super_admin_upsert_staff(p_user_id uuid, p_display_name text, p_roles public.staff_role[])
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  insert into public.staff_profiles (user_id, display_name, active) values (p_user_id, nullif(btrim(p_display_name), ''), true)
  on conflict (user_id) do update set display_name = excluded.display_name, active = true;
  update public.user_roles set active = role = any(p_roles) where user_id = p_user_id;
  insert into public.user_roles (user_id, role, active, granted_by) select p_user_id, r, true, public.current_app_user_id() from unnest(p_roles) r on conflict (user_id, role) do update set active = true, granted_by = excluded.granted_by, granted_at = timezone('utc', now());
  perform public.write_audit_log('staff_upserted', 'staff_profiles', p_user_id, jsonb_build_object('roles', p_roles));
end;
$$;

create or replace function public.super_admin_deactivate_staff(p_user_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  if p_user_id = public.current_app_user_id() then raise exception 'A super_admin cannot deactivate their own account'; end if;
  update public.staff_profiles set active = false where user_id = p_user_id;
  if not found then raise exception 'Staff user not found'; end if;
  update public.user_roles set active = false where user_id = p_user_id;
  perform public.write_audit_log('staff_deactivated', 'staff_profiles', p_user_id, jsonb_build_object('reason', p_reason));
end;
$$;

create or replace function public.super_admin_resolve_custom_option(p_option_id uuid, p_action public.custom_option_status, p_merged_into uuid default null, p_review_note text default null)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  update public.custom_option_requests set status = p_action, merged_into_option_id = p_merged_into, review_note = p_review_note, reviewed_by_user_id = public.current_app_user_id(), reviewed_at = timezone('utc', now()) where id = p_option_id;
  if not found then raise exception 'Custom option not found'; end if;
  perform public.write_audit_log('custom_option_resolved', 'custom_option_requests', p_option_id, jsonb_build_object('status', p_action));
end;
$$;

revoke all on function public.write_audit_log(text, text, uuid, jsonb, uuid) from public, app_runtime;
grant execute on function public.register_staff_member(jsonb), public.super_admin_set_verification(uuid, text, text, text, bigint), public.super_admin_soft_delete_member(uuid, text), public.super_admin_upsert_staff(uuid, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text), public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text) to app_runtime;
-- END 003_functions.sql
-- BEGIN 004_rate_limits.sql
create table public.login_rate_limits (
  key_hash text primary key check (char_length(key_hash) = 64),
  window_started_at timestamptz not null default timezone('utc', now()),
  attempts integer not null default 0 check (attempts >= 0),
  blocked_until timestamptz
);

alter table public.login_rate_limits enable row level security;
alter table public.login_rate_limits force row level security;
revoke all on public.login_rate_limits from public, app_runtime;

create or replace function public.consume_login_rate_limit(p_key_hash text)
returns boolean
language plpgsql security definer set search_path = public set row_security = off as $$
declare v_row public.login_rate_limits; v_now timestamptz := timezone('utc', now());
begin
  if p_key_hash is null or char_length(p_key_hash) <> 64 then raise exception 'Invalid rate limit key'; end if;
  delete from public.login_rate_limits where window_started_at < v_now - interval '1 day';
  select * into v_row from public.login_rate_limits where key_hash = p_key_hash for update;
  if not found then
    insert into public.login_rate_limits (key_hash, attempts) values (p_key_hash, 1);
    return true;
  end if;
  if v_row.blocked_until is not null and v_row.blocked_until > v_now then return false; end if;
  if v_row.window_started_at < v_now - interval '15 minutes' then
    update public.login_rate_limits set window_started_at = v_now, attempts = 1, blocked_until = null where key_hash = p_key_hash;
    return true;
  end if;
  if v_row.attempts >= 3 then
    update public.login_rate_limits set blocked_until = v_now + interval '15 minutes' where key_hash = p_key_hash;
    return false;
  end if;
  update public.login_rate_limits set attempts = attempts + 1 where key_hash = p_key_hash;
  return true;
end;
$$;

grant execute on function public.consume_login_rate_limit(text) to app_runtime;
-- END 004_rate_limits.sql
-- BEGIN 005_remove_mfa_requirement.sql
alter table public.staff_profiles drop column if exists mfa_required;
-- END 005_remove_mfa_requirement.sql

-- BEGIN 006_local_auth.sql
create table public.auth_credentials (
  user_id uuid primary key references public.staff_profiles(user_id) on delete cascade,
  email text not null check (email = lower(btrim(email)) and char_length(email) between 3 and 160),
  password_hash text not null check (char_length(password_hash) between 80 and 512),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);
create unique index auth_credentials_email_idx on public.auth_credentials (email);
create table public.auth_sessions (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  user_id uuid not null references public.staff_profiles(user_id) on delete cascade,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);
create index auth_sessions_user_id_idx on public.auth_sessions (user_id);
create index auth_sessions_active_expiry_idx on public.auth_sessions (expires_at) where revoked_at is null;
create trigger auth_credentials_touch_updated_at before update on public.auth_credentials for each row execute function public.touch_updated_at();
alter table public.auth_credentials enable row level security;
alter table public.auth_credentials force row level security;
alter table public.auth_sessions enable row level security;
alter table public.auth_sessions force row level security;
revoke all on public.auth_credentials, public.auth_sessions from public, app_runtime;
create policy auth_credentials_internal_access on public.auth_credentials for all
using (current_setting('app.auth_internal', true) = '1') with check (current_setting('app.auth_internal', true) = '1');
create policy auth_sessions_internal_access on public.auth_sessions for all
using (current_setting('app.auth_internal', true) = '1') with check (current_setting('app.auth_internal', true) = '1');

create or replace function public.local_auth_lookup(p_email text)
returns table (user_id uuid, email text, password_hash text, active boolean)
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  return query
  select c.user_id, c.email, c.password_hash, sp.active from public.auth_credentials c
  join public.staff_profiles sp on sp.user_id = c.user_id where c.email = lower(btrim(p_email));
end;
$$;
create or replace function public.local_auth_create_session(p_user_id uuid, p_token_hash text, p_expires_at timestamptz)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid session token hash'; end if;
  if p_expires_at <= timezone('utc', now()) then raise exception 'Session expiry must be in the future'; end if;
  if not exists (select 1 from public.staff_profiles where user_id = p_user_id and active) then raise exception 'Active staff account required'; end if;
  insert into public.auth_sessions (token_hash, user_id, expires_at) values (p_token_hash, p_user_id, p_expires_at);
end;
$$;
create or replace function public.local_auth_get_session(p_token_hash text)
returns table (user_id uuid, email text, expires_at timestamptz)
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  return query
  select s.user_id, c.email, s.expires_at from public.auth_sessions s
  join public.auth_credentials c on c.user_id = s.user_id join public.staff_profiles sp on sp.user_id = s.user_id
  where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > timezone('utc', now()) and sp.active;
end;
$$;
create or replace function public.local_auth_revoke_session(p_token_hash text)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  update public.auth_sessions set revoked_at = coalesce(revoked_at, timezone('utc', now())) where token_hash = p_token_hash;
end;
$$;
create or replace function public.local_auth_revoke_user_sessions(p_user_id uuid)
returns integer language plpgsql security definer set search_path = public set row_security = on as $$
declare v_count integer;
begin
  perform set_config('app.auth_internal', '1', true);
  update public.auth_sessions set revoked_at = coalesce(revoked_at, timezone('utc', now())) where user_id = p_user_id and revoked_at is null;
  get diagnostics v_count = row_count; return v_count;
end;
$$;
create or replace function public.super_admin_create_staff(p_user_id uuid, p_email text, p_display_name text, p_password_hash text, p_roles public.staff_role[])
returns void language plpgsql security definer set search_path = public set row_security = on as $$
declare v_email text := lower(btrim(p_email));
begin
  perform set_config('app.auth_internal', '1', true);
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  if p_user_id is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or char_length(v_email) > 160
     or p_display_name is null or char_length(btrim(p_display_name)) = 0 or p_password_hash is null
     or char_length(p_password_hash) < 80 or char_length(p_password_hash) > 512 or p_roles is null or cardinality(p_roles) = 0 then
    raise exception 'Invalid staff account details';
  end if;
  if exists (select 1 from public.auth_credentials where email = v_email) then raise exception 'A staff account with that email already exists'; end if;
  if exists (select 1 from public.staff_profiles where user_id = p_user_id) then raise exception 'Staff user id already exists'; end if;
  insert into public.staff_profiles (user_id, display_name, active) values (p_user_id, nullif(btrim(p_display_name), ''), true);
  insert into public.auth_credentials (user_id, email, password_hash) values (p_user_id, v_email, p_password_hash);
  insert into public.user_roles (user_id, role, active, granted_by)
  select p_user_id, role, true, public.current_app_user_id() from (select distinct unnest(p_roles) as role) roles;
  perform public.write_audit_log('staff_created', 'staff_profiles', p_user_id, jsonb_build_object('email', v_email, 'roles', p_roles));
end;
$$;
create or replace function public.super_admin_deactivate_staff(p_user_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  if p_user_id = public.current_app_user_id() then raise exception 'A super_admin cannot deactivate their own account'; end if;
  update public.staff_profiles set active = false where user_id = p_user_id;
  if not found then raise exception 'Staff user not found'; end if;
  update public.user_roles set active = false where user_id = p_user_id;
  update public.auth_sessions set revoked_at = coalesce(revoked_at, timezone('utc', now())) where user_id = p_user_id and revoked_at is null;
  perform public.write_audit_log('staff_deactivated', 'staff_profiles', p_user_id, jsonb_build_object('reason', p_reason));
end;
$$;
revoke all on function public.local_auth_lookup(text), public.local_auth_create_session(uuid, text, timestamptz), public.local_auth_get_session(text), public.local_auth_revoke_session(text), public.local_auth_revoke_user_sessions(uuid), public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text) from public;
grant execute on function public.local_auth_lookup(text), public.local_auth_create_session(uuid, text, timestamptz),
  public.local_auth_get_session(text), public.local_auth_revoke_session(text), public.local_auth_revoke_user_sessions(uuid),
  public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text) to app_runtime;
-- END 006_local_auth.sql

-- BEGIN 007_local_auth_hardening.sql
create or replace function public.super_admin_deactivate_staff(p_user_id uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  if p_user_id = public.current_app_user_id() then raise exception 'A super_admin cannot deactivate their own account'; end if;
  update public.staff_profiles set active = false where user_id = p_user_id;
  if not found then raise exception 'Staff user not found'; end if;
  update public.user_roles set active = false where user_id = p_user_id;
  update public.auth_sessions set revoked_at = coalesce(revoked_at, timezone('utc', now())) where user_id = p_user_id and revoked_at is null;
  perform public.write_audit_log('staff_deactivated', 'staff_profiles', p_user_id, jsonb_build_object('reason', p_reason));
end;
$$;
revoke all on function public.local_auth_lookup(text), public.local_auth_create_session(uuid, text, timestamptz), public.local_auth_get_session(text), public.local_auth_revoke_session(text), public.local_auth_revoke_user_sessions(uuid), public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text) from public;
grant execute on function public.local_auth_lookup(text), public.local_auth_create_session(uuid, text, timestamptz), public.local_auth_get_session(text), public.local_auth_revoke_session(text), public.local_auth_revoke_user_sessions(uuid), public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text) to app_runtime;
-- END 007_local_auth_hardening.sql

-- BEGIN 008_auth_function_privileges.sql
revoke all on function public.current_app_user_id() from public;
revoke all on function public.current_user_has_role(public.staff_role) from public;
revoke all on function public.current_user_is_active_staff() from public;
revoke all on function public.current_user_is_super_admin() from public;
revoke all on function public.write_audit_log(text, text, uuid, jsonb, uuid) from public;
revoke all on function public.register_staff_member(jsonb) from public;
revoke all on function public.super_admin_set_verification(uuid, text, text, text, bigint) from public;
revoke all on function public.super_admin_soft_delete_member(uuid, text) from public;
revoke all on function public.super_admin_upsert_staff(uuid, text, public.staff_role[]) from public;
revoke all on function public.super_admin_deactivate_staff(uuid, text) from public;
revoke all on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text) from public;
revoke all on function public.prevent_audit_log_mutation() from public;
grant execute on function public.current_app_user_id(), public.current_user_has_role(public.staff_role),
  public.current_user_is_active_staff(), public.current_user_is_super_admin(), public.register_staff_member(jsonb),
  public.super_admin_set_verification(uuid, text, text, text, bigint), public.super_admin_soft_delete_member(uuid, text),
  public.super_admin_upsert_staff(uuid, text, public.staff_role[]), public.super_admin_deactivate_staff(uuid, text),
  public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text) to app_runtime;
-- END 008_auth_function_privileges.sql

-- BEGIN 009_rate_limit_function_privileges.sql
revoke all on function public.consume_login_rate_limit(text) from public;
grant execute on function public.consume_login_rate_limit(text) to app_runtime;
-- END 009_rate_limit_function_privileges.sql

-- BEGIN 012_registration_address_hierarchy_function.sql
create policy addresses_creator_update on public.addresses for update
using (
  public.current_user_is_active_staff()
  and exists (
    select 1 from public.members m
    where m.id = member_id
      and m.created_by_user_id = public.current_app_user_id()
      and m.deleted_at is null
  )
)
with check (
  public.current_user_is_active_staff()
  and exists (
    select 1 from public.members m
    where m.id = member_id
      and m.created_by_user_id = public.current_app_user_id()
      and m.deleted_at is null
  )
);

create or replace function public.set_registration_address_hierarchy(
  p_member_id uuid,
  p_region text,
  p_zone text,
  p_location_id text
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
begin
  if not public.current_user_is_active_staff() then
    raise exception using errcode = '42501', message = 'Active staff role required';
  end if;
  if p_region is null or char_length(btrim(p_region)) > 80 then
    raise exception 'Registration region is invalid';
  end if;
  if p_zone is null or char_length(btrim(p_zone)) > 80 then
    raise exception 'Registration zone is invalid';
  end if;
  if p_location_id is null or char_length(btrim(p_location_id)) > 40 then
    raise exception 'Registration location is invalid';
  end if;
  if not exists (
    select 1 from public.members
    where id = p_member_id
      and created_by_user_id = public.current_app_user_id()
      and deleted_at is null
  ) then
    raise exception 'Registration member is not available';
  end if;

  update public.addresses
     set region = btrim(p_region), zone = btrim(p_zone), location_id = btrim(p_location_id)
   where member_id = p_member_id;
  if not found then
    raise exception 'Registration address not found';
  end if;
end;
$$;

revoke all on function public.set_registration_address_hierarchy(uuid, text, text, text) from public;
grant execute on function public.set_registration_address_hierarchy(uuid, text, text, text) to app_runtime;
-- END 012_registration_address_hierarchy_function.sql

-- BEGIN 013_member_directory.sql
create or replace function public.staff_update_member(
  p_member_id uuid,
  p_expected_version bigint,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_address public.addresses;
  v_contact jsonb;
begin
  if not public.current_user_is_active_staff() then
    raise exception using errcode = '42501', message = 'Active staff role required';
  end if;
  if p_expected_version is null or p_expected_version < 1 or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Member update is invalid';
  end if;

  update public.members
     set first_name = btrim(p_payload #>> '{account,name}'),
         father_name = btrim(p_payload #>> '{account,fatherName}'),
         email = nullif(lower(btrim(p_payload #>> '{account,email}')), ''),
         phone_display = btrim(p_payload #>> '{account,phone}'),
         phone_normalized = regexp_replace(p_payload #>> '{account,phone}', '[^0-9+]', '', 'g'),
         grandfather_name = btrim(p_payload #>> '{personal,grandfatherName}'),
         rank = coalesce(p_payload #>> '{personal,rank}', ''),
         mother_full_name = btrim(p_payload #>> '{personal,motherFullName}'),
         birth_ec_year = (p_payload #>> '{personal,birthDate,year}')::integer,
         birth_ec_month = (p_payload #>> '{personal,birthDate,month}')::integer,
         birth_ec_day = (p_payload #>> '{personal,birthDate,day}')::integer,
         birth_date_gregorian = (p_payload #>> '{personal,birthDateGregorian}')::date,
         baptism_name = coalesce(p_payload #>> '{personal,baptismName}', ''),
         baptism_church = coalesce(p_payload #>> '{personal,baptismChurch}', ''),
         registration_ec_year = (p_payload #>> '{personal,registrationDate,year}')::integer,
         registration_ec_month = (p_payload #>> '{personal,registrationDate,month}')::integer,
         registration_ec_day = (p_payload #>> '{personal,registrationDate,day}')::integer,
         registration_date_gregorian = (p_payload #>> '{personal,registrationDateGregorian}')::date,
         gender = btrim(p_payload #>> '{personal,gender}'),
         marital_status = btrim(p_payload #>> '{personal,maritalStatus}'),
         registration_type = btrim(p_payload #>> '{personal,registrationType}'),
         version = version + 1
   where id = p_member_id and version = p_expected_version and deleted_at is null;
  if not found then
    raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying';
  end if;

  select * into v_address from public.addresses where member_id = p_member_id for update;
  if not found then raise exception 'Member address not found'; end if;
  update public.addresses
     set country = btrim(p_payload #>> '{address,country}'),
         region = btrim(coalesce(p_payload #>> '{address,region}', '')),
         zone = btrim(coalesce(p_payload #>> '{address,zone}', '')),
         location_id = case
           when v_address.country is distinct from btrim(p_payload #>> '{address,country}')
             or v_address.region is distinct from btrim(coalesce(p_payload #>> '{address,region}', ''))
             or v_address.zone is distinct from btrim(coalesce(p_payload #>> '{address,zone}', ''))
             or v_address.city is distinct from btrim(p_payload #>> '{address,city}')
             or v_address.sub_city is distinct from btrim(p_payload #>> '{address,subCity}') then ''
           else v_address.location_id end,
         city = btrim(p_payload #>> '{address,city}'),
         city_unverified = case when v_address.city is distinct from btrim(p_payload #>> '{address,city}') then false else v_address.city_unverified end,
         sub_city = btrim(coalesce(p_payload #>> '{address,subCity}', '')),
         sub_city_unverified = case when v_address.sub_city is distinct from btrim(coalesce(p_payload #>> '{address,subCity}', '')) then false else v_address.sub_city_unverified end,
         woreda = btrim(coalesce(p_payload #>> '{address,woreda}', '')),
         sefer = btrim(coalesce(p_payload #>> '{address,sefer}', '')),
         house_number = btrim(coalesce(p_payload #>> '{address,houseNumber}', '')),
         secondary_phone_normalized = nullif(regexp_replace(coalesce(p_payload #>> '{address,secondaryPhone}', ''), '[^0-9+]', '', 'g'), ''),
         secondary_phone_display = nullif(btrim(coalesce(p_payload #>> '{address,secondaryPhone}', '')), ''),
         version = version + 1
   where member_id = p_member_id;

  delete from public.contacts where member_id = p_member_id and contact_type in ('confessor', 'emergency');
  for v_contact in
    select value from jsonb_array_elements(jsonb_build_array(
      jsonb_build_object('kind', 'confessor', 'name', p_payload #>> '{personal,confessorName}', 'relationship', 'Confessor', 'phone', p_payload #>> '{personal,confessorPhone}'),
      jsonb_build_object('kind', 'emergency', 'name', p_payload #>> '{personal,emergencyName}', 'relationship', p_payload #>> '{personal,emergencyRelationship}', 'phone', p_payload #>> '{personal,emergencyPhone}')
    ))
  loop
    if coalesce(btrim(v_contact ->> 'name'), '') <> '' or coalesce(btrim(v_contact ->> 'phone'), '') <> '' then
      insert into public.contacts (member_id, contact_type, name, relationship, phone_normalized, phone_display, sort_order)
      values (p_member_id, (v_contact ->> 'kind')::public.contact_type, coalesce(v_contact ->> 'name', ''), coalesce(v_contact ->> 'relationship', ''),
        nullif(regexp_replace(coalesce(v_contact ->> 'phone', ''), '[^0-9+]', '', 'g'), ''), coalesce(nullif(btrim(v_contact ->> 'phone'), ''), ''), 0);
    end if;
  end loop;

  update public.gubae_rsvp
     set will_attend = (p_payload #>> '{gubae,willAttend}')::public.gubae_attendance,
         family_members_count = case when p_payload #>> '{gubae,willAttend}' = 'no' then 0 else (p_payload #>> '{gubae,familyMembersCount}')::integer end,
         version = version + 1
   where member_id = p_member_id;
  if not found then raise exception 'Member Gubae record not found'; end if;

  perform public.write_audit_log('member_details_updated', 'members', p_member_id,
    jsonb_build_object('sections', jsonb_build_array('account', 'personal', 'address', 'gubae')));
end;
$$;

alter table public.contacts alter column phone_normalized drop not null;
alter table public.contacts drop constraint if exists contacts_phone_normalized_check;
alter table public.contacts add constraint contacts_phone_normalized_check
  check (phone_normalized is null or char_length(phone_normalized) between 10 and 24);

alter table public.members drop constraint if exists members_source_check;
alter table public.members add constraint members_source_check check (source = 'staff');

create policy members_staff_update_active on public.members for update
using (public.current_user_is_active_staff() and deleted_at is null)
with check (public.current_user_is_active_staff() and deleted_at is null);

create policy addresses_staff_update_active on public.addresses for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy education_staff_update_active on public.education for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy spiritual_staff_update_active on public.spiritual_education for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy contacts_staff_mutate_active on public.contacts for all
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy gubae_staff_update_active on public.gubae_rsvp for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy custom_options_super_admin_update on public.custom_option_requests for update
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());

create or replace function public.super_admin_set_verification(
  p_member_id uuid, p_document_number text, p_membership_type text, p_status text, p_expected_version bigint
)
returns public.members
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare v_member public.members;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_status not in ('Active', 'Inactive') or char_length(coalesce(p_document_number, '')) > 40 or char_length(coalesce(p_membership_type, '')) > 120 then
    raise exception 'Member verification values are invalid';
  end if;
  update public.members
     set document_number = nullif(btrim(p_document_number), ''),
         membership_type = nullif(btrim(p_membership_type), ''),
         status = p_status,
         version = version + 1
   where id = p_member_id and version = p_expected_version and deleted_at is null;
  if not found then
    raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying';
  end if;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_verification_updated', 'members', p_member_id,
    jsonb_build_object('status', p_status, 'membership_type_changed', true, 'document_number_changed', true));
  return v_member;
end;
$$;

create or replace function public.super_admin_resolve_custom_option(
  p_option_id uuid, p_action public.custom_option_status, p_merged_into text default null, p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_option public.custom_option_requests;
  v_category text;
  v_target_id uuid;
  v_target text;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_action not in ('approved', 'merged', 'rejected') or char_length(coalesce(p_review_note, '')) > 200 then
    raise exception 'Custom option action is invalid';
  end if;
  select * into v_option from public.custom_option_requests where id = p_option_id for update;
  if not found then raise exception 'Custom option not found'; end if;
  if v_option.status <> 'unverified' then raise exception 'Custom option was already reviewed'; end if;

  v_category := case v_option.field_key
    when 'educationField' then 'education_field'
    when 'educationInstitution' then 'education_institution'
    when 'spiritualEducation' then 'spiritual_education'
    when 'spiritualPlace' then 'spiritual_place'
    when 'spiritualTeacher' then 'spiritual_teacher'
    when 'city' then 'city'
    when 'subCity' then 'sub_city'
    else null end;
  if v_category is null then raise exception 'Custom option category is invalid'; end if;

  if p_action = 'approved' then
    v_target := v_option.normalized_value;
  elsif p_action = 'merged' then
    v_target := nullif(btrim(p_merged_into), '');
    if v_target is null or lower(v_target) = lower(v_option.normalized_value) then
      raise exception 'Merge target is invalid';
    end if;
  else
    v_target := null;
  end if;

  if v_target is not null then
    insert into public.reference_options (category, code, label_am, label_en, active)
    values (v_category, lower(v_target), v_target, v_target, true)
    on conflict (category, code) do update set active = true
    returning id into v_target_id;
  end if;

  update public.custom_option_requests
     set status = p_action, merged_into_option_id = v_target_id,
         review_note = nullif(btrim(p_review_note), ''), reviewed_by_user_id = public.current_app_user_id(),
         reviewed_at = timezone('utc', now())
   where id = p_option_id;

  if p_action = 'rejected' then v_target := ''; end if;
  if v_target is not null then
    if v_option.field_key = 'city' then
      update public.addresses set city = v_target, city_unverified = false, version = version + 1
       where member_id = v_option.member_id and lower(city) = lower(v_option.raw_value);
    elsif v_option.field_key = 'subCity' then
      update public.addresses set sub_city = v_target, sub_city_unverified = false, version = version + 1
       where member_id = v_option.member_id and lower(sub_city) = lower(v_option.raw_value);
    elsif v_option.field_key = 'educationField' then
      update public.education set field = v_target, field_unverified = false where member_id = v_option.member_id and lower(field) = lower(v_option.raw_value);
    elsif v_option.field_key = 'educationInstitution' then
      update public.education set institution = v_target, institution_unverified = false where member_id = v_option.member_id and lower(institution) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualEducation' then
      update public.spiritual_education set spiritual_education = v_target, spiritual_education_unverified = false where member_id = v_option.member_id and lower(spiritual_education) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualPlace' then
      update public.spiritual_education set place = v_target, place_unverified = false where member_id = v_option.member_id and lower(place) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualTeacher' then
      update public.spiritual_education set granted_by = v_target, granted_by_unverified = false where member_id = v_option.member_id and lower(granted_by) = lower(v_option.raw_value);
    end if;
    update public.members set version = version + 1 where id = v_option.member_id and deleted_at is null;
  end if;

  perform public.write_audit_log('custom_option_resolved', 'custom_option_requests', p_option_id,
    jsonb_build_object('status', p_action, 'field', v_option.field_key));
end;
$$;

revoke all on function public.staff_update_member(uuid, bigint, jsonb) from public;
revoke all on function public.super_admin_set_verification(uuid, text, text, text, bigint) from public;
revoke all on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) from public;
grant execute on function public.staff_update_member(uuid, bigint, jsonb) to app_runtime;
grant execute on function public.super_admin_set_verification(uuid, text, text, text, bigint) to app_runtime;
grant execute on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) to app_runtime;
-- END 013_member_directory.sql

-- BEGIN 014_runtime_member_privileges.sql
-- Keep the application login on the inherited function-only runtime grant.
-- Some production setups granted broad table rights directly to this login.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'app_runtime_login') then
    execute 'revoke all privileges on all tables in schema public from app_runtime_login';
    execute 'revoke all privileges on all sequences in schema public from app_runtime_login';
  end if;
end;
$$;

-- Remove the older UUID overload. The current API accepts a validated text
-- merge target, so keeping both overloads needlessly expands the callable API.
revoke all on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text) from public, app_runtime;
drop function if exists public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text);

create or replace function public.super_admin_resolve_custom_option(
  p_option_id uuid, p_action public.custom_option_status, p_merged_into text default null, p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_option public.custom_option_requests;
  v_category text;
  v_target_id uuid;
  v_target text;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_action not in ('approved', 'merged', 'rejected') or char_length(coalesce(p_review_note, '')) > 200 then
    raise exception 'Custom option action is invalid';
  end if;
  select * into v_option from public.custom_option_requests where id = p_option_id for update;
  if not found then raise exception 'Custom option not found'; end if;
  if v_option.status <> 'unverified' then raise exception 'Custom option was already reviewed'; end if;

  v_category := case v_option.field_key
    when 'educationField' then 'education_field'
    when 'educationInstitution' then 'education_institution'
    when 'spiritualEducation' then 'spiritual_education'
    when 'spiritualPlace' then 'spiritual_place'
    when 'spiritualTeacher' then 'spiritual_teacher'
    when 'city' then 'city'
    when 'subCity' then 'sub_city'
    else null end;
  if v_category is null then raise exception 'Custom option category is invalid'; end if;

  if p_action = 'approved' then
    v_target := v_option.raw_value;
  elsif p_action = 'merged' then
    v_target := nullif(btrim(p_merged_into), '');
    if v_target is null or lower(v_target) = lower(v_option.normalized_value) then
      raise exception 'Merge target is invalid';
    end if;
  else
    v_target := null;
  end if;

  if v_target is not null then
    insert into public.reference_options (category, code, label_am, label_en, active)
    values (v_category, lower(v_target), v_target, v_target, true)
    on conflict (category, code) do update set active = true
    returning id into v_target_id;
  end if;

  update public.custom_option_requests
     set status = p_action, merged_into_option_id = v_target_id,
         review_note = nullif(btrim(p_review_note), ''), reviewed_by_user_id = public.current_app_user_id(),
         reviewed_at = timezone('utc', now())
   where id = p_option_id;

  if v_target is not null then
    if v_option.field_key = 'city' then
      update public.addresses set city = v_target, city_unverified = false, version = version + 1
       where member_id = v_option.member_id and lower(city) = lower(v_option.raw_value);
    elsif v_option.field_key = 'subCity' then
      update public.addresses set sub_city = v_target, sub_city_unverified = false, version = version + 1
       where member_id = v_option.member_id and lower(sub_city) = lower(v_option.raw_value);
    elsif v_option.field_key = 'educationField' then
      update public.education set field = v_target, field_unverified = false where member_id = v_option.member_id and lower(field) = lower(v_option.raw_value);
    elsif v_option.field_key = 'educationInstitution' then
      update public.education set institution = v_target, institution_unverified = false where member_id = v_option.member_id and lower(institution) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualEducation' then
      update public.spiritual_education set spiritual_education = v_target, spiritual_education_unverified = false where member_id = v_option.member_id and lower(spiritual_education) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualPlace' then
      update public.spiritual_education set place = v_target, place_unverified = false where member_id = v_option.member_id and lower(place) = lower(v_option.raw_value);
    elsif v_option.field_key = 'spiritualTeacher' then
      update public.spiritual_education set granted_by = v_target, granted_by_unverified = false where member_id = v_option.member_id and lower(granted_by) = lower(v_option.raw_value);
    end if;
    update public.members set version = version + 1 where id = v_option.member_id and deleted_at is null;
  end if;

  perform public.write_audit_log('custom_option_resolved', 'custom_option_requests', p_option_id,
    jsonb_build_object('status', p_action, 'field', v_option.field_key));
end;
$$;

revoke all on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) from public;
grant execute on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) to app_runtime;

-- END 014_runtime_member_privileges.sql
-- BEGIN 016_member_trash_and_status.sql
create policy members_super_admin_read_deleted on public.members for select
using (public.current_user_is_super_admin() and deleted_at is not null);

create policy members_super_admin_delete_trashed on public.members for delete
using (public.current_user_is_super_admin() and deleted_at is not null);

create policy member_files_super_admin_read_deleted on public.member_files for select
using (public.current_user_is_super_admin() and exists (
  select 1 from public.members m where m.id = member_id and m.deleted_at is not null
));

create index if not exists members_trash_idx on public.members (deleted_at desc, id)
where deleted_at is not null;

create or replace function public.super_admin_set_status(
  p_member_id uuid, p_status text, p_expected_version bigint
)
returns public.members
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_member public.members;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_status not in ('Active', 'Inactive') or p_expected_version is null or p_expected_version < 1 then
    raise exception 'Member status is invalid';
  end if;

  update public.members
     set status = p_status, version = version + 1
   where id = p_member_id and version = p_expected_version and deleted_at is null
   returning * into v_member;
  if not found then
    raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying';
  end if;

  perform public.write_audit_log('member_status_updated', 'members', p_member_id,
    jsonb_build_object('status', p_status));
  return v_member;
end;
$$;

create or replace function public.super_admin_restore_member(p_member_id uuid)
returns public.members
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_member public.members;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;

  update public.members
     set deleted_at = null, deleted_by_user_id = null, deletion_reason = null, version = version + 1
   where id = p_member_id and deleted_at is not null
   returning * into v_member;
  if not found then raise exception 'Member not found in trash'; end if;

  perform public.write_audit_log('member_restored', 'members', p_member_id, '{}'::jsonb);
  return v_member;
end;
$$;

create or replace function public.super_admin_get_member_storage_objects(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_files jsonb;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  perform 1 from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_name, 'path', storage_path)), '[]'::jsonb)
    into v_files
    from public.member_files where member_id = p_member_id;
  return v_files;
end;
$$;

create or replace function public.super_admin_permanently_delete_member(p_member_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_files jsonb;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;

  perform 1 from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_name, 'path', storage_path)), '[]'::jsonb)
    into v_files
    from public.member_files where member_id = p_member_id;

  perform public.write_audit_log('member_permanently_deleted', 'members', p_member_id,
    jsonb_build_object('storage_object_count', jsonb_array_length(v_files)));
  delete from public.members where id = p_member_id and deleted_at is not null;
  if not found then raise exception 'Member not found in trash'; end if;
  return v_files;
end;
$$;

revoke all on function public.super_admin_set_status(uuid, text, bigint), public.super_admin_restore_member(uuid), public.super_admin_get_member_storage_objects(uuid), public.super_admin_permanently_delete_member(uuid) from public;
grant execute on function public.super_admin_set_status(uuid, text, bigint), public.super_admin_restore_member(uuid), public.super_admin_get_member_storage_objects(uuid), public.super_admin_permanently_delete_member(uuid) to app_runtime;
-- END 016_member_trash_and_status.sql
-- BEGIN 018_permanent_delete_audit_hardening.sql
revoke all on function public.super_admin_permanently_delete_member(uuid) from public;
grant execute on function public.super_admin_permanently_delete_member(uuid) to app_runtime;
-- END 018_permanent_delete_audit_hardening.sql
-- BEGIN 019_purge_state_and_contract_cleanup.sql
alter table public.members
  add column if not exists purge_started_at timestamptz,
  add column if not exists purge_started_by_user_id uuid references public.staff_profiles(user_id) on delete set null,
  add column if not exists purge_request_id uuid unique,
  add column if not exists purge_storage_objects jsonb not null default '[]'::jsonb;

drop function if exists public.super_admin_get_member_storage_objects(uuid);
drop function if exists public.super_admin_permanently_delete_member(uuid);
revoke all on function public.super_admin_set_verification(uuid, text, text, text, bigint) from public, app_runtime;
drop function if exists public.super_admin_set_verification(uuid, text, text, text, bigint);

create or replace function public.super_admin_begin_member_purge(p_member_id uuid)
returns jsonb language plpgsql security definer set search_path = public set row_security = on as $$
declare v_member public.members; v_files jsonb;
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  select * into v_member from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;
  if v_member.purge_started_at is not null then return jsonb_build_object('request_id', v_member.purge_request_id, 'objects', v_member.purge_storage_objects); end if;
  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_name, 'path', storage_path)), '[]'::jsonb) into v_files from public.member_files where member_id = p_member_id;
  update public.members set purge_started_at = timezone('utc', now()), purge_started_by_user_id = public.current_app_user_id(), purge_request_id = gen_random_uuid(), purge_storage_objects = v_files, version = version + 1 where id = p_member_id;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_purge_started', 'members', p_member_id, jsonb_build_object('storage_object_count', jsonb_array_length(v_files)));
  return jsonb_build_object('request_id', v_member.purge_request_id, 'objects', v_files);
end; $$;

create or replace function public.super_admin_record_purge_failure(p_member_id uuid, p_request_id uuid, p_remaining_objects jsonb)
returns void language plpgsql security definer set search_path = public set row_security = on as $$
declare v_count integer;
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  if jsonb_typeof(p_remaining_objects) <> 'array' then raise exception 'Purge manifest is invalid'; end if;
  v_count := jsonb_array_length(p_remaining_objects);
  update public.members set purge_storage_objects = p_remaining_objects, version = version + 1 where id = p_member_id and deleted_at is not null and purge_request_id = p_request_id and purge_started_at is not null;
  if not found then raise exception 'Member purge request is no longer active'; end if;
  perform public.write_audit_log('member_purge_failed', 'members', p_member_id, jsonb_build_object('remaining_storage_object_count', v_count));
end; $$;

create or replace function public.super_admin_restore_member(p_member_id uuid)
returns public.members language plpgsql security definer set search_path = public set row_security = on as $$
declare v_member public.members;
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  select * into v_member from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;
  if v_member.purge_started_at is not null then raise exception 'Member purge is in progress'; end if;
  update public.members set deleted_at = null, deleted_by_user_id = null, deletion_reason = null, version = version + 1 where id = p_member_id;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_restored', 'members', p_member_id, '{}'::jsonb);
  return v_member;
end; $$;

create or replace function public.super_admin_permanently_delete_member(p_member_id uuid, p_request_id uuid)
returns jsonb language plpgsql security definer set search_path = public set row_security = on as $$
declare v_files jsonb;
begin
  if not public.current_user_is_super_admin() then raise exception using errcode = '42501', message = 'super_admin role required'; end if;
  select purge_storage_objects into v_files from public.members where id = p_member_id and deleted_at is not null and purge_started_at is not null and purge_request_id = p_request_id for update;
  if not found then raise exception 'Member purge request is invalid'; end if;
  if jsonb_array_length(v_files) <> 0 then raise exception 'Member storage cleanup is incomplete'; end if;
  perform public.write_audit_log('member_permanently_deleted', 'members', p_member_id, jsonb_build_object('storage_object_count', 0));
  delete from public.members where id = p_member_id and deleted_at is not null and purge_request_id = p_request_id;
  if not found then raise exception 'Member purge request is invalid'; end if;
  return '[]'::jsonb;
end; $$;

revoke all on function public.super_admin_begin_member_purge(uuid), public.super_admin_record_purge_failure(uuid, uuid, jsonb), public.super_admin_restore_member(uuid), public.super_admin_permanently_delete_member(uuid, uuid) from public;
grant execute on function public.super_admin_begin_member_purge(uuid), public.super_admin_record_purge_failure(uuid, uuid, jsonb), public.super_admin_restore_member(uuid), public.super_admin_permanently_delete_member(uuid, uuid) to app_runtime;
-- END 019_purge_state_and_contract_cleanup.sql
commit;

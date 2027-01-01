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
  source text not null default 'staff' check (source in ('staff', 'seed')),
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
  country text not null check (char_length(country) <= 80), city text not null check (char_length(city) <= 120),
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

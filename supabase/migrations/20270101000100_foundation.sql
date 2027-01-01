create extension if not exists pgcrypto;

create type public.staff_role as enum ('super_admin', 'data_entry');

create table public.roles (
  code public.staff_role primary key,
  description text not null,
  created_at timestamptz not null default timezone('utc', now())
);

insert into public.roles (code, description)
values
  ('super_admin', 'Full administration, verification, export, and soft-delete access'),
  ('data_entry', 'Member entry and read access without privileged administration')
on conflict (code) do nothing;

create table public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete restrict,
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
  granted_by uuid references auth.users(id) on delete set null,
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

create index reference_options_category_idx
  on public.reference_options (category, active, sort_order, label_en);

insert into public.reference_options (category, code, label_am, label_en, sort_order)
values
  ('status', 'active', 'Active', 'Active', 1),
  ('status', 'inactive', 'Inactive', 'Inactive', 2)
on conflict (category, code) do nothing;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create trigger staff_profiles_touch_updated_at
before update on public.staff_profiles
for each row execute function public.touch_updated_at();

create trigger reference_options_touch_updated_at
before update on public.reference_options
for each row execute function public.touch_updated_at();

create or replace function public.is_valid_ethiopian_date(
  p_year integer,
  p_month integer,
  p_day integer
)
returns boolean
language sql
immutable
as $$
  select p_year between 1900 and 2100
    and p_month between 1 and 13
    and p_day between 1 and case
      when p_month = 13 then case when mod(p_year, 4) = 3 then 6 else 5 end
      else 30
    end;
$$;

create or replace function public.ethiopian_to_gregorian(
  p_year integer,
  p_month integer,
  p_day integer
)
returns date
language plpgsql
immutable
as $$
declare
  epoch_jdn integer := 1723856;
  jdn integer;
  r integer;
  n integer;
  r2 integer;
  i integer;
  r3 integer;
  j integer;
  l integer;
  g_day integer;
  g_month integer;
  g_year integer;
begin
  if not public.is_valid_ethiopian_date(p_year, p_month, p_day) then
    raise exception 'Invalid Ethiopian date: %-%-%', p_year, p_month, p_day;
  end if;

  jdn := epoch_jdn + 365 + 365 * (p_year - 1) + floor(p_year / 4.0)::integer
    + 30 * (p_month - 1) + (p_day - 1);
  r := jdn + 68569;
  n := floor((4 * r) / 146097.0)::integer;
  r2 := r - floor((146097 * n + 3) / 4.0)::integer;
  i := floor((4000 * (r2 + 1)) / 1461001.0)::integer;
  r3 := r2 - floor((1461 * i) / 4.0)::integer + 31;
  j := floor((80 * r3) / 2447.0)::integer;
  g_day := r3 - floor((2447 * j) / 80.0)::integer;
  l := floor(j / 11.0)::integer;
  g_month := j + 2 - 12 * l;
  g_year := 100 * (n - 49) + i + l;
  return make_date(g_year, g_month, g_day);
end;
$$;


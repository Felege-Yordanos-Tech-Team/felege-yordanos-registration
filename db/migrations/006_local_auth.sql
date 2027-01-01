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

create trigger auth_credentials_touch_updated_at
before update on public.auth_credentials for each row execute function public.touch_updated_at();

alter table public.auth_credentials enable row level security;
alter table public.auth_credentials force row level security;
alter table public.auth_sessions enable row level security;
alter table public.auth_sessions force row level security;

revoke all on public.auth_credentials, public.auth_sessions from public, app_runtime;

create policy auth_credentials_internal_access on public.auth_credentials for all
using (current_setting('app.auth_internal', true) = '1')
with check (current_setting('app.auth_internal', true) = '1');

create policy auth_sessions_internal_access on public.auth_sessions for all
using (current_setting('app.auth_internal', true) = '1')
with check (current_setting('app.auth_internal', true) = '1');

create or replace function public.local_auth_lookup(p_email text)
returns table (user_id uuid, email text, password_hash text, active boolean)
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  return query
  select c.user_id, c.email, c.password_hash, sp.active
    from public.auth_credentials c
    join public.staff_profiles sp on sp.user_id = c.user_id
   where c.email = lower(btrim(p_email));
end;
$$;

create or replace function public.local_auth_create_session(p_user_id uuid, p_token_hash text, p_expires_at timestamptz)
returns void
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  if p_token_hash is null or p_token_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid session token hash';
  end if;
  if p_expires_at <= timezone('utc', now()) then
    raise exception 'Session expiry must be in the future';
  end if;
  if not exists (select 1 from public.staff_profiles where user_id = p_user_id and active) then
    raise exception 'Active staff account required';
  end if;
  insert into public.auth_sessions (token_hash, user_id, expires_at)
  values (p_token_hash, p_user_id, p_expires_at);
end;
$$;

create or replace function public.local_auth_get_session(p_token_hash text)
returns table (user_id uuid, email text, expires_at timestamptz)
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  return query
  select s.user_id, c.email, s.expires_at
    from public.auth_sessions s
    join public.auth_credentials c on c.user_id = s.user_id
    join public.staff_profiles sp on sp.user_id = s.user_id
   where s.token_hash = p_token_hash
     and s.revoked_at is null
     and s.expires_at > timezone('utc', now())
     and sp.active;
end;
$$;

create or replace function public.local_auth_revoke_session(p_token_hash text)
returns void
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  update public.auth_sessions
     set revoked_at = coalesce(revoked_at, timezone('utc', now()))
   where token_hash = p_token_hash;
end;
$$;

create or replace function public.local_auth_revoke_user_sessions(p_user_id uuid)
returns integer
language plpgsql security definer set search_path = public set row_security = on as $$
declare
  v_count integer;
begin
  perform set_config('app.auth_internal', '1', true);
  update public.auth_sessions
     set revoked_at = coalesce(revoked_at, timezone('utc', now()))
   where user_id = p_user_id and revoked_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

create or replace function public.super_admin_create_staff(
  p_user_id uuid,
  p_email text,
  p_display_name text,
  p_password_hash text,
  p_roles public.staff_role[]
)
returns void
language plpgsql security definer set search_path = public set row_security = on as $$
declare
  v_email text := lower(btrim(p_email));
begin
  perform set_config('app.auth_internal', '1', true);
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_user_id is null or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
     or char_length(v_email) > 160 or p_display_name is null or char_length(btrim(p_display_name)) = 0
     or p_password_hash is null or char_length(p_password_hash) < 80 or char_length(p_password_hash) > 512
     or p_roles is null or cardinality(p_roles) = 0 then
    raise exception 'Invalid staff account details';
  end if;
  if exists (select 1 from public.auth_credentials where email = v_email) then
    raise exception 'A staff account with that email already exists';
  end if;
  if exists (select 1 from public.staff_profiles where user_id = p_user_id) then
    raise exception 'Staff user id already exists';
  end if;

  insert into public.staff_profiles (user_id, display_name, active)
  values (p_user_id, nullif(btrim(p_display_name), ''), true);
  insert into public.auth_credentials (user_id, email, password_hash)
  values (p_user_id, v_email, p_password_hash);
  insert into public.user_roles (user_id, role, active, granted_by)
  select p_user_id, role, true, public.current_app_user_id()
    from (select distinct unnest(p_roles) as role) roles;
  perform public.write_audit_log('staff_created', 'staff_profiles', p_user_id,
    jsonb_build_object('email', v_email, 'roles', p_roles));
end;
$$;

create or replace function public.super_admin_deactivate_staff(p_user_id uuid, p_reason text default null)
returns void
language plpgsql security definer set search_path = public set row_security = on as $$
begin
  perform set_config('app.auth_internal', '1', true);
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_user_id = public.current_app_user_id() then
    raise exception 'A super_admin cannot deactivate their own account';
  end if;
  update public.staff_profiles set active = false where user_id = p_user_id;
  if not found then raise exception 'Staff user not found'; end if;
  update public.user_roles set active = false where user_id = p_user_id;
  update public.auth_sessions set revoked_at = coalesce(revoked_at, timezone('utc', now()))
   where user_id = p_user_id and revoked_at is null;
  perform public.write_audit_log('staff_deactivated', 'staff_profiles', p_user_id, jsonb_build_object('reason', p_reason));
end;
$$;

revoke all on function public.local_auth_lookup(text),
  public.local_auth_create_session(uuid, text, timestamptz),
  public.local_auth_get_session(text),
  public.local_auth_revoke_session(text),
  public.local_auth_revoke_user_sessions(uuid),
  public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]),
  public.super_admin_deactivate_staff(uuid, text)
from public;

grant execute on function public.local_auth_lookup(text),
  public.local_auth_create_session(uuid, text, timestamptz),
  public.local_auth_get_session(text),
  public.local_auth_revoke_session(text),
  public.local_auth_revoke_user_sessions(uuid),
  public.super_admin_create_staff(uuid, text, text, text, public.staff_role[]),
  public.super_admin_deactivate_staff(uuid, text) to app_runtime;

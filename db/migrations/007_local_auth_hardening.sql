-- Harden local auth function privileges and make deactivation revoke sessions atomically.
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

-- Remove PUBLIC execution from the legacy security-definer application functions.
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

grant execute on function public.current_app_user_id() to app_runtime;
grant execute on function public.current_user_has_role(public.staff_role) to app_runtime;
grant execute on function public.current_user_is_active_staff() to app_runtime;
grant execute on function public.current_user_is_super_admin() to app_runtime;
grant execute on function public.register_staff_member(jsonb) to app_runtime;
grant execute on function public.super_admin_set_verification(uuid, text, text, text, bigint) to app_runtime;
grant execute on function public.super_admin_soft_delete_member(uuid, text) to app_runtime;
grant execute on function public.super_admin_upsert_staff(uuid, text, public.staff_role[]) to app_runtime;
grant execute on function public.super_admin_deactivate_staff(uuid, text) to app_runtime;
grant execute on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, uuid, text) to app_runtime;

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

revoke all on function public.super_admin_permanently_delete_member(uuid) from public;
grant execute on function public.super_admin_permanently_delete_member(uuid) to app_runtime;

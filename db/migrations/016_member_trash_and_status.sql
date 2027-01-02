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
    jsonb_build_object('storage_objects', v_files));
  delete from public.members where id = p_member_id and deleted_at is not null;
  if not found then raise exception 'Member not found in trash'; end if;
  return v_files;
end;
$$;

revoke all on function public.super_admin_set_status(uuid, text, bigint), public.super_admin_restore_member(uuid), public.super_admin_get_member_storage_objects(uuid), public.super_admin_permanently_delete_member(uuid) from public;
grant execute on function public.super_admin_set_status(uuid, text, bigint), public.super_admin_restore_member(uuid), public.super_admin_get_member_storage_objects(uuid), public.super_admin_permanently_delete_member(uuid) to app_runtime;

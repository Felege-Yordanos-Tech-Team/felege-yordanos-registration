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
returns jsonb
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_member public.members;
  v_files jsonb;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  select * into v_member from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;
  if v_member.purge_started_at is not null then
    return jsonb_build_object('request_id', v_member.purge_request_id, 'objects', v_member.purge_storage_objects);
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('bucket', bucket_name, 'path', storage_path)), '[]'::jsonb)
    into v_files from public.member_files where member_id = p_member_id;
  update public.members
     set purge_started_at = timezone('utc', now()), purge_started_by_user_id = public.current_app_user_id(),
         purge_request_id = gen_random_uuid(), purge_storage_objects = v_files, version = version + 1
   where id = p_member_id;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_purge_started', 'members', p_member_id,
    jsonb_build_object('storage_object_count', jsonb_array_length(v_files)));
  return jsonb_build_object('request_id', v_member.purge_request_id, 'objects', v_files);
end;
$$;

create or replace function public.super_admin_record_purge_failure(
  p_member_id uuid, p_request_id uuid, p_remaining_objects jsonb
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_count integer;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if jsonb_typeof(p_remaining_objects) <> 'array' then raise exception 'Purge manifest is invalid'; end if;
  v_count := jsonb_array_length(p_remaining_objects);
  update public.members
     set purge_storage_objects = p_remaining_objects, version = version + 1
   where id = p_member_id and deleted_at is not null and purge_request_id = p_request_id and purge_started_at is not null;
  if not found then raise exception 'Member purge request is no longer active'; end if;
  perform public.write_audit_log('member_purge_failed', 'members', p_member_id,
    jsonb_build_object('remaining_storage_object_count', v_count));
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
  select * into v_member from public.members where id = p_member_id and deleted_at is not null for update;
  if not found then raise exception 'Member not found in trash'; end if;
  if v_member.purge_started_at is not null then raise exception 'Member purge is in progress'; end if;
  update public.members
     set deleted_at = null, deleted_by_user_id = null, deletion_reason = null, version = version + 1
   where id = p_member_id;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_restored', 'members', p_member_id, '{}'::jsonb);
  return v_member;
end;
$$;

create or replace function public.super_admin_permanently_delete_member(p_member_id uuid, p_request_id uuid)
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
  select purge_storage_objects into v_files from public.members
   where id = p_member_id and deleted_at is not null and purge_started_at is not null and purge_request_id = p_request_id
   for update;
  if not found then raise exception 'Member purge request is invalid'; end if;
  if jsonb_array_length(v_files) <> 0 then raise exception 'Member storage cleanup is incomplete'; end if;
  perform public.write_audit_log('member_permanently_deleted', 'members', p_member_id,
    jsonb_build_object('storage_object_count', 0));
  delete from public.members where id = p_member_id and deleted_at is not null and purge_request_id = p_request_id;
  if not found then raise exception 'Member purge request is invalid'; end if;
  return '[]'::jsonb;
end;
$$;

revoke all on function public.super_admin_begin_member_purge(uuid), public.super_admin_record_purge_failure(uuid, uuid, jsonb), public.super_admin_restore_member(uuid), public.super_admin_permanently_delete_member(uuid, uuid) from public;
grant execute on function public.super_admin_begin_member_purge(uuid), public.super_admin_record_purge_failure(uuid, uuid, jsonb), public.super_admin_restore_member(uuid), public.super_admin_permanently_delete_member(uuid, uuid) to app_runtime;

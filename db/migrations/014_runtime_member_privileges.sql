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

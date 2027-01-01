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
    'Inactive', null, null, coalesce((p_payload ->> 'consent_accepted_at')::timestamptz, timezone('utc', now())),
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

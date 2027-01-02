create or replace function public.staff_update_member(
  p_member_id uuid,
  p_expected_version bigint,
  p_payload jsonb
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare
  v_address public.addresses;
  v_contact jsonb;
begin
  if not public.current_user_is_active_staff() then
    raise exception using errcode = '42501', message = 'Active staff role required';
  end if;
  if p_expected_version is null or p_expected_version < 1 or p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Member update is invalid';
  end if;

  update public.members
     set first_name = btrim(p_payload #>> '{account,name}'),
         father_name = btrim(p_payload #>> '{account,fatherName}'),
         email = nullif(lower(btrim(p_payload #>> '{account,email}')), ''),
         phone_display = btrim(p_payload #>> '{account,phone}'),
         phone_normalized = regexp_replace(p_payload #>> '{account,phone}', '[^0-9+]', '', 'g'),
         grandfather_name = btrim(p_payload #>> '{personal,grandfatherName}'),
         rank = coalesce(p_payload #>> '{personal,rank}', ''),
         mother_full_name = btrim(p_payload #>> '{personal,motherFullName}'),
         birth_ec_year = (p_payload #>> '{personal,birthDate,year}')::integer,
         birth_ec_month = (p_payload #>> '{personal,birthDate,month}')::integer,
         birth_ec_day = (p_payload #>> '{personal,birthDate,day}')::integer,
         birth_date_gregorian = (p_payload #>> '{personal,birthDateGregorian}')::date,
         baptism_name = coalesce(p_payload #>> '{personal,baptismName}', ''),
         baptism_church = coalesce(p_payload #>> '{personal,baptismChurch}', ''),
         registration_ec_year = (p_payload #>> '{personal,registrationDate,year}')::integer,
         registration_ec_month = (p_payload #>> '{personal,registrationDate,month}')::integer,
         registration_ec_day = (p_payload #>> '{personal,registrationDate,day}')::integer,
         registration_date_gregorian = (p_payload #>> '{personal,registrationDateGregorian}')::date,
         gender = btrim(p_payload #>> '{personal,gender}'),
         marital_status = btrim(p_payload #>> '{personal,maritalStatus}'),
         registration_type = btrim(p_payload #>> '{personal,registrationType}'),
         version = version + 1
   where id = p_member_id and version = p_expected_version and deleted_at is null;
  if not found then
    raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying';
  end if;

  select * into v_address from public.addresses where member_id = p_member_id for update;
  if not found then raise exception 'Member address not found'; end if;
  update public.addresses
     set country = btrim(p_payload #>> '{address,country}'),
         region = btrim(coalesce(p_payload #>> '{address,region}', '')),
         zone = btrim(coalesce(p_payload #>> '{address,zone}', '')),
         location_id = case
           when v_address.country is distinct from btrim(p_payload #>> '{address,country}')
             or v_address.region is distinct from btrim(coalesce(p_payload #>> '{address,region}', ''))
             or v_address.zone is distinct from btrim(coalesce(p_payload #>> '{address,zone}', ''))
             or v_address.city is distinct from btrim(p_payload #>> '{address,city}')
             or v_address.sub_city is distinct from btrim(p_payload #>> '{address,subCity}') then ''
           else v_address.location_id end,
         city = btrim(p_payload #>> '{address,city}'),
         city_unverified = case when v_address.city is distinct from btrim(p_payload #>> '{address,city}') then false else v_address.city_unverified end,
         sub_city = btrim(coalesce(p_payload #>> '{address,subCity}', '')),
         sub_city_unverified = case when v_address.sub_city is distinct from btrim(coalesce(p_payload #>> '{address,subCity}', '')) then false else v_address.sub_city_unverified end,
         woreda = btrim(coalesce(p_payload #>> '{address,woreda}', '')),
         sefer = btrim(coalesce(p_payload #>> '{address,sefer}', '')),
         house_number = btrim(coalesce(p_payload #>> '{address,houseNumber}', '')),
         secondary_phone_normalized = nullif(regexp_replace(coalesce(p_payload #>> '{address,secondaryPhone}', ''), '[^0-9+]', '', 'g'), ''),
         secondary_phone_display = nullif(btrim(coalesce(p_payload #>> '{address,secondaryPhone}', '')), ''),
         version = version + 1
   where member_id = p_member_id;

  delete from public.contacts where member_id = p_member_id and contact_type in ('confessor', 'emergency');
  for v_contact in
    select value from jsonb_array_elements(jsonb_build_array(
      jsonb_build_object('kind', 'confessor', 'name', p_payload #>> '{personal,confessorName}', 'relationship', 'Confessor', 'phone', p_payload #>> '{personal,confessorPhone}'),
      jsonb_build_object('kind', 'emergency', 'name', p_payload #>> '{personal,emergencyName}', 'relationship', p_payload #>> '{personal,emergencyRelationship}', 'phone', p_payload #>> '{personal,emergencyPhone}')
    ))
  loop
    if coalesce(btrim(v_contact ->> 'name'), '') <> '' or coalesce(btrim(v_contact ->> 'phone'), '') <> '' then
      insert into public.contacts (member_id, contact_type, name, relationship, phone_normalized, phone_display, sort_order)
      values (p_member_id, (v_contact ->> 'kind')::public.contact_type, coalesce(v_contact ->> 'name', ''), coalesce(v_contact ->> 'relationship', ''),
        nullif(regexp_replace(coalesce(v_contact ->> 'phone', ''), '[^0-9+]', '', 'g'), ''), coalesce(nullif(btrim(v_contact ->> 'phone'), ''), ''), 0);
    end if;
  end loop;

  update public.gubae_rsvp
     set will_attend = (p_payload #>> '{gubae,willAttend}')::public.gubae_attendance,
         family_members_count = case when p_payload #>> '{gubae,willAttend}' = 'no' then 0 else (p_payload #>> '{gubae,familyMembersCount}')::integer end,
         version = version + 1
   where member_id = p_member_id;
  if not found then raise exception 'Member Gubae record not found'; end if;

  perform public.write_audit_log('member_details_updated', 'members', p_member_id,
    jsonb_build_object('sections', jsonb_build_array('account', 'personal', 'address', 'gubae')));
end;
$$;

alter table public.contacts alter column phone_normalized drop not null;
alter table public.contacts drop constraint if exists contacts_phone_normalized_check;
alter table public.contacts add constraint contacts_phone_normalized_check
  check (phone_normalized is null or char_length(phone_normalized) between 10 and 24);

alter table public.members drop constraint if exists members_source_check;
alter table public.members add constraint members_source_check check (source = 'staff');

create policy members_staff_update_active on public.members for update
using (public.current_user_is_active_staff() and deleted_at is null)
with check (public.current_user_is_active_staff() and deleted_at is null);

create policy addresses_staff_update_active on public.addresses for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy education_staff_update_active on public.education for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy spiritual_staff_update_active on public.spiritual_education for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy contacts_staff_mutate_active on public.contacts for all
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy gubae_staff_update_active on public.gubae_rsvp for update
using (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null))
with check (public.current_user_is_active_staff() and exists (select 1 from public.members m where m.id = member_id and m.deleted_at is null));

create policy custom_options_super_admin_update on public.custom_option_requests for update
using (public.current_user_is_super_admin()) with check (public.current_user_is_super_admin());

create or replace function public.super_admin_set_verification(
  p_member_id uuid, p_document_number text, p_membership_type text, p_status text, p_expected_version bigint
)
returns public.members
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
declare v_member public.members;
begin
  if not public.current_user_is_super_admin() then
    raise exception using errcode = '42501', message = 'super_admin role required';
  end if;
  if p_status not in ('Active', 'Inactive') or char_length(coalesce(p_document_number, '')) > 40 or char_length(coalesce(p_membership_type, '')) > 120 then
    raise exception 'Member verification values are invalid';
  end if;
  update public.members
     set document_number = nullif(btrim(p_document_number), ''),
         membership_type = nullif(btrim(p_membership_type), ''),
         status = p_status,
         version = version + 1
   where id = p_member_id and version = p_expected_version and deleted_at is null;
  if not found then
    raise exception using errcode = '40001', message = 'Member changed or was deleted; refresh before retrying';
  end if;
  select * into v_member from public.members where id = p_member_id;
  perform public.write_audit_log('member_verification_updated', 'members', p_member_id,
    jsonb_build_object('status', p_status, 'membership_type_changed', true, 'document_number_changed', true));
  return v_member;
end;
$$;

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
    v_target := v_option.normalized_value;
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

  if p_action = 'rejected' then v_target := ''; end if;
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

revoke all on function public.staff_update_member(uuid, bigint, jsonb) from public;
revoke all on function public.super_admin_set_verification(uuid, text, text, text, bigint) from public;
revoke all on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) from public;
grant execute on function public.staff_update_member(uuid, bigint, jsonb) to app_runtime;
grant execute on function public.super_admin_set_verification(uuid, text, text, text, bigint) to app_runtime;
grant execute on function public.super_admin_resolve_custom_option(uuid, public.custom_option_status, text, text) to app_runtime;

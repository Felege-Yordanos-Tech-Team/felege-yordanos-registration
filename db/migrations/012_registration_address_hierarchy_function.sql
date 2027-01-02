create policy addresses_creator_update on public.addresses for update
using (
  public.current_user_is_active_staff()
  and exists (
    select 1 from public.members m
    where m.id = member_id
      and m.created_by_user_id = public.current_app_user_id()
      and m.deleted_at is null
  )
)
with check (
  public.current_user_is_active_staff()
  and exists (
    select 1 from public.members m
    where m.id = member_id
      and m.created_by_user_id = public.current_app_user_id()
      and m.deleted_at is null
  )
);

create or replace function public.set_registration_address_hierarchy(
  p_member_id uuid,
  p_region text,
  p_zone text,
  p_location_id text
)
returns void
language plpgsql
security definer
set search_path = public
set row_security = on
as $$
begin
  if not public.current_user_is_active_staff() then
    raise exception using errcode = '42501', message = 'Active staff role required';
  end if;
  if p_region is null or char_length(btrim(p_region)) > 80 then
    raise exception 'Registration region is invalid';
  end if;
  if p_zone is null or char_length(btrim(p_zone)) > 80 then
    raise exception 'Registration zone is invalid';
  end if;
  if p_location_id is null or char_length(btrim(p_location_id)) > 40 then
    raise exception 'Registration location is invalid';
  end if;
  if not exists (
    select 1 from public.members
    where id = p_member_id
      and created_by_user_id = public.current_app_user_id()
      and deleted_at is null
  ) then
    raise exception 'Registration member is not available';
  end if;

  update public.addresses
     set region = btrim(p_region), zone = btrim(p_zone), location_id = btrim(p_location_id)
   where member_id = p_member_id;
  if not found then
    raise exception 'Registration address not found';
  end if;
end;
$$;

revoke all on function public.set_registration_address_hierarchy(uuid, text, text, text) from public;
grant execute on function public.set_registration_address_hierarchy(uuid, text, text, text) to app_runtime;

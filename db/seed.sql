insert into public.staff_profiles (user_id, display_name, active)
values
  ('00000000-0000-0000-0000-000000000001', 'Fake Super Admin', true),
  ('00000000-0000-0000-0000-000000000002', 'Fake Data Entry', true)
on conflict (user_id) do update set active = excluded.active, display_name = excluded.display_name;

insert into public.user_roles (user_id, role, active, granted_by)
values
  ('00000000-0000-0000-0000-000000000001', 'super_admin', true, '00000000-0000-0000-0000-000000000001'),
  ('00000000-0000-0000-0000-000000000002', 'data_entry', true, '00000000-0000-0000-0000-000000000001')
on conflict (user_id, role) do update set active = excluded.active, granted_by = excluded.granted_by;

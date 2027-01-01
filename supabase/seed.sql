-- Development-only seed. It contains no member records or real personal data.
-- Provision staff users through Supabase Auth, then insert their role rows in a
-- controlled administration workflow; do not put passwords or service keys here.

insert into public.reference_options (category, code, label_am, label_en, sort_order)
values
  ('status', 'active', 'Active', 'Active', 1),
  ('status', 'inactive', 'Inactive', 'Inactive', 2)
on conflict (category, code) do nothing;


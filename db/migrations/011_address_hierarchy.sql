alter table public.addresses
  add column if not exists region text not null default '' check (char_length(region) <= 80),
  add column if not exists zone text not null default '' check (char_length(zone) <= 80),
  add column if not exists location_id text not null default '' check (char_length(location_id) <= 40);

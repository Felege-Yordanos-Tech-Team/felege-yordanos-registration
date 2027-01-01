create or replace function public.consume_login_rate_limit(p_key_hash text)
returns boolean
language plpgsql security definer set search_path = public set row_security = off as $$
declare v_row public.login_rate_limits; v_now timestamptz := timezone('utc', now());
begin
  if p_key_hash is null or char_length(p_key_hash) <> 64 then raise exception 'Invalid rate limit key'; end if;
  delete from public.login_rate_limits where window_started_at < v_now - interval '1 day';
  select * into v_row from public.login_rate_limits where key_hash = p_key_hash for update;
  if not found then
    insert into public.login_rate_limits (key_hash, attempts) values (p_key_hash, 1);
    return true;
  end if;
  if v_row.blocked_until is not null and v_row.blocked_until > v_now then return false; end if;
  if v_row.window_started_at < v_now - interval '15 minutes' then
    update public.login_rate_limits set window_started_at = v_now, attempts = 1, blocked_until = null where key_hash = p_key_hash;
    return true;
  end if;
  if v_row.attempts >= 3 then
    update public.login_rate_limits set blocked_until = v_now + interval '15 minutes' where key_hash = p_key_hash;
    return false;
  end if;
  update public.login_rate_limits set attempts = attempts + 1 where key_hash = p_key_hash;
  return true;
end;
$$;

revoke all on function public.consume_login_rate_limit(text) from public;
grant execute on function public.consume_login_rate_limit(text) to app_runtime;

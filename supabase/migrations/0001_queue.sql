-- Next Please: token queue. Tables are closed to the API; everything goes through the functions below.
-- Only numbers are stored: no names, phones or reasons for the visit.
create table public.queues (
  id text primary key,
  key_hash text not null,
  name text not null check (char_length(name) between 1 and 40),
  last_token int not null default 0,
  paused boolean not null default false,
  avg_secs int not null default 480 check (avg_secs between 30 and 3600),
  called_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.tokens (
  queue_id text not null references public.queues(id) on delete cascade,
  number int not null,
  secret uuid not null default gen_random_uuid(),
  status text not null default 'waiting' check (status in ('waiting','called','done','skipped','left')),
  primary key (queue_id, number)
);
create index queues_updated_at on public.queues (updated_at);
alter table public.queues enable row level security;
alter table public.tokens enable row level security;
revoke all on public.queues, public.tokens from anon, authenticated;

create schema if not exists private;
revoke all on schema private from public;

create function private.hash(p text) returns text language sql immutable set search_path = '' as
$$ select encode(sha256(convert_to(p, 'UTF8')), 'hex') $$;

-- lock the queue row; optionally insist on the reception key
create function private.open_queue(p_id text, p_key text default null, p_staff boolean default false)
returns public.queues language plpgsql set search_path = '' as $$
declare q public.queues;
begin
  select * into q from public.queues where id = p_id for update;
  if not found or (p_staff and q.key_hash is distinct from private.hash(coalesce(p_key, ''))) then
    raise exception 'queue_not_found' using errcode = 'P0001';
  end if;
  return q;
end $$;

-- tell every open screen to refresh; carries no data
create function private.changed(p_id text) returns void language plpgsql set search_path = '' as $$
begin
  update public.queues set updated_at = now() where id = p_id;
  perform realtime.send('{}'::jsonb, 'changed', 'queue:' || p_id, false);
end $$;

create function private.call_lowest(p_id text) returns void language plpgsql set search_path = '' as $$
begin
  update public.tokens set status = 'called' where queue_id = p_id
    and number = (select min(number) from public.tokens where queue_id = p_id and status = 'waiting');
  update public.queues set called_at = case when found then now() end where id = p_id;
end $$;

create function public.create_queue(p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
        v_key text := replace(gen_random_uuid()::text, '-', '');
        v_name text := btrim(coalesce(p_name, ''));
begin
  if char_length(v_name) not between 1 and 40 then raise exception 'bad_name' using errcode = 'P0001'; end if;
  delete from public.queues where updated_at < now() - interval '30 days';
  -- shortcut: one global cap against scripted abuse, move to per-user limits when there are real sign-ups
  if (select count(*) from public.queues where created_at > now() - interval '1 hour') >= 200 then
    raise exception 'too_busy' using errcode = 'P0001';
  end if;
  insert into public.queues (id, key_hash, name) values (v_id, private.hash(v_key), v_name);
  return jsonb_build_object('id', v_id, 'key', v_key);
end $$;

create function public.take_token(p_id text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q public.queues := private.open_queue(p_id); v_secret uuid;
begin
  if (select count(*) from public.tokens where queue_id = p_id and status = 'waiting') >= 200 then
    raise exception 'queue_full' using errcode = 'P0001';
  end if;
  update public.queues set last_token = last_token + 1 where id = p_id returning last_token into q.last_token;
  insert into public.tokens (queue_id, number) values (p_id, q.last_token) returning secret into v_secret;
  perform private.changed(p_id);
  return jsonb_build_object('number', q.last_token, 'secret', v_secret);
end $$;

create function public.leave_queue(p_id text, p_secret uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.open_queue(p_id);
  update public.tokens set status = 'left' where queue_id = p_id and secret = p_secret and status in ('waiting', 'skipped');
  if found then perform private.changed(p_id); end if;
end $$;

create function public.queue_state(p_id text, p_secret uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', q.name, 'paused', q.paused, 'avg_secs', q.avg_secs,
    'since', case when q.called_at is null then null else extract(epoch from now() - q.called_at)::int end,
    'now', (select max(number) from public.tokens where queue_id = q.id and status = 'called'),
    'waiting', (select count(*) from public.tokens where queue_id = q.id and status = 'waiting'),
    'mine', (select jsonb_build_object('number', t.number, 'status', t.status,
        'ahead', (select count(*) from public.tokens a where a.queue_id = q.id and a.status = 'waiting' and a.number < t.number))
      from public.tokens t where t.queue_id = q.id and t.secret = p_secret))
  from public.queues q where q.id = p_id
$$;

create function public.staff_state(p_id text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.queue_state(q.id) || jsonb_build_object(
    'next', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and status = 'waiting'), '[]'),
    'skipped', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and status = 'skipped'), '[]'))
  from public.queues q where q.id = p_id and q.key_hash = private.hash(p_key)
$$;

-- p_current is the token reception saw on screen: two taps, or two desks, can never call two people at once
create function public.staff_action(p_id text, p_key text, p_action text, p_number int default null, p_current int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare q public.queues := private.open_queue(p_id, p_key, true); v_now int; v_secs int;
begin
  select max(number) into v_now from public.tokens where queue_id = p_id and status = 'called';
  if p_action in ('next', 'skip') then
    if v_now is distinct from p_current then return public.staff_state(p_id, p_key); end if;
    if p_action = 'next' and v_now is not null then -- learn the real visit length, gently
      v_secs := extract(epoch from now() - q.called_at)::int;
      if v_secs between 30 and 3600 then
        update public.queues set avg_secs = round(avg_secs * 0.7 + v_secs * 0.3) where id = p_id;
      end if;
    end if;
    update public.tokens set status = case when p_action = 'next' then 'done' else 'skipped' end
      where queue_id = p_id and status = 'called';
    perform private.call_lowest(p_id);
  elsif p_action = 'recall' then
    update public.tokens set status = 'waiting' where queue_id = p_id and number = p_number and status = 'skipped';
  elsif p_action = 'pause' then update public.queues set paused = true where id = p_id;
  elsif p_action = 'resume' then update public.queues set paused = false where id = p_id;
  elsif p_action = 'reset' then
    delete from public.tokens where queue_id = p_id;
    update public.queues set last_token = 0, called_at = null, paused = false where id = p_id;
  else raise exception 'bad_action' using errcode = 'P0001';
  end if;
  perform private.changed(p_id);
  return public.staff_state(p_id, p_key);
end $$;

revoke all on all functions in schema private from public;
revoke execute on function public.create_queue(text), public.take_token(text), public.leave_queue(text, uuid),
  public.queue_state(text, uuid), public.staff_state(text, text), public.staff_action(text, text, text, int, int) from public;
grant execute on function public.create_queue(text), public.take_token(text), public.leave_queue(text, uuid),
  public.queue_state(text, uuid), public.staff_state(text, text), public.staff_action(text, text, text, int, int) to anon;

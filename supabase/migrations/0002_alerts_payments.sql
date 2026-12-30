-- Turn alerts (web push) and "Pay by UPI". Adds columns and functions only: the site from before this change keeps working.
create extension if not exists pg_net with schema extensions;

alter table public.queues
  add column upi_id text check (upi_id ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z][A-Za-z0-9]{1,63}$'),
  add column fee int check (fee between 1 and 100000); -- whole rupees; empty = the patient types the amount
alter table public.tokens
  add column paid boolean not null default false,
  add column push jsonb,      -- where to send this patient's alert; cleared when the visit ends
  add column push_lang text,
  add column push_due boolean not null default false;

-- One row, written by the push function the first time it runs: its own address and the key pair that signs alerts.
create table private.push_config (one boolean primary key default true check (one), url text not null, public_key text not null, private_key text not null);
alter table private.push_config enable row level security;

create or replace function private.call_lowest(p_id text) returns void language plpgsql set search_path = '' as $$
declare v_push jsonb; v_called boolean;
begin
  update public.tokens set status = 'called', push_due = push is not null where queue_id = p_id
    and number = (select min(number) from public.tokens where queue_id = p_id and status = 'waiting')
    returning push into v_push;
  v_called := found;
  update public.queues set called_at = case when v_called then now() end where id = p_id;
  if v_push is not null then -- sent after this transaction commits, so a slow push service can't hold up reception
    perform net.http_post(url := c.url, body := jsonb_build_object('id', p_id)) from private.push_config c;
  end if;
end $$;

create or replace function public.leave_queue(p_id text, p_secret uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.open_queue(p_id);
  update public.tokens set status = 'left', push = null where queue_id = p_id and secret = p_secret and status in ('waiting', 'skipped');
  if found then perform private.changed(p_id); end if;
end $$;

create or replace function public.queue_state(p_id text, p_secret uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'name', q.name, 'paused', q.paused, 'avg_secs', q.avg_secs,
    'since', case when q.called_at is null then null else extract(epoch from now() - q.called_at)::int end,
    'now', (select max(number) from public.tokens where queue_id = q.id and status = 'called'),
    'waiting', (select count(*) from public.tokens where queue_id = q.id and status = 'waiting'),
    'pay', case when q.upi_id is not null then jsonb_build_object('upi', q.upi_id, 'fee', q.fee) end,
    'mine', (select jsonb_build_object('number', t.number, 'status', t.status, 'paid', t.paid, 'alert', t.push is not null,
        'ahead', (select count(*) from public.tokens a where a.queue_id = q.id and a.status = 'waiting' and a.number < t.number))
      from public.tokens t where t.queue_id = q.id and t.secret = p_secret))
  from public.queues q where q.id = p_id
$$;

create or replace function public.staff_state(p_id text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select public.queue_state(q.id) || jsonb_build_object(
    'next', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and status = 'waiting'), '[]'),
    'skipped', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and status = 'skipped'), '[]'),
    'unpaid', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and not paid and status in ('waiting', 'called', 'done')), '[]'),
    'paid', coalesce((select jsonb_agg(number order by number) from public.tokens where queue_id = q.id and paid), '[]'))
  from public.queues q where q.id = p_id and q.key_hash = private.hash(p_key)
$$;

create or replace function public.staff_action(p_id text, p_key text, p_action text, p_number int default null, p_current int default null) returns jsonb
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
    update public.tokens set status = case when p_action = 'next' then 'done' else 'skipped' end,
        push = case when p_action = 'skip' then push end -- a skipped patient may be called again
      where queue_id = p_id and status = 'called';
    perform private.call_lowest(p_id);
  elsif p_action = 'recall' then
    update public.tokens set status = 'waiting' where queue_id = p_id and number = p_number and status = 'skipped';
  elsif p_action in ('paid', 'unpaid') then
    update public.tokens set paid = p_action = 'paid' where queue_id = p_id and number = p_number;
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

-- reception's UPI ID and fee; an empty ID turns payments off
create function public.set_payment(p_id text, p_key text, p_upi text, p_fee int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_upi text := nullif(btrim(p_upi), '');
begin
  perform private.open_queue(p_id, p_key, true);
  begin
    update public.queues set upi_id = v_upi, fee = case when v_upi is not null then p_fee end where id = p_id;
  exception when check_violation then raise exception 'bad_payment' using errcode = 'P0001';
  end;
  perform private.changed(p_id);
  return public.staff_state(p_id, p_key);
end $$;

-- Only the browsers' own push services are allowed, so the sender can't be pointed at any other address.
create function public.save_alert(p_id text, p_secret uuid, p_push jsonb, p_lang text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if length(p_push::text) > 2000 or coalesce(p_push->'keys'->>'p256dh', '') = '' or coalesce(p_push->'keys'->>'auth', '') = ''
    or coalesce(p_push->>'endpoint', '') !~ '^https://(fcm\.googleapis\.com|([a-z0-9-]+\.)+(push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com))/' then
    raise exception 'bad_alert' using errcode = 'P0001';
  end if;
  update public.tokens set push = p_push, push_lang = case when p_lang in ('te', 'hi') then p_lang else 'en' end
    where queue_id = p_id and secret = p_secret and status in ('waiting', 'skipped');
  if not found then raise exception 'bad_alert' using errcode = 'P0001'; end if;
end $$;

/* ---------- for the push function only ---------- */
create function public.push_setup(p_url text, p_public text, p_private text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.push_config (url, public_key, private_key) values (p_url, p_public, p_private) on conflict do nothing;
  return (select to_jsonb(c) from private.push_config c);
end $$;
create function public.push_config() returns jsonb language sql stable security definer set search_path = '' as
$$ select to_jsonb(c) from private.push_config c $$;
-- hands each alert out once, so calling the sender again sends nothing
create function public.push_claim(p_id text) returns jsonb language sql security definer set search_path = '' as $$
  with due as (update public.tokens set push_due = false where queue_id = p_id and push_due and status = 'called' and push is not null returning *)
  select coalesce(jsonb_agg(jsonb_build_object('number', d.number, 'secret', d.secret, 'push', d.push, 'lang', d.push_lang, 'name', q.name)), '[]')
  from due d join public.queues q on q.id = d.queue_id
$$;
create function public.push_gone(p_secret uuid) returns void language sql security definer set search_path = '' as
$$ update public.tokens set push = null where secret = p_secret $$;

revoke all on all functions in schema private from public;
revoke execute on function public.set_payment(text, text, text, int), public.save_alert(text, uuid, jsonb, text) from public;
grant execute on function public.set_payment(text, text, text, int), public.save_alert(text, uuid, jsonb, text) to anon;
revoke execute on function public.push_setup(text, text, text), public.push_config(), public.push_claim(text), public.push_gone(uuid) from public, anon, authenticated;
grant execute on function public.push_setup(text, text, text), public.push_config(), public.push_claim(text), public.push_gone(uuid) to service_role;

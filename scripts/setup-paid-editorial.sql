-- Apply through the CrieSeuVideo Lovable database. Existing orders were sandbox-only.
begin;

alter table public.csv_payment_orders
  add column if not exists environment text not null default 'sandbox';
alter table public.csv_payment_orders
  drop constraint if exists csv_payment_orders_amount_cents_check,
  drop constraint if exists csv_payment_orders_credit_count_check,
  drop constraint if exists csv_payment_orders_sku_check,
  drop constraint if exists csv_payment_orders_offer_check;
alter table public.csv_payment_orders
  add constraint csv_payment_orders_offer_check check (
    (environment = 'sandbox' and sku = 'intro-2d' and amount_cents = 100 and credit_count = 3)
    or (environment = 'production' and sku = 'editorial' and amount_cents >= 100 and credit_count between 1 and 100)
  );

create table if not exists public.csv_editorial_projects (
  id uuid primary key,
  user_id uuid not null references auth.users(id),
  order_id uuid not null references public.csv_payment_orders(id),
  script_hash text not null,
  scene_count integer not null check (scene_count between 1 and 40),
  completed_scenes integer not null default 0,
  direction_attempts integer not null default 0,
  voice_attempts integer not null default 0,
  debit_id uuid not null unique,
  attempt_id uuid,
  lease_until timestamptz
);
alter table public.csv_editorial_projects enable row level security;
revoke all on table public.csv_editorial_projects from public, anon, authenticated, service_role;

-- The caller holds this user's wallet row lock. Recover from timeouts or a
-- worker dying before it can release the first scene's credit.
create or replace function public.csv_return_unused_editorial_credit(p_user uuid, p_project uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare project public.csv_editorial_projects%rowtype;
begin
  delete from public.csv_editorial_projects
    where id = p_project and user_id = p_user and completed_scenes = 0
    returning * into project;
  if not found or not exists (
    select 1 from public.csv_payment_orders where id = project.order_id and state = 'paid'
  ) then return; end if;

  insert into public.csv_credit_ledger(user_id, order_id, entry_type, delta, source_key)
    values (p_user, project.order_id, 'reversal', 1, 'editorial-return:' || project.debit_id);
  update public.csv_credit_wallets set balance = balance + 1, updated_at = now()
    where user_id = p_user;
end $$;

create or replace function public.csv_editorial_access(p_user uuid, p_environment text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare stale uuid;
begin
  perform 1 from public.csv_credit_wallets where user_id = p_user for update;
  for stale in
    select id from public.csv_editorial_projects
      where user_id = p_user and completed_scenes = 0 and lease_until <= now()
  loop
    perform public.csv_return_unused_editorial_credit(p_user, stale);
  end loop;
  return (
    select jsonb_build_object(
      'balance', coalesce(sum(l.delta), 0),
      'hasPaid', count(*) > 0
    )
    from public.csv_payment_orders o join public.csv_credit_ledger l on l.order_id = o.id
    where o.user_id = p_user and o.environment = p_environment and o.state = 'paid'
  );
end $$;

create or replace function public.csv_begin_editorial_attempt(
  p_user uuid, p_environment text, p_project uuid, p_hash text, p_scene integer,
  p_scenes integer, p_kind text
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  project public.csv_editorial_projects%rowtype;
  paid_order uuid;
  attempt uuid := gen_random_uuid();
  quota_key text := 'editorial:daily:' || to_char(now() at time zone 'UTC', 'YYYY-MM-DD');
  attempts_today integer;
  account_attempts integer;
begin
  if p_scenes not between 1 and 40 or p_scene not between 1 and p_scenes
    or p_kind not in ('direction', 'voice') or p_hash !~ '^[a-f0-9]{64}$' then
    return '{"status":"invalid"}';
  end if;

  -- A wallet row serializes spending even when requests arrive on different servers.
  perform 1 from public.csv_credit_wallets where user_id = p_user for update;
  if not found then return '{"status":"no_credit"}'; end if;
  perform public.csv_editorial_access(p_user, p_environment);

  select * into project from public.csv_editorial_projects where id = p_project;
  if found then
    if project.user_id <> p_user or project.script_hash <> p_hash or project.scene_count <> p_scenes then
      return '{"status":"invalid"}';
    end if;
    if not exists (
      select 1 from public.csv_payment_orders
        where id = project.order_id and environment = p_environment and state = 'paid'
    ) then return '{"status":"no_credit"}'; end if;
    if project.lease_until > now() then return '{"status":"busy"}'; end if;
    if (p_kind = 'direction' and (p_scene > project.completed_scenes + 1
      or project.direction_attempts >= project.scene_count + least(project.scene_count + 1, 6)))
      or (p_kind = 'voice' and (project.completed_scenes <> p_scenes
        or project.voice_attempts >= project.scene_count * 2)) then
      return '{"status":"limit"}';
    end if;
  elsif p_kind <> 'direction' then
    return '{"status":"invalid"}';
  else
    select o.id into paid_order
    from public.csv_payment_orders o join public.csv_credit_ledger l on l.order_id = o.id
    where o.user_id = p_user and o.environment = p_environment and o.state = 'paid'
    group by o.id
    having sum(l.delta) > 0
    order by o.paid_at, o.id
    limit 1;
    if not found then return '{"status":"no_credit"}'; end if;
    -- A saved draft from before billing may resume at its next scene.
    -- Starting later still consumes a full credit and cannot increase the call cap.
  end if;

  select status_code into account_attempts from public.studio_ai_state
    where id = quota_key || ':' || p_environment || ':' || p_user;
  if account_attempts >= 90 then return '{"status":"limit"}'; end if;

  insert into public.studio_ai_state(id, status_code, message, kind)
    values (quota_key || ':' || p_environment, 1, 'Editorial provider attempts', 'editorial-quota')
  on conflict (id) do update set status_code = studio_ai_state.status_code + 1
    where studio_ai_state.status_code < 250
  returning status_code into attempts_today;
  if attempts_today is null then return '{"status":"limit"}'; end if;

  insert into public.studio_ai_state(id, status_code, message, kind)
    values (quota_key || ':' || p_environment || ':' || p_user, 1, 'Editorial provider attempts', 'editorial-quota')
  on conflict (id) do update set status_code = studio_ai_state.status_code + 1;

  if paid_order is not null then
    insert into public.csv_editorial_projects(id, user_id, order_id, script_hash, scene_count, debit_id)
      values (p_project, p_user, paid_order, p_hash, p_scenes, attempt);
    insert into public.csv_credit_ledger(user_id, order_id, entry_type, delta, source_key)
      values (p_user, paid_order, 'spend', -1, 'editorial:' || attempt);
    update public.csv_credit_wallets set balance = balance - 1, updated_at = now()
      where user_id = p_user;
  end if;

  update public.csv_editorial_projects set
    attempt_id = attempt,
    lease_until = now() + interval '6 minutes',
    direction_attempts = direction_attempts + (p_kind = 'direction')::int,
    voice_attempts = voice_attempts + (p_kind = 'voice')::int
  where id = p_project;

  return jsonb_build_object('status','ready','attemptId',attempt);
end $$;

create or replace function public.csv_finish_editorial_attempt(
  p_user uuid, p_project uuid, p_attempt uuid, p_scene integer, p_kind text, p_success boolean
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare project public.csv_editorial_projects%rowtype;
begin
  perform 1 from public.csv_credit_wallets where user_id = p_user for update;
  select * into project from public.csv_editorial_projects
    where id = p_project and user_id = p_user and attempt_id = p_attempt;
  if not found then return false; end if;
  if p_success and not exists (
    select 1 from public.csv_payment_orders where id = project.order_id and state = 'paid'
  ) then p_success := false; end if;

  if not p_success and project.completed_scenes = 0 then
    perform public.csv_return_unused_editorial_credit(p_user, p_project);
    return false;
  end if;
  update public.csv_editorial_projects set
    completed_scenes = case when p_success and p_kind = 'direction'
      then greatest(completed_scenes, p_scene) else completed_scenes end,
    attempt_id = null, lease_until = null
  where id = p_project;
  return p_success;
end $$;

-- Revoke unused credits only. Credits already spent remain in the ledger.
create or replace function public.csv_revoke_payment(p_order uuid, p_payment text, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare ord public.csv_payment_orders%rowtype;
declare remaining integer;
begin
  if p_state not in ('refunded', 'disputed') then return; end if;
  select * into ord from public.csv_payment_orders where id = p_order and provider_payment_id = p_payment;
  if not found then return; end if;
  perform 1 from public.csv_credit_wallets where user_id = ord.user_id for update;
  update public.csv_payment_orders set state = p_state where id = p_order and state = 'paid';
  if not found then return; end if;

  select coalesce(sum(delta), 0) into remaining from public.csv_credit_ledger where order_id = p_order;
  if remaining > 0 then
    insert into public.csv_credit_ledger(user_id, order_id, entry_type, delta, source_key)
      values (ord.user_id, p_order, 'reversal', -remaining, 'asaas-revoke:' || p_payment);
    update public.csv_credit_wallets set balance = balance - remaining, updated_at = now()
      where user_id = ord.user_id;
  end if;
end $$;

create or replace function public.csv_open_pix_order(
  p_user uuid, p_environment text, p_request uuid, p_sku text, p_amount integer, p_count integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare ord public.csv_payment_orders%rowtype;
begin
  perform pg_advisory_xact_lock(hashtextextended('csv-pix:' || p_environment || ':' || p_user, 0));
  select * into ord from public.csv_payment_orders
    where user_id = p_user and environment = p_environment and state = 'pending' and expires_at > now()
    order by created_at desc limit 1;
  if found then
    return jsonb_build_object('id', ord.id, 'state', ord.state, 'pix', ord.qr_payload, 'expiresAt', ord.expires_at);
  end if;
  if exists (
    select 1 from public.csv_payment_orders
      where user_id = p_user and environment = p_environment
        and (request_id = p_request or (state = 'creating' and created_at > now() - interval '1 minute')
          or created_at > now() - interval '12 seconds')
  ) then return null; end if;
  insert into public.csv_payment_orders(user_id, request_id, environment, sku, amount_cents, credit_count)
    values (p_user, p_request, p_environment, p_sku, p_amount, p_count)
    returning * into ord;
  return jsonb_build_object('id', ord.id, 'state', ord.state);
end $$;

create or replace function public.csv_claim_pix_recheck(p_order uuid)
returns boolean language sql security definer set search_path = '' as $$
  with claim as (
    insert into public.studio_ai_state(id, status_code, message, kind)
      values ('pix:recheck:' || p_order, 200, 'Pix verification', 'payment-quota')
    on conflict (id) do update set updated_at = now()
      where studio_ai_state.updated_at <= now() - interval '8 seconds'
    returning 1
  ) select exists (select 1 from claim)
$$;

revoke all on function public.csv_open_pix_order(uuid, text, uuid, text, integer, integer) from public, anon, authenticated;
revoke all on function public.csv_claim_pix_recheck(uuid) from public, anon, authenticated;
grant execute on function public.csv_open_pix_order(uuid, text, uuid, text, integer, integer) to service_role;
grant execute on function public.csv_claim_pix_recheck(uuid) to service_role;
revoke all on function public.csv_return_unused_editorial_credit(uuid, uuid) from public, anon, authenticated, service_role;
revoke all on function public.csv_editorial_access(uuid, text) from public, anon, authenticated;
revoke all on function public.csv_begin_editorial_attempt(uuid, text, uuid, text, integer, integer, text) from public, anon, authenticated;
revoke all on function public.csv_finish_editorial_attempt(uuid, uuid, uuid, integer, text, boolean) from public, anon, authenticated;
revoke all on function public.csv_revoke_payment(uuid, text, text) from public, anon, authenticated;
grant execute on function public.csv_editorial_access(uuid, text) to service_role;
grant execute on function public.csv_begin_editorial_attempt(uuid, text, uuid, text, integer, integer, text) to service_role;
grant execute on function public.csv_finish_editorial_attempt(uuid, uuid, uuid, integer, text, boolean) to service_role;
grant execute on function public.csv_revoke_payment(uuid, text, text) to service_role;
commit;

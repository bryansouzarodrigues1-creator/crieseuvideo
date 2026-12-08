-- Run ONLY against the official CrieSeuVideo Supabase database after verifying
-- scripts/setup-paid-editorial.sql and studio_ai_state already exist.
-- Feature remains disabled until ENABLE_STUDIO_INVITES=true on the server.
begin;
create table if not exists public.csv_trial_invites (
  code_hash text primary key check (code_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_by uuid not null references auth.users(id),
  redeemed_user_id uuid references auth.users(id),
  redeemed_at timestamptz,
  constraint csv_trial_invites_redeem_pair check ((redeemed_user_id is null) = (redeemed_at is null)),
  constraint csv_trial_invites_expiry check (expires_at > created_at)
);
create unique index if not exists csv_trial_invites_redeemed_unique
  on public.csv_trial_invites(redeemed_user_id) where redeemed_user_id is not null;
alter table public.csv_trial_invites enable row level security;
revoke all on table public.csv_trial_invites from public, anon, authenticated;
grant select, insert, update on table public.csv_trial_invites to service_role;

-- Only the server with a service role can invoke this function. It validates
-- one code per account, enforces a small hourly attempt quota, and consumes
-- the code atomically even under simultaneous requests.
create or replace function public.csv_redeem_trial_invite(p_user uuid, p_hash text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  attempts integer;
  counter_key text := 'csv-trial-try:' || p_user || ':' ||
    to_char(now() at time zone 'UTC','YYYY-MM-DD-HH24');
  accepted_hash text;
begin
  if p_user is null or p_hash !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
  if not exists (select 1 from auth.users where id = p_user and is_anonymous is not true)
    then return 'unauthorized'; end if;
  if exists (select 1 from public.csv_trial_invites where redeemed_user_id=p_user)
    then return 'already_account'; end if;

  insert into public.studio_ai_state(id, kind, message, status_code)
    values(counter_key,'csv-trial-limit','Trial redemption attempts',1)
  on conflict(id) do update
    set status_code = studio_ai_state.status_code + 1, updated_at=now()
    where studio_ai_state.status_code < 5
  returning status_code into attempts;
  if attempts is null then return 'rate_limited'; end if;

  update public.csv_trial_invites
    set redeemed_user_id=p_user, redeemed_at=now()
    where code_hash=p_hash and redeemed_user_id is null and expires_at>now()
  returning code_hash into accepted_hash;
  if accepted_hash is not null then return 'accepted'; end if;
  return 'invalid';
exception when unique_violation then return 'already_account';
end $$;
revoke all on function public.csv_redeem_trial_invite(uuid,text)
  from public, anon, authenticated;
grant execute on function public.csv_redeem_trial_invite(uuid,text) to service_role;
commit;

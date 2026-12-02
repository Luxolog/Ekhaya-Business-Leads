-- Paystack-managed monthly subscriptions + iKhokha one-off payments.
-- Draft for the dedicated Ekhaya Business Leads Supabase project only.
-- Do not apply to Ekhaya Hub or Ekhaya Price Checker.

alter table public.subscription_payments
  drop constraint if exists subscription_payments_payment_method_check;

alter table public.subscription_payments
  add constraint subscription_payments_payment_method_check
  check (payment_method in ('eft','paystack','ikhokha'));

alter table public.subscription_payments
  add column if not exists gateway_reference text,
  add column if not exists gateway_status text,
  add column if not exists gateway_metadata jsonb not null default '{}'::jsonb;

create unique index if not exists subscription_payments_gateway_reference_unique
  on public.subscription_payments(gateway_reference)
  where gateway_reference is not null;

alter table public.customer_subscriptions
  add column if not exists payment_provider text
    check (payment_provider is null or payment_provider in ('paystack','ikhokha','eft')),
  add column if not exists customer_email text,
  add column if not exists paystack_plan_code text,
  add column if not exists paystack_subscription_code text,
  add column if not exists paystack_customer_code text,
  add column if not exists paystack_email_token text,
  add column if not exists last_payment_at timestamptz,
  add column if not exists last_payment_status text
    check (last_payment_status is null or last_payment_status in ('success','failed','pending'));

create unique index if not exists customer_subscriptions_paystack_code_unique
  on public.customer_subscriptions(paystack_subscription_code)
  where paystack_subscription_code is not null;

create table if not exists public.payment_provider_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('paystack','ikhokha')),
  provider_event_id text not null,
  event_type text not null,
  processed_at timestamptz,
  processing_status text not null default 'received'
    check (processing_status in ('received','processed','ignored','failed')),
  failure_reason text,
  created_at timestamptz not null default now(),
  unique(provider,provider_event_id)
);

alter table public.payment_provider_events enable row level security;
revoke all on public.payment_provider_events from anon, authenticated;
grant all on public.payment_provider_events to service_role;

-- The browser may request a Paystack checkout, but plan amount and allowance
-- are loaded from the server-side plan catalogue.
create or replace function public.create_paystack_subscription_request(p_plan_code text)
returns table (
  payment_id uuid,
  subscription_id uuid,
  plan_code text,
  plan_name text,
  amount_cents integer,
  currency text,
  payment_reference text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := auth.uid();
  v_plan public.subscription_plans%rowtype;
  v_subscription_id uuid;
  v_payment_id uuid;
  v_reference text;
begin
  if v_customer is null then
    raise exception 'Sign in to subscribe' using errcode = '28000';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id=v_customer and p.role='customer' and p.account_status='active'
  ) then
    raise exception 'This account cannot subscribe' using errcode = '42501';
  end if;

  select * into v_plan from public.subscription_plans
  where plan_code=lower(trim(p_plan_code)) and active=true;
  if not found then
    raise exception 'Subscription plan unavailable' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.customer_subscriptions
    where customer_id=v_customer and status='active'
      and current_period_end > now() and cancel_at_period_end=false
  ) then
    raise exception 'You already have an active subscription. Use the billing portal to change or cancel it.' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from public.subscription_payments
    where customer_id=v_customer and payment_method='paystack'
      and status in ('pending','submitted')
  ) then
    raise exception 'A Paystack checkout is already awaiting completion.' using errcode = 'P0001';
  end if;

  insert into public.customer_subscriptions(customer_id,plan_code,status,payment_provider,customer_email)
  values(v_customer,v_plan.plan_code,'pending_payment','paystack',
    (select lower(email) from auth.users where id=v_customer))
  returning id into v_subscription_id;

  v_reference := 'EKB-PS-' || upper(substr(replace(gen_random_uuid()::text,'-',''),1,16));

  insert into public.subscription_payments(
    subscription_id,customer_id,plan_code,amount_cents,currency,payment_method,
    status,payment_reference,gateway_reference
  )
  values(v_subscription_id,v_customer,v_plan.plan_code,v_plan.monthly_price_cents,
    'ZAR','paystack','pending',v_reference,v_reference)
  returning id into v_payment_id;

  return query select v_payment_id,v_subscription_id,v_plan.plan_code,
    v_plan.display_name,v_plan.monthly_price_cents,v_plan.currency,v_reference;
end;
$$;


-- Idempotent activation for the first successful checkout transaction.
create or replace function public.apply_paystack_subscription_payment(
  p_payment_id uuid,
  p_gateway_reference text,
  p_gateway_transaction_id text,
  p_gateway_metadata jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.subscription_payments%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_start timestamptz := now();
  v_end timestamptz := now() + interval '1 month';
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  select * into v_payment from public.subscription_payments
  where id=p_payment_id and payment_method='paystack'
  for update;
  if not found then raise exception 'Subscription payment not found'; end if;
  if v_payment.status='confirmed' then return; end if;
  if v_payment.gateway_reference <> p_gateway_reference then
    raise exception 'Gateway reference mismatch';
  end if;

  select * into v_plan from public.subscription_plans
  where plan_code=v_payment.plan_code and active=true;
  if not found then raise exception 'Subscription plan is unavailable'; end if;

  update public.subscription_payments
  set status='confirmed', gateway_status='success',
      gateway_metadata=coalesce(p_gateway_metadata,'{}'::jsonb),
      confirmed_at=now(), updated_at=now()
  where id=v_payment.id;

  update public.customer_subscriptions
  set status='active', payment_provider='paystack',
      current_period_start=v_start,current_period_end=v_end,
      last_payment_at=now(),last_payment_status='success',updated_at=now()
  where id=v_payment.subscription_id and customer_id=v_payment.customer_id;

  if not found then raise exception 'Subscription record not found'; end if;

  update public.customer_entitlements
  set status='expired',updated_at=now()
  where customer_id=v_payment.customer_id
    and entitlement_type='subscription' and status='active';

  insert into public.customer_entitlements(
    customer_id,entitlement_type,plan_code,lead_limit,leads_used,status,period_start,period_end
  ) values (
    v_payment.customer_id,'subscription',v_plan.plan_code,
    v_plan.monthly_lead_limit,0,'active',v_start,v_end
  );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (v_payment.customer_id,'paystack_subscription_started','customer_subscription',
    v_payment.subscription_id::text,jsonb_build_object(
      'reference',p_gateway_reference,'transaction_id',p_gateway_transaction_id,
      'plan_code',v_plan.plan_code,'period_end',v_end));
end;
$$;

-- Idempotent renewal handler. A renewal only extends access after a verified
-- successful Paystack transaction for the exact plan amount and ZAR currency.
create or replace function public.apply_paystack_subscription_renewal(
  p_subscription_code text,
  p_gateway_reference text,
  p_gateway_transaction_id text,
  p_amount_cents integer,
  p_currency text,
  p_gateway_metadata jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription public.customer_subscriptions%rowtype;
  v_plan public.subscription_plans%rowtype;
  v_start timestamptz := now();
  v_end timestamptz := now() + interval '1 month';
begin
  if auth.role() <> 'service_role' then
    raise exception 'Service role required' using errcode='42501';
  end if;

  if exists(select 1 from public.subscription_payments where gateway_reference=p_gateway_reference) then
    return;
  end if;

  select * into v_subscription from public.customer_subscriptions
  where paystack_subscription_code=p_subscription_code
  for update;
  if not found then raise exception 'Paystack subscription mapping not found'; end if;

  select * into v_plan from public.subscription_plans
  where plan_code=v_subscription.plan_code and active=true;
  if not found then raise exception 'Subscription plan is unavailable'; end if;
  if p_amount_cents <> v_plan.monthly_price_cents or upper(p_currency) <> 'ZAR' then
    raise exception 'Renewal amount or currency does not match the plan';
  end if;

  insert into public.subscription_payments(
    subscription_id,customer_id,plan_code,amount_cents,currency,payment_method,
    status,payment_reference,gateway_reference,gateway_status,gateway_metadata,
    confirmed_at
  ) values (
    v_subscription.id,v_subscription.customer_id,v_plan.plan_code,
    p_amount_cents,'ZAR','paystack','confirmed',p_gateway_reference,
    p_gateway_reference,'success',coalesce(p_gateway_metadata,'{}'::jsonb),now()
  );

  update public.customer_entitlements
  set status='expired',updated_at=now()
  where customer_id=v_subscription.customer_id
    and entitlement_type='subscription' and status='active';

  insert into public.customer_entitlements(
    customer_id,entitlement_type,plan_code,lead_limit,leads_used,status,period_start,period_end
  ) values (
    v_subscription.customer_id,'subscription',v_plan.plan_code,
    v_plan.monthly_lead_limit,0,'active',v_start,v_end
  );

  update public.customer_subscriptions
  set status='active',current_period_start=v_start,current_period_end=v_end,
      last_payment_at=now(),last_payment_status='success',updated_at=now()
  where id=v_subscription.id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (v_subscription.customer_id,'paystack_subscription_renewed','customer_subscription',
    v_subscription.id::text,jsonb_build_object(
      'reference',p_gateway_reference,'transaction_id',p_gateway_transaction_id,
      'plan_code',v_plan.plan_code,'period_end',v_end));
end;
$$;

revoke all on function public.apply_paystack_subscription_payment(uuid,text,text,jsonb) from public,anon,authenticated;
revoke all on function public.apply_paystack_subscription_renewal(text,text,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.apply_paystack_subscription_payment(uuid,text,text,jsonb) to service_role;
grant execute on function public.apply_paystack_subscription_renewal(text,text,text,integer,text,jsonb) to service_role;

revoke all on function public.create_paystack_subscription_request(text) from public,anon;
grant execute on function public.create_paystack_subscription_request(text) to authenticated;

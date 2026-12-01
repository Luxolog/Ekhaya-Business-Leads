-- Ekhaya Business Leads: freemium customer onboarding
-- REVIEW BEFORE APPLYING. Requires 0001_business_leads_foundation.sql.
-- This migration has NOT been applied to any Supabase project.
-- Customer registration is open; staff roles remain owner/admin provisioned.

create table if not exists public.customer_entitlements (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id) on delete cascade,
  entitlement_type text not null check (entitlement_type in ('free_trial','subscription')),
  plan_code text not null check (plan_code in ('free','starter','growth','scale')),
  lead_limit integer not null check (lead_limit > 0),
  leads_used integer not null default 0 check (leads_used >= 0 and leads_used <= lead_limit),
  status text not null default 'active' check (status in ('active','expired','cancelled','suspended')),
  period_start timestamptz not null default now(),
  period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_entitlement_period_check check (period_end is null or period_end > period_start)
);

create unique index if not exists customer_one_active_free_entitlement
on public.customer_entitlements(customer_id)
where entitlement_type = 'free_trial' and status = 'active';

create index if not exists customer_entitlements_customer_status_idx
on public.customer_entitlements(customer_id,status);

alter table public.customer_entitlements enable row level security;

create policy "customers_read_own_entitlements" on public.customer_entitlements
for select to authenticated
using (customer_id = auth.uid() or public.current_app_role() in ('owner','admin'));

grant select on public.customer_entitlements to authenticated;

create or replace function public.provision_new_customer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles(id, full_name, role, account_status)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'full_name','')), ''),
    'customer',
    'active'
  )
  on conflict (id) do nothing;

  insert into public.customer_entitlements(
    customer_id, entitlement_type, plan_code, lead_limit, leads_used, status
  )
  values (new.id, 'free_trial', 'free', 5, 0, 'active')
  on conflict do nothing;

  return new;
end;
$$;

revoke all on function public.provision_new_customer() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_business_leads on auth.users;
create trigger on_auth_user_created_business_leads
after insert on auth.users
for each row execute function public.provision_new_customer();

-- This creates five credits only. It does not allocate or disclose any lead.
-- A hardened server-side atomic allocation RPC is still required.
-- Paid plan activation must be driven by a verified payment event, never by the browser.

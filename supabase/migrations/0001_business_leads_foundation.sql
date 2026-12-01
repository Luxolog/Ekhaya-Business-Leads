-- Ekhaya Business Leads: initial isolated database blueprint
-- REVIEW BEFORE APPLYING. This migration is NOT applied to any Supabase project.
-- Deploy only into a dedicated Business Leads Supabase project, never Ekhaya Hub.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  role text not null default 'customer' check (role in ('owner','admin','researcher','customer')),
  account_status text not null default 'pending' check (account_status in ('pending','active','suspended','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.provinces (
  code text primary key,
  name text not null unique
);

insert into public.provinces(code,name) values
 ('EC','Eastern Cape'),('FS','Free State'),('GP','Gauteng'),('KZN','KwaZulu-Natal'),
 ('LP','Limpopo'),('MP','Mpumalanga'),('NC','Northern Cape'),('NW','North West'),('WC','Western Cape')
on conflict (code) do nothing;

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  legal_name text,
  trading_name text not null,
  category_id uuid references public.categories(id),
  province_code text references public.provinces(code),
  locality text,
  website_url text,
  general_business_email text,
  general_business_phone text,
  record_status text not null default 'draft' check (record_status in ('draft','active','archived','suppressed')),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id),
  status text not null default 'collected' check (status in ('collected','verified','approved','published','purchased','suppressed')),
  assigned_researcher uuid references public.profiles(id),
  source_reference text not null,
  source_url text,
  collected_at timestamptz not null default now(),
  last_verified_at timestamptz,
  lawful_basis text,
  permitted_purpose text,
  marketing_permission text not null default 'not_assessed' check (marketing_permission in ('not_assessed','permitted','not_permitted','consent_required')),
  personal_information_present boolean not null default false,
  suppression_reason text,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint leads_publication_gate check (
    status not in ('approved','published','purchased')
    or (source_reference <> '' and lawful_basis is not null and permitted_purpose is not null and last_verified_at is not null)
  ),
  constraint leads_marketing_gate check (
    marketing_permission <> 'not_assessed' or status not in ('published','purchased')
  )
);

create table if not exists public.lead_verifications (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads(id) on delete cascade,
  verifier_id uuid not null references public.profiles(id),
  verification_method text not null,
  evidence_reference text,
  outcome text not null check (outcome in ('passed','failed','needs_review')),
  notes text,
  verified_at timestamptz not null default now()
);

create table if not exists public.lead_packages (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  lead_count integer not null check (lead_count > 0),
  price_cents integer not null check (price_cents >= 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  description text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.lead_packages(name,lead_count,price_cents,description) values
 ('Starter',15,8900,'15 business leads'),
 ('Growth',30,14900,'30 business leads'),
 ('Business',50,19900,'50 business leads')
on conflict do nothing;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  status text not null default 'pending' check (status in ('pending','awaiting_eft_review','paid','fulfilled','cancelled','refunded')),
  total_cents integer not null check (total_cents >= 0),
  currency text not null default 'ZAR' check (currency = 'ZAR'),
  payment_method text not null default 'eft' check (payment_method in ('eft')),
  payment_reference text,
  eft_proof_storage_path text,
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  package_id uuid references public.lead_packages(id),
  package_name_snapshot text not null,
  quantity integer not null default 1 check (quantity > 0),
  unit_price_cents integer not null check (unit_price_cents >= 0),
  lead_count integer not null check (lead_count > 0),
  created_at timestamptz not null default now()
);

create table if not exists public.order_leads (
  order_item_id uuid not null references public.order_items(id) on delete cascade,
  lead_id uuid not null references public.leads(id),
  allocated_at timestamptz not null default now(),
  primary key(order_item_id,lead_id)
);

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  subject_reference text not null,
  purpose text not null,
  channel text,
  consent_status text not null check (consent_status in ('granted','withdrawn','not_required','not_obtained')),
  evidence_reference text,
  recorded_by uuid references public.profiles(id),
  recorded_at timestamptz not null default now(),
  expires_at timestamptz
);

create table if not exists public.suppression_entries (
  id uuid primary key default gen_random_uuid(),
  subject_hash text not null unique,
  reason text not null,
  source text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_app_role()
returns text language sql stable security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and account_status = 'active'
$$;

create or replace function public.is_staff()
returns boolean language sql stable security definer
set search_path = public
as $$
  select coalesce(public.current_app_role() in ('owner','admin','researcher'), false)
$$;

create or replace function public.has_purchased_lead(target_lead uuid)
returns boolean language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.order_leads ol
    join public.order_items oi on oi.id = ol.order_item_id
    join public.orders o on o.id = oi.order_id
    where ol.lead_id = target_lead
      and o.customer_id = auth.uid()
      and o.status in ('paid','fulfilled')
  )
$$;

alter table public.profiles enable row level security;
alter table public.provinces enable row level security;
alter table public.categories enable row level security;
alter table public.businesses enable row level security;
alter table public.leads enable row level security;
alter table public.lead_verifications enable row level security;
alter table public.lead_packages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_leads enable row level security;
alter table public.consent_records enable row level security;
alter table public.suppression_entries enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles_read_self_or_staff" on public.profiles for select to authenticated
using (id = auth.uid() or public.current_app_role() in ('owner','admin'));
-- Profile edits and role provisioning are intentionally server-managed in v1.

create policy "provinces_read_authenticated" on public.provinces for select to authenticated using (true);
create policy "categories_read_active" on public.categories for select to authenticated using (active or public.current_app_role() in ('owner','admin'));
create policy "categories_manage_admin" on public.categories for all to authenticated
using (public.current_app_role() in ('owner','admin')) with check (public.current_app_role() in ('owner','admin'));

create policy "businesses_read_admin" on public.businesses for select to authenticated using (public.current_app_role() in ('owner','admin'));
create policy "businesses_manage_admin" on public.businesses for all to authenticated
using (public.current_app_role() in ('owner','admin')) with check (public.current_app_role() in ('owner','admin'));
create policy "businesses_researcher_insert" on public.businesses for insert to authenticated
with check (public.current_app_role() = 'researcher' and created_by = auth.uid());
create policy "businesses_researcher_read_assigned" on public.businesses for select to authenticated
using (exists (select 1 from public.leads l where l.business_id = id and l.assigned_researcher = auth.uid()));

create policy "leads_read_staff_or_buyer" on public.leads for select to authenticated
using (public.current_app_role() in ('owner','admin') or (public.current_app_role() = 'researcher' and assigned_researcher = auth.uid()) or public.has_purchased_lead(id));
create policy "leads_insert_researcher" on public.leads for insert to authenticated
with check (public.current_app_role() in ('owner','admin','researcher'));
create policy "leads_update_admin" on public.leads for update to authenticated
using (public.current_app_role() in ('owner','admin'))
with check (public.current_app_role() in ('owner','admin'));
create policy "leads_update_assigned_researcher" on public.leads for update to authenticated
using (public.current_app_role() = 'researcher' and assigned_researcher = auth.uid() and status in ('collected','verified'))
with check (public.current_app_role() = 'researcher' and assigned_researcher = auth.uid() and status in ('collected','verified'));
create policy "leads_delete_admin" on public.leads for delete to authenticated
using (public.current_app_role() in ('owner','admin'));

create policy "verifications_staff_only" on public.lead_verifications for all to authenticated
using (public.is_staff()) with check (public.is_staff());
create policy "packages_read_active" on public.lead_packages for select to authenticated
using (active or public.current_app_role() in ('owner','admin'));
create policy "packages_manage_admin" on public.lead_packages for all to authenticated
using (public.current_app_role() in ('owner','admin')) with check (public.current_app_role() in ('owner','admin'));

create policy "orders_read_owner_or_staff" on public.orders for select to authenticated
using (customer_id = auth.uid() or public.current_app_role() in ('owner','admin'));
create policy "orders_create_customer" on public.orders for insert to authenticated
with check (customer_id = auth.uid() and status = 'pending');
create policy "orders_update_admin" on public.orders for update to authenticated
using (public.current_app_role() in ('owner','admin'))
with check (public.current_app_role() in ('owner','admin'));

create policy "order_items_read_owner_or_staff" on public.order_items for select to authenticated
using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.current_app_role() in ('owner','admin'))));
create policy "order_items_insert_pending_customer" on public.order_items for insert to authenticated
with check (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid() and o.status = 'pending'));

create policy "order_leads_read_buyer_or_staff" on public.order_leads for select to authenticated
using (exists (select 1 from public.order_items oi join public.orders o on o.id = oi.order_id where oi.id = order_item_id and (o.customer_id = auth.uid() or public.current_app_role() in ('owner','admin'))));
create policy "order_leads_manage_admin" on public.order_leads for all to authenticated
using (public.current_app_role() in ('owner','admin')) with check (public.current_app_role() in ('owner','admin'));

create policy "consent_staff_only" on public.consent_records for all to authenticated
using (public.is_staff()) with check (public.is_staff());
create policy "suppression_staff_only" on public.suppression_entries for all to authenticated
using (public.current_app_role() in ('owner','admin')) with check (public.current_app_role() in ('owner','admin'));
create policy "audit_read_admin" on public.audit_logs for select to authenticated
using (public.current_app_role() in ('owner','admin'));

grant select on public.provinces, public.categories, public.lead_packages to authenticated;
grant select on public.profiles to authenticated;
grant select, insert, update, delete on public.businesses, public.leads, public.lead_verifications to authenticated;
grant select, insert, update on public.orders, public.order_items to authenticated;
grant select on public.order_leads to authenticated;
grant select on public.audit_logs to authenticated;

-- Deliberately no client-side write grants for audit_logs or suppression_entries.
-- Add hardened server-side RPCs for order totals, EFT review, allocation and audit writes
-- before production. Never accept price totals or role changes from the browser.

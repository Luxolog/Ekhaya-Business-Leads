-- Ekhaya Business Leads: close draft lead and legacy order write gaps
-- REVIEW BEFORE APPLYING. Requires migrations 0001 through 0005.
-- NOT applied to any Supabase project. Never apply to Ekhaya Hub or Price Checker.

begin;

-- Researchers may create only their own collected drafts. Approval/publication
-- remains an owner/admin action and cannot be forged in the initial INSERT.
drop policy if exists "leads_insert_researcher" on public.leads;
create policy "leads_insert_researcher" on public.leads
for insert to authenticated
with check (
  (
    public.current_app_role() in ('owner','admin')
  )
  or
  (
    public.current_app_role() = 'researcher'
    and assigned_researcher = auth.uid()
    and status = 'collected'
    and approved_by is null
    and approved_at is null
    and published_at is null
  )
);

-- The legacy order tables accept client-supplied totals and item prices.
-- Disable browser inserts until a server-side checkout RPC calculates all
-- amounts and package quantities from trusted database records.
revoke insert on public.orders from authenticated;
revoke insert on public.order_items from authenticated;

-- Harden helper functions used by RLS policies against search_path changes.
create or replace function public.current_app_role()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.account_status = 'active'
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.current_app_role() in ('owner','admin','researcher'), false)
$$;

create or replace function public.has_purchased_lead(target_lead uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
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

revoke all on function public.current_app_role() from public, anon;
revoke all on function public.is_staff() from public, anon;
revoke all on function public.has_purchased_lead(uuid) from public, anon;

grant execute on function public.current_app_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.has_purchased_lead(uuid) to authenticated;

commit;

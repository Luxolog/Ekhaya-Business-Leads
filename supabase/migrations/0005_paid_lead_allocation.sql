-- Ekhaya Business Leads: paid subscription lead allocation
-- REVIEW BEFORE APPLYING. Requires migrations 0001 through 0004.
-- NOT applied to any Supabase project. Never apply to Ekhaya Hub.

create or replace function public.claim_subscription_business_leads(requested_count integer default 1)
returns table (
  allocation_id uuid,
  lead_id uuid,
  business_name text,
  category_name text,
  province_name text,
  locality text,
  website_url text,
  general_business_email text,
  general_business_phone text,
  allocated_at timestamptz,
  credits_remaining integer
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
  v_entitlement public.customer_entitlements%rowtype;
  v_claimed integer := 0;
  v_remaining integer;
  v_lead record;
  v_allocation_id uuid;
  v_allocated_at timestamptz;
begin
  if v_customer_id is null then
    raise exception 'You must sign in to claim subscription leads' using errcode = '28000';
  end if;
  if requested_count is null or requested_count < 1 or requested_count > 50 then
    raise exception 'You can request between 1 and 50 leads at a time' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = v_customer_id and p.role = 'customer' and p.account_status = 'active'
  ) then
    raise exception 'This account is not eligible to claim leads' using errcode = '42501';
  end if;

  select ce.* into v_entitlement
  from public.customer_entitlements ce
  where ce.customer_id = v_customer_id
    and ce.entitlement_type = 'subscription'
    and ce.status = 'active'
    and ce.period_end > now()
  order by ce.period_end desc, ce.created_at desc
  limit 1
  for update;

  if not found then
    raise exception 'No active paid lead allowance was found. Check your subscription status.' using errcode = 'P0001';
  end if;

  v_remaining := v_entitlement.lead_limit - v_entitlement.leads_used;
  if v_remaining < 1 then
    raise exception 'Your monthly lead allowance has been used. Check your plan renewal date.' using errcode = 'P0001';
  end if;

  for v_lead in
    select l.id as lead_id, b.trading_name as business_name,
      c.name as category_name, p.name as province_name, b.locality,
      b.website_url, b.general_business_email, b.general_business_phone
    from public.leads l
    join public.businesses b on b.id = l.business_id
    left join public.categories c on c.id = b.category_id
    left join public.provinces p on p.code = b.province_code
    where l.status = 'published'
      and l.approved_by is not null and l.approved_at is not null
      and l.published_at is not null and l.source_reference <> ''
      and l.lawful_basis is not null and l.permitted_purpose is not null
      and l.last_verified_at is not null
      and l.marketing_permission = 'permitted'
      and l.personal_information_present = false
      and l.suppression_reason is null
      and b.record_status = 'active'
      and not exists (
        select 1 from public.customer_lead_allocations existing
        where existing.customer_id = v_customer_id and existing.lead_id = l.id
      )
    order by l.published_at asc, l.id
    limit least(requested_count, v_remaining)
    for update of l skip locked
  loop
    insert into public.customer_lead_allocations as cla(
      customer_id,lead_id,entitlement_id,allocation_source
    )
    values (v_customer_id,v_lead.lead_id,v_entitlement.id,'subscription')
    returning cla.id,cla.allocated_at into v_allocation_id,v_allocated_at;

    v_claimed := v_claimed + 1;
    v_remaining := v_entitlement.lead_limit - v_entitlement.leads_used - v_claimed;

    allocation_id := v_allocation_id;
    lead_id := v_lead.lead_id;
    business_name := v_lead.business_name;
    category_name := v_lead.category_name;
    province_name := v_lead.province_name;
    locality := v_lead.locality;
    website_url := v_lead.website_url;
    general_business_email := v_lead.general_business_email;
    general_business_phone := v_lead.general_business_phone;
    allocated_at := v_allocated_at;
    credits_remaining := v_remaining;
    return next;
  end loop;

  if v_claimed = 0 then
    raise exception 'No eligible leads are available right now. No credits were used.' using errcode = 'P0001';
  end if;

  update public.customer_entitlements
  set leads_used = leads_used + v_claimed, updated_at = now()
  where id = v_entitlement.id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (
    v_customer_id,'subscription_leads_allocated','customer_entitlement',v_entitlement.id::text,
    jsonb_build_object('claimed',v_claimed,'remaining',v_remaining)
  );
end;
$$;

revoke all on function public.claim_subscription_business_leads(integer) from public, anon;
grant execute on function public.claim_subscription_business_leads(integer) to authenticated;

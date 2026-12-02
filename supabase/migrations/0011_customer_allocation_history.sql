-- Ekhaya Business Leads: secure customer allocation history
-- Requires migrations 0001 through 0010. Draft only; apply only to the dedicated
-- Business Leads Supabase project after review. Never apply to Hub or Price Checker.

create or replace function public.get_my_allocated_business_leads()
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
  allocated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_customer_id uuid := auth.uid();
begin
  if v_customer_id is null then
    raise exception 'Sign in to view allocated leads' using errcode = '28000';
  end if;

  if not exists (
    select 1 from public.profiles p
    where p.id = v_customer_id
      and p.role = 'customer'
      and p.account_status = 'active'
  ) then
    raise exception 'This account is not eligible to view allocated leads' using errcode = '42501';
  end if;

  return query
  select cla.id, l.id, b.trading_name, c.name, p.name, b.locality,
    b.website_url, b.general_business_email, b.general_business_phone, cla.allocated_at
  from public.customer_lead_allocations cla
  join public.leads l on l.id = cla.lead_id
  join public.businesses b on b.id = l.business_id
  left join public.categories c on c.id = b.category_id
  left join public.provinces p on p.code = b.province_code
  where cla.customer_id = v_customer_id
    and l.status in ('published','purchased')
    and l.suppression_reason is null
    and b.record_status = 'active'
  order by cla.allocated_at desc;
end;
$$;

revoke all on function public.get_my_allocated_business_leads() from public, anon;
grant execute on function public.get_my_allocated_business_leads() to authenticated;

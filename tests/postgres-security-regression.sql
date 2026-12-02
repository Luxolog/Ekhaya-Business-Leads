-- Integration tests against the disposable PostgreSQL CI database.
-- Seed data is synthetic and removed with the ephemeral CI service container.
\set ON_ERROR_STOP on

do $seed$
declare
  v_customer_a uuid := '10000000-0000-4000-8000-000000000001';
  v_customer_b uuid := '10000000-0000-4000-8000-000000000002';
  v_owner uuid := '20000000-0000-4000-8000-000000000001';
  v_researcher uuid := '30000000-0000-4000-8000-000000000001';
  v_business uuid;
  v_lead uuid;
  v_entitlement uuid;
begin
  insert into auth.users(id) values (v_customer_a),(v_customer_b),(v_owner),(v_researcher);
  -- The auth.users trigger provisions active customer profiles and five free credits.
  update public.profiles set role='researcher' where id=v_researcher;
  insert into public.categories(name) values ('CI Test Category') on conflict(name) do nothing;
  insert into public.businesses(trading_name,category_id,province_code,locality,created_by)
    values ('Synthetic CI Business',(select id from public.categories where name='CI Test Category'),'GP','Pretoria',v_researcher)
    returning id into v_business;
  insert into public.leads(business_id,status,assigned_researcher,source_reference,lawful_basis,permitted_purpose,last_verified_at,marketing_permission,quality_score)
    values (v_business,'collected',v_researcher,'synthetic-ci-source','test-only basis','test-only purpose',now(),'not_assessed',80)
    returning id into v_lead;
end $seed$;

-- Exercise the real researcher capture RPC: a repeated business must be blocked.
set role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $dupe$
declare
  v_category uuid;
  v_first jsonb;
  v_second jsonb;
  v_lead_count integer;
  v_business_count integer;
begin
  select id into v_category from public.categories where name='CI Test Category';
  v_first := public.create_research_business_lead(
    'Synthetic Duplicate Guard Ltd','Synthetic Duplicate Guard Ltd',v_category,
    'GP','Centurion','https://duplicate-guard.example.test',
    'contact@duplicate-guard.example.test','+27 82 555 0199',
    'synthetic-duplicate-test','https://source.example.test/business/duplicate-guard',
    'test-only lawful basis','test-only verification purpose',false
  );
  if coalesce((v_first->>'created')::boolean,false) is not true then
    raise exception 'Duplicate capture integration test: first submission was not created: %',v_first;
  end if;

  v_second := public.create_research_business_lead(
    'Synthetic Duplicate Guard Ltd','Synthetic Duplicate Guard Ltd',v_category,
    'GP','Centurion','https://duplicate-guard.example.test',
    'contact@duplicate-guard.example.test','+27 82 555 0199',
    'synthetic-duplicate-test-repeat','https://source.example.test/business/duplicate-guard',
    'test-only lawful basis','test-only verification purpose',false
  );
  if coalesce((v_second->>'created')::boolean,true) is not false
     or v_second->>'reason' <> 'possible_duplicate' then
    raise exception 'Duplicate capture integration test: repeat submission was not blocked: %',v_second;
  end if;

  select count(*) into v_lead_count
  from public.leads l
  where l.source_reference='synthetic-duplicate-test'
    and l.assigned_researcher=auth.uid();

  select count(*) into v_business_count
  from public.businesses b
  where b.trading_name='Synthetic Duplicate Guard Ltd'
    and b.general_business_email='contact@duplicate-guard.example.test';

  if v_lead_count <> 1 or v_business_count <> 1 then
    raise exception 'Capture visibility diagnostic: researcher sees % matching lead row(s) and % matching business row(s); expected one of each',
      v_lead_count,v_business_count;
  end if;
end $dupe$;
reset role;

-- Customer A must not read Customer B's profile or entitlement.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$
begin
  if exists (select 1 from public.profiles where id='10000000-0000-4000-8000-000000000002') then
    raise exception 'RLS regression: customer can read another customer profile';
  end if;
  if exists (select 1 from public.customer_entitlements where customer_id='10000000-0000-4000-8000-000000000002') then
    raise exception 'RLS regression: customer can read another customer entitlement';
  end if;
  if exists (select 1 from public.leads) then
    raise exception 'RLS regression: customer can read an unpurchased lead';
  end if;
end $$;
reset role;

-- Customer role cannot bootstrap the first owner.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$
begin
  begin
    perform public.bootstrap_first_owner('10000000-0000-4000-8000-000000000001');
    raise exception 'Security regression: authenticated customer bootstrapped owner';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;

-- Trusted service role establishes the first owner before owner-only tests.
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
select public.bootstrap_first_owner('20000000-0000-4000-8000-000000000001');
reset role;


-- Customer allocation history is persistent and strictly scoped to the signed-in customer.
reset role;
update public.businesses set record_status='active' where id=(select business_id from public.leads where source_reference='synthetic-ci-source');
update public.leads set status='published',approved_by='20000000-0000-4000-8000-000000000001',
  approved_at=now(),published_at=now(),marketing_permission='permitted',personal_information_present=false,
  quality_score=80,last_verified_at=now()
where source_reference='synthetic-ci-source';

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
select * from public.claim_free_business_leads(1);
do $$
begin
  if (select count(*) from public.get_my_allocated_business_leads()) <> 1 then
    raise exception 'Customer allocation history did not return the customer own allocated lead';
  end if;
end $$;
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000002',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$
begin
  if (select count(*) from public.get_my_allocated_business_leads()) <> 0 then
    raise exception 'RLS regression: customer can see another customer allocation history';
  end if;
end $$;
reset role;

-- The owner may manage staff, but cannot assign a second owner through this RPC.
set role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$
begin
  perform public.manage_staff_account('30000000-0000-4000-8000-000000000001','admin','active');
  if not exists (select 1 from public.profiles where id='30000000-0000-4000-8000-000000000001' and role='admin') then
    raise exception 'Owner staff provisioning did not assign admin role';
  end if;
  begin
    perform public.manage_staff_account('10000000-0000-4000-8000-000000000002','owner','active');
    raise exception 'Security regression: owner RPC assigned a second owner';
  exception when raise_exception then
    if sqlerrm = 'Security regression: owner RPC assigned a second owner' then raise; end if;
  end;
end $$;
reset role;

-- Verify that only the active owner/admin can add a suppression entry.
set role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-8000-000000000001',false);
select set_config('request.jwt.claim.role','authenticated',false);
do $$
begin
  begin
    perform public.manage_business_suppression('email','blocked@example.test','test suppression');
    raise exception 'Security regression: customer managed suppression';
  exception when insufficient_privilege then
    null;
  end;
end $$;
reset role;

-- The trusted service role cannot bootstrap a second owner.
set role service_role;
select set_config('request.jwt.claim.role','service_role',false);
do $$
begin
  begin
    perform public.bootstrap_first_owner('10000000-0000-4000-8000-000000000002');
    raise exception 'Security regression: second owner bootstrap succeeded';
  exception when raise_exception then
    if sqlerrm = 'Security regression: second owner bootstrap succeeded' then raise; end if;
  end;
end $$;
reset role;

-- Confirm the first-owner bootstrap changed only the intended profile.
do $$
begin
  if not exists (select 1 from public.profiles where id='20000000-0000-4000-8000-000000000001' and role='owner' and account_status='active') then
    raise exception 'First owner bootstrap failed';
  end if;
  if exists (select 1 from public.profiles where id='10000000-0000-4000-8000-000000000002' and role='owner') then
    raise exception 'Unexpected second owner exists';
  end if;
end $$;

select 'Database migration and RLS regression tests passed' as result;

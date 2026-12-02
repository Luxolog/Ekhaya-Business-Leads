-- Ekhaya Business Leads: duplicate detection, lead quality and suppression controls
-- REVIEW BEFORE APPLYING. Requires migrations 0001 through 0009.
-- Draft only. NOT applied to any Supabase project.
-- Never apply to Ekhaya Hub or Ekhaya Price Checker.

begin;

alter table public.leads
  add column if not exists quality_score integer not null default 0
    check (quality_score between 0 and 100),
  add column if not exists quality_flags text[] not null default '{}',
  add column if not exists quality_checked_at timestamptz;

create index if not exists leads_quality_status_idx
  on public.leads(quality_score, created_at desc);

-- Hash normalised contact identifiers immediately. Raw identifiers are never
-- stored in suppression_entries or written to the audit log.
create or replace function public.business_suppression_hash(p_kind text, p_value text)
returns text
language sql
immutable
security definer
set search_path = ''
as $$
  select encode(
    public.digest(
      convert_to(
        lower(trim(coalesce(p_kind,''))) || ':' ||
        case lower(trim(coalesce(p_kind,'')))
          when 'phone' then regexp_replace(coalesce(p_value,''),'[^0-9]','','g')
          when 'domain' then lower(regexp_replace(regexp_replace(trim(coalesce(p_value,'')),'^https?://','', 'i'),'[/#?].*$','','i'))
$$;

revoke all on function public.business_suppression_hash(text,text) from public, anon, authenticated;

create or replace function public.create_research_business_lead(
  p_trading_name text,
  p_legal_name text,
  p_category_id uuid,
  p_province_code text,
  p_locality text,
  p_website_url text,
  p_general_business_email text,
  p_general_business_phone text,
  p_source_reference text,
  p_source_url text,
  p_lawful_basis text,
  p_permitted_purpose text,
  p_personal_information_present boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_business_id uuid;
  v_lead_id uuid;
  v_name text := nullif(trim(coalesce(p_trading_name,'')),'');
  v_locality text := nullif(lower(trim(coalesce(p_locality,''))),'');
  v_province text := nullif(upper(trim(coalesce(p_province_code,''))),'');
  v_email text := nullif(lower(trim(coalesce(p_general_business_email,''))),'');
  v_phone text := nullif(regexp_replace(coalesce(p_general_business_phone,''),'[^0-9]','','g'),'');
  v_domain text;
  v_flags text[] := '{}';
  v_score integer := 100;
  v_duplicate boolean := false;
  v_suppressed boolean := false;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin','researcher')
  ) then
    raise exception 'An active researcher or administrator is required' using errcode = '42501';
  end if;

  if v_name is null or nullif(trim(coalesce(p_source_reference,'')),'') is null
     or nullif(trim(coalesce(p_lawful_basis,'')),'') is null
     or nullif(trim(coalesce(p_permitted_purpose,'')),'') is null then
    raise exception 'Trading name, source reference, lawful basis and permitted purpose are required' using errcode = '22023';
  end if;

  if p_website_url is not null and p_website_url !~* '^https://' then
    raise exception 'Business website must use HTTPS' using errcode = '22023';
  end if;
  if p_source_url is not null and p_source_url !~* '^https://' then
    raise exception 'Source URL must use HTTPS' using errcode = '22023';
  end if;

  v_domain := case when p_website_url is null then null else lower(regexp_replace(regexp_replace(p_website_url,'^https?://','', 'i'),'[/#?].*$','','i')) end;
    else lower(regexp_replace(regexp_replace(p_website_url,'^https?://','', 'i'),'[/?#].*$','','i')) end;

  -- Serialise matching submissions to reduce concurrent duplicate creation.
  perform pg_advisory_xact_lock(hashtextextended(
    coalesce(v_email,'') || '|' || coalesce(v_phone,'') || '|' ||
    coalesce(v_domain,'') || '|' || lower(v_name) || '|' ||
    coalesce(v_locality,'') || '|' || coalesce(v_province,''), 0
  ));

  select exists (
    select 1
    from public.suppression_entries se
    where (v_email is not null and se.subject_hash = public.business_suppression_hash('email',v_email))
       or (v_phone is not null and se.subject_hash = public.business_suppression_hash('phone',v_phone))
       or (v_domain is not null and se.subject_hash = public.business_suppression_hash('domain',v_domain))
  ) into v_suppressed;

  if v_suppressed then
    insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values (v_actor,'lead_capture_blocked_suppression','business_lead',
      jsonb_build_object('reason','suppression_match'));
    return jsonb_build_object('created',false,'reason','suppressed_match');
  end if;

  select exists (
    select 1
    from public.businesses b
    join public.leads l on l.business_id = b.id
    where l.status not in ('rejected','suppressed')
      and (
        (v_email is not null and lower(trim(coalesce(b.general_business_email,''))) = v_email)
        or (v_phone is not null and regexp_replace(coalesce(b.general_business_phone,''),'[^0-9]','','g') = v_phone)
      and lower(regexp_replace(regexp_replace(coalesce(b.website_url,''),'^https?://','', 'i'),'[/#?].*$','','i'))=v_value
        or (lower(trim(b.trading_name)) = lower(v_name)
          and coalesce(lower(trim(b.locality)),'') = coalesce(v_locality,'')
          and coalesce(upper(trim(b.province_code)),'') = coalesce(v_province,''))
      )
  ) into v_duplicate;

  if v_duplicate then
    insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values (v_actor,'lead_capture_blocked_possible_duplicate','business_lead',
      jsonb_build_object('matching_fields_present',
        jsonb_build_array(v_email is not null,v_phone is not null,v_domain is not null)));
    return jsonb_build_object('created',false,'reason','possible_duplicate');
  end if;

  if p_website_url is null then v_flags := array_append(v_flags,'missing_website'); v_score := v_score - 15; end if;
  if v_email is null and v_phone is null then v_flags := array_append(v_flags,'missing_business_contact'); v_score := v_score - 25; end if;
  if v_locality is null or v_province is null then v_flags := array_append(v_flags,'incomplete_location'); v_score := v_score - 10; end if;
  if p_source_url is null then v_flags := array_append(v_flags,'source_url_not_recorded'); v_score := v_score - 10; end if;
  if p_personal_information_present then v_flags := array_append(v_flags,'personal_information_requires_separate_assessment'); v_score := v_score - 40; end if;

  insert into public.businesses(
    trading_name,legal_name,category_id,province_code,locality,website_url,
    general_business_email,general_business_phone,created_by
  ) values (
    v_name,nullif(trim(coalesce(p_legal_name,'')),''),p_category_id,v_province,
    nullif(trim(coalesce(p_locality,'')),''),p_website_url,v_email,
    nullif(trim(coalesce(p_general_business_phone,'')),''),v_actor
  ) returning id into v_business_id;

  insert into public.leads(
    business_id,status,assigned_researcher,source_reference,source_url,
    lawful_basis,permitted_purpose,marketing_permission,
    personal_information_present,quality_score,quality_flags,quality_checked_at
  ) values (
    v_business_id,'collected',v_actor,trim(p_source_reference),p_source_url,
    trim(p_lawful_basis),trim(p_permitted_purpose),'not_assessed',
    coalesce(p_personal_information_present,false),greatest(v_score,0),v_flags,now()
  ) returning id into v_lead_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (v_actor,'lead_captured_with_quality_check','lead',v_lead_id::text,
    jsonb_build_object('quality_score',greatest(v_score,0),'quality_flags',to_jsonb(v_flags)));

  return jsonb_build_object('created',true,'lead_id',v_lead_id,
    'quality_score',greatest(v_score,0),'quality_flags',to_jsonb(v_flags));
end;
$$;

-- A score below 60 cannot be approved/published. NOT VALID preserves
-- pre-existing records for manual re-scoring while enforcing all new changes.
alter table public.leads
  add constraint leads_quality_approval_gate
  check (status not in ('approved','published','purchased') or quality_score >= 60)
  not valid;

create or replace function public.manage_business_suppression(
  p_kind text,
  p_value text,
  p_reason text,
  p_source text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_value text := trim(coalesce(p_value,''));
  v_hash text;
  v_kind text := lower(trim(coalesce(p_kind,'')));
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin')
  ) then
    raise exception 'Only an active owner or administrator may manage suppression entries' using errcode = '42501';
  end if;
  if v_kind not in ('email','phone','domain') or v_value = ''
     or nullif(trim(coalesce(p_reason,'')),'') is null then
    raise exception 'Choose email, phone or domain and provide a value and reason' using errcode = '22023';
  end if;
  if v_kind = 'email' and v_value !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  if v_kind = 'phone' and length(regexp_replace(v_value,'[^0-9]','','g')) < 7 then
    raise exception 'Enter a valid phone number' using errcode = '22023';
  end if;
  if v_kind = 'domain' then
    v_value := lower(regexp_replace(regexp_replace(v_value,'^https?://','', 'i'),'[/?#].*$','','i'));
    if v_value = '' then raise exception 'Enter a valid domain' using errcode = '22023'; end if;
  end if;

  v_hash := public.business_suppression_hash(v_kind,v_value);
  insert into public.suppression_entries(subject_hash,reason,source)
  values (v_hash,left(trim(p_reason),500),nullif(left(trim(coalesce(p_source,'')),500),''))
  on conflict(subject_hash) do update
    set reason = excluded.reason, source = excluded.source;

  if v_kind = 'email' then
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id and lower(trim(coalesce(b.general_business_email,'')))=lower(v_value)
      and l.status <> 'rejected';
  elsif v_kind = 'phone' then
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id
      and regexp_replace(coalesce(b.general_business_phone,''),'[^0-9]','','g')=regexp_replace(v_value,'[^0-9]','','g')
      and l.status <> 'rejected';
  else
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id
      and lower(regexp_replace(regexp_replace(coalesce(b.website_url,''),'^https?://','', 'i'),'[/#?].*$','','i'))=v_value
      and l.status <> 'rejected';
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values (v_actor,'suppression_entry_created_or_updated','suppression_entry',
    jsonb_build_object('kind',v_kind,'subject_hash',v_hash,'reason',left(trim(p_reason),500)));
end;
$$;

revoke all on function public.create_research_business_lead(text,text,uuid,text,text,text,text,text,text,text,text,text,boolean) from public, anon;
revoke all on function public.manage_business_suppression(text,text,text,text) from public, anon;
grant execute on function public.create_research_business_lead(text,text,uuid,text,text,text,text,text,text,text,text,text,boolean) to authenticated;
grant execute on function public.manage_business_suppression(text,text,text,text) to authenticated;

commit;
,'','i'))
          else lower(trim(coalesce(p_value,'')))
        end,
        'UTF8'
      ),
      'sha256'
    ),
    'hex'
  )
$$;

revoke all on function public.business_suppression_hash(text,text) from public, anon, authenticated;

create or replace function public.create_research_business_lead(
  p_trading_name text,
  p_legal_name text,
  p_category_id uuid,
  p_province_code text,
  p_locality text,
  p_website_url text,
  p_general_business_email text,
  p_general_business_phone text,
  p_source_reference text,
  p_source_url text,
  p_lawful_basis text,
  p_permitted_purpose text,
  p_personal_information_present boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_business_id uuid;
  v_lead_id uuid;
  v_name text := nullif(trim(coalesce(p_trading_name,'')),'');
  v_locality text := nullif(lower(trim(coalesce(p_locality,''))),'');
  v_province text := nullif(upper(trim(coalesce(p_province_code,''))),'');
  v_email text := nullif(lower(trim(coalesce(p_general_business_email,''))),'');
  v_phone text := nullif(regexp_replace(coalesce(p_general_business_phone,''),'[^0-9]','','g'),'');
  v_domain text;
  v_flags text[] := '{}';
  v_score integer := 100;
  v_duplicate boolean := false;
  v_suppressed boolean := false;
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin','researcher')
  ) then
    raise exception 'An active researcher or administrator is required' using errcode = '42501';
  end if;

  if v_name is null or nullif(trim(coalesce(p_source_reference,'')),'') is null
     or nullif(trim(coalesce(p_lawful_basis,'')),'') is null
     or nullif(trim(coalesce(p_permitted_purpose,'')),'') is null then
    raise exception 'Trading name, source reference, lawful basis and permitted purpose are required' using errcode = '22023';
  end if;

  if p_website_url is not null and p_website_url !~* '^https://' then
    raise exception 'Business website must use HTTPS' using errcode = '22023';
  end if;
  if p_source_url is not null and p_source_url !~* '^https://' then
    raise exception 'Source URL must use HTTPS' using errcode = '22023';
  end if;

  v_domain := case when p_website_url is null then null else lower(regexp_replace(regexp_replace(p_website_url,'^https?://','', 'i'),'[/#?].*$','','i')) end;
    else lower(regexp_replace(regexp_replace(p_website_url,'^https?://','', 'i'),'[/?#].*$','','i')) end;

  -- Serialise matching submissions to reduce concurrent duplicate creation.
  perform pg_advisory_xact_lock(hashtextextended(
    coalesce(v_email,'') || '|' || coalesce(v_phone,'') || '|' ||
    coalesce(v_domain,'') || '|' || lower(v_name) || '|' ||
    coalesce(v_locality,'') || '|' || coalesce(v_province,''), 0
  ));

  select exists (
    select 1
    from public.suppression_entries se
    where (v_email is not null and se.subject_hash = public.business_suppression_hash('email',v_email))
       or (v_phone is not null and se.subject_hash = public.business_suppression_hash('phone',v_phone))
       or (v_domain is not null and se.subject_hash = public.business_suppression_hash('domain',v_domain))
  ) into v_suppressed;

  if v_suppressed then
    insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values (v_actor,'lead_capture_blocked_suppression','business_lead',
      jsonb_build_object('reason','suppression_match'));
    return jsonb_build_object('created',false,'reason','suppressed_match');
  end if;

  select exists (
    select 1
    from public.businesses b
    join public.leads l on l.business_id = b.id
    where l.status not in ('rejected','suppressed')
      and (
        (v_email is not null and lower(trim(coalesce(b.general_business_email,''))) = v_email)
        or (v_phone is not null and regexp_replace(coalesce(b.general_business_phone,''),'[^0-9]','','g') = v_phone)
      and lower(regexp_replace(regexp_replace(coalesce(b.website_url,''),'^https?://','', 'i'),'[/#?].*$','','i'))=v_value
        or (lower(trim(b.trading_name)) = lower(v_name)
          and coalesce(lower(trim(b.locality)),'') = coalesce(v_locality,'')
          and coalesce(upper(trim(b.province_code)),'') = coalesce(v_province,''))
      )
  ) into v_duplicate;

  if v_duplicate then
    insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values (v_actor,'lead_capture_blocked_possible_duplicate','business_lead',
      jsonb_build_object('matching_fields_present',
        jsonb_build_array(v_email is not null,v_phone is not null,v_domain is not null)));
    return jsonb_build_object('created',false,'reason','possible_duplicate');
  end if;

  if p_website_url is null then v_flags := array_append(v_flags,'missing_website'); v_score := v_score - 15; end if;
  if v_email is null and v_phone is null then v_flags := array_append(v_flags,'missing_business_contact'); v_score := v_score - 25; end if;
  if v_locality is null or v_province is null then v_flags := array_append(v_flags,'incomplete_location'); v_score := v_score - 10; end if;
  if p_source_url is null then v_flags := array_append(v_flags,'source_url_not_recorded'); v_score := v_score - 10; end if;
  if p_personal_information_present then v_flags := array_append(v_flags,'personal_information_requires_separate_assessment'); v_score := v_score - 40; end if;

  insert into public.businesses(
    trading_name,legal_name,category_id,province_code,locality,website_url,
    general_business_email,general_business_phone,created_by
  ) values (
    v_name,nullif(trim(coalesce(p_legal_name,'')),''),p_category_id,v_province,
    nullif(trim(coalesce(p_locality,'')),''),p_website_url,v_email,
    nullif(trim(coalesce(p_general_business_phone,'')),''),v_actor
  ) returning id into v_business_id;

  insert into public.leads(
    business_id,status,assigned_researcher,source_reference,source_url,
    lawful_basis,permitted_purpose,marketing_permission,
    personal_information_present,quality_score,quality_flags,quality_checked_at
  ) values (
    v_business_id,'collected',v_actor,trim(p_source_reference),p_source_url,
    trim(p_lawful_basis),trim(p_permitted_purpose),'not_assessed',
    coalesce(p_personal_information_present,false),greatest(v_score,0),v_flags,now()
  ) returning id into v_lead_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (v_actor,'lead_captured_with_quality_check','lead',v_lead_id::text,
    jsonb_build_object('quality_score',greatest(v_score,0),'quality_flags',to_jsonb(v_flags)));

  return jsonb_build_object('created',true,'lead_id',v_lead_id,
    'quality_score',greatest(v_score,0),'quality_flags',to_jsonb(v_flags));
end;
$$;

create or replace function public.manage_business_suppression(
  p_kind text,
  p_value text,
  p_reason text,
  p_source text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_value text := trim(coalesce(p_value,''));
  v_hash text;
  v_kind text := lower(trim(coalesce(p_kind,'')));
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin')
  ) then
    raise exception 'Only an active owner or administrator may manage suppression entries' using errcode = '42501';
  end if;
  if v_kind not in ('email','phone','domain') or v_value = ''
     or nullif(trim(coalesce(p_reason,'')),'') is null then
    raise exception 'Choose email, phone or domain and provide a value and reason' using errcode = '22023';
  end if;
  if v_kind = 'email' and v_value !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address' using errcode = '22023';
  end if;
  if v_kind = 'phone' and length(regexp_replace(v_value,'[^0-9]','','g')) < 7 then
    raise exception 'Enter a valid phone number' using errcode = '22023';
  end if;
  if v_kind = 'domain' then
    v_value := lower(regexp_replace(regexp_replace(v_value,'^https?://','', 'i'),'[/?#].*$','','i'));
    if v_value = '' then raise exception 'Enter a valid domain' using errcode = '22023'; end if;
  end if;

  v_hash := public.business_suppression_hash(v_kind,v_value);
  insert into public.suppression_entries(subject_hash,reason,source)
  values (v_hash,left(trim(p_reason),500),nullif(left(trim(coalesce(p_source,'')),500),''))
  on conflict(subject_hash) do update
    set reason = excluded.reason, source = excluded.source;

  if v_kind = 'email' then
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id and lower(trim(coalesce(b.general_business_email,'')))=lower(v_value)
      and l.status <> 'rejected';
  elsif v_kind = 'phone' then
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id
      and regexp_replace(coalesce(b.general_business_phone,''),'[^0-9]','','g')=regexp_replace(v_value,'[^0-9]','','g')
      and l.status <> 'rejected';
  else
    update public.leads l set status='suppressed',suppression_reason=left(trim(p_reason),500),updated_at=now()
    from public.businesses b where b.id=l.business_id
      and lower(regexp_replace(regexp_replace(coalesce(b.website_url,''),'^https?://','', 'i'),'[/#?].*$','','i'))=v_value
      and l.status <> 'rejected';
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values (v_actor,'suppression_entry_created_or_updated','suppression_entry',
    jsonb_build_object('kind',v_kind,'subject_hash',v_hash,'reason',left(trim(p_reason),500)));
end;
$$;

revoke all on function public.create_research_business_lead(text,text,uuid,text,text,text,text,text,text,text,text,text,boolean) from public, anon;
revoke all on function public.manage_business_suppression(text,text,text,text) from public, anon;
grant execute on function public.create_research_business_lead(text,text,uuid,text,text,text,text,text,text,text,text,text,boolean) to authenticated;
grant execute on function public.manage_business_suppression(text,text,text,text) to authenticated;

commit;

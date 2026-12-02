-- Ekhaya Business Leads: owner review and controlled publication
-- REVIEW BEFORE APPLYING. Requires migrations 0001 through 0008.
-- Draft only: this migration has NOT been applied to any Supabase project.
-- Never apply to Ekhaya Hub or Ekhaya Price Checker.

begin;

alter table public.leads
  drop constraint if exists leads_status_check;

alter table public.leads
  add constraint leads_status_check
  check (status in ('collected','verified','approved','published','purchased','suppressed','rejected'));

alter table public.leads
  add column if not exists owner_review_note text,
  add column if not exists owner_reviewed_at timestamptz;

create index if not exists leads_owner_review_queue_idx
  on public.leads(status, last_verified_at desc)
  where status in ('verified','approved');

create or replace function public.owner_review_business_lead(
  p_lead_id uuid,
  p_decision text,
  p_review_note text default null,
  p_marketing_permission_confirmed boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_lead public.leads%rowtype;
  v_note text := nullif(left(trim(coalesce(p_review_note,'')),1000),'');
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin')
  ) then
    raise exception 'Only an active owner or administrator may review leads' using errcode = '42501';
  end if;

  if p_decision not in ('approve','reject','return') then
    raise exception 'Invalid lead review decision' using errcode = '22023';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found' using errcode = 'P0002';
  end if;

  if v_lead.status <> 'verified' then
    raise exception 'Only verified leads can enter owner review' using errcode = '55000';
  end if;

  if p_decision = 'approve' then
    if p_marketing_permission_confirmed is distinct from true then
      raise exception 'Confirm that the proposed use is permitted before approval' using errcode = '22023';
    end if;
    if v_lead.source_reference is null or trim(v_lead.source_reference) = ''
       or v_lead.lawful_basis is null or trim(v_lead.lawful_basis) = ''
       or v_lead.permitted_purpose is null or trim(v_lead.permitted_purpose) = ''
       or v_lead.last_verified_at is null
       or v_lead.personal_information_present
       or v_lead.suppression_reason is not null
       or not exists (
         select 1 from public.lead_verifications lv
         where lv.lead_id = v_lead.id and lv.outcome = 'passed'
       )
    then
      raise exception 'Lead is missing required provenance, verification or eligibility information' using errcode = '23514';
    end if;

    update public.leads
    set status = 'approved',
        marketing_permission = 'permitted',
        approved_by = v_actor,
        approved_at = now(),
        owner_review_note = v_note,
        owner_reviewed_at = now(),
        updated_at = now()
    where id = p_lead_id;

    update public.businesses
    set record_status = 'active', updated_at = now()
    where id = v_lead.business_id;
  elsif p_decision = 'reject' then
    update public.leads
    set status = 'rejected',
        owner_review_note = v_note,
        owner_reviewed_at = now(),
        updated_at = now()
    where id = p_lead_id;
  else
    update public.leads
    set status = 'collected',
        last_verified_at = null,
        owner_review_note = v_note,
        owner_reviewed_at = now(),
        updated_at = now()
    where id = p_lead_id;
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (
    v_actor,
    case p_decision when 'approve' then 'lead_approved' when 'reject' then 'lead_rejected' else 'lead_returned_for_correction' end,
    'lead',
    p_lead_id::text,
    jsonb_build_object('decision',p_decision,'review_note',v_note,
      'marketing_permission_confirmed',coalesce(p_marketing_permission_confirmed,false))
  );
end;
$$;

create or replace function public.owner_publish_business_lead(
  p_lead_id uuid,
  p_review_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_lead public.leads%rowtype;
  v_note text := nullif(left(trim(coalesce(p_review_note,'')),1000),'');
begin
  if v_actor is null or not exists (
    select 1 from public.profiles p
    where p.id = v_actor and p.account_status = 'active'
      and p.role in ('owner','admin')
  ) then
    raise exception 'Only an active owner or administrator may publish leads' using errcode = '42501';
  end if;

  select * into v_lead
  from public.leads
  where id = p_lead_id
  for update;

  if not found then
    raise exception 'Lead not found' using errcode = 'P0002';
  end if;

  if v_lead.status <> 'approved'
     or v_lead.approved_by is null
     or v_lead.approved_at is null
     or v_lead.source_reference is null or trim(v_lead.source_reference) = ''
     or v_lead.lawful_basis is null or trim(v_lead.lawful_basis) = ''
     or v_lead.permitted_purpose is null or trim(v_lead.permitted_purpose) = ''
     or v_lead.last_verified_at is null
     or v_lead.marketing_permission <> 'permitted'
     or v_lead.personal_information_present
     or v_lead.suppression_reason is not null
     or not exists (
       select 1 from public.lead_verifications lv
       where lv.lead_id = v_lead.id and lv.outcome = 'passed'
     )
     or not exists (
       select 1 from public.businesses b
       where b.id = v_lead.business_id and b.record_status = 'active'
     )
  then
    raise exception 'Lead does not satisfy the publication eligibility checks' using errcode = '23514';
  end if;

  update public.leads
  set status = 'published',
      published_at = now(),
      owner_review_note = coalesce(v_note,owner_review_note),
      owner_reviewed_at = now(),
      updated_at = now()
  where id = p_lead_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (v_actor,'lead_published','lead',p_lead_id::text,
    jsonb_build_object('published_at',now(),'review_note',v_note));
end;
$$;

revoke all on function public.owner_review_business_lead(uuid,text,text,boolean) from public, anon;
revoke all on function public.owner_publish_business_lead(uuid,text) from public, anon;
grant execute on function public.owner_review_business_lead(uuid,text,text,boolean) to authenticated;
grant execute on function public.owner_publish_business_lead(uuid,text) to authenticated;

commit;

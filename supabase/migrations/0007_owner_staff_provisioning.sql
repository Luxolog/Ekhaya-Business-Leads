-- Ekhaya Business Leads: controlled owner bootstrap and staff provisioning.
-- REVIEW AND TEST BEFORE APPLYING. Requires migrations 0001 through 0006.
-- No owner is selected by email or public signup metadata.
-- The first owner must be bootstrapped by a trusted operator using a verified auth.users UUID.

begin;

create or replace function public.bootstrap_first_owner(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.role() <> 'service_role' then
    raise exception 'Only the trusted service role may bootstrap the first owner';
  end if;

  perform pg_advisory_xact_lock(hashtext('ekhaya-business-leads-first-owner'));

  if exists (select 1 from public.profiles where role = 'owner') then
    raise exception 'An owner account already exists';
  end if;

  update public.profiles
  set role = 'owner',
      account_status = 'active',
      updated_at = now()
  where id = p_user_id;

  if not found then
    raise exception 'Target user profile does not exist';
  end if;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (null, 'owner_bootstrapped', 'profile', p_user_id::text, jsonb_build_object('method','trusted_service_role'));
end;
$$;

revoke all on function public.bootstrap_first_owner(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_first_owner(uuid) to service_role;

create or replace function public.manage_staff_account(
  p_user_id uuid,
  p_role text,
  p_account_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_role text;
  v_old_status text;
begin
  if auth.uid() is null or public.current_app_role() <> 'owner' then
    raise exception 'Only the active owner may manage staff accounts';
  end if;

  if p_user_id is null or p_user_id = auth.uid() then
    raise exception 'A different target account must be selected';
  end if;

  if p_role is null or p_role not in ('admin','researcher') then
    raise exception 'Only admin or researcher roles may be assigned here';
  end if;

  if p_account_status is null or p_account_status not in ('active','suspended','closed') then
    raise exception 'Invalid account status';
  end if;

  select role, account_status
    into v_old_role, v_old_status
  from public.profiles
  where id = p_user_id
  for update;

  if not found then
    raise exception 'Target profile does not exist';
  end if;

  update public.profiles
  set role = p_role,
      account_status = p_account_status,
      updated_at = now()
  where id = p_user_id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'staff_access_changed',
    'profile',
    p_user_id::text,
    jsonb_build_object(
      'old_role', v_old_role,
      'new_role', p_role,
      'old_status', v_old_status,
      'new_status', p_account_status
    )
  );
end;
$$;

revoke all on function public.manage_staff_account(uuid,text,text) from public, anon;
grant execute on function public.manage_staff_account(uuid,text,text) to authenticated;

commit;

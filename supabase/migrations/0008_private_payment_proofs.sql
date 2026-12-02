-- Ekhaya Business Leads: private EFT proof storage.
-- Requires migrations 0001 through 0007. Review and test before applying.
-- This migration has NOT been applied to a Supabase project.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-leads-payment-proofs',
  'business-leads-payment-proofs',
  false,
  5242880,
  array['application/pdf','image/jpeg','image/png']::text[]
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['application/pdf','image/jpeg','image/png']::text[];

-- A customer may upload only beneath their own UUID/payment UUID folder,
-- and only while that payment is still pending. Proofs are immutable after upload.
drop policy if exists "customers_upload_own_pending_payment_proof" on storage.objects;
create policy "customers_upload_own_pending_payment_proof"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'business-leads-payment-proofs'
  and (storage.foldername(name))[1] = auth.uid()::text
  and exists (
    select 1
    from public.subscription_payments p
    where p.id::text = (storage.foldername(name))[2]
      and p.customer_id = auth.uid()
      and p.status = 'pending'
  )
);

-- Customers can read only their own proof; active owners/admins can read for reconciliation.
drop policy if exists "customers_and_admins_read_payment_proofs" on storage.objects;
create policy "customers_and_admins_read_payment_proofs"
on storage.objects for select to authenticated
using (
  bucket_id = 'business-leads-payment-proofs'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or public.current_app_role() in ('owner','admin')
  )
);

-- Deliberately no UPDATE or DELETE policy: submitted evidence is not replaceable or removable
-- through the client. Corrections require a separate audited administrative workflow.

-- Harden the submission RPC: a customer cannot submit an arbitrary or nonexistent path.
create or replace function public.submit_subscription_eft(
  p_payment_id uuid,
  p_bank_reference text,
  p_proof_storage_path text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := auth.uid();
  v_path text := trim(coalesce(p_proof_storage_path,''));
begin
  if v_customer is null then
    raise exception 'Sign in to submit payment details' using errcode = '28000';
  end if;
  if nullif(trim(coalesce(p_bank_reference,'')),'') is null then
    raise exception 'Enter the bank payment reference' using errcode = '22023';
  end if;
  if v_path = ''
     or split_part(v_path,'/',1) <> v_customer::text
     or split_part(v_path,'/',2) <> p_payment_id::text then
    raise exception 'Upload proof to your private payment folder first' using errcode = '22023';
  end if;

  if not exists (
    select 1 from storage.objects o
    where o.bucket_id = 'business-leads-payment-proofs'
      and o.name = v_path
  ) then
    raise exception 'The uploaded proof could not be found in private storage' using errcode = '22023';
  end if;

  update public.subscription_payments
  set customer_bank_reference = trim(p_bank_reference),
      proof_storage_path = v_path,
      status = 'submitted',
      updated_at = now()
  where id = p_payment_id
    and customer_id = v_customer
    and status = 'pending';

  if not found then
    raise exception 'Payment request not found or already submitted' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.submit_subscription_eft(uuid,text,text) from public, anon;
grant execute on function public.submit_subscription_eft(uuid,text,text) to authenticated;

commit;

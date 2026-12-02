-- Correct researcher visibility for the business linked to an assigned lead.
-- The explicit outer-table qualification prevents "id" resolving to leads.id.
-- Draft only: NOT applied to any hosted Supabase project.

begin;

drop policy if exists "businesses_researcher_read_assigned" on public.businesses;

create policy "businesses_researcher_read_assigned" on public.businesses
for select to authenticated
using (
  exists (
    select 1
    from public.leads l
    where l.business_id = businesses.id
      and l.assigned_researcher = auth.uid()
  )
);

commit;

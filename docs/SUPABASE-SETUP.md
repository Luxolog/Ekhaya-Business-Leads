# Supabase setup — not yet connected

This repository contains a draft migration and Supabase client helpers. No Supabase project has been created or connected.

## Required before enabling login

1. Create or designate a dedicated Supabase project for Ekhaya Business Leads. Do not reuse the Ekhaya Hub project or the Price Checker project.
2. Review `supabase/migrations/0001_business_leads_foundation.sql` with a security reviewer. It is a starting point, not a production-approved migration.
3. Apply it only to the dedicated project after approval.
4. Configure Supabase Auth site URL and redirect URLs for the eventual production domain.
5. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local development and the relevant hosting environment.
6. Never put a service-role key in browser code or a `NEXT_PUBLIC_*` variable.

## Important security work still required

- Add tested server-side RPCs for role provisioning, package checkout, price calculation, EFT review, lead allocation, and audit writes.
- Restrict order item creation so a customer cannot choose their own price, package quantity, or lead count.
- Add server-side role checks and protected layouts / route handlers for owner, admin, researcher and customer routes.
- Add a tested invitation-only account onboarding flow. Do not permit public self-registration.
- Add automated RLS tests for anonymous, customer A, customer B, researcher, administrator and owner.
- Review every policy for cross-table access and ensure no personal data can be enumerated.
- Add storage buckets and policies for EFT proof only after the payment workflow is designed.
- Add retention, correction, deletion, objection and suppression procedures aligned to the organisation's POPIA obligations.

## Current login page behaviour

The login page uses Supabase password authentication if the environment variables are configured. Without them, it displays a configuration error. It does not create accounts, assign roles, or guarantee access to protected dashboards. The dashboard preview routes are not yet protected and must not contain real records.

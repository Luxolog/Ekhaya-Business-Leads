# Supabase setup — not yet connected

This repository contains draft migrations and Supabase client helpers. No Supabase project has been created or connected.

## Customer access model

Ekhaya Business Leads is a self-service freemium marketplace:

- Customers can register themselves with email and password.
- Email verification must be enabled in Supabase Auth before customer access is allowed.
- Database migration 0002 creates a customer profile and a five-lead free entitlement for a newly registered auth user.
- Customers may later subscribe to a paid monthly plan. Paid subscription activation and recurring billing are not implemented yet.
- Staff access is separate: researcher, administrator and owner roles must be provisioned by an authorised owner/admin workflow. Public registration must never allow a user to choose a staff role.

The five free leads are a usage entitlement, not an automatic disclosure of five records. A lead must still be verified, approved, available and lawful to provide. The entitlement must be consumed atomically by a server-side allocation function before any lead details are disclosed.

## Required before enabling registration

1. Create or designate a dedicated Supabase project for Ekhaya Business Leads. Do not reuse the Ekhaya Hub project or the Price Checker project.
2. Review both migrations in the supabase/migrations folder with a security reviewer. They are development drafts, not production-approved migrations.
3. Apply them only to the dedicated project after approval.
4. Enable email confirmation in Supabase Auth and configure the correct site URL and redirect URLs.
5. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in local development and the relevant hosting environment.
6. Never put a service-role key in browser code or a NEXT_PUBLIC variable.
7. Test duplicate signups, unverified email, confirmed signup, profile creation, one-time free entitlement, suspended accounts and repeated free-credit claims.
8. Add a secure server-side lead allocation function that checks available inventory and decrements free credits atomically. Do not expose leads by merely showing an entitlement count.
9. Implement paid subscription checkout, webhook verification, renewals, cancellations, failed-payment handling and plan-change rules before charging customers.

## Important security work still required

- Add tested server-side RPCs for role provisioning, package checkout, price calculation, EFT review, lead allocation and audit writes.
- Restrict order item creation so a customer cannot choose their own price, package quantity or lead count.
- Add server-side role checks and protected layouts / route handlers for owner, admin, researcher and customer routes.
- Add automated RLS and RPC tests for anonymous users, unverified users, customer A, customer B, researcher, administrator and owner. Include concurrent claim requests, no-inventory behaviour, exhausted credits, duplicate lead prevention, suspended accounts and rollback on failure.
- Review every policy for cross-table access and ensure no personal data can be enumerated.
- Add storage buckets and policies for EFT proof only after the payment workflow is designed.
- Add retention, correction, deletion, objection and suppression procedures aligned to the organisation's POPIA obligations.

## Current registration and login behaviour

The registration page calls Supabase Auth sign-up and requests email verification. It does not grant a staff role. The five-lead entitlement is created by the database trigger only after migration 0002 is applied. The customer workspace now calls the `claim_free_business_leads` RPC and displays allocated results, but it cannot work until migrations 0001–0003 are reviewed and applied to the dedicated project. Login and dashboard routes still need full server-side protection. Paid subscriptions and recurring billing are not implemented. Do not put real leads or customer data into the preview.

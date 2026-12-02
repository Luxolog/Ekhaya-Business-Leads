# Supabase setup — not yet connected

This repository contains draft migrations and Supabase client helpers. No Supabase project has been created or connected.

## Customer access model

Ekhaya Business Leads is a self-service freemium marketplace:

- Customers can register themselves and must verify their email.
- Migration 0002 provisions a customer profile and five free lead credits after an auth user is created.
- Customers can request a monthly Starter (R89 / 15 leads), Growth (R149 / 30 leads) or Business (R199 / 50 leads) subscription from the billing page.
- Migration 0004 creates a server-priced EFT payment request. Customers cannot set prices or mark payments as paid.
- An active owner/admin must review a submitted EFT through the `review_subscription_eft` RPC. Only an approved payment activates the subscription and creates the monthly lead entitlement.
- Migration 0005 adds atomic allocation against paid monthly credits.
- Migration 0006 restricts researcher-created leads to collected drafts, disables direct customer inserts into legacy order tables pending trusted checkout, and hardens RLS helper function search paths.
- Migration 0007 adds a one-time service-role-only first-owner bootstrap and an owner-only staff-account management RPC. It cannot promote a public registrant to owner. The first owner must be an existing, verified account selected by the trusted operator using its auth user UUID.
- Middleware and server layouts check the authenticated user's active profile role for owner, researcher, customer and billing areas.
- This is a manual EFT foundation, not automatic recurring billing. No payment gateway, card debit or scheduled collection is configured.

The five free leads and paid monthly credits are usage entitlements, not automatic disclosure of records. Every lead must still be verified, approved, available and lawful to provide. Allocation consumes credits atomically before business details are returned.

## Draft migration order

1. `0001_business_leads_foundation.sql`
2. `0002_freemium_customer_entitlements.sql`
3. `0003_atomic_free_lead_allocation.sql`
4. `0004_subscription_and_eft_billing.sql`
5. `0005_paid_lead_allocation.sql`
6. `0006_security_hardening.sql`
7. `0007_owner_staff_provisioning.sql`

These migrations are drafts and have **not** been applied to any Supabase project. Review and test all SQL before use.

## First-owner and staff setup

1. Create and verify the intended owner account through the normal customer registration flow only after the dedicated project is ready.
2. Record the verified account's Auth user UUID from the trusted Supabase dashboard.
3. After all migrations are reviewed and applied to the dedicated Business Leads database, invoke `bootstrap_first_owner(p_user_id)` once from a trusted service-role context. Never expose the service-role key in browser code, a public endpoint or a `NEXT_PUBLIC_` variable.
4. The bootstrap function serializes concurrent attempts and refuses to run if an owner already exists.
5. The active owner may then call `manage_staff_account(p_user_id, p_role, p_account_status)` for existing profiles, assigning only `admin` or `researcher` and an allowed account status. Every change is written to the audit log.
6. Test role assignment, suspension, denial of self-change, denial of customer role escalation and unauthorised RPC calls before using real staff accounts.

Do not send credentials, service-role keys or private user data through chat or commit them to this public repository.

## Required before enabling registration or billing

1. Create or designate a dedicated Supabase project for Ekhaya Business Leads. Do not reuse Ekhaya Hub or Price Checker.
2. Have the complete migration set reviewed by a qualified SQL/security reviewer. Validate function syntax, RLS behaviour, trigger behaviour, concurrency and rollback on a disposable test database.
3. Apply migrations only to the dedicated project after review.
4. Enable email confirmation in Supabase Auth and configure the correct site URL and redirect URLs.
5. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local development and the relevant hosting environment.
6. Never put a service-role key in browser code or a `NEXT_PUBLIC` variable.
7. Test duplicate signups, unverified email, confirmed signup, profile creation, one-time free entitlement, suspended accounts and repeated free-credit claims.
8. Configure a verified business bank account and publish payment instructions only after ownership and details are confirmed. Do not ask customers to pay to unverified details.
9. Configure a private storage bucket and customer-scoped upload policies before enabling proof-of-payment upload.
10. Add an administrator billing review interface that invokes `review_subscription_eft`; do not expose payment approval to customers.
11. Test successful/rejected EFT, duplicate payment requests, plan changes, period boundaries, exhausted credits and renewal behaviour.
12. Configure the public site URL and email confirmation templates before opening customer registration.

## Remaining security and product work

- Build operational owner/admin and researcher workspaces; current pages are previews.
- Implement secure EFT proof upload UI and private bucket policies.
- Add the administrator payment-review interface and audit-friendly review workflow.
- Add automated subscription expiry/renewal handling if required; this is not automatic recurring billing.
- Add automated RLS and RPC tests for anonymous users, unverified users, customer A, customer B, researcher, administrator and owner.
- Validate that only approved, current, non-personal business records with an explicit permitted marketing purpose can be allocated. POPIA and direct-marketing compliance require legal review.
- Add retention, correction, deletion, objection and suppression procedures aligned to the organisation's POPIA obligations.
- Run `npm run lint`, `npm run typecheck` and `npm run build` in a local checkout. They have not yet been run in this work session.

## Current implementation status

The customer registration and login pages are present. The customer workspace calls `claim_free_business_leads` and `claim_subscription_business_leads`. The billing page calls `create_subscription_payment_request`. Paid access is activated by the admin-only `review_subscription_eft` RPC.

No Supabase project, deployment, email service, payment provider or domain has been configured. Do not put real leads, customer data or secrets into this preview.

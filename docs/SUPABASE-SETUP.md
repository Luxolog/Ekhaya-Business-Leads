# Supabase setup — not yet connected

This repository contains draft migrations and Supabase client helpers. No Supabase project has been created or connected.

## Customer access model

Ekhaya Business Leads is a self-service freemium marketplace:

- Customers can register themselves with email and password.
- Email verification must be enabled in Supabase Auth before customer access is allowed.
- Migration 0002 provisions a customer profile and five free lead credits after an auth user is created.
- Customers can request a monthly Starter (R89 / 15 leads), Growth (R149 / 30 leads) or Business (R199 / 50 leads) subscription from the billing page.
- Migration 0004 creates a server-priced EFT payment request. Customers cannot set prices or mark payments as paid.
- An active owner/admin must review a submitted EFT through the `review_subscription_eft` RPC. Only an approved payment activates the subscription and creates the monthly lead entitlement.
- Migration 0005 adds atomic allocation against paid monthly credits.
- Migration 0006 restricts researcher-created leads to collected drafts, disables direct customer inserts into legacy order tables pending trusted checkout, and hardens RLS helper function search paths.
- This is a manual EFT foundation, not automatic recurring billing. No payment gateway, card debit or scheduled collection is configured.
- Staff access is separate: researcher, administrator and owner roles must be provisioned by an authorised owner/admin workflow. Public registration must never allow a user to choose a staff role.

The five free leads and paid monthly credits are usage entitlements, not automatic disclosure of records. Every lead must still be verified, approved, available and lawful to provide. Allocation consumes credits atomically before business details are returned.

## Draft migration order

1. `0001_business_leads_foundation.sql`
2. `0002_freemium_customer_entitlements.sql`
3. `0003_atomic_free_lead_allocation.sql`
4. `0004_subscription_and_eft_billing.sql`
5. `0005_paid_lead_allocation.sql`
6. `0006_security_hardening.sql`

These migrations are drafts and have **not** been applied to any Supabase project. Review and test all SQL before use.

## Required before enabling registration or billing

1. Create or designate a dedicated Supabase project for Ekhaya Business Leads. Do not reuse Ekhaya Hub or Price Checker.
2. Have the complete migration set reviewed by a qualified SQL/security reviewer. In particular, validate function syntax, RLS behaviour, trigger behaviour, concurrency and rollback on a disposable test database.
3. Apply migrations only to the dedicated project after review.
4. Enable email confirmation in Supabase Auth and configure the correct site URL and redirect URLs.
5. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local development and the relevant hosting environment.
6. Never put a service-role key in browser code or a `NEXT_PUBLIC` variable.
7. Test duplicate signups, unverified email, confirmed signup, profile creation, one-time free entitlement, suspended accounts and repeated free-credit claims.
8. Configure a verified business bank account and publish payment instructions only after ownership and details are confirmed. Do not ask customers to pay to unverified details.
9. Configure a private storage bucket and customer-scoped upload policies before enabling proof-of-payment upload. The EFT submission RPC expects a path beginning with the authenticated customer's UUID.
10. Add an administrator billing review interface that invokes `review_subscription_eft`; do not expose payment approval to customers.
11. Test successful/rejected EFT, duplicate payment requests, plan changes, period boundaries, exhausted credits and renewal behaviour.
12. Configure the public site URL and email confirmation templates before opening customer registration.

## Important security work still required

- Add tested server-side role provisioning, protected layouts and route handlers for owner, admin, researcher and customer routes. Current client-side checks are not sufficient as the only protection.
- Keep direct customer writes to legacy orders disabled until a trusted server-side checkout workflow calculates prices, quantities and lead counts.
- Add automated RLS and RPC tests for anonymous users, unverified users, customer A, customer B, researcher, administrator and owner.
- Validate that only approved, current, non-personal business records with an explicit permitted marketing purpose can be allocated. POPIA and direct-marketing compliance require legal review; publicly visible data is not automatically available for resale or marketing.
- Add retention, correction, deletion, objection and suppression procedures aligned to the organisation's POPIA obligations.

## Current implementation status

The customer registration and login pages are present. The customer workspace can claim free leads through `claim_free_business_leads`. The billing page can request a server-priced EFT payment reference through `create_subscription_payment_request`. Paid access is activated only by the admin-only `review_subscription_eft` RPC. Paid credits can be claimed through `claim_subscription_business_leads`.

Still not implemented: secure EFT proof upload UI and private bucket policies, administrator payment review UI, automated subscription expiry/renewal jobs, payment gateway integration, full server-side route protection, and end-to-end automated tests. No Supabase project, deployment, email service, payment provider or domain has been configured. Do not put real leads, customer data or secrets into this preview.

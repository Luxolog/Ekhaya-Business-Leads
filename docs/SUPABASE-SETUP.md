# Supabase setup — not yet connected

This repository contains draft migrations and Supabase client helpers. No Supabase project has been created or connected.

## Customer access model

Ekhaya Business Leads is a self-service freemium marketplace:

- Customers may register themselves and must verify their email.
- Migration 0002 provisions a customer profile and five free lead credits after an auth user is created.
- Customers can request a monthly Starter (R89 / 15 leads), Growth (R149 / 30 leads) or Business (R199 / 50 leads) subscription from the billing page.
- Migration 0004 creates a server-priced EFT payment request. Customers cannot set prices or mark payments as paid.
- An active owner/admin reviews a submitted EFT through the `review_subscription_eft` RPC. Only an approved payment activates the subscription and creates the monthly lead entitlement.
- Migration 0005 adds atomic allocation against paid monthly credits.
- Migration 0006 restricts researcher-created leads to collected drafts, disables direct customer inserts into legacy order tables pending trusted checkout, and hardens RLS helper function search paths.
- Migration 0007 adds a one-time service-role-only first-owner bootstrap and an owner-only staff-account management RPC.
- Middleware and server layouts check the authenticated user's active profile role for owner, researcher, customer and billing areas.
- The owner dashboard queries summary counts, submitted EFTs and staff profiles. Its server actions re-check the owner role and call the EFT-review and staff-management RPCs. The database remains the final authority for each decision.
- This is a manual EFT foundation, not automatic recurring billing. No payment gateway, card debit or scheduled collection is configured.

The five free leads and paid monthly credits are usage entitlements, not automatic disclosure of records. Every lead must still be verified, approved, available and lawful to provide.

## Draft migration order

1. `0001_business_leads_foundation.sql`
2. `0002_freemium_customer_entitlements.sql`
3. `0003_atomic_free_lead_allocation.sql`
4. `0004_subscription_and_eft_billing.sql`
5. `0005_paid_lead_allocation.sql`
6. `0006_security_hardening.sql`
7. `0007_owner_staff_provisioning.sql`
8. `0008_private_payment_proofs.sql`
9. `0009_owner_lead_review_publication.sql`
10. `0010_duplicate_quality_suppression.sql`

These migrations are drafts and have **not** been applied to any Supabase project. Review and test all SQL before use.

## First-owner and staff setup

1. Create and verify the intended owner account through the normal customer registration flow only after the dedicated project is ready.
2. Record the verified account's Auth user UUID from the trusted Supabase dashboard.
3. After all migrations are reviewed and applied to the dedicated Business Leads database, invoke `bootstrap_first_owner(p_user_id)` once from a trusted service-role context. Never expose the service-role key in browser code, a public endpoint or a `NEXT_PUBLIC_` variable.
4. The active owner may call `manage_staff_account(p_user_id, p_role, p_account_status)` for existing profiles, assigning only `admin` or `researcher` and an allowed account status.
5. Test role assignment, suspension, denial of self-change, denial of customer role escalation and unauthorised RPC calls before using real staff accounts.

## Owner dashboard and EFT review

- The owner page reads lead/customer/payment counts, up to 50 submitted EFT records and up to 100 staff profiles.
- EFT approval/rejection is performed by a server action that checks the owner role again and calls `review_subscription_eft`. The SQL function re-checks the caller's active owner/admin role and the payment's submitted state.
- Staff changes are performed by a server action that checks the owner role and calls `manage_staff_account`; the SQL function checks the caller, target and allowed role/status values and writes an audit record.
- Customers upload a PDF, JPG or PNG proof file (maximum 5 MB) into a private bucket under `{auth-user-uuid}/{payment-uuid}/{random-file}`. Storage policies restrict upload and customer read to that payment owner while its payment is pending; active owner/admin accounts may read proofs for review.
- The EFT submission RPC checks that the exact uploaded object exists in the private bucket and that the path matches the caller and payment. Uploads are immutable through client policies; there is no public bucket or public URL.
- The owner dashboard can request a 60-second signed URL after a fresh owner-role check. Signed access depends on the dedicated project's storage policies being applied.
- A submitted proof image is not proof that funds cleared. Reconcile the EFT in the verified business bank account before approval.

## Required before enabling registration or billing

1. Create or designate a dedicated Supabase project for Ekhaya Business Leads. Do not reuse Ekhaya Hub or Price Checker.
2. Have the complete migration set reviewed by a qualified SQL/security reviewer. Validate function syntax, RLS behaviour, trigger behaviour, concurrency and rollback on a disposable test database.
3. Apply migrations only to the dedicated project after review.
4. Enable email confirmation in Supabase Auth and configure the correct site URL and redirect URLs.
5. Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in local development and the relevant hosting environment.
6. Never put a service-role key in browser code or a `NEXT_PUBLIC_` variable.
7. Test duplicate signups, unverified email, confirmed signup, profile creation, one-time free entitlement, suspended accounts and repeated free-credit claims.
8. Configure a verified business bank account and publish payment instructions only after ownership and details are confirmed.
9. Apply migration 0008 to create the private storage bucket and customer/payment-scoped upload/read policies before enabling proof-of-payment upload.
10. Test successful/rejected EFT, duplicate payment requests, plan changes, period boundaries, exhausted credits and renewal behaviour.
11. Configure the public site URL and email confirmation templates before opening customer registration.

## Remaining security and product work

- Migration 0009 adds owner/admin-only database review and publication RPCs, explicit marketing-permission confirmation, reject and return-for-correction decisions, and audit records. The owner dashboard exposes the verified/approved queue and separate publication action. These are draft code changes only; the migration has not been applied or live-tested.
- Migration 0010 adds atomic duplicate matching (business email, phone, website domain, and trading name + locality + province), suppression checks during capture, quality scores/flags and an owner-only suppression form. Email, phone and domain identifiers are stored as one-way hashes in the suppression register. Existing matching leads are marked suppressed; future capture matches are blocked. The approval quality gate is 60/100; its NOT VALID constraint allows existing records to be reviewed and rescored before constraint validation. Suppression cannot recall information already previously disclosed to a customer.
- Remaining owner modules include formal POPIA request handling and broader audit-log review.
- Test secure EFT proof upload UI, private bucket policies and authorised signed downloads against the dedicated project.
- Add automated subscription expiry/renewal handling if required; this is not automatic recurring billing.
- Add automated RLS and RPC tests for anonymous users, unverified users, customer A, customer B, researcher, administrator and owner.
- Run `npm run lint`, `npm run typecheck` and `npm run build` in a local checkout. They have not yet been run in this work session.
- No Supabase project, deployment, email service, payment provider or domain has been configured. Do not put real leads, customer data or secrets into this preview.

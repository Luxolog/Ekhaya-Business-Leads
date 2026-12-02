# Ekhaya Business Leads

A South African freemium business-lead marketplace built with Next.js, TypeScript and Supabase.

## Approved customer plans

| Plan | Price | Lead allowance |
| --- | ---: | ---: |
| Free | R0 once-off | 5 welcome leads once per eligible customer |
| Starter | R89/month | 15 leads per billing month |
| Growth | R149/month | 30 leads per billing month |
| Business | R199/month | 50 leads per billing month |

The five free welcome leads are a once-off entitlement, not a recurring monthly allowance. Paid allowances must only become available after verified payment approval and must be enforced server-side. Customers must never be able to set their own plan, price, credits, role or payment state.

## Customer and staff access

- Customers may register themselves and must verify their email.
- Customers cannot choose or assign staff roles.
- The first owner is bootstrapped only by a trusted service-role operation against a verified existing user UUID.
- The active owner can provision admin and researcher roles through the owner-only `manage_staff_account` database function.
- Owner, researcher, customer and billing routes have middleware checks plus server-layout role checks. Suspended or closed profiles are denied.
- Owner dashboard server actions re-check the owner role and invoke database RPCs for EFT review and staff changes; database permissions remain authoritative.

## Product scope

- Public marketing site and approved plan catalogue
- Customer accounts, entitlements, payment requests and purchased-lead access
- Researcher workspace for business capture, provenance, lawful-basis and purpose recording, and verification evidence
- Owner dashboard with lead/customer/payment summary, verified-lead review, separate approval/publication controls, submitted EFT review and staff access management
- Paystack-managed recurring monthly card subscriptions with signed webhooks and server-side transaction verification
- iKhokha reserved for separately implemented one-off payments (not recurring debits)
- Manual EFT review retained only as a separate fallback workflow
- Private proof-of-payment uploads with customer/payment-scoped Storage policies, file type/size limits and owner-only short-lived signed access
- Lead lifecycle: collected → verified → owner approved → published → allocated
- POPIA-aware data governance, provenance, lawful-basis and purpose records, suppression, audit trails and account controls

## Responsible lead eligibility

Public availability of business information does not automatically authorise its collection, resale or use for direct marketing. Each lead must have documented provenance, a recorded lawful basis and permitted purpose, verification evidence, owner approval and suppression/opt-out checks before disclosure. Only the minimum necessary information may be exposed to the customer for the approved purpose. Free or paid credits never bypass these controls.

## Technical direction and boundaries

- Next.js App Router + TypeScript
- Supabase PostgreSQL, Auth and private Storage (dedicated Business Leads project required)
- Vercel deployment is not authorised or configured
- No production database connection or migration application is authorised yet
- Keep this product's database separate from Ekhaya Hub and Ekhaya Price Checker. Do not modify either product's schema, authentication, storage, deployment or production configuration.
- Do not add paid services or create infrastructure without explicit approval.

## Repository security

The repository is currently public. Never commit credentials, API keys, service-role keys, customer information, payment evidence or real lead records. Change repository visibility to Private before adding sensitive operational material or connecting production services. Use placeholders only in example configuration.

## Verified implementation status

The foundation branch contains the public landing page, approved plan catalogue, customer registration and login, customer dashboard, researcher capture and verification workspace, owner review dashboard, Supabase client helpers and twelve database migrations.

The owner dashboard supports lead approval and separate publication, suppression management, EFT review and staff provisioning. Migration 0012 and server routes add Paystack recurring checkout, signed webhook verification and idempotent activation/renewal functions. iKhokha remains designated for one-off payments; its separate order checkout is not yet implemented. Paystack plan codes and server secrets must be configured in the dedicated environment before checkout can run.

The latest GitHub Actions run on commit `0f86f0453d915baeb21caee24b0cea06f72d6aa1` passed both jobs: disposable PostgreSQL 17 migration/RLS integration tests and static security tests, lint, TypeScript checking and production build. The PostgreSQL harness bootstraps a Supabase-compatible test environment; it is not a live Supabase project and does not prove every Supabase Auth or Storage behaviour.

The login flow routes active users according to their database role: owner to `/owner`, administrator/researcher to `/researcher`, and customer to `/customer`. It signs out users whose profile is missing or inactive. Route middleware and server layouts remain the enforcement boundary; this redirect is only navigation.

No Supabase project is connected, no migrations have been applied to a hosted database, no Paystack test-mode transaction has been completed, no iKhokha one-off checkout has been implemented, and no production deployment has been authorised. End-to-end tests against a dedicated Supabase project remain required before accepting customers or payments.

## Local verification

GitHub Actions runs the security regression suite, ESLint, TypeScript checking and a production build on pushes and pull requests to `foundation`. A Node.js built-in static security regression suite is available. Run `npm test` to check critical SQL source invariants, including duplicate matching, role gates, allocation eligibility, suppression, lead quality and approval/publication separation. These are source-level regression checks only; they do not execute PostgreSQL or prove runtime RLS behaviour.

Install dependencies with `npm install`, then run:

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These commands have not been reported as passing unless run in a configured local environment.

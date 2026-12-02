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
- Lead researcher workspace for sourcing and verification
- Owner dashboard with lead/customer/payment summary, submitted EFT review and staff access management
- Manual EFT payment review for the initial MVP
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

The public landing page, approved plan data, customer registration and login interfaces, customer dashboard scaffold, researcher demonstration page, Supabase client helpers and owner dashboard are present on the foundation branch.

The owner dashboard reads summary counts, lists submitted subscription EFTs and existing staff profiles, and provides server actions for EFT approval/rejection and staff role/status changes. Each action re-checks the owner role and delegates the final decision to a database RPC. It displays only whether a proof file exists and its private storage path; it does not create a public proof URL. The dashboard has not been run against a connected database.

Eight draft database migrations are present under `supabase/migrations/`. They have been inspected but have **not** been applied to any Supabase project or validated against a live PostgreSQL test database. Migration 0008 creates a private proof bucket, customer/payment-folder upload and read policies, and hardens the EFT submission RPC to require an existing uploaded object. Route protection includes middleware role checks and server-side layouts for owner, researcher, customer and billing areas.

Supabase is not connected. Private proof uploads and owner-only signed access are implemented in code but remain untested against Supabase. Local lint/typecheck/build verification, automated database tests and end-to-end tests remain outstanding. Owner and researcher dashboards require a dedicated database and tested policies before operational use.

## Local verification

Install dependencies with `npm install`, then run:

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These commands have not been reported as passing unless run in a configured local environment.


## Ekhaya Technologies product division — South African intelligence

Ekhaya Business Leads is a product division of Ekhaya Technologies, focused on South African SMEs, marketplace sellers, retailers, wholesalers, suppliers and service providers.

The south-africa-intelligence branch adds an initial server-side ReefAPI discovery adapter and a staff-only researcher page at /researcher/discovery. The discovery endpoint is feature-flagged, caps each request at 20 candidates, and returns preview data only. It does not write to Supabase. All returned records are explicitly unverified and ineligible for paid allocation.

See docs/reefapi-south-africa-pipeline.md for source strategy, provider costs, verification requirements, POPIA safeguards and release gates.

Additional server environment:
- REEFAPI_KEY — server-side ReefAPI secret; never expose it to the browser.
- REEFAPI_DISCOVERY_ENABLED=false — keep disabled until a controlled pilot is approved.
- REEFAPI_MULTISOURCE_ENABLED=false — separate opt-in for additional Bing/Apple API credit usage.

The ReefAPI feature must not be enabled until the repository and deployment secrets are secured, server-side configuration is completed, and authorization/cost controls have been tested.

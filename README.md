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
- These controls are a foundation; they still require local build and database/RLS tests before use with real accounts.

## Product scope

- Public marketing site and approved plan catalogue
- Customer accounts, entitlements, payment requests and purchased-lead access
- Lead researcher workspace for sourcing and verification
- Owner / administrator workspace for approvals, staff and operations
- Manual EFT payment review for the initial MVP
- Private proof-of-payment storage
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

The public landing page, approved plan data, customer registration and login interfaces, customer dashboard scaffold, researcher demonstration page, owner preview and Supabase client helpers exist on the foundation branch.

Seven draft database migrations are present under `supabase/migrations/`. They cover the schema, customer entitlements, free and paid lead allocation, manual EFT billing, security hardening, controlled first-owner bootstrap and owner-only staff provisioning. They have been inspected but have **not** been applied to any Supabase project or validated against a live PostgreSQL test database.

Route protection now includes a Next.js middleware role check and server-side layouts for owner, researcher, customer and billing areas. The owner and researcher pages themselves are still previews, not operational dashboards. The owner bootstrap operation and staff-management RPC have not been run. Supabase is not connected; payment review UI, private proof-of-payment handling, local build verification and automated tests remain outstanding.

## Local verification

Install dependencies with `npm install`, then run:

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These commands have not been reported as passing unless run in a configured local environment.

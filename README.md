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

The public landing page, approved plan data, customer registration and login interfaces, customer dashboard scaffold, researcher lead-capture and verification workspace, Supabase client helpers and owner dashboard are present on the foundation branch.

The owner dashboard reads summary counts, lists submitted subscription EFTs and existing staff profiles, and provides server actions for EFT approval/rejection and staff role/status changes. Each action re-checks the owner role and delegates the final decision to a database RPC. It displays only whether a proof file exists and its private storage path; it does not create a public proof URL. The dashboard has not been run against a connected database.

Ten draft database migrations are present under `supabase/migrations/`. They have been inspected but have **not** been applied to any Supabase project or validated against a live PostgreSQL test database. Migration 0008 creates a private proof bucket, customer/payment-folder upload and read policies, and hardens the EFT submission RPC to require an existing uploaded object. Route protection includes middleware role checks and server-side layouts for owner, researcher, customer and billing areas.

Supabase is not connected. Private proof uploads and owner-only signed access are implemented in code but remain untested against Supabase. Local lint/typecheck/build verification, automated database tests and end-to-end tests remain outstanding. The researcher workspace creates collected drafts and records verification outcomes; verification never approves or publishes a lead. Migration 0009 adds guarded owner/admin review RPCs, explicit approval and separate publication, a rejection state, return-for-correction handling and audit events. The owner dashboard displays provenance, lawful basis, purpose, marketing-permission assessment, suppression state and verification history before review. Approval requires an explicit confirmation that the proposed use is permitted; publication is a second action. The allocation RPCs in migrations 0003 and 0005 already restrict customer allocation to published, approved, eligible records. This workflow has not been tested against a connected database. Migration 0010 routes researcher capture through an atomic duplicate/suppression check, assigns a 0–100 quality score with explainable flags, and adds owner-only suppression management using one-way hashes for email, phone and domain identifiers. A database check prevents new approval/publication transitions below a score of 60; the constraint is initially NOT VALID so existing records require review/re-scoring. Suppression blocks matching future capture, changes matching existing leads to suppressed, prevents future allocation and updates the purchased-lead read check so suppressed records are no longer readable through authenticated purchased-lead access. Information already downloaded or disclosed cannot be technically recalled. These controls remain untested against PostgreSQL. Local lint/typecheck/build verification and automated tests remain outstanding.

## Local verification

GitHub Actions runs the security regression suite, ESLint, TypeScript checking and a production build on pushes and pull requests to `foundation`. A Node.js built-in static security regression suite is available. Run `npm test` to check critical SQL source invariants, including duplicate matching, role gates, allocation eligibility, suppression, lead quality and approval/publication separation. These are source-level regression checks only; they do not execute PostgreSQL or prove runtime RLS behaviour.

Install dependencies with `npm install`, then run:

- `npm run lint`
- `npm run typecheck`
- `npm run build`

These commands have not been reported as passing unless run in a configured local environment.

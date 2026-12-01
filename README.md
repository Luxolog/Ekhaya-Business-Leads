# Ekhaya Business Leads

A South African freemium business-lead marketplace built with Next.js, TypeScript and Supabase.

## Customer model

- Open customer self-registration with email verification
- Five free lead credits for each eligible new customer account
- Paid monthly plans proposed at 10 leads for R99, 30 leads for R249 and 50 leads for R399
- Customers can start free and upgrade as their needs grow
- Free credits are entitlements, not a promise that five leads are immediately available
- Every lead must pass provenance, lawful-basis, purpose, verification, approval and suppression checks before disclosure

## Internal roles

- Customer: self-registers; cannot choose or assign a staff role
- Lead Researcher: owner/admin provisioned
- Administrator: owner provisioned
- Owner: full platform control

## Product scope

- Public marketing site and plan catalogue
- Customer accounts, entitlements, orders and purchased-lead access
- Lead researcher workspace for sourcing and verification
- Owner / administrator workspace for approvals, staff and operations
- Lead lifecycle: collected → verified → owner approved → published → purchased / delivered
- POPIA-aware data governance, audit trails, suppression and consent records

## Initial commercial assumptions

- Free: 5 lead credits
- Starter: 10 leads — R99/month
- Growth: 30 leads — R249/month
- Business: 50 leads — R399/month
- Version 1 payment handling is planned as manual EFT review; no payment gateway or recurring billing integration is implemented.

All paid prices and plan rules remain proposed and require final approval before launch.

## Technical direction

- Next.js App Router + TypeScript
- Supabase PostgreSQL and Auth
- Vercel deployment (not configured)
- Proposed host: leads.ekhayatech.co.za (DNS not configured)

## Security boundaries

- Never commit credentials, API keys, service-role keys, customer data or real lead records.
- Do not assume publicly accessible business information may automatically be resold or used for direct marketing.
- Record provenance, lawful basis, permitted purpose, verification evidence and opt-out / suppression status.
- Restrict purchased lead records to the purchasing customer and authorised staff.
- Keep this product's database separate from Ekhaya Hub. No Hub schema, authentication, storage or production configuration is to be modified.

> Repository visibility is currently public. Keep all commits free of secrets and personal or customer data. Change visibility to Private before adding sensitive project material or connecting production services.

## Build status

The public landing page, plan catalogue, customer registration UI and draft freemium entitlement migration are committed on the foundation branch. The application is not yet connected to Supabase. The migrations are unreviewed drafts and have not been applied. Customer dashboards, secure lead allocation, paid subscription activation, payment processing, protected routes, automated tests, deployment, domain and email are not configured.

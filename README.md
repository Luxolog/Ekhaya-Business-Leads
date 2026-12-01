# Ekhaya Business Leads

A South African business-lead marketplace built with Next.js, TypeScript and Supabase.

## Product scope

- Public marketing site and lead-package catalogue
- Customer accounts, orders and purchased-lead access
- Lead researcher workspace for sourcing and verification
- Owner / administrator workspace for approvals, staff and operations
- Lead lifecycle: collected → verified → owner approved → published → purchased / delivered
- POPIA-aware data governance, audit trails, suppression and consent records

## Initial commercial assumptions

- 10 leads — R99
- 30 leads — R249
- 50 leads — R399
- Version 1 payment handling: manual EFT review; no payment gateway integration.

These are initial product decisions and must be confirmed before launch.

## Technical direction

- Next.js App Router + TypeScript
- Supabase PostgreSQL, Auth and Storage
- Vercel deployment (not configured)
- Proposed host: `leads.ekhayatech.co.za` (DNS not configured)

## Security boundaries

- Never commit credentials, API keys, service-role keys, customer data or real lead records.
- Do not assume publicly accessible business information may automatically be resold or used for direct marketing.
- Record provenance, lawful basis, permitted purpose, verification evidence and opt-out / suppression status.
- Restrict purchased lead records to the purchasing customer and authorised staff.
- Keep this product's database separate from Ekhaya Hub. No Hub schema, authentication, storage or production configuration is to be modified.

> Repository visibility is currently public. Keep all commits free of secrets and personal or customer data. Change visibility to Private before adding sensitive project material or connecting production services.

## Build status

Foundation documentation only. No Supabase project, schema, authentication, payments, domain, email or deployment has been configured yet.

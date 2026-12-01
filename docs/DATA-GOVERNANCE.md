# Data governance and release gates

## Before collecting a real lead

A researcher must capture:
- Business identity and category
- Province / operating area
- Exact source and source URL or reference
- Date collected and date last checked
- Purpose for processing
- Documented lawful basis for the intended processing and disclosure
- Whether contact details are personal information
- Whether direct electronic marketing is permitted for the intended channel
- Evidence reference for verification
- Opt-out, objection and suppression status

A public website or directory listing is not, by itself, proof that a contact may be repackaged, sold or used for unsolicited marketing.

## Lead state machine

1. `collected`: captured by a researcher; not visible to customers.
2. `verified`: details checked and source / lawful-basis fields complete.
3. `approved`: owner or authorised administrator approves the record.
4. `published`: eligible for inclusion in a package.
5. `purchased`: assigned to an eligible customer order.
6. `suppressed`: excluded from future publication and marketing use as applicable.

State transitions must be enforced server-side and logged. A browser UI is never an authority boundary.

## Access rules to implement in Supabase

- Customer: read only their own profile, orders and purchased lead allocations.
- Researcher: create and update assigned draft records; cannot approve or publish.
- Administrator: operational review under explicitly granted permissions.
- Owner: manage roles, approvals, packages and platform settings.
- Anonymous visitor: public marketing content and package descriptions only.

Every table containing personal information or commercial records must have Row Level Security enabled. Policies must default-deny. Do not rely on hidden navigation or client-side role checks.

## Release gates

- Dedicated Supabase project and tested migrations
- Verified authentication, email flows and role provisioning
- RLS tests for all roles, including cross-customer isolation
- POPIA review of collection, purpose, retention, disclosure and data-subject request handling
- Suppression / objection workflow
- Audit events for approval, export, purchase, access and role changes
- Payment and EFT reconciliation controls
- Backup and recovery plan
- Private repository and protected production branch
- Security review before production deployment

## Explicitly out of scope for this scaffold

No live lead collection, scraping, enrichment API, payment gateway, EFT confirmation, outbound email, WhatsApp messaging, customer authentication, production database or deployment is active.

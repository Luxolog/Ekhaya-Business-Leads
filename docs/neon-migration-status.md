# Neon integration status

This branch is the integration workspace for the dedicated Ekhaya Business Leads Neon environment.

## Neon resources

- Project: `ekhaya-business-leads`
- Project ID: `solitary-cherry-07860995`
- Branch: `neon-integration`
- Branch ID: `br-tiny-dream-bh26lxjy`
- Database: `ekhaya_business_leads`
- PostgreSQL: 17
- Region: AWS eu-central-1 (Frankfurt)
- Neon Auth: Managed Better Auth
- Neon Data API: enabled, public schema only
- Private object-storage buckets: `payment-proofs` and `business-leads-payment-proofs`

## Database migration status

The following application migrations from the `foundation` branch were applied to the isolated Neon integration branch and checked:

- 0001 foundation schema (references `neon_auth."user"` instead of Supabase `auth.users`)
- 0002 freemium entitlements (tables, RLS and grants only; user provisioning trigger is handled by the application because Neon Auth owns its schema)
- 0003 atomic free lead allocation
- 0004 subscriptions and manual EFT billing
- 0005 paid lead allocation
- 0006 security hardening
- 0007 staff account management function (first-owner bootstrap is intentionally not installed; owner must be provisioned by a trusted server-side operation)
- 0009 owner review and publication
- 0010 duplicate detection, quality and suppression
- 0011 customer allocation history
- 0012 researcher/business visibility policy correction

Migration 0008 was not applied because it contains Supabase Storage tables and policies. Its private payment-proof storage requirement is being reimplemented using Neon Object Storage and server-generated presigned URLs.

Verification at setup:
- 18 public application tables.
- Row Level Security enabled on all 18 public tables.
- 51 public functions.
- Neon Auth and Data API enabled on this branch.

## Required application integration before launch

1. Replace Supabase Auth calls with the managed Neon Auth SDK and server-side session handling.
2. Connect authenticated requests to the Neon Data API so JWT claims are validated and RLS is enforced.
3. Provision customer profile and five free credits after verified registration; do not install triggers on Neon-managed auth tables.
4. Bootstrap the first owner only through a trusted server-side administrative operation.
5. Replace Supabase Storage calls with private Neon Object Storage and short-lived presigned URLs.
6. Configure the production SMTP sender and trusted application origins.
7. Add automated integration tests for cross-customer access, staff roles, allocations, payment evidence and suppression.
8. Link this repository to the Vercel project after the GitHub integration is installed for the Vercel team.

## Environment safety

No production customer records were copied. The original Supabase projects and the `foundation` branch were not modified. Keep all privileged database connection strings in server-only environment variables; never expose them through `NEXT_PUBLIC_*` variables.

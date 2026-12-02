# Ekhaya Business Leads payment integration

## Payment design

- Paystack is the recurring monthly subscription provider (card subscriptions).
- iKhokha is reserved for one-off payments only; it is not used for recurring debits.
- EFT review remains available for any explicitly retained manual payment workflow.
- Customer credits are activated or renewed only by server-side payment verification and an idempotent database RPC.
- Do not expose gateway secrets to browser code or commit them to Git.

## Paystack dashboard setup

Create three monthly plans in the Paystack dashboard with the exact approved amounts:

| Internal plan | Amount | Interval | Environment variable |
| --- | ---: | --- | --- |
| starter | R89 | Monthly | PAYSTACK_PLAN_STARTER |
| growth | R149 | Monthly | PAYSTACK_PLAN_GROWTH |
| scale (Business) | R199 | Monthly | PAYSTACK_PLAN_BUSINESS |

Use ZAR. Copy each Paystack plan code into the matching server-only environment variable. The application supplies the plan code during transaction initialization so Paystack creates the subscription after the first successful checkout.

Configure the webhook URL as:

`https://YOUR-BUSINESS-LEADS-DOMAIN/api/webhooks/paystack`

Enable at least these events:
- `charge.success`
- `subscription.create`
- `invoice.payment_failed`
- `subscription.not_renew`
- `subscription.disable`

The handler verifies the raw request signature, verifies each successful transaction against Paystack, checks amount/currency, uses event idempotency and delegates entitlement changes to service-role-only database functions. Test-mode and live-mode signing secrets are different.

## Required server environment variables

- `PAYSTACK_SECRET_KEY` — server-only Paystack secret key.
- `PAYSTACK_WEBHOOK_SECRET` — webhook signing secret (whsec_...) from the Paystack dashboard.
- `PAYSTACK_PLAN_STARTER` — Paystack plan code for R89/month.
- `PAYSTACK_PLAN_GROWTH` — Paystack plan code for R149/month.
- `PAYSTACK_PLAN_BUSINESS` — Paystack plan code for R199/month.
- `NEXT_PUBLIC_APP_URL` — canonical HTTPS URL for this application.
- `NEXT_PUBLIC_SUPABASE_URL` — dedicated Business Leads Supabase URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` — dedicated Business Leads anon key.
- `SUPABASE_SERVICE_ROLE_KEY` — dedicated Business Leads service-role key; server only.

Never reuse the Hub or Price Checker Supabase credentials.

## iKhokha one-off payments

The iKhokha API supports creating payment links, callbacks, transaction history and status verification. Its documented payment-link flow is one-off; this repository's recurring subscription flow does not route through iKhokha. A separate one-off checkout must be added against a defined product/order amount before iKhokha can be enabled. Never trust an amount supplied by the browser.

Official references:
- https://paystack.com/docs/v2/payments/recurring/subscriptions
- https://paystack.com/docs/v2/za/payments/recurring
- https://paystack.com/docs/payments/webhooks/
- https://developer.ikhokha.com/overview

## Launch blockers

This integration is code scaffolding until all of the following are completed:
1. Create/configure the Paystack plans and add test-mode environment values.
2. Apply migrations to the isolated Business Leads Supabase project only.
3. Test initial subscription, monthly renewal, failed renewal, cancellation, webhook retries and duplicate events in Paystack test mode.
4. Implement and test customer self-service cancellation/management controls.
5. Implement the separate iKhokha one-off order/payment flow.
6. Confirm settlement, refunds, disputes and customer notifications.
7. Switch to live credentials only after owner approval and successful test evidence.

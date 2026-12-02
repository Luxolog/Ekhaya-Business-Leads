test("Paystack recurring billing uses server-owned plan prices and service-only activation", async () => {
  const billing = await read("supabase/migrations/0012_paystack_recurring_billing.sql");
  assert.ok(billing.includes("create_paystack_subscription_request"));
  assert.ok(billing.includes("payment_method in ('eft','paystack','ikhokha')"));
  assert.ok(billing.includes("apply_paystack_subscription_payment"));
  assert.ok(billing.includes("apply_paystack_subscription_renewal"));
  assert.ok(billing.includes("auth.role() <> 'service_role'"));
  assert.ok(billing.includes("monthly_price_cents"));
  const initialize = await read("src/app/api/payments/paystack/initialize/route.ts");
  assert.ok(initialize.includes("PAYSTACK_PLAN_STARTER"));
  assert.ok(initialize.includes("transaction/initialize"));
  assert.ok(initialize.includes("create_paystack_subscription_request"));
  const webhook = await read("src/app/api/webhooks/paystack/route.ts");
  assert.ok(webhook.includes("timingSafeEqual"));
  assert.ok(webhook.includes("transaction/verify"));
  assert.ok(webhook.includes("apply_paystack_subscription_renewal"));
});

test("customer allocation history is returned only through a customer-scoped server RPC", async () => {
  const history = await read("supabase/migrations/0011_customer_allocation_history.sql");
  assert.ok(history.includes("security definer"));
  assert.ok(history.includes("set search_path = ''"));
  assert.ok(history.includes("cla.customer_id = v_customer_id"));
  assert.ok(history.includes("l.suppression_reason is null"));
  assert.ok(history.includes("p.role = 'customer'"));
  assert.ok(history.includes("revoke all on function public.get_my_allocated_business_leads() from public, anon"));
  const page = await read("src/app/customer/page.tsx");
  assert.ok(page.includes('rpc("get_my_allocated_business_leads")'));
});

test("login routes active users to the workspace matching their database role", async () => {
  const login = await read("src/app/login/page.tsx");
  assert.match(login, /from\("profiles"\)/);
  assert.match(login, /profile\.account_status!=="active"/);
  assert.match(login, /profile\.role==="owner"[\s\S]*"\/owner"/);
  assert.match(login, /profile\.role==="admin" \|\| profile\.role==="researcher"[\s\S]*"\/researcher"/);
  assert.match(login, /profile\.role==="customer"[\s\S]*"\/customer"/);
  assert.match(login, /await supabase\.auth\.signOut\(\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFile(resolve(root, path), "utf8");

const [foundation, freeAllocation, paidAllocation, hardening, review, quality] =
  await Promise.all([
    read("supabase/migrations/0001_business_leads_foundation.sql"),
    read("supabase/migrations/0003_atomic_free_lead_allocation.sql"),
    read("supabase/migrations/0005_paid_lead_allocation.sql"),
    read("supabase/migrations/0006_security_hardening.sql"),
    read("supabase/migrations/0009_owner_lead_review_publication.sql"),
    read("supabase/migrations/0010_duplicate_quality_suppression.sql"),
  ]);

test("migration 0010 has a balanced transaction and function delimiters", () => {
  assert.match(quality, /^begin;/m);
  assert.match(quality, /^commit;/m);
  assert.equal((quality.match(/\$\$/g) ?? []).length % 2, 0);
  assert.equal((quality.match(/\$\$/g) ?? []).length, 8);
});

test("duplicate detection compares email, normalised phone, domain and business locality", () => {
  const start = quality.indexOf("select exists (", quality.indexOf("into v_suppressed;"));
  const end = quality.indexOf(") into v_duplicate;", start);
  assert.ok(start >= 0 && end > start, "duplicate match query must exist");
  const block = quality.slice(start, end);
  assert.match(block, /v_email[\s\S]*= v_email/);
  assert.match(block, /v_phone[\s\S]*= v_phone/);
  assert.match(block, /v_domain[\s\S]*= v_domain/);
  assert.match(block, /lower\(trim\(b\.trading_name\)\)/);
  assert.doesNotMatch(block, /v_value/);
});

test("researcher capture is serialised and rejects inactive or unauthorised staff", () => {
  assert.match(quality, /pg_advisory_xact_lock/);
  assert.match(quality, /p\.account_status = 'active'[\s\S]*p\.role in \('owner','admin','researcher'\)/);
  assert.match(quality, /'possible_duplicate'/);
  assert.match(quality, /'suppressed_match'/);
});

test("quality score is bounded and blocks low-quality approval or publication", () => {
  assert.match(quality, /quality_score between 0 and 100/);
  assert.match(quality, /quality_score >= 60[\s\S]*not valid/i);
});

test("suppression uses hashes, is owner/admin managed and revokes purchased access", () => {
  assert.match(quality, /digest\([\s\S]*'sha256'/);
  assert.match(quality, /p\.role in \('owner','admin'\)/);
  assert.match(quality, /join public\.leads l on l\.id = ol\.lead_id/);
  assert.match(quality, /l\.status in \('published','purchased'\)/);
  assert.match(quality, /l\.suppression_reason is null/);
  assert.match(quality, /revoke all on function public\.manage_business_suppression/);
});

test("free and paid allocations require published, eligible, unsuppressed leads", () => {
  for (const sql of [freeAllocation, paidAllocation]) {
    assert.match(sql, /l\.status = 'published'/);
    assert.match(sql, /l\.marketing_permission = 'permitted'/);
    assert.match(sql, /l\.personal_information_present = false/);
    assert.match(sql, /l\.suppression_reason is null/);
    assert.match(sql, /b\.record_status = 'active'/);
    assert.match(sql, /for update of l skip locked/i);
  }
});

test("free allowance is capped at five and paid allocation requires active subscription", () => {
  assert.match(freeAllocation, /requested_count > 5/);
  assert.match(freeAllocation, /entitlement_type = 'free_trial'/);
  assert.match(paidAllocation, /entitlement_type = 'subscription'/);
  assert.match(paidAllocation, /ce\.status = 'active'/);
  assert.match(paidAllocation, /ce\.period_end > now\(\)/);
});

test("researchers cannot insert approved or published drafts directly", () => {
  assert.match(hardening, /status = 'collected'/);
  assert.match(hardening, /approved_by is null/);
  assert.match(hardening, /approved_at is null/);
  assert.match(hardening, /published_at is null/);
  assert.match(hardening, /revoke insert on public\.orders from authenticated/);
  assert.match(hardening, /revoke insert on public\.order_items from authenticated/);
});

test("owner review and publication are separate guarded actions", () => {
  assert.match(review, /p\.role in \('owner','admin'\)/);
  assert.match(review, /v_lead\.status <> 'verified'/);
  assert.match(review, /v_lead\.status <> 'approved'/);
  assert.match(review, /lv\.outcome = 'passed'/);
  assert.match(review, /marketing_permission = 'permitted'/);
  assert.match(review, /'lead_approved'/);
  assert.match(review, /'lead_published'/);
});

test("core schema enables row-level security on customer and lead records", () => {
  for (const table of ["profiles", "businesses", "leads", "orders", "order_items", "order_leads", "suppression_entries", "audit_logs"]) {
    assert.match(foundation, new RegExp(`alter table public\\.${table} enable row level security`, "i"));
  }
});

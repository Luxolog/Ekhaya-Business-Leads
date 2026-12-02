import Link from "next/link";
import { requireAppRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { manageStaffAction, openPaymentProofAction, reviewEftAction } from "./actions";

type SearchParams = Promise<{ result?: string }>;

const resultMessages: Record<string, string> = {
  "payment-reviewed": "Payment review saved.",
  "payment-review-failed": "Payment review could not be completed. Check the payment status and try again.",
  "invalid-payment-action": "The payment action was invalid.",
  "staff-updated": "Staff account updated.",
  "staff-update-failed": "Staff account could not be updated. Check the account and try again.",
  "invalid-staff-details": "Enter a valid user UUID, role and account status.",
  "proof-not-found": "No proof file is attached to this payment.",
  "proof-unavailable": "The private proof file could not be opened. Check storage permissions.",
};

function money(cents: number, currency: string) {
  return new Intl.NumberFormat("en-ZA", { style: "currency", currency }).format(cents / 100);
}

export default async function OwnerPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAppRole(["owner"]);
  const supabase = await createClient();
  const params = await searchParams;

  const [leadsCount, customersCount, submittedCount, paymentResult, staffResult] = await Promise.all([
    supabase.from("leads").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "customer"),
    supabase.from("subscription_payments").select("id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("subscription_payments")
      .select("id,customer_id,plan_code,amount_cents,currency,payment_reference,customer_bank_reference,proof_storage_path,created_at")
      .eq("status", "submitted").order("created_at", { ascending: true }).limit(50),
    supabase.from("profiles").select("id,full_name,role,account_status,created_at")
      .in("role", ["admin", "researcher"]).order("created_at", { ascending: false }).limit(100),
  ]);

  const customerIds = [...new Set((paymentResult.data ?? []).map((payment) => payment.customer_id))];
  const customersResult = customerIds.length
    ? await supabase.from("profiles").select("id,full_name").in("id", customerIds)
    : { data: [], error: null };
  const customerNames = new Map((customersResult.data ?? []).map((profile) => [profile.id, profile.full_name || "Customer"]));

  const queryError = leadsCount.error || customersCount.error || submittedCount.error ||
    paymentResult.error || staffResult.error || customersResult.error;
  const resultMessage = params.result ? resultMessages[params.result] : undefined;

  return (
    <main className="shell dashboard">
      <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
      <div style={{ marginTop: 34 }}>
        <div className="eyebrow">Platform control room</div>
        <h1 style={{ fontFamily: "Manrope", fontSize: 36 }}>Owner dashboard</h1>
        <p className="muted">Manage submitted subscription payments and staff access. All decisions are checked again by database permissions.</p>
        {resultMessage && <p className="notice" role="status">{resultMessage}</p>}
        {queryError && <p className="notice" role="alert">Some dashboard information could not be loaded. Check the database migration and access policies before taking action.</p>}

        <section className="statgrid" aria-label="Platform summary">
          <div className="stat"><span className="muted">Lead records</span><b>{leadsCount.count ?? "—"}</b></div>
          <div className="stat"><span className="muted">Customer accounts</span><b>{customersCount.count ?? "—"}</b></div>
          <div className="stat"><span className="muted">EFTs awaiting review</span><b>{submittedCount.count ?? "—"}</b></div>
        </section>

        <section className="content-card" style={{ marginTop: 24 }}>
          <h2>Subscription payment review</h2>
          <p className="muted">Only submitted EFTs appear here. Confirm the payment in the business bank account before approving it. Never approve based on an uploaded image alone.</p>
          {!paymentResult.data?.length ? <p className="muted">There are no submitted EFT payments awaiting review.</p> : (
            <div style={{ display: "grid", gap: 18 }}>
              {paymentResult.data.map((payment) => (
                <article key={payment.id} style={{ borderTop: "1px solid var(--line, #ddd)", paddingTop: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                    <strong>{payment.plan_code.toUpperCase()} · {money(payment.amount_cents, payment.currency)}</strong>
                    <span className="muted">{new Date(payment.created_at).toLocaleString("en-ZA")}</span>
                  </div>
                  <p>Customer: <strong>{customerNames.get(payment.customer_id) ?? "Customer"}</strong></p>
                  <p>Payment reference: <strong>{payment.payment_reference}</strong></p>
                  <p>Bank reference: {payment.customer_bank_reference || "Not supplied"}</p>
                  <p className="muted">Private proof: {payment.proof_storage_path ? "Uploaded" : "Not supplied"}. Access is owner-only through a 60-second signed link.</p>
                  {payment.proof_storage_path && <form action={openPaymentProofAction}><input type="hidden" name="payment_id" value={payment.id} /><button className="button secondary" type="submit">Open private proof (60 seconds)</button></form> }
                  <form action={reviewEftAction} style={{ display: "grid", gap: 10, marginTop: 12 }}>
                    <input type="hidden" name="payment_id" value={payment.id} />
                    <label htmlFor={`note-${payment.id}`}>Review note (optional)</label>
                    <textarea id={`note-${payment.id}`} name="review_note" rows={2} maxLength={500} placeholder="Record the bank reconciliation reference or reason for rejection." />
                    <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                      <button className="button" type="submit" name="decision" value="approve">Approve verified payment</button>
                      <button className="button secondary" type="submit" name="decision" value="reject">Reject payment</button>
                    </div>
                  </form>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="content-card" style={{ marginTop: 24 }}>
          <h2>Staff access</h2>
          <p className="muted">Promote an existing registered profile to administrator or researcher, or suspend/close an existing staff account. Use the exact profile UUID from a trusted administrative source.</p>
          <form action={manageStaffAction} style={{ display: "grid", gap: 10, maxWidth: 560 }}>
            <label htmlFor="staff-user-id">Existing user UUID</label>
            <input id="staff-user-id" name="user_id" required placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx" />
            <label htmlFor="staff-role">Role</label>
            <select id="staff-role" name="role" required defaultValue="researcher">
              <option value="researcher">Researcher</option>
              <option value="admin">Administrator</option>
            </select>
            <label htmlFor="staff-status">Account status</label>
            <select id="staff-status" name="account_status" required defaultValue="active">
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
              <option value="closed">Closed</option>
            </select>
            <button className="button" type="submit">Save staff access</button>
          </form>

          <h3 style={{ marginTop: 24 }}>Current staff accounts</h3>
          {!staffResult.data?.length ? <p className="muted">No administrator or researcher accounts are currently listed.</p> : (
            <div style={{ display: "grid", gap: 10 }}>
              {staffResult.data.map((staff) => (
                <div key={staff.id} style={{ borderTop: "1px solid var(--line, #ddd)", paddingTop: 10 }}>
                  <strong>{staff.full_name || "Staff member"}</strong>
                  <p className="muted">{staff.role} · {staff.account_status} · {staff.id}</p>
                </div>
              ))}
            </div>
          )}
        </section>
        <p style={{ marginTop: 24 }}><Link href="/">Return to public site</Link></p>
      </div>
    </main>
  );
}

import Link from "next/link";
import { requireAppRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { manageBusinessSuppressionAction, manageStaffAction, openPaymentProofAction, publishBusinessLeadAction, reviewBusinessLeadAction, reviewEftAction } from "./actions";

type SearchParams = Promise<{ result?: string }>;

const resultMessages: Record<string, string> = {
  "payment-reviewed": "Payment review saved.",
  "lead-reviewed": "Lead review decision saved.",
  "lead-review-failed": "Lead review could not be completed. Check eligibility and try again.",
  "lead-published": "Lead published and available for eligible allocation.",
  "lead-publish-failed": "Lead could not be published. Recheck approval and eligibility requirements.",
  "invalid-lead-review": "The lead review request was invalid.",
  "marketing-confirmation-required": "Confirm the permitted marketing use before approving this lead.",
  "suppression-saved": "Suppression entry saved. Matching unpublished leads have been blocked.",
  "suppression-failed": "Suppression entry could not be saved. Check the value and database migration.",
  "invalid-suppression": "Provide a valid suppression type, value and reason.",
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

  const [leadsCount, customersCount, submittedCount, paymentResult, staffResult, reviewQueue] = await Promise.all([
    supabase.from("leads").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "customer"),
    supabase.from("subscription_payments").select("id", { count: "exact", head: true }).eq("status", "submitted"),
    supabase.from("subscription_payments")
      .select("id,customer_id,plan_code,amount_cents,currency,payment_reference,customer_bank_reference,proof_storage_path,created_at")
      .eq("status", "submitted").order("created_at", { ascending: true }).limit(50),
    supabase.from("profiles").select("id,full_name,role,account_status,created_at")
      .in("role", ["admin", "researcher"]).order("created_at", { ascending: false }).limit(100),
    supabase.from("leads")
      .select("id,status,source_reference,source_url,lawful_basis,permitted_purpose,marketing_permission,personal_information_present,suppression_reason,last_verified_at,owner_review_note,quality_score,quality_flags,quality_checked_at,created_at,businesses(trading_name,locality,province_code),lead_verifications(outcome,verification_method,evidence_reference,verified_at)")
      .in("status", ["verified", "approved"]).order("last_verified_at", { ascending: false }).limit(100),
  ]);

  const customerIds = [...new Set((paymentResult.data ?? []).map((payment) => payment.customer_id))];
  const customersResult = customerIds.length
    ? await supabase.from("profiles").select("id,full_name").in("id", customerIds)
    : { data: [], error: null };
  const customerNames = new Map((customersResult.data ?? []).map((profile) => [profile.id, profile.full_name || "Customer"]));

  const queryError = leadsCount.error || customersCount.error || submittedCount.error ||
    paymentResult.error || staffResult.error || customersResult.error || reviewQueue.error;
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
          <h2>Lead approval and publication</h2>
          <p className="muted">Review verified records before approval. Approval requires an explicit confirmation that the proposed use is permitted. Publishing is a separate action. Neither action is available to researchers or customers.</p>
          {!reviewQueue.data?.length ? <p className="muted">No verified or approved leads are awaiting action.</p> : (
            <div style={{ display: "grid", gap: 20 }}>
              {reviewQueue.data.map((lead) => {
                const business = Array.isArray(lead.businesses) ? lead.businesses[0] : lead.businesses;
                const verifications = [...(lead.lead_verifications ?? [])].sort((a, b) =>
                  new Date(b.verified_at).getTime() - new Date(a.verified_at).getTime()
                );
                const latest = verifications[0];
                return (
                  <article key={lead.id} style={{ borderTop: "1px solid var(--line, #ddd)", paddingTop: 16 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                      <strong>{business?.trading_name ?? "Business record"}</strong>
                      <span className="status">{lead.status}</span>
                    </div>
                    <p className="muted">{business?.locality ?? "Locality not recorded"} · {business?.province_code ?? "Province not recorded"}</p>
                    <p>Source: {lead.source_reference}</p>
                    {lead.source_url && <p>Source URL: <a href={lead.source_url} target="_blank" rel="noreferrer">Open source</a></p>}
                    <p>Lawful basis: {lead.lawful_basis || "Missing"}</p>
                    <p>Permitted purpose: {lead.permitted_purpose || "Missing"}</p>
                    <p>Marketing permission: {lead.marketing_permission}</p>
                    <p>Personal information present: {lead.personal_information_present ? "Yes — not eligible for this publication workflow" : "No"}</p>
                    <p>Suppression: {lead.suppression_reason || "No suppression reason recorded"}</p>
                    <p>Quality score: {lead.quality_score}/100 · Checked: {lead.quality_checked_at ? new Date(lead.quality_checked_at).toLocaleString("en-ZA") : "Not checked"}</p>
                    <p className="muted">Quality flags: {lead.quality_flags?.length ? lead.quality_flags.join(", ") : "No flags recorded"}</p>
                    <p>Last verified: {lead.last_verified_at ? new Date(lead.last_verified_at).toLocaleString("en-ZA") : "Not verified"}</p>
                    <p className="muted">Verification records: {verifications.length}; latest outcome: {latest?.outcome ?? "None"}{latest?.verification_method ? ` · ${latest.verification_method}` : ""}{latest?.evidence_reference ? ` · Evidence: ${latest.evidence_reference}` : ""}</p>
                    {lead.owner_review_note && <p className="muted">Previous owner note: {lead.owner_review_note}</p>}
                    {lead.status === "verified" && (
                      <form action={reviewBusinessLeadAction} style={{ display: "grid", gap: 10, marginTop: 12 }}>
                        <input type="hidden" name="lead_id" value={lead.id} />
                        <label htmlFor={`review-note-${lead.id}`}>Review note / reason</label>
                        <textarea id={`review-note-${lead.id}`} name="review_note" rows={2} maxLength={1000} />
                        <label style={{ display: "flex", gap: 9, alignItems: "flex-start" }}>
                          <input type="checkbox" name="marketing_permission_confirmed" />
                          I have assessed the recorded lawful basis and permitted purpose and confirm the proposed disclosure/use is permitted for this lead.
                        </label>
                        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                          <button className="button" type="submit" name="decision" value="approve">Approve lead</button>
                          <button className="button secondary" type="submit" name="decision" value="return">Return for correction</button>
                          <button className="button secondary" type="submit" name="decision" value="reject">Reject lead</button>
                        </div>
                      </form>
                    )}
                    {lead.status === "approved" && (
                      <form action={publishBusinessLeadAction} style={{ display: "grid", gap: 10, marginTop: 12 }}>
                        <input type="hidden" name="lead_id" value={lead.id} />
                        <label htmlFor={`publish-note-${lead.id}`}>Publication note (optional)</label>
                        <textarea id={`publish-note-${lead.id}`} name="review_note" rows={2} maxLength={1000} />
                        <button className="button" type="submit">Publish eligible lead</button>
                      </form>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="content-card" style={{ marginTop: 24 }}>
        <section className="content-card" style={{ marginTop: 24 }}>
          <h2>Suppression management</h2>
          <p className="muted">Owner-only control. Add an email, phone number or domain to the suppression register. The system stores a one-way hash of the identifier, applies the reason to matching lead records and blocks future capture matches. Do not enter unrelated personal information.</p>
          <form action={manageBusinessSuppressionAction} style={{ display: "grid", gap: 10, maxWidth: 560 }}>
            <label htmlFor="suppression-kind">Identifier type</label>
            <select id="suppression-kind" name="kind" defaultValue="email">
              <option value="email">Business email</option>
              <option value="phone">Business phone</option>
              <option value="domain">Website domain</option>
            </select>
            <label htmlFor="suppression-value">Email, phone or domain</label>
            <input id="suppression-value" name="value" required maxLength={254} />
            <label htmlFor="suppression-reason">Reason</label>
            <textarea id="suppression-reason" name="reason" required maxLength={500} rows={2} />
            <label htmlFor="suppression-source">Source / request reference (optional)</label>
            <input id="suppression-source" name="source" maxLength={500} />
            <button className="button" type="submit">Add suppression entry</button>
          </form>
        </section>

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

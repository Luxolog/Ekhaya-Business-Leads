"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const plans = [
  { code: "starter", name: "Starter", leads: 15, price: "R89", detail: "For focused outreach" },
  { code: "growth", name: "Growth", leads: 30, price: "R149", detail: "For consistent prospecting", featured: true },
  { code: "scale", name: "Business", leads: 50, price: "R199", detail: "For growing teams" },
];

const PROOF_BUCKET = "business-leads-payment-proofs";
const MAX_PROOF_BYTES = 5 * 1024 * 1024;
const ALLOWED_PROOF_TYPES = ["application/pdf", "image/jpeg", "image/png"];

type PaymentRequest = {
  payment_id: string;
  subscription_id: string;
  plan_code: string;
  plan_name: string;
  amount_cents: number;
  currency: string;
  payment_reference: string;
};

export default function BillingPage() {
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [request, setRequest] = useState<PaymentRequest | null>(null);
  const [bankReference, setBankReference] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);

  useEffect(() => {
    const check = async () => {
      const supabase = createClient();
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user) window.location.assign("/login");
      else setLoading(false);
    };
    check().catch(() => {
      setMessage("We could not verify your account. Please sign in again.");
      setLoading(false);
    });
  }, []);

  async function choosePlan(code: string) {
    setBusy(code);
    setMessage("");
    setRequest(null);
    setProofFile(null);
    setBankReference("");
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("create_subscription_payment_request", { p_plan_code: code });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result) throw new Error("The payment request could not be created.");
      setRequest(result as PaymentRequest);
      setMessage("Your payment request has been created. Your paid access begins only after an administrator verifies your EFT payment.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create a payment request.");
    } finally {
      setBusy("");
    }
  }

  async function submitProof(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!request || !proofFile) {
      setMessage("Choose your proof-of-payment file before submitting.");
      return;
    }
    if (!bankReference.trim()) {
      setMessage("Enter the bank payment reference.");
      return;
    }
    if (!ALLOWED_PROOF_TYPES.includes(proofFile.type)) {
      setMessage("Upload a PDF, JPG or PNG file only.");
      return;
    }
    if (proofFile.size <= 0 || proofFile.size > MAX_PROOF_BYTES) {
      setMessage("The proof file must be smaller than 5 MB.");
      return;
    }

    setBusy("proof");
    setMessage("");
    const supabase = createClient();
    let uploadedPath = "";
    try {
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) throw new Error("Your session has expired. Sign in again.");

      const extension = proofFile.type === "application/pdf" ? "pdf" : proofFile.type === "image/png" ? "png" : "jpg";
      uploadedPath = `${user.id}/${request.payment_id}/${crypto.randomUUID()}.${extension}`;

      const { error: uploadError } = await supabase.storage
        .from(PROOF_BUCKET)
        .upload(uploadedPath, proofFile, { contentType: proofFile.type, upsert: false });
      if (uploadError) throw uploadError;

      const { error: submitError } = await supabase.rpc("submit_subscription_eft", {
        p_payment_id: request.payment_id,
        p_bank_reference: bankReference.trim(),
        p_proof_storage_path: uploadedPath,
      });
      if (submitError) throw submitError;

      setMessage("Your EFT details and proof have been submitted securely. Your plan remains pending until an administrator verifies the funds.");
      setRequest(null);
      setProofFile(null);
      setBankReference("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "We could not submit your payment proof.");
      if (uploadedPath) {
        // Keep any uploaded evidence private for reconciliation; do not silently delete evidence on a retry.
      }
    } finally {
      setBusy("");
    }
  }

  return <main className="shell dashboard">
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <div style={{ marginTop: 34 }}>
      <div className="eyebrow">Plans and billing</div>
      <h1 style={{ fontFamily: "Manrope", fontSize: 36 }}>Choose how you grow</h1>
      <p className="muted">Monthly lead allocations. Your plan is activated only after payment is reviewed and confirmed.</p>
      <p className="muted">New customers can start with five free eligible leads before choosing a monthly plan.</p>
      {loading ? <div className="notice">Checking your account…</div> : <>
        <div className="packages" style={{ marginTop: 24 }}>
          {plans.map(plan => <article className={`package ${plan.featured ? "featured" : ""}`} key={plan.code}>
            <div className="tag">{plan.featured ? "Most popular" : plan.name}</div>
            <div className="price">{plan.price}<small> / month</small></div>
            <strong>{plan.leads} business leads</strong>
            <p>{plan.detail}</p>
            <button className="button" disabled={!!busy || !!request} onClick={() => choosePlan(plan.code)}>
              {busy === plan.code ? "Preparing…" : `Choose ${plan.name}`}
            </button>
          </article>)}
        </div>
        {message && <p className="notice" role="status">{message}</p>}
        {request && <section className="content-card" style={{ marginTop: 20 }}>
          <h2>Payment request created</h2>
          <p>Plan: <strong>{request.plan_name}</strong></p>
          <p>Amount: <strong>R{(request.amount_cents / 100).toFixed(2)}</strong></p>
          <p>Payment reference: <strong>{request.payment_reference}</strong></p>
          <p className="muted">Use the payment reference exactly as shown when making your EFT. Only pay into the verified Ekhaya Business Leads business bank account. Bank details are not displayed here until they have been confirmed by the business owner.</p>
          <form onSubmit={submitProof} style={{ display: "grid", gap: 10, marginTop: 18, maxWidth: 560 }}>
            <label htmlFor="bank-reference">Bank payment reference</label>
            <input id="bank-reference" value={bankReference} onChange={(event) => setBankReference(event.target.value)} maxLength={120} required placeholder="Reference shown by your bank" />
            <label htmlFor="proof-file">Proof of payment (PDF, JPG or PNG; max 5 MB)</label>
            <input id="proof-file" type="file" accept="application/pdf,image/jpeg,image/png" required onChange={(event) => setProofFile(event.target.files?.[0] ?? null)} />
            <button className="button" type="submit" disabled={busy === "proof"}>
              {busy === "proof" ? "Submitting securely…" : "Submit EFT proof"}
            </button>
          </form>
          <p className="muted" style={{ marginTop: 12 }}>Your file is stored in a private bucket under your account and payment folders. It is not publicly accessible. Uploading proof does not activate your subscription; the payment must first clear and be verified by an authorised administrator.</p>
          <button className="button secondary" type="button" style={{ marginTop: 10 }} onClick={() => setRequest(null)}>Close request details</button>
        </section>}
      </>}
      <p style={{ marginTop: 24 }}><Link href="/customer">Return to your workspace</Link></p>
    </div>
  </main>;
}

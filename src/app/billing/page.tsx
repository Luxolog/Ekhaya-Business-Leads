"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const plans = [
  { code: "starter", name: "Starter", leads: 15, price: "R89", detail: "For focused outreach" },
  { code: "growth", name: "Growth", leads: 30, price: "R149", detail: "For consistent prospecting", featured: true },
  { code: "scale", name: "Business", leads: 50, price: "R199", detail: "For growing teams" },
];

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
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("create_subscription_payment_request", { p_plan_code: code });
      if (error) throw error;
      const result = Array.isArray(data) ? data[0] : data;
      if (!result) throw new Error("The payment request could not be created.");
      setRequest(result as PaymentRequest);
      setMessage("Your payment request has been created. Your paid access will only begin after an administrator verifies your EFT payment.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to create a payment request.");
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
            <button className="button" disabled={!!busy} onClick={() => choosePlan(plan.code)}>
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
          <p className="muted">Keep this reference for your EFT. Bank account details and secure proof-of-payment submission will be enabled once the business payment details and private upload storage have been configured. Do not send payment to an unverified account.</p>
          <p className="muted">Your account remains on its current allowance until an authorised administrator confirms the payment.</p>
        </section>}
      </>}
      <p style={{ marginTop: 24 }}><Link href="/customer">Return to your workspace</Link></p>
    </div>
  </main>;
}

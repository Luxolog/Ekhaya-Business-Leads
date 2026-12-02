"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const plans = [
  { code: "starter", name: "Starter", leads: 15, price: "R89", detail: "For focused outreach" },
  { code: "growth", name: "Growth", leads: 30, price: "R149", detail: "For consistent prospecting", featured: true },
  { code: "scale", name: "Business", leads: 50, price: "R199", detail: "For growing teams" },
];

export default function BillingPage() {
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [message,setMessage]=useState("");

  useEffect(() => {
    const check = async () => {
      const supabase=createClient();
      const {data:{user},error}=await supabase.auth.getUser();
      if(error || !user) window.location.assign("/login");
      else setLoading(false);
    };
    check().catch(() => {
      setMessage("We could not verify your account. Please sign in again.");
      setLoading(false);
    });
  },[]);

  async function choosePlan(code:string) {
    setBusy(code);
    setMessage("");
    try {
      const response=await fetch("/api/payments/paystack/initialize",{
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({planCode:code}),
      });
      const result=await response.json();
      if(!response.ok || typeof result.authorizationUrl!=="string") {
        throw new Error(result.error ?? "Unable to start secure recurring checkout.");
      }
      window.location.assign(result.authorizationUrl);
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Unable to start recurring checkout.");
      setBusy("");
    }
  }

  return <main className="shell dashboard">
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <div style={{marginTop:34}}>
      <div className="eyebrow">Plans and billing</div>
      <h1 style={{fontFamily:"Manrope",fontSize:36}}>Choose how you grow</h1>
      <p className="muted">Monthly recurring card subscriptions securely processed by Paystack.</p>
      <p className="muted">New customers can start with five free eligible leads before choosing a monthly plan.</p>
      {loading?<div className="notice">Checking your account…</div>:<>
        <div className="packages" style={{marginTop:24}}>
          {plans.map(plan=><article className={`package ${plan.featured?"featured":""}`} key={plan.code}>
            <div className="tag">{plan.featured?"Most popular":plan.name}</div>
            <div className="price">{plan.price}<small> / month</small></div>
            <strong>{plan.leads} business leads per month</strong>
            <p>{plan.detail}</p>
            <button className="button" disabled={!!busy} onClick={()=>choosePlan(plan.code)}>
              {busy===plan.code?"Connecting to Paystack…":`Subscribe to ${plan.name}`}
            </button>
          </article>)}
        </div>
        {message&&<p className="notice" role="alert">{message}</p>}
        <section className="content-card" style={{marginTop:20}}>
          <h2>Automatic monthly billing</h2>
          <p className="muted">Paystack manages the recurring card payment schedule. We activate or renew lead credits only after a signed webhook and server-side transaction verification confirm successful payment.</p>
          <p className="muted">Failed renewals do not grant a new month's credits. Subscription cancellation controls will be enabled before public launch; access is limited to the paid period already recorded.</p>
          <p className="muted">iKhokha is reserved for supported one-off payments and will not be used for recurring subscription debits.</p>
        </section>
      </>}
      <p style={{marginTop:24}}><Link href="/customer">Return to your workspace</Link></p>
    </div>
  </main>;
}

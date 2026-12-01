"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Entitlement = { lead_limit: number; leads_used: number; status: string };
type ClaimedLead = {
  allocation_id: string;
  lead_id: string;
  business_name: string;
  category_name: string | null;
  province_name: string | null;
  locality: string | null;
  website_url: string | null;
  general_business_email: string | null;
  general_business_phone: string | null;
  allocated_at: string;
  credits_remaining: number;
};

export default function CustomerPage() {
  const [loading,setLoading]=useState(true);
  const [claiming,setClaiming]=useState(false);
  const [entitlement,setEntitlement]=useState<Entitlement|null>(null);
  const [leads,setLeads]=useState<ClaimedLead[]>([]);
  const [message,setMessage]=useState("");
  const [isConfigured,setIsConfigured]=useState(true);

  const refresh = useCallback(async () => {
    const supabase=createClient();
    const {data:{user},error:authError}=await supabase.auth.getUser();
    if(authError || !user) {
      window.location.assign("/login");
      return;
    }
    const {data,error}=await supabase
      .from("customer_entitlements")
      .select("lead_limit,leads_used,status")
      .eq("customer_id",user.id)
      .eq("entitlement_type","free_trial")
      .eq("status","active")
      .maybeSingle();
    if(error) throw error;
    setEntitlement(data);
  },[]);

  useEffect(()=>{
    refresh()
      .catch(error=>{
        setIsConfigured(false);
        setMessage(error instanceof Error?error.message:"Unable to load your account.");
      })
      .finally(()=>setLoading(false));
  },[refresh]);

  async function claimLeads() {
    setClaiming(true);
    setMessage("");
    try {
      const supabase=createClient();
      const {data,error}=await supabase.rpc("claim_free_business_leads",{requested_count:1});
      if(error) throw error;
      const claimed=(data??[]) as ClaimedLead[];
      setLeads(current=>[...claimed,...current]);
      setMessage(claimed.length
        ? "Your free lead has been allocated to your account."
        : "No eligible leads were returned.");
      await refresh();
    } catch(error) {
      setMessage(error instanceof Error?error.message:"Unable to allocate a free lead.");
    } finally {
      setClaiming(false);
    }
  }

  const remaining=entitlement?Math.max(0,entitlement.lead_limit-entitlement.leads_used):0;

  return <main className="shell dashboard">
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <div style={{marginTop:34}}>
      <div className="eyebrow">Customer workspace</div>
      <h1 style={{fontFamily:"Manrope",fontSize:36}}>Your business leads</h1>
      <p className="muted">Your free allocation and the business opportunities you have claimed.</p>
      {loading?<div className="notice">Loading your account…</div>:!isConfigured?<div className="notice">Account service is not ready: {message} The dedicated Business Leads Supabase project and reviewed migrations must be configured first.</div>:<>
        <div className="statgrid">
          <div className="stat"><span className="muted">Free leads remaining</span><b>{entitlement?remaining:"—"}</b></div>
          <div className="stat"><span className="muted">Free leads used</span><b>{entitlement?.leads_used??"—"}</b></div>
          <div className="stat"><span className="muted">Free allowance</span><b>{entitlement?.lead_limit??"—"}</b></div>
        </div>
        {entitlement?.status==="active"&&remaining>0?<div className="content-card" style={{marginBottom:20}}>
          <h2>Claim a free business lead</h2>
          <p className="muted">Each claim uses one credit. Only published, approved, verified records that pass the platform's eligibility checks can be allocated.</p>
          <button className="button" disabled={claiming} onClick={claimLeads}>{claiming?"Allocating…":"Claim 1 free lead"}</button>
        </div>:<div className="notice">{entitlement?"Your free allocation has been used or is inactive. Choose a monthly plan to request EFT payment and activate paid credits after administrator confirmation.":"No active free entitlement was found. Contact support if you believe this is an error."}</div>}
        {message&&<p className="notice" role="status">{message}</p>}
        <section className="content-card">
          <h2>Your allocated leads</h2>
          {leads.length===0?<p className="muted">No free leads claimed in this session yet. Allocated records will appear here.</p>:<div style={{display:"grid",gap:14,marginTop:16}}>{leads.map(lead=><article key={lead.allocation_id} style={{border:"1px solid #e2e8e2",borderRadius:10,padding:16}}>
            <strong>{lead.business_name}</strong>
            <p className="muted" style={{margin:"6px 0"}}>{[lead.category_name,lead.locality,lead.province_name].filter(Boolean).join(" · ")||"Business details"}</p>
            {lead.website_url&&<p><a href={lead.website_url} target="_blank" rel="noreferrer">{lead.website_url}</a></p>}
            {lead.general_business_email&&<p>{lead.general_business_email}</p>}
            {lead.general_business_phone&&<p>{lead.general_business_phone}</p>}
          </article>)}</div>}
        </section>
        <div className="content-card" style={{marginTop:20}}>
          <h2>Need more leads?</h2>
          <p className="muted">Choose a monthly plan and request EFT payment. Paid credits are added only after an administrator confirms the payment.</p>
          <Link className="button secondary" href="/billing">View monthly plans</Link>
        </div>
      </>}
    </div>
  </main>;
}

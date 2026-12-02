"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const supabase=createClient();
      const {data,error}=await supabase.auth.signInWithPassword({email,password});
      if(error) throw error;
      if(!data.user) throw new Error("Your account could not be verified. Please sign in again.");

      const {data:profile,error:profileError}=await supabase
        .from("profiles")
        .select("role,account_status")
        .eq("id",data.user.id)
        .maybeSingle();

      if(profileError || !profile || profile.account_status!=="active") {
        await supabase.auth.signOut();
        throw new Error("Your account is not active or does not have an assigned platform role. Contact support.");
      }

      const destination = profile.role==="owner"
        ? "/owner"
        : profile.role==="admin" || profile.role==="researcher"
          ? "/researcher"
          : profile.role==="customer"
            ? "/customer"
            : "/unauthorized";

      window.location.assign(destination);
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Unable to sign in. Check your details and try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell dashboard" style={{maxWidth:560}}>
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <section className="content-card" style={{marginTop:42}}>
      <div className="eyebrow">Secure account access</div>
      <h1 style={{fontFamily:"Manrope",fontSize:32}}>Welcome back</h1>
      <p className="muted">Sign in to access your Ekhaya Business Leads workspace.</p>
      <form onSubmit={submit} style={{display:"grid",gap:14,marginTop:24}}>
        <label style={{display:"grid",gap:7,fontSize:13,fontWeight:700}}>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} style={fieldStyle}/></label>
        <label style={{display:"grid",gap:7,fontSize:13,fontWeight:700}}>Password<input required type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} style={fieldStyle}/></label>
        <button className="button" disabled={busy} type="submit">{busy?"Signing in…":"Sign in"}</button>
      </form>
      {message&&<p role="alert" className="notice">{message}</p>}
      <p className="muted" style={{fontSize:13,marginTop:20}}>New to Ekhaya Business Leads? <Link href="/register" style={{fontWeight:700}}>Create your free account</Link>.</p>
    </section>
  </main>;
}

const fieldStyle={width:"100%",padding:"13px 14px",border:"1px solid #dfe5de",borderRadius:8,font:"inherit",background:"#fff",color:"#17231f"};

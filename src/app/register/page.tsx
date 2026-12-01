"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const [fullName,setFullName]=useState("");
  const [email,setEmail]=useState("");
  const [password,setPassword]=useState("");
  const [message,setMessage]=useState("");
  const [success,setSuccess]=useState(false);
  const [busy,setBusy]=useState(false);

  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    try {
      const supabase=createClient();
      const {data,error}=await supabase.auth.signUp({
        email,
        password,
        options:{
          data:{full_name:fullName},
          emailRedirectTo:`${window.location.origin}/login`,
        },
      });
      if(error) throw error;
      setSuccess(true);
      setMessage(data.session
        ? "Your account has been created. Five free credits are provisioned by the database when the freemium migration is active."
        : "Check your inbox to verify your email address. Your five free lead credits are provisioned after the database setup is applied.");
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "We could not create your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="shell dashboard" style={{maxWidth:600}}>
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <section className="content-card" style={{marginTop:42}}>
      <div className="eyebrow">Free customer account</div>
      <h1 style={{fontFamily:"Manrope",fontSize:32}}>Start with five free leads.</h1>
      <p className="muted">Create your account at no cost. Verify your email, explore the platform and upgrade when you need a larger monthly allocation.</p>
      <form onSubmit={submit} style={{display:"grid",gap:14,marginTop:24}}>
        <label style={{display:"grid",gap:7,fontSize:13,fontWeight:700}}>Full name<input required minLength={2} autoComplete="name" value={fullName} onChange={e=>setFullName(e.target.value)} style={fieldStyle}/></label>
        <label style={{display:"grid",gap:7,fontSize:13,fontWeight:700}}>Email address<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} style={fieldStyle}/></label>
        <label style={{display:"grid",gap:7,fontSize:13,fontWeight:700}}>Password<input required type="password" minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} style={fieldStyle}/></label>
        <button className="button" disabled={busy}>{busy?"Creating account…":"Create free account"}</button>
      </form>
      {message&&<p role={success?"status":"alert"} className="notice" style={{marginTop:16}}>{message}</p>}
      <p className="muted" style={{fontSize:12,marginTop:18}}>By creating an account, you agree to use business information responsibly and comply with applicable privacy and direct-marketing requirements. Creating an account does not guarantee that any particular lead will be available.</p>
      <p className="muted" style={{fontSize:13,marginTop:18}}>Already registered? <Link href="/login" style={{fontWeight:700}}>Sign in</Link>.</p>
    </section>
  </main>;
}
const fieldStyle={width:"100%",padding:"13px 14px",border:"1px solid #dfe5de",borderRadius:8,font:"inherit",background:"#fff",color:"#17231f"};

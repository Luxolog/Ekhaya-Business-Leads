import Link from "next/link";
import { requireAppRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";
import { createResearchLeadAction, verifyResearchLeadAction } from "./actions";

type SearchParams = Promise<{ result?: string }>;

const messages: Record<string, string> = {
  "lead-created": "Lead saved as a collected draft. It is not published or available for purchase.",
  "possible-duplicate": "A possible duplicate was found. No new record was created; ask an administrator to review the existing record.",
  "suppressed-match": "This business matches a suppression entry. No record was created.",
  "missing-required": "Trading name, source reference, lawful basis and permitted purpose are required.",
  "invalid-website": "Website addresses must begin with https://.",
  "invalid-source": "Source URLs must begin with https://.",
  "business-save-failed": "Business details could not be saved. Check the category and province selections.",
  "lead-save-failed": "The business was saved but the lead record could not be created. Contact an administrator before retrying.",
  "invalid-verification": "Provide a valid lead, method and verification outcome.",
  "verification-save-failed": "The verification record could not be saved.",
  "verification-status-failed": "Verification evidence was saved, but the lead status could not be updated. Ask an administrator to review it.",
  "verification-saved": "Verification result recorded.",
};

export default async function ResearcherPage({ searchParams }: { searchParams: SearchParams }) {
  await requireAppRole(["owner", "admin", "researcher"]);
  const supabase = await createClient();
  const params = await searchParams;

  const [{ data: leads, error: leadsError }, { data: categories }, { data: provinces }] = await Promise.all([
    supabase.from("leads")
      .select("id,status,source_reference,source_url,lawful_basis,permitted_purpose,last_verified_at,quality_score,quality_flags,quality_checked_at,created_at,businesses(trading_name,locality,province_code,categories(name))")
      .order("created_at", { ascending: false }).limit(100),
    supabase.from("categories").select("id,name").eq("active", true).order("name"),
    supabase.from("provinces").select("code,name").order("name"),
  ]);

  const collected = (leads ?? []).filter((lead) => lead.status === "collected").length;
  const verified = (leads ?? []).filter((lead) => lead.status === "verified").length;
  const message = params.result ? messages[params.result] : undefined;

  return <main className="shell dashboard">
    <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
    <div style={{ marginTop: 34 }}>
      <div className="eyebrow">Research workspace</div>
      <h1 style={{ fontFamily: "Manrope", fontSize: 36 }}>Lead research queue</h1>
      <p className="muted">Capture business records with source, lawful-basis and purpose information. All new submissions start as collected drafts and require owner approval before publication.</p>
      {message && <p className="notice" role="status">{message}</p>}
      {leadsError && <p className="notice" role="alert">Lead records could not be loaded. Check database migrations and researcher row-level security policies.</p>}

      <section className="statgrid" aria-label="Research pipeline">
        <div className="stat"><span className="muted">Assigned records</span><b>{leads?.length ?? "—"}</b></div>
        <div className="stat"><span className="muted">Collected drafts</span><b>{leadsError ? "—" : collected}</b></div>
        <div className="stat"><span className="muted">Verified</span><b>{leadsError ? "—" : verified}</b></div>
      </section>

      <section className="content-card" style={{ marginTop: 20 }}>
        <h2>Submit a business lead</h2>
        <p className="muted">Only general business contact information should be entered unless a documented lawful basis and permitted purpose supports any personal information. Do not upload sensitive personal data.</p>
        <form action={createResearchLeadAction} style={{ display: "grid", gap: 10 }}>
          <label htmlFor="trading_name">Trading name *</label>
          <input id="trading_name" name="trading_name" maxLength={180} required />
          <label htmlFor="legal_name">Legal name (optional)</label>
          <input id="legal_name" name="legal_name" maxLength={180} />
          <label htmlFor="category_id">Industry category</label>
          <select id="category_id" name="category_id" defaultValue="">
            <option value="">Select category</option>
            {(categories ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </select>
          <label htmlFor="province_code">Province</label>
          <select id="province_code" name="province_code" defaultValue="">
            <option value="">Select province</option>
            {(provinces ?? []).map((province) => <option key={province.code} value={province.code}>{province.name}</option>)}
          </select>
          <label htmlFor="locality">Town / locality</label>
          <input id="locality" name="locality" maxLength={120} />
          <label htmlFor="website_url">Business website (https://)</label>
          <input id="website_url" name="website_url" type="url" maxLength={500} />
          <label htmlFor="general_business_email">General business email</label>
          <input id="general_business_email" name="general_business_email" type="email" maxLength={254} />
          <label htmlFor="general_business_phone">General business phone</label>
          <input id="general_business_phone" name="general_business_phone" maxLength={40} />
          <label htmlFor="source_reference">Source / provenance reference *</label>
          <input id="source_reference" name="source_reference" maxLength={500} required placeholder="Where was this business information obtained?" />
          <label htmlFor="source_url">Source URL (https://)</label>
          <input id="source_url" name="source_url" type="url" maxLength={1000} />
          <label htmlFor="lawful_basis">Documented lawful basis *</label>
          <textarea id="lawful_basis" name="lawful_basis" rows={2} maxLength={500} required placeholder="Explain the applicable lawful basis; do not use generic assumptions." />
          <label htmlFor="permitted_purpose">Permitted purpose *</label>
          <textarea id="permitted_purpose" name="permitted_purpose" rows={2} maxLength={500} required placeholder="State the specific purpose for which the information may be used." />
          <label style={{ display: "flex", gap: 9, alignItems: "center" }}>
            <input type="checkbox" name="personal_information_present" /> This record contains personal information
          </label>
          <button className="button" type="submit">Save collected lead</button>
        </form>
      </section>

      <section className="content-card" style={{ marginTop: 20 }}>
        <h2>Assigned lead pipeline</h2>
        <p className="muted">Your own assigned records only. A passed verification changes a collected lead to verified; it never publishes the lead.</p>
        {!leads?.length ? <p className="muted">No assigned lead records yet.</p> : <div style={{ display: "grid", gap: 18 }}>
          {leads.map((lead) => {
            const business = Array.isArray(lead.businesses) ? lead.businesses[0] : lead.businesses;
            return <article key={lead.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                <strong>{business?.trading_name ?? "Business record"}</strong>
                <span className="status">{lead.status}</span>
              </div>
              <p className="muted">{business?.locality ?? "Locality not recorded"} · {business?.province_code ?? "Province not recorded"} · {lead.source_reference}</p>
              <p className="muted">Quality: {lead.quality_score}/100 · Flags: {lead.quality_flags?.length ? lead.quality_flags.join(", ") : "None"} · Checked: {lead.quality_checked_at ? new Date(lead.quality_checked_at).toLocaleDateString("en-ZA") : "Not checked"}</p>
              <p className="muted">Lawful basis: {lead.lawful_basis ? "Recorded" : "Missing"} · Purpose: {lead.permitted_purpose ? "Recorded" : "Missing"} · Last verified: {lead.last_verified_at ? new Date(lead.last_verified_at).toLocaleDateString("en-ZA") : "Not verified"}</p>
              {lead.status === "collected" && <form action={verifyResearchLeadAction} style={{ display: "grid", gap: 9, marginTop: 10 }}>
                <input type="hidden" name="lead_id" value={lead.id} />
                <label htmlFor={`method-${lead.id}`}>Verification method</label>
                <input id={`method-${lead.id}`} name="verification_method" required maxLength={120} placeholder="e.g. checked official business website" />
                <label htmlFor={`evidence-${lead.id}`}>Evidence reference</label>
                <input id={`evidence-${lead.id}`} name="evidence_reference" maxLength={500} placeholder="URL or internal reference" />
                <label htmlFor={`outcome-${lead.id}`}>Outcome</label>
                <select id={`outcome-${lead.id}`} name="outcome" defaultValue="passed">
                  <option value="passed">Passed — mark verified</option>
                  <option value="needs_review">Needs further review</option>
                  <option value="failed">Failed</option>
                </select>
                <label htmlFor={`notes-${lead.id}`}>Verification notes</label>
                <textarea id={`notes-${lead.id}`} name="notes" rows={2} maxLength={1000} />
                <button className="button secondary" type="submit">Record verification</button>
              </form>}
            </article>;
          })}
        </div>}
      </section>
    </div>
  </main>;
}

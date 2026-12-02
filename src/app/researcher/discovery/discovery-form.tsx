 "use client";

import type { FormEvent } from "react";

import { useState } from "react";

const provinces = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "Northern Cape", "North West", "Western Cape",
] as const;

type Candidate = {
  businessName: string; category: string | null; address: string | null; city: string | null; matchedSources?: string[]; corroboratedFields?: string[];
  province: string | null; phone: string | null; website: string | null; publicEmail: string | null;
  rating: number | null; operatingStatus: string; sourceObservedAt: string;
  discoveryStatus: string; paidLeadEligible: false;
};
type DiscoveryResponse = {
  candidates: Candidate[];
  provider: { sources?: string[]; chargedCredits: number | null; completenessPct: number | null; fetchedAt: string | null };
  notice: string;
  error?: string;
};

export default function DiscoveryForm() {
  const [keyword, setKeyword] = useState("plumbers");
  const [city, setCity] = useState("Pretoria");
  const [province, setProvince] = useState<(typeof provinces)[number]>("Gauteng");
  const [crossCheck, setCrossCheck] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DiscoveryResponse | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true); setError(""); setResult(null);
    try {
      const response = await fetch("/api/research/discover", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ keyword, city, province, maxResults: 20, crossCheck }),
      });
      const payload = await response.json() as DiscoveryResponse;
      if (!response.ok) throw new Error(payload.error || "Discovery request failed.");
      setResult(payload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Discovery request failed.");
    } finally { setLoading(false); }
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <section className="content-card">
        <h2>Discover South African businesses</h2>
        <p className="muted">Search by business type, city and province. Each search is initiated manually and may consume ReefAPI credits.</p>
        <form onSubmit={submit} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 14, alignItems: "end" }}>
          <label style={{ display: "grid", gap: 6 }}>Business type or keyword
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} minLength={2} maxLength={80} required />
          </label>
          <label style={{ display: "grid", gap: 6 }}>City or town
            <input value={city} onChange={(e) => setCity(e.target.value)} minLength={2} maxLength={80} required />
          </label>
          <label style={{ display: "grid", gap: 6 }}>Province
            <select value={province} onChange={(e) => setProvince(e.target.value as (typeof provinces)[number])}>
              {provinces.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={crossCheck} onChange={(e) => setCrossCheck(e.target.checked)} /> Cross-check with Bing and Apple Maps (additional credits)</label>
          <button className="button" type="submit" disabled={loading}>{loading ? "Searching…" : "Discover businesses"}</button>
        </form>
        {error && <p className="notice" role="alert">{error}</p>}
      </section>
      {result && <>
        <div className="notice" role="status">{result.notice} · Provider credits charged: {result.provider.chargedCredits ?? "not reported"}</div>
        <section className="content-card">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <h2>Discovery candidates ({result.candidates.length})</h2>
            <span className="muted">Completeness: {result.provider.completenessPct ?? "n/a"}% · Sources: {(result.provider.sources || []).join(", ")}</span>
          </div>
          {!result.candidates.length ? <p className="muted">No matching candidates were returned for this search.</p> :
            <div style={{ display: "grid", gap: 14 }}>
              {result.candidates.map((candidate, index) => <article key={candidate.businessName + index} style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <strong>{candidate.businessName}</strong>
                  <span className="status">Unverified candidate</span>
                </div>
                <p className="muted" style={{ margin: "6px 0" }}>{[candidate.category, candidate.city, candidate.province].filter(Boolean).join(" · ") || "Category/location not supplied"}</p>
                <p style={{ margin: "6px 0" }}>{candidate.address || "Address not supplied"}</p>
                <p style={{ margin: "6px 0" }}>Phone: {candidate.phone || "Not supplied"} · Website: {candidate.website || "Not supplied"}</p>
                {candidate.publicEmail && <p style={{ margin: "6px 0" }}>Published email: {candidate.publicEmail}</p>}
                <p className="muted" style={{ margin: "6px 0", fontSize: 12 }}>Source status: {candidate.operatingStatus.replaceAll("_", " ")} · Observed: {new Date(candidate.sourceObservedAt).toLocaleString("en-ZA")}</p>
                <p className="muted" style={{ margin: "6px 0", fontSize: 12 }}>Cross-source matches: {(candidate.matchedSources || ["Google Maps"]).join(", ")} · Corroborated fields: {(candidate.corroboratedFields || []).join(", ") || "None"}</p>\n                <p className="muted" style={{ margin: "6px 0", fontSize: 12 }}>Not eligible for paid allocation. Cross-source matches are not full verification; independent checks and owner approval remain required.</p>
              </article>)}
            </div>}
        </section>
      </>}
    </div>
  );
}

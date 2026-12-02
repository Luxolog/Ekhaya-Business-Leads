import Link from "next/link";
import DiscoveryForm from "./discovery-form";

export default function ResearchDiscoveryPage() {
  return (
    <main className="shell dashboard">
      <Link className="brand" href="/">EKHAYA <span>BUSINESS LEADS</span></Link>
      <div style={{ marginTop: 34 }}>
        <div className="eyebrow">Ekhaya Technologies · South Africa</div>
        <h1 style={{ fontFamily: "Manrope", fontSize: 36 }}>Business discovery</h1>
        <p className="muted">Research workspace for discovering potential business prospects across South Africa.</p>
        <DiscoveryForm />
      </div>
    </main>
  );
}

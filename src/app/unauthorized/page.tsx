import Link from "next/link";

export default function UnauthorizedPage() {
  return (
    <main className="shell dashboard">
      <div className="content-card" style={{ marginTop: 64 }}>
        <div className="eyebrow">Access restricted</div>
        <h1 style={{ fontFamily: "Manrope", fontSize: 36 }}>You do not have access to this area</h1>
        <p className="muted">Your account is not authorised for this workspace, or it may be inactive. Contact the platform owner if you believe this is an error.</p>
        <Link className="button" href="/">Return to home</Link>
      </div>
    </main>
  );
}

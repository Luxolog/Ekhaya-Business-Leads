"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

const plans = [
  { code: "starter", name: "Starter", leads: 15, price: "R89", detail: "For focused outreach" },
  { code: "growth", name: "Growth", leads: 30, price: "R149", detail: "For consistent prospecting", featured: true },
  { code: "scale", name: "Business", leads: 50, price: "R199", detail: "For growing teams" },
];

type CheckoutResponse = { authorizationUrl: string };  async function choosePlan(code: string) {
    setBusy(code);
    setMessage("");
    try {
      const response = await fetch("/api/payments/paystack/initialize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planCode: code }),
      });
      const result = await response.json();
      if (!response.ok || !result.authorizationUrl) {
        throw new Error(result.error ?? "Unable to start secure recurring checkout.");
      }
      window.location.assign((result as CheckoutResponse).authorizationUrl);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to start recurring checkout.");
    } finally {
      setBusy("");
    }
  }
        <section className="content-card" style={{ marginTop: 20 }}>
          <h2>Automatic monthly billing</h2>
          <p className="muted">Paystack manages your recurring card payments. Lead credits are activated or renewed only after a signed webhook and transaction verification confirm successful payment.</p>
          <p className="muted">You can cancel future renewals. Your access remains limited to the paid period already recorded on your account.</p>
          <p className="muted">iKhokha is reserved for supported one-off payments; it is not used for recurring subscription debits.</p>
        </section>

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const planEnv: Record<string,string|undefined> = {
  starter: process.env.PAYSTACK_PLAN_STARTER,
  growth: process.env.PAYSTACK_PLAN_GROWTH,
  scale: process.env.PAYSTACK_PLAN_BUSINESS,
};

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return NextResponse.json({ error: "Paystack is not configured yet." }, { status: 503 });

  let body: { planCode?: string };
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const planCode = String(body.planCode ?? "").toLowerCase();
  if (!Object.hasOwn(planEnv, planCode) || !planEnv[planCode]) {
    return NextResponse.json({ error: "This subscription plan is not configured for recurring billing." }, { status: 503 });
  }

  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Please sign in before subscribing." }, { status: 401 });

  const { data, error } = await supabase.rpc("create_paystack_subscription_request", { p_plan_code: planCode });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const payment = Array.isArray(data) ? data[0] : data;
  if (!payment) return NextResponse.json({ error: "Could not create subscription request." }, { status: 400 });

  const origin = process.env.NEXT_PUBLIC_APP_URL;
  if (!origin) return NextResponse.json({ error: "NEXT_PUBLIC_APP_URL is not configured." }, { status: 503 });

  const response = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: user.email,
      amount: payment.amount_cents,
      currency: "ZAR",
      reference: payment.payment_reference,
      plan: planEnv[planCode],
      callback_url: `${origin}/billing/return`,
      metadata: {
        business_leads_payment_id: payment.payment_id,
        business_leads_subscription_id: payment.subscription_id,
        business_leads_plan_code: payment.plan_code,
      },
    }),
    cache: "no-store",
  });

  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.status || !result?.data?.authorization_url) {
    return NextResponse.json({ error: "Paystack could not start checkout. Please try again or contact support." }, { status: 502 });
  }

  return NextResponse.json({ authorizationUrl: result.data.authorization_url });
}

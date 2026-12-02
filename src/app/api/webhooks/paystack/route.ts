import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

type PaystackEvent = {
  event?: string;
  data?: {
    id?: string | number;
    reference?: string;
    subscription_code?: string;
    subscription?: { subscription_code?: string };
    customer?: { email?: string; customer_code?: string };
    email_token?: string;
  };
};

function validLegacySignature(raw: Buffer, signature: string | null, secret: string) {
  if (!signature || !/^[a-f0-9]{128}$/i.test(signature)) return false;
  const expected = createHmac("sha512", secret).update(raw).digest();
  const received = Buffer.from(signature, "hex");
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function validTimestampedSignature(raw: Buffer, header: string | null, secret: string) {
  if (!header) return false;
  let timestamp = "";
  const signatures: string[] = [];
  for (const part of header.split(",")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0,index).trim();
    const value = part.slice(index+1).trim();
    if (key === "t") timestamp = value;
    if (key === "v1") {
      const colon = value.indexOf(":");
      if (colon >= 0) signatures.push(value.slice(colon+1));
    }
  }
  if (!/^[0-9]+$/.test(timestamp) ||
      Math.abs(Math.floor(Date.now()/1000)-Number(timestamp)) > 300) return false;
  const expected = createHmac("sha512",secret).update(timestamp+".").update(raw).digest();
  return signatures.some(hex => {
    if (!/^[a-f0-9]{128}$/i.test(hex)) return false;
    const received=Buffer.from(hex,"hex");
    return received.length===expected.length && timingSafeEqual(received,expected);
  });
}

export async function POST(request: Request) {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !webhookSecret || !supabaseUrl || !serviceKey) {
    return NextResponse.json({ error: "Payment webhook is not configured." }, { status: 503 });
  }

  const raw = Buffer.from(await request.arrayBuffer());
  if (!validLegacySignature(raw, request.headers.get("x-paystack-signature"), secret) &&
      !validTimestampedSignature(raw, request.headers.get("paystack-signature"), webhookSecret)) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let event: PaystackEvent;
  try { event = JSON.parse(raw.toString("utf8")); } catch {
    return NextResponse.json({ error: "Invalid event payload." }, { status: 400 });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const eventType = String(event?.event ?? "unknown");
  const eventId = `${eventType}:${String(event?.data?.id ?? event?.data?.reference ?? event?.data?.subscription_code ?? event?.data?.subscription?.subscription_code ?? event?.data?.customer?.email ?? "unknown")}`;
  if (!eventId) return NextResponse.json({ received: true });

  const { error: insertError } = await admin.from("payment_provider_events").insert({
    provider: "paystack", provider_event_id: eventId, event_type: eventType,
  });
  if (insertError?.code === "23505") {
    const { data: existing } = await admin.from("payment_provider_events")
      .select("processing_status")
      .eq("provider","paystack").eq("provider_event_id",eventId).maybeSingle();
    if (existing?.processing_status !== "failed") {
      return NextResponse.json({ received: true, duplicate: true });
    }
    await admin.from("payment_provider_events")
      .delete().eq("provider","paystack").eq("provider_event_id",eventId);
    const { error: retryInsertError } = await admin.from("payment_provider_events").insert({
      provider:"paystack",provider_event_id:eventId,event_type:eventType,
    });
    if (retryInsertError) return NextResponse.json({ error:"Could not retry payment event." },{status:500});
  }
  if (insertError && insertError.code !== "23505") {
    return NextResponse.json({ error: "Could not record payment event." }, { status: 500 });
  }

  try {
    if (eventType === "charge.success") {
      const reference = String(event?.data?.reference ?? "");
      if (!reference) throw new Error("Successful charge has no reference.");

      const verificationResponse = await fetch(
        `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
        { headers: { Authorization: `Bearer ${secret}` }, cache: "no-store" }
      );
      const verification = await verificationResponse.json().catch(() => null);
      if (!verificationResponse.ok || !verification?.status ||
          verification?.data?.status !== "success" ||
          verification?.data?.reference !== reference) {
        throw new Error("Paystack transaction verification did not confirm success.");
      }

      const { data: payment, error: paymentError } = await admin
        .from("subscription_payments")
        .select("id,subscription_id,customer_id,plan_code,amount_cents,currency,status")
        .eq("gateway_reference", reference)
        .eq("payment_method", "paystack")
        .maybeSingle();
      if (paymentError) throw paymentError;

      if (payment) {
        if (Number(verification.data.amount) !== payment.amount_cents ||
            verification.data.currency !== payment.currency) {
          throw new Error("Verified transaction amount or currency does not match the subscription.");
        }
        const { error: rpcError } = await admin.rpc("apply_paystack_subscription_payment", {
          p_payment_id: payment.id,
          p_gateway_reference: reference,
          p_gateway_transaction_id: String(verification.data.id),
          p_gateway_metadata: verification.data,
        });
        if (rpcError) throw rpcError;
      } else {
        // Renewal charge events are reconciled by the dedicated renewal processor once
        // Paystack's subscription code has been linked by subscription.create.
        const subscriptionCode = String(event?.data?.subscription?.subscription_code ?? "");
        if (!subscriptionCode) throw new Error("Unmatched Paystack charge; subscription mapping is required.");
        const { error: renewalError } = await admin.rpc("apply_paystack_subscription_renewal", {
          p_subscription_code: subscriptionCode,
          p_gateway_reference: reference,
          p_gateway_transaction_id: String(verification.data.id),
          p_amount_cents: Number(verification.data.amount),
          p_currency: String(verification.data.currency),
          p_gateway_metadata: verification.data,
        });
        if (renewalError) throw renewalError;
      }
    } else if (eventType === "subscription.create") {
      const code = String(event?.data?.subscription_code ?? "");
      const customerCode = String(event?.data?.customer?.customer_code ?? "");
      const emailToken = String(event?.data?.email_token ?? "");
      const email = String(event?.data?.customer?.email ?? "").toLowerCase();
      if (code && email) {
        const { error } = await admin.from("customer_subscriptions")
          .update({ paystack_subscription_code: code, paystack_customer_code: customerCode || null,
            paystack_email_token: emailToken || null })
          .eq("customer_email", email).eq("payment_provider", "paystack")
          .in("status", ["pending_payment","active"]);
        if (error) throw error;
      }
    } else if (eventType === "invoice.payment_failed") {
      const code = String(event?.data?.subscription?.subscription_code ?? "");
      if (code) {
        const { error } = await admin.from("customer_subscriptions")
          .update({ status: "past_due", last_payment_status: "failed", updated_at: new Date().toISOString() })
          .eq("paystack_subscription_code", code);
        if (error) throw error;
        // Existing paid access remains valid until its recorded period_end.
        // The customer cannot receive the next allowance unless a renewal succeeds.
      }
    } else if (eventType === "subscription.not_renew") {
      const code = String(event?.data?.subscription_code ?? "");
      if (code) {
        const { error } = await admin.from("customer_subscriptions")
          .update({ cancel_at_period_end: true, updated_at: new Date().toISOString() })
          .eq("paystack_subscription_code", code);
        if (error) throw error;
      }
    } else if (eventType === "subscription.disable") {
      const code = String(event?.data?.subscription_code ?? "");
      if (code) {
        const { error } = await admin.from("customer_subscriptions")
          .update({ status: "cancelled", cancel_at_period_end: false, cancelled_at: new Date().toISOString(), updated_at: new Date().toISOString() })
          .eq("paystack_subscription_code", code);
        if (error) throw error;
      }
    }

    await admin.from("payment_provider_events")
      .update({ processing_status: "processed", processed_at: new Date().toISOString() })
      .eq("provider", "paystack").eq("provider_event_id", eventId);
    return NextResponse.json({ received: true });
  } catch (error) {
    await admin.from("payment_provider_events")
      .update({ processing_status: "failed", failure_reason: error instanceof Error ? error.message : "Processing failed" })
      .eq("provider", "paystack").eq("provider_event_id", eventId);
    return NextResponse.json({ error: "Webhook processing failed; Paystack may retry this event." }, { status: 500 });
  }
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAppRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function reviewEftAction(formData: FormData) {
  await requireAppRole(["owner"]);
  const paymentId = String(formData.get("payment_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("review_note") ?? "").trim().slice(0, 500);

  if (!isUuid(paymentId) || !["approve", "reject"].includes(decision)) {
    redirect("/owner?result=invalid-payment-action");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("review_subscription_eft", {
    p_payment_id: paymentId,
    p_approve: decision === "approve",
    p_review_note: note || null,
  });

  if (error) redirect("/owner?result=payment-review-failed");
  revalidatePath("/owner");
  redirect("/owner?result=payment-reviewed");
}

export async function manageStaffAction(formData: FormData) {
  await requireAppRole(["owner"]);
  const userId = String(formData.get("user_id") ?? "").trim();
  const role = String(formData.get("role") ?? "");
  const status = String(formData.get("account_status") ?? "");

  if (!isUuid(userId) || !["admin", "researcher"].includes(role) ||
      !["active", "suspended", "closed"].includes(status)) {
    redirect("/owner?result=invalid-staff-details");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("manage_staff_account", {
    p_user_id: userId,
    p_role: role,
    p_account_status: status,
  });

  if (error) redirect("/owner?result=staff-update-failed");
  revalidatePath("/owner");
  redirect("/owner?result=staff-updated");
}

export async function reviewBusinessLeadAction(formData: FormData) {
  await requireAppRole(["owner", "admin"]);
  const leadId = String(formData.get("lead_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "");
  const note = String(formData.get("review_note") ?? "").trim().slice(0, 1000);
  const marketingConfirmed = formData.get("marketing_permission_confirmed") === "on";

  if (!isUuid(leadId) || !["approve", "reject", "return"].includes(decision)) {
    redirect("/owner?result=invalid-lead-review");
  }
  if (decision === "approve" && !marketingConfirmed) {
    redirect("/owner?result=marketing-confirmation-required");
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_review_business_lead", {
    p_lead_id: leadId,
    p_decision: decision,
    p_review_note: note || null,
    p_marketing_permission_confirmed: marketingConfirmed,
  });
  if (error) redirect("/owner?result=lead-review-failed");
  revalidatePath("/owner");
  revalidatePath("/researcher");
  redirect("/owner?result=lead-reviewed");
}

export async function publishBusinessLeadAction(formData: FormData) {
  await requireAppRole(["owner", "admin"]);
  const leadId = String(formData.get("lead_id") ?? "").trim();
  const note = String(formData.get("review_note") ?? "").trim().slice(0, 1000);
  if (!isUuid(leadId)) redirect("/owner?result=invalid-lead-review");

  const supabase = await createClient();
  const { error } = await supabase.rpc("owner_publish_business_lead", {
    p_lead_id: leadId,
    p_review_note: note || null,
  });
  if (error) redirect("/owner?result=lead-publish-failed");
  revalidatePath("/owner");
  redirect("/owner?result=lead-published");
}

export async function openPaymentProofAction(formData: FormData) {
  await requireAppRole(["owner"]);
  const paymentId = String(formData.get("payment_id") ?? "").trim();
  if (!isUuid(paymentId)) redirect("/owner?result=invalid-payment-action");

  const supabase = await createClient();
  const { data: payment, error: paymentError } = await supabase
    .from("subscription_payments")
    .select("proof_storage_path")
    .eq("id", paymentId)
    .maybeSingle();

  if (paymentError || !payment?.proof_storage_path) {
    redirect("/owner?result=proof-not-found");
  }

  const { data, error } = await supabase.storage
    .from("business-leads-payment-proofs")
    .createSignedUrl(payment.proof_storage_path, 60);

  if (error || !data?.signedUrl) redirect("/owner?result=proof-unavailable");
  redirect(data.signedUrl);
}


export async function manageBusinessSuppressionAction(formData: FormData) {
  await requireAppRole(["owner"]);
  const kind = String(formData.get("kind") ?? "");
  const value = String(formData.get("value") ?? "").trim().slice(0, 254);
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 500);
  const source = String(formData.get("source") ?? "").trim().slice(0, 500);
  if (!["email", "phone", "domain"].includes(kind) || !value || !reason) {
    redirect("/owner?result=invalid-suppression");
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("manage_business_suppression", {
    p_kind: kind,
    p_value: value,
    p_reason: reason,
    p_source: source || null,
  });
  if (error) redirect("/owner?result=suppression-failed");
  revalidatePath("/owner");
  revalidatePath("/researcher");
  redirect("/owner?result=suppression-saved");
}

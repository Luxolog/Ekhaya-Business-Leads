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

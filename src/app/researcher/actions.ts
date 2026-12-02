"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAppRole } from "@/lib/auth/guards";
import { createClient } from "@/lib/supabase/server";

const clean = (value: FormDataEntryValue | null, max = 500) =>
  String(value ?? "").trim().slice(0, max);

export async function createResearchLeadAction(formData: FormData) {
  const { user } = await requireAppRole(["owner", "admin", "researcher"]);
  const supabase = await createClient();

  const tradingName = clean(formData.get("trading_name"), 180);
  const legalName = clean(formData.get("legal_name"), 180) || null;
  const categoryId = clean(formData.get("category_id"), 80) || null;
  const provinceCode = clean(formData.get("province_code"), 5) || null;
  const locality = clean(formData.get("locality"), 120) || null;
  const website = clean(formData.get("website_url"), 500) || null;
  const email = clean(formData.get("general_business_email"), 254) || null;
  const phone = clean(formData.get("general_business_phone"), 40) || null;
  const sourceReference = clean(formData.get("source_reference"), 500);
  const sourceUrl = clean(formData.get("source_url"), 1000) || null;
  const lawfulBasis = clean(formData.get("lawful_basis"), 500);
  const purpose = clean(formData.get("permitted_purpose"), 500);
  const personalInfo = formData.get("personal_information_present") === "on";

  if (!tradingName || !sourceReference || !lawfulBasis || !purpose) {
    redirect("/researcher?result=missing-required");
  }
  if (website && !/^https:\/\//i.test(website)) redirect("/researcher?result=invalid-website");
  if (sourceUrl && !/^https:\/\//i.test(sourceUrl)) redirect("/researcher?result=invalid-source");

  if (user && user.id) {
    const { data, error } = await supabase.rpc("create_research_business_lead", {
      p_trading_name: tradingName,
      p_legal_name: legalName,
      p_category_id: categoryId,
      p_province_code: provinceCode,
      p_locality: locality,
      p_website_url: website,
      p_general_business_email: email,
      p_general_business_phone: phone,
      p_source_reference: sourceReference,
      p_source_url: sourceUrl,
      p_lawful_basis: lawfulBasis,
      p_permitted_purpose: purpose,
      p_personal_information_present: personalInfo,
    });

    if (error) redirect("/researcher?result=lead-save-failed");
    const result = data as { created?: boolean; reason?: string; quality_score?: number };
    if (!result?.created) {
      if (result?.reason === "possible_duplicate") redirect("/researcher?result=possible-duplicate");
      if (result?.reason === "suppressed_match") redirect("/researcher?result=suppressed-match");
      redirect("/researcher?result=lead-save-failed");
    }
  }

  revalidatePath("/researcher");
  redirect("/researcher?result=lead-created");
}

export async function verifyResearchLeadAction(formData: FormData) {
  const { user } = await requireAppRole(["owner", "admin", "researcher"]);
  const leadId = clean(formData.get("lead_id"), 80);
  const method = clean(formData.get("verification_method"), 120);
  const evidence = clean(formData.get("evidence_reference"), 500) || null;
  const outcome = clean(formData.get("outcome"), 30);
  const notes = clean(formData.get("notes"), 1000) || null;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(leadId) ||
      !method || !["passed", "failed", "needs_review"].includes(outcome)) {
    redirect("/researcher?result=invalid-verification");
  }

  const supabase = await createClient();
  const { error: verificationError } = await supabase.from("lead_verifications").insert({
    lead_id: leadId,
    verifier_id: user.id,
    verification_method: method,
    evidence_reference: evidence,
    outcome,
    notes,
  });
  if (verificationError) redirect("/researcher?result=verification-save-failed");

  if (outcome === "passed") {
    const { error } = await supabase.from("leads").update({
      status: "verified",
      last_verified_at: new Date().toISOString(),
    }).eq("id", leadId).eq("assigned_researcher", user.id).eq("status", "collected");
    if (error) redirect("/researcher?result=verification-status-failed");
  }

  revalidatePath("/researcher");
  redirect("/researcher?result=verification-saved");
}

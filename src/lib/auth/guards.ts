import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AppRole = "owner" | "admin" | "researcher" | "customer";

export async function requireAppRole(allowedRoles: AppRole[]) {
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();

  if (authError || !user) redirect("/login");

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role,account_status")
    .eq("id", user.id)
    .maybeSingle();

  if (
    profileError ||
    !profile ||
    profile.account_status !== "active" ||
    !allowedRoles.includes(profile.role as AppRole)
  ) {
    redirect("/unauthorized");
  }

  return { user, profile: profile as { role: AppRole; account_status: string } };
}

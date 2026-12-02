import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ReefApiError } from "@/lib/reefapi/client";
import { discoverSouthAfricanBusinesses, SOUTH_AFRICAN_PROVINCES, type SouthAfricanProvince } from "@/lib/reefapi/south-africa";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const ALLOWED_ROLES = ["owner", "admin", "researcher"] as const;

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Cross-origin discovery requests are not allowed." }, { status: 403 });
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > 4096) return NextResponse.json({ error: "Discovery request is too large." }, { status: 413 });
  const supabase = await createClient();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

  const { data: profile, error: profileError } = await supabase.from("profiles")
    .select("role,account_status").eq("id", user.id).maybeSingle();
  if (profileError || !profile || profile.account_status !== "active" ||
      !ALLOWED_ROLES.includes(profile.role as (typeof ALLOWED_ROLES)[number])) {
    return NextResponse.json({ error: "You are not authorised to discover business leads." }, { status: 403 });
  }
  if (process.env.REEFAPI_DISCOVERY_ENABLED !== "true") {
    return NextResponse.json({ error: "Business discovery is disabled until the owner enables it." }, { status: 503 });
  }

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "A valid JSON request is required." }, { status: 400 }); }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "A valid discovery request is required." }, { status: 400 });

  const input = body as Record<string, unknown>;
  const keyword = typeof input.keyword === "string" ? input.keyword.trim() : "";
  const city = typeof input.city === "string" ? input.city.trim() : "";
  const province = typeof input.province === "string" ? input.province : "";
  const maxResults = typeof input.maxResults === "number" ? input.maxResults : 20;
  const crossCheck = input.crossCheck === true;
  if (crossCheck && process.env.REEFAPI_MULTISOURCE_ENABLED !== "true") {
    return NextResponse.json({ error: "Multi-source cross-checking is disabled until separately approved." }, { status: 503 });
  }
  if (keyword.length < 2 || keyword.length > 80) return NextResponse.json({ error: "Keyword must contain 2–80 characters." }, { status: 400 });
  if (city.length < 2 || city.length > 80) return NextResponse.json({ error: "Enter a valid South African city or town." }, { status: 400 });
  if (!SOUTH_AFRICAN_PROVINCES.includes(province as SouthAfricanProvince)) return NextResponse.json({ error: "Select one of South Africa's nine provinces." }, { status: 400 });
  if (!Number.isInteger(maxResults) || maxResults < 1 || maxResults > 20) return NextResponse.json({ error: "A discovery request is limited to 20 results." }, { status: 400 });

  try {
    const result = await discoverSouthAfricanBusinesses({
      keyword, city, province: province as SouthAfricanProvince, maxResults, crossCheck, includeContacts: false,
    });
    return NextResponse.json({
      ...result,
      notice: "Discovery candidates only. Not verified, not persisted and not eligible for paid allocation.",
    });
  } catch (error) {
    if (error instanceof ReefApiError) return NextResponse.json(
      { error: error.message, code: error.code, retryable: error.retryable }, { status: error.status },
    );
    return NextResponse.json({ error: "Business discovery could not be completed." }, { status: 502 });
  }
}

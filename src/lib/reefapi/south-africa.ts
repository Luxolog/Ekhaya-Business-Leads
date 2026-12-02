import "server-only";
import { reefApiPost } from "./client";

export const SOUTH_AFRICAN_PROVINCES = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "Northern Cape", "North West", "Western Cape",
] as const;
export type SouthAfricanProvince = (typeof SOUTH_AFRICAN_PROVINCES)[number];

type GooglePlace = {
  fid?: string; place_id?: string; name?: string; category_primary?: string; categories?: string[];
  address?: string; city?: string; state?: string; country_code?: string; website?: string; domain?: string;
  phone?: string; phone_display?: string; rating?: number; review_count?: number; is_closed?: boolean;
  open_status?: string; maps_url?: string; email?: string; emails?: string[]; contacts_status?: string;
  duplicate_of?: string; suspected_intermediary?: boolean;
};
type GoogleSearchData = { places?: GooglePlace[] };
export type DiscoveredBusinessCandidate = {
  externalId: string | null; businessName: string; category: string | null; categories: string[];
  address: string | null; city: string | null; province: string | null; countryCode: string;
  website: string | null; domain: string | null; phone: string | null; phoneDisplay: string | null;
  publicEmail: string | null; publicEmails: string[]; rating: number | null; reviewCount: number | null;
  operatingStatus: "listed_open" | "listed_closed" | "unknown"; mapsUrl: string | null;
  source: "google_maps_via_reefapi"; sourceObservedAt: string; sourceContactScanStatus: string | null;
  duplicateHint: string | null; intermediaryWarning: boolean;
  discoveryStatus: "candidate_unverified"; paidLeadEligible: false;
};
function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim(); return v.length ? v : null;
}
function mapCandidate(place: GooglePlace, observedAt: string): DiscoveredBusinessCandidate | null {
  const businessName = clean(place.name); if (!businessName) return null;
  const categories = Array.isArray(place.categories) ? place.categories.filter((v): v is string => typeof v === "string" && !!v.trim()) : [];
  const emails = Array.isArray(place.emails) ? place.emails.filter((v): v is string => typeof v === "string" && v.includes("@")) : [];
  const publicEmail = clean(place.email) || emails[0] || null;
  return {
    externalId: clean(place.fid) || clean(place.place_id), businessName,
    category: clean(place.category_primary) || categories[0] || null, categories,
    address: clean(place.address), city: clean(place.city), province: clean(place.state),
    countryCode: (clean(place.country_code) || "ZA").toUpperCase(),
    website: clean(place.website), domain: clean(place.domain), phone: clean(place.phone),
    phoneDisplay: clean(place.phone_display), publicEmail,
    publicEmails: [...new Set([...(publicEmail ? [publicEmail] : []), ...emails])],
    rating: typeof place.rating === "number" ? place.rating : null,
    reviewCount: typeof place.review_count === "number" ? place.review_count : null,
    operatingStatus: place.is_closed === true || /closed/i.test(place.open_status || "") ? "listed_closed"
      : place.is_closed === false || /open/i.test(place.open_status || "") ? "listed_open" : "unknown",
    mapsUrl: clean(place.maps_url), source: "google_maps_via_reefapi", sourceObservedAt: observedAt,
    sourceContactScanStatus: clean(place.contacts_status), duplicateHint: clean(place.duplicate_of),
    intermediaryWarning: place.suspected_intermediary === true,
    discoveryStatus: "candidate_unverified", paidLeadEligible: false,
  };
}
/** Discovery returns candidates only. A single map listing cannot verify identity, contacts or lawful use. */
export async function discoverSouthAfricanBusinesses(input: {
  keyword: string; city: string; province: SouthAfricanProvince; maxResults?: number; includeContacts?: boolean;
}) {
  const maxResults = Math.min(Math.max(input.maxResults ?? 20, 1), 20);
  const query = `${input.keyword.trim()} in ${input.city.trim()}, ${input.province}, South Africa`;
  const response = await reefApiPost<GoogleSearchData>("google-maps", "place/search", {
    query, maxResults, lang: "en", region: "za", include_contacts: input.includeContacts === true,
  });
  const observedAt = response.meta?.fetched_at || new Date().toISOString();
  const raw = Array.isArray(response.data?.places) ? response.data.places : [];
  const seen = new Set<string>();
  const candidates = raw.map((p) => mapCandidate(p, observedAt))
    .filter((p): p is DiscoveredBusinessCandidate => p !== null)
    .filter((p) => {
      const key = p.externalId || `${p.businessName.toLowerCase()}|${p.address?.toLowerCase() || ""}`;
      if (seen.has(key)) return false; seen.add(key); return true;
    });
  return {
    candidates,
    provider: {
      fetchedAt: response.meta?.fetched_at || null, latencyMs: response.meta?.latency_ms ?? null,
      chargedCredits: response.meta?.charged_credits ?? null, recordCount: candidates.length,
      completenessPct: response.meta?.completeness_pct ?? null,
    },
  };
}

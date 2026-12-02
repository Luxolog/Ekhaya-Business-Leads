import "server-only";
import { reefApiPost, type ReefApiEnvelope } from "./client";

export const SOUTH_AFRICAN_PROVINCES = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "Northern Cape", "North West", "Western Cape",
] as const;
export type SouthAfricanProvince = (typeof SOUTH_AFRICAN_PROVINCES)[number];

type PlaceBase = {
  name?: string; category_primary?: string; categories?: string[]; address?: string;
  city?: string; locality?: string; state?: string; province?: string; country_code?: string;
  website?: string; domain?: string; phone?: string; phone_display?: string;
  rating?: number; review_count?: number; is_closed?: boolean; open_status?: string; maps_url?: string;
};
type GooglePlace = PlaceBase & {
  fid?: string; place_id?: string; email?: string; emails?: string[]; contacts_status?: string;
  duplicate_of?: string; suspected_intermediary?: boolean;
};
type GoogleSearchData = { places?: GooglePlace[] };
type BingSearchData = { places?: Array<PlaceBase & { place_id?: string }> };
type AppleSearchData = { places?: Array<PlaceBase & { place_id?: string; is_claimable?: boolean }> };

export type DiscoveredBusinessCandidate = {
  externalId: string | null; businessName: string; category: string | null; categories: string[];
  address: string | null; city: string | null; province: string | null; countryCode: string;
  website: string | null; domain: string | null; phone: string | null; phoneDisplay: string | null;
  publicEmail: string | null; publicEmails: string[]; rating: number | null; reviewCount: number | null;
  operatingStatus: "listed_open" | "listed_closed" | "unknown"; mapsUrl: string | null;
  source: "google_maps_via_reefapi"; sourceObservedAt: string; sourceContactScanStatus: string | null;
  duplicateHint: string | null; intermediaryWarning: boolean;
  matchedSources: string[]; corroboratedFields: string[];
  discoveryStatus: "candidate_unverified"; paidLeadEligible: false;
};

function clean(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim(); return v.length ? v : null;
}
function normalized(value: string | null | undefined): string {
  return (value || "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(pty|proprietary|limited|ltd|inc|cc|the)\b/g, " ").replace(/\s+/g, " ").trim();
}
function sameName(a: string, b: string): boolean {
  const left = normalized(a); const right = normalized(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const aTokens = new Set(left.split(" ")); const bTokens = new Set(right.split(" "));
  const intersection = [...aTokens].filter((token) => bTokens.has(token)).length;
  return intersection / Math.max(aTokens.size, bTokens.size) >= 0.85;
}
function mapCandidate(place: GooglePlace, observedAt: string): DiscoveredBusinessCandidate | null {
  const businessName = clean(place.name); if (!businessName) return null;
  const categories = Array.isArray(place.categories) ? place.categories.filter((v): v is string => typeof v === "string" && !!v.trim()) : [];
  const emails = Array.isArray(place.emails) ? place.emails.filter((v): v is string => typeof v === "string" && v.includes("@")) : [];
  const publicEmail = clean(place.email) || emails[0] || null;
  return {
    externalId: clean(place.fid) || clean(place.place_id), businessName,
    category: clean(place.category_primary) || categories[0] || null, categories,
    address: clean(place.address), city: clean(place.city) || clean(place.locality),
    province: clean(place.state) || clean(place.province),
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
    matchedSources: ["Google Maps"], corroboratedFields: [],
    discoveryStatus: "candidate_unverified", paidLeadEligible: false,
  };
}
function findCorroboration(candidate: DiscoveredBusinessCandidate, place: PlaceBase): string[] {
  if (!place.name || !sameName(candidate.businessName, place.name)) return [];
  const fields: string[] = ["business_name"];
  const candidatePhone = (candidate.phone || "").replace(/\D/g, "").replace(/^27/, "0");
  const otherPhone = (place.phone || "").replace(/\D/g, "").replace(/^27/, "0");
  const candidateDomain = normalized(candidate.domain || candidate.website);
  const otherDomain = normalized(place.domain || place.website);
  if (candidatePhone && otherPhone && candidatePhone === otherPhone) fields.push("phone");
  if (candidateDomain && otherDomain && candidateDomain === otherDomain) fields.push("website");
  const cityMatch = normalized(candidate.city) && normalized(candidate.city) === normalized(place.city || place.locality);
  const addressMatch = normalized(candidate.address) && normalized(candidate.address) === normalized(place.address);
  if (cityMatch || addressMatch) fields.push("location");
  // A name-only match is not enough to count as independent corroboration.
  return fields.length > 1 ? fields : [];
}
function enrichMatches(
  candidates: DiscoveredBusinessCandidate[],
  bing: PlaceBase[],
  apple: PlaceBase[],
): DiscoveredBusinessCandidate[] {
  return candidates.map((candidate) => {
    const matchedSources = ["Google Maps"];
    const corroboratedFields = new Set<string>();
    const bingMatch = bing.find((place) => {
      const fields = findCorroboration(candidate, place);
      if (fields.length) { fields.forEach((field) => corroboratedFields.add(field)); return true; }
      return false;
    });
    if (bingMatch) matchedSources.push("Bing Maps");
    const appleMatch = apple.find((place) => {
      const fields = findCorroboration(candidate, place);
      if (fields.length) { fields.forEach((field) => corroboratedFields.add(field)); return true; }
      return false;
    });
    if (appleMatch) matchedSources.push("Apple Maps");
    return { ...candidate, matchedSources, corroboratedFields: [...corroboratedFields] };
  });
}

/** Discovery returns candidates only. Cross-source matches are corroboration, not verification. */
export async function discoverSouthAfricanBusinesses(input: {
  keyword: string; city: string; province: SouthAfricanProvince; maxResults?: number;
  crossCheck?: boolean; includeContacts?: boolean;
}) {
  const maxResults = Math.min(Math.max(input.maxResults ?? 20, 1), 20);
  const location = `${input.city.trim()}, ${input.province}, South Africa`;
  const query = `${input.keyword.trim()} in ${location}`;
  const googlePromise = reefApiPost<GoogleSearchData>("google-maps", "place/search", {
    query, maxResults, lang: "en", region: "za", include_contacts: input.includeContacts === true,
  });
  const [google, bing, apple] = await Promise.all([
    googlePromise,
    input.crossCheck ? reefApiPost<BingSearchData>("bing-maps", "search", {
      query: input.keyword.trim(), location, maxResults, lang: "en", region: "za",
      city_variant: true, include_details: false, include_contacts: false,
    }) : Promise.resolve(null),
    input.crossCheck ? reefApiPost<AppleSearchData>("apple-maps", "search", {
      query: input.keyword.trim(), location, max_results: maxResults, lang: "en", country: "ZA",
      include_contacts: false,
    }) : Promise.resolve(null),
  ]);
  const observedAt = google.meta?.fetched_at || new Date().toISOString();
  const raw = Array.isArray(google.data?.places) ? google.data.places : [];
  const seen = new Set<string>();
  let candidates = raw.map((p) => mapCandidate(p, observedAt))
    .filter((p): p is DiscoveredBusinessCandidate => p !== null)
    .filter((p) => {
      const key = p.externalId || `${p.businessName.toLowerCase()}|${p.address?.toLowerCase() || ""}`;
      if (seen.has(key)) return false; seen.add(key); return true;
    });
  if (input.crossCheck) {
    candidates = enrichMatches(candidates, bing?.data?.places || [], apple?.data?.places || []);
  }
  const envelopes = [google, ...(bing ? [bing] : []), ...(apple ? [apple] : [])];
  return {
    candidates,
    provider: {
      sources: envelopes.map((item) => item.meta?.api || "ReefAPI"),
      fetchedAt: google.meta?.fetched_at || null,
      latencyMs: google.meta?.latency_ms ?? null,
      chargedCredits: envelopes.reduce((sum, item) => sum + (item.meta?.charged_credits ?? 0), 0),
      recordCount: candidates.length,
      completenessPct: google.meta?.completeness_pct ?? null,
    },
  };
}

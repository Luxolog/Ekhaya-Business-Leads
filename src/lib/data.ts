import type { LeadPackage, LeadRecord } from "./types";

export const leadPackages: LeadPackage[] = [
  { id: "free", name: "Free", leadCount: 5, priceZar: 0, description: "Try the platform with five eligible business leads." },
  { id: "starter", name: "Starter", leadCount: 15, priceZar: 89, description: "An affordable monthly allocation for focused outreach." },
  { id: "growth", name: "Growth", leadCount: 30, priceZar: 149, description: "More opportunities to build a consistent pipeline.", featured: true },
  { id: "scale", name: "Business", leadCount: 50, priceZar: 199, description: "A larger monthly allocation for teams ready to grow." },
];

// Demonstration-only records. Never treat these as real or purchasable leads.
export const demoLeads: LeadRecord[] = [
  { id: "DEMO-001", businessName: "Example Business A", category: "Retail", province: "Gauteng", status: "collected", sourceRecorded: true, lawfulBasisRecorded: false, lastVerified: null },
  { id: "DEMO-002", businessName: "Example Business B", category: "Professional Services", province: "Western Cape", status: "verified", sourceRecorded: true, lawfulBasisRecorded: true, lastVerified: "2026-11-28" },
  { id: "DEMO-003", businessName: "Example Business C", category: "Hospitality", province: "KwaZulu-Natal", status: "approved", sourceRecorded: true, lawfulBasisRecorded: true, lastVerified: "2026-11-29" },
];

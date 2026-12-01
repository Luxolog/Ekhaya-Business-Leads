import type { LeadPackage, LeadRecord } from "./types";

export const leadPackages: LeadPackage[] = [
  { id: "starter", name: "Starter", leadCount: 10, priceZar: 99, description: "A focused starting list for your next outreach campaign." },
  { id: "growth", name: "Growth", leadCount: 30, priceZar: 249, description: "More opportunities to build a consistent pipeline.", featured: true },
  { id: "scale", name: "Scale", leadCount: 50, priceZar: 399, description: "A larger list for teams ready to grow." },
];

// Demonstration-only records. Never treat these as real or purchasable leads.
export const demoLeads: LeadRecord[] = [
  { id: "DEMO-001", businessName: "Example Business A", category: "Retail", province: "Gauteng", status: "collected", sourceRecorded: true, lawfulBasisRecorded: false, lastVerified: null },
  { id: "DEMO-002", businessName: "Example Business B", category: "Professional Services", province: "Western Cape", status: "verified", sourceRecorded: true, lawfulBasisRecorded: true, lastVerified: "2026-11-28" },
  { id: "DEMO-003", businessName: "Example Business C", category: "Hospitality", province: "KwaZulu-Natal", status: "approved", sourceRecorded: true, lawfulBasisRecorded: true, lastVerified: "2026-11-29" },
];

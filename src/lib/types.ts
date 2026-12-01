export type AppRole = "owner" | "admin" | "researcher" | "customer";
export type LeadStatus = "collected" | "verified" | "approved" | "published" | "purchased" | "suppressed";

export interface LeadPackage {
  id: string;
  name: string;
  leadCount: number;
  priceZar: number;
  description: string;
  featured?: boolean;
}

export interface LeadRecord {
  id: string;
  businessName: string;
  category: string;
  province: string;
  status: LeadStatus;
  sourceRecorded: boolean;
  lawfulBasisRecorded: boolean;
  lastVerified: string | null;
}

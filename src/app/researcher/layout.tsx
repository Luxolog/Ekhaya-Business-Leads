import type { ReactNode } from "react";
import { requireAppRole } from "@/lib/auth/guards";

export default async function ResearcherLayout({ children }: { children: ReactNode }) {
  await requireAppRole(["owner", "admin", "researcher"]);
  return children;
}

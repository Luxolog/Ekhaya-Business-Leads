import type { ReactNode } from "react";
import { requireAppRole } from "@/lib/auth/guards";

export default async function OwnerLayout({ children }: { children: ReactNode }) {
  await requireAppRole(["owner"]);
  return children;
}

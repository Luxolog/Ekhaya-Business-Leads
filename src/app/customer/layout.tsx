import type { ReactNode } from "react";
import { requireAppRole } from "@/lib/auth/guards";

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  await requireAppRole(["customer"]);
  return children;
}

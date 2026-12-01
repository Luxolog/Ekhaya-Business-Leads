import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Ekhaya Business Leads | Find your next opportunity",
  description: "A considered business-lead marketplace built in South Africa.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-ZA"><body>{children}</body></html>;
}

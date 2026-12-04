import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CEOS | Chanarma Enterprises Operational Software",
  description:
    "Dedicated civil & concrete cutting contractor ERP: operator scheduling, GPS approvals, work done, billing (PI/TI/CN/DN), payables, RE500/segment estimation & reconciliation.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen bg-[#14213D] text-[#F4EDE0]">
        {children}
      </body>
    </html>
  );
}

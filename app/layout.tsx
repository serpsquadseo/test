import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Site Audit — Website Error Auditor",
  description:
    "Audit any website for broken links, SEO problems, performance issues, and accessibility errors.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SK Quotation Studio",
  description: "Create landscaping quotations, verify handwritten entries, and download polished PDFs.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

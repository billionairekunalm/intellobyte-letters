import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "IntelloByte Office",
  description: "Expenses and internship letters",
  robots: { index: false },
};

export const viewport: Viewport = { themeColor: "#1b3a86" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}

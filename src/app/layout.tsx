import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "WhoTheSpyY Nusantara",
  description: "Spy/Impostor party game for TikTok Live (Vercel-friendly)."
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}

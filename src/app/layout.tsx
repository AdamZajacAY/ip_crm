import type { Metadata } from "next";
// Montserrat (ten sam krój co na inicjatywaprojektowa.pl) — pliki w src/app/fonts, @font-face w globals.css.
import "./globals.css";

export const metadata: Metadata = {
  title: "IP CRM — Inicjatywa Projektowa",
  description: "System sprzedaży Inicjatywy Projektowej: źródła leadów, pipeline, KPI.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl">
      <body>{children}</body>
    </html>
  );
}

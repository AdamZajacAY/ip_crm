import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import "./globals.css";

/** Montserrat 400/600 — ta sama para krojów co na inicjatywaprojektowa.pl, samohostowana. */
const montserrat = Montserrat({
  subsets: ["latin", "latin-ext"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-montserrat",
  display: "swap",
});

export const metadata: Metadata = {
  title: "IP CRM — Inicjatywa Projektowa",
  description: "System sprzedaży Inicjatywy Projektowej: źródła leadów, pipeline, KPI.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pl" className={montserrat.variable}>
      <body>{children}</body>
    </html>
  );
}

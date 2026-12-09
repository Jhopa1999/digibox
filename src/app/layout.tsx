import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SITE } from "@/lib/site";

const inter = localFont({
  src: "./fonts/InterVariable.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
  fallback: ["system-ui", "-apple-system", "Segoe UI", "sans-serif"],
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} | ${SITE.tagline}`, template: `%s | ${SITE.name}` },
  description: "Fabricamos al por mayor cajas, sobres, bolsas y empaques troquelados personalizados en Colombia. Solicita tu cotización.",
  icons: { icon: "/favicon.ico", apple: "/apple-touch-icon.png" },
  manifest: "/site.webmanifest",
  openGraph: {
    siteName: SITE.name,
    locale: "es_CO",
    type: "website",
    images: [{ url: "/og-digibox.png", width: 1200, height: 630, alt: "DIGIBOX, Soluciones de empaque" }],
  },
};

export const viewport: Viewport = { themeColor: "#00786B" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO" className={inter.variable}>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "maplibre-gl/dist/maplibre-gl.css";
import "./globals.css";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const instrument = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument",
});

const SITE = "https://covid-19-map.sinanozturk.dev";
const TITLE = "Pandemic Atlas — COVID-19 World Map";
const DESCRIPTION =
  "An interactive 3D globe of the COVID-19 pandemic: cases, deaths and vaccinations for 230+ countries, month by month from 2020 to 2024.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  authors: [{ name: "Sinan Öztürk", url: "https://sinanozturk.dev" }],
  keywords: ["COVID-19", "coronavirus", "pandemic", "world map", "globe", "data visualization"],
  openGraph: { type: "website", url: SITE, title: TITLE, description: DESCRIPTION, siteName: "Pandemic Atlas" },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
  icons: { icon: "/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#07080a", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${instrument.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}

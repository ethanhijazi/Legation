import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { IBM_Plex_Mono, Inter, Source_Serif_4 } from "next/font/google";
import { BrandMark } from "@/components/BrandMark";
import { NonProductionBanner } from "@/components/NonProductionBanner";
import { getServerEnv } from "@/config/env";
import { Navigation } from "@/components/Navigation";
import "./globals.css";

// Self-hosted at build time, so readers' browsers never contact a font service.
const serif = Source_Serif_4({ subsets: ["latin"], variable: "--font-serif" });
const sans = Inter({ subsets: ["latin"], variable: "--font-sans" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-mono" });

// Environment and fixture visibility must reflect the running server, even after a test build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Legation · Comal County Commissioners Court", template: "%s · Legation" },
  description: "Independent coverage of Comal County, Texas Commissioners Court records.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const env = getServerEnv();
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <NonProductionBanner
          appEnv={env.LEGATION_APP_ENV}
          fixtureMode={env.LEGATION_FIXTURE_MODE}
        />
        <header className="masthead">
          <div className="wrap bar">
            <Link className="brand" href="/" aria-label="Legation home">
              <BrandMark />
              <span>
                <span className="wordmark">Legation</span>
                <span className="tagline">Independent Civic Information</span>
              </span>
            </Link>
            <Navigation />
          </div>
        </header>
        <main tabIndex={-1} id="content" className="wrap content">
          {children}
        </main>
        <footer>
          <div className="wrap bar">
            <span>Independent coverage · Comal County, Texas</span>
            <Link href="/methodology">Coverage & sources</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}

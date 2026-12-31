import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import { NonProductionBanner } from "@/components/NonProductionBanner";
import { getServerEnv } from "@/config/env";
import { Navigation } from "@/components/Navigation";
import "./globals.css";

// Environment and fixture visibility must reflect the running server, even after a test build.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { default: "Legation · Comal County Commissioners Court", template: "%s · Legation" },
  description: "Independent coverage of Comal County, Texas Commissioners Court records.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const env = getServerEnv();
  return (
    <html lang="en">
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
              <svg
                aria-hidden="true"
                width="32"
                height="34"
                viewBox="0 0 32 34"
                fill="currentColor"
              >
                <path d="M1 9 16 1l15 8v2H1zM4 14h5v12H4zm9 0h5v12h-5zm9 0h5v12h-5zM1 29h30v3H1z" />
              </svg>
              Legation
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

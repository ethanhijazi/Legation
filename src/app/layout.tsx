import type { Metadata } from "next";
import type { ReactNode } from "react";
import { NonProductionBanner } from "@/components/NonProductionBanner";
import { getServerEnv } from "@/config/env";
import "./globals.css";

export const metadata: Metadata = {
  title: "Legation — Comal County Commissioners Court (v0.1 Scaffold)",
  description:
    "Independent civic information platform for Comal County, Texas Commissioners Court records.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const env = getServerEnv();

  return (
    <html lang="en">
      <body className="min-h-screen antialiased">
        <NonProductionBanner
          appEnv={env.LEGATION_APP_ENV}
          fixtureMode={env.LEGATION_FIXTURE_MODE}
        />
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4">
            <div>
              <p className="text-lg font-semibold tracking-tight text-slate-900">Legation</p>
              <p className="text-xs text-slate-600">
                Independent civic records · Comal County, TX Commissioners Court
              </p>
            </div>
            <span className="rounded border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
              v0.1 Scaffold
            </span>
          </div>
        </header>
        <main className="mx-auto max-w-4xl px-4 py-8">{children}</main>
      </body>
    </html>
  );
}

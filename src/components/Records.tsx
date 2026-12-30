import Link from "next/link";
import { getServerEnv } from "@/config/env";
import { getSyntheticFixtureProposals } from "@/domain";
import type { ReactNode } from "react";

export function sample() {
  const env = getServerEnv();
  if (env.LEGATION_APP_ENV === "production") return;
  return getSyntheticFixtureProposals({
    appEnv: env.LEGATION_APP_ENV,
    fixtureMode: env.LEGATION_FIXTURE_MODE,
  })[0];
}
export function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="heading">
      <p className="kicker">Comal County Commissioners Court</p>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  );
}
export function Notice({ state }: { state: "loading" | "empty" | "error" | "stale" }) {
  const messages = {
    loading: "Loading records…",
    empty: "No reviewed records are available here yet. Check coverage for details.",
    stale: "Updates are delayed. Check the official archive for changes.",
    error: "Records could not be loaded. Try again later or use the official archive.",
  };
  return (
    <div className="notice" role={state === "error" ? "alert" : "status"}>
      {messages[state]} <Link href="/methodology">Coverage & sources</Link>
    </div>
  );
}
export function Status() {
  return <span className="status">Outcome unknown</span>;
}
export function ItemCard() {
  const item = sample();
  if (!item) return <Notice state="empty" />;
  return (
    <article className="record">
      <div className="meta">
        <span className="kicker">Synthetic · Proposal</span>
        <Status />
      </div>
      <h3>
        <Link href="/proposals/example">{item.originalTitle}</Link>
      </h3>
      <p>{item.shortExplanation}</p>
      <div className="recordFoot">
        <span>
          Sample meeting · <time dateTime={item.meetingDateIso}>{item.meetingDateIso}</time>
        </span>
        <Link className="arrow" href="/proposals/example">
          Read item <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

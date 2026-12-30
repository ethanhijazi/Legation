import { getServerEnv } from "@/config/env";
import { getSyntheticFixtureProposals } from "@/domain";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const env = getServerEnv();
  const fixtureProposals =
    env.LEGATION_APP_ENV === "production"
      ? []
      : getSyntheticFixtureProposals({
          appEnv: env.LEGATION_APP_ENV,
          fixtureMode: env.LEGATION_FIXTURE_MODE,
        });

  return (
    <div className="space-y-8">
      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Comal County Commissioners Court — Local Development Shell
        </h1>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          Legation is an independent, non-government civic information platform. This v0.1 scaffold
          establishes the repository layout, strict environment guardrails, and shared domain
          boundaries before database migrations and official record ingestion are implemented.
        </p>

        <dl className="mt-5 grid gap-3 border-t border-slate-100 pt-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-medium text-slate-600">Covered Body (v0.1)</dt>
            <dd className="text-slate-900">Comal County, TX Commissioners Court</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Runtime Environment</dt>
            <dd className="font-mono text-slate-900">{env.LEGATION_APP_ENV}</dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Publication Mode</dt>
            <dd className="text-slate-900">
              {env.LEGATION_AUTO_PUBLISH_ENABLED
                ? "Auto-publish enabled"
                : "Human review required (default)"}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-600">Public Polling</dt>
            <dd className="text-slate-900">Disabled in v0.1</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-semibold text-slate-900">
          {env.LEGATION_FIXTURE_MODE ? "Synthetic Fixture Preview" : "Published Official Records"}
        </h2>

        {fixtureProposals.length > 0 ? (
          <ul className="mt-4 space-y-4">
            {fixtureProposals.map((item) => (
              <li key={item.id} className="rounded-md border border-amber-300 bg-amber-50/60 p-4">
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
                  <span className="rounded bg-amber-200 px-2 py-0.5 text-amber-950">
                    SYNTHETIC FIXTURE
                  </span>
                  <span className="text-slate-600">
                    {item.itemSection} · Item {item.itemNumber}
                  </span>
                  <span className="text-slate-600">Stage: {item.decisionState}</span>
                </div>
                <p className="mt-2 font-medium text-slate-900">{item.originalTitle}</p>
                <p className="mt-1 text-sm text-slate-700">{item.shortExplanation}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-slate-600">
            No official Comal County records have been ingested or approved for publication yet. Set{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
              LEGATION_FIXTURE_MODE=true
            </code>{" "}
            in <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">.env.local</code> during
            local development to preview synthetic fixtures.
          </p>
        )}
      </section>
    </div>
  );
}

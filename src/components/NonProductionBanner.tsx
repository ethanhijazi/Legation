import type { AppEnvironment } from "@/domain";

interface NonProductionBannerProps {
  appEnv: AppEnvironment;
  fixtureMode: boolean;
}

export function NonProductionBanner({ appEnv, fixtureMode }: NonProductionBannerProps) {
  if (appEnv === "production" && !fixtureMode) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="border-b-2 border-(--amber) bg-(--amber-wash) px-4 py-2.5 text-sm font-medium text-(--ink)"
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
        <span>
          <strong>NON-PRODUCTION ENVIRONMENT ({appEnv.toUpperCase()})</strong>
          {fixtureMode
            ? " — FIXTURE MODE ENABLED: Synthetic placeholder records only. Not official Comal County records."
            : " — Local development shell. No live county data or public polling is active."}
        </span>
      </div>
    </div>
  );
}

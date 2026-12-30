import type { PublishedProposalSummary } from "./records";
import { V01_JURISDICTION_SLUG } from "./states";

/**
 * Explicitly synthetic development fixtures for local UI/testing shells only.
 * Never represents verified Comal County official records and must be blocked in production.
 */
const SYNTHETIC_FIXTURE_PROPOSALS: readonly PublishedProposalSummary[] = [
  {
    id: "synthetic-fixture-item-001",
    jurisdiction: V01_JURISDICTION_SLUG,
    meetingExternalId: "synthetic:granicus:view=1:clip=0",
    meetingDateIso: "2026-10-22",
    itemSection: "SYNTHETIC AGENDA",
    itemNumber: "SYNTHETIC-1",
    itemKind: "actionable_proposal",
    originalTitle:
      "[SYNTHETIC FIXTURE] Consider and take action on sample county road maintenance interlocal agreement.",
    shortExplanation:
      "Synthetic placeholder record for verifying local development layout and citation structure. Not an official Comal County record.",
    proposedChange:
      "Synthetic example showing how proposed agenda action appears separately from an adopted motion.",
    adoptedMotion: null,
    affectedScope: null,
    decisionState: "unknown_pending_minutes",
    publicationState: "published",
    ingestionState: "reconciled",
    unknowns: [
      "Synthetic fixture: official minutes outcome not applicable.",
      "Affected residents/area not specified in synthetic sample.",
    ],
    claims: [
      {
        text: "This synthetic fixture verifies non-production fixture rendering only.",
        evidenceSpanIds: ["synthetic-span-001"],
        attributedSpeaker: null,
      },
    ],
    officialSourceUrl: "https://www.comalcounty.gov/175/Agendas-Official-Minutes",
    sourceRetrievedAtIso: "2026-11-26T00:00:00.000Z",
    summaryRevision: "synthetic-rev-0",
    isSyntheticFixture: true,
  },
];

export function getSyntheticFixtureProposals(options: {
  appEnv: "development" | "test" | "production";
  fixtureMode: boolean;
}): readonly PublishedProposalSummary[] {
  if (options.appEnv === "production") {
    throw new Error("Synthetic fixtures are strictly prohibited in production.");
  }

  if (!options.fixtureMode) {
    return [];
  }

  return SYNTHETIC_FIXTURE_PROPOSALS;
}

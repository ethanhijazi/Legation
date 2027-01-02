import type { ReaderItem, Evidence } from "../src/reader/catalog.mts";

// Display examples only. These never enter the v1 summary, review or release pipeline.
function example(
  id: string,
  number: string,
  title: string,
  agenda: string,
  minutes: string | null,
  informational = false,
): ReaderItem {
  const date = minutes ? "1999-12-18" : "1999-12-11";
  const source = (label: string, excerpt: string): Evidence => ({
    label,
    locator: "Invented item " + number,
    excerpt,
    start: 0,
    end: excerpt.length,
  });
  const proposal = {
    label: informational ? "agenda topic" : "proposal",
    text: agenda,
    evidence: [source("Agenda", agenda)],
  };
  const result = minutes
    ? { label: "minute entry", text: minutes, evidence: [source("Minutes", minutes)] }
    : null;
  return {
    synthetic: true,
    id,
    meeting: "example-" + date,
    date,
    ordinal: Number(number),
    parts: 1,
    session: "unspecified",
    minutes: minutes ? "approved" : "missing",
    section: informational ? "Reports" : "Business",
    number,
    kind: informational ? "discussion_informational" : "actionable_proposal",
    title,
    explanation: minutes ?? "Only the agenda is available. The outcome remains unknown.",
    adopted: null,
    stage: minutes ? "no_action" : "unknown",
    claims: result ? [proposal, result] : [proposal],
    timeline: [
      { type: "scheduled", evidence: proposal.evidence },
      ...(result ? [{ type: "final", evidence: result.evidence }] : []),
    ],
    unknowns: minutes ? [] : ["outcome", "votes"],
    correctedOn: null,
  };
}
export const examples = [
  example(
    "trail",
    "1",
    "Extend the trail shuttle pilot",
    "Consider extending Saturday shuttle service for six weeks.",
    "The court discussed the extension and took no action.",
  ),
  example(
    "report",
    "2",
    "Monthly library circulation report",
    "Receive the monthly update on library use.",
    "Staff presented lending totals. No action was taken.",
    true,
  ),
  example(
    "garden",
    "1",
    "Add a community garden water station",
    "Consider installing a drinking fountain near the garden entrance.",
    null,
  ),
];

import { setup, rehearsal } from "../parsing/workflow.fixture.mts";
import type { Receipt } from "../jobs/pipeline.mts";
import type { Request } from "./draft.server.mts";
import { roles, type Summary } from "./schema.mts";

export async function example() {
  const fixture = setup(
    [],
    [
      { type: "amendment", cap: "$300" },
      { type: "adopted", motion: "Synthetic cap of $300 as amended." },
    ],
  );
  const flow = rehearsal(fixture);
  flow.pipeline.observe(flow.work.meetingId, 1, flow.key, 0, true);
  for (let i = 0; i < 5; i++)
    if ((await flow.next()) !== "committed") throw Error("Fixture failed");
  const state = flow.inspect();
  const receipt = state.receipts.at(-1) as Receipt<"decision">;
  return { fixture, flow, decision: fixture.run(), receipt };
}
export function answer({ data }: Request["wire"]): Summary {
  function id(role: string) {
    const { documentVersionId, spanId } = data.evidence.find((e) => e.role === role)!;
    return { documentVersionId, spanId };
  }
  const claim = (text: string, ...refs: string[]) => ({
    text,
    attributedTo: null,
    evidence: refs.map(id),
  });
  const approved = claim("The court approved a cap of $300 as amended.", "amendment", "adopted");
  const draft: Summary = {
    schema: "legation-summary-v1",
    itemKey: data.itemKey,
    kind: claim(data.kind, "kind"),
    stage: "approved",
    stageEvidence: [id("adopted")],
    explanation: [approved],
    proposal: [claim(data.evidence.find((e) => e.role === "proposal")!.excerpt, "proposal")],
    change: null,
    scope: null,
    meetingDate: null,
    decisionDate: null,
    effectiveDate: null,
    deadline: [claim("Proposed deadline of October 1, 2027.", "proposal")],
    proposedCost: [claim("Proposed cap of $400.", "proposal")],
    approvedAmount: [approved],
    appropriation: null,
    spending: null,
    motion: [claim("Synthetic cap of $300 as amended.", "adopted")],
    votes: null,
    unknowns: [],
  };
  draft.unknowns = roles.filter((k) => draft[k] === null);
  return draft;
}

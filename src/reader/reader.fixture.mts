import { reviewFixture } from "../admin/review.fixture.mts";
import { review } from "../admin/review.server.mts";
import type { Candidate } from "./projection.server.mts";
export async function readerFixture() {
  const f = await reviewFixture();
  const command = f.approve(f.initial);
  const ledger = review(f.initial, f.auth, f.current, command, "2000-01-01T00:00:00Z");
  const version = ledger.versions[0]!;
  const release = {
    status: "fixture-visible" as const,
    itemKey: ledger.itemKey,
    versionId: version.id,
    approvalId: command.id,
    revisionHash: version.hash,
    meetingDate: "2000-01-01",
    ordinal: 1,
    correctedOn: null,
  };
  const row: Candidate = { ledger, current: f.current, release };
  return { f, row, release };
}

// #07 rehearsal only. This executable has no archive, parser, file or live input adapter.
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { z } from "zod";

const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const formats = ["html", "pdf"] as const;
type Format = (typeof formats)[number];
const fields = [
  "title",
  "kind",
  "presenter",
  "amounts",
  "dates",
  "attachments",
  "minutesTextMatches",
  "outcome",
] as const;
const inventory = ["fixture-a", "fixture-b", "fixture-c", "fixture-d"] as const;
const values = z.strictObject({
  key: z.enum([...inventory, "fixture-extra"]).nullable(),
  title: z.enum(["Sample A", "Sample B", "Sample C", "Sample D", "Sample E"]).nullable(),
  kind: z.enum(["actionable_proposal", "unknown"]),
  presenter: z.literal("Example presenter").nullable(),
  amounts: z.array(z.enum(["$10", "$12"])).nullable(),
  dates: z.array(z.literal("2000-01-01")).nullable(),
  attachments: z.array(z.literal("Example attachment")).nullable(),
  minutesTextMatches: z.boolean().nullable(),
  outcome: z.enum(["approved", "unclear"]).nullable(),
});
type Item = z.infer<typeof values>;
function pair(format: Format) {
  return {
    meeting: "synthetic-" + format,
    agendaVersion: "test-agenda-v1",
    minutesVersion: "test-minutes-v1",
    agendaHash: digest(["invented agenda", format]),
    minutesHash: digest(["invented minutes", format]),
    format,
  };
}
function fixture(format: Format) {
  const source = pair(format);
  const rows: Item[] = inventory.map((key, i) => ({
    key,
    title: (["Sample A", "Sample B", "Sample C", "Sample D"] as const)[i]!,
    kind: "actionable_proposal",
    presenter: "Example presenter",
    amounts: ["$10"],
    dates: ["2000-01-01"],
    attachments: [],
    minutesTextMatches: true,
    outcome: i === 3 ? "unclear" : "approved",
  }));
  const review = { source: { ...source }, rows, method: "synthetic-blind" };
  const candidate = {
    source: { ...source },
    build: "test-build-v1",
    rows: [
      { ...rows[0]!, amounts: ["$12"] },
      { ...rows[1]!, kind: "unknown", outcome: null },
      { ...rows[3]!, title: null },
      { ...rows[0]!, key: "fixture-extra", title: "Sample E" },
      { ...rows[2]!, key: null },
    ] as Item[],
  };
  return {
    candidate,
    review,
    attestation: {
      role: "mock-reviewer",
      complete: true,
      independentCount: 4,
      reviewHash: digest(review),
    },
    evaluator: { role: "mock-evaluator", candidateHash: digest(candidate) },
  };
}

function compare(format: Format, packet: ReturnType<typeof fixture>) {
  const { review, candidate, attestation, evaluator } = packet;
  const expected = pair(format);
  if (
    !formats.includes(format) ||
    digest(review.source) !== digest(expected) ||
    digest(candidate.source) !== digest(expected) ||
    candidate.build !== "test-build-v1" ||
    review.method !== "synthetic-blind" ||
    attestation.role !== "mock-reviewer" ||
    evaluator.role !== "mock-evaluator" ||
    attestation.complete !== true ||
    attestation.independentCount !== inventory.length ||
    attestation.reviewHash !== digest(review) ||
    evaluator.candidateHash !== digest(candidate)
  )
    throw Error("Invalid synthetic source, role or commitment");
  function index(rows: Item[], human: boolean) {
    const keyed = new Map<string, Item>();
    let unkeyed = 0;
    for (const input of rows) {
      const result = values.safeParse(input);
      if (!result.success) throw Error("Invalid rehearsal row");
      const row = result.data;
      if (row.key === null) {
        if (human) throw Error("Missing review identity");
        unkeyed++;
        continue;
      }
      if (keyed.has(row.key)) throw Error("Duplicate identity");
      keyed.set(row.key, row);
    }
    return { keyed, unkeyed };
  }
  const truth = index(review.rows, true).keyed;
  if (truth.size !== inventory.length || inventory.some((key) => !truth.has(key)))
    throw Error("Incomplete review inventory");
  const { keyed, unkeyed } = index(candidate.rows, false);
  const matched = inventory.filter((key) => keyed.has(key)).length;
  const unresolved = new Set<string>();
  const unknown = (v: unknown) => v === null || v === "unknown" || v === "unclear";
  const checks = fields.map((field) => {
    const count = {
      field,
      numerator: 0,
      denominator: 0,
      referenceUnknown: 0,
      missing: 0,
      unsupported: 0,
      abstained: 0,
      disagreed: 0,
    };
    for (const key of inventory) {
      const target = truth.get(key)![field];
      const actual = keyed.get(key);
      if (unknown(target)) {
        count.referenceUnknown++;
        if (actual) unresolved.add(key);
        continue;
      }
      count.denominator++;
      if (!actual) {
        count.missing++;
        continue;
      }
      if (format === "pdf" && (field === "outcome" || field === "minutesTextMatches")) {
        count.unsupported++;
        unresolved.add(key);
        continue;
      }
      if (unknown(actual[field])) {
        count.abstained++;
        unresolved.add(key);
        continue;
      }
      if (JSON.stringify(actual[field]) === JSON.stringify(target)) count.numerator++;
      else count.disagreed++;
    }
    return count;
  });
  return {
    format,
    reviewed: inventory.length,
    candidates: candidate.rows.length,
    matched,
    missing: inventory.length - matched,
    extra: keyed.size - matched,
    unkeyed,
    unresolvedMatched: unresolved.size,
    minutesCapability: format === "pdf" ? "unsupported" : "synthetic",
    checks,
  };
}

function rehearse() {
  const reports = formats.map((format) => compare(format, fixture(format)));
  return {
    schema: "legation-rehearsal-v1",
    synthetic: true,
    authorized: false,
    gate: "unevaluated",
    citations: "untested",
    reports,
  };
}

// Negative controls recompute mock commitments so they exercise the inner checks too.
function check() {
  type Packet = ReturnType<typeof fixture>;
  function reject(edit: (packet: Packet) => void, reason: RegExp, reseal = true) {
    const packet = fixture("html");
    edit(packet);
    if (reseal) {
      packet.attestation.reviewHash = digest(packet.review);
      packet.evaluator.candidateHash = digest(packet.candidate);
    }
    assert.throws(() => compare("html", packet), reason);
  }
  for (const side of ["candidate", "review"] as const) {
    for (const key of [
      "meeting",
      "agendaVersion",
      "minutesVersion",
      "agendaHash",
      "minutesHash",
    ] as const) {
      reject((p) => {
        p[side].source[key] = "outside-fixture";
      }, /source/);
    }
    reject((p) => {
      p[side].rows.push(p[side].rows[0]!);
    }, /Duplicate/);
    reject(
      (p) => {
        p[side].rows.reverse();
      },
      /commitment/,
      false,
    );
  }
  reject((p) => {
    p.candidate.source.meeting = p.review.source.meeting = "non-synthetic";
  }, /source/);
  reject((p) => {
    p.evaluator.role = p.attestation.role;
  }, /role/);
  reject((p) => {
    p.attestation.complete = false;
  }, /commitment/);
  reject((p) => {
    p.attestation.independentCount = 3;
  }, /commitment/);
  reject((p) => {
    p.review.rows.pop();
    p.candidate.rows = p.review.rows.slice();
  }, /inventory/);
  reject((p) => {
    p.review.rows[0]!.key = "fixture-extra";
  }, /inventory/);
  reject((p) => {
    p.review.rows[0]!.key = null;
  }, /identity/);
  const empty = fixture("html");
  empty.candidate.rows = [];
  empty.evaluator.candidateHash = digest(empty.candidate);
  const absent = compare("html", empty);
  assert.equal(absent.missing, 4);
  assert.ok(absent.checks.every((c) => c.numerator === 0 && c.missing === c.denominator));
  const result = rehearse();
  for (const report of result.reports) {
    assert.deepEqual([report.matched, report.missing, report.extra, report.unkeyed], [3, 1, 1, 1]);
    assert.equal(report.unresolvedMatched, report.format === "pdf" ? 3 : 2);
    for (const c of report.checks) {
      assert.equal(c.denominator + c.referenceUnknown, report.reviewed);
      assert.equal(
        c.numerator + c.missing + c.unsupported + c.abstained + c.disagreed,
        c.denominator,
      );
    }
    const field = (name: string) => report.checks.find((c) => c.field === name)!;
    assert.equal(field("amounts").disagreed, 1);
    assert.equal(field("kind").abstained, 1);
    assert.equal(field("dates").numerator, 3);
    assert.equal(field("attachments").numerator, 3);
    assert.equal(field("outcome").denominator, 3);
    assert.equal(field("outcome").numerator, report.format === "html" ? 1 : 0);
    assert.equal(field("outcome").unsupported, report.format === "pdf" ? 2 : 0);
    assert.equal(field("minutesTextMatches").unsupported, report.format === "pdf" ? 3 : 0);
  }
  assert.doesNotMatch(JSON.stringify(result), /fixture-|Sample|mock-|Hash|Version|\$10/);
  return result;
}

if (process.argv.length !== 2) {
  console.error("Closed rehearsal. External inputs and authorization flags are disabled.");
  process.exitCode = 1;
} else {
  console.log(JSON.stringify(check(), null, 2));
}

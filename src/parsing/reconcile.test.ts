import { expect, test } from "vitest";
import { planInventory, type ArchiveInventory } from "../documents/reconcile.mts";
import { extract } from "../extraction/extract.mts";
import { extractionHash } from "../extraction/binding.mts";
import { syntheticAgenda } from "../extraction/synthetic.fixture.mts";
import { parseAgenda } from "./agenda.mts";
import { planAgendaGroup, reconcileAgenda } from "./reconcile.mts";

function sample(pages?: string[]) {
  const source = syntheticAgenda(pages);
  const { input, v } = source;
  const candidate = { ...input, parsed: parseAgenda(v, input.extraction) };
  const group = { canonical: v.meeting, parts: [v.meeting] };
  return { ...source, candidate, group };
}

test("section-aware keys and exact cited claims survive replay without outcomes", () => {
  const { inventory, candidate, group, v } = sample();
  const { plan, pending } = reconcileAgenda(inventory, group, [candidate], null);
  expect(pending.map((i) => i.key)).toEqual([v.meeting + "/action/1", v.meeting + "/workshop/1"]);
  expect(pending[0]!.facts[0]!.value.refs[0]).toMatchObject({
    excerpt: "$125.00",
    documentVersionId: v.id,
    sha256: v.sha256,
    parserVersion: candidate.extraction.parserVersion,
    itemParserVersion: candidate.parsed.itemParserVersion,
    pageNumber: 1,
  });
  expect(pending[1]!.kind).toBe("discussion_informational");
  expect(pending[0]).not.toHaveProperty("decision");
  expect(reconcileAgenda(inventory, group, [candidate], structuredClone(plan)).replayed).toBe(2);
  plan.items[0]!.title.refs[0]!.rawStart++;
  expect(() => reconcileAgenda(inventory, group, [candidate], plan)).toThrow(/differs/);
});

test("forged parser versions, removed items and transplanted or empty evidence fail", () => {
  const { inventory, group, candidate } = sample();
  for (const change of [
    (c: typeof candidate) => c.parsed.items.pop(),
    (c: typeof candidate) => c.parsed.items.push(c.parsed.items[0]!),
    (c: typeof candidate) => c.parsed.items[0]!.title.refs.splice(0),
    (c: typeof candidate) => (c.parsed.items[0]!.facts[0]!.value.refs[0]!.pageNumber = 42),
    (c: typeof candidate) =>
      (c.parsed.items[0]!.section!.heading = c.parsed.items[1]!.section!.heading),
    (c: typeof candidate) => (c.parsed.items[0]!.facts[0]!.value.text = "$999.99"),
    (c: typeof candidate) => (c.parsed.items[0]!.key = c.parsed.items[1]!.key),
    (c: typeof candidate) => Object.assign(c.parsed, { itemParserVersion: "obsolete" }),
  ]) {
    const copy = structuredClone(candidate);
    change(copy);
    expect(() => planAgendaGroup(inventory, group, [copy])).toThrow(/mismatch/);
  }
});

test("duplicate printed identities within a section stay unresolved", () => {
  const { inventory, group, candidate } = sample([
    "NOTICE OF SYNTHETIC MEETING\nACTION AGENDA:\n  1.    Approve Sample Claims.\n  1.    Discuss and consider another synthetic fee.",
  ]);
  expect(() => planAgendaGroup(inventory, group, [candidate])).toThrow(/review/);
});

function withRows(input: ArchiveInventory) {
  input.rows = planInventory(input).pending.map((row) => ({
    ...row,
    object_path: "sha256/" + row.sha256,
  }));
  return input;
}

test("revised agenda cannot be reconciled even when numbering stays the same", () => {
  const original = sample();
  const next = sample([
    "NOTICE OF SYNTHETIC MEETING\nACTION AGENDA:\n  1.    Approve Sample Claims.\nWORKSHOP AGENDA:\n  1.    Reports by Staff on other business.",
  ]);
  const v = { ...next.v, id: "00000000-0000-4000-8000-000000000078", supersedesId: original.v.id };
  const objects = new Map(original.objects);
  objects.set(original.prefix + original.v.id + ".json", Buffer.from(JSON.stringify(v)));
  objects.set(v.objectPath, next.objects.get(v.objectPath)!);
  const inventory = withRows({
    ...original.inventory,
    objects,
    rows: [],
    heads: [{ meeting: v.meeting, kind: v.kind, expectedHead: v.id }],
  });
  const extraction = extract(v, objects.get(v.objectPath)!);
  const candidate = {
    ...next.input,
    extraction,
    expectedExtractionHash: extractionHash(extraction),
    parsed: parseAgenda(v, extraction),
  };
  expect(() => planAgendaGroup(inventory, next.group, [candidate])).toThrow(/Revised/);
  expect(() => planAgendaGroup(inventory, next.group, [original.candidate])).toThrow(/Stale/);
});

test.each([true, false])("split parts require identical agendas (matching=%s)", (matching) => {
  const one = sample();
  const two = syntheticAgenda(
    matching
      ? undefined
      : ["NOTICE OF SYNTHETIC MEETING\nACTION AGENDA:\n  1.    Approve Sample Claims."],
    900002,
  );
  const v = { ...two.v, id: "00000000-0000-4000-8000-000000000078" };
  two.objects.set(two.prefix + "first.json", Buffer.from(JSON.stringify(v)));
  const extraction = extract(v, two.objects.get(v.objectPath)!);
  const candidate = {
    ...two.input,
    extraction,
    expectedExtractionHash: extractionHash(extraction),
    parsed: parseAgenda(v, extraction),
  };
  const inventory = withRows({
    objects: new Map([...one.objects, ...two.objects]),
    rows: [],
    meetings: [
      ...one.inventory.meetings,
      { ...two.inventory.meetings[0]!, id: "00000000-0000-4000-8000-000000000010" },
    ],
    heads: [...one.inventory.heads, { meeting: v.meeting, kind: v.kind, expectedHead: v.id }],
  });
  const group = { canonical: one.v.meeting, parts: [one.v.meeting, v.meeting] };
  if (!matching) {
    expect(() => planAgendaGroup(inventory, group, [candidate, one.candidate])).toThrow(
      /disagreement/,
    );
    return;
  }
  const plan = planAgendaGroup(inventory, group, [candidate, one.candidate]);
  expect(plan.items).toHaveLength(2);
  expect(plan.parts.map((p) => p.documentVersionId)).toEqual([one.v.id, v.id]);
  expect(plan.items[0]!.title.refs[0]!.documentVersionId).toBe(one.v.id);
  expect(() => planAgendaGroup(inventory, one.group, [one.candidate])).toThrow(/group/);
  expect(() => planAgendaGroup(inventory, group, [candidate, candidate])).toThrow(/group/);
  expect(() => planAgendaGroup(inventory, group, [one.candidate])).toThrow(/group/);
});

test("wrapped consent titles keep both page ranges and literal date evidence", () => {
  const { inventory, group, candidate } = sample([
    "NOTICE OF SYNTHETIC MEETING\nCONSENT AGENDA:\n    1.    Approve the synthetic maintenance contract for a term that crosses",
    "          onto the next page and begins on October 1, 2027.",
  ]);
  const { items } = planAgendaGroup(inventory, group, [candidate]);
  expect(items[0]!.title.refs.map((r) => r.pageNumber)).toEqual([1, 2]);
  expect(items[0]!.consentGroup).toBe("CONSENT AGENDA");
  expect(items[0]!.facts[0]!.value.refs[0]).toMatchObject({
    pageNumber: 2,
    excerpt: "October 1, 2027",
  });
  expect(items[0]!.department).toBeNull();
});

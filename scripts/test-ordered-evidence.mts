// Emit only generated data for the network-disabled psql test runner.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { planInventory, type ArchiveInventory } from "../src/documents/reconcile.mts";
import { pdf, version } from "../src/extraction/synthetic.fixture.mts";
import { cite, extract } from "../src/extraction/extract.mts";
import { bindExtraction, extractionHash } from "../src/extraction/binding.mts";
import { parseAgenda } from "../src/parsing/agenda.mts";
import { reconcileAgenda } from "../src/parsing/reconcile.mts";
import { responseSchema } from "../src/drafting/schema.mts";

const agenda = pdf([
  "NOTICE OF SYNTHETIC MEETING\nCONSENT AGENDA:\n    1.    Approve the synthetic maintenance contract for a term that crosses",
  "          onto the next page and begins on October 1, 2027.\nWORKSHOP AGENDA:\n    1.    Reports by Staff on items of interest.",
]);
const minutes = Buffer.from(
  "<html><body><h1>Synthetic Comal County Commissioners Court minutes.</h1><table><tr><td>📍  Invented   Café Cafe\u0301 👩🏽‍💻 東京 register</td></tr></table><p>Additional test text for synthetic extraction only.</p></body></html>",
);
const objects = new Map<string, Buffer>();
const docs = [agenda, agenda, minutes].map((bytes, i) => {
  const v = {
    ...version(bytes, i === 2 ? "minutes" : "agenda", i ? 900002 : 900001),
    id: randomUUID(),
  };
  const prefix = createHash("sha256")
    .update(v.meeting + "/" + v.kind)
    .digest("hex");
  objects.set("versions/" + prefix + "/first.json", Buffer.from(JSON.stringify(v)));
  objects.set(v.objectPath, bytes);
  const extraction = extract(v, bytes);
  return {
    v,
    input: {
      meeting: v.meeting,
      kind: v.kind,
      extraction,
      expectedExtractionHash: extractionHash(extraction),
    },
  };
});
const agendas = docs.slice(0, 2);
const meetings = agendas.map(({ v }) => ({
  id: randomUUID(),
  source_id: "granicus-view-1",
  external_id: v.meeting,
}));
const inventory: ArchiveInventory = {
  meetings,
  objects,
  rows: [],
  heads: docs.map(({ v }) => ({ meeting: v.meeting, kind: v.kind, expectedHead: v.id })),
};
const versions = planInventory(inventory).pending;
inventory.rows = versions.map((r) => ({ ...r, object_path: "sha256/" + r.sha256 }));
const group = { canonical: meetings[0]!.external_id, parts: meetings.map((m) => m.external_id) };
const candidates = agendas.map(({ v, input }) => ({
  ...input,
  parsed: parseAgenda(v, input.extraction),
}));
const { plan } = reconcileAgenda(inventory, group, candidates, null);
assert.deepEqual(
  plan.items.map((i) => i.key),
  [group.canonical + "/consent/1", group.canonical + "/workshop/1"],
);
assert.deepEqual(
  plan.items[0]!.title.refs.map((r) => r.pageNumber),
  [1, 2],
);
const sources = docs.map(({ input }, i) => {
  const b = bindExtraction(inventory, input);
  return {
    part: i === 0 ? 1 : 2,
    meeting: b.meetingId,
    version: b.version.id,
    kind: input.kind,
    sha: b.version.sha256,
    parser: b.text.parserVersion,
    engine: b.text.engine,
    hash: input.expectedExtractionHash,
    layout: b.text.parts.map(({ start, text, raw, pageNumber, sectionLabel, htmlStart }) => ({
      start,
      text,
      raw,
      pageNumber,
      sectionLabel,
      htmlStart,
    })),
  };
});
const items = plan.items.map((i) => ({
  id: randomUUID(),
  meeting: i.meetingId,
  section: i.section.key,
  label: i.section.label,
  number: i.itemNumber,
  kind: i.kind,
  title: i.title.text,
  consent: i.consentGroup,
}));
const bundles = plan.items.flatMap((i, index) => {
  const fields = [
    { field: "title", value: i.title },
    ...i.facts.map((f) => ({ field: f.key, value: f.value })),
  ];
  return fields.map(({ field, value }) => ({
    id: randomUUID(),
    item: items[index]!.id,
    field,
    text: value.text,
    refs: value.refs.map((r) => ({ ...r, id: randomUUID() })),
  }));
});
const html = bindExtraction(inventory, docs[2]!.input);
const section = html.text.parts.find((p) => p.sectionLabel === "Table 1")!;
const quoted = "Invented Café Cafe\u0301 👩🏽‍💻 東京";
const start = section.start + section.text.indexOf(quoted);
const ref = html.resolve(cite(html.text, start, start + quoted.length));
assert.equal(ref.excerpt, quoted);
assert.equal(
  section.raw.slice(ref.rawStart, ref.rawEnd),
  quoted.replace("Invented ", "Invented   "),
);
const excerpt = {
  id: randomUUID(),
  item: null,
  field: "section",
  text: ref.excerpt,
  refs: [{ ...ref, id: randomUUID(), itemParserVersion: null }],
};
// Compatibility probe only. No outcome is assigned to the agenda.
assert(!responseSchema().properties.stage.enum.includes("no_action"));
const payload = Buffer.from(
  JSON.stringify({ meetings, versions, sources, items, bundles: [...bundles, excerpt] }),
);
assert(payload.length < 65536);
console.log("\\set evidence " + payload.toString("hex"));
console.log("\\i /tmp/supabase/tests/ordered-evidence.sql");

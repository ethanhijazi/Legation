import { createHash } from "node:crypto";
import { z } from "zod";
import schema from "../../docs/summary-v1.schema.json" with { type: "json" };

if (typeof window !== "undefined") throw Error("Worker only");
export function digest(value: unknown) {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}
export const schemaHash = digest(schema);
if (schemaHash !== "a31bbb083f678b9608ee18ab4307cdee5d799fb0f2d733e1b0a36371470af1e3")
  throw Error("Review v1 parser against changed schema");
export function responseSchema() {
  return structuredClone(schema);
}
const text = z.string().regex(/\S/).max(1200);
const pair = z.strictObject({ documentVersionId: text, spanId: text });
export type Citation = z.infer<typeof pair>;
const refs = z
  .array(pair)
  .min(1)
  .max(32)
  .refine((a) => new Set(a.map(digest)).size === a.length);
const claim = z.strictObject({ text, attributedTo: text.nullable(), evidence: refs });
export type Claim = z.infer<typeof claim>;
const claims = z.array(claim).min(1).max(12);
const optional = claims.nullable();
const fields = {
  proposal: optional,
  change: optional,
  scope: optional,
  meetingDate: optional,
  decisionDate: optional,
  effectiveDate: optional,
  deadline: optional,
  proposedCost: optional,
  approvedAmount: optional,
  appropriation: optional,
  spending: optional,
  motion: optional,
  votes: optional,
};
export const roles = Object.keys(fields) as (keyof typeof fields)[];
const shape = z
  .strictObject({
    schema: z.literal("legation-summary-v1"),
    itemKey: text,
    kind: claim,
    stage: z.enum(schema.properties.stage.enum),
    stageEvidence: refs.nullable(),
    explanation: claims,
    ...fields,
    unknowns: z.array(z.enum(schema.properties.unknowns.items.enum)),
  })
  .refine((d) => {
    const missing = [
      ...roles.filter((key) => d[key] === null),
      ...(d.stage === "unknown" ? ["stage"] : []),
    ];
    return (
      (d.stage === "unknown") === (d.stageEvidence === null) &&
      missing.length === d.unknowns.length &&
      missing.every((k) => d.unknowns.includes(k))
    );
  });
export type Summary = z.infer<typeof shape>;
export function parseSummary(raw: string): Summary {
  if (typeof raw !== "string" || Buffer.byteLength(raw) > 16384) throw Error("Invalid draft size");
  try {
    const obj = JSON.parse(raw);
    // Require JSON.stringify wire encoding except for insignificant whitespace.
    // This rejects duplicate and escaped duplicate keys before trusting the object.
    const compact = raw.replace(/"(?:[^"\\]|\\.)*"|\s+/g, (m) => (m.startsWith('"') ? m : ""));
    if (JSON.stringify(obj) !== compact) throw Error();
    return shape.parse(obj);
  } catch {
    throw Error("Malformed v1 draft");
  }
}
export function checkIds(summary: Summary, itemKey: string, ids: Citation[]) {
  const known = new Set(
    ids.map(({ documentVersionId, spanId }) => digest({ documentVersionId, spanId })),
  );
  const cited = [
    ...(summary.stageEvidence ?? []),
    ...[summary.kind, ...summary.explanation, ...roles.flatMap((k) => summary[k] ?? [])].flatMap(
      (c) => c.evidence,
    ),
  ];
  if (summary.itemKey !== itemKey || cited.some((id) => !known.has(digest(id))))
    throw Error("Unknown draft citation or item");
}

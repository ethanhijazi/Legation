import { z } from "zod";
import type { ParsedItems } from "../parsing/items.mts";

const meetingId = z.string().regex(/^granicus:view=1:clip=[1-9]\d*$/);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);

export const selectionSchema = z
  .object({
    status: z.enum(["proposed", "approved"]),
    meetings: z.array(
      z.strictObject({
        meeting: meetingId,
        date: z.iso.date(),
        split: z.enum(["development", "holdout"]),
        reason: z.string().min(1),
        sharesAgendaWith: meetingId.optional(),
        /** SHA-256 of the reviewed labels in private storage. */
        labels: sha256.nullable(),
      }),
    ),
  })
  .superRefine(({ meetings }, context) => {
    const byId = new Map(meetings.map((m) => [m.meeting, m]));
    if (byId.size !== meetings.length) context.addIssue("Meetings must be unique");
    for (const m of meetings) {
      const other = m.sharesAgendaWith && byId.get(m.sharesAgendaWith);
      if (m.sharesAgendaWith && (!other || other.split !== m.split))
        context.addIssue(m.meeting + " leaks its agenda into the other split");
    }
  });

export const outcomes = {
  approved: "Approved as listed",
  approved_with_changes: "Approved with changes",
  rejected: "Rejected",
  deferred: "Postponed or tabled",
  withdrawn: "Withdrawn",
  hearing_held: "Hearing held, no vote",
  no_action: "No vote or action recorded",
  unclear: "The minutes are unclear",
} as const;
export const kinds = {
  actionable_proposal: "Action item",
  consent_routine: "Consent item",
  public_hearing: "Public hearing",
  discussion_informational: "Discussion or information",
  executive_session: "Executive session",
  unknown: "Unclear",
} as const;
const keysOf = <T extends object>(value: T) =>
  Object.keys(value) as [keyof T & string, ...(keyof T & string)[]];

const text = z.string().trim().min(1);
export const labelsSchema = z.strictObject({
  schema: z.literal("legation-labels-v1"),
  meeting: meetingId,
  reviewer: text,
  /**
   * Prefilled labels show the parser's answer first, so they are weaker evidence.
   * Assisted labels also show an agent's suggested outcome. Only blind labels show nothing.
   */
  method: z.enum(["prefilled", "assisted", "blind"]),
  agendaSha256: sha256,
  minutesSha256: sha256,
  completedAt: z.iso.datetime(),
  items: z
    .array(
      z.strictObject({
        key: text,
        verdict: z.enum(["confirmed", "corrected"]),
        title: text,
        kind: z.enum(keysOf(kinds)),
        presenter: text.nullable(),
        amounts: z.array(text),
        dates: z.array(text),
        attachments: z.array(text),
        minutesTextMatches: z.boolean(),
        outcome: z.enum(keysOf(outcomes)),
        note: text.nullable(),
      }),
    )
    .min(1),
  /** Items printed on the agenda that the worksheet did not list. */
  missingItems: z.array(text),
  /** Listed items that are not really on the agenda. */
  extraItems: z.array(text),
});
export type Labels = z.infer<typeof labelsSchema>;

const clean = (value: string) => value.replace(/\s+/gu, " ").trim();
export function itemValues(item: ParsedItems["items"][number]) {
  const facts = (key: string) => item.facts.filter((f) => f.key === key).map((f) => f.value.text);
  return {
    title: item.title.text,
    kind: item.kind,
    presenter: item.presenter?.text ?? null,
    amounts: facts("amount"),
    dates: facts("date"),
    attachments: item.attachments.map((a) => a.title.text),
  };
}
/** One agent's independent reading. It helps the reviewer and never counts as a label. */
export const firstPassSchema = z.array(
  z.strictObject({
    section: text,
    number: text,
    title: text,
    kind: z.enum(keysOf(kinds)),
    presenter: text.nullable(),
    amounts: z.array(text),
    dates: z.array(text),
    attachments: z.array(text),
    outcome: z.enum(keysOf(outcomes)),
    evidence: text,
    attention: text.nullable(),
  }),
);
export type FirstPass = z.infer<typeof firstPassSchema>;

const fields = ["title", "kind", "presenter", "amounts", "dates", "attachments"] as const;

/** Fields where two readings differ. Curly and straight quotes count as the same. */
export function differences(
  a: ReturnType<typeof itemValues>,
  b: Pick<FirstPass[number], (typeof fields)[number]>,
) {
  const plain = (value: string | string[] | null) =>
    JSON.stringify(value === null ? null : [value].flat().map(clean))
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '\\"');
  return fields.filter((field) => plain(a[field]) !== plain(b[field]));
}

/** Compare one parsed agenda with its reviewed labels. Counts are reported, never averaged away. */
export function score(labels: Labels, parsed: ParsedItems) {
  if (parsed.documentKind !== "agenda") throw Error("Expected a parsed agenda");
  if (labels.meeting !== parsed.meeting || labels.agendaSha256 !== parsed.sha256)
    throw Error("Labels belong to a different document");
  const expected = new Map(labels.items.map((i) => [i.key, i]));
  if (expected.size !== labels.items.length) throw Error("Labels repeat an item");
  const actual = new Map(parsed.items.flatMap((i) => (i.key ? [[i.key, i] as const] : [])));
  const errors: { key: string; field: string; expected: unknown; actual: unknown }[] = [];
  const checks = Object.fromEntries(fields.map((f) => [f, { right: 0, total: 0 }])) as Record<
    (typeof fields)[number],
    { right: number; total: number }
  >;
  for (const [key, label] of expected) {
    const item = actual.get(key);
    if (!item) continue;
    const values = itemValues(item);
    for (const field of fields) {
      const normal = (value: string | string[] | null) =>
        JSON.stringify(Array.isArray(value) ? value.map(clean) : value && clean(value));
      checks[field].total++;
      if (normal(label[field]) === normal(values[field])) checks[field].right++;
      else errors.push({ key, field, expected: label[field], actual: values[field] });
    }
  }
  return {
    meeting: labels.meeting,
    method: labels.method,
    labelledItems: expected.size + labels.missingItems.length,
    missedItems: [...[...expected.keys()].filter((k) => !actual.has(k)), ...labels.missingItems],
    extraItems: [...actual.keys()].filter((k) => !expected.has(k)),
    heldForReview: parsed.items.filter((i) => !i.key || i.issues.length).length,
    minutesMismatches: labels.items.filter((i) => !i.minutesTextMatches).map((i) => i.key),
    fields: checks,
    errors,
    criticalErrors: errors.filter((e) => e.field === "amounts" || e.field === "dates").length,
  };
}

/** Check the source pair and coverage at import only. Future parser versions may find different items. */
export function validateWorksheetImport(labels: Labels, agenda: ParsedItems, minutes: ParsedItems) {
  if (
    agenda.documentKind !== "agenda" ||
    agenda.meeting !== labels.meeting ||
    agenda.sha256 !== labels.agendaSha256
  )
    throw Error("Labels used a different agenda");
  if (
    minutes.documentKind !== "minutes" ||
    minutes.meeting !== labels.meeting ||
    minutes.sha256 !== labels.minutesSha256
  )
    throw Error("Labels used different minutes");
  if (labels.method === "blind") throw Error("Blind labels require separate evaluation");
  const required = new Set(agenda.items.map((i) => i.key));
  if (required.has(null) || required.size !== agenda.items.length)
    throw Error("Resolve ambiguous agenda identities before saving");
  for (const key of [...labels.items.map((i) => i.key), ...labels.extraItems]) {
    if (!required.delete(key)) throw Error("Worksheet repeats an item or contains an unknown key");
  }
  if (required.size) throw Error("Worksheet is incomplete. Review every item or mark it extra.");
}

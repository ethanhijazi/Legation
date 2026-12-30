import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, test } from "vitest";
import type { ParsedItems } from "../parsing/items.mts";
import {
  itemValues,
  type Labels,
  labelsSchema,
  score,
  selectionSchema,
  validateWorksheetImport,
} from "./labels.mts";
import { worksheet } from "./worksheet.mts";

const meeting = "granicus:view=1:clip=77";
const quote = (text: string) => ({ text, refs: [{ pageNumber: 1 }] });
function item(number: string, title: string, amount?: string) {
  return {
    key: `${meeting}/action/${number}`,
    section: { key: "action", label: "ACTION AGENDA", heading: quote("ACTION AGENDA:") },
    itemNumber: number,
    printedNumber: quote(number + "."),
    title: quote(title),
    kind: "actionable_proposal",
    presenter: null,
    facts: amount ? [{ key: "amount", value: quote(amount) }] : [],
    attachments: [],
    uninterpreted: [quote("Synthetic discussion.")],
    issues: [],
  };
}
const parsed = (kind: "agenda" | "minutes", items = [item("1", "Approve $5.", "$5")]) =>
  ({ meeting, documentKind: kind, sha256: "a".repeat(64), items }) as unknown as ParsedItems;
const labels = (agenda: ParsedItems): Labels =>
  labelsSchema.parse({
    schema: "legation-labels-v1",
    meeting,
    reviewer: "Synthetic Reviewer",
    method: "prefilled",
    agendaSha256: "a".repeat(64),
    minutesSha256: "a".repeat(64),
    completedAt: "2026-01-01T00:00:00Z",
    items: agenda.items.map((i) => ({
      key: i.key,
      verdict: "confirmed",
      ...itemValues(i),
      minutesTextMatches: true,
      outcome: "no_action",
      note: null,
    })),
    missingItems: [],
    extraItems: [],
  });

test("the committed selection is large enough and does not leak between splits", () => {
  const selection = JSON.parse(readFileSync("benchmark/meetings.json", "utf8"));
  const { meetings } = selectionSchema.parse(selection);
  expect(meetings.length).toBeGreaterThanOrEqual(6);
  expect(new Set(meetings.map((m) => m.split)).size).toBe(2);
  const shared = selection.meetings.find((m: { sharesAgendaWith?: string }) => m.sharesAgendaWith);
  shared.split = "holdout";
  expect(() => selectionSchema.parse(selection)).toThrow(/leaks/);
});
test("reports wrong, missed and extra items with their denominators", () => {
  const agenda = parsed("agenda");
  const truth = labels(agenda);
  expect(score(truth, agenda)).toMatchObject({
    labelledItems: 1,
    missedItems: [],
    errors: [],
    fields: { title: { right: 1, total: 1 } },
  });
  const wrong = parsed("agenda", [item("1", "Approve $5.", "$6"), item("2", "Extra.")]);
  expect(score({ ...truth, missingItems: ["Workshop 1"] }, wrong)).toMatchObject({
    labelledItems: 2,
    missedItems: ["Workshop 1"],
    extraItems: [meeting + "/action/2"],
    criticalErrors: 1,
    errors: [{ field: "amounts", expected: ["$5"], actual: ["$6"] }],
  });
  expect(score(truth, parsed("agenda", [])).missedItems).toEqual([meeting + "/action/1"]);
});
test("refuses labels for another document and incomplete labels", () => {
  const agenda = parsed("agenda");
  const truth = labels(agenda);
  expect(() => score({ ...truth, agendaSha256: "b".repeat(64) }, agenda)).toThrow(/different/);
  expect(() =>
    labelsSchema.parse({ ...truth, items: [{ ...truth.items[0], outcome: "" }] }),
  ).toThrow();
});
test("puts disagreements first and marks the labels as assisted", () => {
  const agenda = parsed("agenda", [item("1", "Approve $5.", "$5"), item("2", "Approve $7.", "$7")]);
  const reading = (number: string, amount: string) => ({
    section: "action",
    number,
    ...itemValues(agenda.items[Number(number) - 1]!),
    amounts: [amount],
    outcome: "approved" as const,
    evidence: "Synthetic discussion.",
    attention: null,
  });
  const html = worksheet(agenda, agenda, ["data:,"], [reading("1", "$5"), reading("2", "$9")]);
  expect(html).toContain("Look closely (1)");
  expect(html).toContain("different dollar amount: $9");
  expect(html.indexOf("action/2")).toBeLessThan(html.indexOf("action/1"));
  expect(html).toContain('"method":"assisted"');
  expect(html).toContain('value="approved" selected');
  const missing = worksheet(agenda, agenda, ["data:,"], [reading("1", "$5")]);
  expect(missing).toContain("did not find this item");
});
test("shows county text as text and never as markup", () => {
  const attack = "</script><img src=x onerror=alert(1)>";
  const html = worksheet(parsed("agenda", [item("1", attack)]), parsed("minutes"), ["data:,"]);
  expect(html).not.toContain(attack);
  expect(html).not.toContain("<img src=x");
});

test("meetings that share an agenda never share saved worksheet progress", () => {
  const storageKey = (clip: string, minutesHash: string) => {
    const own = { meeting: "granicus:view=1:clip=" + clip };
    const minutes = { ...parsed("minutes"), ...own, sha256: minutesHash.repeat(64) };
    const html = worksheet({ ...parsed("agenda"), ...own }, minutes, ["data:image/png;base64,"]);
    const data = /id="data">(.*?)<\/script>/.exec(html)![1]!;
    const expression = /store=(.*?);/.exec(html)![1]!;
    return runInNewContext(expression, { data: JSON.parse(data) }) as string;
  };
  expect(storageKey("77", "b")).toContain("clip=77");
  expect(storageKey("77", "b")).not.toBe(storageKey("78", "b"));
  expect(storageKey("77", "b")).not.toBe(storageKey("77", "c"));
});

test("worksheet import accounts for every card exactly once before a private save", () => {
  const agenda = parsed("agenda", [item("1", "One"), item("2", "Two")]);
  const minutes = parsed("minutes");
  const reviewed = labels(agenda);
  const partial = { ...reviewed, items: reviewed.items.slice(0, 1) };
  expect(() => validateWorksheetImport(partial, agenda, minutes)).toThrow("incomplete");
  const withExtra = { ...partial, extraItems: [agenda.items[1]!.key!] };
  expect(() => validateWorksheetImport(withExtra, agenda, minutes)).not.toThrow();
  expect(() =>
    validateWorksheetImport({ ...reviewed, extraItems: withExtra.extraItems }, agenda, minutes),
  ).toThrow("repeats");
  expect(() =>
    validateWorksheetImport({ ...partial, extraItems: ["other"] }, agenda, minutes),
  ).toThrow("unknown key");
  expect(() => validateWorksheetImport({ ...reviewed, method: "blind" }, agenda, minutes)).toThrow(
    "evaluation",
  );
  expect(() => validateWorksheetImport(reviewed, agenda, { ...minutes, meeting: "other" })).toThrow(
    "minutes",
  );
  expect(() =>
    validateWorksheetImport(reviewed, { ...agenda, sha256: "c".repeat(64) }, minutes),
  ).toThrow("agenda");
  // A future parser run is scored against saved truth, not required to reproduce it.
  expect(score(reviewed, parsed("agenda", [])).missedItems).toHaveLength(2);
});

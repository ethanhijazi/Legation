import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { ParsedItems } from "../parsing/items.mts";
import { itemValues, type Labels, labelsSchema, score, selectionSchema } from "./labels.mts";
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
test("shows county text as text and never as markup", () => {
  const attack = "</script><img src=x onerror=alert(1)>";
  const html = worksheet(parsed("agenda", [item("1", attack)]), parsed("minutes"), ["data:,"]);
  expect(html).not.toContain(attack);
  expect(html).not.toContain("<img src=x");
});

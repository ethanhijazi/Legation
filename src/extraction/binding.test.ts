import { expect, test } from "vitest";
import { bindExtraction, extractionHash } from "./binding.mts";
import { cite } from "./extract.mts";
import { syntheticAgenda } from "./synthetic.fixture.mts";

test("binds immutable page and raw range to a verified readback", () => {
  const { inventory, input, v } = syntheticAgenda();
  const bound = bindExtraction(inventory, input);
  const ref = cite(bound.text, 0, 6);
  expect(bound.resolve(ref)).toMatchObject({
    documentVersionId: v.id,
    sha256: v.sha256,
    extractionHash: input.expectedExtractionHash,
    pageNumber: 1,
    excerpt: "NOTICE",
    rawStart: 0,
    rawEnd: 6,
  });
  for (const patch of [
    { rawEnd: 7 },
    { pageNumber: 2 },
    { excerpt: "other" },
    { sectionLabel: "elsewhere" },
    { documentVersionId: "wrong" },
    { charStart: -1 },
    { charEnd: 999999 },
  ]) {
    expect(() => bound.resolve({ ...ref, ...patch })).toThrow();
  }
});

test("wrong meeting, absent rows and stale artifacts cannot bind", () => {
  const { inventory, input } = syntheticAgenda();
  expect(() => bindExtraction({ ...inventory, rows: [] }, input)).toThrow(/Incomplete/);
  expect(() => bindExtraction(inventory, { ...input, meeting: "other" })).toThrow(/Missing/);
  for (const patch of [
    { parserVersion: "obsolete" },
    { sourceUrl: "other" },
    { documentVersionId: "wrong" },
    { sha256: "0".repeat(64) },
    { status: "needs_review" },
    { ocr: true },
  ]) {
    const extraction = { ...input.extraction, ...patch };
    expect(() =>
      bindExtraction(inventory, {
        ...input,
        extraction,
        expectedExtractionHash: extractionHash(extraction),
      }),
    ).toThrow();
  }
  input.extraction.parts[0]!.pageNumber = 2;
  expect(() => bindExtraction(inventory, input)).toThrow(/Stale/);
  expect(() =>
    bindExtraction(inventory, {
      ...input,
      expectedExtractionHash: extractionHash(input.extraction),
    }),
  ).toThrow(/locator/);
});

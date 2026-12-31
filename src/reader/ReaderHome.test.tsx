import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { readerFixture } from "./reader.fixture.mts";
import { project } from "./projection.server.mts";
import { ReaderHome, highlights } from "./ReaderHome";
test("highlights need both cited events and never resurface stale records", async () => {
  const { row } = await readerFixture();
  const catalog = project([row]);
  const item = catalog.items[0]!;
  expect(highlights([item])).toEqual([item]);
  expect(highlights([{ ...item, timeline: [...item.timeline].reverse() }])).toEqual([]);
  for (const type of ["amendment", "adopted"]) {
    expect(
      highlights([{ ...item, timeline: item.timeline.filter((e) => e.type !== type) }]),
    ).toEqual([]);
  }
  expect(
    renderToStaticMarkup(<ReaderHome catalog={{ ...catalog, availability: "stale" }} />),
  ).not.toContain(item.title);
});

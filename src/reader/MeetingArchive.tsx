import React from "react";
import { meetings, type ReaderItem } from "./catalog.mts";
import { Coverage, ItemCard, type Catalog } from "./Directory";

function MeetingLabel({ record }: { record: ReaderItem }) {
  return (
    <p>
      {record.session === "cancelled"
        ? "Cancelled meeting"
        : record.session === "special"
          ? "Special meeting"
          : "Meeting"}{" "}
      · {record.parts > 1 ? record.parts + " recorded parts" : "Single record"} · Minutes{" "}
      {record.minutes}
    </p>
  );
}
export function MeetingArchive({ catalog, path }: { catalog: Catalog; path: string }) {
  const groups = catalog.availability === "ready" ? meetings(catalog.items) : [];
  const archive = path === "meetings";
  const group = groups.find((g) => path === "meeting/" + g.id);
  return (
    <section className="reader">
      <nav aria-label="Meeting navigation">
        <a href="#directory">All proposals</a>
        {!archive && <a href="#meetings">Meeting archive</a>}
      </nav>
      <p className="kicker">Comal County Commissioners Court</p>
      <h1>
        {archive ? "Meeting archive" : group ? "Meeting · " + group.date : "Meeting unavailable"}
      </h1>
      <Coverage availability={catalog.availability} />
      {archive && catalog.availability === "ready" && !groups.length && (
        <p role="status">No meetings available yet.</p>
      )}
      {archive &&
        groups.map((g) => (
          <article key={g.id} className="record">
            <h2>
              <a href={"#meeting/" + g.id}>
                <time dateTime={g.date}>{g.date}</time>
              </a>
            </h2>
            <MeetingLabel record={g.items[0]!} />
            <p>
              {g.items.length} visible {g.items.length === 1 ? "item" : "items"}
            </p>
          </article>
        ))}
      {group && (
        <>
          <MeetingLabel record={group.items[0]!} />
          <p>Only visible records are listed, in agenda order. A section can resume later.</p>
          {group.items.map((item, index) => (
            <React.Fragment key={item.id}>
              {group.items[index - 1]?.section !== item.section && <h2>{item.section}</h2>}
              <ItemCard item={item} />
            </React.Fragment>
          ))}
        </>
      )}
    </section>
  );
}

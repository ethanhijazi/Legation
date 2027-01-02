import React from "react";
import { Coverage, ItemCard, type Catalog } from "./Directory";
import { directory, type ReaderItem } from "./catalog.mts";

// Provisional demonstration rule. A recorded amendment plus an adopted motion.
// Never rank by views or reactions, and never use a meeting date as a deadline.
export function highlights(items: readonly ReaderItem[]) {
  return directory(
    items.filter(
      (item) =>
        item.stage === "approved" &&
        item.adopted &&
        item.timeline.some(
          (event, i) =>
            event.type === "adopted" &&
            event.evidence.length &&
            item.timeline.slice(0, i).some((e) => e.type === "amendment" && e.evidence.length),
        ),
    ),
    new URLSearchParams(),
  ).items.slice(0, 3);
}

export function ReaderHome({ catalog, intro }: { catalog: Catalog; intro?: React.ReactNode }) {
  const items = catalog.availability === "ready" ? catalog.items : [];
  const selected = highlights(items);
  const recent = directory(items, new URLSearchParams()).items.slice(0, 3);
  return (
    <section className="reader">
      {intro ?? (
        <header className="heading">
          <p className="kicker">Legation · Synthetic rehearsal</p>
          <h1>Comal County meeting records</h1>
          <p>Compare the original proposal with the motion recorded in the minutes.</p>
          <nav aria-label="Explore">
            <a href="#directory">All proposals</a>
            <a href="#meetings">Meeting archive</a>
            <a href="#method">Methodology and coverage</a>
          </nav>
        </header>
      )}
      <Coverage availability={catalog.availability} />
      {catalog.availability === "ready" && (
        <>
          <h2>Highlights</h2>
          <p>
            Trial rule · Up to three items with a recorded amendment and adopted motion, ordered by
            meeting date and agenda position.
          </p>
          {!selected.length && <p>No records match this rule.</p>}
          {selected.map((item) => (
            <article className="record" key={item.id}>
              <h3>
                <a href={"#item/" + item.id}>{item.title}</a>
              </h3>
              <p>
                <strong>Why this is highlighted</strong>
                <br />
                The minutes record an amendment before adoption.
              </p>
              <p>{item.adopted}</p>
              <a href={"#item/" + item.id}>Check the timeline and evidence</a>
            </article>
          ))}
          <h2>Recent meetings and items</h2>
          {!recent.length && <p>No visible records yet.</p>}
          {recent.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
        </>
      )}
    </section>
  );
}

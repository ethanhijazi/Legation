import React from "react";
import { directory, kinds, stages, type Availability, type ReaderItem } from "./catalog.mts";

export type Catalog = { availability: Availability; items: readonly ReaderItem[] };
export const readable = (value: string) =>
  value.replace(/[_-]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2");

export function Coverage({ availability }: { availability: Availability }) {
  return (
    <p className="notice" role={availability === "ready" ? "status" : "alert"}>
      {availability === "ready"
        ? "Synthetic rehearsal · Comal County Commissioners Court only. This partial collection reflects a simulated source check."
        : availability === "stale"
          ? "Source checks are overdue. Records are hidden until they can be verified."
          : "Records are unavailable. Try again later."}
    </p>
  );
}
export function ItemCard({ item }: { item: ReaderItem }) {
  return (
    <article className="record">
      <div className="meta">
        <time dateTime={item.date}>{item.date}</time>
        <span className="status">{readable(item.stage)}</span>
      </div>
      <p className="kicker">
        {item.section} · Item {item.number}
      </p>
      <h3>
        <a href={"#item/" + item.id}>{item.title}</a>
      </h3>
      <p>{item.explanation}</p>
      <div className="recordFoot">
        <span>{readable(item.kind)}</span>
        <a href={"#meeting/" + item.meeting}>View meeting</a>
        {item.correctedOn && " · Corrected " + item.correctedOn}
      </div>
    </article>
  );
}
export function Directory({ catalog, query = "" }: { catalog: Catalog; query?: string }) {
  const params = new URLSearchParams(query);
  let result;
  try {
    result = directory(catalog.availability === "ready" ? catalog.items : [], params);
  } catch {
    return (
      <section>
        <h1>All proposals</h1>
        <p role="alert">
          Invalid filters. <a href="#directory">Clear filters</a>
        </p>
      </section>
    );
  }
  function href(n: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(n));
    return "#directory?" + next;
  }
  return (
    <section className="reader">
      <p className="kicker">Meeting records</p>
      <h1>All proposals</h1>
      <Coverage availability={catalog.availability} />
      {catalog.availability === "ready" && (
        <>
          <form
            className="record filters"
            key={query}
            role="search"
            onSubmit={(e) => {
              e.preventDefault();
              const next = new URLSearchParams();
              new FormData(e.currentTarget).forEach((v, k) => {
                if (typeof v === "string" && v.trim()) next.set(k, v.trim());
              });
              window.location.hash = "directory" + (next.size ? "?" + next : "");
            }}
          >
            <label>
              Search records
              <input type="search" name="q" maxLength={100} defaultValue={params.get("q") ?? ""} />
            </label>
            <label>
              Meeting date
              <input type="date" name="date" defaultValue={params.get("date") ?? ""} />
            </label>
            <label>
              Stage
              <select name="stage" defaultValue={params.get("stage") ?? ""}>
                <option value="">All stages</option>
                {stages.map((v) => (
                  <option key={v} value={v}>
                    {readable(v)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Item type
              <select name="kind" defaultValue={params.get("kind") ?? ""}>
                <option value="">All types</option>
                {kinds.map((v) => (
                  <option key={v} value={v}>
                    {readable(v)}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary" type="submit">
              Apply filters
            </button>
            <a href="#directory">Clear filters</a>
          </form>
          <p role="status">
            {result.items.length
              ? result.total +
                " matching " +
                (result.total === 1 ? "record" : "records") +
                " · Page " +
                result.page +
                " of " +
                result.pages
              : catalog.items.length
                ? "No records on this page. Clear filters to start again."
                : "No records available yet."}
          </p>
          {result.items.map((item) => (
            <ItemCard key={item.id} item={item} />
          ))}
          <nav aria-label="Result pages">
            <a href="#meetings">Meeting archive</a>
            <a href="#home">Home</a>
            {result.page > 1 && <a href={href(result.page - 1)}>Previous page</a>}
            {result.page < result.pages && <a href={href(result.page + 1)}>Next page</a>}
          </nav>
        </>
      )}
    </section>
  );
}

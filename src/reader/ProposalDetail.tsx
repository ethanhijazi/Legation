import React from "react";
import type { Evidence } from "./catalog.mts";
import { Coverage, readable, type Catalog } from "./Directory";

function References({ sources, subject }: { sources: Evidence[]; subject: string }) {
  if (!sources.length) return <p>Source unavailable.</p>;
  return (
    <details>
      <summary>Evidence for {subject}</summary>
      {sources.map((s, i) => (
        <blockquote className="notice" key={i}>
          <strong>
            {s.label} · {s.locator ?? "Location unavailable"}
          </strong>
          <p>{s.excerpt}</p>
          <small>
            Characters {s.start}–{s.end} in normalized text
          </small>
        </blockquote>
      ))}
    </details>
  );
}
export function ProposalDetail({
  catalog,
  path,
}: {
  catalog: Catalog & { withdrawnId?: string | null };
  path: string;
}) {
  const id = path.slice("item/".length);
  const item =
    catalog.availability === "ready" ? catalog.items.find((i) => i.id === id) : undefined;
  return (
    <section className="reader detail">
      <a href="#directory">All proposals</a>
      <Coverage availability={catalog.availability} />
      {!item ? (
        <h1>
          {catalog.availability === "ready" && catalog.withdrawnId === id
            ? "This record was withdrawn."
            : "Record unavailable"}
        </h1>
      ) : (
        <>
          <header className="heading">
            <p className="kicker">
              {item.section} · Item {item.number}
            </p>
            <h1>{item.title}</h1>
            <p>
              <span className="status">{readable(item.stage)}</span> · Meeting{" "}
              <time dateTime={item.date}>{item.date}</time>
            </p>
            {item.correctedOn && (
              <p role="status">
                Corrected on {item.correctedOn}. This version replaces the earlier record.
              </p>
            )}
          </header>
          <div className="split">
            <div className="reading">
              <h2>What happened</h2>
              {item.claims.map((c, i) => (
                <section key={i} className="record">
                  <strong>
                    {c.label === "proposal"
                      ? "Original wording"
                      : c.label === "motion"
                        ? "Adopted motion"
                        : readable(c.label)}
                  </strong>
                  <p>{c.text}</p>
                  <References sources={c.evidence} subject={readable(c.label)} />
                </section>
              ))}
              {!item.adopted && (
                <p className="notice">
                  {item.stage === "no_action"
                    ? "The minutes explicitly record no action. No motion was adopted."
                    : item.minutes === "missing"
                      ? "Minutes are missing. The agenda alone cannot establish what happened."
                      : "Adopted wording is unavailable."}
                </p>
              )}
              {item.unknowns.length > 0 && <h2>Not specified in the available records</h2>}
              <ul>
                {item.unknowns.map((key) => (
                  <li key={key}>{readable(key)}</li>
                ))}
              </ul>
              {item.unknowns.includes("spending") && (
                <p>Approval alone does not establish payment or implementation.</p>
              )}
            </div>
            <aside className="record">
              <h2>Decision timeline</h2>
              <ol>
                {item.timeline.map((event, i) => {
                  const name =
                    event.type === "scheduled"
                      ? "Scheduled on the agenda"
                      : event.type === "amendment"
                        ? "Amendment recorded"
                        : event.type === "adopted"
                          ? "Motion adopted"
                          : event.type === "final"
                            ? readable(item.stage)
                            : readable(event.type);
                  return (
                    <li key={i}>
                      {name}
                      <References subject={name} sources={event.evidence} />
                    </li>
                  );
                })}
              </ol>
              {item.stage === "unknown" && <p>No confirmed outcome is available.</p>}
              <p>Invented evidence only. No official source links.</p>
              <a href={"#meeting/" + item.meeting}>View meeting</a>
            </aside>
          </div>
        </>
      )}
    </section>
  );
}

import React from "react";
import type { ReviewView } from "./review-view.server.mts";
import type { ReviewCommand } from "./review.server.mts";

const label = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ");
type Choice = ReviewCommand extends infer C
  ? C extends ReviewCommand
    ? Pick<C, "action" | "reason">
    : never
  : never;
type Handle = (lock: string, choice: Choice) => void;

export function CorrectionHistory({ history }: { history: ReviewView["history"] }) {
  return (
    <section className="record">
      <h3>Correction history</h3>
      {history.length ? (
        <ol>
          {history.map((h) => (
            <li key={h.sequence}>
              <time dateTime={h.date}>{h.date}</time> · v{h.revision}
              <br />
              <strong>{h.action}</strong> · {h.reason}
            </li>
          ))}
        </ol>
      ) : (
        <p>No prior decisions.</p>
      )}
    </section>
  );
}
export function EvidenceInspector({ details }: { details: NonNullable<ReviewView["details"]> }) {
  return (
    <section className="record">
      <p className="kicker">Recorded stage · {label(details.stage)}</p>
      <h3>Claims and evidence</h3>
      {details.claims.map((c, i) => (
        <details key={i} open={c.label === "proposal" || c.label === "motion"}>
          <summary>
            <strong>
              {c.label === "proposal"
                ? "Original proposal"
                : c.label === "motion"
                  ? "Adopted wording"
                  : label(c.label)}
            </strong>{" "}
            · {c.text}
          </summary>
          {c.sources.map((s, j) => (
            <blockquote className="notice" key={j}>
              <strong>
                {s.locator} · characters {s.start}–{s.end}
              </strong>
              <p>{s.excerpt}</p>
              <small>Document {s.version}</small>
            </blockquote>
          ))}
        </details>
      ))}
      <h3>Not specified</h3>
      <p>{details.unknowns.map(label).join(", ") || "None listed"}</p>
    </section>
  );
}
function Actions({ view, onAction }: { view: ReviewView; onAction?: Handle }) {
  const pending = view.status === "pending_review";
  const canWithdraw = ["approved-simulation", "approval-expired"].includes(view.status);
  function button(title: string, c: Choice, disabled = false) {
    return (
      <button
        type="button"
        className="primary"
        disabled={!onAction || view.stale || disabled}
        onClick={() => onAction?.(view.lock, c)}
      >
        {title}
      </button>
    );
  }
  return (
    <section className="record">
      <h3>Review actions</h3>
      {view.status === "regenerating" ? (
        <p>Waiting for a replacement draft.</p>
      ) : (
        <>
          {pending && (
            <>
              {button(
                "Simulate approval · context checked",
                { action: "approve-simulation", reason: "context-checked" },
                view.blocked || !view.details,
              )}
              {button("Reject · unsupported claim", { action: "reject", reason: "unsupported" })}
              {button("Reject · wording", { action: "reject", reason: "wording" })}
              {button("Request new summary · missing source", {
                action: "request_new_summary",
                reason: "missing-source",
              })}
            </>
          )}
          {canWithdraw ? (
            <>
              {button("Withdraw · incorrect amount", { action: "withdraw", reason: "amount" })}
              {button("Withdraw · privacy", { action: "withdraw", reason: "privacy" })}
              {button("Withdraw · misleading wording", {
                action: "withdraw",
                reason: "misleading",
              })}
              {button("Withdraw · source error", { action: "withdraw", reason: "source-error" })}
            </>
          ) : (
            button(
              "Request new summary · " + (view.status === "withdrawn" ? "correction" : "clarity"),
              {
                action: "request_new_summary",
                reason: view.status === "withdrawn" ? "correction" : "clarity",
              },
            )
          )}
        </>
      )}
    </section>
  );
}
export function ReviewQueue({
  entries,
  controls,
  onAction,
}: {
  entries: readonly ReviewView[];
  controls?: (view: ReviewView) => React.ReactNode;
  onAction?: Handle;
}) {
  return (
    <main className="wrap content reviewQueue">
      <header className="heading">
        <p className="kicker">Synthetic · private rehearsal</p>
        <h1>Review queue</h1>
        <p>Human context review required. No action here publishes a record.</p>
      </header>
      {!entries.length && <p role="status">No drafts to review.</p>}
      {entries.map((v, i) => (
        <article key={v.lock}>
          <div className="sectionTitle">
            <h2>
              Draft {i + 1} · version {v.revision}
            </h2>
            <span className="status">{label(v.status)}</span>
          </div>
          {v.change && <p>{v.change}</p>}
          {v.stale && (
            <p role="alert" className="notice">
              This version changed. Reload before reviewing.
            </p>
          )}
          {v.blocked && (
            <div role="alert" className="notice">
              <strong>Approval blocked</strong>
              <ul>
                {v.blockers.map((b) => (
                  <li key={b}>{label(b)}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="split">
            {v.details ? (
              <EvidenceInspector details={v.details} />
            ) : (
              <p className="record">Draft and evidence withheld.</p>
            )}
            <aside aria-label={"Review draft " + (i + 1)}>
              {controls ? controls(v) : <Actions view={v} onAction={onAction} />}
              <CorrectionHistory history={v.history} />
            </aside>
          </div>
        </article>
      ))}
    </main>
  );
}

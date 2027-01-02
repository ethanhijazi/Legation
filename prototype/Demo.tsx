import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { examples } from "./examples";
import { BrandMark } from "../src/components/BrandMark";
import { Landscape } from "../src/components/Landscape";
import { Directory } from "../src/reader/Directory";
import { ReaderHome } from "../src/reader/ReaderHome";
import { MeetingArchive } from "../src/reader/MeetingArchive";
import { ProposalDetail } from "../src/reader/ProposalDetail";
import { Methodology } from "../src/reader/Methodology";
import { ReviewQueue } from "../src/admin/ReviewQueue";
import type { walkthrough } from "../scripts/prototype-data.mts";

type Tour = Awaited<ReturnType<typeof walkthrough>>;
const nav = [
  ["home", "Home"],
  ["directory", "Proposals"],
  ["meetings", "Meetings"],
  ["method", "Methodology"],
  ["review", "Mock review"],
] as const;
const guide = [
  [
    "Spot the mismatch",
    "Only the cap item is hidden during review. The draft says $900. The invented minutes support a $300 cap. Approval stays blocked until the draft is corrected.",
    "Load corrected draft",
  ],
  [
    "Check the amendment",
    "Compare the $400 proposal with the $300 adopted cap. Neither figure establishes what was paid.",
    "Simulate approval",
  ],
  [
    "Check the reader view",
    "The item is visible in this simulation. Try withdrawing it to investigate an amount concern.",
    "Withdraw for review",
  ],
  [
    "Check the old link",
    "The reader now sees a withdrawal notice. The item is also absent from search and meetings.",
    "Prepare replacement",
  ],
  [
    "Review again",
    "The evidence still supports $300. The replacement has the same wording but requires a new decision.",
    "Simulate fresh approval",
  ],
  [
    "Correction complete",
    "The item is visible again with a correction date. No real approval or publication occurred.",
    "Restart mock review",
  ],
] as const;
function Demo({ tour }: { tour: Tour }) {
  const [checked, setChecked] = useState(false);
  const [hash, setHash] = useState(location.hash);
  const [step, setStep] = useState(location.hash.split("?")[0] === "#review" ? 0 : -1);
  useEffect(() => {
    const change = () => {
      if (location.hash.split("?")[0] === "#review") setStep((s) => Math.max(0, s));
      setHash(location.hash);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    const title = document.querySelector("h1");
    if (title) {
      const target = document.querySelector<HTMLElement>(".guide h2, .tour") ?? title;
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      document.title = title.innerText + " · Legation · Synthetic";
    }
    window.scrollTo(0, 0);
  }, [hash, step]);
  const [path = "home", query = ""] = (hash.slice(1) || "home").split("?");
  const active = path.startsWith("item/")
    ? "directory"
    : path.startsWith("meeting/")
      ? "meetings"
      : path;
  const index = Math.max(0, step);
  const frame = tour.steps[index]!;
  const snapshot = step < 0 ? tour.start : frame.catalog;
  const catalog = { ...snapshot, items: [...snapshot.items, ...examples] };
  const stops = [
    [
      tour.id,
      "Compare the original proposal and the adopted motion. Expand the timeline evidence to see the change.",
      "See a discussion with no action",
    ],
    [
      "trail",
      "The minutes say no action was taken. Compare this with a meeting where the minutes are unavailable.",
      "See an unknown outcome",
    ],
    [
      "garden",
      "An agenda tells us what was scheduled. Without minutes we cannot say whether it passed.",
      "See a routine report",
    ],
    [
      "report",
      "An informational report can be recorded without a vote. Next, rewind the spending cap to a blocked draft.",
      "Try mock review",
    ],
  ] as const;
  const stop = stops.findIndex(([id]) => path === "item/" + id);
  const nextStop = stops[stop + 1];
  const touring = query === "tour=1" && stop >= 0 && step < 0;
  const approval = frame.view.status === "pending_review" && !frame.view.blocked;
  const [title, note, action] = guide[index]!;
  const review = path === "review";
  const link = "#item/" + tour.id;
  const intro = (
    <section className="hero">
      <div>
        <p className="kicker">Comal County Commissioners Court</p>
        <h1>What changed at the meeting?</h1>
        <p>
          Follow an invented proposal from the agenda to the final motion. Check each claim against
          the evidence.
        </p>
        <a className="primary" href="#directory">
          Browse proposals <span aria-hidden="true">→</span>
        </a>
        {step < 0 && (
          <a className="tourLink" href={link + "?tour=1"}>
            Take a guided tour
          </a>
        )}
      </div>
      <Landscape />
    </section>
  );
  return (
    <>
      <div className="ribbon">Private prototype · Invented records · No real publication</div>
      <header className="masthead">
        <div className="wrap bar">
          <a href="#home" className="brand" aria-label="Legation home">
            <BrandMark />
            <span>
              <span className="wordmark">Legation</span>
              <span className="tagline">Independent Civic Information</span>
            </span>
          </a>
          <nav aria-label="Main">
            {nav.map(([key, label]) => (
              <a key={key} href={"#" + key} aria-current={active === key ? "page" : undefined}>
                {label}
              </a>
            ))}
          </nav>
        </div>
      </header>
      {review ? (
        <>
          <section className="wrap guide" aria-live="polite">
            <div>
              <p className="kicker">
                Mock review · {index + 1} / {guide.length}
              </p>
              <h2>{title}</h2>
              <p>{note}</p>
              {index >= 2 && (
                <a href={link}>
                  {frame.catalog.withdrawnId ? "Open withdrawn link" : "View reader record"} →
                </a>
              )}
            </div>
            <div>
              {frame.view.blocked && (
                <button className="primary" disabled>
                  Approval blocked
                </button>
              )}
              {approval && (
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => setChecked(e.target.checked)}
                  />{" "}
                  I compared the invented amounts
                </label>
              )}
              <button
                key={index}
                className="primary"
                disabled={approval && !checked}
                onClick={() => {
                  setChecked(false);
                  setStep(index === guide.length - 1 ? 0 : index + 1);
                }}
              >
                {action} →
              </button>
            </div>
          </section>
          <ReviewQueue entries={[frame.view]} controls={() => null} />
        </>
      ) : (
        <main className="wrap content">
          {touring && (
            <section className="tour" aria-label="Guided tour">
              <div>
                <p className="kicker">Guided tour · {stop + 1} of 4</p>
                <p>{stops[stop]![1]}</p>
              </div>
              <div>
                <a href={nextStop ? "#item/" + nextStop[0] + "?tour=1" : "#review"}>
                  {stops[stop]![2]} →
                </a>
                <a href="#home">Exit tour</a>
              </div>
            </section>
          )}
          {step >= 0 && (
            <p className="resume">
              Mock review · {title} <a href="#review">Return to review →</a>
            </p>
          )}
          {path === "home" ? (
            <ReaderHome catalog={catalog} intro={intro} />
          ) : path === "directory" ? (
            <Directory catalog={catalog} query={query} />
          ) : active === "meetings" ? (
            <MeetingArchive catalog={catalog} path={path} />
          ) : path.startsWith("item/") ? (
            <ProposalDetail catalog={catalog} path={path} />
          ) : path === "method" ? (
            <Methodology catalog={catalog} />
          ) : (
            <>
              <h1>Page unavailable</h1>
              <a href="#home">Return home</a>
            </>
          )}
        </main>
      )}
      <footer>
        <div className="wrap bar">
          Synthetic exercise · Changes last until reload.
          <button
            onClick={() => {
              setChecked(false);
              setStep(-1);
              location.hash = "home";
            }}
          >
            Reset prototype
          </button>
        </div>
      </footer>
    </>
  );
}
export function mount(tour: Tour) {
  createRoot(document.getElementById("app")!).render(<Demo tour={tour} />);
}

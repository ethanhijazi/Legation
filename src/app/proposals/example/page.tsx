import { sample, Status } from "@/components/Records";
import { notFound } from "next/navigation";
import Link from "next/link";
export const metadata = { title: "Item preview" };
export default function Example() {
  const item = sample();
  if (!item) notFound();
  return (
    <>
      <Link className="arrow" href="/proposals">
        ← All items
      </Link>
      <article className="detail">
        <header className="heading">
          <div className="meta">
            <span className="kicker">
              {item.itemSection} · {item.itemNumber}
            </span>
            <Status />
          </div>
          <h1>{item.originalTitle}</h1>
          <p>{item.shortExplanation}</p>
        </header>
        <div className="split">
          <section className="reading">
            <h2>Proposed change</h2>
            <p>{item.proposedChange}</p>
            <h2>Decision</h2>
            <p>No official decision is represented in this example.</p>
            <h2>What remains unknown</h2>
            <ul>
              {item.unknowns.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          </section>
          <aside>
            <h2>Source record</h2>
            <p>
              This example has no official evidence. The county archive is provided for reference
              only.
            </p>
            <Link className="arrow" href="/meetings">
              Sample meeting · {item.meetingDateIso}
            </Link>
            <a className="arrow" href={item.officialSourceUrl}>
              County archive ↗
            </a>
            <small>Revision · {item.summaryRevision}</small>
          </aside>
        </div>
      </article>
    </>
  );
}

import { Landscape } from "@/components/Landscape";
import Link from "next/link";
import { ItemCard } from "@/components/Records";

export default function Home() {
  return (
    <>
      <section className="hero">
        <div>
          <p className="kicker">Comal County Commissioners Court</p>
          <h1>What’s on the agenda?</h1>
          <p>
            Explore county proposals, follow decisions and check the public records behind them.
          </p>
          <Link className="primary" href="/proposals">
            Browse all items <span aria-hidden="true">→</span>
          </Link>
        </div>
        <Landscape />
      </section>
      <div className="split">
        <section>
          <div className="sectionTitle">
            <h2>Agenda items</h2>
            <Link href="/proposals">All items →</Link>
          </div>
          <ItemCard />
        </section>
        <aside>
          <h2>Reading the record</h2>
          <p>
            An agenda tells you what was scheduled. Approved minutes tell you what the court
            decided.
          </p>
          <Link className="arrow" href="/meetings">
            Explore meetings →
          </Link>
          <Link className="arrow" href="/methodology">
            How we review sources →
          </Link>
        </aside>
      </div>
    </>
  );
}

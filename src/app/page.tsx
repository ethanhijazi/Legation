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
        <svg className="land" viewBox="0 0 420 250" aria-hidden="true" fill="none">
          <circle cx="277" cy="84" r="61" fill="#e8b77b" />
          <path d="M0 250Q78 65 190 143T420 96V250H0Z" fill="#92b6a9" />
          <path d="M0 250Q120 200 227 149T420 129V250H0Z" fill="#578b7c" />
          <path d="M0 250Q100 121 240 186T420 155V250H0Z" fill="#184c45" />
          {Array.from({ length: 8 }, (_, i) => (
            <path
              key={i}
              d={`M0 ${254 + i * 9}Q100 ${125 + i * 9} 240 ${190 + i * 9}T420 ${159 + i * 9}`}
              stroke="#81aa98"
              strokeWidth="1.3"
            />
          ))}
        </svg>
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

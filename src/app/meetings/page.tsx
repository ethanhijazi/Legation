import { Heading, Notice, sample } from "@/components/Records";
import Link from "next/link";
export const metadata = { title: "Meetings" };
export default function Meetings() {
  const item = sample();
  return (
    <>
      <Heading title="Meetings">
        Find items by meeting. An agenda listing alone leaves the outcome open.
      </Heading>
      {item ? (
        <section className="reading record">
          <span className="kicker">Synthetic meeting</span>
          <h2>
            <time dateTime={item.meetingDateIso}>{item.meetingDateIso}</time>
          </h2>
          <p>Agenda example · No official minutes attached</p>
          <Link className="arrow" href="/proposals/example">
            {item.itemNumber} · View sample item →
          </Link>
        </section>
      ) : (
        <Notice state="empty" />
      )}
    </>
  );
}

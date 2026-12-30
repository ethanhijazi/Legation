import { Heading } from "@/components/Records";
export const metadata = { title: "Methodology" };
export default function Methodology() {
  return (
    <>
      <Heading title="Coverage & sources">
        Legation is independent of county government. This preview covers the Comal County
        Commissioners Court only.
      </Heading>
      <section className="reading">
        <h2>Coverage window</h2>
        <p>
          No public date range has been verified yet. This preview cannot establish whether a
          meeting or action took place.
        </p>
        <h2>How to check an item</h2>
        <p>
          Compare the original agenda with the approved minutes. Look for amendments before relying
          on a proposed amount, date or motion. Hearing and discussion items may have no vote.
        </p>
        <a className="arrow" href="https://www.comalcounty.gov/175/Agendas-Official-Minutes">
          County agendas and official minutes ↗
        </a>
        <h2>Item types and decisions</h2>
        <dl className="my-4 grid gap-3">
          <div>
            <dt className="font-bold">Proposal</dt>
            <dd>A request for action. Consent items may be considered together.</dd>
          </div>
          <div>
            <dt className="font-bold">Discussion</dt>
            <dd>An exchange of information. A vote needs its own evidence.</dd>
          </div>
          <div>
            <dt className="font-bold">Hearing</dt>
            <dd>
              An opportunity to receive public input. A later decision may differ from the proposal.
            </dd>
          </div>
          <div>
            <dt className="font-bold">Documented outcome</dt>
            <dd>A recorded action supported by an official decision record.</dd>
          </div>
        </dl>
        <h2>Human review</h2>
        <p>
          Drafts require human review before publication. AI assistance cannot guarantee accuracy or
          neutrality. Synthetic examples are for layout review only.
        </p>
      </section>
    </>
  );
}

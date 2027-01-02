import React from "react";
import { Coverage, type Catalog } from "./Directory";
export function Methodology({ catalog }: { catalog: Catalog }) {
  return (
    <section className="reader reading">
      <nav aria-label="Explore">
        <a href="#home">Home</a>
        <a href="#directory">All proposals</a>
      </nav>
      <p className="kicker">Independent project · Synthetic rehearsal</p>
      <h1>Methodology and coverage</h1>
      <Coverage availability={catalog.availability} />
      <p>
        Legation is independent of county government. This rehearsal uses invented records. It does
        not report actual county actions or provide complete meeting coverage.
      </p>
      <h2>How to check an item</h2>
      <p>
        The agenda shows the proposal. Minutes can record a different motion. Open an evidence
        disclosure to compare the cited words, document part and text range with the claim. The
        example timeline follows document order. A meeting date alone cannot establish when a
        decision took effect.
      </p>
      <p>
        Missing amounts, dates and votes stay unknown. A spending cap does not tell us how much
        anyone paid.
      </p>
      <h2>Drafts and review</h2>
      <p>
        The spending cap example uses a scripted draft. The shuttle, library and garden entries are
        invented display examples outside that review process. Automated checks compare citations
        and selected facts. People still need to check context and wording. All review decisions
        here are simulated.
      </p>
      <h2>Why some items appear on Home</h2>
      <p>
        The trial rule shows up to three items where the minutes record an amendment before
        adoption. Newer meetings come first, then agenda order. Reader activity has no effect.
      </p>
      <h2>Corrections</h2>
      <p>
        When a record is withdrawn, its details disappear. A corrected version needs a new review.
        This offline example cannot receive reports. No information is collected through a
        correction form.
      </p>
    </section>
  );
}

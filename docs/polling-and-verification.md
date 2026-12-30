# Opinion polls and eligibility · decision memo v1

2026-12-30 UTC · #29 · For Ethan’s review · Comal County Commissioners Court only

**Keep public polling disabled.** This is a design proposal. No access, provider, purchase,
identity processing, production collection or public launch has been approved. Preserve
`LEGATION_PUBLIC_POLLING_ENABLED=false`. Private sandbox tests may use synthetic identities
only. Reading the official record remains free of sign-in and verification requirements.

## What the sources establish

All links checked 2026-12-30 UTC. Reconfirm prices, permissions and terms before any commitment.

- [Comal County Elections & Voter Registration](https://www.comalcounty.gov/193/Elections-Voter-Registration)
  identifies the local authority. Ask for written guidance on permitted matching, confidential
  registrants, effective dates, county changes and status codes. A public registration
  interface supplies no demonstrated authorization for unattended checks. Never scrape it.
- [Texas Secretary of State, form 24-1](https://www.sos.texas.gov/elections/forms/pol-sub/24-1f.pdf)
  describes a notarized request and extract. Page 4 includes county code, registration
  effective date and status alongside sensitive personal fields. The first fee tier is
  $93.75 plus $0.0005 per voter for 1–124,999 records. Other tiers apply above that range.
  This is no estimate of county volume. The affidavit and Election Code §18.067 restrict
  commercial advertising or promotion. Obtain written scope and legal review covering
  this proposed purpose, delegated processing, retention, redisclosure and future business
  models. Public availability does not settle those issues. Do not request the file.
- [Texas subscription form 24-4](https://www.sos.texas.gov/elections/forms/pol-sub/24-4f.pdf)
  lists $12,000 per election cycle and monthly extracts. A snapshot can miss a move,
  registration change or cancellation. Neither form establishes a real-time attestation
  service. Do not ingest voter history or use it to infer eligibility.
- [Stripe Identity](https://stripe.com/identity) describes document and selfie matching at
  $1.50 per completed verification. This illustrates one identity step only. Confirm use-case
  acceptance, repeat costs, fraud controls, accessibility, biometric consent and alternatives
  before selection. [Session redaction](https://docs.stripe.com/api/identity/verification_sessions/redact)
  can take four days. The [provider FAQ](https://support.stripe.com/questions/stripe-identity-faq)
  describes biometric retention up to a year. Obtain binding deletion details for every copy.
  No verified voter-status, jurisdiction or stable cross-account deduplication capability
  has been established for this use.

## Eligibility contract v1 · proposed, server only

Require an authenticated account and explicit informed consent. Bind each request to a
single-use challenge, the account, this service and a specific poll. An authorized verifier
must establish that the requester owns the identity and uniquely matches a current, effective
Texas registration assigned to Comal County. Verify issuer, integrity, audience, challenge,
expiry and revocation server-side. Neither client flags, email, name, ID alone, address,
ZIP, GPS nor IP can substitute for any of these checks.

| Attestation field | Requirement |
| --- | --- |
| version, issuer, policy revision | Approved configuration only |
| subject token | Opaque, service-scoped, stable across account changes, never a voter ID |
| identity, registration, county | All independently confirmed for the same person, county must be Comal, TX |
| checked at, source as of, expires at | Trusted timestamps within an approved freshness window |
| result | Eligible, ineligible or unresolved. Only eligible can proceed. |
| reference | Opaque revocation and deletion handle, restricted access |

Until a permitted matching source, maximum age and status mapping are approved, all checks
fail closed. Recheck at submission and change, on expiry, account recovery, move, issuer
revocation or source change and before counting at close. Suspend results if close-time
eligibility cannot be established. Handle ambiguous matches, protected records and outages
privately with an accessible appeal route. Avoid disclosing whether any named person is registered.

Keep attestations separate from responses. Use a poll-scoped opaque participant key and
transactional uniqueness on poll and participant, including concurrent retries and replacement
accounts. Resolve duplicate accounts through verified recovery without adding a second vote.
Never store scans, selfies, biometrics, addresses, raw voter IDs, voter files or evidence
payloads in Legation, analytics or logs. Exclude verification data from AI. Disclose provider
processing before collection. Allow revocation and deletion requests, revoke access immediately,
remove pending choices and request provider deletion. Verify completion and track failures.
Purge linkage and individual choices after the approved dispute window, retain only safe
aggregates and minimal audit events. Require documented deadlines for backups, holds,
provider copies, disputes and account deletion before any real collection.

## Poll rules and release tests

1. Show the official evidence first. Post the exact question, version and immutable close
   instant with Central time and UTC. A material proposal revision cancels the old poll.
   Never carry responses to a different question.
2. Accept Yes, No or Skip. Skip clears a prior response and counts as neither choice.
   Allow changes and withdrawal until server time reaches close. Permit withdrawal even if
   verification expires. Reject late writes atomically. Count only the last valid choice.
3. Hide counts, participation indicators and percentages from UI, APIs, caches, exports and
   analytics before close. After close, release only one combined result if at least **10**
   distinct eligible Yes/No respondents remain (D-06 proposal, Ethan to confirm). Otherwise
   suppress all figures. Suppress even above threshold if small cells or comparison attacks
   could disclose choices. No demographic slices, running totals or participant lists.
4. Display “Voluntary responses from participating readers. This is not a representative
   survey, an official election or a government decision.” Give the denominator, wording,
   close instant and eligibility limitations beside released aggregates.
5. Before any release require written authorization, privacy and security review, approved
   budget, owner sign-off on D-06 and retention, tested shutoff and separate launch approval.
   Test wrong county, stale or ambiguous records, duplicate accounts, recovery, replay,
   withdrawal, exact close boundaries, 9 vs 10 responses, rare choices, deletion and direct
   API leakage with synthetic inputs. These checks have not been run.

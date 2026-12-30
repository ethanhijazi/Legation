# Local layout review · #21

Use Node 24 and the pinned pnpm. Run `pnpm install --frozen-lockfile`, then:

```sh
LEGATION_APP_ENV=development NEXT_PUBLIC_APP_ENV=development LEGATION_FIXTURE_MODE=true pnpm dev
```

Visit http://localhost:3000 at 320, 390 and 1280 pixels. Use Tab from the top to reach the
skip link and check visible focus. Check the non-production banner and the current navigation
label. Home links to the item list and the reading guide. Review these layouts:

- /proposals — single synthetic proposal. Append ?state=loading, ?state=empty, ?state=error
  or ?state=stale. Stale retains the example with a warning. Other states replace the list.
- /proposals/example — agenda wording, unresolved decision and source limitations.
- /meetings — synthetic meeting and item navigation.
- /methodology — coverage limits and official archive link.
- /saved — optional reader account and bookmark availability. No sign-in gate for reading.
- /admin — reviewer boundary from #17. Expected anonymous redirect to /admin/login.

Restart without fixture mode. The directory and meetings should be empty. The example must
return 404. These shells do not fetch records, calculate highlights, accept votes, create
accounts, or claim verified coverage. Poll controls remain absent. Review queue and mutations
are deferred to #18. Before connecting records, review handling for every actual item kind
and decision state against the published-data contract.

# Public matchmaking — free-tier pilot

This change is isolated on `feat/public-matchmaking`, based on the separate
publisher-preview branch. Main, the deployed Pages site and live Supabase
are unchanged. No paid service is required for development.

## Player flow

- Find a Match pairs two signed-in humans FIFO with a neutral Trader alias.
  No public room list, free-text chat or new account form.
- The standard two-player room is created only when two fresh tickets match.
  Both players press Ready; the host uses the existing Start match action.
- An empty queue shows waiting; after 30 seconds the status offers continuing
  or cancelling to use local AI. Polling is every 6 seconds, at most 15 polls.
  The server expires tickets after 90 seconds or 25 seconds without contact.
- Cancellation is idempotent, including a cancel arriving before a delayed
  search. If a room was already committed, the same authenticated player is
  directed to that room, where they can leave using the existing control.
- A failed response keeps the same ticket in this tab's sessionStorage.
  Resume or Cancel is explicit; one browser identity cannot match itself.
- A departed opponent in a public lobby is not replaced without both players'
  knowledge. The remaining player may leave and search again.
- Public rooms use a fixed two-human standard configuration. Private rooms,
  seat recovery, original gameplay, invite links and victory flow are unchanged.

## Security and capacity

The new table has RLS enabled and no browser grants or public subscription.
Only the existing JWT-authorized Edge Function may invoke the service-role
RPC. The database uses a short transaction-scoped advisory lock for queue
pairing. Both room memberships and both ticket results commit together.
No game turn or private room processing is serialized by this lock.

A maximum of 40 fresh waiting tickets and eight recently active public
rooms is admitted; there are per-user request and ticket limits and bounded
cleanup. This is deliberately conservative, not a guarantee of the shared
project's entire free-plan allowance. The queue does not create empty rooms.
Generated neutral aliases avoid free-text name abuse by strangers.

The Edge switch `ROYAL_PUBLIC_MATCHMAKING_ENABLED` defaults off. Set it to
`true` only after reviewing current free-tier usage, migration/Edge
deployment and live acceptance. Disable it immediately if usage becomes
unacceptable. Existing rooms, private invitations and cancellation continue
to work with the switch off. Do not purchase or upgrade a service without
the owner's permission.

## Verification and activation

- `node --test tests/public-matchmaking.test.mjs tests/publisher-preview.test.mjs`
- Apply migrations to a disposable PostgreSQL database; run
  `tests/public-matchmaking-db.test.sql` and the four-session concurrency
  test in the dedicated public-matchmaking GitHub Actions workflow.
- `multiplayer/015_public_matchmaking.sql` is a byte-identical review copy
  of the CLI-generated Supabase migration.
- After separate deployment authorization, review migration status and
  apply only the new pending migration. Deploy the matching Edge Function
  with JWT verification enabled. Keep admissions disabled during checks.
- Verify that the existing (private) clients can still create and join
  rooms. Check that public matchmaking says disabled.
- Enable the pilot only when the owner approves, with the existing
  Supabase project and a verified free allowance.
- Test in two separate browser profiles: queue, simultaneous pairing,
  same-browser duplicate prevention, Cancel, refresh, two Ready presses,
  start, disconnect/recovery, completed match and requeue. Test with no
  opponents and the AI fallback. Test the exact eventual publisher origin
  and Turnstile configuration before making the game public.
- Rebuild the separate media-free publisher preview via
  `node scripts/prepare-publisher-preview.mjs`. Never deploy this branch
  by merging main without the owner's approval.

No database commands, remote function deployment, account changes, paid
services, or new production secrets are performed by these tests.

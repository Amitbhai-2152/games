# Multiplayer release preparation

## Security and configuration

- Supabase Auth must allow anonymous sign-ins and enable CAPTCHA protection with Cloudflare Turnstile. Put the Turnstile **site key** in `window.ROYAL_TURNSTILE_SITE_KEY` at the end of `multiplayer/index.html` (the site key is public). Put the Turnstile **secret key** only in Supabase Auth's CAPTCHA settings. Restrict the Turnstile widget to the production hostname and the staging hostname used for acceptance.
- Existing sessions are reused before a challenge is requested. A new anonymous session requests a Turnstile token and passes it as `captchaToken` to Supabase Auth. Clearing browser storage creates a new session and requires another challenge.
- Set Edge Function secret `ROYAL_ALLOWED_ORIGINS` to a comma-separated exact list of browser origins, including scheme and port when applicable. Do not use `*`. The function keeps the service-role credential server-side; only the Supabase publishable key is included in browser code.
- Do not trust `x-forwarded-for` supplied to the Edge Function as a rate-limit identity until the exact hosted gateway behavior has been tested using a disposable function with forged and repeated forwarding headers. Current Edge request throttling is per authenticated user. Supabase documents the forwarding header for database request context but this workspace has no live gateway proof of the Edge Function's effective trust boundary.
- The existing database limits cover create-room (5/min), join-room (10/min), start-match (5/min), configuration (10/min), actions/AI requests (60/min), readiness (30/min), and heartbeat (60/min), per user. Migration 011 adds history reads (120/min), also per user.
- Migration 012 adds authenticated, room-member-only manual dialogue events. The Edge Function derives the sender from the verified session; the RPC checks active match membership, rate-limits to 12 sends per user per minute, and retains at most 128 events per room. Dialogue rows do not modify match state or revision.

- Migration 013 extends that same authenticated channel with IDs 6–11 for the six manual memes. IDs 0–5 remain the original dialogue buttons. The existing per-user rate limit, membership checks, RLS, grants, retention and duplicate handling are unchanged; no gameplay action triggers meme audio.

## Resource cleanup

Migration 011 adds `royal_cleanup_release_operational_rows()`, executable only by `service_role`. Each call removes expired rate-limit rows older than one day and at most 100 abandoned `LOBBY` rooms created more than 24 hours ago with no member seen in the last five minutes. The status guard excludes active and finished matches; archived financial history is not targeted. No scheduler is assumed or installed. If the project already has a supported scheduler, first verify its availability and schedule the RPC no more frequently than hourly. Otherwise invoke it during an authorized maintenance window. Never broaden its `LOBBY` predicate to match or finished states.

## Static publish directory

Run `node scripts/prepare-release-site.mjs` from the repository root. It creates `release-site/` from an explicit allowlist containing the original entry/game files, multiplayer browser modules and cinematic assets. `game-ending.mp4` is optional at build time, but the cinematic will skip playback until the root video is present. It excludes SQL, Edge Function source, development documents and credentials. The script only replaces a directory carrying its own generated allowlist manifest. Publish only `release-site/` as the hosting root. Confirm the public Supabase URL and publishable key are the intended project before release.

## Deployment sequence

1. Verify the target Supabase project, backup/restore plan, and current applied migration version. Do not replay migrations already applied.
2. Configure anonymous sign-ins, Turnstile CAPTCHA (secret in Auth settings), the production widget hostname, `ROYAL_ALLOWED_ORIGINS`, and the Edge Function's required Supabase environment secrets.
3. Apply only missing database migrations in order: `001`, `002`, `003`, `004`, `006`, `007`, `008`, `009`, `010`, `011`, `012`, then `013`. Migration 005 is intentionally absent. Inspect each migration result and stop on any error.
4. Deploy `supabase/functions/royal-action` after its database RPCs exist.
5. Prepare and publish the contents of `release-site/` to the static host, then set the exact hosted origin in `ROYAL_ALLOWED_ORIGINS` and the Turnstile widget hostname.
6. Run the live acceptance checklist below. Keep migrations, function source, logs containing private data, and service-role secrets out of the static publish root.

## Live acceptance checklist

- Create a fresh anonymous session; complete Turnstile; create a room; reload and confirm the same session reconnects without creating another user.
- Join with a second isolated browser session, verify cross-room access is rejected, confirm lobby updates, and start as the authorized host.
- Play one human action, one AI action, an AI dice roll, and a human dice roll. Confirm authoritative revision convergence, correct token identity, and no repeated AI requests after the client receives an accepted revision.
- In an active match, click each of the six manual dialogue buttons from two connected human browsers. Confirm the sender and other room member each see one matching original dialogue, an outsider and a different room receive nothing, replayed event IDs do not repeat, and rapid sends are rate-limited. Confirm reconnect and game-ending cinematic do not replay stale dialogue.
- Expand **मीम ऑडियो** and send each of the six clips manually in separate browser sessions. Confirm all room members receive the same clip once (subject to their local mute and browser audio permissions); no dice, rent, auction, AI or reconnect event plays a meme automatically. Check outsider isolation, rapid sends, mobile touch controls, local/master mute and cinematic interruption. Test single-player separately.
- Disconnect network or block Realtime briefly; confirm bounded recovery retries, then restore the connection and verify state catches up without duplicate actions.
- Page older history through more than 500 records if the match has them; confirm requests remain page-bounded and ledger/dice controls stay synchronized.
- Verify an unlisted browser origin is rejected, history requests are member-scoped and limited, and no service-role key or CAPTCHA secret appears in downloaded assets or browser storage.
- If cleanup is invoked, verify it reports only expired rate-limit rows and stale `LOBBY` rows; verify an `IN_MATCH` room and its history remain present.

## Rollback

- Static host: restore the previous static release directory and invalidate the host cache.
- Edge Function: redeploy the previous known-good function revision while keeping existing database RPCs installed.
- Migration 013 is additive and backward compatible with IDs 0–5. Roll back the frontend and Edge Function together if necessary; leave the widened database constraint and RPC installed.
- Migration 012 is additive. If its dialogue delivery causes a release issue, redeploy the prior Edge Function and leave the migration/table installed; do not revoke member read access or drop dialogue rows while investigating.
- Database: migration 011 is additive and does not change game tables. If its history throttle causes a release issue, restore the prior history RPC body from migration 009; keep the cleanup RPC unused until diagnosed. Do not drop or truncate operational or game data as a rollback shortcut.
- CAPTCHA: restore the previous Auth CAPTCHA setting only if the new setting blocks valid sessions; existing browser sessions should continue to be reused. Keep anonymous abuse controls in place and require CAPTCHA again before reopening unrestricted anonymous creation.
- After rollback, re-run the create/join/reconnect/history acceptance checks against the rolled-back release.


### Live ascending auction upgrade
- Deploy the updated `royal-action` Edge Function before publishing the updated frontend. No SQL migration is required. Only matches started by the updated lobby opt in; existing matches and older host clients keep their sealed auction format. Ask every participant to refresh the game before joining a new live-auction match.
- Minimum bid remains half list price with a ₹200 floor; additional bids must increase by at least ₹100. The highest bidder cannot withdraw their binding bid; others may permanently withdraw. One qualifying leader wins when all rivals withdraw, or when the 45-second server deadline expires (last valid bids maintain ten seconds up to a 90-second total limit). If no bids qualify, the property remains unowned.
- Active browser clients request expiry; the server verifies the time and workflow ID and atomically settles. If all players leave, the match resolves the expired auction upon reconnect, rather than requiring a paid scheduler. The member-authenticated clock endpoint is rate-limited.
- Verify on two separate devices: simultaneous bids (no automatic price increase), repeated rebids, permanent withdrawal, all-pass, last-second extension, closed leader disconnection, refresh, AI bidders, one result/charge, trade after award and subsequent dice turns. Check 320–1440px and landscape. Do not deploy while an active playtest is running.

### Secure seat recovery (backend deployed; frontend acceptance pending)

Before release, require green **Seat recovery integration** CI (including the disposable PostgreSQL migration/transaction/RLS checks) and ordinary regression CI. Test with at least three different browser sessions and a mobile device, including Vivo Browser.

- In an active match use the additional controls (mobile **More**) and open **मैच रिकवरी**, generate and privately save the recovery code before losing the browser session. It is not the room invitation code. Regenerating invalidates the previous code. If registration is interrupted, retry the same pending code (including after reloading the same tab).
- In a new browser use the multiplayer lobby's recovery section (or **रिकवरी कोड से लौटें** beside Reconnect if the board cannot restore its session), submit the saved code, and privately save the replacement code. Verify the same name, seat, balance, property ownership, cards and pending decision return; verify the former authenticated session can no longer access that room or submit actions.
- Test invalid/reused codes, competing recovery requests, same-room existing members, and a network interruption during recovery. Do not paste recovery codes into support logs, URLs or shared messages.
- The host may temporarily hand an absent player's normal turn to server AI after two minutes without heartbeat. AI takeover is not available during auctions, trade responses, debt settlement or RBI workflows; a player can reclaim AI control with the original identity or valid recovery code. AI's already committed decisions are not undone.
- A lost anonymous identity without a previously saved recovery code cannot be recovered safely. Existing sessions remain usable; no public invitation or host override can bypass seat ownership.
- The additive `20261227013852_royal_secure_seat_recovery.sql` migration is applied and `royal-action` version 8 is active. Publish the matching frontend only after review and live acceptance. No extra paid service is required. Use a staged/quiet release window and reload older client tabs; the updated engine/Edge requires the new RPCs. Never roll back by deleting live match or membership data.

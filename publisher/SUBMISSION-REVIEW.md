# Bharatiya Vyapari — CrazyGames review handoff (G5)

Status: technical review package only. No public submission, revenue activation,
paid services or backend changes are authorized by this document.

## Store listing draft

**Title:** Bharatiya Vyapari

**Short description:** Build an Indian business empire! Buy cities, collect rent,
trade properties and outbid rivals in a strategic dice-driven board game.

**Description:** Turn every roll into a business decision. Travel around an
India-inspired board, invest in properties, collect rent and build your portfolio.
Negotiate trades, bid in live auctions in online matches, manage debts, and use
strategic power cards. Play locally against computer opponents or other players,
invite friends into private online rooms, or find opponents through public
matchmaking. English is the default; Hindi is available. A beginner guide explains
the rules and the decisions you will encounter.

**Instructions:** Choose a mode and configure players or enter an online room.
Roll the dice on your turn. When you land on an available property, purchase it
or choose the auction path. Manage money carefully; pay rent, mortgage or sell
eligible assets when needed, and end your turn when prompted. The last remaining
solvent player wins; a match can also end in a draw. In online games, keep your
recovery code private. Mouse/touch controls are available; keyboard shortcuts
are optional.

**Developer credit:** Amit Raj. Proposed category: board / strategy.
**Players:** 2–8 seats, depending on mode; some may be AI. Public matchmaking
has separate server-enforced readiness and eligibility rules. Do not promise
instant matching or eight simultaneous strangers.

## Privacy review draft — not a final legal policy

- Offline play does not require an account. Local settings, game saves (IndexedDB)
  and language preferences can persist on the device. Browser storage removal can
  remove local progress or anonymous-session access.
- Online play uses anonymous Supabase Auth, a user identifier/session, nickname,
  room/seat membership, match state, actions and history, operational records,
  and recovery authorization. Other room participants see allowed public match
  state and nicknames, not opponents' private card information. Do not treat
  anonymous identifiers as meaning no personal data can be processed.
- Cloudflare Turnstile helps protect authentication from abuse; external font,
  icon and JavaScript CDNs can receive browser connection metadata. The game
  currently makes requests to the isolated public Supabase project and listed
  external providers. Platform data handling is separate.
- Intended purposes: run and reconnect matches, preserve decisions, prevent
  abuse, and support troubleshooting. No ad SDK or real-money purchasing
  added by this edition. Platform services and provider logs must be assessed
  separately.
- **Owner decisions required:** publishable support/privacy contact; controller
  identity; match, session, operational log and account retention periods;
  access/deletion request workflow; region, processors and applicable legal
  requirements; platform audience and age handling; review with platform QA.
  Do not publish this draft as an approved policy or invent retention promises.
- Free-form chat is not included. Custom nicknames are user input: agree on
  appropriate moderation with QA before open public traffic.

## Third-party rights

The generated game includes the actual Tailwind CSS v4.1.10 MIT notice from
https://github.com/tailwindlabs/tailwindcss/blob/v4.1.10/LICENSE.
The game links free Font Awesome 6.5.1 and Google Fonts instead of bundling their
files. Check exact licenses/required attribution before redistributing them.
Review Supabase JS, Turnstile terms and any platform SDK before Full Launch.
Original repository art, game title, sounds, text and references require
owner confirmation of commercial rights. No prior meme clips or ending video
are copied into the commercial package. Creator credit is not rights clearance.

## Package and promotional assets

From a clean G5 checkout run:
```powershell
$zip = "$HOME\Bharatiya-Vyapari-review-$(Get-Date -Format yyyyMMdd-HHmmss).zip"
python scripts/package-publisher-release.py "$zip"
```
The script makes a fresh approved build, validates source allowlist and hashes,
compresses the root files, opens the ZIP to verify every file and CRC, and
writes a separate audit JSON. It refuses overwrites or output inside the repo.
The JSON is for review, not game upload. Do not substitute the original repo
archive. The build is technically verified but approval remains pending.

The G5 CI artifact contains the ZIP, sidecar and separate promotional draft
covers (1920×1080, 800×1200, 800×800) plus screenshots from the actual generated
board. Keep store art outside the game ZIP. Review all three covers visually
and capture an accurate gameplay trailer separately; do not use old video
or meme audio. Cover artwork is an original stylized concept, not a screenshot.

## Pre-publication gate

- [ ] Creator confirms commercial rights and approved title.
- [ ] Confirm any platform account/contract eligibility and required approvals.
- [ ] Final privacy notice, contact, moderation and retention decisions.
- [ ] Approve cover drafts, screenshots and actual gameplay trailer.
- [ ] Confirm actual Developer Portal preview origin; update only the public
  project's allowlist and Turnstile hostname with approval. Never permit a
  wildcard or disable CAPTCHA to bypass a failure.
- [ ] Test the actual embedded preview on Chrome, Edge, Safari and mobile:
  local/AI play, invitations, public queue, recovery, auction and ending.
- [ ] Measure production-like free-tier usage and set a conservative stop
  threshold; no paid upgrade. Verify no regressions in real public matches.
- [ ] Confirm QA's Basic/Full Launch pathway and SDK requirements; Full Launch
  ad and invitation integration is separate work. No guaranteed acceptance.
- [ ] Owner explicitly approves submission. No merge to main.

Platform sources:
https://docs.crazygames.com/requirements/intro/
https://docs.crazygames.com/requirements/technical/
https://docs.crazygames.com/requirements/gameplay/
https://docs.crazygames.com/requirements/multiplayer/
https://docs.crazygames.com/requirements/game-covers/
https://docs.crazygames.com/faq/

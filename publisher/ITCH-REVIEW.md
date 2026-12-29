# G7 — itch.io review edition

This is a separate draft upload, not a public launch. No fees, ads or new backend
services are introduced. Keep the original game, CrazyGames build and production
Supabase project unchanged.

## Package
From this branch, with Node 22+ and Python 3.10+, run in PowerShell:

    python scripts/package-publisher-release.py "$HOME\Bharatiya-Vyapari-itch-review-$(Get-Date -Format yyyyMMdd-HHmmss).zip" --target itch

Upload only the inner game ZIP, not the outer CI artifact or audit JSON. Its
root index.html is the game entry. Create a draft HTML game in
https://itch.io/dashboard and select the browser-playable upload. Use the
existing G5 listing draft, G6 artwork and silent original previews, credit
Amit Raj, and no unverified meme or ending video. Suggested initial embed size
960 x 540; test mobile and fullscreen before public release. No money required
to create the draft. Verify payment eligibility, tax and payout settings
separately before enabling donations.

## Embed and online acceptance
- Test local setup, movement, purchases, auctions, sound and ending in the
  actual iframe, at desktop and mobile sizes. Test storage and reload.
- Open the actual game iframe in the browser developer tools and note its
  exact origin (location.origin inside that frame), not simply itch.io.
  Do not change backend configuration until that origin and ownership are
  verified and approved. Use only qpqxydyveqrbdppuezrl, the commercial backend.
- Check the hosted iframe origin in the Edge Function origin allowlist and the
  actual hostname in the commercial Turnstile widget. Never use wildcard
  CORS or disable CAPTCHA as a workaround. Verify external SDK access and
  iframe storage/auth restrictions on the real platform.
- Two distinct browser sessions: host creates private room, copies raw room
  code, guest opens same game page and joins using the code. The code stays
  visible even if clipboard access is refused. Confirm distinct identities.
- Test both private and public matchmaking, 45-second readiness, disconnect,
  recovery, auction, bankruptcy and victory. Verify session continuity in
  browsers with partitioned storage; test recovery rather than creating a
  second player if a session disappears.
- Verify mobile touch, audio gesture, no horizontal clipping, rate limits,
  resource quotas, privacy/support contact and display-name moderation.
- Keep draft/private until these checks pass. Review the platform's terms and
  asset rights, age and payout eligibility before any public monetization.

Local browser regression uses a cross-origin sandboxed iframe, real offline
gameplay, and an explicitly mocked lobby client. It cannot certify actual
itch.io iframe policy, live authentication or multiplayer networking.

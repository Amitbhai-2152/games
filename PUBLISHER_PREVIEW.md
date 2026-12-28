# Free browser-game publishing rehearsal

This branch is a private rehearsal based on the stable release. It does not
deploy the game, configure ads, change the Supabase project, or modify the
existing GitHub Pages build. Do not merge it solely to publish the game.

## Local preview (Node.js 22 or later)

From a clean copy of this branch, run:

```powershell
node scripts/prepare-publisher-preview.mjs
cd publisher-preview
python -m http.server 8000
```

Open http://127.0.0.1:8000/. The script refuses to overwrite an existing output
directory; choose another directory as an argument for subsequent builds.
The preview has a real index.html at its root. Only 15 allowlisted frontend
files are copied. It retains solo/local players, AI and online multiplayer,
the existing board, rules, manual text dialogues, original synthesized
effects and an animated intro and thank-you screen. The commercial ending retains YOU ARE NOT READY FOR THIS and displays Created by Amit Raj on the final screen. It uses the existing
public Supabase client configuration and its authentication protections.
Use only newly created test rooms when checking it. No meme recordings or
MP4 are distributed, and incoming meme events are suppressed. The original
production game is unchanged. The pre-existing Google Fonts and Font Awesome
CDN references remain. If port 8000 is already in use, stop the old preview
server before starting this one. A different port may fail the existing
Edge Function origin policy.

## Before any external submission

- Confirm commercial distribution rights for every asset, including all
  uploaded meme clips and the ending video. Do not offer unverified media
  in a commercial build. Check the existing fonts, icons and other UI assets
  and include required third-party notices. No paid media is required.
- Both modes are included. Multiplayer needs testing on the portal's preview origin, embedded
  browser storage, authentication, CAPTCHA, invitations and recovery.
  Verify existing free-tier capacity and rate limits using test rooms;
  don't disable origin or authentication safeguards. Don't move to a paid
  plan, change production settings or create paid resources without approval.
- Review platform content, language, iframe dimensions and gameplay
  requirements. Hindi is preserved in the rehearsal; a proper English
  option and real-device portal QA are still outstanding.
- Test on the portal preview, including local game start, AI, save/resume,
  dice, auction, bankruptcy, game completion and mobile end screen.
- Confirm publisher eligibility, payout onboarding and any applicable
  guardian consent. No account or contract is accepted by this script.

CrazyGames Basic Launch does not require the SDK and does not earn ad
revenue. Only after approval for Full Launch should SDK and ad integration
be considered. Never interrupt a live turn or required decision with ads.

Official documentation:
https://docs.crazygames.com/requirements/intro/
https://docs.crazygames.com/requirements/technical/
https://docs.crazygames.com/requirements/multiplayer/
https://docs.crazygames.com/payouts/
https://itch.io/docs/creators/html5

This is not yet a monetization-ready build. No income is guaranteed. The
production version remains the source of truth for multiplayer.

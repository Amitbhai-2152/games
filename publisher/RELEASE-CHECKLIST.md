# Commercial edition — G3.3 release rehearsal
The existing friends-and-family production edition is not the commercial build.

- [ ] Confirm both language selections, mode entry, guide, and desktop purchase ticket in the generated preview.
- [ ] Test real games at 1024×600 and 1366×768 with laptop fit on/off; scroll the property ticket, buy or pass, open an owned property and check its controls.
- [ ] Test portrait and landscape mobile on real devices, including public matchmaking, private invitations, reconnection, live auction, bankruptcy and final credits.
- [ ] Verify the archive contains only the publisher preview allowlist. No unverified meme audio or ending video; original ending credits Amit Raj.
- [ ] Verify intended destination platform's current submission rules, SDK requirements, commercial asset permissions, and hosting/CAPTCHA origins before submission.
- [ ] Verify separate public Supabase free-tier quotas and permissions for the planned audience. No paid services or production migration.
- [ ] Obtain explicit release approval. No automatic merge to main, production deployment, or publisher submission.

## G4 — Basic Launch preparation

Official references (reviewed for this phase):
- https://docs.crazygames.com/requirements/intro/
- https://docs.crazygames.com/requirements/technical/
- https://docs.crazygames.com/requirements/gameplay/
- https://docs.crazygames.com/requirements/multiplayer/
- https://docs.crazygames.com/resources/basic-launch-metrics/
- https://docs.crazygames.com/resources/html5/sitelock/

Basic Launch is the initial QA and engagement trial, not paid monetization. SDK integration is optional for this stage; full launch needs further integration and QA. No ads, fullscreen overrides, external login or paid purchase features were added.

### Package rehearsal
1. Generate a fresh directory with `node scripts/prepare-publisher-preview.mjs <new-directory>`.
2. Run `node scripts/check-publisher-release.mjs <new-directory>` to check the exact client-only file list, size, source references, and per-file SHA-256 hashes. The 20 MB goal is stricter than the Basic Launch desktop size limit. File size is not the same as network download time.
3. ZIP the contents of that directory, not the repository or its parent. The archive root must contain index.html. Never include the original video, memes, migrations, server code, local configuration, or private credentials.
4. Verify the portal's actual iframe origin before adding only the necessary public project allowed origins and Turnstile hosts. Do not change production project rbpplsyftqzojpvloezz, use a wildcard CORS policy, or disable CAPTCHA.
5. Test in the portal preview: 800×450, 1366×768, portrait and landscape mobile, solo and AI, invitation links, public queue and recovery. Measure cold load to first playable turn on a slower device, and ensure small board text remains readable. Menu/fixture browser tests are not full live game tests. Review any external CDN failures and Safari/Chromebook performance.
6. Verify the rights and attribution requirements for fonts, Font Awesome, board art, synthesized audio, and all other content. The allowlist eliminates the unverified video and meme clips, but is not a legal rights determination.
7. Review the online data notice for accuracy and complete the privacy policy/contact/retention details before publication. Public nicknames are user-generated; confirm appropriate moderation with platform QA before accepting strangers. No free-form chat is added in G4.
8. Verify invitation/CAPTCHA and session storage within the real iframe; platform-native invitations, progress sync and gameplay/ad SDK events are Full Launch work. Do not assume a portal URL until provided.

### Free-tier capacity (planning, not a live load test)
Current Supabase documentation lists 200 peak Realtime connections, 2 million Realtime messages, 500,000 Edge invocations, 50,000 MAU, 500 MB database and 5 GB egress on free tier. Limits can change and some usage is shared across projects in an organization. See https://supabase.com/docs/guides/realtime/pricing, https://supabase.com/docs/guides/functions/pricing and https://supabase.com/pricing.
Monitor actual usage and rate-limit/queue capacity on the isolated public project. Start with a small invite-only rehearsal; never interpret 200 connections as 200 supported concurrent players. Real-time events fan out to multiple players and connections may include several sessions. Set a conservative release go/no-go checkpoint at 70% of any free quota; if reached, stop increasing audience and use existing feature gates with explicit approval rather than upgrading. Project usage, actual cost and sustained capacity have not been measured in this phase.

## G4.1 — performance and rights review

- The commercial generator defers decorative Google Fonts and Font Awesome styles until after DOM initialization. The local board starts at DOMContentLoaded, not after every remote stylesheet has loaded; fallback symbols are visible if the icon font is unavailable. Game rules and remote authentication remain unchanged.
- CI serves the actual generated solo board at a nested path. It blocks HTTPS third-party resources, simulates a 3 Mbps download and 4× CPU slowdown, and attempts setup, deterministic test-only roll, purchase, cash/ownership verification and next turn on desktop, 800×450 and phone layouts. Record timing results as simulated local measurements, not real-device/portal guarantees.
- A read-only snapshot of the isolated public project found 12,801,715 database bytes, three matches, six auth users and RLS enabled on all eleven royal tables. This is a point-in-time observation, not a load test or complete security audit. Check live egress, connection, invocation and MAU quotas in the Supabase usage dashboard before public testing.
- Keep actual portal origins and Turnstile configuration pending until QA provides a preview URL. Do not disable CAPTCHA or change the private project.

### Dependency and asset review
| Item | Evidence / decision |
| --- | --- |
| Tailwind CSS 4.1.10 embedded CSS | MIT; https://github.com/tailwindlabs/tailwindcss/blob/main/LICENSE |
| Google Fonts (Inter, Noto Sans Devanagari, Rozha One) | Google Fonts supports commercial open-source use; https://developers.google.com/fonts/faq. Review each exact family license if redistributing font files. Currently linked, not packaged. |
| Font Awesome Free 6.5.1 | Linked CDN stylesheet; check exact Free license and attribution before redistribution: https://fontawesome.com/license/free. No paid icon pack included. |
| Supabase JS | MIT upstream; https://github.com/supabase/supabase-js/blob/master/LICENSE. Existing remote v2 import is not bundled; pin and review exact release/transitive dependencies before Full Launch. |
| Turnstile | Hosted service, not a redistributed asset. Confirm service terms and privacy disclosure. |
| Board art and audio | CSS/DOM board presentation and synthesized effects are present; do not infer ownership from source. Obtain creator confirmation and review any imagery, game name or third-party references. Unverified meme audio/video remain excluded. |

No new paid services, public deployment, SDK, database migration or musical assets were added. The existing bilingual privacy notice is not a complete approved privacy policy; confirm contact and retention information before submission. 

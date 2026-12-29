# G7 — GamePix compatibility review (not an integrated submission)

The existing commercial game uses Supabase JS for authoritative multiplayer, anonymous authentication and matchmaking, and Turnstile for abuse protection. GamePix's current FAQ says third-party SDKs other than permitted Xsolla SDKs are not allowed. Ask GamePix whether these essential backend/auth libraries and their network hosts are accepted for this specific game before integration.

Official sources:
- https://partners.gamepix.com/faq
- https://partners.gamepix.com/sdk/doc/javascript
- https://company.gamepix.com/contact-us/

Do not remove online mode or replace authentication without owner approval. Do not weaken CAPTCHA or CORS. Do not use the original game's production backend.

## Integration plan following platform approval
1. Separate GamePix target, with actual SDK loaded before the game bundle and manual loading / loaded / gameplay-start signals. No change to CrazyGames or itch builds.
2. Idempotent pause and resume hooks: suspend offline gameplay clocks, input, animation and audio; restore only if the player has not muted sound. Test repeated pause events and failed or cancelled ads.
3. Ads only at safe natural breaks, after authoritative game-over and ending or in the menu. No ads during online play, live auction, debt resolution or queue countdown. Ask GamePix how externally triggered player pause events can be reconciled with the active authoritative online match clocks and other players. Do not freeze or alter server clocks from a browser. If required pause behavior cannot be met fairly, defer GamePix multiplayer; consider an explicitly approved local-only edition.
4. Review platform invitation APIs and use room codes only for verified room membership. Never send recovery codes, anonymous session credentials, sealed data or service secrets to the SDK.
5. Use the GamePix Testing Toolkit; verify actual iframe origins, auth/CAPTCHA, storage and privacy; audit rights and all gameplay paths, then submit a draft only with approval.

No SDK is bundled, no ads requested, no deployment or payment enabled. This branch records a compatibility gate, not a completed GamePix integration.

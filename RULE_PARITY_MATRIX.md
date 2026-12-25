# Rule Parity Matrix — Multiplayer release review

**Acceptance status: NOT COMPLETE.** This matrix compares original rule
behavior in `bharatiya_vyapari_FINAL (2).html` with `multiplayer/engine.mjs`.
The owner reports Phase 7A/7A.1 passed 30/30 live checks and Phase 7B passed
14/15; the local end-turn correction awaits live retest. The multiplayer
engine is not a complete replacement for the original game.

Statuses mean:

- **Implemented and tested** — the listed local test exercises the transition;
  direct source comparison is explicitly identified where available.
- **Implemented but unverified** — code exists, but no adequate focused test
  currently establishes the behavior.
- **Partially implemented** — only part of the original behavior or sequence is
  present.
- **Missing** — no usable multiplayer implementation exists.
- **Not applicable** — presentation-only behavior that does not affect game
  rules.

Test names below refer to `tests/multiplayer-engine.test.mjs` unless identified
as original-game regression tests. The entire original regression suite tests
the original HTML, not multiplayer rule parity.

## Setup, state and turn flow

| Original mechanic | Multiplayer implementation | Relevant evidence | Status |
|---|---|---|---|
| 2–8 supported players | `createMatch` supports 2–8 humans; lobby start additionally checks seats | `match initialization preserves 2–8 seats and starting-cash options`; static backend tests | Implemented and tested |
| Starting cash ₹15,000 / ₹25,000 / ₹40,000 | Validated at engine initialization and lobby configuration | Match initialization test | Implemented and tested |
| Jail-rent and progressive-elimination options | Host controls preserve both original configuration options; engine uses them in rent/RBI paths | Lobby static checks; START salary and rent tests; live config coverage unverified | Implemented but unverified |
| Player names, tokens, colors and icons | Names are sanitized; lobby roster shows seat tokens/status; visual identity mapping is adapter-owned | Lobby static checks; no complete cross-source identity test | Partially implemented |
| Board layout and property data | 40-space board copied into `BOARD_SPACES` | Direct board comparison in `direct source parity: board, mortgage and scheduled financial formulas`; original regression | Implemented and tested |
| Turn order and active-player authorization | Active player, debt payer, auction bidder, trade recipient and RBI queue checks | Unauthorized actor, concurrent stale action and deterministic simulation tests | Implemented and tested |
| Revision and action replay | Revision checks; atomic SQL ledger design; in-memory replay history bounded to 128 actions | Stale/concurrent/duplicate tests; SQL assertions are static | Implemented but unverified |
| Original turn statistics, dice frequency display and complete audit history | Only a bounded dice audit is stored in the engine; original UI statistics/history are not fully reproduced | No full parity test | Partially implemented |

## Dice, movement and board locations

| Original mechanic | Multiplayer implementation | Relevant evidence | Status |
|---|---|---|---|
| Server-generated unbiased dice | Server RNG/rejection sampling; browser cannot submit dice results | Dice commit test uses deterministic injected RNG; production runtime not run | Implemented but unverified |
| Doubles and extra turn | Doubles streak and `pendingBonusTurn` derive from dice state | `doubles grant an extra roll from state, not a client-supplied flag` | Implemented and tested |
| Three consecutive doubles send player to jail | Branch exists in `ROLL_DICE` | No dedicated three-doubles parity case | Implemented but unverified |
| Movement, wraparound and START salary | Movement and scheduled salary; direct salary schedule comparison | Jail/START crossing and schedule tests | Implemented and tested |
| Rest House jackpot and Club House fee | Jackpot and bank-fee split implemented | `special locations preserve Rest, Club and jail landing outcomes` | Implemented and tested |
| Jail / Just Visiting, jail doubles, third-turn bail | Jail state, doubles exit and fine/payment path exist | Jail doubles, third-turn bail and START crossing test | Implemented and tested |
| Luck and Fortune chart values for dice totals 2–12 | Chart data and effect handlers are present | Direct chart comparison and deterministic outcome tests | Implemented and tested |
| Luck/Fortune gift payment sequence | Queued recipients and debt continuation implemented; not all original callback paths compared | Gift continuation test; no complete cross-source sequence comparison | Partially implemented |
| Repair assessments and all special-location callbacks | Main effect types exist; full original asynchronous/modal interaction parity is unverified | Selected deterministic effect tests | Partially implemented |

## Property, rent, auctions, trade, buildings and mortgages

| Original mechanic | Multiplayer implementation | Relevant evidence | Status |
|---|---|---|---|
| Buy/pass unowned property | Validates current landing, ownership and available cash | Buy test; no exhaustive source comparison | Implemented but unverified |
| City rent tiers, monopoly rent, utilities, mortgages | Rent formulas and event/inflation/final-showdown multipliers | `direct outcome parity: engine rents match original rent logic across properties and events` | Implemented and tested |
| World-event rent/build/start effects | Event catalog and transition hooks exist | Direct event IDs and rent outcomes; build discount test | Implemented and tested |
| Human sealed-bid auction | Private bids, eligibility, bid range, deterministic tie ordering and settlement; human action path is integrated | Sealed-bid privacy and deterministic auction tests; owner reports 14/15 Phase 7B checks passed overall | Implemented but unverified |
| Auction reveal animation / delayed finalization | Outcome commits only after eligible human bids submit; the board adapter displays confirmed reveal state and animation is presentation-only | Engine tests; per-feature browser acceptance not recorded | Partially implemented |
| AI sealed-auction bidding | No authoritative AI auction strategy/execution in production pathway | Original `getAISealedAuctionBid` regression tests cover only the original HTML | Missing |
| Trade proposal, consent, transfer and mortgage fees | Recipient-only approval; revalidates ownership/cash; executes cash/property/fees | `accepted trades match original cash, mortgage-fee and ownership outcomes` directly runs original helper and multiplayer transition | Implemented and tested |
| AI trade valuation/acceptance | Not run by multiplayer engine; original AI uses separate valuation and decision logic | Original AI and trade-consent regression tests only | Missing |
| Even building, group ownership and bank house/hotel stock | Restrictions, stock and event discount are represented | Building-stock and subsidy test; no full source-derived outcome matrix | Implemented but unverified |
| Build/sell amounts and historical cost handling | Cost/refund logic is present | No exhaustive direct source comparison across upgrades/sales | Implemented but unverified |
| Mortgage, redemption and accrued transfer interest | Principal, redemption and transfer fee helpers | Direct formula comparison; trade test compares fee outcome | Implemented and tested |

## Debt, RBI, bankruptcy and victory

| Original mechanic | Multiplayer implementation | Relevant evidence | Status |
|---|---|---|---|
| Fees/rent, shortfall and debt settlement | Debt phase and payment/asset/liquidation paths exist | Selected engine tests; not every fee/callback source-compared | Partially implemented |
| Rescue loan, ₹2,000 advance / ₹2,200 balance | Eligibility, one-use flag and balance are represented | RBI rescue/net-worth tests | Implemented and tested |
| Bankruptcy after eligible liquidation | Blocks declaration while recoverable structures/mortgages remain | Bankruptcy eligibility test | Implemented and tested |
| Creditor bankruptcy transfers cash/assets and mortgage fees | Transfers remaining assets and settles fees | Direct comparison with original bankruptcy source plus transfer test | Implemented and tested |
| Bank-creditor bankruptcy releases assets | Releases ownership for bank debt | No direct source comparison | Implemented but unverified |
| Gift/jail/power-card continuations after debt settlement | Gift, jail fine and return-phase paths exist; all original nested callbacks are not proven | Gift and interruption-recovery tests | Partially implemented |
| RBI audit schedule, fee, queue, hearing surcharge, rescue/liquidation, report and inflation | Engine starts scheduled audits on the original round boundary; no independent scheduled worker is needed for that path | RBI schedule/workout tests; live round-boundary acceptance not recorded | Partially implemented |
| Full AI RBI liquidation | Not connected to authoritative engine; lobby rejects AI seats | Original `executeSmartAILiquidation` regression tests cover original code only | Missing |
| Power-card outcomes (Shield, Train, Trap, Raid) | Player-triggered effect transitions exist | `all player power-card effects apply authoritative original outcomes`; no complete source-to-source comparison | Implemented but unverified |
| AI power-card strategy | Strategy plan and decision loop not ported to authoritative engine | Original AI strategy tests only | Missing |
| AI roll, purchase, building, mortgage, debt and full turn logic | `RUN_AI_TURN` is a limited roll/purchase/advance stub and is not exposed by Edge Function; AI seats are explicitly disabled in lobby/start SQL | One reserve-safe purchase unit test is insufficient for parity | Partially implemented |
| One-survivor victory and zero-survivor draw | Engine marks finished/game-over | Victory/draw test | Implemented and tested |
| Final scoreboard, fanfare and confetti | Remain in original browser game; no authoritative multiplayer presentation integration | Original victory-presentation regression suite | Not applicable |

## Confidentiality, reliability and backend pathway

| Requirement | Multiplayer implementation | Relevant evidence | Status |
|---|---|---|---|
| Sealed bids hidden from other players before reveal | Player view redacts other bids until reveal | Private-view test and static source assertion | Implemented and tested |
| Opponents’ power cards hidden | Player-specific view redacts cards | Private-view test and static source assertion | Implemented and tested |
| Match initialization, authenticated identity and host/readiness validation | Edge verifies JWT and derives user; SQL start RPC rechecks host, roster, config and readiness under lock | Owner reports live room creation/join/start; static source checks | Implemented but unverified |
| Action membership, turn, rules and payload validation | Edge derives actor from verified auth; engine checks state; strict action-field/size validation | Local unit/static tests; no deployed runtime test | Implemented but unverified |
| Atomic revision/state/view/ledger commit and idempotent retry | Service-role-only SQL RPC locks match, checks revision and duplicate request, updates state, views, ledger and room revision in one transaction | Static SQL assertions only; no transaction fault-injection/live DB test | Implemented but unverified |
| Bounded financial/dice history in match JSON | Engine returns history deltas; SQL archives them atomically and retains only the latest 100 entries in the state snapshot | History-bound test and static SQL assertions; no database integration test | Implemented but unverified |
| Realtime and refresh recovery | Player-specific view subscriptions, revision reconciliation and refresh recovery are integrated into the board adapter | Owner reports Phase 7A/7A.1 passed 30/30 live checks; latest local end-turn change not live-verified | Implemented but unverified |
| Disconnect/reconnect and host migration | Lobby host migration and in-match private-view recovery exist; AI takeover policy does not | Static checks; owner-reported Phase 7A/7A.1 acceptance | Partially implemented |
| Rate limiting and request bounds | Per-user and HMAC-pseudonymized per-IP limits on create/join/start/action, request/action byte bounds and origin allowlist | Static backend tests only; gateway IP-header behavior not verified | Implemented but unverified |
| Single-player mode | Original rule, AI and save logic are preserved; HTML adds only a multiplayer entry/adapter path | Original regression suite and menu-link integration test | Implemented and tested |

## Parity limitations and stop criteria

- The direct cross-source tests compare board/chart/schedule/formula data,
  selected rent outcomes, selected trade outcomes and creditor bankruptcy
  transfers. They do **not** establish parity for every game action or
  asynchronous sequence.
- AI is a hard stop: auction, trade, RBI-liquidation and power-card strategies,
  plus complete AI turn execution, are not safely represented by the current
  authoritative engine. Lobby/initialization SQL correctly refuses AI seats
  rather than pretending that the incomplete `RUN_AI_TURN` stub is equivalent.
- The HTML AI functions are coupled to the original global game state,
  callbacks, DOM/timers and browser decision workflow. They need a bounded
  extraction/adapter plus original-vs-multiplayer decision tests before they
  can be enabled; copying a subset or substituting new thresholds would change
  behavior.
- The owner reports the migrations and Edge Function are deployed and Phase 7A
  live checks passed. Local source tests do not independently prove the
  deployed engine version, SQL transaction rollback or free-tier capacity.
  Static source tests are not database security evidence.
- The financial/dice history archive, action ledger and rate-limit table have
  no retention policy yet. Capacity and cleanup must be implemented and
  measured before sustained Free-tier use.
- Therefore Phase 6C/7C and release readiness are **not accepted as complete**.
  Human-game integration does not establish complete rule parity or make AI
  seats safe to enable.

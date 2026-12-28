# Flexible public matchmaking (separate publishing edition)

The new queue collects 2–8 real players for up to 45 seconds after the
second player arrives (eight moves immediately to confirmation). Each
player has a 20-second server-controlled ready window. All confirmations
start immediately; at the deadline only recently connected, confirmed
players join, provided there are at least two. No host click and no AI
filler. If fewer than two confirm, retry or play with AI separately.
A lone search expires after 150 seconds. Fresh grouped tickets may extend up to 220 seconds total so that a late second player does not cut off the 45-second collection and 20-second Ready windows. Cancellation is safe and a
committed seat must be resumed rather than creating a second match.

Nicknames are optional; the server generates a label when blank. Names
accept up to 20 Unicode letters, marks, digits and spaces. Basic offensive
word filtering is not comprehensive moderation. No real name required.

One request at a time, 5-second polling, local visible countdown, no
scheduler or paid infrastructure. A client must remain connected/poll
to progress the queue; it cannot launch games in an entirely abandoned
cohort. Fifty-second lag or browser suspension can expire a search.
New Ready messages explicitly accept the temporary AI rule. A recently connected room member may request AI control of a consented seat after two minutes without heartbeat, only in the three existing safe phases. Existing legacy tickets have no consent. Protected choices outside those phases remain manual; no forced takeover. The player can reclaim their own seat. No substitute AI is injected in the queue.
Limits: 40 waiting tickets and eight recently active public rooms.
Private invite matches are unchanged.

Deployment: use only separate project qpqxydyveqrbdppuezrl and the
smart branch. Apply migration 20261228114803 after previous migrations,
apply the subsequent G1 migration, then deploy royal-action from the same branch, then set
ROYAL_SMART_MATCHMAKING_ENABLED=true only after review. The original
pilot flag can remain enabled during review; legacy search is disabled
when the smart flag is enabled. No changes to the original backend.
Build with scripts/prepare-publisher-preview.mjs into a fresh folder.
Test with fresh anonymous sessions to avoid resuming legacy active rooms.
Verify 2-player and 8-player starts, missed Ready, cancellation, reconnect,
and at least one committed dice action from each of two players before
public launch. Switch off smart flag to suspend new admissions; existing
game actions remain available.

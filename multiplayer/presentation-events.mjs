function publicLedgerCategory(description) {
  const text = typeof description === 'string' ? description : '';
  if (/(?:सीलबंद|लाइव) नीलामी में .+ जीता/u.test(text)) return 'auction-won';
  if (/(?:trade|offer|व्यापार|प्रस्ताव)/iu.test(text)) return null;
  if (/दोहरा छक्का/u.test(text)) return 'jackpot';
  if (/ संपत्ति खरीद$/u.test(text)) return 'property-purchase';
  if (/किराया/u.test(text)) return 'rent';
  if (/निर्माण/u.test(text)) return 'construction';
  if (/गिरवी/u.test(text)) return 'mortgage';
  if (/कारागार/u.test(text)) return 'jail';
  if (/RBI|रिज़र्व बैंक/u.test(text)) return 'rbi';
  if (/दिवालियापन/u.test(text)) return 'bankruptcy';
  if (/पास|कार्ड/u.test(text)) return 'card';
  if (/वेतन|शुल्क|भुगतान|कैशबैक/u.test(text)) return 'cashflow';
  return null;
}

/** Legacy snapshots do not contain an action ID. Never key a retained result by the current round. */
export function auctionWorkflowKey(auction) {
  if (!auction) return '';
  if (typeof auction.workflowId === 'string' && auction.workflowId) return auction.workflowId;
  return `auction:legacy:${JSON.stringify([
    auction.spaceId, auction.initiatorId ?? null, auction.minimumBid ?? null,
    auction.stage === 'REVEAL' ? (auction.results || []).map(row => [row.playerId, row.bid]) : [],
    auction.winnerId ?? null, auction.winningBid ?? null
  ])}`;
}

/** Collect only newly confirmed, public presentation facts from consecutive views. */
export function collectPresentationEvents(previous, next) {
  if (!previous || !next || !Number.isSafeInteger(previous.revision) ||
      !Number.isSafeInteger(next.revision) || next.revision !== previous.revision + 1) return [];

  const events = [];
  const oldRolls = new Set((previous.rollAuditLog || []).map(row => row?.id));
  for (const row of (next.rollAuditLog || []).slice().sort((a, b) => a.id - b.id)) {
    if (!Number.isSafeInteger(row?.id) || oldRolls.has(row.id) ||
        !Number.isInteger(row.d1) || row.d1 < 1 || row.d1 > 6 ||
        !Number.isInteger(row.d2) || row.d2 < 1 || row.d2 > 6) continue;
    events.push({ type: 'roll', id: row.id, playerId: row.playerId, d1: row.d1, d2: row.d2 });
  }

  const oldLedger = new Set((previous.ledger || []).map(row => row?.id));
  for (const row of (next.ledger || []).slice().sort((a, b) => a.id - b.id)) {
    if (!Number.isSafeInteger(row?.id) || oldLedger.has(row.id)) continue;
    // Do not pass descriptions, counterparties, payloads, or private offer data
    // into the presentation layer. Amount and actor are the public ledger facts.
    events.push({
      type: 'ledger', id: row.id,
      playerId: typeof row.playerId === 'string' ? row.playerId : null,
      delta: Number.isFinite(row.delta) ? row.delta : null,
      category: publicLedgerCategory(row.description)
    });
  }

  const oldPositions = new Map((previous.players || []).map(player => [player.serverId, player.position]));
  for (const player of (next.players || [])) {
    const from = oldPositions.get(player.serverId);
    if (player.serverId && Number.isInteger(from) && Number.isInteger(player.position) && from !== player.position) {
      events.push({ type: 'movement', id: `revision:${next.revision}:${player.serverId}`, playerId: player.serverId, from, to: player.position });
    }
  }

  const oldAuction = previous.auction;
  const nextAuction = next.auction;
  if (nextAuction?.stage === 'BIDDING' &&
      (oldAuction?.stage !== 'BIDDING' || auctionWorkflowKey(oldAuction) !== auctionWorkflowKey(nextAuction))) {
    events.push({
      type: 'auction-start', id: auctionWorkflowKey(nextAuction),
      spaceId: Number.isInteger(nextAuction.spaceId) && nextAuction.spaceId >= 0 && nextAuction.spaceId < 40
        ? nextAuction.spaceId : null
    });
  }
  if (nextAuction?.stage === 'REVEAL' && (oldAuction?.stage !== 'REVEAL' || auctionWorkflowKey(oldAuction) !== auctionWorkflowKey(nextAuction))) {
    const winnerIndex = Number.isInteger(nextAuction.winnerId) ? nextAuction.winnerId : null;
    events.push({
      type: 'auction-result', id: auctionWorkflowKey(nextAuction),
      spaceId: Number.isInteger(nextAuction.spaceId) && nextAuction.spaceId >= 0 && nextAuction.spaceId < 40
        ? nextAuction.spaceId : null,
      winnerIndex, winningBid: winnerIndex === null || !Number.isSafeInteger(nextAuction.winningBid) || nextAuction.winningBid < 0
        ? 0 : nextAuction.winningBid
    });
  }

  if (previous.phase !== 'DEBT_SETTLEMENT' && next.phase === 'DEBT_SETTLEMENT') {
    events.push({ type: 'debt', id: `revision:${next.revision}` });
  }
  if (previous.activeWorldEventId !== next.activeWorldEventId && next.activeWorldEventId) {
    events.push({ type: 'world-event', id: `revision:${next.revision}` });
  }
  const oldJail = new Set((previous.players || []).filter(player => player.inJail).map(player => player.serverId));
  for (const player of (next.players || [])) {
    if (player.inJail && player.serverId && !oldJail.has(player.serverId)) {
      events.push({ type: 'jail', id: `revision:${next.revision}:${player.serverId}`, playerId: player.serverId });
    }
  }
  const oldBankrupt = new Set((previous.players || []).filter(player => player.bankrupt).map(player => player.serverId));
  for (const player of (next.players || [])) {
    if (player.bankrupt && player.serverId && !oldBankrupt.has(player.serverId)) {
      events.push({ type: 'bankruptcy', id: `revision:${next.revision}:${player.serverId}`, playerId: player.serverId });
    }
  }
  if (next.phase === 'GAME_OVER' && previous.phase !== 'GAME_OVER') {
    events.push({ type: 'victory', id: `revision:${next.revision}` });
  }

  const playerOrder = new Map((next.players || []).map((player, index) => [player.serverId, index]));
  const ownershipSpaceFor = (event, playerIndex) => {
    if (event.category === 'rent') return next.players?.[playerIndex]?.position ?? null;
    if (!['property-purchase', 'construction', 'mortgage'].includes(event.category)) return null;
    const spaceIds = new Set([...Object.keys(previous.ownership || {}), ...Object.keys(next.ownership || {})]);
    for (const rawId of spaceIds) {
      const spaceId = Number(rawId);
      const before = previous.ownership?.[rawId];
      const after = next.ownership?.[rawId];
      if (event.category === 'property-purchase' && after?.ownerId === playerIndex && before?.ownerId !== playerIndex) return spaceId;
      if (event.category === 'construction' && after?.ownerId === playerIndex && after.houses !== before?.houses) return spaceId;
      if (event.category === 'mortgage' && after?.ownerId === playerIndex && after.mortgaged !== before?.mortgaged) return spaceId;
    }
    return null;
  };
  return events.map(event => ({
    ...event,
    playerIndex: event.playerId ? (playerOrder.get(event.playerId) ?? null) : null,
    isAI: event.playerId ? next.players[playerOrder.get(event.playerId)]?.isAI === true : false,
    ...(event.type === 'ledger' ? { spaceId: ownershipSpaceFor(event, playerOrder.get(event.playerId)) } : {})
  }));
}

/** Render a bounded public snapshot after page refresh without replaying private data. */
export function collectPresentationSnapshot(view) {
  if (!view || !Number.isSafeInteger(view.revision)) return [];
  const players = view.players || [];
  const playerOrder = new Map(players.map((player, index) => [player.serverId, index]));
  const events = [];
  for (const row of (view.rollAuditLog || []).slice(0, 5).reverse()) {
    if (Number.isSafeInteger(row?.id) && Number.isInteger(row.d1) && row.d1 >= 1 && row.d1 <= 6 &&
        Number.isInteger(row.d2) && row.d2 >= 1 && row.d2 <= 6) {
      events.push({ type: 'roll', id: row.id, playerId: row.playerId, d1: row.d1, d2: row.d2 });
    }
  }
  for (const row of (view.ledger || []).slice(0, 5).reverse()) {
    if (!Number.isSafeInteger(row?.id)) continue;
    events.push({
      type: 'ledger', id: row.id,
      playerId: typeof row.playerId === 'string' ? row.playerId : null,
      delta: Number.isFinite(row.delta) ? row.delta : null,
      category: publicLedgerCategory(row.description)
    });
  }
  if (view.auction?.stage === 'BIDDING' || view.auction?.stage === 'REVEAL') {
    const auction = view.auction;
    const spaceId = Number.isInteger(auction.spaceId) && auction.spaceId >= 0 && auction.spaceId < 40
      ? auction.spaceId : null;
    if (auction.stage === 'BIDDING') {
      events.push({
        type: 'auction-start', id: auctionWorkflowKey(auction), spaceId
      });
    } else {
      const winnerIndex = Number.isInteger(auction.winnerId) ? auction.winnerId : null;
      events.push({
        type: 'auction-result', id: auctionWorkflowKey(auction),
        spaceId, winnerIndex,
        winningBid: winnerIndex === null || !Number.isSafeInteger(auction.winningBid) || auction.winningBid < 0
          ? 0 : auction.winningBid
      });
    }
  }
  return events.map(event => ({
    ...event,
    playerIndex: event.playerId ? (playerOrder.get(event.playerId) ?? null) : null,
    isAI: event.playerId ? players[playerOrder.get(event.playerId)]?.isAI === true : false,
    ...(event.type === 'ledger' && event.category === 'rent'
      ? { spaceId: players[playerOrder.get(event.playerId)]?.position ?? null }
      : {})
  }));
}

/** Small bounded idempotency gate shared by the live adapter and tests. */
export function createPresentationEventGate(limit = 256) {
  const seen = new Set();
  const accept = event => {
    if (!event || event.id === undefined || seen.has(`${event.type}:${event.id}`)) return false;
    seen.add(`${event.type}:${event.id}`);
    while (seen.size > limit) seen.delete(seen.values().next().value);
    return true;
  };
  accept.reset = () => seen.clear();
  return accept;
}

/** Match-scoped, newest-first log that survives replacement of authoritative game state. */
export function createMultiplayerBroadcastHistory(limit = 100) {
  const capacity = Number.isSafeInteger(limit) && limit > 0 ? limit : 100;
  let matchId = null;
  const entries = [];
  const seen = new Set();
  return {
    setMatch(nextMatchId) {
      const next = String(nextMatchId ?? '');
      if (matchId === next) return false;
      matchId = next;
      entries.length = 0;
      seen.clear();
      return true;
    },
    append(key, message, tone = 'slate') {
      const eventKey = String(key ?? '');
      if (!eventKey || seen.has(eventKey)) return false;
      seen.add(eventKey);
      entries.unshift({ key: eventKey, message: String(message ?? ''), tone: String(tone || 'slate') });
      while (entries.length > capacity) {
        const expired = entries.pop();
        seen.delete(expired.key);
      }
      return true;
    },
    snapshot() {
      return entries.map(entry => ({ ...entry }));
    }
  };
}

/** Match-scoped bounded dismissal memory that can survive a page refresh. */
export function createWorkflowDismissalTracker(storage, storageKey, limit = 100) {
  const capacity = Number.isSafeInteger(limit) && limit > 0 ? limit : 100;
  let dismissed = [];
  try {
    const saved = JSON.parse(storage?.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) dismissed = saved.filter(key => typeof key === 'string').slice(-capacity);
  } catch { dismissed = []; }
  const keys = new Set(dismissed);
  return {
    has(workflowId) { return keys.has(String(workflowId ?? '')); },
    dismiss(workflowId) {
      const key = String(workflowId ?? '');
      if (!key || keys.has(key)) return false;
      keys.add(key);
      while (keys.size > capacity) keys.delete(keys.values().next().value);
      try { storage?.setItem(storageKey, JSON.stringify([...keys])); } catch { /* In-memory deduplication still applies. */ }
      return true;
    }
  };
}

/** Own the result timer separately from live bidding. Persist display immediately so refresh cannot replay it. */
export function createAuctionRevealController({ dismissals, show, hide, schedule = setTimeout, cancelSchedule = clearTimeout }) {
  let activeKey = '';
  let timer = null;
  const cancel = () => {
    if (timer !== null) cancelSchedule(timer);
    timer = null;
    activeKey = '';
  };
  return {
    update(auction) {
      if (auction?.stage !== 'REVEAL') { cancel(); return; }
      const key = auctionWorkflowKey(auction);
      if (key === activeKey) return;
      cancel();
      if (dismissals.has(key)) { hide(); return; }
      show();
      dismissals.dismiss(key);
      activeKey = key;
      timer = schedule(() => {
        if (activeKey !== key) return;
        hide();
        cancel();
      }, 4200);
    },
    dispose: cancel
  };
}

export function authoritativeDice(event) {
  return event?.type === 'roll' && Number.isSafeInteger(event.id) &&
    Number.isInteger(event.d1) && event.d1 >= 1 && event.d1 <= 6 &&
    Number.isInteger(event.d2) && event.d2 >= 1 && event.d2 <= 6
    ? [event.d1, event.d2] : null;
}

export function withTimeout(value, durationMs, message, schedule = setTimeout, cancelSchedule = clearTimeout) {
  let timer = null;
  const timeout = new Promise((_, reject) => {
    timer = schedule(() => reject(new Error(message)), durationMs);
  });
  return Promise.race([Promise.resolve(value), timeout]).finally(() => {
    if (timer !== null) cancelSchedule(timer);
  });
}

/** Bounded bridge from authoritative audit rows to the original dice hooks. */
export function createConfirmedRollPresenter({
  begin,
  finish,
  stop = () => {},
  apply = finish,
  now = Date.now,
  schedule = setTimeout,
  cancelSchedule = clearTimeout,
  minimumRollMs = 450,
  maximumRollMs = 900,
  maximumLandingMs = 300,
  onPending = () => {},
  maxRemembered = 128
}) {
  const seen = new Set();
  let active = null;
  function clearTimer(timer) {
    if (timer !== null) cancelSchedule(timer);
  }
  function cancel() {
    const prior = active;
    if (prior) {
      clearTimer(prior.watchdog);
      clearTimer(prior.minimumTimer);
      prior.minimumTimer = null;
      prior.minimumResolver?.();
      prior.minimumResolver = null;
    }
    active = null;
    try { stop(); } catch { /* visual cleanup must never block state recovery */ }
  }
  function stopPending(roll = active) {
    if (!roll || active !== roll || !roll.rolling) return false;
    clearTimer(roll.watchdog);
    roll.watchdog = null;
    clearTimer(roll.minimumTimer);
    roll.minimumTimer = null;
    roll.minimumResolver?.();
    roll.minimumResolver = null;
    roll.rolling = false;
    try { stop(); } catch { /* pending state still needs to accept a later server result */ }
    try { onPending(); } catch { /* a pending label must not block authoritative settlement */ }
    return true;
  }
  function start() {
    if (active) return false;
    const roll = { startedAt: now(), watchdog: null, minimumTimer: null, minimumResolver: null, rolling: true };
    active = roll;
    try { begin(); } catch {
      active = null;
      try { stop(); } catch { /* no animation was successfully started */ }
      return false;
    }
    roll.watchdog = schedule(() => {
      if (active !== roll) return;
      stopPending(roll);
    }, maximumRollMs);
    return true;
  }
  function settle(dice, revision) {
    if (!Array.isArray(dice) || dice.length !== 2 || dice.some(face => !Number.isInteger(face) || face < 1 || face > 6)) return false;
    cancel();
    try { apply(dice.slice(), revision, null, { silent: true }); } catch { return false; }
    return true;
  }
  async function confirm(event, revision) {
    const dice = authoritativeDice(event);
    if (!dice || !Number.isSafeInteger(revision)) return false;
    const key = String(event.id);
    if (seen.has(key)) return false;
    if (!active) start();
    const roll = active;
    if (!roll) {
      try { apply(dice, revision, event.id); } catch { return false; }
      remember(key);
      return true;
    }
    const remaining = roll.rolling ? Math.max(0, minimumRollMs - (now() - roll.startedAt)) : 0;
    if (remaining) await new Promise(resolve => {
      roll.minimumResolver = resolve;
      roll.minimumTimer = schedule(() => {
        roll.minimumTimer = null;
        roll.minimumResolver = null;
        resolve();
      }, remaining);
    });
    if (active !== roll) return false;

    clearTimer(roll.watchdog);
    roll.watchdog = null;
    roll.rolling = false;
    let landingTimer = null;
    let timedOut = false;
    try {
      await Promise.race([
        Promise.resolve().then(() => finish(dice, revision, event.id)),
        new Promise(resolve => {
          landingTimer = schedule(() => { timedOut = true; resolve(); }, maximumLandingMs);
        })
      ]);
    } catch {
      timedOut = true;
    } finally {
      clearTimer(landingTimer);
    }
    if (active !== roll) return false;
    clearTimer(roll.watchdog);
    active = null;
    if (timedOut) {
      try { stop(); } catch { /* apply authoritative result even after visual failure */ }
      try { apply(dice, revision, event.id); } catch { return false; }
    }
    remember(key);
    return true;
  }
  function remember(key) {
    seen.add(key);
    while (seen.size > maxRemembered) seen.delete(seen.values().next().value);
  }
  return { begin: start, confirm, cancel, stopPending, settle };
}

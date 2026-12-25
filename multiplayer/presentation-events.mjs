function publicLedgerCategory(description) {
  const text = typeof description === 'string' ? description : '';
  if (/सीलबंद नीलामी में .+ जीता/u.test(text)) return 'auction-won';
  if (/दोहरा छक्का/u.test(text)) return 'jackpot';
  if (/ संपत्ति खरीद$/u.test(text)) return 'property-purchase';
  if (/किराया/u.test(text)) return 'rent';
  if (/निर्माण/u.test(text)) return 'construction';
  if (/गिरवी/u.test(text)) return 'mortgage';
  if (/कारागार/u.test(text)) return 'jail';
  if (/RBI|रिज़र्व बैंक/u.test(text)) return 'rbi';
  if (/दिवालियापन/u.test(text)) return 'bankruptcy';
  if (/पास|कार्ड/u.test(text)) return 'card';
  return null;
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
  return events.map(event => ({
    ...event,
    playerIndex: event.playerId ? (playerOrder.get(event.playerId) ?? null) : null
  }));
}

/** Small bounded idempotency gate shared by the live adapter and tests. */
export function createPresentationEventGate(limit = 256) {
  const seen = new Set();
  return event => {
    if (!event || event.id === undefined || seen.has(`${event.type}:${event.id}`)) return false;
    seen.add(`${event.type}:${event.id}`);
    while (seen.size > limit) seen.delete(seen.values().next().value);
    return true;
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

export function mapPlayerView(viewState, currentUserId) {
  if (!viewState || !Array.isArray(viewState.players) || !viewState.players.length ||
    !Number.isInteger(viewState.revision) || viewState.revision < 0 ||
    !Number.isInteger(viewState.round) || !viewState.config || typeof viewState.config !== 'object' ||
    !Number.isInteger(viewState.currentPlayerIndex) ||
    !['PRE_ROLL', 'ACTION_DECISION', 'POST_ROLL', 'DEBT_SETTLEMENT', 'RBI_WORKOUT', 'RBI_AUDIT_REPORT', 'AUCTION', 'TRADE_RESPONSE', 'GAME_OVER'].includes(viewState.phase)) {
    throw new Error('Authoritative match view is invalid');
  }

  const players = viewState.players.slice().sort((a, b) => a.seat - b.seat);
  if (players.some((player, seat) => !Number.isInteger(player.seat) || player.seat !== seat ||
    typeof player.id !== 'string' || !Number.isFinite(player.cash) ||
    !Number.isInteger(player.position) || player.position < 0 || player.position >= 40)) {
    throw new Error('Authoritative player roster is invalid');
  }
  const playerIndexes = new Map(players.map((player, index) => [player.id, index]));
  const hasControllerBinding = viewState.viewerUserId !== undefined || viewState.viewerPlayerId !== undefined;
  if (hasControllerBinding && (viewState.viewerUserId !== currentUserId || typeof viewState.viewerPlayerId !== 'string')) {
    throw new Error('This account does not own the player view');
  }
  const stableId = hasControllerBinding ? viewState.viewerPlayerId : currentUserId;
  const currentPlayerIndex = players.findIndex(player => player.id === stableId);
  if (currentPlayerIndex < 0) throw new Error('This account has no player view for the match');
  if (viewState.currentPlayerIndex < 0 || viewState.currentPlayerIndex >= players.length) {
    throw new Error('Authoritative turn index is invalid');
  }

  const ownership = {};
  for (const [spaceId, property] of Object.entries(viewState.ownership || {})) {
    const ownerIndex = playerIndexes.get(property?.ownerId);
    if (!Number.isInteger(Number(spaceId)) || Number(spaceId) < 0 || Number(spaceId) >= 40 ||
      ownerIndex === undefined || !Number.isInteger(property.houses) ||
      typeof property.mortgaged !== 'boolean') {
      throw new Error('Authoritative property ownership is invalid');
    }
    ownership[spaceId] = { ...property, ownerId: ownerIndex };
  }

  const mapPlayerId = id => id === null || id === undefined ? null : playerIndexes.get(id);
  const pendingDebt = viewState.pendingDebt ? {
    ...viewState.pendingDebt,
    playerId: mapPlayerId(viewState.pendingDebt.playerId),
    creditorId: mapPlayerId(viewState.pendingDebt.creditorId),
    creditorName: viewState.pendingDebt.creditorId
      ? players[playerIndexes.get(viewState.pendingDebt.creditorId)]?.name || 'खिलाड़ी'
      : 'भारतीय रिज़र्व बैंक'
  } : null;
  const sourceAuction = viewState.auction;
  const auction = sourceAuction ? {
    ...sourceAuction,
    activeBidders: (sourceAuction.activeBidders || []).map(mapPlayerId).filter(Number.isInteger),
    humanBidders: (sourceAuction.activeBidders || [])
      .filter(id => !players[playerIndexes.get(id)]?.isAI)
      .map(mapPlayerId).filter(Number.isInteger),
    humanCursor: 0,
    initiatorId: mapPlayerId(sourceAuction.initiatorId),
    winnerId: mapPlayerId(sourceAuction.winnerId),
    leaderId: mapPlayerId(sourceAuction.leaderId),
    withdrawn: (sourceAuction.withdrawn || []).map(mapPlayerId).filter(Number.isInteger),
    bidHistory: (sourceAuction.bidHistory || []).map(entry => ({ ...entry, playerId: mapPlayerId(entry.playerId) })),
    bids: Object.fromEntries(Object.entries(sourceAuction.bids || {}).map(([id, bid]) => [mapPlayerId(id), bid])),
    bidByPlayerId: Object.fromEntries(Object.entries(sourceAuction.bids || {}).map(([id, bid]) => [mapPlayerId(id), bid])),
    bidReasons: Object.fromEntries(Object.entries(sourceAuction.bidReasons || {})
      .map(([id, reason]) => [mapPlayerId(id), reason])),
    results: (sourceAuction.results || []).map(entry => ({ ...entry, playerId: mapPlayerId(entry.playerId) }))
  } : null;
  const sourceTrade = viewState.private?.pendingTradeOffer;
  const pendingTradeOffer = sourceTrade ? {
    ...sourceTrade,
    proposerId: mapPlayerId(sourceTrade.proposerId),
    recipientId: mapPlayerId(sourceTrade.recipientId)
  } : null;
  const sourceAudit = viewState.rbiAudit;
  const rbiAudit = sourceAudit ? {
    ...sourceAudit,
    queue: (sourceAudit.queue || []).map(mapPlayerId).filter(Number.isInteger),
    reportRows: (sourceAudit.reportRows || []).map(row => ({
      ...row,
      playerId: mapPlayerId(row.playerId)
    })),
    liquidatedByPlayer: Object.fromEntries(Object.entries(sourceAudit.liquidatedByPlayer || {})
      .map(([id, amount]) => [mapPlayerId(id), amount]))
  } : null;

  return {
    revision: viewState.revision,
    round: viewState.round,
    phase: viewState.phase,
    currentPlayerIndex: viewState.currentPlayerIndex,
    aiActionPending: viewState.serverAiPending === true,
    currentUserIndex: currentPlayerIndex,
    authenticatedUserId: currentUserId,
    stablePlayerId: stableId,
    players: players.map((player, id) => ({
      ...player,
      id,
      serverId: player.id,
      tokenTitle: ['शाही हाथी', 'स्वर्ण ताज', 'शाही रथ', 'केसरी शेर', 'राजसी मोर', 'शाही अश्व', 'समुद्री जहाज', 'रेल इंजन'][id],
      color: ['#DC2626', '#2563EB', '#059669', '#9333EA', '#D97706', '#DB2777', '#0D9488', '#4F46E5'][id],
      icon: ['fa-chess-knight', 'fa-crown', 'fa-chess-rook', 'fa-shield-halved', 'fa-feather-pointed', 'fa-horse-head', 'fa-ship', 'fa-train'][id],
      isAI: player.isAI === true
    })),
    ownership,
    lastDice: Array.isArray(viewState.lastDice) ? viewState.lastDice.slice() : [1, 1],
    doublesStreak: viewState.doublesStreak || 0,
    jackpotPot: viewState.jackpotPot,
    activeWorldEventId: viewState.activeWorldEvent?.id || null,
    inflationMultiplier: viewState.inflationMultiplier || 1,
    pendingBonusTurn: Boolean(viewState.pendingBonusTurn),
    pendingDebt,
    pendingTradeOffer,
    auction,
    rbiAudit,
    private: viewState.private || {},
    ledger: Array.isArray(viewState.ledger) ? viewState.ledger : [],
    rollAuditLog: Array.isArray(viewState.rollAuditLog) ? viewState.rollAuditLog : [],
    config: viewState.config
  };
}

const ACTION_PHASES = {
  ROLL_DICE: 'PRE_ROLL',
  BUY_PROPERTY: 'ACTION_DECISION',
  PASS_PROPERTY: 'ACTION_DECISION',
  BUILD_STRUCTURE: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'],
  SELL_STRUCTURE: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION', 'DEBT_SETTLEMENT', 'RBI_WORKOUT'],
  TOGGLE_MORTGAGE: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION', 'DEBT_SETTLEMENT', 'RBI_WORKOUT'],
  PAY_BAIL: 'PRE_ROLL',
  USE_RESCUE_LOAN: ['DEBT_SETTLEMENT', 'RBI_WORKOUT'],
  COMPLETE_DEBT_PAYMENT: 'DEBT_SETTLEMENT',
  DECLARE_BANKRUPTCY: 'DEBT_SETTLEMENT',
  CONFIRM_BANKRUPTCY: 'DEBT_SETTLEMENT',
  PAY_RBI_LICENSE: 'RBI_WORKOUT',
  DECLARE_RBI_INSOLVENCY: 'RBI_WORKOUT',
  FINALIZE_RBI_AUDIT: 'RBI_AUDIT_REPORT',
  USE_RENT_SHIELD: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'],
  USE_IT_RAID: ['PRE_ROLL', 'POST_ROLL'],
  USE_MAGNET_TRAP: ['PRE_ROLL', 'POST_ROLL'],
  USE_VANDE_BHARAT: 'PRE_ROLL',
  PROPOSE_TRADE: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'],
  ACCEPT_TRADE: 'TRADE_RESPONSE',
  REJECT_TRADE: 'TRADE_RESPONSE',
  AUCTION_SEALED_BID: 'AUCTION',
  AUCTION_BID: 'AUCTION',
  AUCTION_WITHDRAW: 'AUCTION',
  AUCTION_CLOSE: 'AUCTION',
  END_TURN: 'POST_ROLL'
};

export function canSubmitBoardAction(actionType, view, userId, pending = false) {
  const requiredPhase = ACTION_PHASES[actionType];
  if (!requiredPhase || !view || pending ||
    !(Array.isArray(requiredPhase) ? requiredPhase.includes(view.phase) : view.phase === requiredPhase)) return false;
  if (view.authenticatedUserId !== undefined && view.authenticatedUserId !== userId) return false;
  userId = view.stablePlayerId ?? userId;
  const activePlayer = view.players?.[view.currentPlayerIndex];
  const currentPlayer = view.players?.[view.currentUserIndex];
  if (!currentPlayer || (currentPlayer.isAI && actionType !== 'AUCTION_CLOSE') || currentPlayer.serverId !== userId || (currentPlayer.bankrupt && actionType !== 'AUCTION_CLOSE')) return false;
  const ownsTurn = activePlayer?.serverId === userId;

  if (['AUCTION_BID', 'AUCTION_WITHDRAW', 'AUCTION_CLOSE'].includes(actionType)) {
    const a = view.auction;
    if (a?.mode !== 'LIVE' || a.stage !== 'BIDDING') return false;
    if (actionType === 'AUCTION_CLOSE') return true;
    return a.activeBidders.includes(view.currentUserIndex) &&
      !a.withdrawn.includes(view.currentUserIndex) && a.leaderId !== view.currentUserIndex;
  }
  if (actionType === 'AUCTION_SEALED_BID') {
    if (view.auction?.mode === 'LIVE') return false;
    return Boolean(view.auction?.stage === 'BIDDING' &&
      view.auction.activeBidders?.includes(view.currentUserIndex) &&
      !Object.prototype.hasOwnProperty.call(view.auction.bids || {}, view.currentUserIndex));
  }
  if (actionType === 'ACCEPT_TRADE' || actionType === 'REJECT_TRADE') {
    return view.pendingTradeOffer?.recipientId === view.currentUserIndex;
  }
  if (['COMPLETE_DEBT_PAYMENT', 'DECLARE_BANKRUPTCY', 'CONFIRM_BANKRUPTCY'].includes(actionType)) {
    return view.pendingDebt?.playerId === view.currentUserIndex;
  }
  if (actionType === 'USE_RESCUE_LOAN' && view.phase === 'DEBT_SETTLEMENT') {
    return view.pendingDebt?.playerId === view.currentUserIndex;
  }
  if (['SELL_STRUCTURE', 'TOGGLE_MORTGAGE', 'USE_RESCUE_LOAN',
    'PAY_RBI_LICENSE', 'DECLARE_RBI_INSOLVENCY'].includes(actionType) && view.phase === 'RBI_WORKOUT') {
    return view.rbiAudit?.queue?.[view.rbiAudit.queueIdx] === view.currentUserIndex;
  }
  // The server already permits every active player to acknowledge a completed
  // report. Requiring the next turn's player (who may be AI or offline) can
  // deadlock the whole room, although no player decision remains outstanding.
  if (actionType === 'FINALIZE_RBI_AUDIT') return true;
  if (['USE_RENT_SHIELD', 'USE_IT_RAID', 'USE_MAGNET_TRAP', 'USE_VANDE_BHARAT'].includes(actionType)) {
    return ownsTurn;
  }
  if (actionType === 'PROPOSE_TRADE') return ownsTurn;
  if (actionType === 'PAY_BAIL') return ownsTurn && Boolean(currentPlayer.inJail);
  if (actionType === 'BUY_PROPERTY') return ownsTurn && view.phase === 'ACTION_DECISION';
  if (actionType === 'ROLL_DICE' || actionType === 'END_TURN' || actionType === 'PASS_PROPERTY') {
    return ownsTurn;
  }
  if (actionType === 'BUILD_STRUCTURE' && view.phase === 'RBI_WORKOUT') return false;
  if (actionType === 'SELL_STRUCTURE' && view.phase === 'DEBT_SETTLEMENT') {
    return view.pendingDebt?.playerId === view.currentUserIndex;
  }
  if (actionType === 'TOGGLE_MORTGAGE' && view.phase === 'DEBT_SETTLEMENT') {
    return view.pendingDebt?.playerId === view.currentUserIndex;
  }
  return ownsTurn;
}

const POWER_CARD_ACTIONS = {
  RENT_SHIELD: 'USE_RENT_SHIELD',
  IT_RAID: 'USE_IT_RAID',
  VANDE_BHARAT: 'USE_VANDE_BHARAT',
  MAGNET_TRAP: 'USE_MAGNET_TRAP'
};

/** UI eligibility mirrors public card conditions and the same turn/phase gate as dispatch. */
export function powerCardPermission(cardIndex, cardType, view, userId, pending = false) {
  const denied = reason => ({ allowed: false, reason });
  const actionType = POWER_CARD_ACTIONS[cardType];
  if (!actionType || !view || !Number.isInteger(cardIndex) || cardIndex < 0) return denied('यह कार्ड उपलब्ध नहीं है।');
  if (view.authenticatedUserId !== undefined && view.authenticatedUserId !== userId) return denied('केवल आपके अपने गुप्त कार्ड उपलब्ध हैं।');
  const player = view.players?.[view.currentUserIndex];
  const playerId = view.stablePlayerId ?? userId;
  if (!player || player.serverId !== playerId) return denied('केवल आपके अपने गुप्त कार्ड उपलब्ध हैं।');
  if (player.bankrupt) return denied('दिवालिया खिलाड़ी कार्ड नहीं चला सकता।');
  if (player.isAI) return denied('AI के कार्ड सर्वर नियंत्रित करता है।');
  const card = player.powerCards?.[cardIndex];
  if (!card || card.type !== cardType) return denied('यह कार्ड आपके हाथ में उपलब्ध नहीं है।');
  if (card.used) return denied('यह कार्ड पहले ही इस्तेमाल हो चुका है।');
  const requiredPhase = ACTION_PHASES[actionType];
  if (!(Array.isArray(requiredPhase) ? requiredPhase.includes(view.phase) : requiredPhase === view.phase)) {
    return denied('यह कार्ड इस खेल चरण में उपलब्ध नहीं है।');
  }
  if (pending) return denied('सर्वर की मौजूदा कार्रवाई की पुष्टि की प्रतीक्षा करें।');
  if (view.players?.[view.currentPlayerIndex]?.serverId !== playerId) return denied('कार्ड केवल आपकी सक्रिय बारी में चल सकता है।');

  if (cardType === 'RENT_SHIELD' && player.rentShieldActive) {
    return denied('रेंट शील्ड पहले से सक्रिय है।');
  }
  if (cardType === 'IT_RAID' && !view.players.some(item =>
    item.serverId !== playerId && !item.bankrupt && item.cash >= 10)) {
    return denied('छापे के लिए किसी सक्रिय विरोधी के पास पर्याप्त नकदी नहीं है।');
  }
  if (cardType === 'MAGNET_TRAP') {
    const ownsProperty = Object.values(view.ownership || {}).some(property =>
      property?.ownerId === view.currentUserIndex && property.mortgaged === false);
    if (!ownsProperty) return denied('मैग्नेट ट्रैप के लिए बिना गिरवी की शहर या सेवा संपत्ति चाहिए।');
    const hasVictim = view.players.some(item =>
      item.serverId !== playerId && !item.bankrupt && !item.inJail && item.cash >= 200);
    if (!hasVictim) return denied('मैग्नेट ट्रैप के लिए नकदी वाला सक्रिय विरोधी उपलब्ध नहीं है।');
  }

  if (!canSubmitBoardAction(actionType, view, userId, pending)) {
    return denied('यह कार्ड अभी सर्वर की अनुमति के अनुसार उपलब्ध नहीं है।');
  }
  return { allowed: true, reason: '' };
}

export function turnStatus(view, userId, { pending = false, activity = '' } = {}) {
  const activePlayer = view?.players?.[view.currentPlayerIndex];
  const ownTurn = activePlayer?.serverId === (view.stablePlayerId ?? userId) && (view.authenticatedUserId === undefined || view.authenticatedUserId === userId);
  if (activity === 'rolling') return ownTurn ? 'Rolling Dice…' : 'Opponent Rolling Dice';
  if (activity === 'moving') return ownTurn ? 'Moving your token…' : 'Opponent Moving';
  if (pending) return 'Submitting action…';
  if (view?.phase === 'ACTION_DECISION') {
    return ownTurn ? 'Your Turn — Waiting for Your Decision' : "Waiting for Opponent's Decision";
  }
  if (view?.phase === 'AUCTION') {
    if (view.auction?.mode === 'LIVE') return 'Live auction — लाइव नीलामी';
    const ownBidder = view.auction?.activeBidders?.includes(view.currentUserIndex);
    const submitted = Object.prototype.hasOwnProperty.call(view.auction?.bids || {}, view.currentUserIndex);
    return ownBidder && !submitted ? 'Your Turn — Submit a Private Bid' : 'Waiting for Opponent’s Sealed Bid';
  }
  if (view?.phase === 'TRADE_RESPONSE') {
    return view.pendingTradeOffer?.recipientId === view.currentUserIndex
      ? 'Your Turn — Review Trade Offer'
      : view.pendingTradeOffer?.proposerId === view.currentUserIndex
        ? "Waiting for Opponent's Decision"
        : 'Trade response in progress';
  }
  if (view?.phase === 'DEBT_SETTLEMENT') {
    return view.pendingDebt?.playerId === view.currentUserIndex
      ? 'Your Turn — Resolve Debt'
      : 'Waiting for Debtor';
  }
  if (view?.phase === 'RBI_WORKOUT') {
    return view.rbiAudit?.queue?.[view.rbiAudit.queueIdx] === view.currentUserIndex
      ? 'Your Turn — RBI Workout'
      : 'Waiting for Player RBI Workout';
  }
  if (view?.phase === 'RBI_AUDIT_REPORT') return 'RBI Audit Report — Ready to Continue';
  if (view?.phase === 'GAME_OVER') return 'Match complete';
  return ownTurn ? 'Your Turn' : "Opponent's Turn";
}

function latestRollMarker(view) {
  const log = view?.rollAuditLog || [];
  const ids = log.map(entry => entry?.id).filter(Number.isSafeInteger);
  return ids.length ? Math.max(...ids) : log.length;
}

export function confirmedRollTransition(previous, next) {
  if (!previous || !next || next.revision <= previous.revision ||
    latestRollMarker(next) <= latestRollMarker(previous) ||
    !Array.isArray(next.lastDice) || next.lastDice.length !== 2) return null;

  const latestRoll = (next.rollAuditLog || []).find(entry =>
    Number.isSafeInteger(entry?.id) && entry.id === latestRollMarker(next));
  if (!latestRoll) return null;
  const after = next.players?.find(player => player.serverId === latestRoll.playerId);
  if (!after) return null;
  const before = previous.players?.find(player => player.serverId === latestRoll.playerId);
  const rollsObserved = latestRollMarker(next) - latestRollMarker(previous);

  const dice = [latestRoll.d1, latestRoll.d2];
  if (dice.some(value => !Number.isInteger(value) || value < 1 || value > 6)) return null;
  const previousRollMarker = latestRollMarker(previous);
  const diceSequence = (next.rollAuditLog || [])
    .filter(entry => Number.isSafeInteger(entry?.id) && entry.id > previousRollMarker &&
      Number.isInteger(entry.d1) && entry.d1 >= 1 && entry.d1 <= 6 &&
      Number.isInteger(entry.d2) && entry.d2 >= 1 && entry.d2 <= 6)
    .sort((left, right) => left.id - right.id)
    .map(entry => ({ type: 'roll', id: entry.id, playerId: entry.playerId, d1: entry.d1, d2: entry.d2 }));
  const distance = before ? (after.position - before.position + 40) % 40 : -1;
  const steps = dice[0] + dice[1];
  return {
    playerIndex: next.players.indexOf(after),
    from: before?.position,
    to: after.position,
    dice,
    diceSequence,
    steps,
    rollsObserved,
    animateMovement: rollsObserved === 1 && next.revision === previous.revision + 1 && distance === steps && distance > 0
  };
}

export function createAiAdvanceController({
  advance,
  recover,
  getView,
  onSuccess = () => {},
  onFailure = () => {},
  schedule = setTimeout,
  cancel = clearTimeout,
  maxRetries = 3
}) {
  let pending = false;
  let requestedRevision = -1;
  let acceptedRevision = -1;
  let retryRevision = -1;
  let retryCount = 0;
  let exhaustedRevision = -1;
  let retryTimer = null;
  let disposed = false;

  function clearRetry() {
    if (retryTimer !== null) cancel(retryTimer);
    retryTimer = null;
  }

  function resetForRevision(revision) {
    if (retryRevision === revision) return;
    clearRetry();
    retryRevision = revision;
    retryCount = 0;
    exhaustedRevision = -1;
    requestedRevision = -1;
    acceptedRevision = -1;
  }

  async function run(view) {
    const requested = view.revision;
    pending = true;
    requestedRevision = requested;
    let failure = null;
    let recoveryCompleted = false;
    try {
      if (acceptedRevision !== requested) {
        try {
          const result = await advance(requested);
          if (Number.isSafeInteger(result?.revision) && result.revision > requested) acceptedRevision = requested;
        } catch (error) {
          failure = error;
        }
      }
      if (!failure) {
        try {
          await recover();
          recoveryCompleted = true;
        } catch (error) {
          failure = error;
        }
        const latest = getView();
        if (!failure && (latest?.revision > requested || !latest?.aiActionPending)) {
          retryCount = 0;
          clearRetry();
          onSuccess();
          return;
        }
        if (!failure) failure = new Error('AI advance returned without a newer authoritative revision');
      }

      requestedRevision = -1;
      if (!recoveryCompleted) {
        try {
          await recover();
          recoveryCompleted = true;
        } catch (recoveryError) {
          if (failure && recoveryError !== failure) {
            failure = new AggregateError([failure, recoveryError], 'AI advance and match recovery both failed');
          } else {
            failure = recoveryError;
          }
        }
      }
      const latest = getView();
      if (disposed || latest?.revision > requested || !latest?.aiActionPending) return;
      retryCount += 1;
      if (retryCount <= maxRetries) {
        const delay = Math.min(8000, 500 * (2 ** (retryCount - 1)));
        onFailure(failure, { retrying: true, attempt: retryCount, delay, recoveryFailed: !recoveryCompleted });
        clearRetry();
        retryTimer = schedule(() => {
          retryTimer = null;
          const current = getView();
          if (!disposed && current?.revision === requested && current.aiActionPending) void request(current);
        }, delay);
      } else {
        exhaustedRevision = requested;
        onFailure(failure, { retrying: false, attempt: retryCount, delay: 0, recoveryFailed: !recoveryCompleted });
      }
    } finally {
      pending = false;
      const latest = getView();
      if (!disposed && latest?.revision > requested && latest.aiActionPending) void request(latest);
    }
  }

  function request(view = getView()) {
    if (disposed || !view?.aiActionPending) return Promise.resolve(false);
    resetForRevision(view.revision);
    if (pending || retryTimer !== null || requestedRevision === view.revision || exhaustedRevision === view.revision) {
      return Promise.resolve(false);
    }
    return run(view).then(() => true);
  }

  function update(view) {
    if (view) resetForRevision(view.revision);
    return request(view);
  }

  function retry() {
    clearRetry();
    retryCount = 0;
    exhaustedRevision = -1;
    requestedRevision = -1;
    acceptedRevision = -1;
    return request(getView());
  }

  function reconnect() {
    return retry();
  }

  function dispose() {
    disposed = true;
    clearRetry();
  }

  return { request, update, retry, reconnect, dispose };
}

export function historyControlState(snapshot) {
  return {
    disabled: snapshot.pending || (snapshot.limitReached && !snapshot.headSync) || (!snapshot.hasMore && !snapshot.headSync),
    label: snapshot.pending ? 'Loading history…'
      : snapshot.error ? 'Retry loading history'
        : snapshot.limitReached && !snapshot.headSync ? 'History limit reached'
          : snapshot.headSync ? 'Recover recent history'
          : snapshot.hasMore || snapshot.headSync ? 'Load older history' : 'All history loaded'
  };
}

export function createMatchHistoryController({ loadPage, onPage = () => {}, onError = () => {}, onState = () => {}, pageSize = 50, maxRows = 500 }) {
  let roomId = null;
  let generation = 0;
  let cursor = null;
  let hasMore = true;
  let pending = false;
  let error = false;
  let limitReached = false;
  let observedRevision = -1;
  let headSync = false;
  let headCursor = null;
  let headTarget = null;
  let resyncAfterHead = false;
  let rows = [];
  const keys = new Set();

  function snapshot() {
    return { roomId, cursor, hasMore, pending, error, limitReached, headSync, rows: rows.slice() };
  }

  function setRoom(nextRoomId) {
    if (nextRoomId === roomId) return;
    roomId = nextRoomId;
    generation += 1;
    cursor = null;
    hasMore = true;
    pending = false;
    error = false;
    limitReached = false;
    observedRevision = -1;
    headSync = false;
    headCursor = null;
    headTarget = null;
    resyncAfterHead = false;
    rows = [];
    keys.clear();
    onState(snapshot());
  }

  function observeRevision(revision) {
    if (!Number.isSafeInteger(revision) || revision < 0 || revision <= observedRevision) return;
    observedRevision = revision;
    if (!rows.length) return;
    if (headSync) resyncAfterHead = true;
    else {
      headSync = true;
      headCursor = null;
      headTarget = cursor;
    }
    onState(snapshot());
  }

  function compare(row, mark) {
    return row.applied_revision - mark.appliedRevision || row.event_index - mark.eventIndex;
  }

  function validatePage(page, requestedCursor) {
    if (!Array.isArray(page) || page.length > pageSize) throw new Error('History page response is invalid');
    let prior = null;
    const pageKeys = new Set();
    for (const row of page) {
      if (!row || !Number.isSafeInteger(row.applied_revision) || row.applied_revision < 1 ||
        !Number.isSafeInteger(row.event_index) || row.event_index < 0 || row.event_index > 255 ||
        !['ledger', 'dice'].includes(row.event_type) || !row.event_data || typeof row.event_data !== 'object' ||
        Array.isArray(row.event_data)) throw new Error('History page response is invalid');
      const key = `${row.applied_revision}:${row.event_index}`;
      if (pageKeys.has(key) || (prior && compare(prior, { appliedRevision: row.applied_revision, eventIndex: row.event_index }) <= 0) ||
        (requestedCursor && compare(row, requestedCursor) >= 0)) throw new Error('History page ordering is invalid');
      pageKeys.add(key);
      prior = row;
    }
    return page;
  }

  async function loadMore() {
    if (!roomId || pending || (!hasMore && !headSync) || (limitReached && !headSync)) return [];
    const requestedRoom = roomId;
    const requestedGeneration = generation;
    const wasHeadSync = headSync;
    const requestedCursor = wasHeadSync ? headCursor : cursor;
    const requestedObservedRevision = observedRevision;
    const targetForHead = wasHeadSync ? headTarget : null;
    const previousCursor = cursor;
    pending = true;
    error = false;
    onState(snapshot());
    try {
      const page = validatePage(await loadPage(requestedRoom, requestedCursor, pageSize), requestedCursor);
      if (requestedGeneration !== generation || requestedRoom !== roomId) return [];
      const added = [];
      let shiftedWindow = false;
      if (!wasHeadSync && rows.length >= maxRows && page.length) {
        const evict = Math.min(page.length, rows.length);
        for (const removed of rows.splice(0, evict)) keys.delete(`${removed.applied_revision}:${removed.event_index}`);
        shiftedWindow = evict > 0;
      }
      for (const row of page) {
        const key = `${row.applied_revision}:${row.event_index}`;
        if (!keys.has(key)) {
          keys.add(key); rows.push(row); added.push(row);
        }
      }
      rows.sort((a, b) => b.applied_revision - a.applied_revision || b.event_index - a.event_index);
      if (rows.length > maxRows) {
        for (const removed of rows.splice(maxRows)) keys.delete(`${removed.applied_revision}:${removed.event_index}`);
      }
      if (page.length) {
        const oldest = page[page.length - 1];
        const nextCursor = { appliedRevision: oldest.applied_revision, eventIndex: oldest.event_index };
        if (wasHeadSync) headCursor = nextCursor;
        else cursor = nextCursor;
      }
      if (wasHeadSync) {
        const reachedTarget = targetForHead && page.some(row => compare(row, targetForHead) <= 0);
        if (reachedTarget || page.length < pageSize) {
          headSync = false;
          headCursor = null;
          headTarget = null;
          if (resyncAfterHead) {
            headSync = true;
            headTarget = cursor;
            resyncAfterHead = false;
          }
        }
      } else {
        hasMore = page.length === pageSize;
        if (observedRevision !== requestedObservedRevision) {
          headSync = true;
          headCursor = null;
          headTarget = previousCursor || cursor || { appliedRevision: Number.MAX_SAFE_INTEGER, eventIndex: 255 };
        }
      }
      limitReached = false;
      onPage(added, rows.slice(), { replaceWindow: shiftedWindow });
      onState(snapshot());
      return added;
    } catch (error) {
      if (requestedGeneration === generation) {
        thisError(error);
      }
      throw error;
    } finally {
      if (requestedGeneration === generation) {
        pending = false;
        onState(snapshot());
      }
    }
  }

  function thisError(failure) {
    error = true;
    onError(failure);
    onState(snapshot());
  }

  return { setRoom, observeRevision, loadMore, snapshot };
}

// Device wall clocks can be minutes ahead/behind the server. Until a server
// sample arrives, do not reject an otherwise legal bid or guess its deadline.
export function auctionClockEstimate(sample, monotonicNow) {
  if (!sample || !Number.isFinite(sample.serverNow) || !Number.isFinite(sample.receivedAt) ||
      !Number.isFinite(monotonicNow) || monotonicNow < sample.receivedAt) return NaN;
  return sample.serverNow + monotonicNow - sample.receivedAt;
}
export function shouldRequestAuctionClose(auction, estimatedNow, elapsedSinceObserved) {
  if (auction?.mode !== 'LIVE' || auction.stage !== 'BIDDING') return false;
  if (Number.isFinite(estimatedNow)) return estimatedNow >= auction.deadline;
  // The authoritative auction has a 90s maximum lifetime. Its server action
  // still checks the true deadline, so this is safe even without a clock reply.
  return Number.isFinite(elapsedSinceObserved) && elapsedSinceObserved >= 90000;
}

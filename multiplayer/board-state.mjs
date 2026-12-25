export function mapPlayerView(viewState, currentUserId) {
  if (!viewState || !Array.isArray(viewState.players) || !viewState.players.length ||
    !Number.isInteger(viewState.revision) || viewState.revision < 0 ||
    !Number.isInteger(viewState.round) || !viewState.config || typeof viewState.config !== 'object' ||
    !Number.isInteger(viewState.currentPlayerIndex) ||
    !['PRE_ROLL', 'ACTION_DECISION', 'POST_ROLL', 'DEBT_SETTLEMENT', 'RBI_WORKOUT', 'AUCTION', 'TRADE_RESPONSE', 'GAME_OVER'].includes(viewState.phase)) {
    throw new Error('Authoritative match view is invalid');
  }

  const players = viewState.players.slice().sort((a, b) => a.seat - b.seat);
  if (players.some((player, seat) => !Number.isInteger(player.seat) || player.seat !== seat ||
    typeof player.id !== 'string' || !Number.isFinite(player.cash) ||
    !Number.isInteger(player.position) || player.position < 0 || player.position >= 40)) {
    throw new Error('Authoritative player roster is invalid');
  }
  const playerIndexes = new Map(players.map((player, index) => [player.id, index]));
  const currentPlayerIndex = players.findIndex(player => player.id === currentUserId);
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

  return {
    revision: viewState.revision,
    round: viewState.round,
    phase: viewState.phase,
    currentPlayerIndex: viewState.currentPlayerIndex,
    currentUserIndex: currentPlayerIndex,
    players: players.map((player, id) => ({
      ...player,
      id,
      serverId: player.id,
      tokenTitle: ['शाही हाथी', 'स्वर्ण ताज', 'शाही रथ', 'केसरी शेर', 'राजसी मोर', 'शाही अश्व', 'समुद्री जहाज', 'रेल इंजन'][id],
      color: ['#DC2626', '#2563EB', '#059669', '#9333EA', '#D97706', '#DB2777', '#0D9488', '#4F46E5'][id],
      icon: ['fa-chess-knight', 'fa-crown', 'fa-chess-rook', 'fa-shield-halved', 'fa-feather-pointed', 'fa-horse-head', 'fa-ship', 'fa-train'][id],
      isAI: false
    })),
    ownership,
    lastDice: Array.isArray(viewState.lastDice) ? viewState.lastDice.slice() : [1, 1],
    doublesStreak: viewState.doublesStreak || 0,
    jackpotPot: viewState.jackpotPot,
    activeWorldEventId: viewState.activeWorldEvent?.id || null,
    inflationMultiplier: viewState.inflationMultiplier || 1,
    pendingBonusTurn: Boolean(viewState.pendingBonusTurn),
    pendingDebt: viewState.pendingDebt || null,
    pendingTradeOffer: null,
    auction: viewState.auction || null,
    ledger: Array.isArray(viewState.ledger) ? viewState.ledger : [],
    rollAuditLog: Array.isArray(viewState.rollAuditLog) ? viewState.rollAuditLog : [],
    config: viewState.config
  };
}

const ACTION_PHASES = {
  ROLL_DICE: 'PRE_ROLL',
  BUY_PROPERTY: 'ACTION_DECISION',
  END_TURN: 'POST_ROLL'
};

export function canSubmitBoardAction(actionType, view, userId, pending = false) {
  const requiredPhase = ACTION_PHASES[actionType];
  if (!requiredPhase || !view || pending || view.phase !== requiredPhase) return false;
  const activePlayer = view.players?.[view.currentPlayerIndex];
  const currentPlayer = view.players?.[view.currentUserIndex];
  return Boolean(activePlayer && currentPlayer &&
    activePlayer.serverId === userId && currentPlayer.serverId === userId);
}

export function turnStatus(view, userId, { pending = false, activity = '' } = {}) {
  const activePlayer = view?.players?.[view.currentPlayerIndex];
  const ownTurn = activePlayer?.serverId === userId;
  if (activity === 'rolling') return ownTurn ? 'Rolling Dice…' : 'Opponent Rolling Dice';
  if (activity === 'moving') return ownTurn ? 'Moving your token…' : 'Opponent Moving';
  if (pending) return 'Submitting action…';
  if (view?.phase === 'ACTION_DECISION') {
    return ownTurn ? 'Your Turn — Waiting for Your Decision' : "Waiting for Opponent's Decision";
  }
  if (view?.phase === 'GAME_OVER') return 'Match complete';
  return ownTurn ? 'Your Turn' : "Opponent's Turn";
}

function latestRollMarker(view) {
  const log = view?.rollAuditLog || [];
  const ids = log.map(entry => entry?.id).filter(Number.isSafeInteger);
  return ids.length ? Math.max(...ids) : log.length;
}

export function confirmedRollTransition(previous, next) {
  if (!previous || !next || next.revision !== previous.revision + 1 ||
    latestRollMarker(next) <= latestRollMarker(previous) ||
    !Array.isArray(next.lastDice) || next.lastDice.length !== 2) return null;

  const playerIndex = previous.currentPlayerIndex;
  const before = previous.players?.[playerIndex];
  const after = next.players?.find(player => player.serverId === before?.serverId);
  if (!before || !after) return null;

  const [first, second] = next.lastDice;
  const distance = (after.position - before.position + 40) % 40;
  const steps = first + second;
  return {
    playerIndex: next.players.indexOf(after),
    from: before.position,
    to: after.position,
    dice: next.lastDice.slice(),
    steps,
    animateMovement: distance === steps && distance > 0
  };
}

import {
  getCurrentUserId,
  readPlayerView,
  submitMatchAction,
  subscribeToPlayerView
} from './client.js';
import {
  canSubmitBoardAction,
  confirmedRollTransition,
  mapPlayerView,
  turnStatus
} from './board-state.mjs';

const roomId = new URL(location.href).searchParams.get('multiplayerRoom');
if (roomId) {
  const SUPPORTED_ACTIONS = new Set(['ROLL_DICE', 'BUY_PROPERTY', 'END_TURN']);
  const UNSUPPORTED_DIRECT_HANDLERS = [
    'handlePayBail', 'handlePassProperty', 'startPropertyAuction', 'submitSealedAuctionBid',
    'activatePowerCard', 'openTradeModal', 'executeTradeProposal', 'acceptTradeOffer',
    'rejectTradeOffer', 'handleBuildStructure', 'handleSellStructure', 'handleToggleMortgage',
    'handleRbiWorkoutSellStructure', 'handleRbiWorkoutMortgage', 'handleRbiWorkoutRescueLoan',
    'handleRbiWorkoutPayFee', 'handleRbiWorkoutDeclareInsolvency', 'useBusinessRescue',
    'completeDebtPayment', 'confirmBankruptcy', 'openDebtModal', 'openSetupModal',
    'startNewVyapariGame', 'saveGameNow', 'resumeSavedGame', 'startFreshGameFromResumePrompt',
    'setSetupPlayerCount', 'setSetupStartingCash', 'toggleJailRentRule',
    'toggleEliminationRule', 'toggleSlotAI', 'executeVandeBharatMove'
  ];
  const GAMEPLAY_HANDLER = /^(?:handle(?!RollDice$|BuyProperty$|EndTurn$)|activatePowerCard|useBusinessRescue|openTradeModal|openDebtModal|openSetupModal|startNewVyapariGame|saveGameNow|resumeSavedGame|startFreshGameFromResumePrompt|setSetup|toggleJailRentRule|toggleEliminationRule|toggleSlotAI|executeTradeProposal|acceptTradeOffer|rejectTradeOffer|completeDebtPayment|confirmBankruptcy|startPropertyAuction|submitSealedAuctionBid|usePowerCard|(?:build|sell|mortgage|rescue|license|workout|worldEvent|trade|auction|bankrupt)[A-Z])/;
  const SUPPORTED_HANDLER_ACTION = {
    handleRollDice: 'ROLL_DICE',
    handleBuyProperty: 'BUY_PROPERTY',
    handleEndTurn: 'END_TURN'
  };
  let revision = -1;
  let userId;
  let busy = false;
  let visualBusy = false;
  let visualActivity = '';
  let rollingStartedAt = 0;
  let visualGeneration = 0;
  let unsubscribe;
  let recoveryTimer;
  let recoveryPromise;
  let hasConnectedRealtime = false;
  let stickyError = '';
  let currentView;
  window.__royalMultiplayerActive = true;

  const panel = document.createElement('aside');
  panel.id = 'royalMultiplayerStatus';
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  Object.assign(panel.style, {
    position: 'fixed',
    zIndex: '10000',
    top: '12px',
    left: '50%',
    transform: 'translateX(-50%)',
    width: 'min(94vw, 760px)',
    padding: '10px 14px',
    border: '1px solid #c9a45c',
    borderRadius: '12px',
    background: '#111827f2',
    color: '#f7e5bd',
    font: '600 14px system-ui',
    boxShadow: '0 8px 28px #0008'
  });
  document.body.append(panel);

  const setStatus = (message, error = false, clearError = false) => {
    if (clearError) stickyError = '';
    if (error) stickyError = message;
    if (stickyError) {
      message = stickyError;
      error = true;
    }
    panel.textContent = message;
    panel.style.borderColor = error ? '#fb7185' : '#c9a45c';
    panel.dataset.error = String(error);
  };

  const showUnsupported = action => {
    setStatus(`${action} is not available in this multiplayer prototype. No game state was changed.`, true);
  };

  function handlerName(element) {
    const handler = element.getAttribute('onclick') || '';
    return handler.match(/^\s*([A-Za-z_$][\w$]*)\s*\(/)?.[1] || '';
  }

  function isGameplayHandler(name) {
    return GAMEPLAY_HANDLER.test(name);
  }

  function lockButton(button, enabled, message = '') {
    if (!button.hasAttribute('data-royal-original-title')) {
      button.dataset.royalOriginalTitle = button.getAttribute('title') || '';
    }
    button.disabled = !enabled;
    button.classList.toggle('royal-multiplayer-disabled', !enabled);
    button.setAttribute('aria-disabled', String(!enabled));
    if (!enabled && message) button.title = message;
    else if (button.hasAttribute('data-royal-original-title')) {
      const originalTitle = button.dataset.royalOriginalTitle;
      if (originalTitle) button.title = originalTitle;
      else button.removeAttribute('title');
    }
  }

  function blockUnsupportedDirectHandlers() {
    const names = new Set(UNSUPPORTED_DIRECT_HANDLERS);
    document.querySelectorAll('[onclick]').forEach(element => {
      const name = handlerName(element);
      if (isGameplayHandler(name)) names.add(name);
    });
    for (const name of names) {
      const original = window[name];
      if (typeof original !== 'function' || original.__royalMultiplayerGuarded) continue;
      const blocked = () => showUnsupported(name);
      Object.defineProperty(blocked, '__royalMultiplayerGuarded', { value: true });
      window[name] = blocked;
    }
  }

  function actionAllowed(actionType, pending = busy || visualBusy) {
    if (!canSubmitBoardAction(actionType, currentView, userId, pending)) return false;
    if (actionType !== 'BUY_PROPERTY') return true;
    const player = currentView.players[currentView.currentPlayerIndex];
    const space = window.royalBoardSpace(player.position);
    return Boolean(space && !currentView.ownership[space.id] && player.cash >= space.price);
  }

  function renderStatus(clearError = false) {
    if (!currentView) {
      setStatus('Connecting to authoritative match…', false, clearError);
      return;
    }
    const owner = currentView.players[currentView.currentUserIndex]?.name || 'Player';
    const base = turnStatus(currentView, userId, {
      pending: busy,
      activity: visualActivity
    });
    let detail = '';
    if (currentView.phase === 'ACTION_DECISION') {
      detail = currentView.currentUserIndex === currentView.currentPlayerIndex
        ? ' · You may buy; sealed auction is unavailable'
        : '';
    } else if (!['PRE_ROLL', 'POST_ROLL', 'GAME_OVER'].includes(currentView.phase)) {
      detail = ` · ${currentView.phase} is unsupported; the match is safely paused`;
    }
    setStatus(`Online match · ${owner} · ${base} · revision ${revision}${detail}`, false, clearError);
  }

  function updateControls(mapped) {
    const roll = document.getElementById('rollDiceBtn');
    const end = document.getElementById('endTurnBtn');
    if (roll) lockButton(roll, actionAllowed('ROLL_DICE'), 'Only the active player may roll before their turn action.');
    if (end) lockButton(end, actionAllowed('END_TURN'), 'Only the active player may end a completed turn.');

    const canBuy = actionAllowed('BUY_PROPERTY');
    document.querySelectorAll('button[onclick]').forEach(button => {
      const name = handlerName(button);
      if (name === 'handleBuyProperty') {
        lockButton(button, canBuy, 'Property purchase is available only to the active player in the purchase phase.');
      } else if (isGameplayHandler(name) && !SUPPORTED_HANDLER_ACTION[name]) {
        lockButton(button, false, 'This action is not available in the multiplayer prototype.');
      }
    });
  }

  async function animateConfirmedRoll(plan, nextView, startedAt, generation) {
    const remaining = Math.max(0, 460 - (Date.now() - startedAt));
    if (remaining) await new Promise(resolve => setTimeout(resolve, remaining));
    if (generation !== visualGeneration) return;

    window.royalFinishMultiplayerRoll(plan.dice, nextView.revision);
    visualActivity = '';
    if (plan.animateMovement) {
      visualBusy = true;
      visualActivity = 'moving';
      renderStatus();
      await window.royalAnimateMultiplayerMovement(plan.playerIndex, plan.from, plan.steps);
    }
    if (generation !== visualGeneration) return;
    visualBusy = false;
    visualActivity = '';
    updateControls(currentView);
    renderStatus();
  }

  function applyView(row, clearError = false) {
    if (clearError) stickyError = '';
    if (!row || !Number.isSafeInteger(row.revision) || row.revision <= revision) {
      if (clearError && currentView) renderStatus(true);
      return;
    }
    const mapped = mapPlayerView(row.view_state, userId);
    if (mapped.revision !== row.revision) throw new Error('Player view revision mismatch');
    const previous = currentView;
    const transition = confirmedRollTransition(previous, mapped);
    revision = row.revision;
    currentView = mapped;
    window.royalStartMultiplayerBoard(mapped);

    if (transition) {
      const startedAt = rollingStartedAt || Date.now();
      if (!rollingStartedAt) window.royalBeginMultiplayerRoll();
      rollingStartedAt = 0;
      visualGeneration += 1;
      visualBusy = true;
      visualActivity = 'rolling';
      void animateConfirmedRoll(transition, mapped, startedAt, visualGeneration);
    } else if (rollingStartedAt) {
      visualGeneration += 1;
      rollingStartedAt = 0;
      visualBusy = false;
      visualActivity = '';
      window.royalFinishMultiplayerRoll(mapped.lastDice, mapped.revision);
    } else {
      window.royalFinishMultiplayerRoll(mapped.lastDice, mapped.revision);
    }

    updateControls(mapped);
    renderStatus(clearError);
  }

  function recover(clearError = false) {
    if (recoveryPromise) return recoveryPromise;
    recoveryPromise = (async () => {
      try {
        const row = await readPlayerView(roomId);
        applyView(row, clearError);
      } catch (error) {
        setStatus(`Match recovery failed: ${error.message}. Retry when connected.`, true);
      } finally {
        recoveryPromise = null;
      }
    })();
    return recoveryPromise;
  }

  async function dispatch(actionType) {
    if (!SUPPORTED_ACTIONS.has(actionType)) {
      showUnsupported(actionType);
      return;
    }
    if (busy || revision < 0) return;
    if (!actionAllowed(actionType)) {
      renderStatus();
      return;
    }

    busy = true;
    const expectedRevision = revision;
    if (actionType === 'ROLL_DICE') {
      rollingStartedAt = Date.now();
      visualActivity = 'rolling';
      window.royalBeginMultiplayerRoll();
    }
    updateControls(currentView);
    renderStatus();
    try {
      await submitMatchAction(roomId, {
        actionId: crypto.randomUUID(),
        expectedRevision,
        actionType,
        payload: {}
      });
      if (revision <= expectedRevision) await recover(true);
      else renderStatus(true);
    } catch (error) {
      setStatus(`Action was not confirmed: ${error.message}. Match state is being recovered.`, true);
      if (actionType === 'ROLL_DICE') {
        visualGeneration += 1;
        rollingStartedAt = 0;
        visualActivity = '';
        window.royalFinishMultiplayerRoll(currentView.lastDice, currentView.revision);
      }
      await recover();
    } finally {
      busy = false;
      if (currentView) updateControls(currentView);
      renderStatus();
    }
  }

  function lockGameplayControls() {
    document.querySelectorAll('button[onclick]').forEach(button => {
      const name = handlerName(button);
      if (name === 'handleRollDice' || name === 'handleBuyProperty' || name === 'handleEndTurn' ||
        isGameplayHandler(name)) {
        lockButton(button, false, 'Waiting for authoritative match permissions.');
      }
    });
  }

  blockUnsupportedDirectHandlers();
  lockGameplayControls();
  const controlObserver = new MutationObserver(() => {
    if (currentView) updateControls(currentView);
  });
  controlObserver.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('button, [onclick]')
      : null;
    if (!target) return;
    const name = handlerName(target);
    const actionType = SUPPORTED_HANDLER_ACTION[name];
    if (actionType) {
      event.preventDefault();
      event.stopImmediatePropagation();
      void dispatch(actionType);
      return;
    }
    if (isGameplayHandler(name)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showUnsupported(name || 'This action');
    }
  }, true);

  document.addEventListener('keydown', event => {
    const target = event.target;
    if (target?.closest?.('input, select, textarea, button, a, [role="button"], [contenteditable="true"]')) return;
    if ([
      'setupModal', 'deedModal', 'auctionModal', 'tradeModal', 'tradeResponseModal',
      'luckFortuneModal', 'rulesModal', 'debtModal', 'fairnessModal',
      'ledgerModal', 'rbiAuditModal', 'rbiWorkoutModal', 'powerCardTargetModal', 'victoryModal'
    ].some(id => {
      const modal = document.getElementById(id);
      return modal && !modal.classList.contains('hidden');
    })) return;
    let actionType = '';
    if (event.code === 'Space') actionType = 'ROLL_DICE';
    else if (event.key === 'Enter' || event.key === 'e' || event.key === 'E') actionType = 'END_TURN';
    else if (event.key === 'b' || event.key === 'B') actionType = 'BUY_PROPERTY';
    else if (event.key === 't' || event.key === 'T') actionType = 'UNSUPPORTED_TRADE';
    if (!actionType) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (actionType === 'UNSUPPORTED_TRADE') showUnsupported('Player trading');
    else void dispatch(actionType);
  }, true);

  window.royalMultiplayerRequest = actionType => void dispatch(actionType);
  window.royalMultiplayerUnsupported = showUnsupported;
  window.addEventListener('online', () => void recover());
  window.addEventListener('offline', () => setStatus('Network disconnected. Match state is preserved for recovery.', true));
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void recover();
  });

  const initializeMatch = async () => {
    try {
      userId = await getCurrentUserId();
      unsubscribe = await subscribeToPlayerView(roomId, row => {
        try {
          applyView(row);
        } catch (error) {
          setStatus(`Invalid match update: ${error.message}`, true);
        }
      }, status => {
        if (status === 'SUBSCRIBED') {
          if (hasConnectedRealtime) void recover();
          hasConnectedRealtime = true;
        }
        else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
          setStatus('Realtime interrupted. Reconnecting to the match…', true);
          clearTimeout(recoveryTimer);
          recoveryTimer = setTimeout(() => void recover(), 1500);
        }
      });
      await recover();
    } catch (error) {
      setStatus(`Could not restore multiplayer match: ${error.message}`, true);
    }
  };
  if (document.readyState === 'complete') void initializeMatch();
  else window.addEventListener('load', initializeMatch, { once: true });
  window.addEventListener('pagehide', () => {
    clearTimeout(recoveryTimer);
    controlObserver.disconnect();
    if (unsubscribe) unsubscribe();
  }, { once: true });
}

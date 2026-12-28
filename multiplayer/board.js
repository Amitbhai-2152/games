import {
  advanceAiTurn,
  heartbeat,
  getCurrentUserId,
  readMatchHistoryPage,
  readAuctionClock,
  readPlayerView,
  registerRecoveryCode, readSeatRoster, requestTemporaryAi, resumeHumanSeat,
  sendManualDialogue,
  submitMatchAction,
  subscribeToPlayerView
} from './client.js';
import {
  canSubmitBoardAction,
  confirmedRollTransition,
  createAiAdvanceController,
  createMatchHistoryController,
  historyControlState,
  mapPlayerView,
  powerCardPermission,
  auctionClockEstimate, shouldRequestAuctionClose
} from './board-state.mjs';
import { collectPresentationEvents, collectPresentationSnapshot, createConfirmedRollPresenter, createMultiplayerBroadcastHistory, createPresentationEventGate, createWorkflowDismissalTracker, createAuctionRevealController, withTimeout } from './presentation-events.mjs';
import { createRecoveryCode, stablePlayerId, copyRecoveryCode, selectRecoveryCode, recoveryRegistrationMessage, createRecoveryRegistrationStore } from './seat-recovery.mjs';
import { createManualDialogueReceiver, createMemeEchoGate } from './manual-dialogue.mjs';

const roomId = new URL(location.href).searchParams.get('multiplayerRoom');
if (roomId) {
  window.__royalAuthoritativeRoomId = roomId;
  const ACTIONS = new Set([
    'ROLL_DICE', 'BUY_PROPERTY', 'PASS_PROPERTY', 'BUILD_STRUCTURE', 'SELL_STRUCTURE',
    'TOGGLE_MORTGAGE', 'PAY_BAIL', 'USE_RESCUE_LOAN', 'COMPLETE_DEBT_PAYMENT',
    'DECLARE_BANKRUPTCY', 'CONFIRM_BANKRUPTCY', 'PAY_RBI_LICENSE',
    'DECLARE_RBI_INSOLVENCY', 'FINALIZE_RBI_AUDIT', 'USE_RENT_SHIELD', 'USE_IT_RAID',
    'USE_VANDE_BHARAT', 'USE_MAGNET_TRAP', 'AUCTION_SEALED_BID', 'AUCTION_BID', 'AUCTION_WITHDRAW', 'AUCTION_CLOSE', 'PROPOSE_TRADE',
    'ACCEPT_TRADE', 'REJECT_TRADE', 'END_TURN'
  ]);
  const HANDLER_ACTIONS = {
    handleRollDice: 'ROLL_DICE',
    handleBuyProperty: 'BUY_PROPERTY',
    handleEndTurn: 'END_TURN',
    handlePassProperty: 'PASS_PROPERTY',
    handleBuildStructure: 'BUILD_STRUCTURE',
    handleSellStructure: 'SELL_STRUCTURE',
    handleToggleMortgage: 'TOGGLE_MORTGAGE',
    handleRbiWorkoutSellStructure: 'SELL_STRUCTURE',
    handleRbiWorkoutMortgage: 'TOGGLE_MORTGAGE',
    handlePayBail: 'PAY_BAIL',
    handleRbiWorkoutRescueLoan: 'USE_RESCUE_LOAN',
    useBusinessRescue: 'USE_RESCUE_LOAN',
    completeDebtPayment: 'COMPLETE_DEBT_PAYMENT',
    confirmBankruptcy: 'CONFIRM_BANKRUPTCY',
    handleRbiWorkoutPayFee: 'PAY_RBI_LICENSE',
    handleRbiWorkoutDeclareInsolvency: 'DECLARE_RBI_INSOLVENCY',
    closeRbiAuditModal: 'FINALIZE_RBI_AUDIT',
    acceptTradeOffer: 'ACCEPT_TRADE',
    rejectTradeOffer: 'REJECT_TRADE',
    submitSealedAuctionBid: 'AUCTION_SEALED_BID',
    submitLiveAuctionBid: 'AUCTION_BID',
    withdrawLiveAuction: 'AUCTION_WITHDRAW',
    executeTradeProposal: 'PROPOSE_TRADE',
    executeVandeBharatMove: 'USE_VANDE_BHARAT'
  };
  const BLOCKED_HANDLERS = [
    'openSetupModal', 'startNewVyapariGame', 'saveGameNow', 'resumeSavedGame',
    'startFreshGameFromResumePrompt', 'setSetupPlayerCount', 'setSetupStartingCash',
    'toggleJailRentRule', 'toggleEliminationRule', 'toggleSlotAI', 'startPropertyAuction',
    'resolveSealedAuctionBids', 'finalizeSealedAuction', 'startLivePropertyAuction', 'advanceLocalAuction', 'finishLocalLiveAuction'
  ];
  const GAMEPLAY_HANDLER = /^(?:handle(?!RollDice$|BuyProperty$|EndTurn$|PassProperty$|BuildStructure$|SellStructure$|ToggleMortgage$|PayBail$|RbiWorkout)|activatePowerCard|useBusinessRescue|executeTradeProposal|acceptTradeOffer|rejectTradeOffer|completeDebtPayment|confirmBankruptcy|submitSealedAuctionBid|executeVandeBharatMove|closeRbiAuditModal|(?:build|sell|mortgage|rescue|license|workout|worldEvent|trade|auction|bankrupt)[A-Z])/;
  const SUPPORTED_HANDLER_NAMES = new Set(Object.keys(HANDLER_ACTIONS).concat(['activatePowerCard']));

  let revision = -1;
  const acceptPresentationEvent = createPresentationEventGate(256);
  const broadcastHistory = createMultiplayerBroadcastHistory(100);
  broadcastHistory.setMatch(roomId);
  let workflowStorage;
  try { workflowStorage = window.sessionStorage; } catch { workflowStorage = null; }
  const auctionDismissals = createWorkflowDismissalTracker(workflowStorage, `royal-auction-dismissed:${roomId}`, 100);
  window.__royalBroadcastHistory = broadcastHistory;
  window.__royalResetPresentationEventGate = () => acceptPresentationEvent.reset();
  const memeEchoGate = createMemeEchoGate();
  const receiveManualDialogue = createManualDialogueReceiver({
    roomId,
    isSuppressed: event => window.__royalCinematicActive === true || currentView?.phase === 'GAME_OVER' || memeEchoGate.consume(event, userId),
    render: (dialogueId, senderName) => window.royalPlayManualDialogue?.(dialogueId, senderName)
  });
  const confirmedRollPresenter = createConfirmedRollPresenter({
    begin: () => window.royalBeginMultiplayerRoll(),
    finish: (dice, confirmedRevision, rollId) => window.royalFinishMultiplayerRoll(dice, confirmedRevision, rollId),
    stop: () => window.royalCancelMultiplayerRoll(),
    apply: (dice, confirmedRevision, rollId, options) => window.royalFinishMultiplayerRoll(
      dice, confirmedRevision, rollId, options
    ),
    onPending: () => window.royalMarkMultiplayerRollPending?.()
  });
  let userId;
  let busy = false;
  let recoveryRequired = true;
  let minimumConfirmedRevision = -1;
  let renderIncomplete = false;
  let disposed = false;
  let initializationPromise;
  let subscriptionGeneration = 0;
  let heartbeatPending = false;
  let realtimeHealthy = false;
  let visualBusy = false;
  let visualActivity = '';
  let rollingStartedAt = 0;
  let visualGeneration = 0;
  let aiController;
  let unsubscribe;
  let recoveryTimer;
  let heartbeatTimer;
  let lastAuctionExpiryAttempt = 0;
  let liveClockKey = '';
  let liveClockSample = null;
  let nextClockSync = 0;
  let clockRequestPending = false;
  let auctionObservedAt = 0;
  window.royalLiveAuctionNow = () => auctionClockEstimate(liveClockSample, performance.now());
  const liveAuctionTimer = setInterval(() => {
    const a = currentView?.auction;
    if (currentView?.phase !== 'AUCTION' || a?.mode !== 'LIVE' || a.stage !== 'BIDDING') return;
    if (liveClockKey !== a.workflowId) {
      liveClockKey = a.workflowId;
      auctionObservedAt = performance.now();
      liveClockSample = null;
      nextClockSync = 0;
      lastAuctionExpiryAttempt = 0;
    }
    const mono = performance.now();
    if (!clockRequestPending && mono >= nextClockSync) {
      clockRequestPending = true;
      nextClockSync = mono + 15000;
      const key = liveClockKey;
      void withTimeout(readAuctionClock(roomId), 5000, 'Auction clock unavailable').then(serverNow => {
        if (currentView?.auction?.workflowId !== key) return;
        const receivedAt = performance.now();
        // The server stamps its reply after authentication. Request latency is not
        // symmetric: adding half the RTT can disable bids before the real deadline.
        liveClockSample = { serverNow, receivedAt };
        if (currentView) { window.renderLiveAuction?.(); updateControls(currentView); }
      }).catch(() => { nextClockSync = performance.now() + 5000; })
        .finally(() => { clockRequestPending = false; });
    }
    window.royalUpdateLiveAuctionClock?.();
    if (shouldRequestAuctionClose(a, window.royalLiveAuctionNow(), mono - auctionObservedAt) && !busy && mono - lastAuctionExpiryAttempt >= 3000) {
      lastAuctionExpiryAttempt = mono;
      void dispatch('AUCTION_CLOSE', { workflowId: a.workflowId });
    }
  }, 500);
  let recoveryPromise;
  let recoveryAttempts = 0;
  let stickyError = '';
  let currentView;
  const auctionReveal = createAuctionRevealController({
    dismissals: auctionDismissals,
    show: () => window.royalShowAuctionResults(),
    hide: () => document.getElementById('auctionModal')?.classList.add('hidden')
  });
  const historyButtons = [];
  function syncHistoryButtons(snapshot) {
    const state = historyControlState(snapshot);
    for (const button of historyButtons) {
      button.disabled = state.disabled;
      button.textContent = state.label;
    }
  }
  const historyController = createMatchHistoryController({
    loadPage: readMatchHistoryPage,
    onError: error => setStatus(`History could not be loaded: ${error.message}. Retry when connected.`, true),
    onState: syncHistoryButtons,
    onPage: (added, rows, meta) => {
      if (meta.replaceWindow) window.royalAppendMultiplayerHistory?.(rows, true);
      else if (added.length) window.royalAppendMultiplayerHistory?.(added);
    }
  });
  historyController.setRoom(roomId);
  function historyButton(containerId) {
    const container = document.getElementById(containerId);
    if (!container || container.parentElement.querySelector('[data-royal-history-button]')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.royalHistoryButton = 'true';
    button.className = 'mt-2 px-3 py-1 rounded-lg border border-teal-400/50 text-teal-200 text-xs font-bold';
    button.addEventListener('click', () => {
      void historyController.loadMore().catch(() => {});
    });
    container.parentElement.append(button);
    historyButtons.push(button);
    syncHistoryButtons(historyController.snapshot());
  }
  historyButton('ledgerTransactionsContainer');
  historyButton('cryptoRollHistoryTable');
  window.__royalMultiplayerActive = true;

  const panel = document.createElement('aside');
  panel.id = 'royalMultiplayerNotice';
  panel.hidden = true;
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.setAttribute('aria-atomic', 'true');
  panel.setAttribute('aria-label', 'Multiplayer connection notice');
  Object.assign(panel.style, {
    position: 'fixed',
    zIndex: '10000',
    top: 'max(12px, env(safe-area-inset-top))',
    right: 'max(12px, env(safe-area-inset-right))',
    width: 'min(94vw, 320px)',
    maxHeight: '12vh',
    overflow: 'hidden',
    padding: '7px 10px',
    border: '1px solid #c9a45c',
    borderRadius: '12px',
    background: '#111827f2',
    color: '#f7e5bd',
    font: '600 12px system-ui',
    boxShadow: '0 8px 28px #0008',
    pointerEvents: 'none'
  });
  document.body.append(panel);
  const reconnectButton = document.createElement('button');
  reconnectButton.id = 'royalReconnectMatch';
  reconnectButton.type = 'button';
  reconnectButton.textContent = 'रीकनेक्ट करें';
  reconnectButton.hidden = true;
  Object.assign(reconnectButton.style, {
    position: 'fixed', zIndex: '10001', top: 'max(12px, env(safe-area-inset-top))',
    left: 'max(12px, env(safe-area-inset-left))', minHeight: '44px',
    padding: '8px 14px', borderRadius: '10px', background: '#143c4a',
    border: '1px solid #67e8f9', color: '#fff', font: 'bold 13px system-ui'
  });
  // Keep recovery navigation beside Reconnect, even when the match cannot render.
  const recoveryShortcut=document.createElement('a');
  recoveryShortcut.id='royalRecoverWithCode';
  recoveryShortcut.href=new URL('./multiplayer/index.html?recover=1',location.href).href;
  recoveryShortcut.textContent='रिकवरी कोड से लौटें';
  recoveryShortcut.hidden=true;
  Object.assign(recoveryShortcut.style,{
    position:'fixed',zIndex:'10001',top:'calc(max(12px, env(safe-area-inset-top)) + 50px)',
    left:'max(12px, env(safe-area-inset-left))',minHeight:'44px',maxWidth:'calc(100vw - 24px)',
    padding:'10px 14px',borderRadius:'10px',background:'#143c4a',border:'1px solid #67e8f9',
    color:'#fff',font:'bold 13px system-ui',textDecoration:'none'
  });
  document.body.append(reconnectButton,recoveryShortcut);
  function requireRecovery() {
    recoveryRequired = true;
    reconnectButton.hidden = false;
    recoveryShortcut.hidden = false;
    if (currentView) {
      try { updateControls(currentView); } catch (error) { console.warn('Could not refresh disabled controls', error); }
    }
  }
  function confirmedRecovery() {
    if (renderIncomplete || revision < minimumConfirmedRevision) return false;
    recoveryRequired = false;
    reconnectButton.hidden = realtimeHealthy;
    recoveryShortcut.hidden = true;
    return true;
  }
  let statusNoticeTimer = null;

  const setStatus = (message, error = false, clearError = false) => {
    if (clearError) {
      panel.style.pointerEvents = 'none';
      stickyError = '';
      clearTimeout(statusNoticeTimer);
      statusNoticeTimer = null;
      panel.hidden = true;
      panel.textContent = '';
    }
    if (!error || stickyError === message) return;
    stickyError = message;
    panel.textContent = message;
    panel.style.borderColor = '#fb7185';
    panel.dataset.error = 'true';
    panel.hidden = false;
    clearTimeout(statusNoticeTimer);
    statusNoticeTimer = setTimeout(() => {
      panel.hidden = true;
      panel.textContent = '';
      stickyError = '';
      statusNoticeTimer = null;
    }, 8000);
  };

  const setConnectionStatus = (message = '') => {
    if (stickyError) return;
    clearTimeout(statusNoticeTimer);
    statusNoticeTimer = null;
    panel.textContent = message;
    panel.style.borderColor = '#38bdf8';
    delete panel.dataset.error;
    panel.hidden = !message;
  };

  const showUnsupported = action => {
    setStatus(`${action} is not available in this multiplayer match. No game state was changed.`, true);
  };

  function handlerName(element) {
    const handler = element.getAttribute('onclick') || '';
    return handler.match(/^\s*([A-Za-z_$][\w$]*)\s*\(/)?.[1] || '';
  }

  function isGameplayHandler(name) {
    return GAMEPLAY_HANDLER.test(name);
  }

  const serverManagedButtonIds = new Set(['rollDiceBtn', 'endTurnBtn', 'auctionSubmitBidButton', 'auctionPassBidButton', 'liveAuctionBidButton', 'liveAuctionOutButton']);

  // The reusable auction buttons are enabled/disabled by the active workflow,
  // not a permanent property-specific restriction from a previous render.
  function lockButton(button, enabled, message = '') {
    if (!button.hasAttribute('data-royal-rule-disabled')) {
      button.dataset.royalRuleDisabled = String(!serverManagedButtonIds.has(button.id) && !/^activatePowerCard\s*\(/.test(button.getAttribute('onclick') || '') && button.disabled);
    }
    if (!button.hasAttribute('data-royal-original-title')) {
      button.dataset.royalOriginalTitle = button.getAttribute('title') || '';
    }
    enabled = enabled && button.dataset.royalRuleDisabled !== 'true';
    if (button.disabled !== !enabled) button.disabled = !enabled;
    if (button.classList.contains('royal-multiplayer-disabled') !== !enabled) button.classList.toggle('royal-multiplayer-disabled', !enabled);
    if (button.getAttribute('aria-disabled') !== String(!enabled)) button.setAttribute('aria-disabled', String(!enabled));
    const title = !enabled && message ? message : button.dataset.royalOriginalTitle;
    if (title && button.getAttribute('title') !== title) button.title = title;
    else if (!title && button.hasAttribute('title')) button.removeAttribute('title');
  }

  function ownPlayer() {
    return currentView?.players[currentView.currentUserIndex];
  }

  const powerCardTypeByAction = {
    USE_RENT_SHIELD: 'RENT_SHIELD',
    USE_IT_RAID: 'IT_RAID',
    USE_VANDE_BHARAT: 'VANDE_BHARAT',
    USE_MAGNET_TRAP: 'MAGNET_TRAP'
  };

  window.royalMultiplayerPowerCardPermission = (cardIndex, cardType) =>
    powerCardPermission(cardIndex, cardType, currentView, userId, false);

  function actionAllowed(actionType, payload = {}, pending = busy) {
    if (disposed || recoveryRequired || renderIncomplete || !canSubmitBoardAction(actionType, currentView, userId, pending)) return false;
    const player = ownPlayer();
    if (!player) return false;

    if (actionType === 'AUCTION_BID' || actionType === 'AUCTION_WITHDRAW') {
      const a = currentView.auction;
      if (window.royalLiveAuctionNow() >= a.deadline) return false;
      if (actionType === 'AUCTION_BID' && player.cash < (a.leaderId === null ? a.minimumBid : a.highestBid + a.increment)) return false;
    }
    if (actionType === 'BUY_PROPERTY') {
      const space = window.royalBoardSpace(player.position);
      return Boolean(space && !currentView.ownership[space.id] && player.cash >= space.price);
    }
    if (actionType === 'USE_RENT_SHIELD' || actionType === 'USE_IT_RAID' ||
      actionType === 'USE_VANDE_BHARAT' || actionType === 'USE_MAGNET_TRAP') {
      return powerCardPermission(payload.cardIndex, powerCardTypeByAction[actionType], currentView, userId, pending).allowed;
    }
    return true;
  }

  function actionPayload(actionType, args = []) {
    const payload = {};
    switch (actionType) {
      case 'BUILD_STRUCTURE':
      case 'SELL_STRUCTURE':
      case 'TOGGLE_MORTGAGE':
        payload.spaceId = Number(args[0]);
        break;
      case 'AUCTION_BID':
      case 'AUCTION_WITHDRAW':
      case 'AUCTION_CLOSE': {
        payload.workflowId = currentView.auction.workflowId;
        if (actionType === 'AUCTION_BID') {
          const input = document.getElementById('liveAuctionBidInput');
          if (!input?.value.trim()) throw new Error('अपनी बोली लिखें।');
          payload.bid = Number(input.value);
          const a = currentView.auction;
          const minimum = a.leaderId === null ? a.minimumBid : a.highestBid + a.increment;
          if (!Number.isSafeInteger(payload.bid) || payload.bid < minimum || payload.bid > ownPlayer().cash) throw new Error('बोली वर्तमान न्यूनतम राशि और उपलब्ध नकदी के बीच होनी चाहिए।');
        }
        break;
      }
      case 'AUCTION_SEALED_BID': {
        const forcedBid = args[0];
        const input = document.getElementById('auctionBidInput');
        if (forcedBid === 0) payload.bid = 0;
        else if (forcedBid !== undefined && forcedBid !== null) payload.bid = Number(forcedBid);
        else if (input?.value.trim() !== '') payload.bid = Number(input.value);
        else throw new Error('Enter your private bid or choose pass.');
        break;
      }
      case 'PROPOSE_TRADE': {
        const readValue = id => document.getElementById(id)?.value ?? '';
        const recipientIndex = Number(readValue('tradePartnerSelect'));
        const recipient = currentView.players[recipientIndex];
        if (!recipient) throw new Error('Choose an active trade partner.');
        const offered = readValue('tradeOfferPropSelect');
        const requested = readValue('tradeRequestPropSelect');
        payload.recipientId = recipient.serverId;
        payload.offerCash = Number(readValue('tradeOfferCashInput'));
        payload.requestCash = Number(readValue('tradeRequestCashInput'));
        payload.offerPropId = offered === '' ? null : Number(offered);
        payload.requestPropId = requested === '' ? null : Number(requested);
        break;
      }
      case 'USE_RENT_SHIELD':
      case 'USE_IT_RAID':
      case 'USE_VANDE_BHARAT':
      case 'USE_MAGNET_TRAP':
        payload.cardIndex = Number(args[0]);
        if (actionType === 'USE_VANDE_BHARAT' && args[1] !== undefined) {
          payload.targetSpaceId = Number(args[1]);
        }
        if (actionType === 'USE_MAGNET_TRAP') {
          const target = currentView.players
            .filter(player => !player.bankrupt && player.serverId !== (currentView.stablePlayerId ?? userId) && !player.inJail && player.cash >= 200)
            .sort((a, b) => b.cash - a.cash)[0];
          if (!target) throw new Error('No eligible opponent for this card.');
          payload.victimId = target.serverId;
        }
        break;
      case 'CONFIRM_BANKRUPTCY':
        payload.confirm = true;
        break;
      default:
        break;
    }
    return payload;
  }

  async function dispatch(actionType, payload = {}) {
    if (!ACTIONS.has(actionType)) {
      showUnsupported(actionType);
      return;
    }
    if (busy || revision < 0) return;
    if (!actionAllowed(actionType, payload)) {
      renderStatus();
      return;
    }

    busy = true;
    const expectedRevision = revision;
    try {
      if (actionType === 'ROLL_DICE') {
        // A new legal roll must not inherit a preceding presentation.
        cancelCosmeticRoll();
        rollingStartedAt = Date.now();
        visualActivity = 'rolling';
        confirmedRollPresenter.begin();
      }
      updateControls(currentView);
      renderStatus();
      const liveAction = ['AUCTION_BID', 'AUCTION_WITHDRAW', 'AUCTION_CLOSE'].includes(actionType);
      if (liveAction) {
        for (let attempt = 0; attempt < 3; attempt++) {
          const attemptedRevision = revision;
          try {
            const result = await withTimeout(submitMatchAction(roomId, { actionId: crypto.randomUUID(),
              expectedRevision: attemptedRevision, actionType, payload }), 10000, 'Auction request timed out');
            if (Number.isSafeInteger(result?.revision)) minimumConfirmedRevision = Math.max(minimumConfirmedRevision, result.revision);
            break;
          } catch (error) {
            await recover();
            const a = currentView?.auction;
            if (a?.workflowId !== payload.workflowId || a.stage !== 'BIDDING') break;
            const own = currentView.currentUserIndex;
            if (actionType === 'AUCTION_BID' && a.bids[own] === payload.bid) break;
            if (actionType === 'AUCTION_WITHDRAW' && a.withdrawn.includes(own)) break;
            if (attempt === 2 || revision <= attemptedRevision || !actionAllowed(actionType, payload, false)) throw error;
            if (actionType === 'AUCTION_BID' && payload.bid < (a.leaderId === null ? a.minimumBid : a.highestBid + a.increment)) {
              throw new Error('नई ऊँची बोली आ गई है। नई राशि देखकर फिर बोली लगाएँ।');
            }
          }
        }
      } else {
        const request = submitMatchAction(roomId, { actionId: crypto.randomUUID(), expectedRevision, actionType, payload });
        const result = actionType === 'ROLL_DICE'
          ? await withTimeout(request, 12000, 'Dice request timed out')
          : await withTimeout(request, 12000, 'Match action timed out');
        if (Number.isSafeInteger(result?.revision)) minimumConfirmedRevision = Math.max(minimumConfirmedRevision, result.revision);
      }
      if (revision <= expectedRevision || revision < minimumConfirmedRevision || renderIncomplete) {
        requireRecovery();
        await recover(true);
      }
      else renderStatus(true);
    } catch (error) {
      requireRecovery();
      setStatus(`Action was not confirmed: ${error.message}. Match state is being recovered.`, true);
      if (actionType === 'ROLL_DICE' && revision <= expectedRevision) {
        confirmedRollPresenter.stopPending();
        visualGeneration += 1;
        rollingStartedAt = 0;
        visualActivity = '';
      }
      await recover().catch(scheduleRecoveryFallback);
      if (actionType === 'ROLL_DICE' && revision <= expectedRevision && currentView) {
        confirmedRollPresenter.settle(currentView.lastDice, currentView.revision);
      }
    } finally {
      busy = false;
      if (!disposed && currentView) {
        try { updateControls(currentView); } catch (error) { requireRecovery(); scheduleRecoveryFallback(); }
      }
      renderStatus();
    }
  }

  function dispatchHandler(name, args = []) {
    const actionType = HANDLER_ACTIONS[name];
    if (!actionType) {
      if (name === 'activatePowerCard') {
        const cardIndex = Number(args[0]);
        const card = ownPlayer()?.powerCards?.[cardIndex];
        if (!card) {
          showUnsupported('Power card');
          return;
        }
        if (card.type === 'VANDE_BHARAT') {
          if (!actionAllowed('USE_VANDE_BHARAT', { cardIndex })) return renderStatus();
          const unowned = Array.from({ length: 40 }, (_, id) => window.royalBoardSpace(id))
            .filter(space => space && (space.type === 'city' || space.type === 'utility') && !currentView.ownership[space.id]);
          if (!unowned.length) return void dispatch('USE_VANDE_BHARAT', { cardIndex });
          window.openVandeBharatModal(cardIndex, unowned);
          return;
        }
        const action = {
          RENT_SHIELD: 'USE_RENT_SHIELD',
          IT_RAID: 'USE_IT_RAID',
          MAGNET_TRAP: 'USE_MAGNET_TRAP'
        }[card.type];
        if (action) {
          try {
            return void dispatch(action, actionPayload(action, [cardIndex]));
          } catch (error) {
            setStatus(error.message, true);
            return;
          }
        }
        return showUnsupported('Power card');
      }
      return showUnsupported(name || 'This action');
    }
    try {
      const payload = actionPayload(actionType, args);
      void dispatch(actionType, payload);
    } catch (error) {
      setStatus(error.message, true);
    }
  }

  function installHandlerGuards() {
    const names = new Set([
      ...BLOCKED_HANDLERS,
      ...Object.keys(HANDLER_ACTIONS),
      'activatePowerCard',
      'openDebtModal',
      'openTradeModal'
    ]);
    document.querySelectorAll('[onclick]').forEach(element => {
      const name = handlerName(element);
      if (isGameplayHandler(name)) names.add(name);
    });
    for (const name of names) {
      const original = window[name];
      if (typeof original !== 'function' || original.__royalMultiplayerGuarded) continue;
      const guarded = (...args) => {
        if (name === 'openDebtModal') {
          if (actionAllowed('COMPLETE_DEBT_PAYMENT')) return original(...args);
          return renderStatus();
        }
        if (name === 'openTradeModal') {
          if (actionAllowed('PROPOSE_TRADE')) return original(...args);
          return renderStatus();
        }
        return SUPPORTED_HANDLER_NAMES.has(name)
          ? dispatchHandler(name, args)
          : showUnsupported(name);
      };
      Object.defineProperty(guarded, '__royalMultiplayerGuarded', { value: true });
      window[name] = guarded;
    }
  }

  function collectAddedGameplayButtons(records) {
    const buttons = new Set();
    const add = button => {
      const name = handlerName(button);
      if (Object.prototype.hasOwnProperty.call(HANDLER_ACTIONS, name) || isGameplayHandler(name) ||
          name === 'openTradeModal' || name === 'openDebtModal') buttons.add(button);
    };
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1 || !node.isConnected) continue;
        if (node.matches('button[onclick]')) add(node);
        for (const button of node.querySelectorAll('button[onclick]')) add(button);
      }
    }
    return buttons;
  }

  function updateControls(mapped, addedButtons = null) {
    (addedButtons || document.querySelectorAll('button[onclick]')).forEach(button => {
      const name = handlerName(button);
      if (name === 'openTradeModal') {
        lockButton(button, actionAllowed('PROPOSE_TRADE'), 'Trade proposals are available during your normal turn.');
        return;
      }
      if (name === 'openDebtModal') {
        lockButton(button, actionAllowed('COMPLETE_DEBT_PAYMENT'),
          'Debt settlement controls are available only to the debtor.');
        return;
      }
      if (name === 'activatePowerCard') {
        const cardIndex = Number((button.getAttribute('onclick') || '').match(/\((\d+)\)/)?.[1]);
        const card = mapped.players[mapped.currentUserIndex]?.powerCards?.[cardIndex];
        const actionType = {
          RENT_SHIELD: 'USE_RENT_SHIELD',
          IT_RAID: 'USE_IT_RAID',
          VANDE_BHARAT: 'USE_VANDE_BHARAT',
          MAGNET_TRAP: 'USE_MAGNET_TRAP'
        }[card?.type];
        const permission = card
          ? powerCardPermission(cardIndex, card.type, mapped, userId, busy)
          : { allowed: false, reason: 'यह कार्ड आपके हाथ में उपलब्ध नहीं है।' };
        const allowed = Boolean(actionType && permission.allowed && actionAllowed(actionType, { cardIndex }));
        lockButton(button, allowed, permission.reason || 'यह कार्ड अभी उपलब्ध नहीं है।');
        return;
      }
      const actionType = HANDLER_ACTIONS[name];
      if (actionType) {
        lockButton(button, actionAllowed(actionType),
          'This action is not authorized for your player, match phase, or current pending workflow.');
      } else if (isGameplayHandler(name)) {
        lockButton(button, false, 'This action is not available in the authoritative multiplayer client.');
      }
    });

    if (addedButtons) return;
    for (const [id, actionType] of [
      ['rollDiceBtn', 'ROLL_DICE'],
      ['endTurnBtn', 'END_TURN']
    ]) {
      const button = document.getElementById(id);
      if (button) lockButton(button, actionAllowed(actionType));
    }
    if (mapped.phase === 'AUCTION' && mapped.auction?.mode === 'LIVE') {
      const input = document.getElementById('liveAuctionBidInput');
      const allowed = actionAllowed('AUCTION_BID');
      if (input) input.disabled = !allowed;
    }
    if (mapped.phase === 'AUCTION') {
      const input = document.getElementById('auctionBidInput');
      const allowed = actionAllowed('AUCTION_SEALED_BID');
      if (input) input.disabled = !allowed;
      for (const id of ['auctionSubmitBidButton', 'auctionPassBidButton']) {
        const button = document.getElementById(id);
        if (button) lockButton(button, allowed);
      }
    }
  }

  function renderStatus(clearError = false) {
    if (clearError) setStatus('', false, true);
  }

  async function animateConfirmedRoll(plan, nextView, generation) {
    if (generation !== visualGeneration) return;
    const diceSequence = plan.diceSequence?.length ? plan.diceSequence : [{
      type: 'roll', id: nextView.rollAuditLog[0]?.id,
      d1: plan.dice[0], d2: plan.dice[1]
    }];
    for (let index = 0; index < diceSequence.length; index += 1) {
      const roll = diceSequence[index];
      if (generation !== visualGeneration) return;
      const presented = await confirmedRollPresenter.confirm(roll, nextView.revision);
      if (generation !== visualGeneration) return;
      if (!presented) {
        // Never leave cosmetic state latched if a confirmation cannot be presented.
        confirmedRollPresenter.settle(nextView.lastDice, nextView.revision);
        break;
      }
    }
    visualActivity = '';
    if (plan.animateMovement && currentView.revision === nextView.revision) {
      visualBusy = true;
      visualActivity = 'moving';
      renderStatus();
      try {
        await withTimeout(window.royalAnimateMultiplayerMovement(plan.playerIndex, plan.from, plan.steps), 4500, 'Movement presentation timed out');
      } finally {
        if (generation === visualGeneration) window.royalCancelMultiplayerMovement?.();
      }
    }
    if (generation !== visualGeneration) return;
    visualBusy = false;
    visualActivity = '';
    updateControls(currentView);
    renderStatus();
  }

  function requestAiAdvance(view) {
    if (aiController && !disposed && !recoveryRequired && !renderIncomplete) void aiController.update(view);
  }

  function cancelCosmeticRoll() {
    if (!rollingStartedAt && visualActivity !== 'rolling') return;
    if (!rollingStartedAt && currentView) confirmedRollPresenter.settle(currentView.lastDice, currentView.revision);
    else confirmedRollPresenter.cancel();
    visualGeneration += 1;
    rollingStartedAt = 0;
    if (visualActivity === 'rolling') {
      visualActivity = '';
      visualBusy = false;
    }
  }

  function applyView(row, clearError = false) {
    if (disposed) return;
    if (clearError) stickyError = '';
    if (!row || !Number.isSafeInteger(row.revision)) throw new Error('Invalid player view');
    if (row.revision < revision || (renderIncomplete && row.revision < currentView?.revision)) return;
    if (row.revision === revision && !renderIncomplete) {
      if (currentView) updateControls(currentView);
      if (clearError && currentView) renderStatus(true);
      return;
    }
    const mapped = mapPlayerView(row.view_state, userId);
    if (mapped.revision !== row.revision) throw new Error('Player view revision mismatch');
    const previous = renderIncomplete ? null : currentView;
    const transition = confirmedRollTransition(previous, mapped);
    const isConsecutiveView = previous && mapped.revision === previous.revision + 1;
    const presentationEvents = (isConsecutiveView
      ? collectPresentationEvents(previous, mapped)
      : collectPresentationSnapshot(mapped));
    currentView = mapped;
    try {
      window.royalStartMultiplayerBoard(mapped);
      auctionReveal.update(mapped.phase === 'GAME_OVER' ? null : mapped.auction);
      updateControls(mapped);
    } catch (error) {
      renderIncomplete = true;
      window.royalInvalidateMultiplayerRender?.();
      requireRecovery();
      throw error;
    }
    revision = row.revision;
    renderIncomplete = false;
    confirmedRecovery();
    historyController.observeRevision(mapped.revision);
    try { window.royalPlayMultiplayerPresentation?.(presentationEvents.filter(acceptPresentationEvent)); }
    catch (error) { console.warn('Optional presentation failed', error); }

    if (mapped.phase === 'GAME_OVER') {
      // No delayed dice or movement callback may alter final results or
      // compete with the ending cinematic after authoritative completion.
      visualGeneration += 1;
      rollingStartedAt = 0;
      visualBusy = false;
      visualActivity = '';
      confirmedRollPresenter.cancel();
      window.royalCancelMultiplayerMovement?.();
      confirmedRollPresenter.settle(mapped.lastDice, mapped.revision);
    } else if (transition) {
      // Preserve the local tumble awaiting its first confirmation, but cancel
      // an older confirmed presentation when a newer roll supersedes it.
      if (visualActivity === 'rolling' && !rollingStartedAt) confirmedRollPresenter.cancel();
      rollingStartedAt = 0;
      visualGeneration += 1;
      visualBusy = true;
      visualActivity = 'rolling';
      const runGeneration = visualGeneration;
      void animateConfirmedRoll(transition, mapped, runGeneration).catch(error => {
        console.warn('Confirmed dice presentation could not finish cleanly', error);
        if (runGeneration === visualGeneration) {
          visualBusy = false;
          visualActivity = '';
          window.royalCancelMultiplayerMovement?.();
          confirmedRollPresenter.settle(currentView.lastDice, currentView.revision);
          updateControls(currentView);
          renderStatus();
        }
      });
    } else if (rollingStartedAt) {
      visualGeneration += 1;
      rollingStartedAt = 0;
      visualBusy = false;
      visualActivity = '';
      confirmedRollPresenter.settle(mapped.lastDice, mapped.revision);
    } else if (visualActivity !== 'rolling') {
      // An unrelated revision must not interrupt the confirmed tumble/landing.
      confirmedRollPresenter.settle(mapped.lastDice, mapped.revision);
    }

    updateControls(mapped);
    renderStatus(clearError);
    requestAiAdvance(mapped);
  }

  function recover(clearError = false) {
    if (disposed) return Promise.resolve();
    if (recoveryPromise) return recoveryPromise;
    recoveryPromise = (async () => {
      try {
        const row = await withTimeout(readPlayerView(roomId), 9000, 'Match state request timed out');
        if (disposed) return;
        if (row?.revision < revision) throw new Error('Match state read is behind');
        applyView(row, clearError);
        if (!confirmedRecovery()) throw new Error('Waiting for confirmed match revision');
        updateControls(currentView);
        requestAiAdvance(currentView);
        recoveryAttempts = 0;
        stickyError = '';
        setConnectionStatus('');
      } catch (error) {
        if (disposed) return;
        requireRecovery();
        setStatus(`Match recovery failed: ${error.message}. Retry when connected.`, true);
        throw error;
      } finally {
        recoveryPromise = null;
      }
    })();
    return recoveryPromise;
  }

  function scheduleRecoveryFallback() {
    if (disposed) return;
    if (recoveryTimer) return;
    if (recoveryAttempts >= 5) return;
    const delay = Math.min(30000, 1500 * (2 ** recoveryAttempts));
    recoveryAttempts += 1;
    recoveryTimer = setTimeout(() => {
      recoveryTimer = null;
      if (!realtimeHealthy && !initializationPromise) {
        subscriptionGeneration += 1;
        if (unsubscribe) { void unsubscribe(); unsubscribe = null; }
        void initializeMatch();
      } else void recover().then(() => { recoveryAttempts = 0; }).catch(scheduleRecoveryFallback);
    }, delay);
  }

  aiController = createAiAdvanceController({
    advance: expectedRevision => withTimeout(advanceAiTurn(roomId, expectedRevision), 12000, 'AI action timed out'),
    recover,
    getView: () => currentView,
    onSuccess: () => { stickyError = ''; },
    onFailure: (error, retry) => {
      setStatus(
        retry.retrying
          ? `AI turn could not be completed: ${error.message}. Retrying...`
          : `AI turn could not be completed: ${error.message}. The match state is unchanged.`,
        true
      );
      if (!retry.retrying) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = 'Retry AI';
        button.style.marginLeft = '10px';
        button.addEventListener('click', () => {
          setStatus('Retrying AI turn…', false, true);
          void aiController.retry();
        }, { once: true });
        panel.style.pointerEvents = 'auto';
        panel.append(' ', button);
        reconnectButton.hidden = false;
      }
    }
  });
  window.royalRetryAiAdvance = () => void aiController.retry();

  installHandlerGuards();
  const controlObserver = new MutationObserver(records => {
    if (!currentView) return;
    const buttons = collectAddedGameplayButtons(records);
    if (buttons.size) updateControls(currentView, buttons);
  });
  controlObserver.observe(document.body, { childList: true, subtree: true });

  document.addEventListener('click', event => {
    const target = event.target instanceof Element
      ? event.target.closest('button, [onclick]')
      : null;
    if (!target) return;
    const name = handlerName(target);
    if (HANDLER_ACTIONS[name] || name === 'activatePowerCard') {
      event.preventDefault();
      event.stopImmediatePropagation();
      dispatchHandler(name, [...(target.getAttribute('onclick') || '').matchAll(/\((\d+)\)|,\s*(\d+)/g)]
        .map(match => Number(match[1] || match[2])));
      return;
    }
    if (isGameplayHandler(name)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      showUnsupported(name);
    }
  }, true);

  document.addEventListener('keydown', event => {
    const target = event.target;
    if (!recoveryMenu.hidden) {
      if (!recoveryMenu.contains(target) && event.key!=='Escape') { event.stopImmediatePropagation(); event.preventDefault(); }
      return;
    }
    if (target?.closest?.('input, select, textarea, button, a, [role="button"], [contenteditable="true"]')) return;
    if ([
      'setupModal', 'deedModal', 'auctionModal', 'tradeModal', 'tradeResponseModal',
      'luckFortuneModal', 'rulesModal', 'debtModal', 'fairnessModal', 'ledgerModal',
      'rbiAuditModal', 'rbiWorkoutModal', 'powerCardTargetModal', 'victoryModal'
    ].some(id => {
      const modal = document.getElementById(id);
      return modal && !modal.classList.contains('hidden');
    })) return;
    let actionType = '';
    if (event.code === 'Space') actionType = 'ROLL_DICE';
    else if (event.key === 'Enter' || event.key === 'e' || event.key === 'E') actionType = 'END_TURN';
    else if (event.key === 'b' || event.key === 'B') actionType = 'BUY_PROPERTY';
    else if (event.key === 't' || event.key === 'T') actionType = 'PROPOSE_TRADE';
    if (!actionType) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (actionType === 'PROPOSE_TRADE') {
      if (actionAllowed(actionType)) window.openTradeModal();
      else renderStatus();
    } else void dispatch(actionType);
  }, true);

  window.royalMultiplayerRequest = (actionType, payload = {}) => void dispatch(actionType, payload);
  window.royalMultiplayerUnsupported = showUnsupported;
  window.royalSendManualDialogue = async (dialogueId, previewed = false) => {
    if (!currentView || currentView.phase === 'GAME_OVER' || window.__royalCinematicActive ||
      !Number.isInteger(dialogueId) || dialogueId < 0 || dialogueId > 11) return false;
    try {
      const eventId = crypto.randomUUID();
      if (dialogueId >= 6 && previewed === true) memeEchoGate.mark(eventId);
      const event = await sendManualDialogue(roomId, dialogueId, eventId);
      receiveManualDialogue(event);
      return true;
    } catch (error) {
      setStatus(`Dialogue could not be sent: ${error.message}`, true);
      return false;
    }
  };
  // Secondary match management; no persistent banner and no gameplay mutations
  // through the DOM. All ownership/AI control changes use the authenticated Edge.
  const recoveryMenuButton=document.createElement('button');
  recoveryMenuButton.type='button';
  recoveryMenuButton.id='royalSeatRecoveryMenu';
  recoveryMenuButton.className='p-2.5 rounded-xl bg-teal-950/90 border border-teal-400/60 text-teal-200 text-[11px] font-bold';
  recoveryMenuButton.textContent='मैच रिकवरी';
  (document.getElementById('mobileAdditionalControls') || document.querySelector('#toolbarMore .toolbar-more-panel') || document.body).append(recoveryMenuButton);
  const recoveryStyles=document.createElement('link');
  recoveryStyles.rel='stylesheet';recoveryStyles.href=new URL('./recovery.css',import.meta.url).href;
  document.head.append(recoveryStyles);
  const recoveryBackdrop=document.createElement('div');recoveryBackdrop.className='royal-recovery-backdrop';recoveryBackdrop.hidden=true;
  const recoveryMenu=document.createElement('section');
  recoveryMenu.id='royalRecoveryDialog';recoveryMenu.className='royal-recovery-dialog';recoveryMenu.hidden=true;
  recoveryMenu.setAttribute('role','dialog');recoveryMenu.setAttribute('aria-modal','true');
  recoveryMenu.setAttribute('aria-label','मैच रिकवरी');
  const makeButton=(label,fn,className='')=>{
    const button=document.createElement('button');button.type='button';button.textContent=label;button.className=className;
    button.addEventListener('click',fn);return button;
  };
  const heading=document.createElement('h2');heading.textContent='मैच रिकवरी';
  const recoveryHeader=document.createElement('div');recoveryHeader.className='royal-recovery-heading';
  const recoveryHelp=document.createElement('p');recoveryHelp.className='royal-recovery-help';
  recoveryHelp.textContent='अपनी निजी कुंजी सुरक्षित रखें। यह कोड किसी दूसरे खिलाड़ी से साझा न करें। नया कोड बनाने पर पुराना कोड रद्द होगा।';
  const recoveryMessage=document.createElement('p');recoveryMessage.className='royal-recovery-status';recoveryMessage.setAttribute('role','status');
  const recoveryCard=document.createElement('div');recoveryCard.className='royal-recovery-card';recoveryCard.hidden=true;
  const recoveryCodeLabel=document.createElement('label');recoveryCodeLabel.htmlFor='royalRecoveryCode';recoveryCodeLabel.textContent='आपका निजी रिकवरी कोड';
  const recoveryCodeField=document.createElement('textarea');recoveryCodeField.id='royalRecoveryCode';recoveryCodeField.readOnly=true;recoveryCodeField.rows=3;
  recoveryCodeField.autocomplete='off';recoveryCodeField.spellcheck=false;recoveryCodeField.wrap='soft';recoveryCodeField.setAttribute('aria-label','Private recovery code');
  const copyStatus=document.createElement('p');copyStatus.className='royal-recovery-status';copyStatus.setAttribute('role','status');
  const recoveryActions=document.createElement('div');recoveryActions.className='royal-recovery-actions';
  const rosterBox=document.createElement('div');rosterBox.className='royal-recovery-roster';
  let recoveryCandidate=null, confirmedRecoveryCode=null, recoveryControlBusy=false, rosterRequest=0;
  const setRecoveryMessage=(message,state='')=>{recoveryMessage.textContent=message;recoveryMessage.dataset.state=state;};
  const resetCopyFeedback=()=>{copyStatus.textContent='';copyStatus.dataset.state='';copyRecoveryButton.textContent='कोड कॉपी करें';delete copyRecoveryButton.dataset.copied;};
  const showRecoveryCode=()=>{
    const code=recoveryCandidate||confirmedRecoveryCode;
    recoveryCard.hidden=!code||recoveryMenu.hidden;
    recoveryCodeField.value=recoveryCard.hidden?'':code;
    recoveryCodeLabel.textContent=recoveryCandidate?'निजी कोड — पुष्टि बाकी':'आपका निजी रिकवरी कोड';
    resetCopyFeedback();
  };
  const closeRecoveryMenu=()=>{
    recoveryMenu.hidden=true;recoveryBackdrop.hidden=true;rosterRequest++;recoveryCodeField.value='';recoveryCard.hidden=true;resetCopyFeedback();recoveryMenuButton.focus();
  };
  const closeRecoveryButton=makeButton('बंद करें',closeRecoveryMenu,'royal-recovery-close');
  recoveryHeader.append(heading,closeRecoveryButton);
  const generateButton=makeButton('नया निजी कोड बनाएँ',async()=>{
    if(recoveryControlBusy||disposed||!currentView||currentView.phase==='GAME_OVER')return;
    const pendingStore=createRecoveryRegistrationStore(roomId,userId);
    recoveryCandidate ||= pendingStore.read();
    if(!recoveryCandidate&&!window.confirm('नया कोड बनाने पर पुराना रिकवरी कोड रद्द हो जाएगा। जारी रखें?'))return;
    recoveryControlBusy=true;generateButton.disabled=true;
    try{
      recoveryCandidate ||= createRecoveryCode(roomId);
      const code=recoveryCandidate;
      pendingStore.write(code);
      showRecoveryCode();
      setRecoveryMessage('कोड की पुष्टि हो रही है…','pending');
      const result=await withTimeout(registerRecoveryCode(code),12000,'Registration not confirmed; retry with the same code');
      if(result?.registered!==true)throw new Error('Registration not confirmed');
      confirmedRecoveryCode=code;recoveryCandidate=null;pendingStore.clear(code);
      showRecoveryCode();
      setRecoveryMessage('कोड तैयार है। इसे कॉपी करके सुरक्षित रखें।','success');
    }catch(e){
      setRecoveryMessage(recoveryRegistrationMessage(e),'error');
    }
    finally{recoveryControlBusy=false;generateButton.disabled=false;generateButton.textContent=recoveryCandidate?'पंजीकरण फिर से करें':'नया निजी कोड बनाएँ';}
  },'royal-recovery-generate');
  const copyRecoveryButton=makeButton('कोड कॉपी करें',async()=>{
    if(!recoveryCodeField.value||recoveryCard.hidden||copyRecoveryButton.disabled)return;
    const code=recoveryCodeField.value;
    copyRecoveryButton.disabled=true;
    try{
      const outcome=await copyRecoveryCode(recoveryCodeField);
      if(recoveryMenu.hidden||recoveryCodeField.value!==code)return;
      if(outcome==='copied'){
        copyRecoveryButton.textContent='✓ कॉपी हो गया';copyRecoveryButton.dataset.copied='true';
        copyStatus.textContent=recoveryCandidate?'कोड कॉपी हुआ, लेकिन पंजीकरण की पुष्टि अभी बाकी है।':'कोड कॉपी हो गया। इसे निजी रखें।';
        copyStatus.dataset.state=recoveryCandidate?'pending':'success';
      }else{
        copyStatus.textContent=outcome==='selected'?'स्वचालित कॉपी उपलब्ध नहीं है। कोड चुन लिया गया है — दबाकर Copy करें या Ctrl+C दबाएँ।':'स्वचालित कॉपी उपलब्ध नहीं है। कोड को दबाकर चुनें और Copy करें।';copyStatus.dataset.state='pending';
      }
    }finally{copyRecoveryButton.disabled=false;}
  },'royal-recovery-copy');
  const selectRecoveryButton=makeButton('पूरा कोड चुनें',()=>{
    if(selectRecoveryCode(recoveryCodeField)){copyStatus.textContent='अब Copy या Ctrl+C दबाएँ।';copyStatus.dataset.state='pending';}
  },'royal-recovery-select');
  recoveryActions.append(copyRecoveryButton,selectRecoveryButton);
  recoveryCard.append(recoveryCodeLabel,recoveryCodeField,recoveryActions,copyStatus);
  recoveryBackdrop.addEventListener('click',closeRecoveryMenu);
  async function changeControl(kind,playerId){
    if(recoveryControlBusy||busy||recoveryRequired||disposed||!currentView)return;
    if(kind==='takeover'&&!window.confirm('इस खिलाड़ी की अनुपस्थिति में AI उसकी ओर से खेल निर्णय ले सकता है। क्या आप सहमत हैं?'))return;
    recoveryControlBusy=true;busy=true;
    try{
      updateControls(currentView);
      const requestedRevision=revision;
      const result=await withTimeout(kind==='takeover'?requestTemporaryAi(roomId,playerId,requestedRevision):resumeHumanSeat(roomId,requestedRevision),12000,'Seat control request timed out');
      if(Number.isSafeInteger(result?.revision))minimumConfirmedRevision=Math.max(minimumConfirmedRevision,result.revision);
      requireRecovery();await recover(true);
      recoveryMessage.textContent=kind==='takeover'?'AI अस्थायी रूप से खेल रहा है।':'आपका नियंत्रण वापस आ गया है।';
    }catch(e){requireRecovery();await recover().catch(scheduleRecoveryFallback);recoveryMessage.textContent='नियंत्रण की पुष्टि नहीं हुई। स्थिति देखकर फिर प्रयास करें।';}
    finally{busy=false;recoveryControlBusy=false;if(currentView)updateControls(currentView);if(!recoveryMenu.hidden)void refreshRecoveryRoster();}
  }
  async function refreshRecoveryRoster(){
    const sequence=++rosterRequest;
    try{
      const result=await withTimeout(readSeatRoster(roomId),9000,'Roster unavailable');
      if(disposed||recoveryMenu.hidden||sequence!==rosterRequest)return;
      rosterBox.replaceChildren();
      const title=document.createElement('h3');title.textContent='खिलाड़ियों की स्थिति';rosterBox.append(title);
      const own=result.members.find(member=>member.user_id===userId);
      const viewerFresh=own?.connected===true&&Date.now()-Date.parse(own.last_seen_at)<45000;
      for(const member of result.members){
        const playerId=stablePlayerId(member),player=currentView?.players.find(p=>p.serverId===playerId);
        const elapsed=Date.now()-Date.parse(member.last_seen_at);
        const line=document.createElement('div');
        line.style.cssText='display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 0;border-top:1px solid #3b4654;overflow-wrap:anywhere';
        const name=document.createElement('span');name.textContent=member.display_name+' — '+(player?.isAI?'अस्थायी AI':member.connected&&elapsed<45000?'ऑनलाइन':'डिस्कनेक्ट');
        line.append(name);
        if(result.publicMatch&&member.user_id!==userId&&player&&!player.isAI&&!player.bankrupt&&elapsed>=45000&&elapsed<120000&&currentView?.players[currentView.currentPlayerIndex]?.serverId===playerId){
          const grace=document.createElement('small');grace.textContent='वापसी का समय / Reconnect grace: '+Math.max(0,Math.ceil((120000-elapsed)/1000))+'s';line.append(grace);
        }
        if(result.status==='IN_MATCH'&&member.user_id===userId&&player?.isAI)line.append(makeButton('अपनी सीट वापस लें',()=>void changeControl('resume',playerId)));
        const mayRequest=result.publicMatch ? viewerFresh&&member.public_ai_consent===true : result.hostId===userId;
        if(result.status==='IN_MATCH'&&mayRequest&&member.user_id!==userId&&elapsed>=120000&&player&&!player.isAI&&!player.bankrupt&&
          currentView?.players[currentView.currentPlayerIndex]?.serverId===playerId&&['PRE_ROLL','POST_ROLL','ACTION_DECISION'].includes(currentView.phase)) {
          line.append(makeButton('अस्थायी AI',()=>void changeControl('takeover',playerId)));
        }
        rosterBox.append(line);
      }
    }catch(e){if(!recoveryMenu.hidden&&sequence===rosterRequest)rosterBox.textContent='खिलाड़ियों की स्थिति उपलब्ध नहीं है। फिर खोलकर प्रयास करें।';}
  }
  const recoverFromMenu=document.createElement('a');
  recoverFromMenu.href=recoveryShortcut.href;
  recoverFromMenu.textContent='दूसरे डिवाइस / निजी कोड से वापस जुड़ें';
  recoverFromMenu.className='royal-recovery-return';
  recoveryMenu.append(recoveryHeader,recoveryHelp,generateButton,recoveryMessage,recoveryCard,rosterBox,recoverFromMenu);
  document.body.append(recoveryBackdrop,recoveryMenu);
  recoveryMenuButton.addEventListener('click',()=>{
    recoveryMenu.hidden=false;recoveryBackdrop.hidden=false;
    if(!recoveryCandidate&&userId){
      recoveryCandidate=createRecoveryRegistrationStore(roomId,userId).read();
      if(recoveryCandidate){
        generateButton.textContent='पंजीकरण फिर से करें';
        setRecoveryMessage('पिछले कोड की पुष्टि बाकी है। इसी कोड का पंजीकरण फिर करें।','pending');
      }
    }
    showRecoveryCode();closeRecoveryButton.focus();void refreshRecoveryRoster();
  });
  document.addEventListener('keydown',event=>{
    if(recoveryMenu.hidden)return;
    if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();closeRecoveryMenu();return;}
    if(event.key==='Tab'){
      const controls=[...recoveryMenu.querySelectorAll('button:not(:disabled),a[href],textarea')].filter(el=>el.getClientRects().length);
      if(!controls.length)return;
      const first=controls[0],last=controls[controls.length-1];
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}
    }
  },true);

  function reconnect() {
    if (disposed) return;
    clearTimeout(recoveryTimer);
    recoveryTimer = null;
    recoveryAttempts = 0;
    liveClockSample = null; nextClockSync = 0;
    requireRecovery();
    cancelCosmeticRoll();
    window.royalCancelMultiplayerMovement?.();
    setConnectionStatus('Reconnecting to match…');
    if (!initializationPromise) {
      subscriptionGeneration += 1;
      if (unsubscribe) { void unsubscribe(); unsubscribe = null; }
      realtimeHealthy = false;
    }
    void initializeMatch().then(() => { if (!recoveryRequired && !disposed) return aiController.reconnect(); }).catch(scheduleRecoveryFallback);
  }
  reconnectButton.addEventListener('click', reconnect);
  window.addEventListener('online', reconnect);
  window.addEventListener('offline', () => {
    realtimeHealthy = false;
    requireRecovery();
    cancelCosmeticRoll();
    setConnectionStatus('Connection lost. Reconnecting…');
    scheduleRecoveryFallback();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      cancelCosmeticRoll();
      window.royalCancelMultiplayerMovement?.();
    } else {
      liveClockSample = null; nextClockSync = 0;
      if (!realtimeHealthy) reconnect();
      else { requireRecovery(); void recover().catch(scheduleRecoveryFallback); }
    }
  });

  // Poll the same private player view periodically: Realtime can remain nominally
  // connected while messages are silently missed on a suspended mobile WebView.
  function heartbeatAndRecover() {
    if (disposed || document.hidden || heartbeatPending || currentView?.phase === 'GAME_OVER') return;
    heartbeatPending = true;
    void withTimeout(heartbeat(roomId), 9000, 'Heartbeat timed out')
      .catch(() => { requireRecovery(); scheduleRecoveryFallback(); })
      .finally(() => { heartbeatPending = false; });
    if (!unsubscribe && !initializationPromise) void initializeMatch().catch(scheduleRecoveryFallback);
    else void recover().catch(scheduleRecoveryFallback);
    if (!recoveryMenu.hidden) void refreshRecoveryRoster();
  }

  const initializeMatch = () => {
    if (disposed) return Promise.resolve();
    if (initializationPromise) return initializationPromise;
    initializationPromise = (async () => {
      try {
        userId = await withTimeout(getCurrentUserId({ allowAnonymous: false }), 9000, 'Session recovery timed out');
        if (disposed) return;
        // Render without waiting for a heartbeat or Realtime handshake.
        await recover(true);
        if (disposed) return;
        if (heartbeatTimer == null) heartbeatTimer = setInterval(heartbeatAndRecover, 20000);
        if (!unsubscribe) {
          const generation = ++subscriptionGeneration;
          let expired = false;
          const subscription = subscribeToPlayerView(roomId, row => {
            if (disposed || expired || generation !== subscriptionGeneration) return;
            try { applyView(row); }
            catch (error) { setStatus(`Invalid match update: ${error.message}`, true); scheduleRecoveryFallback(); }
          }, status => {
            if (disposed || expired || generation !== subscriptionGeneration) return;
            if (status === 'SUBSCRIBED') {
              realtimeHealthy = true;
              if (!recoveryRequired) reconnectButton.hidden = true;
              clearTimeout(recoveryTimer);
              recoveryTimer = null;
              recoveryAttempts = 0;
              // Every handshake gets an authoritative read, including the first.
              void recover().catch(scheduleRecoveryFallback);
            } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status)) {
              realtimeHealthy = false;
              reconnectButton.hidden = false;
              setConnectionStatus('Reconnecting to match…');
              scheduleRecoveryFallback();
            }
          }, row => { if (!disposed && !expired && generation === subscriptionGeneration) receiveManualDialogue(row); });
          subscription.then(stop => { if (expired || disposed || generation !== subscriptionGeneration) void stop(); }).catch(() => {});
          try { unsubscribe = await withTimeout(subscription, 9000, 'Realtime setup timed out'); }
          catch (error) { expired = true; throw error; }
        }
        void withTimeout(heartbeat(roomId), 9000, 'Heartbeat timed out').catch(scheduleRecoveryFallback);
      } catch (error) {
        if (!disposed) {
          requireRecovery();
          setStatus(`Could not restore multiplayer match: ${error.message}`, true);
          scheduleRecoveryFallback();
        }
      }
    })().finally(() => { initializationPromise = null; });
    return initializationPromise;
  };
  if (document.readyState !== 'loading') void initializeMatch();
  else document.addEventListener('DOMContentLoaded', initializeMatch, { once: true });
  window.addEventListener('pageshow', event => {
    if (event.persisted) location.reload(); // The restored document's subscriptions were disposed on pagehide.
  });
  window.addEventListener('pagehide', () => {
    disposed = true;
    subscriptionGeneration += 1;
    auctionReveal.dispose();
    clearInterval(heartbeatTimer);
    clearTimeout(recoveryTimer);
    confirmedRollPresenter.cancel();
    window.royalCancelMultiplayerMovement?.();
    clearInterval(liveAuctionTimer);
    delete window.royalLiveAuctionNow;
    aiController.dispose();
    controlObserver.disconnect();
    if (unsubscribe) unsubscribe();
    delete window.royalSendManualDialogue;
  }, { once: true });
}

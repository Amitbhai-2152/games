import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import {
  canSubmitBoardAction,
  confirmedRollTransition,
  createAiAdvanceController,
  createMatchHistoryController,
  historyControlState,
  mapPlayerView,
  powerCardPermission,
  turnStatus, auctionClockEstimate, shouldRequestAuctionClose
} from '../multiplayer/board-state.mjs';
import { validateReadyRoomRoster, validateRoomConfiguration, parseInvitationCode, enterLobbyRoom, verifyLobbyEntry } from '../multiplayer/room-config.mjs';
import { collectPresentationEvents, collectPresentationSnapshot, createConfirmedRollPresenter, createMultiplayerBroadcastHistory, createPresentationEventGate, createWorkflowDismissalTracker, createAuctionRevealController, auctionWorkflowKey, authoritativeDice, withTimeout } from '../multiplayer/presentation-events.mjs';

const boardClientSource = readFileSync(new URL('../multiplayer/board.js', import.meta.url), 'utf8');
const presentationEventsSource = readFileSync(new URL('../multiplayer/presentation-events.mjs', import.meta.url), 'utf8');
const originalGameHtml = readFileSync(new URL('../bharatiya_vyapari_FINAL%20(2).html', import.meta.url), 'utf8');
const lobbyHtml = readFileSync(new URL('../multiplayer/index.html', import.meta.url), 'utf8');

function view(overrides = {}) {
  return {
    revision: 3,
    round: 2,
    phase: 'POST_ROLL',
    currentPlayerIndex: 1,
    players: [
      { id: 'host-id', seat: 0, name: 'Host', cash: 12000, position: 6, powerCards: [] },
      { id: 'guest-id', seat: 1, name: 'Guest', cash: 14000, position: 2, powerCards: null }
    ],
    ownership: { 6: { ownerId: 'host-id', houses: 0, mortgaged: false } },
    lastDice: [2, 4],
    jackpotPot: 500,
    activeWorldEvent: { id: 'DIWALI_BOOM' },
    config: { startingCash: 15000, jailRentAllowed: true, progressiveElimination: true },
    ...overrides
  };
}

function createControlledTimers() {
  let time = 0;
  let nextId = 1;
  const tasks = new Map();
  return {
    now: () => time,
    schedule(callback, delay = 0) {
      const id = nextId++;
      tasks.set(id, { at: time + delay, callback });
      return id;
    },
    cancel(id) { tasks.delete(id); },
    advance(duration) {
      const target = time + duration;
      while (true) {
        let dueId = null;
        let dueTask = null;
        for (const [id, task] of tasks) {
          if (task.at <= target && (!dueTask || task.at < dueTask.at)) {
            dueId = id;
            dueTask = task;
          }
        }
        if (!dueTask) break;
        tasks.delete(dueId);
        time = dueTask.at;
        dueTask.callback();
      }
      time = target;
    }
  };
}

async function flushControlledTasks() {
  await Promise.resolve();
  await Promise.resolve();
}

test('maps authorized server player IDs and ownership onto board seat indices', () => {
  const state = mapPlayerView(view(), 'guest-id');
  assert.equal(state.revision, 3);
  assert.equal(state.currentUserIndex, 1);
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.players[0].serverId, 'host-id');
  assert.equal(state.players[1].id, 1);
  assert.equal(state.ownership[6].ownerId, 0);
  assert.deepEqual(state.lastDice, [2, 4]);
});

test('multiplayer power-card buttons follow private ownership, original phases, and server action eligibility', () => {
  const cardTypes = ['RENT_SHIELD', 'IT_RAID', 'VANDE_BHARAT', 'MAGNET_TRAP'];
  const phaseRules = {
    RENT_SHIELD: ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'],
    IT_RAID: ['PRE_ROLL', 'POST_ROLL'],
    VANDE_BHARAT: ['PRE_ROLL'],
    MAGNET_TRAP: ['PRE_ROLL', 'POST_ROLL']
  };
  const makeView = (phase, { cardType = 'RENT_SHIELD', used = false, currentPlayerIndex = 1, guestOverrides = {}, ownership } = {}) =>
    mapPlayerView(view({
      phase,
      currentPlayerIndex,
      players: [
        { ...view().players[0], isAI: false, bankrupt: false, powerCards: null, cash: 12000 },
        {
          ...view().players[1], isAI: false, bankrupt: false,
          powerCards: [{ type: cardType, used }],
          rentShieldActive: false,
          ...guestOverrides
        }
      ],
      ownership: ownership ?? { 6: { ownerId: 'guest-id', houses: 0, mortgaged: false } }
    }), 'guest-id');

  for (const type of cardTypes) {
    const active = makeView('PRE_ROLL', { cardType: type });
    assert.equal(active.players[0].powerCards, null, 'opponent cards remain redacted in the player view');
    assert.equal(powerCardPermission(0, type, active, 'guest-id').allowed, true, `${type} can be used in PRE_ROLL`);
    for (const phase of ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION', 'DEBT_SETTLEMENT', 'RBI_WORKOUT', 'AUCTION', 'TRADE_RESPONSE']) {
      const state = makeView(phase, { cardType: type });
      assert.equal(powerCardPermission(0, type, state, 'guest-id').allowed, phaseRules[type].includes(phase), `${type} eligibility matches the original ${phase} rule`);
    }
    const used = makeView('PRE_ROLL', { cardType: type, used: true });
    const usedPermission = powerCardPermission(0, type, used, 'guest-id');
    assert.equal(usedPermission.allowed, false, `${type} cannot be reused`);
    assert.match(usedPermission.reason, /इस्तेमाल/, `${type} explains why a used card is disabled`);
    assert.equal(powerCardPermission(1, type, active, 'guest-id').allowed, false, `${type} cannot be dispatched from a nonexistent card slot`);
  }

  const opponentTurn = makeView('PRE_ROLL', { cardType: 'VANDE_BHARAT', currentPlayerIndex: 0 });
  const turnPermission = powerCardPermission(0, 'VANDE_BHARAT', opponentTurn, 'guest-id');
  assert.equal(turnPermission.allowed, false);
  assert.match(turnPermission.reason, /सक्रिय बारी/);
  assert.equal(powerCardPermission(0, 'VANDE_BHARAT', makeView('PRE_ROLL', { cardType: 'VANDE_BHARAT' }), 'outsider-id').allowed, false);
  assert.equal(powerCardPermission(0, 'VANDE_BHARAT', makeView('PRE_ROLL', { cardType: 'VANDE_BHARAT' }), 'guest-id', true).allowed, false);
  assert.equal(powerCardPermission(0, 'IT_RAID', makeView('PRE_ROLL', { cardType: 'VANDE_BHARAT' }), 'guest-id').allowed, false);
  assert.equal(powerCardPermission(0, 'VANDE_BHARAT', makeView('PRE_ROLL', {
    cardType: 'VANDE_BHARAT', guestOverrides: { isAI: true }
  }), 'guest-id').allowed, false, 'AI card use remains server controlled');

  const noRaidTarget = mapPlayerView(view({
    phase: 'PRE_ROLL', currentPlayerIndex: 1,
    players: [
      { ...view().players[0], cash: 0, bankrupt: true, powerCards: null },
      { ...view().players[1], powerCards: [{ type: 'IT_RAID', used: false }] }
    ]
  }), 'guest-id');
  assert.equal(powerCardPermission(0, 'IT_RAID', noRaidTarget, 'guest-id').allowed, false);
  const noMagnetProperty = makeView('PRE_ROLL', { cardType: 'MAGNET_TRAP', ownership: {} });
  assert.equal(powerCardPermission(0, 'MAGNET_TRAP', noMagnetProperty, 'guest-id').allowed, false);
  const noMagnetVictim = mapPlayerView(view({
    phase: 'PRE_ROLL', currentPlayerIndex: 1,
    players: [
      { ...view().players[0], cash: 0, bankrupt: true, powerCards: null },
      { ...view().players[1], powerCards: [{ type: 'MAGNET_TRAP', used: false }] }
    ],
    ownership: { 6: { ownerId: 'guest-id', houses: 0, mortgaged: false } }
  }), 'guest-id');
  assert.equal(powerCardPermission(0, 'MAGNET_TRAP', noMagnetVictim, 'guest-id').allowed, false);
  const activeShield = makeView('PRE_ROLL', { cardType: 'RENT_SHIELD', guestOverrides: { rentShieldActive: true } });
  assert.equal(powerCardPermission(0, 'RENT_SHIELD', activeShield, 'guest-id').allowed, false);

  assert.match(originalGameHtml, /const playerIndex = isMultiplayer \? gameState\.multiplayerUserIndex : gameState\.currentPlayerIndex/);
  assert.match(originalGameHtml, /royalMultiplayerPowerCardPermission\?\.\(idx, cardObj\.type\)/);
  assert.match(originalGameHtml, /isMultiplayer && !canActivateNow \? `<div class="text-\[9px\][\s\S]{0,140}\$\{disabledReason\}/);
  assert.match(boardClientSource, /powerCardPermission\(payload\.cardIndex, powerCardTypeByAction\[actionType\], currentView, userId, pending\)/);
  assert.match(boardClientSource, /executeVandeBharatMove: 'USE_VANDE_BHARAT'/);
  assert.match(boardClientSource, /window\.openVandeBharatModal\(cardIndex, unowned\)/);
  assert.match(originalGameHtml, /btn\.onclick = \(\) => executeVandeBharatMove\(cardIndex, sp\.id\)/);
  assert.match(boardClientSource, /targetSpaceId = Number\(args\[1\]\)/);
});

test('configuration validator preserves each supported player count and rule option', () => {
  for (const playerCount of [2, 3, 4, 5, 6, 7, 8]) {
    const config = {
      playerCount, startingCash: 25000, jailRentAllowed: false,
      progressiveElimination: true, aiSeats: playerCount > 2 ? [playerCount - 1] : []
    };
    assert.equal(validateRoomConfiguration(config), config);
  }
});

test('configuration validation rejects missing, null, extra, and mistyped values', () => {
  const valid = {
    playerCount: 2, startingCash: 15000, jailRentAllowed: true,
    progressiveElimination: false, aiSeats: []
  };
  for (const config of [
    null, undefined, [], { ...valid, aiSeats: undefined },
    { ...valid, playerCount: null }, { ...valid, playerCount: '2' }, { ...valid, playerCount: 2.5 },
    { ...valid, startingCash: null }, { ...valid, startingCash: '15000' },
    { ...valid, jailRentAllowed: null }, { ...valid, jailRentAllowed: 'true' },
    { ...valid, progressiveElimination: null }, { ...valid, progressiveElimination: 1 },
    { ...valid, unexpected: true }
  ]) assert.throws(() => validateRoomConfiguration(config));
});

test('configuration rejects invalid AI seat types, duplicates, range and all-AI allocations', () => {
  const valid = {
    playerCount: 3, startingCash: 40000, jailRentAllowed: true,
    progressiveElimination: true, aiSeats: [2]
  };
  for (const aiSeats of [[1, 1], [3], [-1], [1.5], ['1'], [0, 1, 2]]) {
    assert.throws(() => validateRoomConfiguration({ ...valid, aiSeats }));
  }
});

test('ready roster validation blocks seat reduction conflicts, AI overlap, unready members and non-host starts', () => {
  const config = {
    playerCount: 3, startingCash: 15000, jailRentAllowed: true,
    progressiveElimination: true, aiSeats: [2]
  };
  const members = [
    { user_id: 'host', seat: 0, ready: true },
    { user_id: 'guest', seat: 1, ready: true }
  ];
  assert.equal(validateReadyRoomRoster(config, members, 'host'), config);
  assert.throws(() => validateReadyRoomRoster({ ...config, playerCount: 2, aiSeats: [] }, [
    ...members, { user_id: 'third', seat: 2, ready: true }
  ], 'host'), /not ready/);
  assert.throws(() => validateReadyRoomRoster({ ...config, aiSeats: [] }, [
    ...members, { user_id: 'third', seat: 3, ready: true }
  ], 'host'), /seat/);
  assert.throws(() => validateReadyRoomRoster(config, [...members, { user_id: 'third', seat: 2, ready: true }], 'host'), /not ready/);
  assert.throws(() => validateReadyRoomRoster(config, [{ ...members[0], ready: false }, members[1]], 'host'), /not ready/);
  assert.throws(() => validateReadyRoomRoster(config, [members[0], { ...members[1], seat: 2 }], 'host'), /seat/);
  assert.throws(() => validateReadyRoomRoster(config, members, 'other-host'), /host/);
});

test('history pagination deduplicates rows, preserves cursor after errors, and retries', async () => {
  const calls = [];
  let fail = true;
  const controller = createMatchHistoryController({
    pageSize: 2,
    loadPage: async (roomId, cursor, size) => {
      calls.push({ roomId, cursor, size });
      if (fail) { fail = false; throw new Error('temporary network failure'); }
      return cursor ? [
        { applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 1 } }
      ] : [
        { applied_revision: 3, event_index: 1, event_type: 'dice', event_data: { id: 2 } },
        { applied_revision: 3, event_index: 0, event_type: 'ledger', event_data: { id: 1 } }
      ];
    }
  });
  controller.setRoom('room-a');
  await assert.rejects(controller.loadMore(), /temporary network failure/);
  assert.equal(controller.snapshot().cursor, null);
  const first = await controller.loadMore();
  assert.equal(first.length, 2);
  assert.deepEqual(controller.snapshot().cursor, { appliedRevision: 3, eventIndex: 0 });
  const older = await controller.loadMore();
  assert.equal(older.length, 1);
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [3, 3, 2]);
  assert.deepEqual(calls.map(call => call.roomId), ['room-a', 'room-a', 'room-a']);
  assert.equal(calls[1].cursor, null);
  assert.equal(calls[2].cursor.appliedRevision, 3);
});

test('history pagination drops stale results after a room change', async () => {
  let resolvePage;
  const controller = createMatchHistoryController({
    loadPage: () => new Promise(resolve => { resolvePage = resolve; })
  });
  controller.setRoom('old-room');
  const pending = controller.loadMore();
  controller.setRoom('new-room');
  resolvePage([{ applied_revision: 1, event_index: 0, event_type: 'ledger', event_data: {} }]);
  assert.deepEqual(await pending, []);
  assert.equal(controller.snapshot().roomId, 'new-room');
  assert.deepEqual(controller.snapshot().rows, []);
});

test('history keeps every event from a transition larger than the compact view window', async () => {
  const transitionRows = Array.from({ length: 9 }, (_, index) => ({
    applied_revision: 12, event_index: 8 - index,
    event_type: index % 2 ? 'ledger' : 'dice', event_data: { id: 20 - index }
  }));
  const controller = createMatchHistoryController({ pageSize: 10, loadPage: async () => transitionRows });
  controller.setRoom('room-events');
  const added = await controller.loadMore();
  assert.equal(added.length, 9);
  assert.deepEqual(controller.snapshot().rows.map(row => row.event_index), [8, 7, 6, 5, 4, 3, 2, 1, 0]);
});

test('reconnect after skipped revisions recovers archive gaps on demand without duplicate rows', async () => {
  const calls = [];
  let initial = true;
  const pages = {
    start: [
      { applied_revision: 10, event_index: 1, event_type: 'dice', event_data: { id: 10 } },
      { applied_revision: 9, event_index: 0, event_type: 'ledger', event_data: { id: 9 } }
    ],
    '9:0': [
      { applied_revision: 8, event_index: 1, event_type: 'ledger', event_data: { id: 8 } },
      { applied_revision: 2, event_index: 0, event_type: 'dice', event_data: { id: 2 } }
    ]
  };
  const controller = createMatchHistoryController({ pageSize: 2, loadPage: async (roomId, cursor) => {
    calls.push(cursor);
    if (initial) { initial = false; return [
      { applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 2 } }
    ]; }
    return cursor ? pages[`${cursor.appliedRevision}:${cursor.eventIndex}`] || [] : pages.start;
  }});
  controller.setRoom('room-reconnect');
  controller.observeRevision(2);
  const first = await controller.loadMore();
  assert.equal(first.length, 1);
  controller.observeRevision(10);
  assert.equal(controller.snapshot().headSync, true);
  const gap = await controller.loadMore();
  assert.equal(gap.length, 2);
  assert.equal(controller.snapshot().headSync, true);
  assert.equal((await controller.loadMore()).length, 1);
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [10, 9, 8, 2]);
  assert.equal(new Set(controller.snapshot().rows.map(row => `${row.applied_revision}:${row.event_index}`)).size, 4);
  assert.equal(controller.snapshot().headSync, false);
  assert.equal(calls[1], null, 'gap recovery restarts from the current archive head');
});

test('pagination catches up new live revisions before continuing older pages', async () => {
  let liveStarted = false;
  let liveHeadReturned = false;
  const controller = createMatchHistoryController({
    pageSize: 2,
    loadPage: async (_roomId, cursor) => {
      if (!cursor && liveStarted && !liveHeadReturned) {
        liveHeadReturned = true;
        return [
          { applied_revision: 8, event_index: 0, event_type: 'dice', event_data: { id: 8 } },
          { applied_revision: 7, event_index: 0, event_type: 'ledger', event_data: { id: 7 } }
        ];
      }
      if (!cursor) return [
        { applied_revision: 6, event_index: 0, event_type: 'dice', event_data: { id: 6 } },
        { applied_revision: 5, event_index: 0, event_type: 'ledger', event_data: { id: 5 } }
      ];
      if (cursor.appliedRevision === 7) return [
        { applied_revision: 6, event_index: 0, event_type: 'dice', event_data: { id: 6 } },
        { applied_revision: 5, event_index: 0, event_type: 'ledger', event_data: { id: 5 } }
      ];
      if (cursor.appliedRevision === 5) return [
        { applied_revision: 4, event_index: 0, event_type: 'ledger', event_data: { id: 4 } },
        { applied_revision: 3, event_index: 0, event_type: 'dice', event_data: { id: 3 } }
      ];
      if (cursor.appliedRevision === 3) return [
        { applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 2 } },
        { applied_revision: 1, event_index: 0, event_type: 'dice', event_data: { id: 1 } }
      ];
      return [];
    }
  });
  controller.setRoom('room-live');
  await controller.loadMore();
  liveStarted = true;
  controller.observeRevision(8);
  assert.deepEqual((await controller.loadMore()).map(row => row.applied_revision), [8, 7]);
  assert.deepEqual(await controller.loadMore(), []);
  assert.deepEqual((await controller.loadMore()).map(row => row.applied_revision), [4, 3]);
  assert.deepEqual((await controller.loadMore()).map(row => row.applied_revision), [2, 1]);
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [8, 7, 6, 5, 4, 3, 2, 1]);
});

test('live revision arriving during the first history fetch is recovered by a later bounded page', async () => {
  let resolveInitial;
  let calls = 0;
  const controller = createMatchHistoryController({ pageSize: 2, loadPage: async (_roomId, cursor) => {
    calls += 1;
    if (calls === 1) return new Promise(resolve => { resolveInitial = resolve; });
    if (!cursor) return [
      { applied_revision: 4, event_index: 0, event_type: 'dice', event_data: { id: 4 } },
      { applied_revision: 3, event_index: 0, event_type: 'ledger', event_data: { id: 3 } }
    ];
    return [{ applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 2 } }];
  }});
  controller.setRoom('room-race');
  controller.observeRevision(2);
  const pending = controller.loadMore();
  controller.observeRevision(4);
  resolveInitial([{ applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 2 } }]);
  assert.equal((await pending).length, 1);
  assert.equal(controller.snapshot().headSync, true);
  assert.deepEqual((await controller.loadMore()).map(row => row.applied_revision), [4, 3]);
  assert.equal((await controller.loadMore()).length, 0);
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [4, 3, 2]);
});

test('invalid history page is rejected atomically and the same cursor can retry', async () => {
  let invalid = true;
  const controller = createMatchHistoryController({ pageSize: 2, loadPage: async () => invalid ? [
    { applied_revision: 3, event_index: 1, event_type: 'ledger', event_data: { id: 3 } },
    { applied_revision: 4, event_index: 0, event_type: 'dice', event_data: { id: 4 } }
  ] : [
    { applied_revision: 3, event_index: 1, event_type: 'ledger', event_data: { id: 3 } },
    { applied_revision: 3, event_index: 0, event_type: 'dice', event_data: { id: 2 } }
  ] });
  controller.setRoom('room-invalid');
  await assert.rejects(controller.loadMore(), /ordering/);
  assert.deepEqual(controller.snapshot().rows, []);
  assert.equal(controller.snapshot().cursor, null);
  invalid = false;
  assert.equal((await controller.loadMore()).length, 2);
});

test('history cache stays bounded and live head recovery keeps the newest entries', async () => {
  let newHead = false;
  let replacedWindow = false;
  const controller = createMatchHistoryController({
    pageSize: 3, maxRows: 3,
    onPage: (_added, _rows, meta) => { replacedWindow ||= meta.replaceWindow; },
    loadPage: async (_roomId, cursor) => {
      if (!cursor && newHead) return [
        { applied_revision: 7, event_index: 0, event_type: 'dice', event_data: { id: 7 } },
        { applied_revision: 6, event_index: 0, event_type: 'ledger', event_data: { id: 6 } },
        { applied_revision: 5, event_index: 0, event_type: 'dice', event_data: { id: 5 } }
      ];
      if (cursor?.appliedRevision === 3) return [
        { applied_revision: 2, event_index: 0, event_type: 'ledger', event_data: { id: 2 } },
        { applied_revision: 1, event_index: 1, event_type: 'dice', event_data: { id: 1 } },
        { applied_revision: 1, event_index: 0, event_type: 'ledger', event_data: { id: 0 } }
      ];
      return [
        { applied_revision: 5, event_index: 0, event_type: 'dice', event_data: { id: 5 } },
        { applied_revision: 4, event_index: 0, event_type: 'ledger', event_data: { id: 4 } },
        { applied_revision: 3, event_index: 0, event_type: 'dice', event_data: { id: 3 } }
      ];
    }
  });
  controller.setRoom('room-bounded');
  await controller.loadMore();
  assert.equal(controller.snapshot().rows.length, 3);
  assert.equal(controller.snapshot().hasMore, true, 'bounded cache does not permanently disable older archive pages');
  await controller.loadMore();
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [2, 1, 1]);
  assert.equal(replacedWindow, true, 'UI receives a replacement window instead of accumulating DOM history');
  newHead = true;
  controller.observeRevision(7);
  assert.deepEqual((await controller.loadMore()).map(row => row.applied_revision), [7, 6, 5]);
  assert.deepEqual(controller.snapshot().rows.map(row => row.applied_revision), [7, 6, 5]);
  assert.equal(controller.snapshot().rows.length, 3);
});

test('ledger and dice controls stay synchronized while loading, retrying, and finishing', async () => {
  let rejectPage;
  let attempts = 0;
  const snapshots = [];
  const controlPairs = [];
  const controller = createMatchHistoryController({
    onState: snapshot => {
      const state = historyControlState(snapshot);
      snapshots.push(state);
      controlPairs.push([state, state]);
    },
    loadPage: async () => {
      attempts += 1;
      if (attempts > 1) return [];
      return new Promise((_resolve, reject) => { rejectPage = reject; });
    }
  });
  controller.setRoom('room-controls');
  const request = controller.loadMore();
  assert.deepEqual(snapshots.at(-1), { disabled: true, label: 'Loading history…' });
  rejectPage(new Error('offline'));
  await assert.rejects(request, /offline/);
  assert.deepEqual(snapshots.at(-1), { disabled: false, label: 'Retry loading history' });
  await controller.loadMore();
  assert.deepEqual(snapshots.at(-1), { disabled: true, label: 'All history loaded' });
  assert.ok(controlPairs.every(([ledger, dice]) => ledger === dice));
});

test('maps AI seats as non-human and requests their turn only through the server operation', () => {
  const source = view({
    currentPlayerIndex: 0,
    serverAiPending: true,
    ownership: {},
    phase: 'AUCTION',
    players: [
      { ...view().players[0], id: 'ai:0', isAI: true },
      { ...view().players[1], id: 'guest-id', isAI: false }
    ],
    auction: {
      stage: 'REVEAL',
      activeBidders: ['ai:0', 'guest-id'],
      bids: { 'ai:0': 500 },
      bidReasons: { 'ai:0': 'AI valuation reason' },
      initiatorId: 'ai:0',
      winnerId: 'ai:0',
      results: [{ playerId: 'ai:0', bid: 500, reason: 'AI valuation reason' }]
    }
  });
  const state = mapPlayerView(source, 'guest-id');
  assert.equal(state.players[0].isAI, true);
  assert.equal(state.players[1].isAI, false);
  assert.equal(state.aiActionPending, true);
  assert.equal(state.auction.bidReasons[0], 'AI valuation reason');
  assert.equal(state.auction.results[0].playerId, 0);
  assert.match(boardClientSource, /advance: expectedRevision => withTimeout\(advanceAiTurn\(roomId, expectedRevision\), 12000/);
  assert.match(boardClientSource, /aiController\.update\(view\)/);
  assert.match(boardClientSource, /window\.royalRetryAiAdvance/);
  assert.match(boardClientSource, /button\.textContent = 'Retry AI'/);
  assert.match(boardClientSource, /aiController\.reconnect\(\)/);
});

test('rejects an account without a private player view', () => {
  assert.throws(() => mapPlayerView(view(), 'outsider-id'), /no player view/i);
});

test('rejects invalid server positions and non-member property owners', () => {
  assert.throws(() => mapPlayerView(view({
    players: [{ ...view().players[0], position: 40 }, view().players[1]]
  }), 'host-id'), /roster/i);
  assert.throws(() => mapPlayerView(view({
    ownership: { 6: { ownerId: 'outsider-id', houses: 0, mortgaged: false } }
  }), 'host-id'), /ownership/i);
});

test('rejects stale-shaped or unsupported match views', () => {
  assert.throws(() => mapPlayerView(view({ phase: 'MOVING' }), 'host-id'), /view is invalid/i);
  assert.throws(() => mapPlayerView(view({ revision: -1 }), 'host-id'), /view is invalid/i);
});

test('maps completed RBI audit reports for the original report dialog', () => {
  const state = mapPlayerView(view({
    phase: 'RBI_AUDIT_REPORT',
    rbiAudit: {
      queue: ['host-id', 'guest-id'],
      queueIdx: 2,
      reportRows: [{ playerId: 'host-id', nwBefore: 15000, nwAfter: 14000 }],
      liquidatedByPlayer: {}
    }
  }), 'guest-id');
  assert.equal(state.phase, 'RBI_AUDIT_REPORT');
  assert.equal(state.rbiAudit.reportRows[0].playerId, 0);
});

test('live auction clock never treats an unsynchronized device wall clock as authoritative',()=>{
 const auction={mode:'LIVE',stage:'BIDDING',deadline:50000};
 assert(Number.isNaN(auctionClockEstimate(null,1000)));
 assert(Number.isNaN(auctionClockEstimate({serverNow:30000,receivedAt:500},499)));
 assert.equal(auctionClockEstimate({serverNow:30000,receivedAt:500},1500),31000);
 assert.equal(shouldRequestAuctionClose(auction,49999,90000),false);
 assert.equal(shouldRequestAuctionClose(auction,50000,0),true);
 assert.equal(shouldRequestAuctionClose(auction,NaN,89999),false);
 assert.equal(shouldRequestAuctionClose(auction,NaN,90000),true);
 assert.equal(shouldRequestAuctionClose({...auction,stage:'REVEAL'},50000,90000),false);
});
test('a completed RBI report cannot block the match when the next player is AI or disconnected',()=>{
 const report=view({phase:'RBI_AUDIT_REPORT',currentPlayerIndex:1,rbiAudit:{queue:['host-id','guest-id'],queueIdx:2,reportRows:[],liquidatedByPlayer:{}}});
 const disconnected=mapPlayerView(report,'host-id');
 assert.equal(canSubmitBoardAction('FINALIZE_RBI_AUDIT',disconnected,'host-id'),true);
 assert.equal(canSubmitBoardAction('FINALIZE_RBI_AUDIT',disconnected,'guest-id'),false);
 const ai={...report,players:report.players.map((p,i)=>({...p,isAI:i===1}))};
 assert.equal(canSubmitBoardAction('FINALIZE_RBI_AUDIT',mapPlayerView(ai,'host-id'),'host-id'),true);
 assert.equal(canSubmitBoardAction('ROLL_DICE',disconnected,'host-id'),false);
 assert.equal(canSubmitBoardAction('FINALIZE_RBI_AUDIT',disconnected,'host-id',true),false);
});
test('only the authenticated active player can submit the phase-appropriate action', () => {
  const preRoll = mapPlayerView(view({ phase: 'PRE_ROLL', currentPlayerIndex: 0 }), 'host-id');
  assert.equal(canSubmitBoardAction('ROLL_DICE', preRoll, 'host-id'), true);
  assert.equal(canSubmitBoardAction('ROLL_DICE', preRoll, 'guest-id'), false);
  assert.equal(canSubmitBoardAction('ROLL_DICE', preRoll, 'host-id', true), false);
  assert.equal(canSubmitBoardAction('BUY_PROPERTY', preRoll, 'host-id'), false);

  const decision = mapPlayerView(view({ phase: 'ACTION_DECISION', currentPlayerIndex: 1 }), 'guest-id');
  assert.equal(canSubmitBoardAction('BUY_PROPERTY', decision, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('END_TURN', decision, 'guest-id'), false);
  assert.equal(canSubmitBoardAction('UNKNOWN', decision, 'guest-id'), false);
});

test('handleEndTurn routes to authoritative END_TURN with active-player, phase, and pending guards', () => {
  assert.match(boardClientSource, /handleEndTurn:\s*'END_TURN'/);
  assert.match(boardClientSource, /handle\(\?![^)]*EndTurn\$/);

  const active = mapPlayerView(view({ phase: 'POST_ROLL', currentPlayerIndex: 1 }), 'guest-id');
  assert.equal(canSubmitBoardAction('END_TURN', active, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('END_TURN', active, 'guest-id', true), false);
  assert.equal(canSubmitBoardAction('END_TURN', active, 'host-id'), false);
  assert.equal(canSubmitBoardAction('END_TURN', { ...active, phase: 'PRE_ROLL' }, 'guest-id'), false);
});

test('original game menu links to the multiplayer lobby without removing single-player setup', () => {
  assert.match(originalGameHtml, /id="multiplayerEntryBtn" href="\.\/multiplayer\/index\.html"/);
  assert.match(originalGameHtml, /onclick="openSetupModal\(\)"/);
});

test('invitation parsing accepts both a room code and the complete copied lobby URL', () => {
  const code = 'ABCDEF0123456789ABCDEF0123456789';
  assert.equal(parseInvitationCode(code.toLowerCase()), code);
  assert.equal(parseInvitationCode(`https://example.test/games/multiplayer/index.html?room=${code.toLowerCase()}`), code);
  assert.equal(parseInvitationCode(`https://example.test/games/multiplayer/?room=${code}`), code);
  assert.equal(parseInvitationCode(`https://example.test/games/multiplayer/index.html?room=${code}&room=${code}`), null);
  assert.equal(parseInvitationCode(`https://example.test/other?room=${code}`), null);
  assert.equal(parseInvitationCode('invalid'), null);
});

test('two distinct player identities join the exact same invitation and only the original creator is host', async () => {
  const code = 'ABCDEF0123456789ABCDEF0123456789', id = 'room-id';
  const members = [{ user_id: 'host', display_name: 'Host' }];
  const snapshot = user => ({ id, code, host_id: 'host', currentUserId: user, members: [...members] });
  let creates = 0, joins = 0;
  const enter = (user, options) => enterLobbyRoom({
    ...options, name: user,
    createRoom: async () => { creates++; return id; },
    joinRoom: async received => {
      joins++; assert.equal(received, code);
      if(!members.some(m=>m.user_id===user)) members.push({user_id:user,display_name:user});
      return id;
    },
    readRoom: async received => {assert.equal(received,id); return snapshot(user);}
  });
  const host = await enter('host', {join:false,invitationMode:false,input:''});
  assert.equal(host.host_id,host.currentUserId);
  await assert.rejects(enter('guest',{join:false,invitationMode:true,input:code}),/Choose Join room/);
  assert.equal(creates,1,'an invitation must never create a second room');
  const guest=await enter('guest',{join:true,invitationMode:true,input:`https://example.test/games/multiplayer/index.html?room=${code}`});
  assert.equal(guest.id,host.id);
  assert.equal(guest.members.length,2);
  assert.notEqual(guest.host_id,guest.currentUserId);
  assert.equal(joins,1);
  assert.equal(snapshot('host').members.length,2);
  const sameSession=await enter('host',{join:true,invitationMode:true,input:code});
  assert.equal(sameSession.currentUserId,sameSession.host_id);
  assert.equal(sameSession.members.length,2,'a duplicate session is the same seat, not a different player');
});

test('lobby refuses a mismatched invitation or missing authenticated membership and explains a shared host session', async () => {
  const code='ABCDEF0123456789ABCDEF0123456789';
  const room={id:'a',code,host_id:'host',currentUserId:'guest',members:[{user_id:'host'},{user_id:'guest'}]};
  assert.throws(()=>verifyLobbyEntry(room,'b',code),/does not match/);
  assert.throws(()=>verifyLobbyEntry(room,'a','12345678901234567890123456789012'),/does not match/);
  assert.throws(()=>verifyLobbyEntry({...room,members:[{user_id:'host'}]},'a',code),/could not be verified/);
  assert.match(lobbyHtml,/el\('create'\)\.hidden=invitationMode/);
  assert.match(lobbyHtml,/joinedWithInvitation&&host/);
  assert.match(lobbyHtml,/different device, browser profile, or an incognito window/);
  assert.match(lobbyHtml,/sequence!==refreshSequence/);
  const clientSource=readFileSync(new URL('../multiplayer/client.js',import.meta.url),'utf8');
  const joinBlock=clientSource.slice(clientSource.indexOf('export async function joinRoom'),clientSource.indexOf('export async function readRoom'));
  assert.ok(joinBlock.indexOf("eq('code',code).maybeSingle()")<joinBlock.indexOf("operation:'room-join'"));
  assert.match(joinBlock,/if\(existing.data\?\.id\)\{await heartbeat\(existing.data.id\);return existing.data.id;\}/);
});

test('host lobby preserves both original rule toggles in saved configuration', () => {
  assert.match(lobbyHtml, /id="jailRentAllowed"/);
  assert.match(lobbyHtml, /id="progressiveElimination"/);
  assert.match(lobbyHtml, /jailRentAllowed:el\('jailRentAllowed'\)\.value==='true'/);
  assert.match(lobbyHtml, /progressiveElimination:el\('progressiveElimination'\)\.value==='true'/);
  assert.match(lobbyHtml, /if\(!configDirty\)/);
});

test('host lobby can designate empty seats as AI and sends them with configuration', () => {
  assert.match(lobbyHtml, /id="aiSeatChecks"/);
  assert.match(lobbyHtml, /function renderAiSeats/);
  assert.match(lobbyHtml, /const aiSeats=\[\.\.\.el\('aiSeatChecks'\)/);
  assert.match(lobbyHtml, /progressiveElimination:el\('progressiveElimination'\)\.value==='true',aiSeats\}/);
  assert.match(lobbyHtml, /At least one seat must be a human player/);
  assert.match(lobbyHtml, /Occupied by a human player/);
  assert.doesNotMatch(lobbyHtml, /progressiveElimination:el\('progressiveElimination'\)\.value==='true',aiSeats:\[\]/);
});

test('room roster exposes accessible seat avatars, readiness, and connection state', () => {
  assert.match(lobbyHtml, /const seatTokens=/);
  assert.match(lobbyHtml, /aria-label',m\.display_name/);
  assert.match(lobbyHtml, /m\.ready\?'Ready':'Not ready'/);
  assert.match(lobbyHtml, /connected\?'Online':'Disconnected'/);
  assert.match(lobbyHtml, /el\('ready'\)\.onclick=async\(\)=>\{if\(!current\|\|busy\)return/);
});

test('turn status distinguishes opponent turn, dice animation, and pending decision', () => {
  const state = mapPlayerView(view({ phase: 'PRE_ROLL', currentPlayerIndex: 0 }), 'guest-id');
  assert.equal(turnStatus(state, 'guest-id'), "Opponent's Turn");
  assert.equal(turnStatus(state, 'guest-id', { activity: 'rolling' }), 'Opponent Rolling Dice');
  assert.equal(turnStatus(state, 'guest-id', { activity: 'moving' }), 'Opponent Moving');
  assert.equal(turnStatus({ ...state, phase: 'ACTION_DECISION' }, 'guest-id'),
    "Waiting for Opponent's Decision");
  assert.equal(turnStatus(state, 'guest-id', { pending: true }), 'Submitting action…');
});

test('multiplayer keeps a compact polite reconnect indicator and times out actionable errors', () => {
  assert.match(boardClientSource, /panel\.id = 'royalMultiplayerNotice'/);
  assert.match(boardClientSource, /panel\.hidden = true/);
  assert.match(boardClientSource, /panel\.setAttribute\('role', 'status'\)/);
  assert.match(boardClientSource, /panel\.setAttribute\('aria-live', 'polite'\)/);
  assert.match(boardClientSource, /width: 'min\(94vw, 320px\)'/);
  assert.match(boardClientSource, /const setConnectionStatus = \(message = ''\)/);
  assert.match(boardClientSource, /\}, 8000\)/);
  assert.doesNotMatch(boardClientSource, /royalMultiplayerStatus/);
  assert.doesNotMatch(boardClientSource, /Online match\s*·/);
  assert.match(boardClientSource, /revision = row\.revision/);
  assert.match(boardClientSource, /renderStatus\(clearError = false\)\s*\{\s*if \(clearError\) setStatus\('', false, true\);\s*\}/);
});

test('confirmed roll animation uses only the next authoritative revision and skips missed revisions', () => {
  const previous = mapPlayerView(view({
    revision: 8,
    phase: 'PRE_ROLL',
    currentPlayerIndex: 0,
    players: [
      { ...view().players[0], position: 3 },
      view().players[1]
    ],
    rollAuditLog: [{ id: 4, playerId: 'host-id', d1: 1, d2: 1 }]
  }), 'host-id');
  const next = mapPlayerView(view({
    revision: 9,
    phase: 'ACTION_DECISION',
    currentPlayerIndex: 0,
    players: [
      { ...view().players[0], position: 9 },
      view().players[1]
    ],
    lastDice: [2, 4],
    rollAuditLog: [{ id: 5, playerId: 'host-id', d1: 2, d2: 4 }]
  }), 'host-id');

  assert.deepEqual(confirmedRollTransition(previous, next), {
    playerIndex: 0, from: 3, to: 9, dice: [2, 4], diceSequence: [{ type: 'roll', id: 5, playerId: 'host-id', d1: 2, d2: 4 }], steps: 6, rollsObserved: 1, animateMovement: true
  });
  assert.equal(confirmedRollTransition(previous, { ...next, revision: 10 }).animateMovement, false,
    'a skipped revision suppresses token movement while still showing server dice');
  assert.equal(confirmedRollTransition(previous, { ...next, rollAuditLog: [{ id: 4, playerId: 'host-id', d1: 1, d2: 1 }] }), null);

  const newestFirstPrevious = { ...previous, rollAuditLog: [{ id: 8, playerId: 'guest-id', d1: 2, d2: 2 }, { id: 7, playerId: 'host-id', d1: 1, d2: 1 }] };
  const newestFirstNext = { ...next, revision: 9, rollAuditLog: [{ id: 9, playerId: 'guest-id', d1: 3, d2: 3 }, { id: 8, playerId: 'guest-id', d1: 2, d2: 2 }] };
  assert.notEqual(confirmedRollTransition(newestFirstPrevious, newestFirstNext), null);
});

test('confirmed dice identify the actual roller and suppress movement when one revision contains multiple rolls', () => {
  const previous = mapPlayerView(view({
    revision: 11,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 5 }, { ...view().players[1], position: 12 }],
    rollAuditLog: [{ id: 20, playerId: 'host-id', d1: 1, d2: 1 }]
  }), 'host-id');
  const next = mapPlayerView(view({
    revision: 12,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 5 }, { ...view().players[1], position: 20 }],
    lastDice: [3, 5],
    rollAuditLog: [
      { id: 22, playerId: 'guest-id', d1: 3, d2: 5 },
      { id: 21, playerId: 'host-id', d1: 2, d2: 2 },
      { id: 20, playerId: 'host-id', d1: 1, d2: 1 }
    ]
  }), 'host-id');
  const transition = confirmedRollTransition(previous, next);
  assert.equal(transition.playerIndex, 1, 'the last authoritative roll animates the actual guest roller');
  assert.deepEqual(transition.diceSequence, [
    { type: 'roll', id: 21, playerId: 'host-id', d1: 2, d2: 2 },
    { type: 'roll', id: 22, playerId: 'guest-id', d1: 3, d2: 5 }
  ], 'all retained dice records in the revision animate in chronological order with stable IDs');
  assert.equal(transition.rollsObserved, 2);
  assert.equal(transition.animateMovement, false, 'intermediate positions are unavailable for a multi-roll revision');
});

test('confirmed presentation emits authoritative remote and AI rolls once and suppresses reconnect gaps', () => {
  const previous = {
    revision: 4, phase: 'POST_ROLL', players: [{ serverId: 'human' }, { serverId: 'ai', isAI: true }],
    rollAuditLog: [{ id: 8, playerId: 'human', d1: 1, d2: 4 }], ledger: []
  };
  const next = {
    revision: 5, phase: 'POST_ROLL', players: [{ serverId: 'human' }, { serverId: 'ai', isAI: true }],
    rollAuditLog: [
      { id: 10, playerId: 'ai', d1: 6, d2: 6 },
      { id: 9, playerId: 'human', d1: 2, d2: 2 },
      ...previous.rollAuditLog
    ],
    ledger: [{ id: 2, playerId: 'ai', delta: 100, description: 'private data must never reach presentation' }]
  };
  const events = collectPresentationEvents(previous, next);
  assert.deepEqual(events.filter(event => event.type === 'roll').map(event => authoritativeDice(event)), [[2, 2], [6, 6]]);
  assert.equal(events.find(event => event.type === 'roll' && event.id === 10).playerIndex, 1);
  assert.equal(JSON.stringify(events).includes('private data'), false);
  const allow = createPresentationEventGate();
  assert.equal(allow(events[0]), true);
  assert.equal(allow(events[0]), false, 'Realtime retries do not repeat animation or sound triggers');
  assert.deepEqual(collectPresentationEvents(previous, { ...next, revision: 7 }), [], 'a refresh that skips revisions does not replay old presentation');
});

test('confirmed public ledgers trigger bounded effects and lifecycle dialogue without leaking payloads', () => {
  const previous = { revision: 20, phase: 'POST_ROLL', players: [{ serverId: 'p1', bankrupt: false }], ledger: [], rollAuditLog: [] };
  const next = {
    revision: 21, phase: 'DEBT_SETTLEMENT',
    players: [{ serverId: 'p1', bankrupt: true }],
    ledger: [{ id: 301, playerId: 'p1', delta: -900, description: 'sealed offer hidden text' }],
    rollAuditLog: []
  };
  const events = collectPresentationEvents(previous, next);
  assert.deepEqual(events.map(event => event.type), ['ledger', 'debt', 'bankruptcy']);
  assert.equal(JSON.stringify(events).includes('sealed offer'), false);
  assert.equal(authoritativeDice({ type: 'roll', id: 2, d1: 7, d2: 2 }), null);
  assert.deepEqual(collectPresentationEvents(next, { ...next, revision: 22 }), [], 'unchanged confirmed state creates no duplicate dialogue or sound');
});

test('multiplayer broadcast uses confirmed public events, deduplicates recovery, and excludes private details', () => {
  const previous = {
    revision: 30, round: 2, phase: 'AUCTION', players: [
      { serverId: 'human-id', name: 'Host', position: 4, isAI: false, inJail: false, bankrupt: false },
      { serverId: 'ai-id', name: '<AI>', position: 8, isAI: true, inJail: false, bankrupt: false }
    ],
    ownership: {}, rollAuditLog: [], ledger: [], auction: { stage: 'BIDDING', spaceId: 12 }
  };
  const next = {
    ...previous, revision: 31,
    players: [previous.players[0], { ...previous.players[1], position: 11 }],
    rollAuditLog: [{ id: 91, playerId: 'ai-id', d1: 4, d2: 3 }],
    ledger: [{ id: 75, playerId: 'ai-id', delta: -900, description: 'sealed bid reason and private trade payload' }],
    auction: {
      stage: 'REVEAL', spaceId: 12, winnerId: 1, winningBid: 1800,
      results: [{ playerId: 'ai-id', bid: 1800, reason: 'private AI valuation' }]
    }
  };
  const events = collectPresentationEvents(previous, next);
  assert.ok(events.some(event => event.type === 'roll' && event.isAI));
  assert.ok(events.some(event => event.type === 'movement' && event.from === 8 && event.to === 11));
  assert.deepEqual(events.find(event => event.type === 'auction-result'), {
    type: 'auction-result', id: 'auction:legacy:[12,null,null,[["ai-id",1800]],1,1800]', spaceId: 12, winnerIndex: 1, winningBid: 1800, playerIndex: null, isAI: false
  });
  assert.equal(JSON.stringify(events).includes('private'), false);
  assert.equal(JSON.stringify(events).includes('sealed bid reason'), false);
  assert.equal(events.find(event => event.type === 'ledger')?.category, null, 'trade-related rows never receive a broadcast category');

  const allow = createPresentationEventGate();
  const movement = events.find(event => event.type === 'movement');
  assert.equal(allow(movement), true);
  assert.equal(allow(movement), false, 'duplicate confirmed revisions cannot write the broadcast twice');
  const liveAuctionResult = events.find(event => event.type === 'auction-result');
  assert.equal(allow(liveAuctionResult), true);
  const snapshot = collectPresentationSnapshot(next);
  assert.equal(snapshot.length, 3, 'refresh recovery is bounded to recent public dice, ledger rows, and auction state');
  const auctionResult = snapshot.find(event => event.type === 'auction-result');
  assert.equal(allow(auctionResult), false, 'reconnect snapshot IDs deduplicate an auction result already received live');
  assert.equal(JSON.stringify(snapshot).includes('private'), false);
  assert.match(boardClientSource, /isConsecutiveView\s*=\s*previous\s*&&\s*mapped\.revision === previous\.revision \+ 1/);
  assert.match(boardClientSource, /isConsecutiveView\s*\?\s*collectPresentationEvents\(previous, mapped\)\s*:\s*collectPresentationSnapshot\(mapped\)/);
  assert.match(originalGameHtml, /const broadcast = \(message, tone = 'slate'\) => addLog\(message, tone, key\)/);
  assert.match(originalGameHtml, /event\.type === 'movement'/);
  assert.match(originalGameHtml, /event\.type === 'auction-result'/);
  assert.match(originalGameHtml, /escapeBroadcastText\(player\?\.name/);
});

test('auction popup workflow IDs survive later revisions and identify a genuinely new auction', () => {
  const bidding = {
    revision: 8, round: 2, phase: 'AUCTION', auction: {
      workflowId: 'auction:first-action', stage: 'BIDDING', spaceId: 12, initiatorId: 'host-id'
    }, players: [], ownership: {}, rollAuditLog: [], ledger: []
  };
  const reveal = {
    ...bidding, revision: 9, phase: 'POST_ROLL', auction: {
      ...bidding.auction, stage: 'REVEAL', winnerId: null, winningBid: 0
    }
  };
  const firstResult = collectPresentationEvents(bidding, reveal).find(event => event.type === 'auction-result');
  assert.equal(firstResult.id, 'auction:first-action');
  const laterUnrelatedRevision = {
    ...reveal, revision: 12, rollAuditLog: [{ id: 99, playerId: 'host-id', d1: 4, d2: 2 }]
  };
  assert.equal(collectPresentationSnapshot(laterUnrelatedRevision).find(event => event.type === 'auction-result').id, firstResult.id,
    'refresh recovery retains the same auction workflow identity even after newer dice history');
  const nextAuction = {
    ...reveal, revision: 13, phase: 'AUCTION', auction: {
      workflowId: 'auction:second-action', stage: 'REVEAL', spaceId: 12, initiatorId: 'host-id', winnerId: 1, winningBid: 500
    }
  };
  assert.notEqual(collectPresentationSnapshot(nextAuction).find(event => event.type === 'auction-result').id, firstResult.id,
    'a later auction for the same property and round gets a distinct workflow identity');
  assert.match(boardClientSource, /auctionReveal\.update\(mapped\.phase === 'GAME_OVER' \? null : mapped\.auction\)/);
  assert.doesNotMatch(boardClientSource, /const rollId = mapped\.rollAuditLog\[0\]/);
});

test('frontend accepts legacy auction views without workflow IDs and keeps each reveal stable across refresh', () => {
  const legacyReveal = {
    revision: 40, round: 4, phase: 'POST_ROLL', players: [], ownership: {}, ledger: [], rollAuditLog: [],
    auction: { stage: 'REVEAL', spaceId: 8, initiatorId: 'player-id', winnerId: 1, winningBid: 700, results: [] }
  };
  const initial = collectPresentationSnapshot(legacyReveal).find(event => event.type === 'auction-result');
  const restored = collectPresentationSnapshot({
    ...legacyReveal, round: 5, revision: 43, rollAuditLog: [{ id: 71, playerId: 'other-id', d1: 3, d2: 4 }]
  }).find(event => event.type === 'auction-result');
  assert.equal(restored.id, initial.id, 'older deployed engines remain compatible with the roll-independent fallback');
  assert.equal(initial.id, auctionWorkflowKey(legacyReveal.auction));
});

test('auction dismissal survives refresh, stays match scoped, and retains a bounded workflow window', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
  const firstPage = createWorkflowDismissalTracker(storage, 'room-a', 2);
  assert.equal(firstPage.has('auction:first'), false);
  assert.equal(firstPage.dismiss('auction:first'), true);
  const refreshedPage = createWorkflowDismissalTracker(storage, 'room-a', 2);
  assert.equal(refreshedPage.has('auction:first'), true, 'a completed result does not reopen after refresh');
  assert.equal(refreshedPage.has('auction:second'), false, 'a genuinely new auction can still present its result');
  refreshedPage.dismiss('auction:second');
  refreshedPage.dismiss('auction:third');
  const boundedPage = createWorkflowDismissalTracker(storage, 'room-a', 2);
  assert.equal(boundedPage.has('auction:first'), false, 'old dismissal keys are bounded');
  assert.equal(boundedPage.has('auction:third'), true);
  assert.equal(createWorkflowDismissalTracker(storage, 'room-b', 2).has('auction:third'), false,
    'dismissal state never crosses into another match');
  assert.match(boardClientSource, /createWorkflowDismissalTracker\(workflowStorage, `royal-auction-dismissed:\$\{roomId\}`/);
});

test('auction result is shown once across refresh, and its timer cannot hide a newer live bidding modal', () => {
  const dismissals = createWorkflowDismissalTracker(null, 'room');
  const scheduled = [];
  let shown = 0;
  let hidden = 0;
  const options = {
    dismissals, show: () => { shown++; }, hide: () => { hidden++; },
    schedule: fn => { scheduled.push(fn); return scheduled.length; },
    cancelSchedule: () => {}
  };
  const a = { stage: 'REVEAL', workflowId: 'auction:a' };
  const b = { stage: 'REVEAL', workflowId: 'auction:b' };
  const controller = createAuctionRevealController(options);
  controller.update(a);
  controller.update(a);
  assert.equal(shown, 1);
  assert.equal(dismissals.has('auction:a'), true);
  controller.update({ stage: 'BIDDING', workflowId: 'auction:b' });
  scheduled[0](); // even a racing cancellation must be harmless
  assert.equal(hidden, 0);
  controller.update(b);
  assert.equal(shown, 2);
  scheduled[1]();
  assert.equal(hidden, 1);
  const refreshed = createAuctionRevealController(options);
  refreshed.update(b);
  assert.equal(shown, 2);
  refreshed.dispose();
});

test('consecutive authoritative AI auction results with different workflow IDs both appear in broadcast', () => {
  const base = { revision: 1, phase: 'POST_ROLL', round: 1, players: [], ownership: {}, ledger: [], rollAuditLog: [], auction: { stage: 'REVEAL', workflowId: 'auction:a', spaceId: 1 } };
  const next = { ...base, revision: 2, auction: { ...base.auction, workflowId: 'auction:b', spaceId: 3 } };
  assert.ok(collectPresentationEvents(base, next).some(event => event.type === 'auction-result' && event.id === 'auction:b'));
});

test('match refresh recovery keeps the authenticated seat, heartbeats membership, and bounds reconnect retries', () => {
  const clientSource = readFileSync(new URL('../multiplayer/client.js', import.meta.url), 'utf8');
  assert.match(clientSource, /persistSession:\s*true/);
  assert.match(clientSource, /authenticate\(false\)/, 'board reads and heartbeat require the original session instead of creating a replacement identity');
  assert.match(clientSource, /Restore that browser session to reconnect/);
  assert.match(boardClientSource, /getCurrentUserId\(\{\s*allowAnonymous:\s*false\s*\}\)/);
  assert.match(boardClientSource, /function heartbeatAndRecover\(\)[\s\S]{0,300}heartbeat\(roomId\)/);
  assert.match(boardClientSource, /recoveryAttempts >= 5/);
  assert.match(boardClientSource, /Reconnecting to match/);
  assert.match(boardClientSource, /applyView\(row, clearError\)/, 'authoritative recovery remains revision-deduplicated');
});

test('gameplay heartbeats remain below the server per-user limit for normal and concurrent rooms', () => {
  const migration = readFileSync(new URL('../supabase/migrations/20261225000700_royal_authoritative_start_hardening.sql', import.meta.url), 'utf8');
  const intervalMs = Number(boardClientSource.match(/heartbeatTimer = setInterval\(heartbeatAndRecover, (\d+)\)/)?.[1]);
  const limitPerMinute = Number(migration.match(/'heartbeat',\s*(\d+),\s*interval '1 minute'/)?.[1]);
  assert.equal(intervalMs, 20000);
  assert.equal(limitPerMinute, 60);
  const heartbeatsPerUserPerMinute = 60000 / intervalMs;
  assert.equal(heartbeatsPerUserPerMinute, 3);
  assert.ok(heartbeatsPerUserPerMinute < limitPerMinute);
  assert.equal(heartbeatsPerUserPerMinute * 8, 24, 'an eight-player room generates 24 steady-state calls per minute');
  assert.equal(heartbeatsPerUserPerMinute * 8 * 5, 120, 'five concurrent eight-player rooms generate 120 calls per minute total');
  assert.equal(limitPerMinute / heartbeatsPerUserPerMinute, 20, 'the same user can sustain 20 concurrent tabs before the heartbeat RPC limit');
});

test('broadcast history survives 25 state replacements and bounds refresh, duplicate, match-switch, and retention behavior', () => {
  const history = createMultiplayerBroadcastHistory(100);
  assert.equal(history.setMatch('room-a'), true);
  const visibleMessages = [];
  const restoreAsGameStateReplacement = () => {
    visibleMessages.length = 0;
    const entries = history.snapshot();
    for (let index = entries.length - 1; index >= 0; index -= 1) visibleMessages.unshift(entries[index].message);
  };

  for (let revision = 1; revision <= 25; revision += 1) {
    restoreAsGameStateReplacement();
    const message = `Confirmed public gameplay event ${revision}`;
    assert.equal(history.append(`room-a:ledger:${revision}`, message, 'amber'), true);
    visibleMessages.unshift(message);
    assert.equal(visibleMessages[0], message, 'new entries retain the original newest-first ordering');
    assert.equal(visibleMessages.length, revision, `revision ${revision} keeps all earlier confirmed messages visible`);
    assert.ok(visibleMessages.includes('Confirmed public gameplay event 1'));
  }

  restoreAsGameStateReplacement();
  assert.equal(visibleMessages.length, 25, 'authoritative state replacement restores the complete retained log');
  assert.equal(history.append('room-a:ledger:25', 'duplicate event 25', 'amber'), false);
  restoreAsGameStateReplacement();
  assert.equal(visibleMessages.length, 25, 'a repeated revision does not duplicate or remove visible entries');

  const refreshed = createMultiplayerBroadcastHistory(100);
  refreshed.setMatch('room-a');
  for (let revision = 21; revision <= 25; revision += 1) {
    refreshed.append(`room-a:ledger:${revision}`, `Recovered public event ${revision}`, 'slate');
  }
  assert.deepEqual(refreshed.snapshot().map(entry => entry.message), [
    'Recovered public event 25', 'Recovered public event 24', 'Recovered public event 23',
    'Recovered public event 22', 'Recovered public event 21'
  ], 'refresh recovery keeps available recent public commentary in newest-first order');
  assert.equal(refreshed.setMatch('room-b'), true);
  assert.deepEqual(refreshed.snapshot(), [], 'switching matches clears only the prior match history');

  const limited = createMultiplayerBroadcastHistory(100);
  limited.setMatch('room-limit');
  for (let event = 1; event <= 125; event += 1) limited.append(`event:${event}`, `Message ${event}`);
  const retained = limited.snapshot();
  assert.equal(retained.length, 100);
  assert.equal(retained[0].message, 'Message 125');
  assert.equal(retained.at(-1).message, 'Message 26');

  const rendererStart = originalGameHtml.indexOf('window.royalStartMultiplayerBoard = function (state)');
  const rendererEnd = originalGameHtml.indexOf('window.royalAppendMultiplayerHistory = function', rendererStart);
  const stateReplacementRenderer = originalGameHtml.slice(rendererStart, rendererEnd);
  assert.match(stateReplacementRenderer, /restoreMultiplayerBroadcastHistory\(\)/);
  assert.match(originalGameHtml, /history\.append\(broadcastKey, message, tone\)/);
  assert.match(originalGameHtml, /multiplayerPresentationSeen\.clear\(\)/);
});

test('multiplayer dice and audiovisual hooks preserve server authority, remote sound, and cinematic silence', () => {
  const start = originalGameHtml.indexOf('window.royalBeginMultiplayerRoll = function () {');
  const finish = originalGameHtml.indexOf('window.royalFinishMultiplayerRoll = function', start);
  const animationEnd = originalGameHtml.indexOf('window.royalPlayMultiplayerPresentation = function', finish);
  const diceSource = originalGameHtml.slice(start, animationEnd);
  const presentationSource = originalGameHtml.slice(animationEnd, originalGameHtml.indexOf('window.royalAnimateMultiplayerMovement', animationEnd));
  const tauntStart = originalGameHtml.indexOf('function triggerTauntReaction(');
  const tauntSource = originalGameHtml.slice(tauntStart, originalGameHtml.indexOf('function renderPowerCardsPanel()', tauntStart));
  assert.equal((originalGameHtml.match(/window\.royalBeginMultiplayerRoll = function/g) || []).length, 1);
  assert.equal((originalGameHtml.match(/window\.royalFinishMultiplayerRoll = function/g) || []).length, 1);
  assert.match(originalGameHtml, /\.die-rolling\s*\{\s*animation: tumble3DDie 0\.45s infinite/);
  assert.match(originalGameHtml, /\.die-multiplayer-landing\s*\{\s*animation: multiplayerDieLanding \.2s/);
  assert.match(originalGameHtml, /@keyframes tumble3DDie[\s\S]{0,600}rotateX\(140deg\)[\s\S]{0,600}translateY\(-9px\)/);
  assert.doesNotMatch(diceSource, /\.animate\(|requestAnimationFrame/);
  assert.match(diceSource, /Number\.isInteger\(face\).*face < 1.*face > 6/s, 'only valid server-provided faces can be applied');
  assert.doesNotMatch(diceSource, /Math\.random\(/, 'the multiplayer visual path never rolls client dice');
  assert.match(diceSource, /sfxDiceRoll\(\)/, 'local, remote human, and AI roll starts reuse the original sound');
  assert.match(diceSource, /classList\.remove\('die-rolling', 'die-multiplayer-landing'\)/, 'landing and cancellation both remove roll classes');
  assert.match(diceSource, /die-multiplayer-landing/);
  assert.match(diceSource, /royalMarkMultiplayerRollPending/);
  assert.match(diceSource, /if \(!options\?\.silent\) sfxStep\(\)/, 'the landing sound uses the original step tone');
  assert.match(diceSource, /पासा: \$\{dice\[0\]\} \+ \$\{dice\[1\]\} = \$\{dice\[0\] \+ dice\[1\]\}/);
  assert.doesNotMatch(diceSource, /revision \$\{revision\}/, 'technical revisions are not shown as game status');
  assert.match(boardClientSource, /withTimeout\(request, 12000, 'Dice request timed out'\)/);
  assert.doesNotMatch(boardClientSource, /setTimeout\(resolve,\s*80\)/, 'rolls proceed in order without an extra inter-roll timer');
  assert.match(boardClientSource, /confirmedRollPresenter\.cancel\(\)/);
  assert.match(boardClientSource, /confirmedRollPresenter\.stopPending\(\)/);
  assert.match(boardClientSource, /window\.addEventListener\('pagehide'[\s\S]{0,300}confirmedRollPresenter\.cancel\(\)/);
  assert.match(presentationSource, /multiplayerPresentationSeen\.has\(key\)/, 'duplicate Realtime events cannot repeat dialogue or effects');
  assert.match(presentationSource, /triggerAutomaticTaunt\(5/, 'confirmed doubles reuse the original dialogue');
  assert.match(originalGameHtml, /if \(window\.__royalCinematicActive\) return;/, 'gameplay tones stop while the ending cinematic owns audio');
  assert.match(tauntSource, /if \(window\.__royalCinematicActive\) return;/, 'dialogue does not overlap the ending cinematic');
  assert.match(tauntSource, /sfxTaunt\(taunt\.id\)/, 'the original taunt renderer and sound remain intact');
  assert.match(boardClientSource, /royalPlayMultiplayerPresentation\?\.\(presentationEvents\.filter\(acceptPresentationEvent\)\)/, 'only new consecutive confirmed events or bounded recovery snapshots reach presentation hooks');
  assert.match(presentationEventsSource, /minimumRollMs = 450/);
  assert.match(presentationEventsSource, /maximumRollMs = 900/);
  assert.match(presentationEventsSource, /maximumLandingMs = 300/);
});

test('roll presenter deduplicates local, remote, AI, and multi-roll audio-animation callbacks', async () => {
  const starts = [];
  const finishes = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => starts.push('roll-sound-and-animation'),
    finish: (dice, revision, id) => finishes.push({ dice, revision, id }),
    minimumRollMs: 1
  });
  presenter.begin(); // local cosmetic roll begins immediately on accepted input
  presenter.begin(); // repeated UI/realtime start is ignored
  assert.equal(await presenter.confirm({ type: 'roll', id: 31, d1: 4, d2: 2 }, 40), true);
  assert.equal(await presenter.confirm({ type: 'roll', id: 31, d1: 1, d2: 1 }, 40), false, 'duplicate confirmation cannot replace the original result');
  assert.equal(await presenter.confirm({ type: 'roll', id: 32, d1: 5, d2: 5 }, 40), true, 'the next AI roll starts its own presentation');
  assert.equal(await presenter.confirm({ type: 'roll', id: 33, d1: 1, d2: 3 }, 40), true, 'a further confirmed human roll is presented in order');
  assert.equal(await presenter.confirm({ type: 'roll', id: 34, d1: 7, d2: 2 }, 40), false, 'invalid client-like faces are rejected');
  assert.deepEqual(finishes, [
    { dice: [4, 2], revision: 40, id: 31 },
    { dice: [5, 5], revision: 40, id: 32 },
    { dice: [1, 3], revision: 40, id: 33 }
  ]);
  assert.equal(starts.length, 3, 'each authoritative roll starts one sound/animation and the local start is not duplicated');
});

test('roll presenter stops a no-response cosmetic roll and lands late values without restarting', async () => {
  const events = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => events.push('begin'),
    finish: (dice, revision) => events.push({ type: 'finish', dice, revision }),
    stop: () => events.push('stop'),
    onPending: () => events.push('pending'),
    minimumRollMs: 1,
    maximumRollMs: 20,
    maximumLandingMs: 20
  });
  presenter.begin();
  await new Promise(resolve => setTimeout(resolve, 35));
  assert.equal(events.filter(event => event === 'stop').length, 1, 'the watchdog ends cosmetic rolling without a response');
  assert.equal(await presenter.confirm({ type: 'roll', id: 44, d1: 6, d2: 2 }, 12), true);
  assert.deepEqual(events.filter(event => typeof event === 'object'), [{ type: 'finish', dice: [6, 2], revision: 12 }]);
  assert.equal(events.filter(event => event === 'pending').length, 1, 'a pending server result is indicated once after cosmetic rolling stops');
  assert.equal(events.filter(event => event === 'begin').length, 1, 'a delayed response never restarts the rolling animation');
});

test('request timeout stop preserves the pending roll for a later authoritative recovery', async () => {
  const events = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => events.push('begin'),
    stop: () => events.push('stop'),
    onPending: () => events.push('pending'),
    finish: (dice, revision, id) => events.push({ dice, revision, id }),
    minimumRollMs: 450,
    maximumRollMs: 900
  });
  presenter.begin();
  assert.equal(presenter.stopPending(), true);
  assert.equal(await presenter.confirm({ type: 'roll', id: 59, d1: 5, d2: 1 }, 17), true);
  assert.deepEqual(events, [
    'begin', 'stop', 'pending', { dice: [5, 1], revision: 17, id: 59 }
  ]);
});

test('early server response settles in 650 ms of presentation time independent of 120 ms network latency', async () => {
  const clock = createControlledTimers();
  const starts = [];
  const finishes = [];
  let landingStartedAt = -1;
  let landedAt = -1;
  let settled = false;
  const presenter = createConfirmedRollPresenter({
    begin: () => starts.push(clock.now()),
    finish: (dice, revision, id) => {
      finishes.push({ dice, revision, id });
      landingStartedAt = clock.now();
      return new Promise(resolve => clock.schedule(() => {
        landedAt = clock.now();
        resolve(true);
      }, 200));
    },
    now: clock.now,
    schedule: clock.schedule,
    cancelSchedule: clock.cancel,
    minimumRollMs: 450,
    maximumRollMs: 900,
    maximumLandingMs: 300
  });

  const animationStartedAt = clock.now();
  presenter.begin();
  const responseLatencyMs = 120;
  const response = new Promise(resolve => clock.schedule(() => resolve({ type: 'roll', id: 60, d1: 4, d2: 2 }), responseLatencyMs));
  const presentation = response.then(event => presenter.confirm(event, 18)).then(result => {
    settled = true;
    return result;
  });
  clock.advance(responseLatencyMs);
  await flushControlledTasks();
  assert.equal(landingStartedAt, -1, 'early authoritative values wait for the end of the original tumble');
  clock.advance(329);
  await flushControlledTasks();
  assert.equal(settled, false);
  clock.advance(1);
  await flushControlledTasks();
  assert.equal(landingStartedAt, 450);
  clock.advance(199);
  await flushControlledTasks();
  assert.equal(settled, false);
  clock.advance(1);
  assert.equal(await presentation, true);
  assert.equal(responseLatencyMs, 120, 'network latency is measured independently from the presentation clock');
  assert.equal(landedAt - animationStartedAt, 650, '450 ms tumble plus 200 ms landing reaches the target duration');
  assert.deepEqual(starts, [0]);
  assert.deepEqual(finishes, [{ dice: [4, 2], revision: 18, id: 60 }]);
});

test('late authoritative values stop cosmetic rolling at 900 ms and land without replaying the tumble', async () => {
  const clock = createControlledTimers();
  const events = [];
  let landingStartedAt = -1;
  let landedAt = -1;
  const presenter = createConfirmedRollPresenter({
    begin: () => events.push({ type: 'begin', at: clock.now() }),
    stop: () => events.push({ type: 'stop', at: clock.now() }),
    onPending: () => events.push({ type: 'pending', at: clock.now() }),
    finish: (dice, revision, id) => {
      landingStartedAt = clock.now();
      events.push({ type: 'finish', dice, revision, id, at: landingStartedAt });
      return new Promise(resolve => clock.schedule(() => {
        landedAt = clock.now();
        resolve(true);
      }, 200));
    },
    now: clock.now,
    schedule: clock.schedule,
    cancelSchedule: clock.cancel,
    minimumRollMs: 450,
    maximumRollMs: 900,
    maximumLandingMs: 300
  });
  presenter.begin();
  const responseLatencyMs = 2200;
  const response = new Promise(resolve => clock.schedule(() => resolve({ type: 'roll', id: 61, d1: 6, d2: 3 }), responseLatencyMs));
  const presentation = response.then(event => presenter.confirm(event, 19));
  clock.advance(900);
  await flushControlledTasks();
  assert.deepEqual(events.map(event => event.type), ['begin', 'stop', 'pending']);
  clock.advance(responseLatencyMs - 900);
  await flushControlledTasks();
  assert.equal(landingStartedAt, responseLatencyMs, 'landing begins as soon as the authoritative response arrives');
  clock.advance(200);
  assert.equal(await presentation, true);
  assert.equal(landedAt - landingStartedAt, 200);
  assert.equal(events.filter(event => event.type === 'begin').length, 1, 'late server values do not start another tumble');
  assert.deepEqual(events.find(event => event.type === 'finish'), {
    type: 'finish', dice: [6, 3], revision: 19, id: 61, at: responseLatencyMs
  });
});

test('multiple confirmed rolls remain ordered with no extra inter-roll presentation delay', async () => {
  const clock = createControlledTimers();
  const finishes = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => {},
    finish: (dice, revision, id) => {
      finishes.push({ id, startedAt: clock.now() });
      return new Promise(resolve => clock.schedule(() => resolve(true), 200));
    },
    now: clock.now,
    schedule: clock.schedule,
    cancelSchedule: clock.cancel,
    minimumRollMs: 450,
    maximumRollMs: 900,
    maximumLandingMs: 300
  });
  presenter.begin();
  const first = presenter.confirm({ type: 'roll', id: 62, d1: 2, d2: 5 }, 20);
  clock.advance(450);
  await flushControlledTasks();
  clock.advance(200);
  assert.equal(await first, true);
  const second = presenter.confirm({ type: 'roll', id: 63, d1: 3, d2: 4 }, 20);
  clock.advance(450);
  await flushControlledTasks();
  clock.advance(200);
  assert.equal(await second, true);
  assert.deepEqual(finishes, [
    { id: 62, startedAt: 450 },
    { id: 63, startedAt: 1100 }
  ]);
  assert.equal(clock.now(), 1300, 'each roll uses one tumble and one landing, with no extra 80 ms gap');
});

test('roll presenter cancellation and request rejection stop animation and restore only authoritative prior dice', async () => {
  const events = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => events.push('begin'),
    finish: dice => events.push({ type: 'finish', dice }),
    stop: () => events.push('stop'),
    apply: (dice, revision, id, options) => events.push({ type: 'apply', dice, revision, id, options }),
    minimumRollMs: 40,
    maximumRollMs: 200,
    maximumLandingMs: 20
  });
  presenter.begin();
  const pending = presenter.confirm({ type: 'roll', id: 45, d1: 5, d2: 3 }, 13);
  await new Promise(resolve => setTimeout(resolve, 2));
  presenter.cancel(); // offline, superseded revision, or page cleanup
  assert.equal(await pending, false);
  assert.equal(presenter.settle([2, 4], 13), true);
  assert.deepEqual(events.filter(event => typeof event === 'object'), [{
    type: 'apply', dice: [2, 4], revision: 13, id: null, options: { silent: true }
  }]);
  assert.equal(events.filter(event => event === 'stop').length >= 2, true);
});

test('roll presenter bounds a stalled landing and applies exact confirmed server dice', async () => {
  const applied = [];
  let stops = 0;
  const presenter = createConfirmedRollPresenter({
    begin: () => {},
    finish: () => new Promise(() => {}),
    stop: () => { stops += 1; },
    apply: (dice, revision, id) => applied.push({ dice, revision, id }),
    minimumRollMs: 1,
    maximumRollMs: 100,
    maximumLandingMs: 15
  });
  presenter.begin();
  const started = Date.now();
  assert.equal(await presenter.confirm({ type: 'roll', id: 46, d1: 3, d2: 6 }, 14), true);
  assert.ok(Date.now() - started < 300, 'a stuck landing is force-settled within its configured deadline');
  assert.deepEqual(applied, [{ dice: [3, 6], revision: 14, id: 46 }]);
  assert.equal(stops, 1);
});

test('a delayed or lost action response times out without blocking the authoritative recovery path', async () => {
  let settledLate = false;
  const delayedRequest = new Promise(resolve => setTimeout(() => { settledLate = true; resolve('late'); }, 30));
  await assert.rejects(withTimeout(delayedRequest, 5, 'Dice request timed out'), /timed out/);
  await new Promise(resolve => setTimeout(resolve, 35));
  assert.equal(settledLate, true, 'the in-flight request may later be reconciled by Realtime or a fresh read');
  assert.equal(await withTimeout(Promise.resolve('confirmed'), 30, 'unexpected timeout'), 'confirmed');
});

test('confirmed movement animation is skipped when server landing differs from the dice path', () => {
  const previous = mapPlayerView(view({
    revision: 1,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 8 }, view().players[1]],
    rollAuditLog: [{ id: 1, playerId: 'host-id', d1: 1, d2: 1 }]
  }), 'host-id');
  const next = mapPlayerView(view({
    revision: 2,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 10 }, view().players[1]],
    lastDice: [2, 4],
    rollAuditLog: [{ id: 2, playerId: 'host-id', d1: 2, d2: 4 }]
  }), 'host-id');
  assert.equal(confirmedRollTransition(previous, next).animateMovement, false);
});

test('supports the server engine action permissions for debt, RBI, auction and trade response phases', () => {
  const auctionView = mapPlayerView(view({
    revision: 5,
    phase: 'AUCTION',
    currentPlayerIndex: 0,
    auction: {
      stage: 'BIDDING',
      activeBidders: ['host-id', 'guest-id'],
      bids: { 'host-id': null },
      minimumBid: 200
    }
  }), 'guest-id');
  assert.equal(canSubmitBoardAction('AUCTION_SEALED_BID', auctionView, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('AUCTION_SEALED_BID', auctionView, 'host-id'), false);

  const tradeView = mapPlayerView(view({
    phase: 'TRADE_RESPONSE',
    currentPlayerIndex: 0,
    private: {
      pendingTradeOffer: {
        proposerId: 'host-id',
        recipientId: 'guest-id',
        returnPhase: 'PRE_ROLL',
        offerCash: 500,
        requestCash: 0,
        offerPropId: null,
        requestPropId: null
      }
    }
  }), 'guest-id');
  assert.equal(canSubmitBoardAction('ACCEPT_TRADE', tradeView, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('REJECT_TRADE', tradeView, 'host-id'), false);

  const debtView = mapPlayerView(view({
    phase: 'DEBT_SETTLEMENT',
    currentPlayerIndex: 0,
    pendingDebt: { playerId: 'guest-id', creditorId: 'host-id', amount: 900, reason: 'Rent' }
  }), 'guest-id');
  assert.equal(debtView.pendingDebt.playerId, 1);
  assert.equal(debtView.pendingDebt.creditorName, 'Host');
  assert.equal(canSubmitBoardAction('USE_RESCUE_LOAN', debtView, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('CONFIRM_BANKRUPTCY', debtView, 'host-id'), false);

  const auditView = mapPlayerView(view({
    phase: 'RBI_WORKOUT',
    currentPlayerIndex: 0,
    rbiAudit: { queue: ['host-id', 'guest-id'], queueIdx: 1, reportRows: [], liquidatedByPlayer: {} }
  }), 'guest-id');
  assert.equal(canSubmitBoardAction('PAY_RBI_LICENSE', auditView, 'guest-id'), true);
  assert.equal(canSubmitBoardAction('DECLARE_RBI_INSOLVENCY', auditView, 'host-id'), false);
});

test('regular maintenance is turn-bound while sealed bids and trade consent may be out of turn', () => {
  const state = mapPlayerView(view({ phase: 'PRE_ROLL', currentPlayerIndex: 0 }), 'guest-id');
  assert.equal(canSubmitBoardAction('BUILD_STRUCTURE', state, 'guest-id'), false);
  assert.equal(canSubmitBoardAction('TOGGLE_MORTGAGE', state, 'guest-id'), false);
  assert.equal(canSubmitBoardAction('PROPOSE_TRADE', state, 'guest-id'), false);
  assert.equal(canSubmitBoardAction('PAY_BAIL', state, 'guest-id'), false);
});

test('AI recovery retries at the same revision with bounded backoff and deduplicates requests', async () => {
  let current = { revision: 7, aiActionPending: true };
  let attempts = 0;
  const scheduled = [];
  const failures = [];
  const controller = createAiAdvanceController({
    advance: async () => { attempts += 1; throw new Error('temporary failure'); },
    recover: async () => {},
    getView: () => current,
    onFailure: (_error, retry) => failures.push(retry),
    schedule: (fn, delay) => {
      const task = { fn, delay, cancelled: false };
      scheduled.push(task);
      return task;
    },
    cancel: task => { task.cancelled = true; }
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));

  await controller.update(current);
  await controller.update(current);
  assert.equal(attempts, 1, 'a scheduled retry blocks duplicate realtime requests at the same revision');
  assert.equal(scheduled[0].delay, 500);

  current = { revision: 8, aiActionPending: false };
  await controller.update(current);
  assert.equal(scheduled[0].cancelled, true, 'newer authoritative state cancels an outdated retry');
  controller.dispose();

  current = { revision: 9, aiActionPending: true };
  attempts = 0;
  scheduled.length = 0;
  const retryController = createAiAdvanceController({
    advance: async () => { attempts += 1; throw new Error('offline'); },
    recover: async () => {},
    getView: () => current,
    schedule: (fn, delay) => {
      const task = { fn, delay };
      scheduled.push(task);
      return task;
    },
    cancel: () => {}
  });
  await retryController.update(current);
  for (const expectedDelay of [500, 1000, 2000]) {
    const task = scheduled.at(-1);
    assert.equal(task.delay, expectedDelay);
    task.fn();
    await tick();
    await tick();
  }
  assert.equal(attempts, 4, 'automatic retries stop after three retries');
  await retryController.update(current);
  assert.equal(attempts, 4, 'an exhausted revision does not loop automatically');
  await retryController.retry();
  assert.equal(attempts, 5, 'manual recovery can retry the same exhausted revision');
  retryController.dispose();
});

test('AI recovery after network reconnection can retry an exhausted revision', async () => {
  let attempts = 0;
  const current = { revision: 12, aiActionPending: true };
  const scheduled = [];
  const controller = createAiAdvanceController({
    advance: async () => { attempts += 1; throw new Error('offline'); },
    recover: async () => {},
    getView: () => current,
    schedule: fn => {
      const task = { fn };
      scheduled.push(task);
      return task;
    },
    cancel: () => {}
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));
  await controller.update(current);
  for (let retry = 0; retry < 3; retry += 1) {
    scheduled.at(-1).fn();
    await tick();
    await tick();
  }
  assert.equal(attempts, 4);
  await controller.reconnect();
  assert.equal(attempts, 5);
  controller.dispose();
});

test('AI recovery retries when a successful advance is followed by a same-revision read', async () => {
  let attempts = 0;
  let recoveries = 0;
  let current = { revision: 20, aiActionPending: true };
  const scheduled = [];
  const controller = createAiAdvanceController({
    advance: async () => {
      attempts += 1;
      return { revision: 21 };
    },
    recover: async () => {
      recoveries += 1;
      if (recoveries === 3) current = { revision: 21, aiActionPending: false };
    },
    getView: () => current,
    schedule: (fn, delay) => {
      const task = { fn, delay };
      scheduled.push(task);
      return task;
    },
    cancel: () => {}
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));

  await controller.update(current);
  assert.equal(attempts, 1);
  assert.equal(scheduled[0].delay, 500, 'same-revision recovery schedules bounded retry');
  scheduled[0].fn();
  await tick();
  await tick();
  assert.equal(attempts, 1, 'accepted AI advancement is not resubmitted while the read is stale');
  scheduled[1].fn();
  await tick();
  await tick();
  assert.equal(attempts, 1, 'bounded recovery polling observes the accepted revision without duplicate AI calls');
  assert.equal(scheduled.length, 2, 'recovery stops after the authoritative view advances');
  controller.dispose();
});

test('AI recovery schedules retry when recovery itself rejects after an AI request failure', async () => {
  let attempts = 0;
  const current = { revision: 30, aiActionPending: true };
  const scheduled = [];
  const failures = [];
  const controller = createAiAdvanceController({
    advance: async () => { attempts += 1; throw new Error('AI request failed'); },
    recover: async () => { throw new Error('recovery request failed'); },
    getView: () => current,
    onFailure: (error, retry) => failures.push({ message: error.message, retry }),
    schedule: (fn, delay) => {
      const task = { fn, delay };
      scheduled.push(task);
      return task;
    },
    cancel: () => {}
  });
  const tick = () => new Promise(resolve => setImmediate(resolve));

  await controller.update(current);
  assert.equal(attempts, 1);
  assert.equal(scheduled[0].delay, 500, 'failed recovery does not strand the controller');
  assert.equal(failures[0].retry.recoveryFailed, true);
  scheduled[0].fn();
  await tick();
  await tick();
  assert.equal(attempts, 2, 'retry remains live after a rejected recovery request');
  assert.equal(scheduled[1].delay, 1000);
  controller.dispose();
});

test('mobile multiplayer shell relocates existing controls and reattaches them at desktop width', () => {
  assert.match(originalGameHtml, /function syncMobileMultiplayerShell\(\)[\s\S]*?if \(useDock && actions\.parentElement !== dock\) dock\.appendChild\(actions\)/);
  assert.match(originalGameHtml, /else if \(!useDock && actions\.parentElement !== mobileActionOrigin\)[\s\S]*?mobileActionOrigin\.appendChild\(actions\)/);
  assert.match(originalGameHtml, /window\.royalStartMultiplayerBoard = function \(state\)[\s\S]*?syncMobileMultiplayerShell\(\)/);
  assert.match(originalGameHtml, /window\.addEventListener\('resize'[\s\S]*?syncMobileMultiplayerShell\(\)/);
  assert.match(originalGameHtml, /function syncMobileContextActions\(state\)[\s\S]*?state\.phase === 'ACTION_DECISION'/);
  for (const id of ['rollDiceBtn', 'endTurnBtn', 'resolveDebtBtn', 'spotlightActionArea']) {
    assert.match(originalGameHtml, new RegExp(`id="${id}"`));
  }
  assert.match(boardClientSource, /updateControls\(mapped\)/, 'mobile relocation must retain authoritative permission updates');
});

test('control observer ignores cosmetic mutations and checks only new gameplay buttons', () => {
  const source = boardClientSource.slice(boardClientSource.indexOf('function collectAddedGameplayButtons('), boardClientSource.indexOf('function updateControls('));
  const button = handler => ({nodeType:1,isConnected:true,matches:()=>true,querySelectorAll:()=>[],handler});
  const roll = button('handleRollDice'), buy = button('handleBuyProperty'), cosmetic = button('toggleSound'), trade = button('openTradeModal');
  const container = {nodeType:1,isConnected:true,matches:()=>false,querySelectorAll:()=>[buy,trade,cosmetic]};
  const sandbox = {handlerName: node=>node.handler, HANDLER_ACTIONS:{handleRollDice:'ROLL_DICE',handleBuyProperty:'BUY_PROPERTY'}, isGameplayHandler:()=>false};
  vm.createContext(sandbox);
  vm.runInContext(source,sandbox);
  const irrelevant = Array.from({length:100},()=>({addedNodes:[{nodeType:3},cosmetic]}));
  assert.equal(sandbox.collectAddedGameplayButtons(irrelevant).size,0,'100 cosmetic mutations require no permission pass');
  assert.deepEqual([...sandbox.collectAddedGameplayButtons([{addedNodes:[roll,container,roll,{...buy,isConnected:false}]}])],[roll,buy,trade]);
  assert.match(boardClientSource,/if \(buttons.size\) updateControls\(currentView, buttons\)/);
  assert.match(boardClientSource,/if \(addedButtons\) return;/);
});

test('reusable auction buttons recover eligibility and unchanged permissions avoid DOM writes', () => {
  const source = boardClientSource.slice(boardClientSource.indexOf('const serverManagedButtonIds'), boardClientSource.indexOf('function ownPlayer'));
  const attributes = new Map();
  const classes = new Set();
  let writes = 0, disabled = true;
  const button = {id:'auctionSubmitBidButton',dataset:{},
    get disabled(){return disabled;},set disabled(value){writes++;disabled=value;},
    get title(){return attributes.get('title');},set title(value){writes++;attributes.set('title',value);},
    hasAttribute(name){if(name==='data-royal-rule-disabled')return 'royalRuleDisabled' in this.dataset;if(name==='data-royal-original-title')return 'royalOriginalTitle' in this.dataset;return attributes.has(name);},
    getAttribute:name=>attributes.get(name)??null,
    setAttribute(name,value){writes++;attributes.set(name,value);},
    removeAttribute(name){writes++;attributes.delete(name);},
    classList:{contains:name=>classes.has(name),toggle(name,value){writes++;if(value)classes.add(name);else classes.delete(name);}}
  };
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(source,sandbox);
  sandbox.lockButton(button,false,'Not your bid');
  sandbox.lockButton(button,true);
  assert.equal(button.disabled,false,'previous auction cannot permanently disable a new eligible bid');
  writes=0;
  sandbox.lockButton(button,true);
  assert.equal(writes,0,'identical permission makes zero DOM writes');
  const propertyButton = {...button,id:'dynamicPropertyButton',dataset:{},disabled:true};
  sandbox.lockButton(propertyButton,true);
  assert.equal(propertyButton.disabled,true,'static affordability restrictions remain intact');
});

test('exactly six manual meme controls exist; gameplay cannot trigger meme playback', async () => {
  const { MEME_FILES } = await import('../multiplayer/meme-audio.mjs');
  assert.equal(new Set(MEME_FILES).size, 6);
  assert.deepEqual([...originalGameHtml.matchAll(/data-royal-meme="([0-9])"/g)].map(m=>Number(m[1])), [0,1,2,3,4,5]);
  assert.doesNotMatch(originalGameHtml, /playSoloMeme|royalMemeAudio\?\.request/);
  assert.doesNotMatch(boardClientSource, /royalMemeAudio\?\.(?:request|play)\(/);
  assert.match(originalGameHtml, /if \(dialogueId >= 6\) return window\.royalMemeAudio\?\.play\(dialogueId - 6\)/);
});

test('manual meme playback immediately uses selected clips, replaces older audio, respects mute, and handles rejection', async () => {
  const { createMemePlayer, MEME_FILES } = await import('../multiplayer/meme-audio.mjs');
  let enabled = true, id = 0, pauses = 0, reject = false;
  const played = [], jobs = new Map();
  const p = createMemePlayer({
    allowed: () => enabled, schedule: fn => { jobs.set(++id, fn); return id; },
    cancel: key => jobs.delete(key), makeAudio: file => ({
      play() { played.push(file); return reject ? Promise.reject(new Error('autoplay denied')) : Promise.resolve(); },
      pause() { pauses++; }, removeAttribute() {}, load() {}
    })
  });
  assert.equal(p.play({type:'roll',d1:6,d2:6}), false);
  for (let i = 0; i < 6; i++) assert.equal(p.play(i), true);
  assert.deepEqual(played, MEME_FILES);
  assert.equal(pauses, 5);
  assert.equal(jobs.size, 1);
  [...jobs.values()][0](); assert.equal(pauses, 6); assert.equal(jobs.size, 0);
  enabled = false; assert.equal(p.play(0), false);
  enabled = true; reject = true; assert.equal(p.play(1), true);
  await Promise.resolve();
  assert.equal(pauses, 7); assert.equal(jobs.size, 0);
});

test('manual meme send uses only ids 6-11 in multiplayer, with no local duplicate, and plays solo directly', async () => {
  const { createManualMemeSender } = await import('../multiplayer/meme-audio.mjs');
  let online = true, active = true, time = 0;
  const sent = [], played = [];
  const request = createManualMemeSender({ isMultiplayer:()=>online, isActive:()=>active,
    now:()=>time, send:async (id,previewed)=>{sent.push([id,previewed]);return true;}, play:id=>{played.push(id);return true;} });
  assert.equal(await request(-1), 'inactive');
  for (let i = 0; i < 6; i++) {
    assert.equal(await request(i), 'sent');
    assert.equal(await request(i), 'cooldown');
    time += 5000;
  }
  assert.deepEqual(sent,[[6,true],[7,true],[8,true],[9,true],[10,true],[11,true]]);
  assert.deepEqual(played,[0,1,2,3,4,5]);
  online = false;
  assert.equal(await request(5), 'played');
  assert.deepEqual(played,[0,1,2,3,4,5,5]);
  time += 5000; active = false;
  assert.equal(await request(0), 'inactive');
});

test('meme launcher is above the board and opens a standalone responsive dialog, not a clipped details panel', () => {
  const launcher = originalGameHtml.indexOf('id="memeAudioOpen"');
  const banner = originalGameHtml.indexOf('id="worldEventBanner"');
  const board = originalGameHtml.indexOf('id="physicalBoardWrapper"');
  const bodyEnd = originalGameHtml.indexOf('</main>');
  const panel = originalGameHtml.indexOf('<dialog id="memeAudioPanel"');
  assert.ok(banner < launcher && launcher < board);
  assert.ok(bodyEnd > board && panel > bodyEnd, 'dialog outside clipped board/main');
  assert.match(originalGameHtml, /id="memeAudioOpen"[^>]*aria-controls="memeAudioPanel"/);
  assert.equal([...originalGameHtml.matchAll(/data-open-meme-panel(?=\s)/g)].length, 2);
  assert.match(originalGameHtml, /#memeAudioPanel:not\(\[open\]\)\s*\{\s*display: none/);
  assert.match(originalGameHtml, /#memeAudioPanel \{[^}]*max-height: min\(88vh, 88dvh\); overflow: auto/s);
  const moduleSource = readFileSync(new URL('../multiplayer/meme-audio.mjs', import.meta.url), 'utf8');
  const cinematic = readFileSync(new URL('../multiplayer/cinematic.js', import.meta.url), 'utf8');
  assert.match(moduleSource, /panel\.showModal\(\)/);
  assert.match(moduleSource, /close\?\.addEventListener\('click', closePanel\)/);
  assert.match(cinematic, /royalMemeAudio\?\.closePanel\?\.\(\);/);
});

test('both manual meme launchers open the dialog, close controls dismiss it, and cinematic prevents opening', async () => {
  const { bindMemePanel } = await import('../multiplayer/meme-audio.mjs');
  const emitter = () => {
    const listeners = {};
    return { addEventListener(name, fn) { listeners[name] = fn; }, fire(name, event = {}) { listeners[name]?.(event); } };
  };
  const panel = { ...emitter(), open: false, opens: 0, closes: 0,
    showModal() { this.open = true; this.opens++; },
    close() { this.open = false; this.closes++; },
    getBoundingClientRect() { return {left: 10, right: 200, top: 20, bottom: 200}; }
  };
  let cinematic = false;
  const top = emitter(), live = emitter(), close = emitter();
  const closePanel = bindMemePanel({ panel, close, launchers:[top,live], isCinematic:()=>cinematic });
  top.fire('click'); assert.equal(panel.open,true);
  live.fire('click'); assert.equal(panel.opens,1);
  close.fire('click'); assert.equal(panel.open,false);
  live.fire('click'); assert.equal(panel.opens,2);
  panel.fire('click',{target:panel,clientX:50,clientY:50}); assert.equal(panel.open,true);
  panel.fire('click',{target:panel,clientX:0,clientY:0}); assert.equal(panel.open,false);
  cinematic = true; top.fire('click'); assert.equal(panel.open,false);
  cinematic = false; top.fire('click'); closePanel(); assert.equal(panel.open,false);
  assert.equal(panel.closes,3);
});

test('manual meme starts locally before asynchronous server response and exposes the five second cooldown', async () => {
  const { createManualMemeSender } = await import('../multiplayer/meme-audio.mjs');
  let release, time=100;
  const order=[];
  const send=createManualMemeSender({isMultiplayer:()=>true,isActive:()=>true,now:()=>time,
    play:id=>{order.push('play:'+id);return true;},
    send:(id,previewed)=>{order.push('send:'+id+':'+previewed);return new Promise(resolve=>{release=resolve;});}});
  const pending=send(2);
  assert.deepEqual(order,['play:2','send:8:true']);
  assert.deepEqual(send.state(),{pending:true,remainingMs:5000});
  assert.equal(await send(3),'cooldown');
  release(true);assert.equal(await pending,'sent');
  time+=5000;assert.deepEqual(send.state(),{pending:false,remainingMs:0});
});

test('preloaded audio can be reused; obsolete play rejection cannot cancel a newer meme on the same element', async () => {
  const {createMemePlayer}=await import('../multiplayer/meme-audio.mjs');
  let rejectFirst, calls=0, pauses=0, errors=0;
  const audio={currentTime:0,play(){calls++;return calls===1?new Promise((_,reject)=>{rejectFirst=reject;}):Promise.resolve();},pause(){pauses++;}};
  const player=createMemePlayer({allowed:()=>true,makeAudio:()=>audio,onError:()=>errors++,schedule:()=>1,cancel:()=>{}});
  assert.equal(player.play(0),true);
  assert.equal(player.play(0),true);
  rejectFirst(new Error('superseded'));await Promise.resolve();
  assert.equal(pauses,1);assert.equal(errors,0);
  player.stop();assert.equal(pauses,2);
  const source=readFileSync(new URL('../multiplayer/meme-audio.mjs',import.meta.url),'utf8');
  assert.match(source,/audio.preload = 'auto'/);
  assert.doesNotMatch(source,/!document.hidden/);
});

test('real board revision wiring presents repeated human/AI rolls, same faces, and unrelated revisions without latching', async () => {
  const clock = createControlledTimers();
  const calls = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => calls.push(['begin', clock.now()]),
    finish: (dice, revision, id) => {
      calls.push(['land', id, ...dice]);
      return new Promise(resolve => clock.schedule(resolve, 200));
    },
    stop: () => calls.push(['stop']),
    apply: dice => calls.push(['snapshot', ...dice]),
    now: clock.now, schedule: clock.schedule, cancelSchedule: clock.cancel
  });
  const sandbox = {
    confirmedRollPresenter: presenter, confirmedRollTransition, mapPlayerView,
    collectPresentationEvents, collectPresentationSnapshot, acceptPresentationEvent: createPresentationEventGate(),
    userId: 'host-id', revision: -1, currentView: null, stickyError: '',
    disposed: false, renderIncomplete: false, confirmedRecovery: () => true, withTimeout,
    rollingStartedAt: 0, visualGeneration: 0, visualActivity: '', visualBusy: false,
    historyController: { observeRevision() {} }, auctionReveal: { update() {} },
    updateControls() {}, renderStatus() {}, requestAiAdvance() {},
    window: { royalStartMultiplayerBoard() {}, royalAnimateMultiplayerMovement: async () => {} },
    console
  };
  vm.createContext(sandbox);
  const animate = boardClientSource.slice(boardClientSource.indexOf('  async function animateConfirmedRoll('), boardClientSource.indexOf('  function requestAiAdvance('));
  const apply = boardClientSource.slice(boardClientSource.indexOf('  function applyView('), boardClientSource.indexOf('  function recover('));
  vm.runInContext(animate + apply, sandbox);
  const records = [];
  let rev = 1;
  const applyRow = (dice, phase = 'POST_ROLL') => {
    const state = view({ revision: rev++, phase, lastDice: dice, rollAuditLog: records.slice() });
    sandbox.applyView({ revision: state.revision, view_state: state });
  };
  applyRow([1, 1], 'PRE_ROLL');
  calls.length = 0;
  for (let i = 1; i <= 6; i++) {
    const dice = i === 4 ? [6, 1] : [2, 3]; // identical numbers must still roll again
    if (i % 2) {
      sandbox.rollingStartedAt = clock.now() + 1;
      sandbox.visualActivity = 'rolling';
      presenter.begin();
    }
    records.unshift({ id: i, playerId: i % 2 ? 'host-id' : 'guest-id', d1: dice[0], d2: dice[1] });
    applyRow(dice);
    clock.advance(100);
    applyRow(dice, 'PRE_ROLL'); // e.g. early end turn must not silently stop the tumble
    await flushControlledTasks();
    assert.equal(calls.filter(c => c[0] === 'snapshot').length, i - 1);
    clock.advance(350);
    await flushControlledTasks();
    assert.deepEqual(calls.filter(c => c[0] === 'land').at(-1), ['land', i, ...dice]);
    clock.advance(200);
    await new Promise(setImmediate);
    assert.equal(sandbox.visualBusy, false);
    assert.equal(sandbox.visualActivity, '');
    applyRow(dice, 'PRE_ROLL'); // no fresh dice, no new tumble
  }
  assert.equal(calls.filter(c => c[0] === 'begin').length, 6);
  assert.equal(calls.filter(c => c[0] === 'land').length, 6);
  assert.equal(calls.filter(c => c[0] === 'snapshot').length, 6);
});

test('live auction permits public out-of-turn rebids, locks leader and withdrawn players, and retains legacy privacy', () => {
  const raw=view({phase:'AUCTION',auction:{mode:'LIVE',stage:'BIDDING',workflowId:'auction:live',
    activeBidders:['host-id','guest-id'],withdrawn:[],leaderId:'host-id',highestBid:500,minimumBid:250,increment:100,
    bids:{'host-id':500,'guest-id':400},bidHistory:[{playerId:'host-id',bid:500}]}});
  const guest=mapPlayerView(raw,'guest-id'),host=mapPlayerView(raw,'host-id');
  assert.equal(guest.auction.leaderId,0);
  assert.equal(canSubmitBoardAction('AUCTION_BID',guest,'guest-id'),true);
  assert.equal(canSubmitBoardAction('AUCTION_WITHDRAW',guest,'guest-id'),true);
  assert.equal(canSubmitBoardAction('AUCTION_BID',host,'host-id'),false);
  assert.equal(canSubmitBoardAction('AUCTION_WITHDRAW',host,'host-id'),false);
  assert.equal(canSubmitBoardAction('AUCTION_SEALED_BID',guest,'guest-id'),false);
  assert.equal(canSubmitBoardAction('AUCTION_CLOSE',host,'host-id'),true);
  raw.auction.withdrawn=['guest-id'];
  assert.equal(canSubmitBoardAction('AUCTION_BID',mapPlayerView(raw,'guest-id'),'guest-id'),false);
  assert.equal(canSubmitBoardAction('AUCTION_BID',guest,'guest-id',true),false);
  assert.equal(raw.auction.bids['host-id'],500);
});

test('render failure does not consume the authoritative revision; same row repairs the screen', () => {
  let attempts = 0, invalidations = 0, presentations = 0;
  const sandbox = {
    userId: 'host-id', revision: -1, currentView: null, stickyError: '',
    disposed: false, renderIncomplete: false, recoveryRequired: true,
    rollingStartedAt: 0, visualGeneration: 0, visualActivity: '', visualBusy: false,
    mapPlayerView, confirmedRollTransition, collectPresentationEvents, collectPresentationSnapshot,
    acceptPresentationEvent: createPresentationEventGate(),
    confirmedRollPresenter: {settle(){},cancel(){}},
    historyController: {observeRevision(){}}, auctionReveal: {update(){}},
    updateControls(){}, renderStatus(){}, requestAiAdvance(){}, console,
    requireRecovery(){sandbox.recoveryRequired = true;},
    confirmedRecovery(){sandbox.recoveryRequired = false; return true;},
    window: {
      royalStartMultiplayerBoard(){ if (++attempts === 1) throw new Error('interrupted DOM render'); },
      royalInvalidateMultiplayerRender(){invalidations++;},
      royalPlayMultiplayerPresentation(){presentations++;}
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(boardClientSource.slice(boardClientSource.indexOf('  function applyView('),boardClientSource.indexOf('  function recover(')),sandbox);
  const row = {revision: 3, view_state: view()};
  assert.throws(()=>sandbox.applyView(row), /interrupted DOM render/);
  assert.equal(sandbox.revision,-1);
  assert.equal(sandbox.renderIncomplete,true);
  assert.equal(sandbox.recoveryRequired,true);
  assert.equal(invalidations,1);
  assert.equal(presentations,0);
  sandbox.applyView(row);
  assert.equal(sandbox.revision,3);
  assert.equal(sandbox.renderIncomplete,false);
  assert.equal(sandbox.recoveryRequired,false);
  assert.equal(presentations,1);
  sandbox.applyView(row);
  assert.equal(attempts,2,'same rendered revision is not rebuilt');
  assert.equal(presentations,1,'same revision never replays effects');
});

function recoveryHarness(clock) {
  let read = () => new Promise(()=>{});
  let applied = 0, errors = 0;
  const sandbox = {
    disposed:false, recoveryPromise:null, revision:4, recoveryRequired:true,
    minimumConfirmedRevision:4, renderIncomplete:false, currentView:{revision:4},
    recoveryAttempts:0, stickyError:'', roomId:'room',
    withTimeout:(promise,ms,message)=>withTimeout(promise,ms,message,clock.schedule,clock.cancel),
    readPlayerView:()=>read(),
    applyView(row){applied++; sandbox.revision=row.revision; sandbox.currentView={revision:row.revision};},
    confirmedRecovery(){ if (sandbox.renderIncomplete || sandbox.revision<sandbox.minimumConfirmedRevision) return false; sandbox.recoveryRequired=false;return true;},
    requireRecovery(){ sandbox.recoveryRequired=true;},
    setStatus(){errors++;}, setConnectionStatus(){}, updateControls(){},requestAiAdvance(){}
  };
  vm.createContext(sandbox);
  vm.runInContext(boardClientSource.slice(boardClientSource.indexOf('  function recover('),boardClientSource.indexOf('  function scheduleRecoveryFallback(')),sandbox);
  return {sandbox,setRead:fn=>{read=fn;},getApplied:()=>applied,getErrors:()=>errors};
}

test('stalled authoritative read times out and next recovery can proceed; late reads cannot render', async () => {
  const clock=createControlledTimers(), h=recoveryHarness(clock);
  let late;
  h.setRead(()=>new Promise(resolve=>{late=resolve;}));
  const first=h.sandbox.recover(), duplicate=h.sandbox.recover();
  assert.equal(first,duplicate);
  const failed=assert.rejects(first,/timed out/);
  clock.advance(9000); await failed;
  assert.equal(h.sandbox.recoveryPromise,null);
  assert.equal(h.sandbox.recoveryRequired,true);
  h.setRead(async()=>({revision:5}));
  await h.sandbox.recover();
  assert.equal(h.sandbox.recoveryRequired,false);
  assert.equal(h.sandbox.revision,5);
  late({revision:4}); await flushControlledTasks();
  assert.equal(h.getApplied(),1);
  assert.equal(h.sandbox.revision,5);
});

test('accepted action cannot unlock controls before its confirmed revision arrives', async () => {
  const clock=createControlledTimers(), h=recoveryHarness(clock);
  h.sandbox.minimumConfirmedRevision=5;
  h.setRead(async()=>({revision:4}));
  await assert.rejects(h.sandbox.recover(),/Waiting for confirmed match revision/);
  assert.equal(h.sandbox.recoveryRequired,true);
  h.setRead(async()=>({revision:5}));
  await h.sandbox.recover();
  assert.equal(h.sandbox.recoveryRequired,false);
});

test('every gameplay action has a deadline; a timeout never blindly submits another roll', async () => {
  const clock=createControlledTimers();
  let sent=0,recoveries=0, lateResolve;
  const sandbox={
    ACTIONS:new Set(['ROLL_DICE','END_TURN']), roomId:'room', revision:4,
    busy:false,recoveryRequired:false,minimumConfirmedRevision:-1,renderIncomplete:false,disposed:false,
    currentView:{revision:4,lastDice:[2,3]},rollingStartedAt:0,visualActivity:'',visualGeneration:0,
    crypto:{randomUUID:()=> 'id'},Date,
    actionAllowed:()=>!sandbox.recoveryRequired,
    submitMatchAction(){sent++;return new Promise(resolve=>{lateResolve=resolve;});},
    withTimeout:(promise,ms,message)=>withTimeout(promise,ms,message,clock.schedule,clock.cancel),
    requireRecovery(){sandbox.recoveryRequired=true;},
    recover:async()=>{recoveries++;throw new Error('offline');},scheduleRecoveryFallback(){},
    confirmedRollPresenter:{begin(){},stopPending(){},settle(){}},
    cancelCosmeticRoll(){},updateControls(){},setStatus(){},renderStatus(){},showUnsupported(){}
  };
  vm.createContext(sandbox);
  vm.runInContext(boardClientSource.slice(boardClientSource.indexOf('  async function dispatch('),boardClientSource.indexOf('  function dispatchHandler(')),sandbox);
  const pending=sandbox.dispatch('END_TURN');
  await sandbox.dispatch('ROLL_DICE');
  assert.equal(sent,1); assert.equal(sandbox.busy,true);
  clock.advance(12000);await pending;
  assert.equal(sandbox.busy,false);assert.equal(sandbox.recoveryRequired,true);
  await sandbox.dispatch('ROLL_DICE');assert.equal(sent,1,'unconfirmed state blocks a new action');
  lateResolve({revision:5});await flushControlledTasks();
  assert.equal(sent,1);assert.equal(recoveries,1);
  sandbox.recoveryRequired=false;
  const roll=sandbox.dispatch('ROLL_DICE');clock.advance(12000);await roll;
  assert.equal(sent,2);assert.equal(sandbox.busy,false);assert.equal(sandbox.recoveryRequired,true);
});

test('mobile recovery lifecycle includes visible periodic reads, manual reconnect and lightweight decorative effects', () => {
  assert.match(boardClientSource,/function heartbeatAndRecover\(\)[\s\S]*?document\.hidden[\s\S]*?recover\(\)/);
  assert.match(boardClientSource,/reconnectButton\.addEventListener\('click', reconnect\)/);
  assert.match(boardClientSource,/withTimeout\(readPlayerView\(roomId\), 9000/);
  assert.match(boardClientSource,/subscription\.then\(stop => \{ if \(expired \|\| disposed \|\| generation !== subscriptionGeneration\) void stop\(\)/);
  assert.match(originalGameHtml,/royal-mobile-lite/);
  assert.match(originalGameHtml,/particleCount = document\.body\.classList\.contains\('royal-mobile-lite'\) \? 3 : 12/);
  assert.match(originalGameHtml,/multiplayerLandingCleanup\?\.\(\)/);
});

test('timed-out local session read releases shared authentication gate and never creates replacement player', async () => {
  const clock=createControlledTimers();
  let reads=0,anonymous=0,late;
  const clientSource=readFileSync(new URL('../multiplayer/client.js',import.meta.url),'utf8');
  const sandbox={
    authPending:null,
    withTimeout:(promise,ms,message)=>withTimeout(promise,ms,message,clock.schedule,clock.cancel),
    captchaToken:async()=>{anonymous++;return 'token';},
    client:{auth:{
      getSession:()=>++reads===1?new Promise(resolve=>{late=resolve;}):Promise.resolve({data:{session:{user:{id:'original'}}}}),
      signInAnonymously:async()=>{anonymous++;throw new Error('must not sign in');}
    }}
  };
  vm.createContext(sandbox);
  vm.runInContext(clientSource.slice(clientSource.indexOf('async function authenticate('),clientSource.indexOf('export async function getCurrentUserId(')),sandbox);
  const initial=sandbox.authenticate(false);
  const rejected=assert.rejects(initial,/Local session read timed out/);
  clock.advance(8000); await rejected;
  assert.equal(sandbox.authPending,null);
  assert.equal((await sandbox.authenticate(false)).id,'original');
  late({data:{session:null}}); await flushControlledTasks();
  assert.equal(anonymous,0);
});

test('early network recovery initializes board shell before first render; later page load cannot overwrite tokens', () => {
  let builds=0, hidden=0, saves=0;
  const sandbox={
    applyLaptopCockpitClass(){},populatePrintedCenterTables(){},populateLuckFortuneModalTables(){},renderSetupModalUI(){},
    buildBoardDOM(){builds++;},URLSearchParams,location:{search:'?multiplayerRoom=room'},
    document:{getElementById:()=>({classList:{add(){hidden++;}}})},window:{},
    initializeGamePersistence(){saves++;}
  };
  vm.createContext(sandbox);
  vm.runInContext(originalGameHtml.slice(originalGameHtml.indexOf('        let initialBoardShellReady = false;'),originalGameHtml.indexOf('        function setSetupPlayerCount(')),sandbox);
  sandbox.ensureInitialBoardShell();
  sandbox.window.onload();
  assert.equal(builds,1);assert.equal(hidden,1);assert.equal(saves,0);
  assert.match(originalGameHtml,/window\.royalStartMultiplayerBoard = function \(state\) \{\s*ensureInitialBoardShell\(\)/);
});

test('foreground watchdog coalesces heartbeats and reads even when realtime reports healthy', async () => {
  let reads=0, beats=0, finish;
  const sandbox={
    disposed:false,document:{hidden:false},heartbeatPending:false,currentView:{phase:'PRE_ROLL'},
    unsubscribe:()=>{},initializationPromise:null,roomId:'room',recoveryMenu:{hidden:true},
    heartbeat:()=>{beats++;return new Promise(resolve=>{finish=resolve;});},
    withTimeout:promise=>promise,recover:async()=>{reads++;},
    requireRecovery(){},scheduleRecoveryFallback(){},initializeMatch:async()=>{}
  };
  vm.createContext(sandbox);
  vm.runInContext(boardClientSource.slice(boardClientSource.indexOf('  function heartbeatAndRecover('),boardClientSource.indexOf('  const initializeMatch =')),sandbox);
  sandbox.heartbeatAndRecover();sandbox.heartbeatAndRecover();
  assert.equal(beats,1);assert.equal(reads,1);
  finish();await flushControlledTasks();
  sandbox.document.hidden=true;sandbox.heartbeatAndRecover();
  assert.equal(beats,1);
  sandbox.document.hidden=false;sandbox.heartbeatAndRecover();
  assert.equal(beats,2);assert.equal(reads,2);
  finish();await flushControlledTasks();
  sandbox.currentView.phase='GAME_OVER';sandbox.heartbeatAndRecover();
  assert.equal(beats,2);
});

test('RBI workout renders real server views through mortgage, insolvency, reconnect and match continuation', async () => {
  const { createMatch, applyAction, buildPlayerView, BOARD_SPACES, mortgagePrincipal } = await import('../multiplayer/engine.mjs');
  const ids = Array.from({length:3}, (_,i) => `10000000-0000-4000-8000-00000000000${i+1}`);
  const extract = (start, end) => originalGameHtml.slice(originalGameHtml.indexOf(start), originalGameHtml.indexOf(end, originalGameHtml.indexOf(start)));
  const renderer = extract('window.royalStartMultiplayerBoard = function (state)', 'window.royalAppendMultiplayerHistory = function');
  const workout = extract('function renderRbiWorkoutModalContent(', 'function updateRbiWorkoutModalUI(');
  const report = extract('window.royalRenderMultiplayerRbiReport = function', 'window.royalBeginMultiplayerRoll = function');
  const victory = extract('function getNetWorthBreakdown(', 'function launchVictoryConfetti(');
  function browserHarness() {
    const nodes = new Map(), won = [];
    function element() {
      const classes = new Set(['hidden']);
      return { textContent:'', innerHTML:'', value:'', disabled:false, children:[], dataset:{}, style:{setProperty(){}},focus(){},
        classList:{add: (...names)=>names.forEach(n=>classes.add(n)),remove:(...names)=>names.forEach(n=>classes.delete(n)),contains:n=>classes.has(n),toggle(n,v){if(v)classes.add(n);else classes.delete(n);}},
        append(...items){this.children.push(...items);},replaceChildren(){this.children=[];} };
    }
    const get = id => { if (!nodes.has(id)) nodes.set(id,element());return nodes.get(id); };
    const context = {
      window:{__royalMultiplayerActive:true,__royalAuthoritativeRoomId:'final-match',royalPlayEnding(options){
        assert.equal(options.authoritative,true);assert.equal(options.phase,'GAME_OVER');
        const survivors=context.gameState.players.filter(p=>!p.bankrupt);
        won.push(survivors.length===1?survivors[0].serverId:null);
      }},document:{body:element(),getElementById:get,createElement:element},navigator:{},console,
      ensureInitialBoardShell(){},syncMobileMultiplayerShell(){},multiplayerMovementCleanup:null,
      royalMultiplayerBoardInitialized:false,setupConfig:{slots:[]},gameState:{},
      WORLD_EVENTS_POOL:[],restoreMultiplayerBroadcastHistory(){},
      multiplayerArchivedHistory:{ledger:[],dice:[]},renderMultiplayerRevision(){},syncMobileContextActions(){},
      formatRupee: value => `₹${value}`,BOARD_SPACES,
      canMortgageSpace:()=>true,canSellEvenlyOnSpace:()=>({allowed:true}),
      getPlayerRecoveryPotential(player){
        const assets=Object.entries(context.gameState.ownership).filter(([,p])=>p.ownerId===player.id&&!p.mortgaged);
        return {maxPossibleCash:player.cash+assets.reduce((sum,[id])=>sum+mortgagePrincipal(BOARD_SPACES[id]),0)+(player.rescueUsed?0:2000)};
      }
    };
    vm.createContext(context);
    vm.runInContext(workout+report+victory+renderer, context);
    return {get,won,render(state,id){context.window.royalStartMultiplayerBoard(mapPlayerView(buildPlayerView(state,id),id));}};
  }
  for (const seats of [2,3]) {
    let state=createMatch({memberIds:ids.slice(0,seats),hostId:ids[0],progressiveElimination:true});
    state.round=4;state.currentPlayerIndex=seats-1;state.phase='POST_ROLL';
    state.players[0].cash=0;state.players[0].rescueUsed=true;state.players[0].rbiHearingPending=true;
    state.ownership={1:{ownerId:ids[0],houses:0,buildCosts:[],mortgaged:false}};
    const act=(actorId,actionType,payload={})=>{state=applyAction(state,{actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:state.revision,...payload}}).state;};
    act(ids[seats-1],'END_TURN');
    assert.equal(state.phase,'RBI_WORKOUT');
    const affected=browserHarness(), observer=browserHarness();
    affected.render(state,ids[0]);
    assert.equal(affected.get('rbiWorkoutModal').classList.contains('hidden'),false);
    assert.equal(affected.get('rbiWorkoutDueAmount').textContent,'₹1500');
    assert.equal(affected.get('rbiWorkoutPayFeeBtn').disabled,true);
    assert.match(affected.get('rbiWorkoutAssetsList').innerHTML,/handleRbiWorkoutMortgage/);
    observer.render(state,ids[1]);
    assert.equal(observer.get('rbiWorkoutModal').classList.contains('hidden'),true);
    act(ids[0],'TOGGLE_MORTGAGE',{spaceId:1});
    affected.render(state,ids[0]);
    assert.equal(affected.get('rbiWorkoutCurrentCash').textContent,`₹${state.players[0].cash}`);
    const reconnected=browserHarness();
    reconnected.render(state,ids[0]);
    assert.equal(reconnected.get('rbiWorkoutDueAmount').textContent,'₹1500');
    assert.equal(reconnected.get('rbiWorkoutInsolvencyBtn').disabled,false);
    act(ids[0],'DECLARE_RBI_INSOLVENCY');
    assert.equal(state.players[0].bankrupt,true);
    assert.equal(state.ownership[1],undefined);
    affected.render(state,ids[0]);observer.render(state,ids[1]);
    assert.equal(affected.get('rbiWorkoutModal').classList.contains('hidden'),true);
    assert.equal(observer.get('rbiWorkoutModal').classList.contains('hidden'),true);
    if (seats===2) {
      assert.equal(state.phase,'GAME_OVER');
      assert.deepEqual(observer.won,[ids[1]]);
      assert.equal(observer.get('victoryModal').dataset.result,'champion');
      assert.match(observer.get('winnerNameHeading').textContent,/शाही विजय/);
      assert.equal(observer.get('victoryCashValue').textContent,`₹${state.players[1].cash}`);
      assert.equal(observer.get('auctionModal').classList.contains('hidden'),true);
    } else {
      assert.equal(state.phase,'RBI_AUDIT_REPORT');
      assert.equal(observer.get('rbiAuditModal').classList.contains('hidden'),false);
      act(ids[1],'FINALIZE_RBI_AUDIT');
      observer.render(state,ids[1]);
      assert.equal(state.phase,'PRE_ROLL');
      assert.equal(observer.get('rbiAuditModal').classList.contains('hidden'),true);
    }
  }
  // Both players default in the same audit. The second player's recovery
  // screen must stay available until the last authoritative decision.
  let draw=createMatch({memberIds:ids.slice(0,2),hostId:ids[0],progressiveElimination:true});
  draw.round=4;draw.phase='POST_ROLL';draw.currentPlayerIndex=1;
  draw.players.forEach(p=>{p.cash=0;p.rescueUsed=true;});
  const act=(actorId,actionType)=>{draw=applyAction(draw,{actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:draw.revision}}).state;};
  act(ids[1],'END_TURN');act(ids[0],'DECLARE_RBI_INSOLVENCY');
  const last=browserHarness();
  last.render(draw,ids[1]);
  assert.equal(last.get('rbiWorkoutModal').classList.contains('hidden'),false);
  assert.equal(last.won.length,0,'no cinematic before final audit decision');
  act(ids[1],'DECLARE_RBI_INSOLVENCY');
  last.render(draw,ids[1]);
  assert.equal(last.get('victoryModal').dataset.result,'draw');
  assert.deepEqual(last.won,[null]);
  assert.equal(last.get('victoryStats').classList.contains('hidden'),true);
  assert.equal(last.get('rbiWorkoutModal').classList.contains('hidden'),true);

});

test('finished authoritative view cancels pending dice and suppresses stale auction reveal on recovery', () => {
  const calls=[];
  const sandbox={
    userId:'host-id',revision:3,currentView:mapPlayerView(view({revision:3,phase:'PRE_ROLL'}),'host-id'),
    stickyError:'',disposed:false,renderIncomplete:false,recoveryRequired:false,
    rollingStartedAt:100,visualGeneration:3,visualActivity:'rolling',visualBusy:true,
    mapPlayerView,confirmedRollTransition,collectPresentationEvents,collectPresentationSnapshot,
    acceptPresentationEvent:createPresentationEventGate(),
    confirmedRollPresenter:{cancel(){calls.push('cancel');},settle(dice,revision){calls.push(['settle',...dice,revision]);}},
    historyController:{observeRevision(){}},auctionReveal:{update(a){calls.push(['auction',a]);}},
    window:{royalStartMultiplayerBoard(){calls.push('render');},royalCancelMultiplayerMovement(){calls.push('stop movement');}},
    confirmedRecovery:()=>true,updateControls(){},renderStatus(){},requestAiAdvance(){},console,
    animateConfirmedRoll(){calls.push('animate');return Promise.resolve();}
  };
  vm.createContext(sandbox);
  vm.runInContext(boardClientSource.slice(boardClientSource.indexOf('  function applyView('),boardClientSource.indexOf('  function recover(')),sandbox);
  const final=view({revision:4,phase:'GAME_OVER',status:'FINISHED',lastDice:[2,3],
    auction:{mode:'LIVE',stage:'REVEAL',workflowId:'old-auction',activeBidders:['host-id','guest-id'],bids:{'host-id':300},winnerId:'host-id'},
    rollAuditLog:[{id:1,playerId:'host-id',round:2,d1:2,d2:3,sum:5}]});
  sandbox.applyView({revision:4,view_state:final});
  assert.equal(sandbox.revision,4);assert.equal(sandbox.visualBusy,false);assert.equal(sandbox.rollingStartedAt,0);
  assert.ok(calls.includes('cancel'));assert.ok(calls.includes('stop movement'));
  assert.equal(calls.find(row=>Array.isArray(row)&&row[0]==='auction')[1],null);
  assert.ok(!calls.includes('animate'));
  const before=calls.length;sandbox.applyView({revision:4,view_state:final});assert.equal(calls.length,before);
});


test('temporarily AI-controlled connected seat can close an expired auction but cannot bid or roll', () => {
  const raw = view({phase:'AUCTION', auction:{mode:'LIVE',stage:'BIDDING',workflowId:'auction:test',
    activeBidders:['host-id','guest-id'],withdrawn:[],leaderId:null}});
  raw.players[0].isAI = true;
  const mapped = mapPlayerView(raw,'host-id');
  assert.equal(canSubmitBoardAction('AUCTION_CLOSE',mapped,'host-id'), true);
  assert.equal(canSubmitBoardAction('AUCTION_CLOSE',mapped,'intruder'), false);
  assert.equal(canSubmitBoardAction('AUCTION_BID',mapped,'host-id'), false);
  assert.equal(canSubmitBoardAction('AUCTION_WITHDRAW',mapped,'host-id'), false);
  assert.equal(canSubmitBoardAction('ROLL_DICE',{...mapped,phase:'PRE_ROLL'},'host-id'), false);
  assert.equal(canSubmitBoardAction('AUCTION_CLOSE',{...mapped,phase:'PRE_ROLL'},'host-id'), false);
});
test('auction clock sample does not advance the reply timestamp by request processing latency', () => {
  assert.match(boardClientSource,/liveClockSample = \{ serverNow, receivedAt \}/);
  assert.equal(auctionClockEstimate({serverNow:44900,receivedAt:4000},4000),44900);
  assert.equal(auctionClockEstimate({serverNow:44900,receivedAt:4000},4100),45000);
});

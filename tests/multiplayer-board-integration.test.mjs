import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  canSubmitBoardAction,
  confirmedRollTransition,
  createAiAdvanceController,
  createMatchHistoryController,
  historyControlState,
  mapPlayerView,
  turnStatus
} from '../multiplayer/board-state.mjs';
import { validateReadyRoomRoster, validateRoomConfiguration } from '../multiplayer/room-config.mjs';
import { collectPresentationEvents, createConfirmedRollPresenter, createPresentationEventGate, authoritativeDice } from '../multiplayer/presentation-events.mjs';

const boardClientSource = readFileSync(new URL('../multiplayer/board.js', import.meta.url), 'utf8');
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
  assert.match(boardClientSource, /advance: expectedRevision => advanceAiTurn\(roomId, expectedRevision\)/);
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
    playerIndex: 0, from: 3, to: 9, dice: [2, 4], diceSequence: [{ id: 5, playerId: 'host-id', d1: 2, d2: 4 }], steps: 6, rollsObserved: 1, animateMovement: true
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
    { id: 21, playerId: 'host-id', d1: 2, d2: 2 },
    { id: 22, playerId: 'guest-id', d1: 3, d2: 5 }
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

test('multiplayer dice and audiovisual hooks preserve server authority, remote sound, and cinematic silence', () => {
  const start = originalGameHtml.indexOf('window.royalBeginMultiplayerRoll = function () {', originalGameHtml.indexOf('const multiplayerFinishedRolls'));
  const finish = originalGameHtml.indexOf('window.royalFinishMultiplayerRoll = async function', start);
  const animationEnd = originalGameHtml.indexOf('window.royalPlayMultiplayerPresentation = function', finish);
  const diceSource = originalGameHtml.slice(start, animationEnd);
  const presentationSource = originalGameHtml.slice(animationEnd, originalGameHtml.indexOf('window.royalAnimateMultiplayerMovement', animationEnd));
  const tauntStart = originalGameHtml.indexOf('function triggerTauntReaction(');
  const tauntSource = originalGameHtml.slice(tauntStart, originalGameHtml.indexOf('function renderPowerCardsPanel()', tauntStart));
  assert.match(diceSource, /die\.animate\(/, '3D die roll uses frame-synchronized Web Animations when available');
  assert.match(diceSource, /performance\.now\(\)/, 'fallback animation derives rotation from elapsed time');
  assert.match(diceSource, /await landing\.finished/, 'authoritative landing waits for the easing animation');
  assert.match(diceSource, /Number\.isInteger\(face\).*face < 1.*face > 6/s, 'only valid server-provided faces can be applied');
  assert.doesNotMatch(diceSource, /Math\.random\(/, 'the multiplayer visual path never rolls client dice');
  assert.match(diceSource, /sfxDiceRoll\(\)/, 'local, remote human, and AI roll starts reuse the original sound');
  assert.match(diceSource, /multiplayerFinishedRolls\.has\(key\)/, 'duplicate confirmed roll ids are idempotent');
  assert.match(presentationSource, /multiplayerPresentationSeen\.has\(key\)/, 'duplicate Realtime events cannot repeat dialogue or effects');
  assert.match(presentationSource, /triggerAutomaticTaunt\(5/, 'confirmed doubles reuse the original dialogue');
  assert.match(originalGameHtml, /if \(window\.__royalCinematicActive\) return;/, 'gameplay tones stop while the ending cinematic owns audio');
  assert.match(tauntSource, /if \(window\.__royalCinematicActive\) return;/, 'dialogue does not overlap the ending cinematic');
  assert.match(tauntSource, /sfxTaunt\(taunt\.id\)/, 'the original taunt renderer and sound remain intact');
  assert.match(boardClientSource, /collectPresentationEvents\(previous, mapped\)\.filter\(acceptPresentationEvent\)/, 'only new consecutive confirmed events reach presentation hooks');
});

test('roll presenter deduplicates local, remote, AI, and multi-roll audio-animation callbacks', async () => {
  const starts = [];
  const finishes = [];
  const presenter = createConfirmedRollPresenter({
    begin: () => starts.push('roll-sound-and-animation'),
    finish: async (dice, revision, id) => finishes.push({ dice, revision, id })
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

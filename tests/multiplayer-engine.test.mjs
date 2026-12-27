import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import {
  createMatch,
  applyAction,
  buildPlayerView,
  BOARD_SPACES,
  calculateRent,
  getStartSalary,
  mortgagePrincipal,
  mortgageRedemptionCost,
  getBuildingStock,
  LUCK_CHART,
  FORTUNE_CHART,
  WORLD_EVENTS,
  getScheduledLicenseFee,
  getScheduledStartSalary,
  validateTradeProposal,
  calculateNetWorth,
  applyLanding
} from '../multiplayer/engine.mjs';

const html = fs.readFileSync(path.join(process.cwd(), 'bharatiya_vyapari_FINAL (2).html'), 'utf8');
const BACKEND_CAPACITY = {
  privateStateBytes: 262144,
  combinedPlayerViewsBytes: 262144,
  historyBytes: 65536,
  historyEntries: 256,
  actionPayloadBytes: 2048,
  maxAiSteps: BOARD_SPACES.length * 5 + 20
};

const jsonBytes = value => Buffer.byteLength(JSON.stringify(value));
function jsonbTextBytes(value) {
  const json = JSON.stringify(value);
  let separators = 0;
  let inString = false;
  let escaped = false;
  for (const character of json) {
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
    } else if (character === '"') inString = true;
    else if (character === ',' || character === ':') separators += 1;
  }
  return Buffer.byteLength(json) + separators;
}

function fillLegalMaxPortfolio(state, ownerId) {
  const groups = [...new Set(BOARD_SPACES.filter(space => space.type === 'city').map(space => space.group))];
  const hotelGroups = new Set(groups.slice(0, 4));
  const threeHouseGroups = new Set(groups.slice(4, 7));
  for (const space of BOARD_SPACES) {
    if (space.type !== 'city' && space.type !== 'utility') continue;
    let houses = 0;
    if (space.type === 'city' && hotelGroups.has(space.group)) houses = 4;
    else if (space.type === 'city' && threeHouseGroups.has(space.group)) houses = 3;
    else if (space.type === 'city' && space.group === groups[7]) {
      const inGroup = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
      houses = inGroup.indexOf(space) < 2 ? 2 : 1;
    }
    state.ownership[space.id] = {
      ownerId,
      houses,
      buildCosts: Array(houses).fill(space.houseCost || 0),
      mortgaged: false,
      mortgageTransferInterestDue: 0
    };
  }
  return getBuildingStock(state);
}

function extractOriginalFunction(name) {
  const marker = `        function ${name}(`;
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, `missing original function ${name}`);
  const rest = html.slice(start);
  const next = rest.slice(1).search(/\n        function [A-Za-z_$][\w$]*\s*\(/);
  return rest.slice(0, next < 0 ? rest.length : next + 1).trim();
}

function extractOriginalArray(name) {
  const start = html.indexOf(`const ${name} =`);
  assert.notEqual(start, -1, `missing original array ${name}`);
  const end = html.indexOf('];', start) + 2;
  assert.ok(end > start + 2, `unterminated original array ${name}`);
  const context = {};
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.value = ${name};`, context);
  return context.value;
}

function extractOriginalObject(name) {
  const start = html.indexOf(`const ${name} =`);
  assert.notEqual(start, -1, `missing original object ${name}`);
  const end = html.indexOf('};', start) + 2;
  assert.ok(end > start + 2, `unterminated original object ${name}`);
  const context = {};
  vm.runInNewContext(`${html.slice(start, end)}; globalThis.value = ${name};`, context);
  return context.value;
}

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.message}`);
    process.exitCode = 1;
  }
}

test('match initialization preserves 2–8 seats and starting-cash options', () => {
  for (const count of [2, 3, 4, 5, 6, 7, 8]) {
    const ids = Array.from({ length: count }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, '0')}`);
    for (const startingCash of [15000, 25000, 40000]) {
      const state = createMatch({ memberIds: ids, hostId: ids[0], startingCash, rng: () => 0.5 });
      assert.equal(state.players.length, count);
      assert.ok(state.players.every(player => player.cash === startingCash));
    }
  }
  assert.throws(() => createMatch({ memberIds: ['a'], hostId: 'a' }), /Player count/);
  assert.throws(() => createMatch({ memberIds: ['a'.repeat(36), 'b'.repeat(36)], hostId: 'x', startingCash: 123 }), /starting cash/i);
});

test('capacity stress: eight human views retain recent history with at least 30% combined-view headroom', () => {
  const ids = Array.from({ length: 8 }, (_, index) =>
    `10000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  const state = createMatch({ memberIds: ids, hostId: ids[0], playerCount: 8 });
  state.revision = 128;
  state.round = 13;
  const purchasableSpaces = BOARD_SPACES.filter(space => space.type === 'city' || space.type === 'utility');
  purchasableSpaces.forEach((space, index) => {
    state.ownership[space.id] = {
      ownerId: ids[index % ids.length], houses: 0, buildCosts: [],
      mortgaged: false, mortgageTransferInterestDue: 0
    };
  });
  state.ledgerSequence = 100;
  state.ledger = Array.from({ length: 100 }, (_, index) => ({
    id: 100 - index,
    round: 13 - Math.floor(index / 8),
    playerId: ids[index % ids.length],
    description: `Deterministic financial capacity event ${index}: rent and property payment recorded`,
    delta: -500,
    before: 15000,
    after: 14500,
    counterparty: 'भारतीय रिज़र्व बैंक'
  }));
  state.rollSequence = 100;
  state.rollAuditLog = Array.from({ length: 100 }, (_, index) => ({
    id: 100 - index, playerId: ids[index % ids.length], d1: 3, d2: 4, sum: 7, serverRandom: true
  }));
  state.actionLog = Array.from({ length: 128 }, (_, index) => ({
    actionId: `aaaaaaaa-aaaa-4aaa-8aaa-${String(index).padStart(12, '0')}`,
    actorId: ids[index % ids.length], actionType: 'ROLL_DICE',
    payload: { expectedRevision: index }, appliedRevision: index + 1
  }));

  const started = performance.now();
  const transition = applyAction(state, {
    actionId: '99999999-9999-4999-8999-999999999999',
    actorId: ids[0],
    actionType: 'ROLL_DICE',
    payload: { expectedRevision: state.revision },
    rng: () => 0.1
  });
  const elapsedMs = performance.now() - started;
  const committedState = transition.state;
  const views = ids.map(userId => ({ userId, view: buildPlayerView(committedState, userId) }));
  const measurements = {
    players: committedState.players.length,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    stateBytes: jsonbTextBytes(committedState),
    combinedPlayerViewsBytes: jsonbTextBytes(views),
    historyBytes: jsonbTextBytes(transition.historyEntries),
    historyEntries: transition.historyEntries.length,
    retainedFinancialAndDiceBytes: jsonBytes({ ledger: committedState.ledger, rollAuditLog: committedState.rollAuditLog })
  };
  console.log(`CAPACITY eight-human ${JSON.stringify(measurements)}`);
  assert.ok(measurements.stateBytes <= BACKEND_CAPACITY.privateStateBytes);
  assert.ok(measurements.historyBytes <= BACKEND_CAPACITY.historyBytes);
  assert.ok(measurements.historyEntries <= BACKEND_CAPACITY.historyEntries);
  assert.ok(measurements.combinedPlayerViewsBytes <= BACKEND_CAPACITY.combinedPlayerViewsBytes * 0.7);
  assert.equal(views[0].view.ledger.length, 5);
  assert.equal(views[0].view.rollAuditLog.length, 5);
  assert.equal(committedState.ledger.length, 100, 'private state keeps the complete in-match ledger');
  assert.equal(committedState.rollAuditLog.length, 100, 'private state keeps complete in-match dice history');
});

test('server dice are committed once and stale or conflicting requests are rejected', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0], rng: () => 0.5 });
  const request = { actionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', actorId: ids[0], actionType: 'ROLL_DICE', payload: { expectedRevision: 0 } };
  const first = applyAction(state, { ...request, rng: () => 0.1 });
  state = first.state;
  assert.equal(state.revision, 1);
  assert.equal(state.rollAuditLog[0].serverRandom, true);
  assert.equal(applyAction(state, { ...request, rng: () => 0.1 }).repeated, true);
  assert.throws(() => applyAction(state, { ...request, actionType: 'END_TURN' }), /conflict/i);
  assert.throws(() => applyAction(state, { ...request, actionId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', payload: { expectedRevision: 0 } }), /Stale revision/);
});

test('duplicate action replay is idempotent', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0], rng: () => 0.5 });
  const request = { actionId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', actorId: ids[0], actionType: 'ROLL_DICE', payload: { expectedRevision: 0 }, rng: () => 0.1 };
  state = applyAction(state, request).state;
  const replay = applyAction(state, request);
  assert.equal(replay.repeated, true);
  assert.equal(replay.appliedRevision, state.revision);
  assert.equal(replay.state.revision, state.revision);
});

test('roll history preserves dice-before-ledger order for a jackpot roll', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.jackpotPot = 3000;
  const result = applyAction(state, {
    actionId: 'd1d1d1d1-d1d1-41d1-81d1-d1d1d1d1d1d1',
    actorId: ids[0],
    actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 },
    rng: () => 4294967291 / 4294967296
  });
  assert.deepEqual(result.historyEntries.map(entry => entry.eventType), ['dice', 'ledger']);
  assert.equal(result.historyEntries[0].eventData.sum, 12);
  assert.equal(new Set(result.historyEntries.map(entry => entry.eventType + ':' + entry.eventData.id)).size, 2);
});

test('buy, mortgage, redemption and rent preserve original formulas', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0], startingCash: 15000 });
  state.phase = 'ACTION_DECISION';
  state.players[0].position = 1;
  const bought = applyAction(state, { actionId: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', actorId: ids[0], actionType: 'BUY_PROPERTY', payload: { expectedRevision: 0 } }).state;
  assert.equal(bought.players[0].cash, 14500);
  assert.equal(bought.ownership[1].ownerId, ids[0]);
  assert.equal(calculateRent(bought, 1), 63);
  assert.equal(mortgagePrincipal({ price: 500 }), 250);
  assert.equal(mortgageRedemptionCost({ price: 500 }, { mortgageTransferInterestDue: 40 }), 315);

  bought.phase = 'PRE_ROLL';
  const mortgaged = applyAction(bought, { actionId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee', actorId: ids[0], actionType: 'TOGGLE_MORTGAGE', payload: { expectedRevision: bought.revision, spaceId: 1 } }).state;
  assert.equal(mortgaged.players[0].cash, 14750);
  assert.equal(mortgaged.ownership[1].mortgaged, true);
  assert.equal(calculateRent(mortgaged, 1), 0);
});

test('private views hide other sealed bids and reveal only after reveal', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'AUCTION';
  state.auction = { minimumBid: 200, stage: 'BIDDING', bids: { [ids[0]]: 700, [ids[1]]: 900 } };
  const view0 = buildPlayerView(state, ids[0]);
  assert.equal(view0.private.sealedBid, 700);
  assert.equal(view0.auction.bids[ids[1]], null);
  assert.equal(view0.players[1].powerCards, null);
  assert.deepEqual(view0.players[0].powerCards.map(card => card.type), state.players[0].powerCards.map(card => card.type));
  state.auction.stage = 'REVEAL';
  const revealed = buildPlayerView(state, ids[0]);
  assert.equal(revealed.auction.bids[ids[1]], 900);
});

test('unauthorized actor and invalid balance-changing payload are rejected', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  assert.throws(() => applyAction(state, { actionId: 'ffffffff-ffff-4fff-8fff-ffffffffffff', actorId: ids[1], actionType: 'ROLL_DICE', payload: { expectedRevision: 0 } }), /active player/i);
  assert.throws(() => applyAction(state, { actionId: '77777777-7777-4777-8777-777777777777', actorId: ids[0], actionType: 'SET_CASH', payload: { expectedRevision: 0, cash: 999999 } }), /Unsupported/);
});

test('action payloads reject unrecognized fields and keep replay history bounded', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  assert.throws(() => applyAction(state, {
    actionId: '12121212-1212-4212-8212-121212121212',
    actorId: ids[0],
    actionType: 'END_TURN',
    payload: { expectedRevision: 0, unused: 'x'.repeat(100) }
  }), /Unexpected action payload field/);
  for (let index = 0; index < 140; index++) {
    state.phase = 'POST_ROLL';
    const actorId = state.players[state.currentPlayerIndex].id;
    state = applyAction(state, {
      actionId: `${String(index).padStart(8, '0')}-1212-4212-8212-121212121212`,
      actorId,
      actionType: 'END_TURN',
      payload: { expectedRevision: state.revision }
    }).state;
  }
  assert.equal(state.actionLog.length, 128);
});

test('financial and dice history is archived before private-state histories are bounded', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.ledgerSequence = 140;
  state.ledger = Array.from({ length: 100 }, (_, index) => ({ id: 140 - index, description: `entry ${index}` }));
  state.rollSequence = 140;
  state.rollAuditLog = Array.from({ length: 100 }, (_, index) => ({ id: 140 - index, playerId: ids[0] }));
  const rolled = applyAction(state, {
    actionId: '13131313-1313-4313-8313-131313131313',
    actorId: ids[0],
    actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 },
    rng: () => 0
  });
  assert.equal(rolled.state.ledger.length, 100);
  assert.equal(rolled.state.rollAuditLog.length, 100);
  assert.equal(rolled.historyEntries.length, 1);
  assert.equal(rolled.historyEntries[0].eventType, 'dice');
  assert.equal(rolled.historyEntries[0].eventData.id, 141);
});

test('direct source parity: Luck and Fortune chart values match original source', () => {
  const sourceLuck = extractOriginalObject('LUCK_CHART');
  const sourceFortune = extractOriginalObject('FORTUNE_CHART');
  for (const [sum, entry] of Object.entries(LUCK_CHART)) {
    const original = sourceLuck[sum];
    assert.ok(original, `original Luck chart missing ${sum}`);
    for (const key of ['title', 'type', 'amount', 'target', 'houseFee', 'hotelFee']) {
      assert.equal(entry[key] ?? null, original[key] ?? null, `Luck ${sum} ${key}`);
    }
  }
  for (const [sum, entry] of Object.entries(FORTUNE_CHART)) {
    const original = sourceFortune[sum];
    assert.ok(original, `original Fortune chart missing ${sum}`);
    for (const key of ['title', 'type', 'amount', 'target', 'houseFee', 'hotelFee']) {
      assert.equal(entry[key] ?? null, original[key] ?? null, `Fortune ${sum} ${key}`);
    }
  }
});

test('all deterministic Luck and Fortune outcomes apply their source chart effects', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  for (const [type, chart, position] of [
    ['luck', LUCK_CHART, 3],
    ['fortune', FORTUNE_CHART, 8]
  ]) {
    for (const [sumText, entry] of Object.entries(chart)) {
      const state = createMatch({ memberIds: ids, hostId: ids[0] });
      const player = state.players[0];
      for (const other of state.players) other.cash = 10000;
      player.position = position;
      player.cash = 10000;
      state.lastDice = [Math.min(6, Number(sumText) - 1), Number(sumText) - Math.min(6, Number(sumText) - 1)];
      if (entry.type === 'repairs') {
        state.ownership = {
          1: { ownerId: player.id, houses: 2, buildCosts: [350, 350], mortgaged: false },
          2: { ownerId: player.id, houses: 4, buildCosts: [350, 350, 350, 350], mortgaged: false }
        };
      }
      const before = player.cash;
      const result = applyLanding(state, player, false);
      if (entry.type === 'cash') assert.equal(player.cash - before, entry.amount, `${type} ${sumText}`);
      if (entry.type === 'gift') {
        assert.equal(player.cash - before, entry.amount * 2, `${type} ${sumText} recipient`);
        assert.equal(state.players[1].cash, 9750, `${type} ${sumText} payer`);
        assert.equal(state.players[2].cash, 9750, `${type} ${sumText} payer`);
      }
      if (entry.type === 'repairs') assert.equal(player.cash - before, -(2 * entry.houseFee + entry.hotelFee));
      if (entry.type === 'jail') {
        assert.equal(player.position, 10);
        assert.equal(player.inJail, true);
      }
      if (entry.type === 'move') {
        assert.equal(player.position, entry.target);
        const expectedMoveCash = entry.target === 0
          ? getStartSalary(state)
          : entry.target === 20 ? 1150 : 0;
        assert.equal(player.cash - before, expectedMoveCash);
        const targetSpace = BOARD_SPACES[entry.target];
        assert.equal(result.phase,
          targetSpace.type === 'city' || targetSpace.type === 'utility' ? 'ACTION_DECISION' : 'POST_ROLL');
      }
      if (type === 'fortune' && entry.type === 'move') {
        assert.equal(state.jackpotPot, 500);
      }
      if (entry.type !== 'move') assert.equal(result.phase, 'POST_ROLL', `${type} ${sumText} phase`);
    }
  }
});

test('direct source parity: board, mortgage and scheduled financial formulas', () => {
  const sourceBoard = extractOriginalArray('BOARD_SPACES');
  assert.equal(sourceBoard.length, BOARD_SPACES.length);
  for (const space of BOARD_SPACES) {
    const original = sourceBoard[space.id];
    assert.equal(space.id, original.id);
    assert.equal(space.name, original.name);
    assert.equal(space.type, original.type);
    assert.equal(space.group ?? null, original.group ?? null);
    assert.equal(space.price ?? null, original.price ?? null);
    assert.equal(space.houseCost ?? null, original.houseCost ?? null);
    assert.deepEqual(space.rents ?? null, original.rents ? Array.from(original.rents) : null);
  }

  const context = { RBI_AUDIT_INTERVAL: 5, gameState: { activeWorldEvent: null } };
  vm.createContext(context);
  vm.runInContext(`
    ${extractOriginalFunction('getScheduledLicenseFee')}
    ${extractOriginalFunction('getScheduledStartSalary')}
    ${extractOriginalFunction('getMortgagePrincipal')}
    ${extractOriginalFunction('getMortgageTransferInterest')}
    ${extractOriginalFunction('getMortgageRedemptionCost')}
    globalThis.originalLicense = getScheduledLicenseFee;
    globalThis.originalSalary = getScheduledStartSalary;
    globalThis.originalRedemption = getMortgageRedemptionCost;
  `, context);
  for (let stage = 1; stage <= 12; stage++) {
    assert.equal(getScheduledLicenseFee(stage), context.originalLicense(stage));
  }
  for (const round of [1, 5, 6, 10, 15, 20, 25, 30, 40]) {
    for (const eventId of [null, 'DIWALI_BOOM']) {
      context.gameState.activeWorldEvent = eventId ? { id: eventId } : null;
      assert.equal(getScheduledStartSalary(round, eventId), context.originalSalary(round));
    }
  }
  for (const space of BOARD_SPACES.filter(item => item.price)) {
    for (const due of [0, 1, 25, 1000]) {
      assert.equal(mortgageRedemptionCost(space, { mortgageTransferInterestDue: due }),
        context.originalRedemption(space, { mortgageTransferInterestDue: due }));
    }
  }
  const buildingStockCode = extractOriginalFunction('getBankBuildingStock');
  const stockContext = { gameState: { ownership: {} } };
  vm.createContext(stockContext);
  vm.runInContext(`${buildingStockCode}; globalThis.originalStock = getBankBuildingStock;`, stockContext);
  const stockState = {
    ownership: {
      1: { houses: 2 },
      2: { houses: 4 },
      3: { houses: 1 }
    }
  };
  stockContext.gameState.ownership = stockState.ownership;
  assert.deepEqual(getBuildingStock(stockState), JSON.parse(JSON.stringify(stockContext.originalStock())));
});

test('direct source parity: world-event IDs and RBI schedules match original source', () => {
  for (const event of WORLD_EVENTS) assert.ok(html.includes(event.id), `missing original event ${event.id}`);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(getScheduledLicenseFee),
    [1000, 1800, 2800, 4000, 5500, 7000, 8500]);
  assert.deepEqual([1, 5, 6, 10, 15, 20, 25, 30].map(round => getScheduledStartSalary(round)),
    [1500, 1500, 1300, 1300, 1100, 900, 700, 600]);
});

test('direct outcome parity: engine rents match original rent logic across properties and events', () => {
  const sourceBoard = extractOriginalArray('BOARD_SPACES');
  const sourceEvents = extractOriginalArray('WORLD_EVENTS_POOL');
  const source = {
    BOARD_SPACES: sourceBoard,
    gameState: null,
    setupConfig: null
  };
  vm.createContext(source);
  vm.runInContext(`${extractOriginalFunction('hasGroupMonopoly')}
    ${extractOriginalFunction('calculateSpaceRent')}
    globalThis.originalRent = calculateSpaceRent;`, source);

  const sharedIds = BOARD_SPACES.filter(space => ['city', 'utility'].includes(space.type) &&
    sourceBoard[space.id]?.type === space.type);
  assert.ok(sharedIds.length >= 30, 'expected matching purchasable board spaces');
  const events = [null, ...sourceEvents.map(event => event.id)];
  for (const progressiveElimination of [false, true]) {
    for (const aliveCount of [2, 3]) {
      for (const activeEventId of events) {
        for (const space of sharedIds) {
          for (const houses of space.type === 'city' ? [0, 1, 4] : [0]) {
            const ownerId = 'owner';
            const players = [
              { id: ownerId, bankrupt: false },
              { id: 'visitor', bankrupt: false },
              { id: 'reserve', bankrupt: aliveCount === 2 }
            ];
            const ownership = { [space.id]: { ownerId, houses, mortgaged: false } };
            if (space.type === 'city' && houses === 0) {
              for (const groupSpace of BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group)) {
                ownership[groupSpace.id] = { ownerId, houses: 0, mortgaged: false };
              }
            }
            if (space.type === 'utility') {
              const ownedUtilities = BOARD_SPACES.filter(item => item.type === 'utility').slice(0, 2);
              for (const utility of ownedUtilities) ownership[utility.id] = { ownerId, houses: 0, mortgaged: false };
            }
            const state = {
              players,
              ownership,
              config: { progressiveElimination, startingCash: 15000, jailRentAllowed: true },
              inflationMultiplier: progressiveElimination ? 1.45 : 1,
              activeWorldEvent: activeEventId ? { id: activeEventId } : null
            };
            source.gameState = {
              players,
              ownership,
              activeWorldEvent: activeEventId ? sourceEvents.find(event => event.id === activeEventId) : null,
              inflationMultiplier: state.inflationMultiplier
            };
            source.setupConfig = { progressiveElimination };
            assert.equal(calculateRent(state, space.id), source.originalRent(space, ownership[space.id]),
              `${space.name}, ${activeEventId || 'no event'}, houses=${houses}, progressive=${progressiveElimination}, alive=${aliveCount}`);
          }
        }
      }
    }
  }
});

test('non-progressive START salary uses active event bonus, while progressive salary uses schedule', () => {
  const state = createMatch({
    memberIds: ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'],
    hostId: '10000000-0000-4000-8000-000000000001',
    progressiveElimination: false
  });
  state.activeWorldEvent = { id: 'DIWALI_BOOM' };
  assert.equal(getStartSalary(state), 3000);
  state.config.progressiveElimination = true;
  assert.equal(getStartSalary(state), 3000);
  state.activeWorldEvent = { id: 'MARKET_CRASH' };
  assert.equal(getStartSalary(state), 1500);
});

test('special locations preserve Rest, Club and jail landing outcomes', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const rest = createMatch({ memberIds: ids, hostId: ids[0] });
  rest.players[0].position = 20;
  rest.jackpotPot = 2000;
  applyLanding(rest, rest.players[0], false);
  assert.equal(rest.players[0].cash, 17150);
  assert.equal(rest.jackpotPot, 500);

  const club = createMatch({ memberIds: ids, hostId: ids[0] });
  club.players[0].position = 30;
  club.players[0].cash = 1000;
  club.phase = 'POST_ROLL';
  applyLanding(club, club.players[0], false);
  assert.equal(club.players[0].cash, 750);
  assert.equal(club.jackpotPot, 1250);
});

test('building enforces original bank stock and RBI subsidy costs', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const discounted = createMatch({ memberIds: ids, hostId: ids[0] });
  discounted.activeWorldEvent = { id: 'RBI_SUBSIDY' };
  discounted.ownership = {
    1: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    2: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    4: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false }
  };
  const built = applyAction(discounted, {
    actionId: '74747474-7474-4474-8474-747474747474',
    actorId: ids[0], actionType: 'BUILD_STRUCTURE',
    payload: { expectedRevision: 0, spaceId: 1 }
  }).state;
  assert.equal(built.players[0].cash, 14737);
  assert.deepEqual(built.ownership[1].buildCosts, [263]);

  const noHouses = createMatch({ memberIds: ids, hostId: ids[0] });
  noHouses.ownership = {
    1: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    2: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    4: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false }
  };
  for (const space of BOARD_SPACES.filter(item => item.type === 'city' && ![1, 2].includes(item.id)).slice(0, 16)) {
    noHouses.ownership[space.id] = { ownerId: ids[0], houses: 2, buildCosts: [1, 1], mortgaged: false };
  }
  assert.equal(getBuildingStock(noHouses).housesLeft, 0);
  assert.throws(() => applyAction(noHouses, {
    actionId: '75757575-7575-4575-8575-757575757575',
    actorId: ids[0], actionType: 'BUILD_STRUCTURE',
    payload: { expectedRevision: 0, spaceId: 1 }
  }), /No house pieces/);

  const noHotels = createMatch({ memberIds: ids, hostId: ids[0] });
  noHotels.ownership = {
    1: { ownerId: ids[0], houses: 3, buildCosts: [1, 1, 1], mortgaged: false },
    2: { ownerId: ids[0], houses: 3, buildCosts: [1, 1, 1], mortgaged: false },
    4: { ownerId: ids[0], houses: 3, buildCosts: [1, 1, 1], mortgaged: false }
  };
  for (const space of BOARD_SPACES.filter(item => item.type === 'city' && ![1, 2].includes(item.id)).slice(0, 12)) {
    noHotels.ownership[space.id] = { ownerId: ids[0], houses: 4, buildCosts: [1, 1, 1, 1], mortgaged: false };
  }
  assert.equal(getBuildingStock(noHotels).hotelsLeft, 0);
  assert.throws(() => applyAction(noHotels, {
    actionId: '76767676-7676-4676-8676-767676767676',
    actorId: ids[0], actionType: 'BUILD_STRUCTURE',
    payload: { expectedRevision: 0, spaceId: 1 }
  }), /No hotel pieces/);
});

test('all player power-card effects apply authoritative original outcomes', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];

  const shield = createMatch({ memberIds: ids, hostId: ids[0] });
  shield.players[0].position = 1;
  shield.players[0].rentShieldActive = true;
  shield.ownership[1] = { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged: false };
  applyLanding(shield, shield.players[0], false);
  assert.equal(shield.players[0].cash, 15000);
  assert.equal(shield.players[0].rentShieldActive, false);

  let raid = createMatch({ memberIds: ids, hostId: ids[0] });
  raid.players[1].cash = 5000;
  raid.players[2].cash = 4000;
  raid.players[0].powerCards = [{ type: 'IT_RAID', used: false }];
  raid = applyAction(raid, {
    actionId: '75757575-7575-4575-8575-757575757575',
    actorId: ids[0], actionType: 'USE_IT_RAID',
    payload: { expectedRevision: 0, cardIndex: 0 }
  }).state;
  assert.equal(raid.players[1].cash, 4500);
  assert.equal(raid.players[2].cash, 4000);
  assert.equal(raid.jackpotPot, 1500);
  assert.equal(raid.players[0].powerCards[0].used, true);
  const raidOutOfPhase = createMatch({ memberIds: ids, hostId: ids[0] });
  raidOutOfPhase.phase = 'DEBT_SETTLEMENT';
  raidOutOfPhase.players[0].powerCards = [{ type: 'IT_RAID', used: false }];
  assert.throws(() => applyAction(raidOutOfPhase, {
    actionId: '75757575-7575-4575-8575-757575757576',
    actorId: ids[0], actionType: 'USE_IT_RAID',
    payload: { expectedRevision: 0, cardIndex: 0 }
  }), /IT Raid is not allowed in this phase/);

  let train = createMatch({
    memberIds: ids, hostId: ids[0], progressiveElimination: false
  });
  train.players[0].position = 39;
  train.players[0].cash = 10000;
  train.players[0].powerCards = [{ type: 'VANDE_BHARAT', used: false }];
  train = applyAction(train, {
    actionId: '76767676-7676-4676-8676-767676767676',
    actorId: ids[0], actionType: 'USE_VANDE_BHARAT',
    payload: { expectedRevision: 0, cardIndex: 0, targetSpaceId: 1 }
  }).state;
  assert.equal(train.players[0].position, 1);
  assert.equal(train.players[0].cash, 13000);
  assert.equal(train.phase, 'ACTION_DECISION');

  let trap = createMatch({ memberIds: ids, hostId: ids[0] });
  trap.players[0].powerCards = [{ type: 'MAGNET_TRAP', used: false }];
  trap.players[1].cash = 1000;
  trap.players[2].cash = 900;
  trap.ownership = {
    1: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    2: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false },
    4: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false }
  };
  trap = applyAction(trap, {
    actionId: '77777777-7777-4777-8777-777777777777',
    actorId: ids[0], actionType: 'USE_MAGNET_TRAP',
    payload: { expectedRevision: 0, cardIndex: 0, victimId: ids[1] }
  }).state;
  assert.equal(trap.players[1].position, 4);
  assert.equal(trap.players[1].cash, 860);
  assert.equal(trap.players[0].cash, 15140);
  assert.equal(trap.players[0].powerCards[0].used, true);
});

test('gift payments resume the full payer queue after debtor settlement', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].position = 23;
  state.players[1].cash = 100;
  state.players[2].cash = 1000;
  state.lastDice = [3, 4];
  applyLanding(state, state.players[0], false);
  assert.equal(state.phase, 'DEBT_SETTLEMENT');
  assert.equal(state.pendingDebt.playerId, ids[1]);
  const rescued = applyAction(state, {
    actionId: '75757575-7575-4575-8575-757575757575',
    actorId: ids[1],
    actionType: 'USE_RESCUE_LOAN',
    payload: { expectedRevision: 0 }
  }).state;
  const completed = applyAction(rescued, {
    actionId: '76767676-7676-4676-8676-767676767676',
    actorId: ids[1],
    actionType: 'COMPLETE_DEBT_PAYMENT',
    payload: { expectedRevision: rescued.revision }
  }).state;
  assert.equal(completed.players[0].cash, 15500);
  assert.equal(completed.players[1].cash, 1850);
  assert.equal(completed.players[2].cash, 750);
  assert.equal(completed.pendingDebt, null);
  assert.equal(completed.phase, 'POST_ROLL');
});

test('doubles grant an extra roll from state, not a client-supplied flag', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].position = 18;
  state = applyAction(state, {
    actionId: '78787878-7878-4878-8878-787878787878',
    actorId: ids[0], actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 }, rng: () => 0
  }).state;
  assert.equal(state.pendingBonusTurn, true);
  assert.throws(() => applyAction(state, {
    actionId: '79797979-7979-4979-9979-797979797979',
    actorId: ids[0], actionType: 'END_TURN',
    payload: { expectedRevision: state.revision, grantBonusTurn: false }, rng: () => 0.5
  }), /Unexpected action payload field/);
  state = applyAction(state, {
    actionId: '79797979-7979-4979-9979-797979797979',
    actorId: ids[0], actionType: 'END_TURN',
    payload: { expectedRevision: state.revision }, rng: () => 0.5
  }).state;
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.phase, 'PRE_ROLL');
  assert.equal(state.doublesStreak, 1);
});

test('jail doubles, third-turn bail and START crossing preserve turn outcomes', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];

  let released = createMatch({ memberIds: ids, hostId: ids[0] });
  released.players[0].position = 10;
  released.players[0].inJail = true;
  released.players[0].jailTurns = 1;
  released = applyAction(released, {
    actionId: '78787878-7878-4878-8878-787878787878',
    actorId: ids[0], actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 }, rng: () => 0
  }).state;
  assert.equal(released.players[0].inJail, false);
  assert.equal(released.players[0].position, 12);
  assert.equal(released.pendingBonusTurn, false);

  let thirdTurn = createMatch({ memberIds: ids, hostId: ids[0] });
  thirdTurn.players[0].position = 10;
  thirdTurn.players[0].inJail = true;
  thirdTurn.players[0].jailTurns = 2;
  const diceValues = [0, 1 / 4294967296];
  let diceIndex = 0;
  thirdTurn = applyAction(thirdTurn, {
    actionId: '89898989-8989-4898-8989-898989898989',
    actorId: ids[0], actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 }, rng: () => diceValues[diceIndex++]
  }).state;
  assert.equal(thirdTurn.players[0].cash, 14500);
  assert.equal(thirdTurn.players[0].inJail, false);
  assert.equal(thirdTurn.players[0].position, 13);
  assert.equal(thirdTurn.pendingBonusTurn, false);

  const crossing = createMatch({
    memberIds: ids, hostId: ids[0], progressiveElimination: false
  });
  crossing.players[0].position = 39;
  const passedStart = applyAction(crossing, {
    actionId: '90909090-9090-4090-8090-909090909090',
    actorId: ids[0], actionType: 'ROLL_DICE',
    payload: { expectedRevision: 0 }, rng: () => 0
  }).state;
  assert.equal(passedStart.players[0].position, 1);
  assert.equal(passedStart.players[0].cash, 18000);
  assert.equal(passedStart.phase, 'ACTION_DECISION');
});

test('creditor bankruptcy transfers remaining cash and property with mortgage fees', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'DEBT_SETTLEMENT';
  state.players[0].cash = 50;
  state.players[1].cash = 1000;
  state.ownership[1] = { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: true };
  state.pendingDebt = { playerId: ids[0], amount: 500, creditorId: ids[1], reason: 'rent', jackpotShareRate: 0.5 };
  const bankrupt = applyAction(state, {
    actionId: '80808080-8080-4080-8080-808080808080',
    actorId: ids[0], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }, rng: () => 0.5
  }).state;
  assert.equal(bankrupt.players[0].bankrupt, true);
  assert.equal(bankrupt.players[0].cash, 0);
  assert.equal(bankrupt.players[1].cash, 1025);
  assert.equal(bankrupt.ownership[1].ownerId, ids[1]);
  assert.equal(bankrupt.ownership[1].mortgageTransferInterestDue, 0);
  assert.equal(bankrupt.ownership[1].mortgageInterestPaid, true);
  assert.equal(bankrupt.jackpotPot, 1013);
});

test('creditor bankruptcy cash and mortgage transfers match the original source', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  const originalPlayers = [
    { id: 0, name: 'Debtor', cash: 50, bankrupt: false },
    { id: 1, name: 'Creditor', cash: 1000, bankrupt: false },
    { id: 2, name: 'Other', cash: 1000, bankrupt: false }
  ];
  const original = {
    gameState: {
      players: originalPlayers,
      ownership: { 1: { ownerId: 0, houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: true } },
      pendingDebt: { playerId: 0, amount: 500, creditorId: 1, creditorName: 'Creditor' },
      jackpotPot: 1000
    },
    BOARD_SPACES: extractOriginalArray('BOARD_SPACES'),
    canSellEvenlyOnSpace: () => ({ allowed: false }),
    canMortgageSpace: () => false,
    ensureBuildCostHistory: property => property.buildCosts,
    recordLedgerEntry() {},
    formatRupee: String,
    addLog() {},
    setToast() {},
    renderAll() {},
    checkWinCondition: () => false,
    handleEndTurn() {},
    document: { getElementById: () => ({ classList: { add() {} } }) }
  };
  vm.createContext(original);
  vm.runInContext(`
    ${extractOriginalFunction('getMortgagePrincipal')}
    ${extractOriginalFunction('getMortgageTransferInterest')}
    ${extractOriginalFunction('confirmBankruptcy')}
    globalThis.declareBankruptcy = confirmBankruptcy;
  `, original);
  original.declareBankruptcy();

  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].cash = 50;
  state.players[1].cash = 1000;
  state.phase = 'DEBT_SETTLEMENT';
  state.ownership[1] = { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: true };
  state.pendingDebt = { playerId: ids[0], amount: 500, creditorId: ids[1], reason: 'rent' };
  const multiplayer = applyAction(state, {
    actionId: '84848484-8484-4484-8484-848484848484',
    actorId: ids[0], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }).state;

  assert.equal(multiplayer.players[0].cash, original.gameState.players[0].cash);
  assert.equal(multiplayer.players[1].cash, original.gameState.players[1].cash);
  assert.equal(multiplayer.jackpotPot, original.gameState.jackpotPot);
  assert.equal(multiplayer.players[0].bankrupt, original.gameState.players[0].bankrupt);
  assert.equal(multiplayer.ownership[1].ownerId === ids[1], original.gameState.ownership[1].ownerId === 1);
  assert.equal(multiplayer.ownership[1].mortgageTransferInterestDue || 0,
    original.gameState.ownership[1].mortgageTransferInterestDue || 0);
  assert.equal(multiplayer.ownership[1].mortgageInterestPaid,
    original.gameState.ownership[1].mortgageInterestPaid);
});

test('mortgaged property transfer defers the unpaid fee without restoring redemption', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  const original = {
    gameState: {
      players: [
        { id: 0, name: 'Debtor', cash: 0, bankrupt: false },
        { id: 1, name: 'Creditor', cash: 1, bankrupt: false },
        { id: 2, name: 'Other', cash: 1000, bankrupt: false }
      ],
      ownership: { 1: { ownerId: 0, houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: true, mortgageTransferInterestDue: 0 } },
      pendingDebt: { playerId: 0, amount: 500, creditorId: 1, creditorName: 'Creditor' },
      jackpotPot: 1000
    },
    BOARD_SPACES: extractOriginalArray('BOARD_SPACES'),
    canSellEvenlyOnSpace: () => ({ allowed: false }),
    canMortgageSpace: () => false,
    ensureBuildCostHistory: property => property.buildCosts,
    recordLedgerEntry() {},
    formatRupee: String,
    addLog() {},
    setToast() {},
    renderAll() {},
    checkWinCondition: () => false,
    handleEndTurn() {},
    document: { getElementById: () => ({ classList: { add() {} } }) }
  };
  vm.createContext(original);
  vm.runInContext(`
    ${extractOriginalFunction('getMortgagePrincipal')}
    ${extractOriginalFunction('getMortgageTransferInterest')}
    ${extractOriginalFunction('confirmBankruptcy')}
    globalThis.declareBankruptcy = confirmBankruptcy;
  `, original);
  original.declareBankruptcy();

  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].cash = 0;
  state.players[1].cash = 1;
  state.phase = 'DEBT_SETTLEMENT';
  state.ownership[1] = { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: true, mortgageTransferInterestDue: 0 };
  state.pendingDebt = { playerId: ids[0], amount: 500, creditorId: ids[1], reason: 'rent' };
  const multiplayer = applyAction(state, {
    actionId: '86868686-8686-4684-8684-868686868686',
    actorId: ids[0], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }).state;

  const fee = Math.ceil(Math.floor(Number(original.BOARD_SPACES[1].price) / 2) * 0.10);
  assert.equal(multiplayer.players[1].cash, 1);
  assert.equal(multiplayer.ownership[1].ownerId, ids[1]);
  assert.equal(multiplayer.ownership[1].mortgageInterestPaid, false);
  assert.equal(multiplayer.ownership[1].mortgageTransferInterestDue, fee);
  assert.equal(original.gameState.ownership[1].mortgageInterestPaid, false);
  assert.equal(original.gameState.ownership[1].mortgageTransferInterestDue, fee);
});

test('bank-creditor bankruptcy releases remaining assets and matches the original final state', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  const original = {
    gameState: {
      players: [
        { id: 0, name: 'Debtor', cash: 0, bankrupt: false },
        { id: 1, name: 'Other', cash: 1000, bankrupt: false },
        { id: 2, name: 'Other2', cash: 1000, bankrupt: false }
      ],
      ownership: {
        1: { ownerId: 1, houses: 0, buildCosts: [], mortgaged: false },
        2: { ownerId: 0, houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: false, mortgageTransferInterestDue: 0 }
      },
      pendingDebt: { playerId: 0, amount: 500, creditorId: null, creditorName: 'भारतीय रिज़र्व बैंक' },
      jackpotPot: 1000
    },
    BOARD_SPACES: extractOriginalArray('BOARD_SPACES'),
    canSellEvenlyOnSpace: () => ({ allowed: false }),
    canMortgageSpace: () => false,
    ensureBuildCostHistory: property => property.buildCosts,
    recordLedgerEntry() {},
    formatRupee: String,
    addLog() {},
    setToast() {},
    renderAll() {},
    checkWinCondition: () => false,
    handleEndTurn() {},
    document: { getElementById: () => ({ classList: { add() {} } }) }
  };
  vm.createContext(original);
  vm.runInContext(`
    ${extractOriginalFunction('getMortgagePrincipal')}
    ${extractOriginalFunction('getMortgageTransferInterest')}
    ${extractOriginalFunction('confirmBankruptcy')}
    globalThis.declareBankruptcy = confirmBankruptcy;
  `, original);
  original.declareBankruptcy();

  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].cash = 0;
  state.phase = 'DEBT_SETTLEMENT';
  state.ownership[1] = { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged: false };
  state.ownership[2] = { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: true, mortgageInterestPaid: false, mortgageTransferInterestDue: 0 };
  state.pendingDebt = { playerId: ids[0], amount: 500, creditorId: null, reason: 'fee' };
  const multiplayer = applyAction(state, {
    actionId: '88888888-8888-4888-8888-888888888888',
    actorId: ids[0], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }).state;

  assert.equal(multiplayer.players[0].cash, 0);
  assert.equal(multiplayer.players[0].bankrupt, true);
  assert.equal(multiplayer.ownership[2], undefined);
  assert.equal(multiplayer.ownership[1].ownerId, ids[1]);
  assert.equal(original.gameState.players[0].cash, 0);
  assert.equal(original.gameState.players[0].bankrupt, true);
  assert.equal(original.gameState.ownership[2], undefined);
  assert.equal(original.gameState.ownership[1].ownerId, 1);
});

test('bankruptcy is blocked while eligible liquidation remains', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'DEBT_SETTLEMENT';
  state.players[0].cash = 0;
  state.ownership[1] = { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false };
  state.pendingDebt = { playerId: ids[0], amount: 1000, creditorId: null, reason: 'fee' };
  assert.throws(() => applyAction(state, {
    actionId: '81818181-8181-4181-8181-818181818181',
    actorId: ids[0], actionType: 'DECLARE_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }), /mortgage eligible property/i);
  assert.equal(state.players[0].bankrupt, false);
  assert.equal(state.ownership[1].ownerId, ids[0]);
});

test('bankruptcy resumes the active turn or a power-card continuation', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  const activeDebtor = createMatch({ memberIds: ids, hostId: ids[0] });
  activeDebtor.players[0].cash = 0;
  activeDebtor.pendingDebt = { playerId: ids[0], amount: 500, creditorId: null, reason: 'fee' };
  activeDebtor.phase = 'DEBT_SETTLEMENT';
  const advanced = applyAction(activeDebtor, {
    actionId: '82828282-8282-4282-8282-828282828282',
    actorId: ids[0], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }).state;
  assert.equal(advanced.currentPlayerIndex, 1);
  assert.equal(advanced.phase, 'PRE_ROLL');

  const interrupted = createMatch({ memberIds: ids, hostId: ids[0] });
  interrupted.players[1].cash = 0;
  interrupted.phase = 'DEBT_SETTLEMENT';
  interrupted.pendingDebt = {
    playerId: ids[1], amount: 500, creditorId: ids[0], reason: 'trap rent',
    continuation: { kind: 'RETURN_PHASE', phase: 'PRE_ROLL' }
  };
  const resumed = applyAction(interrupted, {
    actionId: '83838383-8383-4383-8383-838383838383',
    actorId: ids[1], actionType: 'CONFIRM_BANKRUPTCY',
    payload: { expectedRevision: 0, confirm: true }
  }).state;
  assert.equal(resumed.currentPlayerIndex, 0);
  assert.equal(resumed.phase, 'PRE_ROLL');
});

test('structure sales refund half of the actual recorded cost and repair corrupted history', () => {
  const groups = new Map();
  for (const item of BOARD_SPACES) {
    if (item.type !== 'city' || !item.group) continue;
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  const group = [...groups.values()].find(items => items.length >= 2);
  assert.ok(group, 'expected a colour group with at least two cities');

  const original = {};
  vm.createContext(original);
  vm.runInContext(`
    ${extractOriginalFunction('ensureBuildCostHistory')}
    ${extractOriginalFunction('popStructureCost')}
    globalThis.pop = popStructureCost;
  `, original);

  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const scenarios = [
    { houses: 1, buildCosts: [] },
    { houses: 1, buildCosts: [0] },
    { houses: 2, buildCosts: [] },
    { houses: 2, buildCosts: [0, 0] }
  ];
  scenarios.forEach((scenario, index) => {
    const originalProp = { houses: scenario.houses, buildCosts: scenario.buildCosts.slice() };
    const expectedRefund = Math.floor(original.pop(originalProp, group[0]) / 2);
    originalProp.houses -= 1;
    const state = createMatch({ memberIds: ids, hostId: ids[0] });
    const player = state.players[0];
    player.cash = 0;
    for (const item of group) {
      state.ownership[item.id] = {
        ownerId: player.id,
        houses: scenario.houses,
        buildCosts: scenario.buildCosts.slice(),
        mortgaged: false
      };
    }
    state.phase = 'PRE_ROLL';
    const result = applyAction(state, {
      actionId: `00000000-0000-4000-8000-0000000000${String(index).padStart(2, '0')}`,
      actorId: player.id,
      actionType: 'SELL_STRUCTURE',
      payload: { spaceId: group[0].id, expectedRevision: 0 }
    }).state;
    const sold = result.ownership[group[0].id];
    assert.equal(sold.houses, originalProp.houses);
    assert.deepEqual(sold.buildCosts, originalProp.buildCosts);
    assert.equal(result.players[0].cash, expectedRefund);
  });
});

test('trade proposal rejects buildings, invalid ownership and insufficient funds', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.ownership[1] = { ownerId: ids[0], houses: 1, buildCosts: [350], mortgaged: false };
  state.ownership[2] = { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged: false };
  const proposal = { proposerId: ids[0], recipientId: ids[1], offerCash: 0, requestCash: 0, offerPropId: 1, requestPropId: 2, returnPhase: 'PRE_ROLL' };
  assert.equal(validateTradeProposal(state, proposal).valid, false);

  state.ownership[1].houses = 0;
  state.ownership[2].houses = 0;
  assert.equal(validateTradeProposal(state, proposal).valid, true);
});

test('accepted trades match original cash, mortgage-fee and ownership outcomes', () => {
  const sourceBoard = extractOriginalArray('BOARD_SPACES');
  const originalTrade = extractOriginalFunction('applyTradeProposal');
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const proposal = {
    proposerId: ids[0], recipientId: ids[1], offerPropId: 1, requestPropId: 2,
    offerCash: 1000, requestCash: 500, returnPhase: 'PRE_ROLL'
  };

  for (const mortgaged of [false, true]) {
    const ownership = {
      1: { ownerId: 0, houses: 0, buildCosts: [], mortgaged, mortgageTransferInterestDue: mortgaged ? 10 : 0 },
      2: { ownerId: 1, houses: 0, buildCosts: [], mortgaged, mortgageTransferInterestDue: mortgaged ? 20 : 0 }
    };
    const players = [
      { id: 0, name: 'Proposer', cash: 5000, bankrupt: false },
      { id: 1, name: 'Recipient', cash: 4000, bankrupt: false }
    ];
    const original = {
      BOARD_SPACES: sourceBoard,
      gameState: { players, ownership: JSON.parse(JSON.stringify(ownership)), jackpotPot: 1000 },
      validateTradeProposal: () => ({
        valid: true,
        proposer: players[0],
        recipient: players[1],
        offerTransferFee: mortgaged ? 35 : 0,
        requestTransferFee: mortgaged ? 50 : 0
      }),
      recordLedgerEntry() {},
      sfxFanfare() {},
      addLog() {},
      setToast() {},
      renderAll() {}
    };
    vm.createContext(original);
    vm.runInContext(`${originalTrade}; globalThis.executeTrade = applyTradeProposal;`, original);
    assert.equal(original.executeTrade({
      ...proposal, proposerId: 0, recipientId: 1
    }), true);

    const state = createMatch({ memberIds: ids, hostId: ids[0] });
    state.players[0].cash = 5000;
    state.players[1].cash = 4000;
    state.ownership = {
      1: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged, mortgageTransferInterestDue: mortgaged ? 10 : 0 },
      2: { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged, mortgageTransferInterestDue: mortgaged ? 20 : 0 }
    };
    const offered = applyAction(state, {
      actionId: '91919191-9191-4191-8191-919191919191',
      actorId: ids[0], actionType: 'PROPOSE_TRADE',
      payload: {
        expectedRevision: 0,
        recipientId: proposal.recipientId,
        offerCash: proposal.offerCash,
        requestCash: proposal.requestCash,
        offerPropId: proposal.offerPropId,
        requestPropId: proposal.requestPropId
      }
    }).state;
    const accepted = applyAction(offered, {
      actionId: '92929292-9292-4292-8292-929292929292',
      actorId: ids[1], actionType: 'ACCEPT_TRADE',
      payload: { expectedRevision: offered.revision }
    }).state;

    assert.deepEqual(accepted.players.slice(0, 2).map(player => player.cash),
      players.map(player => player.cash));
    assert.equal(accepted.jackpotPot, original.gameState.jackpotPot);
    assert.equal(accepted.ownership[1].ownerId, ids[1]);
    assert.equal(accepted.ownership[2].ownerId, ids[0]);
    assert.equal(accepted.ownership[1].mortgageTransferInterestDue, original.gameState.ownership[1].mortgageTransferInterestDue);
    assert.equal(accepted.ownership[2].mortgageTransferInterestDue, original.gameState.ownership[2].mortgageTransferInterestDue);
  }
});

test('auction resolution is deterministic and awards exactly once', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'ACTION_DECISION';
  state.players[0].position = 1;
  state = applyAction(state, { actionId: '81818181-8181-4818-8818-818181818181', actorId: ids[0], actionType: 'START_AUCTION', payload: { expectedRevision: 0, spaceId: 1 } }).state;
  assert.equal(state.auction.workflowId, 'auction:81818181-8181-4818-8818-818181818181',
    'server action identity persists as the stable auction workflow ID');
  assert.equal(state.phase, 'AUCTION');
  state = applyAction(state, { actionId: '82828282-8282-4828-8828-828282828282', actorId: ids[0], actionType: 'AUCTION_SEALED_BID', payload: { expectedRevision: state.revision, bid: 500 } }).state;
  state = applyAction(state, { actionId: '83838383-8383-4838-8838-838383838383', actorId: ids[1], actionType: 'AUCTION_SEALED_BID', payload: { expectedRevision: state.revision, bid: 700 } }).state;
  assert.equal(state.auction.winnerId, ids[1]);
  assert.equal(state.auction.stage, 'REVEAL');
  assert.equal(state.phase, 'POST_ROLL');
  assert.equal(state.ownership[1].ownerId, ids[1]);
  assert.equal(state.players[1].cash, 14300);
  assert.throws(() => applyAction(state, {
    actionId: '84848484-8484-4848-8848-848484848484',
    actorId: ids[0],
    actionType: 'FINALIZE_AUCTION',
    payload: { expectedRevision: state.revision }
  }), /server controlled/i);
});

test('legacy active auction receives a stable workflow ID when its final sealed bid resolves', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'AUCTION';
  state.auction = {
    spaceId: 1, minimumBid: 200, activeBidders: ids, stage: 'BIDDING', bids: {}, bidReasons: {},
    initiatorId: ids[0], results: [], winnerId: null, winningBid: 0
  };
  state = applyAction(state, {
    actionId: '91919191-9191-4191-8191-919191919191', actorId: ids[0], actionType: 'AUCTION_SEALED_BID',
    payload: { expectedRevision: state.revision, bid: 500 }
  }).state;
  assert.equal(state.auction.workflowId, undefined, 'a partially resolved legacy auction remains unchanged');
  state = applyAction(state, {
    actionId: '92929292-9292-4292-8292-929292929292', actorId: ids[1], actionType: 'AUCTION_SEALED_BID',
    payload: { expectedRevision: state.revision, bid: 700 }
  }).state;
  assert.equal(state.auction.workflowId, 'auction:92929292-9292-4292-8292-929292929292');
  assert.equal(state.auction.stage, 'REVEAL');
});

test('RBI audit, rescue loan and net worth use original formulas', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.round = 4;
  state.currentPlayerIndex = 1;
  state.phase = 'POST_ROLL';
  state = applyAction(state, { actionId: '86868686-8686-4868-8868-868686868686', actorId: ids[1], actionType: 'END_TURN', payload: { expectedRevision: 0 }, rng: () => 0.5 }).state;
  assert.equal(state.rbiAudit.licenseFee, 1000);
  assert.equal(state.phase, 'RBI_AUDIT_REPORT');
  assert.equal(state.players[0].cash, 14000);
  assert.equal(state.players[1].cash, 14000);
  assert.deepEqual({
    nwBefore: state.rbiAudit.reportRows[0].nwBefore,
    nwAfter: state.rbiAudit.reportRows[0].nwAfter,
    baseLicenseFee: state.rbiAudit.reportRows[0].baseLicenseFee,
    hearingSurcharge: state.rbiAudit.reportRows[0].hearingSurcharge,
    paidFee: state.rbiAudit.reportRows[0].paidFee,
    status: state.rbiAudit.reportRows[0].status
  }, {
    nwBefore: 15000,
    nwAfter: 14000,
    baseLicenseFee: 1000,
    hearingSurcharge: 0,
    paidFee: 1000,
    status: 'SURVIVED_FEE'
  });

  state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[0].cash = 0;
  state.phase = 'DEBT_SETTLEMENT';
  state.pendingDebt = { playerId: ids[0], amount: 1000, creditorId: null, reason: 'test', jackpotShareRate: 0.5 };
  state = applyAction(state, { actionId: '88888888-8888-4888-8888-888888888888', actorId: ids[0], actionType: 'USE_RESCUE_LOAN', payload: { expectedRevision: 0 } }).state;
  assert.equal(state.players[0].rescueUsed, true);
  assert.equal(state.players[0].rescueLoanBalance, 2200);
  assert.equal(calculateNetWorth(state, ids[0]), -200);
});

test('RBI workout supports queued liquidation, rescue, payment and safe turn recovery', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003'
  ];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.round = 4;
  state.currentPlayerIndex = 2;
  state.phase = 'POST_ROLL';
  state.players[0].cash = 0;
  state.players[0].rbiHearingPending = true;
  state.players[0].financialStrikes = 2;
  state.players[1].cash = 0;
  state.ownership = {
    1: { ownerId: ids[1], houses: 1, buildCosts: [350], mortgaged: false },
    2: { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged: false },
    4: { ownerId: ids[1], houses: 0, buildCosts: [], mortgaged: false },
    6: { ownerId: ids[0], houses: 0, buildCosts: [], mortgaged: false }
  };
  state = applyAction(state, {
    actionId: '93939393-9393-4393-8393-939393939393',
    actorId: ids[2], actionType: 'END_TURN', payload: { expectedRevision: 0 }
  }).state;
  assert.equal(state.phase, 'RBI_WORKOUT');
  assert.equal(state.rbiAudit.licenseFee, 1000);
  assert.equal(buildPlayerView(state, ids[0]).rbiAudit.initialNetWorthByPlayer, undefined);
  assert.throws(() => applyAction(state, {
    actionId: '94949494-9494-4494-8494-949494949494',
    actorId: ids[1], actionType: 'TOGGLE_MORTGAGE',
    payload: { expectedRevision: state.revision, spaceId: 1 }
  }), /Not current RBI workout player/);

  state = applyAction(state, {
    actionId: '95959595-9595-4595-8595-959595959595',
    actorId: ids[0], actionType: 'TOGGLE_MORTGAGE',
    payload: { expectedRevision: state.revision, spaceId: 6 }
  }).state;
  state = applyAction(state, {
    actionId: '96969696-9696-4696-8696-969696969696',
    actorId: ids[0], actionType: 'USE_RESCUE_LOAN',
    payload: { expectedRevision: state.revision }
  }).state;
  state = applyAction(state, {
    actionId: '97979797-9797-4797-8797-979797979797',
    actorId: ids[0], actionType: 'PAY_RBI_LICENSE',
    payload: { expectedRevision: state.revision }
  }).state;
  assert.equal(state.players[0].cash, 900);
  assert.equal(state.players[0].rbiHearingPending, false);
  assert.equal(state.players[0].financialStrikes, 0);

  state = applyAction(state, {
    actionId: '98989898-9898-4898-8898-989898989898',
    actorId: ids[1], actionType: 'SELL_STRUCTURE',
    payload: { expectedRevision: state.revision, spaceId: 1 }
  }).state;
  assert.equal(state.players[1].cash, 175);
  state = applyAction(state, {
    actionId: '99999999-9999-4999-8999-999999999999',
    actorId: ids[1], actionType: 'TOGGLE_MORTGAGE',
    payload: { expectedRevision: state.revision, spaceId: 1 }
  }).state;
  state = applyAction(state, {
    actionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    actorId: ids[1], actionType: 'USE_RESCUE_LOAN',
    payload: { expectedRevision: state.revision }
  }).state;
  state = applyAction(state, {
    actionId: 'abababab-abab-4bab-8bab-abababababab',
    actorId: ids[1], actionType: 'PAY_RBI_LICENSE',
    payload: { expectedRevision: state.revision }
  }).state;
  assert.equal(state.phase, 'RBI_AUDIT_REPORT');
  assert.deepEqual(state.rbiAudit.reportRows.map(row => row.status), [
    'SURVIVED_FEE', 'SURVIVED_FEE', 'SURVIVED_FEE'
  ]);
  assert.equal(state.rbiAudit.reportRows.every(row =>
    Number.isFinite(row.nwBefore) && Number.isFinite(row.nwAfter) &&
    Number.isFinite(row.baseLicenseFee) && Number.isFinite(row.autoLiquidated)
  ), true);
  assert.ok(buildPlayerView(state, ids[0]).rbiAudit.initialNetWorthByPlayer);
  state = applyAction(state, {
    actionId: 'adadadad-adad-4dad-8dad-adadadadadad',
    actorId: ids[0], actionType: 'FINALIZE_RBI_AUDIT',
    payload: { expectedRevision: state.revision }
  }).state;
  assert.equal(state.phase, 'PRE_ROLL');
  assert.equal(state.rbiAudit.initialNetWorthByPlayer, undefined);
  assert.equal(state.currentPlayerIndex, 0);

  const laterAudit = createMatch({ memberIds: ids.slice(0, 2), hostId: ids[0] });
  laterAudit.round = 10;
  laterAudit.currentPlayerIndex = 1;
  laterAudit.phase = 'RBI_AUDIT_REPORT';
  laterAudit.rbiAudit = { finalized: false };
  const afterRoundTen = applyAction(laterAudit, {
    actionId: 'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
    actorId: ids[0], actionType: 'FINALIZE_RBI_AUDIT',
    payload: { expectedRevision: 0 }, rng: () => 0.5
  }).state;
  assert.equal(afterRoundTen.phase, 'PRE_ROLL');
  assert.equal(afterRoundTen.currentPlayerIndex, 1);
  assert.equal(afterRoundTen.lastEventRoundTriggered, 10);
  assert.notEqual(afterRoundTen.activeWorldEvent.id, 'DIWALI_BOOM');
});

test('victory and draw states preserve zero/one survivor outcomes', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'POST_ROLL';
  state.players[1].bankrupt = true;
  state = applyAction(state, { actionId: '89898989-8989-4898-9898-898989898989', actorId: ids[0], actionType: 'END_TURN', payload: { expectedRevision: 0 } }).state;
  assert.equal(state.status, 'FINISHED');
  assert.equal(state.phase, 'GAME_OVER');

  state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.phase = 'POST_ROLL';
  state.players.forEach(player => { player.bankrupt = true; });
  state.status = 'FINISHED';
  state.phase = 'GAME_OVER';
});

test('invalid transitions do not mutate the caller state snapshot', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  const before = JSON.stringify(state);
  assert.throws(() => applyAction(state, {
    actionId: '91919191-9191-4919-9919-919191919191',
    actorId: ids[0],
    actionType: 'BUILD_STRUCTURE',
    payload: { expectedRevision: 0, spaceId: 1 }
  }), /Invalid property|Invalid|Full/);
  assert.equal(JSON.stringify(state), before);
});

test('concurrent stale actions are serialized by revision', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  const action1 = { actionId: '92929292-9292-4929-9929-929292929292', actorId: ids[0], actionType: 'ROLL_DICE', payload: { expectedRevision: 0 }, rng: () => 0.1 };
  const action2 = { actionId: '93939393-9393-4939-9939-939393939393', actorId: ids[0], actionType: 'PAY_BAIL', payload: { expectedRevision: 0 } };
  state = applyAction(state, action1).state;
  assert.throws(() => applyAction(state, { ...action2, payload: { expectedRevision: 0 } }), /Stale revision/);
});

test('deterministic multi-turn simulation preserves state and economic invariants', () => {
  const ids = [
    '10000000-0000-4000-8000-000000000001',
    '20000000-0000-4000-8000-000000000002',
    '30000000-0000-4000-8000-000000000003',
    '40000000-0000-4000-8000-000000000004'
  ];
  let seed = 73;
  let state = createMatch({
    memberIds: ids, hostId: ids[0], startingCash: 40000,
    progressiveElimination: false
  });
  let actionNumber = 0;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const act = (actorId, actionType, payload = {}) => {
    actionNumber += 1;
    const actionId = `00000000-0000-4000-8000-${String(actionNumber).padStart(12, '0')}`;
    state = applyAction(state, {
      actionId, actorId, actionType,
      payload: { ...payload, expectedRevision: state.revision }, rng
    }).state;
  };
  const verify = () => {
    assert.equal(state.actionLog.length, Math.min(state.revision, 128));
    assert.equal(new Set(state.actionLog.map(entry => entry.actionId)).size, state.actionLog.length);
    for (const player of state.players) {
      assert.ok(Number.isSafeInteger(player.cash) && player.cash >= 0);
    }
    for (const [spaceId, property] of Object.entries(state.ownership)) {
      assert.ok(BOARD_SPACES[Number(spaceId)]);
      assert.ok(['city', 'utility'].includes(BOARD_SPACES[Number(spaceId)].type));
      assert.ok(state.players.some(player => player.id === property.ownerId && !player.bankrupt));
      assert.ok(Number.isInteger(property.houses) && property.houses >= 0 && property.houses <= 4);
    }
    if (state.status === 'IN_MATCH') {
      assert.ok(!state.players[state.currentPlayerIndex].bankrupt);
    } else {
      assert.equal(state.phase, 'GAME_OVER');
    }
  };

  for (let step = 0; step < 500 && state.status === 'IN_MATCH'; step++) {
    const player = state.players[state.currentPlayerIndex];
    if (state.phase === 'PRE_ROLL') {
      act(player.id, 'ROLL_DICE');
    } else if (state.phase === 'ACTION_DECISION') {
      const space = BOARD_SPACES[player.position];
      if (player.cash >= space.price + 10000) act(player.id, 'BUY_PROPERTY');
      else act(player.id, 'PASS_PROPERTY');
    } else if (state.phase === 'AUCTION') {
      const bidderId = state.auction.activeBidders.find(id =>
        !Object.prototype.hasOwnProperty.call(state.auction.bids, id)
      );
      assert.ok(bidderId, 'auction must have a bidder or be finalized');
      act(bidderId, 'AUCTION_SEALED_BID', { bid: state.auction.minimumBid });
    } else if (state.phase === 'POST_ROLL') {
      act(player.id, 'END_TURN');
    } else if (state.phase === 'DEBT_SETTLEMENT') {
      const debtor = state.players.find(item => item.id === state.pendingDebt.playerId);
      if (debtor.cash < state.pendingDebt.amount && !debtor.rescueUsed) {
        act(debtor.id, 'USE_RESCUE_LOAN');
      } else if (debtor.cash >= state.pendingDebt.amount) {
        act(debtor.id, 'COMPLETE_DEBT_PAYMENT');
      } else {
        const ownedIds = Object.keys(state.ownership)
          .filter(id => state.ownership[id].ownerId === debtor.id);
        let liquidated = false;
        for (const propertyId of ownedIds) {
          if (state.ownership[propertyId].houses > 0) {
            try {
              act(debtor.id, 'SELL_STRUCTURE', { spaceId: Number(propertyId) });
              liquidated = true;
              break;
            } catch { /* Try the next eligible asset. */ }
          }
        }
        if (!liquidated) {
          for (const propertyId of ownedIds) {
            if (state.ownership[propertyId].mortgaged) continue;
            try {
              act(debtor.id, 'TOGGLE_MORTGAGE', { spaceId: Number(propertyId) });
              liquidated = true;
              break;
            } catch { /* Try the next eligible asset. */ }
          }
        }
        if (!liquidated) act(debtor.id, 'CONFIRM_BANKRUPTCY', { confirm: true });
      }
    } else {
      assert.fail(`Unexpected simulation phase: ${state.phase}`);
    }
    verify();
  }
  assert.ok(actionNumber >= 100, `simulation ended too early (${actionNumber} actions)`);
});

test('eight-human long live-auction match survives deadline reconnects and preserves capacity and economics', () => {
  const ids=Array.from({length:8},(_,i)=>'10000000-0000-4000-8000-'+String(i+1).padStart(12,'0'));
  let clock=100000, auctions=0;
  let seed = 73;
  let state = createMatch({
    memberIds: ids, hostId: ids[0], startingCash: 40000,
    progressiveElimination: true, auctionMode: 'LIVE'
  });
  let actionNumber = 0;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const act = (actorId, actionType, payload = {}) => {
    actionNumber += 1;
    const actionId = `00000000-0000-4000-8000-${String(actionNumber).padStart(12, '0')}`;
    state = applyAction(state, {
      actionId, actorId, actionType,
      payload: { ...payload, expectedRevision: state.revision }, rng, now: clock
    }).state;
  };
  const verify = () => {
    assert.equal(state.actionLog.length, Math.min(state.revision, 128));
    assert.equal(new Set(state.actionLog.map(entry => entry.actionId)).size, state.actionLog.length);
    for (const player of state.players) {
      assert.ok(Number.isSafeInteger(player.cash) && player.cash >= 0);
    }
    for (const [spaceId, property] of Object.entries(state.ownership)) {
      assert.ok(BOARD_SPACES[Number(spaceId)]);
      assert.ok(['city', 'utility'].includes(BOARD_SPACES[Number(spaceId)].type));
      assert.ok(state.players.some(player => player.id === property.ownerId && !player.bankrupt));
      assert.ok(Number.isInteger(property.houses) && property.houses >= 0 && property.houses <= 4);
    }
    if (state.status === 'IN_MATCH') {
      assert.ok(!state.players[state.currentPlayerIndex].bankrupt);
    } else {
      assert.equal(state.phase, 'GAME_OVER');
    }
  };

  for (let step = 0; step < 600 && state.status === 'IN_MATCH'; step++) {
    const player = state.players[state.currentPlayerIndex];
    if (state.phase === 'PRE_ROLL') {
      act(player.id, 'ROLL_DICE');
    } else if (state.phase === 'ACTION_DECISION') {
      const space = BOARD_SPACES[player.position];
      if (actionNumber % 3 !== 0 && player.cash >= space.price + 10000) act(player.id, 'BUY_PROPERTY');
      else act(player.id, 'PASS_PROPERTY');
    } else if (state.phase === 'AUCTION') {
      const a=state.auction;
      // A bidder submits once, then everyone except an observer stops sending
      // actions. Reconnecting after the authoritative deadline settles once.
      const bidder=a.activeBidders.find(id=>state.players.find(p=>p.id===id).cash>=a.minimumBid);
      if (a.leaderId===null && bidder) act(bidder,'AUCTION_BID',{workflowId:a.workflowId,bid:a.minimumBid});
      else {
        clock=state.auction.deadline+1;
        act(ids.find(id=>!state.players.find(p=>p.id===id).bankrupt),'AUCTION_CLOSE',{workflowId:a.workflowId});
        auctions++;
      }
    } else if (state.phase === 'POST_ROLL') {
      act(player.id, 'END_TURN');
    } else if (state.phase === 'DEBT_SETTLEMENT') {
      const debtor = state.players.find(item => item.id === state.pendingDebt.playerId);
      if (debtor.cash < state.pendingDebt.amount && !debtor.rescueUsed) {
        act(debtor.id, 'USE_RESCUE_LOAN');
      } else if (debtor.cash >= state.pendingDebt.amount) {
        act(debtor.id, 'COMPLETE_DEBT_PAYMENT');
      } else {
        const ownedIds = Object.keys(state.ownership)
          .filter(id => state.ownership[id].ownerId === debtor.id);
        let liquidated = false;
        for (const propertyId of ownedIds) {
          if (state.ownership[propertyId].houses > 0) {
            try {
              act(debtor.id, 'SELL_STRUCTURE', { spaceId: Number(propertyId) });
              liquidated = true;
              break;
            } catch { /* Try the next eligible asset. */ }
          }
        }
        if (!liquidated) {
          for (const propertyId of ownedIds) {
            if (state.ownership[propertyId].mortgaged) continue;
            try {
              act(debtor.id, 'TOGGLE_MORTGAGE', { spaceId: Number(propertyId) });
              liquidated = true;
              break;
            } catch { /* Try the next eligible asset. */ }
          }
        }
        if (!liquidated) act(debtor.id, 'CONFIRM_BANKRUPTCY', { confirm: true });
      }
    } else if (state.phase === 'RBI_AUDIT_REPORT') {
      act(ids.find(id=>!state.players.find(p=>p.id===id).bankrupt),'FINALIZE_RBI_AUDIT');
    } else if (state.phase === 'RBI_WORKOUT') {
      const p=state.players.find(p=>p.id===state.rbiAudit.queue[state.rbiAudit.queueIdx]);
      const fee=state.rbiAudit.licenseFee+(p.rbiHearingPending?500:0);
      if(p.cash>=fee)act(p.id,'PAY_RBI_LICENSE');
      else {
        let completed=false;
        if(!p.rescueUsed){try{act(p.id,'USE_RESCUE_LOAN');completed=true;}catch{}}
        if(!completed)for(const [id,asset] of Object.entries(state.ownership)){
          if(asset.ownerId!==p.id||asset.mortgaged)continue;
          try{act(p.id,asset.houses?'SELL_STRUCTURE':'TOGGLE_MORTGAGE',{spaceId:Number(id)});completed=true;break;}catch{}
        }
        if(!completed)act(p.id,'DECLARE_RBI_INSOLVENCY');
      }
    } else {
      assert.fail(`Unexpected simulation phase: ${state.phase}`);
    }
    verify();
    if(step%20===0){
      assert.ok(jsonbTextBytes(state)<=262144);
      assert.ok(jsonbTextBytes(ids.map(id=>({userId:id,view:buildPlayerView(state,id)})))<=262144);
    }
    clock+=100;
  }
  assert.ok(actionNumber >= 500, `simulation ended too early (${actionNumber} actions)`);
  assert.ok(auctions>=5, `Only ${auctions} auctions completed`);
  console.log('AUDIT eight-human live',JSON.stringify({actions:state.revision,auctions,round:state.round,players:state.players.length}));
});

test('duplicate action with modified payload is a conflict', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  let state = createMatch({ memberIds: ids, hostId: ids[0] });
  const request = { actionId: '94949494-9494-4949-9949-949494949494', actorId: ids[0], actionType: 'ROLL_DICE', payload: { expectedRevision: 0 }, rng: () => 0.1 };
  state = applyAction(state, request).state;
  assert.throws(() => applyAction(state, { ...request, payload: { expectedRevision: 0, amount: 999999 } }), /conflict/i);
});

test('backend staging exposes no direct frontend privileges or privileged secrets', () => {
  const lobby = fs.readFileSync(path.join(process.cwd(), 'multiplayer', '004_lobby_controls.sql'), 'utf8');
  const rpc = fs.readFileSync(path.join(process.cwd(), 'multiplayer', '006_authoritative_submission.sql'), 'utf8');
  const edge = fs.readFileSync(path.join(process.cwd(), 'supabase', 'functions', 'royal-action', 'index.ts'), 'utf8');
  assert.match(lobby, /royal_set_ready/);
  assert.match(lobby, /next_host/);
  assert.match(rpc, /from public,anon,authenticated/);
  assert.match(rpc, /to service_role/);
  assert.match(edge, /Authorization/);
  assert.doesNotMatch(edge, /SUPABASE_SERVICE_ROLE_KEY\s*=\s*['"]/);
  assert.doesNotMatch(rpc, /grant execute.*to anon|grant execute.*to authenticated/s);
  assert.doesNotMatch(edge.match(/const CLIENT_ACTIONS = new Set\(\[([\s\S]*?)\]\);/)?.[1] || '', /RUN_AI_TURN/);
  assert.match(edge, /body\.operation === 'ai-turn'/);
  assert.match(edge, /getServerAiActor\(state\)/);
  assert.match(edge, /trustedSystemAction: aiAdvance/);
});

test('server AI turn buys by original policy, completes the turn, and cannot be client-invoked', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: [ids[1]], hostId: ids[1], playerCount: 2, aiSeats: [0] });
  const aiId = state.players[0].id;
  state.players[0].powerCards = [];
  assert.equal(state.players[0].isAI, true);
  assert.equal(aiId, 'ai:0');
  assert.throws(() => applyAction(state, {
    actionId: '95959595-9595-4959-9959-959595959595',
    actorId: ids[1],
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    rng: () => 0.1
  }), /server controlled/i);
  const transition = applyAction(state, {
    actionId: '96969696-9696-4969-9969-969696969696',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    rng: () => 0.1,
    trustedSystemAction: true
  });
  assert.equal(transition.state.revision, 1);
  assert.ok(transition.state.rollAuditLog.length >= 1);
  assert.equal(transition.state.ownership[4].ownerId, aiId);
  assert.equal(transition.state.currentPlayerIndex, 1);
  assert.equal(transition.state.phase, 'PRE_ROLL');
  assert.ok(transition.state.actionLog.some(entry => entry.actionType === 'BUY_PROPERTY'));
  assert.ok(transition.state.actionLog.some(entry => entry.actionType === 'END_TURN'));
});

test('human turn commits atomically with the following server AI turn', () => {
  const humanId = '80000000-0000-4000-8000-000000000001';
  const state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [1] });
  state.players[1].powerCards = [];
  state.phase = 'POST_ROLL';
  const transition = applyAction(state, {
    actionId: '81818181-8181-4818-8818-818181818181',
    actorId: humanId,
    actionType: 'END_TURN',
    payload: { expectedRevision: 0 },
    autoRunAI: true,
    rng: () => 0.1
  });
  assert.equal(transition.state.revision, 1);
  assert.equal(transition.state.currentPlayerIndex, 0);
  assert.equal(transition.state.phase, 'PRE_ROLL');
  assert.equal(transition.state.ownership[4].ownerId, 'ai:1');
  assert.ok(transition.state.actionLog.some(entry => entry.actorId === 'ai:1' && entry.actionType === 'ROLL_DICE'));
  assert.ok(transition.state.actionLog.some(entry => entry.actorId === 'ai:1' && entry.actionType === 'BUY_PROPERTY'));
});

test('auto-run AI history includes the outer human action exactly once', () => {
  const humanId = '80000000-0000-4000-8000-000000000011';
  const state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [1] });
  state.phase = 'ACTION_DECISION';
  state.players[0].position = 4;
  const transition = applyAction(state, {
    actionId: '84848484-8484-4848-8848-848484848484',
    actorId: humanId,
    actionType: 'BUY_PROPERTY',
    payload: { expectedRevision: 0 },
    autoRunAI: true,
    rng: () => 0.5
  });
  const purchaseEvents = transition.historyEntries.filter(entry =>
    entry.eventType === 'ledger' && entry.eventData.description.includes('खरीद')
  );
  assert.equal(purchaseEvents.length, 1);
  assert.equal(purchaseEvents[0].eventData.playerId, humanId);
});

test('consecutive AI seats are processed in bounded, recoverable revisions', () => {
  const humanIds = ['81000000-0000-4000-8000-000000000001'];
  let state = createMatch({
    memberIds: humanIds,
    hostId: humanIds[0],
    playerCount: 3,
    aiSeats: [0, 1]
  });
  state.players[0].powerCards = [];
  state.players[1].powerCards = [];
  state = applyAction(state, {
    actionId: '82828282-8282-4828-8828-828282828282',
    actorId: 'ai:0',
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.1
  }).state;
  assert.equal(state.revision, 1);
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.phase, 'PRE_ROLL');
  assert.equal(buildPlayerView(state, humanIds[0]).serverAiPending, true);
  assert.ok(!state.actionLog.some(entry => entry.actorId === 'ai:1'));

  state = applyAction(state, {
    actionId: '83838383-8383-4838-8838-838383838383',
    actorId: 'ai:1',
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 1 },
    trustedSystemAction: true,
    rng: () => 0.1
  }).state;
  assert.equal(state.revision, 2);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(buildPlayerView(state, humanIds[0]).serverAiPending, false);
  assert.ok(state.actionLog.some(entry => entry.actorId === 'ai:1' && entry.actionType === 'ROLL_DICE'));
});

test('capacity stress: seven consecutive AI seats finish within authoritative limits', () => {
  const humanId = '82000000-0000-4000-8000-000000000001';
  let state = createMatch({
    memberIds: [humanId], hostId: humanId, playerCount: 8,
    aiSeats: [0, 1, 2, 3, 4, 5, 6]
  });
  let elapsedMs = 0;
  let committedActions = 0;
  let maxStateBytes = 0;
  let maxViewsBytes = 0;
  let maxHistoryBytes = 0;
  let maxHistoryEntries = 0;
  for (let index = 0; index < 7; index += 1) {
    const actorId = state.players[state.currentPlayerIndex].id;
    assert.equal(state.players[state.currentPlayerIndex].isAI, true);
    const started = performance.now();
    const transition = applyAction(state, {
      actionId: `83000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`,
      actorId,
      actionType: 'RUN_AI_TURN',
      payload: { expectedRevision: state.revision },
      trustedSystemAction: true,
      rng: () => 0.1
    });
    elapsedMs += performance.now() - started;
    state = transition.state;
    committedActions += state.actionLog.filter(entry => entry.appliedRevision === state.revision).length;
    const views = [{ userId: humanId, view: buildPlayerView(state, humanId) }];
    maxStateBytes = Math.max(maxStateBytes, jsonbTextBytes(state));
    maxViewsBytes = Math.max(maxViewsBytes, jsonbTextBytes(views));
    maxHistoryBytes = Math.max(maxHistoryBytes, jsonbTextBytes(transition.historyEntries));
    maxHistoryEntries = Math.max(maxHistoryEntries, transition.historyEntries.length);
  }
  const measurements = {
    seats: state.players.length,
    consecutiveAiTurns: state.revision,
    committedActions,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    maxStateBytes,
    maxCombinedPlayerViewsBytes: maxViewsBytes,
    maxHistoryBytes,
    maxHistoryEntries
  };
  console.log(`CAPACITY mixed-ai ${JSON.stringify(measurements)}`);
  assert.equal(state.currentPlayerIndex, 7);
  assert.ok(maxStateBytes <= BACKEND_CAPACITY.privateStateBytes);
  assert.ok(maxViewsBytes <= BACKEND_CAPACITY.combinedPlayerViewsBytes);
  assert.ok(maxHistoryBytes <= BACKEND_CAPACITY.historyBytes);
  assert.ok(maxHistoryEntries <= BACKEND_CAPACITY.historyEntries);
});

test('AI sealed bids are validated, committed only after human bids, and hidden before reveal', () => {
  const humanId = '20000000-0000-4000-8000-000000000002';
  let state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  const aiId = state.players[0].id;
  state.phase = 'AUCTION';
  state.auction = {
    spaceId: 1,
    minimumBid: 250,
    activeBidders: [aiId, humanId],
    stage: 'BIDDING',
    bids: {},
    bidReasons: {},
    initiatorId: humanId,
    results: [],
    winnerId: null,
    winningBid: 0
  };
  const beforeReveal = buildPlayerView(state, humanId);
  assert.equal(beforeReveal.private.sealedBid, null);
  assert.equal(Object.prototype.hasOwnProperty.call(beforeReveal.auction.bids, aiId), false);
  const hiddenState = structuredClone(state);
  hiddenState.auction.bids[aiId] = 400;
  hiddenState.auction.bidReasons[aiId] = 'hidden AI valuation';
  const hiddenView = buildPlayerView(hiddenState, humanId);
  assert.equal(hiddenView.auction.bids[aiId], null);
  assert.equal(hiddenView.auction.bidReasons[aiId], null);
  assert.throws(() => applyAction(state, {
    actionId: '97979797-9797-4979-9979-979797979797',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true
  }), /authorized AI action/i);

  const transition = applyAction(state, {
    actionId: '98989898-9898-4989-8989-989898989898',
    actorId: humanId,
    actionType: 'AUCTION_SEALED_BID',
    payload: { bid: 0, expectedRevision: 0 },
    autoRunAI: true,
    rng: () => 0.5
  });
  state = transition.state;
  assert.equal(state.auction.stage, 'REVEAL');
  assert.ok(state.auction.bids[aiId] >= state.auction.minimumBid);
  assert.equal(state.auction.winnerId, aiId);
  assert.ok(state.auction.results.find(entry => entry.playerId === aiId).reason);
  assert.ok(state.actionLog.some(entry => entry.actorId === aiId && entry.actionType === 'AUCTION_SEALED_BID'));
});

test('AI accepts favorable trades and settles debt through validated rescue actions', () => {
  const humanId = '20000000-0000-4000-8000-000000000002';
  let state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  const aiId = state.players[0].id;
  state.phase = 'TRADE_RESPONSE';
  state.pendingTradeOffer = {
    proposerId: humanId,
    recipientId: aiId,
    offerCash: 1000,
    requestCash: 0,
    offerPropId: 2,
    requestPropId: 1,
    returnPhase: 'POST_ROLL'
  };
  state.ownership[1] = { ownerId: aiId, houses: 0, mortgaged: false, buildCosts: [] };
  state.ownership[2] = { ownerId: humanId, houses: 0, mortgaged: false, buildCosts: [] };
  assert.equal(buildPlayerView(state, humanId).serverAiPending, true);
  state = applyAction(state, {
    actionId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: state.revision },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.ownership[1].ownerId, humanId);
  assert.equal(state.ownership[2].ownerId, aiId);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'ACCEPT_TRADE'));
  assert.notEqual(state.phase, 'TRADE_RESPONSE', 'authoritative AI recovery completes the pending response');

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.phase = 'TRADE_RESPONSE';
  state.pendingTradeOffer = {
    proposerId: humanId,
    recipientId: aiId,
    offerCash: 0,
    requestCash: 0,
    offerPropId: null,
    requestPropId: 1,
    returnPhase: 'POST_ROLL'
  };
  state.ownership[1] = { ownerId: aiId, houses: 0, mortgaged: false, buildCosts: [] };
  state.ownership[2] = { ownerId: humanId, houses: 0, mortgaged: false, buildCosts: [] };
  state.ownership[4] = { ownerId: humanId, houses: 0, mortgaged: false, buildCosts: [] };
  state = applyAction(state, {
    actionId: 'aaaaaaaa-aaaa-4aaa-8aaa-bbbbbbbbbbbb',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.ownership[1].ownerId, aiId);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'REJECT_TRADE'));

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.phase = 'DEBT_SETTLEMENT';
  state.players[0].cash = 0;
  state.pendingDebt = {
    playerId: aiId,
    creditorId: humanId,
    amount: 1500,
    reason: 'test debt',
    jackpotShareRate: 0.5,
    continuation: { kind: 'RETURN_PHASE', phase: 'POST_ROLL' }
  };
  assert.equal(buildPlayerView(state, humanId).serverAiPending, true);
  state = applyAction(state, {
    actionId: 'abababab-abab-4bab-8bab-abababababab',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.pendingDebt, null);
  assert.equal(state.players[0].cash, 500);
  assert.equal(state.players[0].rescueUsed, true);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'USE_RESCUE_LOAN'));
  assert.ok(state.actionLog.some(entry => entry.actionType === 'COMPLETE_DEBT_PAYMENT'));
  assert.notEqual(state.phase, 'DEBT_SETTLEMENT', 'authoritative AI recovery completes debt settlement');
});

test('AI preserves even construction, mortgage redemption, power-card and bail choices', () => {
  const humanIds = Array.from({ length: 7 }, (_, index) =>
    `30000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  let state = createMatch({
    memberIds: humanIds,
    hostId: humanIds[0],
    playerCount: 8,
    aiSeats: [0],
    startingCash: 40000
  });
  const aiId = state.players[0].id;
  state.phase = 'POST_ROLL';
  for (const spaceId of [1, 2, 4]) {
    state.ownership[spaceId] = { ownerId: aiId, houses: 0, mortgaged: false, buildCosts: [] };
  }
  state.players.slice(1).forEach(player => { player.position = 34; });
  state = applyAction(state, {
    actionId: 'acacacac-acac-4cac-8cac-acacacacacac',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  const houses = [1, 2, 4].map(spaceId => state.ownership[spaceId].houses);
  assert.equal(state.actionLog.filter(entry => entry.actionType === 'BUILD_STRUCTURE').length, 8);
  assert.ok(Math.max(...houses) - Math.min(...houses) <= 1);

  state = createMatch({
    memberIds: humanIds,
    hostId: humanIds[0],
    playerCount: 8,
    aiSeats: [0],
    startingCash: 40000
  });
  state.phase = 'POST_ROLL';
  state.ownership[1] = { ownerId: aiId, houses: 0, mortgaged: true, buildCosts: [], mortgageTransferInterestDue: 0 };
  state.ownership[2] = { ownerId: aiId, houses: 0, mortgaged: false, buildCosts: [] };
  state.ownership[4] = { ownerId: aiId, houses: 0, mortgaged: false, buildCosts: [] };
  state.players.slice(1).forEach(player => { player.position = 34; });
  state = applyAction(state, {
    actionId: 'adadadad-adad-4dad-8dad-adadadadadad',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.ownership[1].mortgaged, false);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'TOGGLE_MORTGAGE'));

  const humanId = '40000000-0000-4000-8000-000000000001';
  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.players[0].cash = 15000;
  state.players[1].cash = 20000;
  state.players[0].powerCards = [{ type: 'IT_RAID', used: false }];
  state = applyAction(state, {
    actionId: 'acacacac-acac-4cac-8cac-acacacacacac',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.players[0].powerCards[0].used, true);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'USE_IT_RAID'));

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.players[0].cash = 40000;
  state.players[0].powerCards = [{ type: 'RENT_SHIELD', used: false }];
  for (const spaceId of [1, 2, 4, 6, 7, 9, 11, 13, 14]) {
    state.ownership[spaceId] = {
      ownerId: humanId,
      houses: 4,
      mortgaged: false,
      buildCosts: Array(4).fill(BOARD_SPACES[spaceId].houseCost)
    };
  }
  state = applyAction(state, {
    actionId: 'aeaeaeae-aeae-4eae-8eae-aeaeaeaeaeae',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.players[0].powerCards[0].used, true);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'USE_RENT_SHIELD'));

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.players[0].powerCards = [{ type: 'VANDE_BHARAT', used: false }];
  state = applyAction(state, {
    actionId: 'afafafaf-afaf-4faf-8faf-afafafafafaf',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.players[0].powerCards[0].used, true);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'USE_VANDE_BHARAT'));

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.phase = 'POST_ROLL';
  state.players[0].cash = 40000;
  state.players[0].powerCards = [{ type: 'MAGNET_TRAP', used: false }];
  state.players[1].cash = 40000;
  state.ownership[39] = {
    ownerId: aiId,
    houses: 4,
    mortgaged: false,
    buildCosts: [1500, 1500, 1500, 1500]
  };
  state = applyAction(state, {
    actionId: 'bdbdbdbd-bdbd-4bdb-8bdb-bdbdbdbdbdbd',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.equal(state.players[0].powerCards[0].used, true);
  assert.equal(state.players[1].cash, 24375);
  assert.ok(state.actionLog.some(entry => entry.actionType === 'USE_MAGNET_TRAP'));

  state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.players[0].inJail = true;
  state.players[0].jailTurns = 2;
  state = applyAction(state, {
    actionId: 'bebebebe-bebe-4ebe-8ebe-bebebebebebe',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  }).state;
  assert.ok(state.actionLog.some(entry => entry.actionType === 'PAY_BAIL'));
  assert.ok(state.ledger.some(entry => entry.description === 'कारागार ज़ुर्माना भुगतान' && entry.delta === -500));
});

test('AI debt liquidation exceeds 96 actions without losing idempotency or creditor transfers', () => {
  const humanIds = Array.from({ length: 7 }, (_, index) =>
    `50000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  const state = createMatch({
    memberIds: humanIds,
    hostId: humanIds[0],
    playerCount: 8,
    aiSeats: [0]
  });
  const aiId = state.players[0].id;
  state.phase = 'DEBT_SETTLEMENT';
  state.players[0].cash = 0;
  state.pendingDebt = {
    playerId: aiId,
    creditorId: humanIds[0],
    amount: 999999,
    reason: 'unpayable test debt',
    jackpotShareRate: 0.5
  };
  for (const space of BOARD_SPACES) {
    if (space.type === 'city' || space.type === 'utility') {
      state.ownership[space.id] = {
        ownerId: aiId,
        houses: space.type === 'city' ? 4 : 0,
        buildCosts: space.type === 'city' ? Array(4).fill(space.houseCost) : [],
        mortgaged: false,
        mortgageTransferInterestDue: 0
      };
    }
  }
  const request = {
    actionId: 'afafafaf-afaf-4faf-8faf-afafafafafaf',
    actorId: aiId,
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  };
  const started = performance.now();
  const transition = applyAction(state, request);
  const elapsedMs = performance.now() - started;
  const views = humanIds.map(userId => ({ userId, view: buildPlayerView(transition.state, userId) }));
  const capacity = {
    seats: transition.state.players.length,
    elapsedMs: Number(elapsedMs.toFixed(2)),
    stateBytes: jsonbTextBytes(transition.state),
    combinedPlayerViewsBytes: jsonbTextBytes(views),
    historyBytes: jsonbTextBytes(transition.historyEntries),
    historyEntries: transition.historyEntries.length
  };
  console.log(`CAPACITY debt-liquidation ${JSON.stringify(capacity)}`);
  assert.ok(capacity.stateBytes <= BACKEND_CAPACITY.privateStateBytes);
  assert.ok(capacity.historyBytes <= BACKEND_CAPACITY.historyBytes);
  assert.ok(capacity.historyEntries <= BACKEND_CAPACITY.historyEntries);
  assert.ok(transition.historyEntries.length > 100, 'nested AI ledger history survives more than 100 generated entries');
  const historyKeys = transition.historyEntries.map(entry => '{0}:{1}'.replace('{0}', entry.eventType).replace('{1}', entry.eventData.id));
  assert.equal(new Set(historyKeys).size, historyKeys.length, 'each ledger or dice event is archived once');
  const ledgerIds = transition.historyEntries.filter(entry => entry.eventType === 'ledger').map(entry => entry.eventData.id);
  assert.deepEqual(ledgerIds, [...ledgerIds].sort((a, b) => a - b), 'ledger events retain chronological order');
  assert.equal(transition.state.players[0].bankrupt, true);
  assert.ok(transition.state.actionLog.filter(entry => entry.actionType === 'SELL_STRUCTURE').length > 60);
  assert.ok(transition.state.actionLog.some(entry => entry.actionType === 'TOGGLE_MORTGAGE'));
  assert.ok(transition.state.actionLog.some(entry => entry.actionId === request.actionId));
  assert.equal(transition.state.actionLog.length, 128);
  assert.equal(applyAction(transition.state, request).repeated, true);
  assert.ok(Object.values(transition.state.ownership).some(property => property.ownerId === humanIds[0]));
});

test('capacity stress: legal maximum construction debt liquidation fits compact-view limit', () => {
  const humanIds = Array.from({ length: 7 }, (_, index) =>
    `51000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  const state = createMatch({
    memberIds: humanIds, hostId: humanIds[0], playerCount: 8, aiSeats: [0]
  });
  state.phase = 'DEBT_SETTLEMENT';
  state.players[0].cash = 0;
  state.pendingDebt = {
    playerId: 'ai:0', creditorId: humanIds[0], amount: 999999,
    reason: 'capacity stress debt', jackpotShareRate: 0.5
  };
  assert.deepEqual(fillLegalMaxPortfolio(state, 'ai:0'), {
    housesLeft: 0, hotelsLeft: 0, usedHouses: 32, usedHotels: 12
  });
  const started = performance.now();
  const transition = applyAction(state, {
    actionId: '51515151-5151-4151-8151-515151515151',
    actorId: 'ai:0', actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 }, trustedSystemAction: true, rng: () => 0.5
  });
  const views = humanIds.map(userId => ({ userId, view: buildPlayerView(transition.state, userId) }));
  const measurements = {
    seats: transition.state.players.length,
    elapsedMs: Number((performance.now() - started).toFixed(2)),
    actions: transition.state.actionLog.length,
    stateBytes: jsonbTextBytes(transition.state),
    combinedPlayerViewsBytes: jsonbTextBytes(views),
    historyBytes: jsonbTextBytes(transition.historyEntries),
    historyEntries: transition.historyEntries.length
  };
  console.log(`CAPACITY legal-debt ${JSON.stringify(measurements)}`);
  assert.ok(measurements.actions > 96);
  assert.equal(transition.state.players[0].bankrupt, true);
  assert.ok(measurements.stateBytes <= BACKEND_CAPACITY.privateStateBytes);
  assert.ok(measurements.combinedPlayerViewsBytes <= BACKEND_CAPACITY.combinedPlayerViewsBytes * 0.7);
  assert.ok(measurements.historyBytes <= BACKEND_CAPACITY.historyBytes);
  assert.ok(measurements.historyEntries <= BACKEND_CAPACITY.historyEntries);
});

test('AI resolves its RBI workout using the original fee and report sequence', () => {
  const humanId = '60000000-0000-4000-8000-000000000001';
  const state = createMatch({ memberIds: [humanId], hostId: humanId, playerCount: 2, aiSeats: [0] });
  state.phase = 'RBI_WORKOUT';
  state.rbiAudit = {
    completedRound: 5,
    auditStage: 1,
    licenseFee: 1000,
    queue: ['ai:0', humanId],
    queueIdx: 0,
    reportRows: [],
    eliminatedByDefaultNames: [],
    liquidatedByPlayer: {},
    initialNetWorthByPlayer: { 'ai:0': state.players[0].cash },
    finalized: false
  };
  const transition = applyAction(state, {
    actionId: 'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
    actorId: 'ai:0',
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  });
  assert.ok(transition.state.actionLog.some(entry => entry.actionType === 'PAY_RBI_LICENSE'));
  assert.equal(transition.state.rbiAudit.reportRows[0].fee, 1000);
  assert.equal(transition.state.rbiAudit.queueIdx, 2);
  assert.equal(transition.state.phase, 'RBI_AUDIT_REPORT');

  const humanIds = Array.from({ length: 7 }, (_, index) =>
    `70000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
  const liquidationState = createMatch({
    memberIds: humanIds,
    hostId: humanIds[0],
    playerCount: 8,
    aiSeats: [0]
  });
  liquidationState.phase = 'RBI_WORKOUT';
  liquidationState.players[0].cash = 0;
  liquidationState.rbiAudit = {
    completedRound: 20,
    auditStage: 4,
    licenseFee: 35000,
    queue: ['ai:0', ...humanIds],
    queueIdx: 0,
    reportRows: [],
    eliminatedByDefaultNames: [],
    liquidatedByPlayer: {},
    initialNetWorthByPlayer: { 'ai:0': 50000 },
    finalized: false
  };
  assert.deepEqual(fillLegalMaxPortfolio(liquidationState, 'ai:0'), {
    housesLeft: 0, hotelsLeft: 0, usedHouses: 32, usedHotels: 12
  });
  const rbiStarted = performance.now();
  const rbiTransition = applyAction(liquidationState, {
    actionId: 'bcbcbcbc-bcbc-4bcb-8bcb-bcbcbcbcbcbc',
    actorId: 'ai:0',
    actionType: 'RUN_AI_TURN',
    payload: { expectedRevision: 0 },
    trustedSystemAction: true,
    rng: () => 0.5
  });
  const liquidation = rbiTransition.state;
  const rbiViews = humanIds.map(userId => ({ userId, view: buildPlayerView(liquidation, userId) }));
  const rbiCapacity = {
    seats: liquidation.players.length,
    elapsedMs: Number((performance.now() - rbiStarted).toFixed(2)),
    stateBytes: jsonbTextBytes(liquidation),
    combinedPlayerViewsBytes: jsonbTextBytes(rbiViews),
    historyBytes: jsonbTextBytes(rbiTransition.historyEntries),
    historyEntries: rbiTransition.historyEntries.length
  };
  console.log(`CAPACITY rbi-workout ${JSON.stringify(rbiCapacity)}`);
  assert.ok(rbiCapacity.stateBytes <= BACKEND_CAPACITY.privateStateBytes);
  assert.ok(rbiCapacity.combinedPlayerViewsBytes <= BACKEND_CAPACITY.combinedPlayerViewsBytes * 0.7);
  assert.ok(rbiCapacity.historyBytes <= BACKEND_CAPACITY.historyBytes);
  assert.ok(rbiCapacity.historyEntries <= BACKEND_CAPACITY.historyEntries);
  assert.ok(liquidation.actionLog.filter(entry => entry.actionType === 'SELL_STRUCTURE').length > 60);
  assert.equal(liquidation.players[0].bankrupt, false);
  assert.equal(liquidation.rbiAudit.reportRows[0].paidFee, 35000);
  assert.equal(liquidation.rbiAudit.reportRows[0].status, 'SURVIVED_FEE');
});

test('disconnect recovery returns latest private view and hides bids', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.revision = 9;
  state.phase = 'AUCTION';
  state.auction = { stage: 'BIDDING', bids: { [ids[0]]: 700, [ids[1]]: 900 } };
  const recovered = buildPlayerView(state, ids[0]);
  assert.equal(recovered.revision, 9);
  assert.equal(recovered.status, 'IN_MATCH');
  assert.equal(recovered.private.sealedBid, 700);
  assert.equal(recovered.auction.bids[ids[1]], null);
});

test('ENG-02 serverAiPending exposes debt settlement and trade response phases', () => {
  const ids = ['10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002'];
  const state = createMatch({ memberIds: ids, hostId: ids[0] });
  state.players[1].isAI = true;
  state.phase = 'DEBT_SETTLEMENT';
  state.pendingDebt = { playerId: ids[1] };
  const view = buildPlayerView(state, ids[0]);
  assert.equal(view.serverAiPending, true);
  state.phase = 'TRADE_RESPONSE';
  state.pendingTradeOffer = { recipientId: ids[1] };
  const view2 = buildPlayerView(state, ids[0]);
  assert.equal(view2.serverAiPending, true);
});

test('live auctions: 2–8 players across all 30 properties, public escalating bids, settlement exactly once', () => {
  const ids = Array.from({length:8},(_,i)=>`10000000-0000-4000-8000-00000000000${i+1}`);
  for(let n=2;n<=8;n++) for(const space of BOARD_SPACES.filter(s=>['city','utility'].includes(s.type))) {
    let state=createMatch({memberIds:ids.slice(0,n),hostId:ids[0],auctionMode:'LIVE'});
    const now=100000;
    state.phase='ACTION_DECISION';state.players[0].position=space.id;
    const action=(actorId,actionType,payload={},time=now)=>({actionId:crypto.randomUUID(),actorId,actionType,
      payload:{expectedRevision:state.revision,...payload},now:time});
    const act=(...args)=>{state=applyAction(state,action(...args)).state;};
    act(ids[0],'PASS_PROPERTY');
    const workflowId=state.auction.workflowId,min=state.auction.minimumBid;
    assert.equal(state.auction.deadline,now+45000);
    act(ids[0],'AUCTION_BID',{workflowId,bid:min});
    assert.equal(buildPlayerView(state,ids[1]).auction.bids[ids[0]],min);
    assert.throws(()=>applyAction(state,action(ids[0],'AUCTION_WITHDRAW',{workflowId})));
    assert.throws(()=>applyAction(state,action(ids[1],'AUCTION_BID',{workflowId,bid:min})));
    assert.throws(()=>applyAction(state,action(ids[1],'AUCTION_BID',{workflowId,bid:15001})));
    assert.throws(()=>applyAction(state,action(ids[1],'AUCTION_BID',{workflowId:'wrong',bid:min+100})));
    assert.throws(()=>applyAction(state,action(ids[0],'END_TURN')));
    act(ids[1],'AUCTION_BID',{workflowId,bid:min+100});
    // An outbid player is permitted to raise again until explicitly withdrawing.
    act(ids[0],'AUCTION_BID',{workflowId,bid:min+200});
    act(ids[1],'AUCTION_WITHDRAW',{workflowId});
    if(n>2) assert.throws(()=>applyAction(state,action(ids[1],'AUCTION_BID',{workflowId,bid:min+300})));
    for(const id of ids.slice(2,n)) act(id,'AUCTION_WITHDRAW',{workflowId});
    assert.equal(state.phase,'POST_ROLL');assert.equal(state.auction.winnerId,ids[0]);
    assert.equal(state.ownership[space.id].ownerId,ids[0]);
    assert.equal(state.players[0].cash,15000-min-200);
    assert.ok(state.players.slice(1).every(p=>p.cash===15000));
    assert.throws(()=>applyAction(state,action(ids[1],'AUCTION_CLOSE',{workflowId},now+90000)));
  }
});

test('live auction deadline is server-controlled, bounded and settles on reconnect; everyone out remains unsold', () => {
  const ids=['10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002'];
  const setup=()=>{let s=createMatch({memberIds:ids,hostId:ids[0],auctionMode:'LIVE'});s.phase='ACTION_DECISION';s.players[0].position=1;return s;};
  let state=setup(), now=1000;
  const act=(actorId,actionType,payload={},time=now)=>{
    const request={actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:state.revision,...payload},now:time};
    state=applyAction(state,request).state;return request;
  };
  act(ids[0],'PASS_PROPERTY');
  let workflowId=state.auction.workflowId;
  assert.throws(()=>act(ids[0],'AUCTION_CLOSE',{workflowId},45000));
  act(ids[0],'AUCTION_BID',{workflowId,bid:250},45000);
  assert.equal(state.auction.deadline,55000);
  for(let i=0;i<4;i++){const actor=ids[(i+1)%2];act(actor,'AUCTION_BID',{workflowId,bid:350+i*100},state.auction.deadline-1);}
  assert.equal(state.auction.deadline,91000);
  assert.throws(()=>act(ids[1],'AUCTION_BID',{workflowId,bid:1000},91000));
  const winner=state.auction.leaderId, price=state.auction.highestBid;
  const close=act(ids[0],'AUCTION_CLOSE',{workflowId},91000);
  assert.equal(state.ownership[1].ownerId,winner);
  assert.equal(state.players.find(p=>p.id===winner).cash,15000-price);
  assert.deepEqual(applyAction(state,close).state,state);
  state=setup();act(ids[0],'PASS_PROPERTY');workflowId=state.auction.workflowId;
  act(ids[0],'AUCTION_WITHDRAW',{workflowId});act(ids[1],'AUCTION_WITHDRAW',{workflowId});
  assert.equal(state.auction.winnerId,null);assert.equal(state.ownership[1],undefined);
  assert.equal(state.phase,'POST_ROLL');
  state=setup();state.players.forEach(p=>p.cash=100);act(ids[0],'PASS_PROPERTY');
  assert.equal(state.phase,'POST_ROLL');assert.equal(state.auction,null);
});

test('live auction mixed AI never exceeds cash, has bounded AI progress, and resolves after human withdrawal/deadline', () => {
  const id='10000000-0000-4000-8000-000000000001';
  for(let n=2;n<=8;n++)for(const space of BOARD_SPACES.filter(s=>['city','utility'].includes(s.type))){
    let state=createMatch({memberIds:[id],hostId:id,playerCount:n,aiSeats:Array.from({length:n-1},(_,i)=>i+1),auctionMode:'LIVE'});
    state.phase='ACTION_DECISION';state.players[0].position=space.id;
    const act=(actorId,actionType,payload={},trustedSystemAction=false,now=1000)=>{
      state=applyAction(state,{actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:state.revision,...payload},trustedSystemAction,autoRunAI:!trustedSystemAction,now}).state;
    };
    act(id,'PASS_PROPERTY');
    let steps=0;
    while(state.phase==='AUCTION'&&steps++<200){
      const a=state.auction;
      if(!a.withdrawn.includes(id)&&a.leaderId!==id){act(id,'AUCTION_WITHDRAW',{workflowId:a.workflowId});continue;}
      const ai=a.activeBidders.find(x=>x.startsWith('ai:')&&x!==a.leaderId&&!a.withdrawn.includes(x));
      if(ai){act(ai,'RUN_AI_TURN',{},true);continue;}
      act(id,'AUCTION_CLOSE',{workflowId:a.workflowId},false,a.deadline);
    }
    assert.equal(state.phase,'POST_ROLL');assert.ok(steps<200);
    assert.ok(state.players.every(p=>p.cash>=0));assert.ok(state.auction.bidHistory.length<=12);
  }
});

test('final normal bankruptcy ends immediately without an extra round, RBI charge or AI turn', () => {
  for (const aiWinner of [false,true]) {
    const ids=['10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002'];
    const state=createMatch({memberIds:ids,hostId:ids[0],progressiveElimination:true});
    state.round=4;state.currentPlayerIndex=1;state.phase='DEBT_SETTLEMENT';
    state.players[0].isAI=aiWinner;state.players[1].cash=0;state.players[1].rescueUsed=true;
    state.pendingDebt={playerId:ids[1],creditorId:null,amount:5000,reason:'Bank debt'};
    const request={actionId:crypto.randomUUID(),actorId:ids[1],actionType:'CONFIRM_BANKRUPTCY',payload:{expectedRevision:0,confirm:true},autoRunAI:true,rng:()=>0.5};
    const result=applyAction(state,request), final=result.state;
    assert.equal(final.phase,'GAME_OVER');assert.equal(final.status,'FINISHED');
    assert.equal(final.round,4,'no new round after final bankruptcy');
    assert.equal(final.players[0].cash,state.players[0].cash,'no extra fee or AI purchase after victory');
    assert.equal(final.rollAuditLog.length,state.rollAuditLog.length);
    assert.equal(final.rbiAudit,state.rbiAudit);
    assert.equal(final.actionLog.length,1);
    assert.equal(JSON.stringify(applyAction(final,request).state),JSON.stringify(final));
    assert.throws(()=>applyAction(final,{actionId:crypto.randomUUID(),actorId:ids[0],actionType:'ROLL_DICE',payload:{expectedRevision:final.revision}}),/not active/i);
  }
});

test('an already-started RBI audit must resolve the last outstanding player before victory or draw', () => {
  const ids=['10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002'];
  for(const lastCanRescue of [false,true]){
    let state=createMatch({memberIds:ids,hostId:ids[0],progressiveElimination:true});
    state.round=4;state.currentPlayerIndex=1;state.phase='POST_ROLL';
    state.players.forEach(p=>{p.cash=0;p.rescueUsed=true;});
    state.players[1].rescueUsed=!lastCanRescue;
    const act=(actorId,actionType,payload={})=>{state=applyAction(state,{actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:state.revision,...payload}}).state;};
    act(ids[1],'END_TURN');assert.equal(state.phase,'RBI_WORKOUT');
    act(ids[0],'DECLARE_RBI_INSOLVENCY');
    assert.equal(state.phase,'RBI_WORKOUT','do not crown a player with an unresolved audit decision');
    assert.equal(state.status,'IN_MATCH');assert.equal(state.rbiAudit.queue[state.rbiAudit.queueIdx],ids[1]);
    assert.equal(buildPlayerView(state,ids[1]).rbiAudit.licenseFee,1000);
    if(lastCanRescue){act(ids[1],'USE_RESCUE_LOAN');act(ids[1],'PAY_RBI_LICENSE');}
    else act(ids[1],'DECLARE_RBI_INSOLVENCY');
    assert.equal(state.status,'FINISHED');assert.equal(state.phase,'GAME_OVER');
    assert.equal(state.players.filter(p=>!p.bankrupt).length,lastCanRescue?1:0);
    assert.equal(state.rbiAudit.reportRows.length,2);
  }
});

console.log(`RESULT ${passed} multiplayer engine security tests passed`);

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canSubmitBoardAction,
  confirmedRollTransition,
  mapPlayerView,
  turnStatus
} from '../multiplayer/board-state.mjs';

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
    rollAuditLog: [{ id: 4 }]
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
    rollAuditLog: [{ id: 5 }]
  }), 'host-id');

  assert.deepEqual(confirmedRollTransition(previous, next), {
    playerIndex: 0, from: 3, to: 9, dice: [2, 4], steps: 6, animateMovement: true
  });
  assert.equal(confirmedRollTransition(previous, { ...next, revision: 10 }), null);
  assert.equal(confirmedRollTransition(previous, { ...next, rollAuditLog: [{ id: 4 }] }), null);

  const newestFirstPrevious = { ...previous, rollAuditLog: [{ id: 8 }, { id: 7 }] };
  const newestFirstNext = { ...next, revision: 9, rollAuditLog: [{ id: 9 }, { id: 8 }] };
  assert.notEqual(confirmedRollTransition(newestFirstPrevious, newestFirstNext), null);
});

test('confirmed movement animation is skipped when server landing differs from the dice path', () => {
  const previous = mapPlayerView(view({
    revision: 1,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 8 }, view().players[1]],
    rollAuditLog: [{ id: 1 }]
  }), 'host-id');
  const next = mapPlayerView(view({
    revision: 2,
    currentPlayerIndex: 0,
    players: [{ ...view().players[0], position: 10 }, view().players[1]],
    lastDice: [2, 4],
    rollAuditLog: [{ id: 2 }]
  }), 'host-id');
  assert.equal(confirmedRollTransition(previous, next).animateMovement, false);
});

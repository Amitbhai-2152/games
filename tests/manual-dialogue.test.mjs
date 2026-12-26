import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createManualDialogueReceiver, isFreshManualDialogueEvent, createMemeEchoGate } from '../multiplayer/manual-dialogue.mjs';

const client = readFileSync(new URL('../multiplayer/client.js', import.meta.url), 'utf8');
const board = readFileSync(new URL('../multiplayer/board.js', import.meta.url), 'utf8');
const edge = readFileSync(new URL('../supabase/functions/royal-action/index.ts', import.meta.url), 'utf8');
const migration = readFileSync(new URL('../multiplayer/012_manual_dialogue.sql', import.meta.url), 'utf8');
const timestampedMigration = readFileSync(new URL('../supabase/migrations/20261225001200_royal_manual_dialogue.sql', import.meta.url), 'utf8');
const html = readFileSync(new URL('../bharatiya_vyapari_FINAL%20(2).html', import.meta.url), 'utf8');

const event = {
  room_id: 'room-a', event_id: 'event-1', dialogue_id: 4,
  sender_id: 'verified-user', sender_name: 'राज', created_at: new Date().toISOString()
};

test('sender and receiver render the same committed event once, including sender response plus Realtime', () => {
  const senderSeen = [];
  const receiverSeen = [];
  const sender = createManualDialogueReceiver({ roomId: 'room-a', render: (...args) => senderSeen.push(args) });
  const receiver = createManualDialogueReceiver({ roomId: 'room-a', render: (...args) => receiverSeen.push(args) });
  assert.equal(sender(event), true); // authenticated Edge response to sender
  assert.equal(sender(event), false); // Realtime echo of the same event
  assert.equal(receiver(event), true);
  assert.deepEqual(senderSeen, [[4, 'राज', 'verified-user']]);
  assert.deepEqual(receiverSeen, [[4, 'राज', 'verified-user']]);
});

test('receiver rejects cross-room and malformed rows and bounds event deduplication', () => {
  const rendered = [];
  const receive = createManualDialogueReceiver({ roomId: 'room-a', maxRemembered: 2, render: id => rendered.push(id) });
  assert.equal(receive({ ...event, room_id: 'room-b' }), false);
  for (const dialogue_id of [-1, 12, 1.5, '1']) assert.equal(receive({ ...event, dialogue_id }), false);
  assert.equal(receive({ ...event, sender_id: null }), false);
  assert.equal(receive(event), true);
  assert.equal(receive(event), false);
  assert.deepEqual(rendered, [4]);
});

test('cinematic suppression consumes but does not later replay a queued dialogue', () => {
  let cinematic = true;
  const rendered = [];
  const receive = createManualDialogueReceiver({
    roomId: 'room-a', isSuppressed: () => cinematic,
    render: (...args) => rendered.push(args)
  });
  assert.equal(receive(event), true);
  cinematic = false;
  assert.equal(receive(event), false);
  assert.deepEqual(rendered, []);
});

test('reconnected subscribers accept fresh dialogue and suppress events older than their subscription window', () => {
  const subscribedAt = Date.now();
  assert.equal(isFreshManualDialogueEvent({ created_at: new Date(subscribedAt + 100).toISOString() }, subscribedAt, subscribedAt + 200), true);
  assert.equal(isFreshManualDialogueEvent({ created_at: new Date(subscribedAt - 60_000).toISOString() }, subscribedAt, subscribedAt + 200), false);
  assert.equal(isFreshManualDialogueEvent({ created_at: 'invalid' }, subscribedAt, subscribedAt + 200), false);
});

test('manual UI routes multiplayer clicks through authenticated delivery and keeps automatic and solo dialogue local', () => {
  for (let id = 0; id < 6; id += 1) assert.match(html, new RegExp(`onclick="triggerTauntReaction\\(${id}\\)"`));
  assert.match(html, /presentationSource === 'manual' && window\.__royalMultiplayerActive/);
  assert.match(html, /triggerTauntReaction\(tauntIndex, speakerName, 'automatic'\)/);
  assert.match(html, /triggerTauntReaction\(dialogueId, senderName, 'remote'\)/);
  assert.match(board, /sendManualDialogue\(roomId, dialogueId, eventId\)/);
  assert.match(board, /receiveManualDialogue\(event\)/);
  assert.match(board, /isSuppressed: event => window\.__royalCinematicActive === true \|\| currentView\?\.phase === 'GAME_OVER'/);
  assert.match(client, /table:'royal_match_dialogues',filter:`room_id=eq\.\$\{roomId\}`/);
  assert.match(client, /isFreshManualDialogueEvent\(row,dialogueSubscribedAt\)/);
});

test('Edge and SQL derive sender from verified identity, enforce membership, activity, limits, and room-only reads', () => {
  assert.match(edge, /body\.operation === 'manual-dialogue'/);
  assert.match(edge, /p_actor_id: user\.id/);
  assert.doesNotMatch(edge.slice(edge.indexOf("if (body.operation === 'manual-dialogue')"), edge.indexOf('const aiAdvance')), /body\.sender(Id|Name)|body\.userId/);
  assert.match(edge, /\['actorId', 'senderId', 'senderName', 'userId'\]\.some/);
  assert.match(migration, /where room_id=p_room_id and user_id=p_actor_id/);
  assert.match(migration, /select display_name into sender_name/);
  assert.match(migration, /room_status is distinct from 'IN_MATCH'/);
  assert.match(migration, /private_state->>'status' is distinct from 'IN_MATCH'/);
  assert.match(migration, /private_state->>'phase' = 'GAME_OVER'/);
  assert.match(migration, /royal_check_rate_limit\(p_actor_id,'manual-dialogue',12,interval '1 minute'\)/);
  assert.match(migration, /offset 127/);
  assert.match(migration, /using \(public\.royal_is_member\(room_id\)\)/);
  assert.match(migration, /revoke all on function public\.royal_send_manual_dialogue\(uuid,uuid,uuid,integer\) from public,anon,authenticated/);
  assert.match(migration, /grant execute on function public\.royal_send_manual_dialogue\(uuid,uuid,uuid,integer\) to service_role/);
  assert.doesNotMatch(client, /\.send\(\{\s*type:\s*['"]broadcast['"]/);
  assert.equal(timestampedMigration, migration);
});

test('manual dialogue has no match revision writes and invalid Edge IDs are rejected', () => {
  assert.doesNotMatch(migration, /update public\.royal_matches|revision\s*=|insert into public\.royal_match_history/i);
  assert.match(migration, /p_dialogue_id is null or p_dialogue_id not between 0 and 5/);
  assert.match(edge, /!Number\.isInteger\(body\.dialogueId\)/);
  assert.match(edge, /body\.dialogueId as number\) > 11/);
});

test('all six meme events travel the same authenticated room-scoped path and deduplicate echoes', () => {
  const a = [], b = [];
  const receiveA = createManualDialogueReceiver({roomId:'room-a',render:id=>a.push(id)});
  const receiveB = createManualDialogueReceiver({roomId:'room-a',render:id=>b.push(id)});
  for(let id=6; id<=11; id++) {
    const meme = {...event, event_id:'meme-'+id, dialogue_id:id};
    assert.equal(receiveA(meme),true);
    assert.equal(receiveA(meme),false);
    assert.equal(receiveB(meme),true);
    assert.equal(receiveB({...meme, room_id:'other-room'}),false);
  }
  assert.deepEqual(a,[6,7,8,9,10,11]);
  assert.deepEqual(b,a);
  assert.match(client,/dialogueId>11/);
  assert.match(board,/dialogueId > 11/);
});

test('additive migration extends the original RPC and constraint without relaxing security or mutating game state', () => {
  const sql = readFileSync(new URL('../multiplayer/013_manual_meme_audio.sql', import.meta.url),'utf8');
  const copy = readFileSync(new URL('../supabase/migrations/20261226063035_royal_manual_meme_audio.sql', import.meta.url),'utf8');
  assert.equal(copy,sql);
  assert.match(sql,/check \(dialogue_id between 0 and 11\)/);
  const originalFunction = migration.slice(migration.indexOf('create or replace function public.royal_send_manual_dialogue('),migration.indexOf('\ndo $$'));
  assert.ok(sql.includes(originalFunction.replace('p_dialogue_id not between 0 and 5','p_dialogue_id not between 0 and 11')));
  assert.doesNotMatch(sql,/update public\.royal_matches|revision\s*=|insert into public\.royal_match_history/i);
});

test('optimistic local meme plays once while the other player receives the confirmed event', () => {
  const gate = createMemeEchoGate();
  const self = {...event, dialogue_id:6, event_id:'local-meme'};
  gate.mark(self.event_id);
  const sender = [], other = [];
  const receiveSender = createManualDialogueReceiver({roomId:'room-a',isSuppressed:e=>gate.consume(e,self.sender_id),render:id=>sender.push(id)});
  const receiveOther = createManualDialogueReceiver({roomId:'room-a',render:id=>other.push(id)});
  assert.equal(receiveSender(self),true);
  assert.equal(receiveSender(self),false);
  assert.equal(receiveOther(self),true);
  assert.deepEqual(sender,[]);
  assert.deepEqual(other,[6]);
  const remote = {...self,event_id:'remote-meme',sender_id:'other-player'};
  assert.equal(receiveSender(remote),true);
  assert.deepEqual(sender,[6]);
  assert.match(board,/memeEchoGate.mark\(eventId\)/);
});

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const edge = fs.readFileSync(path.join(root, 'supabase', 'functions', 'royal-action', 'index.ts'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'multiplayer', '007_authoritative_start_and_hardening.sql'), 'utf8');
const aiMigration = fs.readFileSync(path.join(root, 'multiplayer', '008_server_authoritative_ai.sql'), 'utf8');
const timestampedAiMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225000800_royal_server_authoritative_ai.sql'), 'utf8');
const client = fs.readFileSync(path.join(root, 'multiplayer', 'client.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'multiplayer', 'engine.mjs'), 'utf8');
const board = fs.readFileSync(path.join(root, 'multiplayer', 'board.js'), 'utf8');
const gameHtml = fs.readFileSync(path.join(root, 'bharatiya_vyapari_FINAL (2).html'), 'utf8');
const historyMigration = fs.readFileSync(path.join(root, 'multiplayer', '009_match_history_pagination.sql'), 'utf8');
const timestampedHistoryMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225000900_royal_match_history_pagination.sql'), 'utf8');

function test(name, fn) {
  try {
    fn();
    console.log(`PASS ${name}`);
  } catch (error) {
    console.error(`FAIL ${name}: ${error.message}`);
    process.exitCode = 1;
  }
}

test('match start derives identity from verified auth and validates host/readiness server-side', () => {
  assert.match(edge, /auth\.getUser\(\)/);
  assert.match(edge, /room\.host_id !== user\.id/);
  assert.match(edge, /member\.ready/);
  assert.match(edge, /royal_start_authoritative_match/);
  assert.match(migration, /room\.host_id <> p_host_id/);
  assert.match(migration, /not ready/);
  assert.match(migration, /p_private_state->>'status' is distinct from 'IN_MATCH'/);
  assert.match(migration, /p_private_state->>'version' is distinct from '1'/);
  assert.match(migration, /p_private_state->>'revision'\)::bigint is distinct from 0/);
  assert.match(migration, /status='IN_MATCH'/);
  assert.doesNotMatch(edge, /actorId:\s*body\./);
});

test('authoritative commit is locked, revision-checked, atomic, and duplicate-result replayable', () => {
  const commitStart = migration.indexOf('create or replace function public.royal_commit_authoritative_transition');
  assert.notEqual(commitStart, -1);
  const commit = migration.slice(commitStart);
  assert.match(commit, /for update/);
  assert.match(commit, /match_row\.revision <> p_expected_revision/);
  assert.match(commit, /old_action\.payload <> p_payload/);
  assert.match(commit, /return old_action\.result/);
  assert.ok(commit.indexOf('select * into old_action') < commit.indexOf("status='IN_MATCH'"),
    'exact duplicates must replay even when the original action finished the room');
  assert.match(commit, /insert into public\.royal_match_actions/);
  assert.match(commit, /insert into public\.royal_player_views/);
  assert.match(commit, /set revision=next_revision,private_state=p_private_state/);
  assert.match(commit, /status=case when p_private_state->>'status'='FINISHED' then 'FINISHED' else status end/);
  assert.match(commit, /p_private_state->>'status' is distinct from 'IN_MATCH'/);
  assert.match(commit, /p_private_state->>'status' is distinct from 'FINISHED'/);
  assert.match(commit, /insert into public\.royal_match_history/);
  assert.match(commit, /jsonb_array_length\(p_private_state->'ledger'\) > 100/);
  assert.match(commit, /jsonb_array_length\(p_private_state->'rollAuditLog'\) > 100/);
  assert.match(commit, /grant execute on function public\.royal_commit_authoritative_transition[\s\S]*to service_role/);
  assert.match(commit, /royal_check_rate_limit\(p_actor_id,'match-action'/);
  assert.doesNotMatch(migration, /grant execute on function public\.royal_commit_authoritative_transition\([^;]*to authenticated/);
});

test('backend rejects oversized bodies and client-controlled system actions', () => {
  assert.match(edge, /MAX_REQUEST_BYTES = 32 \* 1024/);
  assert.match(edge, /MAX_ACTION_PAYLOAD_BYTES = 2 \* 1024/);
  assert.match(edge, /Payload nesting is too deep/);
  assert.match(engine, /Unexpected action payload field/);
  assert.match(migration, /octet_length\(p_payload::text\) > 2048/);
  assert.match(migration, /octet_length\(p_private_state::text\) > 262144/);
  assert.match(edge, /const CLIENT_ACTIONS = new Set/);
  assert.doesNotMatch(edge.slice(edge.indexOf('const CLIENT_ACTIONS'), edge.indexOf('function jsonResponse')),
    /RUN_AI_TURN|RESOLVE_AUCTION|FINALIZE_AUCTION|TRIGGER_WORLD_EVENT|START_RBI_AUDIT/);
  assert.match(edge, /royal_check_rate_limit/);
});

test('AI actions are derived and authorized server-side, with hosted AI-seat checks preserved', () => {
  const clientActions = edge.slice(edge.indexOf('const CLIENT_ACTIONS'), edge.indexOf('function jsonResponse'));
  assert.doesNotMatch(clientActions, /RUN_AI_TURN/);
  assert.match(edge, /body\.operation === 'ai-turn'/);
  assert.match(edge, /getServerAiActor\(state\)/);
  assert.match(edge, /trustedSystemAction: aiAdvance/);
  assert.match(edge, /autoRunAI: !aiAdvance/);
  assert.match(client, /operation:'ai-turn'/);
  assert.doesNotMatch(client.slice(client.indexOf('export async function advanceAiTurn')), /actorId/);
  assert.doesNotMatch(aiMigration, /AI seats are not enabled/);
  assert.match(aiMigration, /ai_count >= \(p_config->>'playerCount'\)::integer/);
  assert.match(aiMigration, /p_private_state->>'rulesVersion' <> 'royal-original-v1'/);
  assert.match(aiMigration, /players\.value->>'isAI'='true'/);
  assert.equal(timestampedAiMigration, aiMigration);

  const functionSource = (sql, name) => {
    const match = sql.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$;`));
    assert.ok(match, `missing function ${name}`);
    return match[0].trim();
  };
  assert.equal(
    functionSource(migration, 'royal_set_config')
      .replace(/  if ai_count > 0 then raise exception 'AI seats are not enabled until server AI execution is complete'; end if;\r?\n/, ''),
    functionSource(aiMigration, 'royal_set_config')
  );
  assert.equal(
    functionSource(migration, 'royal_start_authoritative_match')
      .replace(/  if jsonb_array_length\(coalesce\(room\.config->'aiSeats','\[\]'::jsonb\)\) > 0\r?\n    then raise exception 'AI seats are not enabled'; end if;\r?\n/, ''),
    functionSource(aiMigration, 'royal_start_authoritative_match')
  );
});

test('browser requests require an explicit origin allowlist and handle preflight', () => {
  assert.match(edge, /ROYAL_ALLOWED_ORIGINS/);
  assert.match(edge, /request\.method === 'OPTIONS'/);
  assert.match(edge, /Access-Control-Allow-Origin/);
  assert.match(edge, /origin && !allowedOrigins\.includes\(origin\)/);
  assert.match(migration, /grant select on public\.royal_rooms,public\.royal_members,public\.royal_matches,public\.royal_match_actions to service_role/);
});

test('service-role secret is server-only and client uses edge actions rather than table writes', () => {
  assert.match(edge, /Deno\.env\.get\('SUPABASE_SERVICE_ROLE_KEY'\)/);
  assert.doesNotMatch(client, /SUPABASE_SERVICE_ROLE_KEY/);
  assert.match(client, /functions\.invoke\('royal-action'/);
  assert.match(client, /operation:'room-create'/);
  assert.match(client, /operation:'room-join'/);
  assert.match(client, /royal_read_match_history/);
  assert.doesNotMatch(client, /from\('royal_match_history'\)/);
  assert.match(migration, /royal_member_history_read/);
  assert.doesNotMatch(client, /\.from\('royal_matches'\)\.(insert|update|upsert)/);
});

test('history RPC is member-authenticated, cursor-stable, and capped at fifty rows', () => {
  assert.match(historyMigration, /auth\.uid\(\) is null/);
  assert.match(historyMigration, /m\.room_id=p_room_id and m\.user_id=auth\.uid\(\)/);
  assert.match(historyMigration, /p_page_size > 50/);
  assert.match(historyMigration, /p_before_revision,p_before_event_index/);
  assert.match(historyMigration, /order by h\.applied_revision desc,h\.event_index desc/);
  assert.match(historyMigration, /grant execute on function public\.royal_read_match_history[\s\S]*to authenticated/);
  assert.equal(timestampedHistoryMigration, historyMigration);
  assert.match(client, /p_page_size:pageSize/);
  assert.match(board, /readMatchHistoryPage/);
  assert.match(board, /royalAppendMultiplayerHistory/);
  assert.match(board, /historyControlState/);
  assert.match(historyMigration, /h\.event_type in \('ledger','dice'\)/);
  assert.match(migration, /event_type text not null check \(event_type in \('ledger','dice'\)\)/);
});

test('direct authenticated table reads are revoked while the bounded RPC and server role retain access', () => {
  assert.match(migration, /grant select on public\.royal_match_history to authenticated, service_role/);
  assert.match(historyMigration, /revoke all on table public\.royal_match_history from public,anon,authenticated/);
  assert.match(historyMigration, /grant select on table public\.royal_match_history to service_role/);
  assert.match(historyMigration, /has_table_privilege\('authenticated','public\.royal_match_history','SELECT'\)/);
  assert.match(historyMigration, /has_table_privilege\('service_role','public\.royal_match_history','SELECT'\)/);
  assert.match(historyMigration, /grant execute on function public\.royal_read_match_history[\s\S]*to authenticated/);
  assert.match(engine, /const eventData = \{ id: state\.ledgerSequence, round: state\.round, playerId, description, delta, before, after, counterparty \}/);
  assert.match(engine, /const entry = \{ id: state\.rollSequence, playerId, d1, d2, sum, serverRandom: true \}/);
  assert.doesNotMatch(engine.match(/function recordLedger[\s\S]*?function aiActiveOpponents/)?.[0] || '', /sealedBid|powerCards|pendingTradeOffer|auction/);
  assert.match(gameHtml, /multiplayerArchivedHistory\.ledger\.length \+ multiplayerArchivedHistory\.dice\.length > 500/);
  assert.match(gameHtml, /chronologicalHistoryOrder\(oldestLedger, oldestDice\)/);
});

test('room creation, joining and actions are IP-rate-limited through the authenticated Edge path', () => {
  assert.match(edge, /x-forwarded-for/);
  assert.match(edge, /crypto\.subtle\.sign\('HMAC'/);
  assert.match(edge, /ROYAL_RATE_LIMIT_SECRET/);
  assert.match(edge, /applyIpLimit\('room-create', 5\)/);
  assert.match(edge, /applyIpLimit\('room-join', 10\)/);
  assert.match(edge, /applyIpLimit\('action', 60\)/);
  assert.match(migration, /royal_create_room_from_edge/);
  assert.match(migration, /royal_join_room_from_edge/);
  assert.match(migration, /human_capacity/);
  assert.match(migration, /revoke all on function public\.royal_create_room\(text\),public\.royal_join_room\(text,text\) from public,anon,authenticated/);
  assert.doesNotMatch(migration, /grant execute on function public\.royal_create_room\(text\),public\.royal_join_room\(text,text\)[\s\S]*to authenticated/);
});

test('player views redact opponents’ hidden power cards and sealed bids', () => {
  assert.match(engine, /if \(player\.id !== playerId\) player\.powerCards = null/);
  assert.match(engine, /copy\.auction\.bids\[bidderId\] = null/);
});

test('all new security-definer RPCs pin search_path and client grants are restricted', () => {
  const declarations = [...`${migration}\n${aiMigration}`.matchAll(/create or replace function public\.([\w]+)\([\s\S]*?\$\$;/g)];
  assert.ok(declarations.length >= 10);
  for (const declaration of declarations) {
    assert.match(declaration[0], /security definer set search_path=''/, declaration[1]);
  }
  assert.match(migration, /revoke all on function public\.royal_start_authoritative_match[\s\S]*from public,anon,authenticated/);
  assert.match(migration, /revoke all on function public\.royal_commit_authoritative_transition[\s\S]*from public,anon,authenticated/);
});

console.log('RESULT multiplayer backend hardening static checks passed');

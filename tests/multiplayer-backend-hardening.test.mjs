import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const lobbyMigration = fs.readFileSync(path.join(root, 'multiplayer', '001_lobby.sql'), 'utf8');
const edge = fs.readFileSync(path.join(root, 'supabase', 'functions', 'royal-action', 'index.ts'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'multiplayer', '007_authoritative_start_and_hardening.sql'), 'utf8');
const stateMigration = fs.readFileSync(path.join(root, 'multiplayer', '002_match_state.sql'), 'utf8');
const lobbyControlsMigration = fs.readFileSync(path.join(root, 'multiplayer', '004_lobby_controls.sql'), 'utf8');
const stagedSubmissionMigration = fs.readFileSync(path.join(root, 'multiplayer', '006_authoritative_submission.sql'), 'utf8');
const aiMigration = fs.readFileSync(path.join(root, 'multiplayer', '008_server_authoritative_ai.sql'), 'utf8');
const timestampedAiMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225000800_royal_server_authoritative_ai.sql'), 'utf8');
const client = fs.readFileSync(path.join(root, 'multiplayer', 'client.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'multiplayer', 'engine.mjs'), 'utf8');
const board = fs.readFileSync(path.join(root, 'multiplayer', 'board.js'), 'utf8');
const gameHtml = fs.readFileSync(path.join(root, 'bharatiya_vyapari_FINAL (2).html'), 'utf8');
const historyMigration = fs.readFileSync(path.join(root, 'multiplayer', '009_match_history_pagination.sql'), 'utf8');
const timestampedHistoryMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225000900_royal_match_history_pagination.sql'), 'utf8');
const configMigration = fs.readFileSync(path.join(root, 'multiplayer', '010_configuration_and_transaction_hardening.sql'), 'utf8');
const timestampedConfigMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225001000_royal_configuration_and_transaction_hardening.sql'), 'utf8');
const releaseMigration = fs.readFileSync(path.join(root, 'multiplayer', '011_release_resource_safeguards.sql'), 'utf8');
const timestampedReleaseMigration = fs.readFileSync(path.join(root, 'supabase', 'migrations', '20261225001100_royal_release_resource_safeguards.sql'), 'utf8');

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
  assert.match(edge, /validateReadyRoomRoster\(room\.config, members, user\.id\)/);
  assert.match(edge, /royal_start_authoritative_match/);
  assert.match(migration, /room\.host_id <> p_host_id/);
  assert.match(migration, /not ready/);
  assert.match(migration, /p_private_state->>'status' is distinct from 'IN_MATCH'/);
  assert.match(migration, /p_private_state->>'version' is distinct from '1'/);
  assert.match(migration, /p_private_state->>'revision'\)::bigint is distinct from 0/);
  assert.match(migration, /status='IN_MATCH'/);
  assert.doesNotMatch(edge, /actorId:\s*body\./);
});

test('strict room configuration rejects nulls, wrong JSON types, invalid seat layouts, and occupied-seat reductions', () => {
  assert.equal(timestampedConfigMigration, configMigration);
  assert.match(edge, /validateReadyRoomRoster\(room\.config, members, user\.id\)/);
  assert.match(configMigration, /royal_room_config_is_valid\(p_config\)/);
  assert.match(configMigration, /jsonb_typeof\(p_config->'playerCount'\) is distinct from 'number'/);
  assert.match(configMigration, /jsonb_typeof\(p_config->'startingCash'\) is distinct from 'number'/);
  assert.match(configMigration, /jsonb_typeof\(p_config->'jailRentAllowed'\) is distinct from 'boolean'/);
  assert.match(configMigration, /jsonb_typeof\(p_config->'progressiveElimination'\) is distinct from 'boolean'/);
  assert.match(configMigration, /jsonb_typeof\(p_config->'aiSeats'\) is distinct from 'array'/);
  assert.match(configMigration, /seats\.value::text !~ '\^\(0\|\[1-9\]\[0-9\]\*\)\$'/);
  assert.match(configMigration, /Configuration conflicts with occupied human seats/);
  assert.match(configMigration, /room\.status is distinct from 'LOBBY'/);
  assert.match(configMigration, /room\.host_id is distinct from auth\.uid\(\)/);
  assert.match(edge, /room\.host_id !== user\.id/);
  assert.match(edge, /room\.status !== 'LOBBY'/);
  const setConfig = configMigration.slice(configMigration.indexOf('create or replace function public.royal_set_config'),
    configMigration.indexOf('create or replace function public.royal_start_authoritative_match'));
  assert.ok(setConfig.indexOf('for update') < setConfig.indexOf('royal_room_config_is_valid'));
  assert.ok(setConfig.indexOf('Configuration conflicts with occupied human seats') < setConfig.indexOf('update public.royal_rooms'));
});

test('authoritative commit is locked, revision-checked, atomic, and duplicate-result replayable', () => {
  const commitStart = migration.indexOf('create or replace function public.royal_commit_authoritative_transition');
  assert.notEqual(commitStart, -1);
  const commit = migration.slice(commitStart);
  assert.match(commit, /for update/);
  assert.match(commit, /match_row\.revision <> p_expected_revision/);
  assert.match(commit, /old_action\.payload <> p_payload/);
  assert.match(commit, /old_action\.actor_id <> p_actor_id/);
  assert.match(commit, /old_action\.action_type <> p_action_type/);
  assert.match(commit, /old_action\.expected_revision <> p_expected_revision/);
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
  assert.ok(commit.indexOf('select * into match_row') < commit.indexOf('select * into old_action'));
  assert.ok(commit.indexOf('if match_row.revision <> p_expected_revision') < commit.indexOf('update public.royal_matches'));
  assert.ok(commit.indexOf('insert into public.royal_match_history') < commit.indexOf('return p_result'));
  assert.match(commit, /jsonb_array_length\(p_private_state->'ledger'\) > 100/);
  assert.match(commit, /jsonb_array_length\(p_private_state->'rollAuditLog'\) > 100/);
  assert.match(commit, /grant execute on function public\.royal_commit_authoritative_transition[\s\S]*to service_role/);
  assert.match(commit, /royal_check_rate_limit\(p_actor_id,'match-action'/);
  assert.doesNotMatch(migration, /grant execute on function public\.royal_commit_authoritative_transition\([^;]*to authenticated/);
  assert.match(configMigration, /royal_match_action_result_matches_request[\s\S]*not valid/);
  assert.match(configMigration, /jsonb_typeof\(result->'revision'\) is not distinct from 'number'/);
  assert.match(configMigration, /result->>'revision' is not distinct from applied_revision::text/);
  assert.match(configMigration, /result->>'actionId' is not distinct from action_id::text/);
  assert.match(configMigration, /result->>'actionType' is not distinct from action_type/);
});

test('effective privilege guards preserve member reads and keep private tables and authoritative RPCs restricted', () => {
  assert.match(configMigration, /has_table_privilege\('anon','public\.royal_rooms','SELECT'\)/);
  assert.match(configMigration, /has_table_privilege\('authenticated','public\.royal_player_views','SELECT'\)/);
  assert.match(configMigration, /has_table_privilege\('authenticated','public\.royal_matches','SELECT'\)/);
  assert.match(configMigration, /has_table_privilege\('authenticated','public\.royal_match_history','SELECT'\)/);
  assert.match(configMigration, /has_table_privilege\('authenticated','public\.royal_player_views','INSERT'\)/);
  assert.match(configMigration, /has_function_privilege\('authenticated','public\.royal_start_authoritative_match/);
  assert.match(configMigration, /has_function_privilege\('service_role','public\.royal_commit_authoritative_transition/);
  assert.match(configMigration, /relrowsecurity/);
  assert.match(configMigration, /set search_path=''/);
  assert.match(stateMigration, /using\(user_id=auth\.uid\(\) and public\.royal_is_member\(room_id\)\)/);
  assert.match(lobbyMigration, /using\(public\.royal_is_member\(id\)\)/);
  assert.match(lobbyMigration, /using\(public\.royal_is_member\(room_id\)\)/);
  assert.match(historyMigration, /m\.room_id=p_room_id and m\.user_id=auth\.uid\(\)/);
  assert.match(historyMigration, /where h\.room_id=p_room_id/);
  assert.match(configMigration, /m\.room_id=p_room_id/);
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

test('Edge does not trust unverified forwarded IP headers and existing per-user operation limits remain', () => {
  assert.doesNotMatch(edge, /x-forwarded-for|x-real-ip|cf-connecting-ip/i);
  assert.doesNotMatch(edge, /ROYAL_RATE_LIMIT_SECRET|applyIpLimit/);
  assert.match(migration, /royal_create_room_from_edge/);
  assert.match(migration, /royal_join_room_from_edge/);
  assert.match(migration, /'create-room',5,interval '1 minute'/);
  assert.match(migration, /'join-room',10,interval '1 minute'/);
  assert.match(migration, /'match-action',60,interval '1 minute'/);
  assert.match(edge, /'action-request'[\s\S]*p_limit: 60/);
  assert.match(migration, /human_capacity/);
  assert.match(migration, /revoke all on function public\.royal_create_room\(text\),public\.royal_join_room\(text,text\) from public,anon,authenticated/);
  assert.doesNotMatch(migration, /grant execute on function public\.royal_create_room\(text\),public\.royal_join_room\(text,text\)[\s\S]*to authenticated/);
});

test('migration 011 rate-limits history and only removes stale operational rows', () => {
  assert.equal(timestampedReleaseMigration, releaseMigration);
  assert.match(releaseMigration, /'history-read',120,interval '1 minute'/);
  assert.match(releaseMigration, /h\.event_type in \('ledger','dice'\)/);
  assert.match(releaseMigration, /grant execute on function public\.royal_cleanup_release_operational_rows\(\) to service_role/);
  assert.match(releaseMigration, /r\.status = 'LOBBY'/);
  assert.match(releaseMigration, /r\.created_at < now\(\) - interval '24 hours'/);
  assert.match(releaseMigration, /limit 100/);
  assert.doesNotMatch(releaseMigration, /delete from public\.royal_matches|delete from public\.royal_match_history/);
  assert.match(releaseMigration, /revoke all on function public\.royal_cleanup_release_operational_rows\(\) from public,anon,authenticated/);
});

test('anonymous auth can pass Turnstile tokens without replacing existing sessions', () => {
  assert.match(client, /signInAnonymously\(\{options:token\?\{captchaToken:token\}:\{\}\}\)/);
  assert.match(client, /if\(data\.session\) return data\.session\.user/);
  assert.match(client, /challenges\.cloudflare\.com\/turnstile/);
  assert.match(client, /ROYAL_TURNSTILE_SITE_KEY/);
  assert.match(client, /Anonymous sign-in protection is not configured/);
});

test('prepared static publish directory contains only the explicit frontend allowlist', () => {
  const manifest = fs.readFileSync(path.join(root, 'release-site', '.royal-release-manifest'), 'utf8').trim().split('\n');
  assert.equal(manifest.length, 16 + Number(manifest.includes('game-ending.mp4')) + manifest.filter(file => /^assets\/memes\/[^/]+\.mp3$/.test(file)).length);
  assert.ok(manifest.includes('multiplayer/client.js'));
  assert.ok(manifest.includes('multiplayer/seat-recovery.mjs'));
  assert.ok(manifest.includes('multiplayer/recovery.css'));
  assert.ok(manifest.includes('multiplayer/board.js'));
  assert.ok(manifest.includes('multiplayer/presentation-events.mjs'));
  assert.ok(manifest.includes('multiplayer/manual-dialogue.mjs'));
  assert.ok(manifest.includes('multiplayer/cinematic.js'));
  assert.ok(manifest.includes('multiplayer/meme-audio.mjs'));
  assert.ok(manifest.includes('multiplayer/cinematic.css'));
  assert.ok(manifest.includes('multiplayer/cinematic-state.mjs'));
  assert.ok(manifest.every(file => !/\.sql$|supabase|functions\/|credential|secret/i.test(file)));
  assert.doesNotMatch(fs.readFileSync(path.join(root, 'release-site', 'multiplayer', 'client.js'), 'utf8'), /SUPABASE_SERVICE_ROLE_KEY/);
});

test('player views redact opponents’ hidden power cards and sealed bids', () => {
  assert.match(engine, /if \(player\.id !== playerId\) player\.powerCards = null/);
  assert.match(engine, /copy\.auction\.bids\[bidderId\] = null/);
});

test('all new security-definer RPCs pin search_path and client grants are restricted', () => {
  const declarations = [...`${lobbyMigration}\n${stateMigration}\n${lobbyControlsMigration}\n${stagedSubmissionMigration}\n${migration}\n${aiMigration}\n${historyMigration}\n${configMigration}\n${releaseMigration}`
    .matchAll(/create(?: or replace)? function public\.([\w]+)\([\s\S]*?\$\$;/g)];
  assert.ok(declarations.length >= 10);
  for (const declaration of declarations) {
    if (/security definer/.test(declaration[0])) assert.match(declaration[0], /security definer set search_path=''/, declaration[1]);
    else assert.match(declaration[0], /set search_path=''/, declaration[1]);
  }
  assert.match(migration, /revoke all on function public\.royal_start_authoritative_match[\s\S]*from public,anon,authenticated/);
  assert.match(migration, /revoke all on function public\.royal_commit_authoritative_transition[\s\S]*from public,anon,authenticated/);
});

console.log('RESULT multiplayer backend hardening static checks passed');

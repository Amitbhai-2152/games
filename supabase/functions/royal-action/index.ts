// Local source updates require an explicit Edge Function deployment.
// SUPABASE_SERVICE_ROLE_KEY must remain in the server environment.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  applyAction,
  buildPlayerView,
  createMatch,
  getServerAiActor
} from '../../../multiplayer/engine.mjs';
import { validRecoveryUuid, validRecoverySecret, hashRecoverySecret, stablePlayerId, buildControllerViews, changeSeatControl } from '../../../multiplayer/seat-recovery.mjs';
import { validateReadyRoomRoster, normalizePublicName } from '../../../multiplayer/room-config.mjs';

const MAX_REQUEST_BYTES = 32 * 1024;
const MAX_ACTION_PAYLOAD_BYTES = 2 * 1024;
const CLIENT_ACTIONS = new Set([
  'ROLL_DICE', 'BUY_PROPERTY', 'PASS_PROPERTY', 'BUILD_STRUCTURE', 'SELL_STRUCTURE',
  'TOGGLE_MORTGAGE', 'PAY_BAIL', 'USE_RESCUE_LOAN', 'COMPLETE_DEBT_PAYMENT',
  'PAY_RBI_LICENSE', 'DECLARE_RBI_INSOLVENCY', 'FINALIZE_RBI_AUDIT',
  'USE_RENT_SHIELD', 'USE_IT_RAID', 'USE_VANDE_BHARAT', 'USE_MAGNET_TRAP',
  'START_AUCTION', 'AUCTION_SEALED_BID', 'AUCTION_BID', 'AUCTION_WITHDRAW', 'AUCTION_CLOSE', 'PROPOSE_TRADE', 'ACCEPT_TRADE',
  'REJECT_TRADE', 'END_TURN', 'DECLARE_BANKRUPTCY', 'CONFIRM_BANKRUPTCY'
]);

function jsonResponse(value: unknown, status = 200, headers: HeadersInit = {}): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set('Content-Type', 'application/json');
  responseHeaders.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(value), {
    status,
    headers: responseHeaders
  });
}

function stableJson(value: unknown, depth = 0): string {
  if (depth > 32) throw new Error('Payload nesting is too deep');
  if (Array.isArray(value)) return `[${value.map(item => stableJson(item, depth + 1)).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item, depth + 1)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

async function readBoundedJson(request: Request): Promise<Record<string, unknown> | null> {
  const contentLength = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BYTES) return null;
  if (!request.body) return null;
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_REQUEST_BYTES) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const body = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const parsed: unknown = JSON.parse(new TextDecoder().decode(body));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

Deno.serve(async request => {
  const origin = request.headers.get('Origin');
  const allowedOrigins = (Deno.env.get('ROYAL_ALLOWED_ORIGINS') || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  const corsHeaders = new Headers({ Vary: 'Origin' });
  if (origin && allowedOrigins.includes(origin)) {
    corsHeaders.set('Access-Control-Allow-Origin', origin);
    corsHeaders.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
    corsHeaders.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info');
    corsHeaders.set('Access-Control-Max-Age', '86400');
  }
  const respond = (value: unknown, status = 200) => jsonResponse(value, status, corsHeaders);

  if (origin && !allowedOrigins.includes(origin)) return respond({ error: 'Origin not allowed' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (request.method !== 'POST') return respond({ error: 'Method not allowed' }, 405);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) {
    return respond({ error: 'Server configuration missing' }, 500);
  }

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return respond({ error: 'Authentication required' }, 401);
  const userClient = createClient(url, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await userClient.auth.getUser();
  if (authError || !user) return respond({ error: 'Invalid authentication' }, 401);

  const body = await readBoundedJson(request);
  if (!body) return respond({ error: 'Invalid request' }, 400);
  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  if (['recovery-register','recovery-claim','seat-takeover','seat-resume'].includes(String(body.operation))) {
    const roomId = body.roomId;
    const operation = String(body.operation);
    if (!validRecoveryUuid(roomId)) return respond({ error: 'Recovery unavailable' }, 400);
    // These limits execute in a separate transaction, including unsuccessful claims.
    const { error: limitError } = await admin.rpc('royal_check_rate_limit', {
      p_user: user.id, p_scope: operation, p_limit: 6, p_window: '1 minute'
    });
    if (limitError) return respond({ error: 'Too many recovery requests; retry later' }, 429);
    if (operation === 'recovery-register') {
      if (!validRecoverySecret(body.secret)) return respond({ error: 'Recovery unavailable' }, 400);
      const hash = await hashRecoverySecret(body.secret);
      const { error } = await admin.rpc('royal_register_seat_recovery', {
        p_room_id: roomId, p_actor_id: user.id, p_key_hash: hash
      });
      if (error && ['PGRST202','42883'].includes(error.code)) return respond({ error: 'Recovery service is not installed' }, 503);
      return error ? respond({ error: 'Recovery unavailable' }, 409) : respond({ roomId, registered: true });
    }
    const { data: members, error: membersError } = await admin.from('royal_members')
      .select('user_id,seat_player_id,seat').eq('room_id', roomId);
    if (membersError || !members?.length) return respond({ error: 'Recovery unavailable' }, 409);
    let targetId;
    let oldHash = null, nextHash = null;
    let kind = operation === 'seat-takeover' ? 'takeover' : 'resume';
    if (operation === 'recovery-claim') {
      kind = 'claim';
      if (!validRecoverySecret(body.secret) || !validRecoverySecret(body.nextSecret) || body.secret === body.nextSecret) {
        return respond({ error: 'Recovery unavailable' }, 400);
      }
      oldHash = await hashRecoverySecret(body.secret);
      nextHash = await hashRecoverySecret(body.nextSecret);
      const { data: key, error: keyError } = await admin.from('royal_seat_recovery_keys')
        .select('player_id,key_hash').eq('room_id', roomId).in('key_hash', [oldHash,nextHash]);
      if (keyError || key?.length !== 1) return respond({ error: 'Recovery unavailable' }, 409);
      targetId = key[0].player_id;
      const target = members.find(member => stablePlayerId(member) === targetId);
      if (!target) return respond({ error: 'Recovery unavailable' }, 409);
      // A lost success response can be retried with the same old/new pair.
      // The rotated key only confirms the claim for its current controller.
      if (key[0].key_hash === nextHash) {
        if (target.user_id !== user.id) return respond({ error: 'Recovery unavailable' }, 409);
        return respond({ roomId, recovered: true });
      }
      if (members.some(member => member.user_id === user.id && stablePlayerId(member) !== targetId)) {
        return respond({ error: 'Recovery unavailable' }, 409);
      }
    } else if (kind === 'takeover') {
      if (!validRecoveryUuid(body.playerId)) return respond({ error: 'Seat control unavailable' }, 400);
      targetId = body.playerId;
      // The database rechecks private host or public consent, freshness, phase and membership under locks.
      const { data: room } = await admin.from('royal_rooms').select('host_id,public_match').eq('id',roomId).maybeSingle();
      if (!room || !members.some(member=>member.user_id===user.id) || (!room.public_match && room.host_id !== user.id)) return respond({ error: 'Seat control unavailable' }, 403);
    } else {
      const member = members.find(row => row.user_id === user.id);
      if (!member) return respond({ error: 'Seat control unavailable' }, 403);
      targetId = stablePlayerId(member);
    }
    const { data: match, error: matchError } = await admin.from('royal_matches')
      .select('revision,private_state').eq('room_id',roomId).maybeSingle();
    if (matchError || !match || match.private_state?.revision !== match.revision) return respond({ error: 'Recovery unavailable' },409);
    // Explicit AI requests must refer to the revision the user saw; claims can
    // always recover the latest authoritative state (but their commit is CAS).
    if (kind !== 'claim' && body.expectedRevision !== match.revision) return respond({error:'Match changed; refresh and retry'},409);
    try {
      const next = changeSeatControl(match.private_state,targetId,kind === 'takeover');
      const controllers = kind === 'claim' ? members.map(member => stablePlayerId(member) === targetId
        ? { ...member, user_id:user.id, seat_player_id:targetId } : member) : members;
      const views = buildControllerViews(next,controllers,buildPlayerView);
      const { error } = await admin.rpc('royal_apply_seat_control', {
        p_room_id:roomId,p_actor_id:user.id,p_target_id:targetId,p_kind:kind,
        p_old_hash:oldHash,p_next_hash:nextHash,p_expected_revision:match.revision,
        p_private_state:next,p_player_views:views
      });
      return error ? respond({error:'Seat control unavailable or match changed; retry'},409)
        : respond({roomId, recovered:kind==='claim',revision:next.revision});
    } catch { return respond({error:'Seat control unavailable'},409); }
  }

  if (body.operation === 'smart-matchmaking') {
    if (!validRecoveryUuid(body.ticketId) || !['search','ready','ready-ai','cancel'].includes(String(body.mode)) ||
        Object.keys(body).some(key => !['operation','ticketId','mode','displayName'].includes(key))) {
      return respond({error:'Invalid matchmaking request'},400);
    }
    if (body.mode !== 'cancel' && Deno.env.get('ROYAL_SMART_MATCHMAKING_ENABLED') !== 'true') return respond({status:'disabled'});
    let name;
    try { name=normalizePublicName(body.displayName ?? ''); }
    catch { return respond({error:'Choose a name with 1–20 letters, numbers or spaces'},400); }
    const {error:limitError}=await admin.rpc('royal_check_rate_limit',{
      p_user:user.id,p_scope:'smart-matchmaking',p_limit:20,p_window:'1 minute'
    });
    if(limitError)return respond({error:'Too many matchmaking requests; retry later'},429);
    const {data,error}=await admin.rpc('royal_find_smart_match',{
      p_actor_id:user.id,p_ticket_id:body.ticketId,p_mode:body.mode,p_name:name
    });
    if(error)return respond({error:'Matchmaking temporarily unavailable; retry or cancel'},409);
    if(data?.status!=='matched'||data.autoStart!==true)return respond(data);
    // Only a server-finalized cohort can request automatic initialization.
    // Initiating player may be any confirmed member; host is derived from DB.
    const roomId=data.roomId;
    const {data:room}=await admin.from('royal_rooms').select('id,host_id,status,config,public_match').eq('id',roomId).maybeSingle();
    if(!room?.public_match)return respond({error:'Public room unavailable'},409);
    const {data:members}=await admin.from('royal_members').select('user_id,display_name,seat,ready').eq('room_id',roomId).order('seat');
    if(!members?.some(member=>member.user_id===user.id))return respond({error:'Public room unavailable'},403);
    if(room.status==='IN_MATCH'||room.status==='FINISHED')return respond({status:'matched',roomId});
    if(room.status!=='LOBBY')return respond({status:'starting'});
    try {
      const config=validateReadyRoomRoster(room.config,members,room.host_id);
      if(config.aiSeats.length!==0)throw Error('Invalid public roster');
      const state=createMatch({memberIds:members.map(m=>m.user_id),hostId:room.host_id,
        names:members.map(m=>m.display_name),playerCount:config.playerCount,aiSeats:[],
        startingCash:config.startingCash,jailRentAllowed:config.jailRentAllowed,
        progressiveElimination:config.progressiveElimination,auctionMode:'LIVE'});
      const views=members.map(member=>({userId:member.user_id,view:buildPlayerView(state,member.user_id)}));
      const {error:startError}=await admin.rpc('royal_start_authoritative_match',{
        p_room_id:room.id,p_host_id:room.host_id,p_private_state:state,p_player_views:views
      });
      if(!startError)return respond({status:'matched',roomId});
      // A simultaneous poll may have committed initialization first.
      const {data:latest}=await admin.from('royal_rooms').select('status').eq('id',roomId).maybeSingle();
      return respond(latest?.status==='IN_MATCH'||latest?.status==='FINISHED'?{status:'matched',roomId}:{status:'starting'});
    } catch { return respond({status:'starting'}); }
  }

  if (body.operation === 'public-matchmaking') {
    if (!validRecoveryUuid(body.ticketId) || (body.mode !== 'search' && body.mode !== 'cancel') ||
        Object.keys(body).some(key => !['operation','ticketId','mode'].includes(key))) {
      return respond({error:'Invalid matchmaking request'},400);
    }
    if (body.mode === 'search' && Deno.env.get('ROYAL_SMART_MATCHMAKING_ENABLED') === 'true') return respond({status:'disabled'});
    // Default-off pilot switch. Disabling admissions never blocks cancellation
    // or ordinary private rooms and existing game/recovery actions.
    if (body.mode === 'search' && Deno.env.get('ROYAL_PUBLIC_MATCHMAKING_ENABLED') !== 'true') {
      return respond({status:'disabled'});
    }
    // Separate rate-limit transaction applies even when the queue call fails.
    const {error: limitError} = await admin.rpc('royal_check_rate_limit', {
      p_user:user.id,p_scope:'public-matchmaking',p_limit:20,p_window:'1 minute'
    });
    if (limitError) return respond({error:'Too many matchmaking requests; retry later'},429);
    const {data,error} = await admin.rpc('royal_find_public_match', {
      p_actor_id:user.id,p_ticket_id:body.ticketId,p_mode:body.mode
    });
    if (error && ['PGRST202','42883'].includes(error.code)) return respond({error:'Public matchmaking is not installed'},503);
    return error ? respond({error:'Matchmaking temporarily unavailable; retry or cancel'},409) : respond(data);
  }

  if (body.operation === 'room-create') {
    if (typeof body.displayName !== 'string') return respond({ error: 'Invalid player name' }, 400);
    const { data, error } = await admin.rpc('royal_create_room_from_edge', {
      p_actor_id: user.id,
      player_name: body.displayName
    });
    if (error) return respond({ error: 'Room creation failed' }, 400);
    return respond({ roomId: data });
  }

  if (body.operation === 'room-join') {
    if (typeof body.inviteCode !== 'string' || typeof body.displayName !== 'string') {
      return respond({ error: 'Invalid room invitation' }, 400);
    }
    const { data, error } = await admin.rpc('royal_join_room_from_edge', {
      p_actor_id: user.id,
      invite: body.inviteCode,
      player_name: body.displayName
    });
    if (error) return respond({ error: 'Room join failed' }, 400);
    return respond({ roomId: data });
  }

  if (body.operation === 'start') {
    if (typeof body.roomId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.roomId)) {
      return respond({ error: 'Invalid room' }, 400);
    }
    const { data: room, error: roomError } = await admin
      .from('royal_rooms')
      .select('id,host_id,status,config')
      .eq('id', body.roomId)
      .maybeSingle();
    if (roomError || !room) return respond({ error: 'Room unavailable' }, 404);
    if (room.host_id !== user.id) return respond({ error: 'Only the host can start this match' }, 403);
    if (room.status !== 'LOBBY') return respond({ error: 'Room is not startable' }, 409);

    const { data: members, error: membersError } = await admin
      .from('royal_members')
      .select('user_id,display_name,seat,ready')
      .eq('room_id', body.roomId)
      .order('seat');
    if (membersError || !members) return respond({ error: 'Room roster unavailable' }, 500);

    let config: ReturnType<typeof validateReadyRoomRoster>;
    try {
      config = validateReadyRoomRoster(room.config, members, user.id);
    } catch {
      return respond({ error: 'Room is not ready' }, 409);
    }
    const aiSeats = config.aiSeats;

    const names = Array.from({ length: config.playerCount }, (_, seat) => {
      if (aiSeats.includes(seat)) return `AI ${seat + 1}`;
      return members.find(member => member.seat === seat)?.display_name || '';
    });
    const memberIds = members.map(member => member.user_id);
    let state;
    try {
      state = createMatch({
        memberIds,
        hostId: user.id,
        names,
        playerCount: config.playerCount,
        aiSeats,
        startingCash: config.startingCash,
        jailRentAllowed: config.jailRentAllowed,
        progressiveElimination: config.progressiveElimination,
        auctionMode: body.liveAuction === true ? 'LIVE' : 'SEALED'
      });
    } catch {
      return respond({ error: 'Invalid match configuration' }, 400);
    }

    const views = members.map(member => ({
      userId: member.user_id,
      view: buildPlayerView(state, member.user_id)
    }));
    const { data, error } = await admin.rpc('royal_start_authoritative_match', {
      p_room_id: room.id,
      p_host_id: user.id,
      p_private_state: state,
      p_player_views: views
    });
    if (error) return respond({ error: 'Match initialization failed' }, 409);
    return respond({ roomId: room.id, revision: data });
  }

  if (body.operation === 'manual-dialogue') {
    if (typeof body.roomId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.roomId) ||
      typeof body.eventId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.eventId) ||
      !Number.isInteger(body.dialogueId) || (body.dialogueId as number) < 0 || (body.dialogueId as number) > 11 ||
      ['actorId', 'senderId', 'senderName', 'userId'].some(key => Object.prototype.hasOwnProperty.call(body, key))) {
      return respond({ error: 'Invalid manual dialogue' }, 400);
    }
    const { data: event, error } = await admin.rpc('royal_send_manual_dialogue', {
      p_room_id: body.roomId,
      p_actor_id: user.id,
      p_event_id: body.eventId,
      p_dialogue_id: body.dialogueId
    });
    if (error) {
      if (error.message.includes('Rate limit exceeded')) return respond({ error: 'Dialogue rate limit reached' }, 429);
      if (error.message.includes('membership')) return respond({ error: 'Not a room member' }, 403);
      if (error.message.includes('inactive')) return respond({ error: 'Match is not active' }, 409);
      if (error.message.includes('Conflicting dialogue retry')) return respond({ error: 'Conflicting dialogue retry' }, 409);
      return respond({ error: 'Manual dialogue was rejected' }, 400);
    }
    return respond({ event });
  }

  if (body.operation === 'auction-clock') {
    if (typeof body.roomId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.roomId)) return respond({ error: 'Invalid room' }, 400);
    const { data: member, error: memberError } = await admin.from('royal_members').select('user_id')
      .eq('room_id', body.roomId).eq('user_id', user.id).maybeSingle();
    if (memberError || !member) return respond({ error: 'Not a room member' }, 403);
    const { error: limitError } = await admin.rpc('royal_check_rate_limit', {
      p_user: user.id, p_scope: 'auction-clock', p_limit: 30, p_window: '1 minute'
    });
    if (limitError) return respond({ error: 'Clock request limit reached' }, 429);
    return respond({ serverNow: Date.now() });
  }

  const aiAdvance = body.operation === 'ai-turn';
  const actionType = aiAdvance ? 'RUN_AI_TURN' : body.actionType;
  const actionPayload = aiAdvance ? {} : body.payload;
  if ((!aiAdvance && body.operation !== 'action') || typeof body.actionId !== 'string' ||
    typeof body.roomId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.roomId) ||
    !/^[0-9a-f-]{36}$/i.test(body.actionId) || typeof actionType !== 'string' ||
    (!aiAdvance && !CLIENT_ACTIONS.has(actionType)) || !Number.isSafeInteger(body.expectedRevision) ||
    !actionPayload || typeof actionPayload !== 'object' || Array.isArray(actionPayload)) {
    return respond({ error: 'Invalid action request' }, 400);
  }
  let actionPayloadBytes: number;
  try {
    actionPayloadBytes = new TextEncoder().encode(stableJson(actionPayload)).byteLength;
  } catch {
    return respond({ error: 'Invalid action payload' }, 400);
  }
  if (actionPayloadBytes > MAX_ACTION_PAYLOAD_BYTES) return respond({ error: 'Invalid action payload' }, 400);

  const { data: member, error: memberError } = await admin
    .from('royal_members')
    .select('user_id,seat_player_id')
    .eq('room_id', body.roomId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (memberError || !member) return respond({ error: 'Not a room member' }, 403);
  const { error: rateLimitError } = await admin.rpc('royal_check_rate_limit', {
    p_user: user.id,
    p_scope: 'action-request',
    p_limit: 60,
    p_window: '1 minute'
  });
  if (rateLimitError) return respond({ error: 'Action request limit reached' }, 429);

  const { data: previousAction, error: previousError } = await admin
    .from('royal_match_actions')
    .select('actor_id,expected_revision,action_type,payload,result')
    .eq('room_id', body.roomId)
    .eq('action_id', body.actionId)
    .maybeSingle();
  if (previousError) return respond({ error: 'Action lookup failed' }, 500);
  if (previousAction) {
    let samePayload = false;
    try {
      samePayload = stableJson(previousAction.payload) === stableJson(actionPayload);
    } catch {
      return respond({ error: 'Conflicting duplicate action' }, 409);
    }
    const sameRequest = previousAction.actor_id === user.id &&
      previousAction.expected_revision === body.expectedRevision &&
      previousAction.action_type === actionType &&
      samePayload;
    if (!sameRequest) return respond({ error: 'Conflicting duplicate action' }, 409);
    if (!previousAction.result || Object.keys(previousAction.result).length === 0) {
      return respond({ error: 'Committed result is unavailable; state recovery is required' }, 409);
    }
    return respond(previousAction.result);
  }

  const { data: match, error: matchError } = await admin
    .from('royal_matches')
    .select('revision,private_state')
    .eq('room_id', body.roomId)
    .maybeSingle();
  if (matchError || !match) return respond({ error: 'Match not found' }, 404);
  const state = match.private_state;
  if (!state || state.version !== 1 || state.revision !== match.revision) {
    return respond({ error: 'Authoritative state requires recovery' }, 409);
  }

  const controllerPlayerId = stablePlayerId(member);
  const controlledPlayer = state.players.find((player: { id: string }) => player.id === controllerPlayerId);
  if (!controlledPlayer || (!aiAdvance && controlledPlayer.isAI && actionType !== 'AUCTION_CLOSE')) return respond({ error: 'Seat is AI controlled or unavailable' }, 409);
  const actorId = aiAdvance ? getServerAiActor(state) : controllerPlayerId;
  if (!actorId) return respond({ error: 'No server-authorized AI action is pending' }, 409);
  let transition;
  try {
    transition = applyAction(state, {
      actionId: body.actionId,
      actorId,
      actionType,
      payload: { ...(actionPayload as Record<string, unknown>), expectedRevision: body.expectedRevision },
      trustedSystemAction: aiAdvance,
      autoRunAI: !aiAdvance
    });
  } catch {
    return respond({ error: 'Action rejected; refresh the match state and retry if appropriate' }, 400);
  }
  if (transition.repeated) {
    return respond({ error: 'Committed action result is unavailable; state recovery is required' }, 409);
  }

  const { data: memberRows, error: memberRowsError } = await admin
    .from('royal_members')
    .select('user_id,seat_player_id')
    .eq('room_id', body.roomId);
  if (memberRowsError || !memberRows) return respond({ error: 'Player views unavailable' }, 500);
  let views;
  try { views = buildControllerViews(transition.state,memberRows,buildPlayerView); }
  catch { return respond({ error:'Player views unavailable' },409); }
  const result = {
    revision: transition.appliedRevision,
    actionId: body.actionId,
    actionType
  };
  const { data: committed, error: commitError } = await admin.rpc('royal_commit_controlled_transition', {
    p_room_id: body.roomId,
    p_actor_id: user.id,
    p_player_id: controllerPlayerId,
    p_action_id: body.actionId,
    p_expected_revision: body.expectedRevision,
    p_action_type: actionType,
    p_payload: actionPayload,
    p_private_state: transition.state,
    p_player_views: views,
    p_history_entries: transition.historyEntries,
    p_result: result
  });
  if (commitError) return respond({ error: 'Action was not committed; refresh and retry safely' }, 409);
  return respond(committed);
});

// Local source updates require an explicit Edge Function deployment.
// SUPABASE_SERVICE_ROLE_KEY must remain in the server environment.
import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  applyAction,
  buildPlayerView,
  createMatch,
  getServerAiActor
} from '../../../multiplayer/engine.mjs';

const MAX_REQUEST_BYTES = 32 * 1024;
const MAX_ACTION_PAYLOAD_BYTES = 2 * 1024;
const CLIENT_ACTIONS = new Set([
  'ROLL_DICE', 'BUY_PROPERTY', 'PASS_PROPERTY', 'BUILD_STRUCTURE', 'SELL_STRUCTURE',
  'TOGGLE_MORTGAGE', 'PAY_BAIL', 'USE_RESCUE_LOAN', 'COMPLETE_DEBT_PAYMENT',
  'PAY_RBI_LICENSE', 'DECLARE_RBI_INSOLVENCY', 'FINALIZE_RBI_AUDIT',
  'USE_RENT_SHIELD', 'USE_IT_RAID', 'USE_VANDE_BHARAT', 'USE_MAGNET_TRAP',
  'START_AUCTION', 'AUCTION_SEALED_BID', 'PROPOSE_TRADE', 'ACCEPT_TRADE',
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

function getForwardedClientIp(request: Request): string | null {
  const forwarded = request.headers.get('x-forwarded-for');
  const clientIp = forwarded?.split(',')[0]?.trim();
  if (!clientIp || clientIp.length > 64 || !/^[0-9a-fA-F:.]+$/.test(clientIp)) return null;
  return clientIp;
}

async function getIpRateLimitId(clientIp: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(clientIp)));
  const hex = Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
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
  const rateLimitSecret = Deno.env.get('ROYAL_RATE_LIMIT_SECRET');
  if (!url || !anonKey || !serviceRoleKey || !rateLimitSecret || rateLimitSecret.length < 32) {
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
  const clientIp = getForwardedClientIp(request);
  if (!clientIp) return respond({ error: 'Client rate limit identity unavailable' }, 503);
  const ipRateLimitId = await getIpRateLimitId(clientIp, rateLimitSecret);
  const applyIpLimit = async (scope: string, limit: number) => {
    const { error } = await admin.rpc('royal_check_rate_limit', {
      p_user: ipRateLimitId,
      p_scope: `ip-${scope}`,
      p_limit: limit,
      p_window: '1 minute'
    });
    if (!error) return null;
    return error.message === 'Rate limit exceeded'
      ? respond({ error: 'Request limit reached' }, 429)
      : respond({ error: 'Rate-limit check unavailable' }, 503);
  };

  if (body.operation === 'room-create') {
    if (typeof body.displayName !== 'string') return respond({ error: 'Invalid player name' }, 400);
    const limited = await applyIpLimit('room-create', 5);
    if (limited) return limited;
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
    const limited = await applyIpLimit('room-join', 10);
    if (limited) return limited;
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
    const limited = await applyIpLimit('match-start', 5);
    if (limited) return limited;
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

    const config = room.config as {
      playerCount?: number;
      startingCash?: number;
      jailRentAllowed?: boolean;
      progressiveElimination?: boolean;
      aiSeats?: number[];
    };
    const aiSeats = config.aiSeats || [];
    if (!Number.isInteger(config.playerCount) || !Array.isArray(aiSeats) ||
      members.length !== config.playerCount! - aiSeats.length ||
      members.some(member => !member.ready || !Number.isInteger(member.seat))) {
      return respond({ error: 'Room is not ready' }, 409);
    }

    const names = Array.from({ length: config.playerCount! }, (_, seat) => {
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
        progressiveElimination: config.progressiveElimination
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
  const ipActionLimit = await applyIpLimit('action', 60);
  if (ipActionLimit) return ipActionLimit;
  let actionPayloadBytes: number;
  try {
    actionPayloadBytes = new TextEncoder().encode(stableJson(actionPayload)).byteLength;
  } catch {
    return respond({ error: 'Invalid action payload' }, 400);
  }
  if (actionPayloadBytes > MAX_ACTION_PAYLOAD_BYTES) return respond({ error: 'Invalid action payload' }, 400);

  const { data: member, error: memberError } = await admin
    .from('royal_members')
    .select('user_id')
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

  const actorId = aiAdvance ? getServerAiActor(state) : user.id;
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
    .select('user_id')
    .eq('room_id', body.roomId);
  if (memberRowsError || !memberRows) return respond({ error: 'Player views unavailable' }, 500);
  const views = memberRows.map(row => ({
    userId: row.user_id,
    view: buildPlayerView(transition.state, row.user_id)
  }));
  const result = {
    revision: transition.appliedRevision,
    actionId: body.actionId,
    actionType
  };
  const { data: committed, error: commitError } = await admin.rpc('royal_commit_authoritative_transition', {
    p_room_id: body.roomId,
    p_actor_id: user.id,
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

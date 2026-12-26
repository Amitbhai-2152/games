// Stable game identity is independent from the authenticated controller.
// The recovery code is a 256-bit bearer secret; never place it in a URL or log.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SECRET = /^[0-9a-f]{64}$/;
export const validRecoveryUuid = value => typeof value === 'string' && UUID.test(value);
export const validRecoverySecret = value => typeof value === 'string' && SECRET.test(value);
export function parseRecoveryCode(value) {
  const parts = String(value ?? '').trim().toLowerCase().split('.');
  if (parts.length !== 2 || !validRecoveryUuid(parts[0]) || !validRecoverySecret(parts[1])) throw new Error('Invalid recovery code');
  return { roomId: parts[0], secret: parts[1] };
}
export function createRecoveryCode(roomId) {
  if (!validRecoveryUuid(roomId)) throw new Error('Invalid match');
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return roomId + '.' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
export async function hashRecoverySecret(secret) {
  if (!validRecoverySecret(secret)) throw new Error('Invalid recovery key');
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2,'0')).join('');
}
export const stablePlayerId = member => member.seat_player_id || member.user_id;
export function buildControllerViews(state, members, buildPlayerView) {
  const seen = new Set(), controllers = new Set();
  return members.map(member => {
    const playerId = stablePlayerId(member);
    if (seen.has(playerId) || controllers.has(member.user_id) ||
        !state.players.some(player => player.id === playerId)) throw new Error('Invalid controller roster');
    seen.add(playerId); controllers.add(member.user_id);
    return { userId:member.user_id, view:{ ...buildPlayerView(state,playerId),
      viewerUserId:member.user_id, viewerPlayerId:playerId } };
  });
}
// Control transitions cannot perform any financial actions, even on AI takeover.
// AI automation runs as a separate server-authoritative revision afterward.
export function changeSeatControl(state, playerId, useAI) {
  if (state?.status !== 'IN_MATCH' || !validRecoveryUuid(playerId) || typeof useAI !== 'boolean') throw new Error('Invalid seat control');
  const target = state.players.find(player => player.id === playerId);
  if (!target) throw new Error('Unknown seat');
  if (useAI && (target.bankrupt || target.isAI ||
      !['PRE_ROLL','POST_ROLL','ACTION_DECISION'].includes(state.phase) ||
      state.players[state.currentPlayerIndex]?.id !== playerId)) throw new Error('Takeover is not safe in this phase');
  const next = structuredClone(state);
  next.players.find(player => player.id === playerId).isAI = useAI;
  next.revision += 1;
  return next;
}

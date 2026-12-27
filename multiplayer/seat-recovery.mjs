// Stable game identity is independent from the authenticated controller.
// A compact code contains the room UUID and a 128-bit random bearer secret.
// Legacy 256-bit secrets remain valid. Never place either format in URLs or logs.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SECRET = /^(?:[0-9a-f]{32}|[0-9a-f]{64})$/;
const hex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
const encodeCompact = bytes => 'R1-' + btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export const validRecoveryUuid = value => typeof value === 'string' && UUID.test(value);
export const validRecoverySecret = value => typeof value === 'string' && SECRET.test(value);
export function parseRecoveryCode(value) {
  const code = String(value ?? '').trim();
  if (/^R1-[A-Za-z0-9_-]{43}$/.test(code)) {
    const bytes = Uint8Array.from(atob(code.slice(3).replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
    if (bytes.length !== 32 || encodeCompact(bytes) !== code) throw new Error('Invalid recovery code');
    const room = hex(bytes.slice(0,16));
    const roomId = [room.slice(0,8),room.slice(8,12),room.slice(12,16),room.slice(16,20),room.slice(20)].join('-');
    return {roomId, secret:hex(bytes.slice(16))};
  }
  const parts = code.toLowerCase().split('.');
  if (parts.length !== 2 || !validRecoveryUuid(parts[0]) || !/^[0-9a-f]{64}$/.test(parts[1])) throw new Error('Invalid recovery code');
  return { roomId: parts[0], secret: parts[1] };
}
export function createRecoveryCode(roomId) {
  if (!validRecoveryUuid(roomId)) throw new Error('Invalid match');
  const bytes = new Uint8Array(32);
  bytes.set(Uint8Array.from(roomId.replace(/-/g,'').match(/../g), pair => parseInt(pair,16)));
  bytes.set(crypto.getRandomValues(new Uint8Array(16)),16);
  return encodeCompact(bytes);
}
export function isReplacementRecoveryCode(value, old) {
  try {
    const candidate = parseRecoveryCode(value);
    return candidate.roomId === old.roomId && candidate.secret !== old.secret;
  } catch { return false; }
}
// Store only an unconfirmed registration in this tab, bound to both room and
// controller. A reload after the server committed but before the response must
// retry the same credential instead of silently rotating it a second time.
export function createRecoveryRegistrationStore(roomId, userId, storage) {
  if (!validRecoveryUuid(roomId) || !validRecoveryUuid(userId)) throw new Error('Invalid recovery registration scope');
  const key = 'royal-pending-registration:' + roomId + ':' + userId;
  const valid = code => { try { return parseRecoveryCode(code).roomId === roomId; } catch { return false; } };
  const getStorage = () => storage ?? globalThis.sessionStorage;
  return {
    read() {
      try { const code = getStorage()?.getItem(key); return valid(code) ? code : null; } catch { return null; }
    },
    write(code) {
      if (!valid(code)) return false;
      try { getStorage()?.setItem(key, code); return getStorage()?.getItem(key) === code; } catch { return false; }
    },
    clear(code) {
      try { const tab = getStorage(); if (tab?.getItem(key) === code) tab.removeItem(key); } catch {}
    }
  };
}
export function recoveryRegistrationMessage(error) {
  switch (error?.context?.status) {
    case 400: case 404: case 503:
      return 'रिकवरी सेवा अभी उपलब्ध नहीं है या अनुरोध अस्वीकार हुआ। सर्वर अपडेट जाँचें। यह कोड अभी मान्य नहीं है।';
    case 401: case 403:
      return 'रिकवरी कोड की पुष्टि नहीं हुई। अपना कनेक्शन और मूल खिलाड़ी सेशन जाँचकर फिर प्रयास करें।';
    case 429:
      return 'बहुत अधिक प्रयास हुए हैं। एक मिनट बाद इसी कोड का पंजीकरण फिर करें।';
    default:
      return 'कोड की पुष्टि बाकी है। कनेक्शन जाँचकर इसी कोड का पंजीकरण फिर करें।';
  }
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

// Keep the complete credential in the visible readonly field. Clipboard access
// varies across embedded browsers, permissions, and secure-context settings.
// Never call a network service or report success unless a copy API succeeds.
export function selectRecoveryCode(field) {
  if (!field || typeof field.value !== 'string' || !field.value) return false;
  try { field.focus({preventScroll:true}); } catch { try { field.focus(); } catch {} }
  try { field.select(); field.setSelectionRange(0,field.value.length); return true; } catch { return false; }
}
export async function copyRecoveryCode(field, options = {}) {
  if (!field || typeof field.value !== 'string' || !field.value) return 'empty';
  const value = field.value;
  try { parseRecoveryCode(value); } catch { return 'empty'; }
  const nav = options.navigator ?? globalThis.navigator;
  const doc = options.document ?? globalThis.document;
  try {
    if (typeof nav?.clipboard?.writeText === 'function') {
      await nav.clipboard.writeText(value);
      return 'copied';
    }
  } catch {}
  if (field.value!==value || !selectRecoveryCode(field)) return 'manual';
  try { if (doc?.execCommand?.('copy') === true) return 'copied'; } catch {}
  return 'selected';
}

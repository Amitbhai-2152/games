const CONFIG_KEYS = ['aiSeats', 'jailRentAllowed', 'playerCount', 'progressiveElimination', 'startingCash'];
const STARTING_CASH = new Set([15000, 25000, 40000]);

export function validateRoomConfiguration(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid room configuration');
  const keys = Object.keys(value).sort();
  if (keys.length !== CONFIG_KEYS.length || keys.some((key, index) => key !== CONFIG_KEYS[index])) {
    throw new Error('Invalid room configuration fields');
  }
  if (!Number.isInteger(value.playerCount) || value.playerCount < 2 || value.playerCount > 8 ||
    !STARTING_CASH.has(value.startingCash) || typeof value.jailRentAllowed !== 'boolean' ||
    typeof value.progressiveElimination !== 'boolean' || !Array.isArray(value.aiSeats)) {
    throw new Error('Invalid room configuration values');
  }
  if (value.aiSeats.length >= value.playerCount ||
    value.aiSeats.some(seat => !Number.isInteger(seat) || seat < 0 || seat >= value.playerCount) ||
    new Set(value.aiSeats).size !== value.aiSeats.length) {
    throw new Error('Invalid AI seat allocation');
  }
  return value;
}

export function validateReadyRoomRoster(configuration, members, hostId) {
  const config = validateRoomConfiguration(configuration);
  if (!Array.isArray(members) || members.length !== config.playerCount - config.aiSeats.length) {
    throw new Error('Room is not ready');
  }
  const occupied = new Set();
  for (const member of members) {
    if (!member || member.ready !== true || typeof member.user_id !== 'string' ||
      !Number.isInteger(member.seat) || member.seat < 0 || member.seat >= config.playerCount ||
      config.aiSeats.includes(member.seat) || occupied.has(member.seat)) {
      throw new Error('Room human seats are invalid or not ready');
    }
    occupied.add(member.seat);
  }
  if (!members.some(member => member.user_id === hostId)) throw new Error('Room host is not a member');
  return config;
}

// Accept a copied room code or an entire lobby invitation; never follow a pasted URL.
export function parseInvitationCode(input) {
  if (typeof input !== 'string') return null;
  const raw = input.trim();
  if (/^[a-f0-9]{32}$/i.test(raw)) return raw.toUpperCase();
  try {
    const url = new URL(raw);
    if (!['https:', 'http:'].includes(url.protocol) || !/\/multiplayer\/(?:index\.html)?$/.test(url.pathname)) return null;
    const values = url.searchParams.getAll('room');
    return values.length === 1 && /^[a-f0-9]{32}$/i.test(values[0]) ? values[0].toUpperCase() : null;
  } catch { return null; }
}

// Confirm the actual server room and authenticated membership before showing host/guest controls.
export function verifyLobbyEntry(room, roomId, expectedCode = null) {
  if (!room || room.id !== roomId || !/^[a-f0-9]{32}$/i.test(room.code || '') ||
      (expectedCode && room.code.toUpperCase() !== expectedCode)) {
    throw new Error('The invitation does not match the room returned by the server. Ask the host for a fresh link.');
  }
  if (!room.currentUserId || !Array.isArray(room.members) ||
      !room.members.some(member => member.user_id === room.currentUserId) ||
      !room.members.some(member => member.user_id === room.host_id)) {
    throw new Error('Your player could not be verified in this room. Reopen the invitation in your original browser.');
  }
  return room;
}

export async function enterLobbyRoom({ join, invitationMode, input, name, createRoom, joinRoom, readRoom }) {
  const code = parseInvitationCode(input);
  if (!join && (invitationMode || String(input || '').trim())) {
    throw new Error('An invitation is present. Choose Join room, or clear the invitation to create a new room.');
  }
  if (join && !code) throw new Error('Paste a valid invitation code or the complete invitation link.');
  const id = join ? await joinRoom(code, name) : await createRoom(name);
  const room = verifyLobbyEntry(await readRoom(id), id, join ? code : null);
  if (!join && room.currentUserId !== room.host_id) throw new Error('The created room did not identify you as its host.');
  return room;
}

// One in-flight request and one timer per lobby. The server ticket is reused
// after a timeout or reload; cancellation is also an idempotent server action.
export function createPublicMatchSearch({
  request, onState = () => {}, onMatched = async () => {},
  schedule = setTimeout, cancelSchedule = clearTimeout, now = Date.now,
  pollMs = 6000, maxPolls = 15
}) {
  let ticket = null, timer = null, inFlight = false, running = false;
  let cancelRequested = false, attempts = 0, startedAt = 0;
  const clearTimer = () => { if (timer !== null) cancelSchedule(timer); timer = null; };
  const publish = (status, extra = {}) => onState({status,ticket,running,inFlight,elapsed:Math.max(0,now()-startedAt),...extra});
  async function step() {
    if (!ticket || !running || inFlight) return;
    clearTimer();
    const mode = cancelRequested || attempts >= maxPolls ? 'cancel' : 'search';
    if (mode === 'search') attempts++;
    inFlight = true; publish(mode === 'cancel' ? 'cancelling' : 'searching');
    try {
      const result = await request(ticket, mode);
      if (!result || !['waiting','matched','cancelled','expired','busy','capacity','disabled'].includes(result.status)) throw Error('Invalid matchmaking response');
      if (result.status === 'matched') {
        if (typeof result.roomId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.roomId)) throw Error('Invalid room');
        // Even if Cancel was clicked during the request, a committed match
        // must be opened so the existing Leave Room action can release it.
        await onMatched(result.roomId);
        running = false; ticket = null; inFlight = false; publish('matched'); return;
      }
      if (result.status !== 'waiting') {
        running = false; ticket = null; inFlight = false; publish(result.status); return;
      }
      if (mode === 'cancel') throw Error('Cancellation was not confirmed');
      inFlight = false; publish('waiting');
      if (cancelRequested || attempts >= maxPolls) void step();
      else timer = schedule(() => { timer = null; void step(); }, pollMs);
    } catch (error) {
      inFlight = false; running = false; clearTimer();
      // Preserve the ticket, including a lost successful match or cancel.
      publish('error',{message:error?.message || 'Connection interrupted'});
    }
  }
  function begin(id, mode = 'search') {
    if (inFlight || running || typeof id !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return false;
    ticket = id; cancelRequested = mode === 'cancel'; attempts=0; startedAt=now();running=true;
    void step(); return true;
  }
  function cancel() {
    if (!ticket) return false;
    cancelRequested = true; clearTimer();
    if (!running) { running=true; startedAt=now(); }
    if (!inFlight) void step();
    return true;
  }
  return {begin,cancel,get active(){return running;},get pendingTicket(){return ticket;}};
}

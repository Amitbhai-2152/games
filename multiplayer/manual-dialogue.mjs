export function createManualDialogueReceiver({ roomId, render, isSuppressed = () => false, maxRemembered = 128 }) {
  const seen = new Set();
  return event => {
    if (!event || event.room_id !== roomId ||
        typeof event.event_id !== 'string' || !event.event_id ||
        !Number.isInteger(event.dialogue_id) || event.dialogue_id < 0 || event.dialogue_id > 11 ||
        typeof event.sender_id !== 'string' || typeof event.sender_name !== 'string' || !event.sender_name.trim()) return false;
    if (seen.has(event.event_id)) return false;
    seen.add(event.event_id);
    while (seen.size > maxRemembered) seen.delete(seen.values().next().value);
    if (isSuppressed(event)) return true;
    render(event.dialogue_id, event.sender_name, event.sender_id);
    return true;
  };
}

export function isFreshManualDialogueEvent(event, subscribedAt, now = Date.now()) {
  if (!Number.isFinite(subscribedAt) || !Number.isFinite(now) || !event || typeof event.created_at !== 'string') return false;
  const createdAt = Date.parse(event.created_at);
  return Number.isFinite(createdAt) && createdAt >= subscribedAt - 5000 && createdAt <= now + 5000;
}


// Locally auditioned meme events must not replay when the authoritative echo arrives.
export function createMemeEchoGate(maxRemembered = 128) {
  const ids = new Set();
  return {
    mark(id) {
      ids.add(id);
      while (ids.size > maxRemembered) ids.delete(ids.values().next().value);
    },
    consume(event, userId) {
      return event?.dialogue_id >= 6 && event.dialogue_id <= 11 &&
        event.sender_id === userId && ids.delete(event.event_id);
    }
  };
}

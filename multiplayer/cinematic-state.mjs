export function createCinematicLifecycle({ key, storage }) {
  let stage = 'idle';
  function stored() {
    try { return storage?.getItem(key) === 'seen'; } catch { return false; }
  }
  function markSeen() {
    try { storage?.setItem(key, 'seen'); } catch { /* in-memory lifecycle still deduplicates */ }
  }
  function start({ phase, multiplayer = false, authoritative = false } = {}) {
    if (phase !== 'GAME_OVER' || (multiplayer && !authoritative) || stored()) return false;
    markSeen();
    stage = 'intro';
    return true;
  }
  function showVideo() {
    if (stage !== 'intro') return false;
    stage = 'video';
    return true;
  }
  function closeVideo() {
    if (stage !== 'video') return false;
    stage = 'closing';
    return true;
  }
  function replay() {
    if (stage === 'idle') return false;
    stage = 'intro';
    return true;
  }
  function finish() {
    stage = 'done';
  }
  return { start, showVideo, closeVideo, replay, finish, get stage() { return stage; } };
}

// Cosmetic reactions only. No game state, network actions or private data.
export const MEME_FILES = Object.freeze([
  'aayein.mp3', 'are-baap-re.mp3', 'abhi-maza-aayega-na-bhidu.mp3',
  'fahh.mp3', 'dhin-tana-dhin.mp3', 'ye-kya-bak-rahe-ho.mp3'
]);

export function chooseMeme(events) {
  if (!Array.isArray(events) || events.some(e => e.type === 'victory')) return null;
  const has = predicate => events.some(predicate);
  if (has(e => e.type === 'jail' || e.type === 'bankruptcy')) return MEME_FILES[3];
  if (has(e => e.type === 'roll' && e.d1 === 6 && e.d2 === 6)) return MEME_FILES[4];
  if (has(e => e.type === 'auction-result' && e.winnerIndex === null)) return MEME_FILES[5];
  if (has(e => e.type === 'ledger' && e.category === 'rent' && e.delta <= -1200)) return MEME_FILES[1];
  if (has(e => e.type === 'roll' && e.d1 === 1 && e.d2 === 1)) return MEME_FILES[0];
  if (has(e => e.type === 'auction-start')) return MEME_FILES[2];
  return null;
}

export function createMemePlayer({
  allowed, makeAudio, now = Date.now, schedule = setTimeout, cancel = clearTimeout
}) {
  let pending = null, active = null, expiry = null, last = -Infinity;
  function stopActive() {
    if (expiry !== null) cancel(expiry);
    expiry = null;
    const audio = active;
    active = null;
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  }
  function stop() {
    if (pending !== null) cancel(pending);
    pending = null;
    stopActive();
  }
  function request(events) {
    const file = chooseMeme(events);
    if (!file || !allowed() || pending !== null || active || now() - last < 8000) return false;
    last = now();
    pending = schedule(() => {
      pending = null;
      if (!allowed()) return;
      try {
        const audio = makeAudio(file);
        active = audio;
        audio.volume = 0.65;
        audio.onended = audio.onerror = () => { if (active === audio) stopActive(); };
        expiry = schedule(() => { if (active === audio) stopActive(); }, 8000);
        Promise.resolve(audio.play()).catch(() => { if (active === audio) stopActive(); });
      } catch {
        stopActive();
      }
    }, 1200);
    return true;
  }
  return { request, stop, stopActive };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let enabled = true;
  try { enabled = localStorage.getItem('royal-meme-audio') !== 'off'; } catch {}
  const player = createMemePlayer({
    allowed: () => enabled && !document.hidden && window.royalCanPlayMemeAudio?.() === true,
    makeAudio: file => new Audio(new URL('../assets/memes/' + file, import.meta.url).href)
  });
  const button = document.getElementById('memeAudioToggle');
  function paint() {
    if (!button) return;
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? 'मीम: चालू' : 'मीम: बंद';
  }
  button?.addEventListener('click', () => {
    enabled = !enabled;
    if (!enabled) player.stop();
    try { localStorage.setItem('royal-meme-audio', enabled ? 'on' : 'off'); } catch {}
    paint();
  });
  paint();
  window.royalMemeAudio = player;
  window.addEventListener('pagehide', player.stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.stop(); });
}

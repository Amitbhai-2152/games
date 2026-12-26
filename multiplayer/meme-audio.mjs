// All clips are user-supplied. Playback is driven exclusively by a manual button
// (solo) or an authenticated manual dialogue event (multiplayer).
export const MEME_FILES = Object.freeze([
  'aayein.mp3', 'are-baap-re.mp3', 'abhi-maza-aayega-na-bhidu.mp3',
  'fahh.mp3', 'dhin-tana-dhin.mp3', 'ye-kya-bak-rahe-ho.mp3'
]);

export function createMemePlayer({
  allowed, makeAudio, schedule = setTimeout, cancel = clearTimeout
}) {
  let active = null, expiry = null;
  function stop() {
    if (expiry !== null) cancel(expiry);
    expiry = null;
    const audio = active;
    active = null;
    if (audio) {
      audio.onended = audio.onerror = null;
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
  }
  function play(index) {
    if (!Number.isInteger(index) || index < 0 || index >= MEME_FILES.length || !allowed()) return false;
    stop();
    try {
      const audio = makeAudio(MEME_FILES[index]);
      active = audio;
      audio.volume = 0.65;
      audio.onended = audio.onerror = () => { if (active === audio) stop(); };
      expiry = schedule(() => { if (active === audio) stop(); }, 8000);
      // In solo play this happens directly inside a user gesture; a remote
      // event can still be denied by the receiving browser's autoplay policy.
      Promise.resolve(audio.play()).catch(() => { if (active === audio) stop(); });
      return true;
    } catch {
      stop();
      return false;
    }
  }
  return { play, stop };
}

export function createManualMemeSender({ isMultiplayer, isActive, send, play, now = Date.now }) {
  let pending = false, last = -Infinity;
  return async index => {
    if (!Number.isInteger(index) || index < 0 || index >= MEME_FILES.length || !isActive()) return 'inactive';
    if (pending || now() - last < 5000) return 'cooldown';
    last = now();
    if (!isMultiplayer()) return play(index) ? 'played' : 'muted';
    pending = true;
    try {
      // Server returns the committed signal; the existing receiver deduplicates
      // the sender's response and Realtime echo, including when delivery races.
      return await send(index + 6) ? 'sent' : 'failed';
    } catch {
      return 'failed';
    } finally {
      pending = false;
    }
  };
}

export function bindMemePanel({ panel, close, launchers, isCinematic = () => false }) {
  function closePanel() {
    if (!panel?.open) return;
    if (typeof panel.close === 'function') panel.close();
    else panel.removeAttribute('open');
  }
  for (const launcher of launchers) {
    launcher.addEventListener('click', () => {
      if (!panel || panel.open || isCinematic()) return;
      if (typeof panel.showModal === 'function') panel.showModal();
      else panel.setAttribute('open', '');
    });
  }
  close?.addEventListener('click', closePanel);
  panel?.addEventListener('click', event => {
    if (event.target === panel) {
      const bounds = panel.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) closePanel();
    }
  });
  return closePanel;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let enabled = true;
  try { enabled = localStorage.getItem('royal-meme-audio') !== 'off'; } catch {}
  const player = createMemePlayer({
    allowed: () => enabled && !document.hidden && window.royalCanPlayMemeAudio?.() === true,
    makeAudio: file => new Audio(new URL('../assets/memes/' + file, import.meta.url).href)
  });
  const closePanel = bindMemePanel({
    panel: document.getElementById('memeAudioPanel'),
    close: document.getElementById('memeAudioClose'),
    launchers: document.querySelectorAll('[data-open-meme-panel]'),
    isCinematic: () => window.__royalCinematicActive === true
  });
  const button = document.getElementById('memeAudioToggle');
  const status = document.getElementById('memeAudioStatus');
  function paint() {
    if (!button) return;
    button.setAttribute('aria-pressed', String(enabled));
    button.textContent = enabled ? 'मीम ध्वनि: चालू' : 'मीम ध्वनि: बंद';
  }
  button?.addEventListener('click', () => {
    enabled = !enabled;
    if (!enabled) player.stop();
    try { localStorage.setItem('royal-meme-audio', enabled ? 'on' : 'off'); } catch {}
    paint();
  });
  const sendMeme = createManualMemeSender({
    isActive: () => window.royalCanSendMemeAudio?.() === true,
    isMultiplayer: () => window.__royalMultiplayerActive === true,
    send: id => window.royalSendManualDialogue?.(id),
    play: player.play
  });
  const statusText = {
    inactive: 'खेल शुरू होने के बाद मीम भेजें।', cooldown: 'अगले मीम के लिए थोड़ा रुकें।',
    played: 'मीम बज रहा है।', muted: 'मीम ध्वनि बंद है।',
    sent: 'मीम सभी खिलाड़ियों को भेजा गया।', failed: 'मीम नहीं भेजा जा सका। फिर कोशिश करें।'
  };
  for (const control of document.querySelectorAll('[data-royal-meme]')) {
    control.addEventListener('click', async () => {
      const result = await sendMeme(Number(control.dataset.royalMeme));
      if (status) status.textContent = statusText[result];
    });
  }
  paint();
  window.royalMemeAudio = { ...player, closePanel };
  window.addEventListener('pagehide', player.stop);
  document.addEventListener('visibilitychange', () => { if (document.hidden) player.stop(); });
}

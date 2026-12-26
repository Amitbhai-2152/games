// All clips are user-supplied. Playback is driven exclusively by a manual button
// (solo) or an authenticated manual dialogue event (multiplayer).
export const MEME_FILES = Object.freeze([
  'aayein.mp3', 'are-baap-re.mp3', 'abhi-maza-aayega-na-bhidu.mp3',
  'fahh.mp3', 'dhin-tana-dhin.mp3', 'ye-kya-bak-rahe-ho.mp3'
]);

export function createMemePlayer({
  allowed, makeAudio, onError = () => {}, onStart = () => {}, schedule = setTimeout, cancel = clearTimeout
}) {
  let active = null, expiry = null, generation = 0;
  function stop() {
    generation++;
    if (expiry !== null) cancel(expiry);
    expiry = null;
    const audio = active;
    active = null;
    if (audio) {
      audio.onended = audio.onerror = null;
      audio.pause();
      // Retain the preloaded resource so a second manual play need not download it again.
      try { audio.currentTime = 0; } catch {}
    }
  }
  function play(index) {
    if (!Number.isInteger(index) || index < 0 || index >= MEME_FILES.length || !allowed()) return false;
    stop();
    const token = generation;
    try {
      const audio = makeAudio(MEME_FILES[index]);
      active = audio;
      audio.volume = 0.65;
      try { audio.currentTime = 0; } catch {}
      const isCurrent = () => active === audio && generation === token;
      audio.onended = () => { if (isCurrent()) stop(); };
      const fail = () => { if (isCurrent()) { stop(); onError(); } };
      audio.onerror = fail;
      expiry = schedule(() => { if (isCurrent()) stop(); }, 8000);
      onStart();
      Promise.resolve(audio.play()).catch(fail);
      return true;
    } catch {
      stop();
      onError();
      return false;
    }
  }
  return { play, stop };
}

export function createManualMemeSender({ isMultiplayer, isActive, send, play, now = Date.now }) {
  let pending = false, last = -Infinity;
  const request = async index => {
    if (!Number.isInteger(index) || index < 0 || index >= MEME_FILES.length || !isActive()) return 'inactive';
    if (pending || now() - last < 5000) return 'cooldown';
    last = now();
    // Start the local clip synchronously, within the actual tap gesture.
    // The server still authorizes and distributes the event to other players.
    const previewed = play(index);
    if (!isMultiplayer()) return previewed ? 'played' : 'muted';
    pending = true;
    try {
      return await send(index + 6, previewed) ? 'sent' : 'failed';
    } catch {
      return 'failed';
    } finally {
      pending = false;
    }
  };
  request.state = () => ({ pending, remainingMs: Math.max(0, 5000 - (now() - last)) });
  return request;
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
  const playbackStatus = document.getElementById('memeAudioPlaybackStatus');
  const pool = new Map();
  function getAudio(file) {
    if (!pool.has(file)) {
      const audio = new Audio();
      audio.preload = 'auto';
      audio.src = new URL('../assets/memes/' + file, import.meta.url).href;
      pool.set(file, audio);
    }
    return pool.get(file);
  }
  // Six small assets are preloaded without playing anything.
  for (const file of MEME_FILES) { try { getAudio(file); } catch {} }
  const player = createMemePlayer({
    allowed: () => enabled && window.royalCanPlayMemeAudio?.() === true,
    makeAudio: getAudio,
    onStart: () => { if (playbackStatus) playbackStatus.textContent = ''; },
    onError: () => { if (playbackStatus) playbackStatus.textContent = 'ध्वनि नहीं बज सकी। आवाज़ चालू रखें और फिर से दबाएँ।'; }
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
    send: (id, previewed) => window.royalSendManualDialogue?.(id, previewed),
    play: player.play
  });
  const statusText = {
    inactive: 'खेल शुरू होने के बाद मीम भेजें।', cooldown: 'अगले मीम के लिए थोड़ा रुकें।',
    played: 'मीम बज रहा है।', muted: 'मीम ध्वनि बंद है।',
    sent: 'मीम कमरे में भेजा गया।', failed: 'कमरे में मीम नहीं भेजा जा सका। फिर कोशिश करें।'
  };
  const controls = [...document.querySelectorAll('[data-royal-meme]')];
  const cooldown = document.getElementById('memeAudioCooldown');
  let cooldownTimer = null;
  function paintCooldown() {
    if (cooldownTimer !== null) clearTimeout(cooldownTimer);
    const { pending, remainingMs } = sendMeme.state();
    for (const control of controls) control.disabled = pending || remainingMs > 0;
    if (cooldown) cooldown.textContent = pending ? 'भेज रहे हैं…' : remainingMs > 0 ? `अगला मीम: ${Math.ceil(remainingMs / 1000)}s` : 'मीम भेजें';
    if (remainingMs > 0) cooldownTimer = setTimeout(paintCooldown, Math.min(250, remainingMs));
    else cooldownTimer = null;
  }
  for (const control of controls) {
    control.addEventListener('click', async () => {
      if (status) status.textContent = '';
      const request = sendMeme(Number(control.dataset.royalMeme));
      paintCooldown();
      const result = await request;
      if (status) status.textContent = statusText[result];
      paintCooldown();
    });
  }
  paintCooldown();
  paint();
  window.royalMemeAudio = { ...player, closePanel };
  window.addEventListener('pagehide', player.stop);
}

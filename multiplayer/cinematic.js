import { createCinematicLifecycle, createMobileCinematicDisplay, createCinematicPlayback, downloadCinematicAsset } from './cinematic-state.mjs';

const lifecycles = new Map();
const prefersReducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
const mobileDisplays = new WeakMap();
const playbacks = new WeakMap();

function displayFor(root) {
  if (mobileDisplays.has(root)) return mobileDisplays.get(root);
  const display = createMobileCinematicDisplay({
    root,
    documentRef: document,
    windowRef: window,
    screenRef: window.screen,
    isMobile: () => window.matchMedia?.('(pointer: coarse) and (max-width: 900px)')?.matches === true,
    isLandscape: () => window.matchMedia?.('(orientation: landscape)')?.matches === true,
    onChange: state => {
      const guide = root.querySelector('[data-role="mobile-guide"]');
      const button = root.querySelector('[data-action="fullscreen"]');
      const hint = root.querySelector('[data-role="rotate-hint"]');
      if (guide) guide.hidden = !state.active || !state.mobile || (!state.showFullscreenControl && !state.showRotateHint);
      if (button) button.hidden = !state.showFullscreenControl;
      if (hint) hint.hidden = !state.showRotateHint;
      root.dataset.mobileLandscape = String(state.landscape);
    }
  });
  mobileDisplays.set(root, display);
  window.addEventListener('pagehide', () => { void display.restore(); }, { once: true });
  return display;
}

function lifecycleFor(key) {
  let storage;
  try { storage = window.localStorage; } catch { storage = null; }
  if (!lifecycles.has(key)) lifecycles.set(key, createCinematicLifecycle({ key: `royal-ending:${key}`, storage }));
  return lifecycles.get(key);
}

function createScene() {
  let root = document.getElementById('royalEnding');
  if (root) return root;
  root = document.createElement('section');
  root.id = 'royalEnding';
  root.className = 'royal-ending';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Game ending cinematic');
  root.tabIndex = -1;
  root.innerHTML = `
    <div class="royal-ending-particles" aria-hidden="true"></div>
    <div class="royal-ending-mobile-guide" data-role="mobile-guide" hidden>
      <p data-role="rotate-hint" hidden>Turn your device sideways for a wider view. You can continue watching in portrait.</p>
      <button type="button" data-action="fullscreen" hidden>Watch in fullscreen</button>
    </div>
    <div class="royal-ending-scene royal-ending-intro" data-scene="intro" aria-live="polite">
      <div class="royal-ending-frame" aria-hidden="true"></div>
      <p class="royal-ending-intro-copy" aria-label="YOU ARE NOT READY FOR THIS"><span>YOU ARE</span> <strong>NOT READY</strong> <span>FOR THIS</span></p>
    </div>
    <div class="royal-ending-scene royal-ending-video-scene" data-scene="video" hidden>
      <video class="royal-ending-video" playsinline preload="none" aria-label="Game ending video"></video>
      <div class="royal-ending-playback-status" data-role="playback-status" role="status" aria-live="polite" hidden></div>
      <div class="royal-ending-video-controls">
        <button type="button" data-action="play" hidden>Play with sound</button>
        <button type="button" data-action="mute" aria-pressed="false">Mute</button>
        <button type="button" data-action="skip">Skip video</button>
      </div>
    </div>
    <div class="royal-ending-scene royal-ending-close" data-scene="closing" hidden>
      <div class="royal-ending-frame" aria-hidden="true"></div>
      <h1>THE END</h1>
      <div class="royal-ending-divider" aria-hidden="true"></div>
      <p class="royal-ending-thanks">Thank You for Playing</p>
      <p class="royal-ending-brand">भारतीय व्यापारी — शाही 3D बोर्ड गेम</p>
      <p class="royal-ending-tagline">Every empire begins with a decision.</p>
      <div class="royal-ending-actions">
        <button type="button" data-action="results">View Final Results</button>
        <button type="button" data-action="replay">Replay Cinematic</button>
        <button type="button" data-action="menu">Main Menu</button>
      </div>
    </div>`;
  document.body.append(root);
  const particles = root.querySelector('.royal-ending-particles');
  for (let index = 0; index < 24; index += 1) {
    const particle = document.createElement('i');
    particle.className = 'royal-ending-particle';
    particle.style.setProperty('--x', `${(index * 41) % 100}%`);
    particle.style.setProperty('--delay', `${(index % 8) * -0.7}s`);
    particle.style.setProperty('--duration', `${8 + (index % 7)}s`);
    particles.append(particle);
  }
  return root;
}

function playbackFor(root, lifecycle) {
  const previous = playbacks.get(root);
  previous?.stop();
  const video = root.querySelector('video');
  const playButton = root.querySelector('[data-action="play"]');
  const muteButton = root.querySelector('[data-action="mute"]');
  const status = root.querySelector('[data-role="playback-status"]');
  const playback = createCinematicPlayback({
    video,
    source: './game-ending.mp4',
    loadSource: downloadCinematicAsset,
    onState: ({ status: phase, message, muted }) => {
      root.dataset.playback = phase;
      // Keep the live region quiet during ordinary short waits.
      const showMessage = Boolean(message) && phase !== 'buffering';
      if (status.hidden === showMessage) status.hidden = !showMessage;
      if (status.textContent !== message) status.textContent = message;
      playButton.hidden = !['gesture', 'paused', 'retry'].includes(phase);
      playButton.textContent = phase === 'retry' ? 'Retry video' : phase === 'paused' ? 'Resume video' : 'Play with sound';
      muteButton.hidden = !['playing', 'buffering'].includes(phase);
      muteButton.textContent = muted ? 'Unmute' : 'Mute';
      muteButton.setAttribute('aria-pressed', String(muted));
    },
    onEnded: () => closeVideo(root, lifecycle)
  });
  playbacks.set(root, playback);
  return playback;
}

function playVideo(root, lifecycle) {
  if (!lifecycle.showVideo()) return;
  root.dataset.stage = 'video';
  root.querySelector('[data-scene="intro"]').hidden = true;
  root.querySelector('[data-scene="video"]').hidden = false;
  playbacks.get(root)?.start();
}

function closeVideo(root, lifecycle, restoreDisplay = false) {
  if (!lifecycle.closeVideo()) return;
  if (restoreDisplay) void displayFor(root).restore({ keepFallback: true });
  playbacks.get(root)?.stop();
  root.querySelector('[data-scene="video"]').hidden = true;
  root.querySelector('[data-scene="closing"]').hidden = false;
  root.dataset.stage = 'closing';
  root.querySelector('[data-action="results"]').focus();
}

function runIntro(root, lifecycle) {
  if (!lifecycle.replay() && lifecycle.stage !== 'intro') return;
  const playback = playbackFor(root, lifecycle);
  playback.prepare();
  root.querySelector('[data-scene="video"]').hidden = true;
  root.querySelector('[data-scene="closing"]').hidden = true;
  root.querySelector('[data-scene="intro"]').hidden = false;
  root.dataset.stage = 'intro';
  const priorTimer = Number(root.dataset.timer);
  if (priorTimer) clearTimeout(priorTimer);
  root.dataset.timer = String(setTimeout(() => playVideo(root, lifecycle), prefersReducedMotion() ? 1800 : 4700));
}

window.royalPlayEnding = ({ phase, multiplayer = false, authoritative = false, key = 'single-player' } = {}) => {
  const lifecycle = lifecycleFor(key);
  if (!lifecycle.start({ phase, multiplayer, authoritative })) return false;
  const root = createScene();
  root.dataset.lifecycleKey = key;
  root.querySelector('[data-action="play"]').onclick = () => {
    playbacks.get(root)?.retry();
    void displayFor(root).requestFromGesture();
  };
  root.querySelector('[data-action="fullscreen"]').onclick = () => {
    if (playbacks.get(root)?.status === 'gesture') playbacks.get(root).retry();
    void displayFor(root).requestFromGesture();
  };
  root.querySelector('[data-action="mute"]').onclick = () => playbacks.get(root)?.toggleMute();
  root.querySelector('[data-action="skip"]').onclick = () => closeVideo(root, lifecycle, true);
  root.querySelector('[data-action="results"]').onclick = () => {
    void displayFor(root).restore();
    root.hidden = true;
    window.__royalCinematicActive = false;
    lifecycle.finish();
    document.getElementById('victoryModal')?.classList.remove('hidden');
    document.getElementById('victoryNewGameButton')?.focus();
  };
  root.querySelector('[data-action="replay"]').onclick = () => {
    void displayFor(root).requestFromGesture();
    runIntro(root, lifecycle);
  };
  root.querySelector('[data-action="menu"]').onclick = () => {
    // A mobile fullscreen/orientation request may never settle. Navigation
    // must not wait for a browser API; page exit also releases fullscreen.
    void displayFor(root).restore().catch(() => {});
    window.location.assign('./index.html');
  };
  window.royalMemeAudio?.closePanel?.();
  window.royalMemeAudio?.stop();
  window.__royalCinematicActive = true;
  root.hidden = false;
  document.getElementById('victoryModal')?.classList.add('hidden');
  void displayFor(root).enter();
  runIntro(root, lifecycle);
  root.focus();
  return true;
};

import { createCinematicLifecycle, createMobileCinematicDisplay } from './cinematic-state.mjs';

const lifecycles = new Map();
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
const mobileDisplays = new WeakMap();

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
      <p class="royal-ending-intro-copy" aria-label="YOU ARE NOT READY FOR THIS"><span>YOU ARE</span> <strong>NOT READY</strong> <span>FOR THIS</span></p>
    </div>
    <div class="royal-ending-scene royal-ending-video-scene" data-scene="video" hidden>
      <video class="royal-ending-video" playsinline preload="none" aria-label="Game ending video"></video>
      <div class="royal-ending-video-controls">
        <button type="button" data-action="play" hidden>Play video</button>
        <button type="button" data-action="mute" aria-pressed="true">Unmute</button>
        <button type="button" data-action="skip">Skip video</button>
      </div>
    </div>
    <div class="royal-ending-scene royal-ending-close" data-scene="closing" hidden>
      <h1>THE END</h1>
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

function playVideo(root, lifecycle) {
  if (!lifecycle.showVideo()) return;
  root.dataset.stage = 'video';
  root.querySelector('[data-scene="intro"]').hidden = true;
  const scene = root.querySelector('[data-scene="video"]');
  scene.hidden = false;
  const video = root.querySelector('video');
  const playButton = root.querySelector('[data-action="play"]');
  video.muted = true;
  video.onended = () => closeVideo(root, lifecycle);
  video.onerror = () => closeVideo(root, lifecycle, true);
  video.src = './game-ending.mp4';
  video.load();
  try {
    const attempt = video.play();
    if (attempt?.then) attempt.then(() => { playButton.hidden = true; }).catch(() => { playButton.hidden = false; });
    else playButton.hidden = false;
  } catch {
    playButton.hidden = false;
  }
}

function closeVideo(root, lifecycle, restoreDisplay = false) {
  if (!lifecycle.closeVideo()) return;
  if (restoreDisplay) void displayFor(root).restore({ keepFallback: true });
  const video = root.querySelector('video');
  video.pause();
  video.removeAttribute('src');
  video.load();
  root.querySelector('[data-scene="video"]').hidden = true;
  root.querySelector('[data-scene="closing"]').hidden = false;
  root.dataset.stage = 'closing';
  root.querySelector('[data-action="results"]').focus();
}

function runIntro(root, lifecycle) {
  if (!lifecycle.replay() && lifecycle.stage !== 'intro') return;
  const video = root.querySelector('video');
  video.pause();
  video.removeAttribute('src');
  root.querySelector('[data-scene="video"]').hidden = true;
  root.querySelector('[data-scene="closing"]').hidden = true;
  root.querySelector('[data-scene="intro"]').hidden = false;
  root.dataset.stage = 'intro';
  const priorTimer = Number(root.dataset.timer);
  if (priorTimer) clearTimeout(priorTimer);
  root.dataset.timer = String(setTimeout(() => playVideo(root, lifecycle), reduceMotion ? 350 : 4000));
}

window.royalPlayEnding = ({ phase, multiplayer = false, authoritative = false, key = 'single-player' } = {}) => {
  const lifecycle = lifecycleFor(key);
  if (!lifecycle.start({ phase, multiplayer, authoritative })) return false;
  const root = createScene();
  root.dataset.lifecycleKey = key;
  root.querySelector('[data-action="play"]').onclick = () => {
    try {
      const attempt = root.querySelector('video').play();
      attempt?.then?.(() => { root.querySelector('[data-action="play"]').hidden = true; }).catch?.(() => {});
    } catch { /* the skip control remains available */ }
  };
  root.querySelector('[data-action="fullscreen"]').onclick = () => {
    void displayFor(root).requestFromGesture();
  };
  root.querySelector('[data-action="mute"]').onclick = event => {
    const video = root.querySelector('video');
    video.muted = !video.muted;
    event.currentTarget.textContent = video.muted ? 'Unmute' : 'Mute';
    event.currentTarget.setAttribute('aria-pressed', String(video.muted));
  };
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
  root.querySelector('[data-action="menu"]').onclick = async () => {
    await displayFor(root).restore();
    window.location.assign('./index.html');
  };
  window.__royalCinematicActive = true;
  root.hidden = false;
  document.getElementById('victoryModal')?.classList.add('hidden');
  void displayFor(root).enter();
  runIntro(root, lifecycle);
  root.focus();
  return true;
};

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCinematicLifecycle, createMobileCinematicDisplay } from '../multiplayer/cinematic-state.mjs';

const gameHtml = readFileSync(new URL('../bharatiya_vyapari_FINAL%20(2).html', import.meta.url), 'utf8');
const cinematicSource = readFileSync(new URL('../multiplayer/cinematic.js', import.meta.url), 'utf8');
const cinematicCss = readFileSync(new URL('../multiplayer/cinematic.css', import.meta.url), 'utf8');
const publishScript = readFileSync(new URL('../scripts/prepare-release-site.mjs', import.meta.url), 'utf8');

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value)
  };
}

function eventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, listener) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(listener);
    },
    removeEventListener(type, listener) { listeners.get(type)?.delete(listener); },
    emit(type) { for (const listener of listeners.get(type) || []) listener(); }
  };
}

function mobileDisplayHarness({ allowFullscreen = true, allowLock = true, initialFullscreen = false, initialOrientation = 'portrait-primary' } = {}) {
  let landscape = initialOrientation.startsWith('landscape');
  let fullscreenElement = null;
  const calls = [];
  const documentRef = eventTarget();
  Object.defineProperty(documentRef, 'fullscreenElement', { get: () => fullscreenElement });
  const previousElement = initialFullscreen ? {
    isConnected: true,
    async requestFullscreen() {
      calls.push('restore-previous-fullscreen');
      fullscreenElement = previousElement;
      documentRef.emit('fullscreenchange');
    }
  } : null;
  fullscreenElement = previousElement;
  documentRef.exitFullscreen = async () => {
    calls.push('exit-fullscreen');
    fullscreenElement = null;
    documentRef.emit('fullscreenchange');
  };
  const orientation = Object.assign(eventTarget(), {
    type: initialOrientation,
    async lock(value) {
      calls.push(`lock:${value}`);
      if (!allowLock) throw new Error('orientation lock rejected');
      this.type = 'landscape-primary';
      landscape = true;
      this.emit('change');
    },
    async unlock() {
      calls.push('unlock');
      this.type = initialOrientation;
      landscape = initialOrientation.startsWith('landscape');
      this.emit('change');
    }
  });
  const screenRef = { orientation };
  const windowRef = eventTarget();
  const root = {
    isConnected: true,
    async requestFullscreen() {
      calls.push('request-fullscreen');
      if (!allowFullscreen) throw new Error('fullscreen rejected');
      fullscreenElement = root;
      documentRef.emit('fullscreenchange');
    }
  };
  const states = [];
  const display = createMobileCinematicDisplay({
    root,
    documentRef,
    windowRef,
    screenRef,
    isMobile: () => true,
    isLandscape: () => landscape,
    onChange: state => states.push(state)
  });
  return {
    root, display, documentRef, orientation, calls, states, previousElement,
    setFullscreenElement(element) { fullscreenElement = element; documentRef.emit('fullscreenchange'); },
    rotateToLandscape() { landscape = true; orientation.type = 'landscape-primary'; orientation.emit('change'); },
    rotateToPortrait() { landscape = false; orientation.type = 'portrait-primary'; orientation.emit('change'); },
    allowFullscreen(value) { allowFullscreen = value; },
    allowLock(value) { allowLock = value; }
  };
}

test('cinematic starts only for an official finished match and deduplicates refreshes', () => {
  const storage = memoryStorage();
  const lifecycle = createCinematicLifecycle({ key: 'room-1', storage });
  assert.equal(lifecycle.start({ phase: 'PRE_ROLL', multiplayer: true, authoritative: true }), false);
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: false }), false);
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), true);
  assert.equal(lifecycle.stage, 'intro');

  const refreshedTabState = createCinematicLifecycle({ key: 'room-1', storage });
  assert.equal(refreshedTabState.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), false);
  assert.equal(refreshedTabState.stage, 'idle');
});

test('single-player official completion starts once and replay returns to the introduction', () => {
  const lifecycle = createCinematicLifecycle({ key: 'single-game-unique-id', storage: memoryStorage() });
  assert.equal(lifecycle.start({ phase: 'GAME_OVER' }), true);
  assert.equal(lifecycle.start({ phase: 'GAME_OVER' }), false);
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.closeVideo(), true, 'missing or unsupported video can safely close to the end card');
  assert.equal(lifecycle.stage, 'closing');
  assert.equal(lifecycle.replay(), true);
  assert.equal(lifecycle.stage, 'intro');
});

test('cinematic lifecycle rejects duplicate video transitions and finishes on results', () => {
  const lifecycle = createCinematicLifecycle({ key: 'room-2', storage: memoryStorage() });
  assert.equal(lifecycle.showVideo(), false);
  assert.equal(lifecycle.closeVideo(), false);
  lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true });
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.showVideo(), false);
  assert.equal(lifecycle.closeVideo(), true);
  lifecycle.finish();
  assert.equal(lifecycle.stage, 'done');
});

test('cinematic presentation keeps exact copy, lazy video loading, safe fallback and release allowlisting', () => {
  assert.match(cinematicSource, /YOU ARE NOT READY FOR THIS/);
  assert.match(cinematicSource, /THE END/);
  assert.match(cinematicSource, /Thank You for Playing/);
  assert.match(cinematicSource, /भारतीय व्यापारी — शाही 3D बोर्ड गेम/);
  assert.match(cinematicSource, /Every empire begins with a decision\./);
  assert.match(cinematicSource, /preload="none"/);
  assert.match(cinematicSource, /video\.src = '\.\/game-ending\.mp4'/);
  assert.match(cinematicSource, /video\.onerror = \(\) => closeVideo/);
  assert.match(cinematicSource, /window\.__royalCinematicActive = true/);
  assert.match(cinematicSource, /window\.__royalCinematicActive = false/);
  assert.match(cinematicSource, /data-action="results"/);
  assert.match(cinematicSource, /data-action="replay"/);
  assert.match(cinematicSource, /data-action="menu"/);
  assert.match(cinematicCss, /prefers-reduced-motion:reduce/);
  assert.match(cinematicCss, /max-width:600px/);
  assert.match(cinematicCss, /object-fit:contain/);
  assert.match(cinematicCss, /safe-area-inset-(top|right|bottom|left)/);
  assert.match(cinematicCss, /royal-ending:fullscreen/);
  assert.match(cinematicCss, /orientation:landscape/);
  assert.match(gameHtml, /phase: gameState\.phase/);
  assert.match(gameHtml, /authoritative: multiplayer && gameState\.phase === 'GAME_OVER'/);
  assert.match(publishScript, /'game-ending\.mp4'/);
  assert.match(publishScript, /'multiplayer\/presentation-events\.mjs'/);
});

test('mobile cinematic requests fullscreen and landscape and restores the prior device mode', async () => {
  const harness = mobileDisplayHarness();
  const entered = await harness.display.enter();
  assert.equal(entered.fullscreen, true);
  assert.equal(entered.orientationLocked, true);
  assert.equal(entered.showFullscreenControl, false);
  assert.deepEqual(harness.calls.slice(0, 2), ['request-fullscreen', 'lock:landscape']);

  assert.equal(await harness.display.restore(), true);
  assert.equal(harness.documentRef.fullscreenElement, null);
  assert.equal(harness.orientation.type, 'portrait-primary');
  assert.deepEqual(harness.calls.slice(-2), ['exit-fullscreen', 'unlock']);
});

test('mobile cinematic restores an existing fullscreen element and prior landscape orientation', async () => {
  const harness = mobileDisplayHarness({ initialFullscreen: true, initialOrientation: 'landscape-primary' });
  await harness.display.enter();
  assert.equal(harness.documentRef.fullscreenElement, harness.root);
  await harness.display.restore();
  assert.equal(harness.documentRef.fullscreenElement, harness.previousElement);
  assert.equal(harness.orientation.type, 'landscape-primary');
  assert.ok(harness.calls.includes('restore-previous-fullscreen'));
});

test('closing while automatic fullscreen and orientation requests are pending still restores both', async () => {
  const harness = mobileDisplayHarness();
  let acceptFullscreen;
  let acceptOrientation;
  harness.root.requestFullscreen = () => new Promise(resolve => {
    acceptFullscreen = () => { harness.setFullscreenElement(harness.root); resolve(); };
  });
  harness.orientation.lock = () => new Promise(resolve => {
    acceptOrientation = () => {
      harness.orientation.type = 'landscape-primary';
      harness.rotateToLandscape();
      resolve();
    };
  });
  const entering = harness.display.enter();
  const restoring = harness.display.restore();
  acceptFullscreen();
  acceptOrientation();
  await entering;
  assert.equal(await restoring, true);
  assert.equal(harness.documentRef.fullscreenElement, null);
  assert.equal(harness.orientation.type, 'portrait-primary');
});

test('rejected automatic mobile APIs show a gesture retry and do not block portrait playback', async () => {
  const harness = mobileDisplayHarness({ allowFullscreen: false, allowLock: false });
  const rejected = await harness.display.enter();
  assert.equal(rejected.fullscreen, false);
  assert.equal(rejected.orientationLocked, false);
  assert.equal(rejected.showFullscreenControl, true);
  assert.equal(rejected.showRotateHint, true);

  harness.allowFullscreen(true);
  harness.allowLock(true);
  const gestureRetry = await harness.display.requestFromGesture();
  assert.equal(gestureRetry.fullscreen, true);
  assert.equal(gestureRetry.orientationLocked, true);
  assert.equal(gestureRetry.showFullscreenControl, false);
  assert.equal(await harness.display.restore(), true);
});

test('portrait-to-landscape changes refresh guidance without rotating the page with CSS', async () => {
  const harness = mobileDisplayHarness({ allowLock: false });
  await harness.display.enter();
  assert.equal(harness.display.state().showRotateHint, true);
  harness.rotateToLandscape();
  assert.equal(harness.display.state().landscape, true);
  assert.equal(harness.display.state().showRotateHint, false);
  harness.rotateToPortrait();
  assert.equal(harness.display.state().showRotateHint, true);
  assert.doesNotMatch(cinematicCss, /transform:\s*rotate\(90deg\)/);
  await harness.display.restore();
});

test('skip and video errors restore device state, replay can re-enter, and results restore again', async () => {
  const storage = memoryStorage();
  const lifecycle = createCinematicLifecycle({ key: 'room-mobile-close', storage });
  const harness = mobileDisplayHarness();
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), true);
  await harness.display.enter();
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.closeVideo(), true, 'skip or video error advances to the ending screen');
  await harness.display.restore({ keepFallback: true });
  assert.equal(harness.display.state().active, true, 'skip and media error restore the previous mode while keeping the manual retry available');
  assert.equal(harness.display.state().showFullscreenControl, true);
  assert.equal(harness.documentRef.fullscreenElement, null);
  assert.equal(harness.orientation.type, 'portrait-primary');
  assert.equal(lifecycle.replay(), true, 'replay keeps the cinematic eligible for fullscreen presentation');
  await harness.display.requestFromGesture();
  assert.equal(harness.display.state().fullscreen, true, 'replay can reacquire fullscreen and landscape from its user gesture');
  lifecycle.finish();
  await harness.display.restore();
  assert.equal(harness.documentRef.fullscreenElement, null);
  assert.equal(harness.orientation.type, 'portrait-primary');
  assert.match(cinematicSource, /data-action="fullscreen"[\s\S]*?Watch in fullscreen/);
  assert.ok(cinematicSource.includes('void displayFor(root).restore();'));
  assert.ok(cinematicSource.includes('await displayFor(root).restore();'));
  assert.ok(cinematicSource.includes("closeVideo(root, lifecycle, true)"), 'skip and media errors request restoration');
  assert.ok(cinematicSource.includes('video.onerror = () => closeVideo(root, lifecycle, true);'));
});

test('normal playback keeps landscape through the ending screen and restores on final results', async () => {
  const lifecycle = createCinematicLifecycle({ key: 'room-mobile-normal-end', storage: memoryStorage() });
  const harness = mobileDisplayHarness();
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), true);
  await harness.display.enter();
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.closeVideo(), true);
  assert.equal(harness.display.state().active, true);
  assert.equal(harness.documentRef.fullscreenElement, harness.root);
  lifecycle.finish();
  await harness.display.restore();
  assert.equal(harness.documentRef.fullscreenElement, null);
  assert.equal(harness.orientation.type, 'portrait-primary');
  assert.ok(cinematicSource.includes('video.onended = () => closeVideo(root, lifecycle);'));
});

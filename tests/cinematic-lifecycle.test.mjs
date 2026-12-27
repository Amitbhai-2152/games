import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCinematicLifecycle, createMobileCinematicDisplay, createCinematicPlayback, downloadCinematicAsset } from '../multiplayer/cinematic-state.mjs';

const gameHtml = readFileSync(new URL('../bharatiya_vyapari_FINAL%20(2).html', import.meta.url), 'utf8');
const cinematicSource = readFileSync(new URL('../multiplayer/cinematic.js', import.meta.url), 'utf8');
const cinematicCss = readFileSync(new URL('../multiplayer/cinematic.css', import.meta.url), 'utf8');
const publishScript = readFileSync(new URL('../scripts/prepare-release-site.mjs', import.meta.url), 'utf8');
const pagesWorkflow = readFileSync(new URL('../.github/workflows/deploy-pages.yml', import.meta.url), 'utf8');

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
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), false);
  assert.equal(refreshedTabState.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), true,
    'refresh before the end card must not lose the cinematic');
  assert.equal(refreshedTabState.showVideo(), true);
  assert.equal(refreshedTabState.closeVideo(), true);
  const completed = createCinematicLifecycle({ key: 'room-1', storage });
  assert.equal(completed.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), false);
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
  assert.match(cinematicSource, /source: '\.\/game-ending\.mp4'/);
  assert.match(cinematicSource, /createCinematicPlayback\(/);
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
  await new Promise(resolve => setImmediate(resolve));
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

test('skip restores device state, replay can re-enter, and results restore again', async () => {
  const storage = memoryStorage();
  const lifecycle = createCinematicLifecycle({ key: 'room-mobile-close', storage });
  const harness = mobileDisplayHarness();
  assert.equal(lifecycle.start({ phase: 'GAME_OVER', multiplayer: true, authoritative: true }), true);
  await harness.display.enter();
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.closeVideo(), true, 'explicit skip advances to the ending screen');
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
  assert.match(cinematicSource, /void displayFor\(root\)\.restore\(\)\.catch/);
  assert.ok(cinematicSource.includes("closeVideo(root, lifecycle, true)"), 'skip and media errors request restoration');
  assert.ok(cinematicSource.includes('playbacks.get(root)?.retry()'));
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
  assert.ok(cinematicSource.includes('onEnded: () => closeVideo(root, lifecycle)'));
});

function playbackHarness(options = {}) {
  let nextTimer = 0;
  const timers = new Map();
  const states = [];
  const calls = [];
  let ended = 0;
  let playImpl = () => Promise.resolve();
  const video = {
    muted: true, paused: true, ended: false, error: null, readyState: 4, currentTime: 0,
    src: '', preload: 'none',
    load() { calls.push('load'); this.error = null; this.ended = false; this.paused = true; },
    removeAttribute(name) { if (name === 'src') this.src = ''; },
    pause() { this.paused = true; this.onpause?.(); },
    play() { calls.push(['play', this.muted]); return playImpl(); }
  };
  playImpl = () => { video.paused = false; video.onplaying?.(); return Promise.resolve(); };
  const playback = createCinematicPlayback({
    video, source: './game-ending.mp4',
    onState: value => states.push(value), onEnded: () => { ended++; playback.stop(); },
    schedule: fn => { const id = ++nextTimer; timers.set(id, fn); return id; },
    cancel: id => timers.delete(id),
    ...options
  });
  return { video, playback, states, calls, timers,
    setPlay: impl => { playImpl = impl; },
    succeed: () => { video.paused = false; video.onplaying?.(); return Promise.resolve(); },
    expire: () => { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
    finish: () => { video.ended = true; video.onended?.(); },
    get ended() { return ended; }
  };
}

test('preloads only when requested, then plays with audio first and advances only on ended', async () => {
  const h = playbackHarness();
  assert.equal(h.video.src, '');
  h.playback.prepare();
  assert.equal(h.video.src, './game-ending.mp4');
  assert.equal(h.video.preload, 'auto');
  assert.equal(h.video.muted, false);
  assert.equal(h.calls.filter(call => Array.isArray(call)).length, 0, 'intro preload must not start playback');
  h.playback.start();
  await Promise.resolve();
  assert.deepEqual(h.calls.find(call => Array.isArray(call)), ['play', false]);
  assert.equal(h.playback.status, 'playing');
  assert.equal(h.ended, 0);
  h.finish();
  assert.equal(h.ended, 1);
  assert.equal(h.video.src, '');
  assert.equal(h.timers.size, 0);
  h.finish();
  assert.equal(h.ended, 1);
});

test('blocked autoplay waits for an explicit sound-enabled retry, never silently mutes or skips', async () => {
  const h = playbackHarness();
  h.setPlay(() => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })));
  h.playback.prepare();
  h.playback.start();
  await Promise.resolve();
  assert.equal(h.playback.status, 'gesture');
  assert.match(h.states.at(-1).message, /Play with sound/);
  assert.equal(h.video.muted, false);
  assert.equal(h.ended, 0);
  assert.equal(h.timers.size, 0);
  h.setPlay(h.succeed);
  h.playback.retry();
  await Promise.resolve();
  assert.equal(h.playback.status, 'playing');
  assert.deepEqual(h.calls.filter(Array.isArray), [['play', false], ['play', false]]);
  h.playback.toggleMute();
  assert.equal(h.video.muted, true);
  h.playback.toggleMute();
  assert.equal(h.video.muted, false);
});

test('a hanging request or stalled stream exposes retry instead of advancing early', async () => {
  const h = playbackHarness();
  let resolveOld;
  h.setPlay(() => new Promise(resolve => { resolveOld = resolve; }));
  h.playback.prepare();
  h.playback.start();
  h.expire();
  assert.equal(h.playback.status, 'retry');
  assert.equal(h.ended, 0);
  resolveOld();
  await Promise.resolve();
  assert.equal(h.playback.status, 'retry', 'late promise cannot erase the recovery state');
  h.setPlay(h.succeed);
  h.playback.retry();
  assert.equal(h.playback.status, 'playing');
  h.video.readyState = 1;
  h.video.onwaiting();
  assert.equal(h.playback.status, 'buffering');
  h.expire();
  assert.equal(h.playback.status, 'retry');
  assert.equal(h.ended, 0);
  h.playback.stop();
  assert.equal(h.timers.size, 0);
});

test('network or decode failures remain retryable, temporary buffering and pauses resume', async () => {
  const h = playbackHarness();
  h.playback.prepare();
  h.video.error = { code: 4 };
  h.playback.start();
  assert.equal(h.playback.status, 'retry', 'preload errors must be recoverable');
  h.playback.retry();
  assert.equal(h.playback.status, 'playing');
  h.video.readyState = 1;
  h.video.onwaiting();
  h.video.readyState = 4;
  h.video.ontimeupdate();
  assert.equal(h.playback.status, 'playing');
  assert.equal(h.timers.size, 0);
  h.video.pause();
  assert.equal(h.playback.status, 'paused');
  h.playback.retry();
  assert.equal(h.playback.status, 'playing');
  h.video.error = { code: 2 };
  h.video.onerror();
  assert.equal(h.playback.status, 'retry');
  assert.equal(h.ended, 0);
  h.playback.stop();
  assert.equal(h.video.onended, null);
});

test('cinematic remains single-instance when storage is unavailable', () => {
  const lifecycle = createCinematicLifecycle({ key: 'offline-storage', storage: null });
  assert.equal(lifecycle.start({ phase: 'GAME_OVER' }), true);
  assert.equal(lifecycle.start({ phase: 'GAME_OVER' }), false);
  assert.equal(lifecycle.showVideo(), true);
  assert.equal(lifecycle.start({ phase: 'GAME_OVER' }), false);
});

test('production release refuses missing videos and verifies compatible decodable audio and video before upload', () => {
  assert.match(publishScript, /--require-ending-video/);
  assert.match(publishScript, /statSync\(endingVideo\)\.size === 0/);
  const verify = pagesWorkflow.indexOf('Verify ending video and audio compatibility');
  const upload = pagesWorkflow.indexOf('Upload the release site as the Pages artifact');
  assert.ok(verify >= 0 && upload > verify);
  assert.match(pagesWorkflow, /prepare-release-site\.mjs --require-ending-video/);
  assert.match(pagesWorkflow, /-select_streams v:0/);
  assert.match(pagesWorkflow, /-select_streams a:0/);
  assert.match(pagesWorkflow, /-xerror/);
  assert.match(pagesWorkflow, /h264/);
  assert.match(pagesWorkflow, /aac/);
});

test('short and repeated buffering waits never display a message or move to the ending', async () => {
  const h = playbackHarness();
  h.playback.prepare();
  h.playback.start();
  await Promise.resolve();
  for (let index = 0; index < 20; index++) {
    h.video.readyState = 2;
    h.video.onwaiting();
    assert.equal(h.playback.status, 'buffering');
    assert.equal(h.states.at(-1).message, '', 'normal waits must not display a buffering banner');
    const firstTimer = [...h.timers.keys()][0];
    h.video.onwaiting();
    assert.equal([...h.timers.keys()][0], firstTimer, 'duplicate wait cannot extend recovery deadline');
    h.video.currentTime += 0.1;
    h.video.ontimeupdate();
    assert.equal(h.playback.status, 'playing', 'real frame progress clears the wait even with shallow buffer');
    assert.equal(h.timers.size, 0);
  }
  assert.equal(h.ended, 0);
  assert.equal(h.video.muted, false);
  assert.equal(h.states.some(state => /Buffering video/i.test(state.message)), false);
  assert.match(cinematicSource, /phase !== 'buffering'/);
  assert.match(cinematicSource, /muteButton.hidden = !\['playing', 'buffering'\]/);
});

test('sustained invisible wait still exposes recovery after the existing deadline', () => {
  const h = playbackHarness();
  h.playback.prepare();
  h.playback.start();
  h.video.readyState = 1;
  h.video.onwaiting();
  assert.equal(h.states.at(-1).message, '');
  h.expire();
  assert.equal(h.playback.status, 'retry');
  assert.match(h.states.at(-1).message, /Retry the video/);
  assert.equal(h.ended, 0);
});

test('complete MP4 fetch does not expose a playable object URL before every byte arrives', async () => {
  let streamController;
  const urls = [];
  const revoked = [];
  const stream = new ReadableStream({start(controller) { streamController = controller; }});
  const pending = downloadCinematicAsset('./game-ending.mp4', {
    fetchRef: async () => new Response(stream, {status:200, headers:{'content-length':'5'}}),
    urlRef: {createObjectURL(blob) { urls.push(blob); return 'blob:full-video'; }, revokeObjectURL(url) { revoked.push(url); }}
  });
  streamController.enqueue(new Uint8Array([1, 2]));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(urls.length, 0, 'partial bytes must never start playback');
  streamController.enqueue(new Uint8Array([3,4,5]));
  streamController.close();
  const result = await pending;
  assert.equal(result.url, 'blob:full-video');
  assert.deepEqual([...new Uint8Array(await urls[0].arrayBuffer())], [1,2,3,4,5]);
  assert.equal(urls[0].type, 'video/mp4');
  result.release(); result.release();
  assert.deepEqual(revoked, ['blob:full-video']);
});

test('complete download rejects partial HTTP responses, truncated bodies and oversized media', async () => {
  const safe = {urlRef:{createObjectURL() { assert.fail('invalid data cannot become a media URL'); }}};
  await assert.rejects(downloadCinematicAsset('video', {...safe, fetchRef:async()=>new Response(new Uint8Array([1]),{status:206})}), /complete video response/);
  await assert.rejects(downloadCinematicAsset('video', {...safe, fetchRef:async()=>new Response(new Uint8Array([1]),{headers:{'content-length':'5'}})}), /Incomplete video/);
  await assert.rejects(downloadCinematicAsset('video', {...safe, maxBytes:3, fetchRef:async()=>new Response(new Uint8Array([1,2,3,4]))}), /too large/);
  assert.match(publishScript,/32 \* 1024 \* 1024/);
});

test('intro downloads in advance but playback waits for complete data and keeps sound enabled', async () => {
  let finishDownload, requests = 0, released = 0;
  const h = playbackHarness({loadSource: () => { requests++; return new Promise(resolve => { finishDownload = resolve; }); }});
  h.playback.prepare();
  await Promise.resolve();
  assert.equal(requests,1);
  assert.equal(h.video.src,'');
  assert.equal(h.calls.filter(Array.isArray).length,0);
  h.playback.start();
  assert.equal(h.playback.status,'downloading');
  assert.equal(h.calls.filter(Array.isArray).length,0);
  finishDownload({url:'blob:complete',release(){released++;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.video.src,'blob:complete');
  assert.equal(h.playback.status,'playing');
  assert.deepEqual(h.calls.filter(Array.isArray),[['play',false]]);
  h.finish();
  assert.equal(released,1);
  assert.equal(h.timers.size,0);
});

test('download timeout and skip abort the transfer; late results are released without playing', async () => {
  let finishDownload, signal, released = 0;
  const h = playbackHarness({loadSource: (_, options) => { signal=options.signal; return new Promise(resolve=>{finishDownload=resolve;}); }});
  h.playback.prepare();
  h.playback.start();
  await Promise.resolve();
  h.expire();
  assert.equal(signal.aborted,true);
  assert.equal(h.playback.status,'retry');
  finishDownload({url:'blob:late',release(){released++;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(released,1);
  assert.equal(h.calls.filter(Array.isArray).length,0);
  h.playback.retry();
  await Promise.resolve();
  assert.equal(h.playback.status,'downloading');
  h.playback.stop();
  assert.equal(signal.aborted,true);
  finishDownload({url:'blob:late-again',release(){released++;}});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(released,2);
  assert.equal(h.video.src,'');
  assert.equal(h.timers.size,0);
  assert.match(cinematicSource,/loadSource: downloadCinematicAsset/);
  assert.match(cinematicCss,/royal-ending-video-scene\{animation:royalVideoFade/);
});

test('pull requests build a downloadable preview, but only main may publish Pages', () => {
  assert.match(pagesWorkflow, /pull_request:\s+branches: \[main\]/);
  assert.match(pagesWorkflow, /Upload the game preview for review[\s\S]*?if: github.ref != 'refs\/heads\/main'[\s\S]*?name: game-preview/);
  assert.match(pagesWorkflow, /Upload the release site as the Pages artifact[\s\S]*?if: github.ref == 'refs\/heads\/main'/);
  assert.match(pagesWorkflow, /deploy:\s+if: github.ref == 'refs\/heads\/main'/);
});


test('main menu navigation never waits for a hung fullscreen restoration', async () => {
  const vm = await import('node:vm');
  const start=cinematicSource.indexOf(`root.querySelector('[data-action="menu"]').onclick =`);
  const end=cinematicSource.indexOf('  window.royalMemeAudio',start);
  const control={}, navigated=[];
  const sandbox={root:{querySelector:()=>control},displayFor:()=>({restore:()=>new Promise(()=>{})}),window:{location:{assign:path=>navigated.push(path)}}};
  vm.runInNewContext(cinematicSource.slice(start,end),sandbox);
  control.onclick();
  assert.deepEqual(navigated,['./index.html']);
});

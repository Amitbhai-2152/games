import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createCinematicLifecycle } from '../multiplayer/cinematic-state.mjs';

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
  assert.match(gameHtml, /phase: gameState\.phase/);
  assert.match(gameHtml, /authoritative: multiplayer && gameState\.phase === 'GAME_OVER'/);
  assert.match(publishScript, /'game-ending\.mp4'/);
  assert.match(publishScript, /'multiplayer\/presentation-events\.mjs'/);
});

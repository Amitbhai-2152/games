import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync, spawnSync } from 'node:child_process';
import { pathToFileURL, fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
test('publisher preview contains both modes but no unverified clips or server files', async () => {
  const temp = mkdtempSync(join(tmpdir(), 'royal-publisher-'));
  const out = join(temp, 'site');
  const read = path => readFileSync(join(out, path), 'utf8');
  const boardName = 'bharatiya_vyapari_FINAL (2).html';
  const originalHtml = readFileSync(join(root, boardName), 'utf8');
  try {
    execFileSync(process.execPath, [join(root, 'scripts/prepare-publisher-preview.mjs'), out]);
    assert.deepEqual(readdirSync(out).sort(), [boardName, 'index.html', 'multiplayer'].sort());
    assert.equal(readdirSync(join(out, 'multiplayer')).length, 13);
    const html = read(boardName);
    assert.match(html, /id="multiplayerEntryBtn"/);
    assert.match(html, /import\('\.\/multiplayer\/board\.js'\)/);
    assert.match(read('multiplayer/index.html'), /royal|Royal/i);
    assert.doesNotMatch(html, /<dialog id="memeAudioPanel"|<button[^>]*data-open-meme-panel|src="\.\/multiplayer\/meme-audio\.mjs"/);
    assert.match(read('multiplayer/board.js'), /isSuppressed: event => event\.dialogue_id >= 6/);
    assert.doesNotMatch(read('multiplayer/cinematic.js'), /game-ending\.mp4|downloadCinematicAsset|createCinematicPlayback/);
    assert.doesNotMatch(read('multiplayer/cinematic.js'), /YOU ARE NOT READY FOR THIS|data-scene="intro"/);
    assert.match(readFileSync(join(root,'multiplayer/cinematic.js'),'utf8'), /YOU ARE NOT READY FOR THIS/);
    assert.match(read('multiplayer/cinematic.js'), /THE END/);
    assert.match(read('multiplayer/cinematic.js'), /Thank You for Playing/);
    assert.match(read('multiplayer/cinematic.js'), /royal-ending-credit">Created by <strong>Amit Raj<\/strong>/);
    assert.match(read('multiplayer/cinematic.css'), /\.royal-ending-credit strong/);
    assert.doesNotMatch(readFileSync(join(root,'multiplayer/cinematic.js'),'utf8'), /royal-ending-credit/);
    assert.equal(read('multiplayer/client.js'), readFileSync(join(root, 'multiplayer/client.js'), 'utf8'));
    assert.equal(readFileSync(join(root, boardName), 'utf8'), originalHtml);
    assert.notEqual(spawnSync(process.execPath, [join(root, 'scripts/prepare-publisher-preview.mjs'), out]).status, 0);
    for (const file of readdirSync(join(out, 'multiplayer')).filter(f => /\.(mjs|js)$/.test(f))) {
      execFileSync(process.execPath, ['--check', join(out, 'multiplayer', file)]);
    }

    // Exercise the actual generated cinematic with a minimal browser API double.
    // This proves our commercial path opens closing immediately, with no intro timer.
    const makeElement = () => ({
      hidden: false, dataset: {}, style: { setProperty() {} },
      classList: { add() {}, remove() {} }, setAttribute() {}, append() {},
      focus() {}, querySelector(selector) {
        this.nodes ??= new Map();
        if (!this.nodes.has(selector)) this.nodes.set(selector, makeElement());
        return this.nodes.get(selector);
      }
    });
    const elements = new Map();
    globalThis.document = {
      createElement: makeElement,
      body: { append(element) { elements.set(element.id, element); } },
      getElementById(id) { return elements.get(id) || null; },
      addEventListener() {}
    };
    const storage = new Map();
    globalThis.window = {
      matchMedia: () => ({ matches: false }), screen: {},
      localStorage: { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v) },
      addEventListener() {}
    };
    const realSetTimeout = globalThis.setTimeout;
    const timers = [];
    globalThis.setTimeout = fn => (timers.push(fn), timers.length);
    try {
      await import(pathToFileURL(join(out, 'multiplayer/cinematic.js')));
      assert.equal(window.royalPlayEnding({ phase: 'PRE_ROLL', multiplayer: true, authoritative: true, key: 'match' }), false);
      assert.equal(window.royalPlayEnding({ phase: 'GAME_OVER', multiplayer: true, authoritative: false, key: 'match' }), false);
      assert.equal(window.royalPlayEnding({ phase: 'GAME_OVER', multiplayer: true, authoritative: true, key: 'match' }), true);
      const scene = elements.get('royalEnding');
      assert.equal(scene.dataset.stage, 'closing');
      assert.equal(timers.length, 0);
      assert.match(scene.innerHTML, /Created by <strong>Amit Raj<\/strong>/);
      assert.equal(scene.querySelector('[data-scene="video"]').hidden, true);
      assert.equal(scene.querySelector('[data-scene="closing"]').hidden, false);
      assert.equal(window.royalPlayEnding({ phase: 'GAME_OVER', multiplayer: true, authoritative: true, key: 'match' }), false);
      scene.querySelector('[data-action="results"]').onclick();
      assert.equal(scene.hidden, true);
      assert.equal(window.__royalCinematicActive, false);
    } finally {
      globalThis.setTimeout = realSetTimeout;
      delete globalThis.document;
      delete globalThis.window;
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
});

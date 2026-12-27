import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MEME_FILES } from '../multiplayer/meme-audio.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'release-site');
const allowlistedFiles = [
  'index.html',
  'bharatiya_vyapari_FINAL (2).html',
  'game-ending.mp4',
  'multiplayer/index.html',
  'multiplayer/client.js',
  'multiplayer/board.js',
  'multiplayer/board-state.mjs',
  'multiplayer/presentation-events.mjs',
  'multiplayer/manual-dialogue.mjs',
  'multiplayer/engine.mjs',
  'multiplayer/room-config.mjs',
  'multiplayer/cinematic.js',
  'multiplayer/cinematic-state.mjs',
  'multiplayer/cinematic.css',
  'multiplayer/meme-audio.mjs',
  'multiplayer/seat-recovery.mjs',
  'multiplayer/recovery.css',
  ...MEME_FILES.map(file => 'assets/memes/' + file)
];
const endingVideo = join(root, 'game-ending.mp4');
if (process.argv.includes('--require-ending-video') &&
    (!existsSync(endingVideo) || !statSync(endingVideo).isFile() || statSync(endingVideo).size === 0)) {
  throw new Error('Release blocked: game-ending.mp4 must be present and non-empty.');
}
if (process.argv.includes('--require-ending-video') && statSync(endingVideo).size > 32 * 1024 * 1024) {
  throw new Error('Release blocked: game-ending.mp4 exceeds the 32 MiB complete-preloading limit.');
}
const memePaths = MEME_FILES.map(file => 'assets/memes/' + file);
if (process.argv.includes('--require-ending-video')) {
  for (const relative of memePaths) {
    const file = join(root, relative);
    if (!existsSync(file) || !statSync(file).isFile() || statSync(file).size === 0) {
      throw new Error('Release blocked: missing or empty ' + relative);
    }
  }
}
const optionalFiles = new Set(['game-ending.mp4', ...memePaths]);
const files = allowlistedFiles.filter(relative => !optionalFiles.has(relative) || existsSync(join(root, relative)));

if (existsSync(output)) {
  const marker = join(output, '.royal-release-manifest');
  const oldFiles = existsSync(marker) ? readFileSync(marker, 'utf8').trim().split('\n') : [];
  if (!existsSync(marker) || oldFiles.some(file => !allowlistedFiles.includes(file)) || new Set(oldFiles).size !== oldFiles.length) {
    throw new Error('Refusing to replace an unrecognized release-site directory');
  }
  rmSync(output, { recursive: true, force: false });
}
mkdirSync(output, { recursive: false });
for (const relative of files) {
  const target = join(output, relative);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(root, relative), target);
}
for (const relative of files.filter(path => /\.(?:html|js|mjs)$/.test(path))) {
  const source = readFileSync(join(output, relative), 'utf8');
  const localReferences = /(?:from\s*|import\()\s*(['"])(\.\.?\/[^'"]+)\1|(?:href|src)=["'](\.\.?\/[^"']+)["']/g;
  for (const match of source.matchAll(localReferences)) {
    const reference = (match[2] || match[3]).split(/[?#]/, 1)[0];
    const target = resolve(output, dirname(join(output, relative)), decodeURIComponent(reference));
    if (!target.startsWith(`${output}${process.platform === 'win32' ? '\\' : '/'}`) || !existsSync(target)) {
      throw new Error(`Missing or unsafe local asset ${reference} referenced by ${relative}`);
    }
  }
}
writeFileSync(join(output, '.royal-release-manifest'), `${files.join('\n')}\n`, 'utf8');

const manifest = readFileSync(join(output, '.royal-release-manifest'), 'utf8').trim().split('\n');
if (manifest.join('\n') !== files.join('\n')) throw new Error('Release allowlist manifest does not match');
const edgeOrSql = manifest.filter(path => /(^|\/)(supabase|migrations)(\/|$)|\.sql$|royal-action/i.test(path));
if (edgeOrSql.length) throw new Error(`Backend files entered publish directory: ${edgeOrSql.join(', ')}`);
if (!files.includes('game-ending.mp4')) console.warn('game-ending.mp4 is missing; the cinematic will offer a retry or explicit skip until the file is added.');
console.log(`Prepared ${files.length} allowlisted static files in ${output}`);

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = join(root, 'release-site');
const files = [
  'index.html',
  'bharatiya_vyapari_FINAL (2).html',
  'multiplayer/index.html',
  'multiplayer/client.js',
  'multiplayer/board.js',
  'multiplayer/board-state.mjs',
  'multiplayer/engine.mjs',
  'multiplayer/room-config.mjs'
];

if (existsSync(output)) {
  const marker = join(output, '.royal-release-manifest');
  if (!existsSync(marker) || readFileSync(marker, 'utf8').trim() !== files.join('\n')) {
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
const edgeOrSql = manifest.filter(path => /(^|\/)(supabase|migrations)(\/|$)|\.sql$/i.test(path));
if (edgeOrSql.length) throw new Error(`Backend files entered publish directory: ${edgeOrSql.join(', ')}`);
console.log(`Prepared ${files.length} allowlisted static files in ${output}`);

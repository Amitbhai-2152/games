import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commentaryReplacements } from '../publisher/commentary-source.mjs';

// A private Basic Launch rehearsal, not an authorization to publish.
// Build outside release-site so the established production deploy is unchanged.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'publisher-preview'));
if (existsSync(out)) throw new Error('Choose a new output directory; existing directories are never replaced.');
const src = file => readFileSync(join(root, file), 'utf8').replace(/\r\n/g, '\n');
const replaceOnce = (source, target, replacement, description) => {
  const matches = typeof target === 'string'
    ? source.split(target).length - 1
    : [...source.matchAll(new RegExp(target.source, target.flags.includes('g') ? target.flags : target.flags + 'g'))].length;
  if (matches !== 1) throw new Error('Source changed: ' + description + ' (' + matches + ' matches)');
  return source.replace(target, replacement);
};
const remove = (source, expression, count, description) => {
  const matches = [...source.matchAll(expression)].length;
  if (matches !== count) throw new Error('Source changed: ' + description + ' (' + matches + ' matches)');
  return source.replace(expression, '');
};

let html = src('bharatiya_vyapari_FINAL (2).html');
html = remove(html, /<button(?=[^>]*\bdata-open-meme-panel\b)[^>]*>[\s\S]*?<\/button>/g, 2, 'meme buttons');
html = remove(html, /<dialog id="memeAudioPanel"[^>]*>[\s\S]*?<\/dialog>/g, 1, 'meme soundboard');
html = replaceOnce(html, '<script type="module" src="./multiplayer/meme-audio.mjs"></script>', '', 'meme audio loader');
html = replaceOnce(html, 'if (dialogueId >= 6) return window.royalMemeAudio?.play(dialogueId - 6) === true;', 'if (dialogueId >= 6) return false;', 'remote meme suppression');
// Fix desktop purchase visibility in the generated edition, not the original board.
html = replaceOnce(html, '</head>', '<link rel="stylesheet" href="./publisher/board-layout.css">\n</head>', 'commercial purchase layout');
html = replaceOnce(html, '<section id="rightPanelSection"', '<section tabindex="0" id="rightPanelSection"', 'keyboard-scrollable right column');
html = replaceOnce(html, /<div data-royal-drawer="more" class="([^"]+)">\s*(?=<div id="spotlightHeader")/, '<div id="publisherPropertyTicket" data-royal-drawer="more" class="$1">\n', 'property ticket');
html = replaceOnce(html, /<div class="([^"]+)">\s*(?=<div id="spotlightBody")/, '<div id="publisherPropertyTicketContent" class="$1">\n', 'property ticket content');
html = replaceOnce(html, '<div id="spotlightBody"', '<div tabindex="0" id="spotlightBody"', 'scrollable ticket information');
html = replaceOnce(html, /<div class="([^"]+)">\s*(?=<div id="deedModalContent")/, '<div id="publisherDeedContent" class="$1">\n', 'property modal content');
html = replaceOnce(html, '<div id="deedModalContent"', '<div tabindex="0" id="deedModalContent"', 'scrollable modal information');
// Localize presentation in the generated commercial edition only.
html = replaceOnce(html, '</head>', '<script type="module" src="./publisher/localize.mjs"></script>\n</head>', 'board localization');
html = replaceOnce(html, /async function initializeGamePersistence\(\) \{[\s\S]*?(?=\n        async function resumeSavedGame)/, match => {
  if (match.split('initGameFromConfig();').length !== 4) throw new Error('Local setup entry changed');
  return match.replaceAll('initGameFromConfig();', 'openSetupModal();');
}, 'local setup before play');
html = replaceOnce(html, /async function startFreshGameFromResumePrompt\(\) \{[\s\S]*?(?=\n        \/\* INDEXEDDB GAME SAVE END)/, match => replaceOnce(match, 'initGameFromConfig();', 'openSetupModal();', 'fresh game configuration'), 'saved game choice');
html = replaceOnce(html, 'onclick="closeSetupModal()"', 'onclick="gameState.started ? closeSetupModal() : location.assign(\'./index.html\')"', 'return from local setup');
html = replaceOnce(html, 'window.onload = function () {\n            ensureInitialBoardShell();', `window.onload = function () {
            if (!new URLSearchParams(location.search).has('multiplayerRoom') && window.royalPublisherLanguage === 'en') {
                for (const slot of setupConfig.slots) slot.name = window.royalPublisherText(slot.name);
            }
            ensureInitialBoardShell();`, 'English default local player names');
html = replaceOnce(html, '<span class="font-extrabold text-xs text-amber-100 truncate">', '<span data-no-translate class="font-extrabold text-xs text-amber-100 truncate">', 'preserve custom player names');
html = replaceOnce(html, "document.getElementById('selectedPlayerPortfolioLabel').textContent = p.name;", "document.getElementById('selectedPlayerPortfolioLabel').setAttribute('data-no-translate','');document.getElementById('selectedPlayerPortfolioLabel').textContent = p.name;", 'preserve portfolio player name');
// The optional dice statistics and ledger viewers are redundant during play.
// Leave their DOM, handlers, audit/ledger records and actual RBI decisions intact.
html = replaceOnce(html, '</head>', '<style id="publisher-simplified-finance">button[onclick="openFairnessModal()"],button[onclick="openLedgerModal()"],#victoryLedgerButton{display:none!important}</style>\n</head>', 'hide optional finance viewers');
html = replaceOnce(html, 'function createActionLogEntry(message, tone = \'slate\') {', `function publisherText(value) {
            return window.royalPublisherText ? window.royalPublisherText(value) : value;
        }

        function createActionLogEntry(message, tone = 'slate') {`, 'presentation-only translator');
for (const [before, after] of commentaryReplacements) {
  html = replaceOnce(html, before, () => after, 'bilingual commentary');
}
let board = src('multiplayer/board.js');
board = replaceOnce(board, 'isSuppressed: event => window.__royalCinematicActive', 'isSuppressed: event => event.dialogue_id >= 6 || window.__royalCinematicActive', 'remote meme receiver guard');

// Go directly to the animated thank-you scene. No third-party
// video/audio is loaded or distributed in this rehearsal.
let ending = src('multiplayer/cinematic.js');
ending = replaceOnce(ending, /function playbackFor\(root, lifecycle\) \{[\s\S]*?\n\}\n\nfunction playVideo\(root, lifecycle\) \{[\s\S]*?\n\}/,
  'function playVideo(root, lifecycle) {\n  if (lifecycle.showVideo()) closeVideo(root, lifecycle);\n}', 'cinematic playback removal');
ending = replaceOnce(ending, '  const playback = playbackFor(root, lifecycle);\n  playback.prepare();\n', '', 'video preload removal');
ending = replaceOnce(ending, 'createCinematicLifecycle, createMobileCinematicDisplay, createCinematicPlayback, downloadCinematicAsset', 'createCinematicLifecycle, createMobileCinematicDisplay', 'video imports');
// The commercial ending is a single closing scene: no intro, video, timer or redundant replay.
ending = replaceOnce(ending, /    <div class="royal-ending-scene royal-ending-intro" data-scene="intro"[^>]*>[\s\S]*?\n    <\/div>\n/, '', 'intro removal');
ending = replaceOnce(ending, /function runIntro\(root, lifecycle\) \{[\s\S]*?\n\}/,
  'function runIntro(root, lifecycle) {\n  playVideo(root, lifecycle);\n}', 'direct closing');
ending = replaceOnce(ending, '        <button type="button" data-action="replay">Replay Cinematic</button>\n', '', 'redundant replay button');
ending = replaceOnce(ending, /  root\.querySelector\('\[data-action="replay"\]'\)\.onclick = \(\) => \{[\s\S]*?\n  \};\n/, '', 'redundant replay handler');
// The commercial edition credits the creator without adding a second scene or new media.
ending = replaceOnce(ending, '<p class="royal-ending-tagline">Every empire begins with a decision.</p>',
  '<p class="royal-ending-tagline royal-ending-credit">Created by <strong>Amit Raj</strong></p>', 'creator credit');
const endingCss = src('multiplayer/cinematic.css') + '\n.royal-ending-credit{font-style:normal;font-size:clamp(1rem,2.6vw,1.4rem);color:#e5ca89}.royal-ending-credit strong{color:#fff0c0;letter-spacing:.06em;font-weight:700}\n';
if (/game-ending\.mp4|downloadCinematicAsset|createCinematicPlayback|YOU ARE NOT READY FOR THIS/.test(ending)) throw new Error('Removed intro or video references remain.');
if (/src="\.\/multiplayer\/meme-audio\.mjs"|data-open-meme-panel\s+aria/.test(html)) throw new Error('Commerce preview still includes a disabled feature reference.');

// Commercial-only navigation. Keep all invitation, pending-ticket and recovery
// handlers intact; route hints never start a search or claim a seat.
let lobby = src('multiplayer/index.html');
lobby = replaceOnce(lobby, "name.textContent=m.display_name;", "name.setAttribute('data-no-translate','');name.textContent=m.display_name;", 'preserve lobby display name');
lobby = replaceOnce(lobby, "el('myRole').textContent=", "el('myRole').setAttribute('data-no-translate','');el('myRole').textContent=", 'preserve local lobby identity');
lobby = replaceOnce(lobby, '<script type="module">', '<script type="module">\nimport { lobbyEntryMode } from "../publisher/localize.mjs";', 'lobby localization');
lobby = replaceOnce(lobby, 'current||recoveredRoom||invitationMode||publicSearch.active', 'current||recoveredRoom||(invitationMode&&!pendingPublicTicket)||publicSearch.active', 'resume pending search');
lobby = replaceOnce(lobby, 'Boolean(current)||invitationMode||publicSearch.active', 'Boolean(current)||(invitationMode&&!pendingPublicTicket)||publicSearch.active', 'resume pending search button');
lobby = replaceOnce(lobby, "el('publicMatchEntry').hidden=invitationMode&&!publicPending;", `const selectedMode=lobbyEntryMode({requested:invitationUrl.searchParams.get('mode'),invited:invitationMode,pending:publicPending,recover:invitationUrl.searchParams.get('recover')==='1'});
 el('publicMatchEntry').hidden=selectedMode!=='public'&&selectedMode!=='all';
 el('privateRoomEntry').hidden=selectedMode!=='friends'&&selectedMode!=='all';
 el('seatRecoveryEntry').hidden=selectedMode!=='recover'&&selectedMode!=='all';`, 'focused lobby modes');
lobby = replaceOnce(lobby, /el\('entryHelp'\)\.textContent=invitationMode[\s\S]*?;/, `el('entryHelp').textContent=publicPending?'Resume or cancel your existing search before choosing another mode.':invitationMode
  ? 'You have an invitation. Enter your name and join your friend’s room. Do not create another room.'
  : selectedMode==='public'?'Choose a name and find a match.':selectedMode==='recover'?'Enter your saved private recovery code.':'Create a private room, or paste your friend’s invitation to join theirs.';`, 'focused instructions');
lobby = replaceOnce(lobby, "board.searchParams.set('multiplayerRoom',roomId);", "board.searchParams.set('multiplayerRoom',roomId);\n board.searchParams.set('lang',window.royalPublisherLanguage||'en');", 'retain language on join');
lobby = replaceOnce(lobby, "url.searchParams.set('room',el('inviteCode').textContent);", "url.searchParams.set('room',el('inviteCode').textContent);url.searchParams.delete('lang');url.searchParams.delete('mode');url.searchParams.delete('recover');url.hash='';", 'neutral invitation links');
lobby = replaceOnce(lobby, '</section><label for="name">Player name</label>',
  '</section><section id="privateRoomEntry"><h2>Play with friends / दोस्तों के साथ</h2><label for="name">Player name</label>', 'private room entry');
lobby = replaceOnce(lobby, '<button class="secondary" id="clearInvite" hidden>Clear invitation / create a new room</button>',
  '<button class="secondary" id="clearInvite" hidden>Clear invitation / create a new room</button></section>', 'private room boundary');
lobby = replaceOnce(lobby, '<a id="matchPlaySolo" href="../index.html">Play with AI instead</a>',
  '<a id="matchPlaySolo" href="../bharatiya_vyapari_FINAL%20(2).html?mode=local">Play with AI instead / कंप्यूटर के साथ खेलें</a>', 'AI fallback');
lobby = replaceOnce(lobby, '<a href="../index.html">Return to original game</a>',
  '<a href="../index.html">Main menu / मुख्य मेनू</a>', 'menu return');
lobby = replaceOnce(lobby, '<p id="entryHelp">', '<p id="networkNotice" role="status" hidden style="color:#ffdc9b;border:1px solid #786340;border-radius:10px;padding:10px">Your device reports no internet connection. Reconnect and resume the same search or match. / इंटरनेट कनेक्शन नहीं है।</p><p id="entryHelp">', 'offline notice');
lobby = replaceOnce(lobby, "syncEntryControls();\nfunction status(message,error=false){", `syncEntryControls();
const updateNetworkNotice=()=>{el('networkNotice').hidden=navigator.onLine!==false;};
window.addEventListener('online',updateNetworkNotice);
window.addEventListener('offline',updateNetworkNotice);
updateNetworkNotice();
// Visiting via a mode link is only navigation, never consent or matchmaking.
if(invitationUrl.searchParams.get('recover')!=='1'){
 const target=pendingPublicTicket?'publicMatchEntry':invitationMode?'privateRoomEntry':invitationUrl.searchParams.get('mode')==='friends'?'privateRoomEntry':invitationUrl.searchParams.get('mode')==='public'?'publicMatchEntry':null;
 if(target)requestAnimationFrame(()=>el(target).scrollIntoView({block:'start',behavior:'instant'}));
}
function status(message,error=false){`, 'mode routing');

// Preserve all production paths so the board, recovery and invite links work.
// No migration, server module, credential file or media clip is copied.
const copies = [
  'publisher/board-layout.css', 'publisher/menu.css', 'publisher/menu.mjs', 'publisher/localize.mjs', 'publisher/english-catalog.mjs', 'multiplayer/board-state.mjs',
  'multiplayer/client.js', 'multiplayer/engine.mjs', 'multiplayer/room-config.mjs',
  'multiplayer/presentation-events.mjs', 'multiplayer/manual-dialogue.mjs',
  'multiplayer/seat-recovery.mjs', 'multiplayer/recovery.css',
  'multiplayer/cinematic-state.mjs'
];
const generated = {
  'index.html': src('publisher/index.html'),
  'multiplayer/index.html': lobby,
  'bharatiya_vyapari_FINAL (2).html': html,
  'multiplayer/cinematic.js': ending,
  'multiplayer/cinematic.css': endingCss,
  'multiplayer/board.js': board
};
const files = [...copies, ...Object.keys(generated)];
for (const file of copies) if (!statSync(join(root, file)).isFile()) throw new Error('Missing source ' + file);
const references = /(?:from\s*|import\()\s*(['"])(\.\.?\/[^'"]+)\1|(?:href|src)=["'](\.\.?\/[^"']+)["']/g;
const known = new Set(files.map(file => resolve(out, file)));
for (const file of files.filter(path => /\.(html|mjs|js)$/.test(path))) {
  const content = generated[file] ?? src(file);
  for (const m of content.matchAll(references)) {
    const ref = (m[2] || m[3]).split(/[?#]/, 1)[0];
    if (!known.has(resolve(out, dirname(file), decodeURIComponent(ref)))) throw new Error('Missing local dependency ' + ref + ' in ' + file);
  }
}
mkdirSync(out, { recursive: true });
for (const file of files) {
  const destination = join(out, file);
  mkdirSync(dirname(destination), { recursive: true });
  if (Object.hasOwn(generated, file)) writeFileSync(destination, generated[file]);
  else copyFileSync(join(root, file), destination);
}
function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const absolute = join(dir, entry.name);
    return entry.isDirectory() ? walk(absolute) : [absolute];
  });
}
const actual = walk(out);
if (actual.length !== known.size || actual.some(file => !known.has(file))) throw new Error('Unexpected publishing files.');
console.log('Private solo + AI + multiplayer preview created at ' + out + ' (' + actual.length + ' files).');
console.log('Do not submit until commercial asset and portal-origin review is complete.');



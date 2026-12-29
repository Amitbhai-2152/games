import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { commentaryReplacements } from '../publisher/commentary-source.mjs';

// A private Basic Launch rehearsal, not an authorization to publish.
// Build outside release-site so the established production deploy is unchanged.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.argv[2] || join(root, 'publisher-preview'));
const target = process.argv[3] || 'crazygames';
if (!['crazygames','itch'].includes(target)) throw new Error('Unknown publisher target');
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
html = replaceOnce(html, '</head>', "<!-- Embedded Tailwind CSS 4.1.10 license\nMIT License\n\nCopyright (c) Tailwind Labs, Inc.\n\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\n\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\n\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE.\n-->\n</head>", 'embedded Tailwind MIT notice');
// Decorative fonts/icons must never block starting a local game.
const decorationUrls = [];
html = replaceOnce(html, /<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet">/, (_,url) => { decorationUrls.push(url); return ''; }, 'defer web fonts');
html = replaceOnce(html, /<link rel="stylesheet" href="(https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome\/6\.5\.1\/css\/all\.min\.css)">/, (_,url) => { decorationUrls.push(url); return ''; }, 'defer icon font');
html = replaceOnce(html, '</head>', `<script>
document.addEventListener('DOMContentLoaded', () => {
  const load = () => {
    const urls = ${JSON.stringify(decorationUrls)};
    for (const [index, url] of urls.entries()) {
      const css = document.createElement('link');
      css.rel = 'stylesheet';
      css.href = url;
      if (index === 1) css.addEventListener('load', async () => {
        // Keep readable symbols until the actual icon font is available.
        try {
          if (document.fonts && (await document.fonts.load('900 16px "Font Awesome 6 Free"', '\\uf00d')).length)
            document.documentElement.classList.add('publisher-icons-ready');
        } catch {}
      }, {once:true});
      document.head.append(css);
    }
  };
  if ('requestIdleCallback' in window) requestIdleCallback(load, {timeout:1200});
  else setTimeout(load, 0);
}, {once:true});
</script>
</head>`, 'background decoration loader');
// Basic Launch: the host owns fullscreen. Remove the toolbar action and shortcut.
html = remove(html, /<button id="fullscreenBtn"[^>]*>[\s\S]*?<\/button>/g, 1, 'custom fullscreen control');
html = replaceOnce(html, /        function toggleLaptopFullscreen\(\) \{[\s\S]*?(?=        function toggleLaptopCockpitMode)/, '', 'custom fullscreen API');
html = replaceOnce(html, /            if \(e\.key === 'f' \|\| e\.key === 'F'\) \{[\s\S]*?\n            \}\n/, '', 'fullscreen shortcut');
html = replaceOnce(html, ', [F] फुल-स्क्रीन', '', 'fullscreen shortcut hint');
// Accessible, persistent sound preference; storage failures do not block play.
html = replaceOnce(html, 'let soundEnabled = true;', `let soundEnabled = true;
        try { soundEnabled = localStorage.getItem('royal-publisher-muted') !== '1'; } catch {}
        function updatePublisherSoundUI() {
            const button = document.getElementById('soundToggleBtn');
            const icon = document.getElementById('soundIcon');
            if (button) button.setAttribute('aria-pressed', String(!soundEnabled));
            if (icon) icon.className = soundEnabled ? 'fa-solid fa-volume-high' : 'fa-solid fa-volume-xmark text-rose-400';
            const label = document.getElementById('publisherSoundLabel');
            if (label) label.textContent = publisherText(soundEnabled ? 'ध्वनि चालू' : 'ध्वनि बंद');
        }
        updatePublisherSoundUI();`, 'persistent sound preference');
html = replaceOnce(html, /        function toggleSound\(\) \{[\s\S]*?\n        \}/, `        function toggleSound() {
            soundEnabled = !soundEnabled;
            try { localStorage.setItem('royal-publisher-muted', soundEnabled ? '0' : '1'); } catch {}
            if (!soundEnabled) window.royalMemeAudio?.stop();
            updatePublisherSoundUI();
        }`, 'persist sound toggle');
html = replaceOnce(html, '<button id="soundToggleBtn"', '<button aria-pressed="false" id="soundToggleBtn"', 'sound toggle state');
html = replaceOnce(html, '<i id="soundIcon" class="fa-solid fa-volume-high"></i>', '<i id="soundIcon" class="fa-solid fa-volume-high" aria-hidden="true"></i><span id="publisherSoundLabel">ध्वनि चालू</span>', 'visible sound label');
html = replaceOnce(html, "audioCtx && audioCtx.state === 'suspended'", "audioCtx && ['suspended','interrupted'].includes(audioCtx.state)", 'audio interruption recovery');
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
html = replaceOnce(html, 'window.onload = function () {', "document.addEventListener('DOMContentLoaded', function () {", 'initialize board without waiting for decorative resources');
html = replaceOnce(html, '            initializeGamePersistence();\n        };', '            initializeGamePersistence();\n        }, {once:true});', 'single board startup');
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
// The original ending's mobile fullscreen was for video; the host now owns it.
ending = replaceOnce(ending, /function displayFor\(root\) \{[\s\S]*?(?=function lifecycleFor)/, '', 'ending fullscreen implementation');
ending = replaceOnce(ending, 'createCinematicLifecycle, createMobileCinematicDisplay', 'createCinematicLifecycle', 'ending fullscreen import');
ending = replaceOnce(ending, 'const mobileDisplays = new WeakMap();\n', '', 'ending display state');
ending = replaceOnce(ending, /    <div class="royal-ending-mobile-guide"[\s\S]*?\n    <\/div>\n/, '', 'ending fullscreen controls');
ending = replaceOnce(ending, /  root\.querySelector\('\[data-action="fullscreen"\]'\)\.onclick = \(\) => \{[\s\S]*?\n  \};\n/, '', 'ending fullscreen event');
ending = replaceOnce(ending, '    void displayFor(root).requestFromGesture();\n', '', 'ending play gesture fullscreen');
ending = replaceOnce(ending, '  if (restoreDisplay) void displayFor(root).restore({ keepFallback: true });\n', '', 'ending skip fullscreen');
ending = replaceOnce(ending, '    void displayFor(root).restore();\n', '', 'ending results fullscreen');
ending = replaceOnce(ending, '    void displayFor(root).restore().catch(() => {});\n', '', 'ending menu fullscreen');
ending = replaceOnce(ending, '  void displayFor(root).enter();\n', '', 'ending automatic fullscreen');
const endingCss = src('multiplayer/cinematic.css') + '\n.royal-ending-credit{font-style:normal;font-size:clamp(1rem,2.6vw,1.4rem);color:#e5ca89}.royal-ending-credit strong{color:#fff0c0;letter-spacing:.06em;font-weight:700}\n';
if (/game-ending\.mp4|downloadCinematicAsset|createCinematicPlayback|YOU ARE NOT READY FOR THIS/.test(ending)) throw new Error('Removed intro or video references remain.');
if (/src="\.\/multiplayer\/meme-audio\.mjs"|data-open-meme-panel\s+aria/.test(html)) throw new Error('Commerce preview still includes a disabled feature reference.');

// Commercial-only navigation. Keep all invitation, pending-ticket and recovery
// handlers intact; route hints never start a search or claim a seat.
let lobby = src('multiplayer/index.html');
// A concise, non-blocking disclosure before the online forms.
lobby = replaceOnce(lobby, '<p id="entryHelp">', `<details id="publisherPrivacy" data-no-translate style="margin:12px 0;color:#f7e5bd;font-size:13px;line-height:1.5">
<summary style="cursor:pointer;min-height:32px"><span lang="en">Online privacy</span><span lang="hi">ऑनलाइन गोपनीयता</span></summary>
<p lang="en">Online play uses Supabase anonymous authentication and stores your nickname, room membership and match activity. Your nickname is visible to other players in your room. Cloudflare Turnstile helps prevent automated abuse. Use a nickname, not personal details, and keep your recovery code private. Solo play does not require signing in.</p>
<p lang="hi">ऑनलाइन खेल में Supabase गुमनाम प्रमाणीकरण, उपनाम, कमरे की सदस्यता और मैच की गतिविधि सहेजता है। कमरे के अन्य खिलाड़ी आपका उपनाम देख सकते हैं। Cloudflare Turnstile बॉट से सुरक्षा में मदद करता है। निजी जानकारी के बजाय उपनाम दें और रिकवरी कोड गोपनीय रखें। अकेले खेलने के लिए साइन इन आवश्यक नहीं है।</p>
</details><style>html[lang=en] #publisherPrivacy [lang=hi],html[lang=hi] #publisherPrivacy [lang=en]{display:none}</style><p id="entryHelp">`, 'online data notice');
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

// itch.io embeds the game on a hosted iframe URL, which is not the public
// project page. A room code is portable; avoid copying the iframe URL.
if(target==='itch'){
  lobby=replaceOnce(lobby,'<button id="copy">Copy invitation link</button>',`<label id="itchInviteLabel" for="itchInviteCode" data-no-translate>Room code</label><input id="itchInviteCode" readonly autocomplete="off" spellcheck="false" aria-describedby="itchInviteHelp" data-no-translate><p id="itchInviteHelp" data-no-translate>Share this code privately with friends. They can open the same game page and choose Play with friends.</p><button id="copy" data-no-translate>Copy room code</button>`,'itch room code control');
  lobby=replaceOnce(lobby,"  el('copy').hidden=r.public_match===true;",`  el('copy').hidden=r.public_match===true;
  const hi=document.documentElement.lang==='hi';
  el('itchInviteLabel').textContent=hi?'कमरे का कोड':'Room code';
  el('itchInviteHelp').textContent=hi?'दोस्तों को यह कोड निजी तौर पर भेजें। वे उसी गेम पेज में दोस्तों के साथ खेलें चुनें।':'Share this code privately with friends. They can open the same game page and choose Play with friends.';
  el('copy').textContent=hi?'कोड कॉपी करें':'Copy room code';
  for(const id of ['itchInviteCode','itchInviteLabel','itchInviteHelp'])el(id).hidden=r.public_match===true;
  el('itchInviteCode').value=r.public_match?'':r.code.toUpperCase();`,'itch room code refresh');
  lobby=replaceOnce(lobby,/el\('copy'\)\.onclick=async\(\)=>\{if\(lastRoom\?\.public_match\)return;[^\n]+/, `el('copy').onclick=async()=>{
    if(!lastRoom||lastRoom.public_match)return;
    const field=el('itchInviteCode'),code=field.value;
    if(!/^[A-F0-9]{32}$/.test(code))return;
    const hi=document.documentElement.lang==='hi';
    try{await navigator.clipboard.writeText(code);status(hi?'कोड कॉपी हो गया।':'Room code copied.');return;}catch{}
    if(field.value!==code||lastRoom?.public_match)return;
    if(selectRecoveryCode(field)){
      try{if(document.execCommand('copy')===true){status(hi?'कोड कॉपी हो गया।':'Room code copied.');return;}}catch{}
    }
    status(hi?'कोड चुनें और कॉपी करें।':'Select and copy the room code manually.');
  };`,'itch clipboard fallbacks');
}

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



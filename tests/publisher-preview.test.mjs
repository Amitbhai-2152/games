import test from 'node:test';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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
    assert.deepEqual(readdirSync(out).sort(), [boardName, 'index.html', 'multiplayer', 'publisher'].sort());
    assert.equal(readdirSync(join(out, 'multiplayer')).length, 13);
    assert.deepEqual(readdirSync(join(out, 'publisher')).sort(), ['board-layout.css','english-catalog.mjs','localize.mjs','menu.css','menu.mjs']);
    const menu=read('index.html'), lobby=read('multiplayer/index.html');
    assert.doesNotMatch(menu, /http-equiv="refresh"/);
    assert.match(menu,/href="\.\/multiplayer\/index\.html\?mode=public#publicMatchEntry"/);
    assert.match(menu,/href="\.\/multiplayer\/index\.html\?mode=friends#privateRoomEntry"/);
    assert.match(menu,/href="\.\/bharatiya_vyapari_FINAL%20\(2\)\.html\?mode=local"/);
    assert.match(menu,/href="\.\/multiplayer\/index\.html\?recover=1"/);
    assert.match(lobby,/id="privateRoomEntry"/);
    assert.match(lobby,/pendingPublicTicket\?'publicMatchEntry':invitationMode\?'privateRoomEntry'/);
    assert.match(lobby,/id="matchPlaySolo" href="\.\.\/bharatiya_vyapari_FINAL%20\(2\)\.html\?mode=local"/);
    assert.match(lobby,/navigator\.onLine!==false/);
    assert.doesNotMatch(readFileSync(join(root,'index.html'),'utf8'),/id="openGuide"/);
    execFileSync(process.execPath,['--check',join(out,'publisher/menu.mjs')]);
    const html = read(boardName);
    assert.match(html, /id="multiplayerEntryBtn"/);
    assert.match(html, /src="\.\/publisher\/localize\.mjs"/);
    assert.match(lobby, /selectedMode!=='public'&&selectedMode!=='all'/);
    assert.match(lobby, /selectedMode!=='friends'&&selectedMode!=='all'/);
    assert.match(lobby, /selectedMode!=='recover'&&selectedMode!=='all'/);
    assert.match(html, /async function initializeGamePersistence\(\) \{[\s\S]*?openSetupModal\(\);/);
    assert.match(html, /showResumeGamePrompt\(record\)/);
    assert.equal(read('multiplayer/engine.mjs'),readFileSync(join(root,'multiplayer/engine.mjs'),'utf8'));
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


test('beginner tutorial explains both choices without touching match state', async () => {
  const {guideState,supportedLanguage,routes}=await import('../publisher/menu.mjs');
  assert.equal(supportedLanguage('es'),'en');
  for(const lang of ['hi','en']){
    assert.equal(guideState(-5,null,lang).index,0);
    assert.equal(guideState(900,null,lang).last,true);
    const first=guideState(0,null,lang);
    assert.equal(first.canNext,true);assert.equal(first.total,11);
    const practice=guideState(1,null,lang);
    assert.equal(practice.practice,true);
    assert.equal(practice.canNext,false);
    assert.equal(guideState(1,'invalid',lang).canNext,false);
    const buy=guideState(1,'buy',lang),pass=guideState(1,'pass',lang);
    assert.equal(buy.canNext,true);assert.equal(pass.canNext,true);
    assert.match(buy.feedback,/13,000/);
    assert.notEqual(buy.feedback,pass.feedback);
    assert.equal(guideState(4,'buy',lang).feedback,'');
  }
  assert.notEqual(guideState(0,null,'hi').title,guideState(0,null,'en').title);
  assert.match(routes.recover,/recover=1/);
  assert.match(routes.offline,/bharatiya_vyapari_FINAL/);
});


test('English is the default; explicit choice is persistent and existing activity outranks navigation', async()=>{
 const {readLanguage,LANGUAGE_KEY,lobbyEntryMode,englishText}=await import('../publisher/localize.mjs');
 assert.equal(readLanguage(null),'en');
 const storage={getItem:key=>key===LANGUAGE_KEY?'hi':null};
 assert.equal(readLanguage(storage),'hi');
 assert.equal(readLanguage(storage,'?lang=en'),'en');
 assert.equal(readLanguage(storage,'?lang=invalid'),'hi');
 assert.equal(lobbyEntryMode({requested:'public'}),'public');
 assert.equal(lobbyEntryMode({requested:'friends'}),'friends');
 assert.equal(lobbyEntryMode({requested:'public',invited:true}),'friends');
 assert.equal(lobbyEntryMode({requested:'friends',pending:true}),'public');
 assert.equal(lobbyEntryMode({recover:true,invited:true}),'friends');
 assert.equal(lobbyEntryMode({recover:true}),'recover');
 assert.equal(lobbyEntryMode({}),'all');
 assert.equal(englishText('राउंड 5 • मुंबई • पासा फेंकें'),'Round 5 • Mumbai • Roll dice');
 assert.equal(englishText('₹15,000'),'₹15,000');
 assert.equal(englishText('Amit Raj'),'Amit Raj');
});

test('commercial board presents every public commentary event and all six reactions in selected language', async()=>{
 const temp=mkdtempSync(join(tmpdir(),'royal-commentary-')),out=join(temp,'site');
 try{
  execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),out]);
  const html=readFileSync(join(out,'bharatiya_vyapari_FINAL (2).html'),'utf8');
  const {englishText}=await import('../publisher/localize.mjs');
  assert.match(html,/id="publisher-simplified-finance"/);
  assert.match(html,/button\[onclick="openFairnessModal\(\)"\],button\[onclick="openLedgerModal\(\)"\],#victoryLedgerButton\{display:none!important\}/);
  for(const id of ['ledgerModal','fairnessModal','rbiAuditModal','rbiWorkoutModal'])assert.ok(html.includes('id="'+id+'"'));
  assert.match(html,/function recordLedgerEntry\(/);
  const commentary=html.slice(html.indexOf('window.royalPlayMultiplayerPresentation = function'),html.indexOf('window.royalAnimateMultiplayerMovement = async'));
  const taunts=html.match(/const HINDI_TAUNTS = \[.*?\n        \];/s)[0];
  const reaction=html.slice(html.indexOf('function triggerTauntReaction('),html.indexOf('function renderPowerCardsPanel('));
  const power=html.slice(html.indexOf('function renderPowerCardsPanel('),html.indexOf('function activatePowerCard('));
  const cardCatalog=html.slice(html.indexOf('const POWER_CARDS_CATALOG ='),html.indexOf('const HINDI_TAUNTS ='));
  const world=html.slice(html.indexOf('const WORLD_EVENTS_POOL'),html.indexOf('let setupConfig'));
  for(const [,value] of world.matchAll(/(?:name|desc):\s*'([^']+)'/g)){
   assert.doesNotMatch(englishText(value),/[\u0900-\u097f]/u,value);
  }
  const events=[
   {type:'roll',d1:2,d2:4},{type:'movement',to:1},{type:'auction-start',spaceId:1},
   {type:'auction-result',spaceId:1,winnerIndex:0,winningBid:1234},{type:'auction-result',spaceId:1,winnerIndex:null},
   {type:'jail'},{type:'bankruptcy'},{type:'debt'},{type:'world-event'},{type:'victory'},
   ...['property-purchase','rent','construction','mortgage','jail','rbi','jackpot','card','cashflow'].map(category=>({type:'ledger',category,delta:-1234,spaceId:1}))
  ].map((e,id)=>({id,playerIndex:0,...e}));
  for(const lang of ['en','hi']){
   const logs=[],bubbles=[],cards=[];
   const el=()=>({className:'',classList:{add(){},contains(){return false;}},style:{setProperty(){}},appendChild(){},remove(){},innerHTML:'',textContent:''});
   const container={...el(),appendChild(c){cards.push(c.innerHTML);}};
   const layer={...el(),appendChild(c){if(c.innerHTML)bubbles.push(c.innerHTML);}};
   const noop=()=>{},player={name:'Amit & Raj',powerCards:[{type:'RENT_SHIELD',used:false},{type:'IT_RAID',used:true}]};
   const context=vm.createContext({
    window:{royalPublisherLanguage:lang},publisherText:lang==='en'?englishText:x=>x,
    gameState:{currentPlayerIndex:0,players:[player],phase:'PRE_ROLL',activeWorldEvent:{name:'Monsoon'}},
    BOARD_SPACES:[{}, {name:'मुंबई'}],multiplayerPresentationSeen:new Set(),
    escapeBroadcastText:x=>String(x).replaceAll('&','&amp;'),formatRupee:x=>'₹'+x,
    addLog:x=>logs.push(x),triggerAutomaticTaunt:noop,showCenterScreenBanner:noop,sfxBuild:noop,sfxJail:noop,sfxWorldEventAlert:noop,sfxPowerCard:noop,sfxCash:noop,sfxPay:noop,
    ensureAudio:noop,sfxTaunt:noop,setTimeout:noop,document:{body:el(),createElement:el,getElementById:id=>id==='floatingTauntLayer'?layer:id==='playerPowerCardsContainer'?container:el()}
   });
   vm.runInContext(taunts+'\n'+cardCatalog+'\n'+commentary+'\n'+reaction+'\n'+power,context);
   context.window.royalPlayMultiplayerPresentation(events);
   assert.equal(logs.length,events.length);
   if(lang==='en'){
    assert.match(logs[0],/Amit &amp; Raj rolled 2 \+ 4 = 6/);
    assert.match(logs[3],/Mumbai for ₹1234/);
    assert.ok(logs.every(x=>!/[\u0900-\u097f]/u.test(x)),logs.join('\n'));
   }else assert.match(logs[0],/पासा फेंका/);
   for(let id=0;id<6;id++)context.triggerTauntReaction(id);
   assert.equal(bubbles.length,6);
   if(lang==='en')assert.ok(bubbles.every(x=>!/[\u0900-\u097f]/u.test(x)),bubbles.join('\n'));
   else assert.match(bubbles[0],/पैसा ही पैसा होगा/);
   context.renderPowerCardsPanel();
   assert.equal(cards.length,2);
   assert.match(cards[0],lang==='en'?/Activate ⚡/:/चलाएं ⚡/);
  }
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('commercial purchase ticket keeps original actions and adds keyboard-scrollable content', () => {
 const temp=mkdtempSync(join(tmpdir(),'royal-purchase-')),out=join(temp,'site');
 try{
  execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),out]);
  const html=readFileSync(join(out,'bharatiya_vyapari_FINAL (2).html'),'utf8');
  const css=readFileSync(join(out,'publisher/board-layout.css'),'utf8');
  assert.match(html,/href="\.\/publisher\/board-layout\.css"/);
  for(const id of ['rightPanelSection','spotlightBody','deedModalContent'])assert.ok(html.includes('tabindex="0" id="'+id+'"'));
  for(const id of ['publisherPropertyTicket','publisherPropertyTicketContent','publisherDeedContent'])assert.equal(html.split('id="'+id+'"').length,2);
  assert.match(css,/@media \(min-width: 1024px\)/);
  assert.match(css,/#spotlightBody \{[\s\S]*?overflow-y: auto/);
  assert.match(css,/#spotlightHeader, #spotlightActionArea \{ flex: 0 0 auto; \}/);
  const original=readFileSync(join(root,'bharatiya_vyapari_FINAL (2).html'),'utf8');
  const actions=source=>source.slice(source.indexOf('function getPropertyActionButtonsHTML('),source.indexOf('function renderSpotlightSpace('));
  assert.equal(actions(html),actions(original));
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('Basic Launch bundle passes file, host, size and commercial-only fullscreen checks', async () => {
 const {auditPublisherBundle}=await import('../scripts/check-publisher-release.mjs');
 const temp=mkdtempSync(join(tmpdir(),'royal-release-')),out=join(temp,'site');
 try {
  execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),out]);
  const report=auditPublisherBundle(out);
  assert.equal(report.status,'PASS');assert.equal(report.fileCount,20);assert.ok(report.bytes<20_000_000);
  const html=readFileSync(join(out,'bharatiya_vyapari_FINAL (2).html'),'utf8');
  assert.doesNotMatch(html,/id="fullscreenBtn"|toggleLaptopFullscreen\(|requestFullscreen\(/);
  const ending=readFileSync(join(out,'multiplayer/cinematic.js'),'utf8');
  assert.doesNotMatch(ending,/displayFor\(|data-action="fullscreen"/);
  const lobby=readFileSync(join(out,'multiplayer/index.html'),'utf8');
  assert.match(lobby,/id="publisherPrivacy"/);
  assert.match(lobby,/Supabase anonymous authentication/);
  assert.match(lobby,/keep your recovery code private/);
  // Run the generated sound preference implementation, without game mechanics.
  const audio=html.slice(html.indexOf('let soundEnabled = true;'),html.indexOf('window.royalCanSendMemeAudio'));
  const toggle=html.match(/function toggleSound\(\) \{[\s\S]*?\n        \}/)[0];
  const map=new Map([['royal-publisher-muted','1']]);
  const button={setAttribute(key,value){this[key]=value}},icon={},label={};
  const context=vm.createContext({window:{},publisherText:x=>x,localStorage:{getItem:key=>map.get(key),setItem:(key,val)=>map.set(key,val)},document:{getElementById:id=>({soundToggleBtn:button,soundIcon:icon,publisherSoundLabel:label})[id]}});
  vm.runInContext(audio+'\n'+toggle,context);
  assert.equal(button['aria-pressed'],'true');
  context.toggleSound();assert.equal(map.get('royal-publisher-muted'),'0');assert.equal(button['aria-pressed'],'false');
  context.toggleSound();assert.equal(map.get('royal-publisher-muted'),'1');assert.equal(button['aria-pressed'],'true');
  const english=await import('../publisher/localize.mjs');
  assert.equal(english.englishText('ध्वनि बंद'),'Sound off');
  assert.equal(english.englishText('ध्वनि चालू'),'Sound on');
  writeFileSync(join(out,'unverified.mp3'),'test');
  assert.throws(()=>auditPublisherBundle(out),/unapproved files/);
  rmSync(join(out,'unverified.mp3'));
  const client=join(out,'multiplayer/client.js'),original=readFileSync(client,'utf8');
  writeFileSync(client,original+'\n// https://unexpected.example/asset');
  assert.throws(()=>auditPublisherBundle(out),/Unreviewed external host/);
  writeFileSync(client,original+'\n// rbpplsyftqzojpvloezz');
  assert.throws(()=>auditPublisherBundle(out),/Production reference/);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('local startup does not wait for third-party decorative fonts', () => {
 const temp=mkdtempSync(join(tmpdir(),'royal-nonblocking-')),out=join(temp,'site');
 try {
  execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),out]);
  const html=readFileSync(join(out,'bharatiya_vyapari_FINAL (2).html'),'utf8');
  const css=readFileSync(join(out,'publisher/board-layout.css'),'utf8');
  assert.doesNotMatch(html,/<link[^>]+(?:fonts\.googleapis\.com\/css2|cdnjs\.cloudflare\.com\/ajax\/libs\/font-awesome)/);
  assert.match(html,/requestIdleCallback\(load, \{timeout:1200\}\)/);
  assert.match(html,/document\.fonts\.load\(/);
  assert.match(html,/document\.addEventListener\('DOMContentLoaded', function \(\) \{[\s\S]*?ensureInitialBoardShell\(\)/);
  assert.doesNotMatch(html,/window\.onload = function/);
  assert.match(html,/Copyright \(c\) Tailwind Labs, Inc\./);
  assert.match(html,/THE SOFTWARE IS PROVIDED "AS IS"/);
  assert.match(css,/html:not\(\.publisher-icons-ready\) i\.fa-solid::before/);
  assert.match(readFileSync(join(root,'bharatiya_vyapari_FINAL (2).html'),'utf8'),/window\.onload = function/);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

test('itch target changes only sharing UI, not the default publisher or game assets', () => {
 const temp=mkdtempSync(join(tmpdir(),'royal-itch-')),standard=join(temp,'standard'),itch=join(temp,'itch');
 try{
  for(const [out,target] of [[standard,'crazygames'],[itch,'itch']]){
   execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),out,target]);
   execFileSync(process.execPath,[join(root,'scripts/check-publisher-release.mjs'),out]);
  }
  const files=path=>readdirSync(path,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()).map(d=>resolve(d.parentPath,d.name).slice(path.length+1)).sort();
  assert.deepEqual(files(itch),files(standard));
  for(const file of files(itch))if(file!==join('multiplayer','index.html'))assert.deepEqual(readFileSync(join(itch,file)),readFileSync(join(standard,file)),file);
  const lobby=readFileSync(join(itch,'multiplayer/index.html'),'utf8');
  assert.match(lobby,/id="itchInviteCode" readonly/);
  assert.match(lobby,/navigator\.clipboard\.writeText\(code\)/);
  assert.match(lobby,/selectRecoveryCode\(field\)/);
  assert.match(lobby,/r\.public_match\?'':r\.code\.toUpperCase\(\)/);
  assert.doesNotMatch(readFileSync(join(standard,'multiplayer/index.html'),'utf8'),/itchInviteCode/);
 }finally{rmSync(temp,{recursive:true,force:true});}
});

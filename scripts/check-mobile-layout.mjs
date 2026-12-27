// Local fixture-only Chromium geometry checks (no authentication or live API requests).
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { createMatch, applyAction, buildPlayerView } from '../multiplayer/engine.mjs';
import { mapPlayerView } from '../multiplayer/board-state.mjs';
import { buildControllerViews, createRecoveryCode } from '../multiplayer/seat-recovery.mjs';

const executable = [process.env.CHROME_BIN, 'google-chrome', 'chromium', 'chromium-browser']
  .filter(Boolean).find(name => spawnSync(name, ['--version'], {stdio:'ignore'}).status === 0);
assert(executable, 'Chrome/Chromium required for rendered mobile checks (set CHROME_BIN)');
const root = resolve('release-site');
const profile = await mkdtemp(join(tmpdir(), 'royal-mobile-'));
let recoveryFixtureMode=false;
const recoveryRoom='10000000-0000-4000-8000-000000000004';
const original='10000000-0000-4000-8000-000000000002';
const replacement='10000000-0000-4000-8000-000000000003';
const recoveryHost='10000000-0000-4000-8000-000000000001';
const recoveringState=createMatch({memberIds:[recoveryHost,original],hostId:recoveryHost,names:['Host','Recovered player'],rng:()=>.2});
recoveringState.currentPlayerIndex=1;recoveringState.phase='PRE_ROLL';
const recoveredView=buildControllerViews(recoveringState,[{user_id:recoveryHost},{user_id:replacement,seat_player_id:original}],buildPlayerView)[1].view;
const recoveryMock=`
import {parseRecoveryCode} from './seat-recovery.mjs';
const row=${JSON.stringify({revision:recoveringState.revision,view_state:recoveredView})};
window.recoveryFixtureCalls=[];
export async function recoverPlayerSeat(old,next){
 window.recoveryFixtureCalls.push({old,next});
 if(window.recoveryFixtureCalls.length===1)throw new Error('Simulated connection interruption');
 return {roomId:parseRecoveryCode(old).roomId,recovered:true};
}
export async function registerRecoveryCode(code){window.recoveryFixtureCalls.push({code});if(!sessionStorage.getItem('fixture-registration-failed')){sessionStorage.setItem('fixture-registration-failed','1');throw new Error('Simulated registration interruption');}return {registered:true};}
export async function readSeatRoster(){return {hostId:'${recoveryHost}',status:'IN_MATCH',members:[{user_id:'${recoveryHost}',display_name:'Host',connected:true,last_seen_at:new Date().toISOString(),seat:0},{user_id:'${replacement}',seat_player_id:'${original}',display_name:'Guest',connected:true,last_seen_at:new Date().toISOString(),seat:1}]};}
export async function getCurrentUserId(){if(location.search.includes('missingSession=1'))throw new Error('No stored session');return '${replacement}';}
export async function readPlayerView(){return row;}
export async function heartbeat(){}
export async function subscribeToPlayerView(room,onChange,onStatus){onStatus('SUBSCRIBED');return ()=>{};}
export async function advanceAiTurn(){}
export async function readMatchHistoryPage(){return [];}
export async function readAuctionClock(){return Date.now();}
export async function requestTemporaryAi(){}
export async function resumeHumanSeat(){}
export async function sendManualDialogue(){}
export async function submitMatchAction(){}
export async function createRoom(){};export async function joinRoom(){};export async function readRoom(){};export async function setReady(){};export async function setRoomConfig(){};export async function leaveRoom(){};export async function startMatch(){};export function subscribeToRoom(){return ()=>{};}
`;
const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === '/multiplayer/client.js' && recoveryFixtureMode) {
      res.writeHead(200, {'Content-Type':'text/javascript'});
      return res.end(recoveryMock);
    }
    if (pathname === '/multiplayer/board.js' && !recoveryFixtureMode) {
      res.writeHead(200, {'Content-Type':'text/javascript'});
      return res.end('window.__royalMultiplayerActive = true;');
    }
    const file = resolve(root, '.' + pathname);
    if (!file.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
    // No media payload is necessary for geometry testing.
    if (!['.html','.js','.mjs','.css'].includes(extname(file))) { res.writeHead(404); return res.end(); }
    const content = await readFile(file);
    res.writeHead(200, {'Content-Type': {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript'}[extname(file)]});
    res.end(content);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const url = 'http://127.0.0.1:' + server.address().port;
const chrome = spawn(executable, ['--headless=new','--no-sandbox','--disable-dev-shm-usage',
  '--disable-background-networking','--no-first-run','--no-default-browser-check','--mute-audio',
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost',
  '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],
  {stdio:'ignore'});
const delay = ms => new Promise(r=>setTimeout(r,ms));
const sockets=[];
async function eventually(fn, message, attempts=100) {
  for (let i=0;i<attempts;i++) { try { const result=await fn(); if(result) return result; } catch {} await delay(100); }
  throw new Error(message);
}
async function connect(wsUrl) {
  const ws=new WebSocket(wsUrl); sockets.push(ws);
  const pending=new Map(); let serial=0;
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  ws.addEventListener('message',e=>{
    const result=JSON.parse(e.data);
    const task=pending.get(result.id);if(!task)return;
    pending.delete(result.id);clearTimeout(task.timer);
    if(result.error) task.reject(new Error(JSON.stringify(result.error)));else task.resolve(result.result);
  });
  return (method,params={})=>new Promise((resolve,reject)=>{
    const id=++serial; const timer=setTimeout(()=>{pending.delete(id);reject(new Error(method+' timed out'));},15000);
    pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));
  });
}
try {
  const port = await eventually(async()=>Number((await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]),'Chrome did not start');
  const ids=Array.from({length:8},(_,i)=>'fixture-'+i);
  const state=createMatch({memberIds:ids,hostId:ids[0],names:['अमित राज बहुत लंबा नाम','दूसरा खिलाड़ी बहुत लंबा नाम',...ids.slice(2)],startingCash:40000,rng:()=>.5});
  state.currentPlayerIndex=0;state.phase='ACTION_DECISION';state.players[0].position=1;
  state.players[0].cash=123456789;
  const fixture=mapPlayerView(buildPlayerView(state,ids[0]),ids[0]);
  for (const [width,height,compact] of [[320,568,true],[360,640,true],[390,844,true],[412,915,true],[768,1024,false],[844,390,true],[1440,900,false]]) {
    const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
    const call=await connect(target.webSocketDebuggerUrl);
    await call('Network.enable');
    await call('Network.setBlockedURLs',{urls:['https://*','http://fonts.googleapis.com/*','http://cdnjs.cloudflare.com/*']});
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1024});
    await call('Emulation.setTouchEmulationEnabled',{enabled:width<1024,maxTouchPoints:5});
    const evaluate=async expression=>{
      const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    await call('Page.navigate',{url:url+'/bharatiya_vyapari_FINAL%20(2).html?multiplayerRoom=fixture'});
    await eventually(()=>evaluate("document.readyState === 'complete' && !!document.getElementById('tile_39') && typeof window.royalStartMultiplayerBoard === 'function'"),'Game did not render');
    await evaluate(`window.__royalAuthoritativeRoomId='fixture';window.__royalMultiplayerActive=true;window.royalStartMultiplayerBoard(${JSON.stringify(fixture)});true`);
    await delay(250);
    const metrics=await evaluate(`(()=>{
      const el=id=>document.getElementById(id);
      const box=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom,right:r.right}};
      return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,compact:isRoyalCompactMultiplayer(),
        board:box(el('physicalBoardWrapper')), dock:box(el('mobileActionDock')), nav:box(el('mobileQuickNav')),
        fields:['mobileOwnName','mobileOwnCash','mobileCurrentTurn','worldEventTitle','worldEventDesc'].map(id=>({id,w:el(id).clientWidth,sw:el(id).scrollWidth})),
        actionParents:el('centerActionButtons').parentElement.id,decision:el('mobileDecisionLabel').textContent};
    })()`);
    const msg=width+'×'+height;
    assert.equal(metrics.compact,compact,msg);
    if (compact) {
      assert(metrics.scrollWidth<=width+2,msg+' page overflow '+JSON.stringify(metrics));
      assert(metrics.board.x>=-2 && metrics.board.right<=width+2,msg+' board outside viewport');
      assert(metrics.dock.h>0 && metrics.nav.h>0 && metrics.dock.bottom<=metrics.nav.y+2,msg+' overlapping action dock/navigation');
      assert.equal(metrics.actionParents,'mobileActionDock',msg);
      assert(fixture.phase==='ACTION_DECISION' && metrics.decision.length>0,msg+' missing decision property');
      for(const f of metrics.fields) assert(f.sw<=f.w+2,msg+' clipped '+JSON.stringify(f));
      for(const view of ['players','properties','gadgets','broadcast','more']) {
        const result=await evaluate(`(()=>{royalMobileNavigate(${JSON.stringify(view)});
          return [...document.querySelectorAll('[data-royal-drawer]')].filter(e=>e.getBoundingClientRect().height>0).map(e=>e.dataset.royalDrawer)})()`);
        assert(result.length>0 && result.every(name=>name===view),msg+' wrong drawer '+view+': '+result);
      }
      await evaluate("royalMobileNavigate('close');royalToggleBoardZoom();true");
      const zoom=await evaluate(`(()=>{let s=document.querySelector('#centerBoardSection .board-perspective-stage');return [s.scrollWidth,s.clientWidth,document.documentElement.scrollWidth,document.getElementById('royalBoardZoom').getAttribute('aria-pressed')]})()`);
      assert(zoom[0]>zoom[1] && zoom[2]<=width+2 && zoom[3]==='true',msg+' board zoom should scroll locally: '+zoom);
      await evaluate("royalToggleBoardZoom(false);openDeedModal(1);true");
      const deed=await evaluate(`(()=>{let e=document.querySelector('#deedModal > div');let r=e.getBoundingClientRect();return [r.left,r.right,r.top,r.bottom,innerHeight]})()`);
      assert(deed[0]>=-1&&deed[1]<=width+1&&deed[2]>=-1&&deed[3]<=height+1,msg+' deed outside viewport: '+deed);
      await evaluate("closeDeedModal();document.getElementById('memeAudioOpen').click();true");
      const meme=await evaluate(`(()=>{let e=document.getElementById('memeAudioPanel'),r=e.getBoundingClientRect();return [e.open,r.left,r.right,r.top,r.bottom]})()`);
      assert(meme[0]&&meme[1]>=-1&&meme[2]<=width+1&&meme[3]>=-1&&meme[4]<=height+1,msg+' meme outside viewport: '+meme);
    } else {
      assert.notEqual(metrics.actionParents,'mobileActionDock',msg+' desktop action relocation');
      assert(metrics.board.w>0,msg+' board hidden');
    }
    console.log('PASS rendered '+msg+' compact='+compact);
    if (width===390 || width===1440) {
      // Exercise the actual browser DOM and cinematic, not a stubbed victory
      // renderer. On mobile both players default; on desktop one survives.
      let endState=createMatch({memberIds:ids,hostId:ids[0],progressiveElimination:true,rng:()=>.5});
      endState.round=4;endState.currentPlayerIndex=1;endState.phase='POST_ROLL';
      endState.players.forEach((p,i)=>{p.bankrupt=i>1;p.cash=0;p.rescueUsed=true;});
      endState.players[1].rescueUsed=width===1440?false:true;
      const act=(actorId,actionType)=>{endState=applyAction(endState,{actionId:crypto.randomUUID(),actorId,actionType,payload:{expectedRevision:endState.revision}}).state;};
      act(ids[1],'END_TURN');
      act(ids[0],'DECLARE_RBI_INSOLVENCY');
      assert.equal(endState.phase,'RBI_WORKOUT',msg+' last audit still unresolved');
      const render=async()=>evaluate(`window.__royalAuthoritativeRoomId='ending-fixture-${width}';window.royalStartMultiplayerBoard(${JSON.stringify(mapPlayerView(buildPlayerView(endState,ids[1]),ids[1]))});true`);
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
      await evaluate("window.royalMemeAudio?.closePanel?.();true");
      await eventually(()=>evaluate("typeof window.royalPlayEnding==='function'"),'Cinematic module did not load');
      await render();
      assert.equal(await evaluate("!document.getElementById('rbiWorkoutModal').classList.contains('hidden')"),true,msg+' last audit modal missing');
      assert.equal(await evaluate("window.__royalCinematicActive===true"),false,msg+' premature ending');
      if(width===1440){act(ids[1],'USE_RESCUE_LOAN');await render();act(ids[1],'PAY_RBI_LICENSE');}
      else act(ids[1],'DECLARE_RBI_INSOLVENCY');
      assert.equal(endState.phase,'GAME_OVER');
      await render();
      await eventually(()=>evaluate("window.__royalCinematicActive===true && document.getElementById('royalEnding')?.dataset.stage==='video'"),'Final cinematic did not reach video');
      // This fixture server deliberately does not serve MP4 media. The
      // explicit skip path must remain usable even when media is unavailable.
      await evaluate("document.querySelector('#royalEnding [data-action=skip]').click();true");
      await eventually(()=>evaluate("document.getElementById('royalEnding')?.dataset.stage==='closing'"),'Closing screen not available');
      assert.equal(await evaluate("document.querySelector('#royalEnding [data-scene=closing] h1').textContent"),'THE END');
      await evaluate("document.querySelector('#royalEnding [data-action=results]').click();true");
      const result=await evaluate("({result:document.getElementById('victoryModal').dataset.result,hidden:document.getElementById('victoryModal').classList.contains('hidden'),workout:document.getElementById('rbiWorkoutModal').classList.contains('hidden'),active:window.__royalCinematicActive})");
      assert.deepEqual(result,{result:width===390?'draw':'champion',hidden:false,workout:true,active:false});
      await render();
      assert.equal(await evaluate("window.__royalCinematicActive===true"),false,msg+' replay on repeated final view');
      console.log('PASS rendered terminal audit, cinematic fallback and final results '+msg);
    }
    await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id).catch(()=>{});
  }
  // Real lobby/board modules with a synthetic authenticated transport. Never
  // connect CI to production or use actual recovery secrets.
  recoveryFixtureMode=true;
  for(const [width,height] of [[320,568],[390,844],[844,390],[1440,900]]) {
    const target=await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json();
    const call=await connect(target.webSocketDebuggerUrl);
    await call('Network.enable');
    await call('Network.setBlockedURLs',{urls:['https://*']});
    await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<1024});
    await call('Emulation.setTouchEmulationEnabled',{enabled:width<1024,maxTouchPoints:5});
    const evaluate=async expression=>{
      const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
      return r.result.value;
    };
    const boardUrl=url+'/bharatiya_vyapari_FINAL%20(2).html?multiplayerRoom='+recoveryRoom;
    await call('Page.navigate',{url:boardUrl+'&missingSession=1'});
    await eventually(()=>evaluate("document.getElementById('royalRecoverWithCode')?.hidden===false"),'Missing session has no recovery shortcut');
    const link=await evaluate("document.getElementById('royalRecoverWithCode').href");
    assert.equal(new URL(link).search,'?recover=1');
    await evaluate("document.getElementById('royalRecoverWithCode').click();true");
    await eventually(()=>evaluate("location.pathname.endsWith('/multiplayer/index.html') && document.getElementById('seatRecoveryEntry')?.open && typeof window.recoveryFixtureCalls!=='undefined'"),'Recovery shortcut did not open lobby');
    await evaluate(`document.getElementById('seatRecoveryCode').value=${JSON.stringify(width<400?createRecoveryCode(recoveryRoom):recoveryRoom+'.'+'a'.repeat(64))};document.getElementById('seatRecoverySubmit').click();true`);
    await eventually(()=>evaluate("document.getElementById('seatRecoveryMessage').textContent.includes('Recovery not confirmed')"),'Interrupted claim did not report retry');
    const pending=await evaluate("document.getElementById('seatRecoveryNewCode').value");
    await evaluate("document.getElementById('seatRecoverySubmit').click();true");
    await eventually(()=>evaluate("!document.getElementById('seatRecoveryOpen').hidden"),'Recovery retry did not succeed');
    const result=await evaluate(`({calls:window.recoveryFixtureCalls,next:document.getElementById('seatRecoveryNewCode').value,createDisabled:document.getElementById('create').disabled,overflow:document.documentElement.scrollWidth>innerWidth+2})`);
    assert.equal(result.calls.length,2);
    assert.equal(result.calls[0].next,result.calls[1].next);
    assert.equal(result.next,pending);assert(result.createDisabled);assert(!result.overflow);
    await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.fixtureCopied=text}}});document.getElementById('seatRecoveryCopy').click();true");
    await eventually(()=>evaluate("document.getElementById('seatRecoveryCopy').dataset.copied==='true'"),'Lobby copy not confirmed');
    assert.equal(await evaluate("window.fixtureCopied"),pending);
    await evaluate("document.getElementById('seatRecoveryOpen').click();true");
    await eventually(()=>evaluate("location.search.includes('multiplayerRoom=') && !location.search.includes('missingSession') && document.getElementById('royalSeatRecoveryMenu') && document.getElementById('royalRecoverWithCode')?.hidden===true && document.body.classList.contains('royal-multiplayer-active') && !!document.getElementById('tile_39')"),'Recovered board did not open');
    // Use the actual mobile drawer navigation (or the desktop toolbar).
    await evaluate("if(typeof royalMobileNavigate==='function' && isRoyalCompactMultiplayer())royalMobileNavigate('more');true");
    await eventually(()=>evaluate("document.getElementById('royalSeatRecoveryMenu').getBoundingClientRect().width>0"),'Recovery menu unavailable');
    await evaluate("document.getElementById('royalSeatRecoveryMenu').click();true");
    const geometry=await evaluate(`(()=>{const e=[...document.querySelectorAll('[role=dialog]')].find(x=>x.getAttribute('aria-label')==='मैच रिकवरी');const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,hidden:e.hidden}})()`);
    assert(!geometry.hidden && geometry.left>=-1 && geometry.right<=width+1 && geometry.top>=-1 && geometry.bottom<=height+1,'Recovery dialog outside viewport '+JSON.stringify(geometry));
    await evaluate("window.confirm=()=>true;document.querySelector('.royal-recovery-generate').click();true");
    await eventually(()=>evaluate("document.querySelector('.royal-recovery-generate').textContent.includes('पंजीकरण फिर')"),'Registration failure did not offer retry');
    const registrationCandidate=await evaluate("document.getElementById('royalRecoveryCode').value");
    assert(registrationCandidate.length===46);
    assert((await evaluate("document.querySelector('label[for=royalRecoveryCode]').textContent")).includes('पुष्टि बाकी'));
    // Refresh after an interrupted request, before the server response is confirmed.
    await call('Page.reload',{ignoreCache:true});
    await eventually(()=>evaluate("document.readyState==='complete' && window.recoveryFixtureCalls?.length===0 && !!document.getElementById('royalSeatRecoveryMenu') && document.body.classList.contains('royal-multiplayer-active') && !!document.getElementById('tile_39')"),'Board did not recover after refresh');
    await evaluate("if(typeof royalMobileNavigate==='function' && isRoyalCompactMultiplayer())royalMobileNavigate('more');true");
    await eventually(()=>evaluate("document.getElementById('royalSeatRecoveryMenu').getBoundingClientRect().width>0"),'Recovery menu disappeared after refresh');
    await evaluate("document.getElementById('royalSeatRecoveryMenu').click();true");
    assert.equal(await evaluate("document.getElementById('royalRecoveryCode').value"),registrationCandidate);
    assert((await evaluate("document.querySelector('.royal-recovery-generate').textContent")).includes('पंजीकरण फिर'));
    await evaluate("document.querySelector('.royal-recovery-generate').click();true");
    await eventually(()=>evaluate("document.querySelector('#royalRecoveryDialog > .royal-recovery-status').dataset.state==='success'"),'Registration retry did not confirm');
    assert.equal(await evaluate("document.getElementById('royalRecoveryCode').value"),registrationCandidate);
    assert.equal(await evaluate("window.recoveryFixtureCalls.filter(c=>c.code).length"),1);
    await evaluate("Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('Denied')}}});document.execCommand=command=>{const f=document.getElementById('royalRecoveryCode');window.fixtureCopied=f.value.substring(f.selectionStart,f.selectionEnd);return command==='copy'};document.querySelector('#royalRecoveryDialog .royal-recovery-copy').click();true");
    await eventually(()=>evaluate("document.querySelector('#royalRecoveryDialog .royal-recovery-copy').dataset.copied==='true'"),'Clipboard fallback not confirmed');
    assert.equal(await evaluate("window.fixtureCopied"),registrationCandidate);
    const codeLayout=await evaluate(`(()=>{const e=document.getElementById('royalRecoveryDialog'),f=document.getElementById('royalRecoveryCode'),b=e.querySelector('.royal-recovery-copy');const r=e.getBoundingClientRect();return {left:r.left,right:r.right,bottom:r.bottom,overflow:e.scrollWidth>e.clientWidth+2,field:f.getBoundingClientRect().width,copyHeight:b.getBoundingClientRect().height}})()`);
    assert(!codeLayout.overflow && codeLayout.left>=-1 && codeLayout.right<=width+1 && codeLayout.bottom<=height+1 && codeLayout.field>100 && codeLayout.copyHeight>=44,'Code card overflow '+JSON.stringify(codeLayout));
    await evaluate("document.querySelector('#royalRecoveryDialog .royal-recovery-close').click();document.getElementById('royalSeatRecoveryMenu').click();true");
    assert.equal(await evaluate("document.getElementById('royalRecoveryCode').value"),registrationCandidate);
    console.log('PASS recovery clipboard fallback, code registration retry after refresh and panel geometry '+width+'×'+height);
    console.log('PASS recovery shortcut, interrupted claim retry, recovered board and dialog '+width+'×'+height);
    await fetch('http://127.0.0.1:'+port+'/json/close/'+target.id).catch(()=>{});
  }
} finally {
  for(const ws of sockets) ws.close();
  chrome.kill('SIGTERM');
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  await delay(250);
  await rm(profile,{recursive:true,force:true,maxRetries:3});
}

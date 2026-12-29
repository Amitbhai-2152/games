// Chromium smoke test against the generated commercial menu and property layout, using Node's
// built-in CDP WebSocket. No npm dependencies, remote auth, or database access.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,readdirSync,rmSync,mkdirSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

const temp=mkdtempSync(join(tmpdir(),'royal-g3-ui-')),site=join(temp,'site');
const chrome=process.env.CHROME_BIN || 'google-chrome';
const itch=process.env.PUBLISHER_ITCH==='1';
execFileSync(process.execPath,['scripts/prepare-publisher-preview.mjs',site,itch?'itch':'crazygames']);
const itchFixture=itch?await import('./itch-embed-browser.mjs'):null;
const media={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8'};
// Extract the real generated ticket, modal, original CSS and action renderer.
 // Use deterministic layout utilities instead of requiring external CDN scripts.
const boardHtml=readFileSync(join(site,'bharatiya_vyapari_FINAL (2).html'),'utf8');
const rightPanel=boardHtml.match(/<section tabindex="0" id="rightPanelSection"[\s\S]*?<\/section>/)[0];
const deed=boardHtml.match(/<div id="deedModal"[\s\S]*?(?=\n\s*<!--)/)[0];
const originalStyles=[...boardHtml.matchAll(/<style[^>]*>[\s\S]*?<\/style>/g)].map(m=>m[0]).join('\n');
const renderer=boardHtml.slice(boardHtml.indexOf('function getPropertyActionButtonsHTML('),boardHtml.indexOf('function renderSpotlightSpace('));
const actionContext=vm.createContext({gameState:{phase:'ACTION_DECISION'},formatRupee:n=>'₹'+n});
vm.runInContext(renderer,actionContext);
const purchaseButtons=actionContext.getPropertyActionButtonsHTML({id:1,type:'city',price:2000},null,{position:1,cash:15000});
const layoutFixture=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}body{margin:0;display:flex;flex-direction:column;min-height:100vh}main{display:grid;grid-template-columns:3fr 6fr 3fr;gap:10px;padding:6px}.flex{display:flex}.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}.flex-1{flex:1 1 0%}.gap-3{gap:12px}.gap-2{gap:8px}.overflow-hidden{overflow:hidden}.p-3{padding:12px}.p-4{padding:16px}.pt-2,.pt-3{padding-top:8px}.items-center{align-items:center}.justify-center{justify-content:center}.justify-between{justify-content:space-between}.hidden{display:none}.fixed{position:fixed}.inset-0{inset:0}.max-w-md{max-width:448px}.w-full{width:100%}.space-y-2>*+*{margin-top:8px}.space-y-3>*+*{margin-top:12px}.space-y-2\.5>*+*{margin-top:10px}.max-h-60{max-height:240px}.overflow-y-auto{overflow-y:auto}.grid{display:grid}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.text-xs{font-size:12px}.font-black{font-weight:900}.z-50{z-index:50}button{font-size:13px;padding:8px}#fixtureHeader{height:120px;background:#331d0a}#deedModal{background:#0009}#deedModal>div{background:#fff;color:#000}#publisherPropertyTicket{background:#3c2910;color:#fff}
</style>${originalStyles}<link rel="stylesheet" href="/publisher/board-layout.css"></head>
<body class="laptop-cockpit-mode"><header id="fixtureHeader">Wrapped desktop toolbar</header><main><div id="leftPanelSection"></div><div id="centerBoardSection"></div>${rightPanel}</main>${deed}
<script>
window.purchases=0;window.passes=0;function handleBuyProperty(){window.purchases++}function handlePassProperty(){window.passes++}function closeDeedModal(){document.querySelector('#deedModal').classList.add('hidden')}
const rows=Array.from({length:25},(_,i)=>'<p style="height:36px;margin:0">Property details '+i+'</p>').join('');
for(const id of ['spotlightBody','deedModalContent'])document.getElementById(id).innerHTML=rows;
for(const id of ['spotlightActionArea','deedModalActions'])document.getElementById(id).innerHTML=${JSON.stringify(purchaseButtons)};
</script></body></html>`;
// Serve the actual approved build under a path prefix, as a portal does.
const bundlePaths = new Set(readdirSync(site,{recursive:true,withFileTypes:true}).filter(d=>d.isFile()).map(d=>resolve(d.parentPath,d.name)));
const reviewDir=process.env.PUBLISHER_REVIEW_DIR?resolve(process.env.PUBLISHER_REVIEW_DIR):null;
if(reviewDir) mkdirSync(reviewDir,{recursive:true});
const server=createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(reviewDir&&pathname==='/cover-art'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(readFileSync('publisher/cover-art.html'));return;
  }
  if(itch&&pathname==='/mock/multiplayer/client.js'){
   res.writeHead(200,{'Content-Type':media['.js']});res.end(itchFixture.mockLobbyClient);return;
  }
  if(pathname.startsWith('/play/')||(itch&&pathname.startsWith('/mock/'))){
   const file=resolve(site,pathname.slice('/play/'.length)||'index.html');
   if(!bundlePaths.has(file)){res.writeHead(404).end();return;}
   res.writeHead(200,{'Content-Type':media[extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(readFileSync(file));return;
  }
  // Existing menu and property fixtures.
  const allowed={'/':'index.html','/publisher/menu.mjs':'publisher/menu.mjs','/publisher/menu.css':'publisher/menu.css','/publisher/localize.mjs':'publisher/localize.mjs','/publisher/english-catalog.mjs':'publisher/english-catalog.mjs'};
  if(pathname==='/property-layout-fixture'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(layoutFixture);return;
  }
  if(pathname==='/publisher/board-layout.css'){
   res.writeHead(200,{'Content-Type':'text/css; charset=utf-8'});res.end(readFileSync(join(site,'publisher/board-layout.css')));return;
  }
  if(pathname==='/localization-fixture'){
   res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><html lang="hi"><script type="module" src="/publisher/localize.mjs"></script><body><p id="roll">पासा फेंकें</p><input id="name" value="मुंबई" placeholder="पासा फेंकें"><select id="options"><option>मुंबई</option></select><div id="dynamic"></div></body></html>');return;
  }
  const file=allowed[pathname];if(!file){res.writeHead(404).end();return;}
  res.writeHead(200,{'Content-Type':media[extname(file)]});res.end(readFileSync(join(site,file)));
 }catch{res.writeHead(404).end();}
});
server.listen(0,'127.0.0.1');await once(server,'listening');
const url='http://127.0.0.1:'+server.address().port+'/';
const child=spawn(chrome,['--headless=new','--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+join(temp,'chrome'),'about:blank'],{stdio:['ignore','ignore','pipe'],detached:process.platform!=='win32'});
let ws;
try{
 const endpoint=await new Promise((resolve,reject)=>{
  let data='';const timeout=setTimeout(()=>reject(Error('Browser did not start: '+data.slice(-500))),60000);
  child.once('error',e=>{clearTimeout(timeout);reject(e);});child.once('exit',code=>{clearTimeout(timeout);reject(Error('Browser exited '+code));});
  child.stderr.on('data',chunk=>{data+=chunk;const m=data.match(/DevTools listening on ws:\/\/([^/]+)/);if(m){clearTimeout(timeout);resolve('http://'+m[1]);}});
 });
 const pages=await (await fetch(endpoint+'/json/list')).json();
 ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
 await once(ws,'open');
 let serial=0;const pending=new Map();
 ws.addEventListener('message',event=>{const response=JSON.parse(event.data),wait=pending.get(response.id);if(!wait)return;pending.delete(response.id);clearTimeout(wait.timer);response.error?wait.reject(Error(response.error.message)):wait.resolve(response.result);});
 const call=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial,timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timed out '+method));},10000);pending.set(id,{resolve,reject,timer});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||'Browser evaluation failed');return result.result.value;};
 async function screenshot(name){
   const result=await call('Page.captureScreenshot',{format:'png',fromSurface:true});
   const bytes=Buffer.from(result.data,'base64');
   assert.ok(bytes.length>1000);
   writeFileSync(join(reviewDir,name),bytes);
   return [bytes.readUInt32BE(16),bytes.readUInt32BE(20)];
 }
 async function waitFor(expression){for(let i=0;i<200;i++){if(await evaluate(expression))return;await delay(100);}throw Error('Page failed to initialize: '+expression);}
 await call('Page.enable');await call('Page.navigate',{url});
 await waitFor('document.readyState==="complete"&&document.querySelector("#guideNext")?.textContent==="Next"');
 assert.equal(await evaluate('document.documentElement.lang'),'en');
 await evaluate('document.querySelector("[data-language=hi]").click()');
 assert.equal(await evaluate('document.documentElement.lang'),'hi');
 await evaluate('document.querySelector("[data-language=en]").click()');
 assert.equal(await evaluate('document.documentElement.lang'),'en');
 await call('Page.reload');await waitFor('document.documentElement.lang==="en"&&document.querySelector("h1")?.textContent==="Build your business empire."');
 for(const [width,height] of [[320,568],[360,640],[390,844],[412,915],[640,360],[768,1024],[800,450],[1440,900]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  await delay(50);
  // Check no horizontal overflow, cards entirely inside the viewport width,
  // usable touch targets, and no horizontal overflow inside the guide.
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'page overflow at '+width);
  const cards=await evaluate('[...document.querySelectorAll(".mode")].map(e=>({x:e.getBoundingClientRect().x,r:e.getBoundingClientRect().right,h:e.getBoundingClientRect().height}))');
  if(width===800){
   assert.equal(await evaluate('[...document.querySelectorAll(".mode")].every(e=>e.getBoundingClientRect().bottom<=innerHeight)'),true,'800×450 launch choices below fold');
  }
  assert.equal(cards.length,3);assert.ok(cards.every(c=>c.x>=0&&c.r<=width+1&&c.h>=44),'cards do not fit at '+width);
  await evaluate('document.getElementById("openGuide").click()');
  assert.equal(await evaluate('document.getElementById("guide").open'),true);
  await evaluate('document.getElementById("guideNext").click()');
  assert.equal(await evaluate('document.getElementById("guideNext").disabled'),true);
  await evaluate('document.getElementById("buyPractice").click()');
  assert.match(await evaluate('document.getElementById("feedback").textContent'),/13,000/);
  await evaluate('document.getElementById("passPractice").click()');
  assert.match(await evaluate('document.getElementById("feedback").textContent'),/highest valid bid/);
  assert.equal(await evaluate('(()=>{const d=document.getElementById("guide");return d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().width<=innerWidth})()'),true,'dialog overflow '+width);
  await evaluate('document.getElementById("closeGuide").click()');
  await waitFor('!document.getElementById("guide").open');
  console.log('PASS rendered menu, touch targets and practice guide at '+width+' × '+height);
 }
 await evaluate('document.querySelector("[data-language=hi]").click()');
 assert.equal(await evaluate('document.documentElement.lang'),'hi');
 assert.match(await evaluate('document.querySelector("[data-route=friends]").href'),/mode=friends&lang=hi#privateRoomEntry/);
 assert.match(await evaluate('document.querySelector("[data-route=recover]").href'),/recover=1/);
 console.log('PASS language persistence, guide interaction and real game navigation paths');
 await call('Page.navigate',{url:url+'localization-fixture?lang=en'});
 await waitFor('document.getElementById("roll")?.textContent==="Roll dice"');
 assert.equal(await evaluate('document.getElementById("name").value'),'मुंबई');
 assert.equal(await evaluate('document.getElementById("name").placeholder'),'Roll dice');
 assert.equal(await evaluate('document.getElementById("options").value'),'मुंबई');
 assert.equal(await evaluate('document.getElementById("options").selectedOptions[0].textContent'),'Mumbai');
 await evaluate('document.getElementById("dynamic").textContent="राउंड 5 • मुंबई • पासा फेंकें"');
 await waitFor('document.getElementById("dynamic")?.textContent==="Round 5 • Mumbai • Roll dice"');
 console.log('PASS live text localization preserves input and option values');
 await call('Page.navigate',{url:url+'property-layout-fixture'});
 await waitFor('document.readyState==="complete"&&document.getElementById("publisherPropertyTicket")!==null');
 const hitTest=selector=>evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)}),r=e.getBoundingClientRect();return r.width>0&&r.height>=44&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()`);
 for(const [width,height] of [[1024,600],[1280,720],[1366,768],[1440,900],[1920,1080]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
  await evaluate('document.querySelector("#rightPanelSection").scrollTop=0;document.querySelector("#spotlightBody").scrollTop=0');
  assert.equal(await evaluate('(()=>{const e=document.querySelector("#spotlightBody");e.scrollTop=100;return e.scrollHeight>e.clientHeight&&e.scrollTop>0})()'),true,'ticket does not scroll '+width);
  for(const selector of ['#spotlightActionArea button:first-child','#spotlightActionArea button:last-child']){
   assert.equal(await hitTest(selector),true,'purchase action clipped '+width+' '+selector);
  }
  await evaluate('document.querySelector("#spotlightActionArea button:first-child").click()');
  await evaluate('document.querySelector("#deedModal").classList.remove("hidden")');
  assert.equal(await evaluate('(()=>{const e=document.querySelector("#deedModalContent");e.scrollTop=100;return e.scrollTop>0})()'),true,'modal content does not scroll '+width);
  assert.equal(await hitTest('#deedModalActions button:first-child'),true,'modal buy action clipped '+width);
  await evaluate('document.querySelector("#deedModalActions button:first-child").click();closeDeedModal()');
  console.log('PASS generated purchase ticket and modal scroll, hit testing and click at '+width+' × '+height);
 }
 assert.equal(await evaluate('window.purchases'),10);
 await call('Emulation.setDeviceMetricsOverride',{width:800,height:450,deviceScaleFactor:1,mobile:false});
 await evaluate('document.querySelector("#spotlightActionArea button:first-child").scrollIntoView({block:"center",behavior:"instant"})');
 assert.equal(await hitTest('#spotlightActionArea button:first-child'),true,'800×450 ticket action clipped');
 await evaluate('document.querySelector("#deedModal").classList.remove("hidden")');
 assert.equal(await evaluate('(()=>{const e=document.querySelector("#deedModalContent");e.scrollTop=100;return e.scrollTop>0})()'),true,'800×450 modal not scrollable');
 assert.equal(await hitTest('#deedModalActions button:first-child'),true,'800×450 modal buy action clipped');
 await evaluate('closeDeedModal()');
 console.log('PASS 800×450 portal property ticket and modal');
 await call('Emulation.setDeviceMetricsOverride',{width:1366,height:768,deviceScaleFactor:1,mobile:false});
 await evaluate('document.body.classList.remove("laptop-cockpit-mode");document.querySelector("#spotlightActionArea button:first-child").scrollIntoView({block:"center"})');
 assert.equal(await hitTest('#spotlightActionArea button:first-child'),true,'normal desktop purchase unavailable');
 // Actual generated solo board, not the layout fixture. Block third-party
 // HTTPS requests to prove setup and purchases do not need CDN or Supabase.
 await call('Network.enable');
 await call('Network.setBlockedURLs',{urls:['https://*']});
 await call('Network.setCacheDisabled',{cacheDisabled:true});
 await call('Emulation.setCPUThrottlingRate',{rate:4});
 await call('Network.emulateNetworkConditions',{offline:false,latency:100,downloadThroughput:375000,uploadThroughput:187500});
 for(const [width,height] of [[1366,768],[800,450],[390,844]]){
   await call('Page.navigate',{url:'about:blank'});
   await waitFor('location.href==="about:blank"');
   await call('Storage.clearDataForOrigin',{origin:new URL(url).origin,storageTypes:'indexeddb,local_storage'});
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
   await call('Page.navigate',{url:url+'play/bharatiya_vyapari_FINAL%20(2).html?mode=local&lang=en'});
   // A navigation can briefly expose the previous document; verify the new path.
   await waitFor('location.pathname.includes("/play/")&&typeof gameState!=="undefined"&&document.querySelector("#setupModal")&&!document.querySelector("#setupModal").classList.contains("hidden")&&!gameState.started');
   const setupMs=await evaluate('Math.round(performance.now())');
   assert.equal(await evaluate('document.documentElement.classList.contains("publisher-icons-ready")'),false);
   assert.equal(await evaluate('getComputedStyle(document.querySelector("#setupModal")).display!=="none"'),true);
   // Two local humans, choose using actual setup handlers. Mute via button
   // preference state for CI and avoid background AI turns in this scenario.
   await evaluate('document.getElementById("playerCountBtn2").click();if(setupConfig.slots[1].isAI)toggleSlotAI(1);if(soundEnabled)toggleSound()');
   const startAt=await evaluate('performance.now()');
   await evaluate(`document.querySelector(${JSON.stringify('#setupModal button[onclick="startNewVyapariGame()"]')}).click()`);
   await waitFor('gameState.started&&gameState.phase==="PRE_ROLL"&&!document.getElementById("rollDiceBtn").disabled');
   const firstTurnMs=await evaluate('Math.round(performance.now()-'+startAt+')');
   assert.equal(await evaluate('gameState.players.length'),2);
   // Deterministic RNG for this browser test only; never part of the build.
   await evaluate('window.__testDice=[1,3];getUnbiasedCryptoDie=()=>{const die=window.__testDice.shift();return {die,raw:die-1,cryptoSecure:false}};document.getElementById("rollDiceBtn").click()');
   await waitFor('gameState.phase==="ACTION_DECISION"&&gameState.players[0].position===4');
   const buy='#spotlightActionArea button[onclick="handleBuyProperty()"]';
   await evaluate(`document.querySelector(${JSON.stringify(buy)}).scrollIntoView({block:"center",behavior:"instant"})`);
   // Actual rendered action is reachable, including the small portal view.
   assert.equal(await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(buy)}),r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return !!hit&&e.contains(hit)})()`),true,'real purchase action covered '+width);
   if(reviewDir)assert.deepEqual(await screenshot('gameplay-'+width+'x'+height+'.png'),[width,height]);
   await evaluate(`document.querySelector(${JSON.stringify(buy)}).click()`);
   assert.equal(await evaluate('gameState.ownership[4].ownerId'),0);
   assert.equal(await evaluate('gameState.players[0].cash'),14300);
   assert.equal(await evaluate('gameState.phase'),'POST_ROLL');
   await evaluate('document.getElementById("endTurnBtn").click()');
   assert.equal(await evaluate('gameState.currentPlayerIndex'),1);
   assert.equal(await evaluate('gameState.phase'),'PRE_ROLL');
   console.log('PASS actual solo board '+width+'×'+height+' with blocked CDNs, 4× CPU throttle, simulated 3 Mbps: setup '+setupMs+' ms, click to first turn '+firstTurnMs+' ms; roll, buy, end turn');
 }
 await call('Emulation.setCPUThrottlingRate',{rate:1});
 await call('Network.disable');
 if(reviewDir){
   for(const [width,height] of [[1920,1080],[800,1200],[800,800]]){
     await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
     await call('Page.navigate',{url:url+'cover-art'});
     await waitFor('location.pathname==="/cover-art"&&document.readyState==="complete"&&document.querySelectorAll(".tile").length===24');
     assert.equal(await evaluate('(()=>{const e=document.querySelector("h1"),r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight})()'),true,'cover title outside viewport');
     assert.deepEqual(await screenshot('cover-'+width+'x'+height+'.png'),[width,height]);
     console.log('PASS cover draft dimensions '+width+'×'+height);
   }
 }

 if(itch)await itchFixture.verifyItchEmbed({call,ws,url});
 if(process.env.PUBLISHER_TRAILERS==='1'){
   assert.ok(reviewDir,'Trailer review output required');
   const {recordPublisherTrailers}=await import('../scripts/publisher-trailer.mjs');
   await recordPublisherTrailers({call,evaluate,waitFor,url,temp,reviewDir});
 }

}finally{
 // Ask Chrome itself to exit, not just the shell launcher. Chrome helper
 // processes can still write the temporary profile during shutdown.
 if(ws?.readyState===WebSocket.OPEN){
   const closed=once(ws,'close').catch(()=>{});
   ws.send(JSON.stringify({id:999999,method:'Browser.close'}));
   await Promise.race([closed,delay(1000)]);
   ws.close();
 }
 if(process.platform!=='win32'&&child.pid){
   try{process.kill(-child.pid,'SIGTERM');}catch(error){if(error.code!=='ESRCH')console.warn('Browser shutdown:',error.message);}
 }else child.kill();
 server.close();
 if(child.exitCode===null)await Promise.race([once(child,'exit').catch(()=>{}),delay(1500)]);
 // A late Chrome helper may prevent removing its profile; CI runners are
 // disposable. Do not confuse a cleanup race with a failed rendering test.
 try{rmSync(temp,{recursive:true,force:true,maxRetries:3,retryDelay:150});}
 catch(error){if(!['ENOTEMPTY','EBUSY','EPERM'].includes(error.code))throw error;console.warn('Temporary Chrome profile left for runner cleanup:',error.code);}
 child.stderr?.destroy();
 child.unref();
}


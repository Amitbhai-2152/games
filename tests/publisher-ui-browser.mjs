// Chromium smoke test against only the generated commercial menu, using Node's
// built-in CDP WebSocket. No npm dependencies, remote auth, or database access.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve,extname} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

const temp=mkdtempSync(join(tmpdir(),'royal-g3-ui-')),site=join(temp,'site');
const chrome=process.env.CHROME_BIN || 'google-chrome';
execFileSync(process.execPath,['scripts/prepare-publisher-preview.mjs',site]);
const media={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8'};
const server=createServer((req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  // This smoke test serves only the static landing page and its two assets.
  const allowed={'/':'index.html','/publisher/menu.mjs':'publisher/menu.mjs','/publisher/menu.css':'publisher/menu.css','/publisher/localize.mjs':'publisher/localize.mjs','/publisher/english-catalog.mjs':'publisher/english-catalog.mjs'};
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
  let data='';const timeout=setTimeout(()=>reject(Error('Browser did not start: '+data.slice(-500))),20000);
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
 async function waitFor(expression){for(let i=0;i<100;i++){if(await evaluate(expression))return;await delay(100);}throw Error('Page failed to initialize: '+expression);}
 await call('Page.enable');await call('Page.navigate',{url});
 await waitFor('document.readyState==="complete"&&document.querySelector("#guideNext")?.textContent==="Next"');
 assert.equal(await evaluate('document.documentElement.lang'),'en');
 await evaluate('document.querySelector("[data-language=hi]").click()');
 assert.equal(await evaluate('document.documentElement.lang'),'hi');
 await evaluate('document.querySelector("[data-language=en]").click()');
 assert.equal(await evaluate('document.documentElement.lang'),'en');
 await call('Page.reload');await waitFor('document.documentElement.lang==="en"&&document.querySelector("h1")?.textContent==="Build your business empire."');
 for(const [width,height] of [[320,568],[360,640],[390,844],[412,915],[640,360],[768,1024],[1440,900]]){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<768});
  await delay(50);
  // Check no horizontal overflow, cards entirely inside the viewport width,
  // usable touch targets, and no horizontal overflow inside the guide.
  assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,'page overflow at '+width);
  const cards=await evaluate('[...document.querySelectorAll(".mode")].map(e=>({x:e.getBoundingClientRect().x,r:e.getBoundingClientRect().right,h:e.getBoundingClientRect().height}))');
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


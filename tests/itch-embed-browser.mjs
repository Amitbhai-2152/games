// Local cross-origin iframe rehearsal, not the live itch.io sandbox.
// The real generated local game is exercised; the online lobby uses an explicit
// client fixture, with no contact with Supabase or CAPTCHA.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

export const mockLobbyClient=`
const id='test-room', code='0123456789ABCDEF0123456789ABCDEF';
const host='fixture-host',guest='fixture-guest';
let current=host;
window.__itchFixtureCalls=[];
const member=(id,name,seat)=>({user_id:id,display_name:name,seat,ready:false,connected:true,last_seen_at:new Date().toISOString()});
export async function createRoom(name){current=host;window.__itchFixtureCalls.push(['create',name]);return id}
export async function joinRoom(value,name){if(value!==code)throw Error('wrong room code');current=guest;window.__itchFixtureCalls.push(['join',value,name]);return id}
export async function readRoom(){return {id,code,status:'LOBBY',host_id:host,currentUserId:current,public_match:false,config:{playerCount:2,aiSeats:[],startingCash:15000,jailRentAllowed:true,progressiveElimination:true},members:current===host?[member(host,'Host',0)]:[member(host,'Host',0),member(guest,'Guest',1)]}}
export async function leaveRoom(){}
export async function heartbeat(){}
export function subscribeToRoom(){return ()=>{}}
export async function setReady(){throw Error('outside fixture')}
export async function setRoomConfig(){throw Error('outside fixture')}
export async function startMatch(){throw Error('outside fixture')}
export async function recoverPlayerSeat(){throw Error('outside fixture')}
export async function searchPublicMatch(){throw Error('outside fixture')}
`;

export async function verifyItchEmbed({call,ws,url}){
 const host=createServer((req,res)=>{
  const route=req.url==='/lobby'?'mock/multiplayer/index.html?mode=friends':'play/';
  res.writeHead(200,{'Content-Type':'text/html','Permissions-Policy':'clipboard-write=()'});
  res.end('<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style><iframe title="Game preview" sandbox="allow-scripts allow-same-origin" src="'+url+route+'"></iframe>');
 });
 host.listen(0,'127.0.0.1');await once(host,'listening');
 const base='http://127.0.0.1:'+host.address().port;
 const contexts=new Map();
 const listener=event=>{
  const msg=JSON.parse(event.data);
  if(msg.method==='Runtime.executionContextCreated'){
   const c=msg.params.context;if(c.auxData?.isDefault)contexts.set(c.auxData.frameId,c.id);
  }
  if(msg.method==='Runtime.executionContextDestroyed')for(const [frame,id] of contexts)if(id===msg.params.executionContextId)contexts.delete(frame);
  if(msg.method==='Runtime.executionContextsCleared')contexts.clear();
 };
 ws.addEventListener('message',listener);
 async function frame(expression){
  const tree=(await call('Page.getFrameTree')).frameTree;
  const id=tree.childFrames?.[0]?.frame.id,contextId=contexts.get(id);
  if(!contextId)throw Error('Frame context not ready');
  const result=await call('Runtime.evaluate',{contextId,expression,returnByValue:true,awaitPromise:true});
  if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||'Frame evaluation failed');
  return result.result.value;
 }
 async function wait(expression){
  for(let i=0;i<150;i++){try{if(await frame(expression))return;}catch{}await delay(100);}
  throw Error('Frame did not reach: '+expression);
 }
 try{
  await call('Page.navigate',{url:'about:blank'});
  await delay(200);
  await call('Storage.clearDataForOrigin',{origin:new URL(url).origin,storageTypes:'indexeddb,local_storage'});
  await call('Runtime.enable');await call('Network.enable');
  await call('Network.setBlockedURLs',{urls:['https://*']});
  await call('Emulation.setDeviceMetricsOverride',{width:800,height:450,deviceScaleFactor:1,mobile:false});
  await call('Page.navigate',{url:base+'/'});
  await wait('location.pathname==="/play/"&&document.querySelector("[data-route=offline]")');
  assert.equal(await frame('window.top!==window&&new URL(document.referrer).origin!==location.origin'),true);
  await frame('document.querySelector("[data-route=offline]").click()');
  await wait('location.pathname.includes("bharatiya")&&typeof gameState!=="undefined"&&!document.querySelector("#setupModal").classList.contains("hidden")');
  await frame('document.getElementById("playerCountBtn2").click();if(setupConfig.slots[1].isAI)toggleSlotAI(1);if(soundEnabled)toggleSound()');
  await frame(`document.querySelector(${JSON.stringify('#setupModal button[onclick="startNewVyapariGame()"]')}).click()`);
  await wait('gameState.started&&gameState.phase==="PRE_ROLL"');
  await frame('window.__testDice=[1,3];getUnbiasedCryptoDie=()=>{const die=window.__testDice.shift();return {die,raw:die-1,cryptoSecure:false}};document.getElementById("rollDiceBtn").click()');
  await wait('gameState.phase==="ACTION_DECISION"&&gameState.players[0].position===4');
  await frame(`document.querySelector(${JSON.stringify('#spotlightActionArea button[onclick="handleBuyProperty()"]')}).click()`);
  assert.equal(await frame('gameState.ownership[4].ownerId'),0);
  await frame('document.getElementById("endTurnBtn").click()');
  assert.equal(await frame('gameState.currentPlayerIndex'),1);
  console.log('PASS actual solo gameplay in cross-origin sandboxed 800×450 iframe');
  await call('Page.navigate',{url:base+'/lobby'});
  await wait('location.pathname.includes("/mock/")&&typeof window.__itchFixtureCalls!=="undefined"&&typeof document.getElementById("create").onclick==="function"');
  await frame('document.getElementById("name").value="Host";document.getElementById("create").click()');
  await wait('!document.getElementById("room").hidden&&document.getElementById("itchInviteCode").value.length===32');
  assert.equal(await frame('document.getElementById("itchInviteCode").value'),'0123456789ABCDEF0123456789ABCDEF');
  // Force both clipboard APIs to deny access, even on browsers that grant
  // their own test permissions. The actual copy handler must select the code.
  await frame('Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:()=>Promise.reject(new Error("denied"))}});document.execCommand=()=>false;document.getElementById("copy").click()');
  await wait('document.getElementById("itchInviteCode").selectionEnd===32');
  assert.equal(await frame('document.getElementById("itchInviteCode").selectionStart'),0);
  await frame('document.getElementById("back").click()');
  await wait('!document.getElementById("setup").hidden');
  await frame('document.getElementById("name").value="Guest";document.getElementById("code").value="0123456789ABCDEF0123456789ABCDEF";document.getElementById("code").dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("join").click()');
  await wait('!document.getElementById("room").hidden&&document.getElementById("myRole").textContent.includes("Guest")');
  assert.deepEqual(await frame('window.__itchFixtureCalls'),[['create','Host'],['join','0123456789ABCDEF0123456789ABCDEF','Guest']]);
  assert.equal(await frame('document.getElementById("hostConfig").hidden'),true);
  console.log('PASS iframe room-code copy fallback and host/guest routing (mock client, no live networking)');
 }finally{
  ws.removeEventListener('message',listener);
  await call('Page.navigate',{url:'about:blank'}).catch(()=>{});
  host.close();
 }
}

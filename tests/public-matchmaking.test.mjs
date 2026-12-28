import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicMatchSearch } from '../multiplayer/room-config.mjs';
import { readFileSync } from 'node:fs';
const ticket='00000000-0000-4000-8000-000000000001', room='00000000-0000-4000-8000-000000000002';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(responses,opts={}){
 const calls=[],events=[],rooms=[],timers=new Map();let n=0;
 const instance=createPublicMatchSearch({
  request:async(id,mode)=>{calls.push([id,mode]);const response=responses.shift();if(typeof response==='function')return response();if(response instanceof Error)throw response;return response;},
  onMatched:async id=>{rooms.push(id);}, onState:state=>events.push(state),
  schedule:fn=>{timers.set(++n,fn);return n;},cancelSchedule:id=>timers.delete(id),...opts
 });
 const tick=()=>{const [id,fn]=timers.entries().next().value||[];assert.ok(fn);timers.delete(id);fn();};
 return{instance,calls,events,rooms,timers,tick};
}
test('polls one ticket only, opens the confirmed room and stops',async()=>{
 const f=fixture([{status:'waiting'},{status:'waiting'},{status:'matched',roomId:room}]);
 assert.equal(f.instance.begin(ticket),true);
 assert.equal(f.instance.begin(ticket),false);
 await flush();assert.equal(f.timers.size,1);f.tick();await flush();f.tick();await flush();
 assert.deepEqual(f.calls,[[ticket,'search'],[ticket,'search'],[ticket,'search']]);
 assert.deepEqual(f.rooms,[room]);assert.equal(f.timers.size,0);assert.equal(f.instance.pendingTicket,null);
});
test('cancel during waiting sends one cancel and never polls again',async()=>{
 const f=fixture([{status:'waiting'},{status:'cancelled'}]);
 f.instance.begin(ticket);await flush();f.instance.cancel();await flush();
 assert.deepEqual(f.calls,[[ticket,'search'],[ticket,'cancel']]);assert.equal(f.timers.size,0);assert.equal(f.instance.pendingTicket,null);
});
test('cancel racing a committed match opens the match instead of losing its seat',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r);
 const f=fixture([()=>pending]);
 f.instance.begin(ticket);f.instance.cancel();resolve({status:'matched',roomId:room});await flush();
 assert.deepEqual(f.rooms,[room]);assert.equal(f.calls.length,1);
});
test('cancel racing a waiting request waits for it, then cancels',async()=>{
 let resolve;const f=fixture([()=>new Promise(r=>resolve=r),{status:'cancelled'}]);
 f.instance.begin(ticket);f.instance.cancel();resolve({status:'waiting'});await flush();
 assert.deepEqual(f.calls,[[ticket,'search'],[ticket,'cancel']]);assert.equal(f.instance.active,false);
});
test('request failure retains ticket, resume uses same ID',async()=>{
 const f=fixture([Error('timeout'),{status:'matched',roomId:room}]);
 f.instance.begin(ticket);await flush();
 assert.equal(f.instance.pendingTicket,ticket);assert.equal(f.instance.active,false);
 f.instance.begin(ticket);await flush();assert.deepEqual(f.rooms,[room]);assert.equal(f.calls.length,2);
});
test('polling is bounded and final cancellation confirmed',async()=>{
 const f=fixture([{status:'waiting'},{status:'waiting'},{status:'cancelled'}],{maxPolls:2});
 f.instance.begin(ticket);await flush();f.tick();await flush();
 assert.deepEqual(f.calls,[[ticket,'search'],[ticket,'search'],[ticket,'cancel']]);assert.equal(f.timers.size,0);
});
test('invalid response never opens a room, failed handoff retains ticket',async()=>{
 const f=fixture([{status:'matched',roomId:'bad'},{status:'matched',roomId:room}],{onMatched:async()=>{throw Error('membership unavailable')}});
 f.instance.begin(ticket);await flush();assert.equal(f.instance.pendingTicket,ticket);
 f.instance.begin(ticket);await flush();assert.equal(f.instance.pendingTicket,ticket);assert.equal(f.instance.active,false);
});
test('server rejection ends polling; existing private links and recovery remain present',async()=>{
 const f=fixture([{status:'capacity'}]);f.instance.begin(ticket);await flush();assert.equal(f.instance.pendingTicket,null);
 const html=readFileSync(new URL('../multiplayer/index.html',import.meta.url),'utf8');
 assert.match(html,/id="findMatch"/);assert.match(html,/id="cancelMatch"/);assert.match(html,/id="seatRecoverySubmit"/);
 assert.match(html,/enterLobbyRoom\(\{join,invitationMode,input:/);
 assert.match(html,/if\(!current\|\|lastRoom\?\.public_match\)return/);
});

test('disabled pilot is terminal, leaving private and AI options available',async()=>{
 const f=fixture([{status:'disabled'}]);f.instance.begin(ticket);await flush();
 assert.equal(f.instance.pendingTicket,null);assert.equal(f.instance.active,false);assert.equal(f.timers.size,0);
 const edge=readFileSync(new URL('../supabase/functions/royal-action/index.ts',import.meta.url),'utf8');
 assert.match(edge,/body.mode === 'search' && Deno.env.get\('ROYAL_PUBLIC_MATCHMAKING_ENABLED'\) !== 'true'/);
});

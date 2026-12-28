import test from 'node:test';
import assert from 'node:assert/strict';
import {createPublicMatchSearch,normalizePublicName} from '../multiplayer/room-config.mjs';
const ticket='10000000-0000-4000-8000-000000000001',room='20000000-0000-4000-8000-000000000001';
const flush=()=>new Promise(resolve=>setImmediate(resolve));
test('safe nickname supports Hindi or English, normalizes spaces and rejects unsafe strings',()=>{
 assert.equal(normalizePublicName(' अमित राज '),'अमित राज');
 assert.equal(normalizePublicName('Trader  7'),'Trader 7');
 assert.equal(normalizePublicName(''),'');
 for(const bad of ['<script>','a&b','a\nB','a\u202eb','x'.repeat(21),'chutiya','मादरचोद'])assert.throws(()=>normalizePublicName(bad));
});
test('one poll timer, confirm on demand, no transient searching message between polls, start recovery',async()=>{
 const responses=[{status:'collecting',players:3,remainingMs:5000},{status:'confirming',players:3,ready:0,accepted:false,remainingMs:20000},
  {status:'confirming',players:3,ready:1,accepted:true,remainingMs:15000},{status:'starting'},{status:'matched',roomId:room}];
 const calls=[],states=[],rooms=[],timers=new Map();let seq=0;
 const search=createPublicMatchSearch({request:async(id,mode)=>{calls.push([id,mode]);return responses.shift();},
 onState:s=>states.push(s),onMatched:async id=>rooms.push(id),schedule:fn=>{timers.set(++seq,fn);return seq},cancelSchedule:id=>timers.delete(id)});
 const tick=async()=>{assert.equal(timers.size,1);const [id,fn]=timers.entries().next().value;timers.delete(id);fn();await flush();};
 search.begin(ticket);await flush();assert.equal(search.ready(),false);await tick();
 assert.equal(search.ready(),true);await flush();assert.equal(states.at(-1).accepted,true);
 await tick();await tick();assert.deepEqual(rooms,[room]);assert.equal(timers.size,0);
 assert.deepEqual(calls.map(c=>c[1]),['search','search','ready','search','search']);
 assert.deepEqual(states.map(s=>s.status),['searching','collecting','confirming','confirming','starting','matched']);
});
test('network failure after Ready retains ticket for authoritative recovery',async()=>{
 let n=0;const states=[];
 const search=createPublicMatchSearch({request:async()=>{if(++n===1)return{status:'confirming',players:2};if(n===2)throw Error('network');return{status:'matched',roomId:room};},onMatched:async()=>{},onState:s=>states.push(s),schedule:()=>1,cancelSchedule:()=>{}});
 search.begin(ticket);await flush();search.ready();await flush();
 assert.equal(search.pendingTicket,ticket);assert.equal(states.at(-1).status,'error');
 search.begin(ticket);await flush();assert.equal(search.pendingTicket,null);
});

test('explicit public AI consent only sent by a Ready interaction, never a poll',async()=>{
 const modes=[];
 const search=createPublicMatchSearch({readyMode:'ready-ai',request:async(id,mode)=>{modes.push(mode);return{status:'confirming',players:2,accepted:mode==='ready-ai'};},schedule:()=>1,cancelSchedule:()=>{}});
 search.begin(ticket);await flush();assert.deepEqual(modes,['search']);
 search.ready();await flush();assert.deepEqual(modes,['search','ready-ai']);
});

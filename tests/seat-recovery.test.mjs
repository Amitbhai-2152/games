import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createMatch,buildPlayerView,applyAction,getServerAiActor} from '../multiplayer/engine.mjs';
import {mapPlayerView, canSubmitBoardAction, powerCardPermission} from '../multiplayer/board-state.mjs';
import {createRecoveryCode,parseRecoveryCode,hashRecoverySecret,stablePlayerId,buildControllerViews,changeSeatControl,copyRecoveryCode,selectRecoveryCode,isReplacementRecoveryCode,recoveryRegistrationMessage,createRecoveryRegistrationStore} from '../multiplayer/seat-recovery.mjs';
const host='10000000-0000-4000-8000-000000000001';
const original='10000000-0000-4000-8000-000000000002';
const replacement='10000000-0000-4000-8000-000000000003';
const room='10000000-0000-4000-8000-000000000004';
const members=[{user_id:host},{user_id:replacement,seat_player_id:original}];
const state=()=>createMatch({memberIds:[host,original],hostId:host,rng:()=>.2});
test('random recovery credentials have 128-bit random compact secrets, parse strictly, and are hashed before storage',async()=>{
 const codes=Array.from({length:200},()=>createRecoveryCode(room));
 assert.equal(new Set(codes).size,200);
 const parsed=parseRecoveryCode(codes[0]);
 assert.equal(parsed.roomId,room);assert.match(parsed.secret,/^[0-9a-f]{32}$/);
 assert.match(codes[0],/^R1-[A-Za-z0-9_-]{43}$/);assert.equal(codes[0].length,46);
 assert.match(await hashRecoverySecret(parsed.secret),/^[0-9a-f]{64}$/);
 assert.notEqual(await hashRecoverySecret(parsed.secret),parsed.secret);
 for(const bad of ['short',room+'.'+ 'x'.repeat(64),codes[0]+'x',codes[0]+'?secret=1']) assert.throws(()=>parseRecoveryCode(bad));
});
test('compact and legacy codes work with safe replacement retries and registration feedback',async()=>{
 const legacy=room+'.'+'a'.repeat(64), old=parseRecoveryCode(legacy), newer=createRecoveryCode(room);
 assert.equal(old.secret.length,64);
 assert.deepEqual(parseRecoveryCode(legacy.toUpperCase()),old);
 assert.equal(await hashRecoverySecret(old.secret),Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(old.secret))).toString('hex'));
 assert.equal(isReplacementRecoveryCode(newer,old),true);
 assert.equal(isReplacementRecoveryCode(legacy,old),false);
 assert.equal(isReplacementRecoveryCode(newer,parseRecoveryCode(newer)),false);
 assert.equal(isReplacementRecoveryCode('invalid',old),false);
 assert.equal(isReplacementRecoveryCode(createRecoveryCode(host),old),false);
 assert.throws(()=>parseRecoveryCode(room+'.'+'a'.repeat(32)));
 assert.throws(()=>parseRecoveryCode(newer+'='));
 // Last base64 character must have zero padding bits.
 const set='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const last=set.indexOf(newer.at(-1));
 assert.equal(last%4,0);
 assert.throws(()=>parseRecoveryCode(newer.slice(0,-1)+set[last+1]));
 assert.match(recoveryRegistrationMessage({context:{status:503}}),/सर्वर अपडेट/);
 assert.match(recoveryRegistrationMessage({context:{status:429}}),/एक मिनट/);
 assert.match(recoveryRegistrationMessage(new Error('secret must not appear')), /इसी कोड/);
 assert(!recoveryRegistrationMessage(new Error('secret must not appear')).includes('secret'));
});
test('interrupted registration survives reload only for the same room and authenticated controller',()=>{
 const entries=new Map();
 const storage={getItem:key=>entries.get(key)??null,setItem:(key,value)=>entries.set(key,value),removeItem:key=>entries.delete(key)};
 const candidate=createRecoveryCode(room);
 const before=createRecoveryRegistrationStore(room,original,storage);
 assert.equal(before.write(candidate),true);
 const after=createRecoveryRegistrationStore(room,original,storage);
 assert.equal(after.read(),candidate);
 assert.equal(createRecoveryRegistrationStore(room,replacement,storage).read(),null);
 assert.equal(createRecoveryRegistrationStore(host,original,storage).read(),null);
 assert.equal(after.write(createRecoveryCode(host)),false);
 after.clear(createRecoveryCode(room));assert.equal(after.read(),candidate);
 after.clear(candidate);assert.equal(after.read(),null);
 const blocked=createRecoveryRegistrationStore(room,original,{getItem(){throw Error('Blocked')},setItem(){throw Error('Blocked')}});
 assert.equal(blocked.read(),null);assert.equal(blocked.write(candidate),false);assert.doesNotThrow(()=>blocked.clear(candidate));
});
test('recovered controller sees same seat, financial state, cards and private trade; former controller cannot use new view',()=>{
 const s=state();s.phase='PRE_ROLL';s.currentPlayerIndex=1;s.players[1].cash=4321;s.ownership[1]={ownerId:original,houses:0,mortgaged:false};
 s.players[1].powerCards=[{type:'RENT_SHIELD',used:false}];
 const next=changeSeatControl(s,original,false);
 const views=buildControllerViews(next,members,buildPlayerView);
 const own=views.find(x=>x.userId===replacement).view, other=views.find(x=>x.userId===host).view;
 const mapped=mapPlayerView(own,replacement);
 assert.equal(mapped.players[1].serverId,original);assert.equal(mapped.currentUserIndex,1);
 assert.equal(mapped.players[1].cash,4321);assert.equal(mapped.ownership[1].ownerId,1);
 assert.deepEqual(mapped.players[1].powerCards,s.players[1].powerCards);
 assert.equal(other.players[1].powerCards,null);assert.equal(own.players[0].powerCards,null);
 assert.throws(()=>mapPlayerView(own,original));
 assert.equal(canSubmitBoardAction('ROLL_DICE',mapped,replacement),true);
 assert.equal(canSubmitBoardAction('ROLL_DICE',mapped,original),false);
 assert.equal(powerCardPermission(0,'RENT_SHIELD',mapped,replacement).allowed,true);
 assert.equal(powerCardPermission(0,'RENT_SHIELD',mapped,original).allowed,false);
 assert.deepEqual({...next,revision:s.revision},s);
 // Normal engine action still uses stable identity.
 const rolled=applyAction(next,{actorId:original,actionId:crypto.randomUUID(),actionType:'ROLL_DICE',payload:{expectedRevision:next.revision},rng:()=>.15});
 assert.equal(rolled.state.revision,next.revision+1);
 assert.equal(rolled.state.rollAuditLog[0].playerId,original);
});
test('takeover and reclaim change only mode and revision; AI authorization is server derived',()=>{
 const s=state();s.phase='PRE_ROLL';s.currentPlayerIndex=1;
 const ai=changeSeatControl(s,original,true);
 assert.equal(getServerAiActor(ai),original);
 assert.deepEqual({...ai,revision:s.revision,players:ai.players.map(p=>p.id===original?{...p,isAI:false}:p)},s);
 const mapped=mapPlayerView(buildControllerViews(ai,members,buildPlayerView)[1].view,replacement);
 assert.equal(canSubmitBoardAction('ROLL_DICE',mapped,replacement),false);
 const resumed=changeSeatControl(ai,original,false);
 assert.deepEqual({...resumed,revision:s.revision},s);
 for(const phase of ['AUCTION','DEBT_SETTLEMENT','TRADE_RESPONSE','RBI_WORKOUT','RBI_AUDIT_REPORT']){
   assert.throws(()=>changeSeatControl({...s,phase},original,true));
   assert.equal(changeSeatControl({...s,phase},original,false).phase,phase);
 }
 assert.throws(()=>changeSeatControl(s,host,true));
 assert.throws(()=>changeSeatControl({...s,status:'FINISHED'},original,false));
});
test('controller view construction rejects duplicate controllers or stable seats',()=>{
 const s=state();
 assert.throws(()=>buildControllerViews(s,[members[0],{...members[1],seat_player_id:host}],buildPlayerView));
 assert.throws(()=>buildControllerViews(s,[members[0],{user_id:host,seat_player_id:original}],buildPlayerView));
 assert.throws(()=>buildControllerViews(s,[{user_id:replacement}],buildPlayerView));
 assert.equal(stablePlayerId(members[1]),original);
});
test('recovery migration mirrors, privilege restrictions, controller CAS, and private key transport',()=>{
 const sql=readFileSync(new URL('../multiplayer/014_secure_seat_recovery.sql',import.meta.url),'utf8');
 const migrations=new URL('../supabase/migrations/',import.meta.url);
 const file=readdirSync(migrations).find(x=>x.endsWith('royal_secure_seat_recovery.sql'));
 assert.equal(readFileSync(new URL(file,migrations),'utf8'),sql);
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.royal_seat_recovery_keys from public,anon,authenticated/);
 assert.match(sql,/where room_id=p_room_id for update/);
 assert.match(sql,/key_row\.key_hash is distinct from p_old_hash/);
 assert.match(sql,/set key_hash=p_next_hash/);
 assert.match(sql,/target\.last_seen_at > now\(\)-interval '2 minutes'/);
 assert.match(sql,/p_private_state is distinct from expected_state/);
 assert.match(sql,/coalesce\(seat_player_id,user_id\)=p_player_id/);
 const edge=readFileSync(new URL('../supabase/functions/royal-action/index.ts',import.meta.url),'utf8');
 assert.match(edge,/hashRecoverySecret\(body\.secret\)/);
 assert.match(edge,/p_actor_id:user\.id/);
 assert.match(edge,/royal_commit_controlled_transition/);
 assert.match(edge,/controlledPlayer\.isAI/);
 assert.match(edge,/target\.user_id !== user\.id/);
 const client=readFileSync(new URL('../multiplayer/client.js',import.meta.url),'utf8');
 assert.match(client,/operation:'recovery-claim',roomId:old\.roomId,secret:old\.secret,nextSecret:next\.secret/);
});

test('recovery clipboard writes the entire key and falls back to selected text and native copy',async()=>{
 const code=createRecoveryCode(room);let copied='',focusCount=0,selection=[];
 const field={value:code,focus(){focusCount++},select(){selection=[0,code.length]},setSelectionRange(a,b){selection=[a,b]}};
 assert.equal(await copyRecoveryCode(field,{navigator:{clipboard:{writeText:async value=>{copied=value}}},document:{}}),'copied');
 assert.equal(copied,code);assert.equal(focusCount,0);
 assert.equal(await copyRecoveryCode(field,{navigator:{clipboard:{writeText:async()=>{throw Error('Clipboard blocked')}}},document:{execCommand(command){assert.equal(command,'copy');assert.deepEqual(selection,[0,code.length]);return true}}}),'copied');
 assert.equal(await copyRecoveryCode(field,{navigator:{},document:{execCommand:()=>false}}),'selected');
 assert.deepEqual(selection,[0,code.length]);assert.equal(selectRecoveryCode(field),true);
 assert.equal(await copyRecoveryCode({...field,value:''},{navigator:{},document:{}}),'empty');
});

// Disposable PostgreSQL only; never accepts a connection URL or production credentials.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { createMatch, applyAction, buildPlayerView } from '../multiplayer/engine.mjs';
import { buildControllerViews } from '../multiplayer/seat-recovery.mjs';

const q = value => "'" + String(value).replaceAll("'", "''") + "'";
const j = value => q(JSON.stringify(value)) + '::jsonb';
const users = Array.from({length:8}, (_,i)=>'c0000000-0000-4000-8000-00000000000'+(i+1));
const members = ids => ids.map(user_id=>({user_id,seat_player_id:null}));
const views = (state,ids) => buildControllerViews(state,members(ids),buildPlayerView);
const room = n => 'd0000000-0000-4000-8000-00000000000'+n;
function request(state,actorId,actionType,payload={},now=1000) {
  const actionId=randomUUID();
  const result=applyAction(state,{actionId,actorId,actionType,payload:{...payload,expectedRevision:state.revision},now,autoRunAI:false});
  return {actorId,actionId,actionType,payload,expectedRevision:state.revision,...result};
}
function statement(roomId,ids,r,actor=r.actorId,player=r.actorId,payload=r.payload) {
  const result={revision:r.appliedRevision,actionId:r.actionId,actionType:r.actionType};
  return 'begin; set local role service_role; select public.royal_commit_controlled_transition('+
    [q(roomId),q(actor),q(player),q(r.actionId),r.expectedRevision,q(r.actionType),j(payload),j(r.state),j(views(r.state,ids)),j(r.historyEntries),j(result)].join(',')+
    ')::text as value; commit;';
}
export async function verifyTransactions(sql) {
  await sql('insert into auth.users(id) values '+users.map(id=>'('+q(id)+')').join(',')+';');
  async function seed(roomId,ids,state) {
    await sql('insert into public.royal_rooms(id,host_id,code,status) values('+[q(roomId),q(ids[0]),q('G2TEST'+roomId.slice(-1)),q('IN_MATCH')].join(',')+');'+
      'insert into public.royal_members(room_id,user_id,display_name,seat,ready,last_seen_at) values '+
      ids.map((id,i)=>'('+[q(roomId),q(id),q('Player '+i),i,true,'now()'].join(',')+')').join(',')+';'+
      'insert into public.royal_matches(room_id,revision,rules_version,private_state) values('+[q(roomId),state.revision,q('test'),j(state)].join(',')+');'+
      'insert into public.royal_player_views(room_id,user_id,revision,view_state) values '+
      views(state,ids).map(({userId,view})=>'('+[q(roomId),q(userId),state.revision,j(view)].join(',')+')').join(',')+';');
  }
  const read = async roomId => JSON.parse(await sql('select private_state::text as value from public.royal_matches where room_id='+q(roomId)+';'));
  const count = async (table,roomId) => Number(await sql('select count(*)::text as value from public.'+table+' where room_id='+q(roomId)+';'));
  async function race(roomId,ids,requests,rejection) {
    const outcomes=await Promise.allSettled(requests.map(r=>sql(statement(roomId,ids,r))));
    const successes=outcomes.map((o,i)=>o.status==='fulfilled'?i:-1).filter(i=>i>=0);
    assert.equal(successes.length,1,JSON.stringify(outcomes.map(o=>o.status==='rejected'?String(o.reason):o.status)));
    for(const outcome of outcomes.filter(o=>o.status==='rejected')) assert.match(String(outcome.reason),rejection);
    return requests[successes[0]];
  }
  async function verifyViews(roomId,ids,state) {
    for(const id of ids) {
      const v=JSON.parse(await sql('begin; set local role authenticated; set local "request.jwt.claim.sub" = '+q(id)+'; select jsonb_agg(view_state)::text as value from public.royal_player_views where room_id='+q(roomId)+'; commit;'));
      assert.equal(v.length,1,'RLS returns just own view'); assert.equal(v[0].revision,state.revision);
      assert.equal(v[0].viewerUserId,id);
      assert.ok(v[0].players.filter(p=>p.id!==id).every(p=>p.powerCards===null));
    }
  }
  // Fixture starts at a legal property decision, then the real engine and RPC open the auction.
  let state=createMatch({memberIds:users,hostId:users[0],auctionMode:'LIVE',rng:()=>.5});
  state.phase='ACTION_DECISION';state.players[0].position=1;
  const aRoom=room(1); await seed(aRoom,users,state);
  const opened=request(state,users[0],'PASS_PROPERTY');
  await sql(statement(aRoom,users,opened)); state=await read(aRoom);
  const workflowId=state.auction.workflowId,min=state.auction.minimumBid;
  const bids=users.map((id,i)=>request(state,id,'AUCTION_BID',{workflowId,bid:min+i*100},2000));
  const wonRace=await race(aRoom,users,bids,/Stale revision/);
  state=await read(aRoom); assert.equal(state.revision,2); assert.equal(state.auction.leaderId,wonRace.actorId);
  assert.equal(await count('royal_match_actions',aRoom),2);
  assert.ok(state.players.every(p=>p.cash===15000),'no deduction before settlement');
  await sql(statement(aRoom,users,wonRace));
  assert.equal((await read(aRoom)).revision,2);
  await assert.rejects(sql(statement(aRoom,users,wonRace,wonRace.actorId,wonRace.actorId,{...wonRace.payload,bid:9999})),/Conflicting duplicate action/);
  const nextId=users.find(id=>id!==state.auction.leaderId);
  const raised=request(state,nextId,'AUCTION_BID',{workflowId,bid:state.auction.highestBid+100},3000);
  await assert.rejects(sql(statement(aRoom,users,raised,users.find(id=>id!==nextId),nextId)),/Controller changed/);
  await sql(statement(aRoom,users,raised)); state=await read(aRoom);
  assert.throws(()=>request(state,users[0],'AUCTION_CLOSE',{workflowId},state.auction.deadline-1),/still open/);
  const price=state.auction.highestBid,leader=state.auction.leaderId;
  const closes=users.slice(0,2).map(id=>request(state,id,'AUCTION_CLOSE',{workflowId},state.auction.deadline));
  // Failure after state/action/view writes must roll back the entire transaction.
  const invalidClose={...closes[0],historyEntries:[...closes[0].historyEntries,{eventType:'private',eventData:{}}]};
  await assert.rejects(sql(statement(aRoom,users,invalidClose)),/Invalid match history entry/);
  assert.deepEqual(await read(aRoom),state);
  assert.equal(await count('royal_match_actions',aRoom),3);
  assert.equal(await count('royal_match_history',aRoom),0);
  await verifyViews(aRoom,users,state);
  const close=await race(aRoom,users,closes,/Stale revision/);
  state=await read(aRoom); assert.equal(state.phase,'POST_ROLL'); assert.equal(state.ownership[1].ownerId,leader);
  assert.equal(state.players.find(p=>p.id===leader).cash,15000-price);
  assert.ok(state.players.filter(p=>p.id!==leader).every(p=>p.cash===15000));
  assert.equal(await count('royal_match_history',aRoom),1);
  await sql(statement(aRoom,users,close)); assert.deepEqual(await read(aRoom),state);
  assert.equal(await count('royal_match_actions',aRoom),4);
  await verifyViews(aRoom,users,state);
  console.log('PASS eight competing bids, replay, conflicting ID, wrong controller, concurrent auction close, single debit and private recovery views');

  const ids=users.slice(0,2),bRoom=room(2);
  state=createMatch({memberIds:ids,hostId:ids[0],rng:()=>.5});
  state.round=4;state.currentPlayerIndex=1;state.phase='DEBT_SETTLEMENT';
  state.players[1].cash=0;state.players[1].rescueUsed=true;
  state.pendingDebt={playerId:ids[1],creditorId:null,amount:5000,reason:'Bank debt'};
  await seed(bRoom,ids,state);
  const bankrupt=[0,1].map(()=>request(state,ids[1],'CONFIRM_BANKRUPTCY',{confirm:true}));
  const accepted=await race(bRoom,ids,bankrupt,/Match is not active|Stale revision/);
  const finished=await read(bRoom); assert.equal(finished.status,'FINISHED'); assert.equal(finished.phase,'GAME_OVER');
  assert.equal(finished.round,4);assert.equal(finished.players[0].cash,15000);
  assert.equal(await count('royal_match_actions',bRoom),1);
  assert.equal(await sql('select status as value from public.royal_rooms where id='+q(bRoom)+';'),'FINISHED');
  await sql(statement(bRoom,ids,accepted)); assert.deepEqual(await read(bRoom),finished);
  await verifyViews(bRoom,ids,finished);
  console.log('PASS concurrent final bankruptcy, exactly-once finish, replay on finished match and recovery views');
  // Do not leave fixture rooms for legacy SQL suites that seed views from all members.
  await sql('delete from public.royal_rooms where id in ('+q(aRoom)+','+q(bRoom)+');');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  assert.ok(process.env.PG_CONTAINER,'Requires the disposable CI PostgreSQL service');
  const sql = query=>new Promise((resolve,reject)=>{
    const child=spawn('docker',['exec','-i',process.env.PG_CONTAINER,'psql','-U','postgres','-qAt','-v','ON_ERROR_STOP=1']);
    let out='',err='';child.stdout.on('data',d=>out+=d);child.stderr.on('data',d=>err+=d);
    child.on('error',reject);child.on('close',code=>code===0?resolve(out.trim()):reject(new Error(err)));
    child.stdin.on('error',reject);child.stdin.end(query);
  });
  await verifyTransactions(sql);
}

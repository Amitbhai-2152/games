import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
const client = createClient('https://rbpplsyftqzojpvloezz.supabase.co','sb_publishable__Jbh2PPbxQCh5756gJsmRg_gXtUlbmM');
let authPending;
async function authenticate(){
 if(!authPending) authPending=(async()=>{
 const {data,error}=await client.auth.getSession(); if(error) throw error;
 if(data.session) return data.session.user;
 const result=await client.auth.signInAnonymously(); if(result.error) throw result.error;
 return result.data.user;
 })().finally(()=>{authPending=null});
 return authPending;
}
export async function getCurrentUserId(){
 const user=await authenticate();
 if(!user?.id)throw new Error('Authentication required');
 return user.id;
}
async function rpc(name,args){await authenticate();const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
async function invokeAction(body){await authenticate();const {data,error}=await client.functions.invoke('royal-action',{body});if(error)throw error;return data;}
export async function createRoom(name){
 const result=await invokeAction({operation:'room-create',displayName:name});
 if(typeof result?.roomId!=='string')throw new Error('Room creation response is invalid');
 return result.roomId;
}
export async function joinRoom(code,name){
 const result=await invokeAction({operation:'room-join',inviteCode:code,displayName:name});
 if(typeof result?.roomId!=='string')throw new Error('Room join response is invalid');
 return result.roomId;
}
export async function readRoom(id){
 await authenticate();
 const room=await client.from('royal_rooms').select('id,code,host_id,status,config,revision').eq('id',id).single();
 if(room.error)throw room.error;
 const members=await client.from('royal_members').select('user_id,display_name,joined_at,ready,seat,connected,last_seen_at').eq('room_id',id).order('joined_at');
 if(members.error)throw members.error;
 const session=await client.auth.getSession();
 return {...room.data,members:members.data,currentUserId:session.data.session?.user?.id||null};
}

export async function heartbeat(roomId){
 return rpc('royal_heartbeat',{p_room_id:roomId});
}

export async function startMatch(roomId){
 await authenticate();
 const {data,error}=await client.functions.invoke('royal-action',{body:{operation:'start',roomId}});
 if(error)throw error;
 return data;
}

export async function readPlayerView(roomId){
 await authenticate();
 const {data:session,error:sessionError}=await client.auth.getSession();
 if(sessionError)throw sessionError;
 const userId=session.session?.user?.id;
 if(!userId)throw new Error('Authentication required');
 const {data,error}=await client.from('royal_player_views').select('revision,view_state')
  .eq('room_id',roomId).eq('user_id',userId).single();
 if(error)throw error;
 return data;
}

export async function readMatchHistoryPage(roomId,cursor=null,pageSize=50){
 if(typeof roomId!=='string'||!roomId)throw new Error('Invalid history room');
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>50)throw new Error('Invalid history page size');
 if(cursor!==null&&(!Number.isSafeInteger(cursor.appliedRevision)||cursor.appliedRevision<1||
  !Number.isSafeInteger(cursor.eventIndex)||cursor.eventIndex<0||cursor.eventIndex>255))throw new Error('Invalid history cursor');
 return await rpc('royal_read_match_history',{
  p_room_id:roomId,p_before_revision:cursor?.appliedRevision??null,
  p_before_event_index:cursor?.eventIndex??null,p_page_size:pageSize
 });
}

export async function submitMatchAction(roomId,action){
 await authenticate();
 const {data,error}=await client.functions.invoke('royal-action',{
  body:{
   operation:'action',roomId,
   actionId:action.actionId,
   expectedRevision:action.expectedRevision,
   actionType:action.actionType,
   payload:action.payload
  }
 });
 if(error)throw error;
 return data;
 return data;
}

export async function advanceAiTurn(roomId,expectedRevision){
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error('Invalid AI turn revision');
 await authenticate();
 const {data,error}=await client.functions.invoke('royal-action',{
  body:{operation:'ai-turn',roomId,actionId:crypto.randomUUID(),expectedRevision}
 });
 if(error)throw error;
 return data;
}

export async function setReady(roomId,ready){
 return rpc('royal_set_ready',{p_room_id:roomId,p_ready:ready});
}

export async function setRoomConfig(roomId,config){
 return rpc('royal_set_config',{p_room_id:roomId,p_config:config});
}

export async function leaveRoom(roomId){
 return rpc('royal_leave_room',{p_room_id:roomId});
}

export function subscribeToRoom(roomId,onChange){
 const channel=client.channel(`royal-room:${roomId}`)
  .on('postgres_changes',{event:'*',schema:'public',table:'royal_rooms',filter:`id=eq.${roomId}`},onChange)
  .on('postgres_changes',{event:'*',schema:'public',table:'royal_members',filter:`room_id=eq.${roomId}`},onChange);
 channel.subscribe();
 return ()=>client.removeChannel(channel);
}

export async function subscribeToPlayerView(roomId,onChange,onStatus=()=>{}){
 await authenticate();
 const {data,error}=await client.auth.getSession();
 if(error)throw error;
 const userId=data.session?.user?.id;
 if(!userId)throw new Error('Authentication required');
 const channel=client.channel(`royal-player-view:${roomId}:${userId}`)
  .on('postgres_changes',{
   event:'*',schema:'public',table:'royal_player_views',filter:`room_id=eq.${roomId}`
  },payload=>{
   if(payload.new?.user_id===userId)onChange(payload.new);
  });
 channel.subscribe(status=>onStatus(status));
 return ()=>client.removeChannel(channel);
}

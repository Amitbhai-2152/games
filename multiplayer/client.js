import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import { isFreshManualDialogueEvent } from './manual-dialogue.mjs';
import { withTimeout } from './presentation-events.mjs';
import { parseRecoveryCode } from './seat-recovery.mjs';
const client = createClient('https://qpqxydyveqrbdppuezrl.supabase.co','sb_publishable_yeunnFaorFkwCq9kR5bMHg_SN9sIM6K',{
 auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}
});
let authPending;
let turnstileScript;
let captchaWidget;
let captchaResolve;
let captchaReject;
function captchaToken(){
 const siteKey=window.ROYAL_TURNSTILE_SITE_KEY;
 if(typeof siteKey!=='string'||!siteKey.trim())return Promise.reject(new Error('Anonymous sign-in protection is not configured'));
 if(!turnstileScript){
  turnstileScript=new Promise((resolve,reject)=>{
   if(window.turnstile){resolve();return;}
   const script=document.createElement('script');
   script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
   script.async=true;script.defer=true;script.onload=resolve;script.onerror=()=>reject(new Error('CAPTCHA could not be loaded'));
   document.head.append(script);
  }).catch(error=>{turnstileScript=null;throw error;});
 }
 return turnstileScript.then(()=>new Promise((resolve,reject)=>{
  let container=document.getElementById('royal-turnstile');
  if(!container){container=document.createElement('div');container.id='royal-turnstile';document.body.append(container);}
  captchaResolve=resolve;
  captchaReject=reject;
  const options={sitekey:siteKey,callback:token=>{captchaResolve?.(token);captchaResolve=null;captchaReject=null;},
   'expired-callback':()=>{captchaReject?.(new Error('CAPTCHA expired. Try again.'));captchaResolve=null;captchaReject=null;},
   'error-callback':()=>{captchaReject?.(new Error('CAPTCHA verification failed. Try again.'));captchaResolve=null;captchaReject=null;return true;}};
  try{
   if(captchaWidget!==undefined)window.turnstile.reset(captchaWidget);
   else captchaWidget=window.turnstile.render(container,options);
   if(captchaWidget===undefined||captchaWidget===null)reject(new Error('CAPTCHA could not be initialized'));
  }catch(error){reject(error);}
 }));
}
async function authenticate(allowAnonymous=true){
 if(!authPending) authPending=(async()=>{
 const {data,error}=await withTimeout(client.auth.getSession(),8000,'Local session read timed out'); if(error) throw error;
 if(data.session) return data.session.user;
 if(!allowAnonymous) throw new Error('This match belongs to another authenticated session. Restore that browser session to reconnect.');
 const token=await captchaToken();
 const result=await client.auth.signInAnonymously({options:token?{captchaToken:token}:{}});
 if(result.error) throw result.error;
 return result.data.user;
 })().finally(()=>{authPending=null});
 return authPending;
}
export async function getCurrentUserId(options={}){
 const user=await authenticate(options.allowAnonymous!==false);
 if(!user?.id)throw new Error('Authentication required');
 return user.id;
}
async function rpc(name,args,allowAnonymous=true){await authenticate(allowAnonymous);const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
async function invokeAction(body,allowAnonymous=true){await authenticate(allowAnonymous);const {data,error}=await client.functions.invoke('royal-action',{body});if(error)throw error;return data;}
export async function createRoom(name){
 const result=await invokeAction({operation:'room-create',displayName:name});
 if(typeof result?.roomId!=='string')throw new Error('Room creation response is invalid');
 return result.roomId;
}
export async function joinRoom(code,name){
 // RLS exposes only rooms in which this authenticated identity already has a seat.
 // Reopening an existing invitation must not overwrite the host's name or create a second identity.
 await authenticate();
 const existing=await client.from('royal_rooms').select('id').eq('code',code).maybeSingle();
 if(existing.error)throw existing.error;
 if(existing.data?.id){await heartbeat(existing.data.id);return existing.data.id;}
 const result=await invokeAction({operation:'room-join',inviteCode:code,displayName:name});
 if(typeof result?.roomId!=='string')throw new Error('Room join response is invalid');
 return result.roomId;
}
export async function searchPublicMatch(ticketId,mode='search',displayName=''){
 return invokeAction({operation:'smart-matchmaking',ticketId,mode,displayName},mode==='search');
}
export async function readRoom(id){
 await authenticate(false);
 let room=await client.from('royal_rooms').select('id,code,host_id,status,config,revision,public_match').eq('id',id).single();
 // Compatibility while the additive public-match column is not deployed.
 if(room.error && ['42703','PGRST204'].includes(room.error.code)){
  room=await client.from('royal_rooms').select('id,code,host_id,status,config,revision').eq('id',id).single();
 }
 if(room.error)throw room.error;
 const members=await client.from('royal_members').select('user_id,display_name,joined_at,ready,seat,connected,last_seen_at').eq('room_id',id).order('joined_at');
 if(members.error)throw members.error;
 const session=await client.auth.getSession();
 return {...room.data,members:members.data,currentUserId:session.data.session?.user?.id||null};
}

export async function heartbeat(roomId){
 await authenticate(false);
 const {data,error}=await client.rpc('royal_heartbeat',{p_room_id:roomId});if(error)throw error;return data;
}

// Recovery secrets are sent only in an authenticated POST body, never in a URL.
export async function registerRecoveryCode(code) {
 const {roomId,secret}=parseRecoveryCode(code);
 return await invokeAction({operation:'recovery-register',roomId,secret},false);
}
export async function recoverPlayerSeat(oldCode,nextCode) {
 const old=parseRecoveryCode(oldCode),next=parseRecoveryCode(nextCode);
 if(old.roomId!==next.roomId||old.secret===next.secret)throw new Error('Invalid recovery request');
 return await invokeAction({operation:'recovery-claim',roomId:old.roomId,secret:old.secret,nextSecret:next.secret},true);
}
export async function readSeatRoster(roomId) {
 await authenticate(false);
 const {data:room,error:roomError}=await client.from('royal_rooms').select('host_id,status,public_match').eq('id',roomId).single();
 if(roomError)throw roomError;
 const {data:members,error}=await client.from('royal_members').select('user_id,seat_player_id,display_name,seat,connected,last_seen_at,public_ai_consent').eq('room_id',roomId).order('seat');
 if(error)throw error;
 return {hostId:room.host_id,status:room.status,publicMatch:room.public_match===true,members};
}
export async function requestTemporaryAi(roomId,playerId,expectedRevision) {
 return await invokeAction({operation:'seat-takeover',roomId,playerId,expectedRevision},false);
}
export async function resumeHumanSeat(roomId,expectedRevision) {
 return await invokeAction({operation:'seat-resume',roomId,expectedRevision},false);
}

export async function startMatch(roomId){
 await authenticate(false);
 const {data,error}=await client.functions.invoke('royal-action',{body:{operation:'start',roomId,liveAuction:true}});
 if(error)throw error;
 return data;
}

export async function readAuctionClock(roomId){
 const result=await invokeAction({operation:'auction-clock',roomId},false);
 if(!Number.isSafeInteger(result?.serverNow))throw new Error('Invalid auction clock');
 return result.serverNow;
}

export async function readPlayerView(roomId){
 const user=await authenticate(false);
 const userId=user?.id;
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
 },false);
}

export async function submitMatchAction(roomId,action){
 await authenticate(false);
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

export async function sendManualDialogue(roomId,dialogueId,eventId=crypto.randomUUID()){
 if(typeof roomId!=='string'||!roomId||!Number.isInteger(dialogueId)||dialogueId<0||dialogueId>11||
  typeof eventId!=='string'||!/^[0-9a-f-]{36}$/i.test(eventId))throw new Error('Invalid manual dialogue');
 const result=await invokeAction({operation:'manual-dialogue',roomId,dialogueId,eventId},false);
 if(!result?.event||result.event.room_id!==roomId||result.event.event_id!==eventId)throw new Error('Manual dialogue response is invalid');
 return result.event;
}

export async function advanceAiTurn(roomId,expectedRevision){
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw new Error('Invalid AI turn revision');
 await authenticate(false);
 const {data,error}=await client.functions.invoke('royal-action',{
  body:{operation:'ai-turn',roomId,actionId:crypto.randomUUID(),expectedRevision}
 });
 if(error)throw error;
 return data;
}

export async function setReady(roomId,ready){
 return rpc('royal_set_ready',{p_room_id:roomId,p_ready:ready},false);
}

export async function setRoomConfig(roomId,config){
 return rpc('royal_set_config',{p_room_id:roomId,p_config:config},false);
}

export async function leaveRoom(roomId){
 return rpc('royal_leave_room',{p_room_id:roomId},false);
}

export function subscribeToRoom(roomId,onChange){
 const channel=client.channel(`royal-room:${roomId}`)
  .on('postgres_changes',{event:'*',schema:'public',table:'royal_rooms',filter:`id=eq.${roomId}`},onChange)
  .on('postgres_changes',{event:'*',schema:'public',table:'royal_members',filter:`room_id=eq.${roomId}`},onChange);
 channel.subscribe(status=>{if(status==='SUBSCRIBED')onChange();});
 return ()=>client.removeChannel(channel);
}

export async function subscribeToPlayerView(roomId,onChange,onStatus=()=>{},onDialogue=()=>{}){
 const user=await authenticate(false);
 const userId=user?.id;
 if(!userId)throw new Error('Authentication required');
 let dialogueReady=false;
 let dialogueSubscribedAt=0;
 const channel=client.channel(`royal-player-view:${roomId}:${userId}:${crypto.randomUUID()}`)
  .on('postgres_changes',{
   event:'*',schema:'public',table:'royal_player_views',filter:`room_id=eq.${roomId}`
  },payload=>{
   if(payload.new?.user_id===userId)onChange(payload.new);
  })
  .on('postgres_changes',{
   event:'INSERT',schema:'public',table:'royal_match_dialogues',filter:`room_id=eq.${roomId}`
  },payload=>{
   const row=payload.new;
   if(!dialogueReady||row?.room_id!==roomId)return;
   if(!isFreshManualDialogueEvent(row,dialogueSubscribedAt))return;
   onDialogue(row);
  });
 channel.subscribe(status=>{
  if(status==='SUBSCRIBED'){
   dialogueReady=true;
   dialogueSubscribedAt=Date.now();
  }else if(['CHANNEL_ERROR','TIMED_OUT','CLOSED'].includes(status))dialogueReady=false;
  onStatus(status);
 });
 return ()=>client.removeChannel(channel);
}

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
async function rpc(name,args){await authenticate();const {data,error}=await client.rpc(name,args);if(error)throw error;return data;}
export async function createRoom(name){return rpc('royal_create_room',{player_name:name});}
export async function joinRoom(code,name){return rpc('royal_join_room',{invite:code,player_name:name});}
export async function readRoom(id){
 await authenticate();
 const room=await client.from('royal_rooms').select('id,code,host_id').eq('id',id).single();
 if(room.error)throw room.error;
 const members=await client.from('royal_members').select('user_id,display_name,joined_at').eq('room_id',id).order('joined_at');
 if(members.error)throw members.error;
 return {...room.data,members:members.data};
}

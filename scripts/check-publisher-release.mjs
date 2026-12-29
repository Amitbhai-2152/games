// Basic Launch preflight: no network, no deployment, no production credentials.
import { readdirSync, readFileSync, lstatSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join, relative, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const approved=[
 'bharatiya_vyapari_FINAL (2).html','index.html','multiplayer/board-state.mjs','multiplayer/board.js',
 'multiplayer/cinematic-state.mjs','multiplayer/cinematic.css','multiplayer/cinematic.js','multiplayer/client.js',
 'multiplayer/engine.mjs','multiplayer/index.html','multiplayer/manual-dialogue.mjs','multiplayer/presentation-events.mjs',
 'multiplayer/recovery.css','multiplayer/room-config.mjs','multiplayer/seat-recovery.mjs',
 'publisher/board-layout.css','publisher/english-catalog.mjs','publisher/localize.mjs','publisher/menu.css','publisher/menu.mjs'
].sort();
const approvedHosts=new Set(['cdnjs.cloudflare.com','fonts.googleapis.com','tailwindcss.com','cdn.jsdelivr.net','challenges.cloudflare.com','qpqxydyveqrbdppuezrl.supabase.co']);
export function auditPublisherBundle(directory) {
 const base=resolve(directory),files=[];
 const walk=dir=>{
  for(const name of readdirSync(dir)){
   const path=join(dir,name),stat=lstatSync(path);
   if(stat.isSymbolicLink())throw Error('Symlink not allowed: '+name);
   if(stat.isDirectory())walk(path);
   else if(stat.isFile())files.push(relative(base,path).replaceAll('\\','/'));
   else throw Error('Unsupported file: '+name);
  }
 };
 walk(base);files.sort();
 if(JSON.stringify(files)!==JSON.stringify(approved))throw Error('Bundle contains missing or unapproved files');
 let bytes=0;const hosts=new Set(),manifest=[];
 for(const path of files){
  const data=readFileSync(join(base,path));bytes+=data.length;
  const content=data.toString('utf8');
  if(/rbpplsyftqzojpvloezz|sb_secret_[\w-]+|sbp_[a-f0-9]{20,}/i.test(content))throw Error('Production reference or private credential pattern: '+path);
  for(const match of content.matchAll(/https?:\/\/([a-zA-Z0-9.-]+)/g)){
   const host=match[1].toLowerCase();
   if(!approvedHosts.has(host))throw Error('Unreviewed external host: '+host+' in '+path);
   hosts.add(host);
  }
  manifest.push({path,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')});
 }
 if(bytes>20_000_000)throw Error('Bundle exceeds 20 MB mobile-homepage size target');
 const html=readFileSync(join(base,'bharatiya_vyapari_FINAL (2).html'),'utf8');
 const ending=readFileSync(join(base,'multiplayer/cinematic.js'),'utf8');
 if(/id="fullscreenBtn"|toggleLaptopFullscreen\(|requestFullscreen\(/.test(html)||/displayFor\(|data-action="fullscreen"|game-ending\.mp4/.test(ending))throw Error('Restricted fullscreen or ending media path remains');
 const client=readFileSync(join(base,'multiplayer/client.js'),'utf8');
 if(!client.includes('https://qpqxydyveqrbdppuezrl.supabase.co'))throw Error('Expected separate public backend missing');
 return {status:'PASS',fileCount:files.length,bytes,limitBytes:20_000_000,referencedHosts:[...hosts].sort(),manifest,
  qualification:'Static size and source checks only; indirect network downloads, actual latency, licensing, privacy review and live portal access are not verified.'};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const tmp=process.argv[2]?null:mkdtempSync(join(tmpdir(),'royal-release-audit-'));
 try{
  const directory=process.argv[2]||join(tmp,'site');
  if(tmp)execFileSync(process.execPath,[join(root,'scripts/prepare-publisher-preview.mjs'),directory]);
  console.log(JSON.stringify(auditPublisherBundle(directory),null,2));
 }finally{if(tmp)rmSync(tmp,{recursive:true,force:true});}
}

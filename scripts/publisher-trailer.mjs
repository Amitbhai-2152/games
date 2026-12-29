// Review-only recording of ordinary local game interactions. No audio, online
// calls, production data or changes to the packaged game.
import assert from 'node:assert/strict';
import {writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

export async function recordPublisherTrailers({call,evaluate,waitFor,url,temp,reviewDir}){
 await call('Network.enable');
 await call('Network.setBlockedURLs',{urls:['https://*']});
 await call('Network.setCacheDisabled',{cacheDisabled:true});
 const duration=16000,coverTime=1000;
 const sizes=[{width:1920,height:1080,dpr:1,mobile:false,name:'landscape'},{width:540,height:810,dpr:2,mobile:true,name:'portrait'}];
 const capture=async()=>Buffer.from((await call('Page.captureScreenshot',{format:'jpeg',quality:86,fromSurface:true})).data,'base64');
 const click=async selector=>{
  await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e||e.disabled)throw Error('Unavailable control');e.scrollIntoView({block:'center',behavior:'instant'});e.click()})()`);
 };
 const roll='#rollDiceBtn',buy='#spotlightActionArea button[onclick="handleBuyProperty()"]';
 for(const {width,height,dpr,mobile,name} of sizes){
  const framesDir=mkdtempSync(join(temp,'trailer-'));
  try{
   await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:dpr,mobile});
   await call('Page.navigate',{url:url+'cover-art'});
   await waitFor('location.pathname==="/cover-art"&&document.readyState==="complete"&&document.querySelectorAll(".tile").length===24');
   const cover=await capture();writeFileSync(join(framesDir,'cover.jpg'),cover);
   await call('Page.navigate',{url:'about:blank'});
   await waitFor('location.href==="about:blank"');
   await call('Storage.clearDataForOrigin',{origin:new URL(url).origin,storageTypes:'indexeddb,local_storage'});
   await call('Page.navigate',{url:url+'play/bharatiya_vyapari_FINAL%20(2).html?mode=local&lang=en'});
   await waitFor('location.pathname.includes("/play/")&&typeof gameState!=="undefined"&&!document.querySelector("#setupModal").classList.contains("hidden")&&!gameState.started');
   await evaluate('document.getElementById("playerCountBtn2").click();if(setupConfig.slots[1].isAI)toggleSlotAI(1);if(soundEnabled)toggleSound()');
   await click('#setupModal button[onclick="startNewVyapariGame()"]');
   await waitFor('gameState.started&&gameState.phase==="PRE_ROLL"');
   await evaluate('window.__testDice=[1,3,1,3];getUnbiasedCryptoDie=()=>{const die=window.__testDice.shift();return {die,raw:die-1,cryptoSecure:false}};document.documentElement.style.cursor="none"');
   // Test-only dice fixture; no money or ownership is injected. The normal
   // roll, purchase, end-turn, and rent handlers execute in real time.
   const frames=[],started=performance.now();
   let actionError=null,completed=false;
   const actions=(async()=>{
    await delay(1000);
    await click(roll);
    await waitFor('gameState.phase==="ACTION_DECISION"&&gameState.players[0].position===4');
    await evaluate(`document.querySelector(${JSON.stringify(buy)}).scrollIntoView({block:"center",behavior:"instant"})`);
    await delay(1500);
    await click(buy);
    assert.equal(await evaluate('gameState.ownership[4].ownerId'),0);
    assert.equal(await evaluate('gameState.players[0].cash'),14300);
    await delay(1600);
    await click('#endTurnBtn');
    await waitFor('gameState.currentPlayerIndex===1&&gameState.phase==="PRE_ROLL"');
    await delay(850);
    await click(roll);
    await waitFor('gameState.phase==="POST_ROLL"&&gameState.players[1].position===4');
    assert.equal(await evaluate('gameState.players[1].cash<15000&&gameState.players[0].cash>14300'),true,'rent not paid');
    completed=true;
   })().catch(e=>{actionError=e});
   while(performance.now()-started<duration){
    const ts=performance.now()-started;
    const image=await capture(),file='frame-'+String(frames.length).padStart(5,'0')+'.jpg';
    writeFileSync(join(framesDir,file),image);
    frames.push({file,ts});
    if(actionError)throw actionError;
    await delay(Math.max(0,83-(performance.now()-started-ts)));
   }
   if(!completed)throw actionError||Error('Gameplay did not finish within preview time');
   await actions;
   assert.ok(frames.length>=75,'Not enough real gameplay frames');
   // Use recorded wall-clock intervals, not an accelerated gameplay montage.
   const lines=["file 'cover.jpg'","duration "+(coverTime/1000)];
   for(let i=0;i<frames.length;i++){
    const end=i+1<frames.length?frames[i+1].ts:duration;
    lines.push("file '"+frames[i].file+"'","duration "+((end-frames[i].ts)/1000).toFixed(5));
   }
   lines.push("file '"+frames.at(-1).file+"'");
   const list=join(framesDir,'frames.txt');writeFileSync(list,lines.join('\n')+'\n');
   const output=join(reviewDir,'preview-'+name+'.mp4');
   execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-n','-f','concat','-safe','1','-i',list,'-an','-vf',`scale=${width*dpr}:${height*dpr}:flags=lanczos,fps=30,format=yuv420p`,'-c:v','libx264','-preset','fast','-crf','20','-threads','2','-movflags','+faststart','-t','17',output],{timeout:90000});
   const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',output],{encoding:'utf8'}));
   assert.equal(info.streams.length,1);assert.equal(info.streams[0].codec_type,'video');assert.equal(info.streams[0].codec_name,'h264');
   assert.deepEqual([info.streams[0].width,info.streams[0].height],[width*dpr,height*dpr]);
   assert.ok(+info.format.duration>=15&&+info.format.duration<=20);
   assert.ok(+info.format.size<=50_000_000);
   console.log('PASS original gameplay preview '+name+' '+info.streams[0].width+'×'+info.streams[0].height+', '+info.format.duration+'s, '+info.format.size+' bytes, silent, '+frames.length+' captured frames');
  }finally{rmSync(framesDir,{recursive:true,force:true});}
 }
}

import {englishCatalog} from './english-catalog.mjs';
export const LANGUAGE_KEY='royal-publisher-language-v2';
export const supportedLanguage=value=>value==='hi'?'hi':'en';
export function readLanguage(storage,search=''){
 const explicit=new URLSearchParams(search).get('lang');
 if(explicit==='en'||explicit==='hi')return explicit;
 try{return supportedLanguage(storage?.getItem(LANGUAGE_KEY));}catch{return 'en';}
}
export function lobbyEntryMode({requested,invited,pending,recover}){
 // Existing work always outranks a fresh navigation choice.
 if(pending)return 'public';
 if(invited)return 'friends';
 if(recover)return 'recover';
 return requested==='public'||requested==='friends'?requested:'all';
}
const devanagari=/[\u0900-\u097f]/u;
const normalize=s=>s.trim().replace(/\s+/gu,' ');
const catalog=new Map(Object.entries(englishCatalog).map(([k,v])=>[normalize(k),v]));
// Use complete phrases before individual tokens. Single-word entries only
// match whole word boundaries; numeric amounts, HTML, IDs and values are untouched.
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const keys=[...catalog.keys()].filter(k=>k.length>2&&devanagari.test(k)).sort((a,b)=>b.length-a.length);
const phrasePattern=new RegExp('(?<![\\u0900-\\u097f])(?:'+keys.map(escape).join('|')+')(?![\\u0900-\\u097f])','gu');
const liveTemplates=[
 [new RegExp("^नया लाइव इवेंट: (.+?)$",'u'),m=>"New live event: "+englishText(m[1])+""],
 [new RegExp("^(.+?): (.+?)/3 शेष$",'u'),m=>""+m[1]+": "+m[2]+"/3 remaining"],
 [new RegExp("^(.+?) कारागार से रिहा हो गए! अब सामान्य पासा फेंकें।$",'u'),m=>""+m[1]+" left jail! Roll the dice normally."],
 [new RegExp("^(.+?) कारागार में हैं। अगली बारी में जोड़ा लाएं या ₹500 ज़ुर्माना दें।$",'u'),m=>""+m[1]+" is in jail. Roll doubles next turn or pay the ₹500 fine."],
 [new RegExp("^(.+?) को (.+?) प्रारंभ वेतन मिला!$",'u'),m=>""+m[1]+" received "+m[2]+" START salary!"],
 [new RegExp("^(.+?) प्रारंभ \\(START\\) पर पहुँचे!$",'u'),m=>""+m[1]+" reached START!"],
 [new RegExp("^(.+?) कारागार में केवल भ्रमण \\(Just Visiting\\) पर हैं — कोई शुल्क नहीं।$",'u'),m=>""+m[1]+" is just visiting jail — no fee."],
 [new RegExp("^(.+?) ने विश्राम गृह जैकपॉट \\((.+?)\\) जीता!$",'u'),m=>""+m[1]+" won the Rest House jackpot ("+m[2]+")!"],
 [new RegExp("^(.+?) \\[योग (.+?)\\]: (.+?)!$",'u'),m=>""+englishText(m[1])+" [total "+m[2]+"]: "+englishText(m[3])+"!"],
 [new RegExp("^(.+?) उपलब्ध है \\((.+?)\\)। खरीदें या नीलामी में छोड़ें!$",'u'),m=>""+englishText(m[1])+" is available ("+m[2]+"). Buy or pass to auction!"],
 [new RegExp("^(.+?) अपने ही शहर (.+?) में पधारे हैं।$",'u'),m=>""+m[1]+" landed on their own city, "+englishText(m[2])+"."],
 [new RegExp("^(.+?) गिरवी रखा है — कोई किराया देय नहीं!$",'u'),m=>""+englishText(m[1])+" is mortgaged — no rent is due!"],
 [new RegExp("^(.+?) कारागार में हैं — किराया नहीं लगेगा!$",'u'),m=>""+m[1]+" is in jail — no rent is charged!"],
 [new RegExp("^(.+?) के रेंट शील्ड कवच ने किराया बचा लिया!$",'u'),m=>""+m[1]+" saved rent with Rent Shield!"],
 [new RegExp("^(.+?) अब (.+?) के स्वामी हैं!$",'u'),m=>""+m[1]+" now owns "+englishText(m[2])+"!"],
 [new RegExp("^वैध बोली कम से कम (.+?) होनी चाहिए।$",'u'),m=>"A valid bid must be at least "+m[1]+"."],
 [new RegExp("^(.+?) ने गुप्त बोली से (.+?) जीता!$",'u'),m=>""+m[1]+" won "+englishText(m[2])+" with a sealed bid!"],
 [new RegExp("^(.+?) और (.+?) के बीच व्यापार पूरा हुआ!$",'u'),m=>"Trade completed between "+m[1]+" and "+m[2]+"!"],
 [new RegExp("^प्रस्ताव रद्द: (.+?)$",'u'),m=>"Offer cancelled: "+englishText(m[1])+""],
 [new RegExp("^(.+?) में (.+?) निर्मित!$",'u'),m=>""+englishText(m[2])+" built in "+englishText(m[1])+"!"],
 [new RegExp("^(.+?) को कारागार \\(जेल\\) भेज दिया गया!$",'u'),m=>""+m[1]+" was sent to jail!"],
 [new RegExp("^(.+?) दिवालिया हो गए!$",'u'),m=>""+m[1]+" went bankrupt!"],
 [new RegExp("^⚠️ आगामी चेतावनी: अगले राउंड \\((.+?)\\) के अंत में RBI लाइसेंस ऑडिट! शुल्क: (.+?)$",'u'),m=>"⚠️ Upcoming RBI license audit at the end of Round "+m[1]+"! Fee: "+m[2]+""],
 [new RegExp("^(.+?) का रेंट शील्ड कवच!$",'u'),m=>""+m[1]+"’s Rent Shield!"],
 [new RegExp("^(.+?) पर IT Raid!$",'u'),m=>"Income Tax Raid on "+m[1]+"!"],
 [new RegExp("^(.+?) \\(10% नकदी\\) जब्त कर विश्राम गृह जैकपॉट तिजोरी में जमा!$",'u'),m=>""+m[1]+" (10% cash) taken and added to the Rest House jackpot!"],
 [new RegExp("^(.+?) खिंचकर (.+?) पहुँचे!$",'u'),m=>""+m[1]+" was pulled to "+englishText(m[2])+"!"],
 [new RegExp("^सक्रिय रेंट शील्ड ने (.+?) का पूरा किराया रोक दिया!$",'u'),m=>"Rent Shield blocked the full "+m[1]+" rent!"],
 [new RegExp("^(.+?) पूरा किराया देय है; नकदी कम होने पर सामान्य ऋण-निपटान लागू होगा।$",'u'),m=>"Full rent of "+m[1]+" is due; normal debt settlement applies if cash is insufficient."],
 [new RegExp("^(.+?) सीधे (.+?) पहुँचे!$",'u'),m=>""+m[1]+" travelled directly to "+englishText(m[2])+"!"],
 [new RegExp("^(.+?) ने जीती स्वर्ण तिजोरी!$",'u'),m=>""+m[1]+" won the golden jackpot!"],
 [new RegExp("^(.+?) ने स्वर्ण तिजोरी जीती!$",'u'),m=>""+m[1]+" won the golden jackpot!"],
 [new RegExp("^दोहरा छक्का लाने पर (.+?) का पूरा जैकपॉट मिला!$",'u'),m=>"Rolling double sixes won the full "+m[1]+" jackpot!"],
 [new RegExp("^(.+?) को मिले (.+?)!$",'u'),m=>""+m[1]+" received "+m[2]+"!"],
 [new RegExp("^(.+?) का 100% किराया माफ़!$",'u'),m=>""+m[1]+"’s rent was fully waived!"],
 [new RegExp("^(.+?) में (.+?) को देय किराया कवच ने ब्लॉक कर दिया!$",'u'),m=>"Rent Shield blocked rent owed to "+m[2]+" for "+englishText(m[1])+"!"],
 [new RegExp("^(.+?) ने नीलामी जीती$",'u'),m=>""+m[1]+" won the auction"],
 [new RegExp("^(.+?) — 3 वित्तीय संकट$",'u'),m=>""+m[1]+" — 3 financial crises"],
 [new RegExp("^(.+?) का जैकपॉट मिला!$",'u'),m=>"Won the "+m[1]+" jackpot!"],
 [/^(.+?) कहते हैं:$/u,m=>m[1]+' says:'],
 [/^वर्तमान न्यूनतम नेट-वर्थ: (.+?) \((₹[\d,.]+)\)।$/u,m=>'Current lowest net worth: '+m[1]+' ('+m[2]+').'],
 [/^(.+?) ने पासा फेंका: (\d+) \+ (\d+) = (\d+)।$/u,m=>m[1]+' rolled '+m[2]+' + '+m[3]+' = '+m[4]+'.'],

 [/^(.+?) की बारी(?:\s*\(कारागार में\))?$/u,(m)=>m[1]+"'s turn"+(m[0].includes('(कारागार में)')?' (in jail)':'')],
 [/^जोड़ा फेंकने का प्रयास \((\d+)\/3\)$/u,m=>'Try rolling doubles ('+m[1]+'/3)'],
 [/^राउंड (\d+) ऑडिट \(चरण (\d+)\)$/u,m=>'Round '+m[1]+' audit (stage '+m[2]+')'],
 [/^ऑडिट: राउंड (\d+) \((\d+) राउंड शेष\)$/u,m=>'Audit: Round '+m[1]+' ('+m[2]+' rounds remaining)'],
 [/^(.+?) सबसे आगे$/u,m=>m[1]+' is leading'],
 [/^🏆 (.+?) ने (₹[\d,.]+) में (.+?) जीता!$/u,m=>'🏆 '+m[1]+' won '+englishText(m[3])+' for '+m[2]+'!'],
 [/^(.+?) ने (.+?) को (₹[\d,.]+) में खरीद लिया!$/u,m=>m[1]+' bought '+englishText(m[2])+' for '+m[3]+'!'],
 [/^(.+?) ने प्रारंभ \(START\) पार किया और (₹[\d,.]+) वेतन प्राप्त किया!$/u,m=>m[1]+' passed START and received '+m[2]+' salary!'],
 [/^(.+?) को दोहरा पासा फेंकने पर बोनस चाल मिली!$/u,m=>m[1]+' rolled doubles and gets an extra turn!'],
 [/^(.+?) ने (.+?) को (₹[\d,.]+) में बैंक के पास गिरवी रखा।$/u,m=>m[1]+' mortgaged '+englishText(m[2])+' to the bank for '+m[3]+'.'],
 [/^(.+?) को (.+?) में रुकने पर (.+?) को (₹[\d,.]+) किराया देना है।$/u,m=>m[1]+' must pay '+m[3]+' '+m[4]+' rent for landing on '+englishText(m[2])+'.'],
 [/^(.+?) — आपकी निजी बोली$/u,m=>m[1]+' — your private bid'],
 [/^(.+?), व्यापार प्रस्ताव की समीक्षा करें$/u,m=>m[1]+', review the trade offer'],
 [/^(.+?) की शाही विजय!$/u,m=>m[1]+' wins the royal match!'],
 [/^राउंड (\d+) के बाद पूरे भारतीय बाज़ार पर आपका राज कायम हुआ।$/u,m=>'You conquered the Indian market after '+m[1]+' rounds.'],
 [/^(\d+) सेकंड$/u,m=>m[1]+' seconds'],
 [/^अगला मौसम\/त्योहार बदलाव: (\d+) राउंड बाद$/u,m=>'Next world event in '+m[1]+' rounds'],
 [/^बाज़ार में (\d+)\/(\d+) टिकट शेष$/u,m=>m[1]+'/'+m[2]+' properties available'],
];
export function englishText(value){
 if(typeof value!=='string'||!devanagari.test(value))return value;
 const leading=value.match(/^\s*/u)[0],trailing=value.match(/\s*$/u)[0];
 const key=normalize(value),exact=catalog.get(key);
 if(exact!==undefined)return leading+exact+trailing;
 for(const [pattern,render] of liveTemplates){const matched=key.match(pattern);if(matched)return leading+render(matched)+trailing;}
 return value.replace(phrasePattern,match=>catalog.get(match)??match);
}
const ATTRS=['title','aria-label','placeholder','alt'];
export function installEnglish(doc,win){
 let storage;try{storage=win.localStorage;}catch{}
 const language=readLanguage(storage,win.location.search);
 doc.documentElement.lang=language;
 try{storage?.setItem(LANGUAGE_KEY,language);}catch{}
 win.royalPublisherLanguage=language;
 win.royalPublisherText=language==='en'?englishText:(value=>value);
 if(language!=='en')return null;
 const skip='script,style,textarea,input,[contenteditable=true],[data-no-translate]';
 const translateNode=node=>{
  if(node.nodeType===3){
   const parent=node.parentElement;if(!parent||parent.closest(skip))return;
   // An implicit option value is read from its text; preserve that original
   // value rather than changing the value seen by existing game handlers.
   if(parent.tagName==='OPTION'&&!parent.hasAttribute('value'))parent.setAttribute('value',parent.value);
   const translated=englishText(node.nodeValue);if(translated!==node.nodeValue)node.nodeValue=translated;
  }else if(node.nodeType===1){
   if(node.closest('script,style,[data-no-translate]'))return;
   for(const attr of ATTRS){const old=node.getAttribute(attr);if(old){const next=englishText(old);if(next!==old)node.setAttribute(attr,next);}}
  }
 };
 const scan=node=>{
  if(node.nodeType===3){translateNode(node);return;}
  if(node.nodeType!==1&&node.nodeType!==9&&node.nodeType!==11)return;
  translateNode(node);
  const walker=doc.createTreeWalker(node,5); // SHOW_ELEMENT|SHOW_TEXT
  while(walker.nextNode())translateNode(walker.currentNode);
 };
 scan(doc.documentElement);
 const observer=new win.MutationObserver(records=>{
  // Only changed nodes/subtrees; no polling, no reads from the game state.
  for(const r of records){
   if(r.type==='characterData'||r.type==='attributes')translateNode(r.target);
   else for(const n of r.addedNodes)scan(n);
  }
 });
 observer.observe(doc.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
 for(const method of ['alert','confirm']){
  const original=win[method];if(typeof original==='function')win[method]=function(message){return original.call(win,englishText(String(message)));};
 }
 return observer;
}
if(typeof document!=='undefined'&&typeof window!=='undefined')if(!document.getElementById('openGuide'))installEnglish(document,window);

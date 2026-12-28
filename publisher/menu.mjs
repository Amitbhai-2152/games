const WORDS = {
 hi: {eyebrow:'रणनीति · व्यापार · साम्राज्य',title:'अपना व्यापारिक साम्राज्य बनाइए।',intro:'संपत्ति खरीदें, किराया कमाएँ और सोच-समझकर निवेश करें। दोस्तों, नए खिलाड़ियों या कंप्यूटर के साथ खेलें।',online:'ऑनलाइन खेलें',onlineDesc:'दुनिया के नए खिलाड़ियों के साथ मैच खोजें।',friends:'दोस्तों के साथ',friendsDesc:'निजी कमरा बनाएँ या निमंत्रण से जुड़ें।',offline:'कंप्यूटर के साथ / स्थानीय खेल',offlineDesc:'अपनी गति से खेलें और रणनीति सीखें।',learn:'पहली बार खेल रहे हैं? खेलना सीखें',recover:'पुराना मैच वापस खोलें',languageNote:'भाषा विकल्प इस मेनू और शुरुआती गाइड के लिए है। खेल के अंदर मौजूदा हिन्दी और अंग्रेज़ी इंटरफ़ेस रहता है।',credit:'निर्माता: Amit Raj',network:'ऑनलाइन खेल के लिए इंटरनेट चाहिए।',sampleLabel:'अभ्यास की स्थिति',buy:'खरीदें',pass:'नीलामी में जाएँ',back:'पीछे',next:'आगे',finish:'खेल शुरू करें',step:'चरण',samplePrice:'नकद ₹15,000 · संपत्ति ₹2,000',buyFeedback:'ठीक! इस उदाहरण में संपत्ति खरीदने के बाद ₹13,000 बचेंगे। दूसरे खिलाड़ी यहाँ रुकेंगे तो आपको किराया मिल सकता है।',passFeedback:'ठीक! ऑनलाइन लाइव नीलामी में खिलाड़ी बोली बढ़ा सकते हैं या बाहर हो सकते हैं। सबसे ऊँची मान्य बोली जीतती है। आप खरीदने के लिए बाध्य नहीं हैं।'},
 en: {eyebrow:'Strategy · Trade · Empire',title:'Build your business empire.',intro:'Buy properties, earn rent and invest wisely. Play with friends, new opponents or computer players.',online:'Play online',onlineDesc:'Find a match with new players.',friends:'Play with friends',friendsDesc:'Create a private room or join by invitation.',offline:'Play offline / local',offlineDesc:'Practise at your own pace with AI or local players.',learn:'First time playing? Learn the game',recover:'Recover my match',languageNote:'Language selection applies to this menu and beginner guide. In-game screens retain the existing Hindi and English interface.',credit:'Created by Amit Raj',network:'Online play requires an internet connection.',sampleLabel:'Practice scenario',buy:'Buy property',pass:'Pass to auction',back:'Back',next:'Next',finish:'Choose a game mode',step:'Step',samplePrice:'Cash ₹15,000 · Property ₹2,000',buyFeedback:'Good! After buying in this example, you have ₹13,000 left. Other players may owe you rent when they land here.',passFeedback:'Good! In online live auctions, players can raise their bid or withdraw. The highest valid bid wins. You are not forced to buy.'}
};
const STEPS = {
 hi:[
 ['1. पासा फेंकें','अपनी बारी में पासा फेंकें। गोटी आगे बढ़ती है और जिस स्थान पर रुकती है, उसके नियम लागू होते हैं।'],
 ['2. संपत्ति खरीदें या छोड़ें','खाली संपत्ति मिलने पर खरीद सकते हैं या नीलामी में जा सकते हैं। यह केवल अभ्यास है; आपके असली खेल के पैसे नहीं बदलेंगे।'],
 ['3. आय और खर्च संभालें','दूसरे की संपत्ति पर रुकने से किराया देना पड़ सकता है। अपनी संपत्तियों और नकद का संतुलन रखें। भवन, गिरवी और व्यापार के नियम खेल के नियम-पैनल में हैं।'],
 ['4. ऑनलाइन मैच में वापस आएँ','ऑनलाइन मैच में अपना निजी रिकवरी कोड सुरक्षित रखें। कनेक्शन टूटने पर उसी सीट पर लौटने के लिए रिकवरी का उपयोग करें। कोड किसी और से साझा न करें।'],
 ['5. जीतने की रणनीति','पैसे समाप्त होने पर उपलब्ध वैध विकल्पों का उपयोग करें। दिवालिया होने पर खिलाड़ी बाहर हो सकते हैं। अंतिम बचा खिलाड़ी विजेता हो सकता है; सभी बाहर हों तो ड्रॉ। अब खेल का प्रकार चुनें।']
 ],
 en:[
 ['1. Roll the dice','On your turn, roll the dice. Your token moves and the rules of the square where you land take effect.'],
 ['2. Buy or pass','When you land on an available property, buy it or pass to auction. Try this practice scenario; it does not change real game money.'],
 ['3. Manage income and expenses','You may owe rent on another player’s property and earn rent from your own. Keep enough cash. Building, mortgages and trading rules are in the in-game rulebook.'],
 ['4. Recover an online match','Save your private recovery code during a match. If you lose your connection or browser session, use recovery to reclaim your seat. Never share the code.'],
 ['5. Play to win','Use available legal options when short of money. Bankrupt players may be eliminated. The last surviving player can win; if none survive, the match is a draw. Choose a mode to begin.']
 ]
};
export const routes = Object.freeze({online:'./multiplayer/index.html?mode=public#publicMatchEntry',friends:'./multiplayer/index.html?mode=friends#privateRoomEntry',offline:'./bharatiya_vyapari_FINAL%20(2).html',recover:'./multiplayer/index.html?recover=1'});
export function supportedLanguage(value){return value==='en'?'en':'hi';}
export function guideState(step,choice,language){
 const lang=supportedLanguage(language),index=Math.max(0,Math.min(STEPS[lang].length-1,Number.isInteger(step)?step:0));
 const practice=index===1,answer=choice==='buy'||choice==='pass'?choice:null;
 return {index,total:STEPS[lang].length,title:STEPS[lang][index][0],text:STEPS[lang][index][1],practice,choice:answer,canNext:!practice||Boolean(answer),last:index===STEPS[lang].length-1,feedback:practice&&answer?WORDS[lang][answer+'Feedback']:''};
}
export function mountMenu(doc,storage){
 const get=id=>doc.getElementById(id);
 let lang='hi';try{lang=supportedLanguage(storage?.getItem('royal-publisher-language'));}catch{}
 let step=0,choice=null,completed=false;const guide=get('guide'),open=get('openGuide');
 function renderGuide(){
  const state=guideState(step,choice,lang),words=WORDS[lang];
  get('guideProgress').textContent=words.step+' '+(state.index+1)+' / '+state.total;
  get('progressFill').style.width=(state.index+1)/state.total*100+'%';
  get('guideHeading').textContent=state.title;get('guideText').textContent=state.text;
  get('practice').hidden=!state.practice;get('samplePrice').textContent=words.samplePrice;
  get('feedback').textContent=state.feedback;
  get('buyPractice').setAttribute('aria-pressed',String(choice==='buy'));get('passPractice').setAttribute('aria-pressed',String(choice==='pass'));
  get('guideBack').disabled=state.index===0;get('guideNext').disabled=!state.canNext;
  get('guideNext').textContent=state.last?words.finish:words.next;
 }
 function setLanguage(value){
  lang=supportedLanguage(value);doc.documentElement.lang=lang;
  try{storage?.setItem('royal-publisher-language',lang);}catch{}
  doc.querySelectorAll('[data-copy]').forEach(node=>{const word=WORDS[lang][node.dataset.copy];if(word)node.textContent=word;});
  doc.querySelectorAll('[data-language]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.language===lang)));
  // Preserve real game routes; only the menu and guide are bilingual.
  renderGuide();
 }
 doc.querySelectorAll('[data-language]').forEach(node=>node.addEventListener('click',()=>setLanguage(node.dataset.language)));
 open.addEventListener('click',()=>{step=0;choice=null;completed=false;renderGuide();guide.showModal();get('guideHeading').focus();});
 get('closeGuide').addEventListener('click',()=>guide.close());
 guide.addEventListener('close',()=>{if(completed)doc.querySelector('[data-route="online"]').focus();else open.focus();});
 get('guideBack').addEventListener('click',()=>{if(step>0){step--;renderGuide();get('guideHeading').focus();}});
 get('guideNext').addEventListener('click',()=>{const state=guideState(step,choice,lang);if(!state.canNext)return;if(state.last){completed=true;guide.close();}else{step++;renderGuide();get('guideHeading').focus();}});
 for(const [id,answer] of [['buyPractice','buy'],['passPractice','pass']])get(id).addEventListener('click',()=>{choice=answer;renderGuide();});
 setLanguage(lang);
 return {setLanguage};
}
if(typeof document!=='undefined'){
 let storage;try{storage=window.localStorage;}catch{}
 mountMenu(document,storage);
}

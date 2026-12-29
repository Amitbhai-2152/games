import { LANGUAGE_KEY, supportedLanguage, readLanguage } from './localize.mjs';
export {supportedLanguage};
const WORDS = {
 hi: {eyebrow:'रणनीति · व्यापार · साम्राज्य',title:'अपना व्यापारिक साम्राज्य बनाइए।',intro:'संपत्ति खरीदें, किराया कमाएँ और सोच-समझकर निवेश करें। दोस्तों, नए खिलाड़ियों या कंप्यूटर के साथ खेलें।',online:'ऑनलाइन खेलें',onlineDesc:'दुनिया के नए खिलाड़ियों के साथ मैच खोजें।',friends:'दोस्तों के साथ',friendsDesc:'निजी कमरा बनाएँ या निमंत्रण से जुड़ें।',offline:'कंप्यूटर के साथ / स्थानीय खेल',offlineDesc:'अपनी गति से खेलें और रणनीति सीखें।',learn:'पहली बार खेल रहे हैं? खेलना सीखें',recover:'पुराना मैच वापस खोलें',languageNote:'भाषा चयन मेनू और खेल की भाषा निर्धारित करता है। अंग्रेज़ी अनुवाद की समीक्षा जारी है।',credit:'निर्माता: Amit Raj',network:'ऑनलाइन खेल के लिए इंटरनेट चाहिए।',sampleLabel:'अभ्यास की स्थिति',buy:'खरीदें',pass:'नीलामी में जाएँ',back:'पीछे',next:'आगे',finish:'खेल शुरू करें',step:'चरण',samplePrice:'नकद ₹15,000 · संपत्ति ₹2,000',buyFeedback:'ठीक! इस उदाहरण में संपत्ति खरीदने के बाद ₹13,000 बचेंगे। दूसरे खिलाड़ी यहाँ रुकेंगे तो आपको किराया मिल सकता है।',passFeedback:'ठीक! ऑनलाइन लाइव नीलामी में खिलाड़ी बोली बढ़ा सकते हैं या बाहर हो सकते हैं। सबसे ऊँची मान्य बोली जीतती है। आप खरीदने के लिए बाध्य नहीं हैं।'},
 en: {eyebrow:'Strategy · Trade · Empire',title:'Build your business empire.',intro:'Buy properties, earn rent and invest wisely. Play with friends, new opponents or computer players.',online:'Play online',onlineDesc:'Find a match with new players.',friends:'Play with friends',friendsDesc:'Create a private room or join by invitation.',offline:'Play with AI / local',offlineDesc:'Practise at your own pace with AI or local players.',learn:'First time playing? Learn the game',recover:'Recover my match',languageNote:'English is the default. English gameplay localization is in review; some older messages may still be Hindi.',credit:'Created by Amit Raj',network:'Online play requires internet. Local play may need internet to load assets.',sampleLabel:'Practice scenario',buy:'Buy property',pass:'Pass to auction',back:'Back',next:'Next',finish:'Choose a game mode',step:'Step',samplePrice:'Cash ₹15,000 · Property ₹2,000',buyFeedback:'Good! After buying in this example, you have ₹13,000 left. Other players may owe you rent when they land here.',passFeedback:'Good! In online live auctions, players can raise their bid or withdraw. The highest valid bid wins. You are not forced to buy.'}
};
const STEPS = {
 hi:[
 ['1. पासा फेंकें','अपनी बारी में पासा फेंकें। गोटी आगे बढ़ती है और जिस स्थान पर रुकती है, उसके नियम लागू होते हैं।'],
 ['2. संपत्ति खरीदें या छोड़ें','खाली संपत्ति मिलने पर खरीद सकते हैं या नीलामी में जा सकते हैं। यह केवल अभ्यास है; आपके असली खेल के पैसे नहीं बदलेंगे।'],
 ['3. आय और खर्च संभालें','दूसरे की संपत्ति पर रुकने से किराया देना पड़ सकता है। अपनी संपत्तियों और नकद का संतुलन रखें। भवन, गिरवी और व्यापार के नियम खेल के नियम-पैनल में हैं।'],
 ['4. लाइव नीलामी','लाइव नीलामी में समय सीमा और न्यूनतम बोली देखें। केवल वैध सबसे ऊँची बोली जीतती है। पैसे केवल विजेता से लिए जाते हैं। बोली नहीं लगानी हो तो नीलामी छोड़ें।'],
 ['5. रंग समूह एवं निर्माण','एक रंग के तीनों शहर मिलने पर किराया बढ़ता है। बराबर संख्या में घर बनाएँ; तीन घरों के बाद होटल बन सकता है। राष्ट्रीय सेवाओं का किराया आपके पास उनकी संख्या पर निर्भर करता है।'],
 ['6. भाग्य और विशेष स्थान','START पर वेतन, कारागार से निकलने के लिए जमानत या जोड़ा, विश्राम गृह पर जैकपॉट और क्लब पर शुल्क। भाग्य और सौभाग्य के परिणाम पासों के योग से तय होते हैं।'],
 ['7. व्यापार और गिरवी','संपत्ति और नकद का प्रस्ताव भेजें। प्राप्तकर्ता की स्वीकृति आवश्यक है। निर्माण रहित संपत्ति गिरवी रखकर नकद जुटाएँ; गिरवी संपत्ति पर किराया नहीं मिलता।'],
 ['8. पावर कार्ड और इवेंट','हर खिलाड़ी के पास तीन निजी गैजेट होते हैं। रेंट शील्ड, वन्दे भारत, मैग्नेट ट्रैप या आयकर छापे जैसे प्रभाव पढ़ें। मौसम और त्योहार किराया या बोनस बदल सकते हैं।'],
 ['9. ऋण और RBI ऑडिट','देय राशि न चुका पाने पर पात्र निर्माण बेचें, संपत्ति गिरवी रखें या उपलब्ध एक बार का ₹2,000 बचाव ऋण लें। ऑडिट सक्षम होने पर हर पाँच राउंड में लाइसेंस शुल्क लगता है।'],
 ['10. ऑनलाइन मैच में वापस आएँ','ऑनलाइन मैच में अपना निजी रिकवरी कोड सुरक्षित रखें। कनेक्शन टूटने पर उसी सीट पर लौटने के लिए रिकवरी का उपयोग करें। कोड किसी और से साझा न करें।'],
 ['11. जीतने की रणनीति','पैसे समाप्त होने पर उपलब्ध वैध विकल्पों का उपयोग करें। दिवालिया होने पर खिलाड़ी बाहर हो सकते हैं। अंतिम बचा खिलाड़ी विजेता हो सकता है; सभी बाहर हों तो ड्रॉ। अब खेल का प्रकार चुनें।']
 ],
 en:[
 ['1. Roll the dice','On your turn, roll the dice. Your token moves and the rules of the square where you land take effect.'],
 ['2. Buy or pass','When you land on an available property, buy it or pass to auction. Try this practice scenario; it does not change real game money.'],
 ['3. Manage income and expenses','You may owe rent on another player’s property and earn rent from your own. Keep enough cash. Building, mortgages and trading rules are in the in-game rulebook.'],
 ['4. Live auctions','Check the deadline and next minimum bid. The highest valid bid wins and only the winner pays. You can withdraw if you do not want to bid. The same live bidding rules apply in local play.'],
 ['5. Colour groups and buildings','Own all three cities of one colour to increase rent. Build evenly across the group; after three houses a hotel is possible. Utility rent depends on how many utilities you own.'],
 ['6. Luck, Fortune and special spaces','Passing START pays salary. Pay bail or roll doubles to leave jail. Rest House and double sixes award the jackpot; Club House charges a fee. Luck and Fortune use the dice total.'],
 ['7. Trade and mortgages','Offer properties and cash. The recipient must accept before anything transfers. Mortgage unbuilt property to raise cash; it earns no rent while mortgaged. Check the redemption cost.'],
 ['8. Secret power cards and events','Each player has three private gadgets. Read the effects of Rent Shield, Vande Bharat, Magnet Trap and Income Tax Raid. Market events can change rent or bonuses.'],
 ['9. Debt and RBI audits','If you cannot pay, sell eligible buildings or mortgage cities. If available, use the one-time ₹2,000 rescue loan, with ₹2,200 liability. When enabled, RBI license audits occur every five rounds.'],
 ['10. Recover an online match','Save your private recovery code during a match. If you lose your connection or browser session, use recovery to reclaim your seat. Never share the code.'],
 ['11. Play to win','Use available legal options when short of money. Bankrupt players may be eliminated. The last surviving player can win; if none survive, the match is a draw. Choose a mode to begin.']
 ]
};
export const routes = Object.freeze({online:'./multiplayer/index.html?mode=public#publicMatchEntry',friends:'./multiplayer/index.html?mode=friends#privateRoomEntry',offline:'./bharatiya_vyapari_FINAL%20(2).html?mode=local',recover:'./multiplayer/index.html?recover=1'});

export function guideState(step,choice,language){
 const lang=supportedLanguage(language),index=Math.max(0,Math.min(STEPS[lang].length-1,Number.isInteger(step)?step:0));
 const practice=index===1,answer=choice==='buy'||choice==='pass'?choice:null;
 return {index,total:STEPS[lang].length,title:STEPS[lang][index][0],text:STEPS[lang][index][1],practice,choice:answer,canNext:!practice||Boolean(answer),last:index===STEPS[lang].length-1,feedback:practice&&answer?WORDS[lang][answer+'Feedback']:''};
}
export function mountMenu(doc,storage){
 const get=id=>doc.getElementById(id);
 let lang=readLanguage(storage,doc.defaultView?.location.search||'');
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
  // Keep explicitly linked menus consistent when the player switches language.
  try{const url=new URL(doc.defaultView.location.href);if(url.searchParams.has('lang')){url.searchParams.set('lang',lang);doc.defaultView.history.replaceState(null,'',url);}}catch{}
  try{storage?.setItem(LANGUAGE_KEY,lang);}catch{}
  doc.querySelectorAll('[data-copy]').forEach(node=>{const word=WORDS[lang][node.dataset.copy];if(word)node.textContent=word;});
  doc.querySelectorAll('[data-language]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.language===lang)));
  doc.querySelectorAll('[data-route]').forEach(node=>{
    const route=routes[node.dataset.route];if(!route)return;
    const url=new URL(route,doc.baseURI);url.searchParams.set('lang',lang);
    node.href=url.href;
  });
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


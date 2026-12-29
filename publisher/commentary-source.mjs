// Build-time exact source substitutions; never alters the original game or server engine.
export const commentaryReplacements = [
  [
    "            addLog(`💾 पिछला खेल सुरक्षित बिंदु से पुनः शुरू हुआ — राउंड ${gameState.round}।`, 'emerald');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `💾 Previous game resumed from its safe point — Round ${gameState.round}.` : `💾 पिछला खेल सुरक्षित बिंदु से पुनः शुरू हुआ — राउंड ${gameState.round}।`), 'emerald');"
  ],
  [
    "            addLog(`नया शाही मुकाबला प्रारंभ! कुल ${setupConfig.playerCount} सेठ मैदान में हैं, प्रत्येक को ${formatRupee(setupConfig.startingCash)} पूंजी और <strong>3 सीक्रेट पावर कार्ड्स</strong> मिले!`, 'gold');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `A new royal match begins! ${setupConfig.playerCount} players each receive ${formatRupee(setupConfig.startingCash)} and <strong>3 secret power cards</strong>!` : `नया शाही मुकाबला प्रारंभ! कुल ${setupConfig.playerCount} सेठ मैदान में हैं, प्रत्येक को ${formatRupee(setupConfig.startingCash)} पूंजी और <strong>3 सीक्रेट पावर कार्ड्स</strong> मिले!`), 'gold');"
  ],
  [
    "            addLog(`🌪️ <strong>लाइव इवेंट सक्रिय:</strong> ${gameState.activeWorldEvent.name} — ${gameState.activeWorldEvent.desc}`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🌪️ <strong>Live event active:</strong> ${publisherText(gameState.activeWorldEvent.name)} — ${publisherText(gameState.activeWorldEvent.desc)}` : `🌪️ <strong>लाइव इवेंट सक्रिय:</strong> ${gameState.activeWorldEvent.name} — ${gameState.activeWorldEvent.desc}`), 'amber');"
  ],
  [
    "                addLog(`⚖️ <strong>निष्पक्ष निष्कासन नियम लागू:</strong> हर ${RBI_AUDIT_INTERVAL} राउंड के अंत में रिज़र्व बैंक सॉल्वेंसी ऑडिट और लाइसेंस नवीनीकरण होगा। सभी नियम और रैंकिंग लाइव डैशबोर्ड पर पारदर्शी हैं!`, 'emerald');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `⚖️ <strong>Fair elimination rules enabled:</strong> RBI solvency audits and license renewal occur at the end of every ${RBI_AUDIT_INTERVAL} rounds.` : `⚖️ <strong>निष्पक्ष निष्कासन नियम लागू:</strong> हर ${RBI_AUDIT_INTERVAL} राउंड के अंत में रिज़र्व बैंक सॉल्वेंसी ऑडिट और लाइसेंस नवीनीकरण होगा। सभी नियम और रैंकिंग लाइव डैशबोर्ड पर पारदर्शी हैं!`), 'emerald');"
  ],
  [
    "                addLog(`🛟 <strong>${aiPlayer.name}</strong> ने RBI ऑडिट शुल्क हेतु ₹2,000 बचाव ऋण लिया।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🛟 <strong>${aiPlayer.name}</strong> took a ₹2,000 rescue loan for the RBI audit fee.` : `🛟 <strong>${aiPlayer.name}</strong> ने RBI ऑडिट शुल्क हेतु ₹2,000 बचाव ऋण लिया।`), 'amber');"
  ],
  [
    "            addLog(`${p.name} ने RBI शुल्क हेतु ${space.name} का निर्माण बेचकर ${formatRupee(refund)} प्राप्त किए।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} sold a building in ${publisherText(space.name)} for ${formatRupee(refund)} to cover the RBI fee.` : `${p.name} ने RBI शुल्क हेतु ${space.name} का निर्माण बेचकर ${formatRupee(refund)} प्राप्त किए।`), 'amber');"
  ],
  [
    "            addLog(`${p.name} ने RBI शुल्क हेतु ${space.name} को ${formatRupee(mVal)} में गिरवी रखा।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} mortgaged ${publisherText(space.name)} for ${formatRupee(mVal)} to cover the RBI fee.` : `${p.name} ने RBI शुल्क हेतु ${space.name} को ${formatRupee(mVal)} में गिरवी रखा।`), 'amber');"
  ],
  [
    "            addLog(`🛟 <strong>${p.name}</strong> ने RBI ऑडिट संकट में ₹2,000 आपातकालीन बचाव ऋण लिया।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🛟 <strong>${p.name}</strong> took a ₹2,000 emergency rescue loan during the RBI audit.` : `🛟 <strong>${p.name}</strong> ने RBI ऑडिट संकट में ₹2,000 आपातकालीन बचाव ऋण लिया।`), 'amber');"
  ],
  [
    "            addLog(`🏛️ <strong>${p.name}</strong> ने ${formatRupee(totalAuditFee)} लाइसेंस शुल्क सफलतापूर्वक चुकाया — व्यापार लाइसेंस नवीनीकृत ✓`, 'emerald');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🏛️ <strong>${p.name}</strong> paid the ${formatRupee(totalAuditFee)} license fee — business license renewed ✓` : `🏛️ <strong>${p.name}</strong> ने ${formatRupee(totalAuditFee)} लाइसेंस शुल्क सफलतापूर्वक चुकाया — व्यापार लाइसेंस नवीनीकृत ✓`), 'emerald');"
  ],
  [
    "            addLog(`⚖️ <strong>${p.name}</strong> RBI लाइसेंस शुल्क न चुका पाने के कारण खेल से बाहर हो गए।`, 'rose');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `⚖️ <strong>${p.name}</strong> could not pay the RBI license fee and was eliminated.` : `⚖️ <strong>${p.name}</strong> RBI लाइसेंस शुल्क न चुका पाने के कारण खेल से बाहर हो गए।`), 'rose');"
  ],
  [
    "                    addLog(`🏆 <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> केवल ${stillAlive[0].name} सॉल्वेंट बचे हैं! शाही विजय घोषित।`, 'emerald');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🏆 <strong>RBI audit (Round ${ctx.completedRound}):</strong> ${stillAlive[0].name} is the only solvent player! Victory declared.` : `🏆 <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> केवल ${stillAlive[0].name} सॉल्वेंट बचे हैं! शाही विजय घोषित।`), 'emerald');"
  ],
  [
    "                    addLog(`⚖️ <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> ${ctx.eliminatedByDefaultNames.join(', ')} निर्धारित शुल्क न चुका पाने के कारण बाहर हुए। कम नेट-वर्थ अकेले निष्कासन का कारण नहीं है।`, 'rose');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `⚖️ <strong>RBI audit (Round ${ctx.completedRound}):</strong> ${ctx.eliminatedByDefaultNames.join(', ')} could not pay the required fee and were eliminated. Low net worth alone does not eliminate players.` : `⚖️ <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> ${ctx.eliminatedByDefaultNames.join(', ')} निर्धारित शुल्क न चुका पाने के कारण बाहर हुए। कम नेट-वर्थ अकेले निष्कासन का कारण नहीं है।`), 'rose');"
  ],
  [
    "                    addLog(`⚖️ <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> शुल्क ऑडिट पूरा हुआ; न्यूनतम नेट-वर्थ अकेले निष्कासन नहीं करता।${lowText} किराया सूचकांक ${gameState.inflationMultiplier.toFixed(2)}x हुआ।`, 'emerald');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `⚖️ <strong>RBI audit (Round ${ctx.completedRound}):</strong> Fee audit complete. Low net worth alone does not eliminate players.${publisherText(lowText)} Rent index is now ${gameState.inflationMultiplier.toFixed(2)}x.` : `⚖️ <strong>RBI ऑडिट (राउंड ${ctx.completedRound}):</strong> शुल्क ऑडिट पूरा हुआ; न्यूनतम नेट-वर्थ अकेले निष्कासन नहीं करता।${lowText} किराया सूचकांक ${gameState.inflationMultiplier.toFixed(2)}x हुआ।`), 'emerald');"
  ],
  [
    "            addLog(`🌪️ <strong>ब्रेकिंग न्यूज़ (राउंड ${gameState.round}):</strong> ${picked.name} — ${picked.desc}`,'gold');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🌪️ <strong>Breaking news (Round ${gameState.round}):</strong> ${publisherText(picked.name)} — ${publisherText(picked.desc)}` : `🌪️ <strong>ब्रेकिंग न्यूज़ (राउंड ${gameState.round}):</strong> ${picked.name} — ${picked.desc}`),'gold');"
  ],
  [
    "                addLog(`🛡️ <strong>${p.name}</strong> ने <strong>रेंट शील्ड कवच</strong> सक्रिय किया! उनका अगला किराया 100% माफ़ होगा।`, 'emerald');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🛡️ <strong>${p.name}</strong> activated <strong>Rent Shield</strong>! Their next rent payment is fully waived.` : `🛡️ <strong>${p.name}</strong> ने <strong>रेंट शील्ड कवच</strong> सक्रिय किया! उनका अगला किराया 100% माफ़ होगा।`), 'emerald');"
  ],
  [
    "                addLog(`🕵️ <strong>${p.name}</strong> ने सबसे अमीर सेठ <strong>${richest.name}</strong> पर <strong>आयकर छापा (IT Raid)</strong> मारा! ${formatRupee(raidAmount)} जैकपॉट तिजोरी में गए!`, 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🕵️ <strong>${p.name}</strong> used <strong>Income Tax Raid</strong> on the richest opponent, <strong>${richest.name}</strong>! ${formatRupee(raidAmount)} went into the jackpot.` : `🕵️ <strong>${p.name}</strong> ने सबसे अमीर सेठ <strong>${richest.name}</strong> पर <strong>आयकर छापा (IT Raid)</strong> मारा! ${formatRupee(raidAmount)} जैकपॉट तिजोरी में गए!`), 'gold');"
  ],
  [
    "                    addLog(`🛡️ <strong>${targetVictim.name}</strong> का रेंट शील्ड मैग्नेट ट्रैप पर सक्रिय हुआ; ${bestSpace.name} का ${formatRupee(trapRent)} किराया माफ़ हुआ।`, 'emerald');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🛡️ <strong>${targetVictim.name}</strong>'s Rent Shield blocked the Magnet Trap; ${formatRupee(trapRent)} rent for ${publisherText(bestSpace.name)} was waived.` : `🛡️ <strong>${targetVictim.name}</strong> का रेंट शील्ड मैग्नेट ट्रैप पर सक्रिय हुआ; ${bestSpace.name} का ${formatRupee(trapRent)} किराया माफ़ हुआ।`), 'emerald');"
  ],
  [
    "                addLog(`🧲 <strong>${p.name}</strong> ने <strong>${targetVictim.name}</strong> को <strong>${bestSpace.name}</strong> पर खींचा। पूरा किराया ${formatRupee(trapRent)} देय है; नकदी कम होने पर सामान्य ऋण-निपटान लागू होगा।`, 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🧲 <strong>${p.name}</strong> pulled <strong>${targetVictim.name}</strong> onto <strong>${publisherText(bestSpace.name)}</strong>. Full rent of ${formatRupee(trapRent)} is due; normal debt settlement applies if cash is insufficient.` : `🧲 <strong>${p.name}</strong> ने <strong>${targetVictim.name}</strong> को <strong>${bestSpace.name}</strong> पर खींचा। पूरा किराया ${formatRupee(trapRent)} देय है; नकदी कम होने पर सामान्य ऋण-निपटान लागू होगा।`), 'gold');"
  ],
  [
    "            addLog(`✈️ <strong>${p.name}</strong> ने <strong>वन्दे भारत बुलेट पास</strong> का उपयोग किया और सीधे <strong>${targetSpace.name}</strong> पहुँचे!`, 'gold');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `✈️ <strong>${p.name}</strong> used <strong>Vande Bharat Bullet Pass</strong> to travel directly to <strong>${publisherText(targetSpace.name)}</strong>!` : `✈️ <strong>${p.name}</strong> ने <strong>वन्दे भारत बुलेट पास</strong> का उपयोग किया और सीधे <strong>${targetSpace.name}</strong> पहुँचे!`), 'gold');"
  ],
  [
    "            addLog(`${p.name} ने बारी के प्रारंभ में ₹500 ज़ुर्माना भरा (जैकपॉट तिजोरी में जमा) और कारागार से रिहा हो गए।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} paid the ₹500 fine into the jackpot and left jail at the start of their turn.` : `${p.name} ने बारी के प्रारंभ में ₹500 ज़ुर्माना भरा (जैकपॉट तिजोरी में जमा) और कारागार से रिहा हो गए।`), 'amber');"
  ],
  [
    "                    addLog(`🎰 <strong>चमत्कार!</strong> ${p.name} ने दोहरा छक्का (6+6) फेंककर ${formatRupee(wonPot)} की जैकपॉट तिजोरी जीत ली!`, 'gold');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🎰 <strong>Miracle!</strong> ${p.name} rolled double sixes and won the ${formatRupee(wonPot)} jackpot!` : `🎰 <strong>चमत्कार!</strong> ${p.name} ने दोहरा छक्का (6+6) फेंककर ${formatRupee(wonPot)} की जैकपॉट तिजोरी जीत ली!`), 'gold');"
  ],
  [
    "                        addLog(`${p.name} ने जोड़ा (${d1}+${d2}) फेंककर कारागार से नि:शुल्क मुक्ति पाई और ${sum} कदम चले!`, 'emerald');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${p.name} rolled doubles (${d1}+${d2}), left jail free of charge and moved ${sum} spaces!` : `${p.name} ने जोड़ा (${d1}+${d2}) फेंककर कारागार से नि:शुल्क मुक्ति पाई और ${sum} कदम चले!`), 'emerald');"
  ],
  [
    "                            addLog(`${p.name} लगातार 3 बार जोड़ा नहीं ला सके — ₹500 अनिवार्य ज़ुर्माना देकर ${sum} कदम चलेंगे।`, 'amber');",
    "                            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} failed to roll doubles three times — pays the mandatory ₹500 fine and moves ${sum} spaces.` : `${p.name} लगातार 3 बार जोड़ा नहीं ला सके — ₹500 अनिवार्य ज़ुर्माना देकर ${sum} कदम चलेंगे।`), 'amber');"
  ],
  [
    "                            addLog(`${p.name} कारागार में जोड़ा नहीं ला सके (प्रयास ${p.jailTurns}/3)।`, 'rose');",
    "                            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} failed to roll doubles in jail (attempt ${p.jailTurns}/3).` : `${p.name} कारागार में जोड़ा नहीं ला सके (प्रयास ${p.jailTurns}/3)।`), 'rose');"
  ],
  [
    "                        addLog(`${p.name} ने लगातार 3 बार जोड़ा (Doubles) फेंका! नियम अनुसार सीधे कारागार भेजे गए।`, 'rose');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${p.name} rolled doubles three times in a row and was sent directly to jail.` : `${p.name} ने लगातार 3 बार जोड़ा (Doubles) फेंका! नियम अनुसार सीधे कारागार भेजे गए।`), 'rose');"
  ],
  [
    "                        addLog(`${player.name} ने प्रारंभ (START) पार किया और ${formatRupee(salary)} वेतन प्राप्त किया!`, 'emerald');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${player.name} passed START and received ${formatRupee(salary)} salary!` : `${player.name} ने प्रारंभ (START) पार किया और ${formatRupee(salary)} वेतन प्राप्त किया!`), 'emerald');"
  ],
  [
    "                        addLog(`${player.name} ने प्रारंभ (START) पार किया (उच्च मुद्रास्फीति चरण में RBI वेतन सब्सिडी ₹0 है)।`, 'amber');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${player.name} passed START (RBI salary subsidy is ₹0 in the high-inflation stage).` : `${player.name} ने प्रारंभ (START) पार किया (उच्च मुद्रास्फीति चरण में RBI वेतन सब्सिडी ₹0 है)।`), 'amber');"
  ],
  [
    "                        addLog(`🏦 ${player.name} ने START के वेतन से बचाव ऋण की ${formatRupee(repayment)} किस्त चुकाई; शेष बकाया ${formatRupee(player.rescueLoanBalance)}।`, 'amber');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `🏦 ${player.name} repaid ${formatRupee(repayment)} of the rescue loan from START salary; ${formatRupee(player.rescueLoanBalance)} remains outstanding.` : `🏦 ${player.name} ने START के वेतन से बचाव ऋण की ${formatRupee(repayment)} किस्त चुकाई; शेष बकाया ${formatRupee(player.rescueLoanBalance)}।`), 'amber');"
  ],
  [
    "                    addLog(`💰 <strong>जैकपॉट धमाका!</strong> ${player.name} विश्राम गृह पर रुके और ₹150 भत्ता + ${formatRupee(jackpotWon)} जैकपॉट तिजोरी सहित कुल <strong>${formatRupee(totalReward)}</strong> जीते!`, 'gold');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `💰 <strong>Jackpot!</strong> ${player.name} landed on Rest House and won ₹150 allowance plus ${formatRupee(jackpotWon)} jackpot, for a total of <strong>${formatRupee(totalReward)}</strong>!` : `💰 <strong>जैकपॉट धमाका!</strong> ${player.name} विश्राम गृह पर रुके और ₹150 भत्ता + ${formatRupee(jackpotWon)} जैकपॉट तिजोरी सहित कुल <strong>${formatRupee(totalReward)}</strong> जीते!`), 'gold');"
  ],
  [
    "                    addLog(`${player.name} को क्लब हाउस में ₹250 मनोरंजन शुल्क देना है (जैकपॉट तिजोरी में जुड़ेंगे)।`, 'rose');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `${player.name} owes the Club House entertainment fee of ₹250 (added to the jackpot).` : `${player.name} को क्लब हाउस में ₹250 मनोरंजन शुल्क देना है (जैकपॉट तिजोरी में जुड़ेंगे)।`), 'rose');"
  ],
  [
    "                addLog(`✨ ${label} (पासा योग ${diceSum}): <strong>${entry.title}</strong> — ${entry.desc}`, 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `✨ ${publisherText(label)} (dice total ${diceSum}): <strong>${publisherText(entry.title)}</strong> — ${publisherText(entry.desc)}` : `✨ ${label} (पासा योग ${diceSum}): <strong>${entry.title}</strong> — ${entry.desc}`), 'gold');"
  ],
  [
    "                    addLog(`🎂 <strong>${player.name}</strong> को जन्मदिन शगुन: हर सक्रिय विरोधी से ${formatRupee(entry.amount)} देय है। पर्याप्त नकदी न होने पर सामान्य ऋण-निपटान नियम लागू होंगे।`, 'emerald');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🎂 <strong>${player.name}</strong> receives a birthday gift: ${formatRupee(entry.amount)} is due from each active opponent. Normal debt settlement applies if cash is insufficient.` : `🎂 <strong>${player.name}</strong> को जन्मदिन शगुन: हर सक्रिय विरोधी से ${formatRupee(entry.amount)} देय है। पर्याप्त नकदी न होने पर सामान्य ऋण-निपटान नियम लागू होंगे।`), 'emerald');"
  ],
  [
    "                        addLog(`${player.name} पर घर/होटल मरम्मत कर ${formatRupee(fee)} लागू हुआ।`, 'rose');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${player.name} owes ${formatRupee(fee)} in building maintenance tax.` : `${player.name} पर घर/होटल मरम्मत कर ${formatRupee(fee)} लागू हुआ।`), 'rose');"
  ],
  [
    "                        addLog(`${owner.name} कारागार में हैं, सख्त नियम के अनुसार ${space.name} का किराया माफ़!`, 'amber');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `${owner.name} is in jail; rent for ${publisherText(space.name)} is waived under the strict rule!` : `${owner.name} कारागार में हैं, सख्त नियम के अनुसार ${space.name} का किराया माफ़!`), 'amber');"
  ],
  [
    "                        addLog(`🛡️ <strong>रेंट शील्ड कमाल:</strong> ${player.name} ने कवच से ${space.name} का पूरा किराया ब्लॉक कर दिया!`, 'emerald');",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `🛡️ <strong>Rent Shield:</strong> ${player.name} blocked the full rent for ${publisherText(space.name)}!` : `🛡️ <strong>रेंट शील्ड कमाल:</strong> ${player.name} ने कवच से ${space.name} का पूरा किराया ब्लॉक कर दिया!`), 'emerald');"
  ],
  [
    "                    addLog(`${player.name} को ${space.name} में रुकने पर ${owner.name} को ${formatRupee(rent)}${eventNote}${infNote} किराया देना है।`, 'rose');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `${player.name} landed on ${publisherText(space.name)} and owes ${formatRupee(rent)}${publisherText(eventNote)}${publisherText(infNote)} in rent to ${owner.name}.` : `${player.name} को ${space.name} में रुकने पर ${owner.name} को ${formatRupee(rent)}${eventNote}${infNote} किराया देना है।`), 'rose');"
  ],
  [
    "            addLog(`🏛️ ${p.name} ने <strong>${space.name}</strong> को ${formatRupee(space.price)} में खरीद लिया!`, 'emerald');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🏛️ ${p.name} bought <strong>${publisherText(space.name)}</strong> for ${formatRupee(space.price)}!` : `🏛️ ${p.name} ने <strong>${space.name}</strong> को ${formatRupee(space.price)} में खरीद लिया!`), 'emerald');"
  ],
  [
    "                addLog(`👑 ${p.name} ने <strong>${GROUP_COLORS[space.group].name}</strong> के सभी शहर खरीदकर एकाधिकार प्राप्त किया!`, 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `👑 ${p.name} completed the <strong>${publisherText(GROUP_COLORS[space.group].name)}</strong> colour group and gained a monopoly!` : `👑 ${p.name} ने <strong>${GROUP_COLORS[space.group].name}</strong> के सभी शहर खरीदकर एकाधिकार प्राप्त किया!`), 'gold');"
  ],
  [
    "            addLog(`🔒 ${p.name} ने ${space.name} को सीधे नहीं खरीदा — अब सभी पात्र खिलाड़ी लाइव नीलामी में भाग ले सकते हैं।`,'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🔒 ${p.name} passed on buying ${publisherText(space.name)}; all eligible players may join the live auction.` : `🔒 ${p.name} ने ${space.name} को सीधे नहीं खरीदा — अब सभी पात्र खिलाड़ी लाइव नीलामी में भाग ले सकते हैं।`),'amber');"
  ],
  [
    "                addLog(`🏆 <strong>${winner.name}</strong> ने ${space.name} की लाइव नीलामी जीती।`,'gold');sfxFanfare();",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🏆 <strong>${winner.name}</strong> won the live auction for ${publisherText(space.name)}.` : `🏆 <strong>${winner.name}</strong> ने ${space.name} की लाइव नीलामी जीती।`),'gold');sfxFanfare();"
  ],
  [
    "                addLog(`किसी भी सेठ के पास ${space.name} की न्यूनतम बोली (${formatRupee(minimumBid)}) के लिए नकदी नहीं है।`,'slate');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `No player has enough cash for the minimum bid of ${formatRupee(minimumBid)} on ${publisherText(space.name)}.` : `किसी भी सेठ के पास ${space.name} की न्यूनतम बोली (${formatRupee(minimumBid)}) के लिए नकदी नहीं है।`),'slate');"
  ],
  [
    "            addLog(`🔍 <strong>सीलबंद नीलामी के खुले परिणाम:</strong> ${summary}`,'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🔍 <strong>Sealed auction results:</strong> ${publisherText(summary)}` : `🔍 <strong>सीलबंद नीलामी के खुले परिणाम:</strong> ${summary}`),'amber');"
  ],
  [
    "                    addLog(`🏆 <strong>${winner.name}</strong> ने <strong>${space.name}</strong> को ${formatRupee(a.winningBid)} में खरीदा।`,'gold');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🏆 <strong>${winner.name}</strong> bought <strong>${publisherText(space.name)}</strong> for ${formatRupee(a.winningBid)}.` : `🏆 <strong>${winner.name}</strong> ने <strong>${space.name}</strong> को ${formatRupee(a.winningBid)} में खरीदा।`),'gold');"
  ],
  [
    "            addLog(`🤝 व्यापार स्वीकृत: <strong>${proposer.name}</strong> और <strong>${recipient.name}</strong> ने प्रस्तावित नकदी और संपत्तियों का आदान-प्रदान किया।`, 'emerald');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🤝 Trade accepted: <strong>${proposer.name}</strong> and <strong>${recipient.name}</strong> exchanged the agreed cash and properties.` : `🤝 व्यापार स्वीकृत: <strong>${proposer.name}</strong> और <strong>${recipient.name}</strong> ने प्रस्तावित नकदी और संपत्तियों का आदान-प्रदान किया।`), 'emerald');"
  ],
  [
    "                addLog(`🤝 <strong>${currentPlayer.name}</strong> ने <strong>${partner.name}</strong> को व्यापार प्रस्ताव भेजा है। स्वीकृति मिलने तक कोई संपत्ति या नकदी नहीं बदलेगी।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🤝 <strong>${currentPlayer.name}</strong> sent a trade offer to <strong>${partner.name}</strong>. No property or cash changes hands until acceptance.` : `🤝 <strong>${currentPlayer.name}</strong> ने <strong>${partner.name}</strong> को व्यापार प्रस्ताव भेजा है। स्वीकृति मिलने तक कोई संपत्ति या नकदी नहीं बदलेगी।`), 'amber');"
  ],
  [
    "                addLog(`⚠️ व्यापार प्रस्ताव रद्द: ${validation.reason}`, 'rose');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `⚠️ Trade offer cancelled: ${publisherText(validation.reason)}` : `⚠️ व्यापार प्रस्ताव रद्द: ${validation.reason}`), 'rose');"
  ],
  [
    "            addLog(`↩️ <strong>${recipient.name}</strong> ने ${gameState.players[proposal.proposerId].name} का व्यापार प्रस्ताव अस्वीकार किया।`, 'rose');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `↩️ <strong>${recipient.name}</strong> declined the trade offer from ${gameState.players[proposal.proposerId].name}.` : `↩️ <strong>${recipient.name}</strong> ने ${gameState.players[proposal.proposerId].name} का व्यापार प्रस्ताव अस्वीकार किया।`), 'rose');"
  ],
  [
    "            addLog(`${p.name} ने समान निर्माण नियम के तहत ${space.name} में ${formatRupee(buildCost)} से ${label} बनाया!`, 'gold');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} built a ${publisherText(label)} in ${publisherText(space.name)} for ${formatRupee(buildCost)} under the even-building rule!` : `${p.name} ने समान निर्माण नियम के तहत ${space.name} में ${formatRupee(buildCost)} से ${label} बनाया!`), 'gold');"
  ],
  [
    "            addLog(`${p.name} ने ${space.name} का 1 निर्माण बेचकर ${formatRupee(refund)} प्राप्त किए।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `${p.name} sold one building in ${publisherText(space.name)} and received ${formatRupee(refund)}.` : `${p.name} ने ${space.name} का 1 निर्माण बेचकर ${formatRupee(refund)} प्राप्त किए।`), 'amber');"
  ],
  [
    "                addLog(`${p.name} ने ${space.name} को ${formatRupee(val)} में बैंक के पास गिरवी रखा।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `${p.name} mortgaged ${publisherText(space.name)} to the bank for ${formatRupee(val)}.` : `${p.name} ने ${space.name} को ${formatRupee(val)} में बैंक के पास गिरवी रखा।`), 'amber');"
  ],
  [
    "                addLog(`${p.name} ने ${redemptionLabel} के अनुसार ${formatRupee(cost)} चुकाकर ${space.name} को गिरवी से छुड़ाया।`, 'emerald');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `${p.name} paid ${formatRupee(cost)} to redeem ${publisherText(space.name)} (${publisherText(redemptionLabel)}).` : `${p.name} ने ${redemptionLabel} के अनुसार ${formatRupee(cost)} चुकाकर ${space.name} को गिरवी से छुड़ाया।`), 'emerald');"
  ],
  [
    "                addLog(`⚖️ RBI वित्तीय सुनवाई: <strong>${player.name}</strong> को 3 वित्तीय संकट हुए। अगले RBI ऑडिट में पारदर्शी ₹500 सुनवाई शुल्क लगेगा; यह अपने-आप निष्कासन नहीं है।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `⚖️ RBI financial hearing: <strong>${player.name}</strong> has faced three financial crises. An additional ₹500 hearing fee applies at the next audit; this is not automatic elimination.` : `⚖️ RBI वित्तीय सुनवाई: <strong>${player.name}</strong> को 3 वित्तीय संकट हुए। अगले RBI ऑडिट में पारदर्शी ₹500 सुनवाई शुल्क लगेगा; यह अपने-आप निष्कासन नहीं है।`), 'amber');"
  ],
  [
    "            addLog(`⚠️ ऋण संकट: <strong>${player.name}</strong> को ${creditorName} को ${formatRupee(amount)} (${reason}) चुकाने हैं, किंतु नकदी केवल ${formatRupee(player.cash)} है!`, 'rose');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `⚠️ Debt crisis: <strong>${player.name}</strong> owes ${publisherText(creditorName)} ${formatRupee(amount)} (${publisherText(reason)}), but has only ${formatRupee(player.cash)} cash!` : `⚠️ ऋण संकट: <strong>${player.name}</strong> को ${creditorName} को ${formatRupee(amount)} (${reason}) चुकाने हैं, किंतु नकदी केवल ${formatRupee(player.cash)} है!`), 'rose');"
  ],
  [
    "                addLog(`🏦 ${reason}: ${formatRupee(amount)} शुल्क में से ${formatRupee(jackpotContribution)} जैकपॉट तिजोरी में और ${formatRupee(amount - jackpotContribution)} RBI में जमा हुए।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🏦 ${publisherText(reason)}: of the ${formatRupee(amount)} fee, ${formatRupee(jackpotContribution)} went into the jackpot and ${formatRupee(amount - jackpotContribution)} to RBI.` : `🏦 ${reason}: ${formatRupee(amount)} शुल्क में से ${formatRupee(jackpotContribution)} जैकपॉट तिजोरी में और ${formatRupee(amount - jackpotContribution)} RBI में जमा हुए।`), 'amber');"
  ],
  [
    "            addLog(`🛟 <strong>${player.name}</strong> ने अपना एकमात्र RBI बचाव ऋण लिया: +₹2,000 नकद, ₹2,200 बकाया। बकाया कुल संपत्ति में घटाया गया है।`, 'amber');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `🛟 <strong>${player.name}</strong> took their one-time RBI rescue loan: +₹2,000 cash, ₹2,200 liability. The liability reduces net worth.` : `🛟 <strong>${player.name}</strong> ने अपना एकमात्र RBI बचाव ऋण लिया: +₹2,000 नकद, ₹2,200 बकाया। बकाया कुल संपत्ति में घटाया गया है।`), 'amber');"
  ],
  [
    "            addLog(`✅ ${player.name} ने संपत्ति तरल कर ${formatRupee(debt.amount)} का ऋण सफलतापूर्वक चुका दिया!`, 'emerald');",
    "            addLog((window.royalPublisherLanguage === 'en' ? `✅ ${player.name} liquidated assets and paid the ${formatRupee(debt.amount)} debt successfully!` : `✅ ${player.name} ने संपत्ति तरल कर ${formatRupee(debt.amount)} का ऋण सफलतापूर्वक चुका दिया!`), 'emerald');"
  ],
  [
    "                addLog(`🛟 <strong>${aiPlayer.name}</strong> ने समान नियमों के तहत एक बार का RBI बचाव ऋण लिया: ₹2,000 नकद / ₹2,200 बकाया।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🛟 <strong>${aiPlayer.name}</strong> took their one-time RBI rescue loan under the same rules: ₹2,000 cash / ₹2,200 liability.` : `🛟 <strong>${aiPlayer.name}</strong> ने समान नियमों के तहत एक बार का RBI बचाव ऋण लिया: ₹2,000 नकद / ₹2,200 बकाया।`), 'amber');"
  ],
  [
    "                addLog(`🛟 <strong>${aiPlayer.name}</strong> ने अंतिम प्रयास में RBI बचाव ऋण लिया (+₹2,000 नकद)।`, 'amber');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🛟 <strong>${aiPlayer.name}</strong> took the RBI rescue loan as a last resort (+₹2,000 cash).` : `🛟 <strong>${aiPlayer.name}</strong> ने अंतिम प्रयास में RBI बचाव ऋण लिया (+₹2,000 नकद)।`), 'amber');"
  ],
  [
    "                        addLog(`⚠️ ${creditor.name} के पास ${formatRupee(totalTransferFee)} का पूरा गिरवी हस्तांतरण ब्याज देने हेतु नकदी नहीं थी। पूरा शुल्क स्थगित है और संपत्ति छुड़ाते समय मूलधन + छुड़ाने का अतिरिक्त 10% ब्याज + स्थगित हस्तांतरण ब्याज देना होगा।`, \"amber\");",
    "                        addLog((window.royalPublisherLanguage === 'en' ? `⚠️ ${creditor.name} could not pay the full ${formatRupee(totalTransferFee)} mortgage transfer interest. It is deferred until redemption, when principal, 10% redemption interest and deferred transfer interest are due.` : `⚠️ ${creditor.name} के पास ${formatRupee(totalTransferFee)} का पूरा गिरवी हस्तांतरण ब्याज देने हेतु नकदी नहीं थी। पूरा शुल्क स्थगित है और संपत्ति छुड़ाते समय मूलधन + छुड़ाने का अतिरिक्त 10% ब्याज + स्थगित हस्तांतरण ब्याज देना होगा।`), \"amber\");"
  ],
  [
    "                addLog(`💥 <strong>${player.name}</strong> दिवालिया घोषित! उनकी शेष ${formatRupee(transferredCash)} नकदी और ${transferredProps} शहर लेनदार <strong>${creditor.name}</strong> को हस्तांतरित किए गए!`, 'rose');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `💥 <strong>${player.name}</strong> declared bankrupt! Their remaining ${formatRupee(transferredCash)} cash and ${transferredProps} cities transferred to creditor <strong>${creditor.name}</strong>.` : `💥 <strong>${player.name}</strong> दिवालिया घोषित! उनकी शेष ${formatRupee(transferredCash)} नकदी और ${transferredProps} शहर लेनदार <strong>${creditor.name}</strong> को हस्तांतरित किए गए!`), 'rose');"
  ],
  [
    "                addLog(`💥 <strong>${player.name}</strong> बैंक ऋण न चुका पाने के कारण दिवालिया घोषित! उनके सभी शहर बाज़ार में मुक्त हो गए।`, 'rose');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `💥 <strong>${player.name}</strong> declared bankrupt after failing to repay bank debt! All their cities returned to the market.` : `💥 <strong>${player.name}</strong> बैंक ऋण न चुका पाने के कारण दिवालिया घोषित! उनके सभी शहर बाज़ार में मुक्त हो गए।`), 'rose');"
  ],
  [
    "                addLog(`🎲 ${p.name} को दोहरा पासा फेंकने पर बोनस चाल मिली!`, 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🎲 ${p.name} rolled doubles and gets an extra turn!` : `🎲 ${p.name} को दोहरा पासा फेंकने पर बोनस चाल मिली!`), 'gold');"
  ],
  [
    "                    addLog(`⚠️ <strong>आगामी RBI ऑडिट पूर्व-चेतावनी:</strong> अगले राउंड (${nextAuditRound}) के अंत में लाइसेंस नवीनीकरण शुल्क (${formatRupee(nextFee)}) देय होगा। अपनी नकदी सुरक्षित रखें अथवा परिसंपत्ति समायोजन की तैयारी करें!`, 'rose');",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `⚠️ <strong>Upcoming RBI audit:</strong> the business license renewal fee (${formatRupee(nextFee)}) is due at the end of next round (${nextAuditRound}). Keep cash available or prepare to adjust assets.` : `⚠️ <strong>आगामी RBI ऑडिट पूर्व-चेतावनी:</strong> अगले राउंड (${nextAuditRound}) के अंत में लाइसेंस नवीनीकरण शुल्क (${formatRupee(nextFee)}) देय होगा। अपनी नकदी सुरक्षित रखें अथवा परिसंपत्ति समायोजन की तैयारी करें!`), 'rose');"
  ],
  [
    "                    broadcast(`🎲 ${actor} ने पासा फेंका: ${event.d1} + ${event.d2} = ${event.d1 + event.d2}।`, 'amber');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `🎲 ${actor} rolled ${event.d1} + ${event.d2} = ${event.d1 + event.d2}.` : `🎲 ${actor} ने पासा फेंका: ${event.d1} + ${event.d2} = ${event.d1 + event.d2}।`), 'amber');"
  ],
  [
    "                    broadcast(`🚶 ${actor} ${escapeBroadcastText(landedSpace?.name || 'अगले खाने')} पर पहुँचे।`, 'slate');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `🚶 ${actor} landed on ${escapeBroadcastText(publisherText(landedSpace?.name || 'अगले खाने'))}.` : `🚶 ${actor} ${escapeBroadcastText(landedSpace?.name || 'अगले खाने')} पर पहुँचे।`), 'slate');"
  ],
  [
    "                    broadcast(`📣 ${spaceName} की नीलामी शुरू हुई।`, 'amber');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `📣 Auction for ${spaceName} has started.` : `📣 ${spaceName} की नीलामी शुरू हुई।`), 'amber');"
  ],
  [
    "                        ? `🏆 ${winner.isAI ? '🤖 ' : ''}${escapeBroadcastText(winner.name || 'खिलाड़ी')} ने ${spaceName} को ${formatRupee(event.winningBid)} में जीता।`",
    "                        ? (window.royalPublisherLanguage === 'en' ? `🏆 ${winner.isAI ? '🤖 ' : ''}${escapeBroadcastText(winner.name || 'Player')} won ${spaceName} for ${formatRupee(event.winningBid)}.` : `🏆 ${winner.isAI ? '🤖 ' : ''}${escapeBroadcastText(winner.name || 'खिलाड़ी')} ने ${spaceName} को ${formatRupee(event.winningBid)} में जीता।`)"
  ],
  [
    "                        : `🤝 ${spaceName} की नीलामी में कोई विजेता नहीं रहा।`, 'gold');",
    "                        : (window.royalPublisherLanguage === 'en' ? `🤝 The auction for ${spaceName} ended without a winner.` : `🤝 ${spaceName} की नीलामी में कोई विजेता नहीं रहा।`), 'gold');"
  ],
  [
    "                    broadcast(`🚔 ${actor} कारागार पहुँचे।`, 'rose');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `🚔 ${actor} went to jail.` : `🚔 ${actor} कारागार पहुँचे।`), 'rose');"
  ],
  [
    "                    broadcast(`💥 ${actor} दिवालिया घोषित हुए।`, 'rose');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `💥 ${actor} was declared bankrupt.` : `💥 ${actor} दिवालिया घोषित हुए।`), 'rose');"
  ],
  [
    "                    broadcast(`🌪️ लाइव इवेंट सक्रिय: ${worldEventName}।`, 'amber');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? `🌪️ Live event active: ${worldEventName}.` : `🌪️ लाइव इवेंट सक्रिय: ${worldEventName}।`), 'amber');"
  ],
  [
    "                        ? `👑 ${escapeBroadcastText(winner.name || 'खिलाड़ी')} ने मुकाबला जीत लिया!`",
    "                        ? (window.royalPublisherLanguage === 'en' ? `👑 ${escapeBroadcastText(winner.name || 'Player')} won the match!` : `👑 ${escapeBroadcastText(winner.name || 'खिलाड़ी')} ने मुकाबला जीत लिया!`)"
  ],
  [
    "                        broadcast(`🏆 ${actor} ने नीलामी में ${spaceName} जीती।`, 'gold');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🏆 ${actor} won ${spaceName} at auction.` : `🏆 ${actor} ने नीलामी में ${spaceName} जीती।`), 'gold');"
  ],
  [
    "                        broadcast(`🏛️ ${actor} ने ${spaceName} संपत्ति ${amount} में खरीद ली।`, 'emerald');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🏛️ ${actor} bought ${spaceName} for ${amount}.` : `🏛️ ${actor} ने ${spaceName} संपत्ति ${amount} में खरीद ली।`), 'emerald');"
  ],
  [
    "                        broadcast(`💸 ${actor} ने ${spaceName} का ${amount} किराया चुकाया।`, 'rose');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `💸 ${actor} paid ${amount} rent for ${spaceName}.` : `💸 ${actor} ने ${spaceName} का ${amount} किराया चुकाया।`), 'rose');"
  ],
  [
    "                        broadcast(`🏗️ ${actor} ने ${spaceName} में निर्माण पर ${amount} खर्च किए।`, 'gold');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🏗️ ${actor} spent ${amount} on construction in ${spaceName}.` : `🏗️ ${actor} ने ${spaceName} में निर्माण पर ${amount} खर्च किए।`), 'gold');"
  ],
  [
    "                        broadcast(`🏦 ${actor} ने सार्वजनिक संपत्ति पर गिरवी कार्रवाई की।`, 'amber');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🏦 ${actor} made a mortgage transaction involving public property.` : `🏦 ${actor} ने सार्वजनिक संपत्ति पर गिरवी कार्रवाई की।`), 'amber');"
  ],
  [
    "                        broadcast(`🔓 ${actor} ने कारागार से बाहर आने का जुर्माना चुकाया।`, 'amber');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🔓 ${actor} paid the jail release fine.` : `🔓 ${actor} ने कारागार से बाहर आने का जुर्माना चुकाया।`), 'amber');"
  ],
  [
    "                        broadcast(`🏛️ ${actor} का RBI शुल्क या सॉल्वेंसी लेनदेन ${amount} दर्ज हुआ।`, 'amber');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🏛️ ${actor} recorded an RBI fee or solvency transaction of ${amount}.` : `🏛️ ${actor} का RBI शुल्क या सॉल्वेंसी लेनदेन ${amount} दर्ज हुआ।`), 'amber');"
  ],
  [
    "                        broadcast(`🎰 ${actor} ने दोहरे छक्के पर ${amount} का जैकपॉट जीता।`, 'gold');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🎰 ${actor} won the ${amount} double-six jackpot.` : `🎰 ${actor} ने दोहरे छक्के पर ${amount} का जैकपॉट जीता।`), 'gold');"
  ],
  [
    "                        broadcast(`🃏 ${actor} की सार्वजनिक चाल के बाद भाग्य या सौभाग्य का परिणाम दर्ज हुआ।`, 'amber');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `🃏 A Luck or Fortune result was recorded after ${actor}'s public move.` : `🃏 ${actor} की सार्वजनिक चाल के बाद भाग्य या सौभाग्य का परिणाम दर्ज हुआ।`), 'amber');"
  ],
  [
    "                        broadcast(`💰 ${actor} के खाते में सार्वजनिक नकद लेनदेन ${event.delta < 0 ? '−' : '+'}${amount} दर्ज हुआ।`, 'slate');",
    "                        broadcast((window.royalPublisherLanguage === 'en' ? `💰 ${actor} recorded a public cash transaction: ${event.delta < 0 ? '−' : '+'}${amount}.` : `💰 ${actor} के खाते में सार्वजनिक नकद लेनदेन ${event.delta < 0 ? '−' : '+'}${amount} दर्ज हुआ।`), 'slate');"
  ],
  [
    "                        showAIReasoning(`🤖 ${p.name}: RBI लाइसेंस शुल्क (${formatRupee(playerLicenseFee)}) चुकाने हेतु आवश्यक परिसंपत्तियों का स्मार्ट तरलीकरण किया।`);",
    "                        showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${p.name}: liquidated eligible assets to cover the RBI license fee (${formatRupee(playerLicenseFee)}).` : `🤖 ${p.name}: RBI लाइसेंस शुल्क (${formatRupee(playerLicenseFee)}) चुकाने हेतु आवश्यक परिसंपत्तियों का स्मार्ट तरलीकरण किया।`));"
  ],
  [
    "                showAIReasoning(`🤖 ${aiPlayer.name}: ऋण संकट से बचने हेतु रणनीतिक परिसंपत्ति तरलीकरण से ${formatRupee(debt.amount)} जुटाए।`);",
    "                showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${aiPlayer.name}: raised ${formatRupee(debt.amount)} by liquidating assets strategically to settle the debt.` : `🤖 ${aiPlayer.name}: ऋण संकट से बचने हेतु रणनीतिक परिसंपत्ति तरलीकरण से ${formatRupee(debt.amount)} जुटाए।`));"
  ],
  [
    "            }else addLog('कोई वैध बोली नहीं — संपत्ति अनबिकी रही।','slate');",
    "            }else addLog((window.royalPublisherLanguage === 'en' ? \"No valid bid — property remains unsold.\" : 'कोई वैध बोली नहीं — संपत्ति अनबिकी रही।'),'slate');"
  ],
  [
    "                if(!winner||winner.bankrupt||winner.cash<a.winningBid){addLog('⚠️ नीलामी भुगतान सत्यापन विफल; संपत्ति नहीं दी गई।','rose');}",
    "                if(!winner||winner.bankrupt||winner.cash<a.winningBid){addLog((window.royalPublisherLanguage === 'en' ? \"⚠️ Auction payment verification failed; the property was not awarded.\" : '⚠️ नीलामी भुगतान सत्यापन विफल; संपत्ति नहीं दी गई।'),'rose');}"
  ],
  [
    "                addLog('🤝 किसी ने न्यूनतम वैध बोली नहीं लगाई — संपत्ति अनबिकी रही।','slate');",
    "                addLog((window.royalPublisherLanguage === 'en' ? \"🤝 No valid minimum bid was placed — property remains unsold.\" : '🤝 किसी ने न्यूनतम वैध बोली नहीं लगाई — संपत्ति अनबिकी रही।'),'slate');"
  ],
  [
    "                addLog('⚠️ प्राप्तकर्ता की स्थिति बदलने के कारण व्यापार प्रस्ताव रद्द हुआ।', 'rose');",
    "                addLog((window.royalPublisherLanguage === 'en' ? \"⚠️ Trade offer cancelled because the recipient’s status changed.\" : '⚠️ प्राप्तकर्ता की स्थिति बदलने के कारण व्यापार प्रस्ताव रद्द हुआ।'), 'rose');"
  ],
  [
    "                addLog('⚔️ <strong>Last Tycoon Showdown!</strong> अब केवल 2 खिलाड़ी बचे हैं; सभी शहर/सेवा किराए पर 1.25x अंतिम मुकाबला गुणक लागू है।', 'gold');",
    "                addLog((window.royalPublisherLanguage === 'en' ? \"⚔️ <strong>Last Tycoon Showdown!</strong> Only two players remain; city and utility rents use the 1.25x multiplier.\" : '⚔️ <strong>Last Tycoon Showdown!</strong> अब केवल 2 खिलाड़ी बचे हैं; सभी शहर/सेवा किराए पर 1.25x अंतिम मुकाबला गुणक लागू है।'), 'gold');"
  ],
  [
    "                    broadcast('⚠️ ऋण भुगतान लंबित है; खिलाड़ी अपनी सार्वजनिक संपत्ति से भुगतान या समाधान चुन सकते हैं।', 'rose');",
    "                    broadcast((window.royalPublisherLanguage === 'en' ? \"⚠️ A debt payment is pending. Players may pay or resolve it using their public assets.\" : '⚠️ ऋण भुगतान लंबित है; खिलाड़ी अपनी सार्वजनिक संपत्ति से भुगतान या समाधान चुन सकते हैं।'), 'rose');"
  ],
  [
    "                        : '🤝 मुकाबला बराबरी पर समाप्त हुआ।', 'gold');",
    "                        : (window.royalPublisherLanguage === 'en' ? \"🤝 The match ended in a draw.\" : '🤝 मुकाबला बराबरी पर समाप्त हुआ।'), 'gold');"
  ],
  [
    "                    showAIReasoning(\"🤖 \" + p.name + \": अगले पासे के संभावित किराया जोखिम (\" + formatRupee(threat.expectedLoss) + \") को देखते हुए रेंट शील्ड सक्रिय किया।\");",
    "                    showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${p.name}: activated Rent Shield against expected rent risk (${formatRupee(threat.expectedLoss)}).` : \"🤖 \" + p.name + \": अगले पासे के संभावित किराया जोखिम (\" + formatRupee(threat.expectedLoss) + \") को देखते हुए रेंट शील्ड सक्रिय किया।\"));"
  ],
  [
    "                    showAIReasoning(\"🤖 \" + p.name + \": नकदी में आगे चल रहे प्रतिद्वंद्वी पर आयकर छापा लगाकर उसकी बढ़त कम की।\");",
    "                    showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${p.name}: used Income Tax Raid to reduce the cash leader’s advantage.` : \"🤖 \" + p.name + \": नकदी में आगे चल रहे प्रतिद्वंद्वी पर आयकर छापा लगाकर उसकी बढ़त कम की।\"));"
  ],
  [
    "                    showAIReasoning(\"🤖 \" + p.name + \": जेल में प्रतीक्षा करने की तुलना में ₹500 देकर अभी चाल चलना बेहतर है।\");",
    "                    showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${p.name}: paying ₹500 to move now is better than waiting in jail.` : \"🤖 \" + p.name + \": जेल में प्रतीक्षा करने की तुलना में ₹500 देकर अभी चाल चलना बेहतर है।\"));"
  ],
  [
    "                    showAIReasoning(\"🤖 \" + p.name + \": वन्दे भारत पास से रणनीतिक रूप से सबसे मूल्यवान अवसर \" + target.name + \" चुना।\");",
    "                    showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${p.name}: selected ${publisherText(target.name)} as the most valuable Vande Bharat opportunity.` : \"🤖 \" + p.name + \": वन्दे भारत पास से रणनीतिक रूप से सबसे मूल्यवान अवसर \" + target.name + \" चुना।\"));"
  ],
  [
    "                showAIReasoning(\"🤖 \" + aiPlayer.name + \": \" + plan.space.name + \" छुड़ाने का अनुमानित किराया प्रतिफल \" + formatRupee(plan.projectedIncome) + \" है।\");",
    "                showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${aiPlayer.name}: redeeming ${publisherText(plan.space.name)} has projected rental income of ${formatRupee(plan.projectedIncome)}.` : \"🤖 \" + aiPlayer.name + \": \" + plan.space.name + \" छुड़ाने का अनुमानित किराया प्रतिफल \" + formatRupee(plan.projectedIncome) + \" है।\"));"
  ],
  [
    "                showAIReasoning(\"🤖 \" + aiPlayer.name + \": \" + plan.space.name + \" में घर का अनुमानित किराया लाभ \" + formatRupee(plan.projectedIncome) + \" बनाम लागत \" + formatRupee(plan.cost) + \" है।\");",
    "                showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${aiPlayer.name}: building in ${publisherText(plan.space.name)} has projected rent income of ${formatRupee(plan.projectedIncome)} versus cost ${formatRupee(plan.cost)}.` : \"🤖 \" + aiPlayer.name + \": \" + plan.space.name + \" में घर का अनुमानित किराया लाभ \" + formatRupee(plan.projectedIncome) + \" बनाम लागत \" + formatRupee(plan.cost) + \" है।\"));"
  ],
  [
    "                showAIReasoning(\"🤖 \" + aiPlayer.name + \": \" + trap.victim.name + \" से \" + trap.targetSpace.name + \" का \" + formatRupee(trap.rent) + \" किराया वसूलने हेतु मैग्नेट ट्रैप चलाया।\");",
    "                showAIReasoning((window.royalPublisherLanguage === 'en' ? `🤖 ${aiPlayer.name}: used Magnet Trap to collect ${formatRupee(trap.rent)} rent from ${trap.victim.name} at ${publisherText(trap.targetSpace.name)}.` : \"🤖 \" + aiPlayer.name + \": \" + trap.victim.name + \" से \" + trap.targetSpace.name + \" का \" + formatRupee(trap.rent) + \" किराया वसूलने हेतु मैग्नेट ट्रैप चलाया।\"));"
  ],
  [
    "                    addLog(\"🤖 AI व्यापार तर्क (\" + partner.name + \"): \" + assessment.reason + \"।\", \"amber\");",
    "                    addLog((window.royalPublisherLanguage === 'en' ? `🤖 AI trade reasoning (${partner.name}): ${publisherText(assessment.reason)}.` : \"🤖 AI व्यापार तर्क (\" + partner.name + \"): \" + assessment.reason + \"।\"), \"amber\");"
  ],
  [
    "                addLog(\"🤖 AI व्यापार तर्क (\" + partner.name + \"): संपत्ति, समूह-नियंत्रण और नकदी मूल्यांकन के बाद प्रस्ताव स्वीकार किया।\", \"emerald\");",
    "                addLog((window.royalPublisherLanguage === 'en' ? `🤖 AI trade reasoning (${partner.name}): accepted after evaluating property, group control and cash.` : \"🤖 AI व्यापार तर्क (\" + partner.name + \"): संपत्ति, समूह-नियंत्रण और नकदी मूल्यांकन के बाद प्रस्ताव स्वीकार किया।\"), \"emerald\");"
  ],
  [
    "                    ? \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदकर रंग समूह पूरा होगा; अनुमानित मूल्य \" + formatRupee(value.marketValue) + \" है।\"",
    "                    ? (window.royalPublisherLanguage === 'en' ? `🤖 AI reasoning (${aiPlayer.name}): buying ${publisherText(space.name)} completes the colour group; estimated value ${formatRupee(value.marketValue)}.` : \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदकर रंग समूह पूरा होगा; अनुमानित मूल्य \" + formatRupee(value.marketValue) + \" है।\")"
  ],
  [
    "                        ? \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदकर प्रतिद्वंद्वी का एकाधिकार रोका; सुरक्षित रिज़र्व \" + formatRupee(decision.reserve) + \" रहेगा।\"",
    "                        ? (window.royalPublisherLanguage === 'en' ? `🤖 AI reasoning (${aiPlayer.name}): buying ${publisherText(space.name)} blocks a rival monopoly; safe reserve ${formatRupee(decision.reserve)} remains.` : \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदकर प्रतिद्वंद्वी का एकाधिकार रोका; सुरक्षित रिज़र्व \" + formatRupee(decision.reserve) + \" रहेगा।\")"
  ],
  [
    "                        : \"🤖 AI तर्क (\" + aiPlayer.name + \"): किराया संभावना और मूल्यांकन \" + formatRupee(value.marketValue) + \" होने से \" + space.name + \" खरीदा।\";",
    "                        : (window.royalPublisherLanguage === 'en' ? `🤖 AI reasoning (${aiPlayer.name}): bought ${publisherText(space.name)} based on rent prospects and estimated value ${formatRupee(value.marketValue)}.` : \"🤖 AI तर्क (\" + aiPlayer.name + \"): किराया संभावना और मूल्यांकन \" + formatRupee(value.marketValue) + \" होने से \" + space.name + \" खरीदा।\");"
  ],
  [
    "                const reason = \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदने से नकदी सुरक्षा या निवेश प्रतिफल कम होगा; नीलामी का विकल्प चुना।\";",
    "                const reason = (window.royalPublisherLanguage === 'en' ? `🤖 AI reasoning (${aiPlayer.name}): buying ${publisherText(space.name)} would reduce cash safety or returns; chose auction.` : \"🤖 AI तर्क (\" + aiPlayer.name + \"): \" + space.name + \" खरीदने से नकदी सुरक्षा या निवेश प्रतिफल कम होगा; नीलामी का विकल्प चुना।\");"
  ],
  [
    "            const taunt = HINDI_TAUNTS[tauntIndex] || HINDI_TAUNTS[0];",
    "            const baseTaunt = HINDI_TAUNTS[tauntIndex] || HINDI_TAUNTS[0]; const taunt = {...baseTaunt, text: publisherText(baseTaunt.text), sub: publisherText(baseTaunt.sub)};"
  ],
  [
    "            const speaker = customSpeakerName || (currentPlayer ? currentPlayer.name : 'सेठ जी');",
    "            const speaker = customSpeakerName || (currentPlayer ? currentPlayer.name : publisherText('सेठ जी'));"
  ],
  [
    "                const actor = `${event.isAI ? '🤖 ' : ''}${escapeBroadcastText(player?.name || 'खिलाड़ी')}`;",
    "                const actor = `${event.isAI ? '🤖 ' : ''}${escapeBroadcastText(player?.name || publisherText('खिलाड़ी'))}`;"
  ],
  [
    "                const spaceName = escapeBroadcastText(space?.name || 'संपत्ति');",
    "                const spaceName = escapeBroadcastText(publisherText(space?.name || 'संपत्ति'));"
  ],
  [
    "                    const worldEventName = escapeBroadcastText(gameState.activeWorldEvent?.name || 'नया भारतीय इवेंट');",
    "                    const worldEventName = escapeBroadcastText(publisherText(gameState.activeWorldEvent?.name || 'नया भारतीय इवेंट'));"
  ],
  [
    "                    <div class=\"text-[10px] font-black uppercase tracking-wider text-gold-200 opacity-95\">${safeSpeaker} कहते हैं:</div>",
    "                    <div class=\"text-[10px] font-black uppercase tracking-wider text-gold-200 opacity-95\">${safeSpeaker} ${publisherText('कहते हैं:')}</div>"
  ],
  [
    "                        ${cardObj.used ? 'समाप्त' : 'चलाएं ⚡'}",
    "                        ${publisherText(cardObj.used ? 'समाप्त' : 'चलाएं ⚡')}"
  ]
];

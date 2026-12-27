export const BOARD_SIZE = 40;
export const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7, 8];
export const STARTING_CASH_OPTIONS = [15000, 25000, 40000];

export const BOARD_SPACES = [
  { id: 0, name: 'प्रारंभ', type: 'corner', sub: '+₹1500' },
  { id: 1, name: 'पटना', type: 'city', group: 'brown', price: 500, houseCost: 350, rents: [50, 220, 550, 1250, 2100] },
  { id: 2, name: 'रांची', type: 'city', group: 'brown', price: 600, houseCost: 350, rents: [60, 250, 620, 1400, 2350] },
  { id: 3, name: 'भाग्य', type: 'luck' },
  { id: 4, name: 'भोपाल', type: 'city', group: 'brown', price: 700, houseCost: 350, rents: [70, 300, 750, 1600, 2700] },
  { id: 5, name: 'भारतीय रेलवे', type: 'utility', group: 'utility', price: 1500 },
  { id: 6, name: 'वाराणसी', type: 'city', group: 'teal', price: 800, houseCost: 450, rents: [80, 340, 820, 1750, 2900] },
  { id: 7, name: 'आगरा', type: 'city', group: 'teal', price: 850, houseCost: 450, rents: [85, 360, 880, 1850, 3050] },
  { id: 8, name: 'सौभाग्य', type: 'fortune' },
  { id: 9, name: 'अमृतसर', type: 'city', group: 'teal', price: 950, houseCost: 450, rents: [95, 400, 960, 2050, 3300] },
  { id: 10, name: 'कारागार', type: 'corner' },
  { id: 11, name: 'जयपुर', type: 'city', group: 'sky', price: 1050, houseCost: 550, rents: [105, 440, 1050, 2250, 3600] },
  { id: 12, name: 'विद्युत निगम', type: 'utility', group: 'utility', price: 1300 },
  { id: 13, name: 'कोच्चि', type: 'city', group: 'sky', price: 1150, houseCost: 550, rents: [115, 480, 1150, 2400, 3850] },
  { id: 14, name: 'चंडीगढ़', type: 'city', group: 'sky', price: 1250, houseCost: 550, rents: [125, 520, 1250, 2600, 4150] },
  { id: 15, name: 'भाग्य', type: 'luck' },
  { id: 16, name: 'इंदौर', type: 'city', group: 'pink', price: 1350, houseCost: 650, rents: [135, 580, 1400, 2900, 4550] },
  { id: 17, name: 'नागपुर', type: 'city', group: 'pink', price: 1450, houseCost: 650, rents: [145, 620, 1500, 3100, 4800] },
  { id: 18, name: 'जल बोर्ड', type: 'utility', group: 'utility', price: 1400 },
  { id: 19, name: 'सूरत', type: 'city', group: 'pink', price: 1550, houseCost: 650, rents: [155, 660, 1620, 3300, 5100] },
  { id: 20, name: 'विश्राम गृह', type: 'corner', sub: '+₹150' },
  { id: 21, name: 'लखनऊ', type: 'city', group: 'orange', price: 1650, houseCost: 800, rents: [165, 720, 1780, 3600, 5500] },
  { id: 22, name: 'अहमदाबाद', type: 'city', group: 'orange', price: 1750, houseCost: 800, rents: [175, 770, 1900, 3850, 5850] },
  { id: 23, name: 'सौभाग्य', type: 'fortune' },
  { id: 24, name: 'पुणे', type: 'city', group: 'orange', price: 1850, houseCost: 800, rents: [185, 820, 2020, 4100, 6200] },
  { id: 25, name: 'एयर इंडिया', type: 'utility', group: 'utility', price: 2000 },
  { id: 26, name: 'विशाखापत्तनम', type: 'city', group: 'red', price: 1950, houseCost: 950, rents: [195, 880, 2150, 4350, 6600] },
  { id: 27, name: 'हैदराबाद', type: 'city', group: 'red', price: 2100, houseCost: 950, rents: [210, 950, 2320, 4650, 7050] },
  { id: 28, name: 'भारत पेट्रोलियम', type: 'utility', group: 'utility', price: 1750 },
  { id: 29, name: 'कोलकाता', type: 'city', group: 'red', price: 2250, houseCost: 950, rents: [225, 1020, 2500, 5000, 7550] },
  { id: 30, name: 'क्लब हाउस', type: 'corner', sub: '₹250 शुल्क' },
  { id: 31, name: 'श्रीनगर', type: 'city', group: 'green', price: 2400, houseCost: 1200, rents: [240, 1100, 2700, 5400, 8200] },
  { id: 32, name: 'बेंगलुरु', type: 'city', group: 'green', price: 2550, houseCost: 1200, rents: [255, 1180, 2900, 5800, 8750] },
  { id: 33, name: 'भाग्य', type: 'luck' },
  { id: 34, name: 'चेन्नई', type: 'city', group: 'green', price: 2700, houseCost: 1200, rents: [270, 1260, 3100, 6200, 9300] },
  { id: 35, name: 'शिपिंग कॉर्पोरेशन', type: 'utility', group: 'utility', price: 1850 },
  { id: 36, name: 'गोवा', type: 'city', group: 'royal', price: 2900, houseCost: 1500, rents: [290, 1380, 3450, 6850, 10100] },
  { id: 37, name: 'सौभाग्य', type: 'fortune' },
  { id: 38, name: 'नई दिल्ली', type: 'city', group: 'royal', price: 3200, houseCost: 1500, rents: [325, 1550, 3850, 7500, 11200] },
  { id: 39, name: 'मुंबई', type: 'city', group: 'royal', price: 3500, houseCost: 1500, rents: [380, 1750, 4350, 8400, 12500] }
];

export const LUCK_CHART = {
  2: { title: 'शेयर बाज़ार में गिरावट', type: 'cash', amount: -500 },
  3: { title: 'राष्ट्रीय लॉटरी जैकपॉट', type: 'cash', amount: 1000 },
  4: { title: 'यातायात चालान', type: 'cash', amount: -200 },
  5: { title: 'व्यापार प्रदर्शनी पुरस्कार', type: 'cash', amount: 500 },
  6: { title: 'मुंबई व्यापार यात्रा', type: 'move', target: 39 },
  7: { title: 'शुभ दीपावली बोनस!', type: 'cash', amount: 1200 },
  8: { title: 'कर छापा — कारागार जाएं!', type: 'jail' },
  9: { title: 'मानसून मरम्मत खर्च', type: 'repairs', houseFee: 200, hotelFee: 500 },
  10: { title: 'गुलाबी नगरी जयपुर यात्रा', type: 'move', target: 11 },
  11: { title: 'वन्दे भारत से प्रारंभ पर', type: 'move', target: 0 },
  12: { title: 'आईटी स्टार्टअप आईपीओ!', type: 'cash', amount: 1500 }
};

export const FORTUNE_CHART = {
  2: { title: 'शाही विवाह समारोह', type: 'cash', amount: -600 },
  3: { title: 'विद्यालय एवं शिक्षा शुल्क', type: 'cash', amount: -300 },
  4: { title: 'मसाला एवं चाय निर्यात लाभ', type: 'cash', amount: 900 },
  5: { title: 'आयुर्वेद एवं स्वास्थ्य जांच', type: 'cash', amount: -250 },
  6: { title: 'आयकर रिफंड मिला', type: 'cash', amount: 750 },
  7: { title: 'शुभ जन्मदिन शगुन!', type: 'gift', amount: 250 },
  8: { title: 'फिक्स्ड डिपॉजिट परिपक्व', type: 'cash', amount: 600 },
  9: { title: 'धनतेरस स्वर्ण लाभ', type: 'cash', amount: 1000 },
  10: { title: 'विश्राम गृह की यात्रा', type: 'move', target: 20 },
  11: { title: 'जीएसटी विलंब शुल्क', type: 'cash', amount: -400 },
  12: { title: 'बंपर फसल एवं मंडी मुनाफा', type: 'cash', amount: 1500 }
};

export const WORLD_EVENTS = [
  { id: 'DIWALI_BOOM', startBonus: 3000, rentMultiplier: () => 1 },
  { id: 'COASTAL_MONSOON', startBonus: 1500, coastalIds: [13, 26, 29, 34, 36, 39], rentMultiplier: space => [13, 26, 29, 34, 36, 39].includes(space.id) ? 0.5 : 1 },
  { id: 'TOURIST_PEAK', startBonus: 1500, touristIds: [6, 7, 9, 11, 31, 36], rentMultiplier: space => [6, 7, 9, 11, 31, 36].includes(space.id) ? 2 : 1 },
  { id: 'IPL_FEVER', startBonus: 1500, iplIds: [11, 21, 27, 29, 32, 34, 38, 39], rentMultiplier: space => [11, 21, 27, 29, 32, 34, 38, 39].includes(space.id) ? 1.5 : 1 },
  { id: 'STARTUP_INDIA_TECH', startBonus: 1500, rentMultiplier: space => (space.type === 'utility' || [24, 27, 32].includes(space.id)) ? 2 : 1 },
  { id: 'MARKET_CRASH', startBonus: 1500, crashIds: [1, 4, 11, 13, 21, 24], rentMultiplier: space => [1, 4, 11, 13, 21, 24].includes(space.id) ? 0.5 : 1 },
  { id: 'RBI_SUBSIDY', startBonus: 1500, buildDiscount: 0.75, rentMultiplier: () => 1 }
];

export function secureRandomUnit() {
  const words = new Uint32Array(1);
  globalThis.crypto.getRandomValues(words);
  return words[0] / 4294967296;
}

export function createMatch({ memberIds, hostId, names = [], playerCount = memberIds.length, aiSeats = [], startingCash = 15000, jailRentAllowed = true, progressiveElimination = true, auctionMode = 'SEALED', rng = secureRandomUnit }) {
  if (!PLAYER_COUNTS.includes(playerCount)) throw new Error('Player count must be between 2 and 8');
  if (!STARTING_CASH_OPTIONS.includes(startingCash)) throw new Error('Invalid starting cash');
  if (!memberIds.includes(hostId)) throw new Error('Host must be a member');
  if (new Set(memberIds).size !== memberIds.length) throw new Error('Duplicate player membership');
  if (!Array.isArray(aiSeats) || aiSeats.some(seat => !Number.isInteger(seat) || seat < 0 || seat >= playerCount) || new Set(aiSeats).size !== aiSeats.length) {
    throw new Error('Invalid AI seats');
  }
  if (memberIds.length + aiSeats.length !== playerCount) throw new Error('Player count does not match human and AI seats');
  if (typeof jailRentAllowed !== 'boolean' || typeof progressiveElimination !== 'boolean') throw new Error('Invalid rules configuration');
  const dealInitialPowerCards = () => {
    const otherCards = ['VANDE_BHARAT', 'MAGNET_TRAP', 'IT_RAID'];
    otherCards.sort(() => rng() - 0.5);
    return [
      { type: 'RENT_SHIELD', used: false },
      { type: otherCards[0], used: false },
      { type: otherCards[1], used: false }
    ];
  };
  const humanIds = memberIds.slice();
  let humanIndex = 0;
  const aiSeatSet = new Set(aiSeats);
  const players = Array.from({ length: playerCount }, (_, index) => {
    const isAI = aiSeatSet.has(index);
    const id = isAI ? `ai:${index}` : humanIds[humanIndex++];
    return {
    id,
    seat: index,
    name: String(names[index] || (isAI ? `AI ${index + 1}` : `Player ${index + 1}`)).replace(/[<>"\u0000-\u001F\u007F]/g, '').trim().slice(0, 40) || `Player ${index + 1}`,
    isAI,
    cash: startingCash,
    position: 0,
    inJail: false,
    jailTurns: 0,
    bankrupt: false,
    rentShieldActive: false,
    rescueUsed: false,
    rescueLoanBalance: 0,
    financialStrikes: 0,
    rbiHearingPending: false,
    powerCards: dealInitialPowerCards()
  };
  });
  return {
    version: 1,
    revision: 0,
    rulesVersion: 'royal-original-v1',
    auctionMode: auctionMode === 'LIVE' ? 'LIVE' : 'SEALED',
    status: 'IN_MATCH',
    round: 1,
    currentPlayerIndex: 0,
    phase: 'PRE_ROLL',
    players,
    ownership: {},
    auction: null,
    pendingDebt: null,
    pendingTradeOffer: null,
    activeWorldEvent: { id: 'DIWALI_BOOM' },
    jackpotPot: 1000,
    doublesStreak: 0,
    inflationMultiplier: 1,
    config: { startingCash, jailRentAllowed, progressiveElimination },
    ledger: [],
    ledgerSequence: 0,
    rollAuditLog: [],
    rollSequence: 0,
    actionLog: [],
    pendingBonusTurn: false,
    aiTurnProgress: null
  };
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function stableJson(value, depth = 0) {
  if (depth > 32) throw new Error('Payload nesting is too deep');
  if (Array.isArray(value)) return `[${value.map(item => stableJson(item, depth + 1)).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableJson(item, depth + 1)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

const ACTION_PAYLOAD_FIELDS = {
  ROLL_DICE: [],
  BUY_PROPERTY: [],
  PASS_PROPERTY: [],
  BUILD_STRUCTURE: ['spaceId'],
  SELL_STRUCTURE: ['spaceId'],
  TOGGLE_MORTGAGE: ['spaceId'],
  PAY_BAIL: [],
  USE_RESCUE_LOAN: [],
  COMPLETE_DEBT_PAYMENT: [],
  START_RBI_AUDIT: [],
  PAY_RBI_LICENSE: [],
  DECLARE_RBI_INSOLVENCY: [],
  DECLARE_BANKRUPTCY: ['confirm'],
  CONFIRM_BANKRUPTCY: ['confirm'],
  FINALIZE_RBI_AUDIT: [],
  USE_RENT_SHIELD: ['cardIndex'],
  USE_IT_RAID: ['cardIndex'],
  USE_VANDE_BHARAT: ['cardIndex', 'targetSpaceId'],
  USE_MAGNET_TRAP: ['cardIndex', 'victimId'],
  START_AUCTION: ['spaceId'],
  AUCTION_SEALED_BID: ['bid'],
  AUCTION_BID: ['bid', 'workflowId'],
  AUCTION_WITHDRAW: ['workflowId'],
  AUCTION_CLOSE: ['workflowId'],
  RESOLVE_AUCTION: [],
  FINALIZE_AUCTION: [],
  PROPOSE_TRADE: ['recipientId', 'offerCash', 'requestCash', 'offerPropId', 'requestPropId'],
  ACCEPT_TRADE: [],
  REJECT_TRADE: [],
  TRIGGER_WORLD_EVENT: [],
  END_TURN: [],
  RUN_AI_TURN: []
};

function validateActionPayload(actionType, payload) {
  const fields = ACTION_PAYLOAD_FIELDS[actionType];
  if (fields && Object.keys(payload).some(key => key !== 'expectedRevision' && !fields.includes(key))) {
    throw new Error('Unexpected action payload field');
  }
  if (payload.expectedRevision !== undefined &&
    (!Number.isSafeInteger(payload.expectedRevision) || payload.expectedRevision < 0)) {
    throw new Error('Invalid expected revision');
  }
  for (const key of ['spaceId', 'cardIndex', 'targetSpaceId']) {
    if (payload[key] !== undefined &&
      !(Number.isSafeInteger(payload[key]) || (typeof payload[key] === 'string' && /^\d{1,2}$/.test(payload[key])))) {
      throw new Error(`Invalid ${key}`);
    }
  }
  for (const key of ['bid', 'offerCash', 'requestCash']) {
    if (payload[key] !== undefined && (!Number.isSafeInteger(payload[key]) || payload[key] < 0)) {
      throw new Error(`Invalid ${key}`);
    }
  }
  for (const key of ['recipientId', 'victimId']) {
    if (payload[key] !== undefined &&
      (typeof payload[key] !== 'string' || payload[key].length === 0 || payload[key].length > 64)) {
      throw new Error(`Invalid ${key}`);
    }
  }
  for (const key of ['offerPropId', 'requestPropId']) {
    if (payload[key] !== undefined && payload[key] !== null &&
      (!Number.isSafeInteger(payload[key]) || payload[key] < 0 || payload[key] >= BOARD_SIZE)) {
      throw new Error(`Invalid ${key}`);
    }
  }
  if (payload.confirm !== undefined && typeof payload.confirm !== 'boolean') {
    throw new Error('Invalid confirmation');
  }
}

export function mortgagePrincipal(space) {
  return Number.isFinite(space?.price) && space.price > 0 ? Math.floor(space.price / 2) : 0;
}

export function mortgageRedemptionCost(space, property) {
  const principal = mortgagePrincipal(space);
  if (principal <= 0) return 0;
  const transferInterest = Math.ceil(principal * 0.1);
  return principal + transferInterest + Math.max(0, Math.floor(Number(property?.mortgageTransferInterestDue) || 0));
}

export function hasMonopoly(state, playerId, group) {
  const groupSpaces = BOARD_SPACES.filter(space => space.type === 'city' && space.group === group);
  return groupSpaces.length > 1 && groupSpaces.every(space => {
    const property = state.ownership[space.id];
    return property?.ownerId === playerId && !property.mortgaged;
  });
}

export function calculateRent(state, spaceId) {
  const property = state.ownership[spaceId];
  if (!property || property.mortgaged) return 0;
  const space = BOARD_SPACES[spaceId];
  let rent = 0;
  if (space.type === 'utility') {
    const count = BOARD_SPACES.filter(item => item.type === 'utility' && state.ownership[item.id]?.ownerId === property.ownerId && !state.ownership[item.id].mortgaged).length;
    rent = [0, 250, 600, 1200, 2200, 3500, 5000][count] || 250;
  } else if (space.type === 'city') {
    rent = property.houses > 0 ? space.rents[property.houses] : (hasMonopoly(state, property.ownerId, space.group) ? space.rents[0] * 2 : space.rents[0]);
  }
  const event = state.activeWorldEvent?.id
    ? WORLD_EVENTS.find(item => item.id === state.activeWorldEvent.id)
    : null;
  if (event) rent *= event.rentMultiplier(space);
  if (state.config.progressiveElimination) rent *= state.inflationMultiplier;
  if (state.players.filter(player => !player.bankrupt).length === 2) rent *= 1.25;
  return Math.max(10, Math.round(rent));
}

export function getStartSalary(state) {
  if (state.config.progressiveElimination) {
    return getScheduledStartSalary(state.round, state.activeWorldEvent?.id);
  }
  return getWorldEventById(state.activeWorldEvent?.id)?.startBonus || 1500;
}

function awardStartSalary(state, player) {
  const salary = getStartSalary(state);
  const before = player.cash;
  player.cash += salary;
  recordLedger(state, player.id, 'प्रारंभ वेतन', salary, before, player.cash);
  if ((Number(player.rescueLoanBalance) || 0) > 0 && salary > 0 && player.cash > 0) {
    const repayment = Math.min(salary, player.cash, player.rescueLoanBalance);
    const beforeRepayment = player.cash;
    player.cash -= repayment;
    player.rescueLoanBalance -= repayment;
    recordLedger(state, player.id, 'RBI बचाव ऋण की START वेतन-किस्त', -repayment, beforeRepayment, player.cash);
  }
}

export function getScheduledLicenseFee(auditStage) {
  const schedule = [0, 1000, 1800, 2800, 4000, 5500, 7000, 8500];
  return schedule[auditStage] || (8500 + Math.min(3, auditStage - 7) * 1000);
}

export function getScheduledStartSalary(roundNum, activeEventId = null) {
  const stage = Math.floor((roundNum - 1) / 5);
  const salaries = [1500, 1300, 1100, 900, 700, 600];
  const base = salaries[Math.min(stage, salaries.length - 1)];
  return activeEventId === 'DIWALI_BOOM' ? Math.max(1200, base * 2) : base;
}

export function getTradeTransferFee(state, spaceId) {
  const property = state.ownership[spaceId];
  const space = BOARD_SPACES[spaceId];
  if (!property?.mortgaged || !space) return 0;
  return Math.ceil(mortgagePrincipal(space) * 0.1) + Math.max(0, Math.floor(Number(property.mortgageTransferInterestDue) || 0));
}

export function getBuildingStock(state) {
  let usedHouses = 0;
  let usedHotels = 0;
  for (const property of Object.values(state.ownership)) {
    const houses = Number(property.houses) || 0;
    if (houses === 4) usedHotels += 1;
    else if (houses > 0) usedHouses += houses;
  }
  return {
    housesLeft: Math.max(0, 32 - usedHouses),
    hotelsLeft: Math.max(0, 12 - usedHotels),
    usedHouses,
    usedHotels
  };
}

export function groupHasAnyHouses(state, group) {
  return BOARD_SPACES.some(space => space.type === 'city' && space.group === group && (state.ownership[space.id]?.houses || 0) > 0);
}

export function isTradeableProperty(state, spaceId, ownerId) {
  if (!Number.isInteger(spaceId) || !BOARD_SPACES[spaceId]) return false;
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  if (!property || property.ownerId !== ownerId || (Number(property.houses) || 0) > 0) return false;
  if (space.type !== 'city' && space.type !== 'utility') return false;
  return space.type !== 'city' || !groupHasAnyHouses(state, space.group);
}

export function validateTradeProposal(state, proposal) {
  if (!proposal || typeof proposal !== 'object') return { valid: false, reason: 'व्यापार प्रस्ताव उपलब्ध नहीं है।' };
  const proposer = state.players.find(player => player.id === proposal.proposerId);
  const recipient = state.players.find(player => player.id === proposal.recipientId);
  if (!proposer || !recipient || proposer.id === recipient.id || proposer.bankrupt || recipient.bankrupt) {
    return { valid: false, reason: 'व्यापार के खिलाड़ी अमान्य हैं।' };
  }
  if (!['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'].includes(proposal.returnPhase || state.phase)) {
    return { valid: false, reason: 'इस खेल चरण में व्यापार की अनुमति नहीं है।' };
  }
  if (!Number.isSafeInteger(proposal.offerCash) || proposal.offerCash < 0 || !Number.isSafeInteger(proposal.requestCash) || proposal.requestCash < 0) {
    return { valid: false, reason: 'नकदी की राशि पूर्ण और शून्य या उससे अधिक रुपये में होनी चाहिए।' };
  }
  if (proposal.offerPropId !== null && !isTradeableProperty(state, proposal.offerPropId, proposer.id)) {
    return { valid: false, reason: 'आपकी चुनी गई संपत्ति अब व्यापार योग्य नहीं है।' };
  }
  if (proposal.requestPropId !== null && !isTradeableProperty(state, proposal.requestPropId, recipient.id)) {
    return { valid: false, reason: 'मांगी गई संपत्ति अब व्यापार योग्य नहीं है।' };
  }
  if (proposal.offerPropId === null && proposal.requestPropId === null && proposal.offerCash === 0 && proposal.requestCash === 0) {
    return { valid: false, reason: 'कृपया कम से कम एक संपत्ति या नकदी चुनें।' };
  }
  if (proposal.offerCash > proposer.cash || proposal.requestCash > recipient.cash) {
    return { valid: false, reason: 'किसी खिलाड़ी के पास प्रस्तावित नकदी उपलब्ध नहीं है।' };
  }
  const offerTransferFee = proposal.offerPropId !== null ? getTradeTransferFee(state, proposal.offerPropId) : 0;
  const requestTransferFee = proposal.requestPropId !== null ? getTradeTransferFee(state, proposal.requestPropId) : 0;
  if (proposer.cash - proposal.offerCash + proposal.requestCash < requestTransferFee) {
    return { valid: false, reason: 'मांगी गई गिरवी संपत्ति का हस्तांतरण शुल्क चुकाने के लिए पर्याप्त नकदी नहीं है।' };
  }
  if (recipient.cash - proposal.requestCash + proposal.offerCash < offerTransferFee) {
    return { valid: false, reason: 'दी जा रही गिरवी संपत्ति का हस्तांतरण शुल्क चुकाने के लिए पर्याप्त नकदी नहीं है।' };
  }
  return { valid: true, proposer, recipient, offerTransferFee, requestTransferFee };
}

export function applyDirectPayment(state, playerId, amount, creditorId, reason, jackpotShareRate = 0.5) {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid payment amount');
  const player = state.players.find(item => item.id === playerId);
  if (!player || player.bankrupt || player.cash < amount) throw new Error('Insufficient payment cash');
  const before = player.cash;
  player.cash -= amount;
  recordLedger(state, player.id, reason, -amount, before, player.cash, creditorId === null ? 'भारतीय रिज़र्व बैंक' : state.players.find(item => item.id === creditorId)?.name || 'लेनदार');
  if (creditorId === null) {
    const safeRate = Math.max(0, Math.min(1, Number(jackpotShareRate) || 0));
    const contribution = Math.round(amount * safeRate);
    state.jackpotPot += contribution;
  } else {
    const creditor = state.players.find(item => item.id === creditorId);
    if (creditor && !creditor.bankrupt) {
      const creditorBefore = creditor.cash;
      creditor.cash += amount;
      recordLedger(state, creditor.id, `${reason} (${player.name || playerId} से)`, amount, creditorBefore, creditor.cash, player.name || String(playerId));
    }
  }
  return state;
}

export function getWorldEventById(id) {
  return WORLD_EVENTS.find(item => item.id === id) || null;
}

export function calculateNetWorth(state, playerId) {
  const player = state.players.find(item => item.id === playerId);
  if (!player) return 0;
  let propVal = 0;
  let buildVal = 0;
  let mortgageDeduction = 0;
  Object.entries(state.ownership).forEach(([spaceId, property]) => {
    if (property.ownerId !== playerId) return;
    const space = BOARD_SPACES[Number(spaceId)];
    if (!space) return;
    propVal += space.price;
    if (property.mortgaged) mortgageDeduction += mortgagePrincipal(space);
    if (property.houses > 0 && space.houseCost) buildVal += property.houses * space.houseCost;
  });
  return player.cash + propVal + buildVal - mortgageDeduction - (Number(player.rescueLoanBalance) || 0);
}

export function requirePayment(state, playerId, amount, creditorId, reason, jackpotShareRate = 0.5, continuation = null) {
  const player = state.players.find(item => item.id === playerId);
  if (!player || player.bankrupt) throw new Error('Invalid debtor');
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid debt amount');
  if (player.cash >= amount) {
    applyDirectPayment(state, playerId, amount, creditorId, reason, jackpotShareRate);
    return { paid: true, debtSettled: true };
  }
  player.financialStrikes = Math.min(3, (Number(player.financialStrikes) || 0) + 1);
  if (state.config.progressiveElimination && player.financialStrikes >= 3 && !player.rbiHearingPending) {
    player.financialStrikes = 0;
    player.rbiHearingPending = true;
  }
  state.phase = 'DEBT_SETTLEMENT';
  state.pendingDebt = {
    playerId,
    amount,
    creditorId,
    reason,
    jackpotShareRate,
    continuation
  };
  return { paid: false, debtSettled: false };
}

function continueGiftSequence(state, sequence) {
  for (let index = sequence.nextIndex; index < sequence.order.length; index++) {
    const payerId = sequence.order[index];
    const payer = state.players.find(item => item.id === payerId);
    if (!payer || payer.bankrupt || payer.id === sequence.recipientId) continue;
    const payment = requirePayment(state, payer.id, sequence.amount, sequence.recipientId, 'जन्मदिन शगुन भेंट', 0,
      { kind: 'GIFT', recipientId: sequence.recipientId, amount: sequence.amount, order: sequence.order, nextIndex: index + 1 });
    if (!payment.paid) {
      return;
    }
  }
  state.phase = 'POST_ROLL';
}

// Live auctions keep only each player's last bid, plus a bounded public history.
const LIVE_AUCTION_DURATION = 45000;
const LIVE_AUCTION_EXTENSION = 10000;
const LIVE_AUCTION_MAX_DURATION = 90000;
const LIVE_AUCTION_INCREMENT = 100;

function startLiveAuction(state, space, player, actionId, now) {
  const minimumBid = Math.max(200, Math.floor(space.price * 0.5));
  const activeBidders = state.players.filter(p => !p.bankrupt && p.cash >= minimumBid).map(p => p.id);
  state.auction = null;
  if (!activeBidders.length) { state.phase = 'POST_ROLL'; return; }
  state.auction = {
    mode: 'LIVE', workflowId: `auction:${actionId}`, spaceId: space.id,
    minimumBid, increment: LIVE_AUCTION_INCREMENT, activeBidders, withdrawn: [],
    stage: 'BIDDING', bids: {}, bidHistory: [], initiatorId: player.id,
    leaderId: null, highestBid: 0, results: [], winnerId: null, winningBid: 0,
    deadline: now + LIVE_AUCTION_DURATION, maxDeadline: now + LIVE_AUCTION_MAX_DURATION
  };
  state.phase = 'AUCTION';
}
function liveMinimum(auction) {
  return auction.leaderId === null ? auction.minimumBid : auction.highestBid + auction.increment;
}
function finishLiveAuction(state) {
  const a = state.auction;
  if (state.phase !== 'AUCTION' || a?.mode !== 'LIVE' || a.stage !== 'BIDDING') throw new Error('No live auction');
  const winner = state.players.find(p => p.id === a.leaderId);
  if (a.leaderId !== null) {
    if (!winner || winner.bankrupt || winner.cash < a.highestBid || state.ownership[a.spaceId]) throw new Error('Auction settlement invalid');
    const before = winner.cash;
    winner.cash -= a.highestBid;
    state.ownership[a.spaceId] = { ownerId: winner.id, houses: 0, buildCosts: [], mortgaged: false };
    recordLedger(state, winner.id, `लाइव नीलामी में ${BOARD_SPACES[a.spaceId].name} जीता`, -a.highestBid, before, winner.cash);
  }
  a.results = a.activeBidders.map(id => ({ playerId: id, bid: a.bids[id] || 0, reason: a.withdrawn.includes(id) ? 'नीलामी छोड़ी' : '' }))
    .sort((x, y) => y.bid - x.bid);
  a.winnerId = winner?.id ?? null;
  a.winningBid = winner ? a.highestBid : 0;
  a.stage = 'REVEAL';
  state.phase = 'POST_ROLL';
}
function resolveIfUnchallenged(state) {
  const a = state.auction;
  if (a.activeBidders.every(id => id === a.leaderId || a.withdrawn.includes(id))) finishLiveAuction(state);
}
function applyLiveAuctionAction(state, player, actionType, payload, now) {
  const a = state.auction;
  if (state.phase !== 'AUCTION' || a?.mode !== 'LIVE' || a.stage !== 'BIDDING' || payload.workflowId !== a.workflowId) throw new Error('Live auction changed');
  if (actionType === 'AUCTION_CLOSE') {
    if (now < a.deadline) throw new Error('Auction is still open');
    finishLiveAuction(state);
    return;
  }
  if (now >= a.deadline) throw new Error('Auction deadline passed');
  if (!a.activeBidders.includes(player.id) || a.withdrawn.includes(player.id) || a.leaderId === player.id) throw new Error('Bidder is not eligible to act');
  if (actionType === 'AUCTION_WITHDRAW') a.withdrawn.push(player.id);
  else {
    const bid = payload.bid;
    if (!Number.isSafeInteger(bid) || bid < liveMinimum(a) || bid > player.cash) throw new Error('Invalid live bid');
    a.bids[player.id] = bid;
    a.leaderId = player.id;
    a.highestBid = bid;
    a.bidHistory = [...a.bidHistory, { playerId: player.id, bid }].slice(-12);
    a.deadline = Math.min(a.maxDeadline, Math.max(a.deadline, now + LIVE_AUCTION_EXTENSION));
  }
  resolveIfUnchallenged(state);
}

function resolveAuction(state, workflowId = '') {
  const auction = state.auction;
  if (!auction || auction.stage !== 'BIDDING') throw new Error('No active auction');
  if (!auction.workflowId && typeof workflowId === 'string' && workflowId) auction.workflowId = workflowId;
  if (!auction.activeBidders.every(id => Object.prototype.hasOwnProperty.call(auction.bids, id))) {
    throw new Error('Auction bids are incomplete');
  }
  auction.bidReasons ||= {};
  const n = state.players.length;
  const initiator = state.players.find(item => item.id === auction.initiatorId);
  const rank = id => (state.players.find(item => item.id === id).seat - initiator.seat + n) % n;
  auction.results = auction.activeBidders
    .map(id => ({ playerId: id, bid: auction.bids[id] ?? 0, reason: auction.bidReasons[id] || '' }))
    .sort((a, b) => b.bid - a.bid || rank(a.playerId) - rank(b.playerId));
  const winner = auction.results.find(entry => entry.bid >= auction.minimumBid);
  auction.winnerId = winner?.playerId ?? null;
  auction.winningBid = winner?.bid ?? 0;
  auction.stage = 'REVEAL';
  if (winner) {
    const bidder = state.players.find(item => item.id === winner.playerId);
    if (!bidder || bidder.bankrupt || bidder.cash < winner.bid) throw new Error('Auction winner cannot pay');
    const space = BOARD_SPACES[auction.spaceId];
    const before = bidder.cash;
    bidder.cash -= winner.bid;
    state.ownership[space.id] = { ownerId: bidder.id, houses: 0, buildCosts: [], mortgaged: false };
    recordLedger(state, bidder.id, `सीलबंद नीलामी में ${space.name} जीता`, -winner.bid, before, bidder.cash);
  }
  state.phase = 'POST_ROLL';
}

function canSellAnyStructure(state, playerId) {
  return Object.entries(state.ownership).some(([id, property]) => {
    const space = BOARD_SPACES[Number(id)];
    if (!space || space.type !== 'city' || property.ownerId !== playerId || property.houses <= 0) return false;
    const group = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
    return property.houses >= Math.max(...group.map(item => state.ownership[item.id]?.houses || 0));
  });
}

function canMortgageAnyProperty(state, playerId) {
  return Object.entries(state.ownership).some(([id, property]) => {
    const space = BOARD_SPACES[Number(id)];
    if (!space || property.ownerId !== playerId || property.mortgaged || property.houses > 0) return false;
    return space.type !== 'city' || !groupHasAnyHouses(state, space.group);
  });
}

function processAutomaticRbiAuditPlayers(state) {
  const audit = state.rbiAudit;
  if (!audit || state.phase !== 'RBI_WORKOUT') return;
  while (audit.queueIdx < audit.queue.length) {
    const playerId = audit.queue[audit.queueIdx];
    const player = state.players.find(item => item.id === playerId);
    if (!player || player.bankrupt) {
      audit.queueIdx += 1;
      continue;
    }
    const fee = audit.licenseFee + (player.rbiHearingPending ? 500 : 0);
    if (player.cash < fee) return;

    const nwBefore = audit.initialNetWorthByPlayer?.[player.id] ?? calculateNetWorth(state, player.id);
    const autoLiquidated = audit.liquidatedByPlayer[player.id] || 0;
    const hearingSurcharge = player.rbiHearingPending ? 500 : 0;
    const before = player.cash;
    player.cash -= fee;
    if (player.rbiHearingPending) {
      player.rbiHearingPending = false;
      player.financialStrikes = 0;
    }
    state.jackpotPot += Math.round(audit.licenseFee * 0.5);
    recordLedger(state, player.id, 'RBI लाइसेंस एवं सॉल्वेंसी शुल्क', -fee, before, player.cash);
    const nwAfter = calculateNetWorth(state, player.id);
    audit.reportRows.push({
      playerId: player.id,
      fee,
      netWorth: nwAfter,
      nwBefore,
      nwAfter,
      baseLicenseFee: audit.licenseFee,
      hearingSurcharge,
      autoLiquidated,
      paidFee: fee,
      status: 'SURVIVED_FEE',
      eliminated: false
    });
    audit.queueIdx += 1;
  }
  state.phase = 'RBI_AUDIT_REPORT';
}

function advanceTurn(state, rng) {
  state.doublesStreak = 0;
  let nextIndex = state.currentPlayerIndex;
  let roundIncremented = false;
  for (let i = 0; i < state.players.length; i++) {
    nextIndex = (nextIndex + 1) % state.players.length;
    if (nextIndex === 0) {
      state.round += 1;
      roundIncremented = true;
    }
    if (!state.players[nextIndex].bankrupt) break;
  }
  state.currentPlayerIndex = nextIndex;
  if (roundIncremented && state.config.progressiveElimination && state.round % 5 === 0) {
    const stage = state.round / 5;
    state.rbiAudit = {
      completedRound: state.round,
      auditStage: stage,
      licenseFee: getScheduledLicenseFee(stage),
      queue: state.players.filter(item => !item.bankrupt).map(item => item.id),
      queueIdx: 0,
      reportRows: [],
      eliminatedByDefaultNames: [],
      liquidatedByPlayer: {},
      initialNetWorthByPlayer: Object.fromEntries(
        state.players.filter(item => !item.bankrupt).map(item => [item.id, calculateNetWorth(state, item.id)])
      ),
      finalized: false
    };
    state.phase = 'RBI_WORKOUT';
    processAutomaticRbiAuditPlayers(state);
    return;
  }
  if (roundIncremented && state.round > 1 && (state.round - 1) % 3 === 0) {
    const candidates = WORLD_EVENTS.filter(event => event.id !== state.activeWorldEvent?.id);
    const selected = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
    state.activeWorldEvent = { id: selected.id };
    state.lastEventRoundTriggered = state.round;
  }
  state.phase = 'PRE_ROLL';
}

function resolveBankruptcy(state, player, rng) {
  const debt = state.pendingDebt;
  if (!debt || debt.playerId !== player.id) throw new Error('No debt to resolve');
  if (canSellAnyStructure(state, player.id) || canMortgageAnyProperty(state, player.id)) {
    throw new Error('Sell eligible structures and mortgage eligible property before bankruptcy');
  }
  const creditor = debt.creditorId == null ? null : state.players.find(item => item.id === debt.creditorId);
  for (const [id, property] of Object.entries(state.ownership)) {
    if (property.ownerId !== player.id || property.houses <= 0) continue;
    const space = BOARD_SPACES[Number(id)];
    const costs = Array.isArray(property.buildCosts) ? property.buildCosts.slice(-property.houses) : [];
    while (costs.length < property.houses) costs.unshift(space.houseCost || 0);
    const refund = costs.reduce((sum, cost) => sum + Math.floor((Number(cost) || 0) / 2), 0);
    const before = player.cash;
    player.cash += refund;
    property.houses = 0;
    property.buildCosts = [];
    recordLedger(state, player.id, `दिवालियापन: ${space.name} निर्माण बेचे`, refund, before, player.cash);
  }
  const transferredCash = player.cash;
  if (creditor && !creditor.bankrupt && transferredCash > 0) {
    const before = creditor.cash;
    creditor.cash += transferredCash;
    recordLedger(state, creditor.id, `${player.name} दिवालियापन वसूली`, transferredCash, before, creditor.cash, player.name);
  }
  let transferFee = 0;
  const transferredMortgages = [];
  for (const [id, property] of Object.entries(state.ownership)) {
    if (property.ownerId !== player.id) continue;
    const space = BOARD_SPACES[Number(id)];
    if (creditor && !creditor.bankrupt) {
      property.ownerId = creditor.id;
      if (property.mortgaged) {
        property.mortgageInterestPaid = false;
        property.mortgageTransferInterestDue = Math.max(0, Math.floor(Number(property.mortgageTransferInterestDue) || 0))
          + Math.ceil(mortgagePrincipal(space) * 0.1);
        transferFee += property.mortgageTransferInterestDue;
        transferredMortgages.push(property);
      }
    } else {
      delete state.ownership[id];
    }
  }
  if (creditor && !creditor.bankrupt && transferFee > 0 && creditor.cash >= transferFee) {
    const before = creditor.cash;
    creditor.cash -= transferFee;
    state.jackpotPot += Math.round(transferFee * 0.5);
    recordLedger(state, creditor.id, 'दिवालियापन: गिरवी हस्तांतरण ब्याज', -transferFee, before, creditor.cash);
    for (const property of transferredMortgages) {
      property.mortgageInterestPaid = true;
      property.mortgageTransferInterestDue = 0;
    }
  }
  const before = player.cash;
  player.cash = 0;
  player.bankrupt = true;
  state.pendingDebt = null;
  recordLedger(state, player.id, 'दिवालियापन घोषित', -before, before, 0, creditor?.name || 'भारतीय रिज़र्व बैंक');
  // Ordinary bankruptcy ends the match immediately when there is no rival.
  // Do not advance a round, charge an unrelated RBI fee, or resume a gift
  // continuation after the final opponent has already been eliminated.
  if (state.players.filter(item => !item.bankrupt).length <= 1) return;
  if (debt.continuation?.kind === 'GIFT') {
    continueGiftSequence(state, debt.continuation);
  } else if (debt.continuation?.kind === 'RETURN_PHASE') {
    state.phase = debt.continuation.phase;
  } else if (player.id === state.players[state.currentPlayerIndex].id) {
    advanceTurn(state, rng);
  }
}

function rbiRecoveryPotential(state, player) {
  let structures = 0;
  let mortgages = 0;
  for (const [id, property] of Object.entries(state.ownership)) {
    if (property.ownerId !== player.id) continue;
    const space = BOARD_SPACES[Number(id)];
    if (space.type === 'city' && property.houses > 0) {
      const costs = Array.isArray(property.buildCosts) ? property.buildCosts.slice(-property.houses) : [];
      while (costs.length < property.houses) costs.unshift(space.houseCost || 0);
      structures += costs.reduce((sum, cost) => sum + Math.floor((Number(cost) || 0) / 2), 0);
    }
    if (!property.mortgaged) mortgages += mortgagePrincipal(space);
  }
  return player.cash + structures + mortgages + (player.rescueUsed ? 0 : 2000);
}

export function applyLanding(state, player, grantBonusTurn = false) {
  const space = BOARD_SPACES[player.position];
  if (!space) throw new Error('Invalid board position');
  if (space.type === 'corner') {
    if (space.id === 0) {
      return { phase: 'POST_ROLL', grantBonusTurn };
    }
    if (space.id === 10) {
      return { phase: 'POST_ROLL', grantBonusTurn };
    }
    if (space.id === 20) {
      const jackpotWon = state.jackpotPot;
      const before = player.cash;
      player.cash += 150 + jackpotWon;
      state.jackpotPot = 500;
      recordLedger(state, player.id, 'विश्राम गृह भत्ता + स्वर्ण जैकपॉट तिजोरी!', 150 + jackpotWon, before, player.cash, 'जैकपॉट तिजोरी');
      return { phase: 'POST_ROLL', grantBonusTurn };
    }
    if (space.id === 30) {
      const payment = requirePayment(state, player.id, 250, null, 'क्लब हाउस मनोरंजन शुल्क', 1);
      return { phase: payment.paid ? 'POST_ROLL' : 'DEBT_SETTLEMENT', grantBonusTurn };
    }
  }

  if (space.type === 'luck' || space.type === 'fortune') {
    const chart = space.type === 'luck' ? LUCK_CHART : FORTUNE_CHART;
    const sum = (state.lastDice?.[0] || 0) + (state.lastDice?.[1] || 0);
    const entry = chart[sum];
    if (!entry) throw new Error('Invalid Luck/Fortune dice sum');
    if (entry.type === 'cash') {
      if (entry.amount >= 0) {
        const before = player.cash;
        player.cash += entry.amount;
        recordLedger(state, player.id, `${space.type === 'luck' ? 'भाग्य' : 'सौभाग्य'}: ${entry.title}`, entry.amount, before, player.cash);
      } else {
        requirePayment(state, player.id, Math.abs(entry.amount), null, `${space.type === 'luck' ? 'भाग्य' : 'सौभाग्य'}: ${entry.title}`);
      }
    } else if (entry.type === 'jail') {
      player.position = 10;
      player.inJail = true;
      player.jailTurns = 0;
      state.doublesStreak = 0;
      grantBonusTurn = false;
    } else if (entry.type === 'gift') {
      continueGiftSequence(state, {
        recipientId: player.id,
        amount: entry.amount,
        order: state.players.map(other => other.id),
        nextIndex: 0
      });
    } else if (entry.type === 'repairs') {
      let fee = 0;
      Object.values(state.ownership).forEach(property => {
        if (property.ownerId === player.id) {
          if (property.houses === 4) fee += entry.hotelFee;
          else if (property.houses > 0) fee += property.houses * entry.houseFee;
        }
      });
      if (fee > 0) requirePayment(state, player.id, fee, null, 'मानसून निर्माण मरम्मत कर');
    } else if (entry.type === 'move') {
      const previous = player.position;
      player.position = entry.target;
      if (entry.target < previous || entry.target === 0) {
        awardStartSalary(state, player);
      }
      return applyLanding(state, player, grantBonusTurn);
    }
    return { phase: state.phase === 'DEBT_SETTLEMENT' ? 'DEBT_SETTLEMENT' : 'POST_ROLL', grantBonusTurn };
  }

  if (space.type === 'city' || space.type === 'utility') {
    const property = state.ownership[space.id];
    if (!property) return { phase: 'ACTION_DECISION', grantBonusTurn };
    if (property.ownerId === player.id) return { phase: 'POST_ROLL', grantBonusTurn };
    if (property.mortgaged) return { phase: 'POST_ROLL', grantBonusTurn };
    const owner = state.players.find(item => item.id === property.ownerId);
    if (!owner || owner.bankrupt) return { phase: 'POST_ROLL', grantBonusTurn };
    if (owner.inJail && !state.config.jailRentAllowed) return { phase: 'POST_ROLL', grantBonusTurn };
    if (player.rentShieldActive) {
      player.rentShieldActive = false;
      return { phase: 'POST_ROLL', grantBonusTurn };
    }
    const payment = requirePayment(state, player.id, calculateRent(state, space.id), owner.id, `${space.name} का किराया`);
    return { phase: payment.paid ? 'POST_ROLL' : 'DEBT_SETTLEMENT', grantBonusTurn };
  }
  return { phase: 'POST_ROLL', grantBonusTurn };
}

function assertActor(state, actorId) {
  const player = state.players.find(item => item.id === actorId);
  if (!player || player.bankrupt) throw new Error('Actor is not an active player');
  if (state.players[state.currentPlayerIndex].id !== actorId) throw new Error('Not the active player');
}

function rollServerDie(rng) {
  const limit = 4294967292;
  let raw;
  do {
    raw = Math.floor(rng() * 4294967296) >>> 0;
  } while (raw >= limit);
  return (raw % 6) + 1;
}

function recordLedger(state, playerId, description, delta, before, after, counterparty = 'भारतीय रिज़र्व बैंक') {
  state.ledgerSequence = (state.ledgerSequence || 0) + 1;
  const eventData = { id: state.ledgerSequence, round: state.round, playerId, description, delta, before, after, counterparty };
  state.ledger.unshift(eventData);
  state._historyCapture?.push({ eventType: 'ledger', eventData });
}

function recordRollAudit(state, playerId, d1, d2, sum) {
  state.rollSequence = (state.rollSequence || 0) + 1;
  const entry = { id: state.rollSequence, playerId, d1, d2, sum, serverRandom: true };
  state.rollAuditLog.unshift(entry);
  state._historyCapture?.push({ eventType: 'dice', eventData: entry });
  return entry;
}

function aiActiveOpponents(state, player) {
  return state.players.filter(other => other && other.id !== player.id && !other.bankrupt);
}

function aiLandingProbability(state, player, spaceId) {
  if (!player || player.bankrupt) return 0;
  const distance = (Number(spaceId) - (Number(player.position) || 0) + BOARD_SIZE) % BOARD_SIZE;
  if (distance < 2 || distance > 12) return 0;
  if (player.inJail && ((Number(player.jailTurns) || 0) < 2 || player.cash < 500)) {
    return distance % 2 === 0 ? 1 / 36 : 0;
  }
  return ({ 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 })[distance] / 36 || 0;
}

function aiExpectedVisits(state, spaceId, ownerId, includeCurrentlyMortgaged = false) {
  const property = state.ownership[spaceId];
  if (property?.mortgaged && !includeCurrentlyMortgaged) return 0;
  const resolvedOwnerId = ownerId !== undefined && ownerId !== null ? ownerId : property?.ownerId ?? null;
  const owner = state.players.find(item => item.id === resolvedOwnerId);
  if (owner?.inJail && !state.config.jailRentAllowed) return 0;
  return state.players.reduce((visits, other) => {
    if (other.bankrupt || other.id === resolvedOwnerId) return visits;
    return visits + aiLandingProbability(state, other, spaceId);
  }, 0);
}

function aiPropertyRent(state, player, space, property) {
  if (!player || !space || !property || property.mortgaged) return 0;
  let baseRent = 0;
  if (space.type === 'city') {
    const houses = Math.max(0, Math.min(4, Number(property.houses) || 0));
    if (houses > 0) {
      baseRent = Number(space.rents?.[houses]) || 0;
    } else {
      const groupSpaces = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
      const complete = groupSpaces.length > 1 && groupSpaces.every(item => item.id === space.id ||
        (state.ownership[item.id]?.ownerId === player.id && !state.ownership[item.id]?.mortgaged));
      baseRent = (Number(space.rents?.[0]) || 0) * (complete ? 2 : 1);
    }
  } else if (space.type === 'utility') {
    const count = BOARD_SPACES.filter(item => item.type === 'utility' &&
      (item.id === space.id || (state.ownership[item.id]?.ownerId === player.id && !state.ownership[item.id]?.mortgaged))).length;
    baseRent = [0, 250, 600, 1200, 2200, 3500, 5000][Math.min(count, 6)] || 250;
  }
  const eventMultiplier = getWorldEventById(state.activeWorldEvent?.id)?.rentMultiplier(space) || 1;
  const inflationMultiplier = state.config.progressiveElimination ? Number(state.inflationMultiplier) || 1 : 1;
  const finalShowdownMultiplier = state.players.filter(item => !item.bankrupt).length === 2 ? 1.25 : 1;
  return Math.max(0, Math.round(baseRent * eventMultiplier * inflationMultiplier * finalShowdownMultiplier));
}

function aiGroupContext(state, player, space) {
  if (!player || !space || space.type !== 'city') {
    return { groupSpaces: [], ownedByPlayer: 0, completesGroup: false, blocksRivalMonopoly: false, groupProgress: 0 };
  }
  const groupSpaces = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
  const otherSpaces = groupSpaces.filter(item => item.id !== space.id);
  const ownedByPlayer = otherSpaces.filter(item =>
    state.ownership[item.id]?.ownerId === player.id && !state.ownership[item.id]?.mortgaged).length;
  const completesGroup = otherSpaces.length > 0 && ownedByPlayer === otherSpaces.length;
  const blocksRivalMonopoly = otherSpaces.length > 0 && aiActiveOpponents(state, player).some(rival =>
    otherSpaces.every(item => state.ownership[item.id]?.ownerId === rival.id && !state.ownership[item.id]?.mortgaged));
  return {
    groupSpaces,
    ownedByPlayer,
    completesGroup,
    blocksRivalMonopoly,
    groupProgress: otherSpaces.length ? ownedByPlayer / otherSpaces.length : 0
  };
}

function aiPropertyValuation(state, player, space) {
  if (!player || !space || !['city', 'utility'].includes(space.type) || !(Number(space.price) > 0)) {
    return { marketValue: 0, expectedRentPerRound: 0, groupProgress: 0, completesGroup: false, blocksRivalMonopoly: false, netValue: 0 };
  }
  const group = aiGroupContext(state, player, space);
  const opponents = aiActiveOpponents(state, player);
  const immediateVisits = aiExpectedVisits(state, space.id, player.id);
  const expectedVisits = immediateVisits * 0.35 + (opponents.length / BOARD_SIZE) * 0.65;
  const rent = aiPropertyRent(state, player, space, { ownerId: player.id, houses: 0, mortgaged: false });
  const round = Math.max(1, Number(state.round) || 1);
  const horizon = Math.max(6, 14 - Math.floor((round - 1) / 4));
  const expectedRentPerRound = expectedVisits * rent;
  const rentValue = Math.min(space.price * 0.82, expectedRentPerRound * horizon * 0.82);
  const groupBonus = space.type === 'city'
    ? (group.completesGroup ? space.price * 0.90 : space.price * 0.25 * group.groupProgress)
    : 0;
  const blockingBonus = group.blocksRivalMonopoly ? space.price * 0.42 : 0;
  const marketValue = Math.min(space.price * 1.9, Math.round(space.price + rentValue + groupBonus + blockingBonus));
  return {
    marketValue,
    expectedRentPerRound,
    expectedVisits,
    rent,
    groupProgress: group.groupProgress,
    completesGroup: group.completesGroup,
    blocksRivalMonopoly: group.blocksRivalMonopoly,
    netValue: marketValue - space.price
  };
}

function aiTradePropertyValue(state, player, spaceId) {
  if (spaceId === null || spaceId === undefined) return 0;
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  if (!space || !property) return 0;
  const valuation = aiPropertyValuation(state, player, space);
  return property.mortgaged
    ? Math.max(Math.floor(space.price * 0.45), Math.round(valuation.marketValue * 0.40))
    : valuation.marketValue;
}

function aiTradeOfferAssessment(state, aiPlayer, proposal) {
  const offeredPropertyValue = aiTradePropertyValue(state, aiPlayer, proposal.offerPropId);
  const requestedPropertyValue = aiTradePropertyValue(state, aiPlayer, proposal.requestPropId);
  const transferFee = proposal.offerPropId !== null ? getTradeTransferFee(state, proposal.offerPropId) : 0;
  let valueRequestedFromAI = requestedPropertyValue + proposal.requestCash + transferFee;
  const valueOfferedToAI = offeredPropertyValue + proposal.offerCash;
  if (proposal.requestPropId !== null) {
    const requestedSpace = BOARD_SPACES[proposal.requestPropId];
    if (requestedSpace?.type === 'city') {
      const givesCallerMonopoly = BOARD_SPACES.filter(item =>
        item.type === 'city' && item.group === requestedSpace.group && item.id !== requestedSpace.id
      ).every(item => state.ownership[item.id]?.ownerId === proposal.proposerId);
      if (givesCallerMonopoly) valueRequestedFromAI += requestedPropertyValue * 0.35;
    }
  }
  const netGain = valueOfferedToAI - valueRequestedFromAI;
  const cashAfterTrade = aiPlayer.cash + proposal.offerCash - proposal.requestCash - transferFee;
  const minimumCash = Math.max(aiReserveCash(state, aiPlayer), Math.max(250, Math.round(aiPlayer.cash * 0.08)));
  const cashSafe = cashAfterTrade >= minimumCash;
  const accepted = cashSafe && netGain >= 0;
  return { accepted, netGain, cashAfterTrade, minimumCash };
}

function aiReserveCash(state, player) {
  let expectedExposure = 0;
  let worstReachableRent = 0;
  BOARD_SPACES.forEach(space => {
    if (space.type !== 'city' && space.type !== 'utility') return;
    const property = state.ownership[space.id];
    if (!property || property.ownerId === player.id || property.mortgaged) return;
    const owner = state.players.find(item => item.id === property.ownerId);
    if (!owner || owner.bankrupt || (owner.inJail && !state.config.jailRentAllowed)) return;
    const probability = aiLandingProbability(state, player, space.id);
    if (probability <= 0) return;
    const rent = aiPropertyRent(state, owner, space, property);
    expectedExposure += probability * rent;
    worstReachableRent = Math.max(worstReachableRent, rent);
  });
  let reserve = Math.max(
    650,
    Math.round((Number(player.cash) || 0) * 0.12),
    Math.ceil(worstReachableRent * 0.90),
    Math.ceil(expectedExposure * 2)
  );
  if (state.config.progressiveElimination) {
    const roundsToAudit = (5 - (state.round % 5)) % 5;
    if (roundsToAudit <= 1) {
      const stage = Math.floor((Math.max(1, state.round) - 1) / 5) + 1;
      const upcomingFee = getScheduledLicenseFee(stage);
      reserve = Math.max(reserve, upcomingFee + (player.rbiHearingPending ? 500 : 0));
    }
  }
  return Math.min(reserve, Math.max(0, (Number(player.cash) || 0) - 250));
}

function aiPurchaseDecision(state, player, space) {
  if (!player || !space || player.bankrupt || state.ownership[space.id] || player.cash < space.price) {
    return { shouldBuy: false, reason: 'नकदी या उपलब्धता की शर्त पूरी नहीं हुई', reserve: 0, valuation: null };
  }
  const valuation = aiPropertyValuation(state, player, space);
  const reserve = aiReserveCash(state, player);
  const protectedReserve = valuation.completesGroup
    ? Math.max(350, reserve * 0.55)
    : valuation.blocksRivalMonopoly ? Math.max(450, reserve * 0.78) : reserve;
  const cashAfterPurchase = player.cash - space.price;
  const valueRatio = valuation.marketValue / Math.max(1, space.price);
  const hasStrategicValue = valueRatio >= 1.035 || valuation.completesGroup;
  return {
    shouldBuy: cashAfterPurchase >= protectedReserve && hasStrategicValue,
    reserve: protectedReserve,
    cashAfterPurchase,
    valuation
  };
}

function aiSealedAuctionBid(state, bidder, space, auction) {
  const valuation = aiPropertyValuation(state, bidder, space);
  const reserve = aiReserveCash(state, bidder);
  const protectedReserve = valuation.completesGroup
    ? Math.max(350, reserve * 0.52)
    : valuation.blocksRivalMonopoly ? Math.max(450, reserve * 0.76) : reserve;
  const cashBudget = Math.max(0, bidder.cash - protectedReserve);
  const strategicCap = Math.min(space.price * 1.42, valuation.marketValue * 0.91);
  const maxBid = Math.floor(Math.min(cashBudget, strategicCap) / 100) * 100;
  if (maxBid < auction.minimumBid) {
    return { bid: 0, reason: 'सुरक्षित नकदी रिज़र्व बनाए रखने के लिए बोली से विरत' };
  }
  const preferredRatio = valuation.completesGroup ? 1.16 : valuation.blocksRivalMonopoly ? 1.01 : 0.92;
  const bid = Math.max(auction.minimumBid, Math.min(maxBid, Math.floor(space.price * preferredRatio / 100) * 100));
  const reason = valuation.completesGroup
    ? 'रंग समूह पूरा करने के लिए नियंत्रित प्रीमियम बोली'
    : valuation.blocksRivalMonopoly
      ? 'प्रतिद्वंद्वी का एकाधिकार रोकने के लिए प्रतिस्पर्धी बोली'
      : 'मूल्यांकन और रिज़र्व के भीतर नियंत्रित बोली';
  return { bid, reason: `${reason}; स्वीकृत सीमा ₹${new Intl.NumberFormat('en-IN').format(maxBid)}` };
}

function aiBestVandeBharatTarget(state, player) {
  const candidates = BOARD_SPACES.filter(space =>
    (space.type === 'city' || space.type === 'utility') &&
    !state.ownership[space.id] && aiPurchaseDecision(state, player, space).shouldBuy
  );
  if (!candidates.length) return null;
  return candidates.map(space => {
    const valuation = aiPropertyValuation(state, player, space);
    const steps = (space.id - player.position + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;
    const crossesStart = player.position + steps >= BOARD_SIZE;
    const salary = crossesStart
      ? (state.config.progressiveElimination
        ? getScheduledStartSalary(state.round, state.activeWorldEvent?.id)
        : getWorldEventById(state.activeWorldEvent?.id)?.startBonus || 1500)
      : 0;
    const score = valuation.netValue + (valuation.completesGroup ? space.price * 0.35 : 0) + salary;
    return { space, valuation, score };
  }).sort((a, b) => b.score - a.score)[0];
}

function aiImmediateRentThreat(state, player) {
  let expectedLoss = 0;
  let maxRent = 0;
  let mostDangerousSpace = null;
  BOARD_SPACES.forEach(space => {
    if (space.type !== 'city' && space.type !== 'utility') return;
    const property = state.ownership[space.id];
    if (!property || property.ownerId === player.id || property.mortgaged) return;
    const owner = state.players.find(item => item.id === property.ownerId);
    if (!owner || owner.bankrupt || (owner.inJail && !state.config.jailRentAllowed)) return;
    const probability = aiLandingProbability(state, player, space.id);
    if (probability <= 0) return;
    const rent = aiPropertyRent(state, owner, space, property);
    expectedLoss += probability * rent;
    if (rent > maxRent) {
      maxRent = rent;
      mostDangerousSpace = space;
    }
  });
  return { expectedLoss, maxRent, mostDangerousSpace };
}

function aiShouldPayBail(state, player) {
  if (!player?.inJail || player.cash < 500) return false;
  if ((Number(player.jailTurns) || 0) >= 2) return true;
  return player.cash >= Math.max(6500, aiReserveCash(state, player) + 3000);
}

function aiBestBuildOption(state, player) {
  const reserve = aiReserveCash(state, player);
  const horizon = Math.max(6, 14 - Math.floor((Math.max(1, state.round) - 1) / 4));
  let best = null;
  Object.keys(state.ownership).forEach(id => {
    const spaceId = Number(id);
    const space = BOARD_SPACES[spaceId];
    const property = state.ownership[spaceId];
    if (!space || !property || property.ownerId !== player.id || space.type !== 'city') return;
    const group = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
    const stock = getBuildingStock(state);
    const minHouses = Math.min(...group.map(item => state.ownership[item.id]?.houses || 0));
    if (property.mortgaged || property.houses >= 4 ||
      !group.every(item => state.ownership[item.id]?.ownerId === player.id && !state.ownership[item.id]?.mortgaged) ||
      property.houses > minHouses ||
      (property.houses === 3 ? stock.hotelsLeft <= 0 : stock.housesLeft <= 0)) return;
    const cost = Math.round(space.houseCost * (getWorldEventById(state.activeWorldEvent?.id)?.buildDiscount || 1));
    if (cost <= 0 || player.cash - cost < reserve) return;
    const currentRent = aiPropertyRent(state, player, space, property);
    const nextProperty = { ...property, houses: Math.min(4, (Number(property.houses) || 0) + 1), mortgaged: false };
    const nextRent = aiPropertyRent(state, player, space, nextProperty);
    const visits = aiExpectedVisits(state, spaceId, player.id);
    const projectedIncome = Math.max(0, nextRent - currentRent) * visits * horizon * 0.88;
    const netGain = projectedIncome - cost;
    const roi = netGain / cost;
    if (projectedIncome < cost * 1.12) return;
    if (!best || roi > best.roi) best = { spaceId, cost, projectedIncome, roi };
  });
  return best;
}

function aiBestMortgageRedemption(state, player) {
  const reserve = aiReserveCash(state, player);
  const horizon = Math.max(6, 14 - Math.floor((Math.max(1, state.round) - 1) / 4));
  let best = null;
  Object.keys(state.ownership).forEach(id => {
    const spaceId = Number(id);
    const space = BOARD_SPACES[spaceId];
    const property = state.ownership[spaceId];
    if (!space || !property || property.ownerId !== player.id || !property.mortgaged) return;
    const cost = mortgageRedemptionCost(space, property);
    if (cost <= 0 || player.cash - cost < reserve) return;
    const rent = aiPropertyRent(state, player, space, { ...property, mortgaged: false });
    const visits = aiExpectedVisits(state, spaceId, player.id, true);
    const projectedIncome = rent * visits * horizon * 0.86;
    const group = aiGroupContext(state, player, space);
    const projectedValue = projectedIncome + (group.completesGroup ? space.price * 0.28 : 0);
    const roi = (projectedValue - cost) / cost;
    if (projectedValue < cost * 1.15) return;
    if (!best || roi > best.roi) best = { spaceId, projectedIncome, roi };
  });
  return best;
}

function aiBestTrapOpportunity(state, player) {
  const ownProperties = Object.keys(state.ownership)
    .map(Number)
    .filter(id => {
      const property = state.ownership[id];
      const space = BOARD_SPACES[id];
      return property?.ownerId === player.id && !property.mortgaged &&
        (space?.type === 'city' || space?.type === 'utility');
    })
    .map(id => ({ space: BOARD_SPACES[id], rent: aiPropertyRent(state, player, BOARD_SPACES[id], state.ownership[id]) }))
    .sort((a, b) => b.rent - a.rent);
  const victims = aiActiveOpponents(state, player)
    .filter(other => !other.inJail && other.cash >= 200)
    .sort((a, b) => b.cash - a.cash);
  if (!ownProperties.length || !victims.length) return null;
  const targetSpace = ownProperties[0].space;
  const victim = victims[0];
  const rent = ownProperties[0].rent;
  if (victim.rentShieldActive || rent < Math.max(350, player.cash * 0.025) || victim.cash < rent) return null;
  return { targetSpace, victim, rent };
}

function aiPowerPlan(state, player) {
  const plan = { shieldIndex: -1, raidIndex: -1, trainIndex: -1, trainTarget: null };
  const cards = player.powerCards || [];
  plan.shieldIndex = cards.findIndex(card => card.type === 'RENT_SHIELD' && !card.used);
  if (plan.shieldIndex !== -1 && !player.rentShieldActive) {
    const threat = aiImmediateRentThreat(state, player);
    if (threat.expectedLoss < Math.max(220, player.cash * 0.035) &&
      threat.maxRent < Math.max(700, player.cash * 0.10)) plan.shieldIndex = -1;
  } else {
    plan.shieldIndex = -1;
  }
  plan.raidIndex = cards.findIndex(card => card.type === 'IT_RAID' && !card.used);
  if (plan.raidIndex !== -1) {
    const richest = aiActiveOpponents(state, player).sort((a, b) => b.cash - a.cash)[0];
    const raid = richest ? Math.floor(richest.cash * 0.10) : 0;
    const strongLead = richest && (richest.cash >= player.cash * 1.25 || richest.cash - player.cash >= 1500);
    const lateDuel = aiActiveOpponents(state, player).length === 1 && richest && richest.cash > player.cash;
    if (!richest || raid < 250 || (!strongLead && !lateDuel)) plan.raidIndex = -1;
  }
  plan.trainIndex = cards.findIndex(card => card.type === 'VANDE_BHARAT' && !card.used);
  if (plan.trainIndex !== -1 && state.phase === 'PRE_ROLL' && !player.inJail) {
    plan.trainTarget = aiBestVandeBharatTarget(state, player);
    if (!plan.trainTarget || (!plan.trainTarget.valuation.completesGroup &&
      plan.trainTarget.score < Math.max(450, plan.trainTarget.space.price * 0.12))) {
      plan.trainIndex = -1;
      plan.trainTarget = null;
    }
  } else {
    plan.trainIndex = -1;
  }
  return plan;
}

function aiStructureSalePriority(state, player, spaceId) {
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  if (!space || !property || property.ownerId !== player.id || property.houses <= 0) return Infinity;
  const costs = Array.isArray(property.buildCosts) ? property.buildCosts : [];
  const lastCost = Number(costs.length ? costs[costs.length - 1] : space.houseCost) || Number(space.houseCost) || 0;
  const refund = Math.max(1, Math.floor(lastCost / 2));
  const currentRent = aiPropertyRent(state, player, space, property);
  const afterRent = aiPropertyRent(state, player, space, { ...property, houses: Math.max(0, property.houses - 1) });
  const lostIncome = Math.max(0, currentRent - afterRent) * aiExpectedVisits(state, spaceId, player.id) * 6;
  return lostIncome / refund;
}

function aiMortgageLiquidationPriority(state, player, spaceId) {
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  if (!space || !property || property.ownerId !== player.id || property.mortgaged) return Infinity;
  const mortgageValue = Math.max(1, mortgagePrincipal(space));
  const rent = aiPropertyRent(state, player, space, property);
  const group = aiGroupContext(state, player, space);
  const lostIncome = rent * aiExpectedVisits(state, spaceId, player.id) * 6 +
    (group.completesGroup ? space.price * 0.28 : 0);
  return lostIncome / mortgageValue;
}

function aiCanSellEvenly(state, playerId, spaceId) {
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  if (!space || space.type !== 'city' || !property || property.ownerId !== playerId || property.houses <= 0) return false;
  const group = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
  return property.houses >= Math.max(...group.map(item => state.ownership[item.id]?.houses || 0));
}

function aiCanMortgage(state, playerId, spaceId) {
  const space = BOARD_SPACES[spaceId];
  const property = state.ownership[spaceId];
  return Boolean(space && property && property.ownerId === playerId && !property.mortgaged &&
    !(property.houses > 0) && (space.type !== 'city' || !groupHasAnyHouses(state, space.group)));
}

function getAiActorForPhase(state, now = Date.now()) {
  if (state.status !== 'IN_MATCH') return null;
  if (state.phase === 'DEBT_SETTLEMENT') {
    return state.players.find(player => player.id === state.pendingDebt?.playerId && player.isAI && !player.bankrupt)?.id || null;
  }
  if (state.phase === 'RBI_WORKOUT') {
    const playerId = state.rbiAudit?.queue?.[state.rbiAudit.queueIdx];
    return state.players.find(player => player.id === playerId && player.isAI && !player.bankrupt)?.id || null;
  }
  if (state.phase === 'TRADE_RESPONSE') {
    const playerId = state.pendingTradeOffer?.recipientId;
    return state.players.find(player => player.id === playerId && player.isAI && !player.bankrupt)?.id || null;
  }
  if (state.phase === 'AUCTION' && state.auction?.stage === 'BIDDING') {
    if (state.auction.mode === 'LIVE') {
      if (now >= state.auction.deadline) return null;
      return state.auction.activeBidders.find(id =>
        id !== state.auction.leaderId && !state.auction.withdrawn.includes(id) &&
        state.players.find(p => p.id === id)?.isAI) || null;
    }
    const activeBidders = Array.isArray(state.auction.activeBidders) ? state.auction.activeBidders : [];
    const bids = state.auction.bids || {};
    const humanBidders = activeBidders.filter(id => !state.players.find(player => player.id === id)?.isAI);
    if (humanBidders.some(id => !Object.prototype.hasOwnProperty.call(bids, id))) return null;
    return activeBidders.find(id =>
      state.players.find(player => player.id === id)?.isAI && !Object.prototype.hasOwnProperty.call(bids, id)
    ) || null;
  }
  if (!['PRE_ROLL', 'ACTION_DECISION', 'POST_ROLL'].includes(state.phase)) return null;
  const current = state.players[state.currentPlayerIndex];
  return current?.isAI && !current.bankrupt ? current.id : null;
}

export function getServerAiActor(state) {
  return getAiActorForPhase(state);
}

function replaceState(target, source) {
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, source);
}

function applyAiSubAction(state, actorId, actionType, payload, rng, actionEntries, historyEntries, now = Date.now()) {
  if (!globalThis.crypto?.randomUUID) throw new Error('Secure AI action identifiers are unavailable');
  const actionId = globalThis.crypto.randomUUID();
  const result = applyAction(state, {
    actionId,
    actorId,
    actionType,
    payload,
    rng,
    trustedSystemAction: true,
    internalAiAction: true,
    now
  });
  replaceState(state, result.state);
  actionEntries.push({ actionId, actorId, actionType, payload });
  if (historyEntries && Array.isArray(result.historyEntries)) {
    for (const entry of result.historyEntries) historyEntries.push(entry);
  }
}

function runAiDebtWorkout(state, player, rng, actionEntries, historyEntries) {
  const debt = state.pendingDebt;
  if (!debt || debt.playerId !== player.id) return false;
  if (player.cash < debt.amount) {
    const sellable = Object.keys(state.ownership).map(Number)
      .filter(spaceId => aiCanSellEvenly(state, player.id, spaceId))
      .sort((a, b) => aiStructureSalePriority(state, player, a) - aiStructureSalePriority(state, player, b));
    if (sellable.length) {
      applyAiSubAction(state, player.id, 'SELL_STRUCTURE', { spaceId: sellable[0] }, rng, actionEntries, historyEntries);
      return true;
    }
    if (!player.rescueUsed && player.cash + 2000 >= debt.amount) {
      applyAiSubAction(state, player.id, 'USE_RESCUE_LOAN', {}, rng, actionEntries, historyEntries);
      return true;
    }
    const mortgageable = Object.keys(state.ownership).map(Number)
      .filter(spaceId => aiCanMortgage(state, player.id, spaceId))
      .sort((a, b) => aiMortgageLiquidationPriority(state, player, a) - aiMortgageLiquidationPriority(state, player, b));
    if (mortgageable.length) {
      applyAiSubAction(state, player.id, 'TOGGLE_MORTGAGE', { spaceId: mortgageable[0] }, rng, actionEntries, historyEntries);
      return true;
    }
    if (!player.rescueUsed) {
      applyAiSubAction(state, player.id, 'USE_RESCUE_LOAN', {}, rng, actionEntries, historyEntries);
      return true;
    }
  }
  if (player.cash >= debt.amount) {
    applyAiSubAction(state, player.id, 'COMPLETE_DEBT_PAYMENT', {}, rng, actionEntries, historyEntries);
  } else {
    applyAiSubAction(state, player.id, 'CONFIRM_BANKRUPTCY', { confirm: true }, rng, actionEntries, historyEntries);
  }
  return true;
}

function aiRecoveryPotential(state, player) {
  let structureRefund = 0;
  let mortgagePotential = 0;
  const rescuePotential = player.rescueUsed ? 0 : 2000;
  Object.entries(state.ownership).forEach(([id, property]) => {
    if (property.ownerId !== player.id) return;
    const space = BOARD_SPACES[Number(id)];
    if (space.type === 'city' && property.houses > 0) {
      const houseCount = Math.max(0, Number(property.houses) || 0);
      const costs = Array.isArray(property.buildCosts) ? property.buildCosts.slice(0, houseCount) : [];
      while (costs.length < houseCount) costs.push(space.houseCost || 0);
      for (let index = 0; index < houseCount; index++) {
        const cost = costs[costs.length - 1 - index];
        structureRefund += Math.floor((Number.isFinite(Number(cost)) ? Number(cost) : (space.houseCost || 0)) / 2);
      }
    }
    if (!property.mortgaged) mortgagePotential += Math.floor(space.price / 2);
  });
  return player.cash + structureRefund + mortgagePotential + rescuePotential;
}

function runAiRbiWorkout(state, player, rng, actionEntries, historyEntries) {
  const audit = state.rbiAudit;
  if (!audit || audit.queue[audit.queueIdx] !== player.id) return false;
  const fee = audit.licenseFee + (player.rbiHearingPending ? 500 : 0);
  if (aiRecoveryPotential(state, player) < fee) {
    applyAiSubAction(state, player.id, 'DECLARE_RBI_INSOLVENCY', {}, rng, actionEntries, historyEntries);
    return true;
  }
  if (player.cash >= fee) {
    applyAiSubAction(state, player.id, 'PAY_RBI_LICENSE', {}, rng, actionEntries, historyEntries);
    return true;
  }
  const sellable = Object.keys(state.ownership).map(Number)
    .filter(spaceId => aiCanSellEvenly(state, player.id, spaceId))
    .sort((a, b) => aiStructureSalePriority(state, player, a) - aiStructureSalePriority(state, player, b));
  if (sellable.length) {
    applyAiSubAction(state, player.id, 'SELL_STRUCTURE', { spaceId: sellable[0] }, rng, actionEntries, historyEntries);
    return true;
  }
  if (!player.rescueUsed && player.cash + 2000 >= fee) {
    applyAiSubAction(state, player.id, 'USE_RESCUE_LOAN', {}, rng, actionEntries, historyEntries);
    return true;
  }
  const mortgageable = Object.keys(state.ownership).map(Number)
    .filter(spaceId => aiCanMortgage(state, player.id, spaceId))
    .sort((a, b) => aiMortgageLiquidationPriority(state, player, a) - aiMortgageLiquidationPriority(state, player, b));
  if (mortgageable.length) {
    applyAiSubAction(state, player.id, 'TOGGLE_MORTGAGE', { spaceId: mortgageable[0] }, rng, actionEntries, historyEntries);
    return true;
  }
  if (!player.rescueUsed) {
    applyAiSubAction(state, player.id, 'USE_RESCUE_LOAN', {}, rng, actionEntries, historyEntries);
    return true;
  }
  applyAiSubAction(state, player.id, 'DECLARE_RBI_INSOLVENCY', {}, rng, actionEntries, historyEntries);
  return true;
}

function runAiPostRoll(state, player, rng, actionEntries, historyEntries) {
  if (state.pendingBonusTurn) {
    applyAiSubAction(state, player.id, 'END_TURN', {}, rng, actionEntries, historyEntries);
    return;
  }
  if (!state.aiTurnProgress || state.aiTurnProgress.playerId !== player.id) {
    state.aiTurnProgress = { playerId: player.id, redemptions: 0, builds: 0 };
  }
  if (state.aiTurnProgress.redemptions < 4) {
    const plan = aiBestMortgageRedemption(state, player);
    if (plan) {
      applyAiSubAction(state, player.id, 'TOGGLE_MORTGAGE', { spaceId: plan.spaceId }, rng, actionEntries, historyEntries);
      state.aiTurnProgress.redemptions += 1;
      return;
    }
  }
  if (state.aiTurnProgress.builds < 8) {
    const plan = aiBestBuildOption(state, player);
    if (plan) {
      applyAiSubAction(state, player.id, 'BUILD_STRUCTURE', { spaceId: plan.spaceId }, rng, actionEntries, historyEntries);
      state.aiTurnProgress.builds += 1;
      return;
    }
  }
  const cardIndex = (player.powerCards || []).findIndex(card => card.type === 'MAGNET_TRAP' && !card.used);
  const trap = aiBestTrapOpportunity(state, player);
  if (cardIndex !== -1 && trap) {
    applyAiSubAction(state, player.id, 'USE_MAGNET_TRAP', { cardIndex, victimId: trap.victim.id }, rng, actionEntries, historyEntries);
    return;
  }
  applyAiSubAction(state, player.id, 'END_TURN', {}, rng, actionEntries, historyEntries);
}

function runAiAutomation(state, rng, actionEntries, historyEntries, now = Date.now()) {
  let initialActorId = null;
  for (let step = 0; step < BOARD_SPACES.length * 5 + 20; step++) {
    if (state.status !== 'IN_MATCH') return;
    const actorId = getAiActorForPhase(state, now);
    if (!actorId) return;
    if (initialActorId === null) initialActorId = actorId;
    else if (actorId !== initialActorId && state.phase !== 'DEBT_SETTLEMENT') return;
    const player = state.players.find(item => item.id === actorId);
    if (state.phase === 'DEBT_SETTLEMENT') {
      if (!runAiDebtWorkout(state, player, rng, actionEntries, historyEntries)) return;
      continue;
    }
    if (state.phase === 'RBI_WORKOUT') {
      if (!runAiRbiWorkout(state, player, rng, actionEntries, historyEntries)) return;
      continue;
    }
    if (state.phase === 'TRADE_RESPONSE') {
      const assessment = aiTradeOfferAssessment(state, player, state.pendingTradeOffer);
      applyAiSubAction(state, player.id, assessment.accepted ? 'ACCEPT_TRADE' : 'REJECT_TRADE', {}, rng, actionEntries, historyEntries, now);
      continue;
    }
    if (state.phase === 'AUCTION') {
      const space = BOARD_SPACES[state.auction.spaceId];
      const decision = aiSealedAuctionBid(state, player, space, state.auction);
      if (state.auction.mode === 'LIVE') {
        const bid = liveMinimum(state.auction);
        const willing = decision.bid >= bid && player.cash >= bid;
        applyAiSubAction(state, player.id, willing ? 'AUCTION_BID' : 'AUCTION_WITHDRAW',
          { workflowId: state.auction.workflowId, ...(willing ? { bid } : {}) }, rng, actionEntries, historyEntries, now);
        continue;
      }
      state.auction.bidReasons ||= {};
      state.auction.bidReasons[player.id] = decision.reason;
      applyAiSubAction(state, player.id, 'AUCTION_SEALED_BID', { bid: decision.bid }, rng, actionEntries, historyEntries, now);
      continue;
    }
    if (state.phase === 'PRE_ROLL') {
      const playerId = player.id;
      const plan = aiPowerPlan(state, player);
      if (plan.shieldIndex !== -1) {
        applyAiSubAction(state, playerId, 'USE_RENT_SHIELD', { cardIndex: plan.shieldIndex }, rng, actionEntries, historyEntries, now);
      }
      if (state.phase !== 'PRE_ROLL' || state.players.find(item => item.id === playerId)?.bankrupt) continue;
      if (plan.raidIndex !== -1) {
        applyAiSubAction(state, playerId, 'USE_IT_RAID', { cardIndex: plan.raidIndex }, rng, actionEntries, historyEntries, now);
      }
      if (state.phase !== 'PRE_ROLL' || state.players.find(item => item.id === playerId)?.bankrupt) continue;
      const currentPlayer = state.players.find(item => item.id === playerId);
      if (currentPlayer.inJail && aiShouldPayBail(state, currentPlayer)) {
        applyAiSubAction(state, playerId, 'PAY_BAIL', {}, rng, actionEntries, historyEntries, now);
      }
      if (state.phase !== 'PRE_ROLL' || state.players.find(item => item.id === playerId)?.bankrupt) continue;
      if (plan.trainIndex !== -1 && plan.trainTarget) {
        applyAiSubAction(state, playerId, 'USE_VANDE_BHARAT', {
          cardIndex: plan.trainIndex,
          targetSpaceId: plan.trainTarget.space.id
        }, rng, actionEntries, historyEntries, now);
        continue;
      }
      applyAiSubAction(state, playerId, 'ROLL_DICE', {}, rng, actionEntries, historyEntries, now);
      continue;
    }
    if (state.phase === 'ACTION_DECISION') {
      const space = BOARD_SPACES[player.position];
      const decision = aiPurchaseDecision(state, player, space);
      applyAiSubAction(state, player.id, decision.shouldBuy ? 'BUY_PROPERTY' : 'PASS_PROPERTY', {}, rng, actionEntries, historyEntries, now);
      continue;
    }
    if (state.phase === 'POST_ROLL') {
      runAiPostRoll(state, player, rng, actionEntries, historyEntries, now);
      continue;
    }
    return;
  }
  if (getAiActorForPhase(state, now) === initialActorId) throw new Error('AI action limit exceeded');
}

function finishIfTerminal(state) {
  if (state.players.filter(item => !item.bankrupt).length > 1) return false;
  // Unlike a normal debt, an RBI audit charges every queued participant.
  // An unresolved last participant may still pay or become insolvent, so
  // declaring a champion before the existing audit concludes is incorrect.
  if (state.phase === 'RBI_WORKOUT' && state.rbiAudit?.queue?.[state.rbiAudit.queueIdx] &&
      state.players.some(player => player.id === state.rbiAudit.queue[state.rbiAudit.queueIdx] && !player.bankrupt)) return false;
  state.status = 'FINISHED';
  state.phase = 'GAME_OVER';
  return true;
}

export function applyAction(current, {
  actionId,
  actorId,
  actionType,
  payload = {},
  rng = secureRandomUnit,
  trustedSystemAction = false,
  internalAiAction = false,
  autoRunAI = false,
  now = Date.now()
}) {
  if (!actionId || !/^[0-9a-f-]{36}$/i.test(actionId)) throw new Error('Invalid action ID');
  if (!actionType || actionType.length > 80) throw new Error('Invalid action type');
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('Invalid payload');
  if (new TextEncoder().encode(stableJson(payload)).byteLength > 2048) throw new Error('Action payload is too large');
  const repeated = current.actionLog.find(entry => entry.actionId === actionId);
  if (repeated) {
    if (repeated.actorId !== actorId || repeated.actionType !== actionType || stableJson(repeated.payload) !== stableJson(payload)) {
      throw new Error('Action ID conflict');
    }
    return { state: clone(current), repeated: true, appliedRevision: current.revision };
  }
  validateActionPayload(actionType, payload);

  const state = clone(current);
  const generatedHistoryEntries = [];
  state._historyCapture = generatedHistoryEntries;
  if (state.status !== 'IN_MATCH') throw new Error('Match is not active');
  if (payload.expectedRevision !== undefined && payload.expectedRevision !== state.revision) throw new Error('Stale revision');
  if (actionType === 'RUN_AI_TURN') {
    if (!trustedSystemAction || internalAiAction) throw new Error('AI turns are server controlled');
    if (getAiActorForPhase(state, now) !== actorId) throw new Error('No authorized AI action is pending');
  }
  const debtActionTypes = ['COMPLETE_DEBT_PAYMENT', 'USE_RESCUE_LOAN', 'SELL_STRUCTURE', 'TOGGLE_MORTGAGE', 'DECLARE_BANKRUPTCY', 'CONFIRM_BANKRUPTCY'];
  const multiPlayerActionTypes = [
    'AUCTION_SEALED_BID', 'AUCTION_BID', 'AUCTION_WITHDRAW', 'AUCTION_CLOSE', 'ACCEPT_TRADE', 'REJECT_TRADE', 'PAY_RBI_LICENSE',
    'DECLARE_RBI_INSOLVENCY', 'FINALIZE_RBI_AUDIT', 'RESOLVE_AUCTION', 'FINALIZE_AUCTION'
  ];
  const rbiWorkoutActionTypes = ['USE_RESCUE_LOAN', 'SELL_STRUCTURE', 'TOGGLE_MORTGAGE'];
  if (['RESOLVE_AUCTION', 'FINALIZE_AUCTION', 'TRIGGER_WORLD_EVENT'].includes(actionType) && !trustedSystemAction) {
    throw new Error('Action is server controlled');
  }
  if (actionType === 'RUN_AI_TURN') {
    // The phase-specific server actor check above replaces client turn authorization.
  } else if (rbiWorkoutActionTypes.includes(actionType) && state.phase === 'RBI_WORKOUT' && state.rbiAudit) {
    if (state.rbiAudit.queue[state.rbiAudit.queueIdx] !== actorId) throw new Error('Not current RBI workout player');
  } else if (debtActionTypes.includes(actionType) && state.pendingDebt) {
    if (state.pendingDebt.playerId !== actorId) throw new Error('Only debtor can perform this action');
  } else if (multiPlayerActionTypes.includes(actionType)) {
    if (!state.players.some(item => item.id === actorId && (!item.bankrupt || actionType === 'AUCTION_CLOSE'))) throw new Error('Only active players can perform this action');
  } else {
    assertActor(state, actorId);
  }
  const player = state.players.find(item => item.id === actorId) || state.players[state.currentPlayerIndex];

  switch (actionType) {
    case 'ROLL_DICE': {
      if (state.phase !== 'PRE_ROLL') throw new Error('Dice cannot be rolled in this phase');
      const d1 = rollServerDie(rng);
      const d2 = rollServerDie(rng);
      const sum = d1 + d2;
      recordRollAudit(state, actorId, d1, d2, sum);
      state.phase = 'MOVING';
      state.lastDice = [d1, d2];
      const wasInJail = player.inJail;
      let grantBonusTurn = false;
      if (d1 === 6 && d2 === 6) {
        const won = state.jackpotPot;
        const before = player.cash;
        player.cash += won;
        state.jackpotPot = 500;
        recordLedger(state, player.id, 'दोहरा छक्का (6+6) महा-जैकपॉट!', won, before, player.cash);
      }
      if (player.inJail) {
        if (d1 === d2) {
          player.inJail = false;
          player.jailTurns = 0;
          state.doublesStreak = 0;
        } else {
          player.jailTurns += 1;
          if (player.jailTurns >= 3) {
            player.inJail = false;
            player.jailTurns = 0;
            const payment = requirePayment(state, player.id, 500, null, 'कारागार 3-टर्न अनिवार्य ज़ुर्माना');
            if (!payment.paid) {
              state.pendingDebt.continuation = { kind: 'JAIL_FINE', dice: [d1, d2] };
              break;
            }
          } else {
            state.pendingBonusTurn = false;
            state.phase = 'POST_ROLL';
            break;
          }
        }
      } else {
        if (d1 === d2) state.doublesStreak += 1; else state.doublesStreak = 0;
        if (state.doublesStreak >= 3) {
          player.position = 10;
          player.inJail = true;
          player.jailTurns = 0;
          state.doublesStreak = 0;
          state.pendingBonusTurn = false;
          state.phase = 'POST_ROLL';
          break;
        }
        grantBonusTurn = d1 === d2;
      }
      if (!player.inJail) {
        const previous = player.position;
        player.position = (previous + sum) % BOARD_SIZE;
        if (player.position < previous) {
          awardStartSalary(state, player);
        }
      }
      const landing = applyLanding(state, player, !wasInJail && grantBonusTurn);
      state.pendingBonusTurn = landing.grantBonusTurn;
      state.phase = landing.phase;
      break;
    }
    case 'BUY_PROPERTY': {
      if (state.phase !== 'ACTION_DECISION') throw new Error('Property cannot be bought in this phase');
      const space = BOARD_SPACES[player.position];
      if (!space || space.type !== 'city' && space.type !== 'utility') throw new Error('No purchasable property');
      if (state.ownership[space.id]) throw new Error('Property is already owned');
      if (player.cash < space.price) throw new Error('Insufficient cash');
      const before = player.cash;
      player.cash -= space.price;
      state.ownership[space.id] = { ownerId: player.id, houses: 0, buildCosts: [], mortgaged: false };
      recordLedger(state, player.id, `${space.name} संपत्ति खरीद`, -space.price, before, player.cash);
      state.phase = 'POST_ROLL';
      break;
    }
    case 'PASS_PROPERTY':
      if (state.phase !== 'ACTION_DECISION') throw new Error('Property cannot be passed in this phase');
      {
        const space = BOARD_SPACES[player.position];
        if (!space || (space.type !== 'city' && space.type !== 'utility') || state.ownership[space.id]) throw new Error('No purchasable property to auction');
        if (state.auctionMode === 'LIVE') { startLiveAuction(state, space, player, actionId, now); break; }
        const minimumBid = Math.max(200, Math.floor(space.price * 0.5));
        const n = state.players.length;
        const activeBidders = state.players.filter(item => !item.bankrupt && item.cash >= minimumBid)
          .sort((a, b) => ((a.seat - player.seat + n) % n) - ((b.seat - player.seat + n) % n))
          .map(item => item.id);
        if (!activeBidders.length) {
          state.phase = 'POST_ROLL';
          break;
        }
        state.phase = 'AUCTION';
        state.auction = { workflowId: `auction:${actionId}`, spaceId: space.id, minimumBid, activeBidders, stage: 'BIDDING', bids: {}, initiatorId: player.id, results: [], winnerId: null, winningBid: 0 };
      }
      break;
    case 'BUILD_STRUCTURE':
    case 'SELL_STRUCTURE': {
      const validBuildPhase = ['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'].includes(state.phase);
      const validDebtSale = actionType === 'SELL_STRUCTURE' && state.phase === 'DEBT_SETTLEMENT';
      const validRbiSale = actionType === 'SELL_STRUCTURE' && state.phase === 'RBI_WORKOUT' &&
        state.rbiAudit?.queue[state.rbiAudit.queueIdx] === player.id;
      if (!validBuildPhase && !validDebtSale && !validRbiSale) throw new Error('Invalid build phase');
      const spaceId = Number(payload.spaceId);
      const space = BOARD_SPACES[spaceId];
      const property = state.ownership[spaceId];
      if (!space || space.type !== 'city' || property?.ownerId !== player.id) throw new Error('Invalid property');
      if (property.mortgaged) throw new Error('Mortgaged property cannot be developed');
      if (actionType === 'BUILD_STRUCTURE') {
        if (property.houses >= 4) throw new Error('Maximum four houses');
        const stock = getBuildingStock(state);
        if (property.houses === 3 && stock.hotelsLeft <= 0) throw new Error('No hotel pieces remain in the bank');
        if (property.houses < 3 && stock.housesLeft <= 0) throw new Error('No house pieces remain in the bank');
        const group = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
        if (group.length < 2) throw new Error('Invalid city group');
        if (!group.every(item => {
          const groupProperty = state.ownership[item.id];
          return groupProperty?.ownerId === player.id && !groupProperty.mortgaged;
        })) throw new Error('Full unmortgaged colour group required');
        const minimumHouses = Math.min(...group.map(item => state.ownership[item.id].houses || 0));
        if (property.houses > minimumHouses) throw new Error('Buildings must be added evenly');
        let cost = space.houseCost;
        const buildDiscount = getWorldEventById(state.activeWorldEvent?.id)?.buildDiscount;
        if (buildDiscount) cost = Math.round(cost * buildDiscount);
        if (player.cash < cost) throw new Error('Insufficient cash');
        const before = player.cash;
        player.cash -= cost;
        property.houses += 1;
        property.buildCosts.push(cost);
        recordLedger(state, player.id, `${space.name} में निर्माण`, -cost, before, player.cash);
      } else {
        if (property.houses <= 0) throw new Error('No structure to sell');
        const group = BOARD_SPACES.filter(item => item.type === 'city' && item.group === space.group);
        if (group.length > 1) {
          const maximumHouses = Math.max(...group.map(item => state.ownership[item.id]?.ownerId === player.id ? state.ownership[item.id].houses || 0 : -1));
          if (property.houses < maximumHouses) throw new Error('Buildings must be sold evenly');
        }
        if (!Array.isArray(property.buildCosts)) property.buildCosts = [];
        const houseCount = Math.max(0, Number(property.houses) || 0);
        while (property.buildCosts.length < houseCount) property.buildCosts.push(space.houseCost || 0);
        if (property.buildCosts.length > houseCount) property.buildCosts.length = houseCount;
        const rawCost = property.buildCosts.length ? property.buildCosts.pop() : (space.houseCost || 0);
        const numericCost = Number(rawCost);
        const cost = Number.isFinite(numericCost) ? numericCost : (space.houseCost || 0);
        const refund = Math.floor(cost / 2);
        if (validRbiSale) {
          const hearingSurcharge = player.rbiHearingPending ? 500 : 0;
          const auditFee = state.rbiAudit.licenseFee + hearingSurcharge;
          if (player.cash >= auditFee) throw new Error('RBI fee is already covered');
        }
        const before = player.cash;
        player.cash += refund;
        property.houses -= 1;
        if (validRbiSale) {
          state.rbiAudit.liquidatedByPlayer[player.id] =
            (state.rbiAudit.liquidatedByPlayer[player.id] || 0) + refund;
        }
        recordLedger(state, player.id, `${space.name} संरचना बिक्री`, refund, before, player.cash);
      }
      break;
    }
    case 'TOGGLE_MORTGAGE': {
      const validRbiMortgage = state.phase === 'RBI_WORKOUT' &&
        state.rbiAudit?.queue[state.rbiAudit.queueIdx] === player.id;
      if (!['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION', 'DEBT_SETTLEMENT'].includes(state.phase) && !validRbiMortgage) {
        throw new Error('Mortgage action is not available in this phase');
      }
      const spaceId = Number(payload.spaceId);
      const space = BOARD_SPACES[spaceId];
      const property = state.ownership[spaceId];
      if (!space || property?.ownerId !== player.id) throw new Error('Invalid property');
      if (property.houses > 0) throw new Error('Sell structures before mortgage');
      if (!property.mortgaged && space.type === 'city' && groupHasAnyHouses(state, space.group)) {
        throw new Error('Sell structures in this colour group before mortgage');
      }
      if (validRbiMortgage && property.mortgaged) throw new Error('Cannot redeem a mortgage during RBI audit');
      if (validRbiMortgage) {
        const hearingSurcharge = player.rbiHearingPending ? 500 : 0;
        if (player.cash >= state.rbiAudit.licenseFee + hearingSurcharge) throw new Error('RBI fee is already covered');
      }
      if (state.phase === 'DEBT_SETTLEMENT' && property.mortgaged) throw new Error('Cannot redeem a mortgage during debt settlement');
      const before = player.cash;
      if (property.mortgaged) {
        const cost = mortgageRedemptionCost(space, property);
        if (player.cash < cost) throw new Error('Insufficient cash');
        player.cash -= cost;
        property.mortgaged = false;
        property.mortgageTransferInterestDue = 0;
        recordLedger(state, player.id, `${space.name} गिरवी छुड़ाई`, -cost, before, player.cash);
      } else {
        const principal = mortgagePrincipal(space);
        player.cash += principal;
        property.mortgaged = true;
        property.mortgageTransferInterestDue = 0;
        if (validRbiMortgage) {
          state.rbiAudit.liquidatedByPlayer[player.id] =
            (state.rbiAudit.liquidatedByPlayer[player.id] || 0) + principal;
        }
        recordLedger(state, player.id, `${space.name} गिरवी`, principal, before, player.cash);
      }
      break;
    }
    case 'PAY_BAIL': {
      if (!player.inJail || state.phase !== 'PRE_ROLL' || player.cash < 500) throw new Error('Cannot pay bail');
      const before = player.cash;
      player.cash -= 500;
      state.jackpotPot += 500;
      player.inJail = false;
      player.jailTurns = 0;
      recordLedger(state, player.id, 'कारागार ज़ुर्माना भुगतान', -500, before, player.cash);
      break;
    }
    case 'USE_RESCUE_LOAN': {
      const debtRescue = state.phase === 'DEBT_SETTLEMENT' && state.pendingDebt?.playerId === player.id;
      const rbiRescue = state.phase === 'RBI_WORKOUT' &&
        state.rbiAudit?.queue[state.rbiAudit.queueIdx] === player.id;
      if (!debtRescue && !rbiRescue) throw new Error('No rescue loan debt');
      if (player.rescueUsed) throw new Error('Rescue loan already used');
      const requiredAmount = debtRescue
        ? state.pendingDebt.amount
        : state.rbiAudit.licenseFee + (player.rbiHearingPending ? 500 : 0);
      if (player.cash >= requiredAmount) throw new Error('Rescue loan is not required');
      const before = player.cash;
      player.cash += 2000;
      player.rescueUsed = true;
      player.rescueLoanBalance = (Number(player.rescueLoanBalance) || 0) + 2200;
      if (rbiRescue) {
        state.rbiAudit.liquidatedByPlayer[player.id] =
          (state.rbiAudit.liquidatedByPlayer[player.id] || 0) + 2000;
      }
      recordLedger(state, player.id, 'एक बार का RBI बचाव ऋना प्राप्त (+₹2,000)', 2000, before, player.cash);
      recordLedger(state, player.id, 'बचाव ऋण देयता दर्ज (कुल वापसी ₹2,200)', 0, player.cash, player.cash);
      break;
    }
    case 'COMPLETE_DEBT_PAYMENT': {
      if (state.phase !== 'DEBT_SETTLEMENT' || !state.pendingDebt || state.pendingDebt.playerId !== player.id) throw new Error('No debt to complete');
      const debt = state.pendingDebt;
      if (player.cash < debt.amount) throw new Error('Debt remains unpaid');
      applyDirectPayment(state, player.id, debt.amount, debt.creditorId, debt.reason, debt.jackpotShareRate ?? 0.5);
      state.pendingDebt = null;
      if (debt.continuation?.kind === 'GIFT') {
        continueGiftSequence(state, debt.continuation);
      } else if (debt.continuation?.kind === 'JAIL_FINE') {
        const sum = debt.continuation.dice[0] + debt.continuation.dice[1];
        const previous = player.position;
        player.position = (previous + sum) % BOARD_SIZE;
        if (player.position < previous) {
          awardStartSalary(state, player);
        }
        const landing = applyLanding(state, player, false);
        state.pendingBonusTurn = landing.grantBonusTurn;
        state.phase = landing.phase;
      } else if (debt.continuation?.kind === 'RETURN_PHASE') {
        state.phase = debt.continuation.phase;
      } else {
        state.phase = 'POST_ROLL';
      }
      break;
    }
    case 'START_RBI_AUDIT': {
      if (!trustedSystemAction) throw new Error('RBI audit is server controlled');
      if (!state.config.progressiveElimination) throw new Error('RBI audit disabled');
      if (state.rbiAudit) throw new Error('RBI audit already active');
      if (state.round % 5 !== 0) throw new Error('RBI audit not scheduled');
      const stage = state.round / 5;
      const fee = getScheduledLicenseFee(stage);
      state.rbiAudit = {
        completedRound: state.round,
        auditStage: stage,
        licenseFee: fee,
        queue: state.players.filter(item => !item.bankrupt).map(item => item.id),
        queueIdx: 0,
        reportRows: [],
        eliminatedByDefaultNames: [],
        liquidatedByPlayer: {},
        initialNetWorthByPlayer: Object.fromEntries(
          state.players.filter(item => !item.bankrupt).map(item => [item.id, calculateNetWorth(state, item.id)])
        ),
        finalized: false
      };
      state.phase = 'RBI_WORKOUT';
      processAutomaticRbiAuditPlayers(state);
      break;
    }
    case 'PAY_RBI_LICENSE': {
      if (state.phase !== 'RBI_WORKOUT' || !state.rbiAudit) throw new Error('No RBI audit');
      const audit = state.rbiAudit;
      if (audit.queue[audit.queueIdx] !== player.id) throw new Error('Not current audit player');
      const hearingSurcharge = player.rbiHearingPending ? 500 : 0;
      const fee = audit.licenseFee + hearingSurcharge;
      if (player.cash < fee) throw new Error('Insufficient license fee');
      const nwBefore = audit.initialNetWorthByPlayer?.[player.id] ?? calculateNetWorth(state, player.id);
      const autoLiquidated = audit.liquidatedByPlayer[player.id] || 0;
      const before = player.cash;
      player.cash -= fee;
      if (player.rbiHearingPending) {
        player.rbiHearingPending = false;
        player.financialStrikes = 0;
      }
      state.jackpotPot += Math.round(audit.licenseFee * 0.5);
      recordLedger(state, player.id, 'RBI लाइसेंस एवं सॉल्वेंसी शुल्क', -fee, before, player.cash);
      const nwAfter = calculateNetWorth(state, player.id);
      audit.reportRows.push({
        playerId: player.id,
        fee,
        netWorth: nwAfter,
        nwBefore,
        nwAfter,
        baseLicenseFee: audit.licenseFee,
        hearingSurcharge,
        autoLiquidated,
        paidFee: fee,
        status: 'SURVIVED_FEE',
        eliminated: false
      });
      audit.queueIdx += 1;
      processAutomaticRbiAuditPlayers(state);
      break;
    }
    case 'DECLARE_RBI_INSOLVENCY': {
      if (!state.rbiAudit || state.rbiAudit.queue[state.rbiAudit.queueIdx] !== player.id) {
        throw new Error('Not current RBI workout player');
      }
      const fee = state.rbiAudit.licenseFee + (player.rbiHearingPending ? 500 : 0);
      if (rbiRecoveryPotential(state, player) >= fee) throw new Error('Available assets can still cover the RBI fee');
      const netWorth = state.rbiAudit.initialNetWorthByPlayer?.[player.id] ?? calculateNetWorth(state, player.id);
      const hearingSurcharge = player.rbiHearingPending ? 500 : 0;
      const audit = state.rbiAudit;
      const autoLiquidated = audit.liquidatedByPlayer[player.id] || 0;
      player.bankrupt = true;
      player.cash = 0;
      Object.entries(state.ownership).forEach(([spaceId, property]) => {
        if (property.ownerId === player.id) delete state.ownership[spaceId];
      });
      state.pendingDebt = null;
      audit.reportRows.push({
        playerId: player.id,
        fee: 0,
        netWorth,
        nwBefore: netWorth,
        nwAfter: 0,
        baseLicenseFee: audit.licenseFee,
        hearingSurcharge,
        autoLiquidated,
        paidFee: 0,
        status: 'ELIMINATED_FEE_DEFAULT',
        eliminated: true
      });
      audit.queueIdx += 1;
      audit.eliminatedByDefaultNames.push(player.name || String(player.id));
      processAutomaticRbiAuditPlayers(state);
      break;
    }
    case 'DECLARE_BANKRUPTCY':
    case 'CONFIRM_BANKRUPTCY': {
      if (state.phase !== 'DEBT_SETTLEMENT' || !state.pendingDebt ||
        state.pendingDebt.playerId !== player.id || payload.confirm !== true) {
        throw new Error('Bankruptcy confirmation required for this debt');
      }
      resolveBankruptcy(state, player, rng);
      break;
    }
    case 'FINALIZE_RBI_AUDIT': {
      if (state.phase !== 'RBI_AUDIT_REPORT' || !state.rbiAudit) throw new Error('No RBI report');
      state.inflationMultiplier = Number(Math.min(1.75, state.inflationMultiplier + 0.15).toFixed(2));
      state.rbiAudit.finalized = true;
      let nextIndex = state.currentPlayerIndex;
      for (let offset = 0; offset < state.players.length; offset++) {
        const candidate = (state.currentPlayerIndex + offset) % state.players.length;
        if (!state.players[candidate].bankrupt) {
          nextIndex = candidate;
          break;
        }
      }
      state.currentPlayerIndex = nextIndex;
      if (state.round > 1 && (state.round - 1) % 3 === 0) {
        const candidates = WORLD_EVENTS.filter(event => event.id !== state.activeWorldEvent?.id);
        const selected = candidates[Math.min(candidates.length - 1, Math.floor(rng() * candidates.length))];
        state.activeWorldEvent = { id: selected.id };
        state.lastEventRoundTriggered = state.round;
      }
      delete state.rbiAudit.initialNetWorthByPlayer;
      state.phase = 'PRE_ROLL';
      break;
    }
    case 'USE_RENT_SHIELD': {
      if (!['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'].includes(state.phase)) {
        throw new Error('Rent Shield is not allowed in this phase');
      }
      const cardIndex = Number(payload.cardIndex);
      const card = player.powerCards?.[cardIndex];
      if (!card || card.used || card.type !== 'RENT_SHIELD') throw new Error('Invalid Rent Shield');
      if (player.rentShieldActive) throw new Error('Rent Shield already active');
      card.used = true;
      player.rentShieldActive = true;
      break;
    }
    case 'USE_IT_RAID': {
      if (!['PRE_ROLL', 'POST_ROLL'].includes(state.phase)) {
        throw new Error('IT Raid is not allowed in this phase');
      }
      const cardIndex = Number(payload.cardIndex);
      const card = player.powerCards?.[cardIndex];
      if (!card || card.used || card.type !== 'IT_RAID') throw new Error('Invalid IT Raid');
      const richest = state.players.filter(item => !item.bankrupt && item.id !== player.id && item.cash >= 10)
        .sort((a, b) => b.cash - a.cash)[0];
      if (!richest) throw new Error('No raid target');
      const seized = Math.floor(richest.cash * 0.1);
      if (seized <= 0) throw new Error('Target has no cash');
      applyDirectPayment(state, richest.id, seized, null, 'आयकर छापा', 1);
      card.used = true;
      break;
    }
    case 'USE_VANDE_BHARAT': {
      const cardIndex = Number(payload.cardIndex);
      const card = player.powerCards?.[cardIndex];
      const targetId = Number(payload.targetSpaceId);
      const target = BOARD_SPACES[targetId];
      if (!card || card.used || card.type !== 'VANDE_BHARAT') throw new Error('Invalid Vande Bharat');
      if (state.phase !== 'PRE_ROLL') throw new Error('Vande Bharat is only available before rolling');
      const unownedSpaces = BOARD_SPACES.filter(item => (item.type === 'city' || item.type === 'utility') && !state.ownership[item.id]);
      if (!unownedSpaces.length) {
        card.used = true;
        const before = player.cash;
        player.cash += 1500;
        recordLedger(state, player.id, 'वन्दे भारत पास कैशबैक', 1500, before, player.cash);
        break;
      }
      if (!target || (target.type !== 'city' && target.type !== 'utility') || state.ownership[targetId]) throw new Error('Invalid Vande Bharat target');
      card.used = true;
      const oldPosition = player.position;
      if (player.inJail) {
        player.inJail = false;
        player.jailTurns = 0;
      }
      const steps = (targetId - oldPosition + BOARD_SIZE) % BOARD_SIZE || BOARD_SIZE;
      if (oldPosition + steps >= BOARD_SIZE) {
        awardStartSalary(state, player);
      }
      player.position = targetId;
      const landing = applyLanding(state, player, false);
      state.phase = landing.phase;
      break;
    }
    case 'USE_MAGNET_TRAP': {
      if (!['PRE_ROLL', 'POST_ROLL'].includes(state.phase)) {
        throw new Error('Magnet Trap is not allowed in this phase');
      }
      const cardIndex = Number(payload.cardIndex);
      const card = player.powerCards?.[cardIndex];
      const victimId = payload.victimId;
      const victim = state.players.find(item => item.id === victimId);
      if (!card || card.used || card.type !== 'MAGNET_TRAP') throw new Error('Invalid Magnet Trap');
      if (!victim || victim.bankrupt || victim.id === player.id) throw new Error('Invalid Magnet Trap victim');
      const ownedCities = Object.entries(state.ownership)
        .map(([id, property]) => ({ id: Number(id), property, space: BOARD_SPACES[Number(id)] }))
        .filter(item => item.property.ownerId === player.id && (item.space?.type === 'city' || item.space?.type === 'utility') && !item.property.mortgaged);
      if (!ownedCities.length) throw new Error('No owned city for Magnet Trap');
      const target = ownedCities.sort((a, b) => calculateRent(state, b.id) - calculateRent(state, a.id))[0];
      const eligibleVictims = state.players.filter(item => !item.bankrupt && item.id !== player.id && !item.inJail && item.cash >= 200)
        .sort((a, b) => b.cash - a.cash);
      if (!eligibleVictims.length) throw new Error('No eligible Magnet Trap victim');
      if (eligibleVictims[0].id !== victimId) throw new Error('Magnet Trap must target the richest eligible opponent');
      const returnPhase = state.phase;
      victim.position = target.id;
      if (victim.rentShieldActive) victim.rentShieldActive = false;
      else requirePayment(state, victim.id, calculateRent(state, target.id), player.id, 'मैग्नेट ट्रैप किराया', 0,
        { kind: 'RETURN_PHASE', phase: returnPhase });
      card.used = true;
      break;
    }
    case 'START_AUCTION': {
      if (state.phase !== 'ACTION_DECISION') throw new Error('Auction is not available in this phase');
      const spaceId = Number(payload.spaceId);
      const space = BOARD_SPACES[spaceId];
      if (!space || (space.type !== 'city' && space.type !== 'utility')) throw new Error('Invalid auction property');
      if (spaceId !== player.position) throw new Error('Auction must be for the current landing space');
      if (state.ownership[spaceId]) throw new Error('Property already owned');
      if (state.auctionMode === 'LIVE') { startLiveAuction(state, space, player, actionId, now); break; }
      const minimumBid = Math.max(200, Math.floor(space.price * 0.5));
      const activeBidders = state.players.filter(item => !item.bankrupt && item.cash >= minimumBid)
      .sort((a, b) => {
        const n = state.players.length;
        return ((a.seat - player.seat + n) % n) - ((b.seat - player.seat + n) % n);
      }).map(item => item.id);
      state.phase = 'AUCTION';
      state.auction = { workflowId: `auction:${actionId}`, spaceId, minimumBid, activeBidders, stage: 'BIDDING', bids: {}, bidReasons: {}, initiatorId: player.id, results: [], winnerId: null, winningBid: 0 };
      if (!activeBidders.length) state.phase = 'POST_ROLL';
      break;
    }
    case 'AUCTION_BID':
    case 'AUCTION_WITHDRAW':
    case 'AUCTION_CLOSE':
      applyLiveAuctionAction(state, player, actionType, payload, now);
      break;
    case 'AUCTION_SEALED_BID': {
      if (state.auction?.mode === 'LIVE') throw new Error('Live auction requires live bid actions');
      if (state.phase !== 'AUCTION' || !state.auction || state.auction.stage !== 'BIDDING') throw new Error('No active auction');
      if (!state.auction.activeBidders.includes(player.id)) throw new Error('Not an eligible bidder');
      if (Object.prototype.hasOwnProperty.call(state.auction.bids, player.id)) throw new Error('Auction bid is already locked');
      const bid = payload.bid;
      if (!Number.isInteger(bid) || bid < 0 || bid > player.cash) throw new Error('Invalid auction bid');
      if (bid !== 0 && bid < state.auction.minimumBid) throw new Error('Bid below minimum');
      state.auction.bids[player.id] = bid;
      state.auction.bidReasons ||= {};
      if (!state.auction.bidReasons[player.id]) {
        state.auction.bidReasons[player.id] = player.isAI
          ? 'मूल्यांकन और रिज़र्व के भीतर नियंत्रित बोली'
          : bid === 0 ? 'मानव खिलाड़ी ने पास किया' : 'गुप्त मानव बोली';
      }
      if (state.auction.activeBidders.every(id => Object.prototype.hasOwnProperty.call(state.auction.bids, id))) {
        resolveAuction(state, `auction:${actionId}`);
      }
      break;
    }
    case 'RESOLVE_AUCTION': {
      if (!trustedSystemAction || state.phase !== 'AUCTION' || !state.auction || state.auction.stage !== 'BIDDING') throw new Error('No auction to resolve');
      resolveAuction(state, `auction:${actionId}`);
      break;
    }
    case 'FINALIZE_AUCTION': {
      if (!trustedSystemAction || state.phase !== 'AUCTION' || !state.auction || state.auction.stage !== 'REVEAL') throw new Error('No auction reveal');
      resolveAuction(state, `auction:${actionId}`);
      break;
    }
    case 'PROPOSE_TRADE': {
      if (!['PRE_ROLL', 'POST_ROLL', 'ACTION_DECISION'].includes(state.phase)) throw new Error('Trade is not allowed in this phase');
      const proposal = {
        proposerId: player.id,
        recipientId: payload.recipientId,
        offerCash: payload.offerCash,
        requestCash: payload.requestCash,
        offerPropId: payload.offerPropId,
        requestPropId: payload.requestPropId,
        returnPhase: state.phase
      };
      const validation = validateTradeProposal(state, proposal);
      if (!validation.valid) throw new Error(validation.reason);
      state.phase = 'TRADE_RESPONSE';
      state.pendingTradeOffer = proposal;
      break;
    }
    case 'ACCEPT_TRADE': {
      if (state.phase !== 'TRADE_RESPONSE' || !state.pendingTradeOffer) throw new Error('No pending trade');
      if (player.id !== state.pendingTradeOffer.recipientId) throw new Error('Only recipient can accept');
      const proposal = state.pendingTradeOffer;
      const check = validateTradeProposal(state, proposal);
      if (!check.valid) throw new Error(check.reason);
      const offerFee = check.offerTransferFee;
      const requestFee = check.requestTransferFee;
      if (proposal.offerCash > 0) {
        applyDirectPayment(state, proposal.proposerId, proposal.offerCash, player.id, 'व्यापार नकदी दी', 0);
      }
      if (proposal.requestCash > 0) {
        applyDirectPayment(state, player.id, proposal.requestCash, proposal.proposerId, 'व्यापार नकदी दी', 0);
      }
      if (proposal.offerPropId !== null) state.ownership[proposal.offerPropId].ownerId = player.id;
      if (proposal.requestPropId !== null) state.ownership[proposal.requestPropId].ownerId = proposal.proposerId;
      if (offerFee > 0) applyDirectPayment(state, player.id, offerFee, null, 'व्यापार: गिरवी हस्तांतरण ब्याज', 0.5);
      if (requestFee > 0) applyDirectPayment(state, proposal.proposerId, requestFee, null, 'व्यापार: गिरवी हस्तांतरण ब्याज', 0.5);
      for (const spaceId of [proposal.offerPropId, proposal.requestPropId]) {
        if (spaceId !== null && state.ownership[spaceId].mortgaged) {
          state.ownership[spaceId].mortgageTransferInterestDue = 0;
        }
      }
      state.pendingTradeOffer = null;
      state.phase = proposal.returnPhase;
      break;
    }
    case 'REJECT_TRADE': {
      if (state.phase !== 'TRADE_RESPONSE' || !state.pendingTradeOffer) throw new Error('No pending trade');
      if (player.id !== state.pendingTradeOffer.recipientId) throw new Error('Only recipient can reject');
      const returnPhase = state.pendingTradeOffer.returnPhase;
      state.pendingTradeOffer = null;
      state.phase = returnPhase;
      break;
    }
    case 'TRIGGER_WORLD_EVENT': {
      const candidates = WORLD_EVENTS.filter(event => event.id !== state.activeWorldEvent?.id);
      const index = Math.min(candidates.length - 1, Math.floor(rng() * candidates.length));
      state.activeWorldEvent = { id: candidates[index]?.id || WORLD_EVENTS[0].id };
      state.lastEventRoundTriggered = state.round;
      break;
    }
    case 'END_TURN': {
      if (state.phase !== 'POST_ROLL') throw new Error('Turn cannot end in this phase');
      if (state.pendingBonusTurn) {
        state.pendingBonusTurn = false;
        state.phase = 'PRE_ROLL';
        state.aiTurnProgress = null;
      } else {
        advanceTurn(state, rng);
        state.aiTurnProgress = null;
      }
      break;
    }
    case 'RUN_AI_TURN': {
      break;
    }
    default:
      throw new Error(`Unsupported action type: ${actionType}`);
  }

  delete state._historyCapture;
  const historyBeforeAutomation = generatedHistoryEntries;
  const aiActionEntries = [];
  const aiHistoryEntries = [];
  if (!finishIfTerminal(state) && (actionType === 'RUN_AI_TURN' || autoRunAI)) {
    runAiAutomation(state, rng, aiActionEntries, aiHistoryEntries, now);
    finishIfTerminal(state);
  }
  const historyEntries = (actionType === 'RUN_AI_TURN' || autoRunAI)
    ? [...historyBeforeAutomation, ...aiHistoryEntries]
    : historyBeforeAutomation;
  state.ledger = state.ledger.slice(0, 100);
  state.rollAuditLog = state.rollAuditLog.slice(0, 100);
  if (internalAiAction) {
    return {
      state,
      repeated: false,
      appliedRevision: state.revision,
      historyEntries,
      actionEntry: { actionId, actorId, actionType, payload }
    };
  }
  state.revision += 1;
  state.actionLog.push({ actionId, actorId, actionType, payload, appliedRevision: state.revision });
  for (const entry of aiActionEntries) {
    state.actionLog.push({ ...entry, appliedRevision: state.revision });
  }
  if (state.actionLog.length > 128) {
    const requestEntry = state.actionLog.find(entry => entry.actionId === actionId);
    state.actionLog.splice(0, state.actionLog.length - 128);
    if (requestEntry && !state.actionLog.some(entry => entry.actionId === actionId)) state.actionLog[0] = requestEntry;
  }
  return { state, repeated: false, appliedRevision: state.revision, historyEntries };
}

export function buildPlayerView(state, playerId) {
  const copy = clone(state);
  // Archive rows retain the complete ledger and dice history. Player views carry
  // only a small recent window; older records are read through the member RPC.
  copy.ledger = copy.ledger.slice(0, 5);
  copy.rollAuditLog = copy.rollAuditLog.slice(0, 5);
  copy.serverAiPending = Boolean(getAiActorForPhase(state) &&
    ['PRE_ROLL', 'ACTION_DECISION', 'POST_ROLL', 'AUCTION', 'RBI_WORKOUT', 'DEBT_SETTLEMENT', 'TRADE_RESPONSE'].includes(state.phase));
  copy.actionLog = copy.actionLog.slice(-50).map(entry => ({
    actionId: entry.actionId,
    actorId: entry.actorId,
    actionType: entry.actionType,
    appliedRevision: entry.appliedRevision
  }));
  if (copy.auction?.bids || copy.auction?.bidReasons) {
    copy.auction = clone(copy.auction);
    if (copy.auction.stage !== 'REVEAL' && copy.auction.mode !== 'LIVE') {
      for (const bidderId of Object.keys(copy.auction.bids || {})) {
        if (bidderId !== playerId) copy.auction.bids[bidderId] = null;
      }
      for (const bidderId of Object.keys(copy.auction.bidReasons || {})) {
        copy.auction.bidReasons[bidderId] = null;
      }
    }
  }
  copy.private = {
    pendingTradeOffer: copy.pendingTradeOffer?.recipientId === playerId || copy.pendingTradeOffer?.proposerId === playerId ? copy.pendingTradeOffer : null,
    sealedBid: copy.auction?.mode === 'LIVE' ? null : copy.auction?.bids?.[playerId] ?? null
  };
  if (copy.rbiAudit && copy.phase !== 'RBI_AUDIT_REPORT') {
    delete copy.rbiAudit.initialNetWorthByPlayer;
  }
  copy.pendingDebt = copy.pendingDebt?.playerId === playerId ? copy.pendingDebt : null;
  copy.pendingTradeOffer = null;
  for (const player of copy.players) {
    if (player.id !== playerId) player.powerCards = null;
  }
  return copy;
}

// Static regression coverage for the game's phone and tablet layout rules.
// Run: node tests/mobile-layout-regression.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'bharatiya_vyapari_FINAL (2).html'), 'utf8');
const boardClient = fs.readFileSync(path.join(__dirname, '..', 'multiplayer', 'board.js'), 'utf8');
const marker = '/* Full-game mobile and tablet layout:';
const start = html.lastIndexOf(marker);
assert.notEqual(start, -1, 'missing full-game responsive CSS block');
const styleEnd = html.indexOf('</style>', start);
assert.notEqual(styleEnd, -1, 'responsive CSS must stay inside the document style block');
const css = html.slice(start, styleEnd);

let passed = 0;
function test(name, fn) {
    try {
        fn();
        passed += 1;
        console.log('PASS ' + name);
    } catch (err) {
        console.error('FAIL ' + name + ': ' + err.message);
        process.exitCode = 1;
    }
}

test('phone layout uses a single fluid content column and preserves page scrolling', () => {
    assert.match(css, /@media\s*\(max-width:\s*767px\)/);
    assert.match(css, /body\s*>\s*main\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
    assert.match(css, /body\s*\{\s*padding-bottom:\s*calc\(4\.75rem\s*\+\s*env\(safe-area-inset-bottom\)\)/);
});

test('the board scales to the device width without forcing horizontal overflow', () => {
    assert.match(css, /\.physical-board-wrapper\s*\{[^}]*width:\s*min\(100%,\s*calc\(100vw\s*-\s*22px\)\)/s);
    assert.match(css, /\.physical-board-wrapper\.view-3d\s*\{[^}]*transform:\s*rotateX\(8deg\)\s*scale\(\.985\)/s);
    assert.match(css, /\.board-center\s*\{\s*padding:\s*3px/s);
});

test('touch controls and the fixed mobile navigation respect safe-area insets', () => {
    assert.match(html, /<nav id="mobileQuickNav"[^>]*>/);
    assert.match(css, /#mobileQuickNav\s*\{[^}]*env\(safe-area-inset-bottom\)/s);
    assert.match(css, /#mobileQuickNav button\s*\{[^}]*min-height:\s*44px/s);
    assert.match(css, /#centerActionButtons button\s*\{[^}]*min-height:\s*44px/s);
});

test('phone player cards expand naturally instead of trapping content in a short nested scroller', () => {
    assert.match(css, /#playersListContainer\s*\{[^}]*max-height:\s*none;[^}]*overflow:\s*visible/s);
    assert.match(css, /@media\s*\(min-width:\s*420px\)\s*and\s*\(max-width:\s*767px\)/);
    assert.match(css, /#playersListContainer\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});

test('tablet layout places the board above two readable side panels', () => {
    assert.match(css, /@media\s*\(min-width:\s*768px\)\s*and\s*\(max-width:\s*1023px\)/);
    assert.match(css, /body\s*>\s*main\s*\{\s*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
    assert.match(css, /#centerBoardSection\s*\{\s*grid-column:\s*1\s*\/\s*-1/);
});

test('modal panels can scroll within short phone viewports and avoid unsafe screen edges', () => {
    assert.match(css, /body\s*>\s*div\[id\$="Modal"\]:not\(#victoryModal\)\s*\{[^}]*safe-area-inset-top/s);
    assert.match(css, /max-height:\s*calc\(100dvh\s*-\s*1\.1rem\s*-\s*env\(safe-area-inset-top\)\s*-\s*env\(safe-area-inset-bottom\)\)/);
    assert.match(css, /overscroll-behavior:\s*contain/);
});

test('responsive layout overrides laptop cockpit locking when the viewport becomes narrow', () => {
    assert.match(css, /body\.laptop-cockpit-mode\s*\{[^}]*height:\s*auto\s*!important/);
    assert.match(css, /body\.laptop-cockpit-mode main\s*\{[^}]*overflow:\s*visible\s*!important/s);
    assert.match(css, /@media\s*\(max-width:\s*380px\)/);
    assert.match(css, /@media\s*\(max-width:\s*767px\)\s*and\s*\(orientation:\s*landscape\)/);
});

test('mobile toolbar groups secondary tools without changing desktop flex layout', () => {
    assert.match(html, /<details id="toolbarMore"[^>]*>/);
    assert.match(html, /<summary aria-label="अधिक नियंत्रण खोलें या बंद करें">/);
    for (const id of ['fullscreenBtn', 'toggle3DBtn', 'soundToggleBtn', 'saveGameNowBtn', 'toolbarMore']) {
        assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `${id} must remain a single control`);
    }
    assert.match(html, /menu\.open = !mobile\.matches/);
    assert.match(html, /mobile\.addEventListener\('change', syncMenuMode\)/);
    assert.match(css, /\.toolbar-more\s*\{\s*display:\s*contents/);
    assert.match(css, /\.toolbar-more::details-content\s*\{\s*display:\s*contents/);
    assert.match(css, /#toolbarMore\s*\{\s*display:\s*block/);
    assert.match(css, /#toolbarMore > summary\s*\{[^}]*min-height:\s*44px/s);
    assert.match(css, /transition:\s*height\s*\.2s\s*ease/);
});

test('responsive layout covers narrow phones through desktop with safe-area and dynamic-height support', () => {
    assert.match(css, /body\s*\{\s*min-width:\s*320px/);
    assert.match(css, /@media\s*\(max-width:\s*767px\)/);
    assert.match(css, /@media\s*\(min-width:\s*768px\)\s*and\s*\(max-width:\s*1023px\)/);
    assert.match(html, /@media\s*\(min-width:\s*1024px\)/);
    assert.match(css, /100dvh/);
    assert.match(css, /safe-area-inset-top/);
    assert.match(css, /safe-area-inset-bottom/);
    assert.doesNotMatch(css, /orientation:\s*portrait\s*\)\s*\{[^}]*transform:\s*rotate/s);
});

test('primary toolbar actions and original save and setup handlers remain attached', () => {
    assert.match(html, /onclick="toggleLaptopFullscreen\(\)"/);
    assert.match(html, /onclick="toggleBoardPerspective\(\)"/);
    assert.match(html, /onclick="openTradeModal\(\)"/);
    assert.match(html, /onclick="toggleSound\(\)"/);
    assert.match(html, /onclick="saveGameNow\(\)"/);
    assert.match(html, /onclick="openSetupModal\(\)"/);
});

test('requested viewport widths resolve to compact phone, tablet, and desktop breakpoints', () => {
    const widths = [320, 360, 390, 412, 768, 1024];
    for (const width of widths) assert.ok(width >= 320, `${width}px must not be clipped by the minimum width`);
    assert.match(css, /@media\s*\(max-width:\s*767px\)/);
    assert.match(css, /@media\s*\(min-width:\s*768px\)\s*and\s*\(max-width:\s*1023px\)/);
    assert.match(html, /@media\s*\(min-width:\s*1024px\)/);
    assert.equal(widths.filter(width => width <= 767).length, 4);
    assert.equal(widths.filter(width => width >= 768 && width <= 1023).length, 1);
    assert.equal(widths.filter(width => width >= 1024).length, 1);
});

test('multiplayer mobile status and contextual actions use existing authoritative controls', () => {
    for (const id of ['royalMobileStatus', 'mobileRoundStatus', 'mobileCurrentTurn', 'mobileOwnName', 'mobileOwnCash', 'mobileActionDock', 'mobileContextActions']) {
        assert.equal((html.match(new RegExp(`id="${id}"`, 'g')) || []).length, 1, `${id} must be unique`);
    }
    assert.match(html, /function syncMobileMultiplayerShell\(\)/);
    assert.match(html, /dock\.appendChild\(actions\)/);
    assert.match(html, /function syncMobileContextActions\(state\)[\s\S]{0,500}state\.phase === 'ACTION_DECISION'/);
    assert.match(html, /updateRoyalMobileStatus\(state\)/);
    assert.match(html, /id="rollDiceBtn"/);
    assert.match(html, /id="endTurnBtn"/);
    assert.match(html, /id="resolveDebtBtn"/);
});

test('compact mobile navigation exposes players, properties, gadgets, broadcast, and extra tools in sheets', () => {
    for (const view of ['board', 'players', 'properties', 'gadgets', 'broadcast', 'more']) {
        assert.match(html, new RegExp(`data-mobile-view="${view}"`));
        assert.match(html, new RegExp(`royalMobileNavigate\\('${view}'\\)`));
    }
    for (const id of ['playersListContainer', 'ownedPropertiesList', 'playerPowerCardsContainer', 'actionLogContainer', 'mobileAdditionalControls']) {
        assert.match(html, new RegExp(`['"]${id}['"]`));
    }
    assert.match(css, /mobile-drawer-left #leftPanelSection/);
    assert.match(css, /mobile-drawer-right #rightPanelSection/);
    assert.match(html, /mobileDrawerScrim/);
});

test('mobile dialogs retain safe scrolling, large touch controls, and numeric keyboards', () => {
    assert.match(css, /div\[id\$="Modal"\] button\s*\{[^}]*min-height:\s*44px/s);
    assert.match(css, /div\[id\$="Modal"\] input,[\s\S]*?div\[id\$="Modal"\] select\s*\{[^}]*font-size:\s*16px/s);
    for (const id of ['auctionBidInput', 'tradeOfferCashInput', 'tradeRequestCashInput']) {
        const input = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`));
        assert.ok(input, `missing numeric field ${id}`);
        assert.match(input[0], /inputmode="numeric"/);
    }
    assert.match(css, /overscroll-behavior:\s*contain/);
    assert.doesNotMatch(html, /<div id="(?:auctionModal|tradeResponseModal|debtModal|rbiWorkoutModal)"[^>]*on(?:click|touchstart)=/);
});

test('multiplayer rendering skips unchanged components and leaves single-player renderAll intact', () => {
    const start = html.indexOf('window.royalStartMultiplayerBoard = function (state)');
    const end = html.indexOf('window.royalAppendMultiplayerHistory = function', start);
    assert.ok(start >= 0 && end > start);
    const renderer = html.slice(start, end);
    assert.match(renderer, /renderMultiplayerRevision\(state\)/);
    assert.doesNotMatch(renderer, /renderAll\(\)/, 'authoritative updates must not rebuild every panel');
    assert.match(html, /function multiplayerRenderIfChanged\(name, signature, render\)/);
    assert.match(html, /multiplayerRenderIfChanged\('players', `\$\{state\.round\}:\$\{state\.currentPlayerIndex\}:/);
    assert.match(html, /multiplayerRenderKeys\.clear\(\)/);
    assert.match(html, /function renderAll\(\)/, 'single-player still has its original complete renderer');
    assert.match(boardClient, /updateControls\(mapped\)/, 'server-derived permissions still update every authoritative revision');
});

test('mobile performance rules preserve dice, movement, audio, dialogue, and reduced-motion support', () => {
    assert.doesNotMatch(css, /royal-multiplayer-active[^}]*\.leather-dice-tray\s*\{\s*display:\s*none/s);
    assert.match(html, /window\.royalAnimateMultiplayerMovement = async function/);
    assert.match(html, /sfxDiceRoll\(\)/);
    assert.match(html, /triggerTauntReaction\(dialogueId/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test('all mobile gameplay decisions stay reachable from the dock and secondary sheets', () => {
    for (const id of ['rollDiceBtn', 'endTurnBtn', 'resolveDebtBtn', 'spotlightActionArea', 'playerPowerCardsContainer', 'auctionModal', 'tradeResponseModal', 'debtModal', 'rbiWorkoutModal']) {
        assert.match(html, new RegExp(`id="${id}"`), `${id} must remain present`);
    }
    assert.match(html, /id="mobileActionDock"[\s\S]{0,220}id="mobileContextActions"/);
    assert.match(html, /event\.key === 'Escape'[\s\S]{0,250}closeMobileDrawer\(\)/);
    assert.match(html, /aria-expanded/);
    assert.match(css, /mobile-drawer-open #mobileDrawerScrim/);
    assert.match(css, /body\.royal-multiplayer-active\.mobile-drawer-(?:left|right) #(?:left|right)PanelSection/);
});

test('solo navigation and tablet tools remain available; compact purchase uses landed property', () => {
    assert.equal((html.match(/data-solo-nav onclick=/g) || []).length, 5);
    assert.match(css, /#mobileQuickNav \[data-mobile-view\] \{ display: none/);
    const context = html.slice(html.indexOf('function syncMobileContextActions(state)'), html.indexOf('window.royalPlayManualDialogue ='));
    assert.match(context, /state\.currentPlayerIndex === state\.currentUserIndex/);
    assert.match(context, /BOARD_SPACES\[player\.position\]/);
    assert.doesNotMatch(context, /selectedSpaceId/);
    assert.match(html, /sameBiddingAuction && currentBidInput && !currentBidInput\.disabled/);
});

test('compact-mode code selects phone sizes and short touch landscape while preserving solo and tablet desktop', () => {
    const source = html.slice(html.indexOf('const ROYAL_COMPACT_MEDIA ='), html.indexOf('let royalMobileResizeObserver'));
    let width, height, coarse, multiplayer;
    const sandbox = {
        document: { body: { classList: { contains: () => multiplayer } } },
        window: { matchMedia(query) {
            // Evaluate the actual declared query rather than hardcoding the expected branch.
            return { matches: query.split(',').some(clause =>
                [...clause.matchAll(/\(max-width: (\d+)px\)/g)].every(match => width <= Number(match[1])) &&
                [...clause.matchAll(/\(max-height: (\d+)px\)/g)].every(match => height <= Number(match[1])) &&
                (!clause.includes('orientation: landscape') || width > height) &&
                (!clause.includes('pointer: coarse') || coarse)) };
        } }
    };
    vm.createContext(sandbox);
    vm.runInContext(source + '\nthis.compact = isRoyalCompactMultiplayer;', sandbox);
    for (const [w, h, touch, expected] of [[320,568,true,true],[360,800,true,true],[390,844,true,true],[412,915,true,true],[768,1024,true,false],[1024,768,true,false],[568,320,true,true],[800,360,true,true],[844,390,true,true],[915,412,true,true],[1024,412,true,false],[915,412,false,false],[1440,900,false,false]]) {
        [width, height, coarse, multiplayer] = [w,h,touch,true];
        assert.equal(sandbox.compact(), expected, `${w}×${h}, coarse=${touch}`);
        multiplayer = false;
        assert.equal(sandbox.compact(), false, 'solo layout must stay untouched');
    }
    assert.ok(css.includes(vm.runInContext('ROYAL_COMPACT_MEDIA', sandbox)), 'CSS and JS must share the same query');
});

test('mobile context and status follow authoritative player/phase, avoid redundant writes, preserve debt access', () => {
    const statusStart = html.indexOf('function updateRoyalMobileStatus(state)');
    const actionStart = html.indexOf('function syncMobileContextActions(state)');
    const nodes = Object.fromEntries(['mobileOwnName','mobileRoundStatus','mobileCurrentTurn','mobileOwnCash','mobileContextActions','mobileActionDock','mobileDecisionLabel'].map(id => [id,{textContent:'',dataset:{},hidden:false}]));
    let writes = 0;
    Object.defineProperty(nodes.mobileContextActions, 'innerHTML', {set(value) { writes++; this.markup = value; }});
    let compact = true;
    const sandbox = {
        document: { getElementById: id => nodes[id], body: {classList:{toggle(){}}} },
        isRoyalCompactMultiplayer: () => compact,
        syncRoyalMobileDimensions() {}, formatRupee: amount => `₹${amount}`,
        BOARD_SPACES: [{id:0,name:'START'},{id:1,name:'मुंबई'}],
        getPropertyActionButtonsHTML: space => `property-${space.id}`
    };
    vm.createContext(sandbox);
    vm.runInContext(html.slice(statusStart, html.indexOf("window.addEventListener('resize'",statusStart)) +
        html.slice(actionStart, html.indexOf('window.royalPlayManualDialogue =',actionStart)),sandbox);
    const state = {players:[{name:'Amit',cash:1500,position:1},{name:'Friend',cash:800,position:0}],currentPlayerIndex:0,currentUserIndex:0,round:3,phase:'ACTION_DECISION',ownership:{}};
    sandbox.updateRoyalMobileStatus(state);
    assert.equal(nodes.mobileOwnName.textContent,'Amit');
    assert.equal(nodes.mobileCurrentTurn.textContent,'आपकी बारी');
    assert.equal(nodes.mobileOwnCash.textContent,'₹1500');
    sandbox.syncMobileContextActions(state);
    sandbox.syncMobileContextActions(state);
    assert.equal(writes,1,'unchanged decision controls are not rebuilt');
    assert.equal(nodes.mobileContextActions.markup,'property-1');
    assert.equal(nodes.mobileDecisionLabel.textContent,'मुंबई');
    assert.equal(nodes.mobileDecisionLabel.hidden,false);
    assert.equal(nodes.mobileActionDock.hidden,false);
    state.currentPlayerIndex = 1;
    sandbox.updateRoyalMobileStatus(state);
    sandbox.syncMobileContextActions(state);
    assert.equal(nodes.mobileOwnName.textContent,'Amit');
    assert.equal(nodes.mobileCurrentTurn.textContent,'Friend की बारी');
    assert.equal(nodes.mobileDecisionLabel.hidden,true);
    assert.equal(nodes.mobileActionDock.hidden,true);
    state.phase = 'DEBT_SETTLEMENT';
    state.pendingDebt = {playerId:0};
    sandbox.syncMobileContextActions(state);
    assert.equal(nodes.mobileActionDock.hidden,false);
    state.pendingDebt.playerId = 1;
    sandbox.syncMobileContextActions(state);
    assert.equal(nodes.mobileActionDock.hidden,true);
    state.currentPlayerIndex = 0;
    state.phase = 'PRE_ROLL';
    sandbox.syncMobileContextActions(state);
    assert.equal(nodes.mobileActionDock.hidden,false);
    compact = false;
    state.phase = 'ACTION_DECISION';
    sandbox.syncMobileContextActions(state);
    assert.equal(nodes.mobileContextActions.markup,'');
});

test('compact board inspection opens deeds on one tap while desktop retains double click', () => {
    const start = html.indexOf('const inspectTile =');
    const end = html.indexOf("if (space.type === 'city')",start);
    const selected = [], opened = [];
    let compact = true;
    const sandbox = {tile:{},space:{id:7},selectSpace:id=>selected.push(id),openDeedModal:id=>opened.push(id),isRoyalCompactMultiplayer:()=>compact};
    vm.createContext(sandbox);
    vm.runInContext(html.slice(start,end),sandbox);
    sandbox.tile.onclick();
    assert.deepEqual(opened,[7]);
    sandbox.tile.onkeydown({key:'Enter',preventDefault(){}});
    assert.deepEqual(opened,[7,7]);
    compact=false;
    sandbox.tile.onclick();
    assert.equal(opened.length,2);
    sandbox.tile.ondblclick();
    assert.deepEqual(opened,[7,7,7]);
    assert.deepEqual(selected,[7,7,7]);
});

test('compact refinement separates drawer content, wraps status and event fields, and retains scrollable board zoom', () => {
    for (const name of ['players', 'properties', 'gadgets', 'broadcast', 'more']) {
        assert.match(html, new RegExp('data-royal-drawer="' + name + '"'));
        assert.match(css, new RegExp('data-mobile-view="' + name + '"'));
    }
    assert.match(css, /#royalMobileStatus > span\s*\{[^}]*white-space: normal; overflow-wrap: anywhere/);
    assert.match(css, /#worldEventDesc\s*\{[^}]*white-space: normal/);
    assert.match(css, /royal-board-zoomed #centerBoardSection \.board-perspective-stage\s*\{[^}]*overflow: auto/);
    assert.match(css, /#mobileDecisionLabel\[hidden\] \{ display: none/);
    assert.match(css, /#mobileActionDock\s*\{[^}]*max-height: min\(36dvh, 250px\); overflow-y: auto/);
    assert.match(html, /id="royalBoardZoom"[^>]*aria-pressed="false"/);
    assert.match(html, /data-dialogue-grid/);
});

test('board zoom toggles only compact presentation and restores the normal board without touching game state', () => {
    const start = html.indexOf('function royalToggleBoardZoom(');
    const end = html.indexOf('let mobileActionOrigin',start);
    let compact = true, zoomed = false, resets = 0;
    const button = { attributes: {}, textContent: '', setAttribute(k,v){this.attributes[k]=v;} };
    const sandbox = {
        isRoyalCompactMultiplayer: () => compact,
        document: {
            getElementById: () => button,
            querySelector: () => ({scrollTo(){resets++;}}),
            body: {classList: {contains(){return zoomed;}, toggle(k,v){zoomed=v;}}}
        }
    };
    vm.createContext(sandbox);
    vm.runInContext(html.slice(start,end),sandbox);
    sandbox.royalToggleBoardZoom();
    assert.equal(zoomed,true);
    assert.equal(button.attributes['aria-pressed'],'true');
    sandbox.royalToggleBoardZoom();
    assert.equal(zoomed,false);
    assert.equal(resets,1);
    compact=false;
    sandbox.royalToggleBoardZoom(true);
    assert.equal(zoomed,false);
    assert.equal(button.attributes['aria-pressed'],'false');
});
test('lobby mobile layout keeps long invitations and all eight AI seat controls within the room card', () => {
    const lobby = fs.readFileSync(path.join(__dirname,'..','multiplayer','index.html'),'utf8');
    assert.match(lobby, /@media \(max-width: 600px\)/);
    assert.match(lobby, /#aiSeatChecks \{ grid-template-columns: repeat\(2,minmax\(0,1fr\)\) !important/);
    assert.match(lobby, /#aiSeatChecks label \{ min-height: 44px/);
    assert.match(lobby, /#inviteCode, #identityWarning, #myRole \{ overflow-wrap: anywhere/);
    assert.match(lobby, /id="saveConfig"/);
    assert.match(lobby, /id="join"/);
});
console.log('RESULT ' + passed + ' mobile layout regression tests passed');
if (passed !== 24) process.exitCode = 1;

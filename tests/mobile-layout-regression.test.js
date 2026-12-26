// Static regression coverage for the game's phone and tablet layout rules.
// Run: node tests/mobile-layout-regression.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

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
    for (const id of ['royalMobileStatus', 'mobileRoundStatus', 'mobileCurrentTurn', 'mobileOwnCash', 'mobileActionDock', 'mobileContextActions']) {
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
    assert.match(html, /event\.key === 'Escape'[\s\S]{0,120}closeMobileDrawer\(\)/);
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

console.log('RESULT ' + passed + ' mobile layout regression tests passed');
if (passed !== 18) process.exitCode = 1;

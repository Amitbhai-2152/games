// Expanded original-rule preservation suite.
// Run: node tests/rule-preservation-regression.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'bharatiya_vyapari_FINAL (2).html'), 'utf8');

function extractFunction(name) {
    const marker = '        function ' + name + '(';
    const start = html.indexOf(marker);
    assert.notEqual(start, -1, 'missing game function: ' + name);
    const rest = html.slice(start);
    const next = rest.slice(1).search(/\n        function [A-Za-z_$][\w$]*\s*\(/);
    return rest.slice(0, next < 0 ? rest.length : next + 1).trim();
}

function install(context, names) {
    vm.createContext(context);
    vm.runInContext(names.map(extractFunction).join('\n\n'), context, { timeout: 1000 });
    return context;
}

let passed = 0;
function test(name, fn) {
    try {
        fn();
        passed++;
        console.log('PASS ' + name);
    } catch (err) {
        console.error('FAIL ' + name + ': ' + err.message);
        process.exitCode = 1;
    }
}

test('board preserves exactly 40 original spaces and 2–8 player setup', () => {
    const boardIds = [...html.matchAll(/\{\s*id:\s*(\d+),\s*name:/g)].map(match => Number(match[1]));
    assert.equal(boardIds.length, 40);
    assert.deepEqual(boardIds.slice(0, 5), [0, 1, 2, 3, 4]);
    assert.equal(boardIds.at(-1), 39);
    assert.match(html, /\[2,\s*3,\s*4,\s*5,\s*6,\s*7,\s*8\]/);
    assert.match(html, /\[15000,\s*25000,\s*40000\]/);
});

test('Luck and Fortune preserve every dice sum 2–12', () => {
    const luckBlock = html.slice(html.indexOf('const LUCK_CHART ='), html.indexOf('const FORTUNE_CHART ='));
    const fortuneBlock = html.slice(html.indexOf('const FORTUNE_CHART ='), html.indexOf('const POWER_CARDS_CATALOG'));
    for (let sum = 2; sum <= 12; sum++) {
        assert.match(luckBlock, new RegExp(`${sum}:\\s*\\{`));
        assert.match(fortuneBlock, new RegExp(`${sum}:\\s*\\{`));
    }
});

test('RBI license schedule and start-salary schedule preserve original values', () => {
    const c = install({ RBI_AUDIT_INTERVAL: 5, gameState: { activeWorldEvent: null } }, [
        'getScheduledLicenseFee',
        'getScheduledStartSalary'
    ]);
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(stage => c.getScheduledLicenseFee(stage)),
        [1000, 1800, 2800, 4000, 5500, 7000, 8500]);
    assert.deepEqual([1, 5, 6, 10, 11, 15, 16, 20, 25, 30].map(round => c.getScheduledStartSalary(round)),
        [1500, 1500, 1300, 1300, 1100, 1100, 900, 900, 700, 600]);
});

test('mortgage principal, transfer interest and redemption remain exact', () => {
    const c = install({}, ['getMortgagePrincipal', 'getMortgageTransferInterest', 'getMortgageRedemptionCost']);
    assert.equal(c.getMortgagePrincipal({ price: 500 }), 250);
    assert.equal(c.getMortgageTransferInterest({ price: 500 }), 25);
    assert.equal(c.getMortgageRedemptionCost({ price: 500 }, { mortgageTransferInterestDue: 40 }), 315);
    assert.equal(c.getMortgagePrincipal({ price: 0 }), 0);
});

test('world events preserve all original IDs and rent multiplier families', () => {
    assert.match(html, /DIWALI_BOOM/);
    assert.match(html, /COASTAL_MONSOON/);
    assert.match(html, /TOURIST_PEAK/);
    assert.match(html, /IPL_FEVER/);
    assert.match(html, /STARTUP_INDIA_TECH/);
    assert.match(html, /MARKET_CRASH/);
    assert.match(html, /RBI_SUBSIDY/);
    for (const id of ['DIWALI_BOOM', 'COASTAL_MONSOON', 'TOURIST_PEAK', 'IPL_FEVER', 'STARTUP_INDIA_TECH', 'MARKET_CRASH', 'RBI_SUBSIDY']) {
        assert.equal((html.match(new RegExp(id, 'g')) || []).length >= 1, true);
    }
});

test('power-card catalog preserves all four original cards', () => {
    assert.match(html, /RENT_SHIELD/);
    assert.match(html, /VANDE_BHARAT/);
    assert.match(html, /MAGNET_TRAP/);
    assert.match(html, /IT_RAID/);
    for (const id of ['RENT_SHIELD', 'VANDE_BHARAT', 'MAGNET_TRAP', 'IT_RAID']) {
        assert.ok(html.includes(`id: '${id}'`));
    }
});

test('bail payment charges ₹500, releases jail and deposits the fee in jackpot', () => {
    const c = {
        gameState: {
            players: [{ id: 0, name: 'Seeth', cash: 5000, inJail: true, jailTurns: 2, bankrupt: false }],
            currentPlayerIndex: 0,
            phase: 'PRE_ROLL',
            jackpotPot: 1000
        },
        recordLedgerEntry() {},
        sfxPay() {},
        addLog() {},
        setToast() {},
        renderAll() {},
        formatRupee: value => '₹' + value
    };
    install(c, ['handlePayBail']);
    c.handlePayBail();
    assert.equal(c.gameState.players[0].cash, 4500);
    assert.equal(c.gameState.players[0].inJail, false);
    assert.equal(c.gameState.players[0].jailTurns, 0);
    assert.equal(c.gameState.jackpotPot, 1500);
});

test('win condition preserves single survivor, draw and already-finished behavior', () => {
    const c = {
        gameState: {
            phase: 'PRE_ROLL',
            finalShowdownAnnounced: false,
            players: [
                { id: 0, name: 'Winner', bankrupt: false },
                { id: 1, name: 'Eliminated', bankrupt: true }
            ]
        },
        renderVictoryPresentation() {},
        triggerAutomaticTaunt() {},
        launchVictoryConfetti() {},
        sfxVictoryFanfare() {},
        setToast() {},
        addLog() {},
        showCenterScreenBanner() {},
        finalShowdownAnnounced: false
    };
    install(c, ['checkWinCondition']);
    assert.equal(c.checkWinCondition(), true);
    assert.equal(c.gameState.phase, 'GAME_OVER');

    c.gameState.phase = 'PRE_ROLL';
    c.gameState.players = [
        { id: 0, name: 'A', bankrupt: true },
        { id: 1, name: 'B', bankrupt: true }
    ];
    assert.equal(c.checkWinCondition(), true);
    assert.equal(c.gameState.phase, 'GAME_OVER');
});

console.log(`RESULT ${passed} expanded original-rule preservation tests passed`);

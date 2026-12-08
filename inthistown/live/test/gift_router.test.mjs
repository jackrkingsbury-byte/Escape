// Unit tests for the gift router (public/game/giftroutes.js) and the server's gift honesty rules.
//
//   node --test test/gift_router.test.mjs        (also part of `npm test`)
//
// The router is pure (no DOM, no three.js): config.json "gifts" → byName → tiers by the streak's TOTAL coins →
// escalation. The effect QUEUE (one big effect at a time, combos, roses as a conveyor) needs the 3D overlay and is
// covered end-to-end by test/qa_session.mjs; the routing half of those scenarios is checked here.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { routeGift, helpLine, nameMap, DEFAULT_GIFT_ROUTES, MAJOR, NUKES, EFFECTS } from '../public/game/giftroutes.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// route with the creator's real config.json "gifts" section (what the overlay uses), not just the built-in defaults
const CFG = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'config.json'), 'utf8')).gifts;
const R = (name, coins, count = 1, cfg = CFG) => routeGift(cfg, { name, coins, count }).effects;

test('the five named gifts (lean defaults: Rose / Rosa are the stars)', () => {
  assert.deepEqual(R('Rose', 1), ['skipAhead'], 'Rose = +1 spot');
  assert.deepEqual(R('Rosa', 10), ['skipLine'], 'Rosa = SKIP THE LINE');
  assert.deepEqual(R('Sunglasses', 199), ['jailbreak']);
  assert.deepEqual(R('Money Gun', 500), ['moneyRain']);
  assert.deepEqual(R('Galaxy', 1000), ['galaxyNuke'], 'Galaxy = NUKE THE TOWN');
});

test('unlisted gifts use the streak total tiers: 5/30/60/150/300/600/1500', () => {
  assert.deepEqual(R('Mystery', 5), ['skipAhead'], '1-9 = Rose +1');
  assert.deepEqual(R('Mystery', 30), ['skipLine'], '10-49 = Rosa SKIP THE LINE');
  assert.deepEqual(R('Mystery', 60), ['vipEntry'], '50-99 = VIP ENTRY');
  assert.deepEqual(R('Mystery', 50), ['vipEntry']);
  assert.deepEqual(R('Mystery', 49), ['skipLine']);
  assert.deepEqual(R('Mystery', 99), ['vipEntry']);
  assert.deepEqual(R('Mystery', 150), ['danceParty']);
  assert.deepEqual(R('Mystery', 300), ['jailbreak']);
  assert.deepEqual(R('Mystery', 600), ['moneyRain']);
  assert.deepEqual(R('Mystery', 1500), ['galaxyNuke']);
  assert.deepEqual(R('Hand Hearts', 100), ['danceParty'], '100 coins = DANCE PARTY');
  assert.deepEqual(R('Mystery', 198), ['danceParty']);
  assert.deepEqual(R('Mystery', 199), ['jailbreak']);
  assert.deepEqual(R('Mystery', 1, 7), ['skipAhead'], 'a streak of 7 unknown 1-coin gifts = 7 coins = +1');
  assert.deepEqual(R('Mystery', 1, 12), ['skipLine'], 'a streak of 12 = 12 coins = Rosa tier');
  assert.deepEqual(R('Mystery', 10, 6), ['vipEntry'], 'a streak of 6 × 10 coins = 60 = VIP');
  assert.deepEqual(R('Mystery', 0), ['skipAhead'], 'a real gift with an unknown value still does something small');
});

test('Hand Heart(s) by name = DANCE PARTY, whatever its price in the region', () => {
  assert.deepEqual(R('Hand Hearts', 100), ['danceParty']);
  assert.deepEqual(R('Hand Heart', 100), ['danceParty'], 'singular name matches too');
  assert.deepEqual(R('hand hearts', 100), ['danceParty'], 'any case');
  assert.deepEqual(R('Hand Hearts', 90), ['danceParty'], 'named: the coin value never decides it');
  assert.deepEqual(routeGift({}, { name: 'Hand Hearts', coins: 100 }).effects, ['danceParty'], 'built-in default (no config)');
});

test('a VIP-tier streak replaces the smaller skip (one red carpet, not a skip AND a VIP)', () => {
  assert.deepEqual(R('Rosa', 10, 5), ['vipEntry'], '5 Rosas = 50 coins = VIP ENTRY');
  assert.deepEqual(R('Rose', 1, 60), ['vipEntry'], '60 Roses = VIP ENTRY');
  assert.ok(EFFECTS.includes('vipEntry'));
});

test('escalation: the skip family replaces, bigger effects follow', () => {
  assert.deepEqual(R('Rose', 1, 3), ['skipAhead'], '3 Roses = +3 (one effect, roseSteps × count)');
  assert.deepEqual(R('Rose', 1, 10), ['skipLine'], '10 Roses = one Rosa skip, not +10 AND a skip');
  assert.deepEqual(R('Rose', 1, 150), ['skipAhead', 'danceParty'], 'a huge Rose streak: +150 spots, then a party');
  assert.deepEqual(R('Rosa', 10, 3), ['skipLine'], '3 Rosas in one streak = one skip');
  assert.deepEqual(R('Rosa', 10, 20), ['skipLine', 'jailbreak']);
  assert.deepEqual(R('Galaxy', 1000, 2), ['galaxyNuke'], 'never more than one galaxy per streak');
  assert.deepEqual(R('Rose', 1, 10, { ...CFG, escalate: false }), ['skipAhead']);
});

test('names match case-insensitively and ignore punctuation / spacing', () => {
  assert.deepEqual(R('rose', 1), ['skipAhead']);
  assert.deepEqual(R('  ROSE ', 1), ['skipAhead']);
  assert.deepEqual(R('money-gun!', 500), ['moneyRain']);
  assert.deepEqual(R('sunglasses', 199), ['jailbreak']);
});

test('config overrides: old effects stay selectable by name, "none", custom tiers', () => {
  const cfg = { ...CFG, byName: { ...CFG.byName, Rose: 'accept', GG: 'none', Lollipop: 'nuke', Rosa: 'megaNuke' } };
  assert.deepEqual(R('Rose', 1, 1, cfg), ['accept']);
  assert.deepEqual(R('GG', 1, 1, cfg), [], '"none" = no effect');
  assert.deepEqual(R('Lollipop', 1, 1, cfg), ['nuke']);
  assert.deepEqual(R('Rosa', 10, 1, cfg), ['megaNuke']);
  const tiers = [{ min: 1, max: 49, effect: 'boost' }, { min: 50, effect: 'nuke' }];
  assert.deepEqual(R('Doughnut', 30, 1, { ...CFG, tiers }), ['boost']);
  assert.deepEqual(R('Doughnut', 30, 2, { ...CFG, tiers }), ['nuke']);
  // garbage in config never crashes the router
  assert.deepEqual(R('Rose', 1, 1, { byName: { Rose: 'explode' }, tiers: 'nope' }), ['skipAhead'], 'unknown effect ignored → default');
});

test('queue scenarios (routing half): Roses and Rosas are small, big gifts queue', () => {
  const roses = ['ann', 'bob', 'cat', 'dan', 'eve'].map(() => R('Rose', 1));
  assert.ok(roses.every((e) => e.length === 1 && e[0] === 'skipAhead'));
  for (const e of ['skipAhead', 'skipLine', 'mention', 'danceParty']) assert.ok(!MAJOR.has(e), `${e} must not block the gate queue`);
  for (const e of ['jailbreak', 'moneyRain', 'galaxyNuke']) assert.ok(MAJOR.has(e), `${e} plays one at a time`);
  assert.ok(NUKES.has('galaxyNuke'));
});

test('every effect id the router can produce has an implementation in gifts.js', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'gifts.js'), 'utf8');
  for (const e of EFFECTS) assert.match(src, new RegExp(`\\bfx_${e}\\s*\\(`), `fx_${e} missing`);
});

test('the help line is built from the config and never lies', () => {
  assert.deepEqual(helpLine(CFG), ['🌹 Rose +1', '🌷 Rosa SKIP THE LINE', '⭐ 50 VIP', '🫶 Hand Heart PARTY', '😎 Sunglasses JAILBREAK', '💸 Money Gun MONEY RAIN', '🌌 Galaxy NUKE']);
  const cfg = { byName: { Rose: 'skipAhead' }, tiers: [{ min: 1, max: 49, effect: 'skipAhead' }, { min: 50, effect: 'galaxyNuke' }] };
  assert.ok(helpLine(cfg).includes('🌌 Galaxy NUKE'), 'defaults still name Galaxy');
});

test('config.json gifts section matches the documented defaults', () => {
  const m = nameMap(CFG.byName), d = nameMap(DEFAULT_GIFT_ROUTES.byName);
  for (const [k, v] of d) assert.equal(m.get(k), v, k);
  assert.equal(CFG.escalate, true);
  assert.equal(CFG.roseSteps, 1);
  assert.equal(CFG.danceSeconds, 6);
  assert.deepEqual(CFG.tiers.map((t) => t.effect), DEFAULT_GIFT_ROUTES.tiers.map((t) => t.effect));
});

// ── server: the gift pipeline (real gifts only, host actions never become gifts) ──
process.env.ITT_TEST = '1';
const { __test: S } = await import('../server.js');
const { state, demo, wss, emitEvent, handleClientMessage, handleGift, normGift } = S;
const fake = (role) => { const c = { role, readyState: 1, isAlive: true, got: [], send(m) { this.got.push(JSON.parse(m)); }, ping() {}, terminate() {} }; wss.clients.add(c); return c; };
const overlay = fake('overlay'), control = fake('control');
after(() => { demo.stop('test'); wss.close(); });

test('LIVE (faked server-side): simulated gifts are refused, host test buttons relay as HOST controls, never as gifts', () => {
  demo.stop('test');
  state.tiktok.enabled = true; state.tiktok.connected = true; state.tiktok.trying = false;   // fake a real LIVE
  overlay.got.length = 0; control.got.length = 0;
  // a demo gift (control page "Send gift" button / direct pipeline call) is refused
  handleClientMessage(control, { type: 'demo', action: 'gift', user: 'faker', gift: { name: 'Galaxy', coins: 1000, count: 1 } });
  handleClientMessage(control, { type: 'demo', action: 'biggift' });
  emitEvent({ type: 'gift', user: { id: 'f', name: 'f', nickname: 'f' }, gift: { id: '1', name: 'Rose', coins: 1, count: 1, totalCoins: 1 } }, 'demo');
  assert.equal(overlay.got.filter((m) => m.type === 'gift').length, 0, 'no simulated gift may reach the overlay in LIVE');
  // the host's own test buttons still work in LIVE, but only as {type:'control', action:'fx_…'} (the overlay labels them HOST)
  for (const fx of ['fx_nuke', 'fx_accept', 'fx_moneyRain', 'fx_galaxyNuke']) handleClientMessage(control, { type: 'control', action: fx });
  const ctl = overlay.got.filter((m) => m.type === 'control').map((m) => m.action);
  assert.deepEqual(ctl, ['fx_nuke', 'fx_accept', 'fx_moneyRain', 'fx_galaxyNuke']);
  assert.ok(overlay.got.every((m) => m.type !== 'gift'));
  // a page cannot forge a gift by sending one as a message
  handleClientMessage(control, { type: 'gift', user: { name: 'x' }, gift: { name: 'Galaxy', coins: 1000, count: 1 } });
  assert.equal(overlay.got.filter((m) => m.type === 'gift').length, 0);
  // a REAL streak still arrives once, with the final count, and no sim flag
  handleGift(normGift({ msgId: 'g1', user: { uniqueId: 'realfan', userId: '7' }, giftId: 5655, repeatCount: 10, repeatEnd: true, giftType: 1, giftDetails: { giftName: 'Rose', diamondCount: 1, giftType: 1 } }), 'tiktok');
  const gifts = overlay.got.filter((m) => m.type === 'gift');
  assert.equal(gifts.length, 1);
  assert.equal(gifts[0].sim, undefined);
  assert.equal(gifts[0].gift.count, 10);
  assert.deepEqual(routeGift(CFG, gifts[0].gift).effects, ['skipLine'], 'a real 10-Rose streak = one SKIP THE LINE');
  state.tiktok.connected = false; state.tiktok.enabled = false;
});

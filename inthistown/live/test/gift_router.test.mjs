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

test('named 1-coin gifts each get their own effect', () => {
  assert.deepEqual(R('Rose', 1), ['accept']);
  assert.deepEqual(R('GG', 1), ['gg']);
  assert.deepEqual(R('TikTok', 1), ['tiktokSpin']);
  assert.deepEqual(R('Ice Cream Cone', 1), ['iceCream']);
  assert.deepEqual(R('Heart Me', 1), ['hearts']);
});

test('5 and 10 coin gifts: money rain and nuke', () => {
  assert.deepEqual(R('Finger Heart', 5), ['moneyRain']);
  assert.deepEqual(R('Rosa', 10), ['nuke']);
  assert.deepEqual(R('Friendship Necklace', 10), ['nuke']);
});

test('escalation: a big streak of a cheap named gift also plays the bigger tier', () => {
  assert.deepEqual(R('Rose', 1, 10), ['accept', 'nuke'], '10 Roses = ACCEPT + NUKE');
  assert.deepEqual(R('Rose', 1, 5), ['accept', 'moneyRain'], '5 Roses = ACCEPT + MONEY RAIN');
  assert.deepEqual(R('Rose', 1, 4), ['accept'], '4 Roses stay a plain accept');
  assert.deepEqual(R('GG', 1, 5), ['gg', 'moneyRain'], '5 GGs = GG + MONEY RAIN');
  assert.deepEqual(R('GG', 1, 30), ['gg', 'nukeParty']);
  assert.deepEqual(R('Finger Heart', 5, 2), ['moneyRain', 'nuke'], '2 Finger Hearts = 10 coins');
  // inside the nuke family the bigger one REPLACES the smaller (3 Rosas = one NUKE PARTY, not NUKE + NUKE PARTY)
  assert.deepEqual(R('Rosa', 10, 3), ['nukeParty']);
  assert.deepEqual(R('Rosa', 10, 10), ['megaNuke']);
  // escalation can be switched off
  assert.deepEqual(R('Rose', 1, 10, { ...CFG, escalate: false }), ['accept']);
});

test('gifts that are not named use the coin tiers (coins × count)', () => {
  assert.deepEqual(R('Doughnut', 30), ['nukeParty']);
  assert.deepEqual(R('Perfume', 20), ['nuke']);
  assert.deepEqual(R('Hat and Mustache', 99), ['megaNuke'], '99 is the first MEGA NUKE value');
  assert.deepEqual(R('Hand Hearts', 100), ['megaNuke']);
  assert.deepEqual(R('Hand Heart', 100), ['megaNuke'], 'the new singular name works too');
  assert.deepEqual(R('Corgi', 299), ['megaNuke']);
  assert.deepEqual(R('Lion', 29999), ['galaxyNuke']);
  assert.deepEqual(R('TikTok Universe', 44999), ['galaxyNuke']);
  assert.deepEqual(R('Some New Gift', 15), ['nuke'], 'an unknown 15-coin gift = NUKE');
  assert.deepEqual(R('Mystery', 3), ['boost']);
  assert.deepEqual(R('Mystery', 1, 7), ['moneyRain'], 'a streak of 7 unknown 1-coin gifts = 7 coins = MONEY RAIN');
  assert.deepEqual(R('Mystery', 0), ['boost'], 'a real gift with an unknown value still does something small');
});

test('Money Gun = money rain, and its 500 coins also earn the MEGA NUKE after it; Galaxy = galaxy nuke', () => {
  assert.deepEqual(R('Money Gun', 500), ['moneyRain', 'megaNuke']);
  assert.deepEqual(R('Galaxy', 1000), ['galaxyNuke']);
  assert.deepEqual(R('Galaxy', 1000, 2), ['galaxyNuke'], 'never more than one galaxy per streak');
});

test('names match case-insensitively and ignore punctuation / spacing', () => {
  assert.deepEqual(R('rose', 1), ['accept']);
  assert.deepEqual(R('  ROSE ', 1), ['accept']);
  assert.deepEqual(R('Ice-Cream  Cone!', 1), ['iceCream']);
  assert.deepEqual(R('tiktok', 1), ['tiktokSpin']);
});

test('config overrides: rename a gift, turn one off, custom tiers', () => {
  const cfg = { ...CFG, byName: { ...CFG.byName, Rose: 'gg', GG: 'none', Lollipop: 'nuke' } };
  assert.deepEqual(R('Rose', 1, 1, cfg), ['gg']);
  assert.deepEqual(R('GG', 1, 1, cfg), [], '"none" = no effect');
  assert.deepEqual(R('Lollipop', 1, 1, cfg), ['nuke']);
  const tiers = [{ min: 1, max: 49, effect: 'boost' }, { min: 50, effect: 'nuke' }];
  assert.deepEqual(R('Doughnut', 30, 1, { ...CFG, tiers }), ['boost']);
  assert.deepEqual(R('Doughnut', 30, 2, { ...CFG, tiers }), ['nuke']);
  // garbage in config never crashes the router
  assert.deepEqual(R('Rose', 1, 1, { byName: { Rose: 'explode' }, tiers: 'nope' }), ['accept'], 'unknown effect ignored → default');
});

test('queue scenarios (routing half): 5 Roses from 5 viewers, 3 Rosas from 3 viewers, two Galaxies', () => {
  // each gift is routed on its own; the overlay's effect queue then plays the MAJOR ones strictly in order
  const roses = ['ann', 'bob', 'cat', 'dan', 'eve'].map(() => R('Rose', 1));
  assert.ok(roses.every((e) => e.length === 1 && e[0] === 'accept'));
  assert.ok(MAJOR.has('accept'), 'accepts queue (never overlap)');
  const rosas = [1, 2, 3].map(() => R('Rosa', 10));
  assert.ok(rosas.every((e) => e[0] === 'nuke' && NUKES.has(e[0])), 'three nukes → a combo in the queue');
  assert.deepEqual([R('Galaxy', 1000), R('Galaxy', 1000)], [['galaxyNuke'], ['galaxyNuke']]);
  // small 1-coin gags are NOT major: they may overlap
  for (const e of ['gg', 'tiktokSpin', 'iceCream', 'hearts', 'boost']) assert.ok(!MAJOR.has(e), e);
});

test('every effect id the router can produce has an implementation in gifts.js', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'gifts.js'), 'utf8');
  for (const e of EFFECTS) assert.match(src, new RegExp(`\\bfx_${e}\\s*\\(`), `fx_${e} missing`);
});

test('the help line is built from the config and never lies', () => {
  assert.deepEqual(helpLine(CFG), ["🌹 ROSE = YOU'RE ACCEPTED", '5 COINS = MONEY RAIN', '10 COINS = NUKE 💣']);
  const cfg = { ...CFG, tiers: [{ min: 1, max: 19, effect: 'boost' }, { min: 20, max: 49, effect: 'moneyRain' }, { min: 50, effect: 'nuke' }] };
  assert.deepEqual(helpLine(cfg).slice(1), ['20 COINS = MONEY RAIN', '50 COINS = NUKE 💣']);
});

test('config.json gifts section matches the documented defaults', () => {
  const m = nameMap(CFG.byName), d = nameMap(DEFAULT_GIFT_ROUTES.byName);
  for (const [k, v] of d) assert.equal(m.get(k), v, k);
  assert.equal(CFG.escalate, true);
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
  assert.deepEqual(routeGift(CFG, gifts[0].gift).effects, ['accept', 'nuke'], 'a real 10-Rose streak = ACCEPT + NUKE');
  state.tiktok.connected = false; state.tiktok.enabled = false;
});

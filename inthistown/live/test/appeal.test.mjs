// The "appeal" upgrade (Dec 2026): Rose +1, Rosa skips the queue, gate outcomes, the read-everything speech queue,
// Gus's "In this town…" answers, the guest cousin, config defaults and live-mode honesty.
//
//   node --test test/appeal.test.mjs        (also part of `npm test`)
//
// Pure modules only (no DOM / three.js). The scene-brightness-after-the-nuke check needs a browser: see
// test/nuke_brightness.mjs (`npm run qa:nuke`).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { roseBump, rosaFront, priorityInsertIndex, pickOutcome, verdictLine, gateCanCall, STAMP_FOR } from '../public/game/linequeue.js';
import { SpeechQueue, PRIO, cutWords, mergedThanks } from '../public/game/speechqueue.js';
import { inThisTown, guestLine, makeGuestPicker, shortWords, react, GUEST_NAME } from '../public/game/brain.js';
import { checkOutput } from '../public/game/safety.js';
import { normalize, DEFAULTS } from '../public/game/config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const line = (...names) => names.map((n) => ({ id: n, display: n }));
const names = (q) => q.map((v) => v.id).join(',');
const seq = (vals) => { let i = 0; return () => vals[i++ % vals.length]; };
const words = (s) => String(s).trim().split(/\s+/).filter(Boolean).length;

// ── the line ─────────────────────────────────────────────────────────────────────────────────────────────────────
test('Rose: +1 moves the sender up exactly one place', () => {
  const q = line('a', 'b', 'c', 'd', 'e');
  assert.deepEqual(roseBump(q, q[3], 1), { from: 3, to: 2 });
  assert.equal(names(q), 'a,b,d,c,e');
  roseBump(q, q[0], 1);
  assert.equal(names(q), 'a,b,d,c,e', 'already first: stays');
  roseBump(q, q.find((v) => v.id === 'e'), 3);
  assert.equal(names(q), 'a,e,b,d,c', 'a 3-Rose streak = 3 places');
  assert.deepEqual(roseBump(q, { id: 'zzz' }, 1), { from: -1, to: -1 }, 'not in line: nothing happens');
});

test('Rose never jumps over Rosa / VIP people at the front', () => {
  const q = line('r1', 'r2', 'a', 'b');
  q[0].skipAt = 1; q[1].vip = true;
  roseBump(q, q[3], 10);
  assert.equal(names(q), 'r1,r2,b,a');
  assert.equal(priorityInsertIndex(q), 2);
});

test('Rosa: the sender goes straight to the front', () => {
  const q = line('a', 'b', 'c', 'd');
  const d = q[3];
  assert.equal(rosaFront(q, d, 100), 0);
  assert.equal(names(q), 'd,a,b,c');
  assert.equal(d.skipAt, 100);
});

test('several Rosas keep their arrival order', () => {
  const q = line('a', 'b', 'c', 'd', 'e');
  const [, b, , d, e] = q;
  rosaFront(q, e, 100);
  rosaFront(q, b, 200);
  rosaFront(q, d, 300);
  assert.equal(names(q), 'e,b,d,a,c', 'first Rosa first, then the next ones behind');
  // a Rose afterwards cannot pass the Rosa senders
  roseBump(q, q.find((v) => v.id === 'c'), 9);
  assert.equal(names(q), 'e,b,d,c,a');
  // a newcomer who was not in line yet joins the Rosa group at its back
  const z = { id: 'z' };
  rosaFront(q, z, 400);
  assert.equal(names(q), 'e,b,d,z,c,a');
});

test('outcomes: accept / deny / jail / ko', () => {
  assert.equal(pickOutcome({ base: 'accept', censored: true }), 'accept', 'an accept is never turned into jail');
  assert.equal(pickOutcome({ base: 'vip' }), 'accept');
  assert.equal(pickOutcome({ base: 'deny', censored: true, rnd: 0.9 }), 'jail', 'rude comment = jail');
  assert.equal(pickOutcome({ base: 'deny', mood: 'angry', rnd: 0.9 }), 'jail');
  assert.equal(pickOutcome({ base: 'deny', censored: true, rnd: 0.9, cfg: { jail: false } }), 'deny', 'jail can be switched off');
  assert.equal(pickOutcome({ base: 'deny', rnd: 0.05 }), 'ko', 'koChance 0.15 by default');
  assert.equal(pickOutcome({ base: 'deny', rnd: 0.5 }), 'deny', 'otherwise the launcher');
  assert.equal(pickOutcome({ base: 'deny', rnd: 0.05, cfg: { koChance: 0 } }), 'deny');
  assert.equal(pickOutcome({ base: 'deny', censored: true, host: true, rnd: 0.01 }), 'deny', 'the host DENY button is a plain deny');
  for (const o of ['accept', 'deny', 'jail', 'ko']) assert.ok(STAMP_FOR[o], o);
});

test('verdict lines are short and kid-readable', () => {
  assert.equal(verdictLine('accept', { name: 'Kayla', role: 'Goose Inspector' }), 'Kayla — ACCEPTED as Goose Inspector!');
  assert.equal(verdictLine('deny'), 'DENIED! Bounce!');
  assert.equal(verdictLine('jail', { name: 'Kayla' }), 'Kayla, straight to JAIL!');
  for (const o of ['accept', 'deny', 'jail', 'ko', 'vip']) {
    const s = verdictLine(o, { name: 'Sam', role: 'Snack Mayor', guest: o === 'accept' });
    assert.ok(words(s) <= 10, s); assert.ok(checkOutput(s).ok, s);
  }
});

// ── speech queue: read everything, most important first, never pile up ─────────────────────────────────────────
function fakeVoice() {
  const said = [];
  let release = null;
  const speak = (item) => new Promise((r) => { said.push(item.text); release = r; });
  return { said, speak, next: () => { const r = release; release = null; if (r) r(); return new Promise((ok) => setTimeout(ok, 0)); } };
}

test('speech queue: verdict > reply > comment > thanks', async () => {
  const V = fakeVoice(), Q = new SpeechQueue(V.speak, { maxPending: 6 });
  Q.say('first line', { prio: 'comment' });          // starts speaking at once
  Q.say('thanks Ana', { prio: 'thanks' });
  Q.say('a comment', { prio: 'comment' });
  Q.say('In this town, geese are fine.', { prio: 'reply' });
  Q.say('ACCEPTED!', { prio: 'verdict' });
  for (let i = 0; i < 5; i++) await V.next();
  assert.deepEqual(V.said, ['first line', 'ACCEPTED!', 'In this town, geese are fine.', 'a comment', 'thanks Ana']);
  assert.ok(PRIO.verdict > PRIO.reply && PRIO.reply > PRIO.comment && PRIO.comment > PRIO.thanks);
});

test('speech queue: one turn\'s lines queued while busy play in order (comment → Gus → verdict), turns by priority', async () => {
  const V = fakeVoice(), Q = new SpeechQueue(V.speak, { maxPending: 8 });
  Q.say('Thanks Ana, Ben and Cy for the Roses!', { prio: 'thanks' });     // playing now
  Q.say('Kayla says: can I bring my goose', { prio: 'comment', group: 't1' });
  Q.say('In this town, geese are the mayor.', { prio: 'reply', group: 't1' });
  Q.say('Kayla — ACCEPTED as Goose Ambassador!', { prio: 'verdict', group: 't1' });
  Q.say('a stray thank-you', { prio: 'thanks' });
  for (let i = 0; i < 5; i++) await V.next();
  assert.deepEqual(V.said, ['Thanks Ana, Ben and Cy for the Roses!', 'Kayla says: can I bring my goose',
    'In this town, geese are the mayor.', 'Kayla — ACCEPTED as Goose Ambassador!', 'a stray thank-you']);
});

test('speech queue: a turn\'s comment is kept as long as its verdict would be (not dropped as a stale comment)', async () => {
  let now = 0;
  const V = fakeVoice(), Q = new SpeechQueue(V.speak, { now: () => now });
  Q.say('busy line', { prio: 'verdict' });
  Q.say('Kayla says: hi', { prio: 'comment', group: 't9' });
  Q.say('DENIED!', { prio: 'verdict', group: 't9' });
  now = 13000;                                                            // > comment stale (12 s), < verdict stale (18 s)
  for (let i = 0; i < 3; i++) await V.next();
  assert.deepEqual(V.said, ['busy line', 'Kayla says: hi', 'DENIED!']);
});

test('speech queue: over maxPending the least important / oldest are dropped — never a viewer comment, never the verdict', async () => {
  const V = fakeVoice(), Q = new SpeechQueue(V.speak, { maxPending: 3 });
  Q.say('speaking now', { prio: 'comment' });
  const dropped = [];
  for (let i = 0; i < 4; i++) Q.say(`reply ${i}`, { prio: 'reply' }).then((ok) => { if (!ok) dropped.push(i); });
  const verdict = Q.say('DENIED!', { prio: 'verdict' });
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(Q.pending <= 3, `pending ${Q.pending}`);
  assert.deepEqual(dropped, [0, 1], 'the two oldest replies were dropped');
  for (let i = 0; i < 4; i++) await V.next();
  assert.equal(await verdict, true);
  assert.equal(V.said[1], 'DENIED!');
  // NUMBER ONE RULE: a viewer's comment at the gate is protected — never the victim, never deduped, never stale
  let now = 0;
  const V2 = fakeVoice(), Q2 = new SpeechQueue(V2.speak, { maxPending: 2, now: () => now });
  Q2.say('Gus is talking', { prio: 'reply' });
  const kept = [];
  for (let i = 0; i < 4; i++) Q2.say('same words', { prio: 'comment' }).then((ok) => kept.push(ok));
  Q2.say('thanks', { prio: 'thanks' });
  assert.equal(Q2.items.filter((x) => x.text === 'same words').length, 4, 'all four comments wait (no dedup, no drop)');
  now = 120_000;
  for (let i = 0; i < 6; i++) await V2.next();
  assert.deepEqual(kept, [true, true, true, true], 'every comment was read, even minutes late');
  assert.ok(!V2.said.includes('thanks'), 'a thank-you is what gets dropped');
});

test('speech queue: thank-yous merge, duplicates are said once, stale lines are skipped', async () => {
  let now = 0;
  const V = fakeVoice(), Q = new SpeechQueue(V.speak, { now: () => now });
  Q.say('busy', { prio: 'verdict' });
  Q.say('Thank you for the gift, Ana!', { prio: 'thanks', merge: { key: 'Rose', name: 'Ana' } });
  Q.say('x', { prio: 'thanks', merge: { key: 'Rose', name: 'Ben' } });
  Q.say('x', { prio: 'thanks', merge: { key: 'Rose', name: 'Cy' } });
  Q.say('same', { prio: 'reply' }); Q.say('same', { prio: 'reply' });
  assert.equal(Q.pending, 2, 'three thank-yous became one line, the duplicate reply is said once');
  assert.ok(Q.items.some((x) => x.text === 'Thank you for the gifts, Ana, Ben and Cy!'), 'merged, and the gift item is never named');
  now = 60_000;                                       // a minute later everything waiting is stale
  Q.say('fresh verdict', { prio: 'verdict' });
  for (let i = 0; i < 4; i++) await V.next();
  assert.deepEqual(V.said, ['busy', 'fresh verdict'], 'stale lines are skipped, not read late');
  assert.equal(mergedThanks(['a', 'b', 'c', 'd', 'e'], 'Rosa'), 'Thank you for the gifts, a, b, c and 2 more!');
  assert.ok(cutWords('word '.repeat(80), 40).length <= 41);
});

// ── Gus's answer always starts "In this town…" ─────────────────────────────────────────────────────────────────
const COMMENTS = ['can I bring my pet goose', 'pineapple on pizza is the best', 'hi', '', '😎😎😎', 'I have lots of snacks',
  'please let me in im so tired', 'what is this', 'i am the mayor now', 'aaaaaaaaaaaaaaa', 'my cat can dance', 'GG'];

test('every Gus answer starts with "In this town", is <= 18 words and passes the output filter', () => {
  for (const text of COMMENTS) {
    for (let k = 0; k < 4; k++) {
      const r = react({ text, name: 'Kayla' }, { rng: seq([0.1 * k, 0.37, 0.71, 0.93]) });
      const a = inThisTown(r.reason || r.reaction, { verdict: r.verdict });
      assert.match(a, /^In this town, /, a);
      assert.ok(words(a) <= 18, `${words(a)} words: ${a}`);
      assert.ok(checkOutput(a).ok, a);
    }
  }
});

test('inThisTown never doubles the prefix, never passes through unsafe text', () => {
  assert.equal(inThisTown('In this town, geese are VIPs.'), 'In this town, geese are VIPs.');
  assert.equal(inThisTown('in this town… snacks are money!'), 'In this town, snacks are money!');
  assert.match(inThisTown(''), /^In this town, /);
  const nasty = inThisTown('you are a stupid idiot, go die', { verdict: 'deny' });
  assert.match(nasty, /^In this town, /); assert.ok(checkOutput(nasty).ok, nasty); assert.ok(!/idiot|die\b/i.test(nasty), nasty);
  const long = inThisTown('word '.repeat(60));
  assert.ok(words(long) <= 18);
  assert.ok(words(shortWords('one two three. four five six seven eight', 5)) <= 5);
});

test('the guest cousin: original name, "Ina dis town", clean, about 1 in 8, never twice in a row', () => {
  assert.equal(GUEST_NAME, 'Cousin Dez');
  for (const o of ['accept', 'deny', 'jail', 'ko']) for (let i = 0; i < 12; i++) {
    const s = guestLine(o, { rng: () => i / 12 });
    assert.match(s, /^Ina dis town, /, s);
    assert.ok(words(s) <= 18, s); assert.ok(checkOutput(s).ok, s);
    assert.ok(!/\b(damn|hell|bloodclaat|rass|bumbo|shit|fuck)\b/i.test(s), s);
  }
  let x = 0; const lcg = () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
  const pick = makeGuestPicker({ every: 8 }, lcg);
  let hits = 0, prev = false;
  for (let i = 0; i < 4000; i++) { const h = pick(); if (h) { hits++; assert.ok(!prev, 'twice in a row'); } prev = h; }
  assert.ok(hits > 4000 / 9 && hits < 4000 / 7, `${hits} guest turns in 4000 (every 8 → ~500)`);
  // never two in a row, and never a clump: at most 2 guests in any 8 consecutive turns
  const seq = []; const p2 = makeGuestPicker({ every: 8 }, Math.random);
  for (let i = 0; i < 2000; i++) seq.push(p2());
  for (let i = 0; i + 8 <= seq.length; i++) assert.ok(seq.slice(i, i + 8).filter(Boolean).length <= 2, 'clumped guests');
  for (let i = 1; i < seq.length; i++) assert.ok(!(seq[i] && seq[i - 1]), 'twice in a row');
  // configurable: every 4 → ~1 in 4
  const p4 = makeGuestPicker({ every: 4 }, lcg); let h4 = 0; for (let i = 0; i < 4000; i++) if (p4()) h4++;
  assert.ok(h4 > 4000 / 4.6 && h4 < 4000 / 3.5, `${h4} for every 4`);
  assert.equal(makeGuestPicker({ enabled: false }, () => 0)(), false);
  const always = makeGuestPicker({ every: 1 }, () => 0);
  assert.deepEqual([always(), always(), always()], [true, false, true]);
});

// ── config defaults + normalize ────────────────────────────────────────────────────────────────────────────────
test('new settings have defaults and are cleaned by normalize', () => {
  assert.equal(DEFAULTS.gifts.roseSteps, 1);
  assert.equal(DEFAULTS.gifts.danceSeconds, 6);
  assert.deepEqual(DEFAULTS.verdicts, { jail: true, koChance: 0.15, rosaAlwaysIn: true });
  assert.equal(DEFAULTS.camera.cinematic, true);
  assert.equal(DEFAULTS.ai.guest.every, 8);
  assert.equal(DEFAULTS.timings.maxQueueShown, 6);
  assert.equal(DEFAULTS.world.time, 'day');
  const n = normalize({ gifts: { roseSteps: 99, danceSeconds: 'x', galaxy: { statue: true } }, verdicts: { koChance: 7, jail: false },
    camera: false, world: { time: 'midnight' }, ai: { guest: { every: 1, voice: 'Zira' } } });
  assert.equal(n.gifts.roseSteps, 10);
  assert.equal(n.gifts.danceSeconds, 6);
  assert.equal(n.gifts.galaxy.statue, true);
  assert.equal(n.verdicts.koChance, 1); assert.equal(n.verdicts.jail, false);
  assert.equal(n.camera.cinematic, false);
  assert.equal(n.world?.time, undefined);
  assert.equal(n.ai.guest.every, 2); assert.equal(n.ai.guest.voice, 'Zira');
  // config.json carries every new section
  const cfg = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'config.json'), 'utf8'));
  for (const k of ['verdicts', 'camera']) assert.ok(cfg[k], k);
  assert.ok(cfg.ai.guest && cfg.tts.maxPending && cfg.spectacles.gagChance !== undefined);
});

// ── live-mode honesty (source checks: the browser parts can't run in node) ────────────────────────────────────
test('live honesty: goal / thanks only from real gifts, inject refused in live, DEMO badge kept', () => {
  const game = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'game.js'), 'utf8');
  const main = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'main.js'), 'utf8');
  assert.match(game, /if \(!job\.host && isRose\) this\.goal\(/, 'host tests never move the Rose goal');
  const gifts = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'gifts.js'), 'utf8');
  assert.match(gifts, /if \(!m\.host && !route\.effects\.includes\('skipLine'\)\) this\.g\.narrator\?\.thank\?\.\(/, 'host tests never say thank you');
  assert.match(main + game, /inject[\s\S]{0,400}live/, 'the test hook refuses in live mode');
  const html = fs.readFileSync(path.join(HERE, '..', 'public', 'index.html'), 'utf8');
  assert.match(html + game + main, /DEMO/, 'DEMO badge');
  // no TikTok gift images are downloaded or hotlinked
  for (const f of ['hud.js', 'gifts.js', 'ceremony.js', 'game.js']) {
    const src = fs.readFileSync(path.join(HERE, '..', 'public', 'game', f), 'utf8');
    assert.ok(!/tiktokcdn|p16-webcast|webcast\..*\.(png|webp)/i.test(src), `${f} hotlinks a TikTok gift image`);
  }
});

// ── gate scheduler liveness: a steady trickle of Rosas must never freeze the gate ──────────────────────────────────
test('gate scheduler: Rosas every 4 s for 60 s still produce gate turns, and Rosa senders reach the gate', () => {
  const dt = 0.05, TURN = 7.5, GAP = 2.5;
  const queue = line('a', 'b', 'c', 'd', 'e', 'f');
  let clock = 0, current = null, nextCallAt = 0, lastTurnEnd = -99, turns = 0, rosaTurns = 0;
  const jobs = [];
  let job = null;                                                          // the Rosa being processed (banner + arrival)
  let n = 0, idle = 0, maxIdle = 0;
  for (; clock < 60; clock += dt) {
    if (Math.abs((clock % 4)) < dt / 2 || (clock % 4) > 4 - dt / 2) { const v = { id: `rosa${++n}`, display: `rosa${n}` }; queue.push(v); jobs.push({ v, at: clock }); }
    // runRosas: one job at a time — SKIPPED THE QUEUE banner (1.2-2.2 s) + arrival (≤ 4 s), sender onStage meanwhile
    if (!job && jobs.length) { job = jobs.shift(); const fast = jobs.length >= 1; rosaFront(queue, job.v, clock); job.v.onStage = true; job.until = clock + (fast ? 1.2 : 2.2) + 4; }
    if (job && clock >= job.until) { job.v.onStage = false; job = null; }
    if (current && clock >= current.until) { current = null; lastTurnEnd = clock; }
    if (gateCanCall({ current, paused: false, queue, clock, nextCallAt, lastTurnEnd })) {
      const v = queue.shift(); turns++;
      if (v.skipAt) rosaTurns++;
      current = { v, until: clock + TURN }; nextCallAt = clock + GAP;
    }
    idle = !current && queue.length ? idle + dt : 0; maxIdle = Math.max(maxIdle, idle);
  }
  assert.ok(turns >= 6, `only ${turns} gate turns in 60 s`);
  assert.ok(rosaTurns >= 5, `only ${rosaTurns} Rosa senders reached the gate`);
  assert.ok(maxIdle < 7, `the gate stood idle for ${maxIdle.toFixed(1)} s with people waiting (at most one arrival)`);
});

test('gate scheduler: the person who would be called next being mid-arrival holds the gate; one further back does not', () => {
  const q = line('a', 'b');
  const base = { queue: q, clock: 10, nextCallAt: 0, lastTurnEnd: 0 };
  assert.equal(gateCanCall(base), true);
  q[1].onStage = true;
  assert.equal(gateCanCall(base), true, 'a Rosa arriving behind the next person does not freeze the gate');
  assert.equal(gateCanCall({ ...base, pairMode: true }), false, 'old pair mode: the partner may be next too');
  q[0].onStage = true;
  assert.equal(gateCanCall(base), false);
  assert.equal(gateCanCall({ ...base, queue: [] }), false);
  assert.equal(gateCanCall({ queue: line('x'), clock: 10, lastTurnEnd: 9.5 }), false, 'a 1 s breather after each turn');
  assert.equal(gateCanCall({ queue: line('x'), clock: 10, current: {} }), false);
  assert.equal(gateCanCall({ queue: line('x'), clock: 10, giftHolds: true }), false);
});

// ── SIMPLE by default (the streamer: "the main things only") ───────────────────────────────────────────────────
test('simple HUD: extra panels OFF by default (DEFAULTS + config.json), card moves up, all still switchable', async () => {
  globalThis.location ||= { search: '' };
  const { applyConfig, placeHud } = await import('../public/game/config.js');
  const cfgJson = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'config.json'), 'utf8'));
  for (const c of [applyConfig({}), applyConfig(cfgJson)]) {
    const H = c.hud;
    for (const k of ['showGiftBar', 'showCounters', 'showStatus', 'waitingChip', 'lineNames', 'rosaBanner', 'comingIn', 'bigThanks', 'shareBanner'])
      assert.equal(H[k], false, `hud.${k} off by default`);
    assert.equal(H.goal.enabled, false, 'community goal off');
    for (const k of ['rush', 'rule', 'rose', 'skip', 'party']) assert.equal(H.chips[k], false, `chip ${k} off`);
    assert.equal(c.ceremony.speakerTags, false);
    assert.equal(c.ai.blurts.enabled, false, 'no blurts: one thing talking at a time');
    assert.equal(c.ai.giftLines, false);
    assert.equal(c.ai.maxWords, 12);
    assert.equal(H.cardTop, 190, 'card sits right under TikTok\'s top bar');
    assert.ok(H.mentionTop > H.cardTop + 356 && H.mentionTop < 700, 'gift pop just under the card');
    assert.ok(H.enabled && c.ceremony.focusZoom !== false && c.tts.readComments, 'card, captions and read-out stay ON');
  }
  // switching extras back on (README "Turning extra panels back on")
  const on = applyConfig({ hud: { showGiftBar: true, showCounters: true, goal: true, chips: true } });
  assert.equal(on.hud.showGiftBar, true); assert.equal(on.hud.goal.enabled, true); assert.equal(on.hud.chips.rush, true);
  assert.equal(on.hud.cardTop, 362, 'card goes back under the gift bar');
  assert.equal(applyConfig({ hud: { cardTop: 250 } }).hud.cardTop, 250, 'an explicit cardTop wins');
  assert.equal(placeHud({ hud: { cardTop: null }, ceremony: {} }).hud.cardTop, 190);
});

test('Gus: every built-in town line is ONE short "In this town, …" answer (<= 12 words)', () => {
  const src = fs.readFileSync(path.join(HERE, '..', 'public', 'game', 'brain.js'), 'utf8');
  const lines = [...src.matchAll(/'((?:\?\w+ )?In this town[^'\\]*(?:\\.[^'\\]*)*)'/g)].map((m) => m[1].replace(/\\'/g, "'").replace(/^\?\w+ /, ''));
  assert.ok(lines.length > 100, 'found the templates');
  for (const l of lines) {
    const a = inThisTown(l.replace(/\{\w+\}/g, 'pizza'), { verdict: 'deny' });
    assert.match(a, /^In this town, /, a);
    assert.ok(words(a) <= 12, `${words(a)} words: ${a}`);
  }
  // long engine replies: first sentence kept when it fits, a single long sentence is never cut mid-thought
  assert.equal(inThisTown('In this town, geese run the bakery. Also the mayor is a goose and he is very tall.'), 'In this town, geese run the bakery.');
  for (const text of COMMENTS) for (let k = 0; k < 4; k++) {
    const r = react({ text, name: 'Kayla' }, { rng: seq([0.1 * k, 0.37, 0.71, 0.93]) });
    const a = inThisTown(r.reason || r.reaction, { verdict: r.verdict });
    assert.match(a, /^In this town, /); assert.ok(words(a) <= 18, a);
  }
  const claude = fs.readFileSync(path.join(HERE, '..', 'ai', 'claude.js'), 'utf8');
  assert.match(claude, /ALWAYS starts with "In this town"[^\n]*at most 12 words/, 'the AI prompt asks for one short line');
});

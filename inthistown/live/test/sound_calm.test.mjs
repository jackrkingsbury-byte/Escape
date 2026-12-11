// Calm sound + "only the main parts are spoken" (the streamer's feedback after the Windows test):
//   gift thanks never name the gift and merge names · the verdict is inside Gus's line (no separate call-out) ·
//   a full 150+ character comment is spoken and shown untruncated (after the safety filter) · the speech queue never
//   overlaps and drops low-priority lines under load · HUSS is rate-limited · effects never pile up.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SpeechQueue, GiftThanks, mergedThanks } from '../public/game/speechqueue.js';
import { Sound, SPEAK_DEFAULTS, speakOn, pickLightVoice, SOUND_DEFAULTS } from '../public/game/audio.js';
import { withVerdict, inThisTown, guestLine } from '../public/game/brain.js';
import { gateComment } from '../public/game/safety.js';
import { DEFAULTS } from '../public/game/config.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(HERE, '..', 'public', 'game', f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 1. gift thanks ────────────────────────────────────────────────────────────────────────────────────────────────
test('gift thanks: exactly "Thank you for the gift, <name>!", never the gift item, names merged', () => {
  assert.equal(mergedThanks(['Ava']), 'Thank you for the gift, Ava!');
  assert.equal(mergedThanks(['Ava', 'Ben']), 'Thank you for the gifts, Ava and Ben!');
  assert.equal(mergedThanks(['Ava', 'Ben', 'Cy']), 'Thank you for the gifts, Ava, Ben and Cy!');
  assert.equal(mergedThanks(['Ava', 'Ben', 'Cy', 'Dee', 'Eli']), 'Thank you for the gifts, Ava, Ben, Cy and 2 more!');
  assert.equal(mergedThanks(['Ava'], 'Galaxy'), 'Thank you for the gift, Ava!', 'the old gift argument is ignored');
  for (const gift of ['Rose', 'Rosa', 'Galaxy', 'Money Gun', 'Sunglasses', 'Hand Heart']) {
    assert.ok(!new RegExp(gift, 'i').test(mergedThanks(['Ava', 'Ben'], gift)), `never names "${gift}"`);
  }
  // nowhere in the overlay is a spoken thank-you built from the gift's name any more
  for (const f of ['game.js', 'gifts.js', 'gatekeeper.js']) {
    const src = SRC(f);
    assert.ok(!/narrator\.say\(`Thanks for the \$\{/.test(src), `${f} still says "Thanks for the <gift>"`);
    assert.ok(!/say\(`Thanks for the (Rosa|Rose|gift, \$\{nm\}! VIP)/.test(src), `${f} has an old thank-you line`);
  }
});

test('gift thanks: merged, max one per gifter per 10 s, only when calm (waits ≤ 15 s, then dropped), never under spam', () => {
  let now = 0, busy = false; const said = []; const timers = [];
  const T = new GiftThanks((l) => said.push(l), { now: () => now, gapSec: 0, isBusy: () => busy, schedule: (fn) => timers.push(fn) });
  assert.equal(T.add('Ava'), true);
  assert.equal(T.add('Ben'), true);
  assert.equal(T.add('ava'), false, 'the same gifter twice in one merge window is one name');
  timers.shift()();
  assert.deepEqual(said, ['Thank you for the gifts, Ava and Ben!']);
  now = 4000;                                     // Ava sends another Rose 4 s later: no second thank-you
  assert.equal(T.add('Ava'), false);
  now = 10_500;                                   // after 10 s she may be thanked again
  assert.equal(T.add('Ava'), true); timers.shift()();
  assert.equal(said.at(-1), 'Thank you for the gift, Ava!');
  // while anyone speaks the thanks WAIT for a calm moment (retry every second) — up to 15 s, then they are dropped
  now = 30_000; busy = true;
  T.add('Cy'); T.add('Dee'); timers.shift()();
  assert.equal(said.length, 2, 'nothing said while busy');
  assert.equal(timers.length, 1, 'retries in a second');
  now = 36_000; timers.shift()(); assert.equal(said.length, 2);
  busy = false; now = 37_000; timers.shift()();
  assert.equal(said.at(-1), 'Thank you for the gifts, Cy and Dee!', 'said once it got calm');
  busy = true; now = 60_000; T.add('Eli'); timers.shift()();
  now = 75_500; timers.shift()();
  assert.equal(T.dropped, 1, 'still busy after 15 s: dropped, never read late');
  // …and not counted as thanked: a later gift from Eli is thanked when it's calm
  busy = false; now = 80_000; assert.equal(T.add('Eli'), true); timers.shift()();
  assert.equal(said.at(-1), 'Thank you for the gift, Eli!');
  // gift SPAM (6+ gifts in 10 s): no spoken thanks at all (the bottom notes say it)
  const S2 = []; const tm = []; let t2 = 0;
  const T2 = new GiftThanks((l) => S2.push(l), { now: () => t2, gapSec: 0, schedule: (fn) => tm.push(fn) });
  for (let i = 0; i < 8; i++) { t2 += 300; T2.add('spammer' + i); }
  while (tm.length) tm.shift()();
  assert.deepEqual(S2, [], 'nothing spoken under spam');
});

// ── 2. the verdict is part of Gus's line ───────────────────────────────────────────────────────────────────────────
test('the verdict is INSIDE Gus\'s answer: "…Access denied!" / "…Welcome to the town!" / "…Straight to jail!"', () => {
  const line = inThisTown("we don't do that.", { verdict: 'deny' });
  assert.equal(withVerdict(line, 'deny'), "In this town, we don't do that. Access denied!");
  assert.equal(withVerdict(line, 'ko'), "In this town, we don't do that. Access denied!");
  assert.equal(withVerdict('In this town, rude words get a time out', 'jail'), 'In this town, rude words get a time out. Straight to jail!');
  for (let i = 0; i < 20; i++) {
    const a = withVerdict('In this town, geese are the mayor.', 'accept');
    assert.match(a, /^In this town, geese are the mayor\. (Welcome to the town!|You're in!)$/);
  }
  assert.match(withVerdict('In this town, gifts are golden tickets.', 'vip'), /Welcome to the town!$/);
  // a verdict the line already ends with (Claude wrote one, a cut left "Access") is replaced, never doubled / contradicted
  assert.equal(withVerdict('In this town, milk goes second. Access denied!', 'deny'), 'In this town, milk goes second. Access denied!');
  assert.equal(withVerdict('In this town, milk goes second. Access', 'deny'), 'In this town, milk goes second. Access denied!');
  assert.equal(withVerdict('In this town, a Rosa opens every door. Come on in!', 'accept', { rng: () => 0 }), 'In this town, a Rosa opens every door. Welcome to the town!');
  assert.equal(withVerdict("In this town, we say hi. You're in!", 'deny'), 'In this town, we say hi. Access denied!', 'a contradicting tail is swapped');
  // Cousin Dez keeps his own line, the verdict at the end too
  const g = withVerdict(guestLine('deny', { rng: () => 0 }), 'deny', { guest: true });
  assert.match(g, /^Ina dis town, .*Access denied!$/);
  assert.match(withVerdict(guestLine('accept', { rng: () => 0 }), 'accept', { guest: true }), /Yuh in!$/);
  // every answer still starts with "In this town" and stays short
  for (const o of ['accept', 'deny', 'jail', 'ko', 'vip']) {
    const a = withVerdict(inThisTown('pineapple pizza people sleep outside', { verdict: o === 'accept' || o === 'vip' ? 'accept' : 'deny' }), o);
    assert.match(a, /^In this town, /);
    assert.ok(a.split(' ').length <= 18, a);
    assert.equal((a.match(/Access denied|Welcome to the town|You're in|Straight to jail/g) || []).length, 1, `one verdict in "${a}"`);
  }
});

test('no separate verdict announcement: off by default, and game.js puts the verdict into Gus\'s answer', () => {
  assert.equal(SPEAK_DEFAULTS.verdict, false);
  assert.equal(speakOn({ tts: {} }, 'verdict'), false);
  assert.equal(speakOn({ tts: { speak: { verdict: true } } }, 'verdict'), true, 'still configurable back on');
  const game = SRC('game.js');
  assert.match(game, /answer = withVerdict\(answer,/, 'Gus\'s answer gets the verdict');
  // the old call-out (verdictLine said by the narrator) now only runs behind tts.speak.verdict
  const i = game.indexOf('const vline = verdictLine(');
  assert.ok(i > 0);
  assert.match(game.slice(Math.max(0, i - 220), i), /if \(speakOn\(this\.cfg, 'verdict'\)\)/);
  // the Claude prompt asks for the verdict at the end of the same line
  const claude = fs.readFileSync(path.join(HERE, '..', 'ai', 'claude.js'), 'utf8');
  assert.match(claude, /end it with "Welcome to the town!" or "You're in!" when you accept, and with "Access denied!" when you deny/);
});

test('only the main parts are spoken by default; the rest is configurable back on', () => {
  for (const k of ['comments', 'gus']) assert.equal(speakOn({ tts: {} }, k), true, k);
  // gifts are never spoken by default (the pop-up sign mid-screen shows them; the voice stays on the comment / Gus)
  for (const k of ['thanks', 'rosa', 'verdict', 'banners', 'jail', 'status', 'censored', 'roles', 'whatever']) assert.equal(speakOn({ tts: {} }, k), false, k);
  assert.equal(speakOn({ tts: { speak: { banners: true } } }, 'banners'), true);
  assert.equal(speakOn({ tts: { speak: { thanks: true } } }, 'thanks'), true, 'thank-yous can be switched back on');
  assert.equal(speakOn({ tts: { thanks: false, speak: { thanks: true } } }, 'thanks'), false);
  assert.deepEqual(DEFAULTS.tts.speak, { comments: true, gus: true, thanks: false, rosa: false, verdict: false, banners: false, jail: false, status: false, censored: false });
  const json = JSON.parse(fs.readFileSync(path.join(HERE, '..', 'config.json'), 'utf8'));
  assert.equal(json.tts.speak.thanks, false, 'config.json: no spoken gift thank-you');
  assert.equal(json.tts.speak.rosa, false, 'config.json: no Rosa cut-in');
  assert.equal(json.hud.giftPop, true, 'config.json: every gift is the pop-up sign');
  // every other narrator line in the overlay goes through announce(kind) (muted by default), none through say()
  for (const f of ['game.js', 'gifts.js']) {
    const src = SRC(f);
    const said = [...src.matchAll(/narrator\.say\(([^\n]{0,60})/g)].map((m) => m[1]);
    const allowed = said.filter((x) => /^(sayLine|text|vline|gc\.speech)\b/.test(x));
    assert.deepEqual(said.filter((x) => !allowed.includes(x)), [], `${f}: un-gated narrator lines`);
  }
});

// ── 3. the full message ──────────────────────────────────────────────────────────────────────────────────────────
const LONG = 'okay so my grandma said if I ask nicely the gatekeeper lets me in, and I brought my pet goose Gerald, three snacks, a tiny umbrella and a song about pigeons';
test('a 150+ character comment is shown and spoken IN FULL (after the safety filter), never cut with "…"', () => {
  assert.ok(LONG.length >= 150, `${LONG.length} chars`);
  const game = SRC('game.js');
  const m = game.match(/gateComment\(said, \{ max: (\d+), maxSpeech: (\d+)/);
  assert.ok(m && +m[1] >= 200 && +m[2] >= 200, 'game.js lets at least 200 characters through');
  const gc = gateComment(LONG, { max: +m[1], maxSpeech: +m[2] });
  assert.equal(gc.hidden, false);
  assert.equal(gc.display, LONG, 'the card / captions get every word');
  assert.equal(gc.speech, LONG, 'the voice gets every word');
  assert.ok(!/…/.test(gc.display + gc.speech));
  // the speech queue speaks it untruncated
  const said = [];
  const Q = new SpeechQueue(async (it) => { said.push(it.text); });
  Q.say(gc.speech, { prio: 'comment' });
  assert.equal(said[0], LONG);
  // the safety filter still runs on the full text: personal info masked, links hidden, never read out
  const risky = LONG + ' call me at 555-123-4567 or add me @kai_2009 at https://evil.example.com';
  const r = gateComment(risky, { max: +m[1], maxSpeech: +m[2] });
  assert.ok(!/555-123-4567|kai_2009|evil\.example/.test(r.display + r.speech), r.display);
  assert.ok(r.speech.startsWith(LONG.slice(0, 120)), 'the rest of the message is kept');
  // NUMBER ONE RULE: rude ones are READ (bad word beeped) and shown (****), then → town jail
  const rude = gateComment('this town is shit and so are you', { max: 300, maxSpeech: 300 });
  assert.equal(rude.hidden, false); assert.equal(rude.rude, true);
  assert.equal(rude.speech, 'this town is beep and so are you');
  assert.equal(rude.display, 'this town is **** and so are you');
  // the card's reason box is never clamped with an ellipsis; long text shrinks to fit (fitMsg)
  const cer = SRC('ceremony.js');
  const css = cer.match(/\.cer-msg \{[^}]*\}/)[0];
  assert.ok(!/line-clamp|text-overflow/.test(css), css);
  assert.match(cer, /const overflow = fitMsg\(msg, quoted\)/);
  assert.ok(DEFAULTS.tts.maxChars >= 200);
});

// ── 4. the speech queue: one voice at a time, low priority dropped under load ─────────────────────────────────────
test('speech queue: never two lines at once; under load the thanks go first, the gate\'s lines stay', async () => {
  let active = 0, maxActive = 0; const said = []; const events = [];
  const Q = new SpeechQueue(async (it) => { active++; maxActive = Math.max(maxActive, active); said.push(it.text); await sleep(5); active--; },
    { maxPending: 4, onEvent: (e) => events.push(e.type) });
  const ps = [];
  ps.push(Q.say('viewer comment', { prio: 'comment', group: 't1' }));
  for (let i = 0; i < 6; i++) ps.push(Q.say(`Thanks for the gift, fan${i}!`, { prio: 'thanks' }));
  ps.push(Q.say('In this town, we don\'t do that. Access denied!', { prio: 'reply', group: 't1' }));
  ps.push(Q.say('next comment', { prio: 'comment', group: 't2' }));
  ps.push(Q.say('In this town, geese rule. Welcome to the town!', { prio: 'reply', group: 't2' }));
  await Promise.all(ps);
  await Q.idle();
  assert.equal(maxActive, 1, 'strictly sequential');
  assert.ok(said.includes('In this town, we don\'t do that. Access denied!'));
  assert.ok(said.includes('In this town, geese rule. Welcome to the town!'));
  assert.ok(said.indexOf('viewer comment') < said.indexOf('In this town, we don\'t do that. Access denied!'), 'comment before Gus');
  const thanks = said.filter((x) => x.startsWith('Thanks'));
  assert.ok(thanks.length <= 1, `low-priority thanks dropped under load (${thanks.length} said)`);
  assert.ok(Q.dropped >= 5);
  // start / end come in pairs and never nest
  let open = 0;
  for (const e of events) { if (e === 'start') { assert.equal(open, 0, 'a line started while another was playing'); open++; } if (e === 'end') open--; }
  assert.equal(events.at(-1), 'idle');
  assert.equal(Q.isBusy, false);
});

// ── 5. HUSS rate limit and calm effects ────────────────────────────────────────────────────────────────────────────
function fakeSound(sound = {}) {
  let now = 100; const log = [];
  globalThis.__ittAudioHook = (e) => log.push(e);
  const S = new Sound({ sound }, { now: () => now });
  return { S, log, at: (t) => { now = t; }, get now() { return now; } };
}

test('HUSS: ONE short huss at most every 20 s, never stacked or repeated in a burst', () => {
  const f = fakeSound();
  assert.equal(SOUND_DEFAULTS.hussEvery, 20);
  assert.equal(SOUND_DEFAULTS.hussStyle, 'one');
  assert.equal(f.S.huss(), true, 'the first accept gets its huss');
  assert.equal(f.S.huss(), false, 'a burst: the second is skipped');
  assert.equal(f.S.hussTriplet(), false, 'the old triplet name is the same limited huss');
  f.at(110); assert.equal(f.S.hussOne(1), false, '10 s later: still no');
  f.at(119.9); assert.equal(f.S.huss(), false);
  f.at(120.1); assert.equal(f.S.huss(), true, 'after 20 s: one more');
  assert.equal(f.S.stats.huss, 2);
  // configurable: hussEvery and off
  const g = fakeSound({ hussEvery: 5 });
  assert.equal(g.S.huss(), true); g.at(104); assert.equal(g.S.huss(), false); g.at(105.5); assert.equal(g.S.huss(), true);
  const off = fakeSound({ huss: false });
  assert.equal(off.S.huss(), false);
  // HUSS only on ACCEPTED: the gift effects (money rain, nuke, jailbreak) no longer huss
  const gifts = SRC('gifts.js');
  assert.ok(!/hussTriplet/.test(gifts + SRC('game.js')), 'no triplets left');
  const nuke = gifts.slice(gifts.indexOf('async nuke('), gifts.indexOf('mushroom('));
  const money = gifts.slice(gifts.indexOf('async fx_moneyRain('), gifts.indexOf('async nuke('));
  assert.ok(!/huss\(/.test(nuke) && !/huss\(/.test(money));
});

test('effects never pile up: same effect once per 2 s, any two 0.6 s apart, a gift moment plays ONE sound', () => {
  const f = fakeSound();
  const played = () => f.log.filter((e) => e.type === 'sfx').map((e) => e.name);
  f.S.pop(); f.S.pop();
  assert.deepEqual(played(), ['pop'], 'repeat');
  f.at(100.3); f.S.whoosh();
  assert.deepEqual(played(), ['pop'], 'too close to the last effect');
  f.at(101); f.S.whoosh();
  assert.deepEqual(played(), ['pop', 'whoosh']);
  // a big gift moment: its signature plays, everything else inside it stays quiet
  f.at(110); f.S.moment('nuke', 10, () => f.S.fanfare());
  f.at(111); f.S.thud(); f.at(113); f.S.creak(); f.at(115); f.S.boing();
  assert.deepEqual(played(), ['pop', 'whoosh', 'fanfare']);
  assert.ok(f.log.some((e) => e.type === 'sfx-skip' && /^moment/.test(e.why)));
  f.at(116); f.S.signature('boom', () => f.S.thud());
  assert.equal(played().at(-1), 'thud', 'the moment\'s signature may play later (the nuke BOOM)');
  f.at(125); f.S.boing();
  assert.equal(played().at(-1), 'boing', 'after the moment, normal again');
  // sfx off = nothing at all
  const off = fakeSound({ sfx: false }); off.S.stamp(); off.S.fanfare(); assert.equal(off.S.huss(), false);
  assert.equal(off.log.filter((e) => e.type === 'sfx').length, 0);
});

test('the stamp never lands on a voice: it waits for the speech to end (or is skipped)', async () => {
  const f = fakeSound({ stingerWait: 0.5 });
  let off = 0; const t0 = Date.now(); f.S.now = () => 100 + off + (Date.now() - t0) / 1000;   // real (ms) time + jumps
  {
    f.S.setSpeaking(true);
    f.S.stamp();
    await sleep(120);
    assert.equal(f.log.filter((e) => e.type === 'sfx' && e.name === 'stamp').length, 0, 'not while someone speaks');
    f.S.setSpeaking(false);
    await sleep(150);
    assert.equal(f.log.filter((e) => e.type === 'sfx' && e.name === 'stamp').length, 1, 'right after the voice');
    // a voice that keeps going: the stamp is skipped rather than played on top
    off += 10; f.S.setSpeaking(true); f.S.stamp();
    await sleep(800);
    assert.equal(f.log.filter((e) => e.type === 'sfx' && e.name === 'stamp').length, 1);
    assert.ok(f.log.some((e) => e.type === 'sfx-skip' && e.name === 'stamp' && e.why === 'voice-still-talking'));
    // the HUSS waits too
    off += 30; f.S.huss();
    assert.equal(f.log.filter((e) => e.type === 'sfx' && e.name === 'huss').length, 0);
    f.S.setSpeaking(false); await sleep(150);
    assert.equal(f.log.filter((e) => e.type === 'sfx' && e.name === 'huss').length, 1);
  }
});

// ── 6. the announcer's voice ───────────────────────────────────────────────────────────────────────────────────────
test('the announcer is a lighter voice: female / light natural voices first, never Gus\'s', () => {
  const win = ['Microsoft David Desktop', 'Microsoft Zira Desktop', 'Microsoft Mark'];
  assert.equal(pickLightVoice(win).name, 'Microsoft Zira Desktop');
  const edge = [{ name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US' }, { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' }, { name: 'Google français', lang: 'fr-FR' }];
  assert.match(pickLightVoice(edge).name, /Aria Online \(Natural\)/, 'natural light voice first');
  assert.match(pickLightVoice(edge, { avoid: ['Microsoft Aria Online (Natural) - English (United States)'] }).name, /Zira/);
  assert.equal(pickLightVoice(win, { want: 'david' }).name, 'Microsoft David Desktop', 'tts.announcer.voice / tts.voice still win');
  assert.equal(pickLightVoice([]), null);
  assert.ok(DEFAULTS.tts.announcer.pitch > 1 && DEFAULTS.tts.announcer.rate > 1 && DEFAULTS.tts.announcer.wavShift > 1, 'higher, a bit faster, and the Windows clip a little higher');
  assert.ok(DEFAULTS.ai.pitch < 1, 'Gus stays deep');
  // Gus / Cousin Dez pick a voice that is not the announcer's (and Dez not Gus's)
  const gk = SRC('gatekeeper.js');
  assert.match(gk, /taken = new Set\(\[narrator && narrator\.voice/);
  assert.match(SRC('game.js'), /avoid: \[this\.gk\?\.voice\]/);
});

// ── checker pass: thank-you lines never come back to back ─────────────────────────────────────────────────────────
test('gift thanks: two thank-you lines are at least tts.thanksGap apart (default 20 s), names in between are merged', () => {
  const said = [], timers = []; let now = 0;
  const T = new GiftThanks((l) => said.push(l), { now: () => now, gapSec: 5, schedule: (fn, ms) => timers.push({ fn, ms }) });
  T.add('Ruby'); assert.equal(timers[0].ms, 1200, 'the first line only waits the short merge window');
  timers.shift().fn(); assert.deepEqual(said, ['Thank you for the gift, Ruby!']);
  now = 1500; T.add('Zoe');                     // 1.5 s after Ruby's line: waits until 5 s after it
  assert.equal(timers[0].ms, 3500);
  now = 3000; T.add('Omar');                    // arrives meanwhile: merged into the same line
  now = 5000; timers.shift().fn();
  assert.deepEqual(said, ['Thank you for the gift, Ruby!', 'Thank you for the gifts, Zoe and Omar!']);
  assert.equal(timers.length, 0, 'one line, not two');
  assert.match(SRC('audio.js'), /gapSec: Number\(cfg\.tts\?\.thanksGap \?\? 20\)/, 'the narrator reads tts.thanksGap (default 20 s)');
  assert.equal(DEFAULTS.tts.thanksGap, 20);
});

test('Windows voices: with only David + Zira, Cousin Dez shares Gus\'s voice — never the announcer\'s', async () => {
  const { Narrator } = await import('../public/game/audio.js');
  const { GusVoice } = await import('../public/game/gatekeeper.js');
  const keep = globalThis.fetch; const log = console.log; console.log = () => {};
  try {
    for (const [set, dezWant] of [[['Microsoft David Desktop', 'Microsoft Zira Desktop'], 'Microsoft David Desktop'],
      [['Microsoft David Desktop', 'Microsoft Zira Desktop', 'Microsoft Mark'], 'Microsoft Mark']]) {
      globalThis.fetch = async () => ({ ok: true, json: async () => ({ voices: set }) });
      const cfg = structuredClone(DEFAULTS); cfg.tts.engine = 'windows'; cfg.tts.enabled = true;
      const n = new Narrator(cfg, null), gus = new GusVoice(cfg, null, n);
      const g = cfg.ai.guest;
      const dez = new GusVoice(cfg, null, n, { key: 'guest', voice: g.voice, rate: g.rate, pitch: g.pitch, avoid: [gus] });
      await Promise.all([n.init(), gus.init(), dez.init()]);
      assert.equal(n.voiceName(), 'Microsoft Zira Desktop', 'the announcer: the light voice');
      assert.equal(gus.voiceName(), 'Microsoft David Desktop');
      assert.equal(dez.voiceName(), dezWant, `${set.length} voices`);
      assert.ok(n.baseShift > 1 && gus.baseShift < 1 && dez.baseShift > gus.baseShift, 'announcer lighter, Gus deeper, Dez above Gus');
    }
  } finally { globalThis.fetch = keep; console.log = log; }
});

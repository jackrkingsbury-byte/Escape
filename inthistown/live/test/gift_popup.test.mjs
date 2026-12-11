// Gifts never pause or interrupt (the streamer: "a sign pops up in the middle while everything carries on … it doesn't
// have to read it out"): every gift is ONE small pop-up sign mid-screen (hud.giftPop), nothing about a gift is spoken
// by default (no thank-you line, no Rosa cut-in that turns the comment down), and a Rose / Rosa never holds the gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Hud, popLine } from '../public/game/hud.js';
import { Narrator, speakOn } from '../public/game/audio.js';
import { gateComment } from '../public/game/safety.js';
import { cleanForSpeech } from '../public/game/text.js';
import { DEFAULTS } from '../public/game/config.js';
import { MAJOR, routeGift, DEFAULT_GIFT_ROUTES } from '../public/game/giftroutes.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = (f) => fs.readFileSync(path.join(HERE, '..', 'public', 'game', f), 'utf8');

/** a tiny stand-in for the browser DOM: enough for h() / avatarEl() / iconEl() / replay() */
function fakeEl(tag) {
  const cls = new Set();
  const e = {
    tag, children: [], parent: null, textContent: '', style: { setProperty() {} }, offsetWidth: 0,
    get className() { return [...cls].join(' '); },
    set className(v) { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
    classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
    set innerHTML(_v) { /* static SVG */ },
    appendChild(c) { e.children.push(c); c.parent = e; return c; },
    append(...cs) { for (const c of cs) e.appendChild(typeof c === 'string' ? { text: c } : c); },
    remove() { if (e.parent) e.parent.children = e.parent.children.filter((x) => x !== e); e.parent = null; },
    replaceWith() {},
  };
  return e;
}
const find = (el, pred) => { if (pred(el)) return el; for (const c of el.children || []) { const r = find(c, pred); if (r) return r; } return null; };

/** manual clock for setTimeout / requestAnimationFrame */
function withClock(fn) {
  const keep = { st: globalThis.setTimeout, ct: globalThis.clearTimeout, raf: globalThis.requestAnimationFrame, doc: globalThis.document };
  let now = 0, id = 0; const timers = new Map();
  globalThis.setTimeout = (f, ms = 0) => { timers.set(++id, { f, at: now + ms }); return id; };
  globalThis.clearTimeout = (i) => { timers.delete(i); };
  globalThis.requestAnimationFrame = (f) => { f(); return 0; };
  globalThis.document = { createElement: fakeEl };
  const advance = (ms) => {
    const end = now + ms;
    for (;;) {
      let next = null;
      for (const [k, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [k, t];
      if (!next) break;
      timers.delete(next[0]); now = next[1].at; next[1].f();
    }
    now = end;
  };
  try { return fn(advance); } finally {
    globalThis.setTimeout = keep.st; globalThis.clearTimeout = keep.ct; globalThis.requestAnimationFrame = keep.raf;
    if (keep.doc === undefined) delete globalThis.document; else globalThis.document = keep.doc;
  }
}
function hudStub() {
  const self = Object.create(Hud.prototype);
  Object.assign(self, { enabled: true, H: { ...DEFAULTS.hud }, root: fakeEl('div'), gpQ: [], _gp: null, sound: { pop() { self.pops = (self.pops || 0) + 1; } },
    stats: { callouts: 0, popsMerged: 0, popsDropped: 0 } });
  return self;
}
const signs = (hud) => hud.root.children.filter((c) => c.className === 'hrc-wrap');
const signText = (wrap) => find(wrap, (x) => x.classList?.contains('x'))?.textContent;

test('popLine: short, clear second lines for the gift sign', () => {
  assert.equal(popLine({ gift: 'Rose', kind: 'rose' }), 'SENT A ROSE · +1');
  assert.equal(popLine({ gift: 'Rose', kind: 'rose', count: 5 }), 'SENT 5 ROSES · +5');
  assert.equal(popLine({ gift: 'Rosa', kind: 'rosa' }), 'SKIPPED THE LINE!');
  assert.equal(popLine({ gift: 'Rosa', kind: 'rosa', count: 2 }), 'SKIPPED THE LINE! ×2');
  assert.equal(popLine({ kind: 'vip' }), 'VIP ENTRY!');
  assert.equal(popLine({ gift: 'Money Gun' }), 'SENT A MONEY GUN!');
  assert.equal(popLine({ gift: 'Ice Cream Cone' }), 'SENT AN ICE CREAM CONE!');
  assert.equal(popLine({ gift: 'Galaxy', count: 3 }), 'SENT 3× GALAXY!');
  assert.equal(popLine({ gift: 'Rosa', kind: 'rosa', text: 'Sent a Rosa!' }), 'SENT A ROSA!', 'text overrides (a Rosa from someone already inside)');
});

test('hud.giftPop: one sign mid-screen, a streak adds up in place, others wait their turn, it goes away by itself', () => withClock((advance) => {
  const hud = hudStub();
  assert.equal(DEFAULTS.hud.giftPop, true, 'on by default');
  hud.giftPop({ name: 'Ava', gift: 'Rose', kind: 'rose', count: 1 });
  let s = signs(hud);
  assert.equal(s.length, 1, 'one sign');
  assert.equal(s[0].style.top, '840px', 'in the middle of the 1920 px screen (hud.calloutTop)');
  assert.ok(s[0].children[0].className.includes('rose') && s[0].children[0].className.includes('on'));
  assert.equal(signText(s[0]), 'SENT A ROSE · +1');
  assert.equal(hud.pops, 1, 'a small pop sound (no voice)');
  // the same sender sends another Rose: the same sign counts up
  advance(500);
  hud.giftPop({ name: 'Ava', gift: 'Rose', kind: 'rose', count: 1 });
  s = signs(hud);
  assert.equal(s.length, 1);
  assert.equal(signText(s[0]), 'SENT 2 ROSES · +2');
  assert.equal(hud.stats.popsMerged, 1);
  // a Rosa from someone else waits for Ava's sign to go
  hud.giftPop({ name: 'Ben', gift: 'Rosa', kind: 'rosa', count: 1 });
  assert.equal(signs(hud).length, 1, 'never two signs on top of each other');
  assert.equal(hud.gpQ.length, 1);
  advance(1700);                 // Ava's hold is shortened once Ben waits: 1.2 s from then, then 0.32 s out
  s = signs(hud);
  assert.equal(s.length, 1);
  assert.equal(signText(s[0]), 'SKIPPED THE LINE!', 'then Ben\'s sign');
  assert.ok(s[0].children[0].className.includes('rosa'));
  advance(4000);
  assert.equal(signs(hud).length, 0, 'gone by itself');
  assert.equal(hud._gp, null);
  // gift spam: at most 6 waiting, the oldest dropped (counted, never silent)
  for (let i = 0; i < 9; i++) hud.giftPop({ name: 'P' + i, gift: 'Lion', count: 1 });
  assert.equal(signs(hud).length, 1);
  assert.equal(hud.gpQ.length, 6);
  assert.equal(hud.stats.popsDropped, 2);
  advance(30000);
  assert.equal(signs(hud).length, 0, 'the queue drains');
  // off → nothing (the caller then uses the older bottom notes)
  const off = hudStub(); off.enabled = false;
  assert.equal(off.giftPop({ name: 'Ava', gift: 'Rose' }), false);
}));

test('a gift says nothing by default: no thank-you line, no Rosa cut-in (the comment is never turned down)', async () => {
  assert.equal(DEFAULTS.tts.speak.thanks, false);
  assert.equal(DEFAULTS.tts.speak.rosa, false);
  let added = 0;
  assert.equal(Narrator.prototype.thank.call({ thanks: { add: () => { added++; return true; } }, cfg: { tts: DEFAULTS.tts } }, 'Ava'), false);
  assert.equal(added, 0, 'no thank-you queued');
  let said = 0, fetched = 0;
  const cut = await Narrator.prototype.cutIn.call({ cfg: { tts: DEFAULTS.tts }, enabled: true, server: true,
    say: () => { said++; return Promise.resolve(true); }, _wav: () => { fetched++; return Promise.resolve(null); }, sound: { playCutIn() { throw new Error('no cut-in'); } } },
  'rosa', 'Ava! Skipped the line!');
  assert.equal(cut, false);
  assert.equal(said + fetched, 0, 'nothing made, nothing queued, the voice worker stays on the comment / Gus');
  // still switchable back on
  const on = { ...DEFAULTS.tts, speak: { ...DEFAULTS.tts.speak, thanks: true } };
  assert.equal(Narrator.prototype.thank.call({ thanks: { add: () => { added++; return true; } }, cfg: { tts: on } }, 'Ava'), true);
});

test('Rose and Rosa never hold the gate; every gift arrives as the pop-up (onGift), the older Rosa pill only with it off', () => {
  const routes = { ...DEFAULT_GIFT_ROUTES };
  for (const name of ['Rose', 'Rosa']) {
    const r = routeGift(routes, { name, coins: name === 'Rose' ? 1 : 10, count: 1 });
    for (const e of r.effects) assert.ok(!MAJOR.has(e), `${name}: ${e} is not a gate-holding effect`);
  }
  const gifts = SRC('gifts.js'), game = SRC('game.js');
  assert.match(gifts, /if \(this\.g\.hud && this\.g\.hud\.H\?\.giftPop !== false\) \{/);
  assert.match(gifts, /this\.g\.hud\.giftPop\(\{ name: v\.display, avatarUrl: v\.avatar \|\| null, img: g\.image \|\| null, gift: gname, kind: nk, count,/);
  assert.match(gifts, /\} else if \(this\.g\.hud\?\.notesOn/, 'the bottom note only when the pop-up is off');
  assert.match(game, /job\.host \|\| this\.hud\.H\?\.giftPop === false\)\) this\.hud\.rosaCallout/);
  // a Rosa's lane never waits on a voice line, never holds the gate
  const i = game.indexOf('async runRosas()'), j = game.indexOf('async vipArrival', i);
  assert.ok(i > 0);
  const body = game.slice(i, j > i ? j : i + 4000);
  assert.ok(!/holdsGate|narrator\.say|await this\.narrator/.test(body), 'the Rosa lane does not wait for the voice');
});

// ── the laptop retest of 2dbe623 (2-core Celeron, plugged in) ────────────────────────────────────────────────────
test('laptop fixes: the voice worker runs at NORMAL priority; 2-core PCs get the light Rosa; the loading time is not counted', async () => {
  const os = await import('node:os');
  const { workerPriority, NEURAL_DEFAULTS } = await import('../tts/neural.js');
  const { applyConfig } = await import('../public/game/config.js');
  const P = os.constants.priority;
  assert.equal(NEURAL_DEFAULTS.priority, 'normal');
  assert.equal(workerPriority(NEURAL_DEFAULTS.priority), P.PRIORITY_NORMAL);
  assert.equal(workerPriority(), P.PRIORITY_NORMAL);
  assert.equal(workerPriority('below'), P.PRIORITY_BELOW_NORMAL);
  assert.equal(workerPriority('above'), P.PRIORITY_ABOVE_NORMAL);
  assert.match(fs.readFileSync(path.join(HERE, '..', 'tts', 'neural.js'), 'utf8'), /os\.setPriority\(p\.pid, workerPriority\(this\.cfg\.priority\)\)/);
  globalThis.location ||= { search: '' };
  assert.equal(applyConfig({}, { cores: 2 }).graphics.weakPc, true, 'the laptop (2 threads)');
  assert.equal(applyConfig({}, { cores: 8 }).graphics.weakPc, false);
  assert.equal(applyConfig({ graphics: { weakPc: false } }, { cores: 2 }).graphics.weakPc, false, 'config.json can force it off');
  const sp = SRC('spectacles.js');
  assert.match(sp, /G\.weakPc === true; \}/, 'weak PC → only the light arrivals');
  assert.match(sp, /if \(!lite\) this\.spotlight\(to/, 'no spotlight cone on a weak PC');
  assert.match(sp, /if \(lite\) this\.petalBurst\(to, 10\);/);
  const main = SRC('main.js');
  assert.match(main, /if \(QA\.voiceLoading\) return;/, 'no quality step-down while the voice loads');
  assert.match(main, /QA\.voiceLoading = j\?\.neural\?\.state === 'starting'/);
});

test('laptop fixes: a line waiting for the voice is never ended silently before the server gives up; a thank-you waits 8 s at most', async () => {
  const keep = { st: globalThis.setTimeout, ct: globalThis.clearTimeout };
  const timers = [];
  const log = [];
  globalThis.__ittAudioHook = (e) => log.push(e);
  globalThis.setTimeout = (f, ms) => { timers.push({ f, ms }); return timers.length; };
  globalThis.clearTimeout = () => {};
  try {
    const mk = () => Object.assign(Object.create(Narrator.prototype), {
      cfg: { tts: { ...DEFAULTS.tts, enabled: true } }, enabled: true, engine: 'neural', neural: true, gen: 0, key: 'narrator',
      _wav: () => new Promise(() => {}),          // the server is still making it
    });
    // a normal line: the net is longer than the server's 30 s (timeoutSec) and, when it fires, the line is shown + logged
    const starts = [];
    mk()._speak('Gus says hello there friend', { onStart: (i) => starts.push(i) });
    const net = timers[0];
    assert.ok(net.ms >= 34000, `the wait is ${net.ms} ms (the server answers within 30 s)`);
    net.f();
    assert.equal(log.find((e) => e.type === 'voice-timeout')?.dropped, false, 'logged');
    assert.equal(starts[0]?.engine, 'none', 'shown for its reading time (not cut silently)');
    // a thank-you: dropped after 8 s, logged, so the comment / Gus behind it never waits on it
    timers.length = 0; log.length = 0;
    let ended = 0;
    const p = mk()._speak('Thanks for the gift, Ava!', { maxWait: 8, onEnd: () => { ended++; } });
    assert.equal(timers[0].ms, 8000);
    timers[0].f();
    await p;
    assert.equal(ended, 1);
    assert.equal(log.find((e) => e.type === 'voice-timeout')?.dropped, true);
    assert.match(SRC('audio.js'), /this\.say\(line, \{ prio: 'thanks', maxWait: 8 \}\)/);
  } finally { globalThis.setTimeout = keep.st; globalThis.clearTimeout = keep.ct; delete globalThis.__ittAudioHook; }
});

// ── the laptop retest of 1165e53 ───────────────────────────────────────────────────────────────────────────────────
test('laptop retest 2: a 2-core PC steps down only under 10 fps and never in the first 20 s; a Rosa sender\'s comment is made when the Rosa arrives', () => {
  const main = SRC('main.js'), game = SRC('game.js');
  assert.match(main, /cfg\.graphics\.weakPc \? Math\.min\(10, maxFps \* 0\.67\) : Math\.min\(40, maxFps \* 0\.85\)/);
  assert.ok(Math.min(10, 15 * 0.67) < 12, 'the laptop draws 13-14 of 15: well above the line');
  assert.match(main, /if \(now - QA\.bootAt < 20000\) return;/);
  assert.equal(DEFAULTS.graphics.autoLowFps, 'auto');
  // the Rosa: the comment is asked for in giftSkipLine (the moment it arrives), before the Rosa lane runs
  const i = game.indexOf('  giftSkipLine(job) {'), j = game.indexOf('async runRosas()', i);
  const body = game.slice(i, j);
  assert.match(body, /this\.prefetchLine\(v\)/);
  assert.ok(body.indexOf('this.prefetchLine(v)') < body.indexOf('this.runRosas()'));
  assert.match(game, /prefetchLine\(v\) \{\n\s+if \(!v \|\| \(this\.cer && this\.cfg\.tts\.viewerVoices === true\)\) return;\n\s+try \{ const \{ spoken \} = this\.gateLine\(v\); if \(spoken\) this\.narrator\.prepare\(spoken\);/);
  // their turn's own spotlight is skipped on a 2-core PC too
  assert.match(game, /if \(this\.spect\.lite\?\.\(\)\) this\.spect\.petalBurst\(JUDGE\.clone\(\)\.add\(V\(0, 0\.2, 0\)\), 8\);/);
});

// ── the laptop retest of f2a6a35 ───────────────────────────────────────────────────────────────────────────────────
test('laptop retest 3: only lines the voice will say are made ahead (no unspoken "<name> wants to get in!")', () => {
  const game = SRC('game.js');
  // gateLine, run for real with a stand-in `this`
  const i = game.indexOf('  gateLine(v) {'), j = game.indexOf('\n  }\n', i);
  assert.ok(i > 0 && j > i);
  const gateLine = new Function('gateComment', 'cleanForSpeech', 'speakOn', `return function ${game.slice(i + 2, j + 4)}`)(gateComment, cleanForSpeech, speakOn);
  const self = (speak = {}, said = '') => ({ cfg: { tts: { speak } }, saidBy: () => said, swearsOk: true });
  const v = { display: 'Huss_Ninja8' };
  // no comment, status lines off (the default): nothing is spoken, so nothing is made
  let r = gateLine.call(self({}, ''), v);
  assert.equal(r.spoken, '');
  assert.equal(r.sayLine, 'Huss Ninja8 wants to get in!');   // still the legacy flow's line
  // status lines on: that line is said, so it is made
  r = gateLine.call(self({ status: true }, ''), v);
  assert.equal(r.spoken, 'Huss Ninja8 wants to get in!');
  // a comment: read in full, made ahead
  r = gateLine.call(self({}, 'my goldfish told me to come here today'), v);
  assert.equal(r.readable, true);
  assert.equal(r.spoken, r.speech);
  assert.match(r.spoken, /goldfish/);
  // comments switched off: nothing is made
  r = gateLine.call(self({ comments: false }, 'hello there'), v);
  assert.equal(r.spoken, '');
  // the turn says exactly gateLine's `spoken`, and both make-ahead spots use it
  assert.match(game, /const sayLine = prefix \+ \(spoken \|\| ''\);/);
  assert.match(game, /else if \(this\.cer && spoken\) this\.narrator\.prepare\(spoken\);/);
  assert.doesNotMatch(game, /this\.narrator\.prepare\(sayLine\)/);
  // the rule line is made only where it is read on its own (legacy flow, banners on)
  assert.match(game, /if \(!this\.cer && speakOn\(this\.cfg, 'banners'\)\) this\.narrator\.prepare\(`In this town… \$\{pick\.text\}`\);/);
});

test('laptop retest 3: a 2-core PC averages 15 s before it lowers the picture, so a short dip at a big moment does not count', () => {
  const main = SRC('main.js');
  assert.match(main, /: cfg\.graphics\.weakPc \? 15 : 4;/);
  assert.match(main, /QA\.win\.push\(f\); if \(QA\.win\.length > winN\) QA\.win\.shift\(\);/);
  assert.match(main, /QA\.win\.length < winN\) return;/);
  assert.equal(DEFAULTS.graphics.autoLowSec, 'auto');
  // the laptop's numbers: 20 s averages 12.6-14.9 fps, a 4 s dip under 10 after the ACCEPTED sign
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const run = [...Array(11).fill(13.5), 9, 8, 8.5, 9.5];                 // 15 s with a 4 s dip
  assert.ok(avg(run.slice(-4)) < 10, 'the old 4 s window stepped down');
  assert.ok(avg(run) >= 10, 'the 15 s window does not');
});

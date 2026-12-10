// The streamer's TWEAKS round: two voices by default · ONE small bottom note per gift · gifters still get their
// question · "Thank you for the gift, <name>!" · auto quality step-down · rare HUSS · NUMBER ONE RULE (every gate
// comment read + shown in full) · caption/audio sync hooks · soak-safe gifts · turn-taking camera · lighter defaults ·
// no towers behind Gus · Gus outfits · the "in this town" sting.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gateComment } from '../public/game/safety.js';
import { SpeechQueue, GiftThanks, mergedThanks } from '../public/game/speechqueue.js';
import { gateSaid, nextAtGate, pickOutcome } from '../public/game/linequeue.js';
import { rollHuss, TownSting, STING_TO_VOICE } from '../public/game/stings.js';
import { DEFAULTS, LOW_PRESET, HIGH_PRESET } from '../public/game/config.js';
import { noteText } from '../public/game/hud.js';
import { gusSpec, OUTFITS, decorate as gusDecorate } from '../public/game/gusoutfit.js';
import * as THREE from 'three';
import { CharTexSweeper, watchCharacter } from '../public/game/texgc.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.join(HERE, '..');
const SRC = (f) => fs.readFileSync(path.join(LIVE, 'public', 'game', f), 'utf8');
const seeded = (seed = 11) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

// ── A. two voices ────────────────────────────────────────────────────────────────────────────────────────────────
test('A. two voices by default: the light reader (comments + thanks) and Gus — no per-viewer voices, no guest', () => {
  assert.equal(DEFAULTS.tts.viewerVoices, false);
  assert.equal(DEFAULTS.ai.guest.enabled, false);
  const game = SRC('game.js');
  assert.match(game, /this\.cfg\.tts\.viewerVoices === true \? this\.viewerVoice\(v\)/, 'viewer voices only when switched on');
  assert.doesNotMatch(game, /`\$\{sayName\} says: `/, 'the reader reads only their words (no "Ava says:" in front)');
  assert.match(game, /guestCfg\?\.enabled === true/, 'the guest only when switched on');
});

// ── B. bottom gift notes ─────────────────────────────────────────────────────────────────────────────────────────
test('B. gift notes: one small bottom line per gift, combined per sender, inside the 1344-1500 px band, clear of the comments', () => {
  assert.equal(noteText({ name: 'Ava', gift: 'Rose' }).line, '🌹 Ava sent a Rose · +1');
  assert.equal(noteText({ name: 'Ava', gift: 'Rose', count: 5 }).line, '🌹 Ava sent a Rose ×5 · +5');
  assert.equal(noteText({ name: 'Ben', gift: 'Rosa', kind: 'rosa' }).line, '🌷 Ben skipped the line!');
  assert.equal(noteText({ name: 'Cleo', kind: 'vip' }).line, '⭐ Cleo is a VIP!');
  assert.equal(noteText({ name: 'Dan', gift: 'Lion', count: 2 }).line, '🦁 Dan sent a Lion · ×2');
  assert.ok(noteText({ name: 'x'.repeat(40), gift: 'Rose' }).text.length < 40, 'long names are cut');
  const N = DEFAULTS.hud.notes;
  assert.equal(N.enabled, true); assert.equal(N.max, 2); assert.equal(N.seconds, 2);
  assert.ok(N.top >= 1344 && N.top + 2 * 54 + 8 <= 1500, `notes at ${N.top} px (two stacked 54 px notes stay inside 1344-1500)`);
  assert.ok(N.left >= 1080 * 0.43, `left edge ${N.left} px clears TikTok's comment column (~45 % width)`);
  assert.equal(DEFAULTS.hud.giftHeadlines, false, 'no big gift headlines by default');
  const hud = SRC('hud.js'), gifts = SRC('gifts.js');
  assert.match(hud, /if \(this\.notesOn\) return;\s+\/\/ the bottom note/, 'the old pops make way for the note');
  assert.match(hud, /rec\.o\.count = o\.set \? Math\.max\(rec\.o\.count/, 'the same sender + gift combines in place');
  assert.match(gifts, /this\.g\.hud\.note\(\{ name: v\.display/, 'every real gift sends one note');
  assert.match(gifts, /for \(const effect of route\.effects\) this\.enqueue/, 'the 3D gift effects still play');
});

// ── C. gifters still get the question ────────────────────────────────────────────────────────────────────────────
test('C. a Rose only moves the sender up; gifters are asked like everyone (latest comment), or wait until they comment', () => {
  const join = (t) => /^\s*!\s*join\b/i.test(t);
  assert.equal(gateSaid([{ text: 'hi gus' }, { text: 'please let me in, I bake bread' }], join), 'please let me in, I bake bread', 'the LATEST comment');
  assert.equal(gateSaid([{ text: 'my real reason' }, { text: '!join' }], join), 'my real reason', '!join is not a comment');
  assert.equal(gateSaid([], join), '');
  const said = (v) => gateSaid(v.comments, join);
  // Ava sent a Rose and never wrote anything: Ben (normal) goes first, Ava keeps her place and waits
  const ava = { id: 'ava', viaGift: true, comments: [] }, ben = { id: 'ben', comments: [{ text: 'let me in' }] };
  assert.equal(nextAtGate([ava, ben], said), 1);
  assert.equal(nextAtGate([ava], said), -1, 'nobody ready: the gifter waits for her comment');
  ava.comments.push({ text: 'I sent a rose, can I come in?' });
  assert.equal(nextAtGate([ava, ben], said), 0, 'once she commented, she is next — and her comment is read');
  // a Rosa / VIP sender who commented before is read like everyone
  const rosa = { id: 'r', viaGift: true, skipAt: 1, comments: [{ text: 'old one' }, { text: 'newest one' }] };
  assert.equal(nextAtGate([rosa, ben], said), 0); assert.equal(said(rosa), 'newest one');
  // the Rose route is "+1 spot", not a pass
  const routes = fs.readFileSync(path.join(LIVE, 'public', 'game', 'giftroutes.js'), 'utf8');
  assert.match(routes, /'Rose': 'skipAhead'/);
  // the VIP / Rosa turn answers their message before the welcome
  assert.match(SRC('game.js'), /a VIP \/ Rosa: Gus answers their message/);
});

// ── D. spoken thanks text ────────────────────────────────────────────────────────────────────────────────────────
test('D. spoken thanks: exactly "Thank you for the gift, <name>!" — merged, never the gift, never their message', () => {
  assert.equal(mergedThanks(['Ava']), 'Thank you for the gift, Ava!');
  assert.equal(mergedThanks(['Ava', 'Ben']), 'Thank you for the gifts, Ava and Ben!');
  for (const g of ['Rose', 'Rosa', 'Galaxy']) assert.ok(!mergedThanks(['Ava'], g).includes(g));
  // at most one line per ~20 s, only when calm, never under spam
  assert.equal(DEFAULTS.tts.thanksGap, 20);
  const said = [], timers = []; let now = 0, calm = false;
  const T = new GiftThanks((l) => said.push(l), { now: () => now, gapSec: 0, isCalm: () => calm, schedule: (fn) => timers.push(fn) });
  T.add('Ava'); timers.shift()(); assert.deepEqual(said, [], 'not calm: waits');
  calm = true; now = 2000; timers.shift()(); assert.deepEqual(said, ['Thank you for the gift, Ava!']);
});

// ── E. auto quality step-down ────────────────────────────────────────────────────────────────────────────────────
test('E. lighter defaults + auto low quality: 30 fps cap, no shadows / AA / bloom, LOW preset steps in live', () => {
  const G = DEFAULTS.graphics;
  assert.equal(G.maxFps, 'auto'); assert.equal(G.weakPcFps, 15); assert.equal(G.shadows, false); assert.equal(G.antialias, false); assert.equal(G.bloom, false);
  assert.equal(G.renderScale, 1, 'sharp: full render scale by default'); assert.equal(G.maxPixelRatio, 1); assert.ok(G.fxScale > LOW_PRESET.fxScale && G.fxScale <= 0.75);
  assert.equal(G.autoLow, true); assert.equal(G.blobShadows, true);
  assert.equal(LOW_PRESET.renderScale, 0.8); assert.equal(LOW_PRESET.fxScale, 0.5); assert.equal(LOW_PRESET.shadows, false);
  assert.equal(HIGH_PRESET.shadows, true);
  const main = SRC('main.js');
  assert.match(main, /: Math\.min\(40, maxFps \* 0\.85\);/, 'threshold ~40 fps (below the cap); 10 fps on a 2-core PC');
  assert.match(main, /QA\.win\.length > winN/, 'averaged over the last winN one-second windows');
  assert.match(main, /: cfg\.graphics\.weakPc \? 15 : 4;/, '4 s, or 15 s on a 2-core PC');
  assert.match(main, /renderScale = Math\.min\(cfg\.graphics\.renderScale, 0\.7\)/, 'second step: renderScale 0.7');
  assert.match(main, /QA\.step >= 2/, 'never more than two steps, never back up');
  assert.match(main, /if \(now - lastDraw < minGap\) return;/, 'frame cap');
  assert.ok(!/QA\.step--|QA\.step = 0;/.test(main), 'never steps back up');
});

// ── F / J. HUSS ──────────────────────────────────────────────────────────────────────────────────────────────────
test('F/J. HUSS: random and rare (~1 in 10 turns), after the verdict line, never two turns in a row', () => {
  assert.equal(DEFAULTS.sfx.hussChance, 0.1);
  const r = seeded(3); let n = 0, last = false, twice = 0;
  for (let i = 0; i < 2000; i++) { const h = rollHuss({ chance: 0.1, lastTurnHussed: last, rnd: r() }); if (h && last) twice++; if (h) n++; last = h; }
  assert.ok(n > 120 && n < 280, `${n} huss in 2000 turns`);
  assert.equal(twice, 0);
  assert.equal(rollHuss({ chance: 0 }), false);
  assert.equal(rollHuss({ chance: 1, lastTurnHussed: true }), false);
  const game = SRC('game.js');
  assert.ok(game.indexOf('rollHuss({') > game.indexOf('this.sound.stamp();'), 'the huss comes after the verdict line + stamp');
  assert.ok(!/sound\.huss\(\)/.test(SRC('gifts.js')), 'gift effects never huss');
  // the Sound's own limit is still in place (one per 20 s)
  assert.match(SRC('audio.js'), /hussEvery/);
});

// ── G. NUMBER ONE RULE ───────────────────────────────────────────────────────────────────────────────────────────
test('G. NUMBER ONE RULE: every gate comment is read and shown in full; only masked words change', () => {
  const LONG = 'so basically I walked here from the next town over with my grandma and our three goats, we can bake, sing, fix roofs and we promise to water every single flower in the square every morning';
  for (const [text, d, sp] of [
    [LONG, LONG, LONG],
    ['you are a fucking idiot', 'you are a **** idiot', 'you are a beep idiot'],
    ['let me in let me in let me in', 'let me in let me in let me in', 'let me in let me in let me in'],
    ['mail me kai@example.com pls', 'mail me **** pls', 'mail me beep pls'],
  ]) {
    const g = gateComment(text, { max: 300, maxSpeech: 300 });
    assert.equal(g.hidden, false, text);
    assert.equal(g.display, d); assert.equal(g.speech, sp);
  }
  assert.equal(gateComment('you suck, shit town').rude, true, 'rude → jail after reading');
  assert.equal(pickOutcome({ base: 'deny', censored: true, cfg: {} }), 'jail');
  assert.match(SRC('game.js'), /if \(gc\.rude && base === 'accept' && !T\.override && !vip && !rosa\) base = 'deny';/, 'rude → jail, after the reading');
  // the queue never cuts, dedupes, ages out or drops a comment; under load a thank-you makes way instead
  const said = [];
  let now = 0;
  const Q = new SpeechQueue(async (it) => { said.push(it.text); }, { maxPending: 1, now: () => now, maxChars: 40 });
  Q.say(LONG, { prio: 'comment' });
  assert.equal(said[0], LONG, 'not cut to maxChars');
  // source audit: no skip / truncate path left at the gate
  const game = SRC('game.js');
  assert.match(game, /gateComment\(said, \{ max: 300, maxSpeech: 300, allowSwears: this\.swearsOk \}\)/);
  assert.ok(!/gc\.hidden/.test(game), 'no "hidden comment" branch');
  assert.ok(!/voiceCap/.test(game), 'no voice cap on the comment');
  assert.match(game, /T\.censored = gc\.rude/);
  // host buttons / gifts don't cut the reading voice
  assert.ok(!/override\([^)]*\) \{[^}]*narrator\.stop\(\)/.test(game), 'override never stops the reader');
  assert.match(SRC('gifts.js'), /NUMBER ONE RULE: a gift never cuts off a viewer at the gate/);
  assert.match(SRC('speechqueue.js'), /protect/);
});

// ── H. sync ──────────────────────────────────────────────────────────────────────────────────────────────────────
test('H. captions follow the real audio: begin on voice start, highlight from boundaries, end on audio end; no SFX on voices', () => {
  const game = SRC('game.js'), audio = SRC('audio.js'), cer = SRC('ceremony.js');
  assert.match(game, /onStart: \(i\) => cap\.begin\?\.\(/);
  assert.match(game, /onBoundary: \(b\) =>/);
  assert.match(game, /onEnd: \(\) => cap\.finish\?\.\(\)/);
  assert.match(audio, /u\.onstart = /, 'browser: speechSynthesis start event');
  assert.match(audio, /u\.onboundary = /, 'browser: word boundaries');
  assert.match(audio, /call\(onStart, \{ duration: dur, engine \}\)/, 'server voices (neural / windows): starts when the WAV plays');
  assert.match(audio, /prepare/, 'the next WAV is prefetched');
  assert.match(cer, /caption-start/, 'caption start is logged against the voice start (demo offset check)');
  assert.match(audio, /_afterSpeech\(/, 'SFX wait for the voice to end (or are skipped when stale)');
  assert.equal(DEFAULTS.sound.voiceWait, 2);
});

// ── I. gifts never pause the game ────────────────────────────────────────────────────────────────────────────────
test('I. gifts never interrupt a turn: the camera keeps the turn, the effect waits for the gate, Rosa = mid-screen sign', () => {
  const main = SRC('main.js'), gifts = SRC('gifts.js'), game = SRC('game.js'), hud = SRC('hud.js');
  assert.match(main, /const turnLive = T && !T\.cancelled && T\.phase !== 'walk' && !T\.verdictShown;/);
  assert.match(gifts, /for \(let i = 0; i < 300 && G\.current && !G\.current\.cancelled; i\+\+\) await this\.wait\(0\.1\);/);
  assert.match(gifts, /this\.g\.hud\.giftPop\(\{ name: v\.display/, 'every gift: the pop-up sign (Rosa included)');
  assert.match(game, /if \(this\.hud && \(job\.host \|\| this\.hud\.H\?\.giftPop === false\)\) this\.hud\.rosaCallout\?\.\(\{ name: v\.display, avatarUrl: v\.avatar, img: job\.thanks\?\.img/,
    'the older Rosa pill only with giftPop off (or a HOST test)');
  assert.match(hud, /SKIPPED THE LINE!/);
  assert.match(game, /narrator\.cutIn\?\.\('rosa', `\$\{cleanForSpeech\(v\.display, 24\)\}! Skipped the line!`\)/);
  assert.ok(!/priority pass! Straight to the front/.test(game), 'the old queued Rosa line is gone');
  assert.match(game, /confetti\.length >= 6/, 'confetti is capped');
});

// ── J. turn-taking camera + name pill ────────────────────────────────────────────────────────────────────────────
test('J. turn-taking: viewer two-shot → a silent beat while the camera moves → Gus close-up → beat → stamp', () => {
  const game = SRC('game.js'), main = SRC('main.js');
  const iViewer = game.indexOf("this.camFocus = 'viewer'"), iGus = game.indexOf("this.camFocus = 'gus'", iViewer);
  const iBeat = game.indexOf('const beat = this.wait(0.5)', iGus), iSay = game.indexOf('gv.say(gline', iBeat), iStamp = game.indexOf('this.sound.stamp()', iSay);
  assert.ok(iViewer > 0 && iGus > iViewer && iBeat > iGus && iSay > iBeat && iStamp > iSay, 'order of the turn');
  assert.match(main, /viewer: S\(/); assert.match(main, /gus: S\(\[0\.88, 1\.8, 1\.16\]/);
  assert.match(SRC('ceremony.js'), /pill/i, 'the caption has a name pill');
  // the card's late unfocus (setTimeout 0, fired just after camFocus = 'gus') must not undo Gus's close-up
  assert.match(game, /if \(t === 'none' && this\.camFocus === 'gus'\) return;/);
});

// ── K / L. lighter world, no towers behind Gus ───────────────────────────────────────────────────────────────────
test('K/L. the light arch replaces the towers; cheap lanterns, blob shadows and skinned characters cut draw calls', () => {
  const world = SRC('world.js');
  assert.ok(!/boxM\(TW, TH/.test(world) && !/pointy roof/.test(world) && !/arrow-slit/.test(world), 'no towers');
  assert.match(world, /LIGHT ARCH/);
  assert.match(world, /cheapLanterns\(scene/);
  assert.match(SRC('main.js'), /CHARACTER_OPTIONS\.skinned = cfg\.graphics\.skinned !== false/);
  assert.match(SRC('blobs.js'), /InstancedMesh/);
  assert.match(SRC('town.js'), /MERGED into one vertex-coloured mesh/);
});

// ── M. Gus outfits ───────────────────────────────────────────────────────────────────────────────────────────────
test('M. Gus outfits: trend (default) / hoodie / officer — no logo, no moustache on the trend look', () => {
  assert.equal(DEFAULTS.gus.outfit, 'trend');
  assert.deepEqual(OUTFITS, ['trend', 'hoodie', 'officer']);
  const t = gusSpec('trend');
  assert.equal(t.top.style, 'hoodie'); assert.equal(t.top.accent, '#ffd23f', 'yellow drawstrings');
  assert.equal(t.beanie, true); assert.equal(t.patch, 'star'); assert.equal(t.print, 'trend');
  assert.ok(!t.accessories.includes('mustache') && t.happy);
  const h = gusSpec('hoodie');
  assert.equal(h.patch, 'house'); assert.equal(h.print, 'gus'); assert.equal(h.top.color, '#2f9a4e');
  const o = gusSpec('officer');
  assert.ok(o.accessories.includes('cap') && o.accessories.includes('mustache'));
  assert.equal(gusSpec('nonsense').outfit, 'trend');
  const src = SRC('gusoutfit.js');
  assert.match(src, /'in this', 92\], \['town!'/, '"in this town!" print');
  assert.ok(!/@|tiktok|watermark/i.test(src.replace(/\/\/.*$/gm, '')), 'no handle / watermark / logo');
  assert.match(SRC('town.js'), /GATEKEEPER GUS/);
});

test('M2. Gus wears the blue beanie for real: decorate(ch, spec) adds visible gus:beanie + gus:patch + gus:print (not the tall fade)', () => {
  // decorate() runs in the browser; in node give it a no-op 2D canvas for the patch / print textures
  const hadDoc = 'document' in globalThis, doc0 = globalThis.document;
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => { o[k] = v; return true; } });
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
  try {
    // the engine hands decorate() a character whose ch.spec is its NORMALISED copy (src/characters.js normSpec):
    // our own fields (beanie, beanieColor, patch, print) are gone from it — decorate must read the spec it is given
    const fakeCh = (spec) => {
      const head = new THREE.Bone(), torso = new THREE.Bone(), root = new THREE.Group(); root.add(head, torso);
      return { root, joints: { head, torso }, _G: { torsoW: 0.65, torsoD: 0.377 },
        spec: { id: spec.id, hair: spec.hair, top: spec.top, scale: spec.scale, build: spec.build, accessories: spec.accessories } };
    };
    const names = (ch) => { const m = {}; ch.root.traverse((o) => { if (o.isMesh && o.name.startsWith('gus:')) m[o.name] = o; }); return m; };
    const HEAD_W = 0.64, HEAD_H = 0.58, HEAD_D = 0.56;
    for (const look of ['trend', 'hoodie']) {
      const spec = gusSpec(look);
      assert.equal(spec.beanie, true, look + ': beanie on');
      assert.ok(spec.beanieColor, look + ': beanie colour');
      assert.notEqual(spec.hair.style, 'fade', look + ': no tall fade pompadour under the beanie');
      assert.ok(['bald', 'short'].includes(spec.hair.style), look + ': hair that fits under a beanie');
      assert.equal(spec.bareHair.style, 'fade', look + ': his own hair when the beanie flies off');
      assert.notEqual(spec.idle, 'crossArms', look + ': arms do not cover the chest print');
      const ch = fakeCh(spec);
      gusDecorate(ch, spec);
      const m = names(ch);
      for (const n of ['gus:beanie', 'gus:beanieFold', 'gus:patch', 'gus:print']) {
        assert.ok(m[n], `${look}: ${n} added`);
        let vis = true; for (let o = m[n]; o; o = o.parent) vis = vis && o.visible;
        assert.ok(vis, `${look}: ${n} visible`);
        assert.ok(!Array.isArray(m[n].material) && m[n].material.opacity === 1, `${look}: ${n} opaque material`);
      }
      assert.equal(m['gus:beanie'].parent, ch.joints.head); assert.equal(m['gus:patch'].parent, ch.joints.head);
      assert.equal(m['gus:print'].parent, ch.joints.torso);
      assert.equal('#' + m['gus:beanie'].material.color.getHexString(), spec.beanieColor.toLowerCase(), `${look}: beanie colour`);
      // the beanie covers the top of the head: wider / deeper than the head, from the brow line to above the crown
      ch.root.updateMatrixWorld(true);
      const bb = new THREE.Box3().setFromObject(m['gus:beanie']).union(new THREE.Box3().setFromObject(m['gus:beanieFold']));
      assert.ok(bb.max.x - bb.min.x > HEAD_W && bb.max.z - bb.min.z > HEAD_D, `${look}: beanie wider and deeper than the head`);
      assert.ok(bb.min.y > 0.4 && bb.min.y < 0.5, `${look}: sits on the brow line (${bb.min.y.toFixed(3)})`);
      assert.ok(bb.max.y > HEAD_H + 0.1, `${look}: covers the top of the head`);
      const pb = new THREE.Box3().setFromObject(m['gus:patch']);
      assert.ok(pb.min.z > bb.max.z - 0.01, `${look}: patch on the front of the fold`);
      // the chest print sits on the hoodie front
      assert.ok(m['gus:print'].position.z > 0.377 / 2, `${look}: print in front of the chest`);
      // NUKE gag: rebuilt with beanie: false → no beanie / patch (his hair is spec.bareHair, see gifts.js launchCap)
      const bare = { ...spec, beanie: false, hair: spec.bareHair };
      const ch2 = fakeCh(bare); gusDecorate(ch2, bare); const m2 = names(ch2);
      assert.ok(!m2['gus:beanie'] && !m2['gus:patch'] && m2['gus:print'], `${look}: beanie off, print stays`);
    }
    // the officer keeps his cap + crossed arms, no beanie
    const o = gusSpec('officer'); const ch3 = fakeCh(o); gusDecorate(ch3, o);
    assert.equal(Object.keys(names(ch3)).length, 0);
  } finally { if (hadDoc) globalThis.document = doc0; else delete globalThis.document; }
  // wiring: actors.js hands decorate the ORIGINAL spec (ch.spec is the engine's copy); the NUKE gives his hair back
  const actors = SRC('actors.js');
  assert.equal((actors.match(/spec\.decorate\(this\.ch, spec\)/g) || []).length, 2, 'both build paths pass the spec');
  assert.match(SRC('gifts.js'), /beanie: false, hair: this\.guardSpec\.bareHair/);
  // the answer close-up: Gus's whole head (beanie included) between the entry card and the caption
  assert.match(SRC('main.js'), /gus: S\(\[0\.88, 1\.8, 1\.16\], \[-1\.75, 1\.35, -3\.65\], 48\)/);
});

// ── N. the "in this town" sting ──────────────────────────────────────────────────────────────────────────────────
test('N. town sting: 0.35 chance, 20 s cooldown, skipped during gifts / thanks / voices, Gus starts 120 ms after it', () => {
  assert.equal(DEFAULTS.sfx.townStingChance, 0.35); assert.equal(DEFAULTS.sfx.townStingCooldown, 20); assert.equal(DEFAULTS.sfx.townStingVolume, 0.9);
  assert.equal(STING_TO_VOICE, 0.12);
  let now = 0; const r = seeded(5);
  const S = new TownSting({ chance: 0.35, cooldown: 20, now: () => now, rnd: r });
  let plays = 0, lastPlay = -99, minGap = 99;
  for (let i = 0; i < 400; i++) { now += 8; if (S.decide({})) { plays++; minGap = Math.min(minGap, now - lastPlay); lastPlay = now; } }
  assert.ok(minGap >= 20, `two stings ${minGap} s apart`);
  assert.ok(plays > 40, `${plays} stings in 400 answers`);
  const A = new TownSting({ chance: 1, cooldown: 0, now: () => 0, rnd: () => 0 });
  assert.equal(A.decide({ gift: true }), false); assert.equal(A.decide({ thanks: true }), false); assert.equal(A.decide({ speaking: true }), false);
  assert.equal(A.decide({}), true);
  assert.equal(new TownSting({ chance: 0 }).decide({}), false);
  assert.ok(fs.existsSync(path.join(LIVE, 'public', 'sfx', 'in_this_town.wav')), 'the clip is there');
  const audio = SRC('audio.js'), game = SRC('game.js');
  assert.match(audio, /\/sfx\/in_this_town\.wav/);
  assert.match(audio, /townStingVolume/);
  const iSting = game.indexOf('this.sound.playTownSting()'), iGus = game.indexOf('gv.say(gline');
  assert.ok(iSting > 0 && iSting < iGus, 'the sting plays before Gus answers');
  // optional /control toggle: the button, the server allow-list and the overlay switch (chance ↔ 0)
  assert.match(fs.readFileSync(path.join(LIVE, 'public', 'control.html'), 'utf8'), /data-action="townSting"/);
  assert.match(fs.readFileSync(path.join(LIVE, 'server.js'), 'utf8'), /'townSting', 'townStingOn', 'townStingOff'/);
  assert.match(game, /case 'townSting': case 'townStingOn': case 'townStingOff':/);
  assert.match(game, /ts\.chance = on \? \(base > 0 \? base : 0\.35\) : 0;/);
});

test('I. soak leaks: unused face / emblem textures leave the GPU, a departed viewer frees its face plane, smaller faces', () => {
  const tex = (n) => ({ n, disposed: 0, dispose() { this.disposed++; } });
  const a = tex('a'), b = tex('b'), c = tex('c');
  const meshes = [{ isMesh: true, name: 'face', material: { map: a } }, { isMesh: true, name: 'emblem', material: { map: b } },
    { isMesh: true, name: 'sign', material: { map: c } }];
  const scene = { traverse(fn) { meshes.forEach(fn); } };
  const S = new CharTexSweeper(scene, { every: 15, idle: 0 });
  assert.equal(S.update(10), 0);
  assert.equal(S.update(6), 0, 'everything still worn');
  meshes[0].material = { map: tex('a2') };          // the face changed expression: the old texture is not on anyone
  meshes.splice(1, 1);                              // the citizen with the emblem left
  S.update(16);
  assert.equal(a.disposed, 1); assert.equal(b.disposed, 1);
  assert.equal(c.disposed, 0, 'only faces and emblems are swept');
  assert.equal(S.freed, 2);
  S.update(16); assert.equal(a.disposed, 1, 'freed once');
  // a face that blinked / changed expression BETWEEN two sweeps is still freed (watchCharacter records every swap)
  const faceMat = { map: tex('f0') }, shirt = { map: tex('e0') };
  const root = { traverse(fn) { [{ isMesh: true, name: 'face', material: faceMat }, { isMesh: true, name: 'emblem', material: shirt }].forEach(fn); } };
  watchCharacter(root);
  const blink = tex('f1'), smile = tex('f2');
  faceMat.map = blink; faceMat.map = smile; faceMat.map = faceMat.map;   // swaps between sweeps
  meshes.length = 0; meshes.push({ isMesh: true, name: 'face', material: faceMat });   // the character wears only `smile`
  S.update(16);
  assert.equal(blink.disposed, 1); assert.equal(smile.disposed, 0, 'the face it wears stays');
  assert.equal(shirt.map.disposed, 1, 'an emblem nobody wears is freed');
  assert.equal(faceMat.map, smile, 'the face material still works as before');
  // with the default idle time a texture used a moment ago (a blink) stays on the GPU; it goes once it is idle
  const S2 = new CharTexSweeper({ traverse() {} }, { every: 15 });
  const winkMat = { map: tex('w0') }; watchCharacter({ traverse(fn) { fn({ isMesh: true, name: 'face', material: winkMat }); } });
  const wink = tex('w1'); winkMat.map = wink; winkMat.map = tex('w2');
  S2.update(16); assert.equal(wink.disposed, 0, 'used 16 s ago: kept');
  S2.update(16); assert.equal(wink.disposed, 1, 'idle for 32 s: freed');
  const main = SRC('main.js'), actors = SRC('actors.js');
  assert.match(main, /new CharTexSweeper\(world\.scene/); assert.match(main, /texSweep\.update\(dt\)/);
  assert.match(actors, /function disposeCharacter\(ch\)/); assert.match(actors, /if \(old\) disposeCharacter\(old\)/);
  assert.equal((actors.match(/watchCharacter\(this\.ch\.root\)/g) || []).length, 2, 'every build / rebuild is watched');
  assert.match(SRC('avatar.js'), /face: \{ scale: 1\.2, stroke: 1\.3, res: 384, sclera: true \}/);
});

// ── the viewer's comment: read out, shown only in their speech bubble (streamer, Dec 10) ───────────────────────────
test('viewer comment: no second copy as the bottom caption (still read; Gus keeps his caption); timing contract kept', async () => {
  assert.equal(DEFAULTS.ceremony.viewerCaption, false);
  const cer = SRC('ceremony.js');
  assert.match(cer, /if \(who === 'viewer' && this\.C\.viewerCaption !== true\) return this\._silentSay\(o, tok\);/);
  const { Ceremony } = await import('../public/game/ceremony.js');
  let hidden = 0;
  const fake = { cap: { classList: { remove: () => { hidden++; } } }, _capTok: 1, _capTimers: [] };
  // follow mode: resolves after the voice finishes (+ hold), not before
  const p = Ceremony.prototype._silentSay.call(fake, { text: 'let me in please', follow: true, hold: 0 }, 1);
  let done = false; p.then(() => { done = true; });
  p.begin(5); p.at(0.5);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(done, false, 'waits for the voice');
  p.finish();
  assert.equal(await p, true);
  assert.equal(hidden, 1, 'the old caption is hidden');
  // the comment is still read: game.js still queues it on the narrator
  assert.match(SRC('game.js'), /const voice = sayLine \? this\.narrator\.say\(sayLine, \{ prio: 'comment'/);
});

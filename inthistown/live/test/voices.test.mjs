// Every viewer gets their own voice (public/game/voicepick.js): deterministic hash(username) → voice + pitch/speed.
//
//   node --test test/voices.test.mjs        (also part of `npm test`)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickViewerVoice, voicePool, voiceSeed } from '../public/game/voicepick.js';

// what Edge offers (a few of its "Online (Natural)" voices + the local Windows ones)
const EDGE = [
  { name: 'Microsoft David - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Zira - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US' },
  { name: 'Microsoft Sonia Online (Natural) - English (United Kingdom)', lang: 'en-GB' },
  { name: 'Microsoft Ryan Online (Natural) - English (United Kingdom)', lang: 'en-GB' },
  { name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR' },
  { name: 'Microsoft Jenny Online (Natural) - English (United States)', lang: 'en-US' },
];
// what LIVE Studio / OBS often has: just the Windows voices
const WIN = [{ name: 'Microsoft David Desktop - English (United States)', lang: 'en-US' }, { name: 'Microsoft Zira Desktop - English (United States)', lang: 'en-US' }, { name: 'Microsoft Mark - English (United States)', lang: 'en-US' }];

test('same person = same voice, pitch and speed every time (and whatever order the voices are listed in)', () => {
  for (const u of ['kayla', 'Rudy_99', 'zed', '🌹rosa🌹', 'a']) {
    const a = pickViewerVoice(u, EDGE), b = pickViewerVoice(u, [...EDGE].reverse());
    assert.deepEqual(a, b, u);
    assert.deepEqual(pickViewerVoice(u.toUpperCase(), EDGE), a, 'case does not matter');
  }
  assert.equal(voiceSeed('kayla'), voiceSeed('kayla'));
  assert.notEqual(voiceSeed('ana1'), voiceSeed('ana2'));
});

test('natural English voices first: no robotic or French voice while natural English ones exist', () => {
  const pool = voicePool(EDGE).map((v) => v.name);
  assert.ok(pool.length === 5 && pool.every((n) => /Online \(Natural\)/.test(n) && /English/.test(n)), pool.join(' | '));
  for (let i = 0; i < 200; i++) assert.match(pickViewerVoice('viewer' + i, EDGE).name, /Natural.*English/);
});

test('Gus and the cousin keep their voices: viewers avoid them while others are left', () => {
  const gus = 'Microsoft Guy Online (Natural) - English (United States)';
  for (let i = 0; i < 200; i++) assert.notEqual(pickViewerVoice('v' + i, EDGE, { avoid: [gus] }).name, gus);
  // only the Gus voice exists: share it, but never at Gus's pitch
  for (let i = 0; i < 200; i++) {
    const p = pickViewerVoice('v' + i, [{ name: gus, lang: 'en-US' }], { avoid: [gus], keepAway: [{ name: gus, pitch: 0.7 }] });
    assert.equal(p.name, gus);
    assert.ok(Math.abs(p.pitch - 0.7) >= 0.17, `${p.pitch}`);
  }
});

test('with only 2-3 Windows voices people still sound different (pitch / speed spread)', () => {
  const combos = new Set(), voices = new Set();
  for (let i = 0; i < 60; i++) { const p = pickViewerVoice('user' + i, WIN); combos.add(`${p.name}|${p.pitch}|${p.rate}`); voices.add(p.name); }
  assert.equal(voices.size, 3, 'all three voices get used');
  assert.ok(combos.size >= 40, `${combos.size} different voices for 60 viewers`);
  for (let i = 0; i < 300; i++) {
    const p = pickViewerVoice('u' + i, WIN, { baseRate: 1.02, basePitch: 1 });
    assert.ok(p.pitch >= 0.5 && p.pitch <= 1.7 && p.rate >= 0.75 && p.rate <= 1.3, JSON.stringify(p));
  }
  const flat = pickViewerVoice('kayla', WIN, { spread: 0 });
  assert.equal(flat.pitch, 1); assert.equal(flat.rate, 1);
});

test('server (Windows engine) voice names as plain strings work, and no voices at all is safe', () => {
  const p = pickViewerVoice('kayla', ['Microsoft David Desktop', 'Microsoft Zira Desktop']);
  assert.ok(['Microsoft David Desktop', 'Microsoft Zira Desktop'].includes(p.name));
  const none = pickViewerVoice('kayla', []);
  assert.equal(none.name, null); assert.ok(none.pitch > 0);
});

// Rosa / priority-pass arrivals (public/game/spectacles.js): the variant list, the random pick (never twice in a row),
// the light set on the LOW preset, and the cheap-props rules. The 3D itself runs in test/arrival_screens.mjs.
//
//   node --test test/arrivals.test.mjs        (also part of `npm test`)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULTS } from '../public/game/config.js';

// \r\n → \n: a Windows checkout (core.autocrlf=true) has CRLF line endings
const SRC = fs.readFileSync(new URL('../public/game/spectacles.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const list = (name) => JSON.parse(SRC.match(new RegExp(`export const ${name} = (\\[[^\\]]*\\])`))[1].replace(/'/g, '"'));
const ROSA_VARIANTS = list('ROSA_VARIANTS'), ROSA_LIGHT = list('ROSA_LIGHT');
/** spectacles.js' own pickRosa / lowGfx, run on a stand-in object (the module itself needs the browser) */
const method = (name) => { const m = SRC.match(new RegExp(`\\n  ${name}\\(\\) \\{([\\s\\S]*?)\\n  \\}\\n`)); return new Function('ROSA_LIGHT', `return function () {${m[1]}\n}`)(ROSA_LIGHT); };
const pickRosa = method('pickRosa');
const lowGfx = (G) => { const m = SRC.match(/lowGfx\(\) \{ (.*) \}/); return new Function('G0', `const self = { cfg: { graphics: G0 } }; return (function () { ${m[1]} }).call(self);`)(G); };

test('arrivals: 9 variants (5 new), each has its own animation method, all on by default', () => {
  assert.equal(ROSA_VARIANTS.length, 9);
  for (const v of ['skate', 'teleport', 'jetpack', 'trampoline', 'manhole']) assert.ok(ROSA_VARIANTS.includes(v), v);
  for (const v of ROSA_VARIANTS) assert.match(SRC, new RegExp(`\\n  async rosa_${v}\\(a, to, \\{`), v);
  assert.deepEqual(DEFAULTS.spectacles.rosaVariants, ROSA_VARIANTS);
  const shipped = JSON.parse(fs.readFileSync(new URL('../config.json', import.meta.url), 'utf8'));
  assert.deepEqual(shipped.spectacles.rosaVariants, ROSA_VARIANTS);
});

test('arrivals: picked at random, never the same one twice in a row; a one-item list still works', () => {
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const S = { C: { rosaVariants: ROSA_VARIANTS }, lastRosa: null, rand, lowGfx: () => false };
  const seen = new Map();
  for (let i = 0; i < 2000; i++) { const v = pickRosa.call(S); assert.notEqual(v, S.lastRosa, `repeat at ${i}`); seen.set(v, (seen.get(v) || 0) + 1); S.lastRosa = v; }
  assert.equal(seen.size, 9);
  for (const [v, n] of seen) assert.ok(n > 2000 / 9 * 0.6, `${v} ${n}x`);
  assert.equal(pickRosa.call({ C: { rosaVariants: ['skate'] }, lastRosa: 'skate', rand, lowGfx: () => false }), 'skate');
});

test('arrivals: on the LOW preset (or after autoLow stepped down) only the light ones play', () => {
  assert.ok(ROSA_LIGHT.every((v) => ROSA_VARIANTS.includes(v)));
  assert.ok(!ROSA_LIGHT.includes('bloom') && !ROSA_LIGHT.includes('parachute') && !ROSA_LIGHT.includes('cannon'), 'the ones that build new meshes / textures each time are out');
  assert.equal(lowGfx({ preset: 'low' }), true);
  assert.equal(lowGfx({ preset: 'normal', fxScale: 0.5 }), true, 'autoLow sets fxScale 0.5');
  assert.equal(lowGfx({ preset: 'normal', fxScale: 0.75 }), false);
  const S = { C: { rosaVariants: ROSA_VARIANTS }, lastRosa: null, rand: Math.random, lowGfx: () => true };
  for (let i = 0; i < 500; i++) { const v = pickRosa.call(S); assert.ok(ROSA_LIGHT.includes(v), v); assert.notEqual(v, S.lastRosa); S.lastRosa = v; }
});

test('arrivals: cheap props — one shared kit, no lights, no shadow casting, speed lines are one instanced mesh, disposed after', () => {
  const kitSrc = SRC.slice(SRC.indexOf('let KIT = null;'), SRC.indexOf('export class Spectacles'));
  assert.match(kitSrc, /userData\.shared = true/);
  const newOnes = SRC.slice(SRC.indexOf('async rosa_skate('), SRC.indexOf('// ═══════════════════════════════════════ verdict gags'));
  assert.doesNotMatch(newOnes, /Light\(|castShadow = true|new THREE\.\w+Geometry\(|new THREE\.Mesh\w*Material\(|CanvasTexture/, 'new arrivals build nothing per arrival: kit only');
  assert.match(SRC, /speedLines\(a, \{[^}]*\} = \{\}\) \{\s*\n\s*const K = kit\(\), cnt = Math\.max\(4, Math\.round\(n \* Math\.min\(1, this\.fx\?\.scale \|\| 1\)\)\)/, 'speed lines follow fxScale');
  assert.match(SRC, /const disposeTree = \(o\) => \{ o\.traverse\(\(x\) => \{ if \(x\.isInstancedMesh\) x\.dispose\(\); if \(x\.geometry && !x\.geometry\.userData\.shared\)/, 'drop() keeps the shared kit, frees instance buffers');
  for (const v of ['skate', 'teleport', 'jetpack', 'trampoline', 'manhole']) {
    const body = SRC.slice(SRC.indexOf(`async rosa_${v}(`), SRC.indexOf('\n  }\n', SRC.indexOf(`async rosa_${v}(`)));
    assert.match(body, /this\.add\(/, v); assert.match(body, /this\.drop\(/, `${v} removes its props`);
  }
});

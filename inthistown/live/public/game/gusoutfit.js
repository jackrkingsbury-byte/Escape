// Gatekeeper Gus's looks (config gus.outfit, URL ?outfit=):
//   'trend'   (default) royal-blue beanie with a gold star, royal-blue hoodie with yellow drawstrings, tiny stars and
//             "in this town!" in chunky yellow print, blue trousers, a happy blocky face, no moustache
//   'hoodie'  mustard beanie with a red house patch, green hoodie with "GUS" on the chest
//   'officer' the old look: navy suit, peaked cap, moustache
// No handle, watermark or logo anywhere. Each look is a normal src/characters.js spec plus at most 5 extra meshes
// (beanie, its fold band, the patch, the side/back hair under it, the chest print) on shared geometry and cached
// materials — cheap.
// The extras are added by spec.decorate(ch, spec), which actors.js calls after every (re)build. NOTE: it must read the
// look from the `spec` argument: ch.spec is the ENGINE's normalised copy (src/characters.js normSpec), which drops every
// field it does not know (beanie, beanieColor, patch, print) — reading ch.spec is why the beanie, the star patch and the
// "in this town!" print never appeared (decorate() quietly added nothing).
// Under a beanie Gus has no engine hair ('bald') + our own short dark trim at the sides/back below the beanie, NOT the
// tall 'fade' pompadour (it reached ~0.12 above the head and stuck forward: it swallowed any beanie). With the beanie off (NUKE gag: rebuild with
// beanie: false) he gets his own hair back: spec.bareHair (the 'fade').
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const OUTFITS = ['trend', 'hoodie', 'officer'];
const ROYAL = '#1f4fd6', YELLOW = '#ffd23f';
const HAIR_C = '#2b1d14';
/** hair under a beanie: none from the engine (its crops / fringes poke through a knitted beanie, the tall fade hides it);
 *  decorate() adds a short dark trim at the sides and back below the beanie instead. Never the tall fade. */
export const BEANIE_HAIR = { style: 'bald', color: HAIR_C };
/** Gus's own hair when the beanie is off (NUKE gag) */
export const BARE_HAIR = { style: 'fade', color: HAIR_C };
// head-local sizes (src/characters.js: HEAD_W 0.64 x HEAD_H 0.58 x HEAD_D 0.56, origin at the neck, face at +z)
const HW = 0.64, HD = 0.56;
const BROW = 0.455;              // top of the eyebrows on the v2 face decal (head-local y): the beanie sits just above

const OFFICER = {
  id: 'gateGuard', skin: '#e0ac69', hair: { style: 'short', color: '#2b1d14' },
  top: { style: 'suit', color: '#2a3a6b', accent: '#ffd23f', emblem: null }, bottom: { style: 'pants', color: '#1f2a4d' },
  shoes: '#1d1d22', accessories: ['cap', 'mustache'], capColor: '#2a3a6b', scale: 1.06, build: 1.12, v2: true,
};

/** the character spec for one of Gus's looks (unknown names fall back to 'trend') */
export function gusSpec(outfit = 'trend') {
  const o = OUTFITS.includes(outfit) ? outfit : 'trend';
  if (o === 'officer') return { ...OFFICER, outfit: o, happy: false, idle: 'crossArms' };
  const trend = o === 'trend';
  return {
    id: 'gateGuard', skin: '#e0ac69', hair: { ...BEANIE_HAIR }, bareHair: { ...BARE_HAIR },
    top: { style: 'hoodie', color: trend ? ROYAL : '#2f9a4e', accent: trend ? YELLOW : '#f4f1e6', emblem: null },
    bottom: { style: 'pants', color: trend ? '#2346a8' : '#3a3f4a' }, shoes: trend ? '#f4f4f6' : '#3a2a1e',
    accessories: [], capColor: trend ? ROYAL : '#d9a521', scale: 1.06, build: 1.12, v2: true,
    outfit: o, happy: true,
    // standing pose at the desk: relaxed arms, so the chest print reads (crossed arms covered "in this town!")
    idle: 'idle',
    beanie: true, beanieColor: trend ? ROYAL : '#d9a521', patch: trend ? 'star' : 'house',
    print: trend ? 'trend' : 'gus',
    decorate,
  };
}

// ── shared pieces ──────────────────────────────────────────────────────────────────────────────────────────────────
const _mat = new Map();
function lambert(key, make) { let m = _mat.get(key); if (!m) { m = make(); _mat.set(key, m); } return m; }
let _geo = null;
function geo() {
  if (_geo) return _geo;
  // knitted crown: a soft rounded block a bit wider / deeper than the head; the fold band (turn-up) at the brow line,
  // wider still; the patch sits on the front of the fold
  const body = new RoundedBoxGeometry(HW + 0.06, 0.27, HD + 0.075, 3, 0.11);
  const fold = new RoundedBoxGeometry(HW + 0.085, 0.135, HD + 0.085, 2, 0.05);
  const patch = new THREE.PlaneGeometry(0.15, 0.15);
  const chest = new THREE.PlaneGeometry(1, 0.5);
  // the hair that shows under the beanie: a short trim over the ears (both sides) and across the back — one geometry
  const boxes = [
    new THREE.BoxGeometry(0.03, 0.13, 0.36).translate(-(HW / 2 + 0.008), 0, -0.08),
    new THREE.BoxGeometry(0.03, 0.13, 0.36).translate(HW / 2 + 0.008, 0, -0.08),
    new THREE.BoxGeometry(HW - 0.04, 0.2, 0.03).translate(0, -0.03, -(HD / 2 + 0.008)),
  ];
  const trim = new THREE.BufferGeometry();
  {
    const pos = [], nor = [], uv = [], idx = []; let off = 0;
    for (const g of boxes) {
      pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
      for (const i of g.index.array) idx.push(i + off);
      off += g.attributes.position.count; g.dispose();
    }
    trim.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    trim.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    trim.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    trim.setIndex(idx);
  }
  _geo = { body, fold, patch, chest, trim };
  return _geo;
}
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}
function star(g, x, y, r, col) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath(); g.fill();
}
function patchMat(kind) {
  return lambert('patch|' + kind, () => new THREE.MeshLambertMaterial({
    transparent: true, alphaTest: 0.3,
    map: canvasTex(128, 128, (g) => {
      if (kind === 'house') {
        g.fillStyle = '#c8202f'; g.strokeStyle = '#5a0d14'; g.lineWidth = 8;
        g.beginPath(); g.moveTo(64, 14); g.lineTo(116, 58); g.lineTo(100, 58); g.lineTo(100, 114); g.lineTo(28, 114); g.lineTo(28, 58); g.lineTo(12, 58); g.closePath();
        g.stroke(); g.fill();
        g.fillStyle = '#fff3d6'; g.fillRect(54, 76, 20, 38);
      } else {
        star(g, 64, 68, 60, '#8a5a00'); star(g, 64, 66, 52, YELLOW);
      }
    }),
  }));
}
function chestMat(kind) {
  return lambert('chest|' + kind, () => new THREE.MeshLambertMaterial({
    transparent: true, alphaTest: 0.25,
    map: canvasTex(512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
      if (kind === 'gus') {
        g.font = '900 150px "Arial Black", Impact, sans-serif';
        g.lineWidth = 18; g.strokeStyle = '#1b3d20'; g.strokeText('GUS', w / 2, h / 2 + 8);
        g.fillStyle = '#f4f1e6'; g.fillText('GUS', w / 2, h / 2 + 8);
        return;
      }
      // tiny stars all over, then "in this town!" in chunky yellow, two lines
      for (let i = 0; i < 26; i++) {
        const x = (i * 97 + 31) % w, y = (i * 61 + 17) % h;
        if (y > 50 && y < 210 && x > 40 && x < 470) continue;       // keep the print readable
        star(g, x, y, 9, YELLOW);
      }
      g.font = '900 92px "Arial Black", Impact, sans-serif';
      for (const [t, y] of [['in this', 92], ['town!', 182]]) {
        g.lineWidth = 16; g.strokeStyle = '#0f2a7a'; g.strokeText(t, w / 2, y);
        g.fillStyle = YELLOW; g.fillText(t, w / 2, y);
      }
    }),
  }));
}

/**
 * add the beanie + patch + chest print to a freshly built character (called by actors.js after every build).
 * `spec` = the look as given to makeCharacter (ch.spec is the engine's normalised copy without our fields).
 */
export function decorate(ch, spec = null) {
  const S = { ...(ch?.spec || {}), ...(spec || {}) }; const J = ch?.joints;
  if (!J || !J.head || !J.torso) return;
  const G = geo();
  if (S.beanie !== false && S.beanieColor) {
    const col = S.beanieColor;
    // fold band: bottom edge just above the brows, all the way round; crown on top of it, rounded
    const foldY = BROW + 0.0675, z0 = -0.008;
    const fold = new THREE.Mesh(G.fold, lambert('bf|' + col, () => new THREE.MeshLambertMaterial({ color: new THREE.Color(col).multiplyScalar(0.8) })));
    fold.position.set(0, foldY, z0); fold.name = 'gus:beanieFold';
    const body = new THREE.Mesh(G.body, lambert('bn|' + col, () => new THREE.MeshLambertMaterial({ color: col })));
    body.position.set(0, foldY + 0.11, z0 - 0.004); body.name = 'gus:beanie';
    J.head.add(body, fold);
    if (S.patch) {
      const p = new THREE.Mesh(G.patch, patchMat(S.patch));
      p.position.set(0, foldY + 0.004, z0 + (HD + 0.085) / 2 + 0.004); p.name = 'gus:patch';
      J.head.add(p);
    }
    const hc = (S.hair && S.hair.color) || HAIR_C;
    {
      const t = new THREE.Mesh(G.trim, lambert('ht|' + hc, () => new THREE.MeshLambertMaterial({ color: hc })));
      t.position.set(0, BROW - 0.055, 0); t.name = 'gus:hairTrim';
      J.head.add(t);
    }
  }
  if (S.print) {
    const tw = ch._G?.torsoW || 0.64, td = ch._G?.torsoD || 0.37;
    const m = new THREE.Mesh(G.chest, chestMat(S.print));
    const w = tw * 0.8;                     // (behind the drawstrings, above the hoodie pocket)
    m.scale.set(w, w, 1);
    m.position.set(0, 0.26, td / 2 + 0.01); m.name = 'gus:print';
    J.torso.add(m);
  }
}

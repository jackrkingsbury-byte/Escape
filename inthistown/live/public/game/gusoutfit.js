// Gatekeeper Gus's looks (config gus.outfit, URL ?outfit=):
//   'trend'   (default) royal-blue beanie with a gold star, royal-blue hoodie with yellow drawstrings, tiny stars and
//             "in this town!" in chunky yellow print, blue trousers, a happy blocky face, no moustache
//   'hoodie'  mustard beanie with a red house patch, green hoodie with "GUS" on the chest
//   'officer' the old look: navy suit, peaked cap, moustache
// No handle, watermark or logo anywhere. Each look is a normal src/characters.js spec plus at most 4 extra meshes
// (beanie, its fold, the patch, the chest print) on shared geometry and cached materials — cheap.
// The extras are added by spec.decorate(ch), which actors.js calls after every (re)build.
import * as THREE from 'three';

export const OUTFITS = ['trend', 'hoodie', 'officer'];
const ROYAL = '#1f4fd6', YELLOW = '#ffd23f';

const OFFICER = {
  id: 'gateGuard', skin: '#e0ac69', hair: { style: 'short', color: '#2b1d14' },
  top: { style: 'suit', color: '#2a3a6b', accent: '#ffd23f', emblem: null }, bottom: { style: 'pants', color: '#1f2a4d' },
  shoes: '#1d1d22', accessories: ['cap', 'mustache'], capColor: '#2a3a6b', scale: 1.06, build: 1.12, v2: true,
};

/** the character spec for one of Gus's looks (unknown names fall back to 'trend') */
export function gusSpec(outfit = 'trend') {
  const o = OUTFITS.includes(outfit) ? outfit : 'trend';
  if (o === 'officer') return { ...OFFICER, outfit: o, happy: false };
  const trend = o === 'trend';
  return {
    id: 'gateGuard', skin: '#e0ac69', hair: { style: 'fade', color: '#2b1d14' },
    top: { style: 'hoodie', color: trend ? ROYAL : '#2f9a4e', accent: trend ? YELLOW : '#f4f1e6', emblem: null },
    bottom: { style: 'pants', color: trend ? '#2346a8' : '#3a3f4a' }, shoes: trend ? '#f4f4f6' : '#3a2a1e',
    accessories: [], capColor: trend ? ROYAL : '#d9a521', scale: 1.06, build: 1.12, v2: true,
    outfit: o, happy: true,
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
  const body = new THREE.BoxGeometry(0.7, 0.24, 0.62, 1, 1, 1);
  const fold = new THREE.BoxGeometry(0.73, 0.09, 0.65, 1, 1, 1);
  const patch = new THREE.PlaneGeometry(0.17, 0.17);
  const chest = new THREE.PlaneGeometry(1, 0.5);
  _geo = { body, fold, patch, chest };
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

/** add the beanie + patch + chest print to a freshly built character (called by actors.js after every build) */
export function decorate(ch) {
  const S = ch?.spec; const J = ch?.joints;
  if (!S || !J || !J.head || !J.torso) return;
  const G = geo();
  if (S.beanie !== false && S.beanieColor) {
    const col = S.beanieColor;
    const body = new THREE.Mesh(G.body, lambert('bn|' + col, () => new THREE.MeshLambertMaterial({ color: col })));
    body.position.set(0, 0.6, -0.005); body.name = 'gus:beanie';
    const fold = new THREE.Mesh(G.fold, lambert('bf|' + col, () => new THREE.MeshLambertMaterial({ color: new THREE.Color(col).multiplyScalar(0.82) })));
    fold.position.set(0, 0.5, -0.005); fold.name = 'gus:beanieFold';
    J.head.add(body, fold);
    if (S.patch) {
      const p = new THREE.Mesh(G.patch, patchMat(S.patch));
      p.position.set(0, 0.5, 0.33); p.name = 'gus:patch';
      J.head.add(p);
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

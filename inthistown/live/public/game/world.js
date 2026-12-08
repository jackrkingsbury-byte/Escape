// The realtime set: a warm-dusk street leading up to the big TOWN GATE (the hero), a low town wall with the
// citizens' square behind it, houses with lit windows, 12 paper lanterns along the street (lit by likes) and
// party lights. Built once at boot; animated by update(t, dt).
//
// Reuses the channel's engine read-only: the paper lanterns (src/kits/props_home.js makeLantern), the procedural
// brick / shingle / oak / plaster textures (src/real/textures_home.js) and the light colours (src/lib/look.js COLORS).
//
// World units are metres, Y up. The gate stands at z = GATE_Z facing +Z (towards the camera). Outside the town
// (z > GATE_Z) is the street with the queue; inside (z < GATE_Z) is the square with the citizens.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeLantern } from '/src/kits/props_home.js';
import { getHomePBR } from '/src/real/textures_home.js';
import { COLORS } from '/src/lib/look.js';
import { rng, clamp, lerp, noise1 } from '/src/lib/util.js';

export const GATE_Z = -5.0;                    // wall / door plane
export const JUDGE = new THREE.Vector3(0, 0, -3.4);   // where the person stands while the town decides
export const GATE_HALF = 1.3;                   // half the door opening width
export const LANTERN_COUNT = 12;
export const TERRACE_H = 0.45;
// the waiting line: a serpentine between velvet ropes (row A next to the gate, then B, then C). Phone-readability rules
// (FIXER round 1): every slot stays within |x| <= 2.95 so a name tag never runs off the 9:16 frame, slots in a row are
// 1.45 m apart so two 12-letter tags fit side by side, and row C is staggered half a slot against row B. The rows sit
// close to the gate so the front of the line stays above TikTok's chat area (bottom third of the phone screen).
export const QUEUE_SLOTS = [
  [1.5, -2.35], [2.95, -2.35],                                        // A: right of the gate path
  [2.9, -1.3], [1.45, -1.3], [0, -1.3], [-1.45, -1.3], [-2.9, -1.3],  // B: right → left
  [-2.175, -0.25], [-0.725, -0.25], [0.725, -0.25], [2.175, -0.25],  // C: left → right, staggered
].map(([x, z]) => new THREE.Vector3(x, 0, z));                  // step height of the citizens' terraces

// ───────────────────────────────────────── small geometry helpers ─────────────────────────────────────────────────
/** box with UVs in metres (so tiling textures keep their real size) */
function boxM(w, h, d, tile = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];   // px nx py ny pz nz
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
    const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
  }
  return g;
}
/** collects geometries per material and merges them into one mesh each (few draw calls) */
class Batch {
  constructor() { this.parts = new Map(); }
  add(material, geom, { pos = [0, 0, 0], rot = [0, 0, 0], scl = [1, 1, 1], color = null } = {}) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...scl)));
    const c = new THREE.Color(color || '#ffffff');
    const n = g.attributes.position.count, arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(g);
  }
  build(parent, { cast = true, receive = true } = {}) {
    for (const [m, list] of this.parts) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), m);
      mesh.castShadow = cast; mesh.receiveShadow = receive; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh);
    }
    this.parts.clear();
  }
}
function pbrMat(name, { tint = '#ffffff', rough = 1, tile = 1, ns = 0.6 } = {}) {
  const set = getHomePBR(name).repeat(1 / tile, 1 / tile);    // .repeat() clones, the engine's cache stays untouched
  const m = new THREE.MeshStandardMaterial({ color: tint, vertexColors: true, map: set.map, normalMap: set.normalMap, roughness: rough });
  m.normalScale.set(ns, ns);
  return m;
}
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texOf(c, wrap = false) {
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ───────────────────────────────────────── procedural canvases ────────────────────────────────────────────────────
/** cobblestones: rounded stones in offset rows, warm grey, dark joints (one repeat = 2 m) */
function cobbleTexture() {
  const S = 512, [c, g] = canvas(S, S), r = rng(77);
  g.fillStyle = '#2d2420'; g.fillRect(0, 0, S, S);
  const rows = 10, h = S / rows;
  for (let y = 0; y < rows; y++) {
    let x = (y % 2) * h * 0.5 - h;
    while (x < S + h) {
      const w = h * (0.8 + r() * 0.6);
      const l = 0.38 + r() * 0.18, hue = 22 + r() * 16;
      const draw = (ox) => {
        g.fillStyle = `hsl(${hue}, ${10 + r() * 10}%, ${l * 100}%)`;
        g.beginPath(); g.roundRect(x + ox + 3, y * h + 3, w - 6, h - 6, h * 0.35); g.fill();
        g.fillStyle = 'rgba(255,230,200,0.10)'; g.beginPath(); g.roundRect(x + ox + 6, y * h + 5, w - 14, (h - 10) * 0.45, h * 0.3); g.fill();
      };
      draw(0); if (x + w > S) draw(-S); if (x < 0) draw(S);
      x += w;
    }
  }
  for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.08})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return texOf(c, true);
}
/** big square paving for the town square */
function pavingTexture() {
  const S = 512, [c, g] = canvas(S, S), r = rng(91);
  g.fillStyle = '#4a3a33'; g.fillRect(0, 0, S, S);
  const n = 4, s = S / n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    g.fillStyle = `hsl(${28 + r() * 10}, 22%, ${46 + r() * 10}%)`; g.fillRect(x * s + 4, y * s + 4, s - 8, s - 8);
  }
  for (let k = 0; k < 3000; k++) { g.fillStyle = `rgba(0,0,0,${r() * 0.07})`; g.fillRect(r() * S, r() * S, 2, 2); }
  return texOf(c, true);
}
/** dusk sky: deep blue → violet → peach glow at the horizon, a few stars, a big soft moon */
function skyTexture() {
  const W = 540, H = 960, [c, g] = canvas(W, H), r = rng(5);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#141a3d'); grd.addColorStop(0.22, '#2e2a63'); grd.addColorStop(0.42, '#6b3f7a');
  grd.addColorStop(0.58, '#d0667a'); grd.addColorStop(0.7, '#ffa36b'); grd.addColorStop(0.8, '#ffc98a'); grd.addColorStop(1, '#ffd9a0');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) {
    const y = Math.pow(r(), 1.8) * H * 0.42, a = (1 - y / (H * 0.42)) * (0.4 + r() * 0.6);
    g.fillStyle = `rgba(255,245,230,${a.toFixed(2)})`; g.beginPath(); g.arc(r() * W, y, 0.6 + r() * 1.4, 0, 7); g.fill();
  }
  const mx = W * 0.78, my = H * 0.17;
  const mg = g.createRadialGradient(mx, my, 10, mx, my, 120); mg.addColorStop(0, 'rgba(255,240,215,0.55)'); mg.addColorStop(1, 'rgba(255,240,215,0)');
  g.fillStyle = mg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(mx, my, 30, 0, 7); g.fill();
  g.fillStyle = 'rgba(220,200,180,0.35)'; g.beginPath(); g.arc(mx - 8, my - 6, 7, 0, 7); g.arc(mx + 10, my + 8, 5, 0, 7); g.fill();
  // soft clouds near the horizon
  for (let i = 0; i < 14; i++) {
    const y = H * (0.5 + r() * 0.16), x = r() * W, w = 60 + r() * 140;
    g.fillStyle = `rgba(255,${150 + r() * 60},${130 + r() * 40},${0.10 + r() * 0.12})`;
    g.beginPath(); g.ellipse(x, y, w, 10 + r() * 12, 0, 0, 7); g.fill();
  }
  const t = texOf(c); return t;
}
/** sunny day sky (default): saturated blue → pale horizon, a warm sun, big puffy 3D-ish clouds (shaded undersides) */
function daySkyTexture() {
  const W = 540, H = 960, [c, g] = canvas(W, H), r = rng(9);
  const grd = g.createLinearGradient(0, 0, 0, H);
  grd.addColorStop(0, '#1e74ff'); grd.addColorStop(0.3, '#3d9bff'); grd.addColorStop(0.55, '#79c4ff');
  grd.addColorStop(0.72, '#b8e4ff'); grd.addColorStop(0.86, '#e6f7ff'); grd.addColorStop(1, '#fff6d8');
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  const sx = W * 0.8, sy = H * 0.14;
  const sg = g.createRadialGradient(sx, sy, 8, sx, sy, 170); sg.addColorStop(0, 'rgba(255,250,215,0.95)'); sg.addColorStop(0.25, 'rgba(255,240,170,0.45)'); sg.addColorStop(1, 'rgba(255,240,170,0)');
  g.fillStyle = sg; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(sx, sy, 34, 0, 7); g.fill();
  // puffy clouds: a cluster of circles, lit top (white) and a lilac-blue shaded bottom → reads as 3D
  const cloud = (cx, cy, s) => {
    const blobs = [];
    for (let i = 0; i < 7; i++) blobs.push([cx + (i - 3) * 22 * s + (r() - 0.5) * 10 * s, cy - Math.sin((i / 6) * Math.PI) * 22 * s + (r() - 0.5) * 6 * s, (20 + r() * 16) * s * (1 - Math.abs(i - 3) * 0.1)]);
    g.fillStyle = 'rgba(150,175,230,0.85)';
    for (const [x, y, rr] of blobs) { g.beginPath(); g.arc(x + 3 * s, y + 7 * s, rr, 0, 7); g.fill(); }
    g.fillStyle = '#ffffff';
    for (const [x, y, rr] of blobs) { g.beginPath(); g.arc(x, y, rr, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(cx - 80 * s, cy, 160 * s, 6 * s);
  };
  for (let i = 0; i < 9; i++) cloud(r() * W, H * (0.08 + r() * 0.52), 0.5 + r() * 0.75);
  return texOf(c);
}
/** the arch sign: "IN THIS TOWN…" painted on a wooden board */
function signTexture(text1 = 'IN THIS TOWN…', text2 = 'HUSS! HUSS!') {
  const W = 1024, H = 300, [c, g] = canvas(W, H), r = rng(12);
  g.fillStyle = '#6b4126'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? '#7a4a2b' : '#704429'; g.fillRect(0, i * (H / 9), W, H / 9 - 3); }
  for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(40,20,8,${r() * 0.25})`; g.fillRect(r() * W, r() * H, 20 + r() * 80, 1.5); }
  g.strokeStyle = '#3a2212'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  let fs = 150; g.font = `${fs}px "ITT Luckiest", "Luckiest Guy", Impact, sans-serif`;
  while (g.measureText(text1).width > W - 90 && fs > 40) { fs -= 6; g.font = `${fs}px "ITT Luckiest", "Luckiest Guy", Impact, sans-serif`; }
  g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#2a160a'; g.strokeText(text1, W / 2, H * 0.42);
  g.fillStyle = '#ffd23f'; g.fillText(text1, W / 2, H * 0.42);
  g.font = '62px "ITT Nunito", "Nunito", sans-serif'; g.lineWidth = 10; g.strokeText(text2, W / 2, H * 0.82); g.fillStyle = '#fff3d6'; g.fillText(text2, W / 2, H * 0.82);
  return texOf(c);
}
function glowTexture() {
  const [c, g] = canvas(128, 128);
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, 'rgba(255,255,255,0.5)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  return texOf(c);
}
function flameTexture() {
  const [c, g] = canvas(64, 128);
  const grd = g.createRadialGradient(32, 84, 2, 32, 76, 40);
  grd.addColorStop(0, 'rgba(255,255,220,1)'); grd.addColorStop(0.3, 'rgba(255,200,90,0.95)'); grd.addColorStop(0.65, 'rgba(255,110,30,0.55)'); grd.addColorStop(1, 'rgba(255,60,0,0)');
  g.fillStyle = grd; g.beginPath(); g.moveTo(32, 4); g.bezierCurveTo(58, 60, 60, 120, 32, 124); g.bezierCurveTo(4, 120, 6, 60, 32, 4); g.fill();
  return texOf(c);
}

// ───────────────────────────────────────── the set ────────────────────────────────────────────────────────────────
export function buildWorld({ renderer, cfg, title = 'IN THIS TOWN…' }) {
  const scene = new THREE.Scene();
  const DAY = (cfg.world?.time || 'day') !== 'dusk';
  scene.background = DAY ? daySkyTexture() : skyTexture();
  scene.fog = DAY ? new THREE.Fog('#bfe4ff', 30, 74) : new THREE.Fog('#c9786e', 26, 60);
  const shadows = !!cfg.graphics.shadows;

  // ── lights. day (default): bright sun key from front-right, blue sky fill + green bounce, warm rim.
  //    dusk: low warm key from front-left, violet sky fill, peach rim from the setting sun behind the town
  const hemi = DAY ? new THREE.HemisphereLight('#e4f3ff', '#9cc76a', 1.7) : new THREE.HemisphereLight('#ffc7a0', '#3d2b4d', 1.15); scene.add(hemi);
  const key = DAY ? new THREE.DirectionalLight('#fff4dc', 2.9) : new THREE.DirectionalLight('#ffd0a0', 2.0); key.position.set(6, 10, 9); key.target.position.set(0, 0, -3);
  scene.add(key, key.target);
  if (shadows) {
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
    const sc = key.shadow.camera; sc.left = -8; sc.right = 8; sc.top = 9; sc.bottom = -7; sc.near = 1; sc.far = 40; sc.updateProjectionMatrix();
  }
  const rim = new THREE.DirectionalLight(DAY ? '#fff0c0' : COLORS.sunDusk, DAY ? 1.1 : 1.6); rim.position.set(-4, 5, -20); scene.add(rim);

  // ── materials
  const M = {
    stone: pbrMat('brick', { tint: '#c9b8a8', tile: 1.2, ns: 0.8 }),
    wallTop: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.95 }),
    roof: pbrMat('shingle', { tint: '#ffffff', tile: 1.5, ns: 0.7 }),
    wood: pbrMat('oak', { tint: '#ffffff', tile: 1.0, ns: 0.5, rough: 0.85 }),
    plaster: pbrMat('plaster', { tint: '#ffffff', tile: 2, ns: 0.4 }),
    plain: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.45, metalness: 0.7 }),
    window: new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, fog: true }),
  };
  M.window.color.set('#ffd58f');

  // ── ground: cobbled street outside, paved square inside, darker verges
  const cob = cobbleTexture(); cob.repeat.set(7, 12);
  const street = new THREE.Mesh(new THREE.PlaneGeometry(14, 24), new THREE.MeshStandardMaterial({ map: cob, roughness: 0.9, color: '#d8c0b0' }));
  street.rotation.x = -Math.PI / 2; street.position.set(0, 0, GATE_Z + 12); street.receiveShadow = true; scene.add(street);
  const pav = pavingTexture(); pav.repeat.set(10, 6);
  const square = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.MeshStandardMaterial({ map: pav, roughness: 0.92, color: '#d9c4b2' }));
  square.rotation.x = -Math.PI / 2; square.position.set(0, -0.002, GATE_Z - 12); square.receiveShadow = true; scene.add(square);
  const verge = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshStandardMaterial({ color: DAY ? '#6fbf45' : '#4b5a3a', roughness: 1 }));
  verge.rotation.x = -Math.PI / 2; verge.position.set(0, -0.01, GATE_Z + 14); verge.receiveShadow = true; scene.add(verge);

  const B = new Batch(), Bw = new Batch();   // Bw = unlit glowing windows (no shadows)
  const r = rng(2024);

  // ── the town wall (low, so the citizens behind it stay visible) with crenellations
  const WALL_H = 1.2, WALL_D = 0.7;
  for (const s of [-1, 1]) {
    const x0 = s * (GATE_HALF + 1.3), x1 = s * 14, len = Math.abs(x1 - x0), cx = (x0 + x1) / 2;
    B.add(M.stone, boxM(len, WALL_H, WALL_D, 1.2), { pos: [cx, WALL_H / 2, GATE_Z] });
    B.add(M.wallTop, boxM(len, 0.12, WALL_D + 0.12), { pos: [cx, WALL_H + 0.06, GATE_Z], color: '#c7b5a5' });
    for (let x = x0 + s * 0.4; Math.abs(x) < 14; x += s * 0.9) B.add(M.stone, boxM(0.45, 0.35, WALL_D, 1.2), { pos: [x, WALL_H + 0.29, GATE_Z] });
  }
  // ── gate towers
  const TW = 1.3, TH = 4.8;
  for (const s of [-1, 1]) {
    const x = s * (GATE_HALF + TW / 2);
    B.add(M.stone, boxM(TW, TH, TW + 0.2, 1.2), { pos: [x, TH / 2, GATE_Z] });
    B.add(M.wallTop, boxM(TW + 0.25, 0.18, TW + 0.45), { pos: [x, TH + 0.09, GATE_Z], color: '#bfae9f' });
    for (const [dx, dz] of [[-0.48, -0.52], [0.48, -0.52], [-0.48, 0.52], [0.48, 0.52], [0, 0.52], [0, -0.52], [-0.48, 0], [0.48, 0]])
      B.add(M.stone, boxM(0.36, 0.42, 0.36, 1.2), { pos: [x + dx, TH + 0.39, GATE_Z + dz] });
    // pointy roof
    B.add(M.roof, new THREE.ConeGeometry(1.1, 1.9, 4, 1), { pos: [x, TH + 1.45, GATE_Z], rot: [0, Math.PI / 4, 0], color: '#c2453a' });
    B.add(M.metal, new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), { pos: [x, TH + 2.65, GATE_Z], color: '#3a3530' });
    // arrow-slit windows, glowing
    for (const y of [2.5, 3.8]) Bw.add(M.window, new THREE.PlaneGeometry(0.22, 0.55), { pos: [x, y, GATE_Z + TW / 2 + 0.105], color: '#ffc070' });
  }
  // arch beam + keystone
  B.add(M.stone, boxM(GATE_HALF * 2 + 0.2, 0.95, TW * 0.9, 1.2), { pos: [0, 3.78, GATE_Z] });
  B.add(M.wallTop, boxM(GATE_HALF * 2 + 0.3, 0.14, TW * 0.9 + 0.2), { pos: [0, 4.32, GATE_Z], color: '#bfae9f' });
  for (const x of [-0.95, -0.32, 0.32, 0.95]) B.add(M.stone, boxM(0.36, 0.36, 0.5, 1.2), { pos: [x, 4.57, GATE_Z + 0.25] });

  // ── terraces behind the wall: the citizens stand on rising steps so the whole crowd watches the gate
  for (let k = 1; k <= 3; k++) {
    const z0 = GATE_Z - 1.9 - (k - 1) * 1.0, z1 = GATE_Z - 7.5, h = k * TERRACE_H;
    B.add(M.stone, boxM(17, h, z0 - z1, 1.2), { pos: [0, h / 2, (z0 + z1) / 2], color: '#d8c8b8' });
    B.add(M.wallTop, boxM(17, 0.08, 0.3), { pos: [0, h + 0.04, z0 - 0.15], color: '#e6d6c4' });
  }

  // ── houses: a row inside the town (behind the citizens) and a few along the street outside
  const HOUSE_COLS = ['#f2d7b0', '#e8b9a0', '#cfe0c8', '#f4e2a6', '#d9c3e6', '#f0c9c0', '#c8dbe8'];
  const ROOF_COLS = ['#b8443a', '#7a4a8a', '#3f6fb8', '#c26a2e', '#5a7a3a', '#9a3a4a'];
  function house(x, z, w, h, d, rotY = 0) {
    const col = HOUSE_COLS[Math.floor(r() * HOUSE_COLS.length)], roofC = ROOF_COLS[Math.floor(r() * ROOF_COLS.length)];
    const grp = new THREE.Group(); grp.position.set(x, 0, z); grp.rotation.y = rotY; grp.updateMatrixWorld();
    const add = (batch, mat, geom, o) => {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(...(o.pos || [0, 0, 0])), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(o.rot || [0, 0, 0]))), new THREE.Vector3(1, 1, 1));
      m.premultiply(grp.matrixWorld);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); m.decompose(p, q, s);
      batch.add(mat, geom, { pos: p.toArray(), rot: new THREE.Euler().setFromQuaternion(q).toArray().slice(0, 3), color: o.color });
    };
    add(B, M.plaster, boxM(w, h, d, 2), { pos: [0, h / 2, 0], color: col });
    add(B, M.wood, boxM(w + 0.1, 0.18, d + 0.1), { pos: [0, 0.09, 0], color: '#6b4a34' });
    // roof: two slabs + gable triangles
    const pitch = 0.62, half = w / 2 + 0.25, slab = half / Math.cos(pitch), rh = Math.tan(pitch) * (w / 2);
    for (const s of [-1, 1]) add(B, M.roof, boxM(slab, 0.16, d + 0.5, 1.5), { pos: [s * half / 2, h + rh / 2 + 0.05, 0], rot: [0, 0, -s * pitch], color: roofC });
    const tri = new THREE.Shape(); tri.moveTo(-w / 2, 0); tri.lineTo(w / 2, 0); tri.lineTo(0, rh); tri.closePath();
    for (const s of [-1, 1]) add(B, M.plaster, new THREE.ShapeGeometry(tri), { pos: [0, h, s * d / 2], rot: [0, s > 0 ? 0 : Math.PI, 0], color: col });
    add(B, M.plaster, boxM(0.4, 1.0, 0.4, 2), { pos: [w * 0.25, h + rh * 0.7, -d * 0.1], color: '#8a6a5a' });  // chimney
    // door + windows (front face +Z)
    add(B, M.wood, boxM(0.8, 1.5, 0.08), { pos: [-w * 0.22, 0.75, d / 2 + 0.03], color: '#7a3f2a' });
    const rows = Math.max(1, Math.floor((h - 0.6) / 1.3)), cols = Math.max(1, Math.floor(w / 1.2));
    for (let ry = 0; ry < rows; ry++) for (let cx = 0; cx < cols; cx++) {
      const wx = -w / 2 + (cx + 0.5) * (w / cols), wy = 1.25 + ry * 1.3;
      if (ry === 0 && Math.abs(wx + w * 0.22) < 0.6) continue;
      const lit = r() < 0.8, warm = lit ? new THREE.Color('#ffffff').multiplyScalar(0.75 + r() * 0.35) : new THREE.Color('#3a3550');
      add(B, M.wood, boxM(0.62, 0.72, 0.06), { pos: [wx, wy, d / 2 + 0.02], color: '#3a2a20' });
      add(Bw, M.window, new THREE.PlaneGeometry(0.5, 0.6), { pos: [wx, wy, d / 2 + 0.056], color: '#' + warm.getHexString() });
      add(B, M.wood, boxM(0.62, 0.05, 0.08), { pos: [wx, wy, d / 2 + 0.07], color: '#3a2a20' });
    }
  }
  // inside the town, behind the square
  let hx = -13;
  while (hx < 13) { const w = 2.4 + r() * 1.6; if (Math.abs(hx + w / 2) > 0.1) house(hx + w / 2, GATE_Z - 9.5 - r() * 1.2, w, 3.2 + r() * 2.2, 3); hx += w + 0.15; }
  hx = -11;
  while (hx < 11) { const w = 2.6 + r() * 1.4; house(hx + w / 2, GATE_Z - 15, w, 4 + r() * 2.5, 3); hx += w + 0.3; }
  // outside, along the street (turned to face the street)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = GATE_Z + 2.5 + i * 3.4; house(s * 7.3, z, 3.0, 2.8 + r() * 1.6, 3.4, -s * Math.PI / 2); }

  // ── lantern poles on the town wall (facing the street), wires strung between them
  const POLE_Z = GATE_Z + WALL_D / 2 + 0.12, POLE_TOP = 3.25, poles = [GATE_HALF + 1.45, 4.35, 6.4];
  for (const s of [-1, 1]) for (const x of poles) {
    B.add(M.wood, boxM(0.16, POLE_TOP - 0.6, 0.16), { pos: [s * x, 0.6 + (POLE_TOP - 0.6) / 2, POLE_Z], color: '#5a3a24' });
    B.add(M.metal, new THREE.SphereGeometry(0.07, 8, 6), { pos: [s * x, POLE_TOP + 0.04, POLE_Z], color: '#d9b45a' });
  }
  // ── velvet-rope barriers for the serpentine line (brass posts + red ropes)
  const ropeRuns = [[0.7, 2.3, -1.82], [-2.3, 3.4, -0.78]];      // [x0, x1, z] (open ends = the serpentine's turns)
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#b3122e', roughness: 0.55 });
  for (const [x0, x1, z] of ropeRuns) {
    const n = Math.max(1, Math.round((x1 - x0) / 1.2));
    let prev = null;
    for (let i = 0; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n;
      B.add(M.metal, new THREE.CylinderGeometry(0.05, 0.05, 0.85, 8), { pos: [x, 0.425, z], color: '#d9b45a' });
      B.add(M.metal, new THREE.SphereGeometry(0.075, 8, 6), { pos: [x, 0.88, z], color: '#e8c770' });
      B.add(M.metal, new THREE.CylinderGeometry(0.16, 0.18, 0.05, 12), { pos: [x, 0.025, z], color: '#b8963f' });
      if (prev !== null) {
        const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8; pts.push(new THREE.Vector3(lerp(prev, x, u), 0.8 - Math.sin(Math.PI * u) * 0.16, z)); }
        const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 10, 0.03, 5), ropeMat); m.castShadow = shadows; scene.add(m);
      }
      prev = x;
    }
  }
  B.build(scene, { cast: shadows, receive: true });
  Bw.build(scene, { cast: false, receive: false });

  // the wires: thin sagging tubes between posts
  const wireMat = new THREE.MeshBasicMaterial({ color: '#2a1e18' });
  const lanternSpots = [];
  // two wires per side on the span next to the gate (the outer span is off-screen in the 9:16 frame): 6 lanterns a side,
  // all 12 visible. The lower wire hangs a little looser and its lanterns sit between the upper ones. They bunch towards
  // the gate (|x| <= 3.75) because the outer end of the span (x 4.35) is cut off by the 9:16 frame edge.
  const wires = [{ y: POLE_TOP - 0.05, sag: 0.3, us: [0.07, 0.31, 0.55], row: 0 }, { y: POLE_TOP - 1.05, sag: 0.22, us: [0.19, 0.43, 0.62], row: 1 }];
  for (const s of [-1, 1]) for (const W of wires) {
    const a = new THREE.Vector3(s * poles[0], W.y, POLE_Z), b = new THREE.Vector3(s * poles[1], W.y, POLE_Z);
    const pts = []; for (let i = 0; i <= 16; i++) { const u = i / 16, p = a.clone().lerp(b, u); p.y -= Math.sin(Math.PI * u) * W.sag; pts.push(p); }
    const curve = new THREE.CatmullRomCurve3(pts);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.012, 4), wireMat));
    for (const u of W.us) { const p = curve.getPoint(u); lanternSpots.push({ p, row: W.row }); }
  }
  // order lanterns: top row first, nearest the gate first, alternating sides → they "fill up" outwards as likes come in
  lanternSpots.sort((A, B2) => A.row - B2.row || Math.abs(A.p.x) - Math.abs(B2.p.x) || A.p.x - B2.p.x);
  const lanterns = lanternSpots.slice(0, LANTERN_COUNT).map(({ p }, i) => {
    // darker paper so an unlit lantern reads as "off"; a strong glow so a lit one clearly reads as "on"
    const L = makeLantern({ size: 0.26, cord: 0.08, seed: i + 3, glow: 2.0, paper: '#ab8c63', color: COLORS.lantern });
    L.scale.setScalar(1.75); L.position.copy(p); scene.add(L);
    return { obj: L, lit: 0, target: 0, flare: 0, pulse: 0, swing: 0 };
  });
  // one shared warm light per side that brightens with the number of lit lanterns
  const lanternLights = [-1, 1].map((s) => { const l = new THREE.PointLight(COLORS.lantern, 0, 12, 1.6); l.position.set(s * 4.5, 2.4, GATE_Z + 1.6); scene.add(l); return l; });

  // ── gate doors (each leaf is a pivot at its hinge; opening swings them INTO the town)
  const doorMat = M.wood;
  const doors = [-1, 1].map((s) => {
    const pivot = new THREE.Group(); pivot.position.set(s * GATE_HALF, 0, GATE_Z); scene.add(pivot);
    const Bd = new Batch(), W = GATE_HALF, H = 3.3;
    for (let i = 0; i < 5; i++) Bd.add(doorMat, boxM(W / 5 - 0.02, H, 0.16), { pos: [-s * (W / 10 + i * W / 5), H / 2, 0], color: i % 2 ? '#8a5530' : '#7d4b2a' });
    for (const y of [0.55, 1.65, 2.75]) {
      Bd.add(M.metal, boxM(W - 0.05, 0.12, 0.2), { pos: [-s * W / 2, y, 0.02], color: '#2c2826' });
      for (let k = 0; k < 4; k++) Bd.add(M.metal, new THREE.SphereGeometry(0.035, 6, 4), { pos: [-s * (0.15 + k * (W - 0.3) / 3), y, 0.12], color: '#55504a' });
    }
    Bd.add(M.metal, new THREE.TorusGeometry(0.11, 0.025, 6, 14), { pos: [-s * (W - 0.25), 1.55, 0.14], color: '#c9a24a' });   // ring handle
    Bd.build(pivot, { cast: shadows, receive: true });
    return pivot;
  });
  let doorOpen = 0, doorTarget = 0;

  // ── the sign on the arch
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.95, 0.86), new THREE.MeshStandardMaterial({ map: signTexture(title), roughness: 0.8, emissive: '#ffb060', emissiveIntensity: 0.12, emissiveMap: null }));
  sign.position.set(0, 3.78, GATE_Z + TW * 0.45 + 0.02); scene.add(sign);

  // ── torches on the towers (flame sprite + glow + point light)
  const flameTex = flameTexture(), glowTex = glowTexture();
  const torches = [-1, 1].map((s) => {
    const g = new THREE.Group(); g.position.set(s * (GATE_HALF + 0.32), 2.7, GATE_Z + TW / 2 + 0.22); scene.add(g);
    const holder = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.045, 0.45, 8), new THREE.MeshStandardMaterial({ color: '#2c2420', roughness: 0.6, metalness: 0.5 }));
    g.add(holder);
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: flameTex, color: '#ffffff', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
    flame.position.y = 0.42; flame.scale.set(0.42, 0.75, 1); g.add(flame);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: '#ff9a40', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55 }));
    glow.position.y = 0.35; glow.scale.setScalar(2.4); g.add(glow);
    const light = new THREE.PointLight('#ffa050', 6, 9, 1.6); light.position.set(0, 0.4, 0.4); g.add(light);
    return { g, flame, glow, light, seed: s > 0 ? 3 : 7 };
  });
  // a warm glow over the square so the citizens read
  const squareLight = new THREE.PointLight('#ffb070', 14, 16, 1.4); squareLight.position.set(0, 4.5, GATE_Z - 4); scene.add(squareLight);
  // party lights (off until a TOWN PARTY)
  const partyLights = ['#ff4fa3', '#3ee0c8', '#ffd23f'].map((c, i) => { const l = new THREE.PointLight(c, 0, 18, 1.2); l.position.set((i - 1) * 4, 5, GATE_Z - 4); scene.add(l); return l; });
  let party = 0;

  // ── fireflies / floating embers for life
  const emberN = 40, emberGeo = new THREE.BufferGeometry(), emberPos = new Float32Array(emberN * 3), emberSeed = [];
  for (let i = 0; i < emberN; i++) { emberSeed.push([r() * 16 - 8, r() * 4 + 0.6, GATE_Z - 6 + r() * 16, r() * 10]); }
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: glowTex, color: '#ffc070', size: 0.22, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }));
  scene.add(embers);

  // ───────────────────────────────────────── API ───────────────────────────────────────────────────────────────
  const api = {
    scene, lanterns, doors, torches, key,
    /** 0 = closed, 1 = wide open */
    setDoor(open) { doorTarget = clamp(open, 0, 1); },
    get doorOpen() { return doorOpen; },
    /** number of lit lanterns (0..12); newly lit ones flare */
    setLanternsLit(n) {
      lanterns.forEach((L, i) => { const want = i < n ? 1 : 0; if (want && !L.target) { L.flare = 1; L.swing = 0.25; } L.target = want; });
    },
    pulseLantern(i, amount = 1) { const L = lanterns[i]; if (L) { L.pulse = Math.max(L.pulse, amount); L.swing += 0.08 * amount; } },
    flareAll() { lanterns.forEach((L, i) => setTimeout(() => { L.flare = 1; L.swing += 0.2; }, i * 70)); },
    setParty(on) { party = on ? 1 : 0; },
    update(t, dt) {
      // doors ease towards target (slightly springy)
      doorOpen += (doorTarget - doorOpen) * Math.min(1, dt * (doorTarget > doorOpen ? 3.2 : 4.0));
      doors[0].rotation.y = doorOpen * 1.75; doors[1].rotation.y = -doorOpen * 1.75;
      // torches flicker
      for (const T of torches) {
        const f = 1 + 0.18 * noise1(t * 7, T.seed) + 0.1 * noise1(t * 19, T.seed + 2);
        T.flame.scale.set(0.42 * (0.9 + 0.1 * f), 0.75 * f, 1); T.light.intensity = 6 * f; T.glow.material.opacity = 0.45 * f;
      }
      // lanterns
      let litSum = 0;
      lanterns.forEach((L, i) => {
        L.lit += (L.target - L.lit) * Math.min(1, dt * 4);
        L.flare *= Math.exp(-dt * 3.5); L.pulse *= Math.exp(-dt * 4); L.swing *= Math.exp(-dt * 1.2);
        const sw = L.swing * Math.sin(t * 3.1 + i);
        const partyPulse = party ? 0.5 * Math.max(0, Math.sin(t * 8.1 + i * 0.7)) : 0;
        L.obj.userData.set(t, { lit: L.lit, flare: L.flare, pulse: L.pulse + partyPulse, swing: sw });
        litSum += L.lit;
      });
      lanternLights.forEach((l) => { l.intensity = 2.2 * litSum / LANTERN_COUNT * 6; });
      // party lights sweep
      partyLights.forEach((l, i) => {
        const target = party ? 40 * (0.6 + 0.4 * Math.sin(t * 6 + i * 2.1)) : 0;
        l.intensity += (target - l.intensity) * Math.min(1, dt * 6);
        l.position.x = Math.sin(t * 1.3 + i * 2.1) * 5; l.position.z = GATE_Z - 4 + Math.cos(t * 1.1 + i) * 2.5;
      });
      // embers drift
      for (let i = 0; i < emberN; i++) {
        const [x, y, z, s] = emberSeed[i];
        emberPos[i * 3] = x + Math.sin(t * 0.3 + s) * 0.8; emberPos[i * 3 + 1] = y + Math.sin(t * 0.5 + s * 2) * 0.4; emberPos[i * 3 + 2] = z + Math.cos(t * 0.25 + s) * 0.6;
      }
      emberGeo.attributes.position.needsUpdate = true;
    },
  };
  return api;
}

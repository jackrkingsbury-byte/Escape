// Gift VFX for the LIVE overlay — everything the gift effects (gifts.js) draw:
//
//   Particles  one InstancedMesh per kind with a HARD capacity (rose petals, cash bills, hearts, sparkles, stars,
//              glitter, puffs). Spawning past the cap silently recycles the oldest particle, so a flood of gifts can
//              never tank the frame rate. ~7 draw calls for every particle on screen.
//   Props      cartoon bomb (classic / galaxy), money cannon, ice-cream cone, crown, GG letters, heart eyes, dizzy
//              stars, soot face, hammer, spotlight beam, "<name>'s TOWN" sign plate, gold statues.
//   Screen     white flash, red alarm vignette, giant headline text, 3-2-1 countdown, comic pop words, UP NEXT chips
//              (DOM, z-index 41-46: always UNDER the DEMO badge at z 50).
//   Camera     trauma-style shake, punch-in zoom towards a focus point, slow-motion time scale.
//
// Nothing here knows about gifts or viewers; gifts.js choreographs. All geometry/materials are made once and shared;
// per-effect objects are removed + disposed when they finish.

import * as THREE from 'three';
import { makeCharacter } from '/src/characters.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rand = (a, b) => a + Math.random() * (b - a);
const easeOutBack = (u) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
const TITLE_FONT = '"ITT Luckiest", "Luckiest Guy", Impact, sans-serif';
const BODY_FONT = '"ITT Nunito", "Nunito", "Arial Black", sans-serif';

// ═══════════════════════════════════════════ canvas textures ════════════════════════════════════════════════════
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function tex(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function heartPath(g, cx, cy, s) {
  g.beginPath(); g.moveTo(cx, cy + s * 0.35);
  g.bezierCurveTo(cx - s * 0.95, cy - s * 0.25, cx - s * 0.45, cy - s * 0.95, cx, cy - s * 0.45);
  g.bezierCurveTo(cx + s * 0.45, cy - s * 0.95, cx + s * 0.95, cy - s * 0.25, cx, cy + s * 0.35); g.closePath();
}
function starPath(g, cx, cy, ro, ri, n = 5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = rot + i * Math.PI / n; g[i ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  g.closePath();
}
const TEX = {};
function T(name) {
  if (TEX[name]) return TEX[name];
  let c, g;
  switch (name) {
    case 'heart': [c, g] = cnv(128, 128); heartPath(g, 64, 70, 70); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 8; g.strokeStyle = 'rgba(120,0,40,.9)'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(40, 46, 10, 6, -0.6, 0, TAU); g.fill(); break;
    case 'star': [c, g] = cnv(128, 128); starPath(g, 64, 66, 58, 25); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 7; g.strokeStyle = 'rgba(110,60,0,.9)'; g.stroke(); break;
    case 'sparkle': { [c, g] = cnv(128, 128); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.fillStyle = '#fff'; starPath(g, 64, 64, 62, 7, 4, 0); g.fill(); break; }
    case 'glitter': { [c, g] = cnv(32, 32); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.4, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); break; }
    case 'petal': [c, g] = cnv(64, 96); g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(32, 92); g.bezierCurveTo(-6, 60, 4, 6, 32, 4); g.bezierCurveTo(60, 6, 70, 60, 32, 92); g.fill();
      g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.moveTo(32, 88); g.quadraticCurveTo(28, 40, 32, 10); g.lineTo(34, 10); g.quadraticCurveTo(32, 40, 33, 88); g.fill(); break;
    case 'bill': {
      [c, g] = cnv(256, 120);
      g.fillStyle = '#2f8a3e'; g.fillRect(0, 0, 256, 120); g.fillStyle = '#9be27a'; g.fillRect(8, 8, 240, 104);
      g.fillStyle = '#4fae52'; g.fillRect(16, 16, 224, 88);
      g.fillStyle = '#c8f5a8'; g.beginPath(); g.ellipse(128, 60, 34, 38, 0, 0, TAU); g.fill();
      g.fillStyle = '#1d5a28'; g.font = `82px ${TITLE_FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$', 128, 66);
      g.font = `30px ${TITLE_FONT}`; g.fillStyle = '#e8ffd8'; g.fillText('100', 50, 38); g.fillText('100', 206, 90);
      break;
    }
    case 'soot': {
      [c, g] = cnv(256, 256);
      for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(25,20,18,${rand(0.35, 0.7)})`; g.beginPath(); g.ellipse(rand(30, 226), rand(50, 230), rand(18, 46), rand(12, 34), rand(0, 3), 0, TAU); g.fill(); }
      g.globalCompositeOperation = 'destination-out';      // keep the eyes readable
      for (const x of [86, 170]) { g.beginPath(); g.ellipse(x, 120, 34, 30, 0, 0, TAU); g.fill(); }
      break;
    }
    case 'waffle': {
      [c, g] = cnv(128, 128); g.fillStyle = '#d99a4e'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#9c6327'; g.lineWidth = 6;
      for (let i = -128; i < 256; i += 26) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
      break;
    }
    case 'swirl': {   // galaxy bomb surface
      [c, g] = cnv(512, 256);
      const gr = g.createLinearGradient(0, 0, 512, 256); gr.addColorStop(0, '#1b0b4a'); gr.addColorStop(0.5, '#5a1fa8'); gr.addColorStop(1, '#0d1f6b');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = ['rgba(255,120,230,.55)', 'rgba(120,220,255,.5)', 'rgba(255,240,180,.45)'][k]; g.lineWidth = 14 - k * 3;
        g.beginPath(); for (let a = 0; a < 14; a += 0.05) { const r = 6 + a * 9, x = 256 + Math.cos(a + k * 2.1) * r * 1.8, y = 128 + Math.sin(a + k * 2.1) * r * 0.8; g[a ? 'lineTo' : 'moveTo'](x, y); } g.stroke();
      }
      for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(255,255,255,${rand(0.4, 1)})`; g.beginPath(); g.arc(rand(0, 512), rand(0, 256), rand(0.8, 2.6), 0, TAU); g.fill(); }
      break;
    }
    default: [c, g] = cnv(4, 4); g.fillStyle = '#fff'; g.fillRect(0, 0, 4, 4);
  }
  TEX[name] = tex(c);
  return TEX[name];
}
/** text label texture (Luckiest Guy, thick outline). Returns {texture, aspect}. */
export function labelTexture(text, { color = '#ffd23f', stroke = '#2a160a', bg = null, font = TITLE_FONT, h = 160, pad = 40, maxW = 2048 } = {}) {
  const [m, mg] = cnv(4, 4); mg.font = `${h}px ${font}`;
  const w = Math.min(maxW, Math.ceil(mg.measureText(text).width + pad * 2));
  const [c, g] = cnv(w, Math.ceil(h * 1.45));
  if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(4, 4, w - 8, c.height - 8, 30); g.fill(); g.lineWidth = 10; g.strokeStyle = stroke; g.stroke(); }
  let fs = h; g.font = `${fs}px ${font}`;
  while (g.measureText(text).width > w - pad * 1.5 && fs > 20) { fs -= 4; g.font = `${fs}px ${font}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = fs * 0.16; g.strokeStyle = stroke; g.strokeText(text, w / 2, c.height * 0.54);
  g.fillStyle = color; g.fillText(text, w / 2, c.height * 0.54);
  return { texture: tex(c), aspect: w / c.height };
}

// ═══════════════════════════════════════════ particles ══════════════════════════════════════════════════════════
// kind → { cap, geometry, material, billboard }
const KINDS = {
  petal:   { cap: 260, billboard: false, geo: () => new THREE.PlaneGeometry(0.16, 0.24), mat: () => new THREE.MeshBasicMaterial({ map: T('petal'), alphaTest: 0.4, side: THREE.DoubleSide }) },
  bill:    { cap: 420, billboard: false, geo: () => new THREE.PlaneGeometry(0.44, 0.21), mat: () => new THREE.MeshBasicMaterial({ map: T('bill'), side: THREE.DoubleSide }) },
  heart:   { cap: 160, billboard: true,  geo: () => new THREE.PlaneGeometry(0.42, 0.42), mat: () => new THREE.MeshBasicMaterial({ map: T('heart'), alphaTest: 0.35, depthWrite: true }) },
  star:    { cap: 140, billboard: true,  geo: () => new THREE.PlaneGeometry(0.42, 0.42), mat: () => new THREE.MeshBasicMaterial({ map: T('star'), alphaTest: 0.35 }) },
  sparkle: { cap: 360, billboard: true,  geo: () => new THREE.PlaneGeometry(0.5, 0.5), mat: () => new THREE.MeshBasicMaterial({ map: T('sparkle'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }) },
  glitter: { cap: 520, billboard: true,  geo: () => new THREE.PlaneGeometry(0.14, 0.14), mat: () => new THREE.MeshBasicMaterial({ map: T('glitter'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }) },
  puff:    { cap: 300, billboard: false, geo: () => new THREE.IcosahedronGeometry(0.5, 1), mat: () => new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true, emissive: '#3a2a40', emissiveIntensity: 0.6 }) },
};
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _p = V(), _s = V(), _c = new THREE.Color(), _zAxis = V(0, 0, 1);

class Pool {
  constructor(scene, kind) {
    const K = KINDS[kind]; this.kind = kind; this.cap = K.cap; this.billboard = K.billboard;
    this.additive = kind === 'sparkle' || kind === 'glitter';
    this.mesh = new THREE.InstancedMesh(K.geo(), K.mat(), this.cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set('#fff'));
    this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    this.mesh.count = 0; this.mesh.renderOrder = this.additive ? 5 : 2;
    scene.add(this.mesh);
    this.list = [];
  }
  spawn(o) {
    if (this.list.length >= this.cap) this.list.shift();          // hard cap: recycle the oldest
    const p = {
      x: o.pos.x, y: o.pos.y, z: o.pos.z, vx: o.vel?.x || 0, vy: o.vel?.y || 0, vz: o.vel?.z || 0,
      g: o.gravity ?? 9.8, drag: o.drag ?? 0, life: o.life ?? 2, age: -(o.delay || 0), size: o.size ?? 1, size1: o.size1 ?? o.size ?? 1,
      grow: o.grow ?? 0.12, rx: o.rot?.x ?? rand(0, TAU), ry: o.rot?.y ?? rand(0, TAU), rz: o.rot?.z ?? rand(0, TAU),
      sx: o.spin?.x ?? 0, sy: o.spin?.y ?? 0, sz: o.spin?.z ?? 0, color: new THREE.Color(o.color || '#ffffff'),
      flutter: o.flutter || 0, fph: rand(0, TAU), floor: o.floor ?? -Infinity, rest: 0, wobble: o.wobble || 0, stretch: o.stretch || 0,
    };
    this.list.push(p); if (this.list.length > (this.peak || 0)) this.peak = this.list.length;   // peak: for tests
    return p;
  }
  update(dt, camQuat) {
    const L = this.list; let n = 0;
    for (let i = 0; i < L.length; i++) {
      const p = L[i];
      p.age += dt;
      if (p.age >= p.life) { L[i] = L[L.length - 1]; L.pop(); i--; continue; }
      if (p.age < 0) continue;
      if (p.rest) { /* lying on the ground */ }
      else {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
        if (p.flutter) { p.vx += Math.sin(p.age * 5 + p.fph) * p.flutter * dt; p.vz += Math.cos(p.age * 4 + p.fph) * p.flutter * dt; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        p.rx += p.sx * dt; p.ry += p.sy * dt; p.rz += p.sz * dt;
        if (p.y < p.floor) { p.y = p.floor + 0.01; p.rest = 1; p.rx = -Math.PI / 2; p.ry = 0; }
      }
      // size: pop in, grow towards size1, shrink out over the last 25 %
      const u = p.age / p.life;
      let sc = p.size + (p.size1 - p.size) * Math.min(1, u * 1.2);
      sc *= Math.min(1, p.age / p.grow) * (u > 0.75 ? Math.max(0, 1 - (u - 0.75) / 0.25) : 1);
      if (p.wobble) sc *= 1 + Math.sin(p.age * 18 + p.fph) * p.wobble;
      _p.set(p.x, p.y, p.z);
      if (this.billboard) { _q.copy(camQuat).multiply(_q2.setFromAxisAngle(_zAxis, p.rz)); }
      else _q.setFromEuler(_e.set(p.rx, p.ry, p.rz));
      _s.set(sc, sc * (1 + p.stretch * Math.min(2, Math.abs(p.vy) * 0.08)), sc);
      _m4.compose(_p, _q, _s);
      this.mesh.setMatrixAt(n, _m4);
      _c.copy(p.color); if (this.additive) _c.multiplyScalar(u > 0.6 ? Math.max(0, 1 - (u - 0.6) / 0.4) : 1);
      this.mesh.setColorAt(n, _c);
      n++;
    }
    this.mesh.count = n;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  }
  clear() { this.list.length = 0; this.mesh.count = 0; }
}

export class Particles {
  constructor(scene, camera) {
    this.camera = camera; this.pools = {};
    this.scale = 1;              // config graphics.fxScale: the "low" preset keeps ~half of all particles
    for (const k of Object.keys(KINDS)) this.pools[k] = new Pool(scene, k);
  }
  spawn(kind, o) {
    if (this.scale < 1 && Math.random() > this.scale) return null;      // thinned out on weak machines
    return this.pools[kind].spawn(o);
  }
  update(dt) { const q = this.camera.quaternion; for (const p of Object.values(this.pools)) p.update(dt, q); }
  clear() { for (const p of Object.values(this.pools)) p.clear(); }
  count() { let n = 0; for (const p of Object.values(this.pools)) n += p.list.length; return n; }

  // ── recipes ──
  /** rose petals raining down on a spot */
  petals(at, n = 60, spread = 1.4, h = 3.5) {
    const cols = ['#ff2d55', '#e0123a', '#ff5c8a', '#c40f30', '#ff8fb0'];
    for (let i = 0; i < n; i++) this.spawn('petal', { pos: V(at.x + rand(-spread, spread), at.y + h + rand(0, 2.5), at.z + rand(-spread, spread) * 0.6), vel: V(rand(-0.5, 0.5), rand(-1.5, -0.3), rand(-0.3, 0.3)),
      gravity: 1.2, drag: 1.6, flutter: 4, life: rand(2.6, 3.8), size: rand(0.8, 1.3), spin: V(rand(-6, 6), rand(-6, 6), rand(-6, 6)), color: cols[i % cols.length], floor: 0.02, delay: rand(0, 0.6) });
  }
  sparkleBurst(at, n = 30, { color = '#fff4b0', speed = 3.5, life = 0.9, size = 0.7, up = 1 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), e = rand(-0.3, 1.2), sp = speed * rand(0.4, 1);
      this.spawn('sparkle', { pos: at.clone(), vel: V(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp * up + 1, Math.sin(a) * Math.cos(e) * sp * 0.6), gravity: 2, drag: 2.2, life: life * rand(0.7, 1.2), size: size * rand(0.6, 1.2), size1: 0.1, rot: V(0, 0, rand(0, TAU)), spin: V(0, 0, rand(-4, 4)), color });
    }
  }
  glitterBurst(at, n = 60, { speed = 5, life = 1.6, colors = ['#ffe36b', '#ff6bd0', '#7af0ff', '#ffffff', '#b98cff'] } = {}) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), e = rand(-0.2, 1.3), sp = speed * rand(0.3, 1);
      this.spawn('glitter', { pos: at.clone(), vel: V(Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp, Math.sin(a) * Math.cos(e) * sp * 0.7), gravity: 3, drag: 1.4, life: life * rand(0.6, 1.3), size: rand(0.8, 1.8), wobble: 0.4, color: colors[i % colors.length] });
    }
  }
  heartsFrom(at, n = 14, { colors = ['#ff3b7a', '#ff6fa5', '#ff1f4e', '#ff9cc4'], life = 2.2, speed = 1.6 } = {}) {
    for (let i = 0; i < n; i++) this.spawn('heart', { pos: at.clone().add(V(rand(-0.3, 0.3), rand(-0.2, 0.3), rand(-0.2, 0.2))), vel: V(rand(-1, 1) * speed, rand(1.4, 2.6) * speed, rand(-0.3, 0.6)),
      gravity: -0.6, drag: 1.8, life: life * rand(0.7, 1.2), size: rand(0.5, 1.0), size1: rand(0.9, 1.3), rot: V(0, 0, rand(-0.4, 0.4)), wobble: 0.08, color: colors[i % colors.length], delay: i * 0.03 });
  }
  starsBurst(at, n = 12, { speed = 4, life = 1.2, color = '#ffd23f', size = 0.8 } = {}) {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rand(-0.2, 0.2); this.spawn('star', { pos: at.clone(), vel: V(Math.cos(a) * speed, Math.sin(a) * speed * 0.8 + 1.5, rand(-0.5, 0.8)), gravity: 4, drag: 1.5, life: life * rand(0.8, 1.2), size: size * rand(0.7, 1.2), rot: V(0, 0, rand(0, TAU)), spin: V(0, 0, rand(-6, 6)), color }); }
  }
  /** dust / smoke puffs around a point on the ground */
  dust(at, n = 10, { color = '#d8c8b4', size = 0.7, speed = 1.6, life = 0.9 } = {}) {
    for (let i = 0; i < n; i++) { const a = rand(0, TAU); this.spawn('puff', { pos: at.clone().add(V(0, 0.15, 0)), vel: V(Math.cos(a) * speed * rand(0.5, 1), rand(0.3, 1.2), Math.sin(a) * speed * rand(0.5, 1) * 0.6), gravity: -0.3, drag: 3, life: life * rand(0.7, 1.3), size: size * rand(0.4, 0.8), size1: size * rand(0.9, 1.5), color, grow: 0.08 }); }
  }
  /** a fountain of cash bills from a muzzle along `dir` */
  cash(at, dir, n = 6, { speed = 9 } = {}) {
    for (let i = 0; i < n; i++) {
      const d = dir.clone().add(V(rand(-0.45, 0.45), rand(-0.15, 0.35), rand(-0.25, 0.25))).normalize();
      this.spawn('bill', { pos: at.clone(), vel: d.multiplyScalar(speed * rand(0.55, 1.1)), gravity: 3.2, drag: 1.25, flutter: 5, life: rand(4.5, 6.5), size: rand(0.9, 1.25), spin: V(rand(-7, 7), rand(-5, 5), rand(-7, 7)), floor: 0.02 });
    }
  }
  /** cash raining straight down over an area */
  cashRain(center, w = 7, d = 5, n = 12) {
    for (let i = 0; i < n; i++) this.spawn('bill', { pos: V(center.x + rand(-w, w) / 2, center.y + rand(5, 8), center.z + rand(-d, d) / 2), vel: V(rand(-0.4, 0.4), rand(-1.5, 0), rand(-0.3, 0.3)), gravity: 2.2, drag: 1.3, flutter: 6, life: rand(4, 5.5), size: rand(0.9, 1.2), spin: V(rand(-6, 6), rand(-4, 4), rand(-6, 6)), floor: 0.02 });
  }
}

// ═══════════════════════════════════════════ props ══════════════════════════════════════════════════════════════
const MAT = {};
function M(name) {
  if (MAT[name]) return MAT[name];
  const S = (o) => new THREE.MeshStandardMaterial(o);
  const m = {
    bomb: () => S({ color: '#1d1b22', roughness: 0.25, metalness: 0.3 }),
    bombCap: () => S({ color: '#6d6a72', roughness: 0.4, metalness: 0.8 }),
    fuse: () => S({ color: '#c9a46a', roughness: 0.9 }),
    galaxy: () => S({ map: T('swirl'), roughness: 0.25, metalness: 0.2, emissive: '#5a2aa8', emissiveMap: T('swirl'), emissiveIntensity: 0.7 }),
    gold: () => S({ color: '#ffc531', roughness: 0.28, metalness: 0.85, emissive: '#5a3a00', emissiveIntensity: 0.35 }),
    goldStatue: () => S({ color: '#e7b443', roughness: 0.32, metalness: 0.9, emissive: '#3a2400', emissiveIntensity: 0.45 }),
    cosmicStatue: () => S({ map: T('swirl'), color: '#ffffff', roughness: 0.3, metalness: 0.6, emissive: '#6a3ad8', emissiveMap: T('swirl'), emissiveIntensity: 0.9 }),
    stone: () => S({ color: '#cbbba6', roughness: 0.9 }),
    stoneDark: () => S({ color: '#8e7f6e', roughness: 0.95 }),
    gem: () => S({ color: '#ff2d6a', roughness: 0.1, metalness: 0.2, emissive: '#7a0024', emissiveIntensity: 0.6 }),
    gemB: () => S({ color: '#3ad6ff', roughness: 0.1, metalness: 0.2, emissive: '#00506a', emissiveIntensity: 0.6 }),
    cannon: () => S({ color: '#2fa34a', roughness: 0.35, metalness: 0.4 }),
    waffle: () => S({ map: T('waffle'), roughness: 0.8 }),
    scoopPink: () => S({ color: '#ff8fc1', roughness: 0.55 }),
    scoopWhite: () => S({ color: '#fff4e2', roughness: 0.55 }),
    cherry: () => S({ color: '#e0122f', roughness: 0.2 }),
    wood: () => S({ color: '#8a5a32', roughness: 0.8 }),
    steel: () => S({ color: '#9aa3ad', roughness: 0.35, metalness: 0.85 }),
    beam: () => new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  }[name];
  MAT[name] = m ? m() : S({ color: '#ff00ff' });
  return MAT[name];
}
const mesh = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) => { const o = new THREE.Mesh(geo, mat); o.position.set(...pos); o.rotation.set(...rot); return o; };

/** round cartoon bomb with a lit fuse; `label` is written on a white band facing the camera. Radius ≈ 0.9 × size. */
export function makeBomb({ galaxy = false, label = '' } = {}) {
  const g = new THREE.Group(); g.name = 'Bomb';
  const body = mesh(new THREE.SphereGeometry(0.9, 28, 20), galaxy ? M('galaxy') : M('bomb')); g.add(body);
  const shine = mesh(new THREE.SphereGeometry(0.22, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }), [-0.36, 0.42, 0.62]); shine.scale.set(1, 0.6, 0.4); g.add(shine);
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.26, 16), M('bombCap'), [0, 0.92, 0]));
  const curve = new THREE.CatmullRomCurve3([V(0, 1.02, 0), V(0.1, 1.3, 0.05), V(0.32, 1.45, 0.05), V(0.45, 1.38, 0)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.05, 6), M('fuse')));
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: T('sparkle'), color: '#ffcf5a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false }));
  spark.position.set(0.45, 1.4, 0); spark.scale.setScalar(0.9); g.add(spark);
  if (label) {
    const { texture, aspect } = labelTexture(label, { color: galaxy ? '#ffe7ff' : '#ff3b3b', stroke: '#ffffff', h: 120 });
    const w = Math.min(1.7, 0.42 * aspect);
    const l = mesh(new THREE.PlaneGeometry(w, w / aspect), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }), [0, -0.05, 0.93]);
    g.add(l); g.userData.label = l;
  }
  // a big white star on the side so it reads "toy", never "weapon"
  const st = labelTexture('★', { color: '#ffffff', stroke: '#1d1b22', h: 120, pad: 20 });
  g.add(mesh(new THREE.PlaneGeometry(0.55, 0.55 / st.aspect), new THREE.MeshBasicMaterial({ map: st.texture, transparent: true, depthWrite: false }), [0, 0.45, 0.8], [-0.5, 0, 0]));
  g.userData.spark = spark;
  g.userData.update = (t) => { const f = 0.75 + 0.35 * Math.sin(t * 40) + 0.2 * Math.sin(t * 23); spark.scale.setScalar(0.7 * f + 0.3); spark.material.rotation = t * 7; };
  return g;
}

/** chunky cartoon money cannon (held at the chest, muzzle along +Z) */
export function makeMoneyCannon() {
  const g = new THREE.Group(); g.name = 'MoneyCannon';
  const barrel = mesh(new THREE.CylinderGeometry(0.2, 0.26, 1.1, 18), M('cannon'), [0, 0, 0.35], [Math.PI / 2, 0, 0]); g.add(barrel);
  for (const z of [-0.1, 0.35, 0.82]) g.add(mesh(new THREE.TorusGeometry(z > 0.8 ? 0.22 : 0.255, 0.05, 8, 20), M('gold'), [0, 0, z]));
  g.add(mesh(new THREE.SphereGeometry(0.27, 14, 10), M('cannon'), [0, 0, -0.2]));
  const s = labelTexture('$', { color: '#ffe36b', stroke: '#1d5a28', h: 120, pad: 16 });
  for (const sx of [1, -1]) g.add(mesh(new THREE.PlaneGeometry(0.3, 0.3 / s.aspect), new THREE.MeshBasicMaterial({ map: s.texture, transparent: true, depthWrite: false }), [sx * 0.262, 0, 0.35], [0, sx * Math.PI / 2, 0]));
  g.userData.muzzle = V(0, 0, 0.95);
  return g;
}

/** ice-cream cone (point down), two scoops and a cherry; ~0.75 m tall */
export function makeIceCream() {
  const g = new THREE.Group(); g.name = 'IceCream';
  g.add(mesh(new THREE.ConeGeometry(0.2, 0.5, 14, 1, true), M('waffle'), [0, 0.25, 0], [Math.PI, 0, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.23, 16, 12), M('scoopPink'), [0, 0.55, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.2, 16, 12), M('scoopWhite'), [0.02, 0.8, 0]));
  g.add(mesh(new THREE.SphereGeometry(0.07, 10, 8), M('cherry'), [0.03, 1.0, 0]));
  return g;
}

/** gold crown (sits on a head; local y = up) */
export function makeCrown(scale = 1) {
  const g = new THREE.Group(); g.name = 'Crown';
  g.add(mesh(new THREE.CylinderGeometry(0.3, 0.28, 0.16, 20, 1, true), M('gold')));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU;
    g.add(mesh(new THREE.ConeGeometry(0.07, 0.2, 6), M('gold'), [Math.sin(a) * 0.28, 0.17, Math.cos(a) * 0.28]));
    g.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), M('gold'), [Math.sin(a) * 0.28, 0.28, Math.cos(a) * 0.28]));
  }
  g.add(mesh(new THREE.SphereGeometry(0.05, 10, 8), M('gem'), [0, 0.02, 0.29]));
  g.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), M('gemB'), [0.2, 0.02, 0.2]));
  g.add(mesh(new THREE.SphereGeometry(0.04, 10, 8), M('gemB'), [-0.2, 0.02, 0.2]));
  g.scale.setScalar(scale);
  return g;
}

/** cartoon hammer (held in a hand: handle along -Y from the grip) */
export function makeHammer() {
  // a big cartoon mallet (reads at phone size)
  const g = new THREE.Group(); g.name = 'Hammer';
  g.add(mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 8), M('wood'), [0, 0.2, 0]));
  g.add(mesh(new THREE.BoxGeometry(0.42, 0.2, 0.2), M('steel'), [0, 0.6, 0]));
  return g;
}

/** a camera-facing sprite with a label texture (world units: height h) */
export function makeLabelSprite(text, { worldH = 1, ...o } = {}) {
  const { texture, aspect } = labelTexture(text, o);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false, depthTest: false, toneMapped: false }));
  s.scale.set(worldH * aspect, worldH, 1); s.renderOrder = 10; s.userData.aspect = aspect;
  return s;
}
export function heartSprite(color = '#ff2d6a', size = 0.2) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T('heart'), color, alphaTest: 0.3, depthTest: false, toneMapped: false }));
  s.scale.setScalar(size); s.renderOrder = 11; return s;
}
export function starSprite(color = '#ffd23f', size = 0.2) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: T('star'), color, alphaTest: 0.3, depthTest: false, toneMapped: false }));
  s.scale.setScalar(size); s.renderOrder = 11; return s;
}
/** soot smudges over a face (child of the head joint: face centre is at y 0.285, front z 0.28) */
export function makeSoot() {
  const m = mesh(new THREE.PlaneGeometry(0.62, 0.6), new THREE.MeshBasicMaterial({ map: T('soot'), transparent: true, depthWrite: false }), [0, 0.29, 0.292]);
  m.renderOrder = 3; return m;
}
/** soft light beam from above (statue reveal) */
export function makeBeam(h = 12, r = 1.6) {
  const m = mesh(new THREE.CylinderGeometry(r * 0.35, r, h, 24, 1, true), M('beam'), [0, h / 2, 0]);
  m.renderOrder = 4; return m;
}

/**
 * Party disco ball: a faceted mirror ball on a rope with coloured light cones sweeping the square and bright
 * dance-floor spots on the cobbles. Returns a Group with update(t) and dispose(); everything is additive + unlit,
 * so it costs a handful of draw calls and no real lights.
 */
export function makeDiscoBall({ ropeLen = 2.2, floorY = 0.02, floorZ = 3.6 } = {}) {
  const g = new THREE.Group();
  const own = [];                                              // geometries/materials to dispose
  const keep = (x) => { own.push(x); return x; };
  // the ball: low-poly sphere, flat-shaded silver so the facets glint
  const ball = new THREE.Mesh(keep(new THREE.IcosahedronGeometry(0.42, 1)),
    keep(new THREE.MeshStandardMaterial({ color: '#dfe6ff', metalness: 0.9, roughness: 0.18, flatShading: true, emissive: '#3a3f66', emissiveIntensity: 0.6 })));
  g.add(ball);
  const rope = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.02, 0.02, ropeLen, 6)), keep(new THREE.MeshBasicMaterial({ color: '#2a2a2a' })));
  rope.position.y = ropeLen / 2 + 0.38; g.add(rope);
  // sweeping light cones (apex at the ball) and floor spots
  const cols = ['#ff3fa4', '#3fd8ff', '#ffe14a', '#7dff6a', '#b06bff', '#ff8a3d'];
  const coneGeo = keep(new THREE.ConeGeometry(0.75, 1, 20, 1, true)); coneGeo.translate(0, -0.5, 0);   // apex at origin, opens downward
  const spotGeo = keep(new THREE.CircleGeometry(0.55, 24)); spotGeo.rotateX(-Math.PI / 2);
  const cones = cols.map((c, i) => {
    const m = new THREE.Mesh(coneGeo, keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
    m.renderOrder = 5; g.add(m);
    const spot = new THREE.Mesh(spotGeo, keep(new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
    spot.renderOrder = 2; g.add(spot);
    return { m, spot, ph: (i / cols.length) * TAU, sp: 0.7 + (i % 3) * 0.25, r: 1.6 + (i % 2) * 1.4 };
  });
  const tmp = V(), up = V(0, 1, 0);
  g.update = (t) => {
    ball.rotation.y = t * 1.6; ball.rotation.x = Math.sin(t * 0.7) * 0.15;
    const h = g.position.y - floorY;                            // ball height above the cobbles
    for (const c of cones) {
      const a = c.ph + t * c.sp;
      // floor point in the group's frame (group sits over the gate, the floor reaches toward the camera)
      tmp.set(Math.cos(a) * c.r * 1.6, -h, Math.sin(a) * c.r * 0.7 + floorZ * 0.5);
      c.spot.position.copy(tmp).setY(-h + 0.03);
      const len = tmp.length();
      c.m.scale.set(0.9 + 0.15 * Math.sin(t * 3 + c.ph), len, 0.9);
      c.m.quaternion.setFromUnitVectors(up, tmp.normalize().negate());   // cone axis (local -Y) points at the spot
      c.m.material.opacity = 0.12 + 0.06 * Math.sin(t * 5 + c.ph);
    }
  };
  g.dispose = () => { g.removeFromParent(); own.forEach((x) => x.dispose && x.dispose()); };
  return g;
}

/**
 * A gold (or cosmic) statue of a viewer's character on a stone plinth with a "NUKED BY <name>" plaque.
 * Built from the same deterministic spec as their queue character, so it is recognisably them.
 */
export function makeStatue(spec, label, { scale = 1.3, cosmic = false, pose = 'cheer' } = {}) {
  const root = new THREE.Group(); root.name = 'Statue';
  const plinthH = 0.7;
  root.add(mesh(new THREE.BoxGeometry(1.5, plinthH, 1.2), M('stone'), [0, plinthH / 2, 0]));
  root.add(mesh(new THREE.BoxGeometry(1.7, 0.14, 1.4), M('stoneDark'), [0, plinthH + 0.07, 0]));
  root.add(mesh(new THREE.BoxGeometry(1.7, 0.14, 1.4), M('stoneDark'), [0, 0.07, 0]));
  const plq = labelTexture(label, { color: '#ffe9a8', stroke: '#3a2408', bg: '#7a5a2a', h: 90, pad: 40 });
  const pw = Math.min(1.42, 0.3 * plq.aspect);
  root.add(mesh(new THREE.PlaneGeometry(pw, pw / plq.aspect), new THREE.MeshBasicMaterial({ map: plq.texture, transparent: true }), [0, plinthH * 0.5, 0.605]));
  const ch = makeCharacter({ ...spec, lod: 'low' });
  const mat = cosmic ? M('cosmicStatue') : M('goldStatue');
  // every body part becomes metal; the face decal keeps its features, tinted gold (the face material is per character)
  ch.root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name === 'face') { o.material.color.set(cosmic ? '#d9c2ff' : '#f2c25a'); return; }
    o.material = mat; o.castShadow = true;
  });
  ch.pose(pose, 0.35, { intensity: 1 }); ch.face('huss', 0);
  ch.root.position.y = plinthH + 0.14;
  root.add(ch.root);
  root.scale.setScalar(scale);
  root.userData.ch = ch;
  root.userData.dispose = () => {
    ch.dispose();
    root.traverse((o) => { if (o.isMesh && o.geometry && o.material !== mat && o.name !== 'face') { o.geometry.dispose(); if (o.material.map && !Object.values(TEX).includes(o.material.map)) o.material.map.dispose(); } });
    root.removeFromParent();
  };
  return root;
}

/** big bouncy "GG" letters (a camera-facing sprite pair) */
/**
 * A ground spotlight for a performer: a glowing ring on the cobbles + a soft additive light cone from above.
 * Returns { root, update(t), dispose() }. Placed by game.js / gifts.js at the performer's feet.
 */
export function makeSpotRing({ color = '#fff2b0', radius = 0.95, coneH = 6.5 } = {}) {
  const root = new THREE.Group();
  const col = new THREE.Color(color);
  const ringMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.RingGeometry(radius * 0.82, radius, 48), ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; root.add(ring);
  const poolMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.82, 40), poolMat);
  pool.rotation.x = -Math.PI / 2; pool.position.y = 0.025; root.add(pool);
  const coneMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const cone = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.18, radius * 0.95, coneH, 32, 1, true), coneMat);
  cone.position.y = coneH / 2; root.add(cone);
  root.renderOrder = 5;
  return {
    root,
    update(t) { const k = 0.85 + Math.sin(t * 6) * 0.15; ringMat.opacity = 0.85 * k; ring.scale.setScalar(1 + Math.sin(t * 3) * 0.04); },
    dispose() { root.removeFromParent(); for (const m of [ring, pool, cone]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}

export function makeGG() {
  const g = new THREE.Group(); g.name = 'GG';
  const cols = ['#ffd23f', '#3ee0c8'];
  ['G', 'G'].forEach((ch, i) => {
    const s = makeLabelSprite(ch, { worldH: 2.1, color: cols[i], stroke: '#2a160a', h: 220, pad: 30 });
    s.position.x = (i - 0.5) * 1.7; g.add(s);
  });
  return g;
}

// ═══════════════════════════════════════════ screen (DOM) effects ═══════════════════════════════════════════════
const CSS = `
#gfx { position:absolute; inset:0; pointer-events:none; }
#gfxFlash { position:absolute; inset:0; background:#fff; opacity:0; z-index:46; }
#gfxAlarm { position:absolute; inset:0; opacity:0; z-index:44; background: radial-gradient(ellipse at 50% 45%, rgba(255,0,0,0) 35%, rgba(255,0,20,.55) 80%, rgba(160,0,10,.85) 100%); }
#gfxAlarm.on { animation: gfxAlarm .5s ease-in-out infinite alternate; }
#gfxAlarm.galaxy { background: radial-gradient(ellipse at 50% 45%, rgba(120,0,255,0) 35%, rgba(130,40,255,.5) 80%, rgba(40,0,120,.85) 100%); }
@keyframes gfxAlarm { from { opacity:.25 } to { opacity:1 } }
.gfxHead { position:absolute; left:50%; z-index:45; text-align:center; white-space:nowrap; transform:translate(-50%,-50%) scale(0); font:150px/0.95 var(--title); color:#ff2a2a;
  -webkit-text-stroke:16px #fff3d6; paint-order:stroke fill; text-shadow:0 10px 0 rgba(0,0,0,.45); letter-spacing:3px; }
.gfxHead small { display:block; font:900 54px/1.1 var(--body); color:#fff; -webkit-text-stroke:9px #2a160a; margin-top:10px; letter-spacing:1px; }
.gfxHead.in { animation: gfxHeadIn .42s ease-out forwards; }
.gfxHead.blink { animation: gfxHeadIn .42s ease-out forwards, gfxBlink .32s steps(2) .45s infinite; }
.gfxHead.out { transition: transform .3s ease-in, opacity .3s; transform:translate(-50%,-50%) scale(var(--s1,1.4)) !important; opacity:0; }
.gfxHead.gold { color:#ffd23f; -webkit-text-stroke-color:#2a160a; }
.gfxHead.green { color:#5bf06a; -webkit-text-stroke-color:#103a14; }
.gfxHead.pink { color:#ff4fa3; -webkit-text-stroke-color:#fff3d6; }
.gfxHead.cosmic { color:#ffe7ff; -webkit-text-stroke-color:#4a1aa8; text-shadow:0 0 30px #b98cff, 0 10px 0 rgba(0,0,0,.45); }
@keyframes gfxHeadIn { 0% { transform:translate(-50%,-50%) scale(var(--s0,1.7)) rotate(-8deg); opacity:0 } 55% { transform:translate(-50%,-50%) scale(1.05) rotate(-3deg); opacity:1 }
  100% { transform:translate(-50%,-50%) scale(1) rotate(-3deg); opacity:1 } }
@keyframes gfxBlink { 50% { color:#ffd23f } }
.gfxCount { position:absolute; left:50%; top:1010px; z-index:45; transform:translate(-50%,-50%) scale(0); font:420px/1 var(--title); color:#fff; -webkit-text-stroke:22px #c40f1f; paint-order:stroke fill;
  text-shadow:0 14px 0 rgba(0,0,0,.4); animation: gfxCount .62s cubic-bezier(.2,1.6,.4,1) forwards; }
@keyframes gfxCount { 0% { transform:translate(-50%,-50%) scale(2.6); opacity:0 } 30% { transform:translate(-50%,-50%) scale(1); opacity:1 } 80% { transform:translate(-50%,-50%) scale(.92); opacity:1 } 100% { transform:translate(-50%,-50%) scale(.5); opacity:0 } }
.gfxPop { position:absolute; z-index:42; transform:translate(-50%,-50%) scale(0) rotate(var(--r,0deg)); font:96px/1 var(--title); color:#fff; -webkit-text-stroke:11px #2a160a; paint-order:stroke fill;
  white-space:nowrap; text-shadow:0 7px 0 rgba(0,0,0,.35); animation: gfxPop var(--d,1.1s) cubic-bezier(.2,1.8,.4,1) forwards; }
@keyframes gfxPop { 0% { transform:translate(-50%,-50%) scale(0) rotate(var(--r,0deg)) } 22% { transform:translate(-50%,-50%) scale(1.25) rotate(var(--r,0deg)) } 40% { transform:translate(-50%,-50%) scale(1) rotate(var(--r,0deg)); opacity:1 }
  85% { transform:translate(-50%,-62%) scale(1) rotate(var(--r,0deg)); opacity:1 } 100% { transform:translate(-50%,-75%) scale(.9) rotate(var(--r,0deg)); opacity:0 } }
#gfxNext { position:absolute; left:20px; top:470px; z-index:41; display:flex; flex-direction:column; gap:8px; align-items:flex-start; }
#gfxNext div { padding:6px 16px 8px; border-radius:20px; background:rgba(22,14,30,.82); color:#fff; font:900 28px/1.1 var(--body); border:3px solid #ffd23f; white-space:nowrap; max-width:520px; overflow:hidden; text-overflow:ellipsis;
  animation: gfxChip .35s cubic-bezier(.2,1.7,.4,1); }
#gfxNext div b { color:#ffd23f; }
#gfxNext div.nuke { border-color:#ff4545; } #gfxNext div.nuke b { color:#ff7a7a; }
@keyframes gfxChip { from { transform:scale(0) } to { transform:scale(1) } }
#dock #gfxNext { position:static; flex-direction:row; flex-wrap:wrap; justify-content:center; }
#dock #gfxNext:empty { display:none; }
.banner.nuke { background: repeating-linear-gradient(-45deg, #ffd23f 0 30px, #1d1b22 30px 60px); color:#fff; }
.banner.nuke .big, .banner.nuke .small { -webkit-text-stroke: 9px #1d1b22; paint-order: stroke fill; }
.banner.nuke .small { -webkit-text-stroke-width: 7px; }
.banner.money { background: linear-gradient(#7cf08a, #2f9a45); color:#fff; }
.banner.money .big { -webkit-text-stroke: 9px #103a14; paint-order: stroke fill; } .banner.money .small { color:#f6ffe8; -webkit-text-stroke: 5px #103a14; paint-order: stroke fill; }
.banner.galaxy { background: linear-gradient(90deg, #1b0b4a, #5a1fa8, #0d1f6b); color:#ffe7ff; box-shadow: 0 0 40px #b98cff, 0 12px 0 rgba(0,0,0,.35); }
.banner.galaxy .big { -webkit-text-stroke: 9px #2a0a6a; paint-order: stroke fill; }
.banner.host { background: linear-gradient(#cfd6e6, #8e9ab5); color:#1d2233; width: 860px; }
.banner.host .big { color:#7a1f16; }   /* the text itself says "HOST · … TEST" (gifts.js hostTest) */
.tag.crown::after { content: " 👑"; }
.tag.party-host::before { content: "🎉 PARTY HOST "; }
.tag.millionaire::before { content: "💰 "; }
`;

export class ScreenFx {
  constructor() {
    if (!document.getElementById('gfxStyle')) { const st = document.createElement('style'); st.id = 'gfxStyle'; st.textContent = CSS; document.head.appendChild(st); }
    const ui = document.getElementById('ui') || document.body;
    this.root = document.createElement('div'); this.root.id = 'gfx'; ui.appendChild(this.root);
    this.flashEl = this.add('div', 'gfxFlash'); this.alarmEl = this.add('div', 'gfxAlarm'); this.nextEl = this.add('div', 'gfxNext');
    this.flashV = 0; this.pops = [];
  }
  add(tag, id) { const e = document.createElement(tag); e.id = id; this.root.appendChild(e); return e; }
  /** white (or tinted) flash that fades over `dur` seconds */
  flash(strength = 1, color = '#ffffff') { this.flashV = Math.max(this.flashV, strength); this.flashEl.style.background = color; }
  alarm(on, galaxy = false) { this.alarmEl.className = on ? (galaxy ? 'on galaxy' : 'on') : ''; this.alarmEl.style.opacity = on ? '' : '0'; }
  /** giant headline (NUKE INCOMING…). Returns a handle with .out() */
  headline(text, small = '', { cls = '', top = 640, blink = false } = {}) {
    const d = document.createElement('div'); d.className = `gfxHead ${cls} ${blink ? 'blink' : 'in'}`; d.style.top = top + 'px';
    // fit: first guess from the letter count (~0.66 em per letter), then MEASURE the laid-out width (both lines,
    // stroke included) and shrink until the widest line fits 1000 px of the 1080 px stage. The fly-in (gfxHeadIn,
    // from 1.7x) and fly-out (to 1.4x) zooms are capped per headline (--s0 / --s1) so a wide one never clips either.
    let fs = Math.round(Math.min(150, 1000 / (Math.max(1, [...String(text)].length) * 0.66)));
    d.style.fontSize = fs + 'px';
    d.textContent = text;
    let sm = null;
    if (small) { sm = document.createElement('small'); sm.textContent = small; d.appendChild(sm); }
    this.root.appendChild(d);
    for (let i = 0; i < 3; i++) {
      const w = Math.max(d.scrollWidth, d.offsetWidth) + 16;          // + the 16 px text stroke
      if (w <= 1000) break;
      fs = Math.floor(fs * 1000 / w); d.style.fontSize = fs + 'px';
    }
    if (sm) { const w = sm.scrollWidth + 18; if (w > 1000) sm.style.fontSize = Math.floor(54 * 1000 / w) + 'px'; }
    const room = 1060 / Math.max(1, d.scrollWidth + 16, sm ? sm.scrollWidth + 18 : 0);   // largest zoom that still fits
    d.style.setProperty('--s0', Math.max(1.05, Math.min(1.7, room)).toFixed(2));
    d.style.setProperty('--s1', Math.max(1.05, Math.min(1.4, room)).toFixed(2));
    let gone = false;
    return { el: d, out: () => { if (gone) return; gone = true; d.classList.add('out'); setTimeout(() => d.remove(), 350); } };
  }
  count(n, color = '#c40f1f') { const d = document.createElement('div'); d.className = 'gfxCount'; d.textContent = String(n); d.style.webkitTextStrokeColor = color; this.root.appendChild(d); setTimeout(() => d.remove(), 700); }
  /** comic pop word over a world point (re-projected every frame while it lives) */
  pop(world, text, { color = '#ffffff', stroke = '#2a160a', size = 96, rot = rand(-10, 10), dur = 1.4, dy = 0 } = {}) {
    const d = document.createElement('div'); d.className = 'gfxPop'; d.textContent = text;
    d.style.color = color; d.style.webkitTextStrokeColor = stroke; d.style.fontSize = size + 'px';
    d.style.setProperty('--r', rot + 'deg'); d.style.setProperty('--d', dur + 's');
    this.root.appendChild(d);
    const p = { el: d, world: world.clone(), dy, until: performance.now() + dur * 1000 + 50 };
    this.pops.push(p); return p;
  }
  /** UP NEXT chips: [{name, effect, nuke}] */
  setNext(items) {
    const key = JSON.stringify(items);
    if (key === this._nextKey) return; this._nextKey = key;
    this.nextEl.innerHTML = '';
    const shown = items.slice(0, 3);
    for (const it of shown) {
      const d = document.createElement('div'); if (it.nuke) d.className = 'nuke';
      const b = document.createElement('b'); b.textContent = 'UP NEXT: ';
      d.append(b, document.createTextNode(`${it.name} ${it.icon || ''}`));
      this.nextEl.appendChild(d);
    }
    if (items.length > 3) { const d = document.createElement('div'); d.textContent = `+${items.length - 3} more gifts`; this.nextEl.appendChild(d); }
  }
  update(dt, camera) {
    if (this.flashV > 0.001) { this.flashV *= Math.exp(-dt * 3.2); this.flashEl.style.opacity = Math.min(1, this.flashV).toFixed(3); }
    else if (this.flashEl.style.opacity !== '0') this.flashEl.style.opacity = '0';
    const now = performance.now();
    this.pops = this.pops.filter((p) => {
      if (now > p.until) { p.el.remove(); return false; }
      _p.copy(p.world).project(camera);
      // keep the whole word on screen: its box stays inside x 60..1020 (a gag at the edge used to cut it in half)
      if (!p.hw) p.hw = Math.min(480, (p.el.offsetWidth || 200) * 0.62);   // scale peaks at 1.25 → ~0.62 of the width
      const x = Math.max(60 + p.hw, Math.min(1020 - p.hw, (_p.x + 1) / 2 * 1080));
      p.el.style.left = x.toFixed(1) + 'px'; p.el.style.top = ((1 - _p.y) / 2 * 1920 + p.dy).toFixed(1) + 'px';
      return true;
    });
  }
  clear() { this.alarm(false); this.flashV = 0; for (const p of this.pops) p.el.remove(); this.pops = []; this.root.querySelectorAll('.gfxHead,.gfxCount').forEach((e) => e.remove()); }
}

// ═══════════════════════════════════════════ camera ═════════════════════════════════════════════════════════════
/** shake (trauma²-scaled smooth noise), punch-in zoom towards a focus point, and slow-motion */
export class CameraFx {
  constructor() { this.trauma = 0; this.zoom = 0; this.zoomTarget = 0; this.focus = V(0, 2, -5); this.t = 0; this.timeScale = 1; this.slowUntil = 0; this.slowTo = 1; }
  shake(amount = 0.5) { this.trauma = Math.min(1.2, this.trauma + amount); }
  punch(focus, amount = 0.3, hold = 0.8) { this.focus.copy(focus); this.zoomTarget = amount; this.zoomHoldUntil = performance.now() + hold * 1000; }
  /** slow motion: scale = 0.2 for `sec` real seconds, then eases back */
  slowmo(scale = 0.25, sec = 0.6) { this.slowTo = scale; this.slowUntil = performance.now() + sec * 1000; }
  update(realDt) {
    this.t += realDt;
    this.trauma = Math.max(0, this.trauma - realDt * 1.1);
    if (this.zoomHoldUntil && performance.now() > this.zoomHoldUntil) { this.zoomTarget = 0; this.zoomHoldUntil = 0; }
    this.zoom += (this.zoomTarget - this.zoom) * Math.min(1, realDt * (this.zoomTarget > this.zoom ? 9 : 2.5));
    const want = performance.now() < this.slowUntil ? this.slowTo : 1;
    this.timeScale += (want - this.timeScale) * Math.min(1, realDt * (want < this.timeScale ? 30 : 3));
  }
  /** apply after the base camera placement */
  apply(camera, baseLook) {
    if (this.zoom < 0.002 && this.trauma < 0.002) return;
    const z = this.zoom;
    const look = _p.copy(baseLook).lerp(this.focus, Math.min(1, z * 1.6));
    camera.position.lerp(this.focus, z * 0.55);
    const s = this.trauma * this.trauma, t = this.t;
    const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.3 + o * 1.7) * 0.4;
    camera.position.x += n(37, 1) * 0.45 * s; camera.position.y += n(41, 2) * 0.35 * s;
    camera.lookAt(look);
    camera.rotateZ(n(29, 3) * 0.045 * s);
  }
}

export { V, rand, clamp, easeOutBack, T as vfxTexture };

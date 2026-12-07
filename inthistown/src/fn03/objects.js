/*
 * src/fn03/objects.js — fn03 3D PROPS. Kept from src/fn02/objects.js (copied, nothing imported from fn01 / fn02):
 *   makePlayerDots(n) → { root, mesh, n, place(i, x, z, s = 1, lift = 0), color(i, hex), resetColors(), commit(count) }
 *   makePadlock({ size }) (used by the chest) · makeChest() → { root, lock, set({ lid = 0, lock = 0, glow = 0, t }) }
 *       (1.6 × 0.95 × 1.05 m wooden box with gold bands; glow 0..1.5 = gold light from inside + a short shaft)
 *   makeVaultDoor() → { root, set({ open = 0, glow }) }   round stone door in a portal set into a mound (fn03: NEVER open)
 *   makeTower() → { root, set({ t, k = 1 }) }             9 m obelisk with a turning ring of light (INFINITE RUINS, L20)
 *   makeBlaster('long' | 'short' | 'stubby', { h }) → cut-out · makeRipple() → { root, set(center, radius, k) }
 *   attachToCam(obj, camSpec, offset, rot)
 * fn03 NEW (script §2.5; all our own generic shapes):
 *   TIER_COL { S, A, B, C, D }
 *   makeSpotPins(spots) → { root, pins[14] { sprite, pos, S, st }, set(i, { k, face: 'q'|'qr'|'icon'|'tier', prev, flip, s, lift,
 *       pulse }), hideAll(), depth(on), fit(camera), size { min 64, max 170, worldH 2.6 } }   (kit.world drives them)
 *   makeSharkJaw() → { root, mouth (local), upper, set({ open = 0, twitch = 0 }) }   ~7 m grey blocky metal shark head on 4
 *       legs, snout toward local +Z (yaw the root so it faces the camera)
 *   makeDish({ h = 2.2 }) → { root, head, set({ yaw, t, k = 1 (pop), blink = 1 }) }
 *   makeRiftSwirl({ r = 2, y = 5 }) → { root, y, set({ k = 0 (opens), t, tilt = 0.35 }) }
 *   makeFlowerField({ n = 300, color }) → { root, headM, set({ center: [x, z], radius = 7, k = 1 (spread), t, rows = false, yaw }) }
 *   makeSilo({ h = 4.6 }) → { root, top (local roof tip), set({ k }) }
 *   makePool({ r = 1.4 }) → { root, set(center, k, ripple = -1 | 0..1, t) }
 *   makeGlowRing({ color }) → { root, set(center, radius, k, t) }   flat glowing ring on the sea (Ruins Reef lagoon)
 *   makeBallDiamond({ at = [x, z], size = 11, yaw }) → { root, home, mound, set({ k (unroll), outline 0..1, fade }) }
 *   makeSkyline() → { root, towers[5] { mesh, pos, h }, set({ k (rise, staggered), t, win = 1 }) }   in the SE town
 *   makeGasStation() → { root, forecourt (local), set({ k }) }   box shop + flat canopy, no sign
 *   makeHut() → { root, set({ k }) }   one plain box hut (WALLY'S REPAIRS)
 *   makeDrop({ color, size }) → { root, set(pos, k, scale) }   the L16 tear
 * Every set(…) is a PURE function of its arguments; kit.resetProps() neutralises every per-film prop every frame.
 * Determinism: geometry from rng(seed); animation only from set() arguments. No clocks, no Math.random.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, clamp, lerp, smooth, ease, hash } from '../lib/util.js';
import { MAP, heightAt, canvasTex, DOT_TEX, GROUND_FX } from './world.js';
import { makeCutout, SIL, iconCanvas } from './props.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const TAU = Math.PI * 2;
const LG = '"ITT Luckiest", sans-serif', NU = '"ITT Nunito", sans-serif';
const toV = (p) => (Array.isArray(p) ? V3(p[0], p[1], p[2]) : p);
const GOLD = '#ffd88a';
const _rb = new Map();
function rbox(w, h, d, r = 0.06, seg = 3) { const k = `${w}|${h}|${d}|${r}|${seg}`; if (!_rb.has(k)) _rb.set(k, new RoundedBoxGeometry(w, h, d, seg, r)); return _rb.get(k); }
function addSprite(color, scale, intensity = 2, order = 60) {
  const m = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: C(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); s.renderOrder = order; s.userData.base = C(color).multiplyScalar(intensity);
  return s;
}
function shadows(o, cast = true, recv = true) { o.traverse((m) => { if (m.isMesh) { m.castShadow = cast; m.receiveShadow = recv; } }); return o; }
export function makePlayerDots(n = 4000) {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.5, emissive: '#ffffff', emissiveIntensity: 0.55 });
  const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.castShadow = false; mesh.receiveShadow = false; mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const white = C('#ffffff');
  for (let i = 0; i < n; i++) mesh.setColorAt(i, white);
  const root = new THREE.Group(); root.name = 'playerDots'; root.add(mesh);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = V3(), S = V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  let colorsDirty = false;
  return {
    root, mesh, n,
    /** dot i at ground point (x, z), scale s, lifted `lift` m (hop) */
    place(i, x, z, s = 1, lift = 0) {
      const y = Math.max(heightAt(x, z), MAP.SEA_Y) + 0.5 * s + lift;
      P.set(x, y, z); S.set(s, s, s); M.compose(P, Q, S); mesh.setMatrixAt(i, M);
    },
    color(i, c) { mesh.setColorAt(i, typeof c === 'string' ? C(c) : c); colorsDirty = true; },
    resetColors() { for (let i = 0; i < n; i++) mesh.setColorAt(i, white); colorsDirty = true; },
    /** hide every dot from `count` on, upload */
    commit(count) {
      for (let i = Math.max(0, count); i < n; i++) mesh.setMatrixAt(i, Z);
      mesh.count = n; mesh.instanceMatrix.needsUpdate = true;
      if (colorsDirty && mesh.instanceColor) { mesh.instanceColor.needsUpdate = true; colorsDirty = false; }
      root.visible = count > 0;
    },
  };
}
const _lockGeo = new Map();
function lockGeos(size) {
  if (_lockGeo.has(size)) return _lockGeo.get(size);
  const bw = 1.0 * size, bh = 0.8 * size, bd = 0.36 * size;
  const body = new RoundedBoxGeometry(bw, bh, bd, 4, 0.12 * size);
  // shackle: a U tube; the left leg is the hinge (pivot at x = −sw/2)
  const sw = 0.62 * size, sh = 0.56 * size, tr = 0.085 * size;
  const pts = [];
  pts.push(V3(-sw / 2, -0.2 * size, 0), V3(-sw / 2, sh - sw / 2, 0));
  for (let i = 1; i < 16; i++) { const a = Math.PI - i / 16 * Math.PI; pts.push(V3(Math.cos(a) * sw / 2, sh - sw / 2 + Math.sin(a) * sw / 2, 0)); }
  pts.push(V3(sw / 2, sh - sw / 2, 0), V3(sw / 2, -0.2 * size, 0));
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.2);
  const shackle = new THREE.TubeGeometry(curve, 48, tr, 10, false); shackle.translate(sw / 2, 0, 0);   // hinge leg at x = 0
  const hole = new THREE.CircleGeometry(0.075 * size, 20), slot = new THREE.PlaneGeometry(0.06 * size, 0.16 * size);
  const seam = new THREE.BoxGeometry(bw * 0.92, 0.03 * size, bd * 1.02);
  const o = { body, shackle, hole, slot, seam, bw, bh, bd, sw };
  _lockGeo.set(size, o); return o;
}
export function makePadlock({ size = 1 } = {}) {
  const G = lockGeos(size);
  const root = new THREE.Group(); root.name = 'padlock';
  const shakeG = new THREE.Group(); root.add(shakeG);
  const bodyM = new THREE.MeshStandardMaterial({ color: '#d79b2e', roughness: 0.32, metalness: 0.45, emissive: '#3a2400', emissiveIntensity: 0.25 });
  const steelM = new THREE.MeshStandardMaterial({ color: '#cfd5df', roughness: 0.28, metalness: 0.55 });
  const holeM = new THREE.MeshBasicMaterial({ color: '#120c06' });
  const seamM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const body = new THREE.Mesh(G.body, bodyM);
  const hingeG = new THREE.Group(); hingeG.position.set(-G.sw / 2, G.bh / 2, 0); shakeG.add(hingeG);
  const shackle = new THREE.Mesh(G.shackle, steelM); hingeG.add(shackle);
  const hole = new THREE.Mesh(G.hole, holeM); hole.position.set(0, 0.06 * size, G.bd / 2 + 0.002);
  const slot = new THREE.Mesh(G.slot, holeM); slot.position.set(0, -0.06 * size, G.bd / 2 + 0.002);
  const seam = new THREE.Mesh(G.seam, seamM); seam.position.y = G.bh / 2 - 0.02 * size;
  const keyGlow = new THREE.Mesh(new THREE.CircleGeometry(0.1 * size, 20), seamM); keyGlow.position.set(0, 0.06 * size, G.bd / 2 + 0.004);
  const spill = addSprite('#ffd27a', 1.1 * size, 1.0, 66);
  shakeG.add(body, hole, slot, seam, keyGlow, spill);
  shadows(shakeG);
  seam.castShadow = keyGlow.castShadow = false;
  return {
    root, body, shackle, bodyM,
    set({ open = 0, shake = 0, t = 0, glow = 0 } = {}) {
      root.visible = true;
      const o = clamp(open, 0, 1.2);
      hingeG.position.y = G.bh / 2 + 0.22 * size * ease.outCubic(clamp(o * 2, 0, 1));
      hingeG.rotation.y = -1.9 * ease.outBack(clamp((o - 0.25) / 0.75, 0, 1));
      shakeG.position.set(Math.sin(t * 61) * 0.035 * shake * size, Math.cos(t * 53) * 0.025 * shake * size, 0);
      shakeG.rotation.z = Math.sin(t * 47) * 0.07 * shake;
      const gk = clamp(glow, 0, 2);
      seamM.color.set('#ffd89a').multiplyScalar(2.5 * gk); seam.visible = keyGlow.visible = gk > 0.002;
      spill.material.opacity = 0.45 * clamp(gk, 0, 1); spill.visible = gk > 0.002; spill.position.set(0, G.bh * 0.45, G.bd * 0.6);
    },
  };
}
const BLASTER = { long: ['blasterLong', 2.6, '#3a4152', '#ff8a1f'], short: ['blasterShort', 1.25, '#3a4152', '#3ddc84'], stubby: ['blasterStubby', 1.6, '#3a4152', '#5ec8ff'] };
export function makeBlaster(kind = 'long', { h = 1, glow = 0.25, color, accent, rim = true, outline } = {}) {
  const [sil, aspect, c, a] = BLASTER[kind];
  return makeCutout(sil, { h, aspect, color: color || c, accent: accent || a, glow, rim, outline });
}
export function makeChest() {
  const root = new THREE.Group(); root.name = 'chest';
  const wood = new THREE.MeshStandardMaterial({ color: '#c48a52', roughness: 0.6, emissive: '#3a2210', emissiveIntensity: 0.25 });
  const band = new THREE.MeshStandardMaterial({ color: '#ffcf4a', roughness: 0.25, metalness: 0.5, emissive: '#ffb21a', emissiveIntensity: 0.55 });
  const glowM = new THREE.MeshBasicMaterial({ color: '#000000', toneMapped: false });
  const W = 1.6, H = 0.95, D = 1.05;
  const body = new THREE.Mesh(rbox(W, H, D, 0.07), wood); body.position.y = H / 2;
  const inner = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.16, D - 0.16), glowM); inner.rotation.x = -Math.PI / 2; inner.position.y = H - 0.02;
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, H, -D / 2);
  const lid = new THREE.Mesh(rbox(W, 0.36, D, 0.08), wood); lid.position.set(0, 0.18, D / 2);
  lidPivot.add(lid);
  for (const x of [-W * 0.32, W * 0.32]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.16, H + 0.02, D + 0.05), band); b.position.set(x, H / 2, 0); root.add(b);
    const lb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.38, D + 0.05), band); lb.position.set(x, 0.18, D / 2); lidPivot.add(lb);
  }
  const rimB = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.1, D + 0.04), band); rimB.position.y = H - 0.05; root.add(rimB);
  const lock = makePadlock({ size: 0.84 }); lock.root.position.set(0, H - 0.12, D / 2 + 0.2);
  lock.bodyM.emissive.set('#ffb030'); lock.bodyM.emissiveIntensity = 0.6;
  const spill = addSprite('#ffd27a', 2.2, 1.0, 64); spill.position.y = H + 0.4;
  // the open state: a short upward light shaft (the lid stays readable) instead of a glow disc
  const shaftTex = canvasTex(16, 128, (g, w, h) => { const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, 'rgba(255,236,170,1)'); gr.addColorStop(0.35, 'rgba(255,220,140,0.45)'); gr.addColorStop(1, 'rgba(255,210,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const shaftM = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, opacity: 0 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.5, 3.4, 20, 1, true), shaftM); shaft.position.y = H + 1.7; shaft.renderOrder = 63;
  root.add(body, inner, lidPivot, lock.root, spill, shaft);
  shadows(root); inner.castShadow = false; shaft.castShadow = false;
  return {
    root, lock,
    set({ lid: lk = 0, lock: lp = 0, glow = 0, t = 0 } = {}) {
      root.visible = true;
      lidPivot.rotation.x = -1.9 * ease.outBack(clamp(lk, 0, 1));
      const u = clamp(lp, 0, 1);
      lock.root.visible = u < 0.999;
      lock.root.position.set(0.9 * u, H - 0.12 + 1.8 * Math.sin(u * Math.PI * 0.8) + (u > 0.5 ? -1.6 * (u - 0.5) : 0), D / 2 + 0.2 + 1.4 * u);
      lock.root.rotation.set(-3 * u, 0, 5 * u);
      lock.set({ open: clamp(u * 3, 0, 1), glow: u > 0 ? 0 : 0.7 + 0.15 * Math.sin(t * 6) });
      const g = clamp(glow, 0, 1.5);
      glowM.color.set('#ffd89a').multiplyScalar(2.2 * g);
      spill.material.opacity = 0.18 * clamp(g, 0, 1); spill.visible = g > 0.002;
      shaftM.opacity = 0.75 * clamp(g, 0, 1) * (0.9 + 0.1 * Math.sin(t * 9)); shaft.visible = g > 0.002;
      shaft.scale.set(1, lerp(0.3, 1, ease.outCubic(clamp(g, 0, 1))), 1); shaft.position.y = H + 1.7 * shaft.scale.y;
    },
  };
}
let _doorTex = null;
function doorTex() {
  if (_doorTex) return _doorTex;
  _doorTex = canvasTex(256, 256, (g, W, H) => {
    g.fillStyle = '#8f8c86'; g.fillRect(0, 0, W, H);
    const r = rng(5); for (let k = 0; k < 900; k++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'; g.fillRect(r() * W, r() * H, 3, 3); }
    g.strokeStyle = 'rgba(30,28,26,0.55)'; for (const [rr, lw] of [[0.44, 10], [0.3, 7], [0.14, 6]]) { g.lineWidth = lw; g.beginPath(); g.arc(W / 2, H / 2, W * rr, 0, TAU); g.stroke(); }
    g.lineWidth = 6; for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * W * 0.14, H / 2 + Math.sin(a) * H * 0.14); g.lineTo(W / 2 + Math.cos(a) * W * 0.3, H / 2 + Math.sin(a) * H * 0.3); g.stroke(); }
  });
  return _doorTex;
}
export function makeVaultDoor() {
  const root = new THREE.Group(); root.name = 'vaultDoor';
  const earth = new THREE.MeshStandardMaterial({ color: '#6f8f4e', roughness: 0.95, flatShading: true });
  const stone = new THREE.MeshStandardMaterial({ color: '#77746e', roughness: 0.85 });
  const mound = new THREE.Mesh(new THREE.SphereGeometry(3.6, 20, 10, 0, TAU, 0, Math.PI / 2), earth); mound.scale.set(1.15, 0.62, 1); mound.position.z = -1.4;
  const portal = new THREE.Mesh(rbox(3.4, 2.9, 1.2, 0.12), stone); portal.position.set(0, 1.45, 1.35);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.2, 10, 40), stone); ring.position.set(0, 1.35, 1.98);
  const holeM = new THREE.MeshBasicMaterial({ color: '#0a0806', toneMapped: false });
  const hole = new THREE.Mesh(new THREE.CircleGeometry(1.08, 40), holeM); hole.position.set(0, 1.35, 1.96);
  const doorM = new THREE.MeshStandardMaterial({ map: doorTex(), roughness: 0.8 });
  const doorG = new THREE.CylinderGeometry(1.1, 1.1, 0.38, 40); doorG.rotateX(Math.PI / 2);
  const door = new THREE.Mesh(doorG, [stone, doorM, stone]); door.position.set(0, 1.35, 2.1);
  const spill = addSprite('#ffd27a', 3.2, 1.6, 63); spill.position.set(0, 1.35, 2.4);
  const beamM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const beamG = new THREE.CylinderGeometry(1.0, 1.5, 2.6, 24, 1, true); beamG.rotateX(Math.PI / 2); beamG.translate(0, 0, 1.3);
  const beam = new THREE.Mesh(beamG, beamM); beam.position.set(0, 1.3, 2.0); beam.renderOrder = 62;
  const light = new THREE.PointLight('#ffd8a0', 0, 14, 1.4); light.position.set(0, 1.0, 4.2);
  root.add(mound, portal, ring, hole, door, spill, beam, light);
  shadows(root); beam.castShadow = hole.castShadow = false;
  return {
    root,
    set({ open = 0, glow = null } = {}) {
      root.visible = true;
      const u = clamp(open, 0, 1), e = ease.inOutCubic(u);
      door.position.x = 2.45 * e; door.rotation.z = -2.45 * e / 1.1;
      const g = glow ?? u;
      holeM.color.set('#ffcf7a').multiplyScalar(0.75 * g).add(C('#0a0806'));
      spill.material.opacity = 0.32 * g; spill.visible = g > 0.002;
      beamM.color.set('#ffcf7a').multiplyScalar(0.1 * g); beam.visible = g > 0.002;
      light.intensity = 4 * g;
    },
  };
}
export function makeTower() {
  const root = new THREE.Group(); root.name = 'tower';
  const stone = new THREE.MeshStandardMaterial({ color: '#7d8494', roughness: 0.65, metalness: 0.05 });
  const edgeM = new THREE.MeshBasicMaterial({ color: C('#ffe1a0').multiplyScalar(1.4), toneMapped: false });
  const shaftG = new THREE.CylinderGeometry(0.62, 1.0, 8.2, 4, 1); shaftG.rotateY(Math.PI / 4); shaftG.translate(0, 4.1, 0);
  const shaft = new THREE.Mesh(shaftG, stone);
  const capG = new THREE.ConeGeometry(0.62, 0.85, 4); capG.rotateY(Math.PI / 4); capG.translate(0, 8.2 + 0.42, 0);
  const cap = new THREE.Mesh(capG, edgeM);
  const base = new THREE.Mesh(rbox(2.6, 0.5, 2.6, 0.08), stone); base.position.y = 0.25;
  const ringM = new THREE.MeshBasicMaterial({ color: C('#fff0c8').multiplyScalar(1.6), toneMapped: false });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.075, 8, 96), ringM); ring.rotation.x = Math.PI / 2; ring.position.y = 8.0;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.04, 6, 96), ringM); ring2.rotation.x = Math.PI / 2; ring2.position.y = 8.0;
  const glow = addSprite('#ffd27a', 5, 0.9, 61); glow.position.y = 8.2;
  const motes = []; for (let i = 0; i < 10; i++) { const s = addSprite('#fff0c8', 0.5, 3, 62); motes.push(s); root.add(s); }
  const light = new THREE.PointLight('#ffdca8', 0, 22, 1.5); light.position.y = 8.2;
  root.add(shaft, cap, base, ring, ring2, glow, light);
  shadows(root); for (const o of [cap, ring, ring2]) o.castShadow = false;
  return {
    root,
    set({ t = 0, k = 1 } = {}) {
      root.visible = true;
      ring.rotation.set(Math.PI / 2 + 0.18 * Math.sin(t * 0.7), 0.12 * Math.cos(t * 0.6), t * 0.9); ring.position.y = 8.0 + 0.15 * Math.sin(t * 1.4);
      ring2.rotation.set(Math.PI / 2 - 0.14 * Math.sin(t * 0.8 + 1), 0, -t * 1.3); ring2.position.y = 8.0 + 0.15 * Math.sin(t * 1.4 + 1);
      ringM.color.set('#fff0c8').multiplyScalar(1.6 * k);
      glow.material.opacity = 0.4 * k; light.intensity = 14 * k;
      motes.forEach((s, i) => { const a = t * 0.9 + i / 10 * TAU; s.position.set(Math.cos(a) * 1.75, 8.0 + 0.2 * Math.sin(t * 2 + i), Math.sin(a) * 1.75); s.material.opacity = k * (0.5 + 0.5 * Math.sin(t * 3 + i * 2)); });
    },
  };
}
export function makeRipple() {
  const m = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const g = new THREE.RingGeometry(0.9, 1, 96, 1); g.rotateX(-Math.PI / 2);
  const a = new THREE.Mesh(g, m), b = new THREE.Mesh(g, m); a.renderOrder = b.renderOrder = 20;
  const root = new THREE.Group(); root.name = 'ripple'; root.add(a, b);
  return {
    root,
    set(center, radius, k) {
      root.visible = k > 0.002 && radius > 0.01; if (!root.visible) return;
      root.position.copy(toV(center)); root.position.y = MAP.SEA_Y + 0.03;
      a.scale.setScalar(radius); b.scale.setScalar(Math.max(0.01, radius * 0.62));
      m.color.set('#e8f6ff').multiplyScalar(1.4 * k);
    },
  };
}
const _cq = new THREE.Quaternion(), _cm = new THREE.Matrix4(), _ce = new THREE.Euler();
/** put obj at `offset` (camera space: +x right, +y up, −z forward) of a camera spec { pos, look, roll } */
export function attachToCam(obj, cam, offset = [0.3, -0.25, -1], rot = [0, 0, 0]) {
  const pos = toV(cam.pos), look = toV(cam.look);
  _cm.lookAt(pos, look, V3(0, 1, 0)); _cq.setFromRotationMatrix(_cm);
  if (cam.roll) _cq.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), cam.roll));
  obj.position.copy(V3(offset[0], offset[1], offset[2]).applyQuaternion(_cq).add(pos));
  obj.quaternion.copy(_cq).multiply(new THREE.Quaternion().setFromEuler(_ce.set(rot[0], rot[1], rot[2])));
}

// ═════════════════════════════════════════════ fn03: spot pins ═════════════════════════════════════════════════
// 4 faces: 'q' grey "?", 'qr' red "?" (the last pick), 'icon' (the spot's icon), 'tier' (tier letter on the tier colour)
export const TIER_COL = { S: '#ff4a4a', A: '#ff9a14', B: '#ffd92e', C: '#2fd679', D: '#2793ff' };   // pins: the board colours, a touch more saturated
const _pinFace = new Map();
function pinFaceTex(face, icon = null, accent = '#fff', tier = 'D') {
  const key = `${face}|${icon}|${accent}|${tier}`; if (_pinFace.has(key)) return _pinFace.get(key);
  const t = canvasTex(256, 352, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const cx = W / 2, cy = 122, R = 104;
    // opaque heads with a dark rim: grey "?" = dark slate head + white "?"; red "?" = saturated red head + white "?";
    // tier = the full tier colour + an ink letter; icon = white head + the icon on a dark disc
    const body = face === 'q' ? '#2c3343' : face === 'qr' ? '#ff2d2d' : face === 'icon' ? '#ffffff' : TIER_COL[tier];
    const disc = face === 'icon' ? '#1b1f2c' : face === 'q' ? '#3a4356' : face === 'qr' ? '#e01e22' : TIER_COL[tier];
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 14; g.shadowOffsetY = 6;
    g.beginPath(); g.arc(cx, cy, R, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(cx, H - 10); g.closePath();
    g.fillStyle = body; g.fill(); g.shadowColor = 'transparent';
    g.lineWidth = 12; g.strokeStyle = '#11131a'; g.stroke();
    g.beginPath(); g.arc(cx, cy, R * 0.8, 0, TAU); g.fillStyle = disc; g.fill();
    if (face !== 'icon') { g.lineWidth = 5; g.strokeStyle = face === 'q' ? 'rgba(255,255,255,0.35)' : 'rgba(17,19,26,0.55)'; g.stroke(); }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (face === 'q' || face === 'qr') { g.font = `172px ${LG}`; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = '#11131a'; g.strokeText('?', cx, cy + 12); g.fillStyle = '#ffffff'; g.fillText('?', cx, cy + 12); }
    else if (face === 'tier') { g.font = `184px ${LG}`; g.fillStyle = '#11131a'; g.fillText(tier, cx + 2, cy + 14); }
    else if (icon) { const ic = iconCanvas(icon, accent, { px: 256 }); g.drawImage(ic, cx - R * 0.86, cy - R * 0.86, R * 1.72, R * 1.72); }
  });
  _pinFace.set(key, t); return t;
}
/** 14 map pins (sprites, always on top of trees / roofs; the head shows a face). spots = [{ xz, icon, accent, tier }].
 *  set(i, { k = 1 (drop-in 0..1, 0 = hidden), face = 'q' | 'qr' | 'icon' | 'tier', prev = null, flip = 1 (0..1 from prev to
 *  face: the head turns edge-on and back), s = 1 (extra scale), lift = 0 (m), pulse = 0 }); hideAll();
 *  fit(camera) is called by kit.renderFrame with the FINAL camera: every pin is size.worldH (2.6) m tall but never smaller
 *  than size.min (92) px nor taller than size.max (170) px on screen; safe = true fades a pin whose base falls in TikTok's
 *  bottom 18 % / right 12 % (or behind the camera). depth(on): test against the scene. */
export function makeSpotPins(spots) {
  const root = new THREE.Group(); root.name = 'spotPins';
  const pins = spots.map((S, i) => {
    const m = new THREE.SpriteMaterial({ map: pinFaceTex('q'), transparent: true, depthWrite: false, depthTest: false, fog: false });
    const s = new THREE.Sprite(m); s.center.set(0.5, 0.0); s.renderOrder = 80; s.visible = false;
    s.layers.set(10);   // post.js FX layer: drawn after the atmosphere / DOF / bloom → crisp, opaque heads, no haze wash
    const pos = V3(S.xz[0], Math.max(heightAt(S.xz[0], S.xz[1]), MAP.SEA_Y), S.xz[1]);
    root.add(s);
    const halo = addSprite('#ff3a2a', 1, 1.6, 79); halo.visible = false; halo.material.depthTest = false; root.add(halo);
    return { sprite: s, halo, pos, S, st: { k: 0, face: 'q', prev: null, flip: 1, s: 1, lift: 0, pulse: 0 }, tex: { q: pinFaceTex('q'), qr: pinFaceTex('qr'), icon: pinFaceTex('icon', S.icon, S.accent), tier: pinFaceTex('tier', null, '#fff', S.tier) } };
  });
  const _c = V3(), _p = V3();
  const api = {
    root, pins, size: { min: 92, max: 170, worldH: 2.6 }, safe: true,
    set(i, o = {}) { const P = pins[i]; Object.assign(P.st, { k: 1, face: 'q', prev: null, flip: 1, s: 1, lift: 0, pulse: 0, halo: null, haloColor: null, t: 0 }, o); P.sprite.visible = P.st.k > 0.002; if (!P.sprite.visible) P.halo.visible = false; },
    hideAll() { for (const p of pins) { p.st.k = 0; p.sprite.visible = false; p.halo.visible = false; } },
    depth(on) { for (const p of pins) { p.sprite.material.depthTest = !!on; } },
    /** final per-frame transform (screen-size clamp) — kit.renderFrame calls it with the final camera */
    fit(cam) {
      cam.updateMatrixWorld(true); _c.setFromMatrixPosition(cam.matrixWorld);
      const th = Math.tan((cam.fov * Math.PI / 180) / 2);
      for (const P of pins) {
        const st = P.st; if (st.k <= 0.002) { P.sprite.visible = false; continue; }
        const d = Math.max(0.5, _c.distanceTo(P.pos)), pxm = 1920 / (2 * d * th);
        const h = clamp(api.size.worldH * pxm, api.size.min, api.size.max) / pxm * st.s * (1 + 0.18 * st.pulse);
        const u = clamp(st.k, 0, 1), drop = u < 0.6 ? 1 - ease.inQuad(u / 0.6) : 0, bounce = u >= 0.6 ? Math.sin((u - 0.6) / 0.4 * Math.PI) * 0.1 * (1 - u) * 4 : 0;
        const f = clamp(st.flip, 0, 1), showPrev = st.prev && f < 0.5, sx = st.prev ? Math.abs(Math.cos(f * Math.PI)) : 1;
        P.sprite.material.map = P.tex[showPrev ? st.prev : st.face] || P.tex.q;
        P.sprite.visible = true; P.sprite.material.opacity = clamp(u * 3, 0, 1);
        P.sprite.position.copy(P.pos).add(V3(0, 0.15 + st.lift + h * (4 * drop + 1.2 * bounce), 0));
        if (api.safe) { _p.copy(P.pos).project(cam); const sx2 = (_p.x * 0.5 + 0.5) * 1080, sy2 = (-_p.y * 0.5 + 0.5) * 1920; const f2 = clamp(Math.min((1574 - sy2) / 60, (950 - sx2) / 40, (sx2 - 20) / 40), 0, 1); P.sprite.material.opacity *= f2; if (f2 <= 0.01 || _p.z > 1) P.sprite.visible = false; }
        P.sprite.scale.set(h * 0.727 * Math.max(0.04, sx), h, 1);
        // the red "?" (and st.halo > 0) gets an emissive halo round its head
        const showFace = showPrev ? st.prev : st.face, ha = (showFace === 'qr' ? 1 : 0) * Math.max(st.halo ?? 1, 0) + (showFace !== 'qr' ? (st.halo || 0) : 0);
        P.halo.visible = P.sprite.visible && ha > 0.01;
        if (P.halo.visible) {
          P.halo.position.copy(P.sprite.position).add(V3(0, h * 0.653, 0)); P.halo.scale.setScalar(h * 1.25 * (1 + 0.08 * Math.sin((st.t || 0) * 6)));
          P.halo.material.opacity = P.sprite.material.opacity * ha * 0.85; P.halo.material.color.set(st.haloColor || '#ff3a2a').multiplyScalar(1.6);
        }
      }
    },
  };
  return api;
}

// ═════════════════════════════════════════════ fn03: shark jaw ══════════════════════════════════════════════════
/** a chunky grey metal shark head (ours: grey + blocky on purpose), ~7 m long, snout toward local +Z, on 4 short legs.
 *  set({ open = 0 (0 shut … 1 wide open; > 1 overshoots), twitch = 0 (small extra jerk, rad) }). mouth = local point of the
 *  mouth floor (put the chests there: shark.root.localToWorld(shark.mouth.clone())). Origin = ground centre. */
export function makeSharkJaw() {
  const root = new THREE.Group(); root.name = 'sharkJaw';
  const metal = new THREE.MeshStandardMaterial({ color: '#8d96a3', roughness: 0.38, metalness: 0.65 });
  const dark = new THREE.MeshStandardMaterial({ color: '#59616d', roughness: 0.5, metalness: 0.55 });
  const inside = new THREE.MeshStandardMaterial({ color: '#4a2a30', roughness: 0.8 });
  const toothM = new THREE.MeshStandardMaterial({ color: '#eef0f2', roughness: 0.35, metalness: 0.3 });
  const legH = 0.8, L = 7.0, Wd = 3.0;
  const prism = (prof, width, taper) => {   // extrude a (z, y) side profile across x, taper the width toward +z
    const sh = new THREE.Shape(); prof.forEach(([z, y], i) => (i ? sh.lineTo(z, y) : sh.moveTo(z, y))); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: width, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, steps: 1 });
    g.translate(0, 0, -width / 2); g.rotateY(-Math.PI / 2);   // profile x → world z, extrude → world x
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), k = lerp(1, taper, clamp((z + L / 2) / L, 0, 1)); p.setX(i, p.getX(i) * k); }
    g.computeVertexNormals(); return g;
  };
  // lower jaw: flat mouth floor at y 1.0 (local to the legs), chin slopes up to the snout
  const lower = new THREE.Mesh(prism([[-L / 2, 0], [L / 2 - 0.6, 0.15], [L / 2, 0.75], [L / 2, 1.0], [-L / 2, 1.0]], Wd, 0.62), metal);
  lower.position.y = legH;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(Wd * 0.72, L * 0.86), inside); floor.rotation.x = -Math.PI / 2; floor.position.set(0, legH + 1.02, 0.1);
  // upper jaw (hinged at the back): head slopes down to the snout, dorsal fin on top
  const hinge = new THREE.Group(); hinge.position.set(0, legH + 1.0, -L / 2 + 0.2);
  const upper = new THREE.Mesh(prism([[-L / 2, 0], [L / 2, 0], [L / 2 - 0.25, 0.75], [0.6, 1.75], [-L / 2, 2.2]], Wd * 1.04, 0.6), metal);
  upper.position.z = L / 2 - 0.2;
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(Wd * 0.7, L * 0.86), inside); roof.rotation.x = Math.PI / 2; roof.position.set(0, -0.02, L / 2 - 0.1);
  // a big blocky dorsal fin (swept back) on the head
  const finSh = new THREE.Shape(); finSh.moveTo(-1.7, 0); finSh.lineTo(1.3, 0); finSh.lineTo(0.2, 0.6); finSh.lineTo(-1.5, 2.7); finSh.closePath();
  const finG = new THREE.ExtrudeGeometry(finSh, { depth: 0.42, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 }); finG.translate(0, 0, -0.21); finG.rotateY(-Math.PI / 2);
  const fin = new THREE.Mesh(finG, dark); fin.position.set(0, 1.85, L / 2 - 2.4);
  hinge.add(upper, roof, fin);
  // a blocky tail fin (forked, upper lobe longer) at the back of the body
  const tailSh = new THREE.Shape(); tailSh.moveTo(0.3, -0.35); tailSh.lineTo(-1.5, -1.05); tailSh.lineTo(-0.95, 0.25); tailSh.lineTo(-2.0, 2.3); tailSh.lineTo(0.3, 0.95); tailSh.closePath();
  const tailG = new THREE.ExtrudeGeometry(tailSh, { depth: 0.4, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 1 }); tailG.translate(0, 0, -0.2); tailG.rotateY(-Math.PI / 2);
  const tail = new THREE.Mesh(tailG, dark); tail.position.set(0, legH + 1.15, -L / 2 - 0.05); root.add(tail);
  // teeth: white wedges along both jaw edges (lower point up, upper point down)
  const toothG = new THREE.ConeGeometry(0.17, 0.5, 4); toothG.rotateY(Math.PI / 4);
  const nT = 9;
  for (let s = -1; s <= 1; s += 2) for (let k = 0; k < nT; k++) {
    const z = lerp(-L / 2 + 1.0, L / 2 - 0.35, k / (nT - 1)), wk = lerp(1, 0.62, (z + L / 2) / L), x = s * (Wd / 2) * wk * 0.86;
    const tl = new THREE.Mesh(toothG, toothM); tl.position.set(x, legH + 1.2, z); root.add(tl);
    const tu = new THREE.Mesh(toothG, toothM); tu.rotation.x = Math.PI; tu.position.set(x * 1.02, -0.2, z - (-L / 2 + 0.2)); hinge.add(tu);
  }
  // a zig-zag tooth line on the OUTSIDE of the seam (reads when the jaws are shut): lower teeth point up, upper point down
  const sideT = new THREE.ConeGeometry(0.2, 0.46, 3); sideT.rotateY(Math.PI / 6);
  const nS = 12;
  for (let s = -1; s <= 1; s += 2) for (let k = 0; k < nS; k++) {
    const z = lerp(-L / 2 + 0.9, L / 2 - 0.5, k / (nS - 1)), wk = lerp(1, 0.62, (z + L / 2) / L), x = s * ((Wd / 2) * wk * 1.04 + 0.1);
    const tl = new THREE.Mesh(sideT, toothM); tl.position.set(x, legH + 0.86, z); root.add(tl);
    const z2 = z + (L - 1.4) / (nS - 1) / 2, wk2 = lerp(1, 0.6, (z2 + L / 2) / L);
    if (k < nS - 1) { const tu = new THREE.Mesh(sideT, toothM); tu.rotation.x = Math.PI; tu.position.set(s * ((Wd / 2) * wk2 * 1.08 + 0.1), 0.14, z2 - (-L / 2 + 0.2)); hinge.add(tu); }
  }
  for (let k = 0; k < 4; k++) {   // front teeth across the snout
    const x = lerp(-0.75, 0.75, k / 3);
    const tl = new THREE.Mesh(toothG, toothM); tl.position.set(x, legH + 1.2, L / 2 - 0.25); root.add(tl);
    const tu = new THREE.Mesh(toothG, toothM); tu.rotation.x = Math.PI; tu.position.set(x, -0.2, L - 0.5); hinge.add(tu);
  }
  // eyes + rivets (plain dark discs; nothing like any game's shark)
  const eyeM = new THREE.MeshStandardMaterial({ color: '#15161b', roughness: 0.3, metalness: 0.4 });
  const eyeW = new THREE.MeshStandardMaterial({ color: '#e9edf2', roughness: 0.4, metalness: 0.1 });
  for (const s of [-1, 1]) {   // a big eye: pale disc + dark pupil on each side of the head
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.1, 16), eyeW); w.rotation.z = Math.PI / 2; w.position.set(s * 1.27, 0.95, L / 2 + 0.9); hinge.add(w);
    const e = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.12, 14), eyeM); e.rotation.z = Math.PI / 2; e.position.set(s * 1.31, 0.97, L / 2 + 0.98); hinge.add(e);
  }
  const rivG = new THREE.SphereGeometry(0.07, 6, 4);
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) { const z = lerp(-L / 2 + 0.6, L / 2 - 1.2, k / 6), wk = lerp(1, 0.62, (z + L / 2) / L); const r = new THREE.Mesh(rivG, dark); r.position.set(s * (Wd / 2 * wk + 0.1), legH + 0.55, z); root.add(r); }
  // legs
  const legG = new THREE.CylinderGeometry(0.28, 0.36, legH, 8); legG.translate(0, legH / 2, 0);
  for (const [x, z] of [[-1.0, -2.4], [1.0, -2.4], [-0.75, 2.2], [0.75, 2.2]]) { const l = new THREE.Mesh(legG, dark); l.position.set(x, 0, z); root.add(l); }
  root.add(lower, floor, hinge);
  shadows(root); floor.castShadow = roof.castShadow = false;
  const mouth = V3(0, legH + 1.05, 0.4);
  return {
    root, mouth, upper: hinge,
    set({ open = 0, twitch = 0 } = {}) { root.visible = true; hinge.rotation.x = -(0.5 * open + twitch); },
  };
}

// ═════════════════════════════════════════════ fn03: dish, rift, flowers, silo, pool, glow ring ═══════════════
/** satellite dish: shallow bowl on a short mast, one small blinking red light. set({ yaw = 0, t = 0, k = 1 (pop 0..1) }) */
export function makeDish({ h = 2.2, bowl: bowlCol = '#e9edf3', body = '#7d8593', rim = null } = {}) {
  const root = new THREE.Group(); root.name = 'dish';
  const white = new THREE.MeshStandardMaterial({ color: bowlCol, roughness: 0.45, metalness: 0.2, side: THREE.DoubleSide });
  const grey = new THREE.MeshStandardMaterial({ color: body, roughness: 0.5, metalness: 0.4 });
  const pop = new THREE.Group(); root.add(pop);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09 * h, 0.13 * h, 0.55 * h, 8), grey); mast.position.y = 0.275 * h;
  const head = new THREE.Group(); head.position.y = 0.55 * h; pop.add(mast, head);
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.5 * h, 24, 8, 0, TAU, 0, 0.75), white); bowl.scale.set(1, 0.42, 1); bowl.rotation.x = Math.PI; bowl.position.y = 0.32 * h;
  const tilt = new THREE.Group(); tilt.rotation.x = -0.75; tilt.add(bowl); head.add(tilt);
  if (rim) {   // a dark rim round the bowl's lip + a dark back plate: the dish reads on snow
    const rm = new THREE.MeshStandardMaterial({ color: rim, roughness: 0.5, metalness: 0.3 });
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.5 * h * Math.sin(0.75), 0.035 * h, 6, 32), rm); lip.rotation.x = Math.PI / 2; lip.position.y = 0.32 * h - 0.5 * h * Math.cos(0.75) * 0.42; tilt.add(lip);
  }
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * h, 0.025 * h, 0.42 * h, 5), grey); arm.position.set(0, 0.32 * h + 0.2 * h, 0); tilt.add(arm);
  const led = addSprite('#ff2a2a', 0.5 * h, 3, 66); led.position.set(0, 0.32 * h + 0.42 * h, 0); tilt.add(led);
  shadows(root); led.castShadow = false;
  return {
    root, head,
    set({ yaw = 0, t = 0, k = 1, blink = 1 } = {}) {
      root.visible = k > 0.01; pop.scale.setScalar(Math.max(0.001, ease.outBack(clamp(k, 0, 1)))); head.rotation.y = yaw;
      led.material.opacity = blink * (Math.sin(t * 6.3) > 0.2 ? 1 : 0.12);
    },
  };
}
/** a flat ring of blue-violet light with a spiral inside (4 m across, floats `y` m up). set({ k = 0 (opens), t = 0, tilt = 0.35 }) */
let _riftTex = null;
export function makeRiftSwirl({ r = 2.0, y = 5 } = {}) {
  if (!_riftTex) _riftTex = canvasTex(512, 512, (g, W, H) => {
    // saturated: a bright blue-violet core, deep violet body, a dark ring with a thin bright edge (normal blending, so the
    // dark ring reads on bright grass instead of washing out to pale lavender)
    g.clearRect(0, 0, W, H); const cx = W / 2, cy = H / 2;
    g.beginPath(); g.arc(cx, cy, W * 0.45, 0, TAU); g.clip();
    const grd = g.createRadialGradient(cx, cy, W * 0.02, cx, cy, W * 0.45); grd.addColorStop(0, 'rgba(205,190,255,1)'); grd.addColorStop(0.18, 'rgba(120,90,255,1)'); grd.addColorStop(0.55, 'rgba(66,38,214,1)'); grd.addColorStop(0.85, 'rgba(36,18,140,1)'); grd.addColorStop(1, 'rgba(24,10,96,1)');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    for (let arm = 0; arm < 3; arm++) { g.beginPath(); for (let i = 0; i <= 80; i++) { const u = i / 80, a = arm * TAU / 3 + u * 5.2, rr = W * (0.04 + 0.38 * u); const x = cx + Math.cos(a) * rr, yy = cy + Math.sin(a) * rr; i ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.strokeStyle = 'rgba(176,156,255,0.95)'; g.lineWidth = 11; g.stroke(); }
    g.beginPath(); g.arc(cx, cy, W * 0.425, 0, TAU); g.strokeStyle = '#1a0c5c'; g.lineWidth = 30; g.stroke();
    g.beginPath(); g.arc(cx, cy, W * 0.405, 0, TAU); g.strokeStyle = 'rgba(190,170,255,1)'; g.lineWidth = 6; g.stroke();
  });
  const m = new THREE.MeshBasicMaterial({ map: _riftTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, opacity: 0 });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), m); disc.renderOrder = 64;
  const tiltG = new THREE.Group(); tiltG.add(disc); tiltG.position.y = y;
  const light = new THREE.PointLight('#8f7cff', 0, 16, 1.4); light.position.y = y;
  const glow = addSprite('#9a86ff', r * 3.2, 1.0, 63); glow.position.y = y;
  const root = new THREE.Group(); root.name = 'riftSwirl'; root.add(tiltG, light, glow);
  return {
    root, y,
    set({ k = 0, t = 0, tilt = 0.35 } = {}) {
      root.visible = k > 0.002; const e = ease.outBack(clamp(k, 0, 1));
      tiltG.rotation.set(-Math.PI / 2 + tilt, 0, 0); disc.rotation.z = -t * 2.2; disc.scale.setScalar(Math.max(0.001, e));
      m.opacity = clamp(k * 1.4, 0, 1) * (0.85 + 0.15 * Math.sin(t * 9)); glow.material.opacity = 0.35 * clamp(k, 0, 1); light.intensity = 18 * clamp(k, 0, 1);
    },
  };
}
/** ~n instanced dots on short stems that sway. set({ center: [x, z], radius = 7, k = 1 (spreads from the centre 0..1),
 *  t = 0, rows = false (rows → straight furrows across the field) }). color = dot colour. */
export function makeFlowerField({ n = 300, color = '#4f8dff', seed = 3, size = 0.26 } = {}) {
  const stemG = new THREE.CylinderGeometry(0.025, 0.035, 0.6, 4); stemG.translate(0, 0.3, 0);
  const headG = new THREE.IcosahedronGeometry(size, 0); headG.translate(0, 0.62, 0);
  const stemM = new THREE.MeshStandardMaterial({ color: '#3f8a3a', roughness: 0.9 });
  const headM = new THREE.MeshStandardMaterial({ color, roughness: 0.55, emissive: color, emissiveIntensity: 0.28 });
  const stems = new THREE.InstancedMesh(stemG, stemM, n), heads = new THREE.InstancedMesh(headG, headM, n);
  stems.instanceMatrix.setUsage(THREE.DynamicDrawUsage); heads.instanceMatrix.setUsage(THREE.DynamicDrawUsage); stems.frustumCulled = heads.frustumCulled = false;
  heads.castShadow = true;
  const r = rng(seed), pts = []; for (let i = 0; i < n; i++) pts.push([r(), r(), r(), r()]);
  const root = new THREE.Group(); root.name = 'flowerField'; root.add(stems, heads);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V3(), S = V3(), Z = new THREE.Matrix4().makeScale(0, 0, 0);
  return {
    root, headM,
    set({ center = [0, 0], radius = 7, k = 1, t = 0, rows = false, yaw = 0 } = {}) {
      root.visible = k > 0.002; if (!root.visible) return;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = pts[i];
        let lx, lz, dn;
        if (rows) { const nr = 9, row = i % nr; lx = lerp(-radius, radius, (row + 0.5) / nr) + (c - 0.5) * 0.25; lz = lerp(-radius, radius, a); dn = Math.max(Math.abs(lx), Math.abs(lz)) / radius; }
        else { const ang = a * TAU, rr = Math.sqrt(b) * radius; lx = Math.cos(ang) * rr; lz = Math.sin(ang) * rr; dn = rr / radius; }
        const x = center[0] + lx * cy - lz * sy, z = center[1] + lx * sy + lz * cy;
        const g = clamp((k * 1.25 - dn) / 0.25, 0, 1);
        if (g <= 0) { stems.setMatrixAt(i, Z); heads.setMatrixAt(i, Z); continue; }
        const y = Math.max(heightAt(x, z), MAP.SEA_Y);
        E.set(0.22 * Math.sin(t * 2.1 + c * 9 + x * 0.3), d * TAU, 0.18 * Math.cos(t * 1.7 + d * 7));
        Q.setFromEuler(E); const s = ease.outBack(g) * (0.75 + 0.5 * c); P.set(x, y, z); S.set(s, s, s);
        M.compose(P, Q, S); stems.setMatrixAt(i, M); heads.setMatrixAt(i, M);
      }
      stems.instanceMatrix.needsUpdate = true; heads.instanceMatrix.needsUpdate = true;
    },
  };
}
/** a plain silo: cylinder + cone roof (h m tall to the roof tip). top = local point of the roof tip. set({ k = 1 (pops up) }) */
export function makeSilo({ h = 4.6, r = 1.1 } = {}) {
  const root = new THREE.Group(); root.name = 'silo';
  const pop = new THREE.Group(); root.add(pop);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h * 0.78, 20), new THREE.MeshStandardMaterial({ color: '#c9cfd6', roughness: 0.5, metalness: 0.35 }));
  body.position.y = h * 0.39;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(r * 1.08, h * 0.22, 20), new THREE.MeshStandardMaterial({ color: '#b5543f', roughness: 0.6 }));
  roof.position.y = h * 0.78 + h * 0.11;
  const bandM = new THREE.MeshStandardMaterial({ color: '#8d949e', roughness: 0.5, metalness: 0.5 });
  for (const y of [0.2, 0.45, 0.7]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.08, 20), bandM); b.position.y = h * y; pop.add(b); }
  pop.add(body, roof); shadows(root);
  return { root, top: V3(0, h, 0), set({ k = 1 } = {}) { root.visible = k > 0.01; pop.scale.set(1, Math.max(0.001, ease.outBack(clamp(k, 0, 1))), 1); } };
}
/** small glowing blue disc on the ground (+ one ripple ring). set(center Vector3, k = 0..1, ripple = -1 | 0..1, t) */
export function makePool({ r = 1.4, color = '#4fb8ff' } = {}) {
  const tex = canvasTex(256, 256, (g, W, H) => { g.clearRect(0, 0, W, H); const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); grd.addColorStop(0, 'rgba(220,245,255,1)'); grd.addColorStop(0.55, 'rgba(90,180,255,0.9)'); grd.addColorStop(0.8, 'rgba(60,140,255,0.5)'); grd.addColorStop(1, 'rgba(60,140,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, W, H); });
  const m = new THREE.MeshBasicMaterial({ map: tex, color: C(color).multiplyScalar(1.4), transparent: true, depthWrite: false, toneMapped: false, opacity: 0 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), m); disc.rotation.x = -Math.PI / 2; disc.renderOrder = 8;
  const rm = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; ring.renderOrder = 9;
  const light = new THREE.PointLight(color, 0, 8, 1.5); light.position.y = 0.8;
  const root = new THREE.Group(); root.name = 'pool'; root.add(disc, ring, light);
  return {
    root,
    set(center, k = 0, ripple = -1, t = 0) {
      root.visible = k > 0.002; if (!root.visible) return;
      const c = toV(center); root.position.set(c.x, Math.max(heightAt(c.x, c.z), MAP.SEA_Y) + 0.05, c.z);
      disc.scale.setScalar(Math.max(0.01, ease.outCubic(clamp(k, 0, 1)))); m.opacity = clamp(k, 0, 1) * (0.9 + 0.1 * Math.sin(t * 3));
      ring.visible = ripple >= 0 && ripple < 1; if (ring.visible) { ring.scale.setScalar(r * (0.4 + 1.6 * ripple)); rm.color.set('#d8f2ff').multiplyScalar(1.5 * (1 - ripple)); }
      light.intensity = 6 * clamp(k, 0, 1);
    },
  };
}
/** flat glowing ring on the sea / ground (L04 turquoise lagoon ring). set(center, radius, k, t) */
export function makeGlowRing({ color = '#3fe0d0', width = 0.35 } = {}) {
  const tex = canvasTex(512, 512, (g, W, H) => { g.clearRect(0, 0, W, H); const grd = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W / 2); grd.addColorStop(0, 'rgba(255,255,255,0.0)'); grd.addColorStop(0.55, 'rgba(255,255,255,0.18)'); grd.addColorStop(0.86, 'rgba(255,255,255,1)'); grd.addColorStop(0.93, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, W, H); });
  const m = new THREE.MeshBasicMaterial({ map: tex, color: C(color), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); disc.rotation.x = -Math.PI / 2; disc.renderOrder = 12;
  const root = new THREE.Group(); root.name = 'glowRing'; root.add(disc);
  return {
    root,
    set(center, radius, k = 1, t = 0) {
      root.visible = k > 0.002 && radius > 0.01; if (!root.visible) return;
      const c = toV(center); root.position.set(c.x, Math.max(heightAt(c.x, c.z), MAP.SEA_Y) + 0.18, c.z);
      disc.scale.setScalar(radius); m.color.set(color).multiplyScalar(3.2 * clamp(k, 0, 1.5) * (0.9 + 0.1 * Math.sin(t * 4)));
    },
  };
}

// ═════════════════════════════════════════════ fn03: ball diamond, skyline, gas station, hut, drop ═════════════
/** a flat ground decal (draped on the terrain): tan diamond, 4 white bases, small mound, grass fan; built AT `at` (x, z)
 *  facing yaw (home plate toward +Z rotated by yaw). set({ k = 1 (unrolls from home plate), outline = 0 (white outline draws
 *  once round the whole diamond 0..1), t }) */
export function makeBallDiamond({ at = [26, 40], size = 11, yaw = 0 } = {}) {
  const tex = canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = '#5c9a48'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#6aaa52'; for (let k = 0; k < 8; k++) { if (k % 2) g.fillRect(0, k * H / 8, W, H / 8); }
    const hx = W / 2, hy = H * 0.92;
    g.fillStyle = '#d6a96e'; g.beginPath(); g.moveTo(hx, hy + 18); g.lineTo(hx - W * 0.36, hy - H * 0.36); g.arc(hx, hy, W * 0.51, -Math.PI * 0.75, -Math.PI * 0.25); g.closePath(); g.fill();
    g.fillStyle = '#5c9a48'; g.beginPath(); g.moveTo(hx, hy - 40); g.lineTo(hx - W * 0.2, hy - H * 0.24); g.lineTo(hx, hy - H * 0.46); g.lineTo(hx + W * 0.2, hy - H * 0.24); g.closePath(); g.fill();
    g.strokeStyle = '#f4f1e8'; g.lineWidth = 6; g.beginPath(); g.moveTo(hx - W * 0.42, hy - H * 0.42); g.lineTo(hx, hy); g.lineTo(hx + W * 0.42, hy - H * 0.42); g.stroke();
    g.fillStyle = '#ffffff'; for (const [x, y] of [[hx, hy], [hx - W * 0.22, hy - H * 0.24], [hx, hy - H * 0.48], [hx + W * 0.22, hy - H * 0.24]]) { g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-11, -11, 22, 22); g.restore(); }
    g.fillStyle = '#c9965c'; g.beginPath(); g.arc(hx, hy - H * 0.24, 20, 0, Math.PI * 2); g.fill();
  });
  const geo = new THREE.PlaneGeometry(size, size, 24, 24); geo.rotateX(-Math.PI / 2);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const lx = p.getX(i), lz = p.getZ(i); const x = at[0] + lx * cy + lz * sy, z = at[1] - lx * sy + lz * cy; p.setY(i, Math.max(heightAt(x, z), MAP.SEA_Y) + 0.07); }
  geo.computeVertexNormals();
  const uK = { value: 1 };
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (sh) => { sh.uniforms.uK = uK; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uK;').replace('#include <map_fragment>', 'if (vMapUv.y > uK) discard;\n#include <map_fragment>'); };
  m.customProgramCacheKey = () => 'fn03diamond';
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.renderOrder = 5;
  mesh.position.set(at[0], 0, at[1]); mesh.rotation.y = yaw;
  // white outline round the field (ribbon, drawn progressively)
  const half = size / 2, pts = [[0, half * 0.84], [-half * 0.84, 0], [0, -half * 0.84], [half * 0.84, 0], [0, half * 0.84]];
  const ol = []; for (let s = 0; s < 4; s++) for (let i = 0; i < 12; i++) { const u = i / 12, a = pts[s], b = pts[s + 1]; ol.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]); } ol.push(pts[4]);
  const opos = [], oS = [], oidx = []; let acc = 0; const L = ol.length;
  ol.forEach(([lx, lz], i) => {
    const nx = ol[Math.min(L - 1, i + 1)][0] - ol[Math.max(0, i - 1)][0], nz = ol[Math.min(L - 1, i + 1)][1] - ol[Math.max(0, i - 1)][1], nl = Math.hypot(nx, nz) || 1;
    const px = -nz / nl * 0.22, pz = nx / nl * 0.22; if (i) acc += Math.hypot(lx - ol[i - 1][0], lz - ol[i - 1][1]);
    for (const s of [-1, 1]) { const qx = lx + px * s, qz = lz + pz * s; const x = at[0] + qx * cy + qz * sy, z = at[1] - qx * sy + qz * cy; opos.push(qx, Math.max(heightAt(x, z), MAP.SEA_Y) + 0.16, qz); oS.push(acc); }
    if (i) { const a = (i - 1) * 2; oidx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  });
  const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute(opos, 3)); og.setAttribute('aS', new THREE.Float32BufferAttribute(oS.map((v) => v / acc), 1)); og.setIndex(oidx);
  const oU = { uK: { value: 0 }, uA: { value: 1 } };
  const om = new THREE.ShaderMaterial({ uniforms: oU, transparent: true, depthWrite: false, toneMapped: false,
    vertexShader: 'attribute float aS; varying float vS; void main(){ vS = aS; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'precision highp float; varying float vS; uniform float uK, uA; void main(){ if (vS > uK) discard; float head = smoothstep(uK - 0.04, uK, vS); gl_FragColor = vec4(vec3(1.0) * (1.4 + 2.0 * head), uA); }' });
  const outline = new THREE.Mesh(og, om); outline.renderOrder = 30; outline.position.copy(mesh.position); outline.rotation.y = yaw;
  const root = new THREE.Group(); root.name = 'ballDiamond'; root.add(mesh, outline);
  const home = V3(at[0] + half * 0.84 * sy, 0, at[1] + half * 0.84 * cy); home.y = heightAt(home.x, home.z);
  const mound = V3(at[0], heightAt(at[0], at[1]) + 0.1, at[1]);
  return {
    root, home, mound, center: mound,
    set({ k = 1, outline: ok = 0, fade = 1 } = {}) { root.visible = k > 0.002; uK.value = clamp(k, 0, 1) * 1.02; outline.visible = ok > 0.002; oU.uK.value = clamp(ok, 0, 1) * 1.01; oU.uA.value = clamp(fade, 0, 1); },
  };
}
/** 5 tall box buildings with lit windows (8–14 m) rising out of the SE toy town. set({ k = 1 (rise, staggered), t = 0, win = 1 }).
 *  towers[i] = { mesh, pos, h } (pos = ground centre; roof = pos.y + h). */
export function makeSkyline({ spots = [[1.6, 25.6, 12], [10.4, 27.4, 9.5], [1.4, 32.8, 14], [10.6, 34.0, 11], [6.0, 41.8, 8.5]], winTex = null } = {}) {
  const root = new THREE.Group(); root.name = 'skyline';
  const tex = canvasTex(128, 512, (g, W, H) => {
    g.fillStyle = '#20232c'; g.fillRect(0, 0, W, H);
    const r = rng(77); for (let row = 0; row < 24; row++) for (let c = 0; c < 4; c++) { const lit = r() > 0.28; g.fillStyle = lit ? `rgba(255,${210 + Math.floor(r() * 30)},${120 + Math.floor(r() * 50)},1)` : 'rgba(40,46,60,1)'; g.fillRect(8 + c * 30, 8 + row * 21, 20, 13); }
  }, { repeat: true });
  const towers = spots.map(([x, z, h], i) => {
    const w = 3.0 + (i % 2) * 0.4;
    const m = new THREE.MeshStandardMaterial({ color: ['#c8c2b6', '#a9b3c2', '#d4b6a2', '#b9c4b4', '#c0bcd2'][i], roughness: 0.65, emissive: '#ffffff', emissiveMap: tex.clone(), emissiveIntensity: 1.2 });
    m.emissiveMap.repeat.set(1, h / 12); m.emissiveMap.wrapS = m.emissiveMap.wrapT = THREE.RepeatWrapping; m.emissiveMap.needsUpdate = true;
    const g = new THREE.BoxGeometry(w, h, w); g.translate(0, h / 2, 0);
    const mesh = new THREE.Mesh(g, [m, m, new THREE.MeshStandardMaterial({ color: '#59606e', roughness: 0.7 }), m, m, m]);
    const pos = V3(x, MAP.LAND_Y, z); mesh.position.copy(pos); mesh.castShadow = mesh.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.4, 0.8, w * 0.4), new THREE.MeshStandardMaterial({ color: '#59606e', roughness: 0.7 })); cap.position.y = h + 0.4; mesh.add(cap);
    root.add(mesh); return { mesh, pos, h, mat: m };
  });
  return {
    root, towers,
    set({ k = 1, t = 0, win = 1 } = {}) {
      root.visible = k > 0.002;
      towers.forEach((T, i) => { const u = clamp(k * 1.6 - i * 0.15, 0, 1); T.mesh.visible = u > 0.002; T.mesh.scale.set(1, Math.max(0.001, ease.outBack(u)), 1); T.mat.emissiveIntensity = 0.75 * win * (0.9 + 0.1 * Math.sin(t * 2 + i)); });
    },
  };
}
/** a plain box gas station: shop box + flat canopy on 4 posts. No sign, no logo. set({ k = 1 }) */
export function makeGasStation() {
  const root = new THREE.Group(); root.name = 'gasStation'; const pop = new THREE.Group(); root.add(pop);
  const wallM = new THREE.MeshStandardMaterial({ color: '#e4ded2', roughness: 0.8 }), trim = new THREE.MeshStandardMaterial({ color: '#6c7380', roughness: 0.6, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: '#2a3446', roughness: 0.2, metalness: 0.3, emissive: '#ffe2a8', emissiveIntensity: 0.35 });
  const shop = new THREE.Mesh(rbox(3.4, 2.2, 2.4, 0.05), wallM); shop.position.set(0, 1.1, -2.2);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), glass); win.position.set(0, 1.2, -0.99);
  const roofS = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.2, 2.6), trim); roofS.position.set(0, 2.3, -2.2);
  const canopy = new THREE.Mesh(rbox(4.6, 0.32, 3.2, 0.05), new THREE.MeshStandardMaterial({ color: '#f2f0ea', roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.12 })); canopy.position.set(0, 3.0, 1.2);
  for (const [x, z] of [[-1.9, -0.1], [1.9, -0.1], [-1.9, 2.5], [1.9, 2.5]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.9, 6), trim); p.position.set(x, 1.45, z); pop.add(p); }
  const pad = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.08, 3.6), new THREE.MeshStandardMaterial({ color: '#8a8780', roughness: 0.95 })); pad.position.set(0, 0.04, 1.2);
  pop.add(shop, win, roofS, canopy, pad); shadows(root); pad.castShadow = false;
  return { root, forecourt: V3(0, 0, 1.2), set({ k = 1 } = {}) { root.visible = k > 0.01; pop.scale.setScalar(Math.max(0.001, ease.outBack(clamp(k, 0, 1)))); } };
}
/** one plain box hut (WALLY'S REPAIRS, L17) */
export function makeHut() {
  const root = new THREE.Group(); root.name = 'hut';
  const b = new THREE.Mesh(rbox(2.4, 1.7, 2.0, 0.05), new THREE.MeshStandardMaterial({ color: '#d9cdb6', roughness: 0.85 })); b.position.y = 0.85;
  const r = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.18, 2.3), new THREE.MeshStandardMaterial({ color: '#5c6470', roughness: 0.7 })); r.position.y = 1.78;
  const d = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.0), new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 0.9 })); d.position.set(0, 0.5, 1.01);
  root.add(b, r, d); shadows(root);
  return { root, set({ k = 1 } = {}) { root.visible = k > 0.01; root.scale.setScalar(Math.max(0.001, ease.outBack(clamp(k, 0, 1)))); } };
}
/** a small teardrop (the L16 tear): set(pos Vector3, k = 0..1 visible, scale = 1) */
export function makeDrop({ color = '#7fd0ff', size = 0.32 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.15, metalness: 0.1, emissive: color, emissiveIntensity: 0.8, transparent: true });
  const s = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 10), m);
  const c = new THREE.Mesh(new THREE.ConeGeometry(size * 0.92, size * 1.6, 14), m); c.position.y = size * 1.05;
  const root = new THREE.Group(); root.name = 'drop'; root.add(s, c);
  return { root, set(pos, k = 1, scale = 1) { root.visible = k > 0.01; if (!root.visible) return; root.position.copy(toV(pos)); root.scale.setScalar(scale); m.opacity = clamp(k, 0, 1); } };
}

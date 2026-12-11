/*
 * src/ep31/sets.js — the ONE set of ep31: 'home' = src/kits/home.js buildHome, used from OUTSIDE (our street at dusk →
 * night → sunrise; the hall only seen through the open front door), plus
 *   • the STORM + the gold SAFE-CIRCLE LINE (storm.js; set.storm) and a warm gold up-light that rides the line
 *     (set.ringLight, unshadowed, low saturation)
 *   • WORLD PROPS driven every frame by kit.world(ctx, set, t): the washing line (cord on two posts → thrown → round
 *     Pip's waist), the white sheet, the striped peg bag, the tipped laundry basket, the mattress (road / bed modes),
 *     the doorframe board (IT PICKED US + tally, stroke 30 drawn in S10, WAIT FOR PIP in crayon), the letter on the
 *     centre line, the street-lamp glow caps (staggered switch-on at the midpoint), the sunrise sleepover (sleeping
 *     bags, pillows in the road)
 *   • RICH STATIC DRESSING (merged per material): our porch (bench + cushions, Pip's bike, pumpkins, wellies,
 *     watering can, wind chime, a pile of sleeping bags + pillows by the door, warm STRING LIGHTS along the porch beam,
 *     two wall lanterns, bunting), the open white gate, mailbox, flower beds, bins, a scooter + ball on the lawn,
 *     hedges, extra trees, three parked cars, a drain cover, dry leaves, the chalk hopscotch by the lamp post, a red
 *     pillar box + planters + a bench on the far pavement, the house straight across with a lit bay window, a
 *     two-lantern porch and bunting, next door's (the cat lady's) cat bowls + cat tree on her porch, sleeping bags in
 *     our hall, houses further along both sides.
 *
 * Extra options on the set (besides every home.js option): manual [] · worldT null · world true · ringWidth null ·
 *   stormK 1 · haloK null · ringLightK 0.5 · noCard false   (see kit.world)
 * Extra anchors: 'ep31.doorframe' (board bottom centre, facing +z), 'ep31.post' (lamp post foot), 'ep31.J' (where the
 *   circles touch), 'ep31.postman', 'ep31.mailbox', 'ep31.lineA' / 'ep31.lineB' (washing posts), 'ep31.hopscotch'
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHome, HOME } from '../kits/home.js';
import * as K from '../kits/props_home.js';
import { getHomePBR } from '../real/textures_home.js';
import { rng, hash } from '../lib/util.js';
import { world, PLACE } from './kit.js';
import { makeStorm, groundY } from './storm.js';
import * as P31 from './props.js';

const TAU = Math.PI * 2, PI_ = Math.PI;
const GY = HOME.GROUND_Y, PY = HOME.PORCH_Y;
export const EP31_OPTIONS = { manual: [], worldT: null, world: true, ringWidth: null, stormK: 1, haloK: null, ringLightK: 0.5, noCard: false, sheetK: null, curtainK: null, cardK: null, moteK: null, near: null, region: null, hole: null };

// ═══════════════════════════════════════════════ a small merging batcher (from ep30) ═════════════════════════════
const MAT = {
  plain: { rough: 0.75 }, gloss: { rough: 0.3 }, metal: { rough: 0.35, metal: 0.8 }, satin: { rough: 0.5 },
  fabric: { tex: 'carpet', ns: 0.35 }, oak: { tex: 'oak', ns: 0.6 }, paint: { tex: 'paintwood', ns: 0.15 },
  siding: { tex: 'siding', ns: 1 }, shingle: { tex: 'shingle', ns: 1 }, brick: { tex: 'brick', ns: 1 }, plaster: { tex: 'plaster', ns: 0.25 },
  leaf: { rough: 0.8 },
};
let _mats = null;
function mats() {
  if (_mats) return _mats;
  _mats = {};
  for (const [k, s] of Object.entries(MAT)) {
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: s.rough ?? 0.9, metalness: s.metal ?? 0 });
    if (s.tex) { const p = getHomePBR(s.tex); m.map = p.map; m.normalMap = p.normalMap; m.roughnessMap = p.roughnessMap; m.normalScale.set(s.ns, s.ns); }
    m.name = 'ep31:' + k; _mats[k] = m;
  }
  _mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffffff', toneMapped: true }); _mats.glow.name = 'ep31:glow';
  _mats.bulb = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(3.2, 3.2, 3.2), toneMapped: false }); _mats.bulb.name = 'ep31:bulb';
  _mats.glass = new THREE.MeshStandardMaterial({ color: '#c9dcea', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false });
  return _mats;
}
const TILE = { fabric: 1, oak: 1, paint: 1, siding: 1.2, shingle: 1.5, brick: 1, plaster: 2 };
function boxG(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0], uv.getY(i) * dims[f][1]); }
  return g;
}
const cyl = (rt, rb, h, s = 12) => new THREE.CylinderGeometry(rt, rb, h, s);
const sph = (r, a = 12, b = 8) => new THREE.SphereGeometry(r, a, b);
class Batch {
  constructor() { this.lists = new Map(); this._c = new THREE.Color(); }
  add(key, geom, { pos = [0, 0, 0], rot = null, scale = null, color = '#ffffff', matrix = null } = {}) {
    let g = geom.index ? geom.toNonIndexed() : geom.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    const tl = TILE[key] || 1; if (tl !== 1) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / tl, uv.getY(i) / tl); }
    const m = matrix || new THREE.Matrix4().compose(new THREE.Vector3(...pos), new THREE.Quaternion().setFromEuler(rot ? (rot.isEuler ? rot : new THREE.Euler(...rot)) : new THREE.Euler()), new THREE.Vector3(...(scale ? (Array.isArray(scale) ? scale : [scale, scale, scale]) : [1, 1, 1])));
    g.applyMatrix4(m);
    this._c.set(color); const n = g.attributes.position.count, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { c[i * 3] = this._c.r; c[i * 3 + 1] = this._c.g; c[i * 3 + 2] = this._c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.clearGroups();
    if (!this.lists.has(key)) this.lists.set(key, []);
    this.lists.get(key).push(g);
    return this;
  }
  box(key, a, b, o = {}) { return this.add(key, boxG(b[0] - a[0], b[1] - a[1], b[2] - a[2]), { ...o, pos: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2] }); }
  build(parent, { name = 'ep31dress', cast = true, receive = true } = {}) {
    const M = mats();
    for (const [k, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), M[k]);
      mesh.name = `${name}:${k}`; mesh.castShadow = cast && !['glow', 'glass', 'bulb'].includes(k); mesh.receiveShadow = receive && k !== 'glow' && k !== 'bulb';
      if (k === 'glass') mesh.renderOrder = 4;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh);
    }
  }
}

// ═══════════════════════════════════════════════ dressing pieces ═════════════════════════════════════════════════
function bunting(B, a, b, { n = 12, sag = 0.25, size = 0.16, colors = ['#e8483b', '#f2c21b', '#3fa7d6', '#f28cb0', '#5bbf6a', '#ffffff'], seed = 1 } = {}) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), dir = Bv.clone().sub(A); dir.normalize();
  const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
  for (let k = 0; k <= 24; k++) {
    const u0 = k / 25, u1 = (k + 1) / 25;
    const p0 = A.clone().lerp(Bv, u0); p0.y -= sag * 4 * u0 * (1 - u0);
    const p1 = A.clone().lerp(Bv, u1); p1.y -= sag * 4 * u1 * (1 - u1);
    const m = p0.clone().add(p1).multiplyScalar(0.5), d = p1.clone().sub(p0);
    B.add('plain', cyl(0.004, 0.004, d.length(), 4), { matrix: new THREE.Matrix4().compose(m, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), color: '#f4efe4' });
  }
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-size / 2, 0, 0, size / 2, 0, 0, 0, -size * 1.25, 0]), 3));
  tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0.5, 0]), 2)); tri.computeVertexNormals();
  const r = rng(seed);
  for (let k = 0; k < n; k++) {
    const u = (k + 0.5) / n, p = A.clone().lerp(Bv, u); p.y -= sag * 4 * u * (1 - u);
    const gg = new THREE.BufferGeometry().copy(tri);
    const dbl = mergeGeometries([gg, gg.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI))], false);
    B.add('satin', dbl, { pos: [p.x, p.y, p.z], rot: [(r() - 0.5) * 0.2, yaw + (r() - 0.5) * 0.3, (r() - 0.5) * 0.1], color: colors[k % colors.length] });
  }
}
/** warm string lights: n tiny HDR bulbs on a sagging wire from a to b */
function stringLights(B, a, b, { n = 18, sag = 0.18, color = '#ffc77a', seed = 1 } = {}) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b);
  for (let k = 0; k <= 20; k++) {
    const u0 = k / 21, u1 = (k + 1) / 21;
    const p0 = A.clone().lerp(Bv, u0); p0.y -= sag * 4 * u0 * (1 - u0);
    const p1 = A.clone().lerp(Bv, u1); p1.y -= sag * 4 * u1 * (1 - u1);
    const m = p0.clone().add(p1).multiplyScalar(0.5), d = p1.clone().sub(p0);
    B.add('plain', cyl(0.004, 0.004, d.length(), 4), { matrix: new THREE.Matrix4().compose(m, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)), color: '#2a2a2a' });
  }
  const r = rng(seed), cols = [color, '#ffb860', '#ffd9a0'];
  for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, p = A.clone().lerp(Bv, u); p.y -= sag * 4 * u * (1 - u) + 0.05; B.add('bulb', sph(0.028, 8, 6), { pos: [p.x, p.y, p.z], scale: [1, 1.3, 1], color: cols[Math.floor(r() * 3)] }); }
}
function plant(B, x, y, z, s = 1, pot = '#c97a52', seed = 1, leafCol = ['#3f7d45', '#5a9a4e']) {
  B.add('plain', cyl(0.16 * s, 0.12 * s, 0.32 * s, 14), { pos: [x, y + 0.16 * s, z], color: pot });
  B.add('plain', cyl(0.15 * s, 0.15 * s, 0.02, 14), { pos: [x, y + 0.31 * s, z], color: '#3a2a1e' });
  const r = rng(seed);
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * TAU + r() * 0.4, tilt = 0.5 + r() * 0.6, L = (0.35 + r() * 0.3) * s;
    const g = sph(1, 10, 6); g.scale(0.09 * s, L / 2, 0.025 * s); g.translate(0, L / 2, 0);
    B.add('leaf', g, { pos: [x, y + 0.3 * s, z], rot: new THREE.Euler(Math.cos(a) * tilt, 0, -Math.sin(a) * tilt, 'XZY'), color: r() < 0.5 ? leafCol[0] : leafCol[1] });
  }
}
function tree(B, x, z, s = 1, seed = 1, autumn = 0.35) {
  B.add('oak', cyl(0.13 * s, 0.2 * s, 3.0 * s, 8), { pos: [x, GY + 1.5 * s, z], color: '#5a4030' });
  const r = rng(seed);
  for (let k = 0; k < 5; k++) B.add('leaf', sph(1.0 * s, 10, 8), { pos: [x + (r() - 0.5) * 1.4 * s, GY + 3.4 * s + r() * 0.9 * s, z + (r() - 0.5) * 1.2 * s], scale: [1, 0.85, 1], color: r() < autumn ? ['#c9762f', '#d99a3a', '#b5543f'][Math.floor(r() * 3)] : ['#3f6b3a', '#4c7a3e', '#5b8a43'][Math.floor(r() * 3)] });
}
function car(B, x, z, yaw, color) {
  const m0 = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, GY, z);
  const P = (px, py, pz) => new THREE.Vector3(px, py, pz).applyMatrix4(m0);
  const put = (key, geom, lp, color2, lrot = [0, 0, 0]) => { const p = P(...lp); B.add(key, geom, { pos: [p.x, p.y, p.z], rot: [lrot[0], yaw + lrot[1], lrot[2]], color: color2 }); };
  put('gloss', boxG(2.3, 0.9, 5.0), [0, 0.85, 0], color);
  put('gloss', boxG(2.0, 0.85, 2.6), [0, 1.72, -0.35], color);
  put('glass', boxG(2.04, 0.62, 2.4), [0, 1.74, -0.35], '#ffffff');
  put('plain', boxG(1.96, 0.6, 2.56), [0, 1.73, -0.35], '#2a3442');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('plain', cyl(0.42, 0.42, 0.34, 16), [sx * 1.08, 0.42, sz * 1.55], '#1d1d22', [0, 0, Math.PI / 2]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) put('metal', cyl(0.2, 0.2, 0.36, 10), [sx * 1.09, 0.42, sz * 1.55], '#c9c9c9', [0, 0, Math.PI / 2]);
  for (const sx of [-1, 1]) put('glow', boxG(0.4, 0.18, 0.04), [sx * 0.75, 0.95, 2.5], '#fff4d6');
  for (const sx of [-1, 1]) put('glow', boxG(0.36, 0.16, 0.04), [sx * 0.8, 0.98, -2.5], '#c0392b');
  put('metal', boxG(2.34, 0.18, 0.2), [0, 0.45, 2.5], '#d0d4d8'); put('metal', boxG(2.34, 0.18, 0.2), [0, 0.45, -2.5], '#d0d4d8');
}
function bike(B, x, y, z, yaw, { color = '#e86f9a', s = 1, basket = false } = {}) {
  const m0 = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
  const P = (px, py, pz) => new THREE.Vector3(px, py, pz).applyMatrix4(m0);
  const add = (key, geom, lp, c, lrot = [0, 0, 0]) => { const p = P(...lp); B.add(key, geom, { pos: [p.x, p.y, p.z], rot: new THREE.Euler(lrot[0], yaw + lrot[1], lrot[2], 'YXZ'), color: c }); };
  const R = 0.32 * s;
  for (const sz of [-1, 1]) { add('plain', new THREE.TorusGeometry(R, 0.035 * s, 6, 20), [0, R, sz * 0.52 * s], '#222', [0, Math.PI / 2, 0]); add('metal', cyl(0.03, 0.03, 0.08, 6), [0, R, sz * 0.52 * s], '#ccc', [0, 0, Math.PI / 2]); }
  add('gloss', cyl(0.025 * s, 0.025 * s, 1.0 * s, 6), [0, R + 0.3 * s, 0], color, [Math.PI / 2 - 0.35, 0, 0]);
  add('gloss', cyl(0.025 * s, 0.025 * s, 0.55 * s, 6), [0, R + 0.25 * s, -0.25 * s], color, [0.3, 0, 0]);
  add('plain', boxG(0.14 * s, 0.05 * s, 0.26 * s), [0, R + 0.55 * s, -0.32 * s], '#333');
  add('metal', cyl(0.02 * s, 0.02 * s, 0.5 * s, 6), [0, R + 0.62 * s, 0.42 * s], '#bbb', [0, 0, Math.PI / 2]);
  if (basket) add('oak', boxG(0.4 * s, 0.25 * s, 0.32 * s), [0, R + 0.5 * s, 0.68 * s], '#b0844f');
}
function pumpkin(B, x, y, z, s = 1, color = '#e8822a') {
  B.add('satin', sph(0.2 * s, 14, 10), { pos: [x, y + 0.16 * s, z], scale: [1.15, 0.8, 1.15], color });
  B.add('plain', cyl(0.025 * s, 0.03 * s, 0.1 * s, 6), { pos: [x, y + 0.33 * s, z], color: '#4c6b2f' });
}
function shoePair(B, x, y, z, yaw, color, s = 0.7) {
  for (const sx of [-1, 1]) B.add('gloss', boxG(0.11 * s, 0.06 * s, 0.24 * s), { pos: [x + Math.cos(yaw) * sx * 0.07 * s, y + 0.03 * s, z - Math.sin(yaw) * sx * 0.07 * s], rot: [0, yaw + sx * 0.1, 0], color });
}
function house(B, cx, z0, z1, w, col, roofCol, seed) {
  B.box('siding', [cx - w / 2, GY, z0], [cx + w / 2, 3.4, z1], { color: col });
  const S = new THREE.Shape(); S.moveTo(-(z1 + 0.4), 0); S.lineTo(-(z0 - 0.4), 0); S.lineTo(-(z0 + z1) / 2, 3.0); S.lineTo(-(z1 + 0.4), 0);
  const g = new THREE.ExtrudeGeometry(S, { depth: w + 0.6, bevelEnabled: false }); g.rotateY(Math.PI / 2);
  B.add('shingle', g, { pos: [cx - w / 2 - 0.3, 3.4, 0], color: roofCol });
  const r = rng(seed);
  for (const wx of [-w * 0.3, w * 0.3]) for (const wy of [0.7, 2.3]) {
    const lit = r() < 0.75;
    B.box('glow', [cx + wx - 0.5, wy, z1 + 0.01], [cx + wx + 0.5, wy + 0.85, z1 + 0.02], { color: lit ? '#ffbf73' : '#5a6478' });
    B.box('paint', [cx + wx - 0.58, wy - 0.08, z1], [cx + wx + 0.58, wy, z1 + 0.12], { color: '#f5f0e6' });
  }
  B.box('paint', [cx - 0.55, GY, z1], [cx + 0.55, 2.2, z1 + 0.04], { color: ['#c0392b', '#2d5a86', '#3f7a5a'][seed % 3] });
}
function bin(B, x, z, color) {
  B.box('gloss', [x - 0.25, GY, z - 0.3], [x + 0.25, GY + 1.05, z + 0.3], { color });
  B.box('gloss', [x - 0.27, GY + 1.05, z - 0.32], [x + 0.27, GY + 1.12, z + 0.32], { color });
  for (const s of [-1, 1]) B.add('plain', cyl(0.08, 0.08, 0.05, 10), { pos: [x + s * 0.2, GY + 0.08, z - 0.32], rot: [0, 0, Math.PI / 2], color: '#1d1d22' });
}
function hedge(B, x0, x1, z, h = 0.9, d = 0.7, seed = 1) {
  const r = rng(seed);
  for (let x = x0; x < x1; x += 0.6) B.add('leaf', sph(0.5, 9, 7), { pos: [x + (r() - 0.5) * 0.2, GY + h * 0.55, z + (r() - 0.5) * 0.15], scale: [0.85, h, d], color: r() < 0.5 ? '#3f6b3a' : '#4c7a3e' });
}

// ═══════════════════════════════════════════════ the set ═════════════════════════════════════════════════════════
export function buildEp31Home(ctx) {
  const set = buildHome(ctx, { lighting: 'dusk', photo: true, outdoors: true, frontDoorOpen: 1, lamp: 1, kitchenLight: 0.6 });
  const A = set.anchors;
  const anchor = (name, pos, yaw = 0) => { const o = new THREE.Object3D(); o.name = name; o.position.set(...pos); o.rotation.y = yaw; set.root.add(o); A[name] = o; return o; };
  const worldRoot = new THREE.Group(); worldRoot.name = 'ep31:world'; set.root.add(worldRoot); set.worldRoot = worldRoot;

  // ── STORM + LINE ──
  set.storm = makeStorm(ctx);
  set.root.add(set.storm.root);
  set.ringLight = new THREE.PointLight('#ffd27a', 0, 5.5, 1.6); set.ringLight.name = 'ringLight'; set.root.add(set.ringLight);

  // ── world props ──
  const W = {};
  W.cord = P31.makeCord({ pegs: 9, pegEvery: 0.28 }); worldRoot.add(W.cord);
  W.sheet = P31.makeSheet(); W.sheet.position.set(PLACE.lineA[0] + 1.05, GY + 0.05 + 1.72, PLACE.lineA[1]); worldRoot.add(W.sheet);
  W.pegBag = P31.makePegBag(); worldRoot.add(W.pegBag);
  // S18: two turns of the washing line round Pip's waist (shown + placed by S18 only; world() hides it every frame)
  W.waistLoops = (() => {
    const g = new THREE.Group(); g.name = 'waistLoops';
    const m = new THREE.MeshStandardMaterial({ color: '#f4f1ea', roughness: 0.8, emissive: new THREE.Color('#f4f1ea').multiplyScalar(0.25) });
    for (const [y, r] of [[-0.03, 0.0], [0.035, 0.12]]) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 28), m);
      tor.rotation.set(Math.PI / 2 + r * 0.5, 0, r); tor.scale.set(1, 0.8, 1); tor.position.y = y; g.add(tor);
    }
    g.visible = false; return g;
  })();
  worldRoot.add(W.waistLoops);
  W.posts = [PLACE.lineA, PLACE.lineB].map(([x, z]) => { const p = P31.makeWashingPost(); p.position.set(x, groundY(x, z), z); worldRoot.add(p); return p; });
  W.basket = P31.makeLaundryBasket(); W.basket.position.set(PLACE.lineA[0] + 1.4, groundY(4.6, 16.75), 16.72); W.basket.rotation.y = 0.5; worldRoot.add(W.basket);
  W.mattress = P31.makeMattress(); worldRoot.add(W.mattress);
  W.board = P31.makeDoorframeBoard(); W.board.position.set(...PLACE.doorframe); worldRoot.add(W.board);
  anchor('ep31.doorframe', PLACE.doorframe, 0);
  W.letter = K.makeLetter({}); W.letter.visible = false; worldRoot.add(W.letter);
  W.hopscotch = P31.makeHopscotch(); W.hopscotch.position.set(PLACE.hopscotch[0], groundY(...PLACE.hopscotch) + 0.002, PLACE.hopscotch[1]); W.hopscotch.rotation.y = PI_; worldRoot.add(W.hopscotch);
  anchor('ep31.hopscotch', [PLACE.hopscotch[0], groundY(...PLACE.hopscotch), PLACE.hopscotch[1]], PI_);
  W.mailbox = P31.makeMailbox(); W.mailbox.position.set(PLACE.mailbox[0], groundY(...PLACE.mailbox), PLACE.mailbox[1]); W.mailbox.rotation.y = 0; worldRoot.add(W.mailbox);
  anchor('ep31.mailbox', [PLACE.mailbox[0], groundY(...PLACE.mailbox), PLACE.mailbox[1]], 0);
  W.drain = P31.makeDrainCover(); W.drain.position.set(PLACE.drain[0], groundY(...PLACE.drain), PLACE.drain[1]); worldRoot.add(W.drain);
  for (const [x, z, s] of [[2.1, 25.0, 3], [-0.6, 26.1, 5], [3.4, 19.2, 7], [-2.6, 18.9, 9], [1.6, 22.6, 11], [-3.8, 24.9, 13], [5.2, 21.0, 15]]) { const l = P31.makeLeaves({ n: 9, seed: s, spread: 0.7 }); l.position.set(x, groundY(x, z), z); worldRoot.add(l); }
  anchor('ep31.post', [PLACE.post[0], GY + 0.05, PLACE.post[1]], 0);
  anchor('ep31.J', [PLACE.J[0], groundY(...PLACE.J), PLACE.J[1]], 0);
  anchor('ep31.postman', [PLACE.postman[0], groundY(...PLACE.postman), PLACE.postman[1]], PI_);
  anchor('ep31.lineA', [PLACE.lineA[0], GY + 0.05, PLACE.lineA[1]], 0); anchor('ep31.lineB', [PLACE.lineB[0], GY + 0.05, PLACE.lineB[1]], 0);
  // street-lamp glow caps (one per kit lamp; the kit's own emissive heads come on with streetLights)
  const LAMPS = [[1.2, 26.9], [-14.5, 17.1], [16.5, 17.1], [-22, 26.9], [24, 26.9]];
  W.lampGlows = LAMPS.map(([x, z]) => { const g = P31.makeLampGlow(); g.position.set(x, GY + 4.08, z + (z > 22 ? -0.55 : 0.55)); worldRoot.add(g); return g; });
  // the sunrise sleepover in the road (sleeping bags + pillows round the waking neighbours)
  W.sunrise = new THREE.Group(); W.sunrise.name = 'sunriseSleepover'; W.sunrise.visible = false; worldRoot.add(W.sunrise);
  for (const [x, z, yaw, c] of [[2.05, 23.9, -0.4, '#8a5cff'], [-1.95, 23.7, 0.6, '#5bbf6a'], [2.75, 22.9, -0.9, '#e8483b'], [-0.4, 24.6, 0.2, '#3fa7d6']]) {
    const b = P31.makeSleepingBag({ color: c, rolled: false }); b.position.set(x, groundY(x, z), z); b.rotation.y = yaw; W.sunrise.add(b);
  }
  for (const [x, z] of [[1.75, 24.75], [-2.35, 24.4]]) { const p = P31.makePillow({ color: '#f4efe4' }); p.position.set(x, groundY(x, z) + 0.12, z); W.sunrise.add(p); }
  W.hall = new THREE.Group(); W.hall.name = 'hallSleepover'; worldRoot.add(W.hall);
  for (const [x, z, yaw, c] of [[-0.75, 9.2, 0.3, '#3fa7d6'], [0.8, 8.7, -0.4, '#e8483b'], [-0.6, 8.3, 1.2, '#f2c21b'], [0.7, 9.4, 0.1, '#5bbf6a']]) {
    const b = P31.makeSleepingBag({ color: c, rolled: true }); b.position.set(x, 0, z); b.rotation.y = yaw; W.hall.add(b);
  }
  set.world = W;

  // ── static dressing ──
  const X = new Batch(), XF = new Batch(), I = new Batch();
  // OUR PORCH: bench + cushions, Pip's bike, pumpkins, wellies, watering can, wind chime, sleeping-bag pile, lanterns
  // (the east end of the porch by the doorframe board stays clear for Dad: S10)
  X.box('oak', [-2.45, PY + 0.45, 10.3], [-1.6, PY + 0.5, 10.75], { color: '#a0714a' });
  X.box('oak', [-2.45, PY + 0.5, 10.22], [-1.6, PY + 1.0, 10.3], { color: '#a0714a' });
  for (const x of [-2.4, -1.65]) X.box('oak', [x - 0.03, PY, 10.3], [x + 0.03, PY + 0.45, 10.75], { color: '#8a5e3a' });
  X.box('fabric', [-2.4, PY + 0.5, 10.32], [-1.65, PY + 0.58, 10.72], { color: '#3fa7d6' });
  X.box('fabric', [-2.35, PY + 0.58, 10.35], [-2.05, PY + 0.85, 10.45], { color: '#f2c94c' });
  X.box('fabric', [-2.0, PY + 0.58, 10.35], [-1.7, PY + 0.82, 10.45], { color: '#e8837a' });
  bike(X, 2.15, PY, 11.75, 0.1, { color: '#e86f9a', s: 0.75 });
  pumpkin(X, -0.88, PY, 12.3, 1.0); pumpkin(X, -1.2, PY, 12.15, 0.75, '#f2a33a'); pumpkin(X, 1.25, PY, 12.32, 0.8, '#e8822a');
  shoePair(X, -0.95, PY, 10.45, 0.2, '#f6d33a', 0.9); shoePair(X, -1.3, PY, 10.4, -0.1, '#1d1d22', 1.2);
  X.add('metal', cyl(0.1, 0.12, 0.22, 12), { pos: [-2.25, PY + 0.11, 11.9], color: '#5aa58a' }); X.add('metal', cyl(0.015, 0.015, 0.3, 6), { pos: [-2.12, PY + 0.2, 11.9], rot: [0, 0, -0.9], color: '#5aa58a' });
  for (let k = 0; k < 5; k++) X.add('metal', cyl(0.012, 0.012, 0.28 + 0.06 * k, 6), { pos: [2.05 + 0.04 * Math.cos(k), 2.4 - 0.04 * k, 11.85 + 0.04 * Math.sin(k)], color: '#c9a45c' });
  X.add('oak', cyl(0.06, 0.06, 0.02, 10), { pos: [2.05, 2.58, 11.85], color: '#8a5e3a' });
  // sleeping bags + pillows piled by the door (the sleepover kit)
  for (const [x, z, c, yy] of [[-1.3, 11.05, '#3fa7d6', 0], [-1.62, 11.1, '#e8483b', 0], [-1.46, 11.08, '#f2c21b', 0.3], [-1.95, 11.0, '#5bbf6a', 0]]) X.add('fabric', cyl(0.15, 0.15, 0.55, 12), { pos: [x, PY + 0.15 + yy, z], rot: [0, 0, Math.PI / 2], color: c });
  X.add('fabric', sph(0.22, 12, 8), { pos: [-1.0, PY + 0.1, 10.75], scale: [1.4, 0.4, 0.9], color: '#f6e7f0' });
  // wall lanterns either side of the door (warm practicals) + porch string lights + bunting
  for (const sx of [-1, 1]) { X.box('metal', [sx * 1.66 - 0.09, 1.75, 10.17], [sx * 1.66 + 0.09, 2.15, 10.33], { color: '#2a2a2a' }); X.box('bulb', [sx * 1.66 - 0.065, 1.8, 10.2], [sx * 1.66 + 0.065, 2.1, 10.31], { color: '#ffb35a' }); }
  stringLights(X, [-2.5, 2.78, 12.2], [2.5, 2.78, 12.2], { n: 22, sag: 0.16, seed: 3 });
  stringLights(X, [-2.5, 3.3, 10.25], [-2.5, 2.75, 12.15], { n: 6, sag: 0.05, seed: 5 });
  stringLights(X, [2.5, 3.3, 10.25], [2.5, 2.75, 12.15], { n: 6, sag: 0.05, seed: 7 });
  bunting(X, [-2.55, 2.55, 12.26], [2.55, 2.55, 12.26], { n: 16, sag: 0.12, size: 0.14, seed: 3 });
  // a WELCOME sign + a house number by the door
  X.box('oak', [-2.25, 1.35, 10.17], [-1.75, 1.6, 10.21], { color: '#c08a55' });
  // FRONT YARD — flower beds along our path, the open white gate, bins, scooter, ball, gnome, hedges, trees
  const fr = rng(61);
  for (const sx of [-1, 1]) { X.box('fabric', [sx * 1.25 - 0.25, GY, 13.55], [sx * 1.25 + 0.25, GY + 0.08, 16.0], { color: '#5a3e2a' });
    for (let k = 0; k < 15; k++) X.add('leaf', sph(0.09 + fr() * 0.05, 8, 6), { pos: [sx * 1.25 + (fr() - 0.5) * 0.35, GY + 0.16 + fr() * 0.1, 13.7 + k * 0.16], color: ['#e8483b', '#f2c21b', '#f28cb0', '#ffffff', '#8a5cff', '#4c8a3e', '#4c8a3e'][Math.floor(fr() * 7)] }); }
  // open gate leaf (swung in against the fence, west side)
  { const gx = -1.1, gz = 16.24; for (let k = 0; k < 5; k++) X.box('paint', [gx + 0.02, GY + 0.05, gz - 0.12 - k * 0.2], [gx + 0.06, GY + 0.9, gz - 0.06 - k * 0.2], { color: '#f5f0e6' });
    X.box('paint', [gx + 0.02, GY + 0.55, gz - 1.0], [gx + 0.06, GY + 0.62, gz], { color: '#f5f0e6' }); X.box('paint', [gx + 0.02, GY + 0.2, gz - 1.0], [gx + 0.06, GY + 0.27, gz], { color: '#f5f0e6' }); }
  for (const s of [-1, 1]) X.box('paint', [s * 1.1 - 0.06, GY, 16.16], [s * 1.1 + 0.06, GY + 1.05, 16.3], { color: '#f5f0e6' });
  bin(X, 3.35, 14.6, '#2f6f4f'); bin(X, 3.95, 14.6, '#3a5a8a');
  X.add('gloss', boxG(0.12, 0.04, 0.6), { pos: [-2.6, GY + 0.06, 14.2], rot: [0, 0.7, 0], color: '#3ee0c8' }); X.add('gloss', cyl(0.015, 0.015, 0.7, 6), { pos: [-2.4, GY + 0.4, 14.4], rot: [0.1, 0.7, 0], color: '#3ee0c8' });
  X.add('satin', sph(0.15, 14, 10), { pos: [-3.3, GY + 0.15, 15.1], color: '#e8483b' });
  X.add('satin', cyl(0.07, 0.1, 0.28, 10), { pos: [2.2, GY + 0.14, 15.2], color: '#3f6fb8' }); X.add('satin', new THREE.ConeGeometry(0.08, 0.2, 10), { pos: [2.2, GY + 0.38, 15.2], color: '#e8483b' }); X.add('satin', sph(0.06, 8, 6), { pos: [2.2, GY + 0.3, 15.26], color: '#f1c7a1' });
  hedge(X, -5.6, -1.6, 15.75, 0.8, 0.6, 3); hedge(X, 6.4, 10.2, 15.75, 0.8, 0.6, 5);
  tree(X, -3.9, 14.6, 0.85, 3); tree(X, 5.1, 13.8, 0.9, 5); tree(X, 18.5, 15.3, 0.9, 7); tree(X, -18.0, 15.2, 1.0, 9);
  tree(XF, 5.6, 28.8, 1.05, 11); tree(XF, -8.8, 28.6, 1.0, 13); tree(XF, 14.5, 28.8, 0.95, 15); tree(XF, -25, 15.5, 1.1, 17); tree(XF, 26, 15.4, 1.0, 19);
  // parked cars (veiled by the storm: depth) — one near our kerb west, one far kerb east, one further
  car(X, -6.4, 19.65, Math.PI / 2, '#d64545'); anchor('street.car.0', [-6.4, GY, 19.65], Math.PI / 2);
  car(X, 7.8, 24.35, -Math.PI / 2, '#5aa58a'); anchor('street.car.1', [7.8, GY, 24.35], -Math.PI / 2);
  car(XF, -19.0, 19.65, Math.PI / 2, '#e8b04b');
  // FAR PAVEMENT (Pip's side): red pillar box, planters, a bench, a bin, a bike against the fence opposite
  { const px = -3.2, pz = 26.6; X.add('gloss', cyl(0.22, 0.22, 1.25, 16), { pos: [px, GY + 0.05 + 0.625, pz], color: '#c4122f' }); X.add('gloss', sph(0.24, 16, 8), { pos: [px, GY + 0.05 + 1.27, pz], scale: [1, 0.55, 1], color: '#c4122f' }); X.box('plain', [px - 0.12, GY + 0.05 + 0.95, pz - 0.23], [px + 0.12, GY + 0.05 + 1.0, pz - 0.2], { color: '#1d1d22' }); }
  for (const [x, c] of [[-1.6, '#c97a52'], [4.0, '#d9d2c4']]) { X.box('oak', [x - 0.45, GY + 0.05, 27.0], [x + 0.45, GY + 0.45, 27.4], { color: c === '#c97a52' ? '#8a5e3a' : '#a7a19a' }); for (let k = 0; k < 7; k++) X.add('leaf', sph(0.12, 8, 6), { pos: [x - 0.36 + 0.12 * k, GY + 0.55, 27.2 + 0.05 * Math.sin(k)], color: ['#e8483b', '#f2c21b', '#f28cb0', '#4c8a3e'][k % 4] }); }
  { const bx = 5.6, bz = 27.1; X.box('oak', [bx - 0.8, GY + 0.45, bz - 0.2], [bx + 0.8, GY + 0.5, bz + 0.2], { color: '#8a5e3a' }); X.box('oak', [bx - 0.8, GY + 0.5, bz + 0.15], [bx + 0.8, GY + 0.95, bz + 0.2], { color: '#8a5e3a' }); for (const s of [-0.7, 0.7]) X.box('metal', [bx + s - 0.03, GY + 0.05, bz - 0.2], [bx + s + 0.03, GY + 0.45, bz + 0.2], { color: '#2a2d33' }); }
  bin(X, -4.6, 27.1, '#2a2d33');
  // a lighter, warmer asphalt over the kit's #3a3c42 road (it read as a black hole inside Pip's circle at dusk);
  // top 4 mm above the kit road, under the kit's centre dashes (GY − 0.015) and the gold line (groundY + 0.016)
  X.box('plaster', [-60, GY - 0.03, 18.55], [60, GY - 0.016, 25.45], { color: '#6c6a70' });
  bike(X, 2.9, GY + 0.05, 27.3, Math.PI / 2 + 0.1, { color: '#3fa7d6', s: 0.85, basket: true });
  hedge(X, -6.5, -2.2, 28.0, 1.0, 0.7, 21); hedge(X, 6.6, 11.0, 28.0, 1.0, 0.7, 23);
  // the house straight across: porch with two lanterns, lit bay window, bunting, plants
  W.oppRows = [];
  const r2 = rng(77), OPP = [];
  for (let k = -3; k <= 3; k++) { const cx = k * 11 + (r2() - 0.5) * 2, w = 8 + r2() * 2; for (let j = 0; j < 4; j++) r2(); OPP.push({ k, cx, w }); }
  const oppPorch = (h, n, tag) => {
    const cx = h.cx, z0 = 32, beamZ = 30.25, by = GY + 2.75;
    X.box('brick', [cx - 2.6, GY, beamZ - 0.4], [cx + 2.6, GY + 0.22, z0], { color: '#b5543f' });
    X.box('oak', [cx - 2.6, GY + 0.22, beamZ - 0.4], [cx + 2.6, GY + 0.26, z0], { color: '#a7a19a' });
    for (const s of [-1, 1]) X.box('paint', [cx + s * 2.45 - 0.08, GY + 0.26, beamZ - 0.08], [cx + s * 2.45 + 0.08, by + 0.22, beamZ + 0.08], { color: '#f5f0e6' });
    X.box('paint', [cx - 2.6, by, beamZ - 0.09], [cx + 2.6, by + 0.22, beamZ + 0.09], { color: '#f5f0e6' });
    X.add('shingle', boxG(5.6, 0.1, 2.0), { pos: [cx, by + 0.55, beamZ + 0.95], rot: [-0.35, 0, 0], color: '#ffffff' });
    const row = K.makeLanternRow({ count: n, light: true, lightIntensity: 0.8, lightDistance: 8, lightOffset: [0, -0.45, 0.6], seed: 20 + n });
    row.userData.lanterns.forEach((L, i) => L.position.set(cx + ((n - 1) / 2 - i) * 0.3, by - 0.09, beamZ));
    if (row.userData.light) row.userData.light.position.set(cx, by - 0.8, beamZ + 0.4);
    row.userData.set(0, 'lit');
    worldRoot.add(row); W.oppRows.push(row);
    anchor(`${tag}.porch`, [cx, GY + 0.26, beamZ + 0.6], Math.PI);
    plant(X, cx - 1.5, GY + 0.26, beamZ - 0.15, 0.9, '#c97a52', 40 + n); plant(X, cx + 1.5, GY + 0.26, beamZ - 0.15, 0.9, '#c97a52', 41 + n);
    stringLights(X, [cx - 2.45, by + 0.1, beamZ - 0.1], [cx + 2.45, by + 0.1, beamZ - 0.1], { n: 16, sag: 0.14, seed: 30 + n });
    return { cx, by, beamZ };
  };
  const o0 = oppPorch(OPP[3], 2, 'opp');
  oppPorch(OPP[4], 3, 'opp2'); oppPorch(OPP[2], 2, 'opp0');
  { const cx = o0.cx + 2.6, z0 = 32, d = 1.0, y0 = GY + 0.55, y1 = GY + 2.75;
    X.box('siding', [cx - 1.05, GY, z0 - d], [cx + 1.05, y0, z0], { color: '#e9d8b5' });
    X.box('siding', [cx - 1.05, y1, z0 - d], [cx + 1.05, y1 + 0.25, z0], { color: '#e9d8b5' });
    for (const s of [-1, 1]) X.box('siding', [cx + s * 1.05 - 0.08, y0, z0 - d], [cx + s * 1.05 + 0.08, y1, z0], { color: '#e9d8b5' });
    X.box('glow', [cx - 0.98, y0, z0 - 0.02], [cx + 0.98, y1, z0 - 0.01], { color: '#ffcf8f' });
    X.box('glow', [cx - 0.9, y0 + 0.9, z0 - 0.05], [cx - 0.4, y0 + 1.6, z0 - 0.03], { color: '#7f5a3a' });
    X.box('fabric', [cx - 1.0, y0 + 1.8, z0 - d + 0.05], [cx - 0.7, y1, z0 - d + 0.1], { color: '#c44b4b' });
    X.box('fabric', [cx + 0.7, y0 + 1.8, z0 - d + 0.05], [cx + 1.0, y1, z0 - d + 0.1], { color: '#c44b4b' });
    X.box('glass', [cx - 0.98, y0, z0 - d - 0.01], [cx + 0.98, y1, z0 - d], { color: '#ffffff' });
    for (const x of [-0.98, 0, 0.98]) X.box('paint', [cx + x - 0.04, y0, z0 - d - 0.04], [cx + x + 0.04, y1, z0 - d + 0.02], { color: '#f5f0e6' });
    X.add('satin', cyl(0.05, 0.12, 0.35, 12), { pos: [cx + 0.5, y0 + 0.17, z0 - 0.4], color: '#e8b04b' }); X.add('glow', cyl(0.14, 0.18, 0.22, 12), { pos: [cx + 0.5, y0 + 0.5, z0 - 0.4], color: '#ffe0a8' });
  }
  bunting(X, [OPP[3].cx - 2.6, GY + 2.9, 30.1], [OPP[3].cx + 2.6, GY + 2.9, 30.1], { n: 14, sag: 0.16, seed: 19 });
  // NEXT DOOR (x 12.5): the cat lady's — cat bowls, a cat tree on the porch, plants, bunting, a cat-shaped sign
  { const nx = HOME.NEIGHBOURS[0].x;
    for (const [dx, c] of [[-1.2, '#e8483b'], [-0.95, '#3fa7d6']]) { X.add('gloss', cyl(0.09, 0.07, 0.06, 14), { pos: [nx + dx, PY + 0.03, 12.0], color: c }); }
    X.add('plain', cyl(0.04, 0.04, 1.2, 8), { pos: [nx + 1.8, PY + 0.6, 10.7], color: '#c9a06a' }); X.box('fabric', [nx + 1.5, PY + 1.2, 10.45], [nx + 2.1, PY + 1.28, 10.95], { color: '#8a5cff' }); X.box('fabric', [nx + 1.55, PY + 0.55, 10.5], [nx + 2.05, PY + 0.62, 10.9], { color: '#8a5cff' });
    plant(X, nx - 1.4, PY, 12.15, 0.85, '#d9d2c4', 31); plant(X, nx + 1.4, PY, 12.15, 0.85, '#d9d2c4', 33);
    bunting(X, [nx - 2.6, 2.95, 12.4], [nx + 2.6, 2.95, 12.4], { n: 15, sag: 0.18, seed: 13, colors: ['#9fe0c4', '#ffffff', '#ff8fb8'] });
    stringLights(X, [nx - 2.5, 2.78, 12.2], [nx + 2.5, 2.78, 12.2], { n: 16, sag: 0.16, seed: 9 }); }
  // the baker's (x −12.5) porch: bread crates, bunting
  { const bx = HOME.NEIGHBOURS[1].x;
    X.box('oak', [bx - 2.3, PY, 11.3], [bx - 1.5, PY + 0.35, 11.85], { color: '#b0844f' });
    bike(X, bx + 2.0, PY, 11.6, Math.PI / 2, { color: '#3a6fd8', basket: true });
    bunting(X, [bx - 2.6, 2.95, 12.4], [bx + 2.6, 2.95, 12.4], { n: 15, sag: 0.18, colors: ['#ffffff', '#e8483b', '#f2c21b'], seed: 17 });
    plant(X, bx - 1.4, PY, 12.15, 0.85, '#c97a52', 35); }
  // houses further along our side
  house(XF, 25.5, 2.0, 10.16, 9, '#d6e8c4', '#6b4a3a', 1); house(XF, -25.5, 2.0, 10.16, 9, '#f3e3a5', '#4a5d7e', 2);
  house(XF, 37.5, 2.5, 10.16, 9.5, '#cbbfe6', '#b5543f', 3); house(XF, -37.5, 2.5, 10.16, 9.5, '#c9e4f2', '#3f7a5a', 4);
  // HALL (through the open door): bunting near the door, a toy box, a coat on the floor
  bunting(I, [-1.28, 3.2, 9.6], [1.28, 3.2, 9.1], { n: 11, sag: 0.22, seed: 7 });
  bunting(I, [-1.28, 3.05, 6.5], [1.28, 3.12, 6.0], { n: 11, sag: 0.3, seed: 5 });
  I.box('gloss', [0.75, 0, 7.4], [1.2, 0.35, 7.9], { color: '#e8483b' });
  X.build(set.parts.exterior, { name: 'ep31:ext' });
  XF.build(set.parts.exterior, { name: 'ep31:far', cast: false });
  I.build(set.parts.interior, { name: 'ep31:in' });

  // ── options + update wrapper ──
  Object.assign(set.options, EP31_OPTIONS);
  const baseSet = set.set, baseUpdate = set.update;
  set.set = (k, v) => { if (k in EP31_OPTIONS) { set.options[k] = v; return; } baseSet(k, v); };
  set.update = (t) => {
    world(ctx, set, t); baseUpdate(t);
    // the escalation NIGHT is lamp-lit, not moonlit-bright: halve the outdoor sky fill + environment after the kit's
    // apply() (re-applied from scratch every frame → no accumulation), so the gold ring, the street lamp and our warm
    // door slot are the practicals
    if (set.options.outdoors && set.options.lighting === 'night_lamp') {
      set.hemi.intensity *= 0.5; ctx.scene.environmentIntensity *= 0.45; set.sun.intensity *= 0.75;
    }
    for (const r of W.oppRows) r.userData.set(t, set.options.lighting === 'morning' ? 'dark' : 'lit');
  };
  const basePost = set.post;
  set.post = (c) => {
    const p = basePost(c), o = set.options;
    if (o.outdoors && (o.lighting === 'dusk' || (o.lighting === 'dusk_to_night' && o.nightMix < 0.5))) return { ...p, exposure: 0.8, grade: { ...(p.grade || {}), contrast: 1.08, saturation: 1.18, temperature: 0.18 } };
    if (o.outdoors && o.lighting === 'night_lamp') return { ...p, exposure: 0.95, grade: { ...(p.grade || {}), contrast: 1.1 } };
    if (o.outdoors && o.lighting === 'morning') return { ...p, exposure: 0.88 };
    return p;
  };
  return set;
}

export const sets = { home: buildEp31Home };

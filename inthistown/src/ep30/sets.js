/*
 * src/ep30/sets.js — the ONE set of ep30: 'home' = src/kits/home.js buildHome (hall, kitchen, Pip's sliver, box room,
 * attic, our porch, the dusk street with next door (7 hooks) and the baker (3 hooks), houses opposite) with
 *   • hatchSoffit 2.75 (a bulkhead round the attic hatch, so a 1.35 m ladder = shoulders wedged / palms flat for me,
 *     the 0.62 m stool = palms flat for me in the morning, the ladder = palms flat for Pip; see home.js HATCH REACH)
 *   • the ep30 WORLD PROPS built here and driven every frame by kit.world(ctx, set, t) (lantern rows on all porches,
 *     wardrobe, family photo, crayon drawings, NO BROTHERS sign on Pip's door, kickable doormat, ladder, stool, crib +
 *     flat-pack box + tin + tray + roller, parcel, the baker's-attic loaf/glints/tails, the S57 tail, hatch dust)
 *   • RICH SET DRESSING (static, merged per material): hall bench + baskets, low bookcase, toolbox, laundry basket,
 *     toys, mail on the mat, paper bunting across the hall; box room drawers, rocking chair, star mobile, bunting,
 *     prints, rolled rug, radio + mug; attic boxes; our porch bench, Pip's bike, pumpkins, wellies, wind chime,
 *     watering can; flower beds, bins, extra trees, three parked cars; next door's trampoline, slide, bikes, scooter,
 *     ball, bunting, seven pairs of small shoes; the baker's chalkboard, bread crates, flour sacks, bike with
 *     baguettes, bunting; porches with lantern beams on the two houses opposite (2 and 4 lanterns, the 2-lantern one
 *     with a lit bay window and anchor 'opp.window' for two people); houses further along our side.
 *
 * Extra options on the set (besides every home.js option): manual [] · worldT null · world true  (see kit.world)
 * Extra anchors: 'ep30.drawings' (crayon drawings, south of Pip's door), 'opp.window' (floor spot in the lit bay
 *   window across the street, 2 people), 'opp.porch' (that porch, facing our house), 'opp2.porch', 'street.car.0..2',
 *   'nextdoor.yard' (trampoline side), 'baker.board' (the FRESH BREAD chalkboard)
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildHome, HOME } from '../kits/home.js';
import * as K from '../kits/props_home.js';
import { getHomePBR } from '../real/textures_home.js';
import { rng, hash } from '../lib/util.js';
import { world, TAGS_NIGHT, TAGS_MORNING } from './kit.js';

const TAU = Math.PI * 2, PI_ = Math.PI;
const GY = HOME.GROUND_Y, PY = HOME.PORCH_Y;
export const EP30_OPTIONS = { manual: [], worldT: null, world: true };

// ═══════════════════════════════════════════════ a small merging batcher (vertex colours, metre UVs) ═══════════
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
    m.name = 'ep30:' + k; _mats[k] = m;
  }
  _mats.glow = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffffff', toneMapped: true });
  _mats.glow.name = 'ep30:glow';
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
  build(parent, { name = 'ep30dress', cast = true, receive = true } = {}) {
    const M = mats();
    for (const [k, list] of this.lists) {
      const mesh = new THREE.Mesh(mergeGeometries(list, false), M[k]);
      mesh.name = `${name}:${k}`; mesh.castShadow = cast && k !== 'glow' && k !== 'glass'; mesh.receiveShadow = receive && k !== 'glow';
      if (k === 'glass') mesh.renderOrder = 4;
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      parent.add(mesh);
    }
  }
}

// ═══════════════════════════════════════════════ dressing pieces ═════════════════════════════════════════════════
/** paper bunting: n triangular flags on a sagging string from a to b (world). */
function bunting(B, a, b, { n = 12, sag = 0.25, size = 0.16, colors = ['#e8483b', '#f2c21b', '#3fa7d6', '#f28cb0', '#5bbf6a', '#ffffff'], seed = 1 } = {}) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), dir = Bv.clone().sub(A), L = dir.length(); dir.normalize();
  const yaw = Math.atan2(dir.x, dir.z) + Math.PI / 2;
  for (let k = 0; k <= 24; k++) {                              // string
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
    const g = tri.clone(); const m = new THREE.Mesh(g); m.material = undefined;
    const gg = new THREE.BufferGeometry().copy(tri);
    const dbl = mergeGeometries([gg, gg.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI))], false);
    B.add('satin', dbl, { pos: [p.x, p.y, p.z], rot: [(r() - 0.5) * 0.2, yaw + (r() - 0.5) * 0.3, (r() - 0.5) * 0.1], color: colors[k % colors.length] });
  }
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
function tree(B, x, z, s = 1, seed = 1) {
  B.add('oak', cyl(0.13 * s, 0.2 * s, 3.0 * s, 8), { pos: [x, GY + 1.5 * s, z], color: '#5a4030' });
  const r = rng(seed);
  for (let k = 0; k < 5; k++) B.add('leaf', sph(1.0 * s, 10, 8), { pos: [x + (r() - 0.5) * 1.4 * s, GY + 3.4 * s + r() * 0.9 * s, z + (r() - 0.5) * 1.2 * s], scale: [1, 0.85, 1], color: ['#3f6b3a', '#4c7a3e', '#5b8a43', '#c9762f'][Math.floor(r() * (k === 4 ? 4 : 3))] });
}
function car(B, x, z, yaw, color, seed = 1) {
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
  if (basket) { add('oak', boxG(0.4 * s, 0.25 * s, 0.32 * s), [0, R + 0.5 * s, 0.68 * s], '#b0844f'); for (let k = 0; k < 3; k++) add('plain', new THREE.CapsuleGeometry(0.035, 0.42, 3, 6), [-0.1 + 0.1 * k, R + 0.72 * s, 0.68 * s], '#d99a4e', [0.3, 0, 0.2 * (k - 1)]); }
}
function pumpkin(B, x, y, z, s = 1, color = '#e8822a') {
  B.add('satin', sph(0.2 * s, 14, 10), { pos: [x, y + 0.16 * s, z], scale: [1.15, 0.8, 1.15], color });
  B.add('plain', cyl(0.025 * s, 0.03 * s, 0.1 * s, 6), { pos: [x, y + 0.33 * s, z], color: '#4c6b2f' });
}
function shoePair(B, x, y, z, yaw, color, s = 0.7) {
  for (const sx of [-1, 1]) B.add('gloss', boxG(0.11 * s, 0.06 * s, 0.24 * s), { pos: [x + Math.cos(yaw) * sx * 0.07 * s, y + 0.03 * s, z - Math.sin(yaw) * sx * 0.07 * s], rot: [0, yaw + sx * 0.1, 0], color });
}
function books(B, x0, y, z0, z1, x1, seed, cols = ['#c0392b', '#2f6f8f', '#e8b04b', '#5a8a5a', '#8a5cff', '#f2f2f2', '#d97b2b']) {
  const r = rng(seed); let z = z0;
  while (z < z1 - 0.05) { const w = 0.035 + r() * 0.04, h = 0.18 + r() * 0.12; B.add('plain', boxG(x1 - x0, h, w), { pos: [(x0 + x1) / 2, y + h / 2, z + w / 2], rot: [r() < 0.15 ? 0.15 : 0, 0, 0], color: cols[Math.floor(r() * cols.length)] }); z += w + 0.005; }
}
/** a plain house further along the street: siding box, roof, lit windows, door */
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

// ═══════════════════════════════════════════════ the set ═════════════════════════════════════════════════════════
export function buildEp30Home(ctx) {
  const set = buildHome(ctx, { lighting: 'night_lamp', hatchSoffit: 2.75, photo: false });
  const A = set.anchors;
  const anchor = (name, pos, yaw = 0) => { const o = new THREE.Object3D(); o.name = name; o.position.set(...pos); o.rotation.y = yaw; set.root.add(o); A[name] = o; return o; };
  const worldRoot = new THREE.Group(); worldRoot.name = 'ep30:world'; set.root.add(worldRoot); set.worldRoot = worldRoot;
  const wp = (name) => { const a = A[name]; a.updateMatrixWorld(true); return a.getWorldPosition(new THREE.Vector3()); };

  // ── world props (driven by kit.world every frame) ─────────────────────────────────────────────────────────────
  const W = {};
  const hang = (row, prefix) => { row.userData.lanterns.forEach((L, i) => { L.position.copy(wp(`${prefix}.${i}`)); }); if (row.userData.light) { const m = new THREE.Vector3(); row.userData.lanterns.forEach((L) => m.add(L.position)); m.multiplyScalar(1 / row.userData.lanterns.length); row.userData.light.position.copy(m).add(new THREE.Vector3(...row.userData.light.userData.offset)); } };
  W.rowNight = K.makeLanternRow({ count: 6, tags: TAGS_NIGHT });
  W.rowMorning = K.makeLanternRow({ count: 6, tags: TAGS_MORNING, tagStyles: [, , , , 'crayon'], tagColors: [, , , , '#c4122f'] });   // (critic fix) BABY in saturated crayon red: reads at S56 size
  W.rowNext = K.makeLanternRow({ count: 7, light: true, lightIntensity: 0.9, lightDistance: 9, seed: 7 });
  W.rowBaker = K.makeLanternRow({ count: 3, light: true, lightIntensity: 0.9, lightDistance: 9, seed: 9 });
  hang(W.rowNight, 'porch.hook'); hang(W.rowMorning, 'porch.hook'); hang(W.rowNext, 'neighbour.0.hook'); hang(W.rowBaker, 'neighbour.1.hook');
  for (const r of [W.rowNight, W.rowMorning, W.rowNext, W.rowBaker]) worldRoot.add(r);
  W.rowMorning.visible = false;
  W.wardrobe = K.makeWardrobe({ h: 2.3, d: 0.42 });
  { const cap = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.04, 0.4), new THREE.MeshStandardMaterial({ color: '#3a68a8', roughness: 0.7 }));
    cap.position.set(0, 2.3 - 0.13, 0.21); cap.castShadow = true; cap.receiveShadow = true; W.wardrobe.userData.body.add(cap);
    const bot = cap.clone(); bot.position.y = 0.13; W.wardrobe.userData.body.add(bot);
    const crown = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.012, 0.5), new THREE.MeshStandardMaterial({ color: '#33609e', roughness: 0.65 }));
    crown.position.set(0, 2.3 + 0.004, 0.23); crown.receiveShadow = true; W.wardrobe.userData.body.add(crown); }
  W.photo = K.makeFamilyPhoto();
  { const a = A['hall.table.photo']; W.photo.position.copy(wp('hall.table.photo')); W.photo.rotation.y = a.rotation.y; }
  W.drawings = K.makeCrayonDrawings();
  anchor('ep30.drawings', [-1.285, 1.86, 8.98], Math.PI / 2);         // (critic fix S16) clear of the door architrave
  W.drawings.position.set(-1.285, 1.86, 8.98); W.drawings.rotation.y = Math.PI / 2; worldRoot.add(W.drawings);
  W.doorSign = K.makeDoorSign();
  W.doorSign.position.set((HOME.PIP_DOOR.z1 - HOME.PIP_DOOR.z0) / 2, 1.6, -0.045); W.doorSign.rotation.y = Math.PI;
  set.parts.pipDoor.add(W.doorSign);
  W.doormat = K.makeDoormat({ shoes: true });
  W.doormat.position.set(0, 0.006, 9.45); W.doormat.rotation.y = Math.PI;
  W.ladder = K.makeStepLadder({ h: 1.35 });
  W.stool = K.makeStool({ h: 0.62 });
  W.crib = K.makeCrib({ stage: 'half' });
  W.cribBox = K.makeCribBox({ lying: true });
  W.tin = K.makePaintTin(); W.tray = K.makePaintTray(); W.roller = K.makePaintRoller();
  W.parcel = K.makeParcel();
  { // (critic fix S49b) bigger, contrasting knitted socks (sky blue with yellow bands) instead of the pale pair
    const sk = W.parcel.userData.socks; sk.children.forEach((c) => { c.visible = false; });
    const big = K.makeSocks({ color: '#2f8fd6', stripe: '#ffd23f' }); big.scale.setScalar(1.55); sk.add(big); }
  // the baker's attic (S13): our attic dressed with a stolen loaf, four eye glints, two ringed tails
  W.atticBaker = new THREE.Group(); W.atticBaker.name = 'atticBaker';
  { const p = wp('attic.loaf'); W.atticBaker.position.copy(p); }
  // (critic fix S13) a tight tableau inside one torch circle: the loaf centre, two pairs of SMALL sharp eye glints just
  // behind it, the two ringed tails flanking it, both whole
  W.loaf = K.makeLoaf(); W.loaf.position.set(0.0, 0, 0.0); W.loaf.rotation.y = 0.25; W.atticBaker.add(W.loaf);
  W.glints = K.makeEyeGlints({ pairs: 2, spacing: 0.3, eye: 0.02, sep: 0.075 }); W.glints.position.set(0.0, 0.18, 0.42); W.glints.rotation.y = 0; W.atticBaker.add(W.glints);
  W.tailA = K.makeRaccoonTail({ length: 0.48 }); W.tailA.position.set(-0.3, 0.05, 0.34); W.tailA.rotation.y = 1.42; W.atticBaker.add(W.tailA);
  W.tailB = K.makeRaccoonTail({ length: 0.48 }); W.tailB.position.set(0.3, 0.05, 0.36); W.tailB.rotation.y = 1.74; W.atticBaker.add(W.tailB);
  W.tail = K.makeRaccoonTail({ length: 0.55 }); W.tail.position.set(0.42, HOME.CEIL + 0.02, 6.55); W.tail.rotation.set(0, Math.PI, 0);
  W.dustFall = K.makeDustBurst({ mode: 'fall', count: 200, size: [0.9, 0.05, 0.9], life: 2.2, intensity: 0.5, seed: 31 });
  W.dustFall.position.set(0, 2.72, 6.6);

  // ── static dressing ───────────────────────────────────────────────────────────────────────────────────────────
  const I = new Batch(), X = new Batch(), XF = new Batch();     // interior, exterior near, exterior far (no shadows)
  // HALL — east wall bench with baskets (z 6.65–8.35) under the picture
  I.box('oak', [0.92, 0.44, 6.68], [1.29, 0.5, 8.32], { color: '#a0714a' });
  for (const z of [6.72, 8.24]) I.box('oak', [0.94, 0, z - 0.03], [1.28, 0.44, z + 0.03], { color: '#8a5e3a' });
  for (const [z, c] of [[7.05, '#c9a06a'], [7.5, '#b88a58'], [7.95, '#c9a06a']]) I.box('fabric', [0.97, 0.04, z - 0.2], [1.26, 0.36, z + 0.2], { color: c });
  I.box('fabric', [0.98, 0.5, 6.85], [1.25, 0.6, 7.35], { color: '#c44b4b' });                        // folded blanket
  I.box('fabric', [1.0, 0.5, 7.7], [1.22, 0.82, 8.0], { color: '#3f6fb8' });                           // backpack
  I.add('fabric', sph(0.07, 8, 6), { pos: [1.1, 0.88, 7.85], color: '#3f6fb8' });
  I.add('satin', sph(0.11, 12, 8), { pos: [1.08, 0.61, 7.5], color: '#5bbf6a' });                       // toy dinosaur body
  I.add('satin', sph(0.06, 10, 8), { pos: [1.02, 0.72, 7.38], color: '#5bbf6a' });
  // west wall low bookcase (z 3.75–4.85)
  I.box('paint', [-1.29, 0, 3.75], [-0.98, 0.95, 4.85], { color: '#e9e2d2' });
  for (const y of [0.05, 0.36, 0.66]) { I.box('paint', [-1.27, y, 3.78], [-0.99, y + 0.03, 4.82], { color: '#f4efe4' }); books(I, -1.25, y + 0.03, 3.82, 4.75, -1.02, Math.round(y * 100) + 3); }
  plant(I, -1.12, 0.95, 4.55, 0.55, '#3fa7d6', 21);
  I.add('satin', boxG(0.16, 0.2, 0.12), { pos: [-1.12, 1.05, 4.0], color: '#e8483b' });                // toy robot
  I.add('satin', boxG(0.12, 0.12, 0.1), { pos: [-1.12, 1.21, 4.0], color: '#d9d9d9' });
  // north end: Dad's toolbox (red), laundry basket, toy truck, big plant
  I.box('gloss', [0.6, 0, 0.35], [1.05, 0.26, 0.6], { color: '#c0392b' }); I.box('metal', [0.75, 0.26, 0.45], [0.9, 0.3, 0.5], { color: '#333' });
  I.add('oak', cyl(0.25, 0.21, 0.42, 16), { pos: [-0.85, 0.21, 0.75], color: '#c9a06a' });
  for (let k = 0; k < 5; k++) I.add('fabric', sph(0.12, 8, 6), { pos: [-0.85 + Math.sin(k * 1.3) * 0.11, 0.43 + 0.03 * (k % 2), 0.75 + Math.cos(k * 1.3) * 0.11], scale: [1.2, 0.6, 1], color: ['#f2f2f2', '#4f7cc9', '#e86f9a', '#ffd23f', '#9b8bd6'][k] });
  I.box('gloss', [0.55, 0, 1.35], [0.85, 0.12, 1.6], { color: '#f2c21b' }); I.box('gloss', [0.55, 0.12, 1.5], [0.7, 0.24, 1.6], { color: '#3fa7d6' });
  for (const [x, z] of [[0.6, 1.36], [0.8, 1.36], [0.6, 1.59], [0.8, 1.59]]) I.add('plain', cyl(0.05, 0.05, 0.03, 10), { pos: [x, 0.05, z], rot: [Math.PI / 2, 0, 0], color: '#222' });
  plant(I, -1.0, 0, 0.4, 1.35, '#e9e2d2', 23);
  // toys by Pip's door + the bench; mail on the inner doormat
  I.add('satin', sph(0.13, 14, 10), { pos: [0.85, 0.13, 8.85], color: '#e8483b' });                       // ball (east side)
  I.add('plain', sph(0.13, 14, 10), { pos: [0.85, 0.131, 8.85], scale: [1.003, 0.2, 1.003], color: '#ffffff' });
  for (let k = 0; k < 6; k++) I.box('gloss', [0.7 + 0.12 * (k % 3), 0.1 * Math.floor(k / 3), 6.3 + 0.03 * k], [0.8 + 0.12 * (k % 3), 0.1 + 0.1 * Math.floor(k / 3), 6.4 + 0.03 * k], { color: ['#e8483b', '#f2c21b', '#3fa7d6', '#5bbf6a', '#f28cb0', '#8a5cff'][k] });
  for (const [x, z, r, c] of [[0.3, 9.02, 0.3, '#f4efe4'], [0.48, 8.96, -0.5, '#e9dcc2'], [0.2, 8.88, 1.2, '#f4efe4']]) I.add('plain', boxG(0.24, 0.006, 0.15), { pos: [x, 0.006, z], rot: [0, r, 0], color: c });
  // paper bunting across the hall (a birthday left up) + one near the front door
  bunting(I, [-1.28, 3.15, 1.4], [1.28, 3.1, 2.1], { n: 11, sag: 0.32, seed: 3 });
  bunting(I, [-1.28, 3.05, 3.5], [1.28, 3.12, 3.0], { n: 11, sag: 0.3, seed: 5 });
  bunting(I, [-1.28, 3.2, 9.6], [1.28, 3.2, 9.1], { n: 11, sag: 0.22, seed: 7 });
  // BOX ROOM — the nursery-in-progress (seen from b19 on)
  I.box('paint', [1.42, 0, -2.75], [1.88, 0.95, -1.75], { color: '#f4efe4' });                           // chest of drawers (faces −x)
  for (const y of [0.12, 0.42, 0.72]) { I.box('paint', [1.4, y, -2.7], [1.43, y + 0.25, -1.8], { color: '#efe6d6' }); for (const z of [-2.45, -2.05]) I.add('metal', sph(0.025, 8, 6), { pos: [1.385, y + 0.13, z], color: '#c9a45c' }); }
  I.box('plain', [1.5, 0.95, -2.65], [1.8, 1.2, -2.3], { color: '#f6f6f6' }); I.box('plain', [1.5, 1.2, -2.6], [1.8, 1.32, -2.35], { color: '#bfe3f2' });   // nappies
  I.add('fabric', sph(0.13, 12, 8), { pos: [1.65, 1.08, -1.95], color: '#b07a4a' }); I.add('fabric', sph(0.09, 12, 8), { pos: [1.65, 1.26, -1.95], color: '#b07a4a' });   // teddy
  for (const s of [-1, 1]) I.add('fabric', sph(0.035, 8, 6), { pos: [1.65, 1.33, -1.95 + s * 0.07], color: '#b07a4a' });
  for (let k = 0; k < 4; k++) I.box('fabric', [1.48, 0.95 + 0.04 * k, -2.25 + 0.01 * k], [1.78, 0.99 + 0.04 * k, -2.1 + 0.01 * k], { color: ['#f6e7f0', '#ffd23f', '#bfe3f2', '#f6f2ea'][k] });
  // rocking chair (west, by the door)
  { const cx = -1.3, cz = -0.95, yaw = 0.7; const m0 = new THREE.Matrix4().makeRotationY(yaw).setPosition(cx, 0, cz);
    const at = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(m0);
    const p = (geom, l, c, rr = [0, 0, 0]) => { const q = at(...l); I.add('oak', geom, { pos: [q.x, q.y, q.z], rot: new THREE.Euler(rr[0], yaw + rr[1], rr[2], 'YXZ'), color: c }); };
    p(boxG(0.6, 0.06, 0.55), [0, 0.5, 0], '#c08a55'); p(boxG(0.6, 0.75, 0.06), [0, 0.9, -0.28], '#c08a55', [-0.15, 0, 0]);
    for (const sx of [-1, 1]) { p(boxG(0.05, 0.5, 0.05), [sx * 0.27, 0.27, 0.22], '#a0714a'); p(boxG(0.05, 0.5, 0.05), [sx * 0.27, 0.27, -0.22], '#a0714a'); p(new THREE.TorusGeometry(1.2, 0.025, 5, 24, 0.75), [sx * 0.29, 1.22, 0], '#a0714a', [0, Math.PI / 2, Math.PI + 1.95]); }
    I.box('fabric', [cx - 0.22, 0.53, cz - 0.2], [cx + 0.22, 0.6, cz + 0.2], { color: '#f2c94c' }); }
  // star mobile above the crib + bunting on the half-yellow wall + framed prints leaning + rolled rug + radio + mug
  { const c = [-0.4, 2.7, -2.4]; I.add('metal', cyl(0.004, 0.004, 0.7, 4), { pos: [c[0], c[1] + 0.35, c[2]], color: '#888' }); I.add('plain', new THREE.TorusGeometry(0.28, 0.012, 6, 24), { pos: c, rot: [Math.PI / 2, 0, 0], color: '#f4efe4' });
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU, x = c[0] + Math.cos(a) * 0.28, z = c[2] + Math.sin(a) * 0.28, L = 0.2 + 0.08 * (k % 2);
      I.add('plain', cyl(0.003, 0.003, L, 3), { pos: [x, c[1] - L / 2, z], color: '#ddd' });
      const st = new THREE.Shape(); for (let q = 0; q < 10; q++) { const rr = q % 2 ? 0.035 : 0.08, aa = q / 10 * TAU + Math.PI / 2; q ? st.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr) : st.moveTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
      I.add('satin', new THREE.ExtrudeGeometry(st, { depth: 0.015, bevelEnabled: false }), { pos: [x, c[1] - L - 0.06, z], rot: [0, a, 0], color: k === 2 ? '#bfe3f2' : '#ffd23f' }); } }
  bunting(I, [-1.85, 2.6, -3.74], [1.85, 2.6, -3.74], { n: 13, sag: 0.25, size: 0.14, colors: ['#ffd23f', '#f6e7f0', '#bfe3f2', '#ffffff'], seed: 11 });
  for (const [z, c, f] of [[-1.35, '#bfe3f2', '#c9a45c'], [-1.75, '#f6e7f0', '#ffffff'], [-2.1, '#ffe680', '#c9a45c']]) { I.add('paint', boxG(0.04, 0.42, 0.34), { pos: [-1.84, 0.22, z], rot: [0, 0, -0.18], color: f }); I.add('plain', boxG(0.045, 0.34, 0.26), { pos: [-1.835, 0.22, z], rot: [0, 0, -0.18], color: c }); }
  I.add('fabric', cyl(0.13, 0.13, 1.5, 12), { pos: [-1.65, 0.13, -2.9], rot: [Math.PI / 2, 0, 0], color: '#c44b4b' });
  I.box('gloss', [0.35, 0, -3.62], [0.62, 0.17, -3.5], { color: '#3a6fd8' }); I.add('metal', sph(0.035, 8, 6), { pos: [0.42, 0.09, -3.49], color: '#ccc' });
  I.add('gloss', cyl(0.045, 0.04, 0.1, 12), { pos: [0.66, 0.05, -3.35], color: '#e8483b' });
  // ATTIC — more boxes, an old lamp, a wreath box near the hatch
  { const AY = HOME.CEIL + 0.36;
    I.add('plain', boxG(0.55, 0.4, 0.45), { pos: [1.15, AY + 0.2, 7.55], rot: [0, -0.3, 0], color: '#c49a64' });
    I.add('plain', boxG(0.45, 0.32, 0.4), { pos: [1.1, AY + 0.56, 7.5], rot: [0, -0.1, 0], color: '#b88a58' });
    I.add('plain', boxG(0.7, 0.3, 0.5), { pos: [-1.25, AY + 0.15, 5.75], rot: [0, 0.4, 0], color: '#a8b9c9' });
    I.add('satin', cyl(0.12, 0.2, 0.22, 12, true), { pos: [-1.2, AY + 0.45, 5.75], color: '#e8d6b0' }); }
  I.build(set.parts.interior, { name: 'ep30:in' });

  // OUR PORCH — bench, Pip's bike, pumpkins, wellies, watering can, wind chime
  X.box('oak', [1.55, PY + 0.45, 10.3], [2.4, PY + 0.5, 10.75], { color: '#a0714a' });
  X.box('oak', [1.55, PY + 0.5, 10.22], [2.4, PY + 1.0, 10.3], { color: '#a0714a' });
  for (const x of [1.6, 2.35]) X.box('oak', [x - 0.03, PY, 10.3], [x + 0.03, PY + 0.45, 10.75], { color: '#8a5e3a' });
  X.box('fabric', [1.6, PY + 0.5, 10.32], [2.35, PY + 0.58, 10.72], { color: '#3fa7d6' });
  X.box('fabric', [1.65, PY + 0.58, 10.35], [1.95, PY + 0.85, 10.45], { color: '#f2c94c' });
  bike(X, -2.05, PY, 11.05, 0.1, { color: '#e86f9a', s: 0.75 });
  pumpkin(X, -0.88, PY, 12.3, 1.0); pumpkin(X, -1.2, PY, 12.15, 0.75, '#f2a33a'); pumpkin(X, 1.05, PY, 12.32, 0.8, '#e8822a');
  shoePair(X, -0.75, PY, 10.45, 0.2, '#f6d33a', 0.9); shoePair(X, -0.45, PY, 10.4, -0.1, '#1d1d22', 1.2);
  X.add('metal', cyl(0.1, 0.12, 0.22, 12), { pos: [2.15, PY + 0.11, 11.7], color: '#5aa58a' }); X.add('metal', cyl(0.015, 0.015, 0.3, 6), { pos: [2.02, PY + 0.2, 11.7], rot: [0, 0, 0.9], color: '#5aa58a' });
  for (let k = 0; k < 5; k++) X.add('metal', cyl(0.012, 0.012, 0.28 + 0.06 * k, 6), { pos: [2.05 + 0.04 * Math.cos(k), 2.55 - 0.12 * k * 0.3, 11.85 + 0.04 * Math.sin(k)], color: '#c9a45c' });
  X.add('oak', cyl(0.06, 0.06, 0.02, 10), { pos: [2.05, 2.7, 11.85], color: '#8a5e3a' });
  // FRONT YARD + STREET — flower beds along our path, bins, extra trees, parked cars, a hedge gate
  const fr = rng(61);
  for (const sx of [-1, 1]) { X.box('fabric', [sx * 1.1 - 0.25, GY, 13.55], [sx * 1.1 + 0.25, GY + 0.08, 16.0], { color: '#5a3e2a' });
    for (let k = 0; k < 14; k++) X.add('leaf', sph(0.09 + fr() * 0.05, 8, 6), { pos: [sx * 1.1 + (fr() - 0.5) * 0.35, GY + 0.16 + fr() * 0.1, 13.7 + k * 0.17], color: ['#e8483b', '#f2c21b', '#f28cb0', '#ffffff', '#8a5cff', '#4c8a3e', '#4c8a3e'][Math.floor(fr() * 7)] }); }
  for (const [x, c] of [[2.4, '#2f6f4f'], [2.95, '#3a5a8a']]) { X.box('gloss', [x - 0.25, GY, 15.35], [x + 0.25, GY + 1.05, 15.95], { color: c }); X.box('gloss', [x - 0.27, GY + 1.05, 15.33], [x + 0.27, GY + 1.12, 15.97], { color: c }); }
  tree(X, -3.6, 15.0, 0.8, 3); tree(X, 4.9, 14.9, 0.85, 5); tree(X, 18.5, 15.3, 0.9, 7); tree(X, -18.0, 15.2, 1.0, 9);
  tree(XF, 5.5, 28.6, 1.05, 11); tree(XF, -9.0, 28.4, 1.0, 13); tree(XF, 14.5, 28.8, 0.95, 15); tree(XF, -25, 15.5, 1.1, 17); tree(XF, 26, 15.4, 1.0, 19);
  car(X, -5.6, 19.65, Math.PI / 2, '#d64545', 1); anchor('street.car.0', [-5.6, GY, 19.65], Math.PI / 2);
  car(X, 7.6, 24.35, -Math.PI / 2, '#5aa58a', 2); anchor('street.car.1', [7.6, GY, 24.35], -Math.PI / 2);
  car(XF, -19.0, 19.65, Math.PI / 2, '#e8b04b', 3); anchor('street.car.2', [-19.0, GY, 19.65], Math.PI / 2);
  // NEXT DOOR (x 12.5) — seven kids live here: trampoline, slide, bikes, scooter, ball, shoes, bunting
  { const nx = HOME.NEIGHBOURS[0].x;
    const tc = [nx + 3.4, 14.4]; X.add('plain', new THREE.TorusGeometry(1.0, 0.06, 6, 28), { pos: [tc[0], GY + 0.55, tc[1]], rot: [Math.PI / 2, 0, 0], color: '#3a6fd8' });
    X.add('plain', cyl(0.95, 0.95, 0.02, 28), { pos: [tc[0], GY + 0.52, tc[1]], color: '#1d1d22' });
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; X.add('metal', cyl(0.03, 0.03, 0.55, 6), { pos: [tc[0] + Math.cos(a) * 0.95, GY + 0.27, tc[1] + Math.sin(a) * 0.95], color: '#888' }); }
    anchor('nextdoor.yard', [tc[0], GY, tc[1]], 0);
    X.box('gloss', [nx - 3.6, GY, 13.4], [nx - 3.2, GY + 1.2, 13.8], { color: '#f2c21b' });                                  // slide ladder
    X.add('gloss', boxG(0.5, 0.04, 1.9), { pos: [nx - 3.4, GY + 0.62, 14.55], rot: [-0.62, 0, 0], color: '#e8483b' });
    bike(X, nx - 1.7, GY, 14.9, 1.25, { color: '#3fa7d6', s: 0.7 }); bike(X, nx + 1.6, GY + 0.05, 15.4, Math.PI / 2 + 0.3, { color: '#5bbf6a', s: 0.65 });
    X.add('satin', sph(0.15, 14, 10), { pos: [nx + 2.2, GY + 0.15, 13.2], color: '#ffffff' });
    X.add('gloss', boxG(0.12, 0.04, 0.6), { pos: [nx - 2.3, GY + 0.06, 13.6], rot: [0, 0.7, 0], color: '#8a5cff' }); X.add('gloss', cyl(0.015, 0.015, 0.7, 6), { pos: [nx - 2.1, GY + 0.4, 13.8], rot: [0.1, 0.7, 0], color: '#8a5cff' });
    const sc = ['#ff4fa3', '#3ee0c8', '#ff7a2f', '#8a5cff', '#5bd65b', '#4fb3ff', '#ff5a5a'];
    for (let k = 0; k < 7; k++) shoePair(X, nx - 1.5 + 0.3 * (k % 4) + (k > 3 ? 1.6 : 0), PY, 10.5 + 0.12 * (k % 2), Math.PI + (hash(k) - 0.5) * 0.8, sc[k], 0.62);
    bunting(X, [nx - 2.6, 2.95, 12.4], [nx + 2.6, 2.95, 12.4], { n: 15, sag: 0.18, seed: 13 });
    plant(X, nx - 1.4, PY, 12.15, 0.85, '#d9d2c4', 31); plant(X, nx + 1.4, PY, 12.15, 0.85, '#d9d2c4', 33); }
  // THE BAKER (x −12.5) — chalkboard, bread crates, flour sacks, bike with baguettes, bunting
  { const bx = HOME.NEIGHBOURS[1].x;
    X.box('oak', [bx - 2.3, PY, 11.3], [bx - 1.5, PY + 0.35, 11.85], { color: '#b0844f' });
    X.box('oak', [bx - 2.25, PY + 0.35, 11.35], [bx - 1.55, PY + 0.62, 11.8], { color: '#a0714a' });
    for (let k = 0; k < 6; k++) X.add('plain', new THREE.CapsuleGeometry(0.07, 0.3, 4, 8), { pos: [bx - 2.15 + 0.12 * k, PY + 0.68, 11.58], rot: [Math.PI / 2, 0, 0.2], color: '#d99a4e' });
    for (let k = 0; k < 2; k++) X.add('fabric', sph(0.26, 12, 8), { pos: [bx + 1.7 + 0.45 * k, PY + 0.28, 10.6], scale: [0.9, 1.25, 0.75], color: '#efe6d2' });
    bike(X, bx + 2.0, PY, 11.6, Math.PI / 2, { color: '#3a6fd8', basket: true });
    bunting(X, [bx - 2.6, 2.95, 12.4], [bx + 2.6, 2.95, 12.4], { n: 15, sag: 0.18, colors: ['#ffffff', '#e8483b', '#f2c21b'], seed: 17 });
    plant(X, bx - 1.4, PY, 12.15, 0.85, '#c97a52', 35); }
  // HOUSES OPPOSITE — porches with lantern beams on two of them (2 and 4 lanterns), a lit bay window with two people
  const r2 = rng(77), OPP = [];
  for (let k = -3; k <= 3; k++) { const cx = k * 11 + (r2() - 0.5) * 2, w = 8 + r2() * 2; for (let j = 0; j < 4; j++) r2(); OPP.push({ k, cx, w }); }
  W.oppRows = [];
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
    worldRoot.add(row); W.oppRows.push(row);
    anchor(`${tag}.porch`, [cx, GY + 0.26, beamZ + 0.6], Math.PI);
    plant(X, cx - 1.5, GY + 0.26, beamZ - 0.15, 0.9, '#c97a52', 40 + n); plant(X, cx + 1.5, GY + 0.26, beamZ - 0.15, 0.9, '#c97a52', 41 + n);
    return { cx, by, beamZ };
  };
  const o0 = oppPorch(OPP[3], 2, 'opp');            // k = 0: straight across from our door (behind Mom in S26)
  oppPorch(OPP[4], 4, 'opp2');                      // k = +1
  { // lit bay window on the k = 0 house: a small room box in front of the facade with glass, warm walls, a lamp
    const cx = o0.cx + 2.6, z0 = 32, d = 1.0, y0 = GY + 0.55, y1 = GY + 2.75;
    X.box('siding', [cx - 1.05, GY, z0 - d], [cx + 1.05, y0, z0], { color: '#e9d8b5' });             // base
    X.box('siding', [cx - 1.05, y1, z0 - d], [cx + 1.05, y1 + 0.25, z0], { color: '#e9d8b5' });      // top
    for (const s of [-1, 1]) X.box('siding', [cx + s * 1.05 - 0.08, y0, z0 - d], [cx + s * 1.05 + 0.08, y1, z0], { color: '#e9d8b5' });
    X.box('glow', [cx - 0.98, y0, z0 - 0.02], [cx + 0.98, y1, z0 - 0.01], { color: '#ffcf8f' });        // warm back wall
    X.box('glow', [cx - 0.9, y0 + 0.9, z0 - 0.05], [cx - 0.4, y0 + 1.6, z0 - 0.03], { color: '#7f5a3a' });   // a picture on it
    X.box('fabric', [cx - 1.0, y0 + 1.8, z0 - d + 0.05], [cx - 0.7, y1, z0 - d + 0.1], { color: '#c44b4b' });   // curtains
    X.box('fabric', [cx + 0.7, y0 + 1.8, z0 - d + 0.05], [cx + 1.0, y1, z0 - d + 0.1], { color: '#c44b4b' });
    X.box('glass', [cx - 0.98, y0, z0 - d - 0.01], [cx + 0.98, y1, z0 - d], { color: '#ffffff' });
    for (const x of [-0.98, 0, 0.98]) X.box('paint', [cx + x - 0.04, y0, z0 - d - 0.04], [cx + x + 0.04, y1, z0 - d + 0.02], { color: '#f5f0e6' });
    anchor('opp.window', [cx, y0, z0 - 0.45], Math.PI);          // bay floor: heads (1.3–1.9 m up) fill the bay glass
  }
  // HOUSES FURTHER ALONG OUR SIDE (fill the dusk street wides)
  house(XF, 25.5, 2.0, 10.16, 9, '#d6e8c4', '#6b4a3a', 1); house(XF, -25.5, 2.0, 10.16, 9, '#f3e3a5', '#4a5d7e', 2);
  house(XF, 37.5, 2.5, 10.16, 9.5, '#cbbfe6', '#b5543f', 3); house(XF, -37.5, 2.5, 10.16, 9.5, '#c9e4f2', '#3f7a5a', 4);
  X.build(set.parts.exterior, { name: 'ep30:ext' });
  XF.build(set.parts.exterior, { name: 'ep30:far', cast: false });

  set.world = W;
  // ── options + update wrapper ──────────────────────────────────────────────────────────────────────────────────
  Object.assign(set.options, EP30_OPTIONS);
  const baseSet = set.set, baseUpdate = set.update;
  set.set = (k, v) => { if (k in EP30_OPTIONS) { set.options[k] = v; return; } baseSet(k, v); };
  // world FIRST: its option writes must land before home's update (which applies the options and then multiplies
  // the porch glow by a flicker; an option write after it would re-apply without the flicker → frame-order dependent)
  set.update = (t) => { world(ctx, set, t); baseUpdate(t); };
  // exterior dusk read too hot (white siding in a 4.2 sun): darker, richer exposure for outdoor dusk shots so the
  // lantern globes and lit windows carry the frame; acts can still override with shot.post / lookFrame
  const basePost = set.post;
  set.post = (c) => {
    const p = basePost(c), o = set.options;
    if (o.outdoors && (o.lighting === 'dusk' || (o.lighting === 'dusk_to_night' && o.nightMix < 0.5))) return { ...p, exposure: 0.74, grade: { ...(p.grade || {}), contrast: 1.1, saturation: 1.22, temperature: 0.2 } };
    if (o.outdoors && o.lighting === 'morning') return { ...p, exposure: 0.9 };
    return p;
  };
  return set;
}

export const sets = { home: buildEp30Home };

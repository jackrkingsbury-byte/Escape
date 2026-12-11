/*
 * src/ep31/props.js — ep31 "Two Circles" episode-local PROPS (prop contract of src/kits/props_home.js: every make*()
 * returns an Object3D whose userData.set(t, state) applies a state as a pure function; origins on the floor under the
 * footprint centre unless noted; the prop faces +Z). Built once (sets.js world props / kit.initProps hand props).
 *
 *   makeCord({ radius = 0.011, segs = 72, color = '#f4f1ea', pegs = 0, pegEvery = 0.55 })   the WASHING LINE (white cord).
 *       set(t, { pts, slack, pegs, radius?, glow? 0..1 emissive }) — radius/glow are per call (default each call).
 *       set(t, { pts: [Vector3 | [x,y,z]] (control points, world), slack: number | [per span] (0 taut … 1 lying),
 *                ground: true (clamp to groundY + 0.015) }) → draws a sagging polyline through the control points
 *       (each span a catenary-ish parabola). userData.points → last drawn points (Vector3[]), userData.length.
 *       Coloured clothes pegs ride along the first 4 m when pegs > 0.
 *   makePegBag()           striped cloth peg bag (the throwing weight), origin = the cord knot on top, bag hangs below.
 *   makeSheet({ w = 1.5, h = 1.1, half = 0.6 })   white bed sheet pegged on the line, half slipped off (draped).
 *       origin = the cord point it hangs from (centre), drapes along −Y; set(t, { fallen: 0..1 (1 = lying crumpled on
 *       the ground below), sway }).
 *   makeLaundryBasket({ tipped = true })   wicker basket on its side, socks spilling. origin floor.
 *   makeWashingPost()      2 m grey metal T-post (origin floor; hook at userData.hookY ≈ 1.75).
 *   makeMattress()         single mattress, blue ticking stripes. set(t, { roll: 0..1 (1 = rolled cylinder r 0.21 along
 *       local X, 0 = flat 0.95 × 1.95 × 0.14 lying on +Y), stand: 0..1 (1 = flat panel stood upright: the SHIELD, its face
 *       toward +Z) }). origin = centre of the bottom face (flat) / roll axis centre (rolled).
 *   makeSleepingBag({ color, rolled = true }) · makePillow({ color }) · makeHotWaterBottle() (red, origin centre)
 *   makeCatBasket({ lid = 0.9 })   wicker cat carrier with a handle and open wire door. origin floor; userData.inside
 *       (Object3D where a cat goes, floor of the basket).
 *   makeDoorframeBoard()   the white board on the right of our front door (seen from outside): Dad's pencil IT PICKED US
 *       + 29 tally strokes (stroke 30 = separate mesh, set(t, { stroke30: 0..1 })) at chest height (1.3 m over the
 *       porch) and Pip's fat yellow crayon WAIT FOR PIP with a wobbly star directly under it (1.0 m). Pencil stub on a
 *       string. origin = bottom centre of the board at the porch deck; faces +Z. userData.tally30 (local point where
 *       the 30th stroke ends — Dad's pencil hand target), userData.crayon (local centre of WAIT FOR PIP).
 *   makeHopscotch()        chalk hopscotch decal, squares 1 … 5 (1 nearest the origin, 5 farthest along +X); origin =
 *       the near edge centre of square 1; lies flat. userData.square(k) → local centre of square k.
 *   makeMailbox()          red-roofed mailbox on a post, door open (origin floor; faces +Z).
 *   makeDrainCover() · makeLeaves({ n, seed, spread }) (dry leaves scattered round the origin)
 *   makeMug({ steam = true })   steaming tea mug (origin bottom; set(t, { steam: 0..1 })).
 *   makeSatchel()          brown postman's satchel on a strap (origin = strap top on the shoulder; bag hangs at −Y).
 *   makeFrost()            frost speckle cap + shoulder caps for the sleeping postman at sunrise (origin = his head joint;
 *       set(t, { k: 0..1 })) — parent it to the head joint with ctx.add(frost, postman.joints.head).
 *   makeLampGlow({ color }) emissive lens + soft halo for a street-lamp head (set(t, { on: 0..1 })).
 *   makePencil()           pencil stub (origin centre, along +Z).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, rng, hash } from '../lib/util.js';
import { groundY } from './storm.js';

const TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toV = (p) => (p.isVector3 ? p.clone() : V(p[0], p[1], p[2]));
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: o.rough ?? 0.75, metalness: o.metal ?? 0, ...o.extra });
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function mesh(geom, mat, { pos, rot, scale, cast = true, receive = true, name } = {}) {
  const m = new THREE.Mesh(geom, mat); if (pos) m.position.set(...pos); if (rot) m.rotation.set(...rot); if (scale) m.scale.set(...(Array.isArray(scale) ? scale : [scale, scale, scale]));
  m.castShadow = cast; m.receiveShadow = receive; if (name) m.name = name; return m;
}
const rootOf = (name) => { const r = new THREE.Group(); r.name = name; r.userData.set = () => {}; return r; };

// ═══════════════════════════════════════════════ cord (washing line) ═════════════════════════════════════════════
export function makeCord(opts = {}) {
  const o = { radius: 0.011, segs: 72, color: '#f4f1ea', pegs: 0, pegEvery: 0.55, ...opts };
  const root = rootOf('cord');
  const RAD = 6, MAXP = 260;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAXP * RAD * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MAXP * RAD * 3), 3).setUsage(THREE.DynamicDrawUsage));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(MAXP * RAD * 6), 1).setUsage(THREE.DynamicDrawUsage));
  const m = mesh(g, std(o.color, { rough: 0.8 }), { name: 'cordTube' }); m.frustumCulled = false; root.add(m);
  const pegCols = ['#e8483b', '#3fa7d6', '#f2c21b', '#5bbf6a', '#f28cb0', '#8a5cff'];
  const pegs = [];
  for (let k = 0; k < o.pegs; k++) { const p = mesh(new THREE.BoxGeometry(0.03, 0.075, 0.02), std(pegCols[k % pegCols.length], { rough: 0.45 })); root.add(p); pegs.push(p); }
  const tmpA = V(), tmpB = V(), up = V(0, 1, 0);
  root.userData.points = [];
  root.userData.set = (t, st = {}) => {
    const cps = (st.pts || []).map(toV);
    if (cps.length < 2) { m.visible = false; pegs.forEach((p) => (p.visible = false)); return; }
    m.visible = true;
    const R = st.radius ?? o.radius;                    // per-call override (S18's POV thickens the line)
    m.material.emissive.set(o.color).multiplyScalar(st.glow ?? 0);   // 0 unless a shot asks: reset on every set
    const pts = [];
    const spans = cps.length - 1, perSpan = Math.max(4, Math.floor(Math.min(MAXP - 1, o.segs * spans) / spans));
    for (let s = 0; s < spans; s++) {
      const a = cps[s], b = cps[s + 1], L = a.distanceTo(b);
      const slack = Array.isArray(st.slack) ? (st.slack[s] ?? 0) : (st.slack ?? 0.05);
      const sag = slack * L * 0.6 + 0.004 * L;
      for (let i = s === 0 ? 0 : 1; i <= perSpan; i++) {
        const u = i / perSpan, p = a.clone().lerp(b, u);
        p.y -= sag * 4 * u * (1 - u);
        if (st.ground !== false) p.y = Math.max(p.y, groundY(p.x, p.z) + 0.014);
        pts.push(p);
      }
    }
    root.userData.points = pts;
    let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]); root.userData.length = len;
    // tube
    const pos = g.attributes.position.array, nor = g.attributes.normal.array, idx = g.index.array; let ii = 0;
    const n = Math.min(pts.length, MAXP);
    for (let i = 0; i < n; i++) {
      tmpA.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      tmpB.crossVectors(tmpA, Math.abs(tmpA.y) > 0.9 ? V(1, 0, 0) : up).normalize();
      const c = V().crossVectors(tmpA, tmpB);
      for (let r = 0; r < RAD; r++) {
        const ang = r / RAD * TAU, nx = tmpB.x * Math.cos(ang) + c.x * Math.sin(ang), ny = tmpB.y * Math.cos(ang) + c.y * Math.sin(ang), nz = tmpB.z * Math.cos(ang) + c.z * Math.sin(ang);
        const k = (i * RAD + r) * 3;
        pos[k] = pts[i].x + nx * R; pos[k + 1] = pts[i].y + ny * R; pos[k + 2] = pts[i].z + nz * R;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      }
      if (i < n - 1) for (let r = 0; r < RAD; r++) { const a = i * RAD + r, b = i * RAD + (r + 1) % RAD; idx[ii++] = a; idx[ii++] = a + RAD; idx[ii++] = b; idx[ii++] = b; idx[ii++] = a + RAD; idx[ii++] = b + RAD; }
    }
    g.setDrawRange(0, ii); g.attributes.position.needsUpdate = true; g.attributes.normal.needsUpdate = true; g.index.needsUpdate = true;
    // pegs along the first stretch
    let acc = 0, k = 0, nextAt = (st.pegStart ?? 0.3);
    for (let i = 1; i < n && k < pegs.length; i++) {
      const d = pts[i].distanceTo(pts[i - 1]); acc += d;
      if (acc >= nextAt) { const p = pegs[k++]; p.visible = st.pegs !== false; p.position.copy(pts[i]).add(V(0, -0.03, 0)); p.rotation.set(0, Math.atan2(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z), 0.1 * Math.sin(k * 2.3)); nextAt += o.pegEvery; }
    }
    for (; k < pegs.length; k++) pegs[k].visible = false;
  };
  return root;
}
export function makePegBag() {
  const root = rootOf('pegBag');
  const tex = canvasTex(128, 128, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f6f1e6' : '#e0513d'; g.fillRect(i * 16, 0, 16, 128); } });
  const body = mesh(new THREE.SphereGeometry(0.11, 14, 10), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 }), { pos: [0, -0.12, 0], scale: [1, 1.15, 0.8] }); root.add(body);
  root.add(mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 16), std('#c9a06a'), { pos: [0, -0.02, 0], rot: [Math.PI / 2, 0, 0] }));
  for (let k = 0; k < 3; k++) root.add(mesh(new THREE.BoxGeometry(0.025, 0.07, 0.018), std(['#3fa7d6', '#f2c21b', '#5bbf6a'][k], { rough: 0.45 }), { pos: [-0.04 + 0.04 * k, -0.01, 0.02], rot: [0, 0, 0.3 * (k - 1)] }));
  return root;
}
export function makeSheet(opts = {}) {
  const o = { w: 1.5, h: 1.1, ...opts };
  const root = rootOf('sheet');
  const g = new THREE.PlaneGeometry(o.w, o.h, 14, 10); g.translate(0, -o.h / 2, 0);
  const base = g.attributes.position.array.slice();
  const tex = canvasTex(64, 64, (c) => { c.fillStyle = '#f7f5ef'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#e9e4da'; for (let i = 0; i < 64; i += 8) c.fillRect(0, i, 64, 1); });
  const m = mesh(g, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, side: THREE.DoubleSide }), { name: 'sheetCloth' }); root.add(m);
  root.userData.set = (t, st = {}) => {
    const p = g.attributes.position.array, f = clamp(st.fallen ?? 0, 0, 1), sw = st.sway ?? 0.04;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], y = base[i + 1], u = (x + o.w / 2) / o.w;        // u 0 (pegged end) … 1 (slipped end)
      const hang = -y * (1 - 0.55 * u);                                    // the slipped half droops lower
      let px = x - u * u * 0.35, py = y - u * 0.45 * (1 - y / -o.h), pz = Math.sin(x * 3.1 + t * 1.2) * 0.04 * sw * 25 * (-y / o.h) + u * 0.18 * (-y / o.h);
      // fallen: crumple onto the ground below (≈ 1.7 m down)
      if (f > 0) { const gx = px * 0.7, gy = -1.68 + 0.04 * Math.sin(x * 9 + y * 7), gz = -y * 0.8 + 0.1 * Math.sin(x * 5); px = lerp(px, gx, f); py = lerp(py, gy, f); pz = lerp(pz, gz, f); }
      p[i] = px; p[i + 1] = py + hang * 0; p[i + 2] = pz;
    }
    g.attributes.position.needsUpdate = true; g.computeVertexNormals();
  };
  root.userData.set(0, {});
  return root;
}
export function makeLaundryBasket(opts = {}) {
  const root = rootOf('laundryBasket');
  const wick = canvasTex(128, 128, (g) => { g.fillStyle = '#c9a06a'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a07a48'; g.lineWidth = 3; for (let i = 0; i < 128; i += 10) { g.beginPath(); g.moveTo(0, i); g.lineTo(128, i + 4); g.stroke(); } g.strokeStyle = '#8a6438'; for (let i = 0; i < 128; i += 14) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 3, 128); g.stroke(); } });
  wick.wrapS = wick.wrapT = THREE.RepeatWrapping; wick.repeat.set(3, 1);
  const bm = new THREE.MeshStandardMaterial({ map: wick, roughness: 0.85, side: THREE.DoubleSide });
  const body = new THREE.Group(); root.add(body);
  body.add(mesh(new THREE.CylinderGeometry(0.3, 0.25, 0.36, 18, 1, true), bm, { pos: [0, 0.18, 0] }));
  body.add(mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 18), bm, { pos: [0, 0.01, 0] }));
  body.add(mesh(new THREE.TorusGeometry(0.3, 0.02, 6, 24), std('#a07a48'), { pos: [0, 0.36, 0], rot: [Math.PI / 2, 0, 0] }));
  if (opts.tipped !== false) { body.rotation.set(Math.PI / 2 - 0.15, 0, 0); body.position.set(0, 0.27, -0.12); }
  const cols = ['#4f7cc9', '#f2f2f2', '#e86f9a', '#f2c21b', '#5bbf6a', '#e8483b'];
  for (let k = 0; k < 6; k++) root.add(mesh(new THREE.BoxGeometry(0.09, 0.03, 0.22), std(cols[k], { rough: 0.9 }), { pos: [-0.2 + 0.08 * k, 0.015, 0.3 + 0.06 * Math.sin(k * 2.1)], rot: [0, 0.6 * Math.sin(k * 1.7), 0] }));
  return root;
}
export function makeWashingPost() {
  const root = rootOf('washingPost');
  const m = std('#8d939b', { rough: 0.45, metal: 0.6 });
  root.add(mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.85, 10), m, { pos: [0, 0.925, 0] }));
  root.add(mesh(new THREE.BoxGeometry(0.5, 0.04, 0.04), m, { pos: [0, 1.8, 0] }));
  root.userData.hookY = 1.76;
  return root;
}

// ═══════════════════════════════════════════════ sleepover kit ═══════════════════════════════════════════════════
const ticking = () => canvasTex(256, 256, (g) => { g.fillStyle = '#f3f0e8'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 256; i += 32) { g.fillStyle = '#3b63a8'; g.fillRect(i, 0, 9, 256); g.fillStyle = '#9fb4dc'; g.fillRect(i + 14, 0, 3, 256); } });
export function makeMattress() {
  const root = rootOf('mattress');
  const tex = ticking();
  const flatTex = tex.clone(); flatTex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
  // flat panel: 0.95 (x) × 0.14 × 1.95 (z) with rounded edges (scaled box)
  const flat = new THREE.Group(); root.add(flat);
  const panel = mesh(new THREE.BoxGeometry(0.95, 0.14, 1.95, 1, 1, 1), mat); panel.position.y = 0.07; flat.add(panel);
  for (const s of [-1, 1]) flat.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.95, 8), mat, { pos: [s * 0.475, 0.07, 0], rot: [Math.PI / 2, 0, 0] }));
  // rolled: cylinder along X
  const rolled = new THREE.Group(); root.add(rolled);
  rolled.add(mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.95, 18), mat, { rot: [0, 0, Math.PI / 2] }));
  const spiral = mesh(new THREE.TorusGeometry(0.15, 0.012, 4, 20, TAU * 0.85), std('#2c4f8a'), { rot: [0, Math.PI / 2, 0] });
  for (const s of [-1, 1]) { const sp = spiral.clone(); sp.position.x = s * 0.476; rolled.add(sp); }
  for (const s of [-0.3, 0.3]) rolled.add(mesh(new THREE.TorusGeometry(0.215, 0.012, 4, 20), std('#7a5a3a'), { pos: [s, 0, 0], rot: [0, Math.PI / 2, 0] }));
  root.userData.set = (t, st = {}) => {
    const roll = clamp(st.roll ?? 0, 0, 1), stand = clamp(st.stand ?? 0, 0, 1);
    rolled.visible = roll > 0.02; flat.visible = roll < 0.98;
    rolled.scale.setScalar(Math.max(0.01, 0.3 + 0.7 * roll));
    flat.scale.set(1, 1, Math.max(0.01, 1 - roll));
    flat.position.set(0, 0, -0.97 * roll);
    // stand: rotate the flat panel up about its near (+Z) edge so its face looks +Z (the shield)
    flat.rotation.set(-stand * Math.PI / 2, 0, 0);
    if (stand > 0) flat.position.set(0, stand * 0.975, 0);
  };
  root.userData.set(0, {});
  return root;
}
export function makeSleepingBag({ color = '#3fa7d6', rolled = true, seed = 1 } = {}) {
  const root = rootOf('sleepingBag');
  const m = std(color, { rough: 0.7 });
  if (rolled) {
    root.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.5, 14), m, { pos: [0, 0.15, 0], rot: [0, 0, Math.PI / 2] }));
    for (const s of [-0.15, 0.15]) root.add(mesh(new THREE.TorusGeometry(0.152, 0.012, 4, 16), std('#222'), { pos: [s, 0.15, 0], rot: [0, Math.PI / 2, 0] }));
  } else {
    root.add(mesh(new THREE.BoxGeometry(0.8, 0.14, 1.9), m, { pos: [0, 0.07, 0] }));
    root.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.8, 10), std('#f4efe4', { rough: 0.9 }), { pos: [0, 0.12, -0.8], rot: [0, 0, Math.PI / 2] }));
  }
  return root;
}
export function makePillow({ color = '#f4efe4' } = {}) {
  const root = rootOf('pillow');
  root.add(mesh(new THREE.SphereGeometry(0.22, 14, 8), std(color, { rough: 0.9 }), { pos: [0, 0.07, 0], scale: [1.45, 0.38, 0.95] }));
  return root;
}
export function makeHotWaterBottle() {
  const root = rootOf('hotWaterBottle');
  const m = std('#d6302c', { rough: 0.45 });
  root.add(mesh(new THREE.BoxGeometry(0.2, 0.28, 0.06), m));
  root.add(mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.06, 10), m, { pos: [0, 0.17, 0] }));
  root.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 10), std('#222'), { pos: [0, 0.21, 0] }));
  for (let k = 0; k < 4; k++) root.add(mesh(new THREE.BoxGeometry(0.16, 0.008, 0.062), std('#b82622'), { pos: [0, -0.08 + 0.05 * k, 0] }));
  return root;
}
export function makeCatBasket() {
  const root = rootOf('catBasket');
  const wick = canvasTex(128, 128, (g) => { g.fillStyle = '#c7995c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#94693a'; g.lineWidth = 4; for (let i = 0; i < 128; i += 9) { g.beginPath(); g.moveTo(0, i); g.lineTo(128, i + 5); g.stroke(); } });
  const m = new THREE.MeshStandardMaterial({ map: wick, roughness: 0.85, side: THREE.DoubleSide });
  const W = 0.5, H = 0.34, D = 0.36;
  root.add(mesh(new THREE.BoxGeometry(W, 0.02, D), m, { pos: [0, 0.01, 0] }));
  for (const s of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.02, H, D), m, { pos: [s * W / 2, H / 2, 0] }));
  root.add(mesh(new THREE.BoxGeometry(W, H, 0.02), m, { pos: [0, H / 2, -D / 2] }));
  root.add(mesh(new THREE.CylinderGeometry(D / 2, D / 2, W, 14, 1, true, 0, Math.PI), m, { pos: [0, H, 0], rot: [0, 0, Math.PI / 2] }));
  root.add(mesh(new THREE.TorusGeometry(0.13, 0.015, 6, 16, Math.PI), std('#6b4a2a'), { pos: [0, H + D / 2 + 0.01, 0], rot: [0, Math.PI / 2, 0] }));
  // open wire door hanging down at the front
  const door = new THREE.Group(); door.position.set(0, 0.02, D / 2); door.rotation.x = 1.35; root.add(door);
  for (let k = 0; k < 6; k++) door.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.3, 4), std('#aaa', { metal: 0.6, rough: 0.4 }), { pos: [-0.2 + 0.08 * k, 0.15, 0] }));
  const inside = new THREE.Object3D(); inside.position.set(0, 0.03, 0); root.add(inside); root.userData.inside = inside;
  return root;
}

// ═══════════════════════════════════════════════ the doorframe writing ═══════════════════════════════════════════
/** the white board right of our front door (from outside). 0.26 m wide, 2.9 m tall. Board-local: x across, y up from
 *  the porch deck, +Z out. Pencil at y 1.18–1.45, crayon at y 0.82–1.12. */
export function makeDoorframeBoard() {
  const root = rootOf('doorframeBoard');
  const BW = 0.26, BH = 2.9, PXW = 520, PXH = Math.round(PXW * 0.75 / BW);   // the canvas covers y 0.75 … 1.5 (0.75 m)
  const r = rng(3031);
  const tex = canvasTex(PXW, PXH, (g, W, H) => {
    const s = W / BW;                                   // px per metre
    const Y = (y) => (1.5 - y) * s;                     // board y (m) → canvas y
    g.fillStyle = '#f1ece1'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(120,100,80,${0.025 + 0.03 * r()})`; g.fillRect(r() * W, r() * H, 1 + r() * 3, 1); }
    // grain lines + a few dents
    g.strokeStyle = 'rgba(140,120,100,0.10)'; g.lineWidth = 2; for (let i = 0; i < 9; i++) { g.beginPath(); const x = r() * W; g.moveTo(x, 0); g.bezierCurveTo(x + 6, H * 0.3, x - 6, H * 0.6, x + 3, H); g.stroke(); }
    // ── Dad's pencil: IT PICKED US + 29 strokes in bundles of 5 (stroke 30 is a separate mesh)
    g.fillStyle = '#4a4a50'; g.font = `700 ${Math.round(0.034 * s)}px "DejaVu Sans"`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.save(); g.translate(W / 2, Y(1.405)); g.rotate(-0.025);
    for (let pass = 0; pass < 2; pass++) { g.globalAlpha = pass ? 0.55 : 0.9; g.fillText('IT PICKED US', pass ? 1.5 : 0, pass ? 1 : 0); }
    g.restore(); g.globalAlpha = 1;
    g.strokeStyle = '#47474e'; g.lineCap = 'round';
    const bx0 = 0.024, bw = 0.07, by = [1.355, 1.27], sh = 0.058;
    let stroke = 0;
    for (let b = 0; b < 6; b++) {
      const row = Math.floor(b / 3), col = b % 3, x0 = (bx0 + col * (bw + 0.008)) * s, yb = Y(by[row] - sh / 2), yt = Y(by[row] + sh / 2);
      for (let k = 0; k < 4; k++) {
        if (stroke >= 29) break;
        const x = x0 + (0.012 + k * 0.014) * s + (r() - 0.5) * 2;
        g.lineWidth = 2.6 + r() * 0.8; g.beginPath(); g.moveTo(x, yb + (r() - 0.5) * 3); g.lineTo(x + (r() - 0.5) * 3, yt + (r() - 0.5) * 3); g.stroke(); stroke++;
      }
      if (stroke < 29 && b < 5) { g.lineWidth = 2.8; g.beginPath(); g.moveTo(x0 + 0.004 * s, yb - 0.006 * s); g.lineTo(x0 + 0.066 * s, yt + 0.008 * s); g.stroke(); stroke++; }
    }
    // ── Pip's crayon: WAIT / FOR / PIP + wobbly star, fat waxy yellow-gold with a darker edge
    const crayon = (txt, cx, cy, size, rot) => {
      g.save(); g.translate(cx, cy); g.rotate(rot); g.font = `900 ${size}px "DejaVu Sans"`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.strokeStyle = '#b86e00'; g.lineWidth = size * 0.16; g.strokeText(txt, 0, 0);
      g.fillStyle = '#ffbb10'; g.fillText(txt, 0, 0);
      // wax texture: speckle the glyphs with paper showing through
      g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,190,0.55)' : 'rgba(200,120,0,0.35)'; g.fillRect((r() - 0.5) * size * 2.6, (r() - 0.5) * size, 2 + r() * 3, 1 + r()); }
      g.restore();
    };
    crayon('WAIT', W * 0.5, Y(1.075), Math.round(0.072 * s), -0.06);
    crayon('FOR', W * 0.42, Y(0.985), Math.round(0.066 * s), 0.05);
    crayon('PIP', W * 0.44, Y(0.885), Math.round(0.08 * s), -0.04);
    // wobbly star
    g.save(); g.translate(W * 0.83, Y(0.9)); g.rotate(0.2); g.beginPath();
    for (let k = 0; k < 10; k++) { const rr = (k % 2 ? 0.016 : 0.036) * s * (1 + 0.15 * Math.sin(k * 2.7)), a = k / 10 * TAU - Math.PI / 2; k ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.lineWidth = 0.008 * s; g.strokeStyle = '#b86e00'; g.lineJoin = 'round'; g.stroke(); g.fillStyle = '#ffbb10'; g.fill(); g.restore();
  });
  const board = new THREE.Group(); root.add(board);
  const paint = std('#f1ece1', { rough: 0.55 });
  board.add(mesh(new THREE.BoxGeometry(BW, BH, 0.03), paint, { pos: [0, BH / 2, -0.015] }));
  const face = mesh(new THREE.PlaneGeometry(BW, 0.75), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }), { pos: [0, 1.125, 0.0015], cast: false }); board.add(face);
  // stroke 30: a diagonal pencil line across the 6th bundle (row 2, col 3)
  const s30 = new THREE.Group(); s30.position.set(-BW / 2 + 0.024 + 2 * 0.078 + 0.004, 1.27 - 0.029 - 0.006, 0.003); s30.rotation.z = Math.atan2(0.072, 0.062); board.add(s30);
  const s30m = mesh(new THREE.PlaneGeometry(1, 0.0048), new THREE.MeshBasicMaterial({ color: '#3d3d44' }), { cast: false, receive: false }); s30m.geometry.translate(0.5, 0, 0); s30.add(s30m);
  const L30 = Math.hypot(0.062, 0.072);
  // pencil stub on a string from a nail
  board.add(mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 6), std('#999', { metal: 0.7 }), { pos: [0.09, 1.56, 0.01], rot: [Math.PI / 2, 0, 0] }));
  board.add(mesh(new THREE.CylinderGeometry(0.0015, 0.0015, 0.2, 4), std('#dcd2bd'), { pos: [0.095, 1.46, 0.012], rot: [0, 0, 0.05] }));
  const pen = makePencil(); pen.position.set(0.1, 1.355, 0.016); pen.rotation.set(Math.PI / 2, 0, 0.1); board.add(pen);
  root.userData.tally30 = V(-BW / 2 + 0.024 + 2 * 0.078 + 0.066, 1.27 + 0.034, 0.02);
  root.userData.crayon = V(0, 0.98, 0.0);
  root.userData.pencilText = V(0, 1.4, 0.0);
  root.userData.set = (t, st = {}) => { const k = clamp(st.stroke30 ?? 0, 0, 1); s30m.visible = k > 0.01; s30m.scale.set(Math.max(0.001, k * L30), 1, 1); pen.visible = st.pencil !== false; };
  root.userData.set(0, {});
  return root;
}
export function makePencil() {
  const root = rootOf('pencil');
  root.add(mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), std('#f2c21b'), { rot: [Math.PI / 2, 0, 0] }));
  root.add(mesh(new THREE.ConeGeometry(0.006, 0.014, 6), std('#e8cfa4'), { pos: [0, 0, 0.042], rot: [Math.PI / 2, 0, 0] }));
  return root;
}

// ═══════════════════════════════════════════════ street dressing ═════════════════════════════════════════════════
export function makeHopscotch() {
  const root = rootOf('hopscotch');
  const SQ = 0.36, W = SQ * 5.4, H = SQ * 1.25;
  const tex = canvasTex(1024, Math.round(1024 * H / W), (g, cw, ch) => {
    g.clearRect(0, 0, cw, ch);
    const s = cw / W, r = rng(77);
    // (critic pass: thick bright chalk, saturated fills, numerals ≈ 2× with a chalk outline — reads from 6 m up)
    const chalk = (draw) => { g.save(); g.strokeStyle = 'rgba(255,253,246,1)'; g.lineWidth = 0.034 * s; g.lineCap = 'round'; g.lineJoin = 'round'; draw(); g.restore();
      g.save(); g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 0.06 * s; draw(); g.restore(); };
    const cols = ['#ff5fa2', '#3fb4ff', '#ffe23a', '#5fdc4a', '#ff9a3a'];
    for (let k = 0; k < 5; k++) {
      const x0 = (0.05 + k * SQ) * s, y0 = (H - SQ) / 2 * s, w = SQ * s * 0.96;
      g.fillStyle = cols[k] + '70'; g.fillRect(x0, y0, w, w);
      chalk(() => { g.beginPath(); g.moveTo(x0 + (r() - 0.5) * 4, y0); g.lineTo(x0 + w, y0 + (r() - 0.5) * 4); g.lineTo(x0 + w + (r() - 0.5) * 4, y0 + w); g.lineTo(x0, y0 + w + (r() - 0.5) * 4); g.closePath(); g.stroke(); });
      g.save(); g.translate(x0 + w / 2, y0 + w / 2); g.rotate(Math.PI / 2 + (r() - 0.5) * 0.2); g.font = `900 ${Math.round(w * 0.9)}px "DejaVu Sans"`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = w * 0.07; g.strokeStyle = 'rgba(255,253,246,0.95)'; g.strokeText(String(k + 1), 0, 0);
      g.fillStyle = cols[k]; g.globalAlpha = 1; g.fillText(String(k + 1), 0, 0); g.restore();
    }
  });
  const m = mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { rot: [-Math.PI / 2, 0, 0], pos: [W / 2 - 0.05, 0.004, 0], cast: false });
  m.renderOrder = 1; root.add(m);
  root.userData.square = (k) => V(0.05 + (k - 0.5) * SQ, 0, 0);
  root.userData.SQ = SQ;
  return root;
}
export function makeMailbox() {
  const root = rootOf('mailbox');
  root.add(mesh(new THREE.BoxGeometry(0.09, 1.05, 0.09), std('#6b4a32'), { pos: [0, 0.525, 0] }));
  const body = std('#2d5a86', { rough: 0.4, metal: 0.3 });
  root.add(mesh(new THREE.BoxGeometry(0.3, 0.26, 0.48), body, { pos: [0, 1.18, 0] }));
  root.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.48, 14, 1, false, 0, Math.PI), body, { pos: [0, 1.31, 0], rot: [Math.PI / 2, 0, Math.PI / 2] }));
  const door = new THREE.Group(); door.position.set(0, 1.05, 0.245); door.rotation.x = 1.25; root.add(door);
  door.add(mesh(new THREE.BoxGeometry(0.3, 0.38, 0.015), body, { pos: [0, 0.19, 0] }));
  const flag = mesh(new THREE.BoxGeometry(0.02, 0.18, 0.06), std('#d63a2a', { rough: 0.4 }), { pos: [0.16, 1.34, -0.1] }); root.add(flag);
  root.add(mesh(new THREE.BoxGeometry(0.22, 0.04, 0.005), std('#f4efe4'), { pos: [0, 1.18, -0.243], cast: false }));
  return root;
}
export function makeDrainCover() {
  const root = rootOf('drain');
  const m = std('#2a2c30', { rough: 0.5, metal: 0.6 });
  root.add(mesh(new THREE.BoxGeometry(0.62, 0.02, 0.4), m, { pos: [0, 0.01, 0], cast: false }));
  for (let k = 0; k < 7; k++) root.add(mesh(new THREE.BoxGeometry(0.05, 0.022, 0.32), std('#0e0f11'), { pos: [-0.24 + 0.08 * k, 0.012, 0], cast: false }));
  return root;
}
export function makeLeaves({ n = 12, seed = 1, spread = 0.8 } = {}) {
  const root = rootOf('leaves');
  const r = rng(seed); const cols = ['#c9762f', '#b5543f', '#e0a43a', '#8a5a2a', '#d98c3a'];
  const S = new THREE.Shape(); S.moveTo(0, -0.05); S.quadraticCurveTo(0.035, 0, 0, 0.05); S.quadraticCurveTo(-0.035, 0, 0, -0.05);
  const g = new THREE.ShapeGeometry(S, 4); g.rotateX(-Math.PI / 2);
  for (let k = 0; k < n; k++) { const m = mesh(g, std(cols[k % cols.length], { rough: 0.85, extra: { side: THREE.DoubleSide } }), { pos: [(r() - 0.5) * spread * 2, 0.006 + 0.002 * k, (r() - 0.5) * spread * 2], rot: [(r() - 0.5) * 0.3, r() * TAU, (r() - 0.5) * 0.3], scale: 0.9 + r() * 0.6, cast: false }); root.add(m); }
  return root;
}
export function makeMug({ steam = true } = {}) {
  const root = rootOf('mug');
  root.add(mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.1, 14), std('#e8483b', { rough: 0.35 }), { pos: [0, 0.05, 0] }));
  root.add(mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.005, 14), std('#8a5a2a', { rough: 0.2 }), { pos: [0, 0.092, 0] }));
  root.add(mesh(new THREE.TorusGeometry(0.025, 0.008, 6, 12), std('#e8483b', { rough: 0.35 }), { pos: [0.05, 0.05, 0] }));
  const steamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.25, depthWrite: false });
  const puffs = [];
  if (steam) for (let k = 0; k < 4; k++) { const p = mesh(new THREE.SphereGeometry(0.03, 8, 6), steamMat, { cast: false, receive: false }); root.add(p); puffs.push(p); }
  root.userData.set = (t, st = {}) => { const k = st.steam ?? 1; puffs.forEach((p, i) => { const u = ((t * 0.4 + i / puffs.length) % 1); p.visible = k > 0; p.position.set(0.012 * Math.sin(t * 2 + i * 2), 0.11 + u * 0.22, 0.01 * Math.cos(t * 1.7 + i)); p.scale.setScalar((0.6 + u * 1.4)); }); steamMat.opacity = 0.22 * k; };
  return root;
}
export function makeSatchel() {
  const root = rootOf('satchel');
  const m = std('#7a4a26', { rough: 0.6 });
  root.add(mesh(new THREE.BoxGeometry(0.34, 0.26, 0.1), m, { pos: [0, -0.62, 0] }));
  root.add(mesh(new THREE.BoxGeometry(0.35, 0.12, 0.105), std('#6a3f1f', { rough: 0.6 }), { pos: [0, -0.54, 0.003] }));
  root.add(mesh(new THREE.BoxGeometry(0.04, 0.03, 0.01), std('#c9a45c', { metal: 0.7, rough: 0.3 }), { pos: [0, -0.56, 0.06] }));
  root.add(mesh(new THREE.BoxGeometry(0.05, 0.62, 0.015), m, { pos: [0, -0.24, 0.0], rot: [0, 0, 0.5] }));
  for (let k = 0; k < 3; k++) root.add(mesh(new THREE.BoxGeometry(0.22, 0.004, 0.08), std('#f4efe4'), { pos: [-0.05 + 0.02 * k, -0.47 + 0.004 * k, 0], rot: [0, 0, 0.1 * k] }));
  return root;
}
export function makeFrost() {
  const root = rootOf('frost');
  const tex = canvasTex(128, 128, (g) => { const r = rng(9); g.clearRect(0, 0, 128, 128); for (let i = 0; i < 600; i++) { g.fillStyle = `rgba(255,255,255,${0.4 + 0.6 * r()})`; const x = r() * 128, y = r() * 128, s = 1 + r() * 2.2; g.fillRect(x, y, s, s); } });
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.3, depthWrite: false, color: '#ffffff' });
  const cap = mesh(new THREE.SphereGeometry(0.36, 14, 8, 0, TAU, 0, Math.PI / 2.4), mat, { pos: [0, 0.44, 0], scale: [1.05, 0.6, 1.0], cast: false }); root.add(cap);
  for (const s of [-1, 1]) root.add(mesh(new THREE.BoxGeometry(0.3, 0.02, 0.32), mat, { pos: [s * 0.34, -0.05, 0], cast: false }));
  root.userData.set = (t, st = {}) => { mat.opacity = clamp(st.k ?? 1, 0, 1); root.visible = (st.k ?? 1) > 0.01; };
  return root;
}
export function makeLampGlow({ color = '#ffd08a' } = {}) {
  const root = rootOf('lampGlow');
  const lens = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(4), toneMapped: false });
  const l = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 14), lens, { cast: false, receive: false }); root.add(l);
  const haloTex = canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const hm = new THREE.SpriteMaterial({ map: haloTex, color: new THREE.Color(color).multiplyScalar(1.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  const halo = new THREE.Sprite(hm); halo.scale.set(0.95, 0.95, 1); halo.position.y = -0.08; root.add(halo);
  root.userData.set = (t, st = {}) => { const k = clamp(st.on ?? 1, 0, 1); root.visible = k > 0.01; lens.color.set(color).multiplyScalar(4 * k); hm.opacity = 0.55 * k; };
  return root;
}

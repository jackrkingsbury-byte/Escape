// ep30 ACT 3 — "Escalation and climax" (b13–b19, 36.29–48.56 s): midnight fridge silhouette + pickle insert, the
// hammering, the strip under the box-room door, the charge, H3 (it holds), footsteps, backing up the hall, the planned
// silence, the run, H4 (the door just opens).  Shots S29 … S40a/b (13 shots over 12.27 s; S40 is cut on the second HUSS).
// API: src/ep30/kit.js header + the foundation hand-over. Everything is a pure function of ctx.t / lt.
import * as E from './kit.js';
import { makeDust } from '../lib/look.js';
const { V, THREE, clamp, lerp, smooth } = E;
const PI = Math.PI;
const T = (ctx, a) => ctx.time(a);
const ramp = (t, a, d) => smooth(clamp((t - a) / d, 0, 1));

// ═══════════════════════════════════════════════ act-local helpers ═══════════════════════════════════════════════
/** a point on `ch` in its root frame (body metres: +x = its left, +z = forward), world space */
const bodyPt = (ch, x, y, z) => { ch.root.updateMatrixWorld(true); return ch.root.localToWorld(V(x, y, z)); };
/** a world point → stays a Vector3 */
const P = (a) => (a.isVector3 ? a : V(...a));

/** the dust "fur" on the box-room door handle (built once; deterministic) — both faces of the west-side handle */
let _fur = null;
function handleFur() {
  if (_fur) return _fur;
  const g = new THREE.Group(); g.name = 'handleFur';
  const m = new THREE.MeshStandardMaterial({ color: '#b9ad9a', roughness: 1 });
  const geo = new THREE.IcosahedronGeometry(0.018, 1);
  for (let k = 0; k < 22; k++) {
    const h = E.hash(k * 7.13 + 1), h2 = E.hash(k * 3.71 + 2), h3 = E.hash(k * 5.31 + 3);
    const s = new THREE.Mesh(geo, m);
    s.position.set(-0.07 + 0.14 * h, 0.012 + 0.02 * h2, -0.012 + 0.024 * h3);
    s.scale.set(1 + h2, 0.6 + 0.6 * h3, 1 + h);
    g.add(s);
  }
  g.userData.set = () => {};
  return (_fur = g);
}
/** box-room door handle (hall side), world: the leaf spans x −0.58…0.58 hinged on the east jamb; the handle sits at
 *  x ≈ −0.48, y 1.33 on its hall face (z ≈ +0.0) */
const HANDLE = [-0.53, 1.33, 0.0];

/** act-local props (shared ctx.props are never rescaled here: other acts use them) — built once, deterministic */
let _handlePuff = null, _bigPickle = null;
function handlePuff() {
  if (!_handlePuff) _handlePuff = E.K.makeDustBurst({ mode: 'puff', count: 70, size: [0.16, 0.05, 0.08], life: 1.5, intensity: 0.85, spread: 0.35, seed: 91 });
  return _handlePuff;
}
/** the S31 macro pickle (1.5× the kit pickle so it reads in a 0.5 s insert) */
function bigPickle() {
  if (!_bigPickle) _bigPickle = E.K.makePickle({ length: 0.21, dip: 0.75 });
  return _bigPickle;
}
/** the hall-side dust that hangs in the strip light after H3 (a low, wide puff) + the puff off the handle */
function dustAfterH3(ctx, hitT, { handle = true, floor = true } = {}) {
  if (handle) handlePuff().userData.set(ctx.t, { at: hitT + 0.01 });
  if (floor && ctx.store.floorPuff) ctx.store.floorPuff.userData.set(ctx.t, { at: hitT + 0.02 });
}
/** a second, act-local dust burst (built once) that settles slowly in the strip light along the floor */
let _floorPuff = null;
function floorPuff() {
  if (_floorPuff) return _floorPuff;
  _floorPuff = E.K.makeDustBurst({ mode: 'puff', count: 90, size: [1.0, 0.2, 0.45], life: 2.6, intensity: 0.28, spread: 0.3, seed: 77 });
  return _floorPuff;
}

/** hussBeat's time warp (same defaults: slow 0.3 s after the last hit at rate 0.3, ramps 0.07) as a pure map real →
 *  warped, so a shot can place a warped-time event (the door opening) at the right REAL moment */
function bumpI(t, a, b, L) {
  if (t <= a) return 0;
  const sm = (x) => L * (x * x * x - x * x * x * x / 2);
  if (t < a + L) return sm((t - a) / L);
  if (t < b - L) return L / 2 + (t - a - L);
  if (t < b) return L / 2 + (b - L - a - L) + (L / 2 - sm((b - t) / L));
  return b - a - L;
}
function hussWarp(ctx, beat, t, double = true) {
  let hits = ctx.hussTimes(beat); if (!hits.length) hits = [ctx.beat(beat).start];
  if (!double) hits = hits.slice(0, 1);
  const a = hits[0] - 0.03, b = Math.max(hits[hits.length - 1] + 0.3, a + 0.15);
  return t - 0.7 * bumpI(t, a, b, 0.07);
}
/** H4 in WARPED time (hussBeat's t): my root z along the charge (k = time since I would touch the door) and the box-
 *  room door opening just before the touch (≈ the second HUSS), so slow-mo, door and body stay in sync across S40a/b */
function h4State(ctx, tw) {
  const touch = hussWarp(ctx, 'b19', T(ctx, 'b19.h1') - 0.01);
  const k = tw - touch;
  return { k, z: 0.5 - 4.4 * k, open: ramp(tw, touch - 0.1, 0.14) };
}
/** polish r3: the subject key for my face in the dark-hall climax (S34, S35, S38, S39): neutral warm, strong enough that
 *  the skin reads the same tan as in the lit shots under darkHall's low exposure; the cool rim keeps the hoodie black */
const SKIN_KEY = { key: 1.15, rim: 0.9, keyColor: '#ffe6d0' };
/** slow-motion time for S39 (50 % speed, no ramp: the whole shot) */
const slow = (ctx, a, rate = 0.5) => T(ctx, a) + rate * (ctx.t - T(ctx, a));

/** critic fix (escalation look): the 'strip' state lit the hall with more than the strip — the kitchen glow (the preset
 *  floors it at 0.15), the box-room work lamp's unshadowed glow through the wall, full ambient and the preset's 1.2
 *  exposure. darkHall() runs AFTER world()/apply(), every frame: kitchen glow off, the lamp glow only once the door is
 *  open, ambient down, exposure ≈ 0.72 → mean luma ≈ 40–60 with the strip (and the lantern glows at the far end) the
 *  brightest things. */
function darkHall(ctx, { exposure = 0.72, hemi = 0.5 } = {}) {
  const S = ctx.set;
  S.kitchenGlow.setOn(0);
  if ((S.options.boxDoorOpen || 0) < 0.05) S.boxLamp.glow.intensity = 0;
  S.hemi.intensity *= hemi;
  ctx.scene.environmentIntensity *= 0.5;
  E.lookFrame(ctx, { exposure });
}
/** S37 final fix: two SOLE-shaped shadows (heel at the door gap, toes toward the camera, a gap between the feet) thrown
 *  forward onto the hall floor through the gap under the box-room door by the box-room floor lamp. One soft-edged sole
 *  silhouette (canvas, drawn once: heel, narrow arch on the inner side, wide ball, five toe pads), the right foot is the
 *  mirror. The plane is long (the lamp sits on the floor: the shadow is stretched toward the viewer) and widens away
 *  from the door; foreshortened by the low lens it reads as a foot. Built once, deterministic. */
let _soleTex = null, _soles = null;
function soleTex() {
  if (_soleTex) return _soleTex;
  const W = 128, H = 320, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.clearRect(0, 0, W, H);
  g.filter = 'blur(3px)';
  g.fillStyle = '#fff';
  // canvas top = toes (v = 1, far from the door), bottom = heel (v = 0, at the gap). Left foot: arch on the right (+u).
  g.beginPath();
  g.moveTo(64, 300);                                  // heel back
  g.bezierCurveTo(34, 300, 30, 262, 34, 226);         // heel, outer side
  g.bezierCurveTo(36, 186, 26, 150, 24, 110);         // outer edge up to the ball
  g.bezierCurveTo(22, 74, 34, 50, 56, 46);            // little-toe side of the ball
  g.lineTo(92, 40);
  g.bezierCurveTo(108, 44, 112, 70, 108, 104);        // big-toe ball (inner)
  g.bezierCurveTo(102, 140, 82, 168, 84, 204);        // the arch: a waist on the inner side
  g.bezierCurveTo(88, 240, 96, 296, 64, 300);         // heel, inner side
  g.fill();
  // five toe pads (big toe inner, little toe outer), stepping down in size
  const toes = [[96, 26, 15, 18], [74, 22, 10, 12], [58, 24, 9, 11], [44, 29, 8, 10], [32, 37, 7, 9]];
  for (const [x, y, rx, ry] of toes) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill(); }
  _soleTex = new THREE.CanvasTexture(c);
  _soleTex.colorSpace = THREE.SRGBColorSpace;
  return _soleTex;
}
/** soleShadows(): group of two meshes; userData.set(list) with list[k] = null | { x, z, len, w, a, flip } — x along the
 *  door (m from its centre), z = heel distance from the door gap, len = shadow length, w = width at the heel, a = opacity */
function soleShadows() {
  if (_soles) return _soles;
  const g = new THREE.Group(); g.name = 'soleShadows';
  for (let k = 0; k < 2; k++) {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.5);   // heel at z 0, toes +z
    const pa = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < pa.count; i++) {
      const z = pa.getZ(i); pa.setX(i, pa.getX(i) * (1 + 0.55 * z));                               // widens away from the gap
      uv.setXY(i, k ? 1 - uv.getX(i) : uv.getX(i), z);          // v 0 = heel (canvas bottom) at the gap; right foot = mirror
    }
    const mat = new THREE.MeshBasicMaterial({ color: '#000', map: soleTex(), transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 5; m.visible = false; g.add(m);
  }
  g.userData.set = (list) => {
    g.children.forEach((m, k) => {
      const f = list && list[k]; m.visible = !!(f && f.a > 0.01);
      if (m.visible) { m.position.set(f.x, 0.018, f.z); m.scale.set(f.w, 1, f.len); m.material.opacity = f.a; }
    });
  };
  return (_soles = g);
}
/** S37: the lamp light that spills out under the door across the boards and onto the runner's near end (additive,
 *  1.3 m deep, brightest at the gap) — the sole shadows are silhouetted against it along their whole length */
let _spill = null;
function stripSpill() {
  if (_spill) return _spill;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.3, 'rgba(255,255,255,0.6)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.18)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const side = g.createLinearGradient(0, 0, 128, 0);
  side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.16, 'rgba(0,0,0,0)'); side.addColorStop(0.84, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ color: '#ffb05a', map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
  const geo = new THREE.PlaneGeometry(1.35, 1.3).rotateX(-Math.PI / 2).translate(0, 0, 0.65);
  _spill = new THREE.Mesh(geo, mat); _spill.name = 'stripSpill'; _spill.renderOrder = 3; _spill.position.y = 0.016;
  return _spill;
}
/** S37: two soft dark gaps in the glowing sliver itself where the feet block it (the kit's stripFeet also darkens the
 *  pool in wide trapezoids that swallow the sole shapes, so S37 switches it off and draws its own gaps) */
let _gaps = null;
function stripGaps() {
  if (_gaps) return _gaps;
  const g = new THREE.Group(); g.name = 'stripGaps';
  const mat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.88, depthWrite: false, toneMapped: false });
  for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.03), mat); m.renderOrder = 6; m.visible = false; g.add(m); }
  g.userData.set = (list) => g.children.forEach((m, k) => { const f = list && list[k]; m.visible = !!f; if (f) { m.position.set(f.x, 0.012, 0.004); m.scale.set(f.gap, 1, 1); } });
  return (_gaps = g);
}
/** S37 footfalls (pure function of t): the left foot steps in and plants on the heartbeat (44.80), the right one on
 *  the first footfall thump (45.03); both end where kit.stripFeetAt leaves them (x −0.13 / +0.14, w 0.16), so the strip
 *  gaps in the later shots match. A lifted foot lets light under the door: faint, short, a little to the side. */
const S37_STEPS = [{ x: -0.13, from: -0.05, start: 44.32, plant: 44.80 }, { x: 0.14, from: 0.06, start: 44.66, plant: 45.03 }];
function s37Feet(t) {
  return S37_STEPS.map((st) => {
    if (t < st.start) return null;
    const p = ramp(t, st.start, st.plant - st.start);          // 0 lifted, far → 1 planted
    const lift = Math.sin(PI * clamp((t - st.start) / (st.plant - st.start), 0, 1)) * 0.35;
    return { x: st.x + st.from * (1 - p), z: 0.0, len: lerp(0.35, 0.95, p), w: lerp(0.14, 0.2, p), a: clamp(0.38 + 0.6 * p - lift * 0.25, 0, 0.95), gap: lerp(0.06, 0.16, p) };
  });
}
/** S29 (last fix): the fridge's cold white light spilling out of the kitchen arch across the hall boards — an additive
 *  floor decal, brightest at the arch (x 1.3) fading toward the west wall, soft at both ends of the opening */
let _fspill = null;
function fridgeSpill() {
  if (_fspill) return _fspill;
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(128, 0, 0, 0);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.2, 'rgba(255,255,255,0.4)'); grd.addColorStop(0.7, 'rgba(255,255,255,0.06)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const side = g.createLinearGradient(0, 0, 0, 128);
  side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.22, 'rgba(0,0,0,0)'); side.addColorStop(0.78, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ color: '#cfe2ff', map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
  const geo = new THREE.PlaneGeometry(2.3, 2.1).rotateX(-PI / 2).translate(0.15, 0.012, 5.5);
  _fspill = new THREE.Mesh(geo, mat); _fspill.name = 'fridgeSpill'; _fspill.renderOrder = 3;
  return _fspill;
}
/** the frying pan in my right hand, raised like a bat (pan face toward `aim`) */
function holdPan(ctx, me, aimOff = [0, 0.6, 0.35]) {
  const hr = E.jointWorld(me, 'handR');
  const aim = bodyPt(me, aimOff[0], 0, aimOff[2]); aim.y = hr.y + aimOff[1];
  E.holdProp(ctx, me, ctx.props.pan, { hand: 'handR', aim });
}

// ═══════════════════════════════════════════════ shots ════════════════════════════════════════════════════════════
export const shots = [
  // ─── b13 ESCALATION 2 (midnight, the open fridge is the single practical) ─────────────────────────────────────────
  // S29 (0.63 s) "At midnight," — POV, my hands in frame: frying pan up in the right, the dead torch in the left,
  // creeping down the black hall toward the cold glow spilling out of the kitchen arch. Dutch 8°.
  { name: 'A3 S29 POV creep', start: 'b13', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge', kitchenLight: 0.1 }, cast: ['me', 'mom'],
    setup(ctx) { ctx.add(ctx.props.pan); E.put(ctx, fridgeSpill(), [0, 0, 0]); },
    update(ctx, lt, u) {
      // LAST FIX: a clean POV. I creep down the hall level with the arch and turn into it, so the arch FRAMES the open
      // fridge dead centre (no jamb splitting the picture); one hand with the frying pan low in the right corner; the
      // fridge's cold white light spills out of the arch across the hall boards; the hunched shape in front of the
      // fridge is only a hint (S30 shows her). Dutch 8°.
      const me = ctx.cast.me, mom = ctx.cast.mom;
      const tgt = V(4.3, 1.12, 5.5);                                             // the open fridge, through the arch
      const k = smooth(clamp(lt / 0.63, 0, 1));
      const base = V(lerp(-1.12, -1.02, k), 0, lerp(6.15, 5.8, k));
      const yaw = Math.atan2(tgt.x - base.x, tgt.z - base.z);
      ctx.place('me', [base.x, 0, base.z], { yaw });
      me.pose('walk', lt, { speed: 0.35 });
      const eye = E.jointWorld(me, 'head', [0, 0.3, 0.06]);      // just in front of my (hidden) face: no shoulders in the lens
      const fwd = tgt.clone().sub(eye).normalize(), right = new THREE.Vector3().crossVectors(fwd, V(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const bob = 0.02 * Math.sin(lt * 9);
      const hR = eye.clone().addScaledVector(fwd, 0.55).addScaledVector(right, 0.24).addScaledVector(up, -0.36 + bob);
      me.pose('walk', lt, { speed: 0.35, reachR: hR, reachL: 'side' });
      me.joints.head.visible = false;                                         // POV: my own head would fill the lens
      const pr = E.jointWorld(me, 'handR');
      E.holdProp(ctx, me, ctx.props.pan, { hand: 'handR', aim: pr.clone().addScaledVector(fwd, 0.35).addScaledVector(up, 0.6).addScaledVector(right, 0.45) });
      // the hint of her: hunched in the fridge light, chewing (S30's blocking)
      ctx.place('mom', [3.95, 0, 5.5], { yaw: PI / 2 + 0.05 });
      mom.pose('peer', lt, { hands: 'none', reachR: 'mouth', reachL: 'chest', headPitch: 0.3, headYaw: -0.15, intensity: 1.35 });
      mom.face('neutral', ctx.t);
      const roll = 8 * PI / 180;
      E.shoot(ctx, { pos: eye, target: tgt, look: E.aimLook(eye, tgt, { fov: 80, frame: [0.5, 0.4], roll }), fov: 80, roll, push: 0,
        handheld: 0.05, drift: 0.015, dof: false, light: false });
      E.focusOn(ctx, tgt, { aperture: 0.3 });
      ctx.set.fridgeLight.spot.intensity *= 1.6;                              // a stronger cold throw out through the arch
      // the fridge is the ONLY source: kitchen glow + ambient down so the shape in front of it is a dark silhouette
      ctx.set.kitchenGlow.setOn(0); ctx.set.lamp.setOn(0);
      ctx.set.sun.intensity *= 0.2; ctx.set.hemi.intensity *= 0.3; ctx.scene.environmentIntensity *= 0.3;
      fridgeSpill().material.opacity = 0.16;
      E.lookFrame(ctx, { exposure: 0.85 });
    } },

  // S30 (1.83 s) "something's in our kitchen, eating straight out of the" — behind my shoulder at the arch, slow push:
  // the fridge door open, a hunched SILHOUETTE in its cold light, chewing: tall bun, long robe (Mom, readable on a
  // rewatch). Her long shadow comes across the tiles at us.
  { name: 'A3 S30 fridge silhouette', start: 's30', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge', kitchenLight: 0 }, room: 'kitchen', cast: ['me', 'mom'],
    setup(ctx) { ctx.add(ctx.props.pan); },
    update(ctx, lt, u) {
      // critic fix: a TRUE backlit shape. The lens sits on the axis fridge → Mom → lens (from the arch, low), so the lit
      // fridge interior is straight behind her; no key on her at all, only a thin cool rim; kitchen glow off, exposure
      // set for the fridge interior → her body reads near-black with the bun + robe outline (for the rewatch) and her
      // long shadow comes down the tiles at us. My shoulder is a small soft sliver at the left edge.
      const mom = ctx.cast.mom, me = ctx.cast.me;
      ctx.place('mom', [3.95, 0, 5.5], { yaw: PI / 2 + 0.05 });
      const chew = Math.sin(lt * 15) * 0.5 + 0.5;
      mom.pose('peer', lt, { hands: 'none', reachR: 'mouth', reachL: 'chest', headPitch: 0.25 + 0.08 * chew, headYaw: -0.15, intensity: 1.35 });
      mom.face('neutral', ctx.t);
      ctx.place('me', [1.05, 0, 6.25], { yaw: PI / 2 - 0.3 });
      me.pose('crouch', lt, { depth: 0.25, hands: 'none', reachR: 'raised', headPitch: -0.05 });
      me.face('scared', ctx.t);
      holdPan(ctx, me, [-0.2, 0.7, 0.2]);
      const head = E.subjectPoint(ctx, 'mom', 'head');
      E.shoot(ctx, { pos: V(-0.75, 1.05, 5.58), target: head, fov: 40, frame: [0.5, 0.3], push: 0.1, u, dof: false, handheld: 0.07, dutch: -4, light: false, bounds: null });
      E.focusOn(ctx, 'mom', { aperture: 0.3, part: 'head' });
      E.lightOn(ctx, 'mom', { key: false, rim: 0.9, side: 'R', rimColor: '#cfe2ff' });
      ctx.set.kitchenGlow.setOn(0);
      ctx.set.hemi.intensity *= 0.35;
      ctx.scene.environmentIntensity *= 0.3;
      E.lookFrame(ctx, { exposure: 0.7 });
    } },

  // S31 (0.53 s) "fridge." — macro insert in the fridge light, picture only: a hand lifts a dripping pickle out of a tub
  // of ice cream. Clue 3 (never named until b20).
  { name: 'A3 S31 insert pickle', start: 's31', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge' }, room: null, cast: ['mom'],
    setup(ctx) { ctx.add(ctx.props.tub); ctx.add(bigPickle()); },
    update(ctx, lt, u) {
      // critic fix: the lens swings ≈ 40° round to the front-right so no hand sits between lens and pickle: she holds
      // the pickle by its TOP end and lifts it high out of the tub, the white dipped end dripping, clear of her hand,
      // against the lit fridge interior; the tub's label turned to the lens
      // polish r3: clue 3 must READ. The pickle plunges into the tub (0–0.18 s), stirs, then lifts out with the white
      // dipped end dripping (0.28–0.53 s): the pickle + the cream surface are the hero for the whole insert. Mom holds it
      // with her FAR (left) hand so no sleeve passes between lens and pickle; the lens sits low on the near side looking
      // a touch down into the tub; bloom + exposure tamed so the white tub keeps its label and the cream its texture.
      const Pr = ctx.props, mom = ctx.cast.mom;
      ctx.place('mom', [3.78, 0, 5.3], { yaw: PI / 2 - 0.25 });
      const tubP = V(4.2, 0.98, 5.66);
      const plunge = smooth(clamp(lt / 0.18, 0, 1)), lift = smooth(clamp((lt - 0.28) / 0.25, 0, 1));
      const pk = bigPickle();
      const pkY = 1.115 + 0.105 + 0.16 * (1 - plunge) - 0.07 * plunge * (1 - lift) + 0.12 * lift;   // centre (dipped end down)
      const pkP = V(tubP.x - 0.01, pkY, tubP.z + 0.01);
      const grip = pkP.clone().add(V(0, 0.115, 0));                            // her fingers on its top end
      mom.pose('idle', lt, { reachL: grip.clone().add(V(-0.02, 0.03, -0.04)), reachR: 'side', headPitch: 0.35 });
      mom.face('neutral', ctx.t);
      const camPos = V(4.43, 1.33, 6.5);
      Pr.tub.position.copy(tubP); Pr.tub.rotation.set(0.0, Math.atan2(camPos.x - tubP.x, camPos.z - tubP.z) - 0.5, 0);
      const stir = (1 - lift) * plunge;
      pk.position.copy(pkP); pk.rotation.set(PI / 2 + 0.12 * stir * Math.sin(lt * 30), 0, 0.1 * Math.sin(lt * 7) * (1 - 0.5 * lift));
      pk.userData.set(ctx.t, { dip: lt < 0.16 ? 0 : 0.75, drip: smooth(clamp((lt - 0.3) / 0.2, 0, 1)) });
      E.shoot(ctx, { pos: camPos, target: V(tubP.x, 1.21, tubP.z), fov: 35, frame: [0.5, 0.45], push: 0.05, u,
        dof: false, handheld: 0.03, drift: 0.006, bounds: null, light: false });
      E.focusOn(ctx, pk, { aperture: 0.45 });
      E.lightOn(ctx, pk, { key: 0.22, rim: 0.8, keyColor: '#e4f0ff', side: 'R' });
      E.lookFrame(ctx, { exposure: 0.62, bloom: { strength: 0.04, threshold: 0.98 } });
    } },

  // S32 (0.6 s) "Not human." — ECU of my face behind the raised frying pan: 'scared' (shocked eyes + the sweat drop),
  // the fridge light on one cheek. I back out of frame.
  { name: 'A3 S32 ECU me pan', start: 's32', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge', kitchenLight: 0, lamp: 0 }, room: 'kitchen', cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.pan); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, yaw = PI / 2 - 0.1;
      // the camera is framed on my rest spot, then I back out of it (−x) from lt 0.28
      ctx.place('me', [1.1, 0, 5.75], { yaw });
      me.pose('idle', 0, { reachR: 'raised', headPitch: -0.05 });
      // polish r3: from my other side, so behind me is the dark hall (frames, the runner, the wainscot) instead of the lit
      // west wall; the fridge key comes in from frame right
      const cam = E.ecu(ctx, 'me', { angle: -0.75, elev: 1, size: 0.42, frame: [0.56, 0.3], apply: false });
      const back = smooth(clamp((lt - 0.36) / 0.25, 0, 1)) * 0.3;     // a start backward, still in frame at the cut
      ctx.place('me', [lerp(1.1, 0.55, back), 0, lerp(5.75, 6.95, back)], { yaw: yaw + 0.5 * back });
      me.pose('backUp', lt, { speed: 1.4, arms: 'low', reachR: 'raised', headPitch: -0.05 });
      me.face('scared', ctx.t);
      holdPan(ctx, me, [-0.35, 0.75, 0.45]);
      E.shoot(ctx, { pos: cam.pos, target: cam.target, look: cam.look, fov: cam.fov, push: 0, handheld: 0.06, drift: 0.012, dof: false, light: false });
      E.focusOn(ctx, 'me', { aperture: 0.7 });
      // polish r3: lit like S29–S31 — the open fridge (in front of me, frame right) is the only source: a cool key from
      // that side, a faint warm rim, the hall behind me falls off to near-black (kitchen glow + lamp + fill cut) with
      // only the lantern glow at the far end and a glint on the picture frame for depth
      E.lightOn(ctx, 'me', { key: 1.5, rim: 0.45, keyColor: '#d6e6ff', rimColor: '#ffcf8a', side: 'R', keyAz: 55, keyDist: 0.6 });
      ctx.set.kitchenGlow.setOn(0);
      ctx.set.lamp.setOn(0);
      ctx.set.fridgeLight.spot.intensity *= 0.22;       // its throw lit the far hall wall like daylight; the key carries it on me
      ctx.set.sun.intensity *= 0.2;
      ctx.set.hemi.intensity *= 0.3;
      ctx.scene.environmentIntensity *= 0.3;
      E.lookFrame(ctx, { exposure: 0.72 });
    } },

  // ─── b14 ESCALATION 3 ────────────────────────────────────────────────────────────────────────────────────────────
  // S33 (2.29 s) "Then hammering, from the room nobody opens." — the act-break whip (≈150° yaw + shake) from the
  // kitchen arch onto SETUP C (1 of 2): one-point corridor, the box-room door at the vanishing point with the hot strip
  // under it; the strip flickers on each blow (world), the camera kicks on the three blows.
  { name: 'A3 S33 whip setupC hammering', start: 's33', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.pan); E.put(ctx, handleFur(), HANDLE); },
    camera(ctx, lt, u) { E.setupC(ctx, lt, u, { z: 7.3, x: -0.1, y: 1.3, fov: 46, push: 0.1 }); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      // critic fix: me SMALL and sharp on the right third, 3/4 back, ≈ 4 m down the corridor (no soft back over half
      // the frame); the hall dark, the hot strip the brightest thing
      // last fix: I stand off to the RIGHT third, a little nearer the lens (z 2.1), so the box-room door + its hot strip
      // own the vanishing point; my 3/4-back profile turns toward it
      ctx.place('me', [0.55, 0, 2.1], { yaw: PI + 0.45 });
      me.pose('idle', lt, { reachR: 'raised', headPitch: -0.02, headYaw: -0.3 });
      me.face('scared', ctx.t);
      holdPan(ctx, me, [-0.2, 0.75, 0.3]);
      E.setupC(ctx, lt, u, { z: 7.3, x: -0.1, y: 1.3, fov: 46, push: 0.1 });
      ctx.cam.punch(E.hammerTimes(ctx).slice(0, 3), ctx.t, 0.035, 0.12);
      // polish r3: a short whip (the first frames already land in the corridor, not on a dark kitchen wall), and I am the
      // readable subject: focus on me with a small aperture so the door + hot strip stay crisp behind me, a warm rim
      // from the strip side and a little key so my 3/4-back silhouette (headphones, pan) reads
      E.whipIn(ctx, { dur: 0.2, angle: 0.5, dir: 1 });
      E.focusOn(ctx, 'me', { aperture: 0.1 });
      E.lightOn(ctx, 'me', { key: 0.5, rim: 0.55, rimColor: '#ffcf8a' });   // last fix: rim tamed (it blew my head out)
      darkHall(ctx);
    } },

  // S34 (0.92 s) "I charge the door and" — low tracking shot beside my white sneakers (sprint): the frying pan clangs
  // to the floor behind me; behind, the whole hall to the five warm glows at the front door glass.
  { name: 'A3 S34 sneakers charge', start: 's34', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.pan); E.put(ctx, handleFur(), HANDLE); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, z0 = 5.6, sp = 0.95 * E.SPRINT_SPEED;   // polish r3: starts further back so the lens never has to stop at the door
      const zAt = (l) => z0 - sp * l * smooth(clamp(l / 0.12, 0, 1));
      // where the pan leaves my hand (pose at the drop time first, then the current pose)
      const drop = 0.08;
      ctx.place('me', [0.02, 0, zAt(drop)], { yaw: PI });
      me.pose('sprint', drop, { speed: 0.95, reachR: 'raised' });
      const h0 = E.jointWorld(me, 'handR');
      ctx.place('me', [0.02, 0, zAt(lt)], { yaw: PI });
      if (lt < drop) me.pose('sprint', lt, { speed: 0.95, reachR: 'raised' }); else me.pose('sprint', lt, { speed: 0.95 });
      me.face('determined', ctx.t);
      const pan = ctx.props.pan;
      if (lt < drop) holdPan(ctx, me, [-0.2, 0.75, 0.3]);
      else {
        // falls, bounces on the runner, spins: pure function of lt
        const f = lt - drop, g = 9.8;
        const tHit = Math.sqrt(2 * (h0.y - 0.03) / g);
        let y = h0.y - 0.5 * g * f * f, spin = 8 * f;
        if (f > tHit) { const b = f - tHit, v = 1.4; y = 0.03 + Math.max(0, v * b - 0.5 * g * b * b); spin = 8 * tHit + 3 * b; }
        pan.position.set(h0.x + 0.15 * f, Math.max(0.03, y), h0.z - 0.25 * f);
        pan.rotation.set(-0.4 - spin, 0.8, 0.3 * spin);
      }
      // critic fix: on the verb I am SHARP: a low 3/4-front running angle that retreats ahead of me toward the door (the
      // strip's warm light on my front, the five lantern glows at the far end of the dark hall behind me)
      const zr = zAt(lt);
      // polish r3: the lens a little further ahead so my whole head reads in the upper third (it was cropped at the top)
      const camZ = Math.max(0.2, zr - 2.25), near = clamp((2.25 - (zr - camZ)) / 1.2, 0, 1);   // the lens stops at the door
      E.shoot(ctx, { pos: V(0.5, 0.6, camZ), target: E.subjectPoint(ctx, 'me', 'chest'), fov: 60 + 10 * near, frame: [0.48, 0.5 + 0.14 * near],
        push: 0, handheld: 0.08, drift: 0.015, dutch: -6, dof: false, light: false, bounds: null });
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      // polish r3: a neutral-warm key strong enough that my skin matches the rest of the episode (the old 0.4 orange key
      // under exposure 0.72 read dark orange-brown with the eye glints glowing); the hall around stays dark
      E.lightOn(ctx, 'me', { ...SKIN_KEY, key: 1.4 });
      darkHall(ctx);
      ctx.set.strip.light.intensity *= 0.35;                         // the strip's floor bounce turned my chin orange
      E.lookFrame(ctx, { bloom: { strength: 0.05, threshold: 0.97 } });   // no glowing eye catchlights
    } },

  // ─── b15 H3 (single): the door holds ─────────────────────────────────────────────────────────────────────────────
  // S35 — the HUSS ritual: cut on the hit, medium-close LOW hero, 'huss', punch, 0.3 s ramped slow-mo, stamp. My
  // shoulder slams the box-room door; it shudders in its frame, dust jumps off the handle; the strip does not flicker.
  { name: 'A3 S35 H3 door holds', start: 'b15-0.05', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) {
      E.put(ctx, handleFur(), HANDLE);
      E.put(ctx, handlePuff(), [HANDLE[0] + 0.05, HANDLE[1] - 0.05, 0.08]);
      E.put(ctx, floorPuff(), [0.1, 0.05, 0.3]);
      ctx.store.floorPuff = floorPuff();
    },
    update(ctx, lt, u) {
      // polish r3: side-on into the door — my LEFT shoulder against the leaf (the shove's raised left arm stays on the door
      // side, away from the lens), the low lens in front-right of me on the hall side so the head turns into it and the
      // whole 'huss' strain face reads (it hid behind my own arm / shoulder from the old back-right angle)
      const me = ctx.cast.me, hit = T(ctx, 'b15');
      const camPos = V(1.02, 0.95, 2.45);
      const pose = (tt, extra = {}) => {
        const k = tt - hit;
        const z = 0.43 + Math.max(0, -k) * 3.2;
        const yaw = lerp(PI / 2 + 0.35, PI - 0.3, smooth(clamp(-k / 0.06, 0, 1)));
        ctx.place('me', [0.02, 0, z], { yaw });
        if (k < -0.02) me.pose('charge', tt, { speed: 1, ...extra });
        // left palm flat on the leaf beside my shoulder (not across my mouth), right fist clenched at my belly
        else me.pose('shove', tt, { hands: 'shoulder', intensity: 1, reachL: V(0.3, 1.05, 0.05), reachR: 'belly', ...extra });
      };
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b15' });
      pose(h.t, { faceCam: 1, cam: camPos });
      E.shoot(ctx, { pos: camPos, target: E.subjectPoint(ctx, 'me', 'face'), fov: 50, frame: [0.5, 0.3], push: 0.05, u,
        handheld: 0.06, dof: 0.35, focusTarget: me, part: 'face', light: false });
      if (!h.on) me.face('determined', ctx.t);
      // the door shudders in its frame (a few cm into the room and back), the strip does not flicker
      const k = h.t - hit;
      const shud = k > 0 ? 0.03 * Math.exp(-k * 9) * Math.abs(Math.sin(k * 55)) : 0;
      ctx.set.set('boxDoorOpen', shud);
      ctx.set.set('strip', 1);
      dustAfterH3(ctx, hit);
      E.lightOn(ctx, 'me', { ...SKIN_KEY, key: 1.3, keyDist: 0.55 });    // a tight key: the white leaf behind stays dim
      darkHall(ctx, { exposure: 0.68 });
    } },

  // ─── b16 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S36 (0.69 s) "It holds." — reaction close-up: I bounce off the door and slide down it to sitting, one ear cup
  // pushed back, ear to the wood. The hammering has stopped; dust hangs in the strip light.
  { name: 'A3 S36 slide down door', start: 'b16', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) {
      E.put(ctx, handleFur(), HANDLE);
      E.put(ctx, floorPuff(), [0.1, 0.05, 0.3]); ctx.store.floorPuff = floorPuff();
      E.put(ctx, handlePuff(), [HANDLE[0] + 0.05, HANDLE[1] - 0.05, 0.08]);
    },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      const bounce = 0.16 * Math.exp(-lt * 9) * Math.sin(Math.min(PI, lt * 18));
      ctx.place('me', [0.36, 0, 0.17 + bounce], { yaw: -0.05 });
      const s = smooth(clamp((lt - 0.06) / 0.45, 0, 1));
      me.pose('sitWall', lt, { u: s, knees: 'up', hands: 'floor', slump: 0.35, headYaw: -0.7 * s, headPitch: -0.12, cupBack: 'R' });
      me.face(lt < 0.25 ? 'shocked' : 'scared', ctx.t);
      E.closeUp(ctx, 'me', { angle: -0.5, elev: 6, size: 0.21, frame: [0.5, 0.3], u, dof: 0.45, handheld: 0.06, key: 0.3, rim: 1.0 });
      dustAfterH3(ctx, T(ctx, 'b15'));
      darkHall(ctx, { exposure: 0.8 });
    } },

  // S37 (1.03 s) "Then footsteps." — insert at floor level: the yellow strip under the box-room door; two sole-shaped
  // shadows step into it one after the other and stop (left foot on the heartbeat 44.80, right foot on the first
  // footfall thump 45.03; a small jolt on each footfall and on the second thump 45.20).
  // FINAL FIX: re-framed from just above the floor a little further back so the door (panels, the dust-furred handle,
  // the frame) fills the upper half and the hot strip sits mid-frame; the strip's own light rakes the boards and the
  // runner's near edge (lower third textured, not a black slab); focus on the strip.
  { name: 'A3 S37 strip feet insert', start: 's37', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0, stripFeet: null }, cast: [],
    setup(ctx) {
      E.put(ctx, soleShadows(), [0, 0, 0]); E.put(ctx, stripSpill(), [0, 0.016, 0]); E.put(ctx, stripGaps(), [0, 0, 0]);
      E.put(ctx, handleFur(), HANDLE);
      // the strip's light raking along the floor, aimed AWAY from the leaf (no hot spot on the door): grazes the board
      // seams, the pool and the runner's pile and near edge (the lower third has texture, not a black slab)
      const rake = new THREE.SpotLight('#ffb35c', 0, 3.2, 0.95, 0.7, 1.4); rake.position.set(0.0, 0.05, 0.03); rake.target.position.set(0.0, -0.25, 2.0);
      // the faint warm spill that reaches the door from the far end of the hall (the lantern glow through the glass)
      const fill = new THREE.SpotLight('#ffcf9a', 0, 6, 0.5, 0.9, 1.2); fill.position.set(0.25, 1.5, 3.2); fill.target.position.set(-0.1, 0.9, 0);
      // dust motes hanging in the strip light (still settling after H3)
      const motes = makeDust({ box: [1.3, 0.32, 0.7], count: 45, color: '#ffe2b0', size: 0.009, seed: 37, intensity: 0.6 });
      motes.root.position.set(0, 0.18, 0.35);
      ctx.store.s37 = { rake, fill, motes }; ctx.add(rake); ctx.add(rake.target); ctx.add(fill); ctx.add(fill.target); ctx.add(motes.root);
    },
    update(ctx, lt, u) {
      const t = ctx.t;
      // footfall jolts (pure function of t): a damped 1-cm drop on each plant / thump
      let jolt = 0;
      for (const [at, k] of [[44.80, 0.6], [45.03, 1], [45.20, 0.8]]) if (t >= at) jolt += k * Math.exp(-(t - at) * 26) * Math.sin((t - at) * 55);
      E.shoot(ctx, { pos: V(0.04, 0.4 - 0.006 * jolt, 2.2), target: V(0.0, 0.01, 0.0), fov: 80, frame: [0.5, 0.47], push: 0.03, u,
        dof: false, handheld: 0.015, drift: 0.003, light: false });
      E.focusOn(ctx, V(0.0, 0.02, 0.1), { aperture: 0.12 });
      ctx.set.set('strip', E.stripAt(ctx));
      const feet = s37Feet(t);
      stripGaps().userData.set(feet);
      stripSpill().material.opacity = 0.4 * E.stripAt(ctx);
      const S = ctx.set.strip;
      S.strip.material.uniforms.uK.value *= 0.8;
      S.pool.material.uniforms.uK.value *= 2.0;               // a strong warm pool on the boards: the sole shadows read in it
      S.light.intensity *= 0.06;                // (the kit point light 0.25 m off the leaf blows the door's bottom rail out)
      const L = ctx.store.s37; L.rake.intensity = 2.4 * E.stripAt(ctx); L.fill.intensity = 2.2; L.motes.update(t);
      soleShadows().userData.set(feet);
      darkHall(ctx, { exposure: 0.8 });
      E.lookFrame(ctx, { bloom: { strength: 0.08 } });
    } },

  // ─── b17 CLIMAX ──────────────────────────────────────────────────────────────────────────────────────────────────
  // S38 (1.27 s) "I back up the whole hallway." — the camera dollies back with me as I back away from the door, all the
  // way down the hall until my shoulders touch the front-door glass; the five lanterns glow behind my head through the
  // glass; 'determined'. (Shot from the box-room end: the strip is behind the camera, its warm light rakes my face.)
  { name: 'A3 S38 back up the hall', start: 'b17', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    update(ctx, lt, u) {
      const me = ctx.cast.me, dur = T(ctx, 'b18') - T(ctx, 'b17');
      const k = clamp(lt / dur, 0, 1);
      const z = lerp(4.2, 9.15, 1 - (1 - k) ** 1.6);
      ctx.place('me', [0.1, 0, z], { yaw: PI });
      me.pose('backUp', lt, { speed: 2.6, arms: 'low', headPitch: -0.05 });
      me.face('determined', ctx.t);
      const cz = z - lerp(3.4, 3.1, k);
      E.shoot(ctx, { pos: V(-0.3, 1.3, cz), target: E.subjectPoint(ctx, 'me', 'face'), fov: 50, frame: [0.5, 0.3], push: 0,
        handheld: 0.07, dof: 0.35, key: 0.55, rim: 1.2, light: false });
      E.lightOn(ctx, 'me', SKIN_KEY);                                    // polish r3: skin matches the episode
      darkHall(ctx);
    } },

  // ─── b18 the planned silence ─────────────────────────────────────────────────────────────────────────────────────
  // S39 (1.44 s, 50 % speed, locked off: no shake, no drift) "Then I run at it." — side-on tracking: my sneaker kicks
  // off the doormat and scatters the four pairs of shoes, then I sprint up the hall at the box-room door; the camera
  // booms from the shoes up to my face as the 'huss' face builds.
  { name: 'A3 S39 run slow-mo', start: 'b18', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0, shoes: false, manual: ['doormat'] }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.doormat, ctx.set.worldRoot); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, a = T(ctx, 'b18');
      const tw = slow(ctx, 'b18') - a;                                     // slow story time since b18
      const run = Math.max(0, tw - 0.04);
      const z = 9.5 - E.SPRINT_SPEED * 0.9 * run * smooth(clamp(run / 0.18, 0, 1));
      ctx.place('me', [-0.05, 0, z], { yaw: PI });
      // 3/4-front tracking (the 2.6 m hall is too narrow for a true side-on medium): the camera leads me up the hall at
      // my speed, low on the east side, looking back at me, the scattering shoes and the five glows at the front door
      const camPos = V(0.88, lerp(0.95, 1.2, smooth(lt / 1.44)), z - lerp(2.6, 2.05, smooth(lt / 1.44)));
      me.pose('sprint', a + tw, { speed: 0.9, lean: 0.38, faceCam: 0.35, cam: camPos });
      me.face(lt < 0.8 ? 'determined' : 'huss', ctx.t);
      ctx.props.doormat.userData.set(a + tw, { scatterAt: a + 0.06 });
      const tgt = E.subjectPoint(ctx, 'me', 'chest');
      E.shoot(ctx, { pos: camPos, target: tgt, fov: 56, frame: [0.5, lerp(0.47, 0.5, lt / 1.44)],
        push: 0, handheld: false, drift: 0, dof: 0.3, focusTarget: me, part: 'face', light: false });
      E.lightOn(ctx, 'me', SKIN_KEY);                                    // polish r3: skin matches the episode
      darkHall(ctx);
    } },

  // ─── b19 H4 (double): the door just opens ────────────────────────────────────────────────────────────────────────
  // The HUSS ritual (no music dip: audio) across two shots, cut on the second HUSS. Hoodie: rim only, stays black.
  // S40a (≈0.2 s) HUSS! #1 — low hero from the door's side: I launch shoulder-first, 'huss' strain, punch, slow-mo.
  { name: 'A3 S40a H4 launch', start: 'b19-0.05', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) { E.put(ctx, handleFur(), HANDLE); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b19', double: true });
      const st = h4State(ctx, h.t);
      ctx.set.set('boxDoorOpen', st.open); ctx.set.set('strip', 1 - st.open); ctx.set.set('boxRoomLight', 1);
      const camPos = V(0.98, 0.5, 0.3);
      ctx.place('me', [-0.15, 0, st.z], { yaw: PI });
      me.pose('charge', h.t, { speed: 1.2, faceCam: 0.7, cam: camPos });
      E.shoot(ctx, { pos: camPos, target: E.subjectPoint(ctx, 'me', 'chest'), fov: 74, frame: [0.48, 0.46], push: 0, handheld: 0.06, dof: 0.3,
        focusTarget: me, part: 'face', light: false });
      E.lightOn(ctx, 'me', { ...SKIN_KEY, key: 1.7, keyEl: 40 });       // polish r3: skin matches the episode (was dark orange)
      darkHall(ctx, { exposure: 0.8 });
      E.lookFrame(ctx, { bloom: { strength: 0.05, threshold: 0.97 } });   // no glowing eye catchlights
    } },

  // S40b (≈0.43 s) HUSS! #2 — LAST FIX: reversed onto the box-room side, low front 3/4: the door swings open toward
  // the lens an instant before my shoulder arrives — Dad (left, behind the swing) pulling it by the inside handle — and
  // I sail through into the warm yellow light with my 'huss' strain face square to camera under the stamp.
  { name: 'A3 S40b H4 door opens', start: 'b19.h1-0.03', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, room: 'box', cast: ['me', 'dad'],
    setup(ctx) { E.put(ctx, handleFur(), HANDLE); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, dad = ctx.cast.dad;
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b19', double: true });
      const st = h4State(ctx, h.t);
      ctx.set.set('boxDoorOpen', st.open); ctx.set.set('strip', 1 - st.open); ctx.set.set('boxRoomLight', 1);
      ctx.place('me', [-0.15, 0, st.z], { yaw: PI });
      if (st.k < -0.06) me.pose('charge', h.t, { speed: 1.2 });
      else me.pose('fly', h.t, { variant: 'shoulder', lift: 0.95 + 0.4 * clamp(st.k + 0.06, 0, 0.3) });
      // Dad just past the leaf's free edge (out of its sweep, on his way to being flattened behind it in S41), his right
      // hand on the inside handle as it swings open
      const leaf = ctx.set.parts.boxDoor; leaf.updateMatrixWorld(true);
      const handle = leaf.localToWorld(V(1.0, 1.3, -0.07));
      ctx.place('dad', [1.12, 0, -1.55], { yaw: -0.7 });
      dad.pose('idle', lt, { reachR: handle, reachL: 'chest', headYaw: 0.3, headPitch: 0.05 });
      dad.face('shocked', ctx.t);
      // the lens over the half-built crib's far rail (the payoff in the foreground): me bursting through, the swung leaf on the left with
      // Dad's hand on its inside handle; my face upper third, the stamp under it
      const face = E.subjectPoint(ctx, 'me', 'face');
      const camPos = V(-0.95, 1.38, -3.05);
      E.shoot(ctx, { pos: camPos, target: face.clone().lerp(handle, 0.4), fov: 68, frame: [0.5, 0.3], push: 0.05, u, handheld: 0.07, dof: 0.2,
        focusTarget: me, part: 'face', light: false, bounds: null });
      // the box room's warm work lamp on my face from the front, a cool hall rim behind; hoodie stays black
      E.lightOn(ctx, 'me', { ...SKIN_KEY, key: 1.3, rim: 0.9, keyColor: '#ffe2bf' });
      E.lookFrame(ctx, { bloom: { strength: 0.05, threshold: 0.97 } });
    } },
];

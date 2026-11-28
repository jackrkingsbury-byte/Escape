// ep30 ACT 3 — "Escalation and climax" (b13–b19, 36.29–48.56 s): midnight fridge silhouette + pickle insert, the
// hammering, the strip under the box-room door, the charge, H3 (it holds), footsteps, backing up the hall, the planned
// silence, the run, H4 (the door just opens).  Shots S29 … S40a/b (13 shots over 12.27 s; S40 is cut on the second HUSS).
// API: src/ep30/kit.js header + the foundation hand-over. Everything is a pure function of ctx.t / lt.
import * as E from './kit.js';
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
/** two hard foot shadows thrown forward onto the hall floor from the gap under the box-room door (S37): trapezoids that
 *  widen away from the door, one per kit.stripFeetAt foot; built once, deterministic */
let _feetSh = null;
function footShadows() {
  if (_feetSh) return _feetSh;
  const g = new THREE.Group(); g.name = 'footShadows';
  const mat = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });
  for (let k = 0; k < 2; k++) {
    const geo = new THREE.BufferGeometry();
    const L = 0.34, w0 = 0.5, w1 = 0.72;          // unit width scaled per foot; widens toward the viewer
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-w0 / 2, 0, 0, w0 / 2, 0, 0, w1 / 2, 0, L, -w0 / 2, 0, 0, w1 / 2, 0, L, -w1 / 2, 0, L]), 3));
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 5; m.visible = false; g.add(m);
  }
  g.userData.set = (feet) => { g.children.forEach((m, k) => { const f = feet && feet[k]; m.visible = !!f; if (f) { m.position.set(f.x, 0.006, 0.01); m.scale.set((f.w ?? 0.16) / 0.5, 1, 1); } }); };
  return (_feetSh = g);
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
  { name: 'A3 S29 POV creep', start: 'b13', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge', kitchenLight: 0.1 }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.pan); ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, yaw = 1.95;
      const d = 0.35 * E.WALK_SPEED * lt;
      ctx.place('me', [-0.75 + Math.sin(yaw) * d, 0, 7.15 + Math.cos(yaw) * d], { yaw });
      me.pose('walk', lt, { speed: 0.35 });
      // my eyes, looking at the glow in the arch; both hands placed in the lower corners of that view
      const eye = E.jointWorld(me, 'head', [0, 0.36, -0.26]);                   // back of the hidden head: hands sit in frame
      const tgt = V(4.3, 1.25, 5.6);                                             // the open fridge, through the arch
      const fwd = tgt.clone().sub(eye).normalize(), right = new THREE.Vector3().crossVectors(fwd, V(0, 1, 0)).normalize();
      const up = new THREE.Vector3().crossVectors(right, fwd).normalize();
      const bob = 0.02 * Math.sin(lt * 9);
      const hR = eye.clone().addScaledVector(fwd, 0.8).addScaledVector(right, 0.18).addScaledVector(up, -0.3 + bob);
      const hL = eye.clone().addScaledVector(fwd, 0.78).addScaledVector(right, -0.19).addScaledVector(up, -0.34 - bob);
      me.pose('walk', lt, { speed: 0.35, reachR: hR, reachL: hL });
      me.joints.head.visible = false;                                         // POV: my own head would fill the lens
      const pr = E.jointWorld(me, 'handR');
      E.holdProp(ctx, me, ctx.props.pan, { hand: 'handR', aim: pr.clone().addScaledVector(fwd, 0.25).addScaledVector(up, 0.9).addScaledVector(right, 0.12) });
      ctx.props.pan.rotateZ(PI / 2);                                           // the pan edge-on: a raised bat, not a black disc
      const pl = E.jointWorld(me, 'handL');
      ctx.props.torch.userData.aim(pl, pl.clone().addScaledVector(fwd, 3).addScaledVector(up, 0.4));      // the dead torch
      ctx.props.torch.userData.set(ctx.t, { on: 0, beam: 0 });
      const roll = 8 * PI / 180;
      E.shoot(ctx, { pos: eye, target: tgt, look: E.aimLook(eye, tgt, { fov: 66, frame: [0.5, 0.4], roll }), fov: 66, roll, push: 0,
        handheld: 0.05, drift: 0.015, dof: false, light: false });
      E.focusOn(ctx, tgt, { aperture: 0.35 });
      E.lookFrame(ctx, { exposure: 0.8 });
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
    camera(ctx, lt, u) { E.setupC(ctx, lt, u, { z: 7.3, x: 0.25, y: 1.3, fov: 46, push: 0.16 }); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      // critic fix: me SMALL and sharp on the right third, 3/4 back, ≈ 4 m down the corridor (no soft back over half
      // the frame); the hall dark, the hot strip the brightest thing
      ctx.place('me', [0.5, 0, 1.75], { yaw: PI + 0.35 });
      me.pose('idle', lt, { reachR: 'raised', headPitch: -0.02, headYaw: -0.25 });
      me.face('scared', ctx.t);
      holdPan(ctx, me, [-0.2, 0.75, 0.3]);
      E.setupC(ctx, lt, u, { z: 7.3, x: 0.25, y: 1.3, fov: 46, push: 0.16 });
      ctx.cam.punch(E.hammerTimes(ctx).slice(0, 3), ctx.t, 0.035, 0.12);
      // polish r3: a short whip (the first frames already land in the corridor, not on a dark kitchen wall), and I am the
      // readable subject: focus on me with a small aperture so the door + hot strip stay crisp behind me, a warm rim
      // from the strip side and a little key so my 3/4-back silhouette (headphones, pan) reads
      E.whipIn(ctx, { dur: 0.2, angle: 0.5, dir: 1 });
      E.focusOn(ctx, 'me', { aperture: 0.1 });
      E.lightOn(ctx, 'me', { key: 0.45, rim: 1.2, rimColor: '#ffcf8a' });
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

  // S37 (1.03 s) "Then footsteps." — macro insert at floor level: the yellow strip under the door; two foot-shaped
  // shadows walk into it and stop (world: stripFeet from 'feet'); my sneaker soft at the edge of frame.
  { name: 'A3 S37 strip feet insert', start: 's37', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: [],
    setup(ctx) { E.put(ctx, footShadows(), [0, 0, 0]); },
    update(ctx, lt, u) {
      // critic fix: the lens a little higher and closer, deep enough focus that the door reads as a door; strip + pool +
      // bloom cut so the sliver is a clean band, and the two feet (kit.stripFeetAt) throw HARD dark shadows forward
      // onto the floor as they slide in and stop
      // polish r3: lower and tilted down onto the runner — the strip sits high (≈ a quarter down), the warm pool, the
      // runner's pattern and the two foot shadows fill the frame; the door is only a thin band at the top, its bottom
      // rail grazed by a little strip light (no flat dark slab over half the frame)
      E.shoot(ctx, { pos: V(0.05, 0.22, 1.3), target: V(0.0, -0.06, 0.45), fov: 42, frame: [0.5, 0.5], push: 0.08, u,
        dof: false, handheld: 0.03, drift: 0.006, light: false });
      E.focusOn(ctx, V(0.0, 0.03, 0.15), { aperture: 0.25 });
      ctx.set.set('strip', E.stripAt(ctx));
      const S = ctx.set.strip;
      S.strip.material.uniforms.uK.value *= 0.5;
      S.pool.material.uniforms.uK.value *= 1.8;               // a strong warm pool on the boards: the foot shadows read in it
      S.light.intensity *= 0.07;                // (full, the point light 0.25 m off the leaf washed the door + floor white)
      footShadows().userData.set(E.stripFeetAt(ctx));
      darkHall(ctx, { exposure: 0.75 });
      E.lookFrame(ctx, { bloom: { strength: 0.06 } });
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

  // S40b (≈0.43 s) HUSS! #2 — from behind, low on the runner: the door swings open by itself an instant before my
  // shoulder arrives (Dad's hand on the inside handle) and I sail through into the warm yellow light of the box room.
  { name: 'A3 S40b H4 door opens', start: 'b19.h1-0.03', set: 'home', lighting: 'dark_practical', options: { practical: 'strip', kitchenLight: 0 }, cast: ['me'],
    setup(ctx) { E.put(ctx, handleFur(), HANDLE); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b19', double: true });
      const st = h4State(ctx, h.t);
      ctx.set.set('boxDoorOpen', st.open); ctx.set.set('strip', 1 - st.open); ctx.set.set('boxRoomLight', 1);
      ctx.place('me', [-0.15, 0, st.z], { yaw: PI });
      if (st.k < -0.06) me.pose('charge', h.t, { speed: 1.2 });
      else me.pose('fly', h.t, { variant: 'shoulder', lift: 0.95 + 0.4 * clamp(st.k + 0.06, 0, 0.3) });
      const camPos = V(0.45, 0.42, 2.75);
      E.shoot(ctx, { pos: camPos, target: V(-0.05, 1.25, 0.0), fov: 58, frame: [0.5, 0.4], push: 0.04, u, handheld: 0.07, dof: 0.2,
        focusTarget: me, part: 'chest', light: false });
      E.lightOn(ctx, 'me', { key: 0.15, rim: 1.3 });
    } },
];

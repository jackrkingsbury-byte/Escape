// ep31 ACT 3 — "The choice" (b13–b18, 35.08–47.88 s): S32–S42.
//   b13 H3:  S32 HUSS — I ram the mist behind the mattress (hussBeat single, from inside the storm, low)
//   b14:     S33 top-down 5 m: asleep on my face on the mattress, the gold tongue curls round my sneakers
//            S34 Pip ECU, terrified · S35 Dad drags me out by the ankles (low, tracking, the tongue shortens)
//   b15:     S36 low two-shot: I sit up, Mom takes my hood, Grandma my sleeve, Dad points at the door
//            S37 doormat insert up the doorframe: WAIT FOR PIP · S38 long lens across the mist: Pip on one leg
//   b16:     S39 my ECU, steady, no Dutch ("So I don't go in.") · S40 macro: my fist winds the washing line (silence)
//   b17 H4:  S41 HUSS HUSS — S05 mirrored (low on our line, from the EAST, I face the road), the chain behind me
//   b18:     S42 THE LONG HOLD — top-down tracking from 11 m, the whole circle slides across the road with me
// Everything is a pure function of time (stageStreet / world state from kit.js; per-shot overrides below).
import * as E from './kit.js';

const { V, GY, PY, PLACE, clamp, lerp, smooth, THREE } = E;
const PI = Math.PI;
const T = (ctx, a) => ctx.time(a);
const face = (ctx, id) => E.subjectPoint(ctx, id, 'face');
const DUTCH = 6;
/** S42: unit xz direction from me toward the lens (south-south-west: −x, +z; Pip's loop lands low, near centre) */
const S42_DIR = [Math.sin(-0.34), Math.cos(-0.34)];                                   // the escalation roll (S28 → S38); S39 on: level

// ── act-local props (built once, lazily; static geometry, positioned per frame) ────────────────────────────────
let SCUFFS = null;
/** three scuffed sneaker prints on the tarmac behind me (S33) */
function scuffs() {
  if (SCUFFS) return SCUFFS;
  SCUFFS = new THREE.Group(); SCUFFS.name = 'ep31:act3:scuffs';
  const m = new THREE.MeshStandardMaterial({ color: '#1c1b22', roughness: 1, transparent: true, opacity: 0.8, depthWrite: false });
  const g = new THREE.CircleGeometry(0.5, 16); g.rotateX(-PI / 2);
  [[0.36, 17.78, 0.1], [0.58, 18.22, -0.08], [0.44, 18.62, 0.12]].forEach(([x, z, r], i) => {
    const s = new THREE.Mesh(g, m); s.scale.set(0.12, 1, 0.27); s.rotation.y = r;
    s.position.set(x, E.groundY(x, z) + 0.03 + i * 0.001, z); s.renderOrder = 2; SCUFFS.add(s);
  });
  return SCUFFS;
}
let SLIPPER = null;
/** one coral slipper left behind on our path (S42: the mist takes it) */
function slipper() {
  if (SLIPPER) return SLIPPER;
  SLIPPER = new THREE.Group(); SLIPPER.name = 'ep31:act3:slipper';
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.035, 0.26), new THREE.MeshStandardMaterial({ color: '#f3d9cf', roughness: 0.9 }));
  sole.position.y = 0.018; sole.castShadow = true; SLIPPER.add(sole);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.14), new THREE.MeshStandardMaterial({ color: '#ff7a6b', roughness: 0.75 }));
  top.position.set(0, 0.06, 0.05); top.castShadow = true; SLIPPER.add(top);
  return SLIPPER;
}

// ── me lying face down (lieFront: the root is my HIPS, meAt gives my FEET; the mattress lifts me 0.14 m) ─────────
const HIP = 0.95;
function placeLying(ctx, s) {
  const [fx, , fz] = s.pos, hz = fz + HIP;
  const mz = PLACE.mattressRoad[1];
  const onMat = clamp((hz - (mz - 1.05)) / 0.45, 0, 1) * (hz < mz + 1.1 ? 1 : 0);
  ctx.place('me', [fx, E.groundY(fx, hz) + 0.14 * onMat, hz], { yaw: s.yaw });
  return { fx, fz, hz };
}

/** the washing line through my LEFT fist (S40) or both fists (S41): [post B, the cord on the road at my feet,
 *  fist, Pip's waist (canonical, she is off screen)] */
function cordThrough(ctx, hand, { slack = [0.6, 0.15, 0.02] } = {}) {
  const wl = E.washingLineAt(ctx, ctx.t), cord = ctx.set.world.cord;
  const pts = wl.pts.map((p) => V(...p));
  const last = pts[pts.length - 1];
  const feet = V(hand.x + 0.05, E.groundY(hand.x, hand.z - 0.35) + 0.02, hand.z - 0.35);
  cord.userData.set(ctx.t, { pts: [pts[0], feet, hand, last], slack });
}

export const shots = [
  // ── b13 H3 ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // S32: HUSS ritual (cut on the hit, medium-close low hero, 'huss' face, punch, ramped slow-mo, stamp from the
  // captions). From inside the storm, off my right front: I ram the mattress into the mist with my shoulder; the
  // stretched gold tongue strains after my heels, a stride short.
  { name: 'S32 H3 ram the mist', start: 'b13-0.04', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 1, cardK: 0.3, curtainK: 0.45 },
    cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me;
      const h = E.hussBeat(ctx, t, { beat: 'b13' });
      const fall = T(ctx, E.EV.fall);
      const s = E.meAt(ctx, Math.min(h.t, fall - 0.03));
      ctx.place('me', s.pos, { yaw: s.yaw });
      me.pose('shove', h.t - T(ctx, 'b13-0.04'), { hands: 'both', headYaw: 0.75, headPitch: -0.1 });
      me.face('huss', t);
      E.holdMattress(ctx, { t: Math.min(h.t, fall - 0.07) });
      { const mat = ctx.set.world.mattress; mat.position.x += Math.sin(s.yaw) * 0.14; mat.position.z += Math.cos(s.yaw) * 0.14; }   // palms ON it, not through it
      const r = me.root.position, a = s.yaw + 1.7;
      E.shoot(ctx, { pos: V(r.x + 3.3 * Math.sin(a), r.y + 0.4, r.z + 3.3 * Math.cos(a)), target: face(ctx, 'me'), fov: 50, frame: [0.5, 0.3], push: 0.05, u, handheld: 0.08, dutch: -DUTCH, dof: 0.3, focusTarget: me, key: 0.4, rim: 0.7 });
      // H3 FAILS on screen: the mattress presses a dent into a standing wall of mist; tongues of it fold round both
      // edges of the mattress and close in behind me
      { const m = ctx.set.world.mattress.position, wrap = smooth(clamp((t - T(ctx, 'b13')) / 0.5, 0, 1));
        ctx.set.storm.setNear([
          { a: [m.x - 2.6, m.z + 0.25], b: [m.x + 2.6, m.z + 0.25], dir: [0, 1], depth: 2.6, count: 40, h: [0.9, 1.5], w: [0.6, 1.2], y: [0.6, 1.7], k: 0.92, nearA: 1.3, nearB: 2.6, carve: 0.25, seed: 33 },
          { a: [m.x - 0.95, m.z + 0.15], b: [m.x - 0.75, m.z - 0.5 * wrap], dir: [-1, 0], depth: 0.4, count: 7, h: [0.6, 1.0], w: [0.35, 0.6], y: [0.5, 1.4], seed: 34 },
          { a: [m.x + 0.75, m.z + 0.15], b: [m.x + 0.95, m.z - 0.5 * wrap], dir: [1, 0], depth: 0.4, count: 7, h: [0.6, 1.0], w: [0.35, 0.6], y: [0.5, 1.4], seed: 35 },
          { a: [m.x - 1.4, m.z - 0.9 * wrap], b: [m.x + 1.4, m.z - 0.9 * wrap], dir: [0, -1], depth: 0.8, count: 8, h: [0.3, 0.7], w: [0.5, 0.8], y: [0.1, 0.8], seed: 36 },
        ]); }
      E.blockingCheck(ctx, ['me']);
    } },

  // ── b14 ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S33 ('3 steps in, I'm asleep on my face.'): top-down from 5 m inside the storm: a black hoodie face down on the
  // blue stripes, three scuffs behind me; the gold tongue creeps the last stride and curls round my two sneakers.
  { name: 'S33 asleep top-down', start: 'b14-0.06', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5, ringWidth: 0.1, moteK: 1.4 },
    cast: ['me', 'postman', 'pigeon'],
    setup(ctx) { ctx.add(scuffs()); },
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const s = E.meAt(ctx);
      const { fx, fz } = placeLying(ctx, s);
      ctx.cast.me.pose('lieFront', ctx.t, { arms: 'out', headYaw: -0.9 });
      ctx.cast.me.face('sleepy', ctx.t);
      const head = E.jointWorld(ctx.cast.me, 'head');
      // lower + tighter: me and the mattress fill ≈ half the frame, the gold tongue crawling in from the top of frame
      // over the last stride to curl round my sneakers; the white centre line and drifting motes in the mist
      E.shoot(ctx, { pos: V(fx + 0.75, GY + 3.5, fz + 2.0), target: V(fx - 0.05, GY + 0.1, fz + 0.45), fov: 56, frame: [0.5, 0.46], push: 0.06, u, handheld: 0.03, drift: 0.04, dof: 0.12, focusTarget: ctx.cast.me, key: 0.4, rim: 0.5 });
    } },

  // S34 (across the pause and 'My dad'): extreme close-up of Pip across the road: 'terrified', cheek to the post,
  // the cat squashed against her chest.
  { name: 'S34 Pip ECU terrified', start: 's34', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5 },
    cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pip = ctx.cast.pip;
      const s = E.pipAt(ctx);
      pip.pose('crouch', lt, { depth: 0.3, hands: 'none', reachL: s.params.reachL, reachR: s.params.reachR, headYaw: 0.8, headPitch: -0.08, tremble: true });
      E.limp(pip, 'legL', t, { swing: 0.05, seed: 2 });
      pip.face('terrified', t);
      E.stageCat(ctx); ctx.cast.cat.face('scared', t);
      E.ecu(ctx, 'pip', { angle: 0.85, elev: 4, u, dutch: DUTCH, handheld: 0.06, key: 0.85, rim: 1.1 });
      E.blockingCheck(ctx, ['pip']);
    } },

  // S35 ('drags me out by the ankles.'): low, in the road off our west side, tracking north with us: Dad walks
  // backward on our gold tongue holding my ankles, I slide along the tarmac face down, cheek squashed, out of the mist;
  // the tongue shortens under his feet and snaps flat into the kerb line; my eyes pop open as my head clears it.
  { name: 'S35 Dad drags me out', start: 's35', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.55 },
    cast: ['me', 'dad'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me, s = E.meAt(ctx);
      const { fx, fz, hz } = placeLying(ctx, s);
      me.pose('lieFront', t, { arms: 'side', headYaw: -0.9, arch: 0.1 });
      me.face(s.face, t);
      const dad = ctx.cast.dad, ds = E.dadAt(ctx);
      dad.pose('drag', t, { ...ds.params, reachL: E.jointWorld(me, 'footL', [0, 0.04, 0]), reachR: E.jointWorld(me, 'footR', [0, 0.04, 0]) });
      dad.face('determined', t);
      E.shoot(ctx, { pos: V(fx - 1.2, GY + 0.85, hz + 2.6), target: face(ctx, 'dad'), fov: 54, frame: [0.45, 0.26], push: 0.03, u, handheld: 0.08, dutch: DUTCH, dof: 0.18, focusTarget: dad, key: 0.85, rim: 1.1 });
      E.blockingCheck(ctx, ['dad']);
    } },

  // ── b15 ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S36 ('If I go in,'): low two-shot at the kerb, from the road side looking up at the house: I sit up groggy
  // ('sleepy' → 'determined'); Mom takes my hood again, Grandma June my sleeve; Dad points at the door with both hands.
  { name: 'S36 sit up, hood + sleeve', start: 'b15', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5 },
    cast: ['me', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me, s = E.meAt(ctx);
      const look = smooth(clamp((lt - 0.25) / 0.3, 0, 1));
      const st = smooth(clamp((ctx.t - (T(ctx, 'b15') + 0.42)) / 0.35, 0, 1));
      me.poseMix('sitWall', t, { ...E.meAt(ctx, T(ctx, 'b15')).params, headPitch: lerp(0.15, 0.55, look) }, 'idle', lt, { headPitch: 0.5, reachL: 'side', reachR: 'side' }, st);
      me.face(lt < 0.35 ? 'sleepy' : 'determined', t);
      // Dad just behind Mom, facing the door, pointing at it with both hands, looking back over his shoulder at me
      ctx.place('dad', [0.05, E.groundY(0.05, 15.3), 15.3], { yaw: PI + 0.35 });
      ctx.cast.dad.pose('point', lt, { reachL: 'point', headYaw: 0.85 }); ctx.cast.dad.face('angry', t);
      const p = me.root.position;
      E.shoot(ctx, { pos: V(-1.75, GY + 1.0, 19.45), target: face(ctx, 'me').lerp(face(ctx, 'mom'), 0.4), fov: 52, frame: [0.6, 0.36], push: 0.05, u, handheld: 0.08, dutch: DUTCH, dof: 0.2, focusTarget: me, key: 0.85, rim: 1.1 });
      E.blockingCheck(ctx, ['me', 'mom', 'grandma']);
    } },

  // S37 ('our circle shuts,'): from our doormat, low, looking up the white doorframe: sharp, Pip's yellow crayon note
  // WAIT FOR PIP (Dad's 30 strokes softer above it); warm hall light; our gold line drawing in along the porch.
  { name: 'S37 doormat up the doorframe', start: 's37', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5 },
    cast: [],
    update(ctx, lt, u) {
      const [bx, by, bz] = PLACE.doorframe;
      const note = V(bx, by + 1.0, bz + 0.02);
      E.shoot(ctx, { pos: V(0.78, PY + 0.26, 10.95), target: note, fov: 46, frame: [0.6, 0.4], push: 0.06, u, handheld: 0.04, dutch: DUTCH, dof: 0.6, focusTarget: note, light: false });
    } },

  // S38 ('and she's out there all night, alone.'): long lens across the mist from our side: Pip on one leg with both
  // arms round the bare lamp post, in a ring barely wider than a doormat: tarmac, kerb, drain, the cat's tail.
  { name: 'S38 long lens Pip alone', start: 's38', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.22, haloK: 0.1, ringLightK: 0.3 },
    cast: ['pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.pip.face(lt > 0.9 ? 'crying' : 'scared', t);
      // from the north-EAST (her face turned three-quarters to us round the post), through a thin veil: the dark street
      // behind her, lit only by the sodium pool of her lamp and her own small gold line
      E.shoot(ctx, { pos: V(3.7, GY + 1.25, 20.4), target: face(ctx, 'pip'), fov: 15, frame: [0.5, 0.28], push: 0.08, u, handheld: 0.06, dutch: DUTCH, dof: 0.35, focusTarget: ctx.cast.pip, key: 0.32, rim: 0.5 });
      E.lookFrame(ctx, { exposure: 0.8, vignette: 0.42, grade: { contrast: 1.12 } });
    } },

  // ── b16 ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S39 ('So I don't go in.'): extreme close-up of my face, completely steady (no Dutch, no shake): 'determined', eyes
  // coming up from the line to the road; Mom's fist on my hood at the edge of frame.
  { name: "S39 my ECU don't", start: 'b16', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 },
    cast: ['me', 'mom'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me;
      const up = smooth(clamp((lt - 0.2) / 0.45, 0, 1));
      me.pose('idle', lt, { headPitch: lerp(0.42, -0.04, up), reachL: 'side', reachR: 'side' });
      me.face('determined', t);
      E.ecu(ctx, 'me', { angle: 0.32, elev: 2, u, handheld: false, push: 0.03, key: 0.9, rim: 1.1 });
    } },

  // S40 (in the silence): macro at the kerb: my left fist closes on the washing line where it lies across our gold
  // line and winds it twice round my knuckles; it comes up taut toward Pip.
  { name: 'S40 fist winds the line', start: 's40', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 },
    cast: ['me', 'mom'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me, p = me.root.position;
      const grab = smooth(clamp(lt / 0.12, 0, 1)), wind = clamp((lt - 0.12) / 0.3, 0, 1);
      const ang = wind * 2 * 2 * PI;
      const hand = V(p.x - 0.12 + 0.035 * Math.sin(ang), p.y + lerp(0.12, 0.3, grab) + 0.035 * Math.cos(ang) * wind, p.z + 0.42);
      me.pose('crouch', lt, { depth: 0.55, hands: 'none', reachL: hand, reachR: 'side', headPitch: 0.6 });
      me.face('determined', t);
      cordThrough(ctx, E.jointWorld(me, 'handL'), { slack: [0.6, 0.05, lerp(0.3, 0.02, wind)] });
      E.insert(ctx, E.jointWorld(me, 'handL'), { point: E.jointWorld(me, 'handL'), size: 0.42, fill: 0.5, angle: PI / 2 + 0.25, elev: 14, fov: 26, frame: [0.46, 0.36], u, dof: 0.8, track: 0.04, key: 0.9, rim: 1.1, lightTarget: me });
    } },

  // ── b17 H4 ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // S41: the HUSS ritual (no music dip: the score slams back in). S05 mirrored: low on our gold line, but from the
  // EAST and I face the road: I lean out over the washing line hauling hand over hand toward Pip; Mom on my hood,
  // Grandma on Mom's belt, Dad on Grandma's cord are towed after me; on the 2nd HUSS my sneaker lands OUTSIDE where
  // the line was and the line steps with it. Gold up-light from the line.
  { name: 'S41 H4 haul the circle', start: 'b17-0.04', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 },
    cast: ['me', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me;
      const h = E.hussBeat(ctx, t, { beat: 'b17', double: true });
      const s = E.meAt(ctx, h.t);
      ctx.place('me', s.pos, { yaw: 0 });
      const g = E.groundY(s.pos[0], s.pos[2]);
      const k = (h.t - T(ctx, 'b17-0.04')) * 3.2, hh = Math.sin(k * PI) * 0.12;      // hand over hand
      me.pose('drag', h.t - T(ctx, 'b17-0.04'), { behind: true, speed: 2.2, low: 0.25,
        reachR: V(s.pos[0] + 0.05, g + 1.0 + hh, s.pos[2] + 0.62), reachL: V(s.pos[0] - 0.02, g + 0.95 - hh, s.pos[2] + 0.38), headPitch: -0.35 });
      me.face('huss', t);
      for (const [id, k2] of [['mom', 1], ['grandma', 2], ['dad', 3]]) {
        const c = E.chainAt(ctx, h.t, k2);
        ctx.place(id, c.pos, { yaw: c.yaw });
        // Mom's fists on the BOTTOM of my hood (shoulder blades), arms below her face so it reads
        const params = id === 'mom' ? { ...c.params, reachR: E.jointWorld(me, 'torso', [0.1, 0.3, -0.2]), reachL: E.jointWorld(me, 'torso', [-0.1, 0.28, -0.2]) } : c.params;
        ctx.cast[id].pose('walk', h.t * 1.0, params); ctx.cast[id].face(c.face, t);
      }
      const hands = E.jointWorld(me, 'handR').lerp(E.jointWorld(me, 'handL'), 0.5);
      cordThrough(ctx, hands, { slack: [0.6, 0.12, 0.02] });
      // from the ROAD side, three-quarter front and low (like S19): my strain face high in frame, the chain (Mom,
      // Grandma, Dad) stacked in depth behind me toward our door, my sneaker stepping over the line in the lower third
      const r = me.root.position, a = 0.88;
      E.shoot(ctx, { pos: V(r.x + 3.4 * Math.sin(a), r.y + 0.42, r.z + 3.4 * Math.cos(a)), target: face(ctx, 'me'), fov: 56, frame: [0.36, 0.33], push: 0.04, u, handheld: 0.08, dof: 0.22, focusTarget: me, key: 0.4, rim: 0.6 });
      E.ringGlowOn(ctx, 'me', 0.6);
      E.blockingCheck(ctx, ['me', 'mom']);
    } },

  // ── b18 ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S42 THE LONG HOLD (the whole line, ≈ 3.6 s, no cuts): top-down tracking from 11 m, moving south with me: the
  // black hoodie hauls itself along the white washing line; the gold ring slides with me at walking pace; inside it
  // Mom, Grandma, Dad, the cat lady and the mattress man (who grabs his mattress back) shuffle to keep up; the ring
  // slides over the sleeping postman (he does not wake); a pillow and a slipper are left behind for the mist.
  { name: 'S42 the long hold top-down', start: 'b18', ...E.LIT.night,
    // the mist is cleared in a soft column round me (shifted toward the lens) so I stay crisp and clearly INSIDE the
    // gold line while the storm keeps standing round the rest of the ring
    options: { ...E.LIT.night.options, stormK: 0.8, haloK: 0.12,
      hole: (ctx, t) => { const s = E.meAt(ctx, t), [px, pz] = PLACE.pipHug;
        return [[s.pos[0] + S42_DIR[0] * 0.55, s.pos[2] + S42_DIR[1] * 0.55, 1.15, 0.55], [px + S42_DIR[0] * 0.5, pz + S42_DIR[1] * 0.5, 0.95, 0.5]]; } },
    cast: ['me', 'mom', 'grandma', 'dad', 'catLady', 'mattressMan', 'postman', 'pigeon', 'pip', 'cat'],
    setup(ctx) { ctx.add(ctx.props.pillow); ctx.add(ctx.props.catBasket); ctx.add(slipper()); },
    update(ctx, lt, u) {
      const t = ctx.t;
      // stageStreet stages Pip as in S38: koala on the post (hugPost, limp left leg, the cat squashed under her arm)
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me, s = E.meAt(ctx);
      const g = E.groundY(s.pos[0], s.pos[2]);
      const ph = t * 2.2 * 3.2, hh = Math.sin(ph * PI) * 0.12;
      me.pose('drag', t, { behind: true, speed: 2.2, low: 0.25,
        reachR: V(s.pos[0] + 0.05, g + 1.0 + hh, s.pos[2] + 0.62), reachL: V(s.pos[0] - 0.02, g + 0.95 - hh, s.pos[2] + 0.38), headPitch: -0.35 });
      ctx.cast.pip.face('scared', t);
      // the shufflers part round the sleeping postman like round a bollard
      const pm = PLACE.postman;
      for (const id of ['catLady', 'mattressMan', 'dad', 'grandma', 'mom']) {
        const r = ctx.cast[id].root.position, dx = r.x - pm[0], dz = r.z - pm[1], d = Math.hypot(dx, dz);
        if (d < 0.75) { const k = (0.75 - d) / 0.75, nx = d > 1e-3 ? dx / d : 1; ctx.cast[id].root.position.x += nx * k * 0.6; }
      }
      E.holdMattress(ctx);
      E.driveWashingLine(ctx);                        // the cord runs fists → Pip's waist (she is in the shot now)
      const cl = ctx.cast.catLady; E.holdProp(ctx, cl, ctx.props.catBasket, { hand: 'handL', off: [0, -0.32, 0] }); ctx.props.catBasket.rotation.set(0, E.worldYaw(cl) + PI / 2, 0);
      // left behind: a pillow on the pavement and a slipper on our path (the ring's back edge sweeps past them)
      ctx.props.pillow.position.set(-1.05, E.groundY(-1.05, 16.9) + 0.06, 16.9); ctx.props.pillow.rotation.set(0, 0.5, 0);
      SLIPPER.position.set(0.55, E.groundY(0.55, 14.6), 14.6); SLIPPER.rotation.set(0, 2.4, 0);
      // tracking crane from the SOUTH-WEST, ≈ 50° down, aimed AT me (a smooth point on my track, not my bobbing
      // head): my head at y ≈ 0.42, above the caption band; the hoodie, shoulders and both fists on the cord read;
      // the family + the chain stacked behind me (upper frame); Pip's small loop round the lamp post slides up
      // from the bottom edge as we close in (the destination, in frame from ≈ 46.6 s)
      const aim = V(s.pos[0], g + 1.05, s.pos[2] - 0.15);
      const el = 50 * PI / 180, D = 7.6;
      const pos = V(aim.x + S42_DIR[0] * D * Math.cos(el), aim.y + D * Math.sin(el), aim.z + S42_DIR[1] * D * Math.cos(el));
      E.shoot(ctx, { pos, target: aim, fov: 54, frame: [0.5, 0.40], push: 0.04, u, handheld: 0.02, drift: 0.04, dof: 0.08, focusTarget: me, key: 0.4, rim: 0.7 });
      E.lookFrame(ctx, { bloom: { strength: 0.06, threshold: 1.0 } });
      E.blockingCheck(ctx, ['me', 'mom']);
    } },
];

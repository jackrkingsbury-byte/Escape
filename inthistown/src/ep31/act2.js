// ep31 ACT 2 — "The rescue fails, the turn" (b06–b12, 19.40–35.08 s): S16–S31.
//   b06 FIXES: S16 I throw (low hero, peg bag lasso) · S17 she catches (insert) · S18 she ties it on, I pull (POV)
//   b07 H2:    S19 HUSS (low hero from the road side, hussBeat single)
//   b08:       S20 jerked → hugs the post (low, NE) · S21 across the road (high, behind the post) · S22 the slipper
//              slides into the storm and falls asleep (macro) · S23 my fault (close-up, hands to the headphones)
//   b09:       S24 my eyes (ECU, gold glints) · S25 her line stopped at her slipper (macro, leaf, hanging motes)
//              · S26 everyone frozen on the steps (low, my sneakers on the still line)
//   b10:       S27 SETUP G, the god shot (cut on flip; lamps tick on)
//   b11:       S28 one-point up the path at the doorway, night, Dutch 6 · S29 Mom drags me by the hood (heel height;
//              rack focus to Pip hopping with her ring)
//   b12:       S30 I snatch the mattress at the gate · S31 whip → low tracking sprint, the tongue of gold
// Everything is a pure function of time (stageStreet / world state from kit.js; per-shot overrides below).
import * as E from './kit.js';

const { V, GY, PY, PLACE, clamp, lerp, smooth, THREE } = E;
const PI = Math.PI;
const T = (ctx, a) => ctx.time(a);
const prog = (ctx, a, b) => clamp((ctx.t - T(ctx, a)) / (T(ctx, b) - T(ctx, a)), 0, 1);
const face = (ctx, id) => E.subjectPoint(ctx, id, 'face');
const Q = () => new THREE.Quaternion();
const DUTCH = 6;                                   // the escalation roll (S28 →)

// ── helpers ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** aim a limb (legL/legR/armL/armR) straight at a world point (rest direction −Y), child joint straightened */
function aimLimb(ch, joint, target, { bend = 0.06 } = {}) {
  ch.root.updateMatrixWorld(true);
  const j = ch.joints[joint]; if (!j) return;
  const o = j.getWorldPosition(V());
  const dir = target.clone().sub(o); if (dir.lengthSq() < 1e-8) return; dir.normalize();
  const yawQ = Q(); ch.root.getWorldQuaternion(yawQ);
  const want = Q().setFromUnitVectors(V(0, -1, 0), dir).multiply(yawQ);
  const pq = Q(); j.parent.getWorldQuaternion(pq);
  j.quaternion.copy(pq.invert().multiply(want));
  const c = { legL: 'shinL', legR: 'shinR', armL: 'foreArmL', armR: 'foreArmR' }[joint];
  if (ch.joints[c]) ch.joints[c].quaternion.setFromEuler(new THREE.Euler(joint.startsWith('leg') ? bend : -bend, 0, 0));
  const f = { legL: 'footL', legR: 'footR' }[joint];
  if (f && ch.joints[f]) ch.joints[f].quaternion.setFromEuler(new THREE.Euler(0.35, 0, 0));
}
/** where a limb's end (foot/hand) currently is */
const endOf = (ch, joint) => E.jointWorld(ch, { legL: 'footL', legR: 'footR', armL: 'handL', armR: 'handR' }[joint]);

/** a dry leaf (S25), built once */
let LEAF = null;
function leaf() {
  if (LEAF) return LEAF;
  const s = new THREE.Shape();
  s.moveTo(0, -0.07); s.quadraticCurveTo(0.05, -0.02, 0.0, 0.07); s.quadraticCurveTo(-0.05, -0.02, 0, -0.07);
  const g = new THREE.ShapeGeometry(s, 6); g.rotateX(-PI / 2);
  const m = new THREE.MeshStandardMaterial({ color: '#b8642c', roughness: 0.85, side: THREE.DoubleSide });
  LEAF = new THREE.Group(); LEAF.name = 'ep31:act2:leaf';
  const blade = new THREE.Mesh(g, m); blade.castShadow = true; blade.rotation.z = 0.12; LEAF.add(blade);
  const vein = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.003, 0.13), new THREE.MeshStandardMaterial({ color: '#7a3d18', roughness: 0.9 }));
  vein.position.y = 0.002; LEAF.add(vein);
  return LEAF;
}

/** my peg-bag lasso (S16): the bag orbits above my head, released at EV.throw moving south */
function lasso(ctx, t) {
  const me = ctx.cast.me;
  const head = E.jointWorld(me, 'handR').add(V(0, 0.12, 0));                      // orbit round my raised fist
  const thr = T(ctx, E.EV.throw), w = 2 * PI / 0.42;
  const th = w * (t - thr);                                       // th 0 = east side, moving south (release)
  const R = 0.55;
  const orbit = (a) => V(head.x + R * Math.cos(a), head.y + 0.08 * Math.sin(a), head.z + R * Math.sin(a));
  if (t < thr) return { bag: orbit(th), released: false };
  const rel = orbit(0), wl = E.washingLineAt(ctx, t);
  const k = smooth(clamp((t - thr) / 0.22, 0, 1));
  const ballistic = rel.clone().add(V(0, 2.2 * (t - thr), 4.2 * (t - thr)));
  return { bag: ballistic.lerp(V(...wl.bag), k), released: true };
}

/** the doorway crowd for S28 (overrides: the mattress man waits on the porch; Mom comes down the left of the path) */
function stageDoorway(ctx) {
  const t = ctx.t, lt = ctx.lt;
  ctx.place('mattressMan', [-0.95, E.groundY(-0.95, 10.62), 10.62], { yaw: 0.15 });
  ctx.cast.mattressMan.pose('point', lt, { reachL: 'up' }); ctx.cast.mattressMan.face('angry', t);
  const mz = lerp(13.0, 15.2, smooth(prog(ctx, 'b11', 's29')));
  ctx.place('mom', [-0.85, E.groundY(-0.85, mz), mz], { yaw: 0.15 });
  ctx.cast.mom.pose('walk', t, { speed: 1.9, reachR: 'point' }); ctx.cast.mom.face('angry', t);
}

// ── the shots ───────────────────────────────────────────────────────────────────────────────────────────────────
export const shots = [
  // S16 — 'I throw her': low hero at the near kerb from the road side; the striped peg bag whirls once round my head
  // on the washing line and flies out across the road into the mist (lens just inside the mist: stormK)
  { name: 'S16 throw low hero', start: 'b06', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.42, manual: ['line'] },
    cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me;
      // right fist up over my head whirling the bag, then flung after it at the road
      const released = t >= T(ctx, E.EV.throw);
      me.pose('idle', lt, { reachR: 'up', reachL: 'side', headPitch: -0.12, lookAt: released ? V(1.0, GY + 1.2, 26.6) : null });
      me.face('determined', t);
      const L0 = lasso(ctx, t);
      // the cord: post B → my left fist (the coil) → right fist → the bag (world() would cut the bag; we draw it)
      const W = ctx.set.world, wl = E.washingLineAt(ctx, t);
      const fistR = E.jointWorld(me, 'handR'), fistL = E.jointWorld(me, 'handL');
      const pB = V(...wl.pts[0]);
      W.cord.userData.set(t, { pts: [pB, fistL, fistR, L0.bag], slack: [0.4, 0.15, L0.released ? 0.03 : 0.0] });
      W.sheet.userData.set(t, { fallen: wl.sheetFallen, sway: 0.05 });
      W.pegBag.visible = true; W.pegBag.position.copy(L0.bag); W.pegBag.rotation.set(0.3 * Math.sin(t * 9), t * 6, 0);
      E.shoot(ctx, { pos: V(-1.45, GY + 0.45, 20.55), target: face(ctx, 'me'), fov: 50, frame: [0.55, 0.34], push: 0.08, u, handheld: 0.07, dof: 0.35, key: 0.6, rim: 1.0 });
      E.blockingCheck(ctx, ['me']);
    } },

  // S17 — 'the washing line.': insert on the far pavement — the peg bag drops out of the mist and Pip catches it
  // against her chest with her one free hand, the cat squashed under the other arm
  { name: 'S17 catch insert', start: 's17', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.45 },
    cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pip = ctx.cast.pip;
      const c = T(ctx, E.EV.catch);
      const catchPt = V(1.08, GY + 0.98, 26.36), chest = V(1.04, GY + 0.8, 26.44);
      const k = smooth(clamp((t - c) / 0.22, 0, 1));
      const reachR = t < c ? V(1.12, GY + 0.92 + 0.08 * smooth(clamp((t - c + 0.12) / 0.12, 0, 1)), 26.3) : catchPt.clone().lerp(chest, k);
      pip.pose('idle', lt, { reachR, reachL: 'chest', headPitch: t < c ? -0.35 : 0.1 });
      pip.face(t < c + 0.05 ? 'scared' : 'shocked', t);
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      const W = ctx.set.world;
      if (t >= c) { W.pegBag.visible = true; W.pegBag.position.copy(E.jointWorld(pip, 'handR', [0, -0.02, -0.05])); W.pegBag.rotation.set(0.2, 0.4, 0); }
      E.shoot(ctx, { pos: V(1.78, GY + 1.5, 25.2), target: chest.clone().add(V(0, 0.12, 0)), fov: 32, frame: [0.5, 0.46], push: 0.05, u, handheld: 0.06, dof: 0.8, key: 0.8, rim: 1.0 });
    } },

  // S18 — 'Then she ties it on, and I pull': POV with my fists on the cord; across the mist Pip loops it round her
  // waist and holds up a shaking thumb; I pull; the POV tips down to my sneakers on the gold line (bulged round them)
  { name: 'S18 POV tie + pull', start: 's18', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.5, cardK: 0.15, sheetK: 0.15 },
    cast: ['me', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me, pip = ctx.cast.pip;
      const gy0 = E.groundY(0.25, 18.25);
      const pull = smooth(clamp((t - T(ctx, E.EV.pull)) / 0.18, 0, 1));
      const tug = 0.03 * Math.sin(t * 23) * (1 - pull);
      // fists up in front of my eyes on the cord, raised toward her along the line (polish 1: the long lens needs them
      // high, or the POV loses its sleeves): black sleeves + two gripping fists soft in the bottom of frame
      me.pose('idle', lt, { reachL: 'side', reachR: 'side', headPitch: 0.1 });
      const eye0 = E.jointWorld(me, 'head', [0, 0.3, -0.08]);
      me.pose('idle', lt, {
        reachR: V(eye0.x + 0.15, eye0.y - lerp(0.3, 0.34, pull) + tug, eye0.z + lerp(0.8, 0.62, pull)),
        reachL: V(eye0.x - 0.05, eye0.y - lerp(0.34, 0.38, pull) + tug, eye0.z + lerp(0.76, 0.58, pull)), headPitch: 0.1 });
      // Pip: holds the bag → loops the line round her waist (two turns) → one shaking thumb up, high beside her face
      const tie = T(ctx, E.EV.tie), tied = T(ctx, 'b06.w11');
      const pp = pip.root.position;
      if (t < tie) { pip.pose('idle', lt, { reachR: 'chest', reachL: 'chest' }); const W = ctx.set.world; W.pegBag.visible = true; W.pegBag.position.copy(E.jointWorld(pip, 'handR', [0, -0.02, -0.06])); }
      else if (t < tied) {
        const a = (t - tie) * 2 * PI / 0.29;
        const w = (s) => V(pp.x + 0.2 * Math.sin(a + s), pp.y + 0.6, pp.z + 0.18 * Math.cos(a + s) - 0.02);
        pip.pose('idle', lt, { reachR: w(0), reachL: w(PI), headPitch: 0.3 });
      } else pip.pose('idle', lt, { reachR: V(pp.x + 0.34, pp.y + 1.32 + 0.025 * Math.sin(t * 31), pp.z - 0.26), reachL: V(pp.x - 0.1, pp.y + 0.6, pp.z - 0.16), headPitch: -0.05 });
      pip.face(t < tied ? 'scared' : 'determined', t);
      E.stageCat(ctx);
      // the line: thicker + a touch of glow so it reads across 8 m of mist on a phone (default every other shot)
      E.driveWashingLine(ctx, { radius: 0.02, glow: 0.35 });
      // the double loop round her waist: two turns of the same cord (S18 only), wound on while she ties
      {
        const W = ctx.set.world, wr = W.waistLoops;
        const k = smooth(clamp((t - tie) / Math.max(0.05, tied - tie), 0, 1));
        if (wr && k > 0) {
          wr.visible = true; const hp = E.jointWorld(pip, 'hips', [0, 0.05, 0]);
          wr.position.copy(hp); wr.rotation.set(0, E.worldYaw(pip), 0); wr.scale.setScalar(0.4 + 0.6 * k);
        } else if (wr) wr.visible = false;
      }
      // POV: my eyes (head hidden) → Pip, long lens (fov 24: she fills ≈ 35 % of the frame height). On the pull the
      // POV YANKS: the lens jolts back and dips as I lean into the line (polish 1: a tip-down to my sneakers from
      // behind my head only ever showed the back of my own fists, so the sneakers + bulged line stay S19's job)
      me.joints.head.visible = false;
      const pullT = T(ctx, E.EV.pull), yank = smooth(clamp((t - pullT) / 0.12, 0, 1));
      const kick = Math.max(0, 1 - Math.abs((t - pullT - 0.06) / 0.07));
      const eye = E.jointWorld(me, 'head', [0, 0.36 + 0.03 * yank, -0.5 - 0.04 * yank]);
      const at = V(pp.x, pp.y + 0.62 + 0.1 * yank, pp.z);
      E.shoot(ctx, { pos: eye, target: at, fov: 24 + 2 * yank, frame: [0.5, 0.34], push: 0, u, handheld: 0.06 + 0.25 * kick, drift: 0.012, dof: false, light: false, focus: at });
      const tip = 0;
      if (tip < 0.5) E.focusOn(ctx, 'pip', { part: 'chest', aperture: 0.35 }); else E.focusOn(ctx, 'me', { part: 'feet', aperture: 0.4 });
      E.lightOn(ctx, 'pip', { key: 0.85, rim: 0.8, keyColor: '#ffd2a0', rimColor: '#ffb070' });
      // the road between us is still storm, but with a LANE open along the line: two veils either side of it (near fade
      // from 1.5 m), Pip clear in the gap, the washing line running down the middle of it
      ctx.set.storm.setNear([
        { a: [-3.4, 20.0], b: [-1.1, 20.0], dir: [0, 1], depth: 5.0, count: 22, h: [0.7, 1.3], w: [0.5, 0.9], y: [0.5, 1.6], k: 0.3, nearA: 1.5, nearB: 2.6, carve: 0.3, seed: 18 },
        { a: [2.7, 20.0], b: [4.6, 20.0], dir: [0, 1], depth: 5.0, count: 22, h: [0.7, 1.3], w: [0.5, 0.9], y: [0.5, 1.6], seed: 20 },
        { a: [-2.2, 19.4], b: [3.2, 19.4], dir: [0, 1], depth: 5.0, count: 12, h: [0.12, 0.22], w: [0.6, 1.0], y: [0.03, 0.2], seed: 19 },
      ]);
    } },

  // S19 — H2 'HUSS!': low hero from the road side, looking back at me through the edge of the mist; I lean back and
  // haul the line hand over hand, the cord taut across the frame into the storm
  { name: 'S19 H2 huss', start: 'b07-0.04', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.22, curtainK: 0.15 },
    cast: ['me', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me;
      me.face('huss', t);
      const h = E.hussBeat(ctx, t, { beat: 'b07' });
      me.pose('haul', h.t - T(ctx, 'b07-0.04'), { gripY: 0.82, gripZ: 0.6, headPitch: -0.2 });   // fists at chest height: never across my eyes
      E.driveWashingLine(ctx);
      { const cord = ctx.set.world.cord, wl = E.washingLineAt(ctx, t);
        const hands = E.jointWorld(me, 'handR').lerp(E.jointWorld(me, 'handL'), 0.5);
        const waist = E.jointWorld(ctx.cast.pip, 'hips', [0, 0.05, -0.12]);
        cord.userData.set(t, { pts: [V(1.6, E.groundY(1.6, 17.6) + 0.02, 17.6), V(0.7, E.groundY(0.7, 18.0) + 0.02, 18.0), hands, waist], slack: [0.05, 0.3, 0.01] }); }
      { const r = ctx.cast.me.root.position, a = -0.6; E.shoot(ctx, { pos: V(r.x + 2.9 * Math.sin(a), r.y + 0.55, r.z + 2.9 * Math.cos(a)), target: E.jointWorld(ctx.cast.me, 'torso', [0, 0.25, 0]), fov: 46, frame: [0.5, 0.45], u, push: 0.05, handheld: 0.07, dof: 0.3, focusTarget: ctx.cast.me, key: 0.55, rim: 0.35 }); }
      E.blockingCheck(ctx, ['me']);
    } },

  // S20 — 'but Pip's too scared': low, inside the edge of her shrinking ring: the line snaps taut and jerks her a step
  // toward the mist; she drops and throws both arms round the lamp post, the cat squashed in between
  { name: 'S20 jerked to the post', start: 'b08', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.5 },
    cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pip = ctx.cast.pip;
      const s = E.pipAt(ctx, t);
      if (s.phase === 'hugPost') { pip.pose('crouch', lt, { depth: 0.45, hands: 'none', reachL: V(PLACE.post[0] - 0.02, GY + 0.66, PLACE.post[1] - 0.12), reachR: V(PLACE.post[0] - 0.02, GY + 0.58, PLACE.post[1] + 0.1), headYaw: 0.75, tremble: true }); }
      pip.face(t > T(ctx, 'b08') + 0.3 ? 'terrified' : 'scared', t);
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(2.3, GY + 0.62, 25.62), target: face(ctx, 'pip'), fov: 42, frame: [0.48, 0.3], push: 0.06, u, handheld: 0.07, dof: 0.4, key: 0.85, rim: 1.0 });
      E.blockingCheck(ctx, ['pip']);
    } },

  // S21 — 'to let go of the lamp post.': high angle from behind the lamp post, across the road at me: Pip wrapped
  // round the post like a koala in the foreground, 7 m of mist, the line taut past the sleeping postman, me hauling
  { name: 'S21 across high', start: 's21', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.85, cardK: 0.22 },
    cast: ['me', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me;
      me.pose('haul', lt, { gripY: 1.0, gripZ: 0.66, headPitch: -0.25 }); me.face('huss', t);
      ctx.cast.pip.face('terrified', t);
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(0.85, GY + 2.6, 28.8), target: face(ctx, 'me'), fov: 52, frame: [0.45, 0.25], push: 0.04, u, handheld: 0.06, dof: 0.12, focusTarget: ctx.cast.pip, key: 0.5, rim: 0.6, lightTarget: 'pip' });
      // 7 m of storm between us: I am a ghost hauling on the far kerb, the line vanishing into it
      ctx.set.storm.setNear({ a: [-2.5, 19.2], b: [3.5, 19.2], dir: [0, 1], depth: 5.2, count: 40, h: [0.8, 1.4], w: [0.8, 1.3], y: [0.5, 1.8], k: 0.2, nearA: 2.5, nearB: 4.5, carve: 0.3, seed: 21 });
    } },

  // S22 — 'One foot slides into the storm and falls asleep.': macro at the edge of her ring: her left slipper skids
  // over the gold line into the mist, her little line stretching after it like elastic; the cord goes slack, she drags
  // the leg back in and it hangs limp, the slipper dangling off sleeping toes
  { name: 'S22 slipper macro', start: 's22', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 1, sheetK: 0.6, cardK: 0.25, curtainK: 0.55, haloK: 0.1, ringLightK: 0.3 },
    cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pip = ctx.cast.pip;
      const s = E.pipAt(ctx, t);
      const hx = PLACE.pipHug[0], hz = PLACE.pipHug[1];
      const hug = (dz) => ({ depth: 0.55, hands: 'none', reachL: V(PLACE.post[0] - 0.04, GY + 0.6, PLACE.post[1] - 0.1), reachR: V(PLACE.post[0] - 0.04, GY + 0.52, PLACE.post[1] + 0.08), headYaw: 0.8, tremble: true });
      if (s.phase === 'legOut' && s.legOut > 0.005) {
        // the left leg straight out to the canonical foot point; the body slides north until the drawn slipper IS at
        // that point (the ring field lags behind the canonical point, so the slipper must really be there)
        let pz = hz - 0.32 * smooth(s.legOut);
        for (let i = 0; i < 3; i++) {
          ctx.place('pip', [hx - 0.03, E.groundY(hx, pz) - 0.06 * s.legOut, pz], { yaw: PI / 2 });
          pip.pose('crouch', lt, hug());
          aimLimb(pip, 'legL', s.footL.clone().add(V(0, 0.05, 0)));
          const err = endOf(pip, 'legL').z - s.footL.z;
          pz = clamp(pz - err, hz - 0.62, hz);
        }
        if (s.legAsleep) E.limp(pip, 'legL', t, { amount: 0.4, swing: 0.05, seed: 2 });
      }
      pip.face(t < T(ctx, E.EV.legAsleep) ? 'terrified' : 'crying', t);
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      // ground mist + a low wall standing right outside her line (north of it), so the slipper goes INTO pale mist
      { const r = E.ringsAt(ctx), edge = r.her.cz - r.her.r;
        ctx.set.storm.setNear({ a: [-0.5, edge - 0.04], b: [2.6, edge - 0.04], dir: [0, -1], depth: 1.1, count: 56, h: [0.08, 0.24], w: [0.25, 0.55], y: [0.02, 0.26], k: 0.75, nearA: 0.45, nearB: 1.1, carve: 0.12, seed: 22 }); }
      // the lens: low, just NORTH-WEST of the slipper in the storm (its near fade lets a lens this close see through),
      // looking east along her line with the dusk sun behind us (never into it: the sun glare whites the frame): her
      // line runs into depth on the right (her side), the slipper skids out left of it into the ground mist
      const back = smooth(clamp((t - T(ctx, E.EV.slack)) / 0.6, 0, 1));
      const foot = endOf(pip, 'legL');
      const tgt = V(0.95, GY + lerp(0.1, 0.2, back), lerp(clamp(foot.z - 0.12, 25.8, 26.3), 26.15, back));   // pans with the slipper
      E.shoot(ctx, { pos: V(lerp(-0.9, -0.85, back), GY + lerp(0.5, 0.6, back), lerp(25.15, 25.4, back)), target: tgt, fov: 44, frame: [0.5, 0.47], push: 0.04, u, handheld: 0.04, dof: 0.3, light: false });
      E.focusOn(ctx, V(0.9, GY + 0.1, lerp(25.65, 26.2, back)), { aperture: 0.3 });
    } },

  // S23 — 'My fault.': close on my face at the kerb as the cord drops out of my fists: shocked, then sad, both hands
  // going up to my headphones
  { name: 'S23 my fault close', start: 's23', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.42 },
    cast: ['me'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me;
      const up = smooth(clamp((lt - 0.12) / 0.3, 0, 1));
      const gy0 = E.groundY(0.25, 18.25);
      me.pose('idle', lt, { reachR: up > 0.5 ? 'ear' : V(0.4, gy0 + 1.1 + 0.3 * up, 18.55), reachL: up > 0.5 ? 'ear' : V(0.1, gy0 + 1.05 + 0.3 * up, 18.5), headPitch: lerp(-0.05, 0.12, up) });
      me.face(lt < 0.3 ? 'shocked' : 'sad', t);
      E.driveWashingLine(ctx);
      E.closeUp(ctx, 'me', { size: 0.3, angle: 0.45, elev: 2, fov: 40, frame: [0.5, 0.3], u, push: 0.07, handheld: 0.06, dof: 0.5, key: 0.9, rim: 1.1 });
    } },

  // S24 — 'That's when I see it.': extreme close-up of my eyes, squint then wide, a thin gold line in each pupil
  { name: 'S24 eyes ECU', start: 'b09', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.4 },
    cast: ['me'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me;
      me.pose('idle', lt, { headPitch: 0.18, reachL: 'side', reachR: 'side' });
      me.face(lt < 0.38 ? 'squint' : 'shocked', t, { glints: 3, glintColor: '#ffd36a' });
      E.ecu(ctx, 'me', { size: 0.68, angle: 0.08, elev: -6, fov: 34, frame: [0.5, 0.36], u, push: 0.05, handheld: 0.05, dof: 0.7, key: 0.95, rim: 1.0 });
    } },

  // S25 — 'Both circles have': macro at Pip's ring: the gold line stopped dead against her planted slipper, bent round
  // the toe; a dry leaf it was pushing sits half across it; the motes hang in the air
  { name: 'S25 line stops macro', start: 's25', ...E.LIT.mid,
    cast: ['pip', 'cat'],
    setup(ctx) { ctx.add(leaf()); },
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pip = ctx.cast.pip;
      // her one good (right) slipper braced out north onto the line (the line's bulge sits there: kit ringsAt)
      const toe = V(PLACE.pipHug[0] - 0.12, GY + 0.06, 26.2);
      ctx.place('pip', [PLACE.pipHug[0] - 0.04, E.groundY(...PLACE.pipHug), 26.62], { yaw: PI / 2 });
      pip.pose('crouch', lt, { depth: 0.4, hands: 'none', reachL: V(PLACE.post[0] - 0.04, GY + 0.66, PLACE.post[1] - 0.12), reachR: V(PLACE.post[0] - 0.04, GY + 0.58, PLACE.post[1] + 0.08), headYaw: 0.75 });
      aimLimb(pip, 'legR', toe.clone().add(V(0.04, 0.02, 0.1)));
      E.limp(pip, 'legL', t, { swing: 0.04, seed: 2 });
      pip.face('scared', t);
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      const lf = leaf(); lf.position.set(0.66, E.groundY(0.66, 26.26) + 0.022, 26.27); lf.rotation.set(0, 0.7, 0);
      E.shoot(ctx, { pos: V(0.05, GY + 0.5, 25.25), target: V(toe.x - 0.08, GY + 0.08, 26.16), fov: 28, frame: [0.5, 0.5], push: 0.04, u, handheld: 0.04, dof: 0.85, key: 0.6, rim: 0.9, lightTarget: 'pip' });
    } },

  // S26 — 'stopped shrinking.': low at my sneakers on the still line, looking back up our path: everyone on the porch
  // steps frozen mid-shuffle, staring down at it; the light starts to fall (dusk → night)
  { name: 'S26 frozen on the steps', start: 's26', ...E.LIT.mid, options: { ...E.LIT.mid.options, stormK: 0.45 },
    cast: ['me', 'mom', 'dad', 'grandma', 'catLady', 'mattressMan'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.holdMattress(ctx);
      const freeze = (id, x, z, yaw, params, fc = 'shocked') => {
        ctx.place(id, [x, E.groundY(x, z), z], { yaw }); ctx.cast[id].pose('idle', 0.42, { headPitch: 0.4, ...params }); ctx.cast[id].face(fc, t);
      };
      freeze('mom', -0.5, 12.5, 0.1, { reachL: 'mouth', reachR: 'chest' });
      freeze('dad', 0.45, 12.35, 0.0, { reachL: 'head', reachR: 'side' });
      freeze('grandma', -0.35, 11.0, 0.15, { reachL: 'chest', reachR: 'chest' }, 'scared');
      freeze('catLady', 0.55, 11.2, -0.15, { reachL: 'mouth' }, 'scared');
      freeze('mattressMan', -1.25, 11.45, 0.3, { reachL: 'up', reachR: 'up' });
      E.holdMattress(ctx);
      const me = ctx.cast.me;
      me.pose('idle', lt, { reachL: 'side', reachR: 'side', headYaw: 0.25 });
      me.face('shocked', t);
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(1.0, E.groundY(1.0, 20.2) + 0.42, 20.2), target: V(0.0, PY + 1.6, 12.3), fov: 54, frame: [0.48, 0.36], push: 0.05, u, handheld: 0.05, dof: 0.18, focusTarget: ctx.cast.dad, lightTarget: 'dad', key: 0.6, rim: 0.8 });
    } },

  // S27 — SETUP G (its only use): the god shot from 30 m on 'They're waiting.': two still gold loops in a still storm;
  // the lamps tick on, Pip's last
  { name: 'S27 setupG god shot', start: 'flip', ...E.LIT.mid, options: { ...E.LIT.mid.options, ringWidth: 0.13 },
    cast: ['me', 'pip', 'cat', 'postman', 'pigeon', 'mom', 'dad', 'grandma', 'catLady', 'mattressMan'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx); E.holdMattress(ctx);
      E.driveWashingLine(ctx);
      E.setupG(ctx, lt, u);
    } },

  // S28 — 'Everyone yells, get inside.': night, Dutch 6: one-point from the gate end of the path straight up to the
  // open, backlit front door — Grandma June, the cat lady, the mattress man packed round it, Dad on the top step, Mom
  // already coming down at me; my hood + headphones in the bottom corner, back to camera
  { name: 'S28 doorway one-point', start: 'b11', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5 },
    cast: ['me', 'grandma', 'catLady', 'mattressMan', 'dad', 'mom'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      stageDoorway(ctx);
      E.holdMattress(ctx);
      ctx.place('dad', [0.42, E.groundY(0.42, 12.3), 12.3], { yaw: 0.05 });
      ctx.cast.dad.pose('point', lt, { reachL: 'up' }); ctx.cast.dad.face('angry', t);
      // me: turned round to face them (feet where they are)
      const ms = E.meAt(ctx);
      ctx.place('me', ms.pos, { yaw: PI - 0.15 });
      ctx.cast.me.pose('idle', lt, { reachL: 'side', reachR: 'side', headPitch: -0.05 });
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(-0.12, GY + 2.55, 21.6), target: V(0.0, PY + 1.45, 10.3), fov: 36, frame: [0.5, 0.38], push: 0.06, u, handheld: 0.08, dof: 0.16, dutch: DUTCH, focusTarget: ctx.cast.dad, lightTarget: 'dad', key: 0.75, rim: 1.0 });
    } },

  // S29 — 'Mom grabs my hood.' (the clue, picture only): heel height on our path looking toward the road; Mom's
  // slippers backing at the lens, my sneakers scraping after her, the gold line sliding round my heels like a lasso;
  // rack focus past my ankles to Pip hopping on her good leg, her little ring hopping with her slipper
  { name: 'S29 hood drag heel height', start: 's29', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45, curtainK: 0.3, ringWidth: 0.09 },
    cast: ['me', 'mom', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const ms = E.meAt(ctx);
      ctx.cast.me.face('angry', t);
      { const mo = ctx.cast.mom.root.position; ctx.place('mom', [mo.x - 0.45, mo.y, mo.z], { yaw: 0.55 });
        const hp = V(ms.pos[0], ms.pos[1], ms.pos[2]);
        ctx.cast.mom.pose('backUp', t, { speed: 1.0, reachR: hp.clone().add(V(-0.06, 1.86, -0.16)), reachL: hp.clone().add(V(0.1, 1.82, -0.2)) }); ctx.cast.mom.face('angry', t); }
      E.driveWashingLine(ctx);
      const ankles = V(ms.pos[0], ms.pos[1] + 0.1, ms.pos[2]);
      const pipPt = E.subjectPoint(ctx, 'pip', 'feet');
      // as scripted: heel height on our own path behind Mom, looking down the path at the road: Mom's slippers backing
      // at the lens, her fists on my hood at the top, my sneakers scraping after her with OUR line sliding round my
      // heels in the lower third; across the road, small through the mist, Pip hopping with her ring
      const ms3 = ms.pos;
      E.shoot(ctx, { pos: V(ms3[0] + 0.7, E.groundY(ms3[0], 16.5) + 0.28, 16.5), target: V(ms3[0], GY + 0.95, ms3[2]), fov: 72, frame: [0.46, 0.4], push: 0.03, u, handheld: 0.08, dutch: DUTCH, dof: false, light: false });
      E.focusPull(ctx, ankles, pipPt, smooth(clamp((lt - 0.45) / 0.35, 0, 1)), { aperture: 0.4 });
      E.lightOn(ctx, 'me', { key: 0.4, rim: 0.6 });
    } },

  // S30 — 'I grab a mattress,': medium at the gate: I duck out of Mom's fists and in the same move snatch the rolled
  // mattress off the tall neighbour's head (his hands left up, holding nothing); it unrolls in front of me like a shield
  { name: 'S30 snatch the mattress', start: 'b12', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 },
    cast: ['me', 'mom', 'mattressMan'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const me = ctx.cast.me, ms = E.meAt(ctx);
      const snatch = T(ctx, E.EV.snatch);
      const mm = ctx.cast.mattressMan;
      const mmHead = E.jointWorld(mm, 'head', [0, 0.8, 0]);
      const turn = t < snatch ? smooth(clamp((t - T(ctx, 'b12') - 0.12) / 0.3, 0, 1)) : 1 - smooth(clamp((t - snatch) / 0.3, 0, 1));
      ctx.place('me', ms.pos, { yaw: -0.95 * turn });
      const gy0 = ms.pos[1];
      if (t < T(ctx, 'b12') + 0.22) me.pose('crouch', lt, { depth: 0.55, hands: 'head' });
      else if (t < snatch) me.pose('idle', lt, { reachR: mmHead.clone().add(V(0.18, 0.05, 0)), reachL: mmHead.clone().add(V(-0.05, 0.05, 0.2)) });
      else {
        const k = smooth(clamp((t - snatch) / 0.3, 0, 1));
        const yaw = me.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);
        const cx = ms.pos[0] + fx * lerp(0.2, 0.42, k), cz = ms.pos[2] + fz * lerp(0.2, 0.42, k);
        me.pose('idle', lt, { reachR: V(cx - rx * 0.22, gy0 + lerp(1.75, 1.25, k), cz - rz * 0.22), reachL: V(cx + rx * 0.22, gy0 + lerp(1.75, 1.25, k), cz + rz * 0.22) });
      }
      me.face(t < snatch ? 'angry' : 'determined', t);
      E.holdMattress(ctx);
      E.shoot(ctx, { pos: V(-2.7, GY + 1.3, 20.5), target: V(-0.05, GY + 1.55, 17.3), fov: 46, frame: [0.5, 0.42], push: 0.06, u, handheld: 0.08, dutch: DUTCH, dof: 0.25, focusTarget: me, key: 0.9, rim: 1.1 });
      E.blockingCheck(ctx, ['me']);
    } },

  // S31 — whip, then 'and charge the storm.': the act-break whip into a low tracking shot beside my sneakers as I
  // sprint at the mist, the mattress out in front; the gold line comes off the kerb after my heels like elastic
  { name: 'S31 whip sprint tongue', start: 's31', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 1, cardK: 0.3, curtainK: 0.5 },
    cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx); E.dressPostman(ctx);
      const me = ctx.cast.me, ms = E.meAt(ctx);
      const running = ms.phase === 'sprint';
      if (running) me.pose('sprint', t, { speed: 0.7, reachR: [0.2, 0.25, 0.45], reachL: [-0.2, 0.25, 0.45] });
      else me.pose('idle', lt, { reachR: [0.2, 0.25, 0.45], reachL: [-0.2, 0.25, 0.45] });
      me.face('angry', t);
      E.holdMattress(ctx);
      E.driveWashingLine(ctx);
      const p = ms.pos;
      E.shoot(ctx, { pos: V(p[0] + 2.05, GY + 0.8, Math.max(16.6, p[2] - 1.6)), target: V(p[0], GY + 1.05, p[2] + 0.5), fov: 60, frame: [0.45, 0.45], push: 0, u, handheld: 0.08, dutch: DUTCH, dof: 0.3, focusTarget: me, key: 0.4, rim: 0.7 });
      E.whipIn(ctx, { dur: 0.3, angle: 0.75, dir: -1 });
      // the storm I charge: a pale wall standing in the road from the kerb out (lit lilac against the dark sky), the
      // postman a ghost inside it; ground mist rolling over the tarmac in front of my sneakers
      { const z0 = Math.max(18.75, p[2] + 0.9);
        ctx.set.storm.setNear([
          { a: [p[0] - 3.0, z0], b: [p[0] + 3.0, z0], dir: [0, 1], depth: 2.8, count: 44, h: [0.9, 1.6], w: [0.7, 1.3], y: [0.6, 1.8], k: 0.9, nearA: 1.6, nearB: 3.4, carve: 0.25, seed: 31 },
          { a: [p[0] - 2.5, z0 - 0.4], b: [p[0] + 2.5, z0 - 0.4], dir: [0, 1], depth: 2.5, count: 18, h: [0.15, 0.3], w: [0.5, 0.9], y: [0.05, 0.25], seed: 32 },
        ]); }
    } },
];

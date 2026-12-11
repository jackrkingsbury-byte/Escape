// ep31 ACT 1 — "Hook, promise, rule" (b01–b05, 0.0–19.24 s). 15 shots, average 1.28 s.
//   S01 setupR reach (frame 0) · S02 setupC crane, the tear · S03 doormat run-in · S04 my face over Dad · S05 H1 setupL
//   · S06 Dad wakes · S07 behind Pip · S08 Pip ECU "wait for me" · S09 sneakers at the kerb · S10 doorframe macro ·
//   S11 hopscotch top-down · S12 Pip "No door." · S13 OTS postman · S14 Dad on the top step · S15 letter + pigeon macro
// R_CAMERA is S01's `camera` so act 4's S53 can bookend it.
import * as E from './kit.js';

const { V, GY, PY, PLACE, clamp, lerp, smooth } = E;
const PI = Math.PI;

export const R_CAMERA = (ctx, lt, u) => E.setupR(ctx, lt, u, { subject: 'pip' });

const ramp = (t, a, d) => smooth(clamp((t - a) / d, 0, 1));
// Dad lies almost due south of me (into the road) from S04 to his wake in S06: from SETUP L's lens (west of me) he
// lies on the RIGHT of frame and my sneakers + the line bulging round them stay in view (the kit's SW diagonal hid them)
const DADDIR_H1 = [-0.18, 0.984];
/** world yaw of a character (root.rotation.y is an Euler component and lies for |yaw| > π/2) */
const yawOf = (ch) => { const v = new E.THREE.Vector3(0, 0, 1).applyQuaternion(ch.root.quaternion); return Math.atan2(v.x, v.z); };

/** S04 lens: rad off my facing (+ = toward my left/+X side), metres from the face, height vs the face, fov, how much of
 *  the head's screen tilt the roll takes out (1 = fully level) */
const S04_CAM = { side: 0.62, dist: 2.6, up: -0.3, fov: 36, level: 0.85 };
/** camera roll (rad) that stands character `ch`'s head upright on screen for a lens at `pos` aimed at `target` */
function levelRoll(ctx, ch, pos, target, fov) {
  ch.root.updateMatrixWorld(true);
  const base = ch.joints.head.getWorldPosition(new E.THREE.Vector3());
  const top = ch.joints.head.localToWorld(new E.THREE.Vector3(0, 0.3, 0));   // the neck → crown axis
  const look = E.aimLook(pos, target, { fov, frame: [0.5, 0.5], roll: 0 });
  const a = E.projectFrom(pos, look, fov, 0, base), b = E.projectFrom(pos, look, fov, 0, top);
  return Math.atan2(b[0] - a[0], -(b[1] - a[1]));   // screen tilt of the head's up axis (+ = top leans right; roll by MINUS this)
}

/** Dad lying on his back, head at my shins, on the H1 diagonal (S04 keeps the S05 geometry) */
function dadOnDiagonal(ctx, mePos, lt, { arms = 'up', headLift = 0.12 } = {}) {
  const yaw = E.yawTo(0, 0, DADDIR_H1[0], DADDIR_H1[1]);
  const hx = mePos[0] + DADDIR_H1[0] * 1.05, hz = mePos[2] + DADDIR_H1[1] * 1.05;
  ctx.place('dad', [hx, E.groundY(hx, hz), hz], { yaw });
  ctx.cast.dad.pose('lie', 0, { arms, headLift }); ctx.cast.dad.face('sleepy', ctx.t);
}

/** H1 staging (S05; act 4's flash S48 replays it): I haul Dad out by the armpits facing him (DADDIR_H1, almost due
 *  south), walking backward; tb = the (hussBeat-warped) body time, t = real time. → { pm, yaw, hx, hz } */
export function stageS05(ctx, tb, t = ctx.t) {
  const me = ctx.cast.me, dad = ctx.cast.dad;
  const tBody = Math.min(tb, E.T(ctx, 'b02') + 0.46);
  const pm = E.meAt(ctx, tBody);
  const yaw = E.yawTo(0, 0, DADDIR_H1[0], DADDIR_H1[1]);
  ctx.place('me', pm.pos, { yaw });
  me.pose('drag', tb - E.T(ctx, 'b02-0.04'), { speed: 1.4, low: 0.35, gripY: 0.55, gripZ: 0.55 });
  me.face('huss', t);
  // Dad lies 0.55 rad EAST of my facing (my hands in his armpits, his body swung out to my left): from the west lens he
  // trails off to the right of my legs, so both sneakers + the bulge in the line stay in view
  const dy = yaw + 1.0, hx = pm.pos[0] + Math.sin(dy) * 1.1, hz = pm.pos[2] + Math.cos(dy) * 1.1;
  const drop = ramp(t, E.T(ctx, 'b02.h1'), 0.12);
  if (dad && dad.root.parent) {
    ctx.place('dad', [hx, E.groundY(hx, hz) - 0.02 * drop, hz], { yaw: dy });
    dad.pose('lie', 0, { arms: 'up', headLift: 0.15 * (1 - drop) }); dad.face('sleepy', t);
  }
  return { pm, yaw, dadYaw: dy, hx, hz };
}
/** SETUP L from the THREE-QUARTER FRONT (south-west, 52° off my facing, the dusk sun behind the lens): 3 m out, the
 *  lens at hip height looking slightly down so Dad's body lies BELOW my sneakers instead of over them (a 0.28 m lens
 *  put him across my legs and under the HUSS! stamp), fov 58: strain face at ≈ 36 % height, both sneakers + the
 *  bulge in the line at ≈ 70 %. opts { dist, side (rad off my facing), up, fov, frameX } */
export function camH1(ctx, lt, u, pm, yaw, o = {}) {
  const a = yaw - (o.side ?? 0.7), d = o.dist ?? 3.4;
  const px = pm.pos[0] + Math.sin(a) * d, pz = pm.pos[2] + Math.cos(a) * d;
  const pos = V(px, E.groundY(px, pz) + (o.up ?? 0.7), pz);
  const tgt = E.subjectPoint(ctx, 'me', 'face').lerp(E.subjectPoint(ctx, 'me', 'feet'), 0.5);
  return E.shoot(ctx, { pos, target: tgt, fov: o.fov ?? 52, frame: [o.frameX ?? 0.44, 0.54], push: o.push ?? 0.05, u, handheld: 0.05, dof: false, light: false, seed: 17 });
}

export const shots = [
  // ── b01 HOOK ───────────────────────────────────────────────────────────────────────────────────────────────────
  // S01 (0 → s02): SETUP R, the reach. Pip crying under the lamp at the end of the closing corridor, my arm out to her,
  // my left fist on Dad's wrist (cuff bottom-left). Bubble WAIT FOR ME! from the timeline (bub1 → s02).
  { name: 'S01 setupR reach', start: 0, ...E.LIT.dusk, cast: ['me', 'pip', 'dad', 'cat'],
    camera: R_CAMERA,
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      ctx.cast.me.pose('idle', lt, E.REACH.meS01); ctx.cast.me.face('scared', ctx.t);
      { const sp = E.pipAt(ctx); ctx.place('pip', [sp.pos[0] - 0.24, sp.pos[1], sp.pos[2]], { yaw: sp.yaw }); }   // the post beside her head, not out of it
      ctx.cast.pip.pose('idle', lt, { ...E.REACH.pipS01, reachR: E.REACH.pipS01.reachR.clone().add(V(-0.24, 0, 0)) }); ctx.cast.pip.face('crying', ctx.t, { glints: 4 });
      E.stageCat(ctx);
      R_CAMERA(ctx, lt, u);                 // no whipIn on frame 0 (the hook frame must read); S02 whips in instead
      E.focusOn(ctx, 'pip', { aperture: 0.55 });
      E.lightOn(ctx, 'pip', { key: 0.7, rim: 0.8 });
    } },

  // S02 (s02 → s03): SETUP C, the crane from Pip's side; the loop tears in two at 'tear' (1.567), settled by 2.0.
  { name: 'S02 setupC tear', start: 's02', ...E.LIT.dusk,
    options: { ...E.LIT.dusk.options, ringWidth: 0.14, haloK: 0.32, curtainK: 0.4, cardK: 0.6, sheetK: 1.4, ringLightK: 0.2, region: [-12, 18.7, 12, 23.5, 0.4] },
    cast: ['me', 'pip', 'dad', 'cat', 'postman', 'grandma', 'mom', 'catLady', 'mattressMan'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', reachR: 'out', headYaw: 0.6, headPitch: -0.5 }); ctx.cast.pip.face('crying', ctx.t);
      E.stageCat(ctx);
      // the crane slid 5 m west of the post axis (the post's projection falls beside Pip, not across her) and aimed so HER loop is
      // closed inside the frame; mist only on the road band between the loops (region), both loops clear
      E.shoot(ctx, { pos: V(-5.6, GY + 14.4, 35.0), target: V(1.1, GY, 22.6), fov: 57, frame: [0.53, 0.54], push: 0.05, u, handheld: 0.04, drift: 0.05, dof: false, light: false, seed: 23 });
      E.whipIn(ctx, { dur: 0.26, angle: 0.55, shake: 0.9 });
      E.focusOn(ctx, 'pip', { aperture: 0.1 });
      E.lightOn(ctx, 'pip', { key: 0.35, rim: 0.35 });
    } },

  // S03 (s03 → s04): low from our doormat out of the open door down the path: Grandma June charges at the lens with
  // her hot-water bottle and a sleeping bag; Mom at the doorway edge waving at the road; small at the far end of the
  // path, my black hoodie at the kerb, back to the house, the one figure not coming.
  { name: 'S03 doormat run-in', start: 's03', ...E.LIT.dusk, cast: ['me', 'dad', 'mom', 'grandma', 'postman'],
    setup(ctx) { ctx.add(ctx.props.hotWater); ctx.add(ctx.props.sleepingBags[3]); ctx.add(ctx.props.sleepingBags[1]); ctx.add(ctx.props.sleepingBags[4]); },
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const t = ctx.t, P = ctx.props;
      // Grandma veers to camera-left as she reaches the door (she runs PAST the lens, never through it)
      const gs = E.grandmaAt(ctx), veer = -0.75 * smooth(clamp((16.4 - gs.pos[2]) / 3.0, 0, 1));   // veers early: my black figure shows between the runners from the cut
      const g = ctx.cast.grandma;
      ctx.place('grandma', [gs.pos[0] + veer, gs.pos[1], gs.pos[2]], { yaw: gs.yaw + 0.12 * smooth(clamp((16.4 - gs.pos[2]) / 3.0, 0, 1)) });
      g.pose('sprint', t, { speed: 1.0, reachR: 'chest', reachL: 'chest' }); g.face('scared', t);
      E.holdProp(ctx, g, P.hotWater, { hand: 'handR', off: [0, 0.02, 0.05] }); P.hotWater.rotation.set(0.3, gs.yaw, 0.2);
      E.holdProp(ctx, g, P.sleepingBags[3], { hand: 'handL', off: [-0.05, -0.05, 0.05] }); P.sleepingBags[3].rotation.set(0, gs.yaw + PI / 2, 0.3);
      // Mom on the path below the steps (frame left), her back to us, waving both arms at the road
      ctx.place('mom', [1.05, E.groundY(1.05, 14.1), 14.1], { yaw: -0.15 });
      ctx.cast.mom.pose('cheer', t, { speed: 1.8 }); ctx.cast.mom.face('scared', t);
      // sleeping bags already dropped on the porch by the first ones in
      P.sleepingBags[1].position.set(-0.55, PY + 0.02, 12.0); P.sleepingBags[1].rotation.set(0, 0.6, 0);
      P.sleepingBags[4].position.set(1.05, PY + 0.02, 11.4); P.sleepingBags[4].rotation.set(0, -0.3, 0);
      // me at the kerb, back to the house, facing the road
      ctx.cast.me.face('determined', t);
      // tilted up (the doormat/planks ≤ a quarter of the frame): houses + trees opposite fill the top
      E.shoot(ctx, { pos: V(0.32, PY + 0.55, 9.95), target: V(0.25, GY + 1.5, 18.2), fov: 50, frame: [0.5, 0.56], push: 0.05, u, handheld: 0.07, dof: 0.12, light: false, seed: 41 });
      E.focusOn(ctx, 'grandma', { aperture: 0.18 });
      E.lightOn(ctx, 'grandma', { key: 0.6, rim: 1.0 });
    } },

  // S04 (s04 → b02): close on my face as I look back over my shoulder at the road, 'scared' turning 'determined';
  // Dad's sleeping face lolling at the bottom of the frame. Camera south-south-west, low; our gate + house behind me.
  { name: 'S04 my face over Dad', start: 's04', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.5 }, cast: ['me', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx, { except: ['dad'] });
      const t = ctx.t, me = ctx.cast.me, s = E.meAt(ctx);
      const yaw = E.yawTo(0, 0, DADDIR_H1[0], DADDIR_H1[1]);
      ctx.place('me', s.pos, { yaw });
      // polish 1: a LOW 3/4 close-up from DAD'S side (south, in front of me), looking up and north so our porch, its
      // bunting + string lights and the fence sit behind my head instead of sky and road; the camera rolls with my head
      // so the eyes stay near level (the old west side-on lens saw the drag lean as a face lying on its side)
      const P0 = { speed: 0.4, low: 0.16, gripY: 0.55, gripZ: 0.55 };
      me.pose('drag', 0.15, P0);
      dadOnDiagonal(ctx, s.pos, lt, { headLift: 0.05 });
      const f0 = E.subjectPoint(ctx, 'me', 'face');
      const ca = yaw + S04_CAM.side, cd = S04_CAM.dist;
      const cpos = V(f0.x + Math.sin(ca) * cd, f0.y + S04_CAM.up, f0.z + Math.cos(ca) * cd);
      me.pose('drag', 0.15, { ...P0, faceCam: 0.8, cam: cpos });
      me.face(t < E.T(ctx, 's04') + 0.28 ? 'scared' : 'determined', t);
      const face = E.subjectPoint(ctx, 'me', 'face');
      const roll = -levelRoll(ctx, me, cpos, face, S04_CAM.fov) * S04_CAM.level;
      E.shoot(ctx, { pos: cpos, target: face, fov: S04_CAM.fov, frame: [0.5, 0.29], roll, push: 0.05, u, handheld: 0.04, dof: false, light: false, seed: 43 });
      E.focusOn(ctx, 'me', { part: 'face', aperture: 0.55 });
      E.lightOn(ctx, 'me', { key: 0.55, rim: 1.0 });
      E.blockingCheck(ctx, ['me']);
    } },

  // ── b02 H1 ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // S05: SETUP L, the low shot on the line. I haul Dad out by the armpits (drag, walking backward); his slippers clear
  // the line on the 2nd HUSS (puff of mist). hussBeat double; body in warped time. The line bulges round my sneakers.
  { name: 'S05 H1 setupL', start: 'b02-0.04', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.6, curtainK: 0.1, cardK: 0.1, sheetK: 0.5, ringWidth: 0.09, haloK: 0.2 },
    cast: ['me', 'dad'],
    setup(ctx) { ctx.add(ctx.props.dustPuff); },
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const h = E.hussBeat(ctx, ctx.t, { double: true, beat: 'b02' });
      const { pm, yaw, dadYaw, hx, hz } = stageS05(ctx, h.t, ctx.t);
      const P = ctx.props;
      P.dustPuff.position.set(hx + Math.sin(dadYaw) * 0.6, GY + 0.05, hz + Math.cos(dadYaw) * 0.6);
      P.dustPuff.userData.set(ctx.t, { at: E.T(ctx, 'b02.h1') + 0.02, on: 1 });
      camH1(ctx, lt, u, pm, yaw);
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      E.lightOn(ctx, 'me', { key: 0.25, rim: false });
      E.blockingCheck(ctx, ['me']);
    } },

  // ── b03 ────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S06 (b03 → s07): low at the kerb: Dad's eyes pop open inside the line ('shocked'), he is up and running for the
  // house before the cut; behind him I have spun back to the road, the mist settling like a curtain.
  { name: 'S06 Dad wakes', start: 'b03', ...E.LIT.dusk, cast: ['me', 'dad', 'mom'],
    update(ctx, lt, u) {
      const S = E.stageStreet(ctx);
      const t = ctx.t, dad = ctx.cast.dad, wake = E.T(ctx, E.EV.dadWake);
      const mp = E.meAt(ctx, E.T(ctx, 'b03') - 0.01).pos, dy = E.yawTo(0, 0, DADDIR_H1[0], DADDIR_H1[1]);
      const lie = [mp[0] + DADDIR_H1[0] * 1.1, mp[2] + DADDIR_H1[1] * 1.1];
      if (S.dad.phase === 'asleep') {
        ctx.place('dad', [lie[0], E.groundY(lie[0], lie[1]), lie[1]], { yaw: dy });
        dad.pose('lie', 0, { arms: 'up', headLift: 0.05 }); dad.face(t > wake - 0.08 ? 'shocked' : 'sleepy', t);
      } else if (S.dad.phase === 'getUp') {
        const k = smooth(clamp((t - wake) / 0.35, 0, 1)), x = lerp(lie[0], S.dad.pos[0], k), z = lerp(lie[1], S.dad.pos[2], k);
        ctx.place('dad', [x, E.groundY(x, z), z], { yaw: S.dad.yaw });
      }
      // I have spun back to the road but stand three-quarters to the lens (face readable), the torn end of our line
      // curling shut along the kerb and the curtain settling on the road behind
      { const mp2 = E.meAt(ctx).pos; ctx.place('me', mp2, { yaw: -1.7 }); ctx.cast.me.pose('idle', lt, { reachL: 'side', reachR: 'side', headYaw: -0.35 }); }
      ctx.cast.me.face('determined', t);
      const df = E.subjectPoint(ctx, 'dad', 'face');
      const k = ramp(t, E.T(ctx, E.EV.dadWake) + 0.45, 0.6);
      const mf = E.subjectPoint(ctx, 'me', 'face');
      const tgt = df.clone().lerp(mf, 0.45 + 0.55 * k);
      E.shoot(ctx, { pos: V(-3.0, GY + 1.0, 16.55), target: tgt, fov: 50, frame: [0.47, 0.4 - 0.08 * k], push: 0.03, u, handheld: 0.07, dof: 0.35, light: false, seed: 47 });
      E.focusOn(ctx, k < 0.5 ? 'dad' : 'me', { aperture: 0.35 });
      E.lightOn(ctx, k < 0.5 ? 'dad' : 'me', { key: 0.55, rim: 0.3 });
    } },

  // S07 (s07 → s08): from behind Pip at her height, low and close: her back, two buns, the cat's tail, slippers on
  // tiptoe at the edge of her ring; ahead the mist wall, through it the warm slot of our door and my black shape.
  // The camera rises half a metre during the shot.
  { name: 'S07 behind Pip', start: 's07', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.4, ringLightK: 0.25, haloK: 0.12 }, cast: ['pip', 'cat', 'me', 'postman', 'dad', 'mom'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const pip = ctx.cast.pip;
      pip.pose('idle', lt, { reachR: V(1.15, GY + 0.95, 25.6), reachL: 'chest', headPitch: -0.15 }); pip.face('crying', ctx.t);
      E.stageCat(ctx);
      const r = smooth(u);
      const pf = E.subjectPoint(ctx, 'pip', 'face');
      // the cat rides on her chest (kit stageCat, true world yaw): from behind only its tail shows past her arm.
      // Lens west-south-west of her so the far kerb (my black shape) and the warm door slot sit in the left of frame
      E.shoot(ctx, { pos: V(-0.55, GY + 0.75 + 0.45 * r, 29.15 + 0.15 * r), target: pf, fov: 64, frame: [0.72, 0.42 + 0.06 * r], push: 0.02, u, handheld: 0.06, dof: 0.12, light: false, seed: 53 });
      E.focusOn(ctx, 'pip', { aperture: 0.2 });
      E.lightOn(ctx, 'pip', { key: 0.3, rim: 0.45 });
    } },

  // S08 (s08 → b04): extreme close-up of Pip through the motes: 'crying', mouth wide, the cat squashed under her
  // chin, her free hand reaching at the lens, soft in the foreground. "wait for me!"
  { name: 'S08 Pip ECU', start: 's08', ...E.LIT.dusk, cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const pip = ctx.cast.pip, s = E.pipAt(ctx);
      pip.pose('idle', lt, { reachR: V(s.pos[0] + 0.12, GY + 0.92, s.pos[2] - 0.55), reachL: 'chest', headPitch: -0.12 });
      pip.face('crying', ctx.t, { glints: 5 });
      E.stageCat(ctx);
      E.ecu(ctx, 'pip', { size: 0.33, fov: 38, angle: 0.15, elev: 2, u, push: 0.05, handheld: 0.07 });
      E.blockingCheck(ctx, ['pip']);
    } },

  // ── b04 PROMISE + HIT ──────────────────────────────────────────────────────────────────────────────────────────
  // S09 (b04 → s10): slipper height at the kerb end of our path, tracking forward: pyjama legs run to the open door,
  // the mattress man (mattress on his head), the cat lady with an EMPTY basket looking back; my two sneakers planted
  // at the kerb in the near corner, toes to the lens — the only feet pointing at the road.
  { name: 'S09 sneakers at the kerb', start: 'b04', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.4 }, cast: ['me', 'catLady', 'mattressMan', 'dad', 'mom', 'grandma'],
    setup(ctx) { ctx.add(ctx.props.catBasket); },
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.holdMattress(ctx);
      const cl = ctx.cast.catLady;
      E.holdProp(ctx, cl, ctx.props.catBasket, { hand: 'handL', off: [0, -0.32, 0] }); ctx.props.catBasket.rotation.set(0, yawOf(cl) + PI / 2, 0);
      E.shoot(ctx, { pos: V(1.1, GY + 0.3, 20.2), target: V(-0.03, GY + 1.6, 12.2), fov: 60, frame: [0.5, 0.5], push: 0.06, u, dof: 0.25, light: false, seed: 59 });
      E.focusOn(ctx, V(0.3, GY + 0.1, 18.3), { aperture: 0.6 });
      E.lightOn(ctx, 'catLady', { key: 0.5, rim: 0.9 });
    } },

  // S10 (s10 → s11): doorframe macro — WAIT FOR PIP (crayon, read first) + IT PICKED US + the tally; Dad's hand with
  // the pencil stub draws stroke 30 (tally at s10+0.55). Behind, out of focus, the hall fills with sleeping bags.
  { name: 'S10 doorframe macro', start: 's10', ...E.LIT.dusk, cast: ['dad', 'grandma'],
    setup(ctx) { ctx.add(ctx.props.pencil); for (const i of [0, 2, 3]) ctx.add(ctx.props.sleepingBags[i]); },
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const P = ctx.props, dad = ctx.cast.dad;
      const ds = E.dadAt(ctx);
      ctx.place('dad', [1.86, ds.pos[1], 10.5], { yaw: -PI / 2 - 0.35 });
      // the hand comes in from the right edge only for the tick (all six bundles read first), then leaves
      const tk = E.T(ctx, E.EV.tally), inK = smooth(clamp((ctx.t - (tk - 0.32)) / 0.3, 0, 1)) * (1 - smooth(clamp((ctx.t - (tk + 0.5)) / 0.3, 0, 1)));
      const hand = V(PLACE.doorframe[0] + 0.55, PY + 1.12, PLACE.doorframe[2] + 0.3).lerp(V(PLACE.doorframe[0] + 0.07, PY + 1.31, PLACE.doorframe[2] + 0.04), inK);
      dad.pose('idle', lt, { reachL: hand, reachR: 'side', headPitch: 0.15 }); dad.face('determined', ctx.t);
      E.holdProp(ctx, dad, P.pencil, { hand: 'handL', off: [0, 0.02, 0.03] }); P.pencil.rotation.set(-0.9, yawOf(dad), 0.4);
      P.sleepingBags[0].position.set(-0.3, PY + 0.02, 8.9); P.sleepingBags[0].rotation.set(0, 0.4, 0);
      P.sleepingBags[2].position.set(0.35, PY + 0.02, 8.3); P.sleepingBags[2].rotation.set(0, -0.2, 0);
      P.sleepingBags[3].position.set(-0.1, PY + 0.02, 7.6); P.sleepingBags[3].rotation.set(0, 1.2, 0);
      // framed like the flash S46: IT PICKED US + tally in the top fifth, WAIT FOR PIP between ≈ 26 % and 50 %, nothing
      // of the writing under the caption band (52–64 %)
      E.doorMacro(ctx, lt, u, { side: -0.14, fov: 44, push: 0.05, frame: [0.5, 0.26] });
    } },

  // S11 (s11 → s12): top-down from 7 m over the lamp post: Pip and the cat in her ring, the line creeping inward,
  // the mist swallowing the hopscotch 5, 4, 3. Pip looks straight up at the lens.
  { name: 'S11 hopscotch top-down', start: 's11', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, ringWidth: 0.1, sheetK: 1.3 }, cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', reachR: 'chest', headPitch: -0.9 }); ctx.cast.pip.face('scared', ctx.t);
      E.stageCat(ctx);
      // lower (≈ 5.4 m) and from the ROAD side (the post + lamp head fall away behind her, never across the ring):
      // her ring fills most of the width with the bright hopscotch crossing its edge, lilac mist + motes outside
      E.shoot(ctx, { pos: V(0.55, GY + 5.4, 24.2), target: V(0.85, GY + 0.1, 26.85), fov: 54, frame: [0.5, 0.42], push: 0.04, u, dof: 0.15, light: false, seed: 61 });
      E.focusOn(ctx, 'pip', { aperture: 0.2 });
      E.lightOn(ctx, 'pip', { key: 0.6, rim: 0.8 });
    } },

  // S12 (s12 → b05): tight 3/4 close-up of Pip from the lamp-post side, 'heartbroken', chin on the cat's head, the cold
  // post at her shoulder; past her cheek, across the mist, the warm slot of our door and my small shape waving.
  { name: 'S12 Pip no door', start: 's12', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.6 }, cast: ['pip', 'cat', 'me', 'mom'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const t = ctx.t, pip = ctx.cast.pip, s = E.pipAt(ctx);
      ctx.place('pip', s.pos, { yaw: -0.55 });   // turned SSW: the cold post at her LEFT shoulder (never in front of her face)
      pip.pose('idle', lt, { reachL: 'chest', reachR: 'chest', headPitch: 0.3, headYaw: -0.2 }); pip.face('heartbroken', t, { glints: 4 });
      E.stageCat(ctx);
      ctx.cast.me.pose('cheer', t, { speed: 1.7 }); ctx.cast.me.face('scared', t);
      // a close-up placed off her face (west of the post, so the post stands behind her shoulder, never over an eye);
      // past her cheek, across the mist, the warm slot of our door and my small black shape waving
      E.closeUp(ctx, 'pip', { size: 0.34, angle: -0.3, elev: 2, fov: 40, frame: [0.56, 0.3], u, push: 0.05, handheld: 0.05, dof: 0.45, light: false, seed: 71 });
      E.focusOn(ctx, 'pip', { aperture: 0.45 });
      E.lightOn(ctx, 'pip', { key: 0.15, rim: false });   // the low dusk sun is already her key from this side
      E.lookFrame(ctx, { exposure: 0.66 });                 // (front-lit by the sun: keep the yellow pyjamas below clipping)
      E.blockingCheck(ctx, ['pip']);
    } },

  // ── b05 RULE PROOF ─────────────────────────────────────────────────────────────────────────────────────────────
  // S13 (b05 → s14): kid height at our kerb, my hood + headphone in the edge, looking into the mist: the postman asleep
  // on his feet mid-stride on the centre line, letter out to our mailbox. I cup my hands and shout; nothing.
  { name: 'S13 OTS postman', start: 'b05', ...E.LIT.dusk, cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.me.pose('idle', lt, { reachL: 'mouth', reachR: 'mouth' }); ctx.cast.me.face('shocked', ctx.t);
      E.ots(ctx, 'me', V(-1.15, GY + 1.55, 22.0), { side: 'R', back: 1.7, fov: 34, u, push: 0.04 });
      E.lightOn(ctx, 'postman', { key: 0.4, rim: 0.6 });
    } },

  // S14 (s14 → s15): medium on our top step: Dad, pulled out in time, wide awake, hopping on his one slippered foot and
  // slapping his own cheeks, pencil behind his ear. Mom + Grandma behind in the warm doorway.
  { name: 'S14 Dad top step', start: 's14', ...E.LIT.dusk, cast: ['dad', 'mom', 'grandma'],
    setup(ctx) { ctx.add(ctx.props.pencil); },
    update(ctx, lt, u) {
      const S = E.stageStreet(ctx);
      const t = ctx.t, dad = ctx.cast.dad, s = S.dad;
      // Mom half a metre to the side and a step back so her bun never sits on Dad's head
      if (S.mom) { const m = S.mom.pos, mx = m[0] - 0.6, mz = m[2] - 0.35; ctx.place('mom', [mx, E.groundY(mx, mz), mz], { yaw: S.mom.yaw }); }
      const hop = Math.abs(Math.sin((t - E.T(ctx, 's14')) * 7.5));
      ctx.place('dad', [s.pos[0], s.pos[1] + 0.07 * hop, s.pos[2]], { yaw: s.yaw });
      const slap = Math.sin((t - E.T(ctx, 's14')) * 9) > 0;
      dad.pose('idle', lt, { reachL: slap ? 'head' : 'out', reachR: slap ? 'out' : 'head', headPitch: -0.05 });
      dad.face('shocked', t);
      E.holdProp(ctx, dad, ctx.props.pencil, { off: [0, 0, 0] });
      const ear = E.jointWorld(dad, 'head', [0.33, 0.42, 0.02]); ctx.props.pencil.position.copy(ear); ctx.props.pencil.rotation.set(0.2, yawOf(dad) + PI / 2, 0.25);
      E.closeUp(ctx, 'dad', { size: 0.17, angle: 0.4, elev: 3, fov: 40, frame: [0.5, 0.3], u, push: 0.05, handheld: 0.07, dof: 0.35 });
      E.blockingCheck(ctx, ['dad']);
    } },

  // S15 (s15 → b06): macro inside the mist at the postman's shoulder: a pigeon lands on his cap and tucks its head
  // under its wing (s15+0.25); his fingers go slack, the letter slides out (b05.end−0.3) and lands on the centre line.
  // Far behind, small, at the kerb, I lower my hands.
  { name: 'S15 letter + pigeon', start: 's15', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.55 }, cast: ['postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const t = ctx.t;
      const pm = ctx.cast.postman;
      const cap = E.jointWorld(pm, 'head', [0, 0.55, 0]);
      const yaw = yawOf(pm), fx = Math.sin(yaw), fz = Math.cos(yaw), lx = fz, lz = -fx;   // facing, left
      const [px, pz] = PLACE.postman;
      const hand0 = V(px + 0.35, GY + 1.2, pz - 0.55);                       // where the letter is held (letterAt start)
      const land = V(px + 0.3, GY + 0.05, pz - 0.45);                        // where it lands on the centre line
      const tilt = ramp(t, E.T(ctx, E.EV.letterDrop) - 0.1, 0.5);
      // in FRONT of him at his letter hand, low, looking up: the letter sharp, his sleeping face + cap + pigeon above;
      // at the drop the lens tilts down after the letter to the centre line
      const tgt = hand0.clone().lerp(cap, 0.62).lerp(hand0.clone().lerp(land, 0.7), tilt);
      const pos = V(px + 0.95, GY + 0.95 + 0.25 * tilt, pz - 1.75);
      E.shoot(ctx, { pos, target: tgt, fov: 48, frame: [0.5, 0.4 + 0.02 * tilt], push: 0.03, u, handheld: 0.05, dof: 0.45, light: false, seed: 67 });
      E.focusOn(ctx, tilt < 0.5 ? hand0 : land, { aperture: 0.45 });
      E.lightOn(ctx, 'postman', { key: 0.55, rim: 0.9 });
    } },
];

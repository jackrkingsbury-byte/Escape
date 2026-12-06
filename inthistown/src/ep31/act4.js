// ep31 ACT 4 — "Hand through the storm, twist, button" (b19–b24, 47.88–67.41 s): S43–S54, 17 shots.
//   b19 CLIMAX: S43 the circles touch (high crane, gold flare, the ribbon) · S44 my hand through the ribbon (side-on
//               two-shot, kid height, both gold-lit) · S44a my arm falls asleep (close, 3/4, the arm sags) · S44b I keep
//               it there (macro on the propped hand, Pip soft behind; one eye opens) · S45 she lets go (low, NE) ·
//               S45a the hop + the click (high from our side: the two loops click into an 8)
//   b20 HUG + TWIST: S45b the hug (HUG_CAM, steady, bubble 2) · S46 flash: doorframe (WAIT FOR PIP under IT PICKED
//               US) · S47 flash: the path, my sneakers, the line stopped at my heels · S48 flash: H1 (SETUP L) ·
//               S49 present: the side two-shot, tilt down to the line round my sneakers
//   b21 TWIST 2: S50 the cat between our faces (HUG_CAM 2nd use, bubble 3, THE focus pull to her slippers)
//   b22 BUTTON:  S51 SETUP C sunrise (after the dip; the card) · S51b the frozen postman gets his tea (one eye opens)
//   b23:         S52 macro: two pairs of feet, two curled lines, her hands take my sleeping hand · S53 SETUP R bookend
//   b24 H5:      S54 Pip's HUSS: low hero, she tows me home by my sleeping arm (hussBeat who 'pip')
// Everything is a pure function of time (stageStreet / world state from kit.js; per-shot overrides below).
import * as E from './kit.js';
import { stageS05, camH1 } from './act1.js';

const { V, GY, PY, PLACE, clamp, lerp, smooth, THREE } = E;
const PI = Math.PI;
const T = (ctx, a) => ctx.time(a);
const prog = (ctx, a, b) => clamp((ctx.t - T(ctx, a)) / (T(ctx, b) - T(ctx, a)), 0, 1);
const face = (ctx, id) => E.subjectPoint(ctx, id, 'face');
const ALL = ['me', 'pip', 'cat', 'mom', 'grandma', 'dad', 'catLady', 'mattressMan', 'postman', 'pigeon'];

// ── the reach (S44 → the hop): me kneeling at the join on my left knee, right arm straight through the ribbon,
//    palm up; from 'My arm' it falls asleep; from 'I keep' my left hand props it up under the elbow (to the hop)
const ME_REACH = { x: PLACE.J[0] + 0.05, z: 25.5, yaw: 1.1 };
const HAND_AT = () => V(PLACE.J[0] - 0.02, GY + 0.92, 26.25);
function stageReach(ctx, lt, { yaw = ME_REACH.yaw, faceId = 'determined', look = null } = {}) {
  const me = ctx.cast.me, t = ctx.t;
  ctx.place('me', [ME_REACH.x, E.groundY(ME_REACH.x, ME_REACH.z), ME_REACH.z], { yaw });
  const lookAt = look || (ctx.cast.pip && ctx.cast.pip.root.parent ? face(ctx, 'pip') : null);
  const propK = t >= T(ctx, 's44b') - 0.1 && t < T(ctx, E.EV.hop) ? 1 : 0;
  const sag = smooth(clamp((t - T(ctx, 'b19.w12')) / 0.5, 0, 1)) * (1 - propK);
  me.pose('kneel', lt, { oneKnee: true, reachR: HAND_AT(), reachL: 'side', ...(lookAt ? { lookAt } : {}) });
  if (propK) {
    // the sleeping arm held out by my good hand under the elbow (the hand drooping, open)
    const elbow = E.jointWorld(me, 'foreArmR', [0, -0.02, 0]);
    me.pose('kneel', lt, { oneKnee: true, reachR: HAND_AT().add(V(0, -0.04, 0)), reachL: elbow, ...(lookAt ? { lookAt } : {}) });
    const h = me.joints.handR; if (h) h.rotation.x += 0.55;
  }
  if (sag > 0) E.limp(me, 'armR', t, { amount: sag, swing: 0.05, seed: 1 });
  me.face(faceId, t);
}
/** Pip hugging the post (canonical), head shaking 'no' between two times, eyes shut */
function pipShake(ctx, lt, { a, b, faceId = 'sad' } = {}) {
  const pip = ctx.cast.pip, t = ctx.t, s = E.pipAt(ctx, t);
  if (s.phase !== 'hugPost') return s;
  const k = a != null ? smooth(clamp((t - a) / 0.2, 0, 1)) * (1 - smooth(clamp((t - b) / 0.2, 0, 1))) : 0;
  pip.pose('idle', lt, { ...s.params, headYaw: 0.75 + 0.32 * k * Math.sin((t - (a || 0)) * 11), headPitch: 0.1 });
  E.limp(pip, 'legL', t, { swing: 0.06, seed: 2 });
  pip.face(faceId, t);
  return s;
}
/** H1 re-staged for the S48 flash (same blocking as act 1's S05 / dev D03) */
function stageH1(ctx, t) {
  const me = ctx.cast.me, dad = ctx.cast.dad;
  const pm = E.meAt(ctx, t);
  ctx.place('me', pm.pos, { yaw: pm.yaw });
  me.pose('drag', t, { speed: 1.4, low: 0.35, gripY: 0.55, gripZ: 0.55 }); me.face('huss', t);
  const yaw = pm.yaw, hx = pm.pos[0] + Math.sin(yaw) * 1.1, hz = pm.pos[2] + Math.cos(yaw) * 1.1;
  ctx.place('dad', [hx, E.groundY(hx, hz), hz], { yaw });
  dad.pose('lie', 0, { arms: 'up', headLift: 0.15 }); dad.face('sleepy', t);
  return pm;
}


const DBG = typeof location !== 'undefined' && new URLSearchParams(location.search).get('dbg');
function dbg(ctx, tag) {
  const st = ctx.cam && ctx.cam.state; if (!st || !st.pos) return;
  const f2 = (q) => `${q[0].toFixed(2)},${q[1].toFixed(2)}${q[2] > 1 || q[2] < -1 ? '(behind)' : ''}`;
  const pr = (p) => f2(E.projectFrom(st.pos, st.look, st.fov, st.roll || 0, p));
  const out = [];
  for (const id of ['me', 'pip', 'mom', 'postman', 'dad']) {
    const ch = ctx.cast[id]; if (!ch || !ch.root.parent) continue;
    out.push(`${id}:face ${pr(face(ctx, id))} feet ${pr(ch.root.position)} hR ${pr(E.jointWorld(ch, 'handR'))} d ${st.pos.distanceTo(face(ctx, id)).toFixed(2)}`);
  }
  const bl = E.blockingCheck(ctx, null, { warn: false }).map((b) => `${b.who}<${b.by} ${b.cover.toFixed(2)}`).join(' ');
  console.warn(`[dbg ${tag} t=${ctx.t.toFixed(2)}] cam ${[st.pos.x, st.pos.y, st.pos.z].map((n) => n.toFixed(2))} fov ${st.fov.toFixed(0)} | ${out.join(' | ')} | block ${bl}`);
}
const S44A_CAM = V(2.95, GY + 1.05, 25.25);
const S45A_CAM = V(4.6, GY + 0.9, 25.2);
/** polish 2 hug lenses (hugHold lens): S45b north of us at Pip's three-quarter front; S49 in front of me (ESE) */
const S45B_LENS = V(1.12 + 2.5 * Math.sin(2.72), GY + 1.05, 25.54 + 2.5 * Math.cos(2.72));
const S49_LENS = V(1.12 + 2.5 * Math.sin(1.22), GY + 1.15, 25.54 + 2.5 * Math.cos(1.22));   // side-on: east of the me–Pip axis, level with the join
const R_DOOR = { subject: 'door', side: 0.95, back: 6.0, up: 2.05, frame: [0.68, 0.3] };   // Pip (at my right elbow) clears the path: door at 70 %, Pip ≈ 35 %, my hood left

// ── the shots ───────────────────────────────────────────────────────────────────────────────────────────────────

// ── S50 staging (polish 1) ─────────────────────────────────────────────────────────────────────────────────────────
/** S50 lens: yaw (rad) of the hug lens round the pair toward Pip's side, distance scale, height (m above GY) */
const S50_CAM = { yaw: -0.42, dist: 1.45, up: 1.1 };
function s50Cam(ctx) {
  const base = V(E.HUG_CAM[0] - 0.15, GY + E.HUG_CAM[1] - 0.1, E.HUG_CAM[2] - 0.2);
  const mid0 = V(PLACE.J[0], GY + 0.85, 25.6);
  const dx = base.x - mid0.x, dz = base.z - mid0.z, c = Math.cos(S50_CAM.yaw), sn = Math.sin(S50_CAM.yaw);
  const cam0 = V(mid0.x + (dx * c + dz * sn) * S50_CAM.dist, GY + S50_CAM.up, mid0.z + (-dx * sn + dz * c) * S50_CAM.dist);
  return { cam0, mid0 };
}
/** hugHold's V (lean back) with the faces turned to `camFace`; Pip leans back in my good arm and lifts the cat in both
 *  hands to between our faces, the cat staring at the lens. → { mid (between our faces), cat (cat head point) } */
function stageS50(ctx, lt, camFace, r = 0.66) {
  const me = ctx.cast.me, pip = ctx.cast.pip, cat = ctx.cast.cat, t = ctx.t;
  const camP = V(E.HUG_CAM[0], GY + E.HUG_CAM[1], E.HUG_CAM[2]);
  const [jx] = PLACE.J, mz = 25.52, c = Math.atan2(camP.x - jx, camP.z - mz), th = c - 1.37, f = th + 0.5;
  const px = jx + Math.sin(th) * r, pz = mz + Math.cos(th) * r;
  ctx.place('me', [jx, E.groundY(jx, mz), mz], { yaw: f });
  ctx.place('pip', [px, E.groundY(px, pz), pz], { yaw: th + PI - 0.5 });
  pip.root.rotateX(-0.1);                                       // leaning back against my arm
  me.pose('kneel', lt, { oneKnee: true, reachL: V(px - Math.sin(th) * 0.12, E.groundY(px, pz) + 0.62, pz - Math.cos(th) * 0.12), faceCam: 0.7, cam: camFace });
  E.limp(me, 'armR', t, { swing: 0.03, seed: 1 });
  pip.pose('idle', lt, { faceCam: 0.8, cam: camFace });
  const hm = E.jointWorld(me, 'head', [0, 0.15, 0]), hp = E.jointWorld(pip, 'head', [0, 0.15, 0]);
  const mid = hm.clone().lerp(hp, 0.5);
  // the cat: between our faces, a head lower, a little toward the lens
  const toCam = camFace.clone().sub(mid).setY(0).normalize();
  const catHead = mid.clone().add(V(0, -0.17, 0)).addScaledVector(toCam, 0.3);
  const side = V(toCam.z, 0, -toCam.x);                            // lens-right
  const hold = catHead.clone().add(V(0, -0.14, 0)).addScaledVector(toCam, -0.03);
  pip.pose('idle', lt, { reachL: hold.clone().addScaledVector(side, -0.11), reachR: hold.clone().addScaledVector(side, 0.11), faceCam: 0.8, cam: camFace, headPitch: -0.12 });
  E.limp(pip, 'legL', t, { swing: 0.03, seed: 2 });
  const cy = Math.atan2(camFace.x - catHead.x, camFace.z - catHead.z);
  ctx.place('cat', [catHead.x, catHead.y - S50_CAT_HEAD, catHead.z], { yaw: cy });
  cat.pose('sit', t); cat.face('stare', t);
  // polish 2: never head inside head — she leans back a little further until the head blocks clear by ≥ 0.05 m
  if (r < 0.8 && E.headsClash(me, pip, 0.05)) return stageS50(ctx, lt, camFace, r + 0.02);
  return { mid, cat: catHead };
}
const S50_CAT_HEAD = 0.26;                                          // cat root → head height (m), tuned on render

export const shots = [
  // S43 — 'Our circles touch.': high crane 6 m up over our loop, looking down at the far kerb: our big ring slides the
  // last metre behind me and kisses Pip's little one with a gold flare; the mist squeezed to a ribbon a hand wide
  { name: 'S43 touch crane', start: 'b19', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.7, haloK: 0.12, region: [-4, 25.15, 6, 26.0, 0.18] }, cast: ALL,
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx); E.holdMattress(ctx); E.driveWashingLine(ctx);
      // the crane over Pip's side, but the mist is kept ONLY in the closing gap (region): nothing veils the family in
      // our loop or Pip in hers; the kiss of the two lines (+ flare) low-centre, the ribbon standing between them
      const cy = lerp(4.9, 4.4, smooth(u));
      E.shoot(ctx, { pos: V(-0.9, GY + cy, 28.7), target: V(1.0, GY + 0.6, 25.6), fov: 48, frame: [0.55, 0.5], push: 0.05, u, handheld: 0.05, dof: 0.12, light: false });
      E.focusOn(ctx, V(1.0, GY + 0.2, 25.9), { aperture: 0.12 });
      E.ringGlowOn(ctx, 'me', 0.4);
      E.lightOn(ctx, 'me', { key: 0.4, rim: 0.5 });
      E.lookFrame(ctx, { bloom: { strength: 0.12 } });
    } },
  // S44 — 'I hold my hand out through the storm.': side-on two-shot at kid height (dev D13), the ribbon between us;
  // she shakes her head, cheek to the lamp post, eyes shut
  { name: 'S44 reach two-shot', start: 's44', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.35 }, cast: ['me', 'pip', 'cat', 'postman'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      pipShake(ctx, lt, { a: T(ctx, 'b19.w6'), b: T(ctx, 'b19.w11') });
      E.stageCat(ctx);
      stageReach(ctx, lt, { faceId: 'determined' });
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(3.05, GY + 1.05, 24.75), target: face(ctx, 'pip').lerp(face(ctx, 'me'), 0.45), fov: 46, frame: [0.5, 0.33], push: 0.05, u, handheld: 0.05, dof: 0.3, light: false });
      E.ringGlowOn(ctx, 'me', 0.85);
      E.lightOn(ctx, 'pip', { key: 0.75, rim: 1 });
      E.blockingCheck(ctx, ['me', 'pip']);
    } },
  // S44a — 'My arm falls asleep.': closer, 3/4 on me from inside our loop: the fingers go limp, then the whole arm sags
  { name: 'S44a arm asleep', start: 'b19.w11', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 }, cast: ['me', 'pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      pipShake(ctx, lt, {});
      E.stageCat(ctx);
      stageReach(ctx, lt, { faceId: ctx.t < T(ctx, 'b19.w14') ? 'determined' : 'sweat', look: S44A_CAM.clone().lerp(HAND_AT(), 0.3) });
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: S44A_CAM, target: face(ctx, 'me'), fov: 42, frame: [0.45, 0.28], push: 0.07, u, handheld: 0.05, dof: 0.4, light: false });
      E.ringGlowOn(ctx, 'me', 0.9);
      E.lightOn(ctx, 'me', { key: 0.75, rim: 1.1 });
      E.blockingCheck(ctx, ['me']);
    } },
  // S44b — 'I keep it there.': tight on the propped sleeping hand, Pip's face soft behind it; one of her eyes opens
  { name: 'S44b keep it there', start: 's44b', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.35 }, cast: ['me', 'pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      pipShake(ctx, lt, { faceId: ctx.t < T(ctx, 's44b') + 0.38 ? 'sad' : 'scared' });
      E.stageCat(ctx);
      stageReach(ctx, lt, { faceId: 'sweat' });
      E.driveWashingLine(ctx);
      const hand = E.jointWorld(ctx.cast.me, 'handR');
      E.shoot(ctx, { pos: V(2.0, GY + 1.15, 25.4), target: hand.clone().lerp(face(ctx, 'pip'), 0.5), fov: 40, frame: [0.5, 0.36], push: 0.03, u, handheld: 0.012, dof: 0.8, light: false });
      E.focusOn(ctx, hand, { aperture: 0.8 });
      E.lightOn(ctx, 'pip', { key: 0.7, rim: 0.9 });
      E.ringGlowOn(ctx, 'me', 0.9);
    } },
  // S45 — 'And Pip finally lets go,': low medium from our side (NE): her arms slide off the lamp post, she turns to me
  { name: 'S45 lets go', start: 's45', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.45 }, cast: ['me', 'pip', 'cat', 'postman'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const pip = ctx.cast.pip;
      if (ctx.t < T(ctx, E.EV.letGo)) pipShake(ctx, lt, { faceId: 'scared' });
      else pip.face('determined', ctx.t);
      E.stageCat(ctx);
      stageReach(ctx, lt, { faceId: 'sweat' });
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(2.4, GY + 0.62, 24.8), target: face(ctx, 'pip'), fov: 40, frame: [0.56, 0.34], push: 0.06, u, handheld: 0.06, dof: 0.35, light: false });
      E.lightOn(ctx, 'pip', { key: 0.8, rim: 1 });
      E.ringGlowOn(ctx, 'pip', 0.8);
      E.blockingCheck(ctx, ['pip']);
    } },
  // S45a — '…and jumps.': high from our side: one hop through the ribbon, the cat over her head; she lands round my
  // neck and the two loops click together like magnets (an 8)
  { name: 'S45a hop + click', start: 'b19.w25', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.25, ringLightK: 0.3 }, cast: ['me', 'pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t, land = T(ctx, E.EV.land);
      E.stageStreet(ctx);
      const me = ctx.cast.me, pip = ctx.cast.pip;
      const turn = smooth(clamp((t - T(ctx, E.EV.hop)) / (land - T(ctx, E.EV.hop) + 0.05), 0, 1));
      const yaw = lerp(ME_REACH.yaw, 0.85, turn);   // I turn only a little: my face stays three-quarters to the east lens as she lands
      stageReach(ctx, lt, { yaw, faceId: t < land ? 'shocked' : 'relieved', look: face(ctx, 'pip') });
      if (t >= land) {
        me.pose('kneel', lt, { oneKnee: true, reachL: E.jointWorld(pip, 'hips', [0, 0.1, 0]), faceCam: 0.55, cam: S45A_CAM });
        E.limp(me, 'armR', t, { swing: 0.05, seed: 1 });
        pip.pose('hugNeck', lt, { target: E.jointWorld(me, 'head', [0, -0.05, 0]).add(V(0.1, 0, 0)), side: 'R', faceCam: 0.7, cam: S45A_CAM });
        E.limp(pip, 'legL', t, { swing: 0.05, seed: 2 });
        me.face('relieved', t); pip.face('relieved', t);
      }
      E.stageCat(ctx);
      E.driveWashingLine(ctx);
      // low, side-on-ish medium from INSIDE our loop (north-east): Pip in profile mid-hop through the ribbon, landing
      // round my neck with both faces to us; the two loops click at our feet in the lower third. No bloom wash.
      E.shoot(ctx, { pos: S45A_CAM, target: V(1.0, GY + 0.95, 25.85), fov: 38, frame: [0.5, 0.36], push: 0.05, u, handheld: 0.06, dof: 0.2, light: false });
      E.focusOn(ctx, 'pip', { aperture: 0.25 });
      E.lightOn(ctx, 'pip', { key: 0.45, rim: 0.5 });
      E.ringGlowOn(ctx, 'pip', 0.35);
    } },
  // S45b — 'Then she whispers: you waited. I always do.': the hug (dev D14), steady; bubble 2 over Pip
  { name: 'S45b hug', start: 'b20', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.6 }, cast: ['me', 'pip', 'cat', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      // polish 2: the lens moved round to Pip's three-quarter front (north of us, looking south over the lamp pool):
      // her whole wet face nearest the lens at y ≈ 0.28, my closed-eye profile just behind it; her head rests beside
      // mine (hugHold solves it, ≥ 0.06 m between the head blocks). The V itself stays laid out for HUG_CAM (S49/S50).
      E.hugHold(ctx, { lt, lens: S45B_LENS, meFace: 0.15 });
      const me = ctx.cast.me, pip = ctx.cast.pip;
      me.face(ctx.t > T(ctx, 'b20.w3') ? 'relieved' : 'smile', ctx.t);   // eyes soften from her line, closed on 'I always do'
      pip.face('crying', ctx.t, { glints: 3 });                          // happy tears: wet cheeks
      E.shoot(ctx, { pos: S45B_LENS, target: face(ctx, 'pip').lerp(face(ctx, 'me'), 0.4), fov: lerp(43, 40, smooth(u)), frame: [0.5, 0.28], push: 0.02, u, handheld: 0.012, dof: 0.45, light: false });
      E.lightOn(ctx, 'pip', { key: 0.75, rim: 1 });
      E.ringGlowOn(ctx, 'pip', 0.7);
      E.blockingCheck(ctx, ['me', 'pip']);
    } },
  // S46 — flash 'The circle never': the doorframe from S10 (dusk, world as it was then): IT PICKED US + 30 strokes,
  // and under them in yellow crayon WAIT FOR PIP
  { name: 'S46 flash doorframe', start: 's46', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, worldT: 12.0 }, cast: [],
    update(ctx, lt, u) {
      E.doorMacro(ctx, lt, u, { side: -0.14, fov: 46, push: 0.08, frame: [0.5, 0.26] });
    } },
  // S47 — flash 'picked our house:': the path from S09 at slipper height; focus on the near corner: my two sneakers
  // pointing at the road, the gold line stopped at my heels, every other pair of feet running for the door
  { name: 'S47 flash sneakers', start: 's47', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, worldT: 9.9, stormK: 0.3, curtainK: 0.15, ringWidth: 0.11, haloK: 0.22 }, cast: ['me', 'catLady', 'mattressMan', 'dad', 'mom', 'grandma'],
    update(ctx, lt, u) {
      const tw = 9.6 + 0.6 * u;
      E.stageStreet(ctx, { t: tw }); E.holdMattress(ctx, { t: tw });
      // low in the road just off the kerb: my two sneakers toes-to-lens with our line stopped dead at my heels (bulged
      // round them, wide + haloed) in the lower third; behind, up the path, every other pair of feet runs for the door
      E.shoot(ctx, { pos: V(2.15, GY + 0.3, 20.05), target: V(0.25, GY + 0.1, 18.2), fov: 40, frame: [0.62, 0.72], push: 0.07, u, handheld: 0.05, dof: false, light: false });
      E.focusOn(ctx, V(0.25, GY + 0.08, 18.2), { aperture: 0.45 });
      E.lightOn(ctx, 'me', { key: 0.22, rim: 0.6 });                  // polish 2: low warm key, cool rim: the hoodie reads black
    } },
  // S48 — flash 'it waits for the': H1 again, the last frame of S05 (SETUP L 2nd use): the line bending out round my
  // sneakers at the edge of the storm
  { name: 'S48 flash H1', start: 's48', ...E.LIT.dusk, options: { ...E.LIT.dusk.options, worldT: 4.88, stormK: 0.6, curtainK: 0.1, cardK: 0.1, sheetK: 0.5, ringWidth: 0.09, haloK: 0.2 }, cast: ['me', 'dad'],
    update(ctx, lt, u) {
      // a true replay of S05 (same staging + same lens): strain face above, sneakers + the line bent round them below
      const tw = 4.66 + 0.22 * u;
      const { pm, yaw } = stageS05(ctx, tw, tw);
      camH1(ctx, lt, u, pm, yaw, { push: 0.08 });
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      E.lightOn(ctx, 'me', { key: 0.25, rim: false });
    } },
  // S49 — 'last one home. And that's always me.': present, still in the hug, a looser two-shot from the side (west, in
  // our loop); my eyes open over Pip's shoulder and drop, the camera tilts down with them to our line round my sneakers
  { name: 'S49 tilt to sneakers', start: 's49', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.6 }, cast: ['me', 'pip', 'cat'],
    update(ctx, lt, u) {
      const t = ctx.t;
      // polish 2: the opposite side from S45b — in front of me (east-south-east), my two eyes over her shoulder; the
      // same V as S45b (HUG_CAM layout), her head beside mine (hugHold)
      const cam = S49_LENS;
      E.stageStreet(ctx);
      E.hugHold(ctx, { lt, lens: cam, meFace: 0.7 });
      const me = ctx.cast.me, pip = ctx.cast.pip;
      const down = smooth(prog(ctx, 'b20.w21', 'b20.w24'));
      me.face(t < T(ctx, 'b20.w19') ? 'relieved' : 'neutral', t);
      pip.face('relieved', t);
      if (down > 0) { const h = me.joints.head; if (h) h.rotation.x += 0.35 * down; }
      const mid = face(ctx, 'me').lerp(face(ctx, 'pip'), 0.5);
      const feet = V(PLACE.J[0], GY + 0.12, 25.55);
      E.shoot(ctx, { pos: cam, target: mid.clone().lerp(feet, down), fov: 44, frame: [0.5, lerp(0.3, 0.42, down)], push: 0.03, u, handheld: 0.03, dof: 0.4, light: false });
      E.focusPull(ctx, 'me', feet, down, { aperture: 0.45 });
      E.lightOn(ctx, 'me', { key: 0.7, rim: 1 });
      E.ringGlowOn(ctx, 'me', 0.8);
      E.blockingCheck(ctx, ['me', 'pip']);
    } },
  // S50 — 'And Pip says, I was waiting for the cat.': she leans back and holds the cat up between our faces (dev D15,
  // HUG_CAM 2nd and last use); on 'for the cat' THE focus pull + tilt down to HER line curled round her slippers
  { name: 'S50 the cat', start: 'b21', ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.3, cardK: 0.1, curtainK: 0.1, haloK: 0.1, ringLightK: 0.25, ringWidth: 0.09 }, cast: ['me', 'pip', 'cat', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const me = ctx.cast.me, pip = ctx.cast.pip;
      // polish 1: the lens yawed S50_YAW round the pair toward Pip (her whole face clear of my head); the faces + the
      // cat turn to it, the bodies keep hugHold's V (placed from the original HUG_CAM)
      const { cam0, mid0 } = s50Cam(ctx);
      const st = stageS50(ctx, lt, cam0);
      me.face('smile', ctx.t); pip.face('smile', ctx.t);
      // hold ≥ 0.8 s on the cat between our faces; the tilt + focus pull run from just after bubble 3 lands to
      // ≈ 'waiting', then a STILL macro on her two pink slippers with HER line curled round them holds to the dip
      const down = smooth(clamp((ctx.t - (T(ctx, 'bub3') + 0.12)) / 0.36, 0, 1));
      const slip = V(pip.root.position.x - 0.05, GY + 0.06, pip.root.position.z - 0.08);
      const cam1 = V(2.35, GY + 0.85, 26.45);
      const top = st.mid.clone();                          // the faces at ≈ 0.27, the cat below them at ≈ 0.38
      E.shoot(ctx, { pos: cam0.clone().lerp(cam1, down), target: top.clone().lerp(slip, down), fov: lerp(40, 38, down), frame: [0.5, lerp(0.27, 0.42, down)], push: 0, u, handheld: 0.02, dof: false, light: false });
      E.focusPull(ctx, pip, slip, down, { aperture: 0.5 });
      E.lightOn(ctx, 'pip', { key: 0.4, rim: 0.5 });
      E.ringGlowOn(ctx, 'pip', 0.3 * (1 - down));
      if (down < 0.05) E.blockingCheck(ctx, ['me', 'pip']);
      void mid0;
    } },
  // S51 — 'In this town a storm shrinks': the dip through white into SUNRISE; SETUP C again (2nd and last use): two
  // linked loops, an 8 on the street, paling; the sleepover waking up; the red fact card (world()) over it
  { name: 'S51 sunrise crane', start: 'dip', ...E.LIT.morning, cast: ALL,
    setup(ctx) { ctx.add(ctx.props.catBasket); ctx.add(ctx.props.mug); ctx.add(ctx.props.hotWater); },
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      E.towHold(ctx);
      const cl = E.catLadyAt(ctx); ctx.props.catBasket.position.set(cl.pos[0] + 0.35, cl.pos[1], cl.pos[2] + 0.1); ctx.props.catBasket.rotation.set(0, cl.yaw + 0.4, 0); ctx.props.catBasket.scale.set(1, 1, 1);   // full transform (deterministic across render orders)
      E.holdProp(ctx, ctx.cast.mom, ctx.props.mug, { hand: 'handR', off: [0, -0.05, 0] }); ctx.props.mug.userData.set(ctx.t, {});
      E.holdProp(ctx, ctx.cast.grandma, ctx.props.hotWater, { hand: 'both', off: [0, 0, 0.05] });
      E.setupC(ctx, lt, u, { pos: [-1.0, 11.8, 33.2] });
      E.focusOn(ctx, V(0.3, GY + 0.5, 23.5), { aperture: 0.08 });
    } },
  // S51b — 'the safe circle every night.': the postman, still asleep on his feet where the storm caught him, frost on
  // his cap, the pigeon asleep on it; Mom presses a steaming mug into his frozen hand and one of his eyes opens
  { name: 'S51b postman tea', start: 'b22.w6', ...E.LIT.morning, cast: ['postman', 'pigeon', 'mom', 'dad', 'grandma', 'catLady', 'cat'],
    setup(ctx) { ctx.add(ctx.props.mug); ctx.add(ctx.props.catBasket); ctx.add(ctx.props.hotWater); },
    update(ctx, lt, u) {
      const t = ctx.t;
      E.stageStreet(ctx);
      const pm = ctx.cast.postman, mom = ctx.cast.mom;
      const s = E.postmanAt(ctx);
      const mugAt = V(PLACE.postman[0] + 0.28, GY + 1.12, PLACE.postman[1] - 0.12);
      E.asleep(pm, t, 'walk', { ...s.params, reachR: mugAt }, { poseT: 0.31 });
      const wake = T(ctx, 'b22.w9');
      if (t >= wake) pm.face('neutral', t);
      E.dressPostman(ctx);
      const give = smooth(prog(ctx, 'b22.w6', 'b22.w8'));
      mom.pose('idle', lt, { reachR: mugAt.clone().add(V(0.12 * (1 - give), 0.02, 0.1 * (1 - give))), reachL: mugAt.clone().add(V(0.1, -0.06, 0.06)), lookAt: face(ctx, 'postman') });
      mom.face('smile', t);
      E.holdProp(ctx, mom, ctx.props.mug, { hand: 'handR', off: [0, -0.05, 0] }); ctx.props.mug.userData.set(t, {});
      const cl = E.catLadyAt(ctx); ctx.props.catBasket.position.set(cl.pos[0] + 0.35, cl.pos[1], cl.pos[2] + 0.1); ctx.props.catBasket.rotation.set(0, cl.yaw + 0.4, 0); ctx.props.catBasket.scale.set(1, 1, 1);   // full transform (deterministic across render orders)
      E.holdProp(ctx, ctx.cast.grandma, ctx.props.hotWater, { hand: 'both', off: [0, 0, 0.05] });
      E.shoot(ctx, { pos: V(-0.15, GY + 1.5, 19.6), target: face(ctx, 'postman').lerp(face(ctx, 'mom'), 0.5), fov: 44, frame: [0.5, 0.42], push: 0.06, u, handheld: 0.05, dof: 0.4, light: false });
      E.lightOn(ctx, 'postman', { key: 0.8, rim: 1 });
      E.blockingCheck(ctx, ['postman']);
    } },
  // S52 — 'Everyone runs inside.': macro on the tarmac where the loops join: my sneakers with our line curled round
  // them, her pink slippers with hers; my sleeping hand hangs between us and her two hands take hold of it
  { name: 'S52 feet + hands', start: 's52', ...E.LIT.morning, cast: ['me', 'pip'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.towHold(ctx);
      const hand = E.jointWorld(ctx.cast.me, 'handR');
      const mid = V((PLACE.meSun[0] + PLACE.pipSun[0]) / 2, GY + 0.42, (PLACE.meSun[1] + PLACE.pipSun[1]) / 2);
      // lower: the four feet with TWO separate curled lines low in frame, her two hands on mine at ≈ 40 % (well under
      // the red card)
      E.shoot(ctx, { pos: V(0.05, GY + 0.42, 26.95), target: mid.clone().setY(GY + 0.38), fov: 56, frame: [0.5, 0.52], push: 0.05, u, handheld: 0.03, dof: 0.4, light: false });
      E.focusOn(ctx, V(mid.x, GY + 0.1, mid.z), { aperture: 0.4 });
      E.lightOn(ctx, 'pip', { key: 0.6, rim: 0.8 });
      void hand;
    } },
  // S53 — 'Except us.': the bookend: SETUP R 2nd use, the frame-0 numbers turned round: my hood + headphones left,
  // Pip at my elbow holding my limp hand, and where she stood crying at frame 0: our own front door, open, in the sun
  { name: 'S53 bookend', start: 's53', ...E.LIT.morning, cast: ['me', 'pip'],
    camera: (ctx, lt, u) => E.setupR(ctx, lt, u, R_DOOR),
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.towHold(ctx);
      E.setupR(ctx, lt, u, R_DOOR);
      E.focusOn(ctx, V(0, PY + 1.25, 10.2), { aperture: 0.5 });
    } },
  // S54 — H5 'HUSS!' (Pip): low hero on her; she leans back and hauls her big brother home by his sleeping arm
  { name: 'S54 H5 Pip tows', start: 'b24-0.03', ...E.LIT.morning, cast: ['me', 'pip'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const h = E.hussBeat(ctx, ctx.t, { who: 'pip', beat: 'b24' });
      E.towHold(ctx, { t: h.t });
      E.lowHero(ctx, 'pip', { height: 0.35, angle: 0.5, fov: 46, frame: [0.55, 0.3], u });
      E.blockingCheck(ctx);
    } },
];
if (DBG) for (const sh of shots) { const up = sh.update; sh.update = (ctx, lt, u) => { up(ctx, lt, u); dbg(ctx, sh.name.split(' ')[0]); }; }

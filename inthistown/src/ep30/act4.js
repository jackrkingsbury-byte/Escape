// ep30 ACT 4 — "Twist and button" (b20–b25, 48.56–67.93 s): the door opens by itself, I land in the half-built crib,
// Dad's screwdriver, Mom's pickle, the scan card, Pip's bubble, the 3 s "inside her" hold, the flash-cuts, the morning,
// the sixth lantern, the thump, the last line and Pip's HUSS. Shots S41 … S57 (17 shots over 19.4 s).
// Preview: node render.mjs --timeline episodes/ep30/timeline.json --shots /src/ep30/shots.js --query "act=4" \
//            --scale 0.5 --preview 2 --previewDir out/ep30_act4 --workers 1 --timeout 3000
// Rules (kit.js header + showcase): handheld drift + DOF + subject light on every shot; world() drives doors / lanterns /
// crib / stool unless a shot lists the prop in options.manual; pose before reading joints; pure functions of ctx.t / lt.
import * as E from './kit.js';

const { V, clamp, lerp, smooth, T } = E;
const PI = Math.PI;
const PY = E.HOME.PORCH_Y;
const ease = (x) => smooth(clamp(x, 0, 1));
const ramp = (t, a, d) => smooth(clamp((t - a) / d, 0, 1));

// ─────────────────────────────────────────────── helpers ─────────────────────────────────────────────────────────
/** a point on `ch` in its root frame (body metres: +x = its left, +z = forward), world space */
const bodyPt = (ch, x, y, z) => { ch.root.updateMatrixWorld(true); return ch.root.localToWorld(V(x, y, z)); };
/** world centre of the box-room crib anchor */
const cribC = (ctx) => ctx.set.anchors['box.crib'].getWorldPosition(V(0, 0, 0));
/** where I lie in the wreck (head −x, feet +x, the flat-pack box beside my head) */
const ME_WRECK = (c) => [c.x + 0.05, 0.36, c.z + 0.05];
/** yaw that makes a character at `from` face the world point `to` */
const yawTo = (from, to) => Math.atan2(to[0] - from[0], to[2] - from[2]);
/** globe centre of our morning lantern i */
function globe(ctx, i, row = 'rowMorning') {
  const L = ctx.props[row].userData.lanterns[i]; L.updateMatrixWorld(true);
  return L.getWorldPosition(V(0, 0, 0)).add(V(0, -E.HOME.LANTERN.drop, 0));
}
/** S41 slow motion that ramps back to full speed: distance-time k 0..1 over `dur` (speed 0.3 → 1 from 0.4 s) */
function flyK(lt, dur) {
  const v = (x) => 0.3 + 0.7 * smooth(clamp((x - 0.4) / 0.35, 0, 1));
  const integ = (x) => { let s = 0; const n = 48, h = x / n; for (let i = 0; i < n; i++) s += v((i + 0.5) * h) * h; return s; };
  return clamp(integ(clamp(lt, 0, dur)) / integ(dur), 0, 1);
}
/** Mom in the box-room doorway (S43b, S44): jar tucked under her left arm, the tub in her left hand, the pickle in her
 *  right hand dipped half into it (pickle:false → the right hand does `reachR` instead) */
const MOM_DOOR = [-0.12, 0, -0.62];
function momWithPickle(ctx, lt, { pickle = true, reachR = null, face = 'shocked', headPitch = 0.35, lookAt = null } = {}) {
  const m = ctx.cast.mom, P = ctx.props;
  const tubP = bodyPt(m, 0.12, 1.12, 0.36);
  const params = { reachL: tubP.clone().add(V(0, -0.04, 0)), headPitch, ...(lookAt ? { lookAt } : {}) };
  params.reachR = pickle ? bodyPt(m, -0.05, 1.3, 0.38) : reachR;
  m.pose('idle', lt, params);
  m.face(face, ctx.t);
  const hl = E.jointWorld(m, 'handL');
  P.tub.position.copy(hl).add(V(0, -0.02, 0)); P.tub.rotation.set(0, m.root.rotation.y, 0);
  // the jar wedged under the left arm (against the ribs)
  P.jar.position.copy(bodyPt(m, 0.5, 0.86, 0.06)); P.jar.rotation.set(0, m.root.rotation.y + 0.4, -0.25);
  if (pickle) {
    const hr = E.jointWorld(m, 'handR');
    const tubTop = P.tub.position.clone().add(V(0, 0.15, 0));
    P.pickle.position.copy(hr.clone().lerp(tubTop, 0.62)); P.pickle.lookAt(tubTop.clone().add(V(0, -0.25, 0)));
    P.pickle.userData.set(ctx.t, { dip: 0.65, drip: 0.5 + 0.5 * Math.sin(ctx.t * 3.1) });
  }
}
/** my POV from the wreck: camera at my eye (head hidden), aimed at `at` (a cast id's face) with my two hands raised
 *  into the bottom corners of the frame (reach targets placed in front of the eye toward the target) */
function povFromWreck(ctx, lt, u, at, { fov = 70, frame = [0.5, 0.3], spread = 0.24, cam = null } = {}) {
  const me = ctx.cast.me;
  const eye = E.jointWorld(me, 'head', [0, 0.32, 0.12]);
  const tgt = E.subjectPoint(ctx, at, 'face');
  const f = tgt.clone().sub(eye).normalize(), right = new THREE_V().crossVectors(f, V(0, 1, 0)).normalize();
  const hand = (s) => eye.clone().addScaledVector(f, 0.55).addScaledVector(right, s * spread).add(V(0, -0.3, 0));
  me.pose('lie', lt, { arms: 'up', knees: 0.35, headLift: 0.75, cupBack: 'L', reachL: hand(-1), reachR: hand(1) });
  me.joints.head.visible = false;
  return E.shoot(ctx, { pos: eye, target: tgt, fov, frame, u, push: 0, dof: false, handheld: 0.06, drift: 0.02, light: false, ...(cam || {}) });
}
const THREE_V = E.THREE.Vector3;
/** S43a: a chunky screwdriver (act-local, ≈ 2× the kit's, bright orange handle) — built once */
let _bigSd = null;
function bigScrewdriver() {
  if (_bigSd) return _bigSd;
  const T3 = E.THREE, g = new T3.Group(); g.name = 'bigScrewdriver';
  const handle = new T3.Mesh(new T3.CylinderGeometry(0.055, 0.06, 0.24, 10), new T3.MeshStandardMaterial({ color: '#ff6a1a', roughness: 0.45 }));
  handle.rotation.x = PI / 2; handle.position.z = -0.04; handle.castShadow = true; g.add(handle);
  for (const z of [-0.12, 0.04]) { const band = new T3.Mesh(new T3.CylinderGeometry(0.062, 0.062, 0.03, 10), new T3.MeshStandardMaterial({ color: '#1d1d22', roughness: 0.6 })); band.rotation.x = PI / 2; band.position.z = z; g.add(band); }
  const shaft = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.014, 0.3, 8), new T3.MeshStandardMaterial({ color: '#d8dde2', metalness: 0.85, roughness: 0.25 }));
  shaft.rotation.x = PI / 2; shaft.position.z = 0.23; g.add(shaft);
  const tip = new T3.Mesh(new T3.BoxGeometry(0.036, 0.008, 0.04), shaft.material); tip.position.z = 0.39; g.add(tip);
  g.userData.set = () => {};
  return (_bigSd = g);
}
/** the morning family under the hatch (S55, S56): me on the stool (x +0.52), Pip on the ladder (x −0.52) */
const STOOL_X = 0.52, LADDER_X = -0.52, HATCH_Z = 6.6;

/** S56 (polish r1): the closing count. The lens is centred on the row's middle (x −0.15) so all six lanterns sit whole
 *  inside the frame edges, and the move is a slow pull-back with a slight tilt-up (never a push-in that crops the
 *  blank sixth); Mom stands back between Pip and me (her head below our faces), Dad kneels at the crib camera-right. */
const S56 = { mom: [-0.16, 0, 7.2], dad: [0.74, 0, 8.55] };
function camS56(ctx, lt, u) {
  const k = E.smooth(clamp(u, 0, 1));
  const pos = V(-0.15, 1.25, lerp(17.0, 17.3, k));
  const look = V(-0.15, lerp(1.02, 1.12, k), 7.0);
  ctx.cam.set({ pos, look, fov: 40 });
  E.handheld(ctx, 0.03, { seed: 56 });
}

/** S56 foreground dressing (polish r1): the porch front and top step in the bottom of the count frame were bare boards
 *  and brick — pumpkins on the step, Pip's yellow wellies by the mat, a potted geranium. Built once, static. */
let _s56Dress = null;
function s56Dressing() {
  if (_s56Dress) return _s56Dress;
  const T3 = E.THREE, g = new T3.Group(); g.name = 's56Dressing';
  const mat = (color, rough = 0.7) => new T3.MeshStandardMaterial({ color, roughness: rough });
  const add = (mesh, pos, scale) => { mesh.position.set(...pos); if (scale) mesh.scale.set(...scale); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
  const SY = E.HOME.PORCH_Y - 0.2;                                              // top of the first step
  const pumpkin = (x, y, z, sc, col) => {
    add(new T3.Mesh(new T3.SphereGeometry(0.2 * sc, 16, 12), mat(col, 0.55)), [x, y + 0.16 * sc, z], [1.15, 0.8, 1.15]);
    add(new T3.Mesh(new T3.CylinderGeometry(0.025 * sc, 0.03 * sc, 0.1 * sc, 6), mat('#4c6b2f')), [x, y + 0.33 * sc, z]);
  };
  pumpkin(-0.78, SY, 12.72, 1.1, '#e8822a'); pumpkin(-0.5, SY, 12.78, 0.65, '#f2a33a'); pumpkin(0.5, SY, 12.74, 0.85, '#e06f1f');
  // potted geranium on the step, camera-right of the pumpkins
  add(new T3.Mesh(new T3.CylinderGeometry(0.13, 0.1, 0.22, 14), mat('#b5552e', 0.8)), [0.22, SY + 0.11, 12.75]);
  for (let i = 0; i < 7; i++) { const a = i * 0.9; add(new T3.Mesh(new T3.SphereGeometry(0.075, 8, 6), mat(i % 3 === 0 ? '#e8483b' : '#4c8a3e', 0.8)), [0.22 + 0.08 * Math.cos(a), SY + 0.27 + 0.04 * (i % 2), 12.75 + 0.08 * Math.sin(a)]); }
  // Pip's yellow wellies on the porch by the mat
  const w = E.K.makeShoePair('pipWellies'); w.position.set(0.4, E.HOME.PORCH_Y, 12.2); w.rotation.y = 0.5; g.add(w);
  return (_s56Dress = g);
}
// the S57 bookend camera: SETUP A's low kid-height angle toward the front door, tight (fov 38) — dev D13 numbers
function camS57(ctx, lt, u) {
  E.pushIn(ctx, { pos: [0.0, 0.55, 1.6], look: [0.0, 0.55 + Math.tan(16 * PI / 180) * 10, 11.6], fov: 38 }, 0.05, { u });
  E.handheld(ctx, 0.06, { seed: 57 });
}

// ═══════════════════════════════════════════════ SHOTS ═══════════════════════════════════════════════════════════
export const shots = [
  // ── b20 CLIMAX PAYOFF ───────────────────────────────────────────────────────────────────────────────────────────
  // S41 ('The door just opens.'): from inside the box room, low, looking out through the wide-open door down the dark
  // hall: me flying through shoulder-first in slow motion that ramps back to full speed; Dad flattened against the east
  // wall past the free edge of the door leaf, still holding its handle. Warm work lamp key, the half-yellow wall behind
  // the camera, the hall's lantern glow at the vanishing point.
  { name: 'A4 S41 fly-in', start: 'b20', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me', 'dad'],
    update(ctx, lt, u) {
      const dur = T(ctx, 's42') - T(ctx, 'b20');
      const k = flyK(lt, dur);
      const z = lerp(0.9, -1.35, k), x = lerp(0.05, -0.2, k), y = 0.3 + 0.3 * Math.sin(PI * clamp(0.25 + k * 0.75, 0, 1));
      ctx.place('me', [x, y, z], { yaw: PI + 0.12 });
      ctx.cast.me.pose('fly', lt, { variant: 'shoulder' }); ctx.cast.me.face(k < 0.55 ? 'huss' : 'shocked', ctx.t);
      // Dad behind the door: back toward the east wall, clear of the swing (polish r2: the open leaf lies along
      // x 0.58 → 0.79, z −0.08 → −1.22; at 0.97 it cut through his body and its lit edge ran down his face), his right
      // arm out to the leaf's handle (≈ 0.77, 1.0, −1.14 on his side)
      ctx.place('dad', [1.22, 0, -0.78], { yaw: -PI / 2 - 0.8 });
      ctx.cast.dad.pose('idle', lt, { reachR: V(0.86, 1.0, -1.12), reachL: 'chest', headYaw: -0.25, headPitch: 0.05 });
      ctx.cast.dad.face('shocked', ctx.t);
      E.pushIn(ctx, { pos: [0.2, 1.25, -3.6], look: [0.75, 1.6, 0.4], fov: 66 }, 0.07, { u });   // polish r2: wider so Dad's face clears the left edge
      E.handheld(ctx, 0.06, { seed: 41 });
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      E.lightOn(ctx, 'me', { key: 0.35, rim: 1.0 });                  // polish r2: 0.6 burned Dad's stripes out
      E.lookFrame(ctx, { bloom: { strength: 0.07, threshold: 0.95 } });
      E.blockingCheck(ctx, ['me', 'dad']);
    } },

  // S42 ('I land in a half-built crib.'): top-down god shot: I crash into the crib, its slatted sides fall flat around
  // me like petals (world: cribLand), a dust puff; the flat-pack box with the big crib drawing beside my head; the paint
  // tray rocks. Sweat face = I have wrecked their surprise.
  { name: 'A4 S42 topDown crib land', start: 's42', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.dustPuff); },
    update(ctx, lt, u) {
      const c = cribC(ctx), land = T(ctx, E.EV.cribLand);
      const w = ME_WRECK(c);
      const fall = clamp((ctx.t - land + 0.12) / 0.12, 0, 1);                 // the last 0.12 s of the flight
      if (fall < 1) {
        ctx.place('me', [w[0] + 0.25 * (1 - fall), lerp(1.0, 0.36, fall), w[2]], { yaw: -PI / 2 });
        ctx.cast.me.pose('fly', lt, { variant: 'flail' });
      } else {
        const bounce = 0.06 * Math.exp(-(ctx.t - land) * 7) * Math.abs(Math.sin((ctx.t - land) * 16));
        ctx.place('me', [w[0], w[1] + bounce, w[2]], { yaw: PI / 2 });
        ctx.cast.me.pose('lie', lt, { arms: 'out', knees: 0.3, headLift: 0.25 });
      }
      ctx.cast.me.face(ctx.t < land + 0.45 ? 'shocked' : 'sweat', ctx.t);
      const dp = ctx.props.dustPuff; dp.position.set(c.x, 0.05, c.z); dp.userData.set(ctx.t, { at: land });
      E.topDown(ctx, 'me', { maxY: 3.25, fov: 60, lean: 0.35, point: c.clone().add(V(-0.15, 0.3, 0.45)), u, dof: 0.25 });
      if (ctx.t >= land) ctx.cam.shake(0.45 * Math.exp(-(ctx.t - land) / 0.12), ctx.t, 42, 3);   // the crash
      E.lightOn(ctx, 'me', { key: 0.75, rim: 0.9 });
    } },

  // S43a ('Dad's holding a screwdriver.'): my POV from the wreck, my hands up in frame: Dad looming in striped
  // pyjamas, screwdriver in his fist, guilty sweat grin; behind him the half-yellow wall, the roller and the dripping tin.
  { name: 'A4 S43a pov Dad screwdriver', start: 's43', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me', 'dad'],
    setup(ctx) { ctx.add(bigScrewdriver()); },
    update(ctx, lt, u) {
      // critic fix: Dad stands back against the half-yellow north wall (tin + roller at his feet) and holds up a CHUNKY
      // bright-handled screwdriver at chest height, tip toward the lens
      const c = cribC(ctx), w = ME_WRECK(c);
      ctx.place('me', w, { yaw: PI / 2 });
      ctx.cast.me.pose('lie', lt, { arms: 'up', knees: 0.35, headLift: 0.75, cupBack: 'L' });
      const dp = [0.3, 0, -3.3];
      const myHead = E.jointWorld(ctx.cast.me, 'head');
      ctx.place('dad', dp, { yaw: yawTo(dp, [myHead.x, 0, myHead.z]) + 0.2 });
      const d = ctx.cast.dad;
      d.pose('idle', lt, { reachR: bodyPt(d, -0.42, 0.98, 0.42), reachL: 'side', lookAt: myHead, headPitch: 0.25 });
      d.face('sweat', ctx.t);
      const sd = bigScrewdriver();
      E.holdProp(ctx, d, sd, { hand: 'handR', aim: myHead.clone().add(V(0, 0.35, 0)) });
      povFromWreck(ctx, lt, u, 'dad', { fov: 80, frame: [0.5, 0.27] });
      E.focusOn(ctx, 'dad', { aperture: 0.3 });
      E.lightOn(ctx, 'dad', { key: 0.75, rim: 1 });
    } },

  // S43b ('Mom's dipping a pickle in ice cream.'): on 'Mom' the POV whips past Dad to the doorway: Mom in her robe and
  // bun (the fridge silhouette, now in warm light), the pickle jar under one arm, the tub in her hand, a pickle frozen
  // halfway into it, 'shocked'; Pip peeks from behind the robe. The dark hall to the lantern glow behind them.
  { name: 'A4 S43b pov whip Mom pickle', start: 'pov_whip', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me', 'mom', 'pip'],
    setup(ctx) { ctx.add(ctx.props.jar); ctx.add(ctx.props.tub); ctx.add(ctx.props.pickle); },
    update(ctx, lt, u) {
      const c = cribC(ctx), w = ME_WRECK(c);
      ctx.place('me', w, { yaw: PI / 2 });
      ctx.cast.me.pose('lie', lt, { arms: 'up', knees: 0.35, headLift: 0.75, cupBack: 'L' });
      const myHead = E.jointWorld(ctx.cast.me, 'head');
      ctx.place('mom', MOM_DOOR, { yaw: yawTo(MOM_DOOR, [myHead.x, 0, myHead.z]) });
      momWithPickle(ctx, lt, { lookAt: myHead });
      const pp = [-0.62, 0, -0.28];
      ctx.place('pip', pp, { yaw: yawTo(pp, [myHead.x, 0, myHead.z]) - 0.2 });
      ctx.cast.pip.pose('peer', lt, { headYaw: -0.3, headPitch: 0.2, blanket: 'drag', reachL: E.jointWorld(ctx.cast.mom, 'hips', [0.3, 0.1, 0]) });
      ctx.cast.pip.face('shocked', ctx.t);
      povFromWreck(ctx, lt, u, 'mom', { fov: 66, frame: [0.5, 0.27] });
      E.whipIn(ctx, { dur: 0.3, angle: 0.9, dir: -1 });
      E.focusOn(ctx, 'mom', { aperture: 0.3 });
      E.lightOn(ctx, 'mom', { key: 0.9, rim: 1 });
      E.blockingCheck(ctx, ['mom', 'pip']);
    } },

  // ── b21 TWIST: the prop reveal ──────────────────────────────────────────────────────────────────────────────────
  // S44 ('Mom holds up a tiny black picture.'): macro insert (fov 22): Mom's hand lifts the glossy black scan card out
  // of her robe pocket — the bright fan, one white bean; her smile soft above it. (A tiny fast heartbeat under it.)
  { name: 'A4 S44 insert scan card', start: 'b21', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['mom'],
    setup(ctx) { ctx.add(ctx.props.scan); ctx.add(ctx.props.tub); ctx.add(ctx.props.jar); },
    update(ctx, lt, u) {
      // polish r3: the twist prop is the hero. The card is already up out of the pocket after 0.25 s and held by its
      // bottom edge (her hand under it, not covering it); the lens frames the card alone at ≈ 80 % of the frame width,
      // square-on so it is sharp, and her robe / the tub fall away behind into a soft warm blur
      ctx.place('mom', MOM_DOOR, { yaw: PI + 0.35 });
      const m = ctx.cast.mom;
      const k = ease(lt / 0.25);
      const pocket = bodyPt(m, -0.3, 1.0, 0.3), up = bodyPt(m, -0.08, 1.2, 0.46);
      momWithPickle(ctx, lt, { pickle: false, reachR: pocket.clone().lerp(up, k), face: lt < 0.5 ? 'neutral' : 'smile', headPitch: 0.45 });
      const card = ctx.props.scan;
      card.userData.set(ctx.t, { glow: 0.85 + 0.15 * k });
      const hr = E.jointWorld(m, 'handR');
      const cardC = hr.clone().add(V(0, 0.125, 0));                    // her fingers just under its bottom edge
      E.insert(ctx, cardC, { angle: 0.3, size: 0.15, fill: 0.34, fov: 26, elev: 6, frame: [0.5, 0.36], dof: 1.0, u, key: 0.75, rim: 0.7 });
      const cp = ctx.cam.state.pos.clone();
      card.position.copy(cardC).addScaledVector(cp.clone().sub(cardC).normalize(), 0.075);   // in front of her fingers
      card.lookAt(cp);
      E.focusOn(ctx, card, { aperture: 1.2 });
      E.lookFrame(ctx, { bloom: { strength: 0.06, threshold: 0.97 } });
    } },

  // S45 (THE HOLD, 3.05 s: 'And Pip whispers: is that the other one?' → 'It was never following Mom:'): from INSIDE the
  // box room at Pip's eye height, looking out through the open door down the whole dark hall to the five soft lantern
  // glows at the front-door glass. Slow push-in. Pip steps out from behind the robe, looks from the card up to Mom's
  // stomach (bubble 3), Mom nods with a smile; focus pulls from the card to Pip's face (scared → smile); she leans in
  // and presses her ear to Mom's stomach, Mom's hand on her head. I sit up in the wreck at the frame edge, soft.
  { name: 'A4 S45 the hold', start: 's45', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['mom', 'pip', 'me'],
    setup(ctx) { ctx.add(ctx.props.scan); },
    update(ctx, lt, u) {
      const t = ctx.t, bub = T(ctx, 'bub3') - T(ctx, 's45');
      const m = ctx.cast.mom, p = ctx.cast.pip;
      const camPos = V(0.45, 1.1, -3.5);
      // a V opening to the lens (showcase S16): Mom on the west side of the doorway turned toward Pip and the camera,
      // the hall's vanishing point (five lantern glows) stays clear on Pip's other side
      const momP = [-0.52, 0, -0.5];
      ctx.place('mom', momP, { yaw: PI / 2 + 0.5 });
      // Pip: steps out from behind the robe (0 → 0.7 s), looks at the card, then up (bubble), then leans in (1.6 → 2.3)
      const step = ease(lt / 0.35), lean = ease((lt - 1.6) / 0.7);     // (critic fix) out from behind the robe by 0.35 s
      ctx.place('pip', [lerp(-0.7, -0.05, step), 0, lerp(-0.05, -0.5, step)], { yaw: -PI / 2 - 0.5 });
      // Mom: card at her chest tilted down to Pip; nods after the bubble; left hand comes to Pip's head as she leans in
      const nod = lt > bub + 0.25 && lt < bub + 1.1 ? 0.18 * Math.sin((lt - bub - 0.25) * 7.4) : 0;
      // polish r2: through Pip's line the card drops 0.15 m (it sat edge-on beside her eye) and Mom stays upright
      // (head up 0.15, not 0.4) until bub + 0.85, so her nod + smile read clear of the bubble; then she leans in
      const drop = 0.15 * ease((lt - bub + 0.25) / 0.2) * (1 - ease((lt - bub - 0.85) / 0.3));
      const momUp = ease((lt - bub - 0.85) / 0.45);                    // 0 = upright for the line, 1 = leaning over Pip
      const cardHand = () => bodyPt(m, 0.18, 0.95 - drop, 0.4);        // (critic fix) low, at Pip's chest height, between them
      m.pose('idle', lt, { reachR: cardHand(), reachL: 'belly', headPitch: lerp(0.15, 0.4, momUp) + nod, faceCam: 0.35, cam: camPos });
      if (lean > 0) {
        p.pose('leanIn', lt, { lean: 0.7 * lean, side: 'L', hands: 'hug', faceCam: 0.8, cam: camPos });
        const ph = E.jointWorld(p, 'head', [0, 0.5, 0]);
        m.pose('idle', lt, { reachR: cardHand(), reachL: ph.lerp(bodyPt(m, 0.15, 0.95, 0.35), 1 - lean), headPitch: 0.5 + nod, faceCam: 0.3, cam: camPos });
      } else {
        const lookCard = lt < bub;
        p.pose('idle', lt, { blanket: 'drag', headPitch: lookCard ? 0.15 : -0.3, faceCam: lookCard ? 0.6 : 0.75, cam: camPos });   // 3/4 to the lens through the question
      }
      p.face(lt < bub + 0.45 ? (lt < bub ? 'shocked' : 'scared') : 'smile', t);
      m.face('smile', t);
      const card = ctx.props.scan;
      card.position.copy(E.jointWorld(m, 'handR')).add(V(0, 0.06, 0));
      card.userData.set(t, { glow: 0.8 });
      card.lookAt(camPos.clone().lerp(E.jointWorld(p, 'head'), 0.15));
      // me sitting up in the wreck in the left foreground (soft, my back to the lens), one ear cup still pushed back
      ctx.place('me', [0.98, 0.04, -2.45], { yaw: -0.15 });
      ctx.cast.me.pose('lie', lt, { arms: 'side', headLift: 0.9, knees: 0.55, cupBack: 'L' }); ctx.cast.me.face('shocked', t);
      // polish r2: framed 0.04 higher, and tilting down with Pip's lean, so her face stays above the caption band
      E.shoot(ctx, { pos: camPos, target: V(-0.2, 1.2, -0.5), fov: 58, frame: [0.6, 0.43 - 0.06 * lean], push: 0.08, u, dof: false, handheld: 0.04, drift: 0.02, lightTarget: 'pip', key: 0.42, rim: 0.6 });
      E.lookFrame(ctx, { bloom: { strength: 0.08, threshold: 0.95 } });
      ctx.bubble.anchor('pip', { screen: [0.3, 0.205] });              // polish r2: over the dark hall, off Mom's face
      E.focusPull(ctx, card, p, clamp((lt - (bub - 0.1)) / 0.7, 0, 1), { aperture: 0.5 });
      E.blockingCheck(ctx, ['mom', 'pip']);
      if (lt >= bub && lt < bub + 0.85) {          // (critic fix) Pip's face must be clear of the card + Mom's hand for her line
        const pf = E.subjectPoint(ctx, 'pip', 'face'), cp = card.getWorldPosition(V(0, 0, 0)), cam = ctx.cam.state.pos;
        const d = pf.clone().sub(cam), q = cp.clone().sub(cam), along = q.dot(d) / d.lengthSq();
        if (along > 0 && along < 1 && q.clone().sub(d.clone().multiplyScalar(along)).length() < 0.16) console.warn(`[blocking] S45: the scan card sits on the lens→Pip line at t ${ctx.t.toFixed(2)}`);
      }
    } },

  // ── b22 TWIST: the reframe (flash-cuts from earlier clues, the world shown at those times) ─────────────────────────
  // S46 ('it was inside', ≈0.6 s): Mom's belly laugh on the porch at dusk (S14), both hands on her stomach, centre frame
  { name: 'A4 S46 flash belly laugh', start: 's46', set: 'home', lighting: 'dusk', options: { ...E.DUSK_OUT, frontDoorOpen: 0.9, worldT: 15.55, porchGlow: 0.12 }, room: null,
    cast: ['momDay', 'dadDay', 'pipDay'],
    post: { exposure: 0.62 },                          // polish r2: S14's porch exposure (her forehead + hair burned out)
    update(ctx, lt, u) {
      const mp = [1.2, PY, 11.65];
      ctx.place('momDay', mp, { yaw: -0.35 });
      ctx.cast.momDay.pose('laugh', 0.3 + lt, { reachL: 'belly', reachR: 'belly', headPitch: -0.3 }); ctx.cast.momDay.face('laugh', ctx.t);
      ctx.place('dadDay', [0.5, 0, 10.0], { yaw: -0.25 }); ctx.cast.dadDay.pose('crossArms', lt); ctx.cast.dadDay.face('smile', ctx.t);
      ctx.place('pipDay', [-0.2, 0, 10.05], { yaw: 0.25 }); ctx.cast.pipDay.pose('idle', lt, { headPitch: -0.15 }); ctx.cast.pipDay.face('scared', ctx.t);
      E.shoot(ctx, { pos: V(0.55, 1.25, 13.75), target: E.subjectPoint(ctx, 'momDay', 'chest'), fov: 46, frame: [0.5, 0.6], push: 0.1, u, dof: false, handheld: 0.06, bounds: null });
      E.focusOn(ctx, 'momDay', { aperture: 0.4, part: 'chest' });
      E.lightOn(ctx, 'momDay', { key: 0.45, rim: 0.7 });
      E.lookFrame(ctx, { bloom: { strength: 0.06, threshold: 0.97 } });
    } },

  // S47 ('her.', ≈0.45 s): the paint tin with yellow drips and the roller behind Dad's back (S27), low over his heels
  { name: 'A4 S47 flash tin', start: 's47', set: 'home', lighting: 'night_lamp', options: { lamp: 0, kitchenLight: 0.45, worldT: 35.7 }, cast: ['dad'],
    setup(ctx) { ctx.add(ctx.props.heldTin); ctx.add(ctx.props.heldRoller); },
    update(ctx, lt, u) {
      const d = ctx.cast.dad;
      ctx.place('dad', [-0.4, 0, 5.95], { yaw: 0.85 });
      d.pose('idle', lt, { reachL: 'behindBack', reachR: 'behindBack', headYaw: -0.4 }); d.face('sweat', ctx.t);
      const hp = E.jointWorld(d, 'handR').lerp(E.jointWorld(d, 'handL'), 0.5);
      const tin = ctx.props.heldTin; tin.position.copy(hp).add(V(0, -0.3, 0)); tin.rotation.set(0, 0.85 + PI, 0);
      tin.userData.set(ctx.t, { handle: 1 });
      E.holdProp(ctx, d, ctx.props.heldRoller, { hand: 'handL', aim: E.jointWorld(d, 'handL').add(V(0.35, -0.3, -0.45)) });
      // polish r3: the lens swings round the tin (angle 0.85 → 1.6) so the yellow drips + the sunshine blob face it and
      // the dark lettering band no longer sits across the upper label like a censor bar; the roller stays at the edge
      E.insert(ctx, tin, { angle: 1.6, offset: [0, 0.12, 0], size: 0.55, fill: 0.5, fov: 26, elev: 4, frame: [0.5, 0.42], dof: 0.8, u, key: 0.9, rim: 0.9 });
    } },

  // S49 ('The whole street', ≈0.65 s): the seven cousins next door at their porch rail, grinning and waving at our
  // porch (S14), now in focus; their seven lanterns over them, their mom at the door
  { name: 'A4 S49 flash cousins', start: 's49', set: 'home', lighting: 'dusk', options: { ...E.DUSK_OUT, worldT: 15.55 }, room: null,
    cast: [...E.COUSIN_IDS, 'neighbourMom'],
    update(ctx, lt, u) {
      E.stageStreet(ctx, 15.55 + lt);
      E.COUSIN_IDS.forEach((id, i) => {                      // flash-cut restage: a staggered double row along the rail
        const back = i % 2, z = 10.62 + i * 0.27;
        ctx.place(id, [10.42 + 0.34 * back, PY, z], { yaw: -PI / 2 + 0.12 * (i - 3) });
        ctx.cast[id].pose(i % 2 ? 'wave' : 'cheer', 15.55 + lt + i * 0.37, { speed: 0.9 + 0.1 * (i % 3) });
      });
      const mid = E.subjectPoint(ctx, 'cousin4', 'face');
      E.shoot(ctx, { pos: V(7.55, PY + 1.4, 11.5), target: mid.clone().add(V(0, -0.05, 0)), fov: 54, frame: [0.5, 0.36], push: 0.08, u, dof: false, handheld: 0.06, bounds: null });
      E.focusOn(ctx, 'cousin4', { aperture: 0.3 });
      E.lightOn(ctx, 'cousin4', { key: 0.5, rim: 0.8 });
    } },

  // S49b ('knew' + pause, ≈0.42 s): cut-in on the yellow-ribbon parcel on our top step, tiny knitted socks poking out
  { name: 'A4 S49b flash parcel socks', start: 's49b', set: 'home', lighting: 'dusk', options: { ...E.DUSK_OUT, worldT: 27.2 }, room: null, cast: [],
    update(ctx, lt, u) {
      const pc = ctx.props.parcel;
      pc.userData.set(ctx.t, { socks: 0.7 + 0.3 * ease(lt / 0.3) });      // the (sets.js) blue-and-yellow socks pulled up out of the box
      E.insert(ctx, pc, { angle: PI + 0.45, offset: [0, 0.12, 0], size: 0.42, fill: 0.55, fov: 24, elev: 24, frame: [0.5, 0.4], dof: 0.9, u, key: 0.5, rim: 0.6, bounds: null });
    } },

  // S50 ('Except me.'): top-down: I lie in the wreck of the crib; Pip, Mom and Dad lean in from three edges of the
  // frame and Pip's arms go round my neck. My sheepish smile in the middle, a crib slat stuck through my hood,
  // headphones on. Dips through white into the morning (centre 'b23').
  { name: 'A4 S50 topDown family', start: 's50', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me', 'pip', 'mom', 'dad'],
    setup(ctx) { ctx.add(ctx.props.slat); },
    update(ctx, lt, u) {
      const c = cribC(ctx), w = ME_WRECK(c), me = ctx.cast.me;
      ctx.place('me', w, { yaw: PI / 2 });
      me.pose('lie', lt, { arms: 'side', knees: 0.3, headLift: 0.15 }); me.face('smile', ctx.t);
      // polish r3: a HIGH 3/4 from the doorway side, under the star mobile (it hangs at 2.7 m right over the wreck, so a
      // true top-down from the ceiling always cut a head): I lie across the bottom of the frame, head lifted, face to the
      // lens; behind me the family kneel close in a row facing the lens like a family photo — Pip with her arms round my
      // neck, Mom at my head, Dad at my shoulder — all four faces open, nobody cropped
      const head = E.jointWorld(me, 'head'), neck = E.jointWorld(me, 'head', [0, -0.05, 0]);
      const camPos = V(head.x + 0.5, 2.36, head.z + 1.95);
      const pp = [head.x + 0.22, 0, head.z - 0.5];
      ctx.place('pip', pp, { yaw: 0.15 });
      ctx.cast.pip.pose('hugNeck', lt, { target: neck, kneel: true, side: 'R', faceCam: 0.9, cam: camPos }); ctx.cast.pip.face('relieved', ctx.t);
      const mp = [head.x - 0.32, 0, head.z - 0.72], dp = [head.x + 0.98, 0, head.z - 0.62];
      ctx.place('mom', mp, { yaw: 0.35 });
      ctx.place('dad', dp, { yaw: -0.3 });
      ctx.cast.mom.pose('kneel', lt, { hands: 'lap', reachL: 'belly', faceCam: 0.85, cam: camPos }); ctx.cast.mom.face('smile', ctx.t);
      ctx.cast.dad.pose('kneel', lt, { hands: 'lap', faceCam: 0.85, cam: camPos }); ctx.cast.dad.face('grin', ctx.t);
      // the slat through my hood
      const sl = ctx.props.slat;
      sl.position.copy(E.jointWorld(me, 'head', [0.05, -0.15, -0.3])); sl.rotation.set(0.3, 0.2, 1.25);
      E.shoot(ctx, { pos: camPos, target: head.clone().add(V(0.18, 0.5, -0.45)), fov: 66, frame: [0.5, 0.26], push: 0.04, u, dof: 0.1, handheld: 0.04, light: false, bounds: null });
      E.blockingCheck(ctx, ['me', 'pip', 'mom', 'dad']);
      E.lightOn(ctx, 'me', { key: 0.8, rim: 0.8 });
      E.dipWhite(ctx, T(ctx, 'b23') - 0.05, { dur: 0.2, hold: 0.04 });   // polish r3: shorter, centred just before the cut → clear by b23 + 0.05
    } },

  // ── b23 BUTTON: next morning ────────────────────────────────────────────────────────────────────────────────────
  // S51 ('Next morning,'): from the porch through the open front door, sun pouring down the hall: across the top hang our
  // five lanterns (the fifth tag now BABY in crayon); inside I am on my knees rebuilding the crib with Dad's screwdriver,
  // Pip hands me a slat; Mom with a hand on her stomach, Dad holding the instruction sheet upside down.
  { name: 'A4 S51 morning porch', start: 'b23', set: 'home', lighting: 'morning', options: { shafts: 0.04, dust: 0, outdoors: true }, room: null,
    cast: ['me', 'pipDay', 'momDay', 'dadDay'],
    setup(ctx) { ctx.add(ctx.props.slat); ctx.add(ctx.props.screwdriver); ctx.add(ctx.props.sheet); },
    update(ctx, lt, u) {
      // critic fixes: the white dip is short (clear by b23 + 0.15), the veil is cut (shafts 0.12, exposure 0.8, low
      // bloom) so blacks are black, and the family FACES the porch: me kneeling on the far side of the crib working on
      // it 3/4 to the lens, Pip handing me a slat, Mom with a hand on her stomach, Dad with the sheet upside down
      // polish r3: I kneel at the NEAR end of the crib (no rail between me and the lens), 3/4 to the door, my face up
      // and open in the morning light while I work the screwdriver into the corner post
      const camP = V(-0.1, 1.2, 15.6);
      ctx.place('me', [0.98, 0, 8.55], { yaw: -0.55 });
      ctx.cast.me.pose('kneel', lt, { hands: 'work', headPitch: 0.0, faceCam: 0.55, cam: camP }); ctx.cast.me.face('smile', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.screwdriver, { hand: 'handR', aim: V(0.75, 0.5, 8.2) });
      ctx.place('pipDay', [-0.5, 0, 7.55], { yaw: 0.75 });
      ctx.cast.pipDay.pose('idle', lt, { reachR: 'out' }); ctx.cast.pipDay.face('grin', ctx.t);
      E.holdProp(ctx, ctx.cast.pipDay, ctx.props.slat, { hand: 'handR', off: [0, 0, 0.05] });
      ctx.props.slat.rotation.set(0.2, 0, 1.2);
      ctx.place('momDay', [-0.65, 0, 6.5], { yaw: 0.3 });
      ctx.cast.momDay.pose('idle', lt, { reachL: 'belly', reachR: 'belly' }); ctx.cast.momDay.face('smile', ctx.t);
      ctx.place('dadDay', [0.85, 0, 6.6], { yaw: -0.35 });
      ctx.cast.dadDay.pose('idle', lt, { reachL: 'chest', reachR: 'chest' }); ctx.cast.dadDay.face('sweat', ctx.t);
      E.holdProp(ctx, ctx.cast.dadDay, ctx.props.sheet, { hand: 'both', off: [0, 0.05, 0.1] }); ctx.props.sheet.rotation.set(0, 0, PI);
      E.pushIn(ctx, { pos: [-0.1, 1.2, 15.6], look: [0.1, 1.08, 7.0], fov: 44 }, 0.06, { u });
      E.handheld(ctx, 0.05, { seed: 51 });
      E.focusOn(ctx, 'me', { aperture: 0.12 });
      E.lightOn(ctx, 'me', { key: 0.7, rim: 0.6 });
      E.lookFrame(ctx, { exposure: 0.68, bloom: { strength: 0.03, threshold: 0.98 }, grade: { contrast: 1.16 } });   // polish r3: less haze
      E.blockingCheck(ctx, ['me', 'pipDay', 'momDay', 'dadDay']);
      E.dipWhite(ctx, T(ctx, 'b23') - 0.05, { dur: 0.2, hold: 0.04 });   // polish r3: shorter, centred just before the cut → clear by b23 + 0.05
    } },

  // S52 ('lantern number 6 lights up.'): macro insert on the beam from the porch, the mirror of S03: beside BABY the
  // sixth paper lantern unfolds and catches with a flare (world: sixthLights). Its tag is blank.
  { name: 'A4 S52 insert sixth lantern', start: 's52', set: 'home', lighting: 'morning', options: { shafts: 0.12, outdoors: true }, room: null, cast: [],
    update(ctx, lt, u) {
      const g4 = globe(ctx, 4), g5 = globe(ctx, 5);
      const mid = g4.clone().lerp(g5, 0.5).add(V(0, -0.14, 0));
      const settle = ease(lt / 1.2);
      const pos = mid.clone().add(V(0.25 - 0.08 * settle, -0.62, 2.25 - 0.25 * settle));
      E.shoot(ctx, { pos, target: mid, fov: 24, frame: [0.5, 0.33], push: 0, dof: false, handheld: 0.04, drift: 0.01, key: 0.4, rim: 0.4, bounds: null });
      E.focusOn(ctx, g5, { aperture: 0.8 });
      E.lookFrame(ctx, { exposure: 0.68, bloom: { strength: 0.07, threshold: 0.95 } });     // the wood no longer near-white: the red crayon BABY reads
    } },

  // S54 ('Something thumps in the attic.'): from the ceiling hatch looking down: four faces snap upward at once
  // (reverse shot of everyone staring); dust sifts down past the lens from the hatch edges (world: thump).
  { name: 'A4 S54 hatch looks down', start: 's54', set: 'home', lighting: 'morning', options: { shafts: 0.4, manual: ['stool', 'ladder'] }, cast: ['me', 'pipDay', 'momDay', 'dadDay'],
    update(ctx, lt, u) {
      // critic fix: the four of us RING the spot under the hatch so all four faces fit the god shot and snap up at once
      // (Mom and Dad kneel at the crib parts top / bottom of the portrait frame, Pip and me left / right); stool + ladder
      // are not back yet
      for (const k of ['stool', 'ladder']) { const o = ctx.props[k]; if (o.parent) o.parent.remove(o); }
      // polish r3: the lens at the hatch looks DOWN-AND-NORTH at the four of us kneeling two by two just north of the
      // hatch (Pip + me in front, Mom + Dad a metre behind: the back pair sits higher in the portrait frame), not straight
      // down at heads 1.2 m from a 78° lens: a narrower lens, every face whole and undistorted when we snap up to stare
      const th = T(ctx, E.EV.thump), up = ramp(ctx.t, th - 0.02, 0.12);
      const camPos = V(0.0, 2.6, 6.75);
      const look = (id, pos, yaw, pre) => {
        ctx.place(id, pos, { yaw });
        const ch = ctx.cast[id];
        ch.pose(pre.action, ctx.t, { ...pre.params, ...(up > 0.5 ? { lookAt: camPos } : { headPitch: 0.45 }) });
        ch.face(up > 0.5 ? 'shocked' : 'smile', ctx.t);
      };
      look('dadDay', [0.36, 0, 3.9], -0.14, { action: 'kneel', params: { hands: up > 0.5 ? 'lap' : 'work' } });
      look('momDay', [-0.36, 0, 3.95], 0.14, { action: 'kneel', params: { hands: 'lap' } });
      look('me', [0.3, 0, 5.3], -0.1, { action: 'kneel', params: { hands: up > 0.5 ? 'lap' : 'work' } });
      look('pipDay', [-0.3, 0, 5.55], 0.1, { action: 'idle', params: {} });            // Pip stands (her face clears the captions)
      E.shoot(ctx, { pos: camPos, target: V(0.0, 0.95, 4.7), fov: 64, frame: [0.5, 0.33], push: 0.04, u, dof: false, handheld: 0.05 + 0.12 * Math.exp(-Math.max(0, ctx.t - th) * 6) * (ctx.t >= th ? 1 : 0), bounds: null, lightTarget: 'me', key: 0.6, rim: 0.6 });
      E.focusOn(ctx, 'pipDay', { aperture: 0.15 });
      E.blockingCheck(ctx, ['me', 'pipDay', 'momDay', 'dadDay']);
    } },

  // ── b24 BUTTON: the last line ───────────────────────────────────────────────────────────────────────────────────
  // S55 ('In this town, lanterns are never wrong:'): low hero from the hall: I plant the step stool under the hatch
  // again; Pip is already up on her ladder beside me, the frying pan on her head as a helmet, the torch in her fist.
  // She is hunting with me now. Behind us the hall runs to the open box-room door and its yellow wall.
  { name: 'A4 S55 lowHero stool', start: 'b24', set: 'home', lighting: 'morning', options: { shafts: 0.4, manual: ['stool'] }, cast: ['me', 'pipDay'],
    setup(ctx) { ctx.add(ctx.props.stool); ctx.add(ctx.props.pan); ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, pip = ctx.cast.pipDay, st = ctx.props.stool;
      const k = ease(lt / 0.5);                                     // the stool comes down onto the floor
      ctx.place('me', [STOOL_X + 0.05, 0, HATCH_Z + 0.55], { yaw: PI - 0.1 });
      if (lt < 0.55) me.pose('crouch', lt, { depth: 0.55 * (1 - k * 0.6), hands: 'none', reachL: bodyPt(me, 0.22, lerp(1.0, 0.68, k), 0.42), reachR: bodyPt(me, -0.22, lerp(1.0, 0.68, k), 0.42) });
      else me.pose('idle', lt, { headPitch: -0.35 - 0.15 * ease((lt - 0.55) / 0.4), reachR: 'point' });
      me.face(lt < 0.55 ? 'determined' : 'grin', ctx.t);
      st.position.set(STOOL_X, lerp(0.32, 0, k), HATCH_Z + lerp(0.1, 0, k)); st.rotation.set(0, PI, 0); st.userData.set(ctx.t, {});
      const ld = ctx.props.ladder;
      ctx.place('pipDay', [LADDER_X, ld.userData.topY, HATCH_Z], { yaw: PI - 0.25 });
      pip.pose('idle', lt, { reachR: 'up', reachL: 'chest', headPitch: -0.25 }); pip.face('determined', ctx.t);
      // frying-pan helmet + torch
      const pan = ctx.props.pan; pan.position.copy(E.jointWorld(pip, 'head', [0, 0.66, 0])); pan.rotation.set(PI, pip.root.rotation.y + 0.6, 0);
      const tr = ctx.props.torch; E.holdProp(ctx, pip, tr, { hand: 'handR', aim: V(0, 2.8, HATCH_Z) }); tr.userData.set(ctx.t, { on: 0.5, beam: 0 });
      const mid = E.subjectPoint(ctx, 'me', 'face').lerp(E.subjectPoint(ctx, 'pipDay', 'face'), 0.45);
      E.shoot(ctx, { pos: V(0.1, 0.42, HATCH_Z - 2.45), target: mid, fov: 66, frame: [0.5, 0.36], push: 0.07, u, dof: false, handheld: 0.06, lightTarget: 'me', key: 0.8, rim: 0.8 });
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      E.blockingCheck(ctx, ['me', 'pipDay']);
    } },

  // S56 ('6 lanterns. 5 of us.'): the count shot from the porch through the open front door: six lanterns big across the
  // top of the frame in the morning sun (MOM DAD ME PIP BABY + the new blank tag), and all of us in the same frame
  // through the door: Pip and me up under the hatch with our hands flat on it, Mom and Dad behind us, Mom with both
  // hands on her stomach (the S14 gesture, now out in the open: she is two of the five).
  { name: 'A4 S56 count six', start: 's56', set: 'home', lighting: 'morning', options: { shafts: 0.12, outdoors: true }, room: null,
    cast: ['me', 'pipDay', 'momDay', 'dadDay'],
    setup(ctx) { ctx.add(ctx.props.pan); ctx.add(s56Dressing()); },
    update(ctx, lt, u) {
      // critic fixes: a tighter lens from further down the path (fov 38: the six lanterns still span the top, the family
      // ≈ 1.8× larger), deep focus, the veil cut; Pip and I turned 3/4 to the lens with palms still flat on the hatch;
      // Mom in the clear doorway with both hands on her stomach above the caption band, Dad between us under the hatch
      const st = ctx.props.stool, ld = ctx.props.ladder;
      const camP = V(-0.1, 1.2, 17.0);
      ctx.place('me', [STOOL_X, st.userData.topY, HATCH_Z], { yaw: 0.35 });
      ctx.place('pipDay', [LADDER_X, ld.userData.topY, HATCH_Z], { yaw: -0.35 });
      ctx.cast.me.pose('pushUp', lt, { u: 0.95, lookAt: camP }); ctx.cast.pipDay.pose('pushUp', lt, { u: 0.92, lookAt: camP });
      ctx.cast.me.face('determined', ctx.t); ctx.cast.pipDay.face('grin', ctx.t);
      const pan = ctx.props.pan; pan.position.copy(E.jointWorld(ctx.cast.pipDay, 'head', [0, 0.66, 0])); pan.rotation.set(PI, -0.35, 0);
      ctx.place('momDay', S56.mom, { yaw: 0.12 });
      ctx.cast.momDay.pose('idle', lt, { reachL: 'belly', reachR: 'belly', headPitch: 0.05 }); ctx.cast.momDay.face('smile', ctx.t);
      ctx.place('dadDay', S56.dad, { yaw: -0.45 });
      ctx.cast.dadDay.pose('kneel', lt, { hands: 'work', headPitch: -0.1 }); ctx.cast.dadDay.face('grin', ctx.t);   // at the crib, clear of us
      camS56(ctx, lt, u);
      E.lightOn(ctx, 'momDay', { key: 0.6, rim: 0.5 });
      E.lookFrame(ctx, { exposure: 0.72, bloom: { strength: 0.06, threshold: 0.95 }, grade: { contrast: 1.12 }, fog: { density: 0, max: 0 } });
      E.blockingCheck(ctx, ['me', 'pipDay', 'momDay', 'dadDay'], { maxCover: 0.0 });
    } },

  // ── b25 H5: Pip's HUSS (callback) ───────────────────────────────────────────────────────────────────────────────
  // S57: the HUSS ritual + the bookend: SETUP A's low angle toward the front door, tight: Pip on her ladder and me on
  // the stool side by side, palms on the hatch, 'huss' faces; behind us, soft, the sunny open door and six lanterns
  // where five glowed at night. The hatch lifts a hand's width and a ringed grey tail flicks across the gap (4 frames,
  // world). HARD CUT TO BLACK on the sound.
  { name: 'A4 S57 H5 bookend', start: 'b25', set: 'home', lighting: 'morning', options: { shafts: 0.4, manual: ['tail'] }, cast: ['me', 'pipDay'],
    camera: camS57,
    setup(ctx) { ctx.add(ctx.props.pan); },
    update(ctx, lt, u) {
      const st = ctx.props.stool, ld = ctx.props.ladder;
      ctx.place('me', [STOOL_X, st.userData.topY, HATCH_Z], { yaw: PI - 0.2 });
      ctx.place('pipDay', [LADDER_X, ld.userData.topY, HATCH_Z], { yaw: PI + 0.2 });
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b25', who: 'pipDay' });
      ctx.cast.me.pose('pushUp', h.t, { u: 0.9 + 0.1 * ramp(h.t, T(ctx, 'b25'), 0.15) });
      ctx.cast.pipDay.pose('pushUp', h.t, { u: 0.85 + 0.15 * ramp(h.t, T(ctx, 'b25'), 0.15) });
      ctx.cast.me.face('huss', ctx.t); ctx.cast.pipDay.face('huss', ctx.t);
      const pan = ctx.props.pan; pan.position.copy(E.jointWorld(ctx.cast.pipDay, 'head', [0, 0.66, 0])); pan.rotation.set(PI, PI + 0.8, 0);
      // critic fix: the hatch lifts 2 frames earlier and wider (its far edge opens toward the lens' line of sight), and a
      // BIG ringed tail slides through the gap between our two heads for ≈ 8 frames from the HUSS (act-driven, not the
      // kit's 4-frame flick)
      const hit = T(ctx, 'b25');
      ctx.set.set('hatchOpen', 0.22 * ramp(ctx.t, hit - 0.07, 0.1));
      const tail = ctx.props.tail;
      if (tail.parent !== ctx.set.worldRoot) ctx.set.worldRoot.add(tail);
      const k = (ctx.t - hit) / 0.27;
      tail.visible = k >= 0 && k <= 1;
      tail.scale.setScalar(1.45);
      tail.position.set(lerp(1.05, -0.2, smooth(clamp(k, 0, 1))), 2.86, 7.06);
      tail.rotation.set(0, PI + 0.1 * Math.sin(k * 9), 0.05);
      tail.userData.set(ctx.t, { curl: 0.25, wave: 0.35, hide: !tail.visible });
      camS57(ctx, lt, u);
      E.focusOn(ctx, 'me', { aperture: 0.25 });
      E.lightOn(ctx, 'me', { key: 0.8 });
      if (ctx.t >= T(ctx, 'b25.end') + 0.02) { ctx.fx.overlay('#000', 1); ctx.caption.hide(); }   // hard cut to black on the sound
    } },
];

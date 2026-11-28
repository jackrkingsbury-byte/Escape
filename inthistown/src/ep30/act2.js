// ep30 ACT 2 — "The hunt and the turn" (b07–b12, 19.93–36.29 s): the attic hatch (H2), dust, Pip screams, Mom leaves
// and two lanterns go out (golden dusk → blue night on 'flip'), "it's following Mom", Mom comes home, Dad hides the tin.
// Shots S18 … S27 (13 shots over 16.36 s, avg ≈ 1.26 s). API: src/ep30/kit.js header + the foundation hand-over.
import * as E from './kit.js';
const { V, THREE, clamp, lerp, smooth } = E;
const PI = Math.PI;
const T = (ctx, a) => ctx.time(a);
const ramp = (t, a, d) => smooth(clamp((t - a) / d, 0, 1));
const GY = E.HOME.GROUND_Y;

// ═══════════════════════════════════════════════ act-local helpers ═══════════════════════════════════════════════
/** the hand-held torch prop (visible beam cone + shadowed spot); the set's own torch is switched off (option torch 0) */
function torchAt(ctx, from, to, state = {}) {
  const tp = ctx.props.torch;
  tp.userData.aim(from, to);
  tp.userData.set(ctx.t, state);
  return tp;
}
/** a point on `ch` in its root frame (body metres: +x = its left, +z = forward), world space */
const bodyPt = (ch, x, y, z) => { ch.root.updateMatrixWorld(true); return ch.root.localToWorld(V(x, y, z)); };

/** S20: warm light leaking up the hatch shaft once the panel is shut (the dropped torch below shines through the seams):
 *  an additive gradient on the shaft's far lining (the face the lens sees), brightest at the panel; set(t, slam): off
 *  before the slam, a flash on the bang, then a low glow. Plus a foreground box (XMAS, flaps up) near the lens. */
let _seams = null, _atticBox = null;
function hatchSeams() {
  if (_seams) return _seams;
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const g2 = c.getContext('2d');
  const grd = g2.createLinearGradient(0, 128, 0, 0);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.12, 'rgba(255,255,255,0.55)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.12)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grd; g2.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.MeshBasicMaterial({ color: '#ffc27e', map: tex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0 });
  const g = new THREE.Group(); g.name = 'hatchSeams';
  // far lining (z 7.07, faces the lens at −z) and the two side linings, 0.85 m tall from the panel to the attic floor
  const far = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 0.85).rotateY(PI), mat); far.position.set(0, 0.425, 0.465); g.add(far);
  for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 0.85).rotateY(-sx * PI / 2), mat); m.position.set(sx * 0.465, 0.425, 0); g.add(m); }
  g.children.forEach((m) => { m.renderOrder = 4; });
  g.userData.set = (t, slam) => {
    const a = t < slam ? 0 : 1.0 + 0.8 * Math.exp(-(t - slam) / 0.12);
    mat.opacity = a; g.visible = a > 0.01;
  };
  return (_seams = g);
}
function atticBox() {
  return _atticBox || (_atticBox = E.K.makeCardboardBox({ w: 0.62, h: 0.42, d: 0.48, label: 'XMAS', flaps: 0.7, dusty: 0.5, seed: 20 }));
}

/** Dad's tea towel (S25): built once, deterministic */
let _towel = null;
function teaTowel() {
  if (_towel) return _towel;
  const g = new THREE.Group(); g.name = 'teaTowel';
  const cloth = new THREE.MeshStandardMaterial({ color: '#f4efe6', roughness: 0.9 });
  const red = new THREE.MeshStandardMaterial({ color: '#c8443a', roughness: 0.9 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.46, 0.02), cloth); body.position.y = -0.23; body.castShadow = true; g.add(body);
  for (const y of [-0.08, -0.38]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.265, 0.035, 0.022), red); s.position.y = y; g.add(s); }
  g.userData.set = () => {};
  return (_towel = g);
}

/** S23: Mom's walk out (polish r1). Her tall bun tops out at ≈ 2.5 m on the porch, i.e. INSIDE the lantern row's
 *  height band (tags 2.05 … lanterns 2.48), so any frame of her on the porch or crossing under the beam puts the bun
 *  among the lanterns / tags. She therefore opens already down the steps at the foot of the path (bun top ≈ 1.96),
 *  turned back toward the house waving goodbye (her face, never the bare back of her head), then on "and 2" she turns
 *  and walks off down the path toward the shop while MOM + blank fold. → { pos, yaw, act, headYaw } */
const MOM_FOOT = [-0.3, GY, 13.45];
function momOut(ctx, t = ctx.t) {
  const out = T(ctx, E.EV.lanternsOut);
  const turn = out - 0.42;                                                      // turns from the house toward the path
  const BACK = PI - 0.2;                                                       // back toward the door (and the lens)
  if (t < turn) return { pos: MOM_FOOT, yaw: BACK, act: t < turn - 0.2 ? 'wave' : 'idle', headYaw: 0 };
  if (t < out) { const k = smooth((t - turn) / (out - turn)); return { pos: [MOM_FOOT[0], GY, MOM_FOOT[2] + 0.15 * k], yaw: lerp(BACK, 0.05, k), act: 'walk', headYaw: 0.7 * (1 - k) }; }
  return { pos: [lerp(MOM_FOOT[0], 0.1, clamp((t - out) / 0.8, 0, 1)), GY, MOM_FOOT[2] + 0.15 + (t - out) * 1.0], yaw: 0.05, act: 'walk', headYaw: 0 };
}

// ── shared camera functions (pure (ctx, lt, u)) ──────────────────────────────────────────────────────────────────
/** the ECU of my eyes at the front door (S24, S27b — the same framing, used exactly twice) */
const ME_DOOR = { pos: [0.3, 0, 9.05], yaw: PI + 0.22 };
function camEyes(ctx, lt, u, o = {}) {
  return E.ecu(ctx, 'me', { angle: 0.08, elev: 1, size: 0.48, frame: [0.5, 0.28], u, dutch: o.dutch ?? 0, dof: 0.9 });
}

/** SETUP B (S23, S27a — the same framing twice; critic fix): high behind my shoulder at the front door, the lens ABOVE
 *  Mom's head line so she never covers a lantern: the lantern row sharp across the top with its tags readable, Mom
 *  lower in frame on the porch / stepping over the doorstep (I am off-frame at the door, beside the lens). */
function camB(ctx, lt, u, o = {}) {
  const y = o.y ?? 2.66;
  const tx = o.tx ?? -0.15;
  E.shoot(ctx, { pos: V(o.x ?? 0.55, y, o.z ?? 6.7), target: V(tx, 2.22, 12.15), fov: o.fov ?? 42, frame: [0.5, o.frameY ?? 0.16], push: o.push ?? 0.05, u, dof: false, handheld: o.shake ?? 0.05, seed: 23, light: false, bounds: null });
  E.focusOn(ctx, V(tx, 2.2, 12.15), { aperture: 0.12 });
}
/** S23's SETUP B: the same lens line, lower (polish r1) so the row sits above Mom's head once she is past the beam */
// polish r3: the lens centred on the door glass (x 0.2) and aimed at the row's own centre, a touch wider, with a gentler
// push + hand-held, so all five discs + tags (MOM at the left included) stay clear of both mullions for the whole hold
const S23_CAM = { y: 1.8, fov: 48, frameY: 0.1, x: 0.22, tx: 0.02, push: 0.025, shake: 0.035 };
/** S27a's SETUP B (polish r2): exactly S23's lens. Mom (bun top 2.5 m above her feet) can never pass under the row
 *  from a lens inside the hall, so she comes home up the path BEYOND the beam (kit momWalkAt), small and low on the
 *  ground, under all five discs + tags while MOM + blank unfold and flare */
const S27A_CAM = S23_CAM;
/** LAST FIX — SETUP B is an over-the-shoulder: me crouched at the door glass on the LEFT edge, soft, only my right
 *  headphone cup, the back of my head and my shoulder in the lower-left of the frame (clear of every lantern + tag and
 *  of the parcel at bottom right). A small warm "lantern spill" light in front of my shoulder carries the warm rim on
 *  my headphones; `warm` 0..1 is the share of the porch row that is lit (5 → 3 dims it, 3 → 5 brings it back). */
const ME_OTS = { pos: [0.8, 0, 8.35], yaw: -0.2 };
let _otsLight = null;
function otsLight() {
  if (_otsLight) return _otsLight;
  _otsLight = new THREE.PointLight('#ffb366', 0, 1.6, 2); _otsLight.name = 'otsRim'; _otsLight.castShadow = false;
  return _otsLight;
}
function otsMe(ctx, lt, warm) {
  const me = ctx.cast.me;
  ctx.place('me', ME_OTS.pos, { yaw: ME_OTS.yaw });
  me.pose('crouch', lt, { depth: 0.85, hands: 'knees', headYaw: -0.25, headPitch: 0.05 });
  me.face('determined', ctx.t);
  otsLight().position.set(ME_OTS.pos[0] - 0.38, 1.45, ME_OTS.pos[2] + 0.45);
  otsLight().intensity = 14 * warm;
}

// ═══════════════════════════════════════════════ shots ════════════════════════════════════════════════════════════
export const shots = [
  // ─── b07 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S18 (1.96 s) "I get my shoulders under the attic hatch and shove." Torchlight only. Low 3/4 from the north-east:
  // I step up onto the step stool under the hatch soffit, torch clamped under my right arm pointing up, and get both
  // hands + shoulders under the hatch by "shove". The camera booms up with me. Behind: the hall to the front door glass
  // with five warm lantern glows, coats, the blue wardrobe against Pip's door.
  { name: 'A2 S18 stool hatch', start: 'b07', set: 'home', lighting: 'night_torch', options: { torch: 0 }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const me = ctx.cast.me, top = ctx.props.stool.userData.topY;
      const tUp = 0.62, tShove = T(ctx, 'b07.w9') - T(ctx, 'b07');
      if (lt < tUp) {
        ctx.place('me', [0, 0, 6.6 + 0.42], { yaw: PI });
        me.pose('stepUp', lt, { u: smooth(lt / tUp), height: top, dist: 0.42, headPitch: -0.25 });
      } else {
        ctx.place('me', [0, top, 6.6], { yaw: PI });
        const k = smooth(clamp((lt - tUp) / (tShove - tUp), 0, 1));
        me.pose('pushUp', lt, { u: 0.15 + 0.7 * k, headPitch: -0.15 });
      }
      me.face('determined', ctx.t);
      // torch clamped under the right arm, pointing up at the hatch
      const from = bodyPt(me, -0.46, 1.25, 0.3);                                // forward of the armpit: the beam clears my face
      torchAt(ctx, from, bodyPt(me, -0.15, 2.9, 0.42), { on: 1, beam: 0.12 });
      const boom = smooth(u);
      E.shoot(ctx, { pos: V(0.62, lerp(0.55, 1.2, boom), lerp(3.25, 3.5, boom)), target: E.subjectPoint(ctx, 'me', 'face'), fov: 46,
        frame: [0.5, lerp(0.36, 0.31, boom)], push: 0.05, u, dof: 0.3, handheld: 0.07, key: 0.6, rim: 1.1 });
    } },

  // ─── b08 H2 ──────────────────────────────────────────────────────────────────────────────────────────────────────
  // S19 (0.49 s) HUSS! — the ritual: cut on the hit, low medium-close from the hall floor looking up, 'huss' strain,
  // punch, 0.3 s ramped slow-mo (body, hatch and dust in warped time), stamp. My legs straighten, the hatch pops up and
  // dust pours down through the torch beam.
  { name: 'A2 S19 H2 hatch pops', start: 'b08-0.05', set: 'home', lighting: 'night_torch', options: { torch: 0, manual: ['dust'] }, cast: ['me'],
    setup(ctx) {
      ctx.add(ctx.props.torch);
      // a second burst of dust spilling out round the lifting panel (the puff turned upside down: it "lifts" downward)
      E.put(ctx, ctx.props.dustPuff, [0, 2.72, 6.6]); ctx.props.dustPuff.rotation.set(PI, 0, 0);
    },
    update(ctx, lt, u) {
      const me = ctx.cast.me, top = ctx.props.stool.userData.topY;
      me.face('determined', ctx.t);
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b08' });
      const hit = T(ctx, 'b08');
      const k = smooth(clamp((h.t - hit + 0.04) / 0.22, 0, 1));
      ctx.place('me', [0, top, 6.6], { yaw: PI });
      me.pose('pushUp', h.t - hit, { u: 0.85 + 0.15 * k, headPitch: -0.25 });
      ctx.set.set('hatchOpen', E.hatchAt(ctx, h.t));
      const df = ctx.props.dustFall; df.userData.set(h.t, { at: hit });
      if (df.parent !== ctx.set.worldRoot) ctx.set.worldRoot.add(df);
      ctx.props.dustPuff.userData.set(h.t, { at: hit + 0.02 });
      torchAt(ctx, bodyPt(me, -0.42, 1.28, 0.18), V(0.05, 3.3, 6.55), { on: 1, beam: 0.3 });
      E.shoot(ctx, { pos: V(-0.5, 0.3, 5.15), target: E.subjectPoint(ctx, 'me', 'face'), fov: 60, frame: [0.52, 0.36],
        push: 0.03, u, dof: 0.3, handheld: 0.06, key: 0.75, rim: 1.2 });
    } },

  // ─── b09 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S20 (1.82 s) "Nothing but dust. The hatch slams shut," — god shot from inside the attic: my head + torch up through
  // the hatch square, the beam sweeps rafters, cobwebs, the one cardboard box, drifting dust. Empty. On "slams" the
  // stool tips, I drop out of frame, the hatch bangs shut: 3 black frames + shake.
  { name: 'A2 S20 attic god shot', start: 'b09', set: 'home', lighting: 'night_torch', options: { torch: 0, atticLight: 1 }, room: 'attic', cast: ['me'],
    setup(ctx) {
      ctx.add(ctx.props.torch);
      // last fix: after the slam the hatch is not a void: the dropped torch's light leaks up round the panel seams and
      // the slam kicks a puff of dust up out of the shaft
      E.put(ctx, hatchSeams(), [0, 2.8, 6.6]);
      E.put(ctx, atticBox(), [-0.02, 3.73, 4.55], PI + 0.3);
      E.put(ctx, ctx.props.dustPuff, [0, 3.6, 6.6]);
    },
    update(ctx, lt, u) {
      const me = ctx.cast.me, t = ctx.t, slam = T(ctx, E.EV.hatchSlam);
      const fall = Math.max(0, t - (slam - 0.12));                             // head below the panel before it shuts
      const y = E.HEAD_THROUGH_Y - 12 * fall;
      ctx.place('me', [0, y, 6.62], { yaw: PI });
      // the beam sweeps across the roof space: left rafters → the box → right
      const a = lerp(-0.85, 0.8, smooth(clamp(lt / 1.15, 0, 1)));
      const aim = V(1.9 * Math.sin(a), 4.35 + 0.3 * Math.cos(a * 1.7), 6.6 - 1.9 * Math.cos(a));
      me.pose('idle', lt, { reachR: aim.clone().lerp(bodyPt(me, 0, 1.6, 0), 0.82), reachL: 'side', headYaw: -0.55 * a, headPitch: -0.3 });
      me.face(fall > 0 ? 'shocked' : 'squint', t);
      const hand = E.jointWorld(me, 'handR');
      torchAt(ctx, hand, aim, { on: fall > 0.08 ? 0 : 1, beam: 0.35 });
      // high in the roof space on the ridge side, looking down at the hatch square. Last fix: a wider, less steep lens
      // so the roof space reads (the south rafters falling to the eaves, the boxes, suitcase, cobweb, the box near the
      // lens) and the frame never collapses to bare floorboards once I have dropped out of it
      E.shoot(ctx, { pos: V(-0.7, 4.95, 3.35), target: V(0.05, 3.95, 6.62), fov: 70, frame: [0.5, 0.33], push: 0.05, u, dof: 0.12,
        handheld: 0.04, focusTarget: 'me', lightTarget: fall > 0.1 ? null : 'me', key: 0.7, rim: 0.9 });
      hatchSeams().userData.set(t, slam);
      ctx.props.dustPuff.userData.set(t, { at: slam + 0.02 });
      // the moonlight through the gable vent stays on the rafters once the torch is gone
      if (t > slam - 0.1) { ctx.set.hemi.intensity *= 1.6; ctx.scene.environmentIntensity *= 1.4; }
      if (t >= slam) ctx.cam.shake(0.1 * Math.exp(-(t - slam) / 0.3), t, 71, 4);
      if (t >= slam + 0.03 && t < slam + 0.03 + 3 / 30) ctx.fx.overlay('#000', 1);
    } },

  // S21 (0.71 s) "and Pip screams:" — ECU, big face 1: Pip's crying face in the gap between the wardrobe and her door
  // frame (the gap is opened to ≈ 28 cm for the cheat), her lilac night-light room behind her.
  { name: 'A2 S21 Pip screams ECU', start: 's21', set: 'home', lighting: 'night_torch', options: { torch: 0, pipDoorOpen: 0.5, manual: ['wardrobe'] }, cast: ['pip'],
    setup(ctx) { ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const W = ctx.props.wardrobe;
      if (W.parent !== ctx.set.worldRoot) ctx.set.worldRoot.add(W);    // manual: attach here (frame-order independent)
      W.visible = true;
      W.position.set(-0.87, 0, 7.42); W.rotation.set(0, -PI / 2, 0);   // the cheat gap ≈ 0.4 m: both eyes (critic fix) W.userData.set(ctx.t, { tilt: 0, wobble: 0.01 * Math.sin(lt * 40) });
      ctx.place('pip', [-1.42, 0, 8.3], { yaw: PI / 2 + 0.25 });
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', reachR: 'chest', blanket: 'clutch', headPitch: -0.12, intensity: 1.4 });
      ctx.cast.pip.face('crying', ctx.t);
      torchAt(ctx, V(0.6, 0.06, 6.9), V(-1.3, 1.3, 8.4), { on: 1, beam: 0.05 });   // the dropped torch rakes across the floor
      E.ecu(ctx, 'pip', { angle: -0.3, elev: 3, size: 0.38, u, dof: 0.6, key: 0.9, rim: 1.2 });
    } },

  // S22 (0.52 s) "you're scarier" — reverse from the floor where I landed: Dad in Pip's open doorway, Pip clutching his
  // pyjama leg and pointing down at me; the wardrobe pushed aside (only its blue edge shows). The dropped torch
  // uplights them.
  { name: 'A2 S22 Dad + Pip stare', start: 's22', set: 'home', lighting: 'night_torch', options: { torch: 0 }, cast: ['dad', 'pip'],
    setup(ctx) { ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const dad = ctx.cast.dad, pip = ctx.cast.pip, me0 = V(0.4, 0.3, 6.55);
      // Dad in her open doorway, Pip clutching his pyjama leg and pointing down at me; both turned to me (the lens)
      ctx.place('pip', [-0.98, 0, 8.3], { yaw: 2.35 });
      ctx.place('dad', [-1.42, 0, 8.05], { yaw: 2.0 });
      pip.pose('idle', 0, {});
      dad.pose('idle', lt, { lookAt: me0, reachR: 'hip', reachL: 'chest' });
      dad.face('sad', ctx.t);
      pip.pose('point', lt, { lookAt: me0, reachL: E.jointWorld(dad, 'shinL', [0, 0.15, 0]), blanket: 'drag' });
      pip.face('scared', ctx.t);
      torchAt(ctx, V(0.4, 0.07, 7.1), V(-1.2, 1.6, 8.1), { on: 0.55, beam: 0.05 });
      const dF = E.subjectPoint(ctx, 'dad', 'face').lerp(E.subjectPoint(ctx, 'pip', 'face'), 0.5);
      E.shoot(ctx, { pos: V(0.88, 0.45, 7.3), target: dF, fov: 56, frame: [0.54, 0.28],
        push: 0.06, u, dof: 0.25, handheld: 0.07, focusTarget: 'pip', lightTarget: 'pip', key: 0.55, rim: 1.0 });
      E.blockingCheck(ctx, ['dad', 'pip']);
    } },

  // S22b (0.58 s) "than it is." — cut-in: my face on the floorboards in the torchlight, 'sad'. Looking south along the
  // hall floor: the dropped torch beside my cheek, the tipped stool, the lantern glows soft at the far end.
  { name: 'A2 S22b me on the floor', start: 'b09.w12', set: 'home', lighting: 'night_torch', options: { torch: 0 }, cast: ['me'],
    setup(ctx) { ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      ctx.place('me', [0.4, 0, 7.25], { yaw: 0.1 });                            // on my back, head toward the north
      me.pose('lie', lt, { arms: 'side', knees: 0.25, headLift: 0.35, headYaw: 0.25 });
      me.face('sad', ctx.t);
      const face = E.subjectPoint(ctx, 'me', 'face');
      torchAt(ctx, V(1.0, 0.07, 6.05), face.clone().add(V(0, 0.05, 0)), { on: 0.8, beam: 0.04 });
      E.shoot(ctx, { pos: face.clone().add(V(-0.35, 1.3, 1.1)), target: face, fov: 44, frame: [0.5, 0.32], push: 0.08, u,
        dof: 0.7, handheld: 0.05, key: 0.55, rim: 1.0 });
    } },

  // ─── b10 ─────────────────────────────────────────────────────────────────────────────────────────────────────────
  // S23 (2.98 s, the one-line hold) "Next evening, Mom walks to the shop and 2 lanterns go out." SETUP B (1 of 2):
  // over my headphones at the front door at golden dusk. Mom with her shopping bag crosses the porch and goes down the
  // steps; the parcel with the yellow ribbon on the top step; on "go" MOM (left) and the blank tag (right) fold out
  // with smoke as her foot leaves the last step: five becomes three.
  { name: 'A2 S23 setupB Mom leaves', start: 'b10', set: 'home', lighting: 'dusk_to_night', options: { nightMix: 0, porchGlow: 0.5 }, cast: ['momDay', 'me'],
    camera(ctx, lt, u) { camB(ctx, lt, u, S23_CAM); },
    setup(ctx) { ctx.add(ctx.props.shopBag); ctx.add(otsLight()); },
    update(ctx, lt, u) {
      // critic fixes: Mom in her DAY clothes (teal cardigan; the robe is saved for b13 on); the row is never covered;
      // the fold starts on "2" (kit EV.lanternsOut) and finishes ≈ 0.7 s before the cut; the parcel with the yellow
      // ribbon sits in clear view on the porch at bottom right (kit parcelAt).
      // polish r1: Mom starts past the beam on the top step, looks back (profile) and goes down; the porch glow, her
      // key light and the bloom are held down so the back of her head never blows out against the lit row.
      const m = momOut(ctx), mom = ctx.cast.momDay;
      ctx.place('momDay', m.pos, { yaw: m.yaw });
      if (m.act === 'walk') mom.pose('walk', ctx.t, { speed: 1.0, headYaw: m.headYaw });
      else mom.pose(m.act, ctx.t, { headYaw: m.headYaw });
      mom.face('smile', ctx.t);
      E.holdProp(ctx, mom, ctx.props.shopBag, { hand: 'handL', off: [0, -0.46, 0], yaw: 0 });   // her right hand waves
      // last fix: the over-the-shoulder — my warm rim drops with the two lanterns (5 → 3 lit)
      otsMe(ctx, lt, 1 - 0.65 * ramp(ctx.t, T(ctx, E.EV.lanternsOut), 0.6));
      camB(ctx, lt, u, S23_CAM);
      E.lightOn(ctx, 'momDay', { key: 0.35, rim: 0.6 });
      E.lookFrame(ctx, { bloom: { strength: 0.08 } });
    } },

  // ─── b11 MIDPOINT (flip) ─────────────────────────────────────────────────────────────────────────────────────────
  // S24 (0.94 s) "Not 1 but 2." — ECU of my eyes, big face 2 'shocked', three lantern glints where there were five; the
  // door glass behind me falls from gold to blue night in 0.6 s (the world ramps nightMix). Dutch starts.
  { name: 'A2 S24 ECU eyes 3', start: 'flip', set: 'home', lighting: 'dusk_to_night', cast: ['me'],
    camera(ctx, lt, u) { camEyes(ctx, lt, u, { dutch: 6 }); },
    update(ctx, lt, u) {
      ctx.place('me', ME_DOOR.pos, { yaw: ME_DOOR.yaw });
      ctx.cast.me.pose('idle', lt, { headPitch: -0.04 }); ctx.cast.me.face('shocked', ctx.t, { glints: lt < 0.32 ? 5 : 3 });
      camEyes(ctx, lt, u, { dutch: 6 });
      // the warm lantern light on my face drains to blue night with the flip (0.6 s)
      const k = ramp(ctx.t, T(ctx, 'flip'), 0.6);
      E.lightOn(ctx, 'me', { key: lerp(0.95, 0.6, k), keyColor: new THREE.Color('#ffd6a8').lerp(new THREE.Color('#a8bce0'), k), rim: 1.1 });
    } },

  // S25 (1.33 s) "It isn't hiding in our house." — the count from the back of the hall: through the glass three lit
  // lanterns (DAD ME PIP), MOM + blank dark at either end; inside exactly three of us: me at the door, Dad in the
  // kitchen arch with a tea towel, Pip peeking round her door.
  { name: 'A2 S25 count from the back', start: 's25', set: 'home', lighting: 'dusk_to_night', options: { kitchenLight: 0.55 }, cast: ['me', 'dad', 'pip'],
    setup(ctx) { ctx.add(teaTowel()); },
    update(ctx, lt, u) {
      ctx.place('me', [-0.8, 0, 9.4], { yaw: PI - 0.25 });
      ctx.cast.me.pose('idle', lt, { headYaw: 0.3 }); ctx.cast.me.face('shocked', ctx.t);
      ctx.place('dad', [0.72, 0, 5.6], { yaw: -2.5 });
      ctx.cast.dad.pose('idle', lt, { reachL: 'chest', lookAt: E.subjectPoint(ctx, 'me', 'face') }); ctx.cast.dad.face('neutral', ctx.t);
      E.holdProp(ctx, ctx.cast.dad, teaTowel(), { hand: 'handL', off: [0, 0.02, 0], yaw: -PI / 2 });
      ctx.place('pip', [-0.35, 0, 7.9], { yaw: PI - 0.35 });                   // just out of her doorway, peeking
      ctx.cast.pip.pose('idle', lt, { blanket: 'drag', headYaw: 0.3, reachL: 'chest' }); ctx.cast.pip.face('scared', ctx.t);
      E.backHall(ctx, lt, u, { pos: [0.05, 0.95, 1.2], look: [0, 1.0, 12], fov: 44, shake: 0.06 });
      E.focusOn(ctx, 'me', { aperture: 0.15 });
      E.lightOn(ctx, 'dad', { key: 0.6 });
      E.blockingCheck(ctx, ['me', 'dad', 'pip']);
    } },

  // S26 (1.05 s) "It's following Mom." — long lens through the door glass: Mom, small, walking away under the street
  // lamp into the dark; three lit lanterns soft across the top. Slow push. Dutch 6°.
  { name: 'A2 S26 long lens Mom away', start: 's26', set: 'home', lighting: 'dusk_to_night', cast: ['momDay'],
    setup(ctx) { ctx.add(ctx.props.shopBag); },
    update(ctx, lt, u) {
      const m = E.momWalkAt(ctx);
      if (m) { ctx.place('momDay', m.pos, { yaw: m.yaw }); ctx.cast.momDay.pose(m.action, ctx.t, m.params); ctx.cast.momDay.face(m.face, ctx.t); }
      E.holdProp(ctx, ctx.cast.momDay, ctx.props.shopBag, { hand: 'handR', off: [0, -0.46, 0], yaw: 0 });
      E.shoot(ctx, { pos: V(0.35, 1.12, 9.4), target: E.subjectPoint(ctx, 'momDay', 'head'), fov: 30, frame: [0.5, 0.4],
        push: 0.12, u, dof: 0.6, handheld: 0.05, dutch: 6, bounds: null, key: 0.3, rim: 1.2 });
    } },

  // ─── b12 ESCALATION 1 ────────────────────────────────────────────────────────────────────────────────────────────
  // S27a (0.88 s) "Mom comes home." — SETUP B (2 of 2, S23's exact lens): through the open front door, Mom comes back
  // up the garden path with her shopping bag, small under the beam; above her the MOM and blank lanterns unfold and
  // relight together with one flare: 3 → 5 (polish r2: all five discs + tags clear of her bun the whole shot).
  { name: 'A2 S27a setupB Mom home', start: 'b12', set: 'home', lighting: 'night_lamp', options: { lamp: 0, kitchenLight: 0.45 }, cast: ['momDay', 'me'],
    camera(ctx, lt, u) { camB(ctx, lt, u, S27A_CAM); },
    setup(ctx) { ctx.add(ctx.props.shopBag); ctx.add(otsLight()); },
    update(ctx, lt, u) {
      // the S23 framing again (SETUP B 2 of 2): the row sharp across the top — MOM and blank folded dark for the first
      // frames, then both unfold and flare together (kit EV.relight = b12 + 0.1, lit by ≈ 32.7) and five hold ≈ 0.45 s;
      // Mom (day clothes) under the row coming up the path (kit momWalkAt)
      const m = E.momWalkAt(ctx);
      if (m) { ctx.place('momDay', m.pos, { yaw: m.yaw }); ctx.cast.momDay.pose(m.action, ctx.t, m.params); ctx.cast.momDay.face(m.face, ctx.t); }
      E.holdProp(ctx, ctx.cast.momDay, ctx.props.shopBag, { hand: 'handR', off: [0, -0.46, 0], yaw: PI });
      // last fix: the over-the-shoulder again — the warm rim comes back onto my shoulder as MOM + blank relight
      otsMe(ctx, lt, 0.35 + 0.65 * ramp(ctx.t, T(ctx, E.EV.relight) + 0.15, 0.3));
      camB(ctx, lt, u, S27A_CAM);
      E.lightOn(ctx, 'momDay', { key: 0.6, rim: 0.9 });
    } },

  // S27b (1.33 s) "Number 5 follows her in." — the S24 ECU again (2nd and last use): five glints where there were
  // three; 'squint'. From here the shape in Mom's robe is "it".
  { name: 'A2 S27b ECU eyes 5', start: 's27b', set: 'home', lighting: 'night_lamp', options: { lamp: 0, kitchenLight: 0.45 }, cast: ['me'],
    camera(ctx, lt, u) { camEyes(ctx, lt, u, { dutch: -6 }); },
    update(ctx, lt, u) {
      ctx.place('me', ME_DOOR.pos, { yaw: ME_DOOR.yaw });
      ctx.cast.me.pose('idle', lt, { headPitch: -0.04 }); ctx.cast.me.face('determined', ctx.t, { glints: lt < 0.2 ? 3 : 5 });
      camEyes(ctx, lt, u, { dutch: -6 });
      E.lightOn(ctx, 'me', { key: 0.85, keyColor: '#ffd6a8', rim: 1.1 });         // the warm glow is back
    } },

  // S27 (1.78 s) "I warn Dad, but he's hiding something." — low two-shot from behind Dad, in depth: sharp in the
  // foreground his hands hold the paint tin (yellow drips) and the roller behind his back (clue 2); beyond him I tug his
  // sleeve and point at the front door; he backs up the hall with a too-wide smile + sweat. On "hiding" I lean to look
  // round his hip and he turns to keep the tin out of my sight.
  { name: 'A2 S27 Dad hides the tin', start: 's27', set: 'home', lighting: 'night_lamp', options: { lamp: 0, kitchenLight: 0.45 }, cast: ['dad', 'me'],
    setup(ctx) { ctx.add(ctx.props.heldTin); ctx.add(ctx.props.heldRoller); },
    update(ctx, lt, u) {
      const t = ctx.t, turn = T(ctx, 'tin_turn'), dad = ctx.cast.dad, me = ctx.cast.me;
      const kT = ramp(t, turn - 0.05, 0.35);
      const dz = -0.25 * smooth(clamp(lt / 1.2, 0, 1));
      ctx.place('dad', [-0.4 - 0.05 * kT, 0, 6.1 + 1.2 * dz], { yaw: 0.25 + 0.6 * kT });
      const camPos = V(-0.55, 1.5, 3.9);
      dad.pose('idle', lt, { reachL: 'behindBack', reachR: 'behindBack', faceCam: 0.85, cam: camPos });
      dad.face('sweat', t);
      // me beyond him: tug his sleeve + point at the front door, then lean to look round his hip
      ctx.place('me', [lerp(0.72, 0.42, kT), 0, 7.35 + dz * 1.2], { yaw: PI + lerp(0.7, 0.3, kT) });
      const sleeve = E.jointWorld(dad, 'handL', [0, 0.25, 0]);
      if (kT < 0.5) me.pose('idle', lt, { reachL: sleeve, reachR: 'point', headYaw: 0.2 });
      else me.pose('peer', lt, { headYaw: -0.35 });
      me.face(kT < 0.5 ? 'determined' : 'squint', t);
      // tin + roller in his hands behind his back
      const hp = E.jointWorld(dad, 'handR').lerp(E.jointWorld(dad, 'handL'), 0.5);
      const tin = ctx.props.heldTin; tin.position.copy(hp).add(V(0, -0.3, -0.04)); tin.rotation.set(0, PI + 0.3 - 0.5 * kT, 0);
      tin.userData.set(t, { handle: 1 });
      const ro = ctx.props.heldRoller, hl = E.jointWorld(dad, 'handL');
      E.holdProp(ctx, dad, ro, { hand: 'handL', aim: hl.clone().add(V(0.25, -0.5, -0.15)) });
      E.shoot(ctx, { pos: camPos, target: E.subjectPoint(ctx, 'me', 'face'), fov: 60, frame: [0.27, 0.3], push: 0.06, u,
        dof: false, handheld: 0.08, dutch: 6, lightTarget: tin, key: 0.9 });
      E.focusOn(ctx, tin, { aperture: 0.3 });
      E.lightOn(ctx, 'dad', { key: 0.7, rim: 1.1 });
    } },
];

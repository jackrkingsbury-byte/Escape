// ep30 ACT 1 — "Hook and the rule" (b01–b06, 0.0–19.93 s): S01–S17, 17 shots, average 1.17 s.
// Preview: node render.mjs --timeline episodes/ep30/timeline.json --shots /src/ep30/shots.js --query "act=1" \
//            --scale 0.5 --preview 2 --previewDir out/ep30_act1 --workers 1 --timeout 3000
// Rules followed here (kit.js header + showcase): every shot = handheld drift + DOF on the subject + subject light;
// world() drives doors / lanterns / wardrobe unless a shot lists the prop in options.manual; pose before reading
// joints; everything is a pure function of ctx.t / lt.
import * as E from './kit.js';

const { V, clamp, lerp, smooth, T } = E;
const PI = Math.PI;
const PY = E.HOME.PORCH_Y, GY = E.HOME.GROUND_Y;
const ease = (x) => smooth(clamp(x, 0, 1));

// ─────────────────────────────────────────────── helpers ─────────────────────────────────────────────────────────
/** S13 (last fix): two raccoons that READ from above — a hunched grey body with a black-masked head and two ears, a
 *  pair of eye glints on the face turned into the torch, and a long TAPERED, CURVED tail with black rings (a custom
 *  tube: radius thick at the root → a thin dark tip, the bands painted along its length). Built once, deterministic.
 *  Origin = floor under the body centre, the face toward −z; `curve` = list of [x, z] tail points from the rump. */
const _coons = {};
function ringTex() {
  if (_coons.tex) return _coons.tex;
  const c = document.createElement('canvas'); c.width = 512; c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = '#a49c90'; g.fillRect(0, 0, 512, 32);
  const rings = 5;
  for (let k = 0; k < rings; k++) {                       // dark bands, spaced along u, the last one = the black tip
    const x0 = 512 * (0.14 + k * 0.17), w = 512 * (k === rings - 1 ? 0.2 : 0.08);
    g.fillStyle = '#1d1c1e'; g.fillRect(x0, 0, w, 32);
  }
  for (let i = 0; i < 900; i++) {                         // fur flecks (seeded)
    const h = E.hash(i * 1.37 + 0.5), h2 = E.hash(i * 2.11 + 3.1);
    g.fillStyle = h2 > 0.5 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.18)';
    g.fillRect(h * 512, E.hash(i * 0.73 + 7) * 32, 3, 1);
  }
  const t = new E.THREE.CanvasTexture(c); t.colorSpace = E.THREE.SRGBColorSpace;
  return (_coons.tex = t);
}
function tailGeo(pts, r0 = 0.06, r1 = 0.018) {
  const THREE = E.THREE;
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const NS = 40, NR = 12, fr = curve.computeFrenetFrames(NS, false);
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= NS; i++) {
    const u = i / NS, P = curve.getPointAt(u);
    const r = (r0 + (r1 - r0) * Math.pow(u, 1.3)) * (0.75 + 0.25 * Math.sin(Math.PI * Math.min(1, u * 3)));   // a bushy middle
    for (let j = 0; j <= NR; j++) {
      const a = (j / NR) * Math.PI * 2, N = fr.normals[i], B = fr.binormals[i];
      pos.push(P.x + r * (Math.cos(a) * N.x + Math.sin(a) * B.x), P.y + r * (Math.cos(a) * N.y + Math.sin(a) * B.y), P.z + r * (Math.cos(a) * N.z + Math.sin(a) * B.z));
      uv.push(u, j / NR);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * (NR + 1) + j, b = a + NR + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function raccoon(key, tail) {
  if (_coons[key]) return _coons[key];
  const THREE = E.THREE;
  const g = new THREE.Group(); g.name = 'raccoon.' + key;
  const fur = new THREE.MeshStandardMaterial({ color: '#4d4945', roughness: 1 });
  const dark = new THREE.MeshStandardMaterial({ color: '#1c1b1d', roughness: 1 });
  const pale = new THREE.MeshStandardMaterial({ color: '#b9b3a8', roughness: 1 });
  const mk = (geo, mat, p, sc = [1, 1, 1]) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); m.scale.set(...sc); m.castShadow = true; g.add(m); return m; };
  const sph = new THREE.SphereGeometry(1, 18, 12);
  mk(sph, fur, [0, 0.11, 0.05], [0.125, 0.105, 0.19]);               // hunched body
  mk(sph, dark, [0, 0.165, 0.07], [0.07, 0.06, 0.15]);               // darker saddle down the back
  mk(sph, fur, [0, 0.13, -0.2], [0.095, 0.085, 0.09]);               // head
  mk(sph, dark, [0, 0.155, -0.235], [0.085, 0.04, 0.06]);            // black bandit mask across the eyes
  mk(sph, pale, [0, 0.12, -0.285], [0.04, 0.032, 0.045]);            // pale muzzle
  mk(sph, dark, [0, 0.13, -0.33], [0.014, 0.012, 0.012]);            // nose
  for (const sx of [-1, 1]) {
    const ear = mk(new THREE.ConeGeometry(0.035, 0.06, 8), fur, [sx * 0.06, 0.215, -0.18]); ear.rotation.z = -sx * 0.35;
    mk(sph, pale, [sx * 0.06, 0.218, -0.19], [0.016, 0.022, 0.01]);
  }
  const tm = new THREE.MeshStandardMaterial({ map: ringTex(), roughness: 1, color: '#ffffff' });
  const tl = new THREE.Mesh(tailGeo(tail), tm); tl.castShadow = true; g.add(tl);
  const gl = E.K.makeEyeGlints({ pairs: 1, eye: 0.024, sep: 0.06, seed: key.length * 3 + 1 });
  gl.position.set(0, 0.16, -0.29); g.add(gl);
  g.userData.glints = gl;
  return (_coons[key] = g);
}

/** world position of lantern i's name tag (our night row) */
function tagWorld(ctx, i, off = [0, 0, 0]) {
  const L = ctx.props.rowNight.userData.lanterns[i];
  const tg = L.userData.tagPivot || L;
  tg.updateMatrixWorld(true);
  return tg.localToWorld(V(0, -0.095, 0)).add(V(...off));     // centre of the wooden board (0.095 under its pivot)
}
/** the HUSS time warp (copy of direct.js hussBeat's, so a shot can ask "what is the warped time of t" without side
 *  effects): slow motion at `rate` from the first hit − 0.03 to the last hit + slow, ramped over `ramp` */
function bumpIntegral(t, a, b, L) {
  if (t <= a) return 0;
  const sm = (u) => L * (u * u * u - u * u * u * u / 2);
  if (t < a + L) return sm((t - a) / L);
  if (t < b - L) return L / 2 + (t - a - L);
  if (t < b) return L / 2 + (b - L - a - L) + (L / 2 - sm((b - t) / L));
  return b - a - L;
}
function hussWarp(ctx, beat, t, { double = true, slow = 0.3, rate = 0.3, ramp = 0.07 } = {}) {
  let hits = ctx.hussTimes(beat); if (!hits.length) hits = [ctx.time(beat)];
  if (!double) hits = hits.slice(0, 1);
  const a = hits[0] - 0.03, b = Math.max(hits[hits.length - 1] + slow, a + 2 * ramp + 0.01);
  return t - (1 - rate) * bumpIntegral(t, a, b, ramp);
}
/** the wardrobe moved in place (it stays in the set; the shot lists 'wardrobe' in options.manual) */
function setWardrobe(ctx, pos, yaw, state) {
  const w = ctx.props.wardrobe;
  if (w.parent !== ctx.set.worldRoot) ctx.set.worldRoot.add(w);      // manual: world() does not attach it → attach here
  w.visible = true;                                                  // (frame-order independent)
  w.position.set(...pos); w.rotation.set(0, yaw, 0);
  w.userData.set(state.t ?? ctx.t, state);
}
/** door-mode wardrobe with a wider gap at the latch edge (close-ups of Pip's eye need ≈ 12–16 cm, not 6) */
const WARD_GAP_Z = 7.80;
function wardrobeAtDoor(ctx) { setWardrobe(ctx, [-0.87, 0, WARD_GAP_Z], -PI / 2, { tilt: 0 }); }
/** Pip behind the gap (between the wardrobe's south side and the door frame), facing the hall */
const PIP_GAP = [-1.72, 0, 8.5];
/** S01 (polish r2): SETUP-A from further back (z 3.4, lens 1.15 m, fov 40) and tilted down ≈ 9° so my face sits at
 *  y ≈ 0.31–0.34 (chin ≈ 0.40, well clear of the caption band at 0.55), the five lanterns + all five tags readable
 *  above my head across the top 15 %, the lying wardrobe's doors + knobs and the hall runner below */
const S01_Z0 = 8.25;
function camS01(ctx, lt, u) {
  // polish r2: lens pulled back + tighter and tilted down so my face sits at y ≈ 0.30 (clear above the caption band)
  // with the five lanterns + tags still across the top; a shallower bend (low 0.1) keeps the head up
  E.pushIn(ctx, { pos: [0.42, 1.15, 3.4], look: [0.02, -0.24, 12.0], fov: 40 }, 0.05, { u });
  E.handheld(ctx, 0.06, { seed: 11 });
}

/** S04 (polish r3): four REAL shoe pairs (the kit's rounded toes, soles, laces, the knight sticker) for the rule image —
 *  the home's doormat shoes are plain boxes that read as coloured blocks from the floor. Built once, static. */
let _s04Shoes = null;
function s04Shoes() {
  if (_s04Shoes) return _s04Shoes;
  const g = new E.THREE.Group(); g.name = 's04Shoes';
  // Dad's boots, Mom's teal flats, my black wellies (knight sticker), Pip's tiny yellow wellies — toes to the lens, fanned
  // (+x is frame-LEFT from the hall, so the pairs sit under the tags in the same order: MOM DAD ME PIP)
  [['flats', 0.43, PI + 0.5], ['boots', 0.14, PI - 0.45], ['wellies', -0.15, PI + 0.42], ['pipWellies', -0.41, PI - 0.55]].forEach(([k, x, yaw]) => {
    const pr = E.K.makeShoePair(k); pr.position.set(x, 0.025, 9.3); pr.rotation.y = yaw; g.add(pr);
  });
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return (_s04Shoes = g);
}

/** S14 (polish r2): Pip's stool pulled back under the porch roof, out of the porch-glow hot spot */
const S14_PIP = [0.05, PY, 10.55];

// ═══════════════════════════════════════════════ SHOTS ═══════════════════════════════════════════════════════════
export const shots = [
  // ── b01 HOOK ─────────────────────────────────────────────────────────────────────────────────────────────────────
  // S01 (0 → 'house'): whip into SETUP A — five lanterns through the door glass, me bent double hauling the wardrobe
  { name: 'A1 S01 setupA drag', start: 0, set: 'home', lighting: 'night_lamp', cast: ['me'],
    options: { manual: ['wardrobe'] },
    camera(ctx, lt, u) { camS01(ctx, lt, u); },
    update(ctx, lt, u) {
      // critic fix: the haul MOVES (≈0.5 m in the first second, body rocking), the wardrobe lies at 3/4 with its doors
      // + knobs up to a raised lens (≤ 25 % of the frame), shoulders / arms / gripping hands read, five lanterns clear
      // above my head; the whip keeps me in frame from frame 0
      const z = S01_Z0 + 0.5 * lt;
      ctx.place('me', [0.12, 0, z], { yaw: PI - 0.18 });
      ctx.cast.me.pose('drag', lt, { speed: 1.3, low: 0.1, gripY: 0.55, intensity: 1.3 }); ctx.cast.me.face('determined', ctx.t);
      setWardrobe(ctx, [0.02, 0, z - 0.48], 0.32 + 0.04 * Math.sin(lt * 6.5), { tilt: 1, wobble: 0.015 * Math.sin(lt * 11) });
      camS01(ctx, lt, u);
      // polish r3: the whip starts BEFORE t = 0 (its tail is already resolved under the smear threshold at frame 0, so
      // the scroll-stopper is a clean image); the energy comes from a fast settle push (fov 7 % wide → 0 in ≈ 0.4 s)
      // and a decaying hand-held kick
      E.whipIn(ctx, { at: -0.2, dur: 0.32, angle: 0.17 });
      const kick = Math.exp(-lt * 7);
      ctx.cam.set({ fov: ctx.cam.state.fov * (1 + 0.07 * kick) });
      ctx.cam.shake(0.55 * kick, ctx.t, 97, 2.5);
      E.focusOn(ctx, 'me', { aperture: 0.2 });
      E.lightOn(ctx, 'me', { key: 0.8, rim: 1, keyDist: 0.9 });
    } },

  // S02 ('house' → 'lantern'): ECU of Pip's eye in the crack of her door, five lantern glints in the pupil
  { name: 'A1 S02 ecu Pip crack', start: 's02', set: 'home', lighting: 'night_lamp', cast: ['pip'],
    options: { pipDoorOpen: 0.42 },
    update(ctx, lt, u) {
      // the crack: latch edge of the leaf at (−1.72, 8.55), jamb corner (−1.46, 8.58); a line from the hall's NE passes
      // through the doorway and south of the leaf edge into her room, onto her face
      ctx.place('pip', [-2.0, 0, 8.47], { yaw: PI / 2 + 0.12 });
      ctx.cast.pip.pose('idle', lt, { reachL: 'chin', reachR: 'chin', blanket: 'clutch', headPitch: -0.05 });
      ctx.cast.pip.face('scared', ctx.t, { glints: 5 });
      const eye = E.subjectPoint(ctx, 'pip', 'face').add(V(0.04, 0.05, 0.07));   // the eye nearest the crack
      E.shoot(ctx, { pos: V(-0.62, eye.y + 0.05, 8.5), target: eye, fov: 30, frame: [0.56, 0.2], push: 0.04, u, dof: 0.7, handheld: 0.04, drift: 0.01, key: 0.9, rim: 0.6, lightTarget: 'pip', focusTarget: eye });
    } },

  // S03 ('lantern' → 'Except'): macro from the porch tracking along the beam MOM → DAD → ME → PIP → the BLANK tag;
  // on "heart" the fifth flares (world event) and the move settles on the blank tag
  { name: 'A1 S03 insert tags track', start: 's03', set: 'home', lighting: 'night_lamp', cast: [], room: null,
    options: { outdoors: true },
    update(ctx, lt, u) {
      // step-and-hold: each tag holds ≈ 0.12 s, slides 0.16 s to the next; on the blank one by "heart"
      const heart = T(ctx, E.EV.heartFlare) - ctx.time('s03');
      const step = (heart - 0.08) / 4;
      const n = clamp(lt / step, 0, 4), i0 = Math.min(3, Math.floor(n)), fr = n - i0;
      const slide = n >= 4 ? 1 : smooth(clamp((fr - 0.42) / 0.58, 0, 1));
      const a = tagWorld(ctx, i0), b = tagWorld(ctx, Math.min(4, i0 + 1));
      const tag = n >= 4 ? tagWorld(ctx, 4) : a.clone().lerp(b, slide);
      const settle = ease((lt - heart) / 0.7);
      const pos = tag.clone().add(V(0.1 - 0.05 * settle, 0.14 - 0.03 * settle, 1.25 - 0.3 * settle));
      E.shoot(ctx, { pos, target: tag.clone().add(V(0, 0.02, 0)), fov: 24, frame: [0.5, 0.4], push: 0, dof: 0.8, handheld: 0.04, drift: 0.01, key: 0.45, rim: 0.4, bounds: null });
    } },

  // S04 ('Except ours.'): the sound-off rule image from the hall floor: four pairs of shoes sharp across the bottom,
  // five lanterns above them through the glass; my sneakers skid backward in at the left, the wardrobe foot after them
  { name: 'A1 S04 floor shoes vs lanterns', start: 's04', set: 'home', lighting: 'night_lamp', cast: [],
    options: { manual: ['wardrobe'], shoes: false },
    setup(ctx) { ctx.add(s04Shoes()); },
    update(ctx, lt, u) {
      // critic fix: no giant profile — only the four pairs, centred across the bottom fifth, five clear lanterns above
      // polish r3: real shoe models toes-to-the-lens and fanned 3/4 (laces, toe caps, the knight sticker, Pip's tiny
      // pair) from a lower lens (0.15 m, 2.15 m off the mat), sharp (small aperture) under the five lanterns
      setWardrobe(ctx, [-0.6, 0, 3.0], 0, { tilt: 1 });           // out of shot (behind the camera)
      const pos = V(0.0, 0.15, 7.15);
      E.pushIn(ctx, { pos, look: V(0.0, 0.15 + Math.tan(11 * PI / 180) * 3, 10.15), fov: 54 }, 0.05, { u });
      E.handheld(ctx, 0.05, { seed: 404 });
      E.focusOn(ctx, V(0, 0.12, 9.3), { aperture: 0.1 });
      E.lightOn(ctx, V(0, 0.18, 9.3), { key: 1.3, rim: 0.9, keyDist: 0.9 });
    } },

  // ── b02 H1 "HUSS! HUSS!" ─────────────────────────────────────────────────────────────────────────────────────────
  // S05: the HUSS ritual (medium-close low, punch, slow-mo, stamp): I heave the wardrobe upright; on the 2nd HUSS it
  // thuds flat across Pip's door (dust puff, photo rattles). The lanterns glow through the glass behind me.
  { name: 'A1 S05 H1 huss heave', start: 'b02-0.05', set: 'home', lighting: 'night_lamp', cast: ['me'],
    options: { manual: ['wardrobe'] },
    update(ctx, lt, u) {
      const hits = ctx.hussTimes('b02');
      const thud = (hits[1] ?? hits[0] + 0.21) + 0.06;
      const t0 = ctx.time('b02-0.05');
      const wt = hussWarp(ctx, 'b02', ctx.t), w0 = hussWarp(ctx, 'b02', t0), wThud = hussWarp(ctx, 'b02', thud);
      const k = clamp((wt - w0) / (wThud - w0), 0, 1);
      const tilt = 0.42 * (1 - smooth(k));
      setWardrobe(ctx, [-0.87, 0, 7.92], -PI / 2, { t: wt, tilt, thudAt: wThud });
      // me under the top end, pushing west; I step in as it rises
      const mx = lerp(0.78, 0.08, smooth(k));
      ctx.place('me', [mx, 0, 7.95], { yaw: -PI / 2 - 0.55 });
      // critic fix: the push stays at chest height (u ≤ 0.6) so the forearms pass BELOW the chin and the full strain face
      // reads on both HUSSes; the lens sits higher and wider on my open side so the rising wardrobe's crown edge and
      // door panel catch the lamp instead of a flat blue back
      const camPos = V(0.05, 1.05, 5.35);
      ctx.cast.me.pose('heave', wt - w0, { u: 0.22 + 0.38 * k, faceCam: 0.8, cam: camPos });
      ctx.cast.me.face('determined', ctx.t);
      E.shoot(ctx, { pos: camPos, target: E.subjectPoint(ctx, 'me', 'face'), fov: 50, frame: [0.55, 0.3], push: 0.06, u, dof: 0.25, handheld: 0.06, key: 0.85, rim: 1.0, focusTarget: 'me' });
      E.hussBeat(ctx, ctx.t, { double: true, beat: 'b02' });
    } },

  // ── b03 "5 lanterns. 4 of us. My little sister Pip whispers, who's the other one?" ───────────────────────────────
  // S06 ('5 lanterns. 4 of us.'): the count — the five pulse 1-2-3-4-5 through the glass (world), the camera tilts
  // down onto the family photo (four faces under five lights); I'm slumped against the wardrobe at the edge, panting
  { name: 'A1 S06 count photo', start: 'b03.w0-0.04', set: 'home', lighting: 'night_lamp', cast: ['me'],
    options: { manual: ['photo', 'wardrobe'], lamp: 0.5 },
    update(ctx, lt, u) {
      setWardrobe(ctx, [-0.87, 0, 7.92], -PI / 2, { tilt: 0, wobble: 0.01 * Math.sin(lt * 9) * Math.exp(-lt * 2) });
      const ph = ctx.props.photo;
      ph.position.set(-0.83, 1.0, 6.2); ph.rotation.set(0, PI - 0.2, 0); ph.userData.set(ctx.t, {});
      // me panting, bent, hands on my knees, at the left of frame (in front of the coats)
      ctx.place('me', [0.55, 0, 8.95], { yaw: PI - 0.35 });
      ctx.cast.me.pose('crouch', lt, { depth: 0.18, hands: 'knees', headPitch: -0.15 + 0.05 * Math.sin(lt * 8) });
      ctx.cast.me.face('sweat', ctx.t);
      const tilt = ease((lt - 0.5) / 0.85);
      const pos = V(-0.5, 1.62, 4.55);
      const look = V(-0.75, lerp(1.6, 0.66, tilt), 12);
      E.pushIn(ctx, { pos, look, fov: 50 }, 0.05, { u });
      E.handheld(ctx, 0.05, { seed: 606 });
      E.focusOn(ctx, ph, { aperture: lerp(0.08, 0.25, tilt) });
      E.lightOn(ctx, 'me', { key: 0.55, rim: 0.9 });
    } },

  // S07 ('My little sister Pip whispers,'): past my headphones (my face in profile, worried, left cup pushed back) onto
  // Pip in the gap between the wardrobe and her door frame; her small hand comes out and holds my sleeve
  { name: 'A1 S07 ots gap sleeve', start: 's07', set: 'home', lighting: 'night_lamp', cast: ['me', 'pip'],
    options: { pipDoorOpen: 0.5, manual: ['wardrobe'] },
    update(ctx, lt, u) {
      wardrobeAtDoor(ctx);
      ctx.place('me', [-0.5, 0, 7.8], { yaw: -0.45 });
      ctx.cast.me.pose('crouch', lt, { depth: 0.55, hands: 'none', reachL: V(-0.9, 0.86, 8.5), reachR: 'knees', cupBack: 'L', lookAt: V(-1.25, 1.15, 8.49) });
      ctx.cast.me.face('sad', ctx.t);
      const sleeve = E.jointWorld(ctx.cast.me, 'handL', [0, 0, 0]).add(V(0.06, 0.03, -0.03));
      ctx.place('pip', [-1.44, 0, 8.49], { yaw: PI / 2 + 0.3 });
      const reach = ease((lt - 0.12) / 0.45);
      ctx.cast.pip.pose('idle', lt, { reachL: V(-1.15, 0.85, 8.45).lerp(sleeve, reach), reachR: 'chin', blanket: 'clutch', blanketHand: 'R', headPitch: -0.1, lookAt: E.jointWorld(ctx.cast.me, 'head', [0, 0.3, 0]) });
      ctx.cast.pip.face('scared', ctx.t);
      const pf = E.subjectPoint(ctx, 'pip', 'face');
      // critic fix: a 3/4-front two-shot from the hall instead of a soft head over half the frame — Pip whole in the
      // gap at left, my worried face 3/4 at right, her hand on my sleeve between us
      const mf = E.subjectPoint(ctx, 'me', 'face');
      E.shoot(ctx, { pos: V(0.72, 1.4, 9.78), target: pf.clone().lerp(mf, 0.35), fov: 50, frame: [0.5, 0.3], push: 0.08, u, dof: 0.12, handheld: 0.05, lightTarget: 'pip', focusTarget: pf, key: 0.8, rim: 0.7, bounds: null });
      E.lightOn(ctx, 'me', { key: 0.5, rim: 0.9 });
    } },

  // S08 ('who's the other one?'): ECU of Pip in the gap — one eye and her mouth, sad, lantern glints; bubble 1
  { name: 'A1 S08 ecu Pip gap bubble', start: 's08', set: 'home', lighting: 'night_lamp', cast: ['pip'],
    options: { pipDoorOpen: 0.5, manual: ['wardrobe'] },
    update(ctx, lt, u) {
      setWardrobe(ctx, [-0.87, 0, 7.62], -PI / 2, { tilt: 0 });     // the cheat gap ≈ 0.35 m: no blank plank across the frame
      ctx.place('pip', PIP_GAP, { yaw: PI / 2 + 0.1 });
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', reachR: 'chest', blanket: 'clutch', headPitch: -0.12 });
      ctx.cast.pip.face('sad', ctx.t, { glints: 5 });
      const eye = E.subjectPoint(ctx, 'pip', 'face');
      E.shoot(ctx, { pos: V(-0.5, eye.y - 0.06, 8.42), target: eye, fov: 34, frame: [0.52, 0.27], push: 0.06, u, dof: 0.6, handheld: 0.04, drift: 0.012, key: 0.85, rim: 0.7, lightTarget: 'pip', focusTarget: eye });
    } },

  // ── b04 RULE PROOF, the dusk street ───────────────────────────────────────────────────────────────────────────────
  // S09 ('Lanterns are never wrong.'): low tracking shot, me on the far pavement carrying the stool + broom (the plan:
  // fix our lantern); behind me the porch with TWO lanterns and two people in its lit bay window
  { name: 'A1 S09 street track', start: 'b04', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null, cast: ['me', 'winA', 'winB'],
    setup(ctx) { ctx.add(ctx.props.carryStool); ctx.add(ctx.props.broom); },
    update(ctx, lt, u) {
      // polish r3: a deep 3/4 down the far pavement instead of square-on to one flat wall — the lens low on the pavement
      // ahead of me looking back east along the row: the TWO-lantern porch + its lit bay window (two neighbours) beside
      // me on the right, the street lamp, a street tree, the parked green car and the FOUR-lantern porch receding on
      // the left, the dusk sky over the roofs. The dusk sun is cut on this shot so the hoodie reads black.
      const x = -6.0 - 0.95 * lt;
      ctx.place('me', [x, GY + 0.05, 25.95], { yaw: -PI / 2 - 0.12 });
      // last fix: the lens drops to knee height and tilts up — far less bare pavement, the roofs + the dusk sky own the top
      const camPos = V(x - 4.3, GY + 0.36, 25.1);
      ctx.cast.me.pose('walk', lt, { reachL: 'side', reachR: 'side', faceCam: 0.45, cam: camPos }); ctx.cast.me.face('determined', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.carryStool, { hand: 'handL', off: [0, -0.55, 0], yaw: -PI / 2 - 0.12 });
      E.holdProp(ctx, ctx.cast.me, ctx.props.broom, { hand: 'handR', off: [0.9, -0.62, -0.35] }); ctx.props.broom.rotation.set(0, -0.35, 1.0);
      E.stageStreet(ctx);
      E.shoot(ctx, { pos: camPos, target: E.subjectPoint(ctx, 'me', 'face'), fov: 50, frame: [0.26, 0.3], push: 0.05, u, dof: 0.08, light: false });
      ctx.set.sun.intensity *= 0.45;
      // last fix: the far lanterns glow with big warm halos (the two-lantern porch reads), and a real dusk sky: deep
      // blue overhead falling to a hot apricot horizon with sun-lit pink clouds (it was one flat salmon wash)
      for (const r of ctx.props.oppRows) r.userData.set(ctx.t, { lit: 1, fold: 0, pulse: 0.9, flare: 0.3 });
      const SU = ctx.set.sky.uniforms;
      SU.zenith.value.set('#24407e'); SU.horizon.value.set('#ff9a52'); SU.cloudColor.value.set('#ffc49a'); SU.cloudDark.value.set('#9a5a6a');
      SU.cover.value = 0.4; SU.sunIntensity.value = 3.0; SU.brightness.value = 1.1;
      E.lightOn(ctx, 'me', { key: 0.55, keyColor: '#ffe6d0', rim: 1.2 });
      E.lookFrame(ctx, { grade: { saturation: 1.05 } });
    } },

  // S10 ('Next door, 7 cousins,'): next door's front door bangs open; the conga of seven cousins runs up the path and
  // through it; their mom is still on the path with the shopping bags
  { name: 'A1 S10 conga path', start: 's10', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null,
    cast: [...E.COUSIN_IDS, 'neighbourMom'],
    setup(ctx) { ctx.add(ctx.props.nbBagL); ctx.add(ctx.props.nbBagR); },
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const m = ctx.cast.neighbourMom;
      E.holdProp(ctx, m, ctx.props.nbBagL, { hand: 'handL', off: [0, -0.44, 0], yaw: 0.3 });
      E.holdProp(ctx, m, ctx.props.nbBagR, { hand: 'handR', off: [0, -0.44, 0], yaw: -0.2 });
      E.streetCam(ctx, 'nextDoorPath', u, { pos: [13.95, 0.2, 15.95], look: [12.6, 1.0, 12.3], fov: 60, push: 0.06, shake: 0.06, seed: 1010 });   // all 7 discs in (critic fix)
      E.focusOn(ctx, 'cousin1', { aperture: 0.15 });
      E.lightOn(ctx, 'cousin1', { key: 0.5 });
    } },

  // S11 ('7 lanterns.'): tilt up to their beam: the lanterns pop open and catch one by one as each cousin crosses the
  // doorstep (world), seven heads arriving at the lit window under them
  { name: 'A1 S11 next door 7', start: 's11', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null,
    cast: [...E.COUSIN_IDS],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      // critic fix: square-on to next door's beam so the WHOLE 7-hook row (≈ 2 m) sits inside the frame (≈ 2.9 m wide at
      // the beam) for the full tilt; the cousins' timing (kit EV.cousinCross0 / COUSIN_DT) has the seventh lit by ≈ 11.6
      // → ≥ 0.5 s on seven before the cut; the seven heads cheer in the open doorway under them
      const k = ease(lt / 0.5);
      E.pushIn(ctx, { pos: [12.55, 0.45, 17.6], look: [12.5, lerp(1.15, 2.25, k), 10.8], fov: 50 }, 0.05, { u });
      E.handheld(ctx, 0.05, { seed: 1111 });
      E.focusOn(ctx, ctx.set.anchors['neighbour.0.lantern.3'], { aperture: 0.15 });
    } },

  // S12 ("The baker's alone. 3 lanterns."): the baker alone at her lit window under the BAKERY sign, looking up; on
  // '3' (tilt12) the camera tilts up to her THREE lanterns (lub-dub, world) and she counts on her fingers
  { name: 'A1 S12 baker 3', start: 's12', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null, cast: ['baker'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      // critic fix: one frame holds her whole face (counting on her fingers from '3'), her THREE lanterns right above
      // her and the full BAKERY sign; on '3' a small tilt-up push (her head stays in)
      const k = ease((ctx.t - T(ctx, 'tilt12') + 0.1) / 0.45);
      const face = E.subjectPoint(ctx, 'baker', 'face');
      ctx.props.rowBaker.userData.light.intensity *= 0.3;           // the row's shared light sat right over her head
      ctx.set.sun.intensity *= 0.6;
      E.shoot(ctx, { pos: V(-12.0, 1.45, 18.4), target: face, fov: 56, frame: [0.4, lerp(0.36, 0.42, k)], push: 0.1, u, dof: 0.12, handheld: 0.05, seed: 1212, key: 0.18, rim: 0.6 });
    } },

  // S13 ("That's how she found the raccoons."): top-down god shot in her attic: the torch beam from the hatch lands on
  // a stolen loaf, four eye glints and two ringed tails frozen in the light
  { name: 'A1 S13 topDown raccoons', start: 's13', set: 'home', lighting: 'night_torch', room: 'attic', cast: [],
    options: { hatchOpen: 0.45, atticLight: 0, torch: 0 },
    setup(ctx) {
      ctx.add(ctx.props.torch);
      // last fix: two real raccoons (masked faces, glinting eyes, curved ringed tails) either side of the stolen loaf,
      // faces turned into the torch; a cobweb + a box at the dark edges so the frame is an attic, not planks
      const loaf = ctx.set.anchors['attic.loaf'].getWorldPosition(V(0, 0, 0));
      const A = raccoon('a', [[0.0, 0.1, 0.2], [-0.04, 0.06, 0.38], [-0.17, 0.05, 0.5], [-0.32, 0.05, 0.48], [-0.4, 0.06, 0.36]]);
      const B = raccoon('b', [[0.0, 0.1, 0.2], [0.05, 0.06, 0.36], [0.19, 0.05, 0.47], [0.33, 0.05, 0.43], [0.39, 0.06, 0.3]]);
      E.put(ctx, A, [loaf.x + 0.29, loaf.y, loaf.z + 0.06], 0.3); A.scale.setScalar(0.85);
      E.put(ctx, B, [loaf.x - 0.3, loaf.y, loaf.z + 0.1], -0.3); B.scale.setScalar(0.85);
      if (!_coons.web) { _coons.web = E.K.makeCobweb({ size: 0.45, sag: 0.08 }); _coons.box = E.K.makeCardboardBox({ w: 0.55, h: 0.4, d: 0.45, flaps: 0.5, dusty: 0.6, seed: 13 }); }
      E.put(ctx, _coons.box, [loaf.x - 0.62, loaf.y, loaf.z + 0.78], 0.4);
      E.put(ctx, _coons.web, [loaf.x + 0.62, loaf.y + 0.32, loaf.z + 0.8], PI + 0.3);
    },
    update(ctx, lt, u) {
      // the beam circle IS the picture: the torch pokes up through the hatch at the bottom-left of the frame, its cone
      // crossing the boards to the loaf; the two raccoons freeze in its pool (eye glints toward the light)
      const loaf = ctx.set.anchors['attic.loaf'].getWorldPosition(V(0, 0, 0));
      ctx.props.tailA.userData.set(ctx.t, { hide: true }); ctx.props.tailB.userData.set(ctx.t, { hide: true }); ctx.props.glints.userData.set(ctx.t, { on: 0 });   // replaced by the two raccoons (pure state, no carried visibility)
      for (const k of ['a', 'b']) _coons[k].userData.glints.userData.set(ctx.t, { on: 1 });
      ctx.props.torch.userData.aim(V(loaf.x + 0.62, loaf.y + 0.36 + 0.02 * Math.sin(lt * 3), loaf.z - 1.0), loaf.clone().add(V(0.03 * Math.sin(lt * 2.1), 0.05, 0.18)));
      ctx.props.torch.userData.set(ctx.t, { on: 0.6, beam: 0.42 });
      ctx.set.hemi.intensity *= 0.35;
      E.shoot(ctx, { pos: loaf.clone().add(V(-0.2, 1.45, -0.42)), target: loaf.clone().add(V(-0.04, 0.05, 0.22)), fov: 58, frame: [0.5, 0.5], push: 0.08, u, dof: false, handheld: 0.04, light: false, bounds: null });
      E.focusOn(ctx, loaf.clone().add(V(0, 0.15, -0.05)), { aperture: 0.12 });
      E.lookFrame(ctx, { bloom: { strength: 0.1 } });
    } },

  // ── b05 "Mom just laughs. It's broken, she says." ─────────────────────────────────────────────────────────────────
  // S14: our porch at dusk, all four of us under our five lanterns. Me on the stool tapping lantern 5 with the broom;
  // Mom's belly laugh (both hands on her stomach, half a second — clue 1), then she waves it off; Dad leans in the
  // doorway; Pip watches through the window. Bubble 2 over Mom ends on the cut.
  { name: 'A1 S14 porch count', start: 'b05', set: 'home', lighting: 'dusk', options: { ...E.DUSK_OUT, frontDoorOpen: 0.9, porchGlow: 0.12 }, room: null,
    cast: ['me', 'momDay', 'dadDay', 'pipDay'],
    post: { exposure: 0.62 },                          // polish r2: the dusk porch read blown out on the left half
    setup(ctx) { ctx.add(ctx.props.broom); E.put(ctx, ctx.props.carryStool, S14_PIP, PI + 0.2); },
    update(ctx, lt, u) {
      // critic fix: I stand on the porch boards (stool set down beside me) a step back from the beam, so my head sits
      // UNDER the lantern row and clear of the folded sixth; Mom whole on the right third with both hands on her stomach
      // for the first half second (clue 1), her bubble above her and right of the tags; Pip on the doorstep so her face
      // clears the caption band
      const tap = T(ctx, E.EV.broomTap);
      const tk = Math.max(Math.exp(-Math.abs(ctx.t - tap) * 9), Math.exp(-Math.abs(ctx.t - tap - 0.45) * 9));
      ctx.place('me', [-0.6, PY, 10.95], { yaw: 0.1 });
      ctx.cast.me.pose('idle', lt, { reachR: V(-0.98, 1.62 + 0.1 * tk, 11.45), reachL: 'side', lookAt: V(-0.6, 2.3, 12.15) }); ctx.cast.me.face('determined', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.broom, { hand: 'handR', off: [0, -0.9, -0.25] }); ctx.props.broom.rotation.set(0.4, 0, 0.04);
      const belly = lt < 0.55;
      ctx.place('momDay', [1.05, PY, 11.75], { yaw: -0.3 });
      ctx.cast.momDay.pose('laugh', lt, belly ? { reachL: 'belly', reachR: 'belly', headPitch: -0.3 } : { reachL: 'belly', reachR: 'out', headPitch: -0.1 });
      ctx.cast.momDay.face('laugh', ctx.t);
      ctx.place('dadDay', [0.68, 0, 10.0], { yaw: -0.25 });
      ctx.cast.dadDay.pose('crossArms', lt); ctx.cast.dadDay.face('smile', ctx.t);
      ctx.place('pipDay', [S14_PIP[0], PY + ctx.props.carryStool.userData.topY, S14_PIP[2]], { yaw: 0.2 });   // up on the stool: face clear of the captions
      ctx.cast.pipDay.pose('idle', lt, { reachL: 'chest', headPitch: -0.2 }); ctx.cast.pipDay.face('scared', ctx.t);
      const mf = E.subjectPoint(ctx, 'momDay', 'face');
      E.shoot(ctx, { pos: V(0.18, 1.05, 18.0), target: mf, fov: 42, frame: [0.8, 0.29], push: 0.05, u, dof: 0.12, handheld: 0.05, seed: 1414, key: 0.38, rim: 0.8 });
      E.lookFrame(ctx, { bloom: { strength: 0.06, threshold: 0.97 } });
      ctx.bubble.anchor('mom', { screen: [0.9, 0.14] });     // polish r2: above the row on Mom's side, clear of the MOM tag
      E.blockingCheck(ctx, ['me', 'momDay', 'dadDay', 'pipDay']);
    } },

  // S15 ('It's broken, she says.'): macro from below: the BLANK tag still swinging under lantern five after the tap,
  // the lantern steady and bright above it
  { name: 'A1 S15 insert blank tag', start: 's15', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null, cast: [],
    update(ctx, lt, u) {
      const tag = tagWorld(ctx, 4);
      const pos = tag.clone().add(V(0.32, -0.62, 0.62));
      E.shoot(ctx, { pos, target: tag.clone().add(V(0, 0.06, 0)), fov: 26, frame: [0.5, 0.33], push: 0.07, u, dof: 0.8, handheld: 0.04, drift: 0.012, key: 0.35, rim: 0.4, bounds: null });
    } },

  // ── b06 THE HIT ───────────────────────────────────────────────────────────────────────────────────────────────────
  // S16 ('And Pip hasn't slept all week.'): close on the gap: Pip's eye wide over her blanket, and beside the frame at
  // the same depth the column of seven crayon drawings (five yellow circles each, the fifth ringed red)
  { name: 'A1 S16 gap drawings', start: 'b06', set: 'home', lighting: 'night_lamp', cast: ['pip'],
    options: { pipDoorOpen: 0.5, manual: ['wardrobe'] },
    update(ctx, lt, u) {
      // critic fix: a wider gap (wardrobe nudged north for this shot) so one whole eye reads in the upper third, and the
      // column of crayon drawings (moved clear of the architrave in sets.js) beside her with whole sheets showing
      setWardrobe(ctx, [-0.87, 0, 7.58], -PI / 2, { tilt: 0 });
      ctx.place('pip', [-1.7, 0, 8.36], { yaw: PI / 2 + 0.25 });
      ctx.cast.pip.pose('idle', lt, { reachL: 'chin', reachR: 'chin', blanket: 'clutch', headPitch: -0.05 });
      ctx.cast.pip.face('scared', ctx.t, { glints: 5 });
      const eye = E.subjectPoint(ctx, 'pip', 'face');
      E.shoot(ctx, { pos: V(0.75, 1.3, 9.75), target: eye, fov: 44, frame: [0.68, 0.3], push: 0.1, u, dof: 0.2, handheld: 0.05, focusTarget: eye, lightTarget: 'pip', key: 0.8 });
    } },

  // S17 ('So tonight, I hunt it.'): lamp off — low hero from below: I click on the torch under my chin (determined),
  // then sweep the beam under the hall table: nothing. Push-in on 'hunt'.
  { name: 'A1 S17 lowHero torch', start: 's17', set: 'home', lighting: 'night_torch', cast: ['me'],
    options: { torch: 0 },
    setup(ctx) { ctx.add(ctx.props.torch); },
    update(ctx, lt, u) {
      const me = ctx.cast.me;
      ctx.place('me', [0.15, 0, 7.6], { yaw: PI - 0.15 });
      const sweep = ease((lt - 0.45) / 0.5);
      const tgtW = V(-1.15, 0.25, 5.6);
      me.pose('idle', lt, sweep < 0.02 ? { reachR: 'chest', reachL: 'side', headPitch: -0.1 } : { reachR: V(-0.25, 1.15, 7.05).lerp(V(-0.45, 0.95, 7.0), sweep), reachL: 'side', lookAt: tgtW });
      me.face('determined', ctx.t);
      const hand = E.jointWorld(me, 'handR', [0, 0, 0.05]);
      const chinAim = E.jointWorld(me, 'head', [0, 0.55, 0.15]);
      const to = chinAim.clone().lerp(tgtW, sweep);
      ctx.props.torch.userData.aim(hand, to);
      ctx.props.torch.userData.set(ctx.t, { onAt: ctx.time('s17') + 0.08 });
      E.lowHero(ctx, 'me', { angle: 0.15, height: 0.45, fov: 44, u, push: 0.14, key: 0.35, rim: 0.9 });
    } },
];

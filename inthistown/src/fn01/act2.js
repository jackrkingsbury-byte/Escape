/*
 * src/fn01/act2.js — THEORY 3 + THEORY 4 + ENDING (script lines L14–L27 + H2, H3; beats b15–b30).
 * Every shot is anchored to beat ids / timeline markers (never the script's seconds). On-screen text is letter for letter
 * the script (§6). Beyond the wall: only fog, glow and the vague dark mass. API: kit.js header (K.*), hud.js, props.js.
 */
import * as K from './kit.js';

const { V, HUD, MAP, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const W = () => K.W();

// ─── shared helpers ────────────────────────────────────────────────────────────────────────────────────────────────
// the eye is a practical light: full strength blows out in the bloom at phone size, so each shot sets its own level
const eyeLevel = (ctx, I, pupil) => {
  const st = K.state(ctx);
  if (!st.eye) return st;
  W().eye.set(st.eye.open, pupil || st.eye.pupil, I);
  return st;
};
// L21 / L22 pictogram spot: at the foot of the wall just south of Wallside Watch (the eye above it, up-left)
// (north of Wallside Watch, so neither the houses nor the watchtower hide the person or the eye)
// framing checked by projection + render: eye ≈ 470–1000 × 545–770 px, head top ≈ 910 px (above the caption band)
const PERSON = V(40.5, MAP.LAND_Y, -13), PERSON_S = 1.3;
const personCam = (ctx, u) => K.camPath(ctx, [
  { pos: V(30.6, 1.05, -23.2), look: V(48.1, 4.1, -2.9), fov: 47 },   // eye panned right of frame centre: the L21 bubble sits left of it
  { pos: V(32.0, 1.0, -22.0), look: V(48.1, 4.25, -2.9), fov: 46 },
], u);
// L21 pupil: idles, then turns down to the pictogram (north of the eye = −x pupil); kit.state turns it south, so own it
const pupilL21 = (ctx, t = ctx.t) => {
  const u = ease.inOutSine(clamp((t - K.tm(ctx, 'l21_eyeturn')) / 0.9, 0, 1));
  const idle = 0.12 * Math.sin(t * 1.3);
  return [lerp(idle, -0.55, u), lerp(-0.2, -1.0, u)];
};
// L23 → L24 → H3: one continuous top-down camera (L23 centred on the wall line, L24 slides west + pulls straight up)
const tdCam = (ctx, t) => {
  const slide = K.span(ctx, 'b26', 0.45, t, 'inOutCubic');
  const up = K.span(ctx, 'l24_pullup', 0.6, t, 'inOutCubic');
  const drift = K.span(ctx, 'b25', 'b26', t);
  const cx = lerp(lerp(52, 49, drift), 10, slide), cz = lerp(2, 6, slide);
  const h = lerp(lerp(232, 222, drift), 236, slide) + 105 * up;
  K.cam(ctx, V(lerp(cx, 3, up), h, lerp(cz, 4, up) + 0.01), V(lerp(cx, 3, up), 0, lerp(cz, 4, up)), 42);
  K.clip(ctx, 5, 1600);
};
// the ending cards: 2 × 2 grid on the wall face, between the banner (y = 272, clear of the chip) and the caption band
// (checked by projection: bottom card edge ≤ ~990 px, ≤ ~1010 px at the 12 % number pulse — clear of the 1037 px band top)
const CARD_S = 1.0;
const CARD_POS = (i) => V(47.6, 13.7 - Math.floor(i / 2) * 3.62 * CARD_S, -38 + (i % 2 ? 1.36 : -1.36) * CARD_S);
const endCam = (u) => ({ pos: V(lerp(18.5, 17.3, u), 8.7, -38), look: V(48.6, 8.7, -38), fov: 40 });
// L27 drift: from the ending framing past the 5th card, up over the wall top and out into the fog
const DRIFT = [
  { pos: V(17.3, 8.7, -38), look: V(48.6, 8.7, -38), fov: 40 },
  { pos: V(36, 14.5, -37.6), look: V(60, 14.5, -35), fov: 44 },
  { pos: V(56, 17.2, -33), look: V(130, 11, -24), fov: 48 },
  { pos: V(96, 14.5, -27), look: V(190, 8, -17), fov: 50 },
  { pos: V(128, 12, -22), look: V(215, -1.2, -14), fov: 50 },   // ends with the light at ~40 % of the frame height, in the fog sea
];

export const shots = [
  // ── L14 — "Theory 3." Card slams (HUD auto). Wide aerial from the bay: the wall is whole again; the light turns to cold dusk.
  { name: 'C01 L14 theory 3 dusk', start: 'b15', ...S,
    update(ctx, lt, u) {
      const k = ease.inOutSine(K.span(ctx, 'b15', 'b16'));
      K.cam(ctx, V(lerp(2, 6, k), lerp(62, 58, k), lerp(44, 40, k)), V(56, lerp(0, 1, k), lerp(-14, -12, k)), 40);
      K.clip(ctx, 1, 4000); K.tiltShift(ctx, V(50, 7, -14), 0.35);
    } },

  // ── L15 — low on the bay side, Wallside Watch in front; the dark mass slides behind the wall top, 3 pairs of red
  //    lights blink; the wall trembles, dust sifts down, the windows flicker (kit.state). Slow creeping push-in.
  { name: 'C02 L15 something out', start: 'b16', ...S,
    update(ctx, lt, u) {
      const k = ease.inOutSine(u);
      K.cam(ctx, V(lerp(13, 17.5, k), lerp(2.3, 2.0, k), lerp(23, 20.2, k)), V(52, lerp(15.5, 17.2, k), lerp(5.5, 4, k)), lerp(47, 44, k));
      K.handheld(ctx, 0.012, { drift: 0.05 });
      const st = K.state(ctx); K.tremble(ctx, st.tremble);
      const P = K.P(ctx); ctx.add(P.dustSift.root);
      K.dustSift(P.dustSift, { x: MAP.RIB_X - 0.2, y0: 0.5, y1: 14, z0: -8, z1: 18 }, ctx.t, st.tremble);
    } },

  // ── L16 — crane slowly up the wall face; teaser quote card; the red lights in the fog go out one by one (kit.state)
  { name: 'C03 L16 dangers', start: 'b17', ...S,
    update(ctx, lt, u) {
      const k = ease.inOutSine(u);
      K.cam(ctx, V(26, lerp(3, 15.5, k), lerp(15, 9, k)), V(60, lerp(10, 18, k), lerp(6, -1, k)), 46);
      K.handheld(ctx, 0, { drift: 0.04 });
      const qk = K.span(ctx, 'l16_quote', 0.3);
      ctx.fx.draw((g) => HUD.quoteCard(g, { strip: 'EPIC TEASER CAPTION', text: '“Dangers lie beyond that Wall.”', y: 640, k: qk, t: ctx.t }));
    } },

  // ── L17 — the camera reaches the top of the wall: a point of light deep in the fog, then the white-gold beam fires
  //    straight up into the clouds; the "The Wall has a few secrets." teaser chip is HUD auto.
  { name: 'C04 L17 beam', start: 'b18', ...S,
    update(ctx, lt, u) {
      { const st = K.state(ctx); if (!st.beam) W().beam.set({ point: K.span(ctx, 'b18+0.15', 0.35) }); }
      const r = ease.outCubic(K.span(ctx, 'b18', 0.9));
      const up = ease.inOutSine(K.span(ctx, 'l17_beam', 'h2_hit'));
      K.cam(ctx, V(lerp(42.5, 46, r), lerp(15.2, 18.4, r), lerp(6, 4, r)), V(MAP.BEAM.x, lerp(-2, -5, r) + 40 * up, MAP.BEAM.z), lerp(48, 50, r));
      K.handheld(ctx, 0.01, { drift: 0.03 });
      // the point of light deep in the fog: the fog layers swallow the 3D flare, so add a 2D glint at its projection
      const pk = K.span(ctx, 'b18+0.15', 0.35, ctx.t, 'outCubic') * (1 - 0.6 * K.span(ctx, 'l17_beam', 0.4));
      placeGlyphs(ctx, [[8, 96, 15, -27, 8, 0.85], [9, 124, 21, 13, 10, 0.75], [10, 80, 10.5, 1, 5.5, 0.8]], ctx.t);
      const hp = K.project(ctx, MAP.BEAM.clone().add(V(0, 2.5, 0)));
      if (pk > 0) ctx.fx.draw((g) => glint(g, hp, pk, ctx.t));
    } },

  // ── H2 — the beam punches the cloud deck; the shock ring pushes the fog back 0.3 s and it rolls in again (kit.state);
  //    punch-in on the beam; HUSS (0.3 s slow motion)
  { name: 'C05 H2 beam punch', start: 'b19-0.05', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b19'); K.world(ctx, h.t);
      const p = ease.outCubic(K.span(ctx, 'h2_hit', 0.5, h.t));
      // tilt up hard with the punch (the ring sweeps overhead as an arc) + a dutch roll so beam and ring never sit as a cross
      const pre = K.span(ctx, 'b19-0.05', 'h2_hit', h.t, 'inOutSine');
      K.cam(ctx, V(lerp(46, 50, p), 18.4, 4), V(MAP.BEAM.x, lerp(80, 125, p), MAP.BEAM.z), lerp(50, 44, p), lerp(0.1 * pre, 0.16, p));   // tilted up past the cloud deck: the ring stays below the frame centre
    } },

  // ── L18 — "Theory 4." The card glitches in (HUD auto). Night. Straight-on at the wall, lamps still lit.
  { name: 'C06 L18 theory 4 night', start: 'b20', ...S,
    update(ctx, lt, u) {
      const k = ease.inOutSine(u);
      K.cam(ctx, V(lerp(2, 5, k), 8, 4), V(48, 8.9, 4), 34);
    } },

  // ── L19 — straight on: lamps go out left → right, a slit of light opens like an eyelid, the eye looks left, then right
  //    (compressed into the line so it reads before the cut)
  { name: 'C07 L19 watching', start: 'b21', ...S,
    update(ctx, lt, u) {
      const k = ease.inOutSine(K.span(ctx, 'b21', 'b22+0.35'));
      K.cam(ctx, V(lerp(5, 12, k), lerp(8, 8.3, k), 4), V(48, 8.9, 4), 34);
      const eO = K.tm(ctx, 'l19_eyeopen'), a = ctx.t - eO;
      if (a > 0) {
        const open = ease.outCubic(clamp(a / 0.4, 0, 1));
        const px = a < 0.3 ? 0 : a < 0.5 ? lerp(0, -0.85, ease.inOutSine((a - 0.3) / 0.2)) : a < 0.62 ? -0.85 : a < 0.9 ? lerp(-0.85, 0.85, ease.inOutSine((a - 0.62) / 0.28)) : 0.85;
        W().eye.set(open, [px, -0.05], 0.55);
      }
      W().eye.scan(V(0, 0, 0), 0);
    } },

  // ── L19 → L20 — top-down, the eye glowing on the wall line: the pale scan cone sweeps across the toy towns; then the
  //    leaked quest quote + note; dotted arrows head from the towns to the wall, touch it and curl back
  { name: 'C08 L20 leave', start: 'b22+0.35', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', ease.inOutSine(u)); K.clip(ctx, 5, 1200);
      eyeLevel(ctx, 0.75);
      // scan sweep: south town → south-west town → north town
      const s = K.span(ctx, 'b22+0.35', 0.9);
      if (s > 0 && s < 1) {
        const T = [V(8, 0.4, 30), V(-28, 0.4, 34), V(-22, 0.4, -24)], x = ease.inOutSine(s) * 2, i = Math.min(1, Math.floor(x));
        const tgt = T[i].clone().lerp(T[i + 1], x - i), sk = Math.sin(Math.PI * s);
        W().eye.scan(tgt, sk, 7);
        scan2D(ctx, MAP.EYE.clone().setY(MAP.LAND_Y), tgt, sk, 10);
      } else W().eye.scan(V(0, 0, 0), 0);
      const P = K.P(ctx);
      P.questArrows.forEach((a, i) => { ctx.add(a.root); a.set(K.span(ctx, K.tm(ctx, 'l20_arrows') + i * 0.15, 0.7, ctx.t, 'inOutSine')); });
      ctx.fx.draw((g) => HUD.quoteCard(g, { strip: 'LEAKED QUEST LINE', text: '“What IS this Wall, and why can\'t we leave Barrier Bay?”', y: 300, k: K.span(ctx, 'b22+0.6', 0.25), reveal: K.span(ctx, 'b22+0.6', 0.6), sub: 'posted by dataminers, not confirmed by Epic', t: ctx.t }));
    } },

  // ── L21 — pictogram person at the foot of the wall with a speech bubble that types the leaked line; the eye above
  //    slowly turns down to look at it (kit.state)
  { name: 'C09 L21 alien', start: 'b23', ...S, setup: pictos,
    update(ctx, lt, u) {
      const cs = personCam(ctx, ease.inOutSine(u));
      eyeLevel(ctx, 0.6, pupilL21(ctx));
      const pp = pictos(ctx).a2Person; ctx.add(pp.root); pp.root.position.copy(PERSON); pp.root.scale.setScalar(PERSON_S); pp.root.rotation.set(0, 0, 0); pp.face(yawTo(PERSON, cs.pos)); pp.setPop(ease.outBack(K.span(ctx, 'l21_pictogram', 0.35)));
      const head = K.project(ctx, PERSON.clone().add(V(0, 2.4 * PERSON_S * 0.8, 0)));   // ≈ top of the drawn head
      const b0 = K.tm(ctx, 'l21_pictogram') + 0.5;
      const rev = K.span(ctx, b0 + 0.2, K.tm(ctx, 'b23.end') - 1.4);
      const bk = K.span(ctx, b0, 0.25);
      ctx.fx.draw((g) => {
        const r = HUD.quoteCard(g, { strip: 'LEAKED CHARACTER LINE', text: '“It\'s definitely not an alien intelligence watchin\' us for its faraway masters. No siree.”', x: 40, w: 560, y: 470, k: bk, reveal: rev, size: 40, t: ctx.t });
        if (r && bk >= 1 && head.vis) bubbleTail(g, r, head.x, head.y - 14);
      });
    } },

  // ── L22 — hard cut: extreme close-up of the eye, it blinks once (kit.state); 6 frames back on the sweating pictogram
  { name: 'C10 L22 convincing', start: 'b24', ...S, setup: pictos,
    update(ctx, lt, u) {
      const t0 = K.tm(ctx, 'l22_sweat');
      if (ctx.t >= t0 && ctx.t < t0 + 6 / 30) {
        const cs = personCam(ctx, 1);
        eyeLevel(ctx, 0.6, [-0.55, -1.0]);
        const pp = pictos(ctx).a2Sweat; ctx.add(pp.root); pp.root.position.copy(PERSON); pp.root.scale.setScalar(PERSON_S); pp.root.rotation.set(0, 0, 0); pp.face(yawTo(PERSON, cs.pos)); pp.setPop(1);
        return;
      }
      const f = K.FRAMES.eyeECU(ease.inOutSine(u)), dy = eyeDrop(f.look.x - f.pos.x, f.fov);
      K.cam(ctx, f.pos.clone().setY(f.pos.y - dy), f.look.clone().setY(f.look.y - dy), f.fov);
      eyeLevel(ctx, 0.42, [-0.35, -0.55]);
    } },

  // ── L23 — top-down on the wall line: red arrows push at the wall from the fog side (theory 3), then fade to nothing
  { name: 'C11 L23 not out', start: 'b25', ...S,
    update(ctx, lt, u) {
      tdCam(ctx, ctx.t); eyeLevel(ctx, 0.6);
      const P = K.P(ctx); const fade = 1 - K.span(ctx, 'l23_fade', 0.3);
      P.pushArrows.forEach((a, i) => { ctx.add(a.root); a.set(K.span(ctx, K.tm(ctx, 'l23_arrowsin') + i * 0.1, 0.6, ctx.t, 'outCubic'), fade); });
    } },

  // ── L24 — the arrows come back from the towns and stop against the wall; the camera pulls straight up, fast; the wall
  //    line bends round the whole map like a bracket closing (kit.state); a "US" pin drops onto Barrier Bay
  { name: 'C12 L24 keeping us in', start: 'b26', ...S,
    update(ctx, lt, u) {
      tdCam(ctx, ctx.t); eyeLevel(ctx, 0.6);
      const P = K.P(ctx);
      P.backArrows.forEach((a, i) => { ctx.add(a.root); a.set(K.span(ctx, K.tm(ctx, 'l24_arrowsback') + i * 0.08, 0.45, ctx.t, 'outCubic')); });
      usPin(ctx, ctx.t);
    } },

  // ── H3 hit 1 — bars slam down across the top-down map (kit.state cage): the diorama sits in a cage; punch; HUSS
  { name: 'C13 H3 cage', start: 'b27-0.06', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }); K.world(ctx, h.t);
      tdCam(ctx, h.t); eyeLevel(ctx, 0.6);
      const P = K.P(ctx); P.backArrows.forEach((a) => { ctx.add(a.root); a.set(1); });
      usPin(ctx, h.t);
    } },

  // ── H3 hit 2 — cut to the eye as it snaps round to look straight into the camera; punch to an ECU; 0.3 s slow motion
  { name: 'C14 H3 eye', start: 'h3_hit2-0.04', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }); K.world(ctx, h.t);
      const p = ease.outCubic(K.span(ctx, 'h3_hit2', 0.3, h.t));
      const cx = lerp(25, 31.5, p), dy = eyeDrop(48 - cx, 34);
      K.cam(ctx, V(cx, MAP.EYE.y - dy, MAP.EYE.z), V(48, MAP.EYE.y - dy, MAP.EYE.z), 34);
      const snap = ease.outBack(K.span(ctx, 'h3_hit2-0.1', 0.09));
      W().eye.set(1, [lerp(-0.55, 0, snap), lerp(-1, 0, snap)], 0.42);
    } },

  // ── L25–L26 — flat-on wall face: the 4 cards flip face-up in a 2 × 2 grid (one per word); each pulses and jumps forward
  //    on its number; "WHICH ONE? 1, 2, 3 OR 4" above; a comment-bubble pictogram lower left pointing down
  { name: 'C15 L25 which one', start: 'b28', ...S,
    update(ctx, lt, u) {
      ctx.cam.set(endCam(ease.inOutSine(K.span(ctx, 'b28', 'b30'))));
      const P = K.P(ctx);
      P.cards.forEach((c, i) => {
        ctx.add(c.root);
        const in_ = ease.outCubic(K.span(ctx, K.tm(ctx, 'b28') - 0.02 + i * 0.04, 0.22));
        const p = CARD_POS(i), j = Math.max(0, 1 - Math.abs(ctx.t - K.tm(ctx, `l26_n${i + 1}`) - 0.12) / 0.28);
        c.root.position.set(p.x - 1.4 * ease.outCubic(j), p.y + (1 - in_) * 0.7, p.z); c.root.rotation.set(0, -Math.PI / 2, 0);   // settle down from above: never dips into the band
        c.flip(ease.outBack(K.span(ctx, `l25_flip${i + 1}`, 0.25)));
        c.root.scale.setScalar(CARD_S * (1 + 0.12 * j));
        if (j > 0) c.glow(0.8 * j, '#ffe14a');
      });
      card5(ctx);
      ctx.fx.draw((g) => {
        HUD.banner(g, { text: 'WHICH ONE? 1, 2, 3 OR 4', y: 272, k: K.span(ctx, 'b29', 0.25) });
        HUD.commentIcon(g, { x: 200, y: 1390, k: K.span(ctx, 'l26_bubble', 0.3), t: ctx.t });
      });
    } },

  // ── L27 — a 5th card slides in face-down in front of the others ("5 ?"); the camera drifts past it, up over the wall
  //    top and out into the fog; in the last frames a single light switches on deep in the fog (kit.state)
  { name: 'C16 L27 theory 5', start: 'b30', ...S,
    update(ctx, lt, u) {
      K.camPath(ctx, DRIFT, ease.inOutSine(K.span(ctx, 'l27_drift+0.25', K.tm(ctx, 'l27_light') + 0.05)));
      const P = K.P(ctx);
      P.cards.forEach((c, i) => { ctx.add(c.root); const p = CARD_POS(i); c.root.position.copy(p); c.root.rotation.set(0, -Math.PI / 2, 0); c.root.scale.setScalar(CARD_S); c.flip(1); });
      card5(ctx);
    } },
];

// L27: the 5th card slides in face-down in front of the grid ("5 ?"); starts 0.25 s before b30 (inside C15)
function card5(ctx) {
  const c = K.P(ctx).card5;
  const k = ease.outCubic(K.span(ctx, 'b30-0.25', 0.4));
  if (k <= 0.01) { c.root.visible = false; return; }
  ctx.add(c.root);
  c.root.position.set(45.6, lerp(10.4, 12.4, k), lerp(-44, -38, k)); c.root.rotation.set(0, -Math.PI / 2, lerp(0.35, 0, k)); c.root.scale.setScalar(1.3); c.flip(0);
  c.root.visible = true;
}

// L24 / H3: the "US" pin drops onto Barrier Bay (screen-space drop so it reads on the top-down)
function usPin(ctx, t) {
  const d = K.span(ctx, 'l24_uspin', 0.3, t, 'outBack'), a = K.span(ctx, 'l24_uspin', 0.1, t);
  if (a <= 0) return;
  const hd = K.project(ctx, MAP.BAY);
  ctx.fx.draw((g) => { if (hd.vis) HUD.label(g, { x: hd.x, y: hd.y - 320 * (1 - d), text: 'US', k: a, pin: 96, size: 78, t }); });
}

// L20: the scan cone read from above — a pale 2D wedge from the eye to a ground point with a soft spot at the end
function scan2D(ctx, from, to, k, spread) {
  const d = to.clone().sub(from); const side = V(-d.z, 0, d.x).normalize().multiplyScalar(spread);
  const A = K.project(ctx, from), B = K.project(ctx, to.clone().add(side)), C = K.project(ctx, to.clone().sub(side)), T = K.project(ctx, to);
  ctx.fx.draw((g) => {
    if (!A.vis) return;
    g.save(); g.globalCompositeOperation = 'lighter';
    const grd = g.createLinearGradient(A.x, A.y, T.x, T.y);
    grd.addColorStop(0, `rgba(210,225,255,${0.42 * k})`); grd.addColorStop(1, `rgba(210,225,255,${0.12 * k})`);
    g.fillStyle = grd; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(C.x, C.y); g.closePath(); g.fill();
    const r = Math.hypot(B.x - C.x, B.y - C.y) / 2;
    const sg = g.createRadialGradient(T.x, T.y, 0, T.x, T.y, r);
    sg.addColorStop(0, `rgba(235,242,255,${0.55 * k})`); sg.addColorStop(1, 'rgba(235,242,255,0)');
    g.fillStyle = sg; g.beginPath(); g.arc(T.x, T.y, r, 0, Math.PI * 2); g.fill();
    g.restore();
  });
}

// act-2 pictograms: the kit's paper rim fills the gap between head and shoulders at phone size (reads as a blob), so
// build own copies with a dark rim (built once, on first setup, into the per-film props; set fully every frame)
function pictos(ctx) {
  const P = ctx.props;
  if (!P.a2Person) {
    P.a2Person = K.makeCutout('person', { h: 2.4, aspect: 0.72, color: '#9aa0b4', rimColor: '#14161d', glow: 0.16 });
    P.a2Sweat = K.makeCutout('personSweat', { h: 2.4, aspect: 0.72, color: '#9aa0b4', rimColor: '#14161d', glow: 0.16 });
  }
  return P;
}
/** how far to drop a level eye close-up camera so the eye sits at 38 % of the frame height (clear of the caption band) */
const eyeDrop = (dist, fov) => 0.24 * dist * Math.tan(fov * Math.PI / 360);
const yawTo = (from, to) => Math.atan2(to.x - from.x, to.z - from.z);
/** force a few fog '?' glyphs into a shot: [[index, x, y, z, size, alpha]] (kit.world() resets them every frame) */
function placeGlyphs(ctx, list, t) {
  const g = W().fog.glyphs;
  list.forEach(([i, x, y, z, size, a], j) => {
    const G = g[i]; if (!G) return;
    G.s.position.set(x, Math.max(y + Math.sin(t * 0.7 + j * 1.7) * 0.8, MAP.BEYOND_Y + 3 + size / 2), z + Math.sin(t * 0.31 + j) * 1.5);
    G.s.scale.setScalar(size);
    G.s.material.opacity = a * (0.75 + 0.25 * Math.sin(t * 1.1 + j * 2.3));
  });
}
// a light-rimmed speech-bubble tail from the card's bottom edge to the speaker (the panel colour alone vanishes on the wall)
function bubbleTail(g, r, tx, ty) {
  // short, wide tail (≤ 110 px long, 60 px base) from the card's bottom edge toward the speaker's head
  const by = r.y + r.h - 2, bx = clamp(tx, r.x + 90, r.x + r.w - 90);
  const dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy), M = Math.min(L, 110);
  if (M < 8) return;
  const ex = bx + dx / L * M, ey = by + dy / L * M;
  g.save();
  g.beginPath(); g.moveTo(bx - 30, by); g.lineTo(ex, ey); g.lineTo(bx + 30, by); g.closePath(); g.fillStyle = 'rgb(13,15,24)'; g.fill();
  g.beginPath(); g.moveTo(bx - 30, by); g.lineTo(ex, ey); g.lineTo(bx + 30, by);
  g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.stroke();
  g.restore();
}

// a white-gold star glint (L17 "a point of light appears")
function glint(g, h, k, t) {
  if (!h.vis) return;
  const r = 70 * k * (0.92 + 0.08 * Math.sin(t * 9));
  g.save(); g.globalCompositeOperation = 'lighter';
  const rg = g.createRadialGradient(h.x, h.y, 0, h.x, h.y, r);
  rg.addColorStop(0, `rgba(255,250,230,${0.95 * k})`); rg.addColorStop(0.18, `rgba(255,226,160,${0.6 * k})`); rg.addColorStop(1, 'rgba(255,200,120,0)');
  g.fillStyle = rg; g.beginPath(); g.arc(h.x, h.y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = `rgba(255,240,200,${0.55 * k})`; g.lineWidth = 3;
  g.beginPath(); g.moveTo(h.x - r * 1.6, h.y); g.lineTo(h.x + r * 1.6, h.y); g.moveTo(h.x, h.y - r * 1.2); g.lineTo(h.x, h.y + r * 1.2); g.stroke();
  g.restore();
}

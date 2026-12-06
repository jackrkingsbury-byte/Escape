/*
 * src/fn01/kit.js — fn01 "What's Behind the Wall? 4 Theories, Ranked" FOUNDATION. The one module every act imports:
 *
 *   import * as K from './kit.js';
 *
 * GRAPHICS ONLY: every frame is our own render. No game footage, no characters / skins / logos / map art / UI.
 * Beyond the wall there is only fog, glow and a vague dark mass — never a clear landscape (keep it that way).
 *
 * ─── What is here ──────────────────────────────────────────────────────────────────────────────────────────────────
 *   re-exports   THREE; util (clamp, lerp, smooth, ease, hash, noise1, rng); world.js (MAP, heightAt, landDist, moodAt,
 *                MOOD_TABLE); props.js (makeCutout, makeCard, makeTile, makeArrow, arrowPath, makeParticles, dustRing,
 *                dustSift, SIL, TILE_KINDS); hud.js as HUD (chip, tab, theoryCard, meter, title, quoteCard, label, stamp,
 *                pressChip, counter, banner, note, commentIcon, glitch, safeGuides, SAFE, COL, STRIP); direct.js
 *                (hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom); look.js (focusOn,
 *                focusPull, lookFrame); drawHussStamp.
 *   SHOT         spread into every shot def: { set: 'barrier' }
 *   W(ctx)       the built world (world.js buildWorld): W.wall, W.eye, W.fog, W.mass, W.beam, W.cage, W.bracket,
 *                W.section, W.beyond, W.watch, W.towns, W.sun, W.setMood(m), W.setShadowFocus(c, r) …
 *   P(ctx)       the per-film props built in init (initProps): guards, person, personSweat, fish, qmark, water '?',
 *                tiles, cards 1–5, arrows (quest / push / back), dust particle sets (see initProps below)
 *   STORY STATE  world(ctx, t) runs in set.update EVERY frame before shot.update and sets the timeline-driven defaults
 *                (mood day→dusk→night, wall lamps, crack + fall, eye + pupil + scan, dark mass + red lights, beam + shock
 *                push, cage, bracket, glow line, fog parting, hero '?', glyph drift, shader clock). Override anything
 *                in your update AFTER it (e.g. W(ctx).eye.set(1, [0, 0])). Inside a HUSS slow-mo call
 *                K.world(ctx, h.t) again with the warped time so the fog / beam / dust slow down too.
 *                state(ctx, t) → the plain state object world() applies (read it to stay in sync).
 *   HUD (auto)   hudAuto runs in set.update: the status chip (from the beat's `chip`), the theory card slam → shrink →
 *                "N/4" tab, the L12 note and the L17 teaser chip. Shot def `hud: false` hides it all; `hud: { chip:
 *                false, card: false, tab: false, notes: false }` hides parts. Everything else (title, quote cards,
 *                labels, stamps, counters…) is drawn by the shots with the HUD.* helpers inside ctx.fx.draw.
 *   3D → 2D      project(ctx, pos) → handle {x, y, vis} filled at render time with the FINAL camera (after shake /
 *                punch); read it inside an fx.draw closure. label3D(ctx, pos, text, opts) = pinned map label.
 *   CAMERA       cam(ctx, pos, look, fov, roll) · camPath(ctx, keys, u) (Catmull-Rom through [{pos, look, fov}]) ·
 *                FRAMES.* (proven framings, see below) · frame(ctx, name, u, opts) · tremble(ctx, k) · tiltShift(ctx,
 *                target, aperture) · clip(ctx, near, far)
 *   HUSS         huss(ctx, beatId, { double }) → hussBeat result (punch + shake + slow-mo; caption draws HUSS!)
 *   LOOK         renderFrame (export it): look.js post pipeline with the COOL preset (cold, violet-teal, bloom on the
 *                practicals, soft AO, aerial height fog, vignette), per-mood grade from W.mood, fog-layer depth sort.
 *
 * ─── Timeline helpers ──────────────────────────────────────────────────────────────────────────────────────────────
 *   tm(ctx, 'l12_crack' | 'b13' | 'b13.end' | 'h3_hit2-0.04')  cached anchor time · since(ctx, a) · span(ctx, a, b|secs,
 *   t = ctx.t, ease?) → 0..1 · lineBeatAt(ctx, t) · theoryAt(ctx, t) → THEORIES[n] | null (null from b28 on)
 *   ANCHOR TO MARKERS / BEAT IDS, never to the script's seconds (the real audio runs ~0.7 s later from H1 on).
 *
 * ─── World controls (W() = K.W()) — set them in update, AFTER world() has run (it runs in set.update) ──────────────
 *   W().setMood(m)                 0 day · 1 cold dusk · 2 night (or shot def `mood: 'day'|'dusk'|'night'|number`)
 *   W().wall.setLights(fn(i, z) → 0..1 | v, k = 3)   amber lamps along the top (42 lamps, z = W().wall.lightZ[i])
 *   W().wall.setFall(T)            falling section, T = seconds since it starts to tip (0 = intact; slow, chunky blocks)
 *   W().wall.crack.set(reveal, { top, center, intensity })   glowing crack zipping up (part edges stay after the fall)
 *   W().wall.setGlowLine(v)        L03 "the wall lights up as a bright line"
 *   W().eye.set(open 0..1, [px, py] −1..1, intensity)   slit eye on the bay face at MAP.EYE (+ top glow + light pool)
 *   W().eye.scan(target, k, spread = 9)   pale scan cone + spot from the eye to a world point
 *   W().mass.set(center, alpha, [r0, r1, r2], t)       dark mass in the fog + 3 pairs of red lights
 *   W().beam.set({ point, height, ring, k })           white-gold beam deep in the fog (MAP.BEAM) + shock ring
 *   W().fog.shared.uPart.value = (x, z, radius, k)     fog parting · uPush = (x, z, radius, k) shock push
 *   W().fog.hero / glyphs / finalLight                 the '?' sprites and the last-frames light · mist(ctx, k) haze band
 *   W().cage.set(drop 0..1) · W().bracket.set(p 0..1)  H3 bars · L24 wall line closing round the map
 *   sectionOn(ctx) → section { setWater(level 0..1), levelY(level) }   L08–L10 cross-section (clips z > MAP.SECTION_Z)
 *   W().setShadowFocus(center, r)  tighter sun shadow box for close shots (default [5,0,0], 95)
 *
 * ─── Per-film props on ctx.props (initProps; ctx.add() them in the shot; resetProps() neutralises them every frame)
 *   guardL, guardR (rook guards) · person, personSweat · fish1, fish2 · qWater ('?' stamp) — makeCutout API: setPop(k),
 *   face(target|yaw) · cards[0..3] (1 DAM, 2 BIGGER MAP, 3 DANGER, 4 CAGE) + card5 ("5 ?") — makeCard API: flip(k),
 *   shake(a, t), glow(k, color), pulse(k) · tiles[0..11] (NEW? tiles in a 3 × 4 grid east of the gap) — set(k, yTop) ·
 *   questArrows[3] (dotted, curl back) · pushArrows[5] (red, fog side) · backArrows[4] (red, towns → wall) — set(p, a) ·
 *   dustRing / dustSift / dustFall particle sets — dustRing(P, center, k, o) · dustSift(P, box, t, k)
 *
 * Determinism: everything is a pure function of t (timeline markers via ctx.time) — no Math.random, no Date.
 */
import * as THREE from 'three';
import { clamp, lerp, smooth, ease, hash, noise1, rng } from '../lib/util.js';
import { focusOn, focusPull, lookFrame, makeLookRenderFrame } from '../lib/look.js';
import { hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom } from '../direct.js';
import { drawHussStamp, loadCaptionFonts } from '../engine.js';
import { setFrame } from '../real/materials.js';
import { MAP, heightAt, landDist, moodAt, MOOD_TABLE, coastW, coastS } from './world.js';
import { makeCutout, makeCard, makeTile, makeArrow, arrowPath, makeParticles, dustRing, dustSift, SIL, TILE_KINDS } from './props.js';
import * as HUD from './hud.js';

await loadCaptionFonts();   // canvas textures drawn at build time need Luckiest Guy + Nunito Black

export {
  THREE, clamp, lerp, smooth, ease, hash, noise1, rng, focusOn, focusPull, lookFrame,
  hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom, drawHussStamp,
  MAP, heightAt, landDist, moodAt, MOOD_TABLE, coastW, coastS,
  makeCutout, makeCard, makeTile, makeArrow, arrowPath, makeParticles, dustRing, dustSift, SIL, TILE_KINDS, HUD,
};
export const SHOT = { set: 'barrier' };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toV = (p) => (Array.isArray(p) ? V(p[0], p[1], p[2]) : p.clone());

let _W = null;
export function registerWorld(w) { _W = w; }
export const W = () => _W;

// ═════════════════════════════════════════════ timeline helpers ══════════════════════════════════════════════════
/** marker / beat time (cached): tm(ctx, 'l12_crack'), tm(ctx, 'b13'), tm(ctx, 'b13.end') */
const _tcache = new Map();
export function tm(ctx, a) { let v = _tcache.get(a); if (v == null) { v = ctx.time(a); _tcache.set(a, v); } return v; }
/** 0..1 between two anchors (or anchor + seconds), eased with an ease name or fn */
export function span(ctx, a, b, t = ctx.t, e = null) {
  const ta = typeof a === 'number' ? a : tm(ctx, a), tb = typeof b === 'number' ? (b < ta ? ta + b : b) : tm(ctx, b);
  const u = clamp((t - ta) / Math.max(1e-6, tb - ta), 0, 1);
  return e ? (typeof e === 'function' ? e(u) : ease[e](u)) : u;
}
/** seconds since an anchor (negative before) */
export const since = (ctx, a, t = ctx.t) => t - tm(ctx, a);
/** the line beat that "owns" time t (gaps and HUSS beats keep the previous line) */
export function lineBeatAt(ctx, t = ctx.t) {
  let cur = null;
  for (const b of ctx.beats) { if (b.kind !== 'line') continue; if (b.start - 0.12 <= t) cur = b; else break; }
  return cur || ctx.beats.find((b) => b.kind === 'line');
}
export const THEORIES = [
  null,
  { n: 1, name: "IT'S JUST A DAM", marker: 'l07_card' },
  { n: 2, name: 'THE WALL COMES DOWN', marker: 'l11_card' },
  { n: 3, name: 'IT KEEPS SOMETHING OUT', marker: 'l14_card' },
  { n: 4, name: "IT'S WATCHING US", marker: 'l18_card' },
];
export function theoryAt(ctx, t = ctx.t) {
  if (t >= tm(ctx, 'b28') - 0.05) return null;
  let th = null;
  for (let i = 1; i <= 4; i++) if (t >= tm(ctx, THEORIES[i].marker)) th = THEORIES[i];
  return th;
}

// ═════════════════════════════════════════════ story state ═══════════════════════════════════════════════════════
const pulse = (x, a, b, c) => (x < a ? 0 : x < b ? smooth((x - a) / (b - a)) : x < c ? 1 : 0);
export function state(ctx, t = ctx.t) {
  const S = {};
  const m = (a) => tm(ctx, a);
  // mood: day → cold dusk at theory 3 → night at theory 4
  S.mood = smooth((t - m('l14_dusk') + 0.1) / 0.6) + smooth((t - m('l18_night') + 0.1) / 0.6);
  // wall lamps: on; L19 they switch off one by one north → south (screen left → right from the bay); back on for the ending
  const off0 = m('l19_lightsoff') + 0.15, back = m('b28');
  S.lamps = (i, z) => {
    if (t >= back) return smooth((t - back - 0.05 * i / 6) / 0.15);
    if (t < off0) return 1;
    const tOff = off0 + 1.25 * (z - MAP.WALL_Z0) / (MAP.WALL_Z1 - MAP.WALL_Z0);
    return t < tOff ? 1 : (t < tOff + 0.06 ? 0.25 : 0);
  };
  // theory 2: crack zips up, the section tips and falls; whole again from theory 3
  const th3 = m('b15') - 0.05;
  if (t >= m('l12_crack') && t < th3) {
    const fall = t - m('l12_fall');
    S.crack = { reveal: clamp((t - m('l12_crack')) / 0.42, 0, 1), top: fall > 0.1 ? 0 : 1, center: fall > 0.05 ? 0 : 1, intensity: 1 + 0.6 * Math.max(0, 1 - Math.abs(fall) * 3) };
    S.fall = Math.max(0, fall) * 0.9;
  } else { S.crack = null; S.fall = 0; }
  // theory 3: the dark mass slides through the fog, red lights blink then go out one by one (L16)
  const mA = m('l15_mass'), mB = m('b18');
  if (t > mA - 0.1 && t < mB + 0.6) {
    const u = (t - mA) / (mB - mA);
    S.mass = { center: V(86, 0, lerp(-46, 34, u)), alpha: smooth((t - mA) / 0.9) * (1 - smooth((t - mB) / 0.6)), red: [0, 1, 2].map((i) => {
      const on = m('l15_redlights') + 0.28 * i, offT = m('l16_lightsout') + 0.4 * i;
      const blink = 0.55 + 0.45 * Math.max(0, Math.sin(t * (2.1 + i * 0.7) + i * 1.9));
      return t < on ? 0 : t < offT ? smooth((t - on) / 0.12) * blink : Math.max(0, 1 - (t - offT) / 0.1) * blink;
    }) };
  } else S.mass = null;
  S.tremble = pulse(t, m('l15_tremble') - 0.05, m('l15_tremble') + 0.1, m('l15_tremble') + 1.3);
  // L17 / H2: the beam (white-gold), the shock ring and the fog push; gone at theory 4
  const bP = m('l17_point'), bB = m('l17_beam'), h2 = m('h2_hit'), th4 = m('b20') - 0.05;
  if (t > bP && t < th4) {
    S.beam = { point: smooth((t - bP) / 0.35), height: t < bB ? 0 : (t < h2 ? 0.34 * ease.outCubic((t - bB) / (h2 - bB)) : lerp(0.34, 1, ease.outCubic((t - h2) / 0.25))),
      ring: t < h2 ? 0 : clamp((t - h2) / 0.75, 0, 1), k: 1 };
    const pk = t < h2 ? 0 : (t < h2 + 0.3 ? 1 : Math.max(0, 1 - (t - h2 - 0.3) / 0.45));
    S.push = { r: t < h2 ? 0 : 20 + 320 * ease.outCubic(clamp((t - h2) / 0.45, 0, 1)), k: 0.75 * pk };
  } else { S.beam = null; S.push = null; }
  // theory 4: the eye opens (L19), looks left then right, scans the towns, turns down to the pictogram (L21),
  // blinks (L22), and keeps glowing through H3; it closes for the ending
  const eO = m('l19_eyeopen'), eEnd = m('b28');
  if (t > eO && t < eEnd + 0.4) {
    let open = ease.outCubic(clamp((t - eO) / 0.55, 0, 1));
    const bl = t - m('l22_blink'); if (bl > 0 && bl < 0.26) open *= Math.abs(Math.cos(bl / 0.26 * Math.PI));
    if (t > eEnd) open *= 1 - smooth((t - eEnd) / 0.35);
    let px = 0, py = 0;
    const a = t - eO;
    px = a < 0.45 ? 0 : a < 0.85 ? lerp(0, -0.85, ease.inOutSine((a - 0.45) / 0.4)) : a < 1.25 ? -0.85 : a < 1.75 ? lerp(-0.85, 0.85, ease.inOutSine((a - 1.25) / 0.5)) : 0.85;
    const sc0 = m('l19_scan');
    if (t > sc0) { const su = clamp((t - sc0) / 2.0, 0, 1); px = lerp(0.85, -0.6, ease.inOutSine(su)); py = -0.45 * Math.sin(su * Math.PI); }
    if (t > m('l20_topdown')) { px = lerp(px, 0, smooth((t - m('l20_topdown')) / 0.4)); py = lerp(py, -0.2, smooth((t - m('l20_topdown')) / 0.4)); }
    const tu = m('l21_eyeturn');
    if (t > tu - 0.1) { const u = ease.inOutSine(clamp((t - tu) / 0.9, 0, 1)); px = lerp(px, 0.35, u); py = lerp(py, -1.0, u); }
    if (t > m('h3_hit2') - 0.06) { px = 0; py = 0; }
    S.eye = { open, pupil: [px, py], intensity: 1 };
    const su = (t - sc0) / 2.2;
    S.scan = su > 0 && su < 1 ? { target: V(lerp(-6, -30, ease.inOutSine(su)), 0.4, lerp(36, -22, ease.inOutSine(su))), k: Math.sin(Math.PI * su) } : null;
  } else { S.eye = null; S.scan = null; }
  // L03 the wall lights up as a bright line
  S.glowLine = t > m('l03_wallline') - 0.1 && t < m('b05') ? smooth((t - m('l03_wallline')) / 0.35) * (0.75 + 0.25 * Math.sin((t - m('l03_wallline')) * 5)) * (1 - smooth((t - m('b05') + 0.4) / 0.4)) : 0;
  // L24 bracket closing, H3 cage
  S.bracket = t > m('l24_bracket') && t < m('b28') ? ease.inOutCubic(clamp((t - m('l24_bracket')) / 0.55, 0, 1)) : 0;
  const h31 = m('h3_hit1');
  S.cage = t > h31 - 0.2 && t < m('b28') ? clamp((t - (h31 - 0.2)) / 0.32, 0, 1) : 0;
  // L04 "For now": the fog parts a little and closes again
  const fn = m('l04_fornow');
  S.part = t > fn - 0.05 && t < fn + 1.6 ? Math.sin(Math.PI * clamp((t - fn) / 1.5, 0, 1)) * 0.85 : 0;
  // L27 one light switches on deep in the fog in the last frames
  S.finalLight = t > m('l27_light') ? smooth((t - m('l27_light')) / 0.08) : 0;
  // L01 hero '?' glowing through the haze above the wall top (on "behind"), gone at L02
  S.hero = t < m('b03') ? smooth((t - m('l01_qglow')) / 0.3) : 0;
  return S;
}
/** apply the story state (or a shot's tweak of it) to the world. Called by set.update; call again with a warped t. */
export function world(ctx, t = ctx.t, S = state(ctx, t)) {
  const Wd = _W; if (!Wd) return S;
  setFrame({ t });
  _proj.length = 0;
  const forced = ctx.shot && ctx.shot.mood != null ? (typeof ctx.shot.mood === 'string' ? { day: 0, dusk: 1, night: 2 }[ctx.shot.mood] : ctx.shot.mood) : null;
  Wd.setMood(forced ?? S.mood);
  Wd.setShadowFocus([5, 0, 0], 95);
  ctx.renderer.clippingPlanes = _noClip;
  // far clip past the 3000 m beyond-ground so the post fog reaches its cap both on the ground and on the sky at the
  // horizon (fog.sky = 1 uses L = far / 2): no ground / sky step under the fog bank. Shots may narrow it with clip().
  ctx.camera.near = 0.25; ctx.camera.far = 4000;
  Wd.section.root.visible = false;
  Wd.wall.setLights(S.lamps, 3);
  if (S.crack) Wd.wall.crack.set(S.crack.reveal, S.crack); else Wd.wall.crack.set(0);
  Wd.wall.setFall(S.fall);
  if (S.fall > 0) Wd.wall.setLights((i, z) => (z > MAP.SECTION.z0 - 0.5 && z < MAP.SECTION.z1 + 0.5 ? 0 : S.lamps(i, z)), 3);
  Wd.wall.setGlowLine(S.glowLine);
  if (S.eye) Wd.eye.set(S.eye.open, S.eye.pupil, S.eye.intensity); else Wd.eye.set(0);
  if (S.scan) Wd.eye.scan(S.scan.target, S.scan.k); else Wd.eye.scan(V(0, 0, 0), 0);
  if (S.mass) Wd.mass.set(S.mass.center, S.mass.alpha, S.mass.red, t); else Wd.mass.set(V(108, 0, 0), 0, [0, 0, 0], t);
  if (S.beam) Wd.beam.set(S.beam); else Wd.beam.set({});
  const pu = Wd.fog.shared.uPush.value; pu.z = S.push ? S.push.r : 0; pu.w = S.push ? S.push.k : 0;
  const pa = Wd.fog.shared.uPart.value; pa.set(84, 4, 30, S.part);
  resetProps(ctx);
  Wd.cage.set(S.cage);
  Wd.bracket.set(S.bracket);
  Wd.beyond.gridU.uK.value = 1; Wd.beyond.gridU.uFade.value = 20;
  // windows flicker with the tremble (L15)
  if (S.tremble > 0) { const f = 0.35 + 0.65 * (hash(Math.floor(t * 18)) > 0.4 ? 1 : 0.2); for (const mm of Wd.watch.mats) mm.emissiveIntensity *= lerp(1, f, S.tremble); }
  // drifting '?' glyphs + the hero '?'
  for (const g of Wd.fog.glyphs) {
    const z = ((g.z + 120 + t * g.sp) % 240 + 240) % 240 - 120;
    g.s.position.set(g.x, Math.max(g.y + Math.sin(t * 0.5 + g.ph * 6) * 1.2, MAP.BEYOND_Y + 3 + g.size / 2), z);
    g.s.scale.setScalar(g.size);   // shots (placeGlyphs) rescale some glyphs: reset every frame (random access = sequential)
    const cyc = ((t * 0.08 * g.sp + g.ph) % 1);
    g.s.material.opacity = 0.75 * Math.sin(Math.PI * cyc) * (Wd.moodValue > 1.5 ? 0.8 : 1);
  }
  Wd.fog.mist.material.uniforms.uOpacity.value = 0; Wd.fog.mist.visible = false;
  Wd.fog.finalLight.visible = S.finalLight > 0.002; Wd.fog.finalLight.material.opacity = S.finalLight;
  Wd.fog.hero.scale.setScalar(10); Wd.fog.hero.material.color.set('#ffe9a8').multiplyScalar(2.2);
  Wd.fog.hero.material.opacity = S.hero; Wd.fog.hero.visible = S.hero > 0.002;
  Wd.fog.hero.position.set(64, 24 + Math.sin(t * 1.3) * 0.4, 5);
  return S;
}
const _noClip = [];

// ═════════════════════════════════════════════ HUD (auto) ════════════════════════════════════════════════════════
export function hudAuto(ctx, t = ctx.t) {
  const hs = ctx.shot ? ctx.shot.hud : undefined;
  if (hs === false) return;
  const o = typeof hs === 'object' && hs ? hs : {};
  const b = lineBeatAt(ctx, t);
  const chipTxt = b && b.chip ? b.chip : 'FACT';
  // chip pop when its text changes
  let tChange = 0;
  { let prev = null; for (const bb of ctx.beats) { if (bb.kind !== 'line') continue; if (bb.start - 0.12 > t) break; if (bb.chip !== prev) tChange = bb.start - 0.12; prev = bb.chip; } }
  const ck = tChange <= 0.05 ? 1 : clamp((t - tChange) / 0.2, 0, 1);
  const th = theoryAt(ctx, t);
  const lt = th ? t - tm(ctx, th.marker) : null;
  const notes = [];
  if (o.notes !== false) {
    const a12 = Math.max(tm(ctx, 'b13'), tm(ctx, 'l11_card') + HUD.T_CARD), e12 = tm(ctx, 'b13.end') + 0.25;
    if (t > a12 && t < e12) notes.push({ text: 'Infinite = one map that never resets?', k: clamp((t - a12) / 0.25, 0, 1) });
    const a17 = tm(ctx, 'l17_secrets'), e17 = tm(ctx, 'b19.end') + 0.2;
    if (t > a17 && t < e17) notes.push({ text: 'The Wall has a few secrets.', strip: 'EPIC TEASER CAPTION', quote: true, k: clamp((t - a17) / 0.25, 0, 1) });
  }
  ctx.fx.draw((g) => {
    const cw = o.chip !== false ? HUD.chipWidth(g, chipTxt) : 0;
    const tabX = 40 + cw + 14;
    if (th && o.tab !== false && lt >= HUD.T_CARD) HUD.tab(g, { x: tabX, n: th.n, k: clamp((lt - HUD.T_CARD) / 0.18, 0, 1) });
    if (th && o.card !== false && lt < HUD.T_CARD) HUD.theoryCard(g, { n: th.n, name: th.name, lt, tabX, t });
    if (o.chip !== false) HUD.chip(g, { text: chipTxt, k: ck });   // after the card: the slam never covers the chip
    let y = 228;
    for (const n of notes) { y += HUD.note(g, { ...n, x: 40, y }) + 10; }
  });
}

// ═════════════════════════════════════════════ 3D → 2D ═══════════════════════════════════════════════════════════
const _proj = [];
const _pv = new THREE.Vector3();
/** queue a world point for projection with the final camera; read handle.x / .y / .vis inside an fx.draw closure */
export function project(ctx, pos) { const h = { p: toV(pos), x: -9999, y: -9999, vis: false, depth: 0 }; _proj.push(h); return h; }
function projectAll(ctx) {
  const cam = ctx.camera; cam.updateMatrixWorld(true);
  for (const h of _proj) {
    _pv.copy(h.p).applyMatrix4(cam.matrixWorldInverse); h.depth = -_pv.z;
    _pv.copy(h.p).project(cam);
    h.x = (_pv.x * 0.5 + 0.5) * HUD.W; h.y = (-_pv.y * 0.5 + 0.5) * HUD.H; h.vis = h.depth > 0 && Math.abs(_pv.x) < 1.6 && Math.abs(_pv.y) < 1.6;
  }
  _proj.length = 0;
}
/** pinned map label at a world point: { pin, k, dotted, size, color, at (appear anchor/seconds → pop), t } */
export function label3D(ctx, pos, text, o = {}) {
  const h = project(ctx, pos);
  const k = o.k ?? (o.at != null ? clamp((ctx.t - (typeof o.at === 'number' ? o.at : tm(ctx, o.at))) / 0.3, 0, 1) : 1);
  if (k <= 0) return h;
  ctx.fx.draw((g) => { if (h.vis) HUD.label(g, { ...o, x: h.x, y: h.y, text, k, t: ctx.t }); });
  return h;
}

// ═════════════════════════════════════════════ camera ════════════════════════════════════════════════════════════
export function cam(ctx, pos, look, fov = 40, roll = 0) { ctx.cam.set({ pos: toV(pos), look: toV(look), fov, roll }); }
function cr(p0, p1, p2, p3, u) {
  const u2 = u * u, u3 = u2 * u;
  return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
}
/** smooth camera move through keys [{ pos, look, fov, roll }] (≥ 2), u 0..1 (ease it yourself). Returns the spec. */
export function camPath(ctx, keys, u, apply = true) {
  const n = keys.length - 1, x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const K = (j) => keys[clamp(j, 0, n)];
  const lerpV = (k) => { const a = toV(K(i - 1)[k]), b = toV(K(i)[k]), c = toV(K(i + 1)[k]), d = toV(K(i + 2)[k]); return V(cr(a.x, b.x, c.x, d.x, f), cr(a.y, b.y, c.y, d.y, f), cr(a.z, b.z, c.z, d.z, f)); };
  const spec = { pos: lerpV('pos'), look: lerpV('look'), fov: lerp(K(i).fov ?? 40, K(i + 1).fov ?? 40, f), roll: lerp(K(i).roll ?? 0, K(i + 1).roll ?? 0, f) };
  if (apply) ctx.cam.set(spec);
  return spec;
}
/** proven framings (look-dev in dev.js). Each returns { pos, look, fov }; u animates where noted. */
export const FRAMES = {
  /** frame 0: low at the foot of the wall by Wallside Watch looking up the face; u 0..1 rockets up the face */
  lowWall: (u = 0) => ({ pos: V(lerp(35.5, 42.5, u), lerp(0.9, 15.6, ease.inCubic(u)), lerp(-3.5, -1, u)), look: V(48.6, lerp(13.5, 17.5, u), lerp(6.5, 3, u)), fov: lerp(58, 62, u) }),
  /** H1: just cleared the parapet, looking out over the fog */
  overTop: (u = 0) => ({ pos: V(46.6 + 2.4 * u, 16.6, -2), look: V(120, 10.5 - 1.5 * u, 2), fov: 48 }),
  /** L02: top-down of the whole diorama, north up (wall at x 0.80 of the frame, clear of the right 12 %) */
  topDown: (u = 0) => ({ pos: V(12, 300 - 10 * u, 0.01 - 2), look: V(12, 0, -2), fov: 42 }),
  /** L03: pulled back + tilted toward the east: the map is one corner piece, the plane runs on under the fog */
  eastReveal: (u = 1) => ({ pos: V(lerp(12, -52, u), lerp(300, 120, u), lerp(-2, 70, u)), look: V(lerp(12, 62, u), 0, lerp(-2, -4, u)), fov: lerp(42, 44, u) }),
  /** L04: slow push over the top of the wall toward the fog */
  overWall: (u = 0) => ({ pos: V(lerp(24, 38, u), lerp(27, 23, u), lerp(14, 8, u)), look: V(lerp(100, 104, u), 7, lerp(-2, 2, u)), fov: 44 }),
  /** L05 / L06 / L25: flat-on view of a clear stretch of the wall face (z −38, away from Wallside Watch) */
  wallFace: (u = 0) => ({ pos: V(23 - 2 * u, 8.6, -38), look: V(48.6, 8.6, -38), fov: 40 }),
  /** L08–L10 cross-section (call sectionOn(ctx) every frame): side-on diagram, wall left of centre, water to the right */
  section: (u = 0) => ({ pos: V(lerp(51, 52, u), 7.5, MAP.SECTION_Z + 105), look: V(lerp(53, 54, u), 5.5, MAP.SECTION_Z), fov: 30 }),
  /** L10: foot of the wall, bay side */
  wardens: (u = 0) => ({ pos: V(28 - 2 * u, 2.6, 22), look: V(48.4, 6.8, 18), fov: 48 }),
  /** L12: wide aerial from the bay side, three-quarter, the falling section centred */
  aerialBay: (u = 0) => ({ pos: V(lerp(-6, -2, u), lerp(44, 41, u), lerp(34, 30, u)), look: V(52, 5, -16), fov: 38 }),
  /** L12 fly-through the gap and low over the fog: u 0..1 */
  flyGap: (u = 0) => ({ pos: V(lerp(30, 120, u), lerp(9, 11, u), lerp(-16, -14, u)), look: V(lerp(60, 170, u), lerp(7, 5, u), -14), fov: 50 }),
  /** L13: top-down over the new tiles (the gap glowing at the left) */
  tilesTop: (u = 0) => ({ pos: V(78, 82 - 6 * u, -14.01), look: V(78, 0, -14), fov: 44 }),
  /** L15: low on the bay side with Wallside Watch in the foreground looking up at the wall top (the mass behind) */
  lowWatch: (u = 0) => ({ pos: V(14, 2.2, 22), look: V(52, 16, 5), fov: 46 }),
  /** L16/L17: crane up the wall face, u 0..1 (bottom → top) */
  crane: (u = 0) => ({ pos: V(26, lerp(3, 18, u), lerp(14, 8, u)), look: V(60, lerp(9, 17, u), lerp(6, -2, u)), fov: 46 }),
  /** L17: at the top of the wall looking deep into the fog toward the beam */
  beamView: (u = 0) => ({ pos: V(44 + 2 * u, 18, 4), look: V(MAP.BEAM.x, 34 + 20 * u, MAP.BEAM.z), fov: 50 }),
  /** L19: straight-on view of the wall from the bay, the eye centred */
  eyeStraight: (u = 0) => ({ pos: V(lerp(6, 10, u), 8, 4), look: V(48, 8.8, 4), fov: 34 }),
  /** L22: extreme close-up of the eye */
  eyeECU: (u = 0) => ({ pos: V(29 + 1.5 * u, MAP.EYE.y, MAP.EYE.z), look: V(48, MAP.EYE.y, MAP.EYE.z), fov: 34 }),
  /** L21: the pictogram at the foot of the wall, the eye above */
  footEye: (u = 0) => ({ pos: V(27, 2.6, 15), look: V(48, 7.6, 6), fov: 52 }),
  /** L27: drift past the 5th card, up over the wall top and out into the fog, u 0..1 */
  driftOut: (u = 0) => camPathSpec([{ pos: V(22, 8, -38), look: V(48, 9, -38), fov: 42 }, { pos: V(42, 17.5, -37), look: V(70, 13, -34), fov: 46 }, { pos: V(80, 15, -30), look: V(160, 9, -20), fov: 50 }, { pos: V(125, 12, -22), look: V(220, 7, -14), fov: 50 }], u),
};
function camPathSpec(keys, u) { return camPath(null, keys, u, false); }
/** apply a FRAMES preset: frame(ctx, 'topDown', u, { dx, dy, dz, fov }) */
export function frame(ctx, name, u = 0, o = {}) {
  const f = FRAMES[name](u);
  if (o.offset) { f.pos.add(toV(o.offset)); f.look.add(toV(o.offset)); }
  ctx.cam.set({ pos: f.pos, look: f.look, fov: o.fov ?? f.fov, roll: o.roll ?? 0 });
  return f;
}
/** wall tremble / earthquake shake on the current camera (k 0..1) */
export function tremble(ctx, k, seed = 17) { if (k > 0.001) ctx.cam.shake(0.5 * k, ctx.t, seed, 2.2); }
/** tabletop-model depth of field: focus on a world point (miniature feel on aerials) */
export function tiltShift(ctx, target, aperture = 0.9, maxBlur = 10) { focusOn(ctx, toV(target), { aperture, maxBlur }); }
/** near/far clip for this frame (aerials: near 1 avoids z-fight on the slab seams) */
export function clip(ctx, near = 0.5, far = 4000) { ctx.camera.near = near; ctx.camera.far = far; }
/** haze band hugging the wall top on the bay side (frame 0: "its top is lost in haze"), k 0..1 this frame */
export function mist(ctx, k = 0.8) { const m = _W.fog.mist; m.visible = k > 0.002; m.material.uniforms.uOpacity.value = k; }
/** cross-section mode for this frame: the cap + water diagram on, everything in front of the cut removed */
export function sectionOn(ctx) { const Wd = _W; Wd.section.root.visible = true; ctx.renderer.clippingPlanes = [Wd.section.plane]; return Wd.section; }

// ═════════════════════════════════════════════ HUSS ══════════════════════════════════════════════════════════════
/** the HUSS ritual on a HUSS beat (b02 / b19 / b27): punch + impact shake + ramped 0.3 s slow motion; the caption
 *  renderer draws the yellow HUSS! stamp for the HUSS words. Returns hussBeat's result: drive animation with r.t. */
export function huss(ctx, beat, o = {}) { return hussBeat(ctx, ctx.t, { who: null, face: null, beat, double: !!o.double, punch: 0.12, shake: 0.4, ...o }); }

// ═════════════════════════════════════════════ props (built once in init) ═══════════════════════════════════════
export function initProps(ctx) {
  const P = ctx.props;
  P.guardL = makeCutout('guard', { h: 5.2, aspect: 0.62, accent: '#ffe14a' });
  P.guardR = makeCutout('guard', { h: 5.2, aspect: 0.62, accent: '#ffe14a' });
  P.person = makeCutout('person', { h: 2.4, aspect: 0.72 });
  P.personSweat = makeCutout('personSweat', { h: 2.4, aspect: 0.72 });
  P.fish1 = makeCutout('fish', { h: 2.4, aspect: 1.7, rim: false, color: '#ffa53a', accent: '#2a1606', glow: 0.3 });
  P.fish2 = makeCutout('fish', { h: 2.0, aspect: 1.7, rim: false, color: '#ffa53a', accent: '#2a1606', glow: 0.3 });
  P.qWater = makeCutout('qmark', { h: 8, aspect: 0.8, rim: false, glow: 0.6 });
  P.cards = [1, 2, 3, 4].map((n) => makeCard(n));
  P.card5 = makeCard(5, { front: 'five', backLabel: '5 ?' });
  P.tiles = [];
  const r = rng(12);
  for (let i = 0; i < 12; i++) {
    const t = makeTile(TILE_KINDS[i % 4]);
    const row = Math.floor(i / 4), col = i % 4;
    t.root.position.set(69 + row * 8 + (r() - 0.5) * 1.2, 0, -14 + (col - 1.5) * 8.6 + (r() - 0.5) * 1.2);
    t.yaw0 = (r() - 0.5) * 0.12; t.root.rotation.y = t.yaw0;
    t.order = i;
    P.tiles.push(t);
  }
  // L20 dotted arrows: towns → wall, touch, curl back
  P.questArrows = [[-24, -24, -18], [6, 30, 14], [-30, 34, 26]].map(([x, z, zw]) => makeArrow(arrowPath(V(x + 4, 0, z), V(47.2, 0, zw), { curl: 7, bend: 3 }), { color: '#ffffff', dotted: true, width: 1.5, y: 0.9 }));
  // L23 red arrows push at the wall from the fog side; L24 arrows from the towns stop against it
  P.pushArrows = [-40, -18, 4, 26, 46].map((z, i) => makeArrow(arrowPath(V(88, 0, z + (i % 2) * 3), V(53, 0, z), { bend: (i % 2 ? 2 : -2) }), { color: '#ff3a2a', width: 2.4, y: 1.0, head: 3.4 }));
  for (const a of P.pushArrows) a.root.children.forEach((c) => { c.renderOrder = 150; });
  P.backArrows = [[-24, -24, -16], [6, 30, 20], [-30, 34, 30], [-14, 2, 2]].map(([x, z, zw]) => makeArrow(arrowPath(V(x + 3, 0, z), V(46.6, 0, zw), { bend: 2.5 }), { color: '#ff3a2a', width: 2.2, y: 0.9, head: 3.2 }));
  P.dustRing = makeParticles(90, { color: '#cfc6b8', size: 1.4, opacity: 0.6 });
  P.dustSift = makeParticles(160, { color: '#bdb5a8', size: 0.22, opacity: 0.6 });
  P.dustFall = makeParticles(120, { color: '#a9a29a', size: 1.8, opacity: 0.5 });
  return P;
}
export const P = (ctx) => ctx.props;
/** per-frame reset of every per-film prop to its neutral state (props persist across shots: a shot that hides or scales
 *  one would otherwise leak into the next shot, and random access would differ from sequential renders). Runs in world(). */
export function resetProps(ctx) {
  const Pp = ctx.props; if (!Pp || !Pp.cards) return;
  for (const c of [...Pp.cards, Pp.card5]) { c.root.visible = true; c.root.scale.setScalar(1); c.root.rotation.set(0, 0, 0); c.flip(0); c.shake(0, 0); c.glow(0); c.flipG.position.set(0, 0, 0); c.flipG.rotation.z = 0; }
  for (const k of ['guardL', 'guardR', 'person', 'personSweat', 'fish1', 'fish2', 'qWater']) { const o = Pp[k]; o.root.visible = true; o.root.scale.setScalar(1); o.root.rotation.set(0, 0, 0); o.setPop(1); }
  for (const t of Pp.tiles) { t.root.scale.setScalar(1); t.root.rotation.y = t.yaw0; t.set(1, 9); }
  for (const a of [...Pp.questArrows, ...Pp.pushArrows, ...Pp.backArrows]) a.set(1, 1);
}

// ═════════════════════════════════════════════ look ══════════════════════════════════════════════════════════════
export const COOL = {
  exposure: 1.0,
  ao: { radius: 0.9, intensity: 0.7, bias: 0.05, dither: 'ign' },
  bloom: { strength: 0.3, threshold: 0.82, knee: 0.6, radius: 1 },
  grade: { temperature: -0.13, tint: 0.035, saturation: 1.02, bleach: 0.04, contrast: 1.1, pivot: 0.42, blackPoint: 0.012, whitePoint: 1.0,
    lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadowTint: '#203558', shadowAmt: 0.22, highlightTint: '#e2e8ff', highlightAmt: 0.06 },
  fog: { color: '#8e8eaa', density: 0.0045, height: 0, falloff: 0.07, start: 6, max: 0.97, sky: 1, noise: 0.35, noiseScale: 0.02, wind: [0.8, 0, 0.3], glow: 0 },
  ca: 0.0015, vignette: 0.3, grain: 0.028, letterbox: 0, fade: null, fxaa: true, fx: false, dof: null,
};
const MOOD_GRADE = [
  {},
  { grade: { temperature: -0.08, tint: 0.05, saturation: 1.0, shadowTint: '#2a2a5a', shadowAmt: 0.25 }, bloom: { strength: 0.34, threshold: 0.78 }, vignette: 0.34 },
  { grade: { temperature: -0.18, tint: 0.02, saturation: 0.98, contrast: 1.14, shadowTint: '#141f44', shadowAmt: 0.3 }, bloom: { strength: 0.32, threshold: 0.78 }, vignette: 0.4 },
];
export function moodPost(ctx) {
  const Wd = _W; if (!Wd || !Wd.mood) return {};
  const m = Wd.moodValue ?? 0, i = clamp(Math.round(m), 0, 2);
  const o = { fog: { color: '#' + Wd.mood.postFog.getHexString(), density: Wd.mood.postFogD }, exposure: Wd.mood.exposure };
  return { ...MOOD_GRADE[i], ...o, grade: { ...(MOOD_GRADE[i].grade || {}) } };
}
const lookRender = makeLookRenderFrame({ defaults: COOL, msaa: 0 });
const _cp = new THREE.Vector3();
/** export as the shots module's renderFrame: projects queued labels with the final camera, depth-sorts the fog, renders */
export function renderFrame(ctx) {
  projectAll(ctx);
  const Wd = _W;
  if (Wd) {
    ctx.camera.updateMatrixWorld(true);
    _cp.setFromMatrixPosition(ctx.camera.matrixWorld);
    for (const L of Wd.fog.layers) { const d = L.userData.axis === 'y' ? Math.abs(_cp.y - L.userData.v) : Math.abs(_cp.x - L.userData.v); L.renderOrder = 50 + (3000 - d) * 0.005; }
    for (const g of Wd.fog.glyphs) { const d = g.s.position.distanceTo(_cp); g.s.renderOrder = 50 + (3000 - d) * 0.005; g.s.material.opacity *= smooth((d - 12) / 30); }
    for (const b of Wd.mass.blobs) b.s.renderOrder = 50 + (3000 - b.s.position.distanceTo(_cp)) * 0.005;
    for (const l of Wd.mass.lights) l.s.renderOrder = 50.01 + (3000 - l.s.position.distanceTo(_cp)) * 0.005;
    Wd.fog.mist.renderOrder = 49;
    Wd.fog.hero.renderOrder = 50 + (3000 - Wd.fog.hero.position.distanceTo(_cp)) * 0.005 + 1;
    Wd.beam.flare.renderOrder = 50 + (3000 - Wd.beam.root.position.distanceTo(_cp)) * 0.005;
    Wd.beam.core.renderOrder = Wd.beam.halo.renderOrder = 80;
  }
  lookRender(ctx);
}

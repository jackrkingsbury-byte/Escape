/*
 * src/fn02/kit.js — fn02 "Everything new in Fortnite Infinite in 60 seconds" FOUNDATION. The one module every act imports:
 *
 *   import * as K from './kit.js';
 *
 * GRAPHICS ONLY: every frame is our own render. No game footage, no characters / skins / logos / map art / UI. People are
 * the blank `person` pictogram only; an Infinite is the same pictogram glowing white-gold with a small ∞ halo. Nothing
 * beyond the wall but fog and "?" glyphs. "Fortnite Infinite" is always plain text in our own fonts.
 *
 * ─── What is here ──────────────────────────────────────────────────────────────────────────────────────────────────
 *   re-exports   THREE; util (clamp, lerp, smooth, ease, hash, noise1, rng); world.js (MAP, heightAt, landDist, moodAt,
 *                MOOD_TABLE, coastW, coastS, GROUND_FX); props.js (makeCutout, makeCard, makeArrow, arrowPath,
 *                makeParticles, dustRing, dustSift, SIL); objects.js as O (every new 3D prop, attachToCam, PIN_SPOTS…);
 *                hud.js as HUD; direct.js (hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom);
 *                look.js (focusOn, focusPull, lookFrame); drawHussStamp.
 *   SHOT         spread into every shot def: { set: 'barrier' }
 *   W()          the built world (world.js buildWorld): W().wall, W().fog, W().beyond, W().watch, W().towns, W().sun,
 *                W().setMood(m), W().setShadowFocus(c, r), W().fx (GROUND_FX uniforms)
 *   P(ctx)       the per-film props built in init (initProps) — list below
 *   PLACES       ground points (Vector3, y on the terrain) of every fn02 spot: impact, land2, hammer, tower, vaults[2],
 *                chests[6], winN, winS, lake, beach, street*, watch, vaultRoom
 *   STORY STATE  world(ctx, t) runs in set.update EVERY frame before shot.update and sets the timeline defaults
 *                (mood: night for the hook → day for 9…4 → cold dusk from l16_dusk → night from l22_night to the end;
 *                wall lamps on; the L10 glow line; the fog "?" glyphs; GROUND_FX off; every prop neutral). Override
 *                anything in your update AFTER it. Inside a HUSS slow-mo, call K.world(ctx, h.t) again with the warped
 *                time so the fog / glyphs slow down too. state(ctx, t) → the plain state object.
 *   HUD (auto)   hudAuto runs in set.update: the hook title (l01_title → drops on h1_hit), the 9-pip strip (big under the
 *                title in L01, drawn in from l01_pips, moves under the chip during H1; one pip fills per slab landing;
 *                the 9th on l22_pip9 with overshoot + shake), the countdown slab of each slab line (lNN_slab → lands on
 *                lNN_slabland → shrinks into the "#n" tab; L22 glitches + a bolt flashes behind it), the status chip
 *                (beat.chip: FACT on L01–L25, none on L26–L27). Tab + pips hide from b29 (ending).
 *                Shot def `hud: false` hides it all; `hud: { chip, title, pips, slab, tab, slabBolt }: false` parts.
 *                Shot-drawn HUD (quote pills, counters, labels, tags…) goes in ctx.fx.draw AFTER (on top). Notes / tags
 *                in the top-left column start at y ≥ NOTE_Y (272) so they clear the chip + pips.
 *   3D → 2D      project(ctx, pos) → handle {x, y, vis, depth} filled at render time with the FINAL camera (after shake /
 *                punch); read it inside an fx.draw closure. label3D(ctx, pos, text, opts) = pinned map label.
 *   CAMERA       cam(ctx, pos, look, fov, roll) · camPath(ctx, keys, u) (Catmull-Rom) · FRAMES.* (look-dev'd framings,
 *                see dev.js) · frame(ctx, name, u, opts) · tremble(ctx, k) · tiltShift(ctx, target, aperture) ·
 *                clip(ctx, near, far) · interior(ctx) (vault room: sun + post fog off) · rayPoint(camSpec, sx, sy, dist)
 *                → world point under a frame position (entry points for comets, bolts…)
 *   HUSS         huss(ctx, 'b03' | 'b19' | 'b27', { double }) → hussBeat result (punch + shake + 0.3 s slow-mo; the caption
 *                draws the yellow HUSS! stamp). Drive animation with r.t (warped time).
 *   LOOK         renderFrame (export it): look.js post with the COOL preset + per-mood grade, fog depth sort.
 *
 * ─── Timeline helpers ──────────────────────────────────────────────────────────────────────────────────────────────
 *   tm(ctx, 'l08_pins' | 'b13' | 'b13.end' | 'h3_hit2-0.04')  cached anchor time · since(ctx, a) · span(ctx, a, b|secs,
 *   t = ctx.t, ease?) → 0..1 · lineBeatAt(ctx, t) · SLABS(ctx) → [{ n, name, line, beat, slam, land, fill }] · slabAt(ctx, t)
 *   slabFree(ctx, t) → 0..1 (0 while any slab covers the top 22 %: duck top-zone graphics with it) ·
 *   slabClear(ctx, 'L03') → when that line's slab has shrunk into its tab (top 22 % free again; until then keep upper-third
 *   graphics below y 440 or hold them: span(ctx, Math.max(tm(ctx, 'l03_counter'), slabClear(ctx, 'L03')), 0.2))
 *   ANCHOR TO MARKERS / BEAT IDS, never to the script's seconds.
 *
 * ─── Motion helpers ────────────────────────────────────────────────────────────────────────────────────────────────
 *   cometPos(from, to, u) → Vector3 (straight fall, accelerating: u 0..1)  ·  cometFall(ctx, P.comet, { from, to, t0, t1,
 *     t, colH, ringSpeed = 70, ringMax = 160, camPos }) → { hit, k } drives head → impact → column + flash + ring
 *   crowdPour(dots, u, t, { count = 4000 })     L03: dots pour in from the 4 edges and fill the land (u 0..1)
 *   matchDots(dots, { count = 40, groups: [{ c: [x, z], r, n }], t, seed, from = 0 })   ~40 dots wandering inside circles;
 *     assign each dot to the nearest group when groups change (pass `prev` groups + `mix` 0..1 to slide between layouts)
 *   stormPinch(u, { c = [x, z], r, sep = 14, r2 }) → stormSplit.set args (one circle → peanut → two circles N and S)
 *   ringAt(ctx, a, t, speed) → radius of a shock ring started at anchor a (m)
 *
 * ─── Per-film props (P(ctx) = ctx.props; ctx.add(x.root) in the shot; resetProps neutralises them every frame) ─────
 *   comet, comet2 · dots (4000) · padlock (L02 big) · slab1 (3D slab "1" / "? ? ? ? ?") · eight (infinity8, + .mirror) ·
 *   ripple · locker · pins (pins14) · storm (stormSplit) · trophies[2] · infinite (+ halo), infinite2 · loadout ·
 *   shield · scorch · chests[6] · vaults[2] · tower · vaultRoom · povBlaster (long) · handBlaster (short) · person ·
 *   hammer · dome · bolts[2] · cards9[9] (index 0 = card 9 … 8 = card 1) · dustRing particles
 *
 * Determinism: everything is a pure function of t (timeline markers via ctx.time) — no Math.random, no Date.
 */
import * as THREE from 'three';
import { clamp, lerp, smooth, ease, hash, noise1, rng } from '../lib/util.js';
import { focusOn, focusPull, lookFrame, makeLookRenderFrame } from '../lib/look.js';
import { hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom } from '../direct.js';
import { drawHussStamp, loadCaptionFonts } from '../engine.js';
import { setFrame } from '../real/materials.js';
import { MAP, heightAt, landDist, moodAt, MOOD_TABLE, coastW, coastS, GROUND_FX, groundFXOff } from './world.js';
import { makeCutout, makeCard, makeArrow, arrowPath, makeParticles, dustRing, dustSift, SIL } from './props.js';
import * as O from './objects.js';
import * as HUD from './hud.js';

await loadCaptionFonts();   // canvas textures drawn at build time need Luckiest Guy + Nunito Black

export {
  THREE, clamp, lerp, smooth, ease, hash, noise1, rng, focusOn, focusPull, lookFrame,
  hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom, drawHussStamp,
  MAP, heightAt, landDist, moodAt, MOOD_TABLE, coastW, coastS, GROUND_FX,
  makeCutout, makeCard, makeArrow, arrowPath, makeParticles, dustRing, dustSift, SIL, O, HUD,
};
export const SHOT = { set: 'barrier' };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toV = (p) => (Array.isArray(p) ? V(p[0], p[1], p[2]) : p.clone());
export const NOTE_Y = 272;
const gy = (x, z) => Math.max(heightAt(x, z), MAP.SEA_Y);
const G = (xz, dy = 0) => V(xz[0], gy(xz[0], xz[1]) + dy, xz[1]);
const SP = MAP.SPOTS;
export const PLACES = {
  impact: G(SP.IMPACT), land2: G(SP.LAND2), hammer: G(SP.HAMMER), tower: G(SP.TOWER),
  vaults: SP.VAULTS.map((p) => G(p)), chests: SP.CHESTS.map((p) => G(p)),
  winN: G(SP.WIN_N), winS: G(SP.WIN_S),
  lake: V(MAP.LAKE[0], MAP.SEA_Y, MAP.LAKE[1]), beach: G(SP.BEACH),
  streetStart: V(MAP.STREET.x, MAP.LAND_Y + 0.1, MAP.STREET.z1 - 1.5), streetEnd: V(MAP.STREET.x, MAP.LAND_Y + 0.1, MAP.STREET.z0 + 1),
  streetPerson: V(MAP.STREET.x, MAP.LAND_Y + 0.1, 29.0),
  watch: MAP.WATCH.clone(), bay: MAP.BAY.clone(),
  vaultRoom: V(-250, 0.3, 250),
};
// vault doors face their framing cameras: yaw (radians about +Y; the door looks along its local +Z)
export const VAULT_YAW = [-0.40, -2.3];

let _W = null;
export function registerWorld(w) { _W = w; }
export const W = () => _W;

// ═════════════════════════════════════════════ timeline helpers ══════════════════════════════════════════════════
const _tcache = new Map();
export function tm(ctx, a) { let v = _tcache.get(a); if (v == null) { v = ctx.time(a); _tcache.set(a, v); } return v; }
export function span(ctx, a, b, t = ctx.t, e = null) {
  const ta = typeof a === 'number' ? a : tm(ctx, a), tb = typeof b === 'number' ? (b < ta ? ta + b : b) : tm(ctx, b);
  const u = clamp((t - ta) / Math.max(1e-6, tb - ta), 0, 1);
  return e ? (typeof e === 'function' ? e(u) : ease[e](u)) : u;
}
export const since = (ctx, a, t = ctx.t) => t - tm(ctx, a);
export function lineBeatAt(ctx, t = ctx.t) {
  let cur = null;
  for (const b of ctx.beats) { if (b.kind !== 'line') continue; if (b.start - 0.12 <= t) cur = b; else break; }
  return cur || ctx.beats.find((b) => b.kind === 'line');
}
let _slabs = null;
const SLAM_LEAD = { L07: 0.15 };
/** the 9 countdown slabs from the timeline: [{ n, name, line: 'L03', beat: 'b04', slam, land, fill }] in time order */
export function SLABS(ctx) {
  if (_slabs) return _slabs;
  _slabs = ctx.beats.filter((b) => b.slab).map((b) => {
    const id = b.line.toLowerCase();
    // L07: a short 0.15 s lead-in (slams on the cut, not over the L06 infinity-sign payoff)
    const late = SLAM_LEAD[b.line] != null ? b.start - SLAM_LEAD[b.line] : null;
    const slam = late ?? tm(ctx, `${id}_slab`), land = late != null ? late + HUD.T_SLAM : tm(ctx, `${id}_slabland`);
    return { n: b.slab.n, name: b.slab.name, line: b.line, beat: b.id, slam, land, fill: b.slab.n === 1 ? tm(ctx, 'l22_pip9') : land };
  });
  return _slabs;
}
/** the time a line's slab has shrunk into its tab (top 22 % free again): slabClear(ctx, 'L03'); null if no slab */
export function slabClear(ctx, line) { const s = SLABS(ctx).find((x) => x.line === line); return s ? s.slam + HUD.T_SLAB : null; }
/** 1 when no countdown slab covers the top 22 % at t, 0 while one is slamming / holding (0.1 s ramps): multiply the k of
 *  any shot graphic in y < 440 by it so it ducks out of the way of the next line's slab (it slams 0.36 s BEFORE its line) */
export function slabFree(ctx, t = ctx.t) {
  let f = 1;
  for (const s of SLABS(ctx)) { const a = s.slam - 0.1, b = s.slam + HUD.T_SLAB_HOLD + 0.1; if (t > a && t < b) f = Math.min(f, Math.max(smooth((s.slam - t) / 0.1), smooth((t - b + 0.1) / 0.1))); }
  return f;
}
/** the latest slab whose slam has started at t (null before the first) */
export function slabAt(ctx, t = ctx.t) { let s = null; for (const x of SLABS(ctx)) if (t >= x.slam) s = x; return s; }

// ═════════════════════════════════════════════ story state ═══════════════════════════════════════════════════════
export function state(ctx, t = ctx.t) {
  const S = {};
  const m = (a) => tm(ctx, a);
  // hook at night (frame 0 = the loop point) → hard cut to day for 9…4 → cold dusk slides in on L16 → hard cut to night on L22
  if (t < m('l03_day') - 0.001) S.mood = 2;
  else if (t < m('l16_dusk')) S.mood = 0;
  else if (t < m('l22_night') - 0.001) S.mood = smooth((t - m('l16_dusk')) / 0.9);
  else S.mood = 2;
  S.lamps = 1;
  // L10 the wall lights up as a bright line
  const wl = m('l10_wallline');
  S.glowLine = t > wl - 0.1 && t < m('b12') ? smooth((t - wl) / 0.35) * (0.8 + 0.2 * Math.sin((t - wl) * 5)) * (1 - smooth((t - m('b12') + 0.4) / 0.4)) : 0;
  return S;
}
export function world(ctx, t = ctx.t, S = state(ctx, t)) {
  const Wd = _W; if (!Wd) return S;
  setFrame({ t });
  _proj.length = 0;
  const forced = ctx.shot && ctx.shot.mood != null ? (typeof ctx.shot.mood === 'string' ? { day: 0, dusk: 1, night: 2 }[ctx.shot.mood] : ctx.shot.mood) : null;
  Wd.setMood(forced ?? S.mood);
  Wd.setShadowFocus([5, 0, 0], 95);
  ctx.renderer.clippingPlanes = _noClip;
  ctx.camera.near = 0.25; ctx.camera.far = 4000;
  Wd.wall.setLights(S.lamps, 3);
  Wd.wall.crack.set(0); Wd.wall.setFall(0);
  Wd.wall.setGlowLine(S.glowLine);
  Wd.beyond.gridU.uK.value = 1; Wd.beyond.gridU.uFade.value = 20;
  groundFXOff();
  resetProps(ctx);
  for (const g of Wd.fog.glyphs) {
    const z = ((g.z + 120 + t * g.sp) % 240 + 240) % 240 - 120;
    g.s.position.set(g.x, Math.max(g.y + Math.sin(t * 0.5 + g.ph * 6) * 1.2, MAP.BEYOND_Y + 3 + g.size / 2), z);
    g.s.scale.setScalar(g.size);
    const cyc = ((t * 0.08 * g.sp + g.ph) % 1);
    g.s.material.opacity = 0.75 * Math.sin(Math.PI * cyc) * (Wd.moodValue > 1.5 ? 0.8 : 1);
  }
  Wd.fog.mist.material.uniforms.uOpacity.value = 0; Wd.fog.mist.visible = false;
  Wd.fog.finalLight.visible = false; Wd.fog.hero.visible = false; Wd.fog.hero.material.opacity = 0;
  for (const l of Wd.shotLights) { l.intensity = 0; l.position.set(0, -500, 0); }
  Wd.towns.road.material.emissive.setRGB(0, 0, 0); Wd.towns.road.material.emissiveIntensity = 1;
  GROUND_FX.uRingW.value = 1.1;
  return S;
}
/** per-shot accent light i (0..3): an unshadowed point light at pos (zeroed by world() every frame) */
export function shotLight(ctx, i, pos, { color = '#ffffff', intensity = 20, distance = 30, decay = 1.4 } = {}) {
  const l = _W && _W.shotLights[i]; if (!l) return;
  l.position.copy(toV(pos)); l.color.set(color); l.intensity = intensity; l.distance = distance; l.decay = decay;
}
const _noClip = [];

// ═════════════════════════════════════════════ HUD (auto) ════════════════════════════════════════════════════════
// L01: big pips under the 3-line title · L02: the title shrinks + rises, the pips sit beside the chip · H1 on: small under the chip
const PIP_SMALL = { x: 40, y: 228, w: 300 }, PIP_BIG = { x: HUD.CX - 330, y: 640, w: 660 }, PIP_MID = { x: 222, y: 172, w: 330 };
export function pipLayout(ctx, t = ctx.t) {
  const m = ease.inOutCubic(span(ctx, 'b02-0.12', 0.4, t)), u = ease.inOutCubic(span(ctx, 'h1_hit', 0.45, t));
  const ax = lerp(PIP_BIG.x, PIP_MID.x, m), ay = lerp(PIP_BIG.y, PIP_MID.y, m), aw = lerp(PIP_BIG.w, PIP_MID.w, m);
  return { x: lerp(ax, PIP_SMALL.x, u), y: lerp(ay, PIP_SMALL.y, u), w: lerp(aw, PIP_SMALL.w, u), big: m < 0.5 && u < 0.5 };
}
/** the hook title's L02 state: shrinks to 58 % and rises so the slab "1 / ? ? ? ? ?" is the dominant read */
export function titleLayout(ctx, t = ctx.t) { const m = ease.inOutCubic(span(ctx, 'b02-0.12', 0.4, t)); return { s: lerp(1, 0.58, m), y: lerp(318, 236, m) }; }
let _hudTop = null;
/** BASE layer (queued in set.update, under the shot's graphics): hook title, pips, "#n" tab, the L22 bolt.
 *  The TOP layer (countdown slab + status chip) is queued by hudAutoTop(ctx) AFTER the shot's own graphics (shots.js
 *  wraps every shot's update) so no shot graphic can ever cover a slab. */
export function hudAuto(ctx, t = ctx.t) {
  _hudTop = null;
  const hs = ctx.shot ? ctx.shot.hud : undefined;
  if (hs === false) return;
  const o = typeof hs === 'object' && hs ? hs : {};
  const b = lineBeatAt(ctx, t);
  const chipTxt = b && b.chip ? b.chip : null;
  let tChange = 0;
  { let prev = null; for (const bb of ctx.beats) { if (bb.kind !== 'line') continue; if (bb.start - 0.12 > t) break; if (bb.chip !== prev) tChange = bb.start - 0.12; prev = bb.chip; } }
  const ck = tChange <= 0.05 ? 1 : clamp((t - tChange) / 0.2, 0, 1);
  const ending = t >= tm(ctx, 'b29') - 0.12;
  const sl = slabAt(ctx, t);
  const slabs = SLABS(ctx);
  const fills = slabs.map((x) => (t >= x.fill ? t - x.fill : null));
  const pl = pipLayout(ctx, t), tl = titleLayout(ctx, t);
  const drawIn = span(ctx, 'l01_pips', 0.7, t, 'outCubic');
  const titleK = t >= tm(ctx, 'l01_title') ? 1 : 0, drop = span(ctx, 'h1_hit', 0.22, t, 'inQuad');
  const boltT = since(ctx, 'l22_bolt', t);
  const tabXOf = (g) => 40 + ((chipTxt && o.chip !== false ? HUD.chipWidth(g, chipTxt) : 0) || HUD.chipWidth(g, 'FACT')) + 14;
  const lt = sl ? t - sl.slam : null;
  ctx.fx.draw((g) => {
    if (o.title !== false && titleK > 0 && drop < 1) HUD.hookTitle(g, { k: titleK, drop, y: tl.y, s: tl.s });
    const tabX = tabXOf(g);
    let tabW = 0;
    if (sl && !ending && o.tab !== false && lt >= HUD.T_SLAB) tabW = HUD.tab(g, { x: tabX, n: sl.n, k: clamp((lt - HUD.T_SLAB) / 0.18, 0, 1) });
    if (!ending && o.pips !== false) HUD.pips(g, { x: pl.x, y: pl.y, w: pl.big ? pl.w : Math.max(pl.w, tabX - 40 + (tabW || 70)), fills, draw: drawIn, over: since(ctx, 'l22_pip9', t), t, big: pl.big });
    if (sl && sl.n === 1 && o.slabBolt !== false && boltT >= 0 && boltT < 0.1) {   // a bolt flashes behind the L22 slab (3 frames)
      HUD.bolt2D(g, { x0: 160, y0: -20, x1: 300, y1: 470, seed: 5, k: 1, width: 12 });
      HUD.bolt2D(g, { x0: 900, y0: -20, x1: 760, y1: 430, seed: 9, k: 0.85, width: 10 });
    }
  });
  _hudTop = (g) => {
    const tabX = tabXOf(g);
    if (sl && o.slab !== false && lt < HUD.T_SLAB) {
      const gl = sl.n === 1 ? clamp(1 - Math.abs(since(ctx, 'l22_glitch', t) - 0.08) / 0.2, 0, 1) : 0;
      HUD.slab(g, { n: sl.n, name: sl.name, lt, tabX, t, glitch: gl });
    }
    if (chipTxt && o.chip !== false) HUD.chip(g, { text: chipTxt, k: ck });   // after the slab: the slam never covers the chip
  };
}
/** TOP layer: queue the countdown slab + chip after everything the shot drew (called by the shots.js wrapper) */
export function hudAutoTop(ctx) { const f = _hudTop; _hudTop = null; if (f) ctx.fx.draw(f); }

// ═════════════════════════════════════════════ 3D → 2D ═══════════════════════════════════════════════════════════
const _proj = [];
const _pv = new THREE.Vector3();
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
export function camPath(ctx, keys, u, apply = true) {
  const n = keys.length - 1, x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const K = (j) => keys[clamp(j, 0, n)];
  const lerpV = (k) => { const a = toV(K(i - 1)[k]), b = toV(K(i)[k]), c = toV(K(i + 1)[k]), d = toV(K(i + 2)[k]); return V(cr(a.x, b.x, c.x, d.x, f), cr(a.y, b.y, c.y, d.y, f), cr(a.z, b.z, c.z, d.z, f)); };
  const spec = { pos: lerpV('pos'), look: lerpV('look'), fov: lerp(K(i).fov ?? 40, K(i + 1).fov ?? 40, f), roll: lerp(K(i).roll ?? 0, K(i + 1).roll ?? 0, f) };
  if (apply && ctx) ctx.cam.set(spec);
  return spec;
}
const L = PLACES;
/** look-dev'd framings (dev.js). Each returns { pos, look, fov } (u animates where noted; o = per-frame options) */
export const FRAMES = {
  /** frame 0 / L01: high three-quarter aerial from the SW corner of the sea looking NE: the whole diorama, the wall + fog
   *  top right. u 0..1 = the 8 % push-in over L01. */
  impactWide: (u = 0) => { const k = 1 - 0.08 * u; const c = V(10, 0, -4); return { pos: c.clone().add(V(-104, 132, 118).multiplyScalar(k)), look: c.clone().add(V(4, 0, -6)), fov: 40 }; },
  /** L02 / H1 / L26 / L27: flat-on to a clear stretch of the wall face (z −38, away from Wallside Watch) */
  wallFace: (u = 0) => ({ pos: V(23 - 2 * u, 8.6, -38), look: V(48.6, 8.6, -38), fov: 40 }),
  /** L03 / L08 / L09 / L14 / L15: top-down of the whole diorama, north up (wall at ~x 0.8 of the frame, clear of the right 12 %) */
  topDown: (u = 0) => ({ pos: V(10, 300 - 10 * u, 0.01 - 2), look: V(10, 0, -2), fov: 42 }),
  /** L10: pulled back + tilted toward the east (u 0..1 from topDown): the map is one corner piece, ground runs on under fog */
  eastReveal: (u = 1) => camPath(null, [
    { pos: V(8, 345, 0.01), look: V(8, 0, 0), fov: 42 }, { pos: V(-14, 290, 70), look: V(36, 0, -6), fov: 44 },
    { pos: V(-90, 185, 130), look: V(90, 0, -22), fov: 46 }, { pos: V(-112, 165, 146), look: V(104, 0, -26), fov: 46 }], u, false),
  /** L04–L06: low over the lake looking at its middle; the infinity8 stands on the water (upper half of the frame) */
  lakeHero: (u = 0) => ({ pos: V(L.lake.x + 1.2 - 1.4 * u, 2.3, L.lake.z + 19 - 2.2 * u), look: V(L.lake.x + 0.4, 4.6, L.lake.z), fov: 44 }),
  /** L07: side-on along the west beach, the sea behind (camera on the land looking west) */
  beachSide: (u = 0) => ({ pos: V(L.beach.x + 16, 3.0, L.beach.z + 0.5 - 0.6 * u), look: V(L.beach.x - 1, 2.0, L.beach.z + 0.3), fov: 38 }),
  /** L11–L12: eye height in the SE town's main street walking north (u 0..1 = start → ~7 m on); bob added by o.t */
  streetPOV: (u = 0, t = 0) => { const z = lerp(L.streetStart.z, L.streetStart.z - 7, u), bob = 0.035 * Math.sin(t * 2 * Math.PI * 1.8);
    return { pos: V(MAP.STREET.x + 0.25 * Math.sin(t * Math.PI * 1.8) * 0.2, 1.05 + bob, z), look: V(MAP.STREET.x, 0.95 + bob * 0.5, z - 12), fov: 62 }; },
  /** L13: 4 m behind + above the person cut-out (PLACES.streetPerson) in the same street */
  shoulder: (u = 0) => ({ pos: V(MAP.STREET.x + 0.9, 2.5 - 0.1 * u, L.streetPerson.z + 4.2 + 0.6 * (1 - u)), look: V(MAP.STREET.x - 0.2, 1.25, L.streetPerson.z - 6), fov: 50 }),
  /** L17 / H2: wide aerial from the bay side, three-quarter, looking at the NW town (LAND2) */
  aerialBay: (u = 0) => ({ pos: V(lerp(18, 14, u), lerp(46, 42, u), lerp(26, 22, u)), look: V(L.land2.x - 2, 0, L.land2.z - 2), fov: 40 }),
  /** L19: top-down, rising, following the shock ring outward from LAND2 (R = ring radius, dir = [x, z] heading) */
  ringChase: (u = 0, R = 0, dir = [0.55, -0.83]) => { const c = L.land2; const d = Math.hypot(dir[0], dir[1]); const fx = dir[0] / d, fz = dir[1] / d;
    const ax = c.x + fx * R * 0.55, az = c.z + fz * R * 0.55; return { pos: V(ax - fx * 8, lerp(62, 112, u), az - fz * 8 + 0.01), look: V(ax + fx * 4, 0, az + fz * 4), fov: 48 }; },
  /** L20: low angle: the tower on the left third, an open vault door (vaults[0]) on the right third */
  towerLow: (u = 0) => ({ pos: V(4 + 0.6 * u, 2.2, -20 - 1.6 * u), look: V(8.4, 4.2, -34.3), fov: 50 }),
  /** L23–L25: low angle on the hammer on its rise in the middle of the map, the wall far behind (east). u = slow push */
  hammerHero: (u = 0) => { const h = L.hammer; return { pos: V(h.x - 9.5 + 2.2 * u, h.y + 1.1, h.z + 2.6 - 0.5 * u), look: V(h.x + 2, h.y + 3.4, h.z - 0.4), fov: 44 }; },
  /** L21: inside the vault room, facing the 3 pedestals (call interior(ctx) in the shot) */
  vaultRoom: (u = 0) => { const c = L.vaultRoom; return { pos: V(c.x + 0.7 - 1.2 * u, c.y + 2.4, c.z + 5.5 - 1.6 * u), look: V(c.x, c.y + 0.75, c.z - 2.0), fov: 58 }; },
  /** L16: close three-quarter view of the south winner (WIN_S) */
  winnerClose: (u = 0) => { const w = L.winS; return { pos: V(w.x + 4.2 - 0.6 * u, w.y + 2.0, w.z + 5.2 - 0.6 * u), look: V(w.x + 0.4, w.y + 2.2, w.z), fov: 42 }; },
  /** L18: close on the landed Infinite at LAND2 */
  landClose: (u = 0) => { const w = L.land2; return { pos: V(w.x + 4.6 - 0.8 * u, w.y + 2.3, w.z + 6.0 - 0.8 * u), look: V(w.x + 0.2, w.y + 2.5, w.z), fov: 44 }; },
};
export function frame(ctx, name, u = 0, o = {}) {
  const f = FRAMES[name](u, o.t ?? ctx.t);
  if (o.offset) { f.pos.add(toV(o.offset)); f.look.add(toV(o.offset)); }
  ctx.cam.set({ pos: f.pos, look: f.look, fov: o.fov ?? f.fov, roll: o.roll ?? 0 });
  return f;
}
/** the world point `dist` m along the ray through frame point (sx, sy) (0..1 from top-left; sy < 0 = above the frame)
 *  of a camera spec { pos, look, fov, roll } — e.g. where a comet should enter: rayPoint(f, 0.55, -0.08, 60) */
const _rc = new THREE.PerspectiveCamera(40, 9 / 16, 0.1, 5000);
export function rayPoint(camSpec, sx, sy, dist) {
  _rc.fov = camSpec.fov ?? 40; _rc.position.copy(toV(camSpec.pos)); _rc.up.set(0, 1, 0); _rc.lookAt(toV(camSpec.look));
  if (camSpec.roll) _rc.rotateZ(camSpec.roll);
  _rc.updateProjectionMatrix(); _rc.updateMatrixWorld(true);
  const p = V(sx * 2 - 1, -(sy * 2 - 1), 0.5).unproject(_rc);
  return p.sub(_rc.position).normalize().multiplyScalar(dist).add(_rc.position);
}
export function tremble(ctx, k, seed = 17) { if (k > 0.001) ctx.cam.shake(0.5 * k, ctx.t, seed, 2.2); }
export function tiltShift(ctx, target, aperture = 0.9, maxBlur = 10) { focusOn(ctx, toV(target), { aperture, maxBlur }); }
export function clip(ctx, near = 0.5, far = 4000) { ctx.camera.near = near; ctx.camera.far = far; }
/** inside the closed vault room: no sun, low sky fill, no aerial fog, its own lights only */
export function interior(ctx) {
  const Wd = _W; Wd.sun.intensity = 0; Wd.hemi.intensity = 0.12; Wd.fill.intensity = 0;
  lookFrame(ctx, { fog: { density: 0.0001 }, ao: { intensity: 0.5 } });
  clip(ctx, 0.1, 60);
}

// ═════════════════════════════════════════════ HUSS ══════════════════════════════════════════════════════════════
export function huss(ctx, beat, o = {}) { return hussBeat(ctx, ctx.t, { who: null, face: null, beat, double: !!o.double, punch: 0.12, shake: 0.4, ...o }); }

// ═════════════════════════════════════════════ motion helpers ═══════════════════════════════════════════════════
/** straight accelerating fall from → to, u 0..1 */
export function cometPos(from, to, u) { return toV(from).lerp(toV(to), ease.inQuad(clamp(u, 0, 1))); }
/** drive a comet prop: the head falls from → to between t0 and t1 (anchors or seconds), then column + flash + ring.
 *  Returns { hit: seconds since impact (< 0 before), ring: radius } */
export function cometFall(ctx, C, { from, to, t0, t1, t = ctx.t, colH = 420, ringSpeed = 70, ringMax = 170, ringFade = 0.6, column = 1, camPos = null, trail = 30 } = {}) {
  const a = typeof t0 === 'number' ? t0 : tm(ctx, t0), b = typeof t1 === 'number' ? t1 : tm(ctx, t1);
  const T = toV(to), F = toV(from);
  const hit = t - b;
  let head = null, k = 0;
  if (t >= a && hit < 0) { const u = (t - a) / Math.max(1e-3, b - a); head = cometPos(F, T, u); k = smooth(u * 6); }
  const R = hit >= 0 ? Math.min(ringMax, ringSpeed * Math.pow(hit, 0.8) + 2) : null;
  const rk = hit >= 0 ? (R >= ringMax ? Math.max(0, 1 - (hit - ringMax / ringSpeed) / ringFade) : 1) * (1 - smooth((hit - 2.2) / 1.2)) : 0;
  const col = hit >= 0 ? column * (hit < 0.12 ? 1.6 - hit * 5 : Math.max(0.35, 1 - hit * 0.25)) : 0;
  C.set({ head, dir: V().subVectors(T, F), trail, k, at: hit >= 0 ? T : null, column: col, colH, flash: hit >= 0 ? Math.max(0, 1 - hit / 0.35) : 0, ring: R, ringK: rk, camPos });
  return { hit, ring: R ?? 0 };
}
/** radius (m) of a shock ring started at anchor a, growing at `speed` m/s (eases out) */
export function ringAt(ctx, a, t = ctx.t, speed = 26, max = 80) { const d = t - (typeof a === 'number' ? a : tm(ctx, a)); return d < 0 ? 0 : Math.min(max, speed * d * (1 - Math.min(0.35, d * 0.05))); }
/** L03: dots pour in from all 4 edges and fill the land (u 0..1) */
const _land = (() => { const r = rng(777), pts = []; let k = 0; while (pts.length < 4000 && k < 60000) { k++; const x = lerp(-46, 47, r()), z = lerp(-66, 60, r()); if (landDist(x, z) > 0.6 && heightAt(x, z) > -0.1) pts.push([x, z, r(), r()]); } return pts; })();
export function crowdPour(dots, u, t, { count = 4000 } = {}) {
  const n = Math.min(count, dots.n, _land.length);
  for (let i = 0; i < n; i++) {
    const [x, z, a, b] = _land[i];
    const side = Math.floor(a * 4), s0 = lerp(0, 0.55, b);                       // start delay
    const edge = side === 0 ? [x, -95] : side === 1 ? [x, 92] : side === 2 ? [-85, z] : [70, z];
    const p = ease.outCubic(clamp((u - s0) / 0.45, 0, 1));
    const wob = (1 - p) * 1.2;
    const px = lerp(edge[0], x, p) + Math.sin(t * 3 + i) * wob, pz = lerp(edge[1], z, p) + Math.cos(t * 2.6 + i * 1.3) * wob;
    if (p <= 0) { dots.place(i, edge[0], edge[1], 0.001); continue; }
    dots.place(i, px, pz, 1.25, 0.12 * Math.abs(Math.sin(t * 9 + i)) * (1 - p));
  }
  dots.commit(n);
}
/** ~40 match dots wandering inside safe circles. groups: [{ c: [x, z], r, n? }]; prev + mix slide from another layout;
 *  winners: [i…] dot indices kept (others fade out with `thin` 0..1) */
export function matchDots(dots, { count = 40, groups, prev = null, mix = 1, t = 0, seed = 5, thin = 0, keep = [], scale = 1.15 } = {}) {
  const r = rng(seed);
  const pick = (gs, i, rr) => {
    const gi = gs.length === 1 ? 0 : (i % gs.length);
    const g = gs[gi], a = rr[0] * Math.PI * 2, d = Math.sqrt(rr[1]) * g.r * 0.85;
    const wa = a + t * (0.25 + rr[2] * 0.4) * (rr[3] > 0.5 ? 1 : -1);
    return [g.c[0] + Math.cos(wa) * d, g.c[1] + Math.sin(wa) * d];
  };
  for (let i = 0; i < count; i++) {
    const rr = [r(), r(), r(), r()];
    let [x, z] = pick(groups, i, rr);
    if (prev && mix < 1) { const [px, pz] = pick(prev, i, rr); const m = ease.inOutCubic(mix); x = lerp(px, x, m); z = lerp(pz, z, m); }
    const kept = keep.includes(i);
    const s = kept ? scale * 1.25 : scale * (1 - smooth(clamp(thin * 1.6 - (i % 7) * 0.08, 0, 1)));
    dots.place(i, x, z, Math.max(0.001, s), 0.15 * Math.abs(Math.sin(t * 7 + i * 1.7)));
  }
  dots.commit(count);
}
/** one circle (centre c, radius r) → pinches in the middle → two circles sep apart N / S (u 0..1) */
export function stormPinch(u, { c = [MAP.LAKE[0], MAP.LAKE[1]], r = 26, sep = 18, r2 = 11 } = {}) {
  const e = ease.inOutCubic(clamp(u, 0, 1));
  const d = sep * e, rr = lerp(r, r2, e);
  return { c1: [c[0], c[1] - d], r1: rr, c2: [c[0], c[1] + d], r2: rr, blend: lerp(rr * 1.4, 0.5, e) };
}

// ═════════════════════════════════════════════ props (built once in init) ═══════════════════════════════════════
export function initProps(ctx) {
  const P = ctx.props;
  P.comet = O.makeComet(); P.comet2 = O.makeComet();
  P.dots = O.makePlayerDots(4000);
  P.padlock = O.makePadlock({ size: 2.2 });
  P.slab1 = O.makeSlab3D({ n: 1, name: '? ? ? ? ?' });
  P.eight = O.makeInfinity8({ h: 6 });
  P.ripple = O.makeRipple();
  P.locker = O.makeLocker();
  P.pins = O.makePins14();
  P.storm = O.makeStormSplit();
  P.trophies = [O.makeTrophy({ h: 3.2 }), O.makeTrophy({ h: 3.2 })];
  P.infinite = O.makeInfinite({ h: 2.4 }); P.infinite2 = O.makeInfinite({ h: 2.4 });
  P.loadout = O.makeLoadoutCards();
  P.shield = O.makeShieldBubble({ r: 2.0 });
  P.scorch = O.makeScorch({ r: 2.8 });
  P.chests = MAP.SPOTS.CHESTS.map(() => O.makeChest());
  P.vaults = MAP.SPOTS.VAULTS.map(() => O.makeVaultDoor());
  P.tower = O.makeTower();
  P.vaultRoom = O.makeVaultRoom({ at: PLACES.vaultRoom });
  P.povBlaster = O.makeBlaster('long', { h: 0.17, glow: 0.2, rim: true, color: '#3fc1b6', accent: '#ffd23a' });   // teal body + yellow accent + white rim: reads on the road
  P.handBlaster = O.makeBlaster('short', { h: 0.42, glow: 0.3 });
  P.person = makeCutout('person', { h: 1.5, aspect: 0.72, glow: 0.05, color: '#e8e4da' });
  P.hammer = O.makeHammer({ h: 3 });
  P.dome = O.makeSealDome({ r: 2.4 });
  P.bolts = [O.makeBolt3D(), O.makeBolt3D()];
  P.cards9 = [9, 8, 7, 6, 5, 4, 3, 2, 1].map((n) => makeCard(n));
  P.dustRing = makeParticles(90, { color: '#cfc6b8', size: 1.4, opacity: 0.6 });
  P.sparks = makeParticles(120, { color: '#ffe2a0', size: 0.9, opacity: 0.9, additive: true });
  // static placements (shots may move them; resetProps puts them back every frame)
  P.chests.forEach((c, i) => { c.home = PLACES.chests[i].clone(); c.yaw0 = Math.atan2(PLACES.land2.x - c.home.x, PLACES.land2.z - c.home.z); });
  P.vaults.forEach((v, i) => { v.home = PLACES.vaults[i].clone(); v.yaw0 = VAULT_YAW[i]; });
  return P;
}
export const P = (ctx) => ctx.props;
/** per-frame reset of every per-film prop to its neutral state (props persist across shots; random access = sequential) */
export function resetProps(ctx) {
  const Pp = ctx.props; if (!Pp || !Pp.cards9) return;
  for (const c of Pp.cards9) { c.root.visible = true; c.root.scale.setScalar(1); c.root.rotation.set(0, 0, 0); c.root.position.set(0, 0, 0); c.flip(0); c.shake(0, 0); c.glow(0); c.flipG.position.set(0, 0, 0); c.flipG.rotation.z = 0; }
  for (const k of ['comet', 'comet2']) { Pp[k].set({}); Pp[k].root.visible = true; }
  Pp.dots.resetColors(); Pp.dots.commit(0); Pp.dots.root.visible = true;
  Pp.padlock.root.position.set(0, 0, 0); Pp.padlock.root.rotation.set(0, 0, 0); Pp.padlock.root.scale.setScalar(1); Pp.padlock.set({});
  Pp.slab1.root.position.set(0, 0, 0); Pp.slab1.root.rotation.set(0, 0, 0); Pp.slab1.root.scale.setScalar(1); Pp.slab1.set({});
  Pp.eight.root.position.set(PLACES.lake.x, MAP.SEA_Y + 0.02, PLACES.lake.z); Pp.eight.root.rotation.set(0, 0, 0); Pp.eight.root.scale.setScalar(1); Pp.eight.set({});
  Pp.ripple.set(PLACES.lake, 0, 0);
  Pp.locker.root.position.copy(PLACES.beach); Pp.locker.root.rotation.set(0, 0, 0); Pp.locker.root.scale.setScalar(1); Pp.locker.set({});
  Pp.pins.hideAll();
  Pp.storm.set({ tint: 0, wallH: 0 }); groundFXOff();
  for (const tr of Pp.trophies) { tr.root.position.set(0, 0, 0); tr.root.rotation.set(0, 0, 0); tr.root.scale.setScalar(1); tr.setPop(1); }
  for (const inf of [Pp.infinite, Pp.infinite2]) { inf.root.position.set(0, 0, 0); inf.root.rotation.set(0, 0, 0); inf.root.scale.setScalar(1); inf.person.setPop(1); inf.person.root.rotation.set(0, 0, 0); inf.set({}); }
  Pp.loadout.pose(V(0, -50, 0), 0, null, 0);
  Pp.shield.root.position.set(0, 0, 0); Pp.shield.set({});
  Pp.scorch.set(V(0, 0, 0), 0);
  Pp.chests.forEach((c) => { c.root.position.copy(c.home); c.root.rotation.set(0, c.yaw0, 0); c.root.scale.setScalar(1); c.set({}); });
  Pp.vaults.forEach((v) => { v.root.position.copy(v.home); v.root.rotation.set(0, v.yaw0, 0); v.root.scale.setScalar(1); v.set({ open: 0 }); });
  Pp.tower.root.position.copy(PLACES.tower); Pp.tower.root.rotation.set(0, 0, 0); Pp.tower.set({ t: ctx.t, k: 1 });
  Pp.vaultRoom.set({ t: ctx.t });
  for (const b of [Pp.povBlaster, Pp.handBlaster, Pp.person]) { b.root.position.set(0, 0, 0); b.root.rotation.set(0, 0, 0); b.root.scale.setScalar(1); b.setPop(1); }
  Pp.hammer.root.position.copy(PLACES.hammer); Pp.hammer.root.rotation.set(0, 0, 0); Pp.hammer.root.scale.setScalar(1); Pp.hammer.set({});
  Pp.dome.root.position.copy(PLACES.hammer); Pp.dome.root.rotation.set(0, 0, 0); Pp.dome.set({});
  for (const b of Pp.bolts) b.set(V(0, 10, 0), V(0, 0, 0), 0);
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
  { grade: { saturation: 1.08 } },
  { grade: { temperature: -0.08, tint: 0.05, saturation: 1.0, shadowTint: '#2a2a5a', shadowAmt: 0.25 }, bloom: { strength: 0.34, threshold: 0.78 }, vignette: 0.34 },
  { grade: { temperature: -0.18, tint: 0.02, saturation: 0.98, contrast: 1.14, shadowTint: '#141f44', shadowAmt: 0.3 }, bloom: { strength: 0.34, threshold: 0.76 }, vignette: 0.4 },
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
    for (const Lr of Wd.fog.layers) { const d = Lr.userData.axis === 'y' ? Math.abs(_cp.y - Lr.userData.v) : Math.abs(_cp.x - Lr.userData.v); Lr.renderOrder = 50 + (3000 - d) * 0.005; }
    for (const g of Wd.fog.glyphs) { const d = g.s.position.distanceTo(_cp); g.s.renderOrder = 50 + (3000 - d) * 0.005; g.s.material.opacity *= smooth((d - 12) / 30); }
    Wd.fog.mist.renderOrder = 49;
  }
  lookRender(ctx);
}

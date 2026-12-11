/*
 * src/fn03/kit.js — fn03 "Ranking all 14 new spots in Fortnite Infinite" FOUNDATION. The one module every act imports:
 *
 *   import * as K from './kit.js';
 *
 * GRAPHICS ONLY: every frame is our own render. No game footage, no characters / skins / logos / map art / UI. People are
 * the blank `person` pictogram only; every boss is the `guard` cut-out (dark slate, plain white shield). Nothing beyond the
 * wall but fog and "?" glyphs; no vault door ever opens. Location names are plain text in our own fonts.
 * Built from copies of the fn01/fn02 kit (world.js, props.js, objects.js, hud.js live in this folder; src/fn01 and src/fn02
 * are NOT imported).
 *
 * ─── What runs by itself (set.update → world() + hudAuto(), every frame, BEFORE shot.update) ──────────────────────
 *   STORY STATE  mood: day (0) from frame 0 → cold dusk (1) slides in over L22 (l22_dusk, 0.9 s) → day again from l26_day
 *                (0.4 s) so the last frame matches frame 0. Wall lamps on, fog "?" glyphs drift, every per-film prop neutral.
 *   PINS         P.pins (14 map pins in W.root, always on top): hidden until H1, each lands on its pop (north → south wave,
 *                the red "?" last on h1_redpin) with a dust ring; head: grey "?" → its icon on lNN_pin → its tier letter on
 *                its slam (Biters Bay on h2_slam). Hungry Heights: red "?" → skyline icon on l22_pinflip → blue "D" on
 *                h3_hit2. They sink away in the last 6 frames (frame 0 has no pins). Screen size is clamped (64…170 px).
 *   ICONS        P.icons[i] (stand-up cut-out of spot i's icon, 3 m, in W.root): pops beside its pin on lNN_icon (0.25 s),
 *                folds away 0.45 s after its slam. Beside = ICON_SIDE m to the camera's right of the pin (billboarded to the
 *                final camera). Override after world(): P.icons[i].root.position / .setPop(k) / .noFace = true.
 *   THE BOARD    tier board (HOOK size at frame 0 = 2 frames after its slam, squashed 4 %, dust line, 13 face-down cards
 *                falling back into their slots; the LAST PICK card floating tilted in front) → L01 wave on l01_wave + row
 *                letters pulse S → D from l01_pulse → L02 the LAST PICK card swings to the stage zone, shakes harder on every
 *                l02_shakeN, red cracks, the 13 lean away, spins once on l02_spin → H1 the 13 cards blast off and dive onto
 *                their pins, the LAST PICK card dives last onto the town, the title drops, the board shrinks to RUN on
 *                h1_board, the red "?" tile parks in the chip row on h1_tab, the tab appears "MY RANKING · 0/14" →
 *                every tier beat lights its row (label ×1.3, other rows dim to 40 %) → every spot beat: the name card slams
 *                into y 700–804 on lNN_card (0.2 s), leaves on lNN_lift, shrinks to a tile and arcs into its slot, landing on
 *                lNN_slam (row bumps 8 px, label flashes 2 frames, dust puff, tab ticks) → L22 the tile leaps out of the chip
 *                row into the name card and flips face-up (l22_flip) → L23 it floats up to a glowing 3rd S slot (l23_srow)
 *                and hangs 20 px above it (l23_hang) → L24 S goes dark, it tilts, drops (l24_drop) with a red streak →
 *                H3 slams into D slot 3 on h3_hit1 (board jolts 14 px, the other tiles hop, a crack of light runs along D)
 *                → L26 the board grows to FINAL (l26_rise → l26_final, 0.3 s): full cards with icon + name, footer line →
 *                L27 the Hungry Heights card glows red once (l27_glow) → last 6 frames (l27_loop): every card flips face
 *                down, Hungry Heights lifts back to its floating place, the board drops back to HOOK size, the title snaps in
 *                → the cut lands on frame 0's slam.
 *   PLATES       reason plate (y 1290–1390) pops on min(lNN_reason, lift − 1.2) (≥ pin + 0.4: fully on ≥ 1 s under its own name
 *                card), drops 0.15 s after the slam (never < 0.9 s) but at the latest 0.3 s before the next line, and is HARD-CUT
 *                at the next line's start (spotT(i).next) — a plate never sits under another spot's card or a tier beat; the
 *                Biters Bay plate flips to "IT BITES" on h2_plate; the sub-line "chest spawn counts: …" sits at y 1420 on
 *                L04 (stays through L05), L20 and L23. Map note (y 1500) L03 → end of L05. Footer under the FINAL board.
 *   CHIP / TAB   chip = beat.chip (MY RANKING violet / FACT green), tab "MY RANKING · n/14" (fixed x, ticks on every slam),
 *                red "?" tile at the chip row's right end (pulses on l13_qpulse and l19_qpulse).
 *   Layers: BASE (queued in set.update, UNDER the shot's own graphics): title, board + slotted cards, plate, sub-line, map
 *   note, footer. TOP (queued after the shot by shots.js → hudAutoTop): moving cards (name card, flights, the LAST PICK card,
 *   the falling card), chip, tab, last-pick tile. Shot def `hud: false` hides it all; `hud: { title, board, cards, plate,
 *   note, footer, chip, tab, tile }` with false parts hides those.
 *   HUSS slow-mo: K.huss(ctx, 'b03' | 'b17' | 'b27', { double }) FIRST in the shot's update: punch + shake + 0.3 s slow-mo AND
 *   it re-runs world() + the HUD at the warped time (r.t) — so call it before you place any prop.
 *
 * ─── Data ───────────────────────────────────────────────────────────────────────────────────────────────────────────
 *   SPOTS[i] (i = reveal order 0…13 = script §2.6 table order) = { i, name, NAME, LINES, line: 'L04', lid: 'l04', tier,
 *     r (row 0 S … 4 D), slot, accent, icon (SIL kind), xz, plate, sub } ; SPOT_BY_LINE['L04'] → spot ; TIER_ROW { S:0 … D:4 }
 *   pinPos(i) → ground Vector3 of pin i · PLACES { watch, town (Hungry Heights centre), street… }
 *   spotT(ctx, i) → { start, end, pin, icon, card, reason, lift, slam, plateOff, (7: swap) (13: leap, flip, pinflip, hang,
 *     srow, dark, tilt, drop, pinD) } — every visual of a spot beat hangs off these.
 *   landT(ctx, i) → the H1 landing time of pin i (its pop) · slams(ctx, t) → how many cards are in the board at t
 *   STAGE { y0 810, y1 1030, x 495, base 1005 } (pin + icon + prop zone) · NAME_RECT { x 495, y 752, w 700, h 104 }
 *   boardL(ctx, t) → current board layout (hud.boardLayout) · cardAt(ctx, i, t) → { x, y, w, h, wt, flip, rot, a, layer } |
 *     null (where spot i's card is drawn at t; layer 'board' | 'top' | 'tile')
 *
 * ─── Timeline helpers ──────────────────────────────────────────────────────────────────────────────────────────────
 *   tm(ctx, 'l08_rift' | 'b13' | 'b13.end' | 'h3_hit2-0.04') cached anchor time · since(ctx, a) · span(ctx, a, b|secs,
 *   t = ctx.t, ease?) → 0..1 · beatOf(ctx, 'L08') · lineBeatAt(ctx, t) · wordT(ctx, 'L08', 'free') → word start
 *   ANCHOR TO MARKERS / BEAT IDS / WORDS, never to the script's seconds.
 *
 * ─── Camera ────────────────────────────────────────────────────────────────────────────────────────────────────────
 *   FRAMES.tableWide(u) (frame 0 / tier beats / H1 / L26–L27: high 3/4 from the SW, diorama in y 700–1560; u = the 6 %
 *   push of L01) · FRAMES.stageCam(i, u, o) (pin i + (−13, 15, 24)·dist, fov 36, pin base at (495, 1005), 6 % push over u;
 *   o.dist = 1.3, o.yaw (rad, swings the offset round the pin), o.fov, o.frame [sx, sy], o.up (m, raises the camera),
 *   o.near (near clip, default 0.45 × the camera distance: cuts the foreground trees; frame(…, { clip: false }) keeps 0.25)) ·
 *   FRAMES.sharkHero(u) · FRAMES.wallStage(u) · FRAMES.townStage(u) (stageCam on pin 13, 20 % wider) · FRAMES.lowWatch(u)
 *   frame(ctx, name, u, o) applies FRAMES[name](u, o) (stageCam: frame(ctx, 'stageCam', u, { spot: i, … })) · stage(ctx, i,
 *   u, o) = stageCam shortcut · cam(ctx, pos, look, fov, roll) · camPath(ctx, keys, u) · lerpCam(a, b, u) · tremble(ctx, k) ·
 *   tiltShift(ctx, target, aperture) · whipIn (direct.js: K.whipIn(ctx, { at: 'l04_pin', dur: 0.18 })) · rayPoint(spec, sx,
 *   sy, dist) · project(ctx, pos) → { x, y, vis } filled at render time with the FINAL camera (read inside fx.draw) ·
 *   label3D(ctx, pos, text, opts) pinned map label (hud.label)
 *
 * ─── Per-film props (P(ctx) = ctx.props; ctx.add(x.root) in the shot; resetProps() neutralises them every frame) ─────
 *   Round-2 look: pins live on post.js's FX layer (crisp, opaque, after haze/bloom); the red "?" pin is 1.4× with a halo; pins are
 *   1.3× in tableWide; icons are 3.6 m with a dark outline + low glow (mat.color 0.62 so the accents survive full sun); P.patch =
 *   a dark ground disc (contrast under a cut-out); close shots keep low foreground trees (TREE_CULL.top) for depth.
 *   pins (auto) · icons[14] (auto) · pinDust (auto) · shark · dishes[3] · rift · flowersBlue · flowersRed · silo · pool ·
 *   glowRing · diamond (built at pin 13) · skyline (SE town) · gas (Burdies station) · hut (WALLY'S REPAIRS) · tear ·
 *   chests[12] · vaults[2] · towers[2] · dots (80 player dots) · guard · persons[3] · sweat (personSweat) · healer ·
 *   barrels[3] · bomb · burst · stoneFace · blaster (long) · snow (particles) · plus (green "+" particles) · dust (particles)
 *   Static homes: chests / vaults / towers sit at y −50 (hidden) until a shot places them; persons etc. at the origin.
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
import { makeCutout, makeParticles, dustRing, dustSift, SIL, iconCanvas, ICON_KINDS } from './props.js';
import * as O from './objects.js';
import * as HUD from './hud.js';

await loadCaptionFonts();   // canvas textures drawn at build time need Luckiest Guy + Nunito Black

export {
  THREE, clamp, lerp, smooth, ease, hash, noise1, rng, focusOn, focusPull, lookFrame,
  hussBeat, dipWhite, whipIn, handheld, pushIn, shoot, aimLook, projectFrom, drawHussStamp,
  MAP, heightAt, landDist, moodAt, MOOD_TABLE, coastW, coastS, GROUND_FX,
  makeCutout, makeParticles, dustRing, dustSift, SIL, iconCanvas, ICON_KINDS, O, HUD,
};
export const SHOT = { set: 'barrier' };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const toV = (p) => (Array.isArray(p) ? V(p[0], p[1], p[2]) : p.clone());
const gy = (x, z) => Math.max(heightAt(x, z), MAP.SEA_Y);
export const STAGE = { y0: 810, y1: 1030, x: 495, base: 1005 };
export const NAME_RECT = { x: 495, y: 752, w: 700, h: 104 };
export const ICON_SIDE = 3.0;

// ═════════════════════════════════════════════ the 14 spots ══════════════════════════════════════════════════════
const SUB = 'chest spawn counts: 2 community maps, 6 Dec';
const RAW = [
  ['Ruins Reef', 'L04', 'D', 0, '#3fe0d0', 'FEWEST CHESTS · 14TH OF 14', SUB],
  ['Ripe Retreat', 'L05', 'D', 1, '#5fd35a', '2ND FEWEST · 13TH OF 14', SUB],
  ['Signal Summit', 'L07', 'C', 0, '#9db4d6', 'SNOW + SATELLITE DISHES'],   // cool blue-grey: reads on snow
  ['Burdies', 'L08', 'C', 1, '#ff8a2a', 'GAS STATION · FREE RIFT'],
  ['Bluebell Bluffs', 'L10', 'B', 0, '#4f8dff', 'VAULT · FAR SOUTH'],
  ['Flaming Fields', 'L11', 'B', 1, '#ff3b2f', 'CHILI FARM + BOSS'],
  ['Slurp Station', 'L12', 'B', 2, '#5ec8ff', 'FREE HIRE · EXPLOSIVES'],
  ['Biters Bay', 'L14', 'A', 0, '#b8c0cc', 'METAL SHARK · LOOT INSIDE'],
  ['Weeping Waters', 'L16', 'A', 1, '#5aa0ff', 'STONE FACE · FREE HEALER'],
  ['Wallside Watch', 'L17', 'A', 2, '#ffb23a', 'UNDER THE WALL · VAULT NEARBY'],
  ["Peely's Point", 'L18', 'A', 3, '#ffe14a', 'BOSS DROP · THERMAL SCOPE RIFLE'],
  ['Rifted Relics', 'L20', 'S', 0, '#a978ff', '#2 FOR CHESTS · 2 INFINITE RUINS', SUB],
  ["Pitcher's Pit", 'L21', 'S', 1, '#d9b07a', 'BOSS + VAULT · 1 BALLPARK'],
  ['Hungry Heights', 'L22', 'D', 2, '#ff4a3d', 'BIGGEST TOWN · #1 FOR CHESTS', SUB],
];
export const TIER_ROW = { S: 0, A: 1, B: 2, C: 3, D: 4 };
export const SPOTS = RAW.map(([name, line, tier, slot, accent, plate, sub], i) => {
  const NAME = name.toUpperCase();
  const w = NAME.split(' ');
  return { i, name, NAME, LINES: w.length > 1 ? [w.slice(0, -1).join(' '), w[w.length - 1]] : [NAME], line, lid: line.toLowerCase(), tier, r: TIER_ROW[tier], slot,
    accent, icon: ICON_KINDS[i], xz: MAP.PINS[i], plate, sub: sub || null };
});
export const SPOT_BY_LINE = Object.fromEntries(SPOTS.map((s) => [s.line, s]));
const CARD_SPOT = SPOTS.map((s) => ({ NAME: s.NAME, LINES: s.LINES, tier: s.tier, icon: iconCanvas(s.icon, s.accent, { px: 256 }) }));
export const pinPos = (i) => V(MAP.PINS[i][0], gy(MAP.PINS[i][0], MAP.PINS[i][1]), MAP.PINS[i][1]);
export const PLACES = {
  watch: MAP.WATCH.clone(), bay: MAP.BAY.clone(), town: pinPos(13),
  streetStart: V(MAP.STREET.x, MAP.LAND_Y + 0.1, MAP.STREET.z1 - 1.5), streetEnd: V(MAP.STREET.x, MAP.LAND_Y + 0.1, MAP.STREET.z0 + 1),
  hutRepairs: V(43.2, MAP.LAND_Y, -5.6),
};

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
export const since = (ctx, a, t = ctx.t) => t - (typeof a === 'number' ? a : tm(ctx, a));
export function beatOf(ctx, line) { return ctx.beats.find((b) => b.line === line); }
export function lineBeatAt(ctx, t = ctx.t) {
  let cur = null;
  for (const b of ctx.beats) { if (b.start - 0.12 <= t) cur = b; else break; }
  return cur || ctx.beats[0];
}
/** start time of the first word of `line` whose text (lowercase, no punctuation) is `word` (n = which occurrence) */
export function wordT(ctx, line, word, n = 0) {
  const b = beatOf(ctx, line); if (!b) return null;
  const hits = b.words.filter((w) => String(w.text).toLowerCase().replace(/[^a-z0-9']/g, '') === word.toLowerCase());
  return hits.length ? hits[Math.min(n, hits.length - 1)].start : null;
}
const _st = new Map();
/** the anchor times of spot i's beat (see header) */
export function spotT(ctx, i) {
  if (_st.has(i)) return _st.get(i);
  const S = SPOTS[i], p = S.lid, b = beatOf(ctx, S.line), m = (a) => tm(ctx, a);
  let o;
  if (i === 13) {
    const b23 = beatOf(ctx, 'L23');
    o = { start: b.start, end: b23.end, card: m('l22_leap'), leap: m('l22_leap'), flip: m('l22_flip'), pin: m('l22_pinflip'), pinflip: m('l22_pinflip'), icon: m('l22_towers'),
      reason: m('l23_reason'), lift: m('l23_lift'), srow: m('l23_srow'), hang: m('l23_hang'), dark: m('l24_dark'), tilt: m('l24_tilt'), drop: m('l24_drop'),
      slam: m('h3_hit1'), pinD: m('h3_hit2'), plateOff: m('l24_dark') };
  } else {
    o = { start: b.start, end: b.end, pin: m(`${p}_pin`), icon: m(`${p}_icon`), card: m(`${p}_card`), reason: m(`${p}_reason`) };
    if (i === 7) { o.slam = m('h2_slam'); o.lift = o.slam - 0.3; o.swap = m('h2_plate'); } else { o.lift = m(`${p}_lift`); o.slam = m(`${p}_slam`); }
    // the plate must be fully on >= 1 s while the spot's own name card is still in the stage: when the red-word marker falls
    // late in the line (at / after the lift) the plate comes in earlier, but never before pin + 0.4
    o.reasonMark = o.reason;
    o.reason = Math.max(Math.min(o.reason, o.lift - 1.2), o.pin + 0.4);
    o.next = (ctx.beats.find((bb) => bb.start > o.slam - 0.2) || { start: ctx.timeline.duration }).start;   // next line's start
    o.plateOff = Math.min(Math.max(o.slam + 0.15, o.reason + 0.9), o.next - 0.3);
  }
  if (i === 13) { o.next = beatOf(ctx, 'L24').start; o.plateOff = Math.min(o.plateOff, o.next - 0.3); }
  _st.set(i, o); return o;
}
let _rank = null;
/** H1 landing time of pin i: 13 pops from h1_hit + 0.04 every 0.034 s, north → south; the red "?" (13) on h1_redpin */
export function landT(ctx, i) {
  if (!_rank) { const idx = SPOTS.slice(0, 13).map((s) => s.i).sort((a, b) => MAP.PINS[a][1] - MAP.PINS[b][1]); _rank = new Map(idx.map((s, k) => [s, k])); }
  return i === 13 ? tm(ctx, 'h1_redpin') : tm(ctx, 'h1_hit') + 0.04 + 0.034 * _rank.get(i);
}
/** cards in the board at t (= the tab number) and the time of the latest slam */
export function slams(ctx, t = ctx.t) { let n = 0, last = -1e9; for (let i = 0; i < 14; i++) { const s = spotT(ctx, i).slam; if (t >= s) { n++; last = Math.max(last, s); } } return { n, last }; }

// ═════════════════════════════════════════════ story state ═══════════════════════════════════════════════════════
export function state(ctx, t = ctx.t) {
  const S = {}, m = (a) => tm(ctx, a);
  const dusk = smooth((t - m('l22_dusk')) / 0.9), day = smooth((t - m('l26_day')) / 0.4);
  S.mood = dusk * (1 - day);
  S.lamps = 1;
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
  Wd.wall.setGlowLine(0);
  Wd.beyond.gridU.uK.value = 1; Wd.beyond.gridU.uFade.value = 20;
  groundFXOff();
  resetProps(ctx);
  for (const g of Wd.fog.glyphs) {
    const z = ((g.z + 120 + t * g.sp) % 240 + 240) % 240 - 120;
    g.s.position.set(g.x, Math.max(g.y + Math.sin(t * 0.5 + g.ph * 6) * 1.2, MAP.BEYOND_Y + 3 + g.size / 2), z);
    g.s.scale.setScalar(g.size);
    const cyc = ((t * 0.08 * g.sp + g.ph) % 1);
    g.s.material.opacity = 0.75 * Math.sin(Math.PI * cyc);
  }
  Wd.fog.mist.material.uniforms.uOpacity.value = 0; Wd.fog.mist.visible = false;
  Wd.fog.finalLight.visible = false; Wd.fog.hero.visible = false; Wd.fog.hero.material.opacity = 0;
  for (const l of Wd.shotLights) { l.intensity = 0; l.position.set(0, -500, 0); }
  Wd.towns.road.material.emissive.setRGB(0, 0, 0); Wd.towns.road.material.emissiveIntensity = 1;
  GROUND_FX.uRingW.value = 1.1;
  autoPins(ctx, t);
  autoIcons(ctx, t);
  return S;
}
/** per-shot accent light i (0..3): an unshadowed point light at pos (zeroed by world() every frame) */
export function shotLight(ctx, i, pos, { color = '#ffffff', intensity = 20, distance = 30, decay = 1.4 } = {}) {
  const l = _W && _W.shotLights[i]; if (!l) return;
  l.position.copy(toV(pos)); l.color.set(color); l.intensity = intensity; l.distance = distance; l.decay = decay;
}
const _noClip = [];
const FLIP = 0.2;
function autoPins(ctx, t) {
  const P = ctx.props; if (!P || !P.pins) return;
  const loop = tm(ctx, 'l27_loop'), sink = t >= loop ? 1 - span(ctx, loop, 0.12, t) : 1;
  const dust = P.pinDust; let nd = 0;
  for (let i = 0; i < 14; i++) {
    const L = landT(ctx, i), T = spotT(ctx, i);
    const k = clamp((t - (L - 0.12)) / 0.3, 0, 1) * sink;
    if (k <= 0) { P.pins.set(i, { k: 0 }); continue; }
    let face = i === 13 ? 'qr' : 'q', prev = null, flip = 1;
    if (i === 13) {
      if (t >= T.pinD - 0.16) { face = 'tier'; prev = 'icon'; flip = clamp((t - (T.pinD - 0.16)) / FLIP, 0, 1); }   // flip done 0.04 s after h3_hit2
      else if (t >= T.pinflip) { face = 'icon'; prev = 'qr'; flip = clamp((t - T.pinflip) / FLIP, 0, 1); }
    } else if (t >= T.slam) { face = 'tier'; prev = 'icon'; flip = clamp((t - T.slam) / FLIP, 0, 1); }
    else if (t >= T.pin) { face = 'icon'; prev = 'q'; flip = clamp((t - T.pin) / FLIP, 0, 1); }
    const pulse = i === 13 && t >= T.pinD ? Math.max(0, 1 - (t - T.pinD) / 0.35) : 0;
    P.pins.set(i, { k, face, prev, flip, pulse, s: face === 'qr' ? 1.4 : 1, t });
    // H1 landing dust (16 particles per pin)
    const d = t - L;
    if (d >= 0 && d < 0.7 && dust) {
      const c = pinPos(i), r = rng(31 + i);
      for (let q = 0; q < 16; q++) {
        const a = q / 16 * Math.PI * 2 + r() * 0.3, sp = 0.6 + r() * 0.6, kk = ease.outCubic(clamp(d / 0.7 * (0.8 + 0.4 * sp), 0, 1));
        dust.set(nd++, c.x + Math.cos(a) * 3.2 * kk * sp, c.y + 0.3 + 1.2 * kk * r(), c.z + Math.sin(a) * 3.2 * kk * sp, Math.sin(Math.PI * clamp(d / 0.7, 0, 1)) * 0.8, 1.5 + 3 * kk);
      }
    }
  }
  if (dust) { for (let q = nd; q < dust.n; q++) dust.hide(q); dust.commit(); dust.root.visible = nd > 0; }
}
function autoIcons(ctx, t) {
  const P = ctx.props; if (!P || !P.icons) return;
  for (let i = 0; i < 13; i++) {
    const T = spotT(ctx, i), ic = P.icons[i];
    const up = clamp((t - T.icon) / 0.25, 0, 1), down = clamp((t - (T.slam + 0.45)) / 0.2, 0, 1);
    const k = up <= 0 ? 0 : (down > 0 ? 1 - ease.inQuad(down) : ease.outBack(up));
    ic.setPop(k); ic.noFace = false; ic.side = ICON_SIDE;
    if (k > 0) ic.root.position.copy(pinPos(i));
  }
  P.icons[13].setPop(0);
}

// ═════════════════════════════════════════════ the board (auto HUD) ══════════════════════════════════════════════
const LP_HOME = { x: 726, y: 770, w: 256, h: 160, rot: -0.14 };   // the LAST PICK card floating in front of the right half
const LP_STAGE = { x: 495, y: 912 };                               // middle of the stage zone (L02)
const TILE_RECT = { x: 913, y: 181, w: 74, h: 62 };                // the red "?" tile in the chip row (right edge 950)
/** board mode → { m (0 HOOK … 2 FINAL), dy, squash } */
function boardMode(ctx, t) {
  const loop = tm(ctx, 'l27_loop'), dur = ctx.timeline.duration;
  if (t >= loop) {
    const u = clamp((t - loop) / Math.max(0.05, dur - loop), 0, 1);
    return { m: lerp(2, 0, ease.inOutCubic(clamp(u / 0.45, 0, 1))), dy: u < 0.45 ? 0 : lerp(-150, -22, ease.inQuad((u - 0.45) / 0.55)), squash: 0, loopU: u };
  }
  let m = 0;
  if (t >= tm(ctx, 'h1_board')) m = ease.inOutCubic(span(ctx, 'h1_board', 0.3, t));
  if (t >= tm(ctx, 'l26_rise')) m = 1 + ease.inOutCubic(span(ctx, 'l26_rise', 'l26_final', t));
  const ss = t + 1 / 15;                                         // frame 0 = 2 frames after the slam
  const squash = t < 1 ? 0.04 * clamp(1 - (ss - 1 / 15) / 0.22, 0, 1) : 0;
  return { m, dy: 0, squash, loopU: -1 };
}
export function boardL(ctx, t = ctx.t) { const b = boardMode(ctx, t); const L = HUD.boardLayout(b.m, b.dy + joltAt(ctx, t)); return L; }
function joltAt(ctx, t) { const d = t - tm(ctx, 'h3_hit1'); return d >= 0 && d < 0.32 ? 14 * (1 - d / 0.32) * Math.cos(d * 32) : 0; }
const bez = (a, c, b, u) => (1 - u) * (1 - u) * a + 2 * (1 - u) * u * c + u * u * b;
/** row states (dim / pop / flash / bump) + overlays at t */
function rowStates(ctx, t) {
  const rows = TIERS5.map(() => ({ dim: 0, pop: 0, flash: 0, bump: 0 }));
  const m = (a) => tm(ctx, a);
  const popOf = (d) => (d < 0 ? 0 : d < 0.1 ? d / 0.1 : Math.max(0, 1 - (d - 0.1) / 0.32));
  // L01: each row block scales to 1.3 + flashes, in sequence S → D (from "Fortnite", after the card wave)
  const p0 = wordT(ctx, 'L01', 'fortnite') ?? m('l01_pulse');
  for (let r = 0; r < 5; r++) {
    const d = t - (p0 + r * 0.12), pk = d < 0 ? 0 : d < 0.08 ? d / 0.08 : d < 0.2 ? 1 : Math.max(0, 1 - (d - 0.2) / 0.3);
    rows[r].pop = Math.max(rows[r].pop, pk); if (d >= 0 && d < 0.1) rows[r].flash = 1;
  }
  // tier sections: the named row lit, the others dim
  let lit = -1, litT = 0, dimK = 0;
  const marks = [['D', 'l03_tier'], ['C', 'l06_tier'], ['B', 'l09_tier'], ['A', 'l13_tier'], ['S', 'l19_tier']];
  for (const [T, a] of marks) if (t >= m(a)) { lit = TIER_ROW[T]; litT = m(a); }
  if (lit >= 0 && t < m('l22_dusk') + 0.3) dimK = smooth((t - litT) / 0.2) * (1 - smooth((t - m('l22_dusk')) / 0.3));
  if (t >= m('l23_srow') && t < m('l24_dark') + 0.2) { lit = 0; litT = m('l23_srow'); dimK = smooth((t - litT) / 0.15); }
  if (t >= m('l24_dark') && t < m('h3_hit1')) { lit = -2; dimK = 1; }
  if (t >= m('h3_hit1') && t < m('l26_rise') + 0.3) { lit = 4; litT = m('h3_hit1'); dimK = 1 - smooth((t - m('l26_rise')) / 0.3); }
  for (let r = 0; r < 5; r++) { rows[r].dim = (r === lit ? 0 : 1) * dimK; if (r === lit) rows[r].pop = Math.max(rows[r].pop, popOf(t - litT)); }
  // slams: row bump 8 px, label flash 2 frames
  for (let i = 0; i < 14; i++) { const s = spotT(ctx, i).slam, d = t - s, r = SPOTS[i].r; if (d >= 0 && d < 0.22) { rows[r].bump = Math.max(rows[r].bump, 8 * Math.sin(Math.PI * d / 0.22)); if (d < 2 / 30) rows[r].flash = 1; } }
  const hh = t - m('h3_hit1');
  return {
    rows,
    flash: Math.max(0, 1 - Math.abs(t - m('l19_flash') - 0.05) / 0.12) * 0.32,
    outline: t >= m('l23_srow') && t < m('l24_dark') + 0.25 ? { r: 0, j: 2, k: smooth((t - m('l23_srow')) / 0.15) * (1 - smooth((t - m('l24_dark')) / 0.25)) } : null,
    crack: hh >= 0 && hh < 0.7 ? { r: 4, k: hh < 0.08 ? 1 : 1 - (hh - 0.08) / 0.62, seed: 5 } : null,
  };
}
const TIERS5 = ['S', 'A', 'B', 'C', 'D'];
/** where spot i's card is drawn at t (null = not drawn). Projection handles for the H1 dives come from `ph` (pin i →
 *  handle) — screen positions are only known inside the draw closure, so `ph` may be null (then the target is the slot). */
export function cardAt(ctx, i, t = ctx.t, ph = null) {
  const S = SPOTS[i], T = spotT(ctx, i), bm = boardMode(ctx, t), L = HUD.boardLayout(bm.m, bm.dy + joltAt(ctx, t));
  const loopU = bm.loopU, h1 = tm(ctx, 'h1_hit');
  const back = (o) => ({ wt: { back: 1 }, flip: 1, ...o });
  const pinXY = (k) => (ph && ph[k] && ph[k].vis ? [ph[k].x, ph[k].y] : [STAGE.x, STAGE.base]);
  if (i === 13) return lastPickAt(ctx, t, L, bm, pinXY);
  const Lh = HUD.boardLayout(0, 0);
  const slotH = HUD.slotRect(Lh, S.r, S.slot);
  if (t < h1 - 0.1) {   // ── HOOK: face-down in its slot
    let y = slotH.y - 10 * clamp(1 - t / 0.16, 0, 1) + (t > 0.16 && t < 0.36 ? -3 * Math.sin((t - 0.16) / 0.2 * Math.PI) : 0);
    // L01: a big card wave left → right on "14" (40 px hop + a flip-peek: the card squeezes edge-on and back, still face-down),
    // then a smaller return wave right → left on "spots"
    const wd = (slotH.x - 160) / 790 * 0.42, wv = t - tm(ctx, 'l01_wave') - wd - S.r * 0.03;
    let peek = 0, wrot = 0;
    if (wv > 0 && wv < 0.36) { const q = Math.sin(Math.PI * wv / 0.36); y -= 40 * q; peek = 0.45 * q; wrot = 0.1 * q * (S.slot % 2 ? 1 : -1); }
    const t2 = wordT(ctx, 'L01', 'spots'), wv2 = t2 == null ? -1 : t - t2 - (950 - slotH.x) / 790 * 0.3;
    if (wv2 > 0 && wv2 < 0.3) { const q = Math.sin(Math.PI * wv2 / 0.3); y -= 22 * q; peek = Math.max(peek, 0.3 * q); }
    // L02: lean away from the LAST PICK card
    const lp = lastPickAt(ctx, t, L, bm, pinXY), lean = span(ctx, 'l02_swing', 0.4, t) * (1 + 0.6 * span(ctx, 'l02_shake3', 'l02_spin', t));
    let rot = 0, x = slotH.x;
    if (lean > 0 && lp) { const dx = slotH.x - lp.x, dyy = slotH.y - lp.y, dd = Math.hypot(dx, dyy) || 1, push = lean * 26 * Math.exp(-dd / 420); x += dx / dd * push; y += dyy / dd * push * 0.5; rot = Math.sign(dx) * lean * 0.16 * Math.exp(-dd / 500); }
    return back({ x, y, w: slotH.w, h: slotH.h, rot: rot + wrot, flip: 1 - peek, a: 1, layer: 'board' });
  }
  const land = landT(ctx, i);
  if (t < land) {       // ── H1: blast off + dive onto its pin
    const u = clamp((t - (h1 - 0.1)) / (land - (h1 - 0.1)), 0, 1), [px, py] = pinXY(i);
    const e = ease.inQuad(u);
    return back({ x: bez(slotH.x, slotH.x + (slotH.x - 495) * 0.3, px, e), y: bez(slotH.y, slotH.y - 260, py - 40, e), w: lerp(slotH.w, 36, e), h: lerp(slotH.h, 24, e), rot: u * 4.2 * (i % 2 ? 1 : -1), a: 1 - smooth((u - 0.85) / 0.15), layer: 'top' });
  }
  if (t < T.card) return null;
  const N = NAME_RECT;
  if (t < T.lift) {     // ── the name card slams in from above (0.2 s) and holds
    const u = clamp((t - T.card) / 0.2, 0, 1), y = u < 1 ? lerp(-80, N.y, ease.inQuad(u)) : N.y + (t - T.card < 0.32 ? 6 * Math.sin((t - T.card - 0.2) / 0.12 * Math.PI) : 0);
    return { x: N.x, y, w: N.w, h: N.h, wt: { name: 1 }, flip: 0, rot: 0, a: 1, layer: 'top', glow: u < 1 ? 0 : Math.max(0, 0.5 - (t - T.card - 0.2) * 2), glowColor: S.accent };
  }
  const R = HUD.slotRect(L, S.r, S.slot);
  if (t < T.slam) {     // ── shrinks to a tile and arcs into its slot
    const u = clamp((t - T.lift) / (T.slam - T.lift), 0, 1), e = ease.inOutCubic(u), wn = 1 - smooth(u * 1.7);
    return { x: bez(N.x, lerp(N.x, R.x, 0.5), R.x, e), y: bez(N.y, Math.min(N.y, R.y) - 120, R.y, e), w: lerp(N.w, R.w, e), h: lerp(N.h, R.h, e), wt: { name: wn, tile: 1 - wn }, flip: 0, rot: 0.25 * Math.sin(Math.PI * u), a: 1, layer: 'top' };
  }
  return slotted(ctx, i, t, L, bm, R);
}
function slotted(ctx, i, t, L, bm, R) {
  const S = SPOTS[i], m = bm.m, loopU = bm.loopU, rs = rowStatesCache(ctx, t);
  let y = R.y + (rs.rows[S.r].bump || 0);
  const hh = t - tm(ctx, 'h3_hit1');
  if (i !== 13 && hh >= 0 && hh < 0.28) y -= 12 * Math.sin(Math.PI * hh / 0.28) * (i % 2 ? 1 : 0.7);
  const full = clamp(m - 1, 0, 1);
  const flip = loopU >= 0 ? clamp(loopU / 0.4, 0, 1) : 0;
  return { x: R.x, y, w: R.w, h: R.h, wt: { tile: 1 - full, full }, flip, rot: 0, a: 1, layer: 'board', r: S.r };
}
let _rsT = null, _rsV = null;
function rowStatesCache(ctx, t) { if (_rsT !== t) { _rsT = t; _rsV = rowStates(ctx, t); } return _rsV; }
function lastPickAt(ctx, t, L, bm, pinXY) {
  const m = (a) => tm(ctx, a), T = spotT(ctx, 13), h1 = m('h1_hit');
  const red = (o) => ({ wt: { back: 1 }, flip: 1, red: true, layer: 'top', a: 1, ...o });
  const diveAt = h1 + 0.2;
  const homeAt = (tt) => {   // floating LAST PICK card at time tt (hook + L02)
    // continuous bob + slow drift + rock (all sin(·) = 0 at frame 0, so frame 0 / the loop still match)
    let x = LP_HOME.x + 12 * Math.sin(tt * 0.9), y = LP_HOME.y + 16 * Math.sin(tt * 2.3), rot = LP_HOME.rot + 0.06 * Math.sin(tt * 1.7);
    const sw = span(ctx, 'l02_swing', 0.42, tt, 'inOutCubic');
    if (sw > 0) { x = bez(LP_HOME.x, 640, LP_STAGE.x, sw); y = bez(LP_HOME.y, LP_HOME.y - 90, LP_STAGE.y, sw); rot = lerp(rot, 0.04, sw); }
    let amp = 0; for (let k = 1; k <= 6; k++) { const d = tt - m(`l02_shake${k}`); if (d >= 0) amp += (3 + 2.4 * k) * Math.exp(-d / 0.14); }
    if (tt > m('l02_swing') && tt < diveAt) amp += 1.5 + 3 * span(ctx, 'l02_swing', 'l02_spin', tt);
    else if (tt > m('l02_swing') - 1.2 && tt <= m('l02_swing')) amp += 1.5 * span(ctx, m('l02_swing') - 1.2, m('l02_swing'), tt);   // it starts to itch at ~2.0 s
    x += amp * Math.sin(tt * 83); y += amp * 0.6 * Math.cos(tt * 67); rot += amp * 0.005 * Math.sin(tt * 71);
    rot += Math.PI * 2 * span(ctx, 'l02_spin', 0.38, tt, 'outCubic');
    const cr = span(ctx, 'l02_swing', 'l02_spin', tt);
    return { x, y, rot, cracks: cr, glow: 0.55 + 0.4 * Math.sin(tt * 5) + 0.4 * cr };
  };
  if (bm.loopU >= 0) {   // last 6 frames: lifts out of row D back to its floating place
    const u = ease.inOutCubic(clamp(bm.loopU / 0.8, 0, 1)), R = HUD.slotRect(L, 4, 2), H = homeAt(0);
    return { x: lerp(R.x, H.x, u), y: lerp(R.y, H.y, u), w: lerp(R.w, LP_HOME.w, u), h: lerp(R.h, LP_HOME.h, u), wt: { back: u > 0.5 ? 1 : 0, tile: u > 0.5 ? 0 : 1 }, flip: u > 0.5 ? 1 : 0, red: true, rot: lerp(0, H.rot, u), a: 1, glow: 0.6 * u, cracks: 0, layer: 'top' };
  }
  if (t < diveAt) { const H = homeAt(t); return red({ x: H.x, y: H.y, w: LP_HOME.w, h: LP_HOME.h, rot: H.rot, glow: H.glow, cracks: H.cracks }); }
  if (t < T.leap) {
    const land = landT(ctx, 13);
    if (t < land) { const H = homeAt(diveAt), u = clamp((t - diveAt) / (land - diveAt), 0, 1), e = ease.inQuad(u), [px, py] = pinXY(13);
      return red({ x: bez(H.x, H.x - 40, px, e), y: bez(H.y, H.y - 240, py - 40, e), w: lerp(LP_HOME.w, 40, e), h: lerp(LP_HOME.h, 25, e), rot: H.rot + u * 5, glow: 0.8, a: 1 - smooth((u - 0.88) / 0.12) }); }
    return null;   // parked as the chip-row tile (drawn by hudAuto: lastPickTile)
  }
  const N = NAME_RECT;
  if (t < T.lift) {   // L22: leaps out of the chip row, grows into the name card, flips face-up on l22_flip
    const u = clamp((t - T.leap) / 0.3, 0, 1), e = ease.inOutCubic(u);
    const f = clamp((t - T.flip) / 0.2, 0, 1);
    return { x: bez(TILE_RECT.x, 760, N.x, e), y: bez(TILE_RECT.y, TILE_RECT.y - 80, N.y, e), w: lerp(TILE_RECT.w, N.w, e), h: lerp(TILE_RECT.h, N.h, e), wt: f < 0.5 ? { back: 1 } : { name: 1 }, flip: 1 - f, red: true, rot: 0.3 * Math.sin(Math.PI * u), a: 1, layer: 'top', glow: f > 0 && f < 1 ? 0.8 : 0.25 };
  }
  const S0 = HUD.slotRect(L, 0, 2), hang = { x: S0.x, y: S0.y - 20 };   // 20 px above the 3rd S slot
  if (t < T.hang) {   // L23: floats up past D, C, B, A to just above the 3rd S slot
    const u = clamp((t - T.lift) / (T.hang - T.lift), 0, 1), e = ease.inOutCubic(u), wn = 1 - smooth(u * 1.6);
    return { x: bez(N.x, lerp(N.x, hang.x, 0.2), hang.x, e), y: bez(N.y, hang.y + 140, hang.y, e), w: lerp(N.w, S0.w, e), h: lerp(N.h, S0.h, e), wt: { name: wn, tile: 1 - wn }, flip: 0, rot: 0.05 * Math.sin(Math.PI * u), a: 1, layer: 'top', glow: 0.3 + 0.5 * u, glowColor: '#ffffff' };
  }
  const R = HUD.slotRect(L, 4, 2);
  if (t < T.drop) {   // hangs; L24 tilts (looks down)
    const tilt = span(ctx, T.tilt, 0.2, t, 'outBack');
    return { x: hang.x, y: hang.y + 3 * Math.sin((t - T.hang) * 7), w: S0.w, h: S0.h, wt: { tile: 1 }, flip: 0, rot: -0.28 * tilt, a: 1, layer: 'top', glow: 0.6 * (1 - span(ctx, T.dark, 0.2, t)), glowColor: '#ffffff' };
  }
  if (t < T.slam) {   // drops straight down past A, B, C (red streak drawn by hudAuto)
    const u = clamp((t - T.drop) / (T.slam - T.drop), 0, 1), e = ease.inQuad(u);
    return { x: lerp(hang.x, R.x, e), y: lerp(hang.y, R.y, e), w: S0.w, h: S0.h, wt: { tile: 1 }, flip: 0, rot: lerp(-0.28, 0, smooth(u)), a: 1, layer: 'top', streakFrom: hang.y, glow: 0.4, glowColor: '#ff2d2d' };
  }
  const c = slotted(ctx, 13, t, L, bm, R);
  const gl = t - tm(ctx, 'l27_glow');
  if (gl >= 0 && gl < 0.6) { c.glow = Math.sin(Math.PI * gl / 0.6); c.glowColor = '#ff2d2d'; }
  return c;
}

// ═════════════════════════════════════════════ HUD (auto) ════════════════════════════════════════════════════════
let _hudTop = null, _hudT = null;
/** make the auto HUD use another time this frame (HUSS slow-mo: K.huss does it for you) */
export function hudTime(ctx, t) { _hudT = t; }
let _tabX = null;
export function hudAuto(ctx, t0 = ctx.t) {
  _hudTop = null; _hudT = null;
  const hs = ctx.shot ? ctx.shot.hud : undefined;
  if (hs === false) return;
  const o = typeof hs === 'object' && hs ? hs : {};
  const ph = SPOTS.map((s, i) => project(ctx, pinPos(i).add(V(0, 1.4, 0))));
  const loop = tm(ctx, 'l27_loop');
  ctx.fx.draw((g) => {   // BASE layer
    const t = _hudT ?? t0;
    const bm = boardMode(ctx, t), L = HUD.boardLayout(bm.m, bm.dy + joltAt(ctx, t)), rs = rowStatesCache(ctx, t);
    // title (frame 0 → drops on H1; snaps back in the last 6 frames)
    if (o.title !== false) {
      if (t < tm(ctx, 'h1_hit') + 0.4) HUD.hookTitle(g, { k: 1, drop: span(ctx, 'h1_hit', 0.3, t, 'inQuad') });
      else if (bm.loopU >= 0) HUD.hookTitle(g, { k: clamp((bm.loopU - 0.5) / 0.2, 0, 1) });
    }
    if (o.board !== false) {
      HUD.tierBoard(g, { L, rows: rs.rows, squash: bm.squash, outline: rs.outline, crack: rs.crack, t });
      if (o.cards !== false) for (let i = 0; i < 14; i++) { const c = cardAt(ctx, i, t, ph); if (c && c.layer === 'board') HUD.spotCard(g, { spot: CARD_SPOT[i], ...c, shadow: false }); }
      for (let r = 0; r < 5; r++) HUD.dimRow(g, L, r, 0.75 * rs.rows[r].dim, rs.rows[r].bump);
      // slam dust puffs + frame-0 dust line along the board's bottom edge
      for (let i = 0; i < 14; i++) { const d = t - spotT(ctx, i).slam; if (d >= 0 && d < 0.45 && bm.loopU < 0) { const R = HUD.slotRect(L, SPOTS[i].r, SPOTS[i].slot); HUD.dustPuff(g, { x: R.x, y: R.y + R.h / 2, spread: R.w * 0.6, k: d / 0.45, seed: i + 3, size: 20 }); } }
      if (t < 0.7) { const yb = HUD.boardBottom(L); for (let q = 0; q < 5; q++) HUD.dustPuff(g, { x: 120 + q * 180, y: yb + 2, spread: 120, k: (t + 1 / 15) / 0.75, seed: 40 + q, n: 8, size: 46, color: '236,230,218' }); }
      if (rs.flash > 0) { g.save(); g.globalAlpha = rs.flash; g.fillStyle = '#ffffff'; HUD.rr(g, 36, L.y0 - 4, 918, HUD.boardBottom(L) - L.y0 + 8, 18); g.fill(); g.restore(); }
    }
    if (o.footer !== false && bm.m > 1.9 && bm.loopU < 0) HUD.footer(g, { k: span(ctx, 'l26_final', 0.25, t) });
    if (o.plate !== false) drawPlates(ctx, g, t);
    if (o.note !== false) HUD.mapNote(g, { k: span(ctx, 'l03_note', 0.25, t) * (1 - span(ctx, 'l06_noteoff', 0.25, t)) });
  });
  _hudTop = (g) => {     // TOP layer
    const t = _hudT ?? t0;
    const bm = boardMode(ctx, t), L = HUD.boardLayout(bm.m, bm.dy + joltAt(ctx, t));
    if (o.cards !== false) for (let i = 0; i < 14; i++) {
      const c = cardAt(ctx, i, t, ph); if (!c || c.layer !== 'top') continue;
      if (c.streakFrom != null) HUD.streak(g, { x: c.x, y0: c.streakFrom - 20, y1: c.y, w: c.w * 0.5, k: 0.9 });
      HUD.spotCard(g, { spot: CARD_SPOT[i], ...c, seed: 7 });
    }
    const T13 = spotT(ctx, 13);
    if (o.tile !== false && t >= tm(ctx, 'h1_tab') && t < T13.leap && bm.loopU < 0) {
      const pulse = Math.max(span(ctx, 'l13_qpulse', 0.45, t) * (t < tm(ctx, 'l13_qpulse') + 0.45 ? 1 : 0), span(ctx, 'l19_qpulse', 0.45, t) * (t < tm(ctx, 'l19_qpulse') + 0.45 ? 1 : 0));
      HUD.lastPickTile(g, { k: span(ctx, 'h1_tab', 0.2, t), pulse });
    }
    const b = lineBeatAt(ctx, t);
    if (o.chip !== false && b && b.chip) {
      let tc = 0, prev = null; for (const bb of ctx.beats) { if (bb.start - 0.12 > t) break; if (bb.chip !== prev) tc = bb.start - 0.12; prev = bb.chip; }
      HUD.chip(g, { text: b.chip, k: tc <= 0.05 ? 1 : clamp((t - tc) / 0.2, 0, 1) });
    }
    if (o.tab !== false && t >= tm(ctx, 'h1_tab') && bm.loopU < 0) {
      if (_tabX == null) _tabX = 40 + HUD.chipWidth(g, 'MY RANKING') + 14;
      const s = slams(ctx, t);
      HUD.tab(g, { x: _tabX, n: s.n, k: span(ctx, 'h1_tab', 0.2, t), bump: s.n > 0 ? clamp((t - s.last) / 0.3, 0, 1) : 0 });
    }
  };
}
/** TOP layer: queue the moving cards + chip + tab + tile after everything the shot drew (called by the shots.js wrapper) */
export function hudAutoTop(ctx) { const f = _hudTop; _hudTop = null; if (f) ctx.fx.draw(f); }
function drawPlates(ctx, g, t) {
  for (let i = 0; i < 14; i++) {
    const S = SPOTS[i], T = spotT(ctx, i);
    if (t < T.reason || t > T.plateOff + 0.3 || t >= T.next) continue;   // hard cut at the next line: no plate of spot A under card B
    let text = S.plate, prev = null, swap = 1;
    if (i === 7 && t >= T.swap) { prev = S.plate; text = 'IT BITES'; swap = clamp((t - T.swap) / 0.2, 0, 1); }
    HUD.reasonPlate(g, { text, prev, swap, k: span(ctx, T.reason, 0.2, t), drop: span(ctx, T.plateOff, 0.25, t) });
  }
  const subs = [[tm(ctx, 'l04_sub'), spotT(ctx, 1).plateOff], [spotT(ctx, 11).reason, spotT(ctx, 11).plateOff], [spotT(ctx, 13).reason, spotT(ctx, 13).plateOff]];
  const nx = [spotT(ctx, 1).next, spotT(ctx, 11).next, spotT(ctx, 13).next];
  for (const [j, [a, b]] of subs.entries()) if (t >= a && t < b + 0.3 && t < nx[j]) HUD.subLine(g, { text: SUB, y: 1420, k: span(ctx, a, 0.25, t) * (1 - span(ctx, b, 0.25, t)), size: 30 });
}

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
function cr(p0, p1, p2, p3, u) { const u2 = u * u, u3 = u2 * u; return 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3); }
export function camPath(ctx, keys, u, apply = true) {
  const n = keys.length - 1, x = clamp(u, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const K = (j) => keys[clamp(j, 0, n)];
  const lerpV = (k) => { const a = toV(K(i - 1)[k]), b = toV(K(i)[k]), c = toV(K(i + 1)[k]), d = toV(K(i + 2)[k]); return V(cr(a.x, b.x, c.x, d.x, f), cr(a.y, b.y, c.y, d.y, f), cr(a.z, b.z, c.z, d.z, f)); };
  const spec = { pos: lerpV('pos'), look: lerpV('look'), fov: lerp(K(i).fov ?? 40, K(i + 1).fov ?? 40, f), roll: lerp(K(i).roll ?? 0, K(i + 1).roll ?? 0, f) };
  if (apply && ctx) ctx.cam.set(spec);
  return spec;
}
/** blend two camera specs (u 0..1, pass a pre-eased u) */
export const lerpCam = (a, b, u) => ({ pos: toV(a.pos).lerp(toV(b.pos), u), look: toV(a.look).lerp(toV(b.look), u), fov: lerp(a.fov ?? 40, b.fov ?? 40, u), roll: lerp(a.roll ?? 0, b.roll ?? 0, u) });
const TW_C = V(2, 0, -4);
/** look-dev'd framings (dev.js). Each returns { pos, look, fov } */
export const FRAMES = {
  /** frame 0 / tier beats / H1 / L26–L27: high three-quarter view from the SW; the diorama sits in y ≈ 700–1560 under the
   *  board, clean sky + fog behind the board. u 0..1 = the 6 % push-in of L01 (u = 0 at frame 0 and in the loop frames). */
  tableWide: (u = 0, o = {}) => { const k = 1 - (o.push ?? 0.06) * u, off = V(-150, 112, 178).multiplyScalar(k); if (o.yaw) off.applyAxisAngle(V(0, 1, 0), o.yaw);
    const pos = TW_C.clone().add(off); return { pos, look: aimLook(pos, TW_C, { fov: 30, frame: [0.47, 0.65] }), fov: 30 }; },
  /** spot beat: pin i + (−13, 15, 24)·dist, fov 36, pin base at frame (495, 1005), slow 6 % push over u.
   *  o: dist (1.3), yaw (rad, rotates the offset round the pin), up (m added to the camera height), fov, frame [sx, sy] */
  stageCam: (u = 0, o = {}) => {
    const p = o.at ? toV(o.at) : pinPos(o.spot ?? 0), d = (o.dist ?? 1.3) * (1 - 0.06 * u);
    const off = V(-13, 15 + (o.up ?? 0), 24).multiplyScalar(d); if (o.yaw) off.applyAxisAngle(V(0, 1, 0), o.yaw);
    const pos = p.clone().add(off), fov = o.fov ?? 36;
    return { pos, look: aimLook(pos, p, { fov, frame: o.frame ?? [STAGE.x / 1080, STAGE.base / 1920] }), fov, near: o.near ?? off.length() * 0.45 };
  },
  /** L14 / L15 / H2: low + close from the sea side, the open jaws face the camera (shark at pin 7 facing west) */
  sharkHero: (u = 0, o = {}) => { const p = pinPos(7), d = 1 - 0.1 * u; const pos = p.clone().add(V(-24, 5.2, 9).multiplyScalar(d)); return { pos, look: aimLook(pos, p.clone().add(V(-1, 2.2, 0)), { fov: 36, frame: [0.47, 0.52] }), fov: 36, near: 9 }; },
  /** L17: Wallside Watch in the stage zone, the wall climbing out of the top of the frame behind the board */
  wallStage: (u = 0) => { const w = MAP.WATCH, pos = V(14 + 2 * u, 10.5, 33 - 2 * u); return { pos, look: aimLook(pos, V(w.x - 1, 0.3, w.z + 2), { fov: 46, frame: [0.47, 0.53] }), fov: 46 }; },
  /** L22–L25: stageCam on pin 13 (Hungry Heights), 20 % wider so the skyline + streets fit */
  townStage: (u = 0, o = {}) => FRAMES.stageCam(u, { spot: 13, dist: 1.95, up: -6, fov: 40, ...o }),
  /** fn01's lowWatch (kept for reference) */
  lowWatch: (u = 0) => ({ pos: V(14, 2.2, 22), look: V(52, 16, 5), fov: 46 }),
};
export function frame(ctx, name, u = 0, o = {}) {
  const f = FRAMES[name](u, o);
  if (name === 'tableWide' && ctx.props && ctx.props.pins) { const z = ctx.props.pins.size; z.min = 120; z.max = 221; z.worldH = 3.4; }   // pins 1.3× on the map views
  if (o.offset) { f.pos.add(toV(o.offset)); f.look.add(toV(o.offset)); }
  ctx.cam.set({ pos: f.pos, look: f.look, fov: f.fov, roll: o.roll ?? 0 });
  if (f.near && o.clip !== false) clip(ctx, f.near, 4000);
  return f;
}
/** stageCam on spot i (o as FRAMES.stageCam) */
export function stage(ctx, i, u = 0, o = {}) { return frame(ctx, 'stageCam', u, { ...o, spot: i }); }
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

// ═════════════════════════════════════════════ HUSS ══════════════════════════════════════════════════════════════
/** call FIRST in the shot update: punch + shake + 0.3 s slow-mo; re-runs world() + the auto HUD at the warped time r.t
 *  (o.warp = false to skip that). Drive your own animation with r.t. */
export function huss(ctx, beat, o = {}) {
  const r = hussBeat(ctx, ctx.t, { who: null, face: null, beat, double: !!o.double, punch: 0.12, shake: 0.4, ...o });
  if (o.warp !== false) { world(ctx, r.t); hudTime(ctx, r.t); }
  return r;
}

// ═════════════════════════════════════════════ motion helpers ═══════════════════════════════════════════════════
/** ~count dots wandering inside circles (fn02 matchDots): groups [{ c: [x, z], r }]; prev + mix slide between layouts */
export function matchDots(dots, { count = 40, groups, prev = null, mix = 1, t = 0, seed = 5, thin = 0, keep = [], scale = 1.15 } = {}) {
  const r = rng(seed);
  const pick = (gs, i, rr) => { const g = gs[gs.length === 1 ? 0 : (i % gs.length)], a = rr[0] * Math.PI * 2, d = Math.sqrt(rr[1]) * g.r * 0.85, wa = a + t * (0.25 + rr[2] * 0.4) * (rr[3] > 0.5 ? 1 : -1); return [g.c[0] + Math.cos(wa) * d, g.c[1] + Math.sin(wa) * d]; };
  for (let i = 0; i < count; i++) {
    const rr = [r(), r(), r(), r()];
    let [x, z] = pick(groups, i, rr);
    if (prev && mix < 1) { const [px, pz] = pick(prev, i, rr); const m = ease.inOutCubic(mix); x = lerp(px, x, m); z = lerp(pz, z, m); }
    const s = keep.includes(i) ? scale * 1.25 : scale * (1 - smooth(clamp(thin * 1.6 - (i % 7) * 0.08, 0, 1)));
    dots.place(i, x, z, Math.max(0.001, s), 0.15 * Math.abs(Math.sin(t * 7 + i * 1.7)));
  }
  dots.commit(count);
}
/** L25: ~n dots rain from `top` m above into points round `c` (radius r) — u 0..1 (each dot lands at its own time) */
export function rainDots(dots, { c = [6, 30], r = 9, n = 60, u = 1, t = 0, top = 26, seed = 12, scale = 0.9, roofs = [] } = {}) {
  const R = rng(seed);
  for (let i = 0; i < n; i++) {
    const a = R() * Math.PI * 2, d = Math.sqrt(R()) * r, s0 = R() * 0.6, x = c[0] + Math.cos(a) * d, z = c[1] + Math.sin(a) * d;
    const k = clamp((u - s0) / 0.4, 0, 1);
    if (k <= 0) { dots.place(i, x, z, 0.001); continue; }
    const roof = roofs.length && i % 4 === 0 ? roofs[i % roofs.length] : 0;
    dots.place(i, x, z, scale, roof + top * (1 - ease.inQuad(k)) + (k >= 1 ? 0.12 * Math.abs(Math.sin(t * 6 + i)) : 0));
  }
  dots.commit(n);
}
/** a decaying hit on every word start of a line (escalating with the word index): 0..~1.4 */
export function wordPulse(ctx, line, t = ctx.t, decay = 9) { const b = beatOf(ctx, line); let p = 0; if (b) b.words.forEach((w, i) => { if (t >= w.start) p = Math.max(p, (0.55 + 0.12 * i) * Math.exp(-(t - w.start) * decay)); }); return p; }
/** pop k for a prop that appears at anchor a: 0 → overshoot → 1 over dur (outBack) */
export function popK(ctx, a, dur = 0.25, t = ctx.t) { const u = span(ctx, a, dur, t); return u <= 0 ? 0 : ease.outBack(u); }

// ═════════════════════════════════════════════ props (built once in init) ═══════════════════════════════════════
const HIDE = V(0, -50, 0);
export function initProps(ctx) {
  const P = ctx.props;
  P.pins = O.makeSpotPins(SPOTS);
  // stand-up icons: 1.2× bigger, a dark outline round the paper rim, low glow so the accent colour survives the bloom
  P.icons = SPOTS.map((s) => makeCutout(s.icon, { h: 3.6, aspect: 1, color: s.accent, glow: 0.05, outline: '#14161d' }));
  for (const ic of P.icons) ic.mat.color.setScalar(0.62);   // full sun + ACES would bleach the accents to pastel
  P.pinDust = makeParticles(14 * 16, { color: '#d8cfc0', size: 1.6, opacity: 0.7 });
  _W.root.add(P.pins.root, P.pinDust.root, ...P.icons.map((c) => c.root));
  P.shark = O.makeSharkJaw();
  P.dishes = [0, 1, 2].map(() => O.makeDish({ bowl: '#c3cedd', body: '#353c49', rim: '#1d222b' }));   // slate body, dark lip: reads on snow
  P.rift = O.makeRiftSwirl();
  P.flowersBlue = O.makeFlowerField({ n: 300, color: '#4f8dff', seed: 3 });
  P.flowersRed = O.makeFlowerField({ n: 300, color: '#ff3b2f', seed: 9, size: 0.22 });
  P.silo = O.makeSilo();
  P.pool = O.makePool();
  P.glowRing = O.makeGlowRing({ color: '#3fe0d0' });
  P.diamond = O.makeBallDiamond({ at: [MAP.PINS[12][0], MAP.PINS[12][1]], size: 11, yaw: -0.6 });
  P.skyline = O.makeSkyline();
  P.gas = O.makeGasStation();
  P.hut = O.makeHut();
  P.tear = O.makeDrop();
  P.chests = Array.from({ length: 12 }, () => O.makeChest());
  P.vaults = [O.makeVaultDoor(), O.makeVaultDoor()];
  P.towers = [O.makeTower(), O.makeTower()];
  P.dots = O.makePlayerDots(80);
  P.guard = makeCutout('guard', { h: 2.6, aspect: 0.72, color: '#2d3441', accent: '#ffffff', glow: 0.03, outline: '#0c0e13' });
  P.persons = [0, 1, 2].map(() => makeCutout('person', { h: 1.6, aspect: 0.72, glow: 0.04, color: '#f4f1ea', outline: '#14161d' }));
  P.sweat = makeCutout('personSweat', { h: 1.6, aspect: 0.72, glow: 0.04, color: '#f4f1ea', outline: '#14161d' });
  P.healer = makeCutout('personCross', { h: 1.6, aspect: 0.72, glow: 0.04, color: '#ffffff', accent: '#12c94f', outline: '#14161d' });
  for (const c of [...P.persons, P.sweat, P.healer]) c.mat.color.setScalar(0.85);   // white pictograms stay white, not blown out
  P.barrels = [0, 1, 2].map(() => makeCutout('barrelDrop', { h: 1.5, aspect: 0.8, color: '#a86b3c', accent: '#5ec8ff', glow: 0.05, outline: '#14161d' }));
  P.bomb = makeCutout('bomb', { h: 0.9, aspect: 1, glow: 0.1 });
  P.burst = makeCutout('burst', { h: 3.2, aspect: 1, glow: 0.9, color: '#ffd23a' });
  P.stoneFace = makeCutout('stoneFace', { h: 6, aspect: 0.82, glow: 0.12 });
  P.blaster = O.makeBlaster('long', { h: 1.0, glow: 0.04, color: '#ffa81f', accent: '#7a3f0c', outline: '#14161d' });   // solid amber object, not a white glow
  P.snow = makeParticles(260, { color: '#ffffff', size: 0.8, opacity: 0.85 });
  P.plus = makeParticles(40, { color: '#16d95a', size: 1.5, opacity: 1, additive: false, tex: 'plus' });   // solid saturated green: reads on the bright meadow
  P.dust = makeParticles(90, { color: '#cfc6b8', size: 1.4, opacity: 0.6 });
  P.patch = new THREE.Mesh(new THREE.CircleGeometry(1, 28), new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 1, transparent: true, opacity: 0.92, depthWrite: false }));
  P.patch.rotation.x = -Math.PI / 2; P.patch.receiveShadow = true; P.patch.renderOrder = 2;   // a dark ground patch (Peely's Point square)
  return P;
}
export const P = (ctx) => ctx.props;
const CUTS = ['guard', 'sweat', 'healer', 'bomb', 'burst', 'stoneFace', 'blaster'];
/** per-frame reset of every per-film prop to its neutral state (props persist across shots; random access = sequential) */
export function resetProps(ctx) {
  const Pp = ctx.props; if (!Pp || !Pp.shark) return;
  const rs = (o) => { o.root.position.set(0, 0, 0); o.root.rotation.set(0, 0, 0); o.root.scale.setScalar(1); };
  Pp.pins.size.min = 92; Pp.pins.size.max = 170; Pp.pins.size.worldH = 2.6; Pp.pins.safe = true; Pp.pins.depth(false);
  rs(Pp.shark); Pp.shark.set({ open: 0 });
  for (const d of Pp.dishes) { rs(d); d.set({ k: 1 }); }
  rs(Pp.rift); Pp.rift.set({ k: 0 });
  for (const f of [Pp.flowersBlue, Pp.flowersRed]) f.set({ k: 0 });
  rs(Pp.silo); Pp.silo.set({ k: 1 });
  Pp.pool.set(V(), 0); Pp.glowRing.set(V(), 0, 0);
  Pp.diamond.set({ k: 1, outline: 0 });
  Pp.skyline.set({ k: 0 });
  rs(Pp.gas); Pp.gas.set({ k: 1 }); rs(Pp.hut); Pp.hut.set({ k: 1 });
  Pp.tear.set(V(), 0);
  for (const c of Pp.chests) { c.root.position.copy(HIDE); c.root.rotation.set(0, 0, 0); c.root.scale.setScalar(1); c.set({}); }
  for (const v of Pp.vaults) { v.root.position.copy(HIDE); v.root.rotation.set(0, 0, 0); v.root.scale.setScalar(1); v.set({ open: 0, glow: 0 }); }
  for (const tw of Pp.towers) { tw.root.position.copy(HIDE); tw.root.rotation.set(0, 0, 0); tw.root.scale.setScalar(1); tw.set({ t: ctx.t, k: 1 }); }
  Pp.dots.resetColors(); Pp.dots.commit(0);
  for (const c of [...Pp.persons, ...Pp.barrels, ...CUTS.map((k) => Pp[k])]) { rs(c); c.setPop(1); }
  for (const pt of [Pp.snow, Pp.plus, Pp.dust]) { for (let i = 0; i < pt.n; i++) pt.hide(i); pt.commit(); }
  Pp.patch.position.set(0, -50, 0); Pp.patch.scale.setScalar(1); Pp.patch.rotation.z = 0;
}

// ═════════════════════════════════════════════ look ══════════════════════════════════════════════════════════════
export const COOL = {
  exposure: 1.0,
  ao: { radius: 0.9, intensity: 0.7, bias: 0.05, dither: 'ign' },
  bloom: { strength: 0.3, threshold: 0.82, knee: 0.6, radius: 1 },
  grade: { temperature: -0.13, tint: 0.035, saturation: 1.02, bleach: 0.04, contrast: 1.1, pivot: 0.42, blackPoint: 0.012, whitePoint: 1.0,
    lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], shadowTint: '#203558', shadowAmt: 0.22, highlightTint: '#e2e8ff', highlightAmt: 0.06 },
  fog: { color: '#8e8eaa', density: 0.0045, height: 0, falloff: 0.07, start: 6, max: 0.97, sky: 1, noise: 0.35, noiseScale: 0.02, wind: [0.8, 0, 0.3], glow: 0 },
  ca: 0.0015, vignette: 0.3, grain: 0.028, letterbox: 0, fade: null, fxaa: true, fx: true, dof: null,   // fx: the map pins live on the FX layer (crisp over haze)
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
const _cp = new THREE.Vector3(), _cr = new THREE.Vector3();
// close shots: hide the trees that would stand big + blurred in the lower frame between the lens and the subject
let _trees = null; const _tu = new THREE.Vector3(0, 3.4, 0); const _tm = new THREE.Matrix4(), _tz = new THREE.Matrix4().makeScale(0, 0, 0), _tv = new THREE.Vector3(), _tg = new THREE.Vector3();
// a near tree whose base falls below `below` is hidden only if it would reach up into the stage (its top above `top`) or
// sits inside the near clip; low foreground trees stay → depth in the lower third of the close shots
export const TREE_CULL = { on: true, maxDist: 90, frac: 0.8, below: 0.56, top: 0.6 };
function cullTrees(ctx, Wd) {
  if (!_trees) { const ims = Wd.trees.children.filter((m) => m.isInstancedMesh); _trees = { ims, base: ims.map((m) => Float32Array.from(m.instanceMatrix.array)), pos: [] };
    for (let i = 0; i < ims[0].count; i++) { ims[0].getMatrixAt(i, _tm); _trees.pos.push(new THREE.Vector3().setFromMatrixPosition(_tm)); } }
  const cam = ctx.camera; _tv.set(0, 0, -1).applyQuaternion(cam.quaternion);
  let D = Infinity; if (_tv.y < -0.02) { const k = (0.3 - _cp.y) / _tv.y; _tg.copy(_cp).addScaledVector(_tv, k); D = _cp.distanceTo(_tg); }
  const on = TREE_CULL.on && D < TREE_CULL.maxDist;
  _trees.ims.forEach((m, j) => m.instanceMatrix.array.set(_trees.base[j]));
  if (on) {
    for (let i = 0; i < _trees.pos.length; i++) {
      const p = _trees.pos[i], d = p.distanceTo(_cp); if (d > D * TREE_CULL.frac) continue;
      _pv.copy(p).project(cam); if (_pv.z > 1 || (-_pv.y * 0.5 + 0.5) < TREE_CULL.below || Math.abs(_pv.x) > 1.3) continue;
      if (d > cam.near * 1.6 + 3) { const yb = -_pv.y * 0.5 + 0.5; _pv.copy(p).add(_tu).project(cam); const yt = -_pv.y * 0.5 + 0.5; if (yt > TREE_CULL.top && yb - yt < 0.1) continue; }
      for (const m of _trees.ims) m.setMatrixAt(i, _tz);
    }
  }
  for (const m of _trees.ims) m.instanceMatrix.needsUpdate = true;
}
/** export as the shots module's renderFrame: projects queued labels with the final camera, fits the pins, billboards the
 *  icons, depth-sorts the fog, renders */
export function renderFrame(ctx) {
  projectAll(ctx);
  const Wd = _W, Pp = ctx.props;
  ctx.camera.updateMatrixWorld(true);
  _cp.setFromMatrixPosition(ctx.camera.matrixWorld);
  if (Pp && Pp.pins) {
    Pp.pins.fit(ctx.camera);
    _cr.set(1, 0, 0).applyQuaternion(ctx.camera.quaternion); _cr.y = 0; _cr.normalize();
    for (const ic of Pp.icons) if (ic.root.visible && !ic.noFace) {
      if (ic.side) { ic.root.position.addScaledVector(_cr, ic.side); ic.root.position.y = gy(ic.root.position.x, ic.root.position.z); }
      ic.root.rotation.set(0, Math.atan2(_cp.x - ic.root.position.x, _cp.z - ic.root.position.z), 0);
    }
  }
  if (Wd) cullTrees(ctx, Wd);
  if (Wd) {
    for (const Lr of Wd.fog.layers) { const d = Lr.userData.axis === 'y' ? Math.abs(_cp.y - Lr.userData.v) : Math.abs(_cp.x - Lr.userData.v); Lr.renderOrder = 50 + (3000 - d) * 0.005; }
    for (const g of Wd.fog.glyphs) { const d = g.s.position.distanceTo(_cp); g.s.renderOrder = 50 + (3000 - d) * 0.005; g.s.material.opacity *= smooth((d - 12) / 30); }
    Wd.fog.mist.renderOrder = 49;
  }
  lookRender(ctx);
}

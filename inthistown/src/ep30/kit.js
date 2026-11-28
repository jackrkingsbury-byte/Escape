/*
 * src/ep30/kit.js — ep30 "Five Lanterns" FOUNDATION: the one module every act imports.
 *
 *   import * as E from './kit.js';            // or named imports, everything below is exported from here
 *
 * What lives here (read sets.js for the set itself):
 *   • re-exports of the kits the acts use: THREE, look.js (focusOn, focusPull, lightOn, lookFrame, COLORS, MOODS),
 *     home.js (HOME, HOME_CAMS), props_home.js as K, every direct.js helper, util (clamp, lerp, smooth, ease, hash,
 *     noise1), engine (drawHussStamp), characters (DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED)
 *   • ROOMS camera boxes + configureDirect (done once at import: every helper gets DOF + subject light + bounds)
 *   • cast (narrator, family night/day, 7 cousins, their mom, the baker, two window neighbours) + bubbleAnchor
 *   • init(ctx): the hand-held / per-shot props on ctx.props (world props built by the set are aliased there too)
 *   • THE STORY STATE: pure functions of time driven only by the timeline (markers / word anchors). The set
 *     (sets.js) calls world(ctx, t) every frame BEFORE shot.update, so every act sees the same world at the same time
 *     without doing anything. Read the functions to know where things are; override per shot (see OVERRIDES below).
 *
 * Determinism: everything is a pure function of t (ctx.time() anchors) — no Math.random, no Date, no carried state.
 */
import * as THREE from 'three';
import { MAIN_V2, FAMILY_NIGHT, familySpec, COUSINS, NEIGHBOUR_MOM, BAKER } from '../cast.js';
import { HOME, HOME_CAMS } from '../kits/home.js';
import * as K from '../kits/props_home.js';
import { focusOn, focusPull, lightOn, lookFrame, COLORS, MOODS, renderFrame as lookRender } from '../lib/look.js';
import {
  configureDirect, boxBounds, closeUp, ecu, wide, ots, pov, insert, lowHero, topDown, dutch, pushIn, handheld, whipIn,
  dipWhite, bookend, hussBeat, hussFrame, shoot, blockingCheck, subjectPoint, aimLook, projectFrom,
} from '../direct.js';
import { clamp, lerp, smooth, ease, hash, noise1 } from '../lib/util.js';
import { drawHussStamp } from '../engine.js';
import { DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED, WALK_SPEED } from '../characters.js';

export {
  THREE, K, HOME, HOME_CAMS, focusOn, focusPull, lightOn, lookFrame, COLORS, MOODS,
  configureDirect, boxBounds, closeUp, ecu, wide, ots, pov, insert, lowHero, topDown, dutch, pushIn, handheld, whipIn,
  dipWhite, bookend, hussBeat, hussFrame, shoot, blockingCheck, subjectPoint, aimLook, projectFrom,
  clamp, lerp, smooth, ease, hash, noise1, drawHussStamp, DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED, WALK_SPEED,
};
export const renderFrame = lookRender;

// ═══════════════════════════════════════════════ direction ═══════════════════════════════════════════════════════
/** camera boxes (helper cameras slide toward the subject until inside). shot.room: 'hall' (default) | 'box' |
 *  'kitchen' | 'attic' | 'porch' | 'street' | null (unclipped) */
export const ROOMS = {
  hall: boxBounds([-1.15, 0.12, 0.15], [1.15, 3.25, 9.85]),
  box: boxBounds([-1.75, 0.12, -3.65], [1.75, 3.25, -0.3]),
  kitchen: boxBounds([-1.15, 0.12, 0.15], [5.3, 3.25, 9.85]),
  attic: boxBounds([-4.5, 3.8, -3.0], [4.5, 7.0, 9.5]),
  porch: boxBounds([-2.4, -0.5, 10.3], [2.4, 3.6, 15.5]),
  street: boxBounds([-40, -0.5, 10.3], [40, 12, 31]),
};
configureDirect({ focusOn, lightOn, bounds: (ctx) => { const r = ctx.shot && ctx.shot.room; return r === undefined ? ROOMS.hall : (r ? ROOMS[r] : null); } });

// ═══════════════════════════════════════════════ cast ════════════════════════════════════════════════════════════
// NIGHT outfits keep the plain ids (timeline bubbles say who: 'pip' / 'mom'); DAY outfits are re-id'd.
const cousinV2 = (c) => ({ ...c, v2: true });
export const COUSIN_IDS = COUSINS.map((c) => c.id);                   // cousin1 … cousin7
export const cast = {
  me: MAIN_V2.me,
  mom: FAMILY_NIGHT.mom, dad: FAMILY_NIGHT.dad, pip: FAMILY_NIGHT.pip,
  momDay: familySpec('mom', 'day', { id: 'momDay' }), dadDay: familySpec('dad', 'day', { id: 'dadDay' }),
  pipDay: familySpec('pip', 'day', { id: 'pipDay' }),
  ...Object.fromEntries(COUSINS.map((c) => [c.id, cousinV2(c)])),
  neighbourMom: { ...NEIGHBOUR_MOM, v2: true },
  // last fix: the baker reads as a WOMAN from the front (the narration says 'she'): shoulder-length silver hair framing
  // her face (the kit's back bun never showed head-on), a rose tee + skirt under the white bib apron, glasses kept
  baker: { ...BAKER, hair: { style: 'long', color: '#cfc6ba' }, top: { style: 'tee', color: '#e48aa0', accent: '#ffffff' },
    bottom: { style: 'skirt', color: '#6a5a7a' }, v2: true },
  // the two neighbours in the lit window of the 2-lantern porch across the street (S09)
  winA: { id: 'winA', skin: '#c68642', hair: { style: 'short', color: '#1a120c' }, top: { style: 'jumper', color: '#4f7cc9', accent: '#fff' },
    bottom: { style: 'pants', color: '#3a3d46' }, shoes: '#222', accessories: ['glasses'], scale: 1.04, build: 1.15, v2: true },
  winB: { id: 'winB', skin: '#c68642', hair: { style: 'long', color: '#2b1d14' }, top: { style: 'cardigan', color: '#e8837a', accent: '#f3ecd8' },
    bottom: { style: 'skirt', color: '#2f3e6b' }, shoes: '#222', accessories: [], scale: 1.0, build: 0.95, v2: true },
};
/** chat-bubble tails: 'pip' / 'mom' / 'dad' point at whichever outfit of that person is in the current shot */
export function bubbleAnchor(ctx, who) {
  for (const id of [who, who + 'Day']) { const ch = ctx.cast[id]; if (ch && ch.root && ch.root.parent) return ch; }
  return undefined;
}

// ═══════════════════════════════════════════════ small helpers ═══════════════════════════════════════════════════
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** ctx.add + absolute position/yaw (props in setup) */
export const put = (ctx, obj, pos, rotY = 0, parent) => { ctx.add(obj, parent); obj.position.set(...pos); obj.rotation.set(0, rotY, 0); return obj; };
/** world position of a joint (call AFTER posing) + a local offset */
export function jointWorld(ch, joint, off = [0, 0, 0]) { ch.root.updateMatrixWorld(true); return ch.joints[joint].localToWorld(V(...off)); }
/** hand-held prop: position (and optionally orientation) from the posed hand every frame. hand 'handR' | 'handL' |
 *  'both' (midpoint); off = world offset; aim = world point the prop's +Z should face (optional) */
export function holdProp(ctx, ch, prop, { hand = 'handR', off = [0, 0, 0], aim = null, yaw = null } = {}) {
  const p = hand === 'both' ? jointWorld(ch, 'handR').lerp(jointWorld(ch, 'handL'), 0.5) : jointWorld(ch, hand);
  prop.position.copy(p).add(V(...off));
  if (aim) prop.lookAt(aim.isVector3 ? aim : V(...aim));
  else if (yaw != null) prop.rotation.set(0, yaw, 0);
  return prop;
}
/** time of an anchor ('b05', 'b05.w3', 'flip+0.6', 12.3) */
export const T = (ctx, a) => ctx.time(a);
const ramp = (t, a, dur) => smooth(clamp((t - a) / dur, 0, 1));
const pulseAt = (t, a, dur) => (t < a || t > a + dur ? 0 : Math.sin(Math.PI * (t - a) / dur));

// ═══════════════════════════════════════════════ STORY EVENTS (time anchors) ═════════════════════════════════════
// Every moving part is keyed to these. Word anchors are 0-based ('b01.w11' = "heart"). Resolve with ctx.time(EV.x).
export const EV = {
  heartFlare: 'b01.w11',          // 3.08  S03: the blank lantern (i 4) flares on "heart"
  heave: 'b02',                   // 4.51  H1: wardrobe heaved upright across Pip's door (2nd HUSS 'b02.h1' = 4.72)
  heaveThud: 'b02.h1+0.08',       // 4.80  wardrobe thuds upright: dust puff, family photo rattles
  countPulse: 'b03.w0',           // 5.14  S06 count: lanterns pulse 1-2-3-4-5, 0.2 s apart (5.14 … 5.94)
  bub1: 'bub1',                   // 8.01  Pip's bubble
  cousinCross0: 's11-1.22',       // 10.05 cousin i crosses next door's doorstep at +COUSIN_DT·i; next-door lantern i lights (critic fix: 7th lit by ≈ 11.6, ≥ 0.5 s on seven in S11)
  neighbourDoor: 's10+0.02',      // 9.90 next door's front door bangs open (stays open)
  bakerPulse: 'tilt12',           // 13.04 the baker's 3 lanterns lub-dub once
  bakerAttic: 's13',              // 13.83 baker's attic (our attic dressed: loaf, 4 eye glints, 2 ringed tails) until b05
  broomTap: 'b05+0.1',            // 15.24 S14 broom taps lantern 5 (again at +0.45) → tag still swinging in S15
  hatchPop: 'b08',                // 21.94 H2: the hatch pops open (dust pours)
  hatchSlam: 'b09.w5',            // 23.65 "slams": hatch bangs shut, the ladder tips over
  pipDoorOpen: 's22-0.05',        // 24.86 Dad in Pip's open doorway; the wardrobe is pushed aside
  nextEvening: 'b10',             // 26.01 time jump: golden dusk, parcel on the top step, Mom walks out
  lanternsOut: 'b10.w8',          // 27.92 "2" (critic fix: was 'go' 28.48 → the fold finished after the cut): MOM (i 0) and blank (i 4) go out with smoke and fold
  flip: 'flip',                   // 28.99 midpoint: dusk → night over 0.6 s (dusk_to_night nightMix)
  momHome: 'b12',                 // 32.30 front door opens, Mom steps in
  relight: 'b12+0.1',             // 32.40 MOM + blank unfold and relight together (critic fix: lit by ≈ 32.75, ≥ 0.3 s on five before the S27b cut)
  tinTurn: 'tin_turn',            // 35.56 Dad turns to hide the tin
  fridge: 'b13',                  // 36.29 midnight: fridge open (until b13 end + 0.2)
  hammer: 's33',                  // 39.88 three hammer blows (+0, +0.11, +0.22), strip flickers; box-room light on from here
  h3: 'b15',                      // 43.14 H3: the door holds (no flicker)
  feet: 's37+0.1',                // 44.31 two foot shadows walk into the strip and stop
  shoesKick: 'b18+0.15',          // 46.66 my sneaker kicks the doormat shoes
  doorOpens: 'b19.h1-0.06',       // 48.10 the box-room door swings open by itself
  cribLand: 'b20.w5-0.12',        // 49.59 I land: the crib's sides fall flat
  morning: 'b23',                 // 61.22 dip through white (centre) → morning, front door open, morning lantern row
  sixthLights: 'b23.w5-0.3',      // 62.37 the sixth lantern unfolds; flare peak ≈ 62.63 ("lights")
  thump: 's54+0.29',              // 63.51 "thumps": dust sifts from the hatch edges
  stoolsBack: 'b24',              // 64.30 stool + ladder under the hatch again (S55)
  hatchLift: 'b25',               // 67.58 H5: the hatch lifts a hand's width; the ringed tail flicks (4 frames)
};
export const COUSIN_DT = 0.18;   // s between cousins at next door's doorstep

// ═══════════════════════════════════════════════ LIGHTING SCRIPT ═════════════════════════════════════════════════
/** lighting preset + recommended shot options per story time (use for the shot def's `lighting`/`options`). */
/** low raking dusk sun from the west for exterior shots (long shadows across the lawns) */
export const DUSK_SUN = [-0.85, 0.2, 0.5];
export const DUSK_OUT = { outdoors: true, sunDir: DUSK_SUN };
export const LIGHTING = [
  { from: 0, to: 'b04', lighting: 'night_lamp', note: 'hook: hall at night, table lamp = key, lantern glow through the glass' },
  { from: 'b04', to: 'b06', lighting: 'dusk', options: { outdoors: true, sunDir: DUSK_SUN }, note: 'street + porches at warm dusk (exterior shots: outdoors true, sunDir DUSK_SUN: low raking from the west; sets.js darkens outdoor dusk exposure to 0.74)' },
  { from: 'b06', to: 's17', lighting: 'night_lamp', note: 'S16 Pip at the gap, lamp on' },
  { from: 's17', to: 'b10', lighting: 'night_torch', note: 'the hunt: torch only (aim ctx.set.torch or K.makeTorchProp in hand)' },
  { from: 'b10', to: 'flip', lighting: 'dusk_to_night', options: { nightMix: 0 }, note: 'next evening, golden dusk (nightMix 0)' },
  { from: 'flip', to: 'b12', lighting: 'dusk_to_night', note: 'midpoint: nightMix = progress(flip, flip+0.6) — world() drives it' },
  { from: 'b12', to: 'b13', lighting: 'night_lamp', options: { lamp: 0, kitchenLight: 0.45 }, note: 'night-dark: lamp off, moon, warm kitchen sliver' },
  { from: 'b13', to: 's33', lighting: 'dark_practical', options: { practical: 'fridge' }, note: 'midnight: the open fridge is the single practical' },
  { from: 's33', to: 'b20', lighting: 'dark_practical', options: { practical: 'strip' }, note: 'the strip under the box-room door (H4: door opens, box light floods out)' },
  { from: 'b20', to: 'b23', lighting: 'boxroom_lamp', note: 'box room reveal: floor work lamp is the key; hall dark; lanterns glow at the far end' },
  { from: 'b23', to: 1e9, lighting: 'morning', options: { shafts: 0.4 }, note: 'morning sun, front door open (world)' },
];
export function lightingAt(ctx, t = ctx.t) {
  for (const L of LIGHTING) if (t >= T(ctx, L.from) && t < T(ctx, L.to)) return L;
  return LIGHTING[LIGHTING.length - 1];
}

// ═══════════════════════════════════════════════ LANTERNS ════════════════════════════════════════════════════════
export const TAGS_NIGHT = ['MOM', 'DAD', 'ME', 'PIP', '', null];
export const TAGS_MORNING = ['MOM', 'DAD', 'ME', 'PIP', 'BABY', ''];
export const isMorning = (ctx, t = ctx.t) => t >= T(ctx, EV.morning);
/** which of our two rows is live: 'night' (tags MOM DAD ME PIP + blank, 6th folded) | 'morning' (5th = BABY crayon) */
export const ourRowName = (ctx, t = ctx.t) => (isMorning(ctx, t) ? 'morning' : 'night');
/** our porch, lantern i (0 = MOM … 4 = blank/BABY, 5 = sixth): a makeLantern state (preset or event script) at t */
export function ourLanternState(ctx, i, t = ctx.t) {
  if (isMorning(ctx, t)) return i < 5 ? 'lit' : { initial: 'folded', events: [{ at: T(ctx, EV.sixthLights), do: 'light' }] };
  if (i === 5) return 'folded';
  const ev = [];
  if (i === 4) ev.push({ at: T(ctx, EV.heartFlare) - 0.04, do: 'flare' }, { at: T(ctx, EV.broomTap), do: 'tap' }, { at: T(ctx, EV.broomTap) + 0.45, do: 'tap', amount: 0.8 });
  ev.push({ at: T(ctx, EV.countPulse) + 0.2 * i, do: 'pulse' });
  if (i === 0 || i === 4) ev.push({ at: T(ctx, EV.lanternsOut) + (i === 4 ? 0.06 : 0), do: 'out' }, { at: T(ctx, EV.relight), do: 'light' });
  return { initial: 'lit', events: ev };
}
/** how many of OUR lanterns are lit at t (what the story says: 5, then 3 in b10–b12, 5, 6 in the morning) */
export function ourLitCount(ctx, t = ctx.t) {
  if (isMorning(ctx, t)) return t >= T(ctx, EV.sixthLights) + 0.3 ? 6 : 5;
  return t >= T(ctx, EV.lanternsOut) + 0.1 && t < T(ctx, EV.relight) + 0.2 ? 3 : 5;
}
/** next door (7 hooks, i = 0 leftmost seen from the street… hook order of home.js): folded until cousin i crosses */
export function nextDoorLanternState(ctx, i, t = ctx.t) {
  return { initial: 'folded', events: [{ at: cousinCrossTime(ctx, i) - 0.08, do: 'light' }] };
}
export function bakerLanternState(ctx, i, t = ctx.t) {
  return { initial: 'lit', events: [{ at: T(ctx, EV.bakerPulse) + 0.05 * i, do: 'pulse' }, { at: T(ctx, EV.bakerPulse) + 0.35 + 0.05 * i, do: 'pulse', amount: 0.7 }] };
}
/** the two-lantern porch across the street (S09) and the 4-lantern one: always lit */
export const oppLanternState = () => 'lit';

// ═══════════════════════════════════════════════ COUSINS NEXT DOOR (b04, b05, S49 flash) ═════════════════════════
export const cousinCrossTime = (ctx, i) => T(ctx, EV.cousinCross0) + COUSIN_DT * i;
const NB = HOME.NEIGHBOURS[0].x;            // next door's centre x (12.5)
const PY = HOME.PORCH_Y, GY = HOME.GROUND_Y;
// conga path: along the pavement from the west → up their path → steps → doorstep → inside (then: the lit window)
const CPATH = [[NB - 8.0, GY + 0.05, 17.7], [NB, GY + 0.05, 17.3], [NB, GY, 13.45], [NB, PY, 12.45], [NB, PY, 10.25], [NB + 0.6, 0, 9.0]];
const segLen = CPATH.slice(1).map((p, i) => Math.hypot(p[0] - CPATH[i][0], p[1] - CPATH[i][1], p[2] - CPATH[i][2]));
const DIST_TO_STEP = segLen[0] + segLen[1] + segLen[2] + segLen[3];
export const COUSIN_SPEED = 2.6;   // m/s (sprint pose speed ≈ 1.15 at scale 0.68)
function alongPath(d) {
  let k = 0; while (k < segLen.length - 1 && d > segLen[k]) { d -= segLen[k]; k++; }
  const u = clamp(d / segLen[k], 0, 1), a = CPATH[k], b = CPATH[k + 1];
  return { pos: [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], yaw: Math.atan2(b[0] - a[0], b[2] - a[2]) };
}
/** where cousin i (0-based → id cousin{i+1}) is at t and what they do. Phases: 'run' (the conga: sprint along the
 *  pavement, up their path and through the banging door; cousin i crosses the doorstep at cousinCrossTime(i), and
 *  next door's lantern i lights as they do), 'window' (one of seven heads at their lit window, rest of b04), 'rail'
 *  (b05 on: grinning + waving at OUR porch along their porch rail; S14 / S49 flash).
 *  → { id, phase, pos [x,y,z], yaw, action, params, face }  (pose with ch.pose(action, t, params)) */
export function cousinAt(ctx, i, t = ctx.t) {
  const id = COUSIN_IDS[i];
  if (t >= T(ctx, 'b05') - 0.1) {                         // at the rail of their porch, facing our house (−x)
    const x = NB - 2.05 + 0.2 * (i % 2), z = 10.9 + i * 0.22;
    return { id, phase: 'rail', pos: [x, PY, z], yaw: -Math.PI / 2 + 0.06 * (i - 3), action: i % 2 ? 'wave' : 'cheer', params: { speed: 0.9 + 0.1 * (i % 3) }, face: i % 3 ? 'grin' : 'laugh' };
  }
  const d = (t - cousinCrossTime(ctx, i)) * COUSIN_SPEED + DIST_TO_STEP;
  if (d < DIST_TO_STEP + segLen[4]) { const p = alongPath(Math.max(0, d)); return { id, phase: 'run', pos: p.pos, yaw: p.yaw, action: 'sprint', params: { speed: 1.15 }, face: 'grin' }; }
  // critic fix: the seven heads cheer in next door's OPEN DOORWAY, straight under their seven lanterns (the window sat
  // outside the S11 frame); a staggered double row just inside the door (the run path ends at [NB + 0.6, 0, 9.0])
  return { id, phase: 'window', pos: [NB - 0.48 + 0.16 * i, 0, 9.55 - 0.32 * (i % 2)], yaw: 0.08 * (3 - i), action: 'cheer', params: { speed: 0.8 + 0.07 * i }, face: 'grin' };
}
/** the cousins' mom: on the path outside with two shopping bags (b04); at their door from b05 */
export function neighbourMomAt(ctx, t = ctx.t) {
  if (t >= T(ctx, 'b05') - 0.1) return { phase: 'door', pos: [NB + 0.4, PY, 10.6], yaw: -Math.PI / 2 + 0.3, action: 'idle', params: { reachL: 'side', reachR: 'belly' }, face: 'smile' };
  return { phase: 'path', pos: [NB - 0.55, GY, 17.2], yaw: Math.PI - 0.25, action: 'idle', params: { reachL: 'side', reachR: 'side' }, face: 'smile' };
}
/** the baker alone at her lit window (b04): looks up nervously, counts on her fingers from 'tilt12' */
export function bakerAt(ctx, t = ctx.t) {
  // critic fix: she stands on her porch at the (shut) door, straight under her three lanterns and the BAKERY sign, so
  // face + 3 lanterns + the whole sign share one frame (her window sat 2.5 m to the side)
  const counting = t >= T(ctx, EV.bakerPulse);
  return { pos: [HOME.NEIGHBOURS[1].x + 0.15, PY, 10.55], yaw: 0.1, action: 'idle', params: counting ? { reachR: 'chest', reachL: 'chest', headPitch: -0.35 } : { headPitch: -0.45, reachL: 'chin' }, face: counting ? 'scared' : 'sweat' };
}
/** place + pose every street extra that is in the current shot's cast (cousins, neighbourMom, baker, winA/winB) and
 *  give them their bags. Call in update. Returns { cousins: [states] }. */
export function stageStreet(ctx, t = ctx.t) {
  const inShot = (id) => ctx.cast[id] && ctx.cast[id].root && ctx.cast[id].root.parent;
  const out = { cousins: [] };
  COUSIN_IDS.forEach((id, i) => {
    if (!inShot(id)) return;
    const s = cousinAt(ctx, i, t); out.cousins.push(s);
    ctx.place(id, s.pos, { yaw: s.yaw });
    ctx.cast[id].pose(s.action, t + i * 0.37, s.params); ctx.cast[id].face(s.face, t);
  });
  if (inShot('neighbourMom')) { const s = neighbourMomAt(ctx, t); ctx.place('neighbourMom', s.pos, { yaw: s.yaw }); ctx.cast.neighbourMom.pose(s.action, t, s.params); ctx.cast.neighbourMom.face(s.face, t); out.neighbourMom = s; }
  if (inShot('baker')) { const s = bakerAt(ctx, t); ctx.place('baker', s.pos, { yaw: s.yaw }); ctx.cast.baker.pose(s.action, t, s.params); ctx.cast.baker.face(s.face, t); out.baker = s; }
  const win = ctx.set.anchors['opp.window'];
  if (win) {
    const w = win.getWorldPosition(V(0, 0, 0));
    if (inShot('winA')) { ctx.place('winA', [w.x - 0.35, w.y, w.z], { yaw: Math.PI + 0.2 }); ctx.cast.winA.pose('idle', t, { reachL: 'chest' }); ctx.cast.winA.face('smile', t); }
    if (inShot('winB')) { ctx.place('winB', [w.x + 0.4, w.y, w.z + 0.1], { yaw: Math.PI - 0.25 }); ctx.cast.winB.pose('laugh', t, {}); ctx.cast.winB.face('laugh', t); }
  }
  return out;
}

// ═══════════════════════════════════════════════ MOM (b10 out, b12 in) ═══════════════════════════════════════════
/** Mom's walk out of the house (b10, golden dusk) and home again (b12). Mom wears the robe at night in the script,
 *  but outdoors in b10/b12 the night cast id 'mom' is used (her robe/bun silhouette is the 'it'); add P.shopBag
 *  to her hand.  → { pos, yaw, action: 'walk' | 'idle', params, face } or null when she is off this path. */
export function momWalkAt(ctx, t = ctx.t) {
  const a = T(ctx, 'b10'), out = T(ctx, EV.lanternsOut);
  if (t >= a - 0.2 && t < T(ctx, 'flip')) {                 // porch → down the steps; last step leaves the porch on "go"
    const P0 = [0.35, PY, 10.7], P1 = [0.2, PY, 12.5], P2 = [0.1, GY, 13.5];
    const u = clamp((t - a) / (out - a), 0, 1.4);
    const pos = u < 0.7 ? P0.map((v, k) => lerp(v, P1[k], u / 0.7)) : P1.map((v, k) => lerp(v, P2[k], clamp((u - 0.7) / 0.3, 0, 1.6)));
    if (u >= 1) pos[2] = 13.5 + (t - out) * 1.0;
    return { phase: 'leaving', pos, yaw: 0.05, action: 'walk', params: { speed: 1.15 }, face: 'smile' };
  }
  if (t >= T(ctx, 'flip') && t < T(ctx, 'b12')) {           // S26: small, walking away under the street lamp
    const z = 25.2 + (t - T(ctx, 's26')) * 1.0;
    return { phase: 'street', pos: [1.0, GY + 0.05, z], yaw: 0.08, action: 'walk', params: { speed: 1.0 }, face: 'neutral' };
  }
  if (t >= T(ctx, 'b12') && t < T(ctx, 's27') + 1) {        // S27a: home again, up the garden path to the steps
    // polish r2: she comes up the path BEYOND the lantern beam (z 14.5 → 13.4, ground level) so, through S23's lens,
    // she stays small under the row and never covers a disc or tag while MOM + blank relight (the old path walked her
    // over the doorstep into a medium close-up whose bun covered the middle of the row)
    const u = clamp((t - T(ctx, 'b12')) / 0.88, 0, 1);
    return { phase: 'home', pos: [0.1, GY, lerp(14.5, 13.4, u)], yaw: Math.PI - 0.05, action: 'walk', params: { speed: 1.1 }, face: 'smile' };
  }
  return null;
}

// ═══════════════════════════════════════════════ DOORS / HATCH / FRIDGE / STRIP (home options) ═══════════════════
/** front door: shut; open for Mom coming home (b12, S27a); wide open every morning shot */
export function frontDoorAt(ctx, t = ctx.t) {
  if (isMorning(ctx, t)) return 1;
  const h = T(ctx, EV.momHome);
  return 0.85 * ramp(t, h - 0.3, 0.3) * (1 - ramp(t, T(ctx, 's27b') + 0.15, 0.5));
}
/** Pip's door: the dark crack (gap behind the wardrobe) → wide open for Dad (S22) → ajar (b10–b12, S25 she peeks) →
 *  shut with the NO BROTHERS sign (midnight) → open in the morning */
export function pipDoorAt(ctx, t = ctx.t) {
  if (isMorning(ctx, t)) return 0.55;
  if (t < T(ctx, EV.pipDoorOpen)) return 0.1;
  if (t < T(ctx, 'b10')) return 0.9;
  if (t < T(ctx, 'b13')) return 0.38;
  return 0.03;
}
/** attic hatch: pops 0.75 on H2, slams on "slams", lifts a hand's width on H5 */
export function hatchAt(ctx, t = ctx.t) {
  const pop = T(ctx, EV.hatchPop), slam = T(ctx, EV.hatchSlam);
  if (t >= pop && t < slam + 0.1) return 0.75 * ramp(t, pop + 0.02, 0.22) * (1 - ramp(t, slam, 0.09));
  const lift = T(ctx, EV.hatchLift);
  if (t >= lift) return 0.13 * ramp(t, lift + 0.02, 0.16);
  return 0;
}
export const fridgeAt = (ctx, t = ctx.t) => (t >= T(ctx, 'b13') - 0.3 && t < T(ctx, 'b13.end') + 0.2 ? 1 : 0);
export const hammerTimes = (ctx) => { const h = T(ctx, EV.hammer); return [h, h + 0.11, h + 0.22, T(ctx, 'b14.w1') + 0.25, T(ctx, 'b14.w4') + 0.1]; };
/** box-room door: shut until H4's second hit, then it swings wide by itself (Dad's hand on the inside handle) */
export const boxDoorAt = (ctx, t = ctx.t) => (isMorning(ctx, t) ? 1 : ramp(t, T(ctx, EV.doorOpens), 0.16));
/** box-room work lamp (Dad working): on from the first hammer blow until morning */
export const boxLightAt = (ctx, t = ctx.t) => (t >= T(ctx, EV.hammer) - 0.02 && !isMorning(ctx, t) ? 1 : 0);
/** the strip under the box-room door: dips on each hammer blow (not on H3), × door shut */
export function stripAt(ctx, t = ctx.t) {
  if (!boxLightAt(ctx, t)) return 0;
  let v = 1;
  for (const h of hammerTimes(ctx)) if (t >= h) v -= 0.65 * Math.exp(-(t - h) * 22);
  return clamp(v, 0.2, 1) * (1 - boxDoorAt(ctx, t));
}
/** two foot shadows walk into the strip and stop (from 'feet' until the door opens) */
export function stripFeetAt(ctx, t = ctx.t) {
  const f = T(ctx, EV.feet);
  if (t < f || boxDoorAt(ctx, t) > 0.05) return null;
  const a = ramp(t, f, 0.3), b = ramp(t, f + 0.32, 0.3), feet = [{ x: lerp(-0.75, -0.13, a), w: 0.16 }];
  if (t >= f + 0.32) feet.push({ x: lerp(0.78, 0.14, b), w: 0.16 });
  return feet;
}

// ═══════════════════════════════════════════════ PROPS IN THE WORLD ══════════════════════════════════════════════
/** the wardrobe: 'drag' (lying on its back in the hall centre, moving toward the door at DRAG speed — S01),
 *  'heave' (b02: tilt 1 → 0, pivoting up against Pip's door: drive it with hussBeat's warped time), 'door' (upright,
 *  DOORS against Pip's door, its plain blue back to the hall, 6 cm gap at the latch edge for her eye; origin = the bottom-back edge, so heaving up from lying pivots there), 'aside' (pushed north against the west wall
 *  from S22 on). → { mode, pos, yaw, tilt, thudAt } */
export function wardrobeAt(ctx, t = ctx.t) {
  const h = T(ctx, EV.heave), up = T(ctx, EV.heaveThud);
  if (t < h - 0.08) return { mode: 'drag', pos: [0.12, 0, 8.25 + 0.228 * 0.6 * clamp(t, 0, 4.4)], yaw: 0.22, tilt: 1 };
  if (t < up) return { mode: 'heave', pos: [-0.87, 0, 7.92], yaw: -Math.PI / 2, tilt: 1 - smooth(clamp((t - h) / (up - h), 0, 1)), thudAt: up };
  if (t < T(ctx, EV.pipDoorOpen)) return { mode: 'door', pos: [-0.87, 0, 7.92], yaw: -Math.PI / 2, tilt: 0, thudAt: up };
  return { mode: 'aside', pos: [-0.87, 0, 6.8], yaw: -Math.PI / 2 + 0.06, tilt: 0 };
}
/** HATCH REACH with the 2.75 m soffit (home.js table): standing on the 0.62 m STOOL my head top is at 2.62 and my
 *  palms reach the hatch (pushUp u 0.85 → 1 pops it); Pip needs the 1.35 m LADDER for palms on the hatch.
 *  The night "step stool" = the stool: under the hatch from b07, tips over on "slams", gone from b10; back in the
 *  morning (b24 on) beside the ladder (Pip's).  → null | { pos, yaw, tipAt } */
export function stoolAt(ctx, t = ctx.t) {
  if (t >= T(ctx, 'b07') - 0.3 && t < T(ctx, 'b10')) return { pos: [0.0, 0, 6.6], yaw: Math.PI, tipAt: T(ctx, EV.hatchSlam) };
  if (t >= T(ctx, EV.stoolsBack) - 0.4) return { pos: [0.52, 0, 6.6], yaw: Math.PI, tipAt: null };
  return null;
}
/** the 1.35 m step ladder: Pip's, morning only (b24 on), left of the stool under the hatch */
export function ladderAt(ctx, t = ctx.t) { return t >= T(ctx, EV.stoolsBack) - 0.4 ? { pos: [-0.52, 0, 6.6], yaw: Math.PI } : null; }
/** S20 (head + torch up through the hatch into the attic) needs my eyes above the attic floor (3.65): the stool
 *  cannot do it — cheat my root to y = HEAD_THROUGH_Y in that top-down shot (only head + shoulders are seen) */
export const HEAD_THROUGH_Y = 2.05;
/** the crib: 'half' in the box room → wrecked flat on the landing (fallAt) → the morning rebuild in the hall */
export function cribAt(ctx, t = ctx.t) {
  if (isMorning(ctx, t)) return { where: 'hall', pos: [0.32, 0, 8.05], yaw: 0.18, sides: [0.15, 0, 0, 1] };
  const land = T(ctx, EV.cribLand);
  return { where: 'box', anchor: 'box.crib', fallAt: t >= land - 1 ? land : null, sides: t < land ? undefined : null };
}
export const parcelAt = (ctx, t = ctx.t) => (t >= T(ctx, 'b10') - 0.1 ? { pos: [-0.62, PY, 11.55], yaw: 0.35, socks: t >= T(ctx, 's49b') - 0.1 ? 0.85 : 0 } : null);

// ═══════════════════════════════════════════════ PEOPLE STATE HELPERS ════════════════════════════════════════════
/** Pip's blanket at night: 'clutch' while she is scared at her door (b01–b09), 'drag' otherwise; false by day */
export function pipBlanketAt(ctx, t = ctx.t) {
  if (isMorning(ctx, t)) return false;
  return t < T(ctx, 'b10') ? 'clutch' : 'drag';
}
/** which outfit ids are right at t: night ids before the morning, day ids after */
export const momId = (ctx, t = ctx.t) => (isMorning(ctx, t) ? 'momDay' : 'mom');
export const dadId = (ctx, t = ctx.t) => (isMorning(ctx, t) ? 'dadDay' : 'dad');
export const pipId = (ctx, t = ctx.t) => (isMorning(ctx, t) ? 'pipDay' : 'pip');
/** where the paint tin is: Dad holds it behind his back in b12 (S27: act code, manual) → box room from b13 */
export const tinAt = (ctx, t = ctx.t) => (t >= T(ctx, 'b12') && t < T(ctx, 'b13') ? 'dad' : 'box');

// ═══════════════════════════════════════════════ world(): the set calls this every frame ═════════════════════════
/** OVERRIDES (per shot):
 *   • a home option that the shot def lists in `options` is never touched by world() (static override);
 *   • any option can be re-set in shot.update (ctx.set.set(k, v)) — shot.update runs AFTER world() every frame;
 *   • options: { manual: ['wardrobe', 'lanterns', 'ladder', 'stool', 'crib', 'tin', 'parcel', 'doormat', 'photo',
 *       'drawings', 'tail', 'attic', 'dust'] } → world() leaves those props alone (you ctx.add / move / set them);
 *       never ctx.add a world prop without listing it in manual;
 *   • options: { worldT: 15.4 } → world() shows the world as it was at that time (flash-cuts S46/S47/S49);
 *   • options: { world: false } → world() does nothing at all this shot.
 *  Home options world() drives (when not listed in the shot's options): frontDoorOpen, pipDoorOpen, hatchOpen,
 *  fridgeOpen, boxDoorOpen, boxRoomLight, strip, stripFeet, porchGlow, nightMix (only in dusk_to_night), shoes. */
export function world(ctx, set, t0) {
  const def = ctx.shot || {}, so = def.options || {};
  if (so.world === false) return;
  const t = so.worldT != null ? so.worldT : t0;
  const manual = new Set(so.manual || []);
  const opt = (k, v) => { if (!(k in so) && set.options[k] !== v) set.set(k, v); };
  const W = set.world;
  // ── home options
  const L = set.options.lighting;
  opt('frontDoorOpen', frontDoorAt(ctx, t));
  opt('pipDoorOpen', pipDoorAt(ctx, t));
  opt('hatchOpen', hatchAt(ctx, t));
  opt('fridgeOpen', fridgeAt(ctx, t));
  opt('boxDoorOpen', boxDoorAt(ctx, t));
  opt('neighbourDoorOpen', ramp(t, T(ctx, EV.neighbourDoor), 0.15));
  if (L === 'dark_practical' || L === 'boxroom_lamp' || boxLightAt(ctx, t)) {
    opt('boxRoomLight', L === 'boxroom_lamp' ? null : boxLightAt(ctx, t) ? 1 : 0);
    opt('strip', stripAt(ctx, t));
  }
  if (!('stripFeet' in so)) { const f = stripFeetAt(ctx, t); if (f || set.options.stripFeet) set.set('stripFeet', f); }
  if (L === 'dusk_to_night') opt('nightMix', clamp((t - T(ctx, 'flip')) / 0.6, 0, 1));
  // porch glow follows how many of our lanterns burn (and is weak in sun)
  const lit = ourLitCount(ctx, t);
  const sun = L === 'morning' ? 0.18 : L === 'dusk' ? 0.85 : 1;
  opt('porchGlow', clamp(lit / 5, 0, 1.2) * sun);
  // the home's own doormat shoes are replaced by the kickable doormat prop between the kick and the morning
  const kicked = t >= T(ctx, EV.shoesKick) - 0.05 && !isMorning(ctx, t);
  if (!manual.has('doormat')) { opt('shoes', !kicked); attach(set, W.doormat, kicked); if (kicked) W.doormat.userData.set(t, { scatterAt: T(ctx, EV.shoesKick) }); }
  // ── lantern rows
  if (!manual.has('lanterns')) {
    const morning = isMorning(ctx, t);
    W.rowNight.visible = !morning; W.rowMorning.visible = morning;
    const row = morning ? W.rowMorning : W.rowNight;
    row.userData.set(t, (i) => ourLanternState(ctx, i, t));
    W.rowNext.userData.set(t, (i) => nextDoorLanternState(ctx, i, t));
    W.rowBaker.userData.set(t, (i) => bakerLanternState(ctx, i, t));
    for (const r of W.oppRows) r.userData.set(t, 'lit');
  }
  // ── wardrobe
  if (!manual.has('wardrobe')) {
    const w = wardrobeAt(ctx, t); attach(set, W.wardrobe, true);
    W.wardrobe.position.set(...w.pos); W.wardrobe.rotation.set(0, w.yaw, 0);
    W.wardrobe.userData.set(t, { tilt: w.tilt, thudAt: w.thudAt });
  }
  if (!manual.has('photo')) { attach(set, W.photo, true); W.photo.userData.set(t, { rattleAt: T(ctx, EV.heaveThud) }); }
  // ── stool / ladder
  if (!manual.has('ladder')) { const l = ladderAt(ctx, t); attach(set, W.ladder, !!l); if (l) { W.ladder.position.set(...l.pos); W.ladder.rotation.set(0, l.yaw, 0); W.ladder.userData.set(t, {}); } }
  if (!manual.has('stool')) { const s = stoolAt(ctx, t); attach(set, W.stool, !!s); if (s) { W.stool.position.set(...s.pos); W.stool.rotation.set(0, s.yaw, 0); W.stool.userData.set(t, s.tipAt != null ? { tipAt: s.tipAt } : {}); } }
  // ── box room: crib, flat-pack box, tin, tray, roller (hidden until the door opens: nobody sees in before H4)
  const boxSeen = t >= T(ctx, EV.doorOpens) - 0.3 || L === 'boxroom_lamp';
  if (!manual.has('crib')) {
    const c = cribAt(ctx, t), show = boxSeen || c.where === 'hall';
    attach(set, W.crib, show); attach(set, W.cribBox, show);
    if (show) {
      if (c.where === 'hall') { W.crib.position.set(...c.pos); W.crib.rotation.set(0, c.yaw, 0); W.crib.userData.set(t, { sides: c.sides }); W.cribBox.position.set(1.12, 0, 7.15); W.cribBox.rotation.set(0, -Math.PI / 2, 0); W.cribBox.userData.set?.(t, {}); }
      else {
        placeAt(ctx, W.crib, 'box.crib'); W.crib.userData.set(t, c.fallAt != null && t >= c.fallAt ? { fallAt: c.fallAt } : {});
        placeAt(ctx, W.cribBox, 'box.crib', [-0.55, 0, 1.25], 0.35);
      }
    }
  }
  if (!manual.has('tin')) {
    const show = boxSeen || isMorning(ctx, t);
    attach(set, W.tin, show && tinAt(ctx, t) === 'box'); attach(set, W.tray, show); attach(set, W.roller, show);
    if (show) { placeAt(ctx, W.tin, 'box.paint', [-0.1, 0, 0.2]); W.tin.userData.set(t, { handle: 0.4 }); placeAt(ctx, W.tray, 'box.paint', [0.3, 0, 0.45], -0.3); W.tray.userData.set(t, { rockAt: T(ctx, EV.cribLand) + 0.1 }); placeAt(ctx, W.roller, 'box.paint', [0.32, 0.05, 0.4], 0.9); }
  }
  if (!manual.has('parcel')) { const p = parcelAt(ctx, t); attach(set, W.parcel, !!p); if (p) { W.parcel.position.set(...p.pos); W.parcel.rotation.set(0, p.yaw, 0); W.parcel.userData.set(t, { socks: p.socks }); } }
  // ── attic: the baker's attic dressing (S13) and the ringed tail (S57)
  if (!manual.has('attic')) {
    const bakerAttic = t >= T(ctx, EV.bakerAttic) - 0.3 && t < T(ctx, 'b05');
    attach(set, W.atticBaker, bakerAttic);
    if (bakerAttic) { W.glints.userData.set(t, { on: 1 }); W.tailA.userData.set(t, { curl: 0.5, wave: 0.12 }); W.tailB.userData.set(t, { curl: -0.4, wave: 0.1 }); }
  }
  if (!manual.has('tail')) { const show = t >= T(ctx, EV.hatchLift) - 0.3; attach(set, W.tail, show); if (show) W.tail.userData.set(t, { flickAt: T(ctx, EV.hatchLift) + 0.12, flickOnly: true }); }
  // ── dust from the hatch: H2 pop (pours through the torch beam) and the morning thump (sifts)
  if (!manual.has('dust')) {
    const pop = T(ctx, EV.hatchPop), th = T(ctx, EV.thump);
    const at = t >= th - 0.05 ? th : pop;
    attach(set, W.dustFall, Math.abs(t - at) < 3);
    W.dustFall.userData.set(t, { at });
  }
  W.doorSign.visible = t >= T(ctx, 'b10');                 // NO BROTHERS sign on Pip's door leaf (moves with it)
}
function attach(set, obj, on) {
  const parent = set.worldRoot;
  if (on) { if (obj.parent !== parent) parent.add(obj); obj.visible = true; } else if (obj.parent === parent) parent.remove(obj);
}
function placeAt(ctx, obj, anchor, off = [0, 0, 0], yaw = 0) {
  const a = ctx.set.anchors[anchor]; a.updateMatrixWorld(true);
  const p = a.localToWorld(V(...off)); obj.position.copy(p);
  obj.rotation.set(0, a.rotation.y + yaw, 0);
}

// ═══════════════════════════════════════════════ init: hand-held / per-shot props ════════════════════════════════
/** builds ctx.props (hand-held and per-shot props) and aliases the set's world props into it. Call from init(ctx). */
export function initProps(ctx) {
  const P = ctx.props;
  const W = ctx.getSet ? ctx.getSet('home').world : null;
  if (W) Object.assign(P, W);                     // rowNight, rowMorning, rowNext, rowBaker, oppRows, wardrobe, …
  P.torch = K.makeTorchProp({ intensity: 1 });
  P.pan = K.makeFryingPan();
  P.broom = K.makeBroom();
  P.carryStool = K.makeStool({ h: 0.62 });         // S09: the stool I carry down the street (a second one: the world stool stays home)
  P.screwdriver = K.makeScrewdriver();
  P.screwdriver2 = K.makeScrewdriver();
  P.scan = K.makeUltrasound({ glow: 0.5 });
  P.jar = K.makePickleJar();
  P.tub = K.makeIceCreamTub();
  P.pickle = K.makePickle({ dip: 0.6 });
  P.heldTin = K.makePaintTin();                    // Dad's tin behind his back (S27, S47): a twin of the box-room tin
  P.heldRoller = K.makePaintRoller();
  P.sheet = K.makeInstructionSheet();
  P.slat = makeSlat();
  P.socks = K.makeSocks();
  P.dustPuff = K.makeDustBurst({ mode: 'puff', count: 160, size: [1.0, 0.05, 0.5], life: 1.4, intensity: 0.7, seed: 41 });
  P.shopBag = makeShopBag({ color: '#f3e3c3', handle: '#c9a45c', seed: 3 });
  P.nbBagL = makeShopBag({ color: '#e8f0f4', handle: '#d6496b', seed: 5 });
  P.nbBagR = makeShopBag({ color: '#f6e0b0', handle: '#2f3e6b', seed: 7, baguette: true });
  P.eyeGlints = P.glints;                          // alias
  return P;
}
/** a crib slat (Pip hands me one in S51) */
function makeSlat() {
  const g = new THREE.BoxGeometry(0.05, 0.85, 0.025); g.translate(0, 0, 0);
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#e8cfa4', roughness: 0.6 }));
  const root = new THREE.Group(); root.name = 'slat'; root.add(m); m.castShadow = true;
  root.userData.set = () => {};
  return root;
}
/** paper shopping bag with handles (+ an optional baguette / greens poking out). Origin = bottom centre; the handles
 *  top at y ≈ 0.46 (hold it with the hand at the handle: holdProp(ctx, mom, P.shopBag, { off: [0, -0.46, 0] })). */
export function makeShopBag({ color = '#f3e3c3', handle = '#c9a45c', seed = 1, baguette = false } = {}) {
  const root = new THREE.Group(); root.name = 'shopBag';
  const paper = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.34, 0.17), paper); body.position.y = 0.17; body.castShadow = true; root.add(body);
  const hm = new THREE.MeshStandardMaterial({ color: handle, roughness: 0.7 });
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 5, 12, Math.PI), hm); h.position.set(0, 0.34, s * 0.06); root.add(h); }
  const greens = new THREE.MeshStandardMaterial({ color: '#4c8a3e', roughness: 0.8 });
  for (let k = 0; k < 3; k++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), greens); l.scale.set(1, 1.6, 0.6); l.position.set(-0.08 + 0.07 * k, 0.37 + 0.02 * hash(seed + k), 0.02); root.add(l); }
  if (baguette) { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.42, 4, 8), new THREE.MeshStandardMaterial({ color: '#d99a4e', roughness: 0.7 })); b.position.set(0.09, 0.42, -0.03); b.rotation.z = -0.25; root.add(b); }
  root.userData.set = () => {};
  return root;
}

// ═══════════════════════════════════════════════ shared framings ═════════════════════════════════════════════════
/** SETUP A (the motif; S01, S04-ish, S57 bookend): kid-height one-point toward the front door. Camera pulled to
 *  z 4.0 for our scale (lanterns ≈ 85 px at 1080, 21–24 % from the top; face of a figure at z ≈ 8.9 at y ≈ 0.45).
 *  Call from the shot's `camera(ctx, lt, u)` so the bookend can replay it. opts: { push = 0.04, shake = 0.06, fov = 33,
 *  pos = [0.05, 0.6, 3.6], tilt = 1 (deg up) }. Checked (dev D1): me hauling at z ≈ 8.7 with drag low 0.62 → the
 *  five lanterns + all five tags readable above my head (≈ 95 px each at 1080, 25–30 % from the top), my face at
 *  y ≈ 0.45, the blue slab a band along the bottom third. */
export function setupA(ctx, lt, u, o = {}) {
  const fov = o.fov ?? 33, pos = o.pos ?? [0.05, 0.6, 3.6], tilt = (o.tilt ?? 1.0) * Math.PI / 180;
  pushIn(ctx, { pos, look: [pos[0] - 0.05, pos[1] + Math.tan(tilt) * 10, pos[2] + 10], fov }, o.push ?? 0.04, { u });
  handheld(ctx, o.shake ?? 0.06, { seed: o.seed ?? 11 });
}
/** SETUP B (S23, S27a — max 2 uses): over my shoulder (headphones) at the front door, standing height, looking out
 *  through the glass at the porch + the five lanterns. Place me at ME_SETUP_B. */
export const ME_SETUP_B = { pos: [0.35, 0, 9.35], yaw: 0.05 };
export function setupB(ctx, lt, u, o = {}) {
  return ots(ctx, 'me', o.at ?? V(-0.05, 1.75, 12.2), { side: 'R', back: 1.3, up: 0.15, fov: o.fov ?? 40, u, push: 0.05, ...o });
}
/** SETUP C (S33, S38 — max 2 uses): one-point down the hall to the box-room door with the strip at the vanishing
 *  point. pos z defaults to 9.2 (front door end); move it with o.z (S38 dollies back with me). */
export function setupC(ctx, lt, u, o = {}) {
  const z = o.z ?? 9.2, y = o.y ?? 1.25;
  pushIn(ctx, { pos: [o.x ?? 0.0, y, z], look: [0.0, 0.85, 0], fov: o.fov ?? 38, roll: o.roll ?? 0 }, o.push ?? 0.08, { u });
  handheld(ctx, o.shake ?? 0.07, { seed: o.seed ?? 23 });
}
/** the count shot from the back of the hall (S25, S56 morning variant): looking south down the whole hall at the
 *  door glass and the lanterns. */
export function backHall(ctx, lt, u, o = {}) {
  pushIn(ctx, { pos: o.pos ?? [0.2, 1.45, 1.2], look: o.look ?? [0, 1.55, 12], fov: o.fov ?? 40 }, o.push ?? 0.06, { u });
  handheld(ctx, o.shake ?? 0.05, { seed: o.seed ?? 31 });
}
/** exterior: the dusk street at next door (cousins), the baker's porch, our porch count shot. Each returns the cam. */
export const STREET_CAMS = {
  nextDoorPath: { pos: [9.6, -0.15, 18.6], look: [12.3, 0.9, 11.0], fov: 44 },          // S10: conga up the path, door banging open
  nextDoorBeam: { pos: [11.0, 0.55, 15.4], look: [12.55, 2.25, 12.15], fov: 34 },        // S11: tilt to the 7 lanterns + heads at the window
  bakerPorch: { pos: [-10.4, 0.3, 16.6], look: [-12.3, 1.7, 10.6], fov: 40 },          // S12: the baker at her window, tilt up to 3 lanterns
  bakerBeam: { pos: [-11.2, 0.6, 15.6], look: [-12.5, 2.25, 12.15], fov: 30 },
  ourPorchCount: { pos: [1.2, 0.55, 16.7], look: [-0.1, 1.55, 11.2], fov: 44 },          // S14: all four of us under five lanterns
  streetTrack: { pos: [-4.5, 0.25, 19.2], look: [-2.0, 1.1, 16.6], fov: 40 },          // S09: me on the pavement, porches behind
};
export function streetCam(ctx, name, u, o = {}) {
  const c = STREET_CAMS[name];
  pushIn(ctx, { pos: o.pos ?? c.pos, look: o.look ?? c.look, fov: o.fov ?? c.fov }, o.push ?? 0.06, { u });
  handheld(ctx, o.shake ?? 0.05, { seed: o.seed ?? 41 });
}

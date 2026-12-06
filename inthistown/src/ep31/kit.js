/*
 * src/ep31/kit.js — ep31 "Two Circles" FOUNDATION: the one module every act imports.
 *
 *   import * as E from './kit.js';            // everything below is exported from here
 *
 * What lives here (sets.js builds the set; storm.js the ring line + storm; props.js the episode props):
 *   • re-exports: THREE, look.js (focusOn, focusPull, lightOn, lookFrame, COLORS, MOODS), home.js (HOME, HOME_CAMS),
 *     props_home.js as K, our props as P31, every direct.js helper, util (clamp, lerp, smooth, ease, hash, noise1),
 *     drawHussStamp, the v2 speeds (DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED, WALK_SPEED)
 *   • ROOMS + configureDirect (once at import: every direct.js helper gets DOF + subject light; bounds come from
 *     shot.room: 'street' (default: the whole exterior, effectively unclipped) | 'hall' | null)
 *   • cast (narrator, family night outfits, Grandma June, the postman, the cat lady, the mattress man, the cat, the
 *     pigeon) + bubbleAnchor (all three bubbles are Pip's)
 *   • THE STORY STATE — pure functions of t driven only by the timeline (markers / word anchors). The set calls
 *     world(ctx, set, t) every frame BEFORE shot.update, so every act shows the same rings, storm, props and lighting
 *     at the same time without coordinating. Characters are NOT moved by world(): call stageStreet(ctx) in your update
 *     to place + pose every cast member of your shot at their canonical spot, then override what your shot needs.
 *   • initProps(ctx): hand-held / per-shot props on ctx.props (world props are aliased there too)
 *   • shared framings: setupR (S01/S53), setupL (S05/S48), setupC (S02/S51), setupG (S27), doorMacro (S10/S46)
 *   • proven blocking locks (look-dev dev.js, round 10): REACH.meS01 / REACH.pipS01 (the reach motif, frame 0), hugHold +
 *     HUG_CAM (S45b/S49/S50: camera INSIDE our loop NE of the join, bodies in a V, faceCam), towHold (S52–S54: Pip
 *     holds my sleeping hand, then tows me by it in H5), setupL(…, { frameMe: [0.42, 0.4] }) (aims at my face)
 *   • LOOK RULES learned in look-dev: never whipIn on frame 0 (it smears the hook); a camera looking THROUGH a curtain
 *     at a face (S44, the hug, anything near Pip's 1.2 m loop) needs options { stormK: 0.5–0.6 } or the faces milk out;
 *     close two-shots put the lens INSIDE a loop (no mist between lens and faces); 'face' framing targets come from
 *     subjectPoint(ctx, id, 'face') — the 'head' JOINT is the neck pivot (≈0.3 m under the face centre)
 *
 * Determinism: everything is a pure function of t (ctx.time() anchors) — no Math.random, no Date, no carried state.
 */
import * as THREE from 'three';
import { MAIN_V2, FAMILY_NIGHT, familySpec, NEIGHBOUR_MOM } from '../cast.js';
import { HOME, HOME_CAMS } from '../kits/home.js';
import * as K from '../kits/props_home.js';
import * as P31 from './props.js';
import { focusOn, focusPull, lightOn as lookLightOn, lookFrame, COLORS, MOODS, renderFrame as lookRender } from '../lib/look.js';
import {
  configureDirect, boxBounds, closeUp, ecu, wide, ots, pov, insert, lowHero, topDown, dutch, pushIn, handheld, whipIn,
  dipWhite, bookend, hussBeat, hussFrame, shoot, blockingCheck as dirBlockingCheck, subjectPoint, aimLook, projectFrom,
} from '../direct.js';
import { OBB } from 'three/addons/math/OBB.js';
import { clamp, lerp, smooth, ease, hash, noise1 } from '../lib/util.js';
import { drawHussStamp } from '../engine.js';
import { DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED, WALK_SPEED } from '../characters.js';
import { groundY, sdCircle } from './storm.js';

export {
  THREE, K, P31, HOME, HOME_CAMS, focusOn, focusPull, lookFrame, COLORS, MOODS,
  configureDirect, boxBounds, closeUp, ecu, wide, ots, pov, insert, lowHero, topDown, dutch, pushIn, handheld, whipIn,
  dipWhite, bookend, hussBeat, hussFrame, shoot, subjectPoint, aimLook, projectFrom,
  clamp, lerp, smooth, ease, hash, noise1, drawHussStamp, DRAG_SPEED, SPRINT_SPEED, BACKUP_SPEED, CHARGE_SPEED, WALK_SPEED,
  groundY,
};
export const renderFrame = lookRender;

// ═══════════════════════════════════════════════ head clearance ══════════════════════════════════════════════════
/** the head block of a posed character as an OBB (head-joint space: x ±0.32, y 0…0.58, z ±0.28, × world scale),
 *  grown by `pad` metres on every side */
const _hp = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hs = new THREE.Vector3(), _hm = new THREE.Matrix4();
export function headOBB(ch, pad = 0) {
  ch.root.updateMatrixWorld(true);
  const J = ch.joints.head; J.matrixWorld.decompose(_hp, _hq, _hs);
  const c = J.localToWorld(new THREE.Vector3(0, 0.29, 0));
  const half = new THREE.Vector3(0.32 * _hs.x + pad, 0.29 * _hs.y + pad, 0.28 * _hs.z + pad);
  return new OBB(c, half, new THREE.Matrix3().setFromMatrix4(_hm.makeRotationFromQuaternion(_hq)));
}
/** true when the two head blocks come closer than `clear` metres (separating-axis test on the padded boxes) */
export function headsClash(a, b, clear = 0.06) { return headOBB(a, clear / 2).intersectsOBB(headOBB(b, clear / 2)); }
/** blockingCheck (direct.js: a head covered > maxCover by a nearer head / torso) + the 3D test the projected check
 *  misses: two heads INSIDE each other (or closer than `clear`, 0.04 m) at the same depth. Every hit is warned once
 *  per shot and returned: [{ who, by, cover }] (cover 1 for a head clash). */
export function blockingCheck(ctx, ids = null, o = {}) {
  const out = dirBlockingCheck(ctx, ids, o);
  const list = (ids || Object.keys(ctx.cast || {})).filter((id) => { const ch = ctx.cast[id]; return ch && ch.joints && ch.joints.head && ch.root.parent && ch.root.visible; });
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    if (!headsClash(ctx.cast[list[i]], ctx.cast[list[j]], o.clear ?? 0.04)) continue;
    out.push({ who: list[i], by: list[j], cover: 1, clash: true });
    const key = `__clash_${list[i]}_${list[j]}`;
    if (o.warn !== false && !ctx.store[key]) { ctx.store[key] = true; console.warn(`[blocking] shot "${ctx.shot && ctx.shot.name}": ${list[i]}'s head intersects ${list[j]}'s head (t ${ctx.t.toFixed(2)})`); }
  }
  return out;
}
export const GY = HOME.GROUND_Y, PY = HOME.PORCH_Y;
const PI = Math.PI;

// ═══════════════════════════════════════════════ direction ═══════════════════════════════════════════════════════
/** camera boxes. shot.room: 'street' (default, the exterior; nothing realistic is clipped) | 'hall' | null */
export const ROOMS = {
  street: boxBounds([-40, -0.6, -6], [40, 40, 60]),
  hall: boxBounds([-1.15, 0.12, 0.15], [1.15, 3.25, 9.85]),
};
/** the episode's subject light (wraps look.js lightOn): rim capped at 0.8 (heads + headphones never clip), and at NIGHT
 *  (nightAt > 0.5, not morning) the key is capped at 0.4 and the rim at 0.7 so the gold ring + the one street lamp stay
 *  the practicals. opts.raw: true → passed through untouched. */
export function lightOn(ctx, target, opts = {}) {
  if (target == null || target === false || opts.raw) return lookLightOn(ctx, target, opts);
  const night = !isMorning(ctx) && nightAt(ctx) > 0.5;
  const o = { ...opts };
  const rim = o.rim === false ? false : Math.min(o.rim ?? 1, night ? 0.7 : 0.8);
  o.rim = rim;
  if (o.key !== false) { const k = (o.key == null || o.key === 'auto') ? (night ? 0.4 : 0.8) : o.key; o.key = Math.min(k, night ? 0.4 : 0.85); }
  return lookLightOn(ctx, target, o);
}
configureDirect({ focusOn, lightOn, bounds: (ctx) => { const r = ctx.shot && ctx.shot.room; return r === undefined ? ROOMS.street : (r ? ROOMS[r] : null); } });

// ═══════════════════════════════════════════════ cast ════════════════════════════════════════════════════════════
export const GRANDMA = {
  id: 'grandma', skin: '#f1c7a1', hair: { style: 'bun', color: '#eeeae4' },
  top: { style: 'robe', color: '#b8a2dc', accent: '#ece4f6', belt: '#8a6fc0', pattern: 'stars', patternColor: '#d6c8ee' },
  bottom: { style: 'skirt', color: '#b8a2dc' }, shoes: '#c98fb0', shoeStyle: 'slippers',
  accessories: ['glasses'], scale: 0.86, build: 1.28, v2: true,
};
export const POSTMAN = {
  id: 'postman', skin: '#e0ac69', hair: { style: 'short', color: '#2b1d14' },
  top: { style: 'jumper', color: '#1f2f5e', accent: '#d63a2a', piping: '#d63a2a' }, bottom: { style: 'pants', color: '#2a2f3c' },
  shoes: '#1d1d22', shoeStyle: 'boots', accessories: ['cap', 'mustache'], capColor: '#1f2f5e', scale: 1.02, build: 1.08, v2: true,
};
export const CAT_LADY = {
  ...NEIGHBOUR_MOM, id: 'catLady', hair: { style: 'tallBun', color: '#1a120c', tie: '#ff8fb8' },
  top: { style: 'robe', color: '#8fdcbc', accent: '#f3ecd8', belt: '#f3ecd8' }, bottom: { style: 'skirt', color: '#8fdcbc' },
  shoes: '#f3ecd8', shoeStyle: 'slippers', accessories: ['glasses'], v2: true,
};
export const MATTRESS_MAN = {
  id: 'mattressMan', skin: '#c68642', hair: { style: 'afro', color: '#1a120c' },
  top: { style: 'pyjamas', color: '#4c9a5a', accent: '#ffffff', pattern: 'stripes', patternColor: '#cfe9c8', piping: '#cfe9c8' },
  bottom: { style: 'pyjamas', color: '#4c9a5a', pattern: 'stripes', patternColor: '#cfe9c8' },
  shoes: '#3a3d46', shoeStyle: 'slippers', accessories: [], scale: 1.12, build: 0.84, v2: true,
};
export const cast = {
  me: MAIN_V2.me,
  pip: familySpec('pip', 'night', { accessories: [] }),        // no blanket in this episode
  mom: FAMILY_NIGHT.mom, dad: FAMILY_NIGHT.dad,
  grandma: GRANDMA, postman: POSTMAN, catLady: CAT_LADY, mattressMan: MATTRESS_MAN,
  cat: { creature: 'cat', id: 'cat', color: '#8f949c', scale: 0.82 },
  pigeon: { creature: 'pigeon', id: 'pigeon', scale: 0.9 },
};
/** all three chat bubbles are Pip's */
export function bubbleAnchor(ctx, who) {
  // S50 tilts down to Pip's slippers under bubble 3: pin the bubble to the top of frame so it never slides over her face
  if (ctx.shot && /^S50 /.test(ctx.shot.name || '')) return { screen: [0.5, 0.15] };
  const ch = ctx.cast[who]; return ch && ch.root && ch.root.parent ? ch : undefined;
}

// ═══════════════════════════════════════════════ small helpers ═══════════════════════════════════════════════════
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
/** ctx.add + absolute position/yaw */
export const put = (ctx, obj, pos, rotY = 0, parent) => { ctx.add(obj, parent); obj.position.set(...pos); obj.rotation.set(0, rotY, 0); return obj; };
/** world position of a joint (call AFTER posing) + a local offset */
export function jointWorld(ch, joint, off = [0, 0, 0]) { ch.root.updateMatrixWorld(true); return ch.joints[joint].localToWorld(V(...off)); }
/** hand-held prop from the posed hand ('handR' | 'handL' | 'both'); off world offset; aim world point for +Z; yaw */
export function holdProp(ctx, ch, prop, { hand = 'handR', off = [0, 0, 0], aim = null, yaw = null } = {}) {
  const p = hand === 'both' ? jointWorld(ch, 'handR').lerp(jointWorld(ch, 'handL'), 0.5) : jointWorld(ch, hand);
  prop.position.copy(p).add(V(...off));
  // (no aim / yaw: face the carrier's way — never inherit a rotation another shot left on the prop: determinism)
  if (aim) prop.lookAt(aim.isVector3 ? aim : V(...aim)); else prop.rotation.set(0, yaw != null ? yaw : worldYaw(ch), 0);
  return prop;
}
export const T = (ctx, a) => ctx.time(a);
const ramp = (t, a, dur) => smooth(clamp((t - a) / dur, 0, 1));
const inShot = (ctx, id) => { const c = ctx.cast[id]; return c && c.root && c.root.parent; };
/** yaw that faces from a toward b (xz) — characters face +Z at yaw 0 */
export const yawTo = (ax, az, bx, bz) => Math.atan2(bx - ax, bz - az);
/** keyframe track: keys [[time|anchor, x, z, yaw], …] (smoothstep inside each segment) → { x, z, yaw, k (segment), u } */
export function track(ctx, keys, t) {
  const tk = keys.map((k) => (typeof k[0] === 'number' ? k[0] : ctx.time(k[0])));
  if (t <= tk[0]) return { x: keys[0][1], z: keys[0][2], yaw: keys[0][3], k: -1, u: 0 };
  for (let i = 0; i < keys.length - 1; i++) {
    if (t < tk[i + 1]) {
      const u = (t - tk[i]) / Math.max(1e-6, tk[i + 1] - tk[i]), e = keys[i + 1][4] === 'lin' ? u : smooth(u), a = keys[i], b = keys[i + 1];
      let dy = b[3] - a[3]; while (dy > PI) dy -= 2 * PI; while (dy < -PI) dy += 2 * PI;
      return { x: lerp(a[1], b[1], e), z: lerp(a[2], b[2], e), yaw: a[3] + dy * e, k: i, u };
    }
  }
  const L = keys[keys.length - 1]; return { x: L[1], z: L[2], yaw: L[3], k: keys.length - 1, u: 1 };
}

// ═══════════════════════════════════════════════ PLACES (metres; +X east, +Z south toward the street) ════════════
//   our porch deck z 10.16–12.55 (y −0.06) · steps · path x −1…1 · picket fence + gate gap |x| < 1.1 at z 16.2 ·
//   near pavement 16.5–18.4 · kerb 18.4–18.55 · road 18.55–25.45 (centre line z 22) · far kerb · far pavement 25.6–27.5
export const PLACE = {
  door: [0, PY, 10.16],                  // our front door (open, warm hall behind)
  doorframe: [1.32, PY, 10.245],         // the white board (on the door's outer casing) with IT PICKED US / WAIT FOR PIP, right of the door from outside
  meKerb: [0.25, 18.25],                 // my feet at the near kerb, facing the road (yaw 0)
  post: [1.2, 26.9],                     // the lamp post (street.lamp); lamp head y GY + 4.25 at z 26.35
  lampHead: [1.2, GY + 4.2, 26.35],
  pipSpot: [1.0, 26.6],                  // Pip standing under the lamp, facing us (yaw π)
  pipHug: [0.97, 26.86],                 // Pip hugging the post (yaw π/2: facing east, post in front, her LEFT side toward us)
  J: [1.0, 25.95],                       // where the two circles touch (the hand-wide ribbon), far kerb
  postman: [-1.2, 22.0],                 // asleep on the centre line, facing our mailbox
  mailbox: [-1.45, 16.45],
  lineA: [3.2, 16.85], lineB: [5.9, 16.85],   // washing-line posts on the pavement east of the gate
  hopscotch: [0.62, 26.75],              // square 1 nearest Pip, squares run WEST (−x) along the far pavement
  drain: [2.3, 25.25],
  mattressRoad: [0.55, 19.9],            // where my mattress lies in the mist after H3
  mattressBed: [0.35, 23.15],            // Dad's bed in the road at sunrise (long axis along x)
  meSun: [0.0, 25.5],                    // my feet at sunrise (S52–S54), facing our door (yaw π), inside OUR loop at the join
  pipSun: [0.42, 25.7],                  // Pip's feet at sunrise, at my right elbow, inside HER loop (her line curls round her slippers)
};

/** the REACH motif (S01 frame 0; S44 repeats it through the ribbon) — pose params for the canonical spots:
 *  me.pose('idle', lt, E.REACH.meS01); pip.pose('idle', lt, E.REACH.pipS01)  (after stageStreet placed both) */
export const REACH = {
  // my right arm thrown up-out at the road (open hand ≈ frame [0.5, 0.28] in SETUP R), left fist down on Dad's wrist
  // (swung ~40° out to my right / up off the lens axis so the forearm + open hand silhouette against the pale corridor)
  meS01: { reachR: new THREE.Vector3(-0.12, HOME.GROUND_Y + 1.74, 18.9), reachL: new THREE.Vector3(0.62, HOME.GROUND_Y + 0.62, 18.62), headYaw: -0.08, headPitch: -0.1 },
  // Pip's free (right) arm stretched out to me at shoulder height, the cat under her left arm
  pipS01: { reachR: new THREE.Vector3(1.3, HOME.GROUND_Y + 1.12, 26.2), reachL: 'chest', headPitch: -0.12 },
};

// ═══════════════════════════════════════════════ STORY EVENTS (time anchors) ═════════════════════════════════════
// Word anchors are 0-based ('b06.w1' = "throw"). Resolve with ctx.time(EV.x). Shot starts: timeline markers s02 … s53.
export const EV = {
  bub1: 'bub1',                 // 0.25  Pip's bubble WAIT FOR ME! (to s02)
  closeA: 0.05, closeB: 1.1,    //       S01 corridor walls slide in (from my end to hers), meet by 1.1
  tear: 'tear',                 // 1.567 the loop tears like dough (pinch 1.25 → 1.95; settled by 2.0)
  runIn: 's03',                 // 2.80  neighbours run in (Grandma fastest)
  h1: 'b02', h1b: 'b02.h1',     // 4.42 / 4.63  H1: I haul Dad out; his slippers clear the line on the 2nd HUSS
  dadWake: 'b03+0.12',          // 5.15  Dad's eyes pop open inside the line, he runs for the house
  tally: 's10+0.55',            // 10.96 Dad draws stroke 30 (0.4 s, ends with a tick)
  pigeonLand: 's15+0.25',       // 17.96 pigeon lands on the postman's cap, asleep by +0.6
  letterDrop: 'b05.end-0.3',    // 18.94 the letter slides out of his fingers → lands on the centre line (19.24)
  throw: 'b06.w1',              // 19.54 I throw the peg bag (flight 0.42 s)
  catch: 's17+0.08',            // 19.97 Pip catches it
  tie: 'b06.w8',                // 20.93 she ties it round her waist (done by 'b06.w11' 21.5)
  pull: 'b06.w13',              // 21.82 I pull: the line goes taut
  h2: 'b07',                    // 22.05 H2
  jerk: 'b08',                  // 22.45 the line jerks her one step; she drops and hugs the post (by +0.4)
  slide: 'b08.w13',             // 24.99 'slides': her left slipper skids over her line into the mist
  slack: 'b08.w18-0.2',         // 26.0  the cord goes slack; she drags the leg back in
  legAsleep: 'b08.w19',         // 26.45 her left leg is asleep from here (limp) to the end
  stop: 's25',                  // 28.43 both circles stop; the storm freezes (motes hang) until b11
  dusk0: 'dusk0', flip: 'flip', // 28.94 → 29.87 nightMix 0 → 0.6; lamps tick on from flip; 1.0 by flip + 0.5
  thaw: 'b11',                  // 30.80 the storm drifts again (escalation)
  hood: 'b11.w4',               // 32.29 Mom grabs my hood: dragged 0.7 m toward the door until 33.15 (line slides)
  snatch: 'b12.w3',             // 33.74 I snatch the mattress off the tall neighbour's head; it unrolls
  sprint: 's31+0.05',           // 34.20 I sprint at the storm (the tongue stretches after my heels)
  h3: 'b13',                    // 35.08 H3: I ram the mist with the mattress
  fall: 'b13+0.22',             // 35.30 asleep on my face on the mattress (feet 1.4 m past our line)
  dadOut: 's35-0.5',            // 37.20 Dad tightrope-walks out along the tongue
  dadDrag: 's35+0.02',          // 37.72 Dad drags me by the ankles (→ 39.05), the tongue shortens, snaps
  wake: 'b14.end+0.05',         // 39.0  my eyes open
  doorPull: 'b15+0.1',          // 39.2  Mom + Grandma pull me one step to the door; our circle starts closing (→ 41.8)
  grabLine: 's40',              // 43.23 my fist closes on the washing line
  h4: 'b17', h4b: 'b17.h1',     // 43.69 / 43.90 H4: I haul — the whole circle comes with me (no lag at a walk)
  touch: 'b19.w2',              // 48.46 'touch': the circles kiss with a gold flare; mist squeezed to a ribbon
  reach: 's44',                 // 48.85 my right arm goes through the ribbon
  armAsleep: 'b19.w14',         // 51.05 'asleep': my right arm is limp from here to the end (sags from 'b19.w12')
  letGo: 'b19.w22',             // 53.01 Pip's arms slide off the post
  hop: 'b19.w25',               // 53.67 'jumps': one hop through the ribbon (lands at b19.end − 0.06 ≈ 53.95)
  land: 'b19.end-0.06',         // 53.95 she lands round my neck; the rings click together (an 8), ribbon gone
  bub2: 'bub2', bub3: 'bub3',   // 54.96 'You waited.' · 61.6 'I was waiting for the cat.'
  dip: 'dip',                   // 62.59 dip through white → SUNRISE (the only time jump)
  cardIn: 'card_in', cardOut: 'card_out',   // 62.76 → 66.49 the red fact card (drawn by world(), nothing to do)
  h5: 'b24',                    // 67.06 H5: Pip tows me one step toward our door by my sleeping arm
};

// ═══════════════════════════════════════════════ LIGHTING SCRIPT ═════════════════════════════════════════════════
/** golden dusk sun, low from the south-west, raking down the road (toward the light) */
export const DUSK_SUN = [-0.9, 0.22, 0.32];
export const SUNRISE_SUN = [0.93, 0.17, 0.33];
export const MOON = [-0.5, 0.42, -0.75];
export const DUSK_OUT = { outdoors: true, sunDir: DUSK_SUN };
export const NIGHT_OUT = { outdoors: true, streetLights: 1, windowGlow: 0.25, sunDir: MOON };
export const MORNING_OUT = { outdoors: true, sunDir: SUNRISE_SUN, shafts: 0.3 };
/** lighting preset + options per story time — put them in the shot def: { lighting: L.lighting, options: L.options }
 *  (or call E.lightingFor(ctx, 'sNN') at module level is not possible — copy the entry). */
export const LIGHTING = [
  { from: 0, to: 'dusk0', lighting: 'dusk', options: DUSK_OUT, note: 'hook → fixes: golden dusk, one continuous evening (sun = key, shadows on)' },
  { from: 'dusk0', to: 'b11', lighting: 'dusk_to_night', options: { outdoors: true, sunDir: DUSK_SUN }, note: 'midpoint: world() drives nightMix 0 → 0.6 (dusk0 → flip) → 1 (flip + 0.5); lamps tick on one after another from flip' },
  { from: 'b11', to: 'b16', lighting: 'night_lamp', options: NIGHT_OUT, note: 'escalation: lamp-only night (the street lamp across the road + the warm slot of our open door); Dutch 6–8°, shake 0.08' },
  { from: 'b16', to: 'b22', lighting: 'night_lamp', options: NIGHT_OUT, note: 'climax + twist: same night; from H4 the gold line lights faces from below (ringGlowOn)' },
  { from: 'b22', to: 1e9, lighting: 'morning', options: MORNING_OUT, note: 'button: SUNRISE after the dip (low sun straight down the road, long shadows, the storm thinned to pink-gold wisps)' },
];
export function lightingAt(ctx, t = ctx.t) {
  for (const L of LIGHTING) if (t >= T(ctx, L.from) && t < T(ctx, L.to)) return L;
  return LIGHTING[LIGHTING.length - 1];
}
/** shot-def fields per lighting state — spread one into every shot def: { name, start, ...E.LIT.dusk, cast, update }
 *  (includes set: 'home'). To add options: options: { ...E.LIT.night.options, ringWidth: 0.13 } */
export const LIT = {
  dusk: { set: 'home', lighting: 'dusk', options: DUSK_OUT },
  mid: { set: 'home', lighting: 'dusk_to_night', options: { outdoors: true, sunDir: DUSK_SUN } },
  night: { set: 'home', lighting: 'night_lamp', options: NIGHT_OUT },
  morning: { set: 'home', lighting: 'morning', options: MORNING_OUT },
};
/** 0 dusk … 1 night as the WORLD sees it (for mist colours etc.) */
export function nightAt(ctx, t = ctx.t) {
  const d0 = T(ctx, EV.dusk0), f = T(ctx, EV.flip);
  if (t < d0) return 0;
  if (t < f) return 0.6 * clamp((t - d0) / (f - d0), 0, 1);
  return Math.min(1, 0.6 + 0.4 * clamp((t - f) / 0.5, 0, 1));
}
export const isMorning = (ctx, t = ctx.t) => t >= T(ctx, 'b22') - 0.02;
/** street lamps: per-lamp on (0..1). Order: far ones first, Pip's (index 0) last at flip + 0.3. */
export const LAMPS = [[1.2, 26.9], [-14.5, 17.1], [16.5, 17.1], [-22, 26.9], [24, 26.9]];
const LAMP_DELAY = [0.3, 0.16, 0.08, 0.0, 0.24];
export function lampOn(ctx, i, t = ctx.t) {
  if (isMorning(ctx, t)) return 0;
  const f = T(ctx, EV.flip);
  if (t >= T(ctx, 'b11')) return 1;
  return ramp(t, f + LAMP_DELAY[i], 0.06);
}

// ═══════════════════════════════════════════════ PEOPLE (canonical blocking) ═════════════════════════════════════
// Every function → { pos: [x, y, z] (FEET / root on the ground), yaw, act (suggested pose action), params, face,
// phase, asleep?, … }. stageStreet(ctx) applies them to every cast member in the shot. Override freely in your update
// (pose resets every joint), but keep FEET where these functions put them: the circles follow MY feet and PIP's feet.
const gy = (x, z) => groundY(x, z);
const P3 = (x, z, dy = 0) => [x, gy(x, z) + dy, z];

/** ME (the narrator). phases: kerb, h1drag, kerb, dragged (Mom, S29), kerb, sprint (S31/H3), asleep (lieFront on the
 *  mattress, S33), draggedByDad (S35), sitUp (S36), stand, h4 (haul), reach (kneel, arm through the ribbon), hug,
 *  sunrise, tow (H5). The right arm is asleep from EV.armAsleep (limp(…, 'armR')). */
export function meAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const [kx, kz] = PLACE.meKerb;
  const DADDIR = [-0.55, 0.83];                          // toward the sleeping Dad (south-west)
  const h1 = tm(EV.h1);
  if (t < h1 - 0.02) return { phase: 'kerb', pos: P3(kx, kz), yaw: yawTo(0, 0, DADDIR[0], DADDIR[1]) * 0.35, act: 'idle', params: { reachR: 'out', reachL: 'side' }, face: 'scared' };
  if (t < tm('b03') + 0.6) {
    const u = clamp((t - h1) / 0.45, 0, 1);
    const back = smooth(u) * 0.3, yaw = yawTo(0, 0, DADDIR[0], DADDIR[1]);
    const x = kx - Math.sin(yaw) * back + (t > tm('b03') ? 0 : 0), z = kz - Math.cos(yaw) * back;
    if (t < tm('b03')) return { phase: 'h1drag', pos: P3(x, z), yaw, act: 'drag', params: { speed: 1.4, low: 0.35 }, face: 'determined' };
    const v = smooth((t - tm('b03')) / 0.6);
    return { phase: 'kerb', pos: P3(lerp(x, kx, v), lerp(z, kz, v)), yaw: lerp(yaw, 0, v), act: 'idle', params: {}, face: 'determined' };
  }
  const hood = tm(EV.hood);
  if (t < hood) return { phase: 'kerb', pos: P3(kx, kz), yaw: 0, act: 'idle', params: {}, face: 'determined' };
  const sprint = tm(EV.sprint), fall = tm(EV.fall);
  if (t < sprint) {
    const u = clamp((t - hood - 0.06) / 0.8, 0, 1);
    const z = lerp(kz, 17.55, smooth(u)), x = lerp(kx, 0.3, u);
    return { phase: u < 1 ? 'dragged' : 'kerb', pos: P3(x, z), yaw: 0, act: u < 1 ? 'backUp' : 'idle', params: u < 1 ? { speed: 1.2, arms: 'low' } : {}, face: u < 1 ? 'angry' : 'determined' };
  }
  if (t < fall) {
    const u = clamp((t - sprint) / (fall - sprint), 0, 1), e = u * u * (1.6 - 0.6 * u);
    return { phase: 'sprint', pos: P3(lerp(0.3, 0.55, u), lerp(17.55, 18.95, e)), yaw: 0.16, act: 'sprint', params: { speed: 1.1 }, face: 'angry' };
  }
  const dd = tm(EV.dadDrag), dEnd = tm('b14.end') + 0.09;
  const FEET_FALL = [0.55, 18.95], FEET_IN = [0.45, 16.45];
  if (t < dd) return { phase: 'asleep', pos: P3(...FEET_FALL), yaw: 0.06, act: 'lieFront', params: { arms: 'out' }, face: 'sleepy', asleep: true, lying: true };
  if (t < dEnd) {
    const u = clamp((t - dd) / (dEnd - dd), 0, 1);
    return { phase: 'draggedByDad', pos: P3(lerp(FEET_FALL[0], FEET_IN[0], u), lerp(FEET_FALL[1], FEET_IN[1], smooth(u))), yaw: 0.06, act: 'lieFront', params: { arms: 'side' }, face: u > 0.85 ? 'shocked' : 'sleepy', asleep: u < 0.85, lying: true };
  }
  const h4 = tm(EV.h4);
  if (t < tm('b15') + 0.45) return { phase: 'sitUp', pos: P3(...FEET_IN), yaw: 0.06, act: 'sitWall', params: { u: 1, knees: 'flat', hands: 'floor', slump: 0.5 }, face: 'sleepy' };
  if (t < h4) {
    const a = tm('b15') + 0.45;
    const k = track(ctx, [[a, FEET_IN[0], FEET_IN[1], 0], [a + 1.2, 0.35, 16.15, 0], [tm('b16') - 0.1, 0.35, 16.15, 0], [tm('b16') + 0.6, 0.35, 16.75, 0]], t);
    return { phase: 'stand', pos: P3(k.x, k.z), yaw: 0, act: 'idle', params: {}, face: 'determined' };
  }
  const touch = tm(EV.touch), reach = tm(EV.reach);
  if (t < reach) {
    const k = track(ctx, [[h4, 0.35, 16.75, 0], [h4 + 0.61, 0.42, 17.35, 0, 'lin'], [tm('b18') + 3.48, 0.98, 24.95, 0, 'lin'], [touch, 1.0, 25.52, 0]], t);
    return { phase: 'h4', pos: P3(k.x, k.z), yaw: 0, act: 'drag', params: { behind: false, speed: 2.2, low: 0.2 }, face: 'huss' };
  }
  const land = tm(EV.land);
  const [jx] = PLACE.J;
  if (t < land) return { phase: 'reach', pos: P3(jx, 25.52), yaw: 0, act: 'kneel', params: { oneKnee: true, reachR: V(jx + 0.05, GY + 0.95, 26.2), reachL: 'side' }, face: 'determined' };
  if (t < tm('b22') - 0.02) return { phase: 'hug', pos: P3(jx, 25.52), yaw: 0, act: 'kneel', params: { oneKnee: true, reachL: 'out' }, face: 'relieved' };
  const h5 = tm(EV.h5);
  const tow = t >= h5 ? smooth((t - h5) / 0.3) * 0.4 : 0;
  return { phase: t >= h5 ? 'tow' : 'sunrise', pos: P3(PLACE.meSun[0], PLACE.meSun[1] - tow), yaw: PI, act: 'idle', params: {}, face: t >= h5 ? 'smile' : 'relieved' };
}
/** PIP. phases: stand (arm out at us, cat under her left arm), jerked, hugPost (crouched round the lamp post,
 *  yaw π/2), legOut (S22: her left slipper dragged into the mist), hugPost (left leg asleep), hop (S29, on her good
 *  leg), letGo, jump (one hop through the ribbon), hugNeck (round my neck), sunrise, tow (H5: hauling my sleeping arm) */
export function pipAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const [sx, sz] = PLACE.pipSpot, [hx, hz] = PLACE.pipHug;
  const legAsleep = t >= tm(EV.legAsleep);
  const jerk = tm(EV.jerk);
  if (t < jerk) return { phase: 'stand', pos: P3(sx, sz), yaw: PI, act: 'idle', params: { reachR: 'out', reachL: 'chest' }, face: 'crying', legAsleep: false };
  if (t < jerk + 0.18) { const u = (t - jerk) / 0.18; return { phase: 'jerked', pos: P3(sx, lerp(sz, 26.32, smooth(u))), yaw: PI, act: 'idle', params: { reachL: 'chest', reachR: 'out' }, face: 'scared' }; }
  if (t < jerk + 0.42) { const u = (t - jerk - 0.18) / 0.24; return { phase: 'jerked', pos: P3(lerp(sx, hx, smooth(u)), lerp(26.32, hz, smooth(u))), yaw: lerp(PI, PI / 2, smooth(u)), act: 'crouch', params: { depth: 0.5 * u, hands: 'hug' }, face: 'scared' }; }
  const hugParams = (depth) => ({ depth, hands: 'none', reachL: V(PLACE.post[0] - 0.02, GY + 0.62, PLACE.post[1] - 0.12), reachR: V(PLACE.post[0] - 0.02, GY + 0.55, PLACE.post[1] + 0.1) });
  const slide = tm(EV.slide), slack = tm(EV.slack);
  if (t >= slide - 0.55 && t < slack + 0.5) {
    // her left foot creeps to the edge of her line (from S22's cut), is yanked north into the mist, then dragged back in
    const out = t < slide - 0.1 ? 0.28 * smooth((t - slide + 0.55) / 0.4) : t < slack ? 0.28 + 0.72 * smooth((t - slide + 0.1) / 0.35) : 1 - smooth((t - slack) / 0.45);
    return { phase: 'legOut', pos: P3(hx, hz), yaw: PI / 2, act: 'crouch', params: hugParams(0.55), face: 'terrified', legAsleep, footL: V(hx - 0.05, gy(hx, 26.0) + 0.06, lerp(hz - 0.1, 25.55, out)), legOut: out };
  }
  const hopA = tm('s29'), hopB = tm('b12');
  if (t >= hopA && t < hopB) {
    const ph = ((t - hopA) / 0.36) % 1, lift = Math.max(0, Math.sin(ph * PI)) * 0.08, dz = 0.05 * Math.sin((t - hopA) * 4.3);
    return { phase: 'hop', pos: [hx, gy(hx, hz) + lift, hz + dz], yaw: PI / 2, act: 'idle', params: { reachL: hugParams(0).reachL, reachR: hugParams(0).reachR, headYaw: 0.7 }, face: 'crying', legAsleep, hop: lift };
  }
  const letGo = tm(EV.letGo), hop = tm(EV.hop), land = tm(EV.land);
  if (t < letGo) return { phase: 'hugPost', pos: P3(hx, hz), yaw: PI / 2, act: 'idle', params: { ...hugParams(0), headYaw: 0.75 }, face: 'scared', legAsleep };
  if (t < hop) { const u = smooth((t - letGo) / (hop - letGo)); return { phase: 'letGo', pos: P3(lerp(hx, 1.0, u), lerp(hz, 26.5, u)), yaw: lerp(PI / 2, PI, u), act: 'idle', params: { reachL: 'up', reachR: 'up' }, face: 'scared', legAsleep }; }
  if (t < land) { const u = clamp((t - hop) / (land - hop), 0, 1); return { phase: 'jump', pos: [1.0, gy(1.0, 26.2) + Math.sin(u * PI) * 0.32, lerp(26.5, 25.98, u)], yaw: PI, act: 'idle', params: { reachL: 'up', reachR: 'up' }, face: 'determined', legAsleep }; }
  if (t < tm('b22') - 0.02) return { phase: 'hugNeck', pos: P3(1.0, 25.98), yaw: PI, act: 'hugNeck', params: { side: 'R' }, face: 'relieved', legAsleep };
  const h5 = tm(EV.h5), tow = t >= h5 ? smooth((t - h5) / 0.3) : 0;    // H5: she steps out in front-right of me (0.85 m north)
  return { phase: t >= h5 ? 'tow' : 'sunrise', pos: P3(lerp(PLACE.pipSun[0], 0.35, tow), PLACE.pipSun[1] - 0.85 * tow), yaw: PI - 0.3, act: t >= h5 ? 'haul' : 'idle', params: t >= h5 ? { behind: true } : { reachL: 'out', reachR: 'out' }, face: t >= h5 ? 'huss' : 'smile', legAsleep };
}
/** DAD: asleep in the road being dragged (to H1), wakes inside the line, runs home, at the doorframe drawing stroke 30
 *  (S10), hopping on the top step (S14), on the steps (S26/S28), down to the tongue (S35 drag), beside me (S36),
 *  in the chain (H4: holding Grandma's dressing-gown cord), on the mattress at sunrise. */
export function dadAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const me = meAt(ctx, t);
  const wake = tm(EV.dadWake), h1 = tm(EV.h1);
  const DADDIR = t < h1 - 0.4 ? [0.55, 0.83] : [-0.55, 0.83];      // S01–S04 to my left (hidden behind me in SETUP R); H1 dragged round toward SETUP L's lens
  if (t < wake) {
    // lying on his back, head at my shins, legs away from me toward the south-west (into the mist until H1's 2nd HUSS)
    const mx = me.pos[0], mz = me.pos[2], yaw = yawTo(0, 0, DADDIR[0], DADDIR[1]);
    const hip = 1.05;
    return { phase: 'asleep', pos: P3(mx + DADDIR[0] * hip, mz + DADDIR[1] * hip), yaw, act: 'lie', params: { arms: t < h1 - 0.5 ? 'side' : 'up', headLift: 0.1 }, face: 'sleepy', asleep: true, lying: true };
  }
  if (t < wake + 0.35) return { phase: 'getUp', pos: P3(me.pos[0] - 0.5, me.pos[2] + 0.5), yaw: PI, act: 'kneel', params: { sitBack: 0.3 }, face: 'shocked' };
  const run = track(ctx, [[wake + 0.35, me.pos[0] - 0.5, 18.6, PI], [wake + 1.25, 0.1, 16.3, PI, 'lin'], [wake + 2.25, 0.05, 13.55, PI, 'lin'], [wake + 2.85, 0.2, 11.6, PI, 'lin'], [wake + 3.35, 0.95, 10.6, PI]], t);
  if (t < wake + 3.35) return { phase: 'runHome', pos: P3(run.x, run.z), yaw: run.yaw, act: 'sprint', params: { speed: 0.85 }, face: 'shocked', lostSlipper: true };
  if (t < tm('s11') + 0.3) return { phase: 'doorframe', pos: P3(1.98, 10.62), yaw: PI - 0.55, act: 'idle', params: { reachL: V(PLACE.doorframe[0] + 0.06, PY + 1.31, PLACE.doorframe[2] + 0.03), reachR: 'side', headPitch: 0.15 }, face: 'determined', pencil: true };
  if (t < tm('s14') - 0.2) return { phase: 'porch', pos: P3(0.6, 11.4), yaw: 0.1, act: 'idle', params: {}, face: 'neutral' };
  if (t < tm('b06')) return { phase: 'topStep', pos: P3(0.3, 12.3), yaw: 0.05, act: 'idle', params: { reachL: 'head', reachR: 'head' }, face: 'shocked', hop: true };
  const down = tm(EV.dadOut) - 2.4;
  if (t < down) return { phase: 'steps', pos: P3(0.45, 12.35), yaw: 0.05, act: 'point', params: {}, face: 'angry' };
  const dd = tm(EV.dadDrag);
  if (t < tm(EV.dadOut)) { const k = track(ctx, [[down, 0.45, 12.35, 0], [down + 0.5, 0.1, 13.6, 0, 'lin'], [tm(EV.dadOut), 0.4, 17.35, 0]], t); return { phase: 'downPath', pos: P3(k.x, k.z), yaw: 0, act: 'walk', params: { speed: 1.6 }, face: 'angry' }; }
  if (t < dd) { const u = smooth((t - tm(EV.dadOut)) / (dd - tm(EV.dadOut))); return { phase: 'tightrope', pos: P3(lerp(0.4, 0.55, u), lerp(17.35, 18.2, u)), yaw: 0.05, act: 'walk', params: { speed: 0.8, reachL: 'out', reachR: 'out' }, face: 'determined' }; }
  const dEnd = tm('b14.end') + 0.09;
  if (t < dEnd) return { phase: 'drag', pos: P3(me.pos[0] + 0.02, me.pos[2] - 0.72), yaw: 0.05, act: 'drag', params: { speed: 4.2, low: 0.1, gripY: 0.18, gripZ: 0.6 }, face: 'determined' };
  const h4 = tm(EV.h4);
  if (t < h4) return { phase: 'beside', pos: P3(-0.75, 15.65), yaw: -0.3, act: 'point', params: { headYaw: 0.4 }, face: 'angry' };
  if (t < tm('b22') - 0.02) return chainAt(ctx, t, 3, me);
  return { phase: 'sunrise', pos: P3(PLACE.mattressBed[0] - 0.2, PLACE.mattressBed[1]), yaw: PI / 2 + 0.4, act: 'sitWall', params: { u: 1, knees: 'flat', hands: 'floor', slump: 0.1 }, face: 'shocked', onMattress: true };
}
/** the H4 chain behind me (k = 1 Mom on my hood, 2 Grandma on Mom's belt, 3 Dad on Grandma's cord, 4 cat lady, 5
 *  mattress man beside): feet follow mine at walking pace (no lag), 'walk' in place at double tempo */
export const CHAIN = [null, [-0.05, -0.68], [0.05, -1.32], [0.0, -1.98], [1.15, -1.1], [-1.2, -1.45]];
export function chainAt(ctx, t, k, me = meAt(ctx, t)) {
  const [dx, dz] = CHAIN[k];
  const x = me.pos[0] + dx, z = me.pos[2] + dz;
  const moving = t >= T(ctx, EV.h4) && t < T(ctx, EV.touch);
  const reachTo = k === 1 ? { reachR: V(me.pos[0] - 0.05, gy(x, z) + 1.85, me.pos[2] - 0.2), reachL: V(me.pos[0] + 0.12, gy(x, z) + 1.8, me.pos[2] - 0.25) }
    : k <= 3 ? { reachR: V(x - CHAIN[k][0] + CHAIN[k - 1][0], gy(x, z) + 1.0, z + 0.5), reachL: V(x + 0.15, gy(x, z) + 0.95, z + 0.5) } : {};
  return { phase: 'chain', pos: P3(x, z), yaw: 0, act: moving ? 'walk' : 'idle', params: { speed: moving ? 2.4 : 1, ...reachTo }, face: k === 5 ? 'shocked' : 'scared' };
}
/** MOM: waving in the doorway (S03), on the porch, on the steps (S26), down the path (b10–b11), drags me by the hood
 *  (S29, she faces me and walks backward), loses it (S30), takes my hood again (S36), chain #1 (H4), the tea mug for
 *  the postman at sunrise */
export function momAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  if (t < tm('s04')) return { phase: 'doorway', pos: P3(-0.6, 10.42), yaw: 0.1, act: 'cheer', params: { speed: 1.6 }, face: 'scared' };
  if (t < tm(EV.dusk0)) return { phase: 'porch', pos: P3(-0.55, 11.3), yaw: 0.1, act: 'idle', params: { reachL: 'chest', reachR: 'chest' }, face: 'scared' };
  const hood = tm(EV.hood);
  if (t < hood) { const k = track(ctx, [[tm(EV.dusk0), -0.5, 12.5, 0], [tm('b10') + 0.4, -0.5, 12.5, 0], [hood - 0.05, 0.3, 17.6, 0]], t); return { phase: k.u > 0 && k.k === 1 ? 'downPath' : 'steps', pos: P3(k.x, k.z), yaw: k.k === 1 ? 0 : 0.1, act: k.k === 1 ? 'walk' : 'idle', params: { speed: 1.8 }, face: 'angry' }; }
  const me = meAt(ctx, t);
  const lose = tm(EV.snatch) - 0.3;
  if (t < lose) return { phase: 'hood', pos: P3(me.pos[0] + 0.02, me.pos[2] - 0.62), yaw: 0, act: 'backUp', params: { speed: 1.0, reachR: V(me.pos[0] - 0.06, gy(me.pos[0], me.pos[2]) + 1.86, me.pos[2] - 0.16), reachL: V(me.pos[0] + 0.1, gy(me.pos[0], me.pos[2]) + 1.82, me.pos[2] - 0.2) }, face: 'angry' };
  const dp = tm(EV.doorPull);
  if (t < dp - 0.4) return { phase: 'lost', pos: P3(0.25, 16.85), yaw: 0.2, act: 'idle', params: { reachL: 'up', reachR: 'up' }, face: 'shocked' };
  if (t < tm(EV.h4)) { const m = meAt(ctx, t); return { phase: 'hood', pos: P3(m.pos[0] + 0.02, m.pos[2] - 0.62), yaw: 0, act: 'idle', params: { reachR: V(m.pos[0] - 0.06, gy(m.pos[0], m.pos[2]) + 1.86, m.pos[2] - 0.16), reachL: V(m.pos[0] + 0.1, gy(m.pos[0], m.pos[2]) + 1.82, m.pos[2] - 0.2) }, face: 'angry' }; }
  if (t < tm('b22') - 0.02) return chainAt(ctx, t, 1, me);
  return { phase: 'sunrise', pos: P3(PLACE.postman[0] + 0.62, PLACE.postman[1] + 0.25), yaw: -PI / 2 - 0.3, act: 'idle', params: { reachR: 'out', reachL: 'side' }, face: 'smile', mug: true };
}
/** GRANDMA JUNE: runs in first (S03, a slipper left on the paving), in the hall/doorway, down to me (holds my sleeve
 *  in S36), chain #2 (H4), sitting up in a sleeping bag hugging her hot-water bottle at sunrise */
export function grandmaAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const a = tm(EV.runIn) - 0.55;
  if (t < a + 1.75) { const k = track(ctx, [[a, 0.55, 16.4, PI], [a + 0.5, 0.35, 14.6, PI, 'lin'], [a + 1.05, 0.15, 12.6, PI, 'lin'], [a + 1.35, 0.05, 10.8, PI, 'lin'], [a + 1.75, 0.15, 8.9, PI]], t); return { phase: 'runIn', pos: P3(k.x, k.z), yaw: k.yaw, act: 'sprint', params: { speed: 1.0 }, face: 'scared', lostSlipper: true }; }
  const down = tm('b14') + 0.4, dp = tm(EV.doorPull);
  if (t < down) return { phase: 'doorway', pos: P3(-0.35, 9.95), yaw: 0.1, act: 'point', params: {}, face: 'angry' };
  if (t < dp - 0.3) { const k = track(ctx, [[down, -0.35, 9.95, 0], [down + 0.6, -0.2, 12.4, 0, 'lin'], [dp - 0.3, -0.35, 15.8, 0]], t); return { phase: 'downPath', pos: P3(k.x, k.z), yaw: 0, act: 'walk', params: { speed: 1.4 }, face: 'angry' }; }
  const me = meAt(ctx, t);
  if (t < tm(EV.h4)) return { phase: 'sleeve', pos: P3(me.pos[0] - 0.58, me.pos[2] - 0.3), yaw: 0.5, act: 'idle', params: { reachR: V(me.pos[0] - 0.33, gy(me.pos[0], me.pos[2]) + 1.0, me.pos[2] - 0.05), reachL: 'side' }, face: 'angry' };
  if (t < tm('b22') - 0.02) return chainAt(ctx, t, 2, me);
  return { phase: 'sunrise', pos: P3(2.05, 23.55), yaw: -0.4, act: 'sitWall', params: { u: 1, knees: 'up', hands: 'hug', slump: 0.1 }, face: 'relieved', bottle: true, bag: true };
}
/** THE CAT LADY (next door, mint nightgown, EMPTY cat basket): along the pavement from next door and up our path
 *  looking back at the road (S09), in the doorway (S28), down to the chain (b16), beside the chain (H4), with the cat
 *  asleep in her basket at sunrise */
export function catLadyAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const a = tm('b04') - 1.6;
  if (t < a + 3.0) { const k = track(ctx, [[a, 7.5, 17.3, -PI / 2], [a + 1.4, 0.45, 17.0, -PI / 2, 'lin'], [a + 2.2, 0.3, 14.6, PI, 'lin'], [a + 3.0, 0.2, 11.4, PI]], t); return { phase: 'runIn', pos: P3(k.x, k.z), yaw: k.yaw, act: 'sprint', params: { speed: 0.8, headYaw: 1.0 }, face: 'scared', basket: 'empty' }; }
  const down = tm('b15') + 1.0;
  if (t < down) return { phase: 'doorway', pos: P3(0.4, 9.85), yaw: -0.1, act: 'point', params: {}, face: 'angry', basket: 'empty' };
  if (t < tm(EV.h4)) { const k = track(ctx, [[down, 0.4, 9.85, 0], [down + 0.6, 0.4, 12.4, 0, 'lin'], [tm(EV.h4) - 0.3, 1.4, 15.6, 0]], t); return { phase: 'downPath', pos: P3(k.x, k.z), yaw: 0, act: 'walk', params: { speed: 1.4 }, face: 'scared', basket: 'empty' }; }
  if (t < tm('b22') - 0.02) return { ...chainAt(ctx, t, 4), basket: 'empty' };
  return { phase: 'sunrise', pos: P3(2.65, 22.55), yaw: -0.9, act: 'idle', params: { reachL: 'chest' }, face: 'smile', basket: 'cat' };
}
/** THE MATTRESS MAN (tall, green pyjamas, rolled mattress on his head): up our path (S09), on the path below the steps
 *  (S28), down to the gate (S30: the mattress snatched off his head, hands left up), beside the chain (H4; grabs the
 *  mattress back as the circle slides over it), sitting up stretching at sunrise */
export function mattressManAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const a = tm('b04') - 1.2;
  if (t < a + 2.4) { const k = track(ctx, [[a, -1.6, 17.5, PI], [a + 0.7, -0.3, 16.6, PI, 'lin'], [a + 1.6, -0.15, 13.7, PI, 'lin'], [a + 2.4, -0.4, 11.5, PI]], t); return { phase: 'runIn', pos: P3(k.x, k.z), yaw: k.yaw, act: 'walk', params: { speed: 2.4, reachL: 'up', reachR: 'up' }, face: 'scared', mattress: 'head' }; }
  const snatch = tm(EV.snatch);
  if (t < tm('b11')) return { phase: 'porch', pos: P3(-0.5, 11.25), yaw: 0.1, act: 'idle', params: { reachL: 'up', reachR: 'up' }, face: 'scared', mattress: 'head' };
  if (t < snatch) { const k = track(ctx, [[tm('b11'), -0.25, 13.4, 0], [snatch - 0.35, -0.35, 17.0, 0]], t); return { phase: 'downPath', pos: P3(k.x, k.z), yaw: 0, act: k.u < 1 ? 'walk' : 'idle', params: { speed: 1.6, reachL: 'up', reachR: 'up' }, face: 'angry', mattress: 'head' }; }
  if (t < tm(EV.h4) - 0.6) return { phase: 'robbed', pos: P3(-0.35, 17.0), yaw: 0.3, act: 'idle', params: { reachL: 'up', reachR: 'up' }, face: 'shocked', mattress: null };
  if (t < tm('b22') - 0.02) { const c = chainAt(ctx, t, 5); return { ...c, mattress: t >= tm('b18') + 1.6 ? 'carry' : null }; }
  return { phase: 'sunrise', pos: P3(-1.95, 23.3), yaw: 0.6, act: 'cheer', params: { speed: 0.4 }, face: 'sleepy', mattress: null };
}
/** THE POSTMAN: asleep on his feet on the centre line from the storm drop (S02) to the end, mid-stride, letter held out
 *  toward our mailbox (drops at EV.letterDrop), a pigeon asleep on his cap from EV.pigeonLand, frost at sunrise */
export function postmanAt(ctx, t = ctx.t) {
  const [x, z] = PLACE.postman;
  return { phase: 'asleep', pos: P3(x, z), yaw: PI + 0.18, act: 'walk', poseT: 0.31, params: { speed: 1, reachR: t < T(ctx, EV.letterDrop) ? 'out' : 'side', headPitch: 0.35 }, face: 'sleepy', asleep: true, frost: isMorning(ctx, t) ? 1 : 0, letter: t < T(ctx, EV.letterDrop) };
}

// ═══════════════════════════════════════════════ THE CIRCLES (ring field) ════════════════════════════════════════
/** PIP's circle radius (m): 3 at the tear → 2.8 (S07) → 2.15 (S11 start) → 1.1 (S11 end: hopscotch 5, 4, 3 gone) →
 *  0.82 (S20) → 0.6 at EV.stop, then constant (1.2 m across) */
export function herRadius(ctx, t = ctx.t) {
  const K2 = [[1.6, 3.0], [T(ctx, 's07'), 2.8], [T(ctx, 's11'), 2.15], [T(ctx, 's12'), 1.1], [T(ctx, 'b08'), 0.82], [T(ctx, EV.stop), 0.6]];
  if (t <= K2[0][0]) return K2[0][1];
  for (let i = 0; i < K2.length - 1; i++) if (t < K2[i + 1][0]) return lerp(K2[i][1], K2[i + 1][1], smooth((t - K2[i][0]) / (K2[i + 1][0] - K2[i][0])));
  return K2[K2.length - 1][1];
}
export const HER_C = [1.05, 26.72];
/** our circle width (m across): 10.4 at the tear → 5.5 at EV.stop; narrows to 4.0 while Mom + Grandma pull me toward
 *  the door (b15, "our circle shuts"), back to 5.5 on H4's 2nd HUSS */
export function ourWidth(ctx, t = ctx.t) {
  let w = lerp(10.4, 5.5, 1 - Math.pow(1 - clamp((t - 2.0) / (T(ctx, EV.stop) - 2.0), 0, 1), 1.5));
  const dp = T(ctx, EV.doorPull), h4b = T(ctx, EV.h4b);
  w -= 1.5 * smooth((t - dp) / 2.6) * (1 - smooth((t - h4b) / 0.5));
  return w;
}
/** where our circle's street-side edge is (z of the base line, before the bulge round my sneakers) */
export function ourFrontZ(ctx, t = ctx.t) {
  const me = meAt(ctx, t), heel = me.pos[2] - 0.12;
  const sprint = T(ctx, EV.sprint), dp = T(ctx, EV.doorPull), h4 = T(ctx, EV.h4);
  if (t < sprint) return heel;
  const base = 17.43;
  if (t < dp) return base;
  if (t < h4) return lerp(base, 16.95, smooth((t - dp) / 2.6));
  return Math.max(16.95, heel);
}
/** full ring state at t → { field (storm.js FieldDesc), maskField, close, ours: {z0, z1, w, x}, her: {cx, cz, r},
 *  tongue: null | {bx, bz, tx, tz}, linked, ribbon } */
export function ringsAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const me = meAt(ctx, t), pip = pipAt(ctx, t);
  const mx = me.pos[0], mz = me.pos[2];
  const W = ourWidth(ctx, t), hw = W / 2;
  // back edge: inside the house (z −1) until H4; sweeps down our path during the slide (to 18.6)
  const h4 = tm(EV.h4), touch = tm(EV.touch);
  let z0 = -1;
  if (t >= h4) z0 = lerp(-1, 18.6, smooth((t - h4 - 0.3) / (touch - h4 - 0.3)));
  const front = ourFrontZ(ctx, t);
  const z1 = front;
  const cz = (z0 + z1) / 2, hz = (z1 - z0) / 2;
  const prims = [{ t: 'rrect', cx: 0, cz, hx: hw, hz, r: Math.min(hw, hz) * 0.88, shear: { z0, z1, dx: (t >= h4 ? mx : mx * 0.6) } }];
  // bulge round my sneakers (only while I stand/haul at the edge; asleep → curl at the tongue tip)
  const standing = !me.lying && me.phase !== 'sitUp';
  if (standing && me.pos[2] - 0.12 >= front - 0.15) prims.push({ t: 'circle', cx: mx, cz: mz + 0.02, r: 0.3, k: 0.26 });
  // the tongue (S31–S35): base on our line, tip lagging my heels (sprint) → catches up and curls round my sneakers
  let tongue = null;
  const sprint = tm(EV.sprint), fall = tm(EV.fall), dd = tm(EV.dadDrag), dEnd = tm('b14.end') + 0.09;
  if (t >= sprint && t < dEnd + 0.15) {
    const base = 17.43;
    let tipZ;
    if (t < fall) { const lagMe = meAt(ctx, Math.max(sprint, t - 0.3)); tipZ = Math.max(base, lagMe.pos[2] - 0.3); }
    else if (t < dd) { const lagAtFall = meAt(ctx, fall - 0.3).pos[2] - 0.3; tipZ = lerp(lagAtFall, mz + 0.05, smooth((t - fall) / 1.25)); }
    else tipZ = mz + 0.05;
    const L = tipZ - base;
    if (L > 0.05) {
      const snap = t > dEnd - 0.4 ? 1 - smooth((t - (dEnd - 0.4)) / 0.4) : 1;
      const ra = 0.15 * clamp(1.4 / (0.8 + L), 0.45, 1) * snap, rb = ra * 0.62;
      tongue = { bx: mx, bz: base - 0.1, tx: mx, tz: tipZ };
      prims.push({ t: 'seg', ax: mx, az: base - 0.15, bx: mx, bz: tipZ, ra, rb, k: 0.3 });
      if (t >= fall && snap > 0.5) prims.push({ t: 'circle', cx: mx, cz: tipZ + 0.18, r: 0.24 * clamp((t - fall - 0.6) / 0.6, 0, 1), k: 0.2 });
    }
  }
  const ours = { prims };
  // ── Pip's circle
  let hcx = HER_C[0], hcz = HER_C[1];
  const r = herRadius(ctx, t);
  const land = tm(EV.land), hop = tm(EV.hop);
  if (pip.phase === 'hop') hcz += pip.pos[2] - PLACE.pipHug[1];
  if (t >= hop) { const u = smooth((t - hop) / (land - hop)); hcx = lerp(hcx, 0.8, u); hcz = lerp(hcz, 26.45, u); }
  const herPrims = [{ t: 'circle', cx: hcx, cz: hcz, r }];
  if (t >= tm(EV.stop) - 0.4 && t < hop) herPrims.push({ t: 'circle', cx: PLACE.pipHug[0] - 0.12, cz: hcz - r + 0.04, r: 0.1, k: 0.12 });
  if (pip.phase === 'legOut') {
    // the line stretches after the yanked slipper like elastic but LAGS: its tip stays ≥ 0.3 m short of the heel (the
    // slipper is OUT in the storm, never inside a bulge); once the leg is back in, the tongue sinks back into the loop
    const f = pip.footL, base = hcz - r, heel = f.z + 0.1;
    const stretch = base - 0.25 * smooth(clamp((t - tm(EV.slide)) / 0.5, 0, 1)) * (t < tm(EV.slack) ? 1 : 1 - smooth((t - tm(EV.slack)) / 0.4));
    const tipZ = Math.max(stretch, heel + 0.25);
    if (base - tipZ > 0.04) herPrims.push({ t: 'seg', ax: f.x, az: base + 0.08, bx: f.x, bz: tipZ, ra: 0.07, rb: 0.035, k: 0.12 });
  }
  if (t >= tm(EV.h5)) { hcx += pip.pos[0] - PLACE.pipSun[0]; hcz += pip.pos[2] - PLACE.pipSun[1]; herPrims[0].cx = hcx; herPrims[0].cz = hcz; }   // H5: her loop comes with her feet
  // the twist (S50, from b21): HER line curled round her two pink slippers where hugHold (lean 1, default HUG_CAM)
  // puts her feet, exactly as ours curls round my sneakers
  if (t >= tm('b21') - 0.3 && !isMorning(ctx, t)) {
    const c = Math.atan2(HUG_CAM[0] - PLACE.J[0], HUG_CAM[2] - 25.52), th = c - 1.37;
    herPrims.push({ t: 'circle', cx: PLACE.J[0] + Math.sin(th) * 0.6, cz: 25.52 + Math.cos(th) * 0.6, r: 0.24, k: 0.14 });
  }
  if (t >= land) herPrims.push(isMorning(ctx, t) ? { t: 'circle', cx: pip.pos[0], cz: pip.pos[2] + 0.02, r: 0.2, k: 0.15 }   // sunrise: her line curled round her slippers
    : { t: 'circle', cx: 1.0, cz: 26.06, r: 0.16, k: 0.12 });                                                                 // the click point at the join
  const her = { prims: herPrims };
  // ── before the tear: one loop (ours + neck + hers); the neck pinches like dough and tears at EV.tear
  const tearT = tm(EV.tear);
  const pinch = clamp((t - (tearT - 0.32)) / 0.7, 0, 1) * 1.7;
  let neck = null;
  if (pinch < 1.65) neck = { t: 'seg', ax: PLACE.meKerb[0], az: PLACE.meKerb[1] - 0.2, bx: PLACE.pipSpot[0], bz: PLACE.pipSpot[1], ra: 0.6, rb: 0.6, pinch };
  const field = { loops: [ours, her], neck, neckK: 0.55 };
  // the storm mask: the neck fills with mist as the S01 walls close
  const cu = smooth(clamp((t - EV.closeA) / (EV.closeB - EV.closeA), 0, 1));
  const maskField = neck ? { loops: [ours, her], neck: { ...neck, ra: 0.6 * (1 - cu), rb: 0.6 * (1 - cu * 0.7) }, neckK: 0.55 * (1 - cu) + 0.01 } : null;
  const close = neck ? { ax: PLACE.meKerb[0], az: PLACE.meKerb[1], bx: PLACE.pipSpot[0], bz: PLACE.pipSpot[1], u: cu } : null;
  // ribbon between touching circles (S43 → the hop)
  let ribbon = null;
  const gap = (hcz - r) - (front + 0.35);
  if (t >= touch - 0.8 && t < land + 0.35) {
    const k = clamp(1 - (gap - 0.12) / 0.8, 0, 1) * (t > land ? 1 - smooth((t - land) / 0.3) : 1);
    ribbon = { x: PLACE.J[0], z: PLACE.J[1] - 0.02, nx: 0, nz: 1, k, w: 1 };
  }
  return { field, maskField, close, ours: { z0, z1, w: W, x: mx }, her: { cx: hcx, cz: hcz, r }, tongue, ribbon, linked: t >= land };
}
/** is a world point inside a circle at t (the gold line keeps you awake)? → F < 0 */
export function insideCircle(ctx, x, z, t = ctx.t) {
  const s = ctx.set && ctx.set.storm && ctx.set.storm.last && ctx.set.storm.last.F;
  return s ? s(x, z) < 0 : true;
}

// ═══════════════════════════════════════════════ THE STORM (look state) ══════════════════════════════════════════
const C = (h, k = 1) => new THREE.Color(h).multiplyScalar(k);
const MIST = {
  dusk: { col: C('#f0e2d6', 0.86), shade: C('#bdb4cf', 0.8), sun: C('#ffb47a', 0.28), lamp: C('#ffcf8a', 0), gold: C('#ffcf5a', 0.14) },
  night: { col: C('#aeaacb', 0.36), shade: C('#7a779a', 0.32), sun: C('#a9bde0', 0.07), lamp: C('#ffcf8a', 1.1), gold: C('#ffcf5a', 0.28) },
  morning: { col: C('#ffe4d2', 1.05), shade: C('#e8c0bd', 0.9), sun: C('#ffd2a0', 0.55), lamp: C('#ffcf8a', 0), gold: C('#ffe2a0', 0.05) },
};
const mixMist = (a, b, u) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k].clone().lerp(b[k], u)]));
/** storm look/behaviour at t: { opacity, time (drift: frozen EV.stop → EV.thaw), mist colours, lineCol, curtainH,
 *  frozen } */
export function stormAt(ctx, t = ctx.t) {
  const stop = T(ctx, EV.stop), thaw = T(ctx, EV.thaw);
  const drift = t < stop ? t : t < thaw ? stop : stop + (t - thaw);
  const morning = isMorning(ctx, t);
  const n = nightAt(ctx, t);
  const climax = smooth(clamp((t - T(ctx, EV.h4)) / 0.6, 0, 1));
  let mist = morning ? MIST.morning : mixMist(MIST.dusk, MIST.night, n);
  if (!morning && climax > 0) mist = { ...mist, gold: mist.gold.clone().multiplyScalar(1 + 1.0 * climax) };
  mist.sunDir = V(...(morning ? SUNRISE_SUN : n > 0.7 ? MOON : DUSK_SUN));
  mist.lampPos = V(...PLACE.lampHead);
  mist.lamp = mist.lamp.clone().multiplyScalar(morning ? 0 : lampOn(ctx, 0, t));
  const lineK = morning ? 1.15 : lerp(2.3, 2.7, n);
  const lineCol = morning ? C('#ffe7b0', lineK) : C('#ffcf5a', lineK);
  // flare when the circles touch
  const tt = T(ctx, EV.touch); const flare = t > tt - 0.05 && t < tt + 0.6 ? Math.exp(-Math.max(0, t - tt) * 6) : 0;
  lineCol.multiplyScalar(1 + 1.4 * flare);
  // sunrise: thinned to pink-gold wisps (0.35 after the dip → 0.12 by S52) and gone by the bookend S53
  const mOp = morning ? lerp(0.35, 0.12, smooth((t - T(ctx, 'b22')) / (T(ctx, 's52') - T(ctx, 'b22')))) * (1 - smooth((t - T(ctx, 's53') + 0.1) / 0.2)) : 1;
  return {
    opacity: mOp, time: drift, moteT: drift, frozen: t >= stop && t < thaw, mist, lineCol, flare,
    curtainH: morning ? 3.2 : 5.0, curtainK: morning ? 0.5 : 0.45, cardK: morning ? 0.1 : 0.11, sheetK: morning ? 0.7 : 1,
    moteK: morning ? 0.25 : 0.8, haloK: morning ? 0.06 : lerp(0.12, 0.18, n), chalk: 1, lineWidth: 0.07,
  };
}

// ═══════════════════════════════════════════════ PROPS IN THE WORLD ══════════════════════════════════════════════
/** the WASHING LINE at t → { mode, pts: control points (world), slack, sheetFallen, bag: null | [x,y,z] (peg bag
 *  position when not in a hand), holder: 'none' | 'me' | 'pip' | 'both' } — world() draws it from canonical hand
 *  points; after posing your characters call driveWashingLine(ctx) to route it through the POSED hands. */
export function washingLineAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const A = PLACE.lineA, B = PLACE.lineB, hookY = GY + 0.05 + 1.76;
  const pA = [A[0], hookY, A[1]], pB = [B[0], hookY, B[1]];
  const throwT = tm(EV.throw), catchT = tm(EV.catch), tie = tm(EV.tie), pull = tm(EV.pull), slack = tm(EV.slack), grab = tm(EV.grabLine), letGo = tm(EV.letGo);
  if (t < throwT - 0.6) return { mode: 'strung', pts: [pB, pA], slack: 0.06, sheetFallen: 0, bag: [A[0] + 0.05, hookY - 0.02, A[1]], holder: 'none' };
  const me = meAt(ctx, t), pip = pipAt(ctx, t);
  const myHand = [me.pos[0] + 0.25, me.pos[1] + 1.45, me.pos[2] + 0.15];
  const pipWaist = [pip.pos[0], pip.pos[1] + 0.62, pip.pos[2] - 0.05];
  const pipHands = [pip.pos[0] - 0.05, pip.pos[1] + 0.8, pip.pos[2] - 0.22];
  if (t < throwT) { const u = smooth((t - throwT + 0.6) / 0.6); return { mode: 'whirl', pts: [pB, [lerp(A[0], myHand[0], u), lerp(hookY, myHand[1], u), lerp(A[1], myHand[2], u)]], slack: 0.3, sheetFallen: u, bag: null, holder: 'me' }; }
  if (t < catchT) {
    const u = clamp((t - throwT) / (catchT - throwT), 0, 1);
    const bag = [lerp(myHand[0], pipHands[0], u), lerp(myHand[1] + 0.4, pipHands[1], u) + Math.sin(u * PI) * 2.2, lerp(myHand[2], pipHands[2], u)];
    return { mode: 'thrown', pts: [pB, myHand, bag], slack: [0.4, 0.02], sheetFallen: 1, bag, holder: 'me' };
  }
  if (t < pull) return { mode: t < tie ? 'caught' : 'tying', pts: [pB, myHand, t < tie ? pipHands : pipWaist], slack: [0.4, 0.5], sheetFallen: 1, bag: null, holder: 'both' };
  if (t < slack) return { mode: 'taut', pts: [pB, myHand, pipWaist], slack: [0.4, 0.01], sheetFallen: 1, bag: null, holder: 'both' };
  const myFeet = [me.pos[0] + 0.2, me.pos[1] + 0.03, me.pos[2] + 0.2];
  if (t < grab) return { mode: 'slackOnRoad', pts: [pB, myFeet, pipWaist], slack: [0.5, 1], sheetFallen: 1, bag: null, holder: 'pip' };
  if (t < letGo) return { mode: 'haul', pts: [pB, myFeet, myHand, pipWaist], slack: [0.6, 0.2, 0.02], sheetFallen: 1, bag: null, holder: 'both' };
  return { mode: 'dangling', pts: [pB, myFeet, pipWaist], slack: [0.6, 1], sheetFallen: 1, bag: null, holder: 'pip' };
}
/** the MATTRESS at t → { mode: 'head' (rolled on the mattress man's head) | 'shield' (unrolled in my fists) | 'road'
 *  (flat in the mist where I fell) | 'carry' (rolled under the mattress man's arm, S42 on) | 'bed' (flat, Dad on it at
 *  sunrise), pos, yaw, roll, stand }  world() places 'road' and 'bed'; the carried modes need posed hands →
 *  holdMattress(ctx) after posing (hidden by world() otherwise). */
export function mattressAt(ctx, t = ctx.t) {
  const tm = (a) => T(ctx, a);
  const snatch = tm(EV.snatch), fall = tm(EV.fall);
  if (t < snatch) return { mode: 'head', roll: 1, stand: 0 };
  if (t < fall - 0.05) return { mode: 'shield', roll: 1 - smooth((t - snatch) / 0.35), stand: 1 };
  if (isMorning(ctx, t)) return { mode: 'bed', pos: P3(...PLACE.mattressBed), yaw: PI / 2, roll: 0, stand: 0 };
  if (t < tm('b18') + 1.6) { const [x, z] = PLACE.mattressRoad; return { mode: 'road', pos: P3(x, z), yaw: 0.08, roll: 0, stand: 0 }; }
  return { mode: 'carry', roll: 1, stand: 0 };
}
export const tally30At = (ctx, t = ctx.t) => ramp(t, T(ctx, EV.tally), 0.4);
export function letterAt(ctx, t = ctx.t) {
  const d = T(ctx, EV.letterDrop); const [x, z] = PLACE.postman;
  if (t < d) return { mode: 'hand' };
  const u = clamp((t - d) / 0.3, 0, 1);
  return { mode: u < 1 ? 'falling' : 'road', pos: [x + 0.35 - 0.05 * u, lerp(GY + 1.2, GY + 0.0, u * u), z - 0.55 + 0.1 * u], rot: [-PI / 2 + (1 - u) * 1.2, 0.3, 0] };
}
export const pigeonAt = (ctx, t = ctx.t) => {
  const l = T(ctx, EV.pigeonLand);
  if (t < l - 0.6) return { mode: 'away' };
  if (t < l) { const u = (t - l + 0.6) / 0.6; return { mode: 'flying', u }; }
  return { mode: t < l + 0.6 ? 'settle' : 'asleep' };
};

// ═══════════════════════════════════════════════ world(): the set calls this every frame ═════════════════════════
/** OVERRIDES (per shot):
 *   • a home option the shot def lists in `options` is never touched by world() (static override);
 *   • options: { manual: ['line', 'mattress', 'letter', 'doorframe', 'storm', 'lamps', …] } → world() leaves those
 *     alone (you drive them); never ctx.add a world prop without listing it in manual;
 *   • options: { worldT: 15.4 } → world() shows the WORLD (rings, storm, props) as it was at that time (flash-cuts
 *     S46–S48); characters: call stageStreet(ctx, worldT) yourself;
 *   • options: { world: false } → world() does nothing this shot;
 *   • options: { ringWidth: 0.12 } → a wider gold line (the god shot from 30 m); { stormK: 0.6 } mist opacity scale;
 *     { haloK } halo override; { sheetK, curtainK, cardK, moteK } per-layer mist overrides (a lens low inside the storm
 *     sees the horizontal sheets at grazing angles → sheetK 0.2–0.3 kills the white-out); { near } a near-mist band (or
 *     call ctx.set.storm.setNear(spec) in update); { noCard: true } hides the fact card (never needed).
 *  Home options world() drives (unless the shot lists them): frontDoorOpen 1, lamp 1 (hall lamp: the warm slot),
 *  kitchenLight 0.6, nightMix (dusk_to_night), streetLights (lamp stagger), porchGlow. */
export function world(ctx, set, t0) {
  const def = ctx.shot || {}, so = def.options || {};
  if (set.world && set.world.waistLoops) set.world.waistLoops.visible = false;   // S18 re-shows it in its update
  hoodieGuard(ctx, set.options.lighting, so.worldT != null ? so.worldT : t0);   // before any early return (deterministic)
  if (so.world === false) return;
  const t = so.worldT != null ? so.worldT : t0;
  const manual = new Set(so.manual || []);
  const opt = (k, v) => { if (!(k in so) && set.options[k] !== v) set.set(k, v); };
  const W = set.world;
  const L = set.options.lighting;
  opt('frontDoorOpen', 1);
  opt('lamp', isMorning(ctx, t) ? 0.4 : 1);
  opt('kitchenLight', isMorning(ctx, t) ? 0.2 : 0.6);
  if (L === 'dusk_to_night') opt('nightMix', nightAt(ctx, t));
  // street lamps: the kit lamp (heads + the light under Pip's lamp) comes on with Pip's lamp (the last); the others
  // are our own glow caps, staggered
  if (!manual.has('lamps')) {
    const pipLamp = lampOn(ctx, 0, t);
    if (L === 'dusk' || L === 'dusk_to_night') opt('streetLights', pipLamp);
    W.lampGlows.forEach((g, i) => g.userData.set(t, { on: L === 'morning' ? 0 : L === 'dusk' ? 0 : L === 'dusk_to_night' ? lampOn(ctx, i, t) : 1 }));
  }
  // ── the rings + the storm
  if (!manual.has('storm')) {
    const R = ringsAt(ctx, t), S = stormAt(ctx, t);
    set.storm.update({ ...S, field: R.field, maskField: R.maskField, close: R.close, ribbon: R.ribbon,
      opacity: S.opacity * (so.stormK ?? 1), lineWidth: so.ringWidth ?? S.lineWidth, haloK: so.haloK ?? S.haloK, near: so.near ?? null,
      sheetK: so.sheetK ?? S.sheetK, curtainK: so.curtainK ?? S.curtainK, cardK: so.cardK ?? S.cardK, moteK: so.moteK ?? S.moteK, region: so.region ?? null,
      hole: typeof so.hole === 'function' ? so.hole(ctx, t) : so.hole ?? null });
    set.ringLight.position.set(R.ours.x, GY + 0.25, R.ours.z1 - 0.2);
    set.ringLight.intensity = (L === 'morning' ? 0 : 1) * (0.6 + 1.6 * smooth(clamp((t - T(ctx, EV.h4)) / 0.6, 0, 1))) * (so.ringLightK ?? 0.5);
    set.ringLight.visible = set.ringLight.intensity > 0;
  }
  // ── washing line + sheet + peg bag
  if (!manual.has('line')) {
    const wl = washingLineAt(ctx, t);
    W.cord.userData.set(t, { pts: wl.pts, slack: wl.slack, pegs: wl.mode === 'strung' });
    W.sheet.userData.set(t, { fallen: wl.sheetFallen, sway: 0.04 });
    W.pegBag.visible = !!wl.bag; if (wl.bag) W.pegBag.position.set(...wl.bag);
  }
  // ── mattress (road / bed only)
  if (!manual.has('mattress')) {
    const m = mattressAt(ctx, t), show = m.mode === 'road' || m.mode === 'bed';
    W.mattress.visible = show;
    if (show) { W.mattress.position.set(...m.pos); W.mattress.rotation.set(0, m.yaw, 0); W.mattress.userData.set(t, { roll: m.roll, stand: m.stand }); }
  }
  // ── doorframe stroke 30, letter, frost, mug, sleepover at sunrise, the cat lady's basket
  if (!manual.has('doorframe')) W.board.userData.set(t, { stroke30: tally30At(ctx, t) });
  if (!manual.has('letter')) { const l = letterAt(ctx, t); W.letter.visible = l.mode !== 'hand'; if (l.pos) { W.letter.position.set(...l.pos); W.letter.rotation.set(...l.rot); } }
  const morning = isMorning(ctx, t);
  if (!manual.has('sunrise')) W.sunrise.visible = morning;
  W.hall.visible = !morning || true;
  // ── the red fact card (one sentence, over b22 + the first half of b23) and the dip through white
  if (!so.noCard) drawFactCard(ctx, t0);
  const dipT = T(ctx, EV.dip);
  // (asymmetric: the white only starts 0.08 s before the dip so S50's hold on the slippers is not eaten)
  if (t0 > dipT - 0.08 && t0 < dipT + 0.3) { const a = t0 < dipT ? smooth((t0 - dipT + 0.08) / 0.08) : 1 - smooth((t0 - dipT) / 0.3); if (a > 0) ctx.fx.overlay('#fff8ee', a); }
}

// ═══════════════════════════════════════════════ hoodie guard (polish 2) ═════════════════════════════════════════
/** the black hoodie must READ black: under the warm dusk key the #1d1d22 albedo came out milk-chocolate (rgb ≈ 97/71/56,
 *  sat 0.42). world() calls this every frame: in dusk light (dusk 1 → night 0 across dusk_to_night) my hoodie albedo
 *  goes to a darker, slightly cool #0b0d13 (the warm key lands on it neutral), the grey trousers to a cooler #3e4350
 *  (vertex colours). Pure function of the lighting state (re-set from the stored originals every frame). */
// the narrator's meshes are merged with VERTEX colours (linear): hoodie (0.0123, 0.0123, 0.0160), trousers (0.0908,
// 0.0953, 0.1119) — matched exactly once per character, rewritten every frame
const GUARD = [
  { from: [0.0123, 0.0123, 0.0160], to: new THREE.Color('#070b14') },   // hoodie (cool: the warm sun lands on it neutral)
  { from: [0.0908, 0.0953, 0.1119], to: new THREE.Color('#3e4350') },   // trousers
];
const _guard = new WeakMap(), _specMats = new Map();
const SPEC_DARK = { value: 1 }, HOOD_K = { value: 0 }, HOOD_LUM = { value: 0.012 }, HOOD_TINT = { value: new THREE.Vector3(0.15, 0.8, 2.4) };
function guardSets(ch) {
  let g = _guard.get(ch);
  if (g) return g;
  g = [];
  ch.root.traverse((o) => {
    const c = o.isMesh && o.geometry && o.geometry.attributes.color;
    if (!c) return;
    GUARD.forEach((G, gi) => {
      const idx = [];
      for (let i = 0; i < c.count; i++) if (Math.abs(c.getX(i) - G.from[0]) < 6e-4 && Math.abs(c.getY(i) - G.from[1]) < 6e-4 && Math.abs(c.getZ(i) - G.from[2]) < 6e-4) idx.push(i);
      if (idx.length) g.push({ attr: c, idx, gi });
    });
  });
  // the warm dusk sun's SPECULAR (F0 0.04 on the toy finish) was what browned the hoodie, not its albedo: my meshes get
  // a clone of their material whose specular fades out on DARK albedo (hoodie, trousers' shadows, hair) by uSpecDark
  // (1 = untouched: night / morning; dusk 0.12). Swapped once, before the first frame that shows me.
  ch.root.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.vertexColors || !o.material.isMeshStandardMaterial) return;
    let m = _specMats.get(o.material);
    if (!m) {
      m = o.material.clone();
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uSpecDark = SPEC_DARK; sh.uniforms.uHoodK = HOOD_K; sh.uniforms.uHoodLum = HOOD_LUM; sh.uniforms.uHoodTint = HOOD_TINT;
        sh.fragmentShader = 'uniform float uSpecDark, uHoodK, uHoodLum; uniform vec3 uHoodTint;\n' + sh.fragmentShader
          .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
  float ep31dk = 1.0 - smoothstep( 0.03, 0.14, max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ) );
  { float ep31k = mix( 1.0, uSpecDark, ep31dk ); material.specularColor *= ep31k; material.specularF90 *= ep31k; }
  // the dusk HOODIE vertices only (#070b14 signature: b > 1.4 r, max < 0.03 — never hair, skin, trousers or the sole)
  float ep31hood = step( max( max( diffuseColor.r, diffuseColor.g ), diffuseColor.b ), 0.03 ) * step( 1.4 * diffuseColor.r, diffuseColor.b );`)
          .replace('#include <dithering_fragment>', `{ // the hoodie LUMINANCE GUARD: neutral (pre-cooled against the warm grade), luminance clamped
    float l = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
    vec3 g = uHoodTint * min( l, uHoodLum );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, g, uHoodK * ep31hood ); }
#include <dithering_fragment>`);
      };
      m.customProgramCacheKey = () => 'ep31-hoodie-guard';
      _specMats.set(o.material, m);
    }
    o.material = m;
  });
  _guard.set(ch, g);
  return g;
}
export function hoodieGuard(ctx, L, t = ctx.t) {
  const me = ctx.cast && ctx.cast.me;
  if (!me || !me.root) return;
  const k = L === 'dusk' ? 1 : L === 'dusk_to_night' ? 1 - smooth(clamp(nightAt(ctx, t), 0, 1)) : 0;
  SPEC_DARK.value = lerp(1, 0.0, k); HOOD_K.value = k;
  for (const e of guardSets(me)) {
    const G = GUARD[e.gi], r = lerp(G.from[0], G.to.r, k), gg = lerp(G.from[1], G.to.g, k), b = lerp(G.from[2], G.to.b, k);
    let changed = false;
    for (const i of e.idx) if (e.attr.getX(i) !== r || e.attr.getY(i) !== gg || e.attr.getZ(i) !== b) { e.attr.setXYZ(i, r, gg, b); changed = true; }
    if (changed) e.attr.needsUpdate = true;
  }
}

// ═══════════════════════════════════════════════ the red fact card ═══════════════════════════════════════════════
export const CARD_TEXT = "Fortnite Infinite's storm can split the map into safe zones, each with its own winner.";
/** drawn by world() every frame between markers card_in and card_out (0.12 s fades): a red rounded panel in the top
 *  third (centre y 0.2), white caps (Nunito 900), wrapped to three lines. Captions keep running under it. */
export function drawFactCard(ctx, t) {
  const a0 = T(ctx, EV.cardIn), a1 = T(ctx, EV.cardOut);
  if (t < a0 || t >= a1) return;
  const alpha = Math.min(clamp((t - a0) / 0.12, 0, 1), clamp((a1 - t) / 0.12, 0, 1));
  ctx.fx.draw((g, Wd, Ht) => {
    const text = CARD_TEXT.toUpperCase();
    const maxW = Wd * 0.8;
    let size = 70, lines;
    for (; size > 30; size -= 2) {
      g.font = `900 ${size}px "ITT Nunito", "Nunito", sans-serif`;
      lines = []; let cur = '';
      for (const w of text.split(' ')) { const tryL = cur ? cur + ' ' + w : w; if (g.measureText(tryL).width <= maxW) cur = tryL; else { lines.push(cur); cur = w; } }
      if (cur) lines.push(cur);
      if (lines.length <= 3) break;
    }
    const lh = size * 1.12, padX = 46, padY = 34;
    const bw = Math.max(...lines.map((l) => g.measureText(l).width)) + padX * 2, bh = lines.length * lh + padY * 2;
    const cx = Wd / 2, cy = Ht * 0.2, x = cx - bw / 2, y = cy - bh / 2, r = 34;
    const pop = 1 + 0.05 * (1 - clamp((t - a0) / 0.18, 0, 1));
    g.save(); g.globalAlpha = alpha; g.translate(cx, cy); g.scale(pop, pop); g.translate(-cx, -cy);
    g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 26; g.shadowOffsetY = 10;
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + bw, y, x + bw, y + bh, r); g.arcTo(x + bw, y + bh, x, y + bh, r); g.arcTo(x, y + bh, x, y, r); g.arcTo(x, y, x + bw, y, r); g.closePath();
    const grd = g.createLinearGradient(0, y, 0, y + bh); grd.addColorStop(0, '#f2333a'); grd.addColorStop(1, '#c8141c');
    g.fillStyle = grd; g.fill();
    g.shadowColor = 'transparent'; g.lineWidth = 5; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.stroke();
    g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `900 ${size}px "ITT Nunito", "Nunito", sans-serif`;
    lines.forEach((l, i) => { g.shadowColor = 'rgba(80,0,0,0.5)'; g.shadowBlur = 6; g.shadowOffsetY = 3; g.fillText(l, cx, y + padY + lh * (i + 0.5)); });
    g.restore();
  });
}

// ═══════════════════════════════════════════════ staging helpers ═════════════════════════════════════════════════
/** limp limb (asleep): after pose(), make `joint` ('armR' | 'armL' | 'legL' | 'legR') hang straight down in world
 *  space with a slow damped swing; its child joints relax nearly straight. amount 0..1 blends from the pose. */
export function limp(ch, joint, t, { amount = 1, swing = 0.08, seed = 0, bend = 0.12 } = {}) {
  if (amount <= 0) return;
  const j = ch.joints[joint]; if (!j) return;
  ch.root.updateMatrixWorld(true);
  const pq = new THREE.Quaternion(); j.parent.getWorldQuaternion(pq);
  const yawQ = new THREE.Quaternion(); ch.root.getWorldQuaternion(yawQ);
  const sw = new THREE.Quaternion().setFromEuler(new THREE.Euler(swing * Math.sin(t * 1.9 + seed), 0, swing * 0.6 * Math.sin(t * 1.3 + seed * 2)));
  const want = yawQ.clone().multiply(sw);
  const local = pq.clone().invert().multiply(want);
  j.quaternion.slerp(local, amount);
  const child = { armR: 'foreArmR', armL: 'foreArmL', legL: 'shinL', legR: 'shinR' }[joint];
  if (child && ch.joints[child]) ch.joints[child].quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(joint.startsWith('leg') ? bend : -bend, 0, 0)), amount);
  const end = { armR: 'handR', armL: 'handL', legL: 'footL', legR: 'footR' }[joint];
  if (end && ch.joints[end]) ch.joints[end].quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(joint.startsWith('leg') ? 0.5 : 0.1, 0, 0)), amount);
}
/** asleep on the spot: hold the action at a frozen pose time, 'sleepy' face, slow breathing, slumped head */
export function asleep(ch, t, action = 'idle', params = {}, { poseT = 0.3, breathe = 0.012 } = {}) {
  ch.pose(action, poseT, { headPitch: 0.4, ...params });
  ch.face('sleepy', t);
  const b = ch.body; if (b) { const s = b.scale.x; b.scale.set(s, s * (1 + breathe * Math.sin(t * 1.7)), s); }
}
/** place + pose ONE cast member at its canonical state (returns the state). opts: { t, pose: false (place only) } */
export const STATE_FN = { me: meAt, pip: pipAt, dad: dadAt, mom: momAt, grandma: grandmaAt, catLady: catLadyAt, mattressMan: mattressManAt, postman: postmanAt };
export function stage(ctx, id, { t = ctx.t, pose = true, params = {} } = {}) {
  const fn = STATE_FN[id]; if (!fn) return null;
  const s = fn(ctx, t);
  ctx.place(id, s.pos, { yaw: s.yaw });
  if (!pose) return s;
  const ch = ctx.cast[id];
  if (s.asleep && !s.lying) asleep(ch, t, s.act, { ...s.params, ...params }, { poseT: s.poseT ?? 0.3 });
  else { ch.pose(s.act, s.poseT ?? t, { ...s.params, ...params }); ch.face(s.face, t); if (s.asleep) ch.face('sleepy', t); }
  if (id === 'pip' && s.legAsleep) limp(ch, 'legL', t, { swing: s.hop ? 0.25 : 0.06, seed: 2 });
  if (id === 'me' && t >= T(ctx, 'b19.w12')) limp(ch, 'armR', t, { amount: smooth((t - T(ctx, 'b19.w12')) / 0.5), swing: 0.06, seed: 1 });
  return s;
}
/** place + pose every canonical person who is in the current shot's cast (me, pip, dad, mom, grandma, catLady,
 *  mattressMan, postman) and the creatures (cat in Pip's arms / the cat lady's basket, pigeon on the postman's cap).
 *  except: ['me', …] → skip those (you place them). Call FIRST in update, then override. → { me: state, pip: … } */
export function stageStreet(ctx, { t = ctx.t, except = [] } = {}) {
  const out = {};
  for (const id of Object.keys(STATE_FN)) if (inShot(ctx, id) && !except.includes(id)) out[id] = stage(ctx, id, { t });
  if (inShot(ctx, 'cat') && !except.includes('cat')) out.cat = stageCat(ctx, t);
  if (inShot(ctx, 'pigeon') && !except.includes('pigeon')) out.pigeon = stagePigeon(ctx, t);
  return out;
}
/** the cat: squeezed under Pip's left arm ('loaf', root locked to her chest) until bub3, held up between our faces in
 *  S50, asleep in the cat lady's basket at sunrise (needs P.catBasket placed: we put it at her canonical feet) */
/** a character's true world yaw (root.rotation.y is an Euler component and lies for |yaw| > π/2) */
export function worldYaw(ch) { const v = new THREE.Vector3(0, 0, 1).applyQuaternion(ch.root.quaternion); return Math.atan2(v.x, v.z); }
export function stageCat(ctx, t = ctx.t) {
  const cat = ctx.cast.cat;
  if (isMorning(ctx, t)) {
    const s = catLadyAt(ctx, t);
    ctx.place('cat', [s.pos[0] + 0.35, s.pos[1] + 0.05, s.pos[2] + 0.1], { yaw: s.yaw + 0.4 });
    cat.pose('loaf', 0); cat.face('sleepy', t); return { mode: 'basket' };
  }
  const pip = ctx.cast.pip;
  if (pip && pip.root.parent) {
    const held = t >= T(ctx, EV.bub3) - 0.3;
    const ph = pipAt(ctx, t).phase;
    // squeezed under her LEFT arm, head by her chin, looking out the way she looks; while she hugs the post it is
    // squashed between her chest and the post (never over her face); in the hug, low between us
    const c = held ? jointWorld(pip, 'handR').lerp(jointWorld(pip, 'handL'), 0.5).add(V(0, -0.08, 0))
      : ['hugPost', 'legOut', 'hop', 'jerked', 'letGo'].includes(ph) ? jointWorld(pip, 'torso', [0.0, 0.12, 0.26])
      : ph === 'hugNeck' ? jointWorld(pip, 'torso', [0.08, 0.0, 0.22]) : jointWorld(pip, 'torso', [0.15, 0.3, 0.17]);
    ctx.place('cat', [c.x, c.y - 0.2, c.z], { yaw: worldYaw(pip) + (held ? PI : 0.35) });
    cat.pose('loaf', t); cat.face(t >= T(ctx, 'b20') && t < T(ctx, 'b21') ? 'sleepy' : 'stare', t);
    return { mode: held ? 'held' : 'arms' };
  }
  const s = pipAt(ctx, t);
  ctx.place('cat', [s.pos[0] + 0.1, s.pos[1] + 0.62, s.pos[2] + 0.1], { yaw: s.yaw + PI / 2 }); cat.pose('loaf', t); cat.face('stare', t);
  return { mode: 'arms' };
}
export function stagePigeon(ctx, t = ctx.t) {
  const p = ctx.cast.pigeon, st = pigeonAt(ctx, t);
  const pm = ctx.cast.postman;
  let head;
  if (pm && pm.root.parent) head = jointWorld(pm, 'head', [0, 0.72, 0.0]);
  else head = V(PLACE.postman[0], groundY(...PLACE.postman) + 2.12, PLACE.postman[1]);
  if (st.mode === 'away') { ctx.place('pigeon', [head.x + 3, head.y + 3, head.z + 2]); p.root.visible = false; return st; }
  p.root.visible = true;
  if (st.mode === 'flying') { const u = st.u; ctx.place('pigeon', [head.x + (1 - u) * 1.6, head.y + (1 - u) * 1.2, head.z - (1 - u) * 0.8], { yaw: 0.6 }); p.pose('flap', t); p.face('neutral', t); return st; }
  ctx.place('pigeon', [head.x, head.y, head.z], { yaw: PI + 0.5 });
  p.pose('sit', t); p.face(st.mode === 'asleep' ? 'sleepy' : 'neutral', t);
  return st;
}
/** S45b / S49 / S50 (after the hop, before the dip): the HUG blocking for a camera INSIDE Pip's loop south-west of us
 *  — no: the camera stands INSIDE OUR loop north-east of us (HUG_CAM ≈ [2.6, GY + 1.05, 24.2], looking south-west at
 *  the pair, the lamp pool + Pip's loop + the storm behind). I kneel on one knee at the join facing 0.87 rad off the
 *  lens (a V), my good left arm round her back, the sleeping right arm limp; Pip hangs round my neck ('hugNeck',
 *  face turned to the lens). lean 0 → 1 (S50): she leans back in my arm and holds the cat up between our faces.
 *  opts { lt, camPos (Vector3: the V is laid out for it + faces turn to it; default HUG_CAM), lean, lens (Vector3: the
 *  real lens when it differs from camPos — faces turn to it, the V stays laid out for camPos) } → { me, pip, camPos }
 *  meFace: my faceCam toward the lens (0.5; S45b 0.15 = my closed-eye profile). polish 2: lean 0 is re-solved so
 *  Pip's head rests beside mine (HUG_GAP across the lens) and the head blocks clear by ≥ 0.06 m (headsClash). */
export const HUG_CAM = [2.95, 1.05, 23.9];
/** polish 2: distance between the two head centres in the hug (m, across the lens) */
export const HUG_GAP = 0.6;
export function hugHold(ctx, { lt = ctx.lt, camPos = null, lean = 0, lens = null, meFace = 0.5 } = {}) {
  const me = ctx.cast.me, pip = ctx.cast.pip, t = ctx.t;
  const cam = camPos || V(HUG_CAM[0], GY + HUG_CAM[1], HUG_CAM[2]);
  // the V (showcase S19): Pip stands on the line θ = c − 1.37 from me (c = yaw toward the lens), both bodies rotated
  // 0.5 rad toward the lens → my face 0.87 rad off the lens axis, hers 1.27 (faceCam turns it the rest of the way)
  const [jx] = PLACE.J, mz = 25.52, c = Math.atan2(cam.x - jx, cam.z - mz), th = c - 1.37, f = th + 0.5;
  const px = jx + Math.sin(th) * (0.48 + 0.12 * lean), pz = mz + Math.cos(th) * (0.48 + 0.12 * lean);
  ctx.place('me', [jx, groundY(jx, mz), mz], { yaw: f });
  if (pip) ctx.place('pip', [px, groundY(px, pz), pz], { yaw: th + PI - 0.5 });
  const back = pip ? V(px + Math.sin(th) * 0.1, groundY(px, pz) + 0.72, pz + Math.cos(th) * 0.1) : 'out';   // my good hand on her back
  me.pose('kneel', lt, { oneKnee: true, reachL: lean > 0.5 && pip ? V(px, groundY(px, pz) + 0.55, pz) : back, faceCam: lens ? meFace : 0.5, cam: lens || cam });
  limp(me, 'armR', t, { swing: 0.03, seed: 1 });
  if (pip) {
    if (lean < 0.5) {
      // polish 2 — her head RESTS on my shoulder beside the headphone cup, never inside my head. From the lens, her
      // head goes beside mine on her side of the frame (0.6 m between centres, 0.06 m nearer the lens, 0.08 m lower);
      // her body is solved under it (3 passes: pose, measure the head, slide the root by the miss), turned to my neck,
      // arms round it; her face turns ≈ 35° toward the lens (faceCam). A last guard steps her out sideways until the
      // two head blocks clear by ≥ 0.06 m (headsClash).
      const L = lens || cam, neck = jointWorld(me, 'head', [0, -0.08, 0]);
      const hm = headOBB(me).center;
      const vd = V(hm.x - L.x, 0, hm.z - L.z).normalize();
      let left = V(vd.z, 0, -vd.x);                                     // lens-left
      if (left.x * Math.sin(th) + left.z * Math.cos(th) < 0) left.negate();   // her side of the frame
      const want = hm.clone().addScaledVector(left, HUG_GAP).addScaledVector(vd, -0.06).add(V(0, -0.08, 0));
      let rx = want.x, rz = want.z;
      const hp = { target: neck, side: 'R', faceCam: 0.85, cam: L };
      for (let k = 0; k < 4; k++) {
        ctx.place('pip', [rx, groundY(rx, rz), rz], { yaw: Math.atan2(neck.x - rx, neck.z - rz) });
        pip.pose('hugNeck', lt, hp);
        const hc = headOBB(pip).center; rx += want.x - hc.x; rz += want.z - hc.z;
      }
      for (let k = 0; k < 12 && headsClash(me, pip, 0.06); k++) {
        rx += left.x * 0.02; rz += left.z * 0.02;
        ctx.place('pip', [rx, groundY(rx, rz), rz], { yaw: Math.atan2(neck.x - rx, neck.z - rz) });
        pip.pose('hugNeck', lt, hp);
      }
      // my good hand on her back (re-posed now she is placed)
      const pb = pip.root.position;
      me.pose('kneel', lt, { oneKnee: true, reachL: V(pb.x, pb.y + 0.75, pb.z).lerp(V(jx, pb.y + 0.75, mz), 0.15), faceCam: meFace, cam: L });
      limp(me, 'armR', t, { swing: 0.03, seed: 1 });
    } else {
      const head = jointWorld(me, 'head');
      const mid = head.clone().lerp(V(px, head.y, pz), 0.55);
      pip.pose('idle', lt, { reachL: V(mid.x - 0.07, head.y + 0.22, mid.z), reachR: V(mid.x + 0.07, head.y + 0.22, mid.z), faceCam: 0.6, cam, headPitch: -0.15 });   // the cat held up between our faces
    }
    limp(pip, 'legL', t, { swing: 0.03, seed: 2 });
    if (inShot(ctx, 'cat')) stageCat(ctx, t);
  }
  return { me: meAt(ctx, t), pip: pipAt(ctx, t), camPos: cam };
}
/** S52–S54 (sunrise): place me + Pip at the canonical sunrise spots and lock the HOLD — before H5 Pip holds my
 *  sleeping right hand in both of hers (my arm limp, her hands on my hand); from H5 (EV.h5) she hauls ('haul',
 *  behind:true) with my arm stretched over her shoulder like a tow rope. opts { t (pose time: pass hussBeat's warped
 *  time in H5), faces true }. → { me, pip } states */
export function towHold(ctx, { t = ctx.t, faces = true } = {}) {
  const me = ctx.cast.me, pip = ctx.cast.pip, tw = ctx.t;
  const h5 = T(ctx, EV.h5), towing = tw >= h5;
  const sm = meAt(ctx, tw), sp = pipAt(ctx, tw);
  if (me) ctx.place('me', sm.pos, { yaw: sm.yaw });
  if (pip) ctx.place('pip', sp.pos, { yaw: sp.yaw });
  if (!towing) {
    if (me) { me.pose('idle', t, { headYaw: 0.3, headPitch: 0.25, reachL: 'side' }); limp(me, 'armR', tw, { swing: 0.02, seed: 1 }); if (faces) me.face('relieved', tw); }
    if (pip && me) { const hand = jointWorld(me, 'handR'); pip.pose('idle', t, { reachL: hand.clone().add(V(-0.05, 0.03, 0.02)), reachR: hand.clone().add(V(0.05, -0.02, 0.02)), headPitch: -0.35 }); }
    else if (pip) pip.pose('idle', t, { reachL: 'out', reachR: 'out' });
    if (pip && faces) pip.face('smile', tw);
  } else {
    if (pip) { pip.pose('haul', t - h5, { behind: true }); if (faces) pip.face('huss', tw); }
    if (me) { const sh = pip ? jointWorld(pip, 'armL', [0, 0.05, 0]) : 'out'; me.pose('idle', t, { reachR: sh, headPitch: 0.1, reachL: 'side' }); if (faces) me.face(tw < h5 + 0.15 ? 'shocked' : 'smile', tw); }
  }
  if (pip) limp(pip, 'legL', tw, { swing: 0.04, seed: 2 });
  return { me: sm, pip: sp };
}
/** route the washing line through the POSED hands (call after posing me and/or Pip). Uses washingLineAt's mode. */
export function driveWashingLine(ctx, { t = ctx.t, radius, glow } = {}) {
  const wl = washingLineAt(ctx, t), cord = ctx.set.world.cord;
  const me = inShot(ctx, 'me') ? ctx.cast.me : null, pip = inShot(ctx, 'pip') ? ctx.cast.pip : null;
  const pts = wl.pts.map((p) => V(...p));
  const meHands = me ? jointWorld(me, 'handR').lerp(jointWorld(me, 'handL'), 0.5) : null;
  if (me && ['whirl', 'thrown', 'caught', 'tying', 'taut'].includes(wl.mode)) pts[1].copy(meHands);
  if (me && wl.mode === 'haul') pts[2].copy(meHands);
  if (pip) {
    const last = pts.length - 1;
    if (wl.mode === 'caught') pts[last].copy(jointWorld(pip, 'handR'));
    else if (['tying', 'taut', 'slackOnRoad', 'haul', 'dangling'].includes(wl.mode)) pts[last].copy(jointWorld(pip, 'hips', [0, 0.05, -0.12]));
  }
  cord.userData.set(t, { pts, slack: wl.slack, radius, glow });
  return wl;
}
/** the carried mattress modes (head / shield / carry) from the POSED carrier (call after posing). */
export function holdMattress(ctx, { t = ctx.t } = {}) {
  const m = mattressAt(ctx, t), mat = ctx.set.world.mattress;
  let ch = null, pos = null, yaw = 0;
  if (m.mode === 'head' && inShot(ctx, 'mattressMan')) { ch = ctx.cast.mattressMan; pos = jointWorld(ch, 'head', [0, 0.82, 0]); yaw = ch.root.rotation.y; }
  else if (m.mode === 'shield' && inShot(ctx, 'me')) { ch = ctx.cast.me; pos = jointWorld(ch, 'handR').lerp(jointWorld(ch, 'handL'), 0.5).add(V(0, -1.0, 0.05)); yaw = ch.root.rotation.y; }
  else if (m.mode === 'carry' && inShot(ctx, 'mattressMan')) { ch = ctx.cast.mattressMan; pos = jointWorld(ch, 'handR'); yaw = ch.root.rotation.y + PI / 2; }
  if (!pos) return m;
  mat.visible = true; mat.position.copy(pos); mat.rotation.set(0, yaw, 0); mat.userData.set(t, { roll: m.roll, stand: m.stand });
  return m;
}
/** warm gold up-light from the ring on a subject (climax / twist): positions the set's ring light 0.25 m above the
 *  line in front of / below `who` (cast id) */
export function ringGlowOn(ctx, who, k = 1) {
  const ch = ctx.cast[who]; if (!ch) return;
  const p = jointWorld(ch, 'hips'); const L = ctx.set.ringLight;
  L.position.set(p.x, GY + 0.25, p.z + 0.5); L.intensity = 2.2 * k; L.visible = k > 0;
}

// ═══════════════════════════════════════════════ init: hand-held / per-shot props ════════════════════════════════
export function initProps(ctx) {
  const P = ctx.props;
  const W = ctx.getSet ? ctx.getSet('home').world : null;
  if (W) Object.assign(P, W);                      // cord, sheet, pegBag, basket, mattress, board, letter, hopscotch, …
  P.handLetter = K.makeLetter ? K.makeLetter({}) : null;
  P.satchel = P31.makeSatchel();
  P.frost = P31.makeFrost();
  P.mug = P31.makeMug();
  P.hotWater = P31.makeHotWaterBottle();
  P.catBasket = P31.makeCatBasket();
  P.pencil = P31.makePencil();
  P.sleepingBags = ['#3fa7d6', '#e8483b', '#5bbf6a', '#f2c21b', '#8a5cff'].map((c, i) => P31.makeSleepingBag({ color: c, seed: i }));
  P.pillow = P31.makePillow({ color: '#f6e7f0' });
  P.dustPuff = K.makeDustBurst({ mode: 'puff', count: 140, size: [0.8, 0.05, 0.5], life: 1.2, intensity: 0.6, seed: 41, color: '#e9e3f0' });
  return P;
}
/** dress the postman (satchel on his shoulder, letter in hand until it drops, frost at sunrise) — call after posing */
export function dressPostman(ctx, t = ctx.t) {
  const pm = ctx.cast.postman, P = ctx.props;
  if (!pm || !pm.root.parent) return;
  if (P.satchel.parent !== pm.joints.torso) ctx.add(P.satchel, pm.joints.torso);
  P.satchel.position.set(-0.32, 0.5, 0.05); P.satchel.rotation.set(0, 0, -0.25);
  if (P.handLetter) { const s = postmanAt(ctx, t); if (s.letter) { if (!P.handLetter.parent) ctx.add(P.handLetter); holdProp(ctx, pm, P.handLetter, { hand: 'handR', off: [0, 0.04, 0.06] }); P.handLetter.rotation.set(-0.3, pm.root.rotation.y, 0); P.handLetter.visible = true; } else P.handLetter.visible = false; }
  if (isMorning(ctx, t)) { if (P.frost.parent !== pm.joints.head) ctx.add(P.frost, pm.joints.head); P.frost.userData.set(t, { k: 1 }); }
}

// ═══════════════════════════════════════════════ SHARED FRAMINGS ═════════════════════════════════════════════════
/** SETUP R — "the reach" (S01 frame 0, S53 bookend): long lens from 5 m behind me (off my RIGHT shoulder: hood on frame-left), 1.25 m above the
 *  ground, fov 20 (vertical), aimed along me → subject. subject: 'pip' (S01: Pip under the lamp) | 'door' (S53: our
 *  front door). Frames the subject at [0.68, 0.36]; my hood/headphones fill the left ≈ 45 % from the top edge down.
 *  opts { back 5, side 0.42, up 1.25, fov 20, frame [0.68, 0.36], push 0.04, shake 0.06, u, me: [x, z] (feet),
 *  subjectPt: Vector3 } → the cam spec. Call from shot.camera(ctx, lt, u) so bookend() can replay it. */
export function setupR(ctx, lt, u, o = {}) {
  const subj = o.subject || 'pip';
  const me = o.me || (subj === 'door' ? PLACE.meSun : PLACE.meKerb);
  const target = o.subjectPt || (subj === 'door' ? V(0.0, PY + 1.25, 10.2) : V(PLACE.pipSpot[0], GY + 0.85, PLACE.pipSpot[1]));
  const dx = target.x - me[0], dz = target.z - me[1], L = Math.hypot(dx, dz), ax = dx / L, az = dz / L;
  // the camera sits off my RIGHT shoulder (facing (ax, az), my right is (−az, ax)) so that my hood + headphones fill
  // the LEFT of the frame and my reaching right arm crosses toward the centre (the script's layout targets)
  const rx = -az, rz = ax;
  const back = o.back ?? 5, side = o.side ?? (subj === 'door' ? 0.7 : 0.85);   // door: 0.7 keeps the far lamp post out of frame
  const px = me[0] - ax * back + rx * side, pz = me[1] - az * back + rz * side;
  const pos = V(px, groundY(px, pz) + (o.up ?? (subj === 'door' ? 2.35 : 1.55)), pz);   // door: higher, so Pip (nearer the lens, in HER loop) sits low under the door
  return shoot(ctx, { pos, target, fov: o.fov ?? 20, frame: o.frame || [0.68, 0.36], push: o.push ?? 0.04, u, handheld: o.shake ?? 0.06, dof: o.dof ?? 0.5, light: false, seed: o.seed ?? 11 });
}
/** SETUP L — the low shot on the line (S05 H1; S48 re-stages its last frame): camera ON our gold line along the kerb,
 *  0.28 m above the pavement, 2.8 m west of me, fov 58, looking east (up 10°). */
export function setupL(ctx, lt, u, o = {}) {
  const me = o.me || meAt(ctx, o.t ?? ctx.t).pos;
  const z = o.z ?? (me[2] - 0.05);
  const px = me[0] - (o.dist ?? 2.8);
  const pos = V(px, groundY(px, z) + (o.up ?? 0.28), z + (o.dz ?? -0.32));
  // frameMe [sx, sy] (recommended [0.42, 0.4]): aim so MY FACE lands there (the drag pose leans me back toward the
  // lens, so a fixed east-looking camera put me off the right edge); otherwise the legacy fixed look east (+10° up)
  if (o.frameMe && ctx.cast.me && ctx.cast.me.root.parent) {
    return shoot(ctx, { pos, target: subjectPoint(ctx, 'me', 'face'), fov: o.fov ?? 58, frame: o.frameMe, push: o.push ?? 0.05, u, handheld: o.shake ?? 0.06, dof: o.dof ?? 0.3, light: false, seed: o.seed ?? 17 });
  }
  const look = V(px + 10, pos.y + Math.tan((o.tilt ?? 10) * PI / 180) * 10, z + (o.lookDz ?? 0.25));
  pushIn(ctx, { pos, look, fov: o.fov ?? 58, roll: o.roll ?? 0 }, o.push ?? 0.05, { u });
  handheld(ctx, o.shake ?? 0.06, { seed: o.seed ?? 17 });
  return { pos, look };
}
/** SETUP C — the crane from Pip's side (S02 / S51): 12 m up, 9 m behind the lamp post, looking north up the street at
 *  our house, tilted down 44°, fov 46. opts { pos, tilt 44, fov 46, push 0.03, shake 0.04 } */
export function setupC(ctx, lt, u, o = {}) {
  const pos = V(...(o.pos || [-1.0, 12.5, 33.8]));
  const tilt = (o.tilt ?? 44) * PI / 180;
  const look = V(pos.x + 1.0, pos.y - Math.tan(tilt) * 10, pos.z - 10);
  pushIn(ctx, { pos, look, fov: o.fov ?? 46 }, o.push ?? 0.03, { u });
  handheld(ctx, o.shake ?? 0.04, { seed: o.seed ?? 23, drift: 0.05 });
  return { pos, look };
}
/** SETUP G — the god shot (S27): 30 m straight above x 0, z 19, fov 40; top of frame = north (our porch roof),
 *  the lamp post in the lower quarter. Use options { ringWidth: 0.13 } in the shot def so the line reads from 30 m. */
export function setupG(ctx, lt, u, o = {}) {
  const c = o.center || [0.3, 19.0];
  const pos = V(c[0], o.height ?? 29.5, c[1]);
  pushIn(ctx, { pos, look: V(c[0], GY, c[1] - 0.02), fov: o.fov ?? 40 }, o.push ?? 0.02, { u });
  handheld(ctx, o.shake ?? 0.02, { seed: o.seed ?? 29, drift: 0.02 });
  return { pos };
}
/** the doorframe macro (S10, S46 flash; S37 looks up it from the doormat): fov 24, the 0.6 m frame holding IT PICKED US
 *  + tally (upper half) and WAIT FOR PIP (lower half). opts { dist 1.45, height (centre y over the porch) 1.17, side
 *  0.0 (m to the right), fov 24 } */
export function doorMacro(ctx, lt, u, o = {}) {
  const [bx, by, bz] = PLACE.doorframe;
  const cy = by + (o.height ?? 1.17);
  const target = V(bx, cy, bz);
  const pos = V(bx + (o.side ?? 0.06), cy + (o.up ?? 0.02), bz + (o.dist ?? 1.45));
  return shoot(ctx, { pos, target, fov: o.fov ?? 24, frame: o.frame || [0.5, 0.42], push: o.push ?? 0.03, u, handheld: o.shake ?? 0.03, dof: o.dof ?? 0.8, light: false, seed: o.seed ?? 31 });
}

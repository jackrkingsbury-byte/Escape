/*
 * src/ep30/dev.js — LOOK-DEV of ep30's key framings on the REAL timeline (world state comes from kit.world at the
 * real story times, so these frames show exactly what the acts will see). One shot per framing; render each at the
 * time in its name:
 *   node render.mjs --timeline episodes/ep30/timeline.json --shots /src/ep30/dev.js --scale 0.75 --preview 1 \
 *     --workers 1 --timeout 3000 --previewDir out/ep30_dev --times 0.6,9.4,12.05,13.4,15.5,28.65,30.4,37.6,45.8,50.2,56.6,61.7,67.7
 * Each shot doubles as a worked example for the act builders (blocking + camera numbers that were checked on renders).
 */
import * as E from './kit.js';
import { cast, bubbleAnchor, renderFrame, initProps } from './kit.js';
import { sets } from './sets.js';

export { cast, bubbleAnchor, renderFrame, sets };
export const lazySets = false;
export const captionOptions = { preset: 'v2', bubble: { size: 50 } };
export function init(ctx) { initProps(ctx); }
const { V, clamp, lerp, smooth } = E;
const OPP_X = 0.34;                       // the house straight across from ours (2-lantern porch, lit bay window)

export const shots = [
  // ① SETUP A (S01) — five lanterns through the glass, me bent double dragging the wardrobe on its back
  { name: 'D1 setupA hook', start: 0, set: 'home', lighting: 'night_lamp', cast: ['me'],
    camera(ctx, lt, u) { E.setupA(ctx, lt, u); },
    update(ctx, lt, u) {
      const w = E.wardrobeAt(ctx, ctx.t);
      ctx.place('me', [0.02, 0, w.pos[2] + 0.45], { yaw: Math.PI });
      ctx.cast.me.pose('drag', lt, { speed: 0.6, low: 0.62, gripY: 0.4 }); ctx.cast.me.face('determined', ctx.t);
      E.setupA(ctx, lt, u);
      E.focusOn(ctx, 'me', { aperture: 0.25 });
      E.lightOn(ctx, 'me', { key: 0.75, rim: 1, keyDist: 0.9 });
    } },

  // ② S09 — dusk street: me on our pavement carrying the stool + broom; behind me across the road the 2-lantern porch
  //    and two neighbours in the lit bay window
  { name: 'D2 S09 street', start: 'b04', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null, cast: ['me', 'winA', 'winB'],
    setup(ctx) { ctx.add(ctx.props.carryStool); ctx.add(ctx.props.broom); },
    update(ctx, lt, u) {
      const x = 1.4 - 0.9 * lt, GY = E.HOME.GROUND_Y;
      ctx.place('me', [x, GY + 0.05, 26.4], { yaw: -Math.PI / 2 - 0.45 });
      ctx.cast.me.pose('walk', lt, { reachL: 'side', reachR: 'raised' }); ctx.cast.me.face('determined', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.carryStool, { hand: 'handL', off: [0, -0.55, 0], yaw: -Math.PI / 2 - 0.45 });
      E.holdProp(ctx, ctx.cast.me, ctx.props.broom, { hand: 'handR', off: [0, -1.25, 0] }); ctx.props.broom.rotation.set(0, 0, 0.35);
      E.stageStreet(ctx);
      E.shoot(ctx, { pos: V(x - 2.6, GY + 0.45, 23.0), target: V(x, GY + 1.75, 26.4), fov: 42, frame: [0.58, 0.3], push: 0.05, u, dof: 0.25, key: 0.6 });
    } },

  // ③ S11 — next door: seven lanterns catch one by one as the cousins cross the doorstep; heads at the lit window
  { name: 'D3 S11 next door 7', start: 's11', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null,
    cast: [...E.COUSIN_IDS, 'neighbourMom'],
    setup(ctx) { ctx.add(ctx.props.nbBagL); ctx.add(ctx.props.nbBagR); },
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const m = ctx.cast.neighbourMom;
      E.holdProp(ctx, m, ctx.props.nbBagL, { hand: 'handL', off: [0, -0.44, 0], yaw: 0.3 });
      E.holdProp(ctx, m, ctx.props.nbBagR, { hand: 'handR', off: [0, -0.44, 0], yaw: -0.2 });
      E.pushIn(ctx, { pos: [13.7, 0.15, 16.0], look: [13.2, 1.55, 10.8], fov: 46 }, 0.05, { u });
      E.handheld(ctx, 0.05);
      E.focusOn(ctx, ctx.set.anchors['neighbour.0.lantern.3'], { aperture: 0.15 });
    } },

  // ④ S12 — the baker alone at her lit window under the BAKERY sign; three lanterns over her door
  { name: 'D4 S12 baker 3', start: 's12', set: 'home', lighting: 'dusk', options: E.DUSK_OUT, room: null, cast: ['baker'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.pushIn(ctx, { pos: [-11.1, 0.55, 18.6], look: [-11.4, 1.6, 10.6], fov: 40 }, 0.05, { u });
      E.handheld(ctx, 0.05);
      E.focusOn(ctx, 'baker', { aperture: 0.25 });
      E.lightOn(ctx, 'baker', { key: 0.5 });
    } },

  // ⑤ S14 — our porch at dusk: all four of us under the five lanterns; Mom's belly laugh; Pip at her window; the seven
  //    cousins waving at their rail out of focus behind
  { name: 'D5 S14 porch count', start: 'b05', set: 'home', lighting: 'dusk', options: { ...E.DUSK_OUT, frontDoorOpen: 0.9 }, room: null,
    cast: ['me', 'mom', 'dad', 'pip'],
    setup(ctx) { ctx.add(ctx.props.broom); E.put(ctx, ctx.props.carryStool, [-0.6, E.HOME.PORCH_Y, 11.75], Math.PI); },
    update(ctx, lt, u) {
      const PY = E.HOME.PORCH_Y;
      // me on the (carried) stool right under lantern 5
      ctx.place('me', [-0.6, PY + 0.62, 11.7], { yaw: Math.PI - 0.5 });
      ctx.cast.me.pose('idle', lt, { reachR: V(-0.6, 2.25, 12.15), reachL: 'side', headPitch: -0.3 }); ctx.cast.me.face('determined', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.broom, { hand: 'handR', off: [0, -0.9, -0.1] }); ctx.props.broom.rotation.set(-0.2, 0, 0.15);
      ctx.place('mom', [1.2, PY, 11.65], { yaw: -0.35 });
      ctx.cast.mom.pose('laugh', lt, { reachL: 'belly', reachR: 'belly' }); ctx.cast.mom.face('laugh', ctx.t);
      ctx.place('dad', [0.45, 0, 10.0], { yaw: -0.2 });
      ctx.cast.dad.pose('crossArms', lt); ctx.cast.dad.face('smile', ctx.t);
      ctx.place('pip', [-0.2, 0, 10.05], { yaw: 0.25 });
      ctx.cast.pip.pose('idle', lt, { reachL: E.jointWorld(ctx.cast.dad, 'shinR'), blanket: 'drag' }); ctx.cast.pip.face('scared', ctx.t);
      E.stageStreet(ctx);
      E.pushIn(ctx, { pos: [0.2, 0.75, 17.8], look: [-0.05, 1.6, 11.4], fov: 50 }, 0.06, { u });
      E.handheld(ctx, 0.05);
      E.focusOn(ctx, 'mom', { aperture: 0.25 });
      E.lightOn(ctx, 'mom', { key: 0.4, rim: 0.8 });
      E.blockingCheck(ctx, ['me', 'mom', 'dad', 'pip']);
    } },

  // ⑥ S23 — SETUP B at golden dusk: over my headphones at the front door; Mom down the steps; MOM + blank go out
  { name: 'D6 S23 setupB out', start: 'b10', set: 'home', lighting: 'dusk_to_night', options: { nightMix: 0 }, cast: ['me', 'mom'],
    setup(ctx) { ctx.add(ctx.props.shopBag); },
    update(ctx, lt, u) {
      ctx.place('me', E.ME_SETUP_B.pos, { yaw: E.ME_SETUP_B.yaw });
      ctx.cast.me.pose('idle', lt, { headPitch: -0.05 }); ctx.cast.me.face('neutral', ctx.t);
      const m = E.momWalkAt(ctx);
      if (m) { ctx.place('mom', m.pos, { yaw: m.yaw }); ctx.cast.mom.pose(m.action, ctx.t, m.params); ctx.cast.mom.face(m.face, ctx.t); }
      E.holdProp(ctx, ctx.cast.mom, ctx.props.shopBag, { hand: 'handR', off: [0, -0.46, 0], yaw: 0 });
      E.setupB(ctx, lt, u, { back: 1.7 });
    } },

  // ⑦ S25 — the count from the back of the hall at night: three lit (DAD ME PIP), dark MOM + blank; three of us inside
  { name: 'D7 S25 count night', start: 's25', set: 'home', lighting: 'dusk_to_night', options: { kitchenLight: 0.5 }, cast: ['me', 'dad', 'pip'],
    update(ctx, lt, u) {
      ctx.place('me', [0.3, 0, 9.0], { yaw: Math.PI + 0.25 });
      ctx.cast.me.pose('idle', lt, { headYaw: -0.5 }); ctx.cast.me.face('shocked', ctx.t);
      ctx.place('dad', [1.15, 0, 5.4], { yaw: -Math.PI / 2 - 0.4 });
      ctx.cast.dad.pose('idle', lt, { reachL: 'chest' }); ctx.cast.dad.face('neutral', ctx.t);
      ctx.place('pip', [-0.95, 0, 7.75], { yaw: Math.PI / 2 - 0.9 });
      ctx.cast.pip.pose('idle', lt, { blanket: 'drag', headYaw: 0.4 }); ctx.cast.pip.face('scared', ctx.t);
      E.backHall(ctx, lt, u, { pos: [0.15, 1.5, 1.2], look: [0, 1.6, 12], fov: 38 });
      E.focusOn(ctx, 'me', { aperture: 0.15 });
      E.lightOn(ctx, 'dad', { key: 0.6 });
    } },

  // ⑧ S30 — midnight: from behind my shoulder at the kitchen arch; Mom's bun + robe silhouette in the fridge light
  { name: 'D8 S30 fridge', start: 's30', set: 'home', lighting: 'dark_practical', options: { practical: 'fridge' }, room: 'kitchen', cast: ['me', 'mom'],
    setup(ctx) { ctx.add(ctx.props.pan); },
    update(ctx, lt, u) {
      ctx.place('mom', 'kitchen.fridge', { yaw: Math.PI - 0.6, offset: [-0.45, 0, 0.25] });
      ctx.cast.mom.pose('peer', lt, { reachR: 'mouth', reachL: 'chest', headYaw: 0.45 }); ctx.cast.mom.face('neutral', ctx.t);
      ctx.place('me', [1.05, 0, 6.25], { yaw: Math.PI / 2 - 0.1 });
      ctx.cast.me.pose('crouch', lt, { depth: 0.25, hands: 'none', reachR: 'raised' }); ctx.cast.me.face('scared', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.pan, { hand: 'handR', aim: V(1.0, 3.0, 6.1) });
      E.shoot(ctx, { pos: V(-0.75, 1.5, 5.95), target: E.subjectPoint(ctx, 'mom', 'head'), fov: 44, frame: [0.4, 0.3], push: 0.1, u, dof: 0.2, light: false });
      E.lightOn(ctx, 'mom', { key: 0.35, rim: 1.4, side: 'R' });
    } },

  // ⑨ S38 — SETUP C at the far end: I back up the hall toward the camera; the strip with two foot shadows at the
  //    vanishing point
  { name: 'D9 S38 setupC backup', start: 'b17', set: 'home', lighting: 'dark_practical', options: { practical: 'strip' }, cast: ['me'],
    update(ctx, lt, u) {
      const z = 2.6 + 0.6 * lt * 1.6;
      ctx.place('me', [0.35, 0, z], { yaw: 0.1 });
      ctx.cast.me.pose('backUp', lt, { speed: 1.6, arms: 'low' }); ctx.cast.me.face('determined', ctx.t);
      E.setupC(ctx, lt, u, { z: z + 4.6, y: 1.55, x: -0.35, fov: 36 });
      E.focusOn(ctx, 'me', { aperture: 0.2 });
      E.lightOn(ctx, 'me', { key: 0.6, rim: 1.2 });
    } },

  // ⑩ S42 — top-down: I crash into the half-built crib; its sides fall flat like petals; the flat-pack box beside me
  { name: 'D10 S42 crib land', start: 's42', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['me'],
    update(ctx, lt, u) {
      const c = ctx.set.anchors['box.crib'].getWorldPosition(V(0, 0, 0));
      ctx.place('me', [c.x + 0.05, 0.36, c.z + 0.05], { yaw: Math.PI / 2 });
      ctx.cast.me.pose('lie', lt, { arms: 'out', knees: 0.3, headLift: 0.2 }); ctx.cast.me.face(lt < 0.5 ? 'shocked' : 'sweat', ctx.t);
      E.topDown(ctx, 'me', { maxY: 3.25, fov: 60, lean: 0.35, point: c.clone().add(V(-0.15, 0.3, 0.45)) });
    } },

  // ⑪ S45 — the long hold from INSIDE the box room at Pip's eye height: Mom + Pip in the doorway, the whole dark hall
  //    to the five warm glows at the far end
  { name: 'D11 S45 box out hold', start: 's45', set: 'home', lighting: 'boxroom_lamp', room: 'box', cast: ['mom', 'pip', 'me'],
    setup(ctx) { ctx.add(ctx.props.scan); },
    update(ctx, lt, u) {
      ctx.place('mom', [-0.45, 0, 0.05], { yaw: Math.PI + 0.45 });
      ctx.place('pip', [0.42, 0, -0.4], { yaw: Math.PI - 0.6 });
      ctx.cast.mom.pose('idle', lt, { reachR: 'chest', reachL: 'belly', headPitch: 0.25 }); ctx.cast.mom.face('smile', ctx.t);
      ctx.cast.pip.pose('idle', lt, { blanket: 'drag', headPitch: -0.3, headYaw: 0.4 }); ctx.cast.pip.face('shocked', ctx.t);
      E.holdProp(ctx, ctx.cast.mom, ctx.props.scan, { hand: 'handR', off: [0, 0.08, -0.06] }); ctx.props.scan.rotation.set(0, Math.PI + 0.3, 0);
      const c = ctx.set.anchors['box.crib'].getWorldPosition(V(0, 0, 0));
      ctx.place('me', [c.x + 0.2, 0.05, c.z + 0.1], { yaw: 0.5 });
      ctx.cast.me.pose('lie', lt, { arms: 'side', headLift: 0.8, knees: 0.4 }); ctx.cast.me.face('shocked', ctx.t);
      E.pushIn(ctx, { pos: [0.02, 1.0, -3.55], look: [0.02, 1.45, 6.0], fov: 58 }, 0.06, { u });
      E.handheld(ctx, 0.04);
      E.focusOn(ctx, 'pip', { aperture: 0.3 });
      E.lightOn(ctx, 'pip', { key: 0.8 });
    } },

  // ⑫ S51 — next morning from the porch through the open front door: BABY tag on lantern 5 across the top; me on my
  //    knees rebuilding the crib in the hall, Pip handing me a slat, Mom + Dad behind
  { name: 'D12 S51 morning porch', start: 'b23', set: 'home', lighting: 'morning', options: { shafts: 0.4, outdoors: true }, room: null, cast: ['me', 'pipDay', 'momDay', 'dadDay'],
    setup(ctx) { ctx.add(ctx.props.slat); ctx.add(ctx.props.screwdriver); ctx.add(ctx.props.sheet); },
    update(ctx, lt, u) {
      ctx.place('me', [0.15, 0, 8.75], { yaw: Math.PI + 0.35 });
      ctx.cast.me.pose('kneel', lt, { hands: 'work', headPitch: 0.25 }); ctx.cast.me.face('smile', ctx.t);
      E.holdProp(ctx, ctx.cast.me, ctx.props.screwdriver, { hand: 'handR', aim: V(0.3, 0.6, 8.0) });
      ctx.place('pipDay', [-0.6, 0, 8.55], { yaw: Math.PI - 0.7 });
      ctx.cast.pipDay.pose('idle', lt, { reachR: 'out' }); ctx.cast.pipDay.face('grin', ctx.t);
      E.holdProp(ctx, ctx.cast.pipDay, ctx.props.slat, { hand: 'handR', off: [0, 0, 0.05] });
      ctx.place('momDay', [-0.55, 0, 6.6], { yaw: Math.PI + 0.2 });
      ctx.cast.momDay.pose('idle', lt, { reachL: 'belly' }); ctx.cast.momDay.face('smile', ctx.t);
      ctx.place('dadDay', [0.65, 0, 6.9], { yaw: Math.PI - 0.3 });
      ctx.cast.dadDay.pose('idle', lt, { reachL: 'chest', reachR: 'chest' }); ctx.cast.dadDay.face('sweat', ctx.t);
      E.holdProp(ctx, ctx.cast.dadDay, ctx.props.sheet, { hand: 'both', off: [0, 0.05, 0.1] }); ctx.props.sheet.rotation.set(0, Math.PI, Math.PI);
      E.pushIn(ctx, { pos: [-0.15, 1.2, 15.4], look: [-0.15, 1.6, 8.0], fov: 56 }, 0.06, { u });
      E.handheld(ctx, 0.05);
      E.focusOn(ctx, 'me', { aperture: 0.2 });
      E.lightOn(ctx, 'me', { key: 0.8 });
    } },

  // ⑬ S57 — the bookend: SETUP A's low angle, tight (fov 38): Pip on the ladder + me on the stool, palms on the hatch;
  //    behind, soft, the sunny open door and six lanterns
  { name: 'D13 S57 bookend', start: 'b25-0.4', set: 'home', lighting: 'morning', options: { shafts: 0.4 }, cast: ['me', 'pipDay'],
    camera(ctx, lt, u) { E.setupA(ctx, lt, u, { fov: 38 }); },
    update(ctx, lt, u) {
      const st = ctx.props.stool, ld = ctx.props.ladder;
      ctx.place('me', [st.position.x, st.userData.topY, st.position.z], { yaw: Math.PI - 0.2 });
      ctx.place('pipDay', [ld.position.x, ld.userData.topY, ld.position.z], { yaw: Math.PI + 0.2 });
      ctx.cast.me.pose('pushUp', lt, { u: 0.95 }); ctx.cast.pipDay.pose('pushUp', lt, { u: 0.9 });
      ctx.cast.me.face('huss', ctx.t); ctx.cast.pipDay.face('huss', ctx.t);
      E.pushIn(ctx, { pos: [0.0, 0.55, 1.6], look: [0.0, 0.55 + Math.tan(16 * Math.PI / 180) * 10, 11.6], fov: 38 }, 0.04, { u });
      E.handheld(ctx, 0.06);
      E.focusOn(ctx, 'me', { aperture: 0.3 });
      E.lightOn(ctx, 'me', { key: 0.8 });
    } },
];

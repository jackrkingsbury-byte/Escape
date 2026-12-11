/*
 * src/ep31/dev.js — LOOK-DEV of ep31's key framings on the REAL timeline (world state = kit.world at the real story
 * times, so these frames show exactly what the acts will see). One shot per framing; each shot's name says the time
 * to render it at:
 *   node render.mjs --timeline episodes/ep31/timeline.json --shots /src/ep31/dev.js --scale 0.75 --preview 1 \
 *     --workers 1 --timeout 3000 --previewDir out/ep31_dev --times 0.05,0.6,1.1,2.0,5.0,9.9,11.4,12.9,15.6,23.8,30.2,31.6,36.3,46.0,50.2,55.6,62.1,64.0,66.8
 * Each shot doubles as a worked example for the act builders (blocking + camera numbers checked on renders).
 */
import * as E from './kit.js';
import { cast, bubbleAnchor, renderFrame, initProps } from './kit.js';
import { sets } from './sets.js';

export { cast, bubbleAnchor, renderFrame, sets };
export const lazySets = false;
export const captionOptions = { preset: 'v2', bubble: { size: 50 } };
export function init(ctx) { initProps(ctx); }
const { V, clamp, lerp, smooth, GY, PY, PLACE } = E;
const PI = Math.PI;

const R_CAMERA = (ctx, lt, u) => E.setupR(ctx, lt, u, { subject: 'pip' });

export const shots = [
  // ① SETUP R (S01, frame 0): the reach — Pip crying under the lamp at the end of the closing corridor, my arm out
  { name: 'D01 setupR @0.05/0.6/1.1', start: 0, ...E.LIT.dusk, cast: ['me', 'pip', 'dad', 'cat'],
    camera: R_CAMERA,
    update(ctx, lt, u) {
      const S = E.stageStreet(ctx);
      const me = ctx.cast.me;
      // twisted round from Dad: right arm thrown out at Pip, left fist down on Dad's wrist
      me.pose('idle', lt, E.REACH.meS01); me.face('scared', ctx.t);
      const pip = ctx.cast.pip; pip.pose('idle', lt, E.REACH.pipS01); pip.face('crying', ctx.t);
      E.stageCat(ctx);
      R_CAMERA(ctx, lt, u);
      // NO whipIn at frame 0: the hook frame must read on the first frame (a whip smears it). Whip INTO S02 instead.
      E.focusOn(ctx, 'pip', { aperture: 0.55 });
      E.lightOn(ctx, 'pip', { key: 0.7, rim: 0.8 });
    } },
  // ② SETUP C (S02): the crane from Pip's side — the loop tears in two at 'tear'; paused at 2.0: 2 closed loops
  { name: 'D02 setupC tear @2.0', start: 1.5, ...E.LIT.dusk, cast: ['me', 'pip', 'dad', 'cat', 'postman', 'grandma', 'mom', 'catLady'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', headYaw: 0.6, headPitch: -0.5 });
      E.setupC(ctx, lt, u);
      E.focusOn(ctx, 'pip', { aperture: 0.12 });
    } },
  // ③ SETUP L (S05 H1, last frame): on the line along our kerb, looking east; me hauling Dad out by the armpits
  { name: 'D03 setupL H1 @5.0', start: 4.4, ...E.LIT.dusk, cast: ['me', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const me = ctx.cast.me, dad = ctx.cast.dad;
      const pm = E.meAt(ctx, Math.min(ctx.t, 4.88));
      ctx.place('me', pm.pos, { yaw: pm.yaw });
      me.pose('drag', lt, { speed: 1.4, low: 0.35, gripY: 0.55, gripZ: 0.55 }); me.face('huss', ctx.t);
      // Dad on a diagonal toward the lens, head at my shins
      const yaw = pm.yaw, hx = pm.pos[0] + Math.sin(yaw) * 1.1, hz = pm.pos[2] + Math.cos(yaw) * 1.1;
      ctx.place('dad', [hx, E.groundY(hx, hz), hz], { yaw });
      dad.pose('lie', 0, { arms: 'up', headLift: 0.15 }); dad.face('sleepy', ctx.t);
      E.setupL(ctx, lt, u, { me: pm.pos, frameMe: [0.42, 0.4] });
      E.focusOn(ctx, 'me', { aperture: 0.35 });
      E.lightOn(ctx, 'me', { key: 0.8, rim: 1.1 });
    } },
  // ④ S09: low at slipper height at the kerb end of our path, looking up it at the open door; my sneakers in the corner
  { name: 'D04 S09 path @9.9', start: 9.3, ...E.LIT.dusk, cast: ['me', 'catLady', 'mattressMan', 'dad', 'mom', 'grandma'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.holdMattress(ctx);
      E.shoot(ctx, { pos: V(0.78, GY + 0.2, 18.85), target: V(0.1, GY + 0.6, 13.2), fov: 54, frame: [0.5, 0.5], push: 0.06, u, dof: 0.25, light: false });
      E.focusOn(ctx, V(0.3, GY + 0.1, 18.3), { aperture: 0.6 });
    } },
  // ⑤ S10: doorframe macro — WAIT FOR PIP (crayon) + IT PICKED US and the tally; Dad's pencil draws stroke 30
  { name: 'D05 S10 doorframe @11.4', start: 10.41, ...E.LIT.dusk, cast: ['dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.doorMacro(ctx, lt, u, { side: -0.16, fov: 26 });   // a touch left: Dad's arm enters from the right edge, IT PICKED US clear
    } },
  // ⑥ S11: top-down from 7 m over the lamp post — Pip in a 2 m ring swallowing the hopscotch 5, 4, 3
  { name: 'D06 S11 hopscotch @12.9', start: 12.06, ...E.LIT.dusk, cast: ['pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      ctx.cast.pip.pose('idle', lt, { reachL: 'chest', headPitch: -0.9 }); ctx.cast.pip.face('scared', ctx.t);
      E.stageCat(ctx);
      E.shoot(ctx, { pos: V(0.15, GY + 7.4, 27.45), target: V(0.55, GY + 0.3, 26.7), fov: 50, frame: [0.5, 0.5], push: 0.03, u, dof: 0.15, light: false });
      E.focusOn(ctx, 'pip', { aperture: 0.2 });
    } },
  // ⑦ S13: from kid height at our kerb, my hood in the edge, looking into the mist: the postman asleep mid-stride
  { name: 'D07 S13 postman @15.6', start: 14.58, ...E.LIT.dusk, cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.me.pose('idle', lt, { reachL: 'mouth', reachR: 'mouth' }); ctx.cast.me.face('shocked', ctx.t);
      E.ots(ctx, 'me', V(-1.15, GY + 1.55, 22.0), { side: 'R', back: 1.7, fov: 34, u, push: 0.04 });
      E.lightOn(ctx, 'postman', { key: 0.4, rim: 0.6 });
    } },
  // ⑧ S21: high angle from 4 m up behind the lamp post, across the road at me: 7 m of mist, the line taut
  { name: 'D08 S21 across @23.8', start: 23.25, ...E.LIT.dusk, options: { ...E.LIT.dusk.options, stormK: 0.6 }, cast: ['me', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.me.pose('haul', lt, { gripY: 1.0, gripZ: 0.7 }); ctx.cast.me.face('huss', ctx.t);
      E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(1.9, GY + 5.6, 28.6), target: E.subjectPoint(ctx, 'me', 'face'), fov: 44, frame: [0.5, 0.36], push: 0.03, u, dof: 0.1, light: false });
    } },
  // ⑨ SETUP G (S27): the god shot from 30 m: two still loops in a still storm; lamps tick on
  { name: 'D09 setupG @30.2', start: 29.87, ...E.LIT.mid, options: { ...E.LIT.mid.options, ringWidth: 0.13 }, cast: ['me', 'pip', 'postman', 'mom', 'dad', 'grandma', 'catLady', 'mattressMan'],
    update(ctx, lt, u) { E.stageStreet(ctx); E.setupG(ctx, lt, u); } },
  // ⑩ S28: night, one-point from our gate up the path to the open door: everyone in the doorway shouting
  { name: 'D10 S28 doorway night @31.6', start: 30.8, ...E.LIT.night, cast: ['me', 'grandma', 'catLady', 'mattressMan', 'dad', 'mom'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.holdMattress(ctx);
      E.shoot(ctx, { pos: V(0.95, GY + 1.4, 19.75), target: V(0.05, PY + 1.7, 10.7), fov: 32, frame: [0.5, 0.36], push: 0.05, u, dof: 0.2, light: false, dutch: 6 });
      E.focusOn(ctx, 'dad', { aperture: 0.25 });
    } },
  // ⑪ S33: top-down from 5 m inside the storm: me asleep face down on the mattress; the tongue curls round my sneakers
  { name: 'D11 S33 asleep @36.3', start: 35.46, ...E.LIT.night, cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const s = E.meAt(ctx); const fx = s.pos[0], fz = s.pos[2];
      ctx.place('me', [fx, s.pos[1] + 0.14, fz + 0.95], { yaw: s.yaw });
      E.topDown(ctx, V(fx, GY, fz + 1.1), { height: 5.2, heading: PI, fov: 52, lean: 0 });
    } },
  // ⑫ S42: the long hold — top-down tracking from 11 m: the circle slides across the road with me
  { name: 'D12 S42 hold @46.0', start: 44.3, ...E.LIT.night, cast: ['me', 'mom', 'grandma', 'dad', 'catLady', 'mattressMan', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx); E.holdMattress(ctx); E.driveWashingLine(ctx);
      const s = E.meAt(ctx);
      E.topDown(ctx, V(s.pos[0] - 0.3, GY, s.pos[2] - 1.6), { height: 11, heading: PI, fov: 50, lean: 0 });
    } },
  // ⑬ S44: the reach through the ribbon — 3/4 from the NORTH-EAST at kid height (Pip hugs the post facing east with
  //    her head turned north to me, so from here her face reads and the post stays at her right edge); me kneeling
  //    in the right foreground turned 0.6 rad toward the lens, my right arm straight through the ribbon, palm up
  { name: 'D13 S44 reach @50.2', start: 48.85, ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.5 }, cast: ['me', 'pip', 'cat'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.driveWashingLine(ctx);
      const [jx] = PLACE.J;
      ctx.place('me', [jx + 0.05, E.groundY(jx, 25.5), 25.5], { yaw: 1.1 });
      ctx.cast.me.pose('kneel', lt, { oneKnee: true, reachR: V(jx - 0.02, GY + 0.92, 26.25), reachL: 'side', lookAt: E.jointWorld(ctx.cast.pip, 'head') }); ctx.cast.me.face('determined', ctx.t);
      E.limp(ctx.cast.me, 'armR', ctx.t, { amount: smooth(clamp((ctx.t - E.T(ctx, 'b19.w12')) / 0.5, 0, 1)) });
      ctx.cast.pip.face('scared', ctx.t);
      E.stageCat(ctx);
      E.shoot(ctx, { pos: V(3.05, GY + 1.05, 24.75), target: V(1.0, GY + 0.95, 26.3), fov: 40, frame: [0.45, 0.4], push: 0.04, u, dof: 0.3, light: false });
      E.ringGlowOn(ctx, 'me', 0.8);
      E.lightOn(ctx, 'pip', { key: 0.7, rim: 1 });
      E.blockingCheck(ctx);
    } },
  // ⑭ S45b: the hug — two-shot at Pip's eye height, completely steady. The camera stands INSIDE Pip's loop (south-west
  //    of us, looking north-north-east: no storm between lens and faces); bodies form a V 0.87 rad off the lens axis
  //    (showcase S19); behind us: the chain of family in our loop, gold-lit, and the storm wall with the house glow
  { name: 'D14 S45b hug @55.6', start: 54.32, ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.6 }, cast: ['me', 'pip', 'cat', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.hugHold(ctx, { lt });
      const me = ctx.cast.me;
      me.face(ctx.t > E.T(ctx, 'b20.w6') ? 'relieved' : 'smile', ctx.t);
      E.shoot(ctx, { pos: V(E.HUG_CAM[0], GY + E.HUG_CAM[1], E.HUG_CAM[2]), target: E.subjectPoint(ctx, 'me', 'face').lerp(E.subjectPoint(ctx, 'pip', 'face'), 0.5), fov: 42, frame: [0.5, 0.3], push: 0.02, u, handheld: false, dof: 0.45, light: false });
      E.lightOn(ctx, 'pip', { key: 0.75, rim: 1 });
      E.ringGlowOn(ctx, 'pip', 0.7);
      E.blockingCheck(ctx, ['me', 'pip']);
    } },
  // ⑮ S50: Pip leans back in my good arm and holds the cat up between us; focus pulls to HER line round her slippers
  { name: 'D15 S50 cat @62.1', start: 60.85, ...E.LIT.night, options: { ...E.LIT.night.options, stormK: 0.6 }, cast: ['me', 'pip', 'cat', 'mom', 'grandma', 'dad'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.hugHold(ctx, { lt, lean: 1 });
      const me = ctx.cast.me, pip = ctx.cast.pip;
      me.face('smile', ctx.t); pip.face('smile', ctx.t);
      E.shoot(ctx, { pos: V(E.HUG_CAM[0], GY + E.HUG_CAM[1] - 0.05, E.HUG_CAM[2]), target: E.subjectPoint(ctx, 'me', 'face').lerp(E.subjectPoint(ctx, 'pip', 'face'), 0.5), fov: 44, frame: [0.5, 0.3], push: 0.03, u, handheld: 0.02, dof: 0.45, light: false });
      E.focusPull(ctx, pip, V(pip.root.position.x, GY + 0.05, pip.root.position.z), ctx.progress('b21.w8', 'b21.end'), { aperture: 0.6 });
      E.lightOn(ctx, 'pip', { key: 0.75, rim: 1 });
      E.ringGlowOn(ctx, 'pip', 0.7);
    } },
  // ⑯ SETUP C again (S51): sunrise, the two linked loops paling; the sleepover wakes round the frosted postman; the card
  { name: 'D16 setupC sunrise @64.0', start: 62.61, ...E.LIT.morning, cast: ['me', 'pip', 'dad', 'mom', 'grandma', 'catLady', 'mattressMan', 'postman', 'pigeon', 'cat'],
    setup(ctx) { ctx.add(ctx.props.catBasket); ctx.add(ctx.props.mug); },
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const cl = E.catLadyAt(ctx); ctx.props.catBasket.position.set(cl.pos[0] + 0.35, cl.pos[1], cl.pos[2] + 0.1);
      E.holdProp(ctx, ctx.cast.mom, ctx.props.mug, { hand: 'handR', off: [0, -0.05, 0] }); ctx.props.mug.userData.set(ctx.t, {});
      E.setupC(ctx, lt, u);
    } },
  // ⑰ SETUP R again (S53 bookend): turned round — our front door where Pip stood; Pip at my right elbow holding my
  //    sleeping hand in both of hers (between my hood and the door, under it in frame)
  { name: 'D17 setupR bookend @66.8', start: 66.49, ...E.LIT.morning, cast: ['me', 'pip'],
    camera: (ctx, lt, u) => E.setupR(ctx, lt, u, { subject: 'door' }),
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      E.towHold(ctx);
      E.setupR(ctx, lt, u, { subject: 'door' });
      E.focusOn(ctx, V(0, PY + 1.25, 10.2), { aperture: 0.5 });
    } },
  // ⑱ S54 / H5, the LAST frame: low hero on Pip hauling me home by my sleeping arm (hussBeat who 'pip')
  { name: 'D18 S54 H5 @67.3', start: 'b24-0.03', ...E.LIT.morning, cast: ['me', 'pip'],
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      const h = E.hussBeat(ctx, ctx.t, { who: 'pip', beat: 'b24' });
      E.towHold(ctx, { t: h.t });
      E.lowHero(ctx, 'pip', { height: 0.35, angle: 0.5, fov: 46, frame: [0.55, 0.3], u });
      E.blockingCheck(ctx);
    } },
];

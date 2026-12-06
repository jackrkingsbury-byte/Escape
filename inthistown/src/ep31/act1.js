// ep31 ACT 1 — "Hook, promise, rule" (b01–b05, 0.0–19.2 s). STUB from the foundation: one establishing shot at its
// first beat (SETUP R, frame 0). Act builder: replace with S01–S15 (see script.json visuals + kit.js header).
import * as E from './kit.js';
const { V, GY, PLACE } = E;
const R_CAMERA = (ctx, lt, u) => E.setupR(ctx, lt, u, { subject: 'pip' });
export const shots = [
  { name: 'S01 setupR reach (stub)', start: 0, ...E.LIT.dusk, cast: ['me', 'pip', 'dad', 'cat'],
    camera: R_CAMERA,
    update(ctx, lt, u) {
      E.stageStreet(ctx);
      ctx.cast.me.pose('idle', lt, { reachR: V(0.62, GY + 1.75, 19.6), reachL: V(0.65, GY + 0.75, 18.55), headYaw: -0.15 }); ctx.cast.me.face('scared', ctx.t);
      ctx.cast.pip.pose('idle', lt, { reachR: V(PLACE.pipSpot[0] - 0.1, GY + 1.25, PLACE.pipSpot[1] - 0.6), reachL: 'chest' }); ctx.cast.pip.face('crying', ctx.t);
      E.stageCat(ctx);
      R_CAMERA(ctx, lt, u);
      E.whipIn(ctx, { at: 0, dur: 0.28 });
      E.focusOn(ctx, 'pip', { aperture: 0.55 });
      E.lightOn(ctx, 'pip', { key: 0.7, rim: 0.8 });
    } },
];

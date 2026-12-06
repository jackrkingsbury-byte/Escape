// ep31 ACT 3 — "The choice" (b13–b18, 35.1–47.8 s). STUB from the foundation: one establishing shot at its first beat
// (H3: I ram the storm with the mattress; low from the road side).
import * as E from './kit.js';
const { V, GY } = E;
export const shots = [
  { name: 'S32 H3 (stub)', start: 'b13-0.03', ...E.LIT.night, cast: ['me', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      const h = E.hussBeat(ctx, ctx.t, { beat: 'b13' });
      const s = E.meAt(ctx, Math.min(ctx.t, E.T(ctx, E.EV.fall) - 0.02));
      ctx.place('me', s.pos, { yaw: s.yaw });
      ctx.cast.me.pose('shove', h.t, { hands: 'both' });
      E.holdMattress(ctx, { t: Math.min(ctx.t, E.T(ctx, E.EV.fall) - 0.06) });
      E.hussFrame(ctx, 'me', { angle: 2.7, u });
    } },
];

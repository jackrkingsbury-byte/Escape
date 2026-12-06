// ep31 ACT 2 — "The rescue fails, the turn" (b06–b12, 19.4–35.0 s). STUB from the foundation: one establishing shot at
// its first beat (me at the near kerb with the washing line, the road full of mist, Pip far under the lamp).
import * as E from './kit.js';
const { V, GY } = E;
export const shots = [
  { name: 'S16 kerb (stub)', start: 'b06', ...E.LIT.dusk, cast: ['me', 'pip', 'cat', 'postman', 'pigeon'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx);
      ctx.cast.me.pose('idle', lt, { reachR: 'raised', reachL: 'side' }); ctx.cast.me.face('determined', ctx.t);
      E.driveWashingLine(ctx);
      E.lowHero(ctx, 'me', { height: 0.45, angle: -0.5, fov: 42, u });
    } },
];

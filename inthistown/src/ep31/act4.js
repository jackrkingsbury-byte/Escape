// ep31 ACT 4 — "Hand through the storm, twist, button" (b19–b24, 47.9–67.4 s). STUB from the foundation: one
// establishing shot at its first beat (S43: high crane down the road, our circle kisses Pip's at the far kerb).
import * as E from './kit.js';
const { V, GY } = E;
export const shots = [
  { name: 'S43 touch (stub)', start: 'b19', ...E.LIT.night, cast: ['me', 'pip', 'cat', 'mom', 'grandma', 'dad', 'catLady', 'mattressMan', 'postman'],
    update(ctx, lt, u) {
      E.stageStreet(ctx); E.dressPostman(ctx); E.holdMattress(ctx); E.driveWashingLine(ctx);
      E.shoot(ctx, { pos: V(1.4, GY + 6.2, 21.0), target: V(1.0, GY + 0.3, 25.9), fov: 44, frame: [0.5, 0.45], push: 0.04, u, dof: 0.1, light: false });
    } },
];

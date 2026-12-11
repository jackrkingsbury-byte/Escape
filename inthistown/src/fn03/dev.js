/*
 * src/fn03/dev.js — LOOK-DEV of fn03's key frames on the REAL timeline (story state + the auto tier board at the real times,
 * so these frames show exactly what the acts will see). Three modes (render.mjs --query):
 *   (default)     the two act stubs (act1 + act2) with the SAFE-AREA guides drawn on top (caption band magenta, TikTok
 *                 bottom 18 % / right 12 % red, stage zone y 810–1030 cyan lines, name card + plate outlines) — check every
 *                 shot graphic against them. Key frames:
 *     node render.mjs --timeline episodes/fn03_spots/timeline.json --shots /src/fn03/dev.js --scale 0.75 --preview 1 \
 *       --workers 1 --timeout 3000 --previewDir out/fn03_dev \
 *       --times 0,1.2,3.9,4.8,5.6,7.8,9.9,12.7,13.9,16.5,19.2,22.6,25.0,28.9,30.3,30.75,31.2,33.9,36.3,39.3,40.2,43.4,46.4,47.5,49.7,50.5,51.1,51.4,51.7,53.9,55.3,57.8,59.2
 *   dev=pins      top-down map of the 14 pins (tier letters) with their names + terrain heights (heightAt check: every pin
 *                 must stand on dry land / in the west shallows for Ruins Reef). Any --times.
 *   dev=props     a line-up of every NEW 3D prop + the 14 stand-up icons on a strip of the farmland, day light. Any --times.
 *   dev=cards     the 4 card looks + the 14 cards in every look on a dark backdrop (2D only). Any --times.
 */
import * as K from './kit.js';
import { sets } from './sets.js';
import { shots as s1 } from './act1.js';
import { shots as s2 } from './act2.js';

export { sets };
export const cast = {};
export const renderFrame = K.renderFrame;
export const lazySets = false;
export const captionOptions = { preset: 'v2' };
export function init(ctx) { K.initProps(ctx); }
const { V, HUD, MAP, clamp, lerp, ease } = K;
const S = K.SHOT;
const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const MODE = QS.get('dev');

function guides(g) {
  HUD.safeGuides(g);
  g.save(); g.strokeStyle = 'rgba(0,255,255,0.8)'; g.lineWidth = 3; g.setLineDash([12, 10]);
  for (const y of [K.STAGE.y0, K.STAGE.y1]) { g.beginPath(); g.moveTo(0, y); g.lineTo(1080, y); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,0,0.6)'; g.strokeRect(K.NAME_RECT.x - K.NAME_RECT.w / 2, K.NAME_RECT.y - K.NAME_RECT.h / 2, K.NAME_RECT.w, K.NAME_RECT.h);
  g.strokeRect(65, 1290, 860, 100);
  g.beginPath(); g.arc(K.STAGE.x, K.STAGE.base, 10, 0, Math.PI * 2); g.stroke();
  g.restore();
}

const pinsShot = { name: 'DEV pins top-down', start: 0, ...S, hud: false, captions: false,
  update(ctx) {
    K.cam(ctx, V(2, 260, 0.01), V(2, 0, -2), 34);
    const P = K.P(ctx);
    for (let i = 0; i < 14; i++) P.pins.set(i, { k: 1, face: 'tier' });
    P.pins.size.min = 70; P.pins.size.max = 90;
    K.SPOTS.forEach((s, i) => { const p = K.pinPos(i), h = K.heightAt(p.x, p.z); K.label3D(ctx, p, `${s.NAME} ${h.toFixed(1)}`, { pin: 0, size: 22, dot: true, glow: false, color: h < 0.15 && i !== 0 ? '#ff5050' : '#ffffff' }); });
  } };
const LINE = [
  ['shark', 7], ['dishes', 2.6], ['rift', 4], ['silo', 2.6], ['gas', 5], ['vault', 4.5], ['tower', 3.2], ['chest', 2], ['skyline', 0], ['hut', 3], ['pool', 3], ['glow', 3],
];
const propsShot = { name: 'DEV props line-up', start: 0, ...S, hud: false, captions: false,
  update(ctx) {
    const P = K.P(ctx), z0 = 16;
    K.cam(ctx, V(-6, 26, z0 + 52), V(-6, 1.5, z0 - 2), 40);
    const at = (x, z = z0) => V(x, Math.max(K.heightAt(x, z), MAP.SEA_Y), z);
    let x = -30;
    const put = (o, w) => { ctx.add(o.root); o.root.position.copy(at(x + w / 2)); x += w + 1; return o; };
    put(P.shark, 7).set({ open: 0.8 }); P.shark.root.rotation.y = 0.5;
    P.dishes.forEach((d) => { put(d, 1.6).set({ k: 1, t: ctx.t, yaw: 0.6 }); });
    put(P.rift, 4); P.rift.root.position.y -= 2.5; P.rift.set({ k: 1, t: ctx.t });
    put(P.silo, 2.6).set({ k: 1 });
    put(P.gas, 5).set({ k: 1 });
    const v = P.vaults[0]; put(v, 4.5); v.set({ open: 0, glow: 0.4 }); v.root.scale.setScalar(0.6);
    const tw = P.towers[0]; put(tw, 3); tw.root.scale.setScalar(0.5); tw.set({ t: ctx.t, k: 1 });
    P.chests.slice(0, 2).forEach((c, j) => { put(c, 1.8); c.set({ glow: j, t: ctx.t }); c.root.scale.setScalar(0.8); });
    put(P.hut, 3);
    // second row: the 14 icons + the cut-outs
    const z1 = z0 - 8;
    P.icons.forEach((ic, i) => { ic.setPop(1); ic.side = 0; ic.root.position.copy(at(-30 + i * 3.6, z1)); ic.root.rotation.y = 0; ic.noFace = true; ic.root.scale.setScalar(0.9); });
    [P.guard, P.persons[0], P.sweat, P.healer, P.barrels[0], P.bomb, P.burst, P.stoneFace, P.blaster].forEach((c, j) => { ctx.add(c.root); c.root.position.copy(at(-31 + j * 3.4, z0 + 5)); c.setPop(1); c.root.scale.setScalar(j === 7 ? 0.5 : 0.9); c.face(V(-6, 26, z0 + 52)); });
    ctx.add(P.flowersBlue.root); P.flowersBlue.set({ center: [12, z0 + 5], radius: 3, k: 1, t: ctx.t });
    ctx.add(P.flowersRed.root); P.flowersRed.set({ center: [4, z0 + 5], radius: 3, k: 1, t: ctx.t, rows: true });
    ctx.add(P.pool.root); P.pool.set(at(-3, z0 + 6), 1, 0.4, ctx.t);
    ctx.add(P.glowRing.root); P.glowRing.set(at(-8, z0 + 6), 2, 1, ctx.t);
    ctx.add(P.tear.root); P.tear.set(at(-3, z0 + 6).add(V(0, 1.4, 0)), 1);
  } };
const cardsShot = { name: 'DEV cards', start: 0, ...S, hud: false, captions: false,
  update(ctx) {
    K.frame(ctx, 'tableWide', 0);
    ctx.fx.draw((g) => {
      g.fillStyle = 'rgba(10,12,20,0.88)'; g.fillRect(0, 0, 1080, 1920);
      const sp = (i) => ({ NAME: K.SPOTS[i].NAME, LINES: K.SPOTS[i].LINES, tier: K.SPOTS[i].tier, icon: K.iconCanvas(K.SPOTS[i].icon, K.SPOTS[i].accent) });
      HUD.spotCard(g, { spot: sp(0), x: 495, y: 140, w: 700, h: 104, wt: { name: 1 } });
      HUD.spotCard(g, { spot: sp(13), x: 270, y: 330, w: 256, h: 160, wt: { back: 1 }, flip: 1, red: true, glow: 0.8, cracks: 0.7 });
      HUD.spotCard(g, { spot: sp(1), x: 560, y: 330, w: 128, h: 80, wt: { back: 1 }, flip: 1 });
      HUD.spotCard(g, { spot: sp(2), x: 780, y: 330, w: 150, h: 72, wt: { tile: 1 } });
      K.SPOTS.forEach((s, i) => { const c = i % 4, r = Math.floor(i / 4); HUD.spotCard(g, { spot: sp(i), x: 150 + c * 205, y: 520 + r * 160, w: 186, h: 138, wt: { full: 1 } }); });
      K.SPOTS.forEach((s, i) => { const c = i % 7, r = Math.floor(i / 7); HUD.spotCard(g, { spot: sp(i), x: 110 + c * 160, y: 1180 + r * 90, w: 150, h: 72, wt: { tile: 1 } }); });
      HUD.reasonPlate(g, { text: 'BOSS DROP · THERMAL SCOPE RIFLE', y: 1400 });
      HUD.tab(g, { x: 340, y: 1540, n: 13 }); HUD.lastPickTile(g, { y: 1540 }); HUD.chip(g, { text: 'MY RANKING', y: 1540 });
    });
  } };

let list;
if (MODE === 'pins') list = [pinsShot];
else if (MODE === 'props') list = [propsShot];
else if (MODE === 'cards') list = [cardsShot];
else list = [...s1, ...s2].map((s) => ({ ...s, name: 'DEV ' + s.name, update(ctx, ...a) { s.update(ctx, ...a); K.hudAutoTop(ctx); ctx.fx.draw(guides); } }));
export const shots = list;

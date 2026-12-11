/*
 * src/fn01/dev.js — LOOK-DEV of fn01's key frames on the REAL timeline (the story state = kit.world at the real times,
 * so these frames show exactly what the acts will see). Each shot's name says the time(s) to render it at; each shot is
 * also a worked example for the act builders (camera numbers + overlay calls checked on renders).
 *   node render.mjs --timeline episodes/fn01_wall/timeline.json --shots /src/fn01/dev.js --scale 0.75 --preview 1 \
 *     --workers 1 --timeout 3000 --previewDir out/fn01_dev \
 *     --times 0.05,1.9,2.75,4.3,6.45,9.9,14.1,15.6,20.5,22.9,23.8,24.6,29.7,34.9,35.6,38.6,44.6,47.75,52.4,54.6,57.3
 */
import * as K from './kit.js';
import { sets } from './sets.js';

export { sets };
export const renderFrame = K.renderFrame;
export const lazySets = false;
export const captionOptions = { preset: 'v2' };
export function init(ctx) { K.initProps(ctx); }
const { V, HUD, clamp, lerp, ease, smooth, MAP } = K;

export const shots = [
  // ① frame 0: low angle at the foot of the wall, looking straight up; the camera rockets up the face. Title from frame 0.
  { name: 'D01 hook lowWall @0.05/1.9', start: 0, ...K.SHOT,
    update(ctx, lt) {
      const u = K.span(ctx, 'l01_flyup', 'h1_hit', ctx.t, 'inCubic');
      K.frame(ctx, 'lowWall', u); K.mist(ctx, 0.8 * (1 - u));
      ctx.fx.draw((g) => HUD.title(g, { y: 380, k: 1 }));
    } },
  // ② H1: clears the top edge and stops dead, first look over the top: fog + drifting '?'. Punch-in, dust ring, HUSS.
  { name: 'D02 H1 overTop @2.75', start: 'b02-0.08', ...K.SHOT,
    update(ctx) {
      const h = K.huss(ctx, 'b02');
      K.world(ctx, h.t);
      K.frame(ctx, 'overTop', K.span(ctx, 'b02', 0.6, h.t));
      const P = K.P(ctx); ctx.add(P.dustRing.root);
      K.dustRing(P.dustRing, V(48.6, 14.8, 0.5), K.span(ctx, 'h1_hit', 0.9, h.t), { radius: 7, rise: 1.6, axis: 'x' });
      const drop = K.span(ctx, 'h1_hit', 0.5, h.t, 'inCubic');
      ctx.fx.draw((g) => HUD.title(g, { y: 380, drop }));
    } },
  // ③ L02: top-down of the whole diorama; BARRIER BAY glows in; a dotted outline draws round the map; red strike on "island"
  { name: 'D03 L02 topDown @4.3', start: 'b03', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200);
      K.tiltShift(ctx, V(0, 0, 0), 0.5);
      K.label3D(ctx, MAP.BAY, 'BARRIER BAY', { at: 'l02_label', pin: 0, size: 64, dot: false });
      // dotted island outline round the map (projected polyline), drawn from l02_outline; strike on l02_strike
      const pts = []; for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2; pts.push(K.project(ctx, V(-3 + Math.cos(a) * 58, 0.5, -1 + Math.sin(a) * 76))); }
      const draw = K.span(ctx, 'l02_outline', 0.35), strike = K.span(ctx, 'l02_strike', 0.12);
      ctx.fx.draw((g) => {
        g.save(); g.setLineDash([16, 14]); g.lineWidth = 7; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineCap = 'round';
        g.beginPath(); const n = Math.floor(draw * pts.length);
        for (let i = 0; i < n; i++) i ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y); g.stroke(); g.setLineDash([]);
        if (strike > 0) { g.strokeStyle = HUD.COL.red; g.lineWidth = 16; g.beginPath(); g.moveTo(150, 980); g.lineTo(150 + 720 * strike, 980 - 640 * strike); g.stroke(); }
        g.restore();
      });
    } },
  // ④ L03: pull back + tilt east: the land runs on past the wall under fog; THE WALL line, UNCHARTED CONTINENT, WALLSIDE WATCH
  { name: 'D04 L03 eastReveal @6.45', start: 'b04', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'eastReveal', ease.inOutCubic(K.span(ctx, 'l03_pullback', 1.6)));
      K.clip(ctx, 2, 1600);
      K.label3D(ctx, V(50, 15, -30), 'THE WALL', { at: 'l03_wallline', pin: 70 });
      K.label3D(ctx, V(150, 6, -10), 'UNCHARTED CONTINENT', { at: 'l03_continent', pin: 0, dot: false, dotted: true, size: 58 });
      K.label3D(ctx, V(45, 2, 6), 'WALLSIDE WATCH', { at: 'l03_watchpin', pin: 120, size: 40 });
    } },
  // ⑤ L04: slow push-in over the wall top toward the fog; the quote card; "For now…" scales + pulses, the fog parts
  { name: 'D05 L04 quote @9.9', start: 'b05', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'overWall', ease.inOutSine(u));
      const k = K.span(ctx, 'l04_quote', 0.3), ek = K.span(ctx, 'l04_fornow', 0.35);
      ctx.fx.draw((g) => HUD.quoteCard(g, { strip: 'EPIC, LAUNCH POST', text: '“What lies beyond it is a mystery. For now…”', y: 330, k, emph: { text: 'For now…”', k: ek }, t: ctx.t }));
    } },
  // ⑥ L07 theory card slam (HUD auto) over the cross-section opening
  { name: 'D06 L07 card @14.1', start: 'b08', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'wallFace', u); } },
  // ⑦ L08/L09: cross-section diagram: water rises behind the wall, 2 fish, 2 press chips
  { name: 'D07 L08 section @15.6', start: 'b09', ...K.SHOT,
    update(ctx, lt, u) {
      const S = K.sectionOn(ctx);
      const lv = K.span(ctx, 'l08_water', 1.2, ctx.t, 'outCubic') * 0.93;
      S.setWater(lv);
      K.frame(ctx, 'section', u);
      const P = K.P(ctx); const y = S.levelY(lv);
      for (const [f, x, dy, ph] of [[P.fish1, 66, -3.5, 0], [P.fish2, 78, -6.5, 1.7]]) {
        ctx.add(f.root); f.root.position.set(x + Math.sin(ctx.t * 0.8 + ph) * 1.5, Math.max(1, y + dy), MAP.SECTION_Z - 0.2); f.root.rotation.y = 0; f.setPop(lv > 0.3 ? 1 : 0);
      }
      const c1 = K.span(ctx, 'l09_chip1', 0.25), c2 = K.span(ctx, 'l09_chip2', 0.25);
      ctx.fx.draw((g) => { HUD.pressChip(g, { x: 330, y: 470, quote: 'a giant dam', source: 'Radio Times', k: c1, rot: -0.04 }); HUD.pressChip(g, { x: 640, y: 640, quote: 'a giant dam', source: 'Game Rant', k: c2, rot: 0.03 }); });
    } },
  // ⑧ L11 card + L12 aerial: the crack zips up, the section tips and falls in chunky slow blocks
  { name: 'D08 L12 aerial crack/fall @20.5/22.9', start: 'b12', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'aerialBay', u); K.clip(ctx, 1, 1600); K.tiltShift(ctx, V(50, 6, -16), 0.4); } },
  // ⑨ L13: top-down over the new tiles + quote + stamp
  { name: 'D09 L13 tiles @24.6', start: 'b14', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'tilesTop', u); K.clip(ctx, 2, 800);
      const P = K.P(ctx);
      P.tiles.forEach((t, i) => { ctx.add(t.root); t.set(1, 9); });
      const k = K.span(ctx, 'l13_quote', 0.3);
      ctx.fx.draw((g) => { HUD.quoteCard(g, { strip: 'EPIC TEASER CAPTION', text: '“Walls were made to be broken.”', y: 360, k }); HUD.stamp(g, { text: 'THEORY. NOT CONFIRMED BY EPIC.', x: 500, y: 760, lt: K.since(ctx, 'l13_stamp'), color: HUD.COL.yellow, size: 46 }); });
    } },
  // ⑩ L15: low on the bay side, Wallside Watch in the foreground, the dark mass + red lights behind the wall top
  { name: 'D10 L15 mass @29.7', start: 'b16', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'lowWatch', u); K.tremble(ctx, K.state(ctx).tremble); } },
  // ⑪ L17: at the top of the wall, the beam deep in the fog
  { name: 'D11 L17 beam @34.9', start: 'b18', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'beamView', u); } },
  // ⑫ L19: straight-on, lamps off, the eye opens and scans
  { name: 'D12 L19 eye @38.6', start: 'b21', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'eyeStraight', u); } },
  // ⑬ L21: pictogram + speech bubble, the eye turns down
  { name: 'D13 L21 bubble @44.6', start: 'b23', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'footEye', u);
      const P = K.P(ctx); ctx.add(P.person.root); P.person.root.position.set(45.6, MAP.LAND_Y, 9); P.person.face(ctx.camera.position.clone().setY(0)); P.person.setPop(ease.outBack(K.span(ctx, 'l21_pictogram', 0.35)));
      const head = K.project(ctx, V(45.6, 2.6, 9));
      const rev = K.span(ctx, 'l21_bubble', K.tm(ctx, 'b23.end') - 0.4);
      ctx.fx.draw((g) => HUD.quoteCard(g, { strip: 'LEAKED CHARACTER LINE', text: '“It\'s definitely not an alien intelligence watchin\' us for its faraway masters. No siree.”', y: 300, k: K.span(ctx, 'l21_bubble', 0.25), reveal: rev, tail: [head.x, head.y], size: 52, t: ctx.t }));
    } },
  // ⑭ L22: extreme close-up of the eye, it blinks
  { name: 'D14 L22 eyeECU @47.75', start: 'b24', ...K.SHOT,
    update(ctx, lt, u) { K.frame(ctx, 'eyeECU', u); } },
  // ⑮ H3: bars slam down over the top-down map (cage), the bracket closed, US pin
  { name: 'D15 H3 cage @52.4', start: 'b27-0.1', ...K.SHOT,
    update(ctx, lt, u) {
      const h = K.huss(ctx, 'b27', { double: true }); K.world(ctx, h.t);
      K.frame(ctx, 'topDown', 0); K.clip(ctx, 5, 1200);
      K.label3D(ctx, MAP.BAY, 'US', { pin: 110, size: 70 });
    } },
  // ⑯ ending: flat-on wall face, the 4 cards flip face-up in a 2×2 grid
  { name: 'D16 L25/L26 cards @54.6', start: 'b28', ...K.SHOT,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', u);
      const P = K.P(ctx);
      P.cards.forEach((c, i) => {
        ctx.add(c.root); c.root.position.set(47.6, 13.0 - Math.floor(i / 2) * 3.65, -38.5 + (i % 2 ? 1.45 : -1.45)); c.root.rotation.y = -Math.PI / 2;
        c.flip(ease.outBack(K.span(ctx, `l25_flip${i + 1}`, 0.25)));
        const pk = Math.max(0, 1 - Math.abs(ctx.t - K.tm(ctx, `l26_n${i + 1}`) - 0.12) / 0.25); c.pulse(pk);
      });
      ctx.fx.draw((g) => { HUD.banner(g, { text: 'WHICH ONE? 1, 2, 3 OR 4', y: 300, k: K.span(ctx, 'b29', 0.25) }); HUD.commentIcon(g, { x: 200, y: 1400, k: K.span(ctx, 'l26_bubble', 0.3), t: ctx.t }); });
    } },
  // ⑰ L27: the 5th card, drift up over the wall top into the fog; one light in the fog at the very end
  { name: 'D17 L27 drift @57.25', start: 'b30', ...K.SHOT,
    update(ctx, lt, u) {
      const f = K.FRAMES.driftOut(ease.inOutSine(K.span(ctx, 'l27_drift', K.tm(ctx, 'l27_light'))));
      ctx.cam.set(f);
    } },
];

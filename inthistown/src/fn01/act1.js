/*
 * src/fn01/act1.js — HOOK + THEORY 1 + THEORY 2 (script lines L01–L13 + H1; beats b01–b14).
 * Every cut / move / pop is anchored to beat ids and timeline markers (never the script's seconds).
 * API: see the header of kit.js (K.*), hud.js (K.HUD.*), props.js, world.js.
 *
 *   A01 L01  frame-0 whip into the foot of the wall, rocket straight up the face; title from frame 0; '?' on "behind"
 *   A02 H1   clears the parapet and stops dead: fog + drifting '?', dust ring, HUSS, the title drops away
 *   A03 L02  top-down of the whole diorama; BARRIER BAY glows in; dotted island outline; red strike on "island"
 *   A04 L03  pull back + tilt east: the map is one corner piece; THE WALL line; UNCHARTED CONTINENT; WALLSIDE WATCH
 *   A05 L04  slow push over the wall top toward the fog; launch-post quote; "For now…" pulses, the fog parts
 *   A06 L05  flat-on wall face; flip counter stamped on the stone (0 flickers, stays 0)
 *   A07 L06  4 face-down cards fan out on the beat; card 4 shakes, glows red, 2 dim lights behind it; empty meter
 *   A08 L07  theory card 1; card 1 lifts out of the fan and flips face-up
 *   A09 L08–L09  cross-section diagram: water + 2 fish rise behind the wall; 2 press-clipping chips
 *   A10 L10  the camera drops to the bay-side foot of the wall; 2 rook guards; label; '?' on the water, it drains
 *   A11 L11–L12  theory card 2; three-quarter aerial: the crack zips up, the section tips and falls in blocks
 *   A12 L12  fly through the gap, low over the fog: NEW? tiles flip up like dominoes
 *   A13 L13  rise + swing to top-down over the tiles; teaser quote; THEORY stamp; the gap edges keep glowing
 */
import * as K from './kit.js';
import { DOT_TEX } from './world.js';

const { V, HUD, MAP, THREE, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const TAU = Math.PI * 2;

// ─────────────────────────────────────────────────────────────────────────────────────────── small helpers
/** a glowing additive sprite (built in a shot's setup, ctx.add-ed so the engine removes it at the shot change) */
function glowSprite(ctx, color, scale, intensity = 3) {
  const m = new THREE.SpriteMaterial({ map: DOT_TEX.get(), color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, opacity: 0 });
  const s = new THREE.Sprite(m); s.scale.setScalar(scale); s.renderOrder = 60; ctx.add(s);
  return s;
}
/** force a few of the fog '?' glyphs into a shot (world() repositions them every frame; we override after it) */
function placeGlyphs(ctx, list, t) {
  const g = K.W().fog.glyphs;
  list.forEach(([i, x, y, z, size, a], j) => {
    const G = g[i]; if (!G) return;
    G.s.position.set(x, Math.max(y + Math.sin(t * 0.7 + j * 1.7) * 0.8, MAP.BEYOND_Y + 3 + size / 2), z + Math.sin(t * 0.31 + j) * 1.5);
    G.s.scale.setScalar(size);
    G.s.material.opacity = a * (0.75 + 0.25 * Math.sin(t * 1.1 + j * 2.3));
  });
}
/** soft dark gradient behind top-of-frame graphics so they read on bright fog */
function topShade(g, y1 = 640, a = 0.4) {
  const grd = g.createLinearGradient(0, 0, 0, y1); grd.addColorStop(0, `rgba(8,10,20,${a})`); grd.addColorStop(1, 'rgba(8,10,20,0)');
  g.fillStyle = grd; g.fillRect(0, 0, HUD.W, y1);
}
/** the cross-section has an open slot under the wall profile (y < −4): fill it with the same earth strata */
function sectionFooting(ctx) {
  const Wd = K.W(), earth = Wd.section.root.children[0];
  const geo = new THREE.PlaneGeometry(200, 60);
  const x0 = 50, y0 = -4.2 - 30;
  const uv = geo.attributes.uv, ps = geo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, ps.getX(i) + x0, ps.getY(i) + y0);
  const m = new THREE.Mesh(geo, earth.material); m.position.set(x0, y0, MAP.SECTION_Z - 0.06); ctx.add(m);
  return m;
}
/** L08–L10 cross-section framing: the earth is ≤ 20 % of the frame (it runs on past the bottom edge, sectionFooting) */
const SEC_CAM = (e) => ({ pos: V(lerp(52, 53.2, e), lerp(12.9, 12.4, e), MAP.SECTION_Z + lerp(110, 100, e)), look: V(lerp(53.6, 54.4, e), lerp(12.7, 12.3, e), MAP.SECTION_Z), fov: 22 });
const FISH = [[(P) => P.fish1, 57, -3.6, 0], [(P) => P.fish2, 61.6, -7.2, 1.7]];
const NU = (px) => `900 ${px}px "ITT Nunito", sans-serif`;
const LG = (px) => `${px}px "ITT Luckiest", sans-serif`;

// ─────────────────────────────────────────────────────────────────────────────────────────── the hook camera
// shared with the loop-back (L27 lands on frame 0's whip). Accelerating climb up the face, ribs + seams streaking past.
export const hookCamera = (ctx, lt, u) => {
  const r = K.span(ctx, 'l01_flyup', 'h1_hit');
  const e = 0.45 * r + 0.55 * r * r;
  const pos = V(lerp(37, 43.6, e), lerp(0.8, 15.9, e), lerp(-4, -2.2, e));
  const look = V(48.6, lerp(13.5, 17.6, e), lerp(4, 2.2, e));
  ctx.cam.set({ pos, look, fov: lerp(66, 70, e), roll: lerp(0.05, -0.03, e) });
  K.mist(ctx, 0.85 * (1 - smooth(e * 1.4)));
  return e;
};

// ─────────────────────────────────────────────────────────────────────────────────────────── the cards (L06 / L07)
const FAN = { x: 47.55, py: 4.3, zc: -38.4, r: 7.2, step: 0.19, scale: 0.8 };
function fanPose(i) {
  const phi = (i - 1.5) * FAN.step;
  return { y: FAN.py + FAN.r * Math.cos(phi), z: FAN.zc + FAN.r * Math.sin(phi), rz: -phi };
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════════ shots
export const shots = [
  // ── L01 — frame 0 whip into the foot of the wall, rocket straight up the face; title from frame 0; '?' on "behind"
  { name: 'A01 L01 hook', start: 0, ...S, camera: hookCamera, hud: { chip: false },
    setup(ctx) {
      // a cold rim of light along the parapet + a soft cold glow behind the wall top (the bright focal point of frame 0)
      const rimM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 130), rimM); rim.position.set(MAP.FACE_X - 0.05, MAP.WALL_H + 0.46, -1); rim.renderOrder = 30; ctx.add(rim);
      ctx.store.rim = rimM;
      ctx.store.halo = glowSprite(ctx, '#9fc4ff', 40, 0.9);
    },
    update(ctx, lt, u) {
      const e = hookCamera(ctx, lt, u);
      K.whipIn(ctx, { at: 0, dur: 0.3, angle: 0.42, dir: -1, shake: 1.0, fovKick: 0.12 });
      K.handheld(ctx, 0.04 + 0.22 * e, { drift: 0 });
      ctx.store.rim.color.setRGB(0.5, 0.75, 1.35).multiplyScalar(1 - 0.5 * e);
      ctx.store.halo.position.set(62, 19, 2); ctx.store.halo.material.opacity = 0.55 * (1 - 0.6 * e);
      // the hero '?' glows through the haze just above the wall top from frame 0 (full on "behind")
      const Wd = K.W(), hk = Math.max(0.32, K.state(ctx).hero);
      Wd.fog.hero.position.set(58, 21.4 + Math.sin(ctx.t * 1.3) * 0.35, lerp(9.5, 8.5, e));
      Wd.fog.hero.scale.setScalar(6.5); Wd.fog.hero.material.color.setRGB(1.25, 1.1, 0.72);
      Wd.fog.hero.material.opacity = hk; Wd.fog.hero.visible = true;
      ctx.fx.draw((g) => { HUD.title(g, { k: 1, y: 400 }); HUD.chip(g, { text: 'FACT' }); });
    } },

  // ── H1 — clears the top edge and stops dead. Punch, dust ring off the parapet, fog + drifting '?', HUSS, title drops
  { name: 'A02 H1 over the top', start: 'b02-0.08', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b02');
      K.world(ctx, h.t);
      const st = K.span(ctx, 'b02-0.08', 0.32, h.t);
      const settle = ease.outBack(st), drift = K.span(ctx, 'b02', 'b03', h.t);
      // sit exactly between two parapet lamps so none blooms into the lens
      const LZ = K.W().wall.lightZ; let zc = -2.2;
      for (let i = 0; i < LZ.length - 1; i++) if (LZ[i] <= -2.2 && LZ[i + 1] > -2.2) zc = (LZ[i] + LZ[i + 1]) / 2;
      ctx.cam.set({ pos: V(lerp(43.6, 46.6, settle) + 0.7 * drift, lerp(14.8, 17.3, settle), zc), look: V(125, lerp(14.5, 13.0, settle), zc + 4), fov: lerp(58, 52, settle) });
      placeGlyphs(ctx, [[0, 80, 12.5, -9, 7, 1], [1, 96, 15.5, 7, 9.5, 0.95], [2, 72, 9.5, 4.5, 5.5, 0.9], [3, 112, 19, -17, 11, 0.85], [4, 88, 8.5, 15, 6.5, 0.8], [5, 130, 22, 4, 12, 0.7]], h.t);
      const Wd = K.W(); Wd.fog.hero.position.set(lerp(66, 74, drift), 14.5 + Math.sin(h.t * 1.3) * 0.4, -1); Wd.fog.hero.scale.setScalar(6.5); Wd.fog.hero.material.color.setRGB(1.25, 1.1, 0.72);
      Wd.beyond.gridU.uK.value = 1.8; Wd.beyond.gridU.uFade.value = 48;
      const P = K.P(ctx); ctx.add(P.dustRing.root);
      K.dustRing(P.dustRing, V(48.9, 14.7, -1.2), K.span(ctx, 'h1_hit', 1.1, h.t, 'outCubic'), { radius: 9, rise: 2.2, axis: 'x' });
      ctx.fx.draw((g) => HUD.title(g, { y: 400, drop: K.span(ctx, 'h1_hit-0.05', 0.3, ctx.t, 'inQuad') }));
    } },

  // ── L02 — top-down of the whole diorama; BARRIER BAY glows in; dotted island outline; red strike on "island"
  { name: 'A03 L02 not an island', start: 'b03', ...S,
    update(ctx, lt, u) {
      const e = ease.outCubic(u);
      ctx.cam.set({ pos: V(8, lerp(370, 345, e), lerp(4, 0, e) + 0.01), look: V(8, 0, lerp(4, 0, e)), fov: 42, roll: lerp(0.05, 0, e) });
      K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.45);
      const lab = K.project(ctx, V(MAP.BAY.x, 2, MAP.BAY.z - 14));
      const N = 72, pts = [];
      for (let i = 0; i <= N; i++) { const a = -Math.PI * 0.62 + i / N * TAU; pts.push(K.project(ctx, V(-2 + Math.cos(a) * 57, 0.6, -1 + Math.sin(a) * 76))); }
      const lk = K.span(ctx, 'l02_label', 0.4), draw = K.span(ctx, 'l02_label', 'l02_strike', ctx.t, 'inOutSine'), strike = K.span(ctx, 'l02_strike', 0.14, ctx.t, 'outCubic'), strike2 = K.span(ctx, 'l02_strike+0.1', 0.14, ctx.t, 'outCubic');
      ctx.fx.draw((g) => {
        // BARRIER BAY glows in over the middle (above the caption band)
        if (lk > 0 && lab.vis) {
          g.save(); g.font = LG(96); g.textAlign = 'center'; g.textBaseline = 'middle';
          const y = Math.min(lab.y, 900), s = 0.85 + 0.15 * ease.outBack(lk);
          g.translate(lab.x, y); g.scale(s, s); g.globalAlpha = lk;
          g.shadowColor = 'rgba(160,220,255,0.95)'; g.shadowBlur = 40 + 12 * Math.sin(ctx.t * 5);
          g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(6,12,24,0.85)'; g.strokeText('BARRIER BAY', 0, 0);
          g.fillStyle = '#ffffff'; g.fillText('BARRIER BAY', 0, 0); g.shadowBlur = 0; g.fillText('BARRIER BAY', 0, 0);
          g.restore();
        }
        // dotted island outline drawing round the map
        if (draw > 0) {
          const n = Math.max(2, Math.floor(draw * N) + 1);
          g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
          g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 18;
          g.setLineDash([2, 26]); g.lineDashOffset = -ctx.t * 40; g.lineWidth = 15; g.strokeStyle = '#ffffff';
          g.beginPath(); for (let i = 0; i < n; i++) i ? g.lineTo(pts[i].x, pts[i].y) : g.moveTo(pts[i].x, pts[i].y); g.stroke();
          g.restore();
        }
        // the red strike slashes through the outline on "island" (kept above the caption band)
        for (const [k, ax, ay, bx, by] of [[strike, 120, 1010, 900, 330], [strike2, 140, 345, 880, 1000]]) {
          if (k <= 0) continue;
          g.save(); g.lineCap = 'round';
          g.shadowColor = 'rgba(255,40,40,0.9)'; g.shadowBlur = 30;
          g.strokeStyle = HUD.COL.red; g.lineWidth = 30;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(lerp(ax, bx, k), lerp(ay, by, k)); g.stroke();
          g.shadowBlur = 0; g.strokeStyle = 'rgba(255,190,190,0.9)'; g.lineWidth = 7;
          g.beginPath(); g.moveTo(ax, ay); g.lineTo(lerp(ax, bx, k), lerp(ay, by, k)); g.stroke();
          g.restore();
        }
      });
    } },

  // ── L03 — pull back + tilt toward the east: the map is one corner piece, the ground runs on under the fog
  { name: 'A04 L03 continent', start: 'b04', ...S,
    update(ctx) {
      const u = K.span(ctx, 'l03_pullback', 'b05', ctx.t);
      K.camPath(ctx, [
        { pos: V(8, 345, 0.01), look: V(8, 0, 0), fov: 42 },
        { pos: V(-14, 290, 70), look: V(36, 0, -6), fov: 44 },
        { pos: V(-90, 185, 130), look: V(90, 0, -22), fov: 46 },
        { pos: V(-112, 165, 146), look: V(104, 0, -26), fov: 46 },
      ], ease.inOutCubic(clamp(u * 1.2, 0, 1)));
      K.clip(ctx, 3, 2400); K.tiltShift(ctx, V(30, 0, -10), 0.3);
      K.label3D(ctx, V(50, 15, -40), 'THE WALL', { at: 'l03_wallline', pin: 90, size: 52 });
      K.label3D(ctx, V(165, 8, -30), 'UNCHARTED\nCONTINENT', { at: K.tm(ctx, 'l03_wallline') + 0.35, pin: 0, dot: false, dotted: true, size: 68 });
      K.label3D(ctx, V(45.5, 2, 6), 'WALLSIDE WATCH', { at: K.tm(ctx, 'l03_wallline') + 0.5, pin: 110, size: 54 });
    } },

  // ── L04 — slow push-in over the top of the wall toward the fog; the launch-post quote; "For now…" + the fog parts
  { name: 'A05 L04 mystery', start: 'b05', ...S,
    update(ctx, lt, u) {
      const e = ease.inOutSine(u);
      ctx.cam.set({ pos: V(lerp(29, 40, e), lerp(26, 22, e), lerp(28, 15, e)), look: V(lerp(104, 112, e), lerp(7, 6, e), lerp(-24, -14, e)), fov: 46, roll: -0.02 });
      K.clip(ctx, 1, 4000);
      placeGlyphs(ctx, [[5, 104, 13, -16, 10, 0.85], [6, 128, 19, 2, 13, 0.7], [7, 90, 10, -32, 7, 0.75]], ctx.t);
      const k = K.span(ctx, 'l04_quote', 0.3), ek = K.span(ctx, 'l04_fornow', 0.35);
      ctx.fx.draw((g) => {
        topShade(g, 700, 0.35);
        HUD.quoteCard(g, { strip: 'EPIC, LAUNCH POST', text: '“What lies beyond it is a mystery. For now…”', y: 330, size: 64, k, emph: { text: 'For now…”', k: ek }, t: ctx.t });
      });
    } },

  // ── L05 — flat-on view of the wall face; a flip counter stamped on the stone; the 0 flickers, then stays 0
  { name: 'A06 L05 nobody', start: 'b06', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', ease.inOutSine(u) * 0.8);
      const sk = K.span(ctx, 'l05_counter', 0.22);
      if (sk > 0 && sk < 1) K.tremble(ctx, 0.25 * (1 - sk));
      const fl = K.since(ctx, 'l05_flicker');
      const flick = fl > 0 && fl < 0.34 ? (Math.floor(fl / 0.06) % 2 === 0 ? 1 : 0.35) * (1 - fl / 0.34) : 0;
      ctx.fx.draw((g) => stoneCounter(g, { k: sk, flick, t: ctx.t }));
    } },

  // ── L06 — 4 face-down cards fan out across the wall face, one per beat; card 4 shakes + glows red; 2 dim lights; meter
  { name: 'A07 L06 four theories', start: 'b07', ...S,
    setup(ctx) { ctx.store.lights = [glowSprite(ctx, '#ff2416', 0.55, 1.6), glowSprite(ctx, '#ff2416', 0.55, 1.6)]; },
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', 0.8 + 0.25 * u);
      const P = K.P(ctx);
      const k4 = K.span(ctx, 'l06_card4', 0.18);
      P.cards.forEach((c, i) => {
        ctx.add(c.root);
        const a = K.span(ctx, `l06_card${i + 1}`, 0.26);
        const ka = ease.outBack(a), fp = fanPose(i);
        c.root.visible = a > 0.001;
        c.root.position.set(FAN.x, lerp(fp.y - 7, fp.y, ka), lerp(FAN.zc + (i - 1.5) * 0.6, fp.z, ka));
        c.root.rotation.set(0, -Math.PI / 2, lerp(fp.rz + 0.9 * (i % 2 ? 1 : -1), fp.rz, ka));
        c.root.scale.setScalar(FAN.scale * lerp(0.6, 1, ka));
        c.flip(0);
        if (i === 3 && k4 > 0) { c.shake(k4 * (0.7 + 0.3 * Math.sin(ctx.t * 9)), ctx.t); c.glow(k4 * (0.75 + 0.25 * Math.sin(ctx.t * 18))); }
      });
      // 2 dim red lights blink on behind card 4 (peeking over its top edge)
      const fp = fanPose(3);
      ctx.store.lights.forEach((s, j) => {
        const on = K.span(ctx, K.tm(ctx, 'l06_card4') + 0.12 + 0.1 * j, 0.08);
        const blink = Math.sin((ctx.t - K.tm(ctx, 'l06_card4')) * 7.5 + j * 0.4) > -0.7 ? 1 : 0.15;
        s.position.set(48.3, fp.y + 2.05 + 0.08 * j, fp.z - 0.55 + 1.2 * j + 0.5);
        s.material.opacity = 0.6 * on * blink;
      });
      ctx.fx.draw((g) => drawMeterBox(g, { y: 958, filled: 0, k: K.span(ctx, 'l06_card1', 0.3) }));
    } },

  // ── L07 — theory card 1 slams down (HUD auto); card 1 lifts out of the fan and flips face-up behind it
  { name: 'A08 L07 theory 1', start: 'b08', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', 1.05 + 0.2 * u);
      const P = K.P(ctx);
      const lift = ease.inOutCubic(K.span(ctx, 'l07_card', 0.45)), fl = ease.outBack(K.span(ctx, K.tm(ctx, 'l07_card') + 0.15, 0.5));
      P.cards.forEach((c, i) => {
        ctx.add(c.root);
        const fp = fanPose(i);
        if (i === 0) {
          c.root.position.set(FAN.x - 0.6 * lift, lerp(fp.y, 10.3, lift), lerp(fp.z, -38.1, lift));
          c.root.rotation.set(0, -Math.PI / 2, lerp(fp.rz, 0, lift));
          c.root.scale.setScalar(lerp(FAN.scale, 1.12, lift));
          c.flip(fl);
        } else {
          const d = ease.inCubic(K.span(ctx, K.tm(ctx, 'l07_card') - 0.06 + 0.03 * i, 0.3));
          c.root.position.set(FAN.x + 0.3, fp.y - 9 * d, fp.z + (i - 1.5) * 1.5 * d);
          c.root.rotation.set(0, -Math.PI / 2, fp.rz * (1 + d));
          c.root.scale.setScalar(FAN.scale);
          c.root.visible = d < 0.99;
        }
      });
    } },

  // ── L08–L09 — cross-section diagram: water + 2 fish rise behind the wall, the bay stays dry; 2 press-clipping chips
  { name: 'A09 L08 dam section', start: 'b09', ...S,
    setup(ctx) { sectionFooting(ctx); },
    update(ctx, lt, u) {
      const Sx = K.sectionOn(ctx);
      const lv = K.span(ctx, 'l08_water', 1.3, ctx.t, 'outCubic') * 0.93;
      Sx.setWater(lv);
      const e = ease.inOutSine(u);
      ctx.cam.set(SEC_CAM(e));
      const P = K.P(ctx); const y = Sx.levelY(lv);
      for (const [fp, x, dy, ph] of FISH) {
        const f = fp(P); ctx.add(f.root); f.root.position.set(x + Math.sin(ctx.t * 0.8 + ph) * 1.2, Math.max(0.6, y + dy + Math.sin(ctx.t * 1.6 + ph) * 0.25), MAP.SECTION_Z - 0.01); f.root.rotation.set(0, 0, Math.sin(ctx.t * 1.6 + ph) * 0.08);
        f.setPop(ease.outBack(clamp((lv - 0.25) / 0.25, 0, 1)));
      }
      const c1 = K.span(ctx, 'l09_chip1', 0.28), c2 = K.span(ctx, 'l09_chip2', 0.28);
      ctx.fx.draw((g) => {
        g.save(); g.translate(640, 520); g.scale(1.25, 1.25); HUD.pressChip(g, { x: 0, y: 0, quote: 'a giant dam', source: 'Radio Times', k: c1, rot: -0.05 }); g.restore();
        g.save(); g.translate(560, 790); g.scale(1.25, 1.25); HUD.pressChip(g, { x: 0, y: 0, quote: 'a giant dam', source: 'Game Rant', k: c2, rot: 0.04 }); g.restore();
      });
    } },

  // ── L10 — the camera drops to the bay-side foot of the wall (the cut stays open); 2 rook guards pop up; label;
  //          the water behind the wall gets a big '?' stamped on it and drains away
  { name: 'A10 L10 wall wardens', start: 'b11', ...S,
    setup(ctx) { sectionFooting(ctx); },
    update(ctx, lt, u) {
      const Sx = K.sectionOn(ctx);
      const dr = K.span(ctx, 'l10_drain', 'b12', ctx.t, 'inCubic');
      const lv = 0.93 * (1 - dr);
      Sx.setWater(lv);
      const d = ease.inOutCubic(K.span(ctx, 'l10_drop', 1.25)), drift = K.span(ctx, 'l10_drop', 'b12');
      const c0 = SEC_CAM(1);
      const cs = K.camPath(ctx, [
        { pos: c0.pos, look: c0.look, fov: c0.fov },
        { pos: V(49.5, 9.0, MAP.SECTION_Z + 72), look: V(49.5, 10.5, MAP.SECTION_Z), fov: 36 },
        { pos: V(46.6 - 0.4 * drift, 6.2, MAP.SECTION_Z + 47 + 1.2 * drift), look: V(46.6 - 0.2 * drift, 13.4, MAP.SECTION_Z), fov: 50 },
      ], d);
      const P = K.P(ctx);
      for (const [gd, x, z, m] of [[P.guardL, 37.4, 23.5, 'l10_guard1'], [P.guardR, 44.4, 23.5, 'l10_guard2']]) {
        ctx.add(gd.root); gd.root.position.set(x, MAP.LAND_Y, z); gd.face(cs.pos.clone());   // the spec, not ctx.camera (that still holds the previous frame's camera)
        const k = K.span(ctx, m, 0.32); gd.setPop(k > 0 ? ease.outBack(k) : 0); gd.root.visible = k > 0; gd.root.scale.setScalar(2.1);
      }
      const y = Sx.levelY(lv);
      for (const [fp, x, dy, ph] of FISH) {
        const f = fp(P); ctx.add(f.root); f.root.position.set(x + Math.sin(ctx.t * 0.8 + ph) * 1.2, Math.max(0.6, y + dy), MAP.SECTION_Z - 0.01); f.setPop(lv > 0.2 ? 1 : 0);
      }
      const q = P.qWater; ctx.add(q.root);
      const qk = K.span(ctx, K.tm(ctx, 'l10_label') + 0.2, 0.25);
      q.root.position.set(55.4, Math.max(0.4, Math.min(2.6, y - 8.4)), MAP.SECTION_Z - 0.005); q.root.rotation.set(0, 0, 0);
      q.setPop(1); q.root.visible = qk > 0 && dr < 0.97; q.root.scale.setScalar(Math.max(0.001, 0.8 * ease.outBack(qk) * (1 - 0.5 * dr)));   // scale pop: a tilt pop would lean behind the water plane
      ctx.fx.draw((g) => HUD.banner(g, { text: "2 BOSSES NAMED 'WALL WARDEN'", y: 430, size: 54, k: K.span(ctx, 'l10_guard1', 0.25) }));
    } },

  // ── L11–L12 — theory card 2 (HUD auto); three-quarter aerial from the bay side: crack zips up, the section falls
  { name: 'A11 L11 theory 2 aerial', start: 'b12', ...S,
    update(ctx, lt, u) {
      const e = ease.inOutSine(u);
      ctx.cam.set({ pos: V(lerp(6, 18, e), lerp(36, 27, e), lerp(30, 20, e)), look: V(51, lerp(6, 6.5, e), -16), fov: 40 });
      K.clip(ctx, 1, 4000); K.tiltShift(ctx, V(50, 6, -16), 0.35);
      const Wd = K.W(); const fT = Math.max(0, K.since(ctx, 'l12_fall')) * 2.0;
      if (fT > 0) Wd.wall.setFall(fT);
      K.tremble(ctx, 0.35 * Math.max(0, 1 - Math.abs(K.since(ctx, 'l12_crack') - 0.2) * 2.5) + 0.5 * Math.max(0, 1 - K.since(ctx, 'l12_fall') * 1.6) * (fT > 0 ? 1 : 0));
      const P = K.P(ctx); ctx.add(P.dustSift.root);
      K.dustSift(P.dustSift, { x: MAP.RIB_X - 0.2, y0: 1, y1: 14, z0: -24, z1: -8 }, ctx.t, K.span(ctx, 'l12_crack', 0.3) * (1 - K.span(ctx, 'l12_flythrough-0.2', 0.2)));
    } },

  // ── L12 — fly forward through the gap and low over the fog: blank map tiles flip up one after another ("NEW?")
  { name: 'A12 L12 fly over', start: 'l12_flythrough', ...S,
    update(ctx, lt, u) {
      const e = ease.inOutSine(u);
      K.camPath(ctx, [
        { pos: V(42.5, 11.2, -15.6), look: V(80, 9.2, -15), fov: 52 },
        { pos: V(49, 11.8, -15.6), look: V(84, 7, -15), fov: 54 },
        { pos: V(52.5, 17, -15.2), look: V(86, 3, -14.5), fov: 54 },
        { pos: V(54.5, 21, -14.8), look: V(84, 1, -14.5), fov: 54 },
      ], e);
      K.clip(ctx, 0.3, 4000);
      // (the camera stays under the parapet lamp line through the gap: the section's lamps do not fall with it)
      const Wd = K.W(); Wd.wall.setFall(14);
      const P = K.P(ctx);
      P.tiles.forEach((t, i) => { ctx.add(t.root); t.root.rotation.y = t.yaw0 - Math.PI / 2; t.set(K.span(ctx, K.tm(ctx, 'l12_tiles') + i * 0.06, 0.45), 9); });
    } },

  // ── L13 — rise + swing to top-down over the new tiles; teaser quote; THEORY stamp; the crack keeps glowing at the gap
  { name: 'A13 L13 broken', start: 'b14', ...S,
    update(ctx, lt, u) {
      const r = ease.inOutCubic(K.span(ctx, 'l13_rise', 1.5)), dr = K.span(ctx, 'l13_rise', 'b15');
      const pitch = lerp(-0.6, -Math.PI / 2 + 0.004, r), yaw = lerp(0, -Math.PI / 2, r);
      const pos = V(lerp(54.5, 71, r), lerp(21, 90 - 4 * dr, r), lerp(-14.8, -14.5, r));
      const dir = V(Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(yaw) * Math.cos(pitch));
      ctx.cam.set({ pos, look: pos.clone().add(dir.multiplyScalar(40)), fov: lerp(54, 48, r) });
      K.clip(ctx, 1, 900);
      const Wd = K.W(); Wd.wall.setFall(8);
      Wd.wall.crack.set(1, { top: 0, center: 0, intensity: 1.3 + 0.35 * Math.sin(ctx.t * 4) });
      const P = K.P(ctx); P.tiles.forEach((t) => { ctx.add(t.root); t.root.rotation.y = t.yaw0 - Math.PI / 2 * (1 - r); t.set(1, 9); });
      const k = K.span(ctx, 'l13_quote', 0.3);
      ctx.fx.draw((g) => {
        topShade(g, 760, 0.3 * k);
        HUD.quoteCard(g, { strip: 'EPIC TEASER CAPTION', text: '“Walls were made to be broken.”', y: 330, size: 66, k });
        HUD.stamp(g, { text: 'THEORY. NOT CONFIRMED BY EPIC.', x: 495, y: 770, rot: -0.08, lt: K.since(ctx, 'l13_quote') - 0.35, color: HUD.COL.yellow, size: 54, maxW: 860, from: 1.35 });
        HUD.note(g, { text: 'THEORY 2', x: 40, y: 228, color: HUD.COL.yellow, size: 30, maxW: 300 });
      });
    } },
];

// ─────────────────────────────────────────────────────────────────────────────────────────── 2D pieces
/** L05: "PLAYERS PAST THE WALL: 0" — a slate plate stamped on the stone with a big flip digit */
function stoneCounter(g, { k, flick, t }) {
  if (k <= 0) return;
  const cx = 495, y0 = 300;
  const s = k < 1 ? lerp(1.35, 1, ease.outCubic(k)) : 1;
  g.save(); g.translate(cx, y0 + 300); g.scale(s, s); g.rotate(-0.015); g.translate(-cx, -(y0 + 300));
  g.globalAlpha = clamp(k * 2, 0, 1);
  // plate
  const w = 820, h = 600, x = cx - w / 2;
  g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 40; g.shadowOffsetY = 14;
  HUD.rr(g, x, y0, w, h, 34); g.fillStyle = 'rgba(14,16,24,0.88)'; g.fill();
  g.shadowColor = 'transparent';
  g.lineWidth = 6; g.strokeStyle = 'rgba(255,225,74,0.9)'; g.stroke();
  // label
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = NU(56); g.fillStyle = '#ffffff'; g.fillText('PLAYERS PAST THE WALL:', cx, y0 + 78);
  // flip digit
  const dw = 250, dh = 300, dx = cx - dw / 2, dy = y0 + 140;
  const grd = g.createLinearGradient(0, dy, 0, dy + dh); grd.addColorStop(0, '#2a2e3b'); grd.addColorStop(0.5, '#1c1f29'); grd.addColorStop(0.5, '#15171f'); grd.addColorStop(1, '#22252f');
  HUD.rr(g, dx, dy, dw, dh, 26); g.fillStyle = grd; g.fill();
  g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.18)'; g.stroke();
  g.save(); HUD.rr(g, dx, dy, dw, dh, 26); g.clip();
  g.font = LG(270); g.fillStyle = HUD.COL.yellow; g.shadowColor = 'rgba(255,225,74,0.55)'; g.shadowBlur = 28;
  if (flick > 0.5) {   // the top flap starts to fall toward "1", then snaps back
    g.globalAlpha = 0.85; g.fillText('0', cx, dy + dh / 2 + 18);
    g.globalAlpha = 0.55; g.fillStyle = '#ffffff'; g.save(); g.beginPath(); g.rect(dx, dy, dw, dh / 2); g.clip(); g.fillText('1', cx + 4, dy + dh / 2 + 18); g.restore();
  } else {
    g.fillText('0', cx, dy + dh / 2 + 18);
  }
  g.restore();
  g.globalAlpha = clamp(k * 2, 0, 1);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(dx, dy + dh / 2 - 3, dw, 6);
  // sub
  g.font = NU(36); g.fillStyle = 'rgba(232,232,244,0.92)'; g.fillText('no crossing reported, 6 Dec 2026', cx, y0 + h - 58);
  g.restore();
}
/** L06: the empty MIND-BLOWN meter under the cards, on a small dark pill so it reads over the stone */
function drawMeterBox(g, { y, filled, k }) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k * 1.5, 0, 1);
  g.font = NU(30);
  const w = 360, lw = g.measureText('MIND-BLOWN').width, tot = 34 + lw + 24 + w - 10 + 34, x0 = 495 - tot / 2;
  HUD.rr(g, x0, y - 22, tot, 82, 41); g.fillStyle = 'rgba(12,14,22,0.78)'; g.fill();
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('MIND-BLOWN', x0 + 34, y + 19);
  HUD.meter(g, { x: x0 + 34 + lw + 24, y: y - 2, filled, w, label: false });
  g.restore();
}

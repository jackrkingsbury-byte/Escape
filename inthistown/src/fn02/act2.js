/*
 * src/fn02/act2.js — NUMBER 3 … NUMBER 1 + ENDING: script lines L16–L27 + H2, H3 (beats b17–b30), t b17 (28.945) … end.
 * Act-builder pass on top of the foundation stub. API: kit.js header (K.*), hud.js (K.HUD), objects.js (K.O), props.js.
 * The story state does dusk from l16_dusk and night from l22_night; the auto HUD draws slabs 3 / 2 / 1 (1 glitches, a
 * bolt flashes behind it, the 9th pip overshoots) and hides the chip on L26–L27 and the tab + pips from b29.
 * Zones: shot text stays out of y < 440 while a slab is up (K.slabFree), out of the caption band (y 1037–1267), below
 * y 1574 and right of x 950. 3D subjects sit in y ≈ 450–1030 (between the upper-third graphics and the captions).
 *
 *   B01 L16 b17  dusk slides in; drop from high over the south winner to a close three-quarter: pictogram + trophy;
 *                glow white-gold + ∞ halo + spark burst on "Infinite"; crouch → shoots up as a comet, camera tilts after
 *   B02 L17 b18  aerialBay dusk, slow push: one storm circle over the NW town, ~40 dots; MATCH ALREADY UNDERWAY; the comet
 *                enters at the top on "drop" and lands on the last word (l17_hit); tremble as it nears
 *   B03 H2  b19  impact from the frame-0 angle, closer: flash, column, shock ring, dust ring, nearest dots thrown back; HUSS
 *   B04 L18 b20  hero three-quarter on the landed Infinite in its scorched ring; 5 loadout cards circle → row over its
 *                head; WINNING LOADOUT: KEPT; shield closes with a ripple on "extra shield"; + EXTRA SHIELD
 *   B05 L19 b21  rising oblique chase from the landing: the ground ring + dust front pass the 6 chests (locks pop, lids
 *                flip, glow, 2D burst one after another) and the 2 vault doors (roll aside); banner + sub-line
 *   B06 L20 b22  towerLow: tower left third, open vault right third; INFINITE VAULT / INFINITE TOWER pins on each name;
 *                push forward in through the door → warm white
 *   B07 L21 b23  (from white) vault room: long blaster turning on the middle pedestal, 2 behind; motes; INFINITE RARITY +
 *                sub; pulse on "strongest"
 *   B08 L22 b24  hard cut to night, hammerHero wide; a 3D bolt strikes far behind as the 2D bolt flashes (slab 1 = auto)
 *   B09 L23 b25  hammerHero: hammer head-down under the seal dome; MJOLNIR; WINS IN A ROW 0 → 21 from "won", ticking flaps;
 *                22 pips light in step; quote pill
 *   B10 L24 b26  push-in; 22 + last pip on "did"; cracks spread; the timeline bar draws, marker slides launch → first clip
 *   B11 H3  b27  hit 1: dome bursts, padlock spins away; hit 2: bolt, the hammer leaps + turns head-up; UNSEALED stamp
 *   B12 L25 b28  side view: the Infinite walks in from the left; the floating hammer drifts to its raised hand on "lift",
 *                small bolt flicker; WINS NEEDED NOW 22 → 1 on "1"; sub-line
 *   B13 L26 b29  wallFace night: the 9 cards flip face-up with a snap in a 3 × 3 grid (9 … 1) in the top half; card 1 glows
 *   B14 L27 b30  pulse wave 1 → 9; BEST CHANGE? COMMENT 1 TO 9; comment icon + arrow
 *   B15 L27 l27_whip  last 8 frames: whip up off the wall to the night sky (vertical smear), the comet already falling,
 *                settle on impactWide; it hits on l27_cut (= frame 0 of the loop)
 */
import * as K from './kit.js';
import { lightOn } from '../lib/look.js';

const { V, HUD, MAP, clamp, lerp, ease, smooth, hash } = K;
const PL = K.PLACES;
const S = K.SHOT;
const STORM_C = [MAP.TOWNS[0][0] + 4, MAP.TOWNS[0][1] - 3];
const comet2From = () => K.rayPoint(K.FRAMES.aerialBay(0), 0.6, -0.1, 62);
const NU = (px) => `900 ${px}px "ITT Nunito", sans-serif`;
const HAMMER_S = 1.0;                                    // the hammer at full size (3 m) inside a dome scaled to match
const DOME_S = 1.42, LOCK_S = 0.54;                       // dome 2.4 → 3.1 m; its padlock ~30 % smaller than before

// ── small helpers ────────────────────────────────────────────────────────────────────────────────────────────────
/** camera-right on the ground for a spec */
const rightOf = (f) => { const d = f.look.clone().sub(f.pos); d.y = 0; d.normalize(); return V(-d.z, 0, d.x); };
/** piecewise-linear through [[t, v], …] (t may be anchors) */
const pw = (ctx, keys, t = ctx.t) => {
  const ks = keys.map(([a, v]) => [typeof a === 'number' ? a : K.tm(ctx, a), v]);
  if (t <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (t <= ks[i][0]) { const [t0, v0] = ks[i - 1], [t1, v1] = ks[i]; return lerp(v0, v1, (t - t0) / Math.max(1e-6, t1 - t0)); }
  return ks[ks.length - 1][1];
};
/** a pill centred on x (tagPill draws from its left edge) */
const pillC = (g, o) => {
  const size = o.size ?? 34; g.save(); g.font = NU(size); const tw = g.measureText(o.text).width; g.restore();
  const w = tw + (o.kind === 'tick' ? size * 1.15 : 0) + 48;
  return HUD.tagPill(g, { ...o, x: (o.x ?? HUD.CX) - w / 2 });
};
/** hide every particle of a set (particle buffers persist across frames: clear before each shot's bursts) */
const clearP = (P) => { for (let i = 0; i < P.n; i++) P.hide(i); P.commit(); };
/** tone down an Infinite's glow sprites (close-ups bloom out otherwise) */
const tameInf = (I, s = 0.35) => { I.aura.material.opacity *= s; I.halo.root.traverse((o) => { if (o.isSprite) o.material.opacity *= s; }); };
/** spark burst from c at lt seconds (P = a makeParticles set; n ≤ P.n) */
const sparkBurst = (P, c, lt, { n = P.n, speed = 6, up = 3, life = 0.9, seed = 7, g = 6, from = 0, size = 0.32 } = {}) => {
  for (let i = 0; i < n; i++) {
    const j = from + i; if (j >= P.n) break;
    if (lt < 0 || lt > life * 1.2) { P.hide(j); continue; }
    const a = hash(seed * 13.1 + i * 1.7) * Math.PI * 2, el = hash(seed * 7.7 + i * 3.1), sp = speed * (0.45 + 0.55 * hash(seed + i * 9.3));
    const vx = Math.cos(a) * sp * (1 - el * 0.5), vz = Math.sin(a) * sp * (1 - el * 0.5), vy = up * (0.4 + el);
    const x = c.x + vx * lt, z = c.z + vz * lt, y = c.y + vy * lt - 0.5 * g * lt * lt;
    const al = clamp(1 - lt / (life * (0.6 + 0.4 * hash(i * 5.3 + seed))), 0, 1);
    P.set(j, x, y, z, al * 0.85, size * (0.6 + 0.8 * al));
  }
  P.commit();
};
/** 2D gold pop ring + rays at a projected point (h = project handle) */
const popFX = (g, h, lt, { r0 = 18, r1 = 120, life = 0.5, color = '255,214,110' } = {}) => {
  if (!h.vis || lt < 0 || lt > life) return;
  const u = lt / life, e = ease.outCubic(u), R = lerp(r0, r1, e);
  g.save(); g.globalCompositeOperation = 'lighter';
  g.strokeStyle = `rgba(${color},${0.9 * (1 - u)})`; g.lineWidth = 10 * (1 - u) + 2;
  g.beginPath(); g.arc(h.x, h.y, R, 0, Math.PI * 2); g.stroke();
  g.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.3; g.beginPath(); g.moveTo(h.x + Math.cos(a) * R * 0.55, h.y + Math.sin(a) * R * 0.55); g.lineTo(h.x + Math.cos(a) * R * 1.05, h.y + Math.sin(a) * R * 1.05); g.stroke(); }
  g.restore();
};
/** soft dark gradient behind upper-third graphics (keeps white text readable over sky / glow) */
const topShade = (g, y1 = 700, a = 0.38) => { const grd = g.createLinearGradient(0, 0, 0, y1); grd.addColorStop(0, `rgba(8,10,20,${a})`); grd.addColorStop(1, 'rgba(8,10,20,0)'); g.fillStyle = grd; g.fillRect(0, 0, HUD.W, y1); };
/** vertical smear of the composited frame (whip motion blur); k 0..1, dir +1 = image streaks downward */
const vSmear = (g, k, dir = 1) => {
  if (k < 0.05) return;
  const c = g.canvas; g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  const py = 0.09 * c.height * k * dir;
  for (let i = 1; i <= 5; i++) { g.globalAlpha = 0.55 / (i + 0.6); g.drawImage(c, 0, (py * i) / 5); }
  g.restore();
};

// ── L16 framing ──────────────────────────────────────────────────────────────────────────────────────────────────
const winClose = (u) => { const w = PL.winS; return { pos: w.clone().add(V(6.2 - 0.6 * u, 2.3, 9.0 - 0.8 * u)), look: w.clone().add(V(0.6, 0.85, 0)), fov: 40 }; };
// ── L18 framing: hero three-quarter on LAND2 (cards row ≈ y 600, feet ≈ y 1300) ─────────────────────────────────────
const landHero = (u) => { const w = PL.land2; return { pos: w.clone().add(V(5.6 - 0.7 * u, 1.9, 10.6 - 1.0 * u)), look: w.clone().add(V(0.2, 1.95, 0)), fov: 42 }; };
// ── L22–L24 framing: low, far, long lens; the dome sits mid-frame (y ≈ 620–1000), the wall + lamps far behind ──────────
const HH_AZ = 0.5;                                       // clear of the trees west of the rise
const LOCK_TURN = -0.85;
const DOME_YAW = Math.atan2(-Math.cos(HH_AZ), Math.sin(HH_AZ)) + LOCK_TURN;   // padlock on the left third of the base
const HH = (u) => { const h = PL.hammer, d = (16.2 - 4.2 * u) * DOME_S, a = Math.PI + HH_AZ; return { pos: h.clone().add(V(Math.cos(a) * d, (1.6 - 0.15 * u) * DOME_S, -Math.sin(a) * d)), look: h.clone().add(V(Math.cos(a) * -2, (0.12 + 0.25 * u) * DOME_S + 0.25, -Math.sin(a) * -2)), fov: 40 }; };
/** the dome at its L22–L24 size + its small padlock (call after dome.set) */
const domePose = (P) => { P.dome.root.rotation.y = DOME_YAW; P.dome.root.scale.setScalar(DOME_S); P.dome.lock.root.scale.setScalar(LOCK_S / DOME_S * 1.3); };
// ── L25 framing: side view looking north; the Infinite walks in from screen-left (−x → +x) ────────────────────────────
// the Infinite stops at ≈ 33 % of the width, the floating hammer hangs at ≈ 66 % (both well inside the right 12 %)
const sideView = (u) => { const h = PL.hammer; return { pos: h.clone().add(V(-0.9 + 0.1 * u, 2.3, 13.2 - 0.6 * u)), look: h.clone().add(V(-0.9 + 0.1 * u, 2.0, 0)), fov: 46 }; };
// ── L26–L27: the 9-card grid in front of the wall (top half: rows ≈ y 390 / 650 / 910) ───────────────────────────────
const GRID_Y = 8.6 + (960 - 660) / 108 - 0.1, GRID_DY = 2.75, CARD_S = 0.76;
const cardPos = (c, i) => { const row = Math.floor(i / 3), col = i % 3; c.root.position.set(47.4, GRID_Y + (1 - row) * GRID_DY, -38 + (col - 1) * 2.45 - 0.45); c.root.rotation.y = -Math.PI / 2; c.root.scale.setScalar(CARD_S); };
let _halo1 = null;
/** a warm pool of light on the wall behind the grid (+ a stronger glow behind card 1: light + an additive halo) */
const gridLights = (ctx, k1) => {
  if (!_halo1) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,120,1)'); r.addColorStop(0.45, 'rgba(255,190,90,0.55)'); r.addColorStop(1, 'rgba(255,170,60,0)');
    g.fillStyle = r; g.fillRect(0, 0, 128, 128); const tx = new K.THREE.CanvasTexture(c); tx.colorSpace = K.THREE.SRGBColorSpace;
    _halo1 = new K.THREE.Sprite(new K.THREE.SpriteMaterial({ map: tx, transparent: true, depthWrite: false, blending: K.THREE.AdditiveBlending, toneMapped: false }));
  }
  ctx.add(_halo1); _halo1.position.set(47.62, GRID_Y - GRID_DY, -38 + 2.45 - 0.45); _halo1.scale.set(4.3, 5.0, 1); _halo1.material.opacity = 0.9 * k1;
  K.shotLight(ctx, 0, V(47.75, GRID_Y + 0.4, -38.45), { color: '#ffc27a', intensity: 16, distance: 10, decay: 1.4 });
  K.shotLight(ctx, 1, V(47.75, GRID_Y - GRID_DY, -38 + 2.45 - 0.45), { color: '#ffd27a', intensity: 12 * k1, distance: 5, decay: 1.4 });
};
/** hammer pose: centre c (world), turn 0 (head-down) … 1 (head-up), scale s */
const hammerPose = (H, c, turn, s = HAMMER_S) => {
  const th = Math.PI * turn, hh = 1.5 * s;
  H.root.scale.setScalar(s); H.root.rotation.set(0, 0, th);
  H.root.position.set(c.x + hh * Math.sin(th), c.y - hh * Math.cos(th), c.z);
};
const HOVER = 0.18;
const hammerCentre = (dy = 0) => PL.hammer.clone().add(V(0, 1.5 * HAMMER_S + HOVER + dy, 0));
/** the sealed hammer is the brightest thing under the dome: light steel head, glowing rim, subject light on it */
const hammerLit = (ctx, P, glow = 0.12) => { P.hammer.set({ glow }); P.hammer.root.traverse((o) => { if (o.isSprite) o.material.opacity *= 0.25; }); lightOn(ctx, hammerCentre(0.4), { key: 0.28, rim: 1.2 }); };

export const shots = [
  // ── L16 — dusk; drop to the south winner + trophy; white-gold glow + halo on "Infinite"; it shoots up as a comet
  { name: 'B01 L16 become an Infinite', start: 'b17', ...S,
    update(ctx, lt, u) {
      const P = K.P(ctx), w = PL.winS;
      const cl = winClose(u);
      const d = K.span(ctx, 'l16_drop', 1.0, ctx.t, 'inOutCubic');
      const f = K.camPath(null, [
        { pos: w.clone().add(V(2.2, 17, 5.5)), look: w.clone().add(V(0.5, 0.6, -0.4)), fov: 44 },
        { pos: w.clone().add(V(9, 11, 13)), look: w.clone().add(V(0.4, 0.6, 0)), fov: 42 },
        cl], d, false);
      const launch = K.tm(ctx, 'l16_launch') - 0.12;
      const lu = K.span(ctx, launch, 'b18', ctx.t, 'inQuad');
      const rise = 46 * lu * lu;
      if (lu > 0) { f.look.y = lerp(f.look.y, w.y + rise + 1.2, 0.85 * smooth(lu * 1.4)); f.fov += 10 * lu; f.pos.y -= 0.6 * lu; }
      ctx.cam.set(f); K.clip(ctx, 0.3, 4000); K.W().setShadowFocus(w, 14);
      for (const o of [P.infinite, P.trophies[0], P.comet, P.sparks, P.dustRing]) ctx.add(o.root);
      // crouch before the launch
      const cr = K.span(ctx, launch - 0.14, launch, ctx.t);
      const sq = lu > 0 ? 1 : 1 - 0.12 * Math.sin(Math.PI * 0.5 * cr) * cr;
      P.infinite.root.position.copy(w).add(V(0, rise, 0)); P.infinite.root.scale.set(1 / Math.sqrt(sq), sq * (1 + 0.25 * lu), 1 / Math.sqrt(sq));
      P.infinite.person.face(f.pos);
      const gk = K.span(ctx, 'l16_glow', 0.3, ctx.t, 'outCubic');
      P.infinite.set({ glow: gk, halo: K.span(ctx, 'l16_glow', 0.5), t: ctx.t });
      const R = rightOf(cl);
      const tr = P.trophies[0]; tr.root.position.copy(w).addScaledVector(R, 1.85).add(V(0, 0, -0.3)); tr.root.position.y = K.heightAt(tr.root.position.x, tr.root.position.z);
      tr.root.scale.setScalar(0.62); tr.face(f.pos);
      tameInf(P.infinite, 0.3);
      clearP(P.sparks); sparkBurst(P.sparks, w.clone().add(V(0, 1.4, 0)), K.since(ctx, 'l16_glow'), { speed: 3.2, up: 2.6, life: 0.8, seed: 3, g: 2 });
      K.dustRing(P.dustRing, w.clone().add(V(0, 0.2, 0)), clamp(K.since(ctx, launch) / 0.7, 0, 1), { radius: 4.5, rise: 1.4 });
      if (lu > 0) { P.comet.set({ head: P.infinite.root.position.clone().add(V(0, 1.6, 0)), dir: V(0, 1, 0), trail: 3 + 34 * lu, k: 0.45 * smooth(lu * 5), camPos: f.pos }); tameComet(P.comet, 0.2); P.comet.trail.matrix.multiply(new K.THREE.Matrix4().makeScale(0.22, 1, 1)); }
      lightOn(ctx, w.clone().add(V(0, 1.8 + rise, 0)), { key: 0.3, rim: 1.0 });
      ctx.fx.draw((g) => HUD.flash(g, 0.45 * Math.max(0, 1 - K.since(ctx, 'l16_glow') / 0.12) * (ctx.t >= K.tm(ctx, 'l16_glow') ? 1 : 0), '#fff1c8'));
    } },
  // ── L17 — aerialBay: another match, one storm circle over the NW town, ~40 dots; the comet streaks down onto LAND2
  { name: 'B02 L17 drop in', start: 'b18', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'aerialBay', u); K.clip(ctx, 1, 4000);
      const P = K.P(ctx); ctx.add(P.storm.root); ctx.add(P.dots.root); ctx.add(P.comet.root);
      P.storm.set({ c1: STORM_C, r1: 19, tint: 1, wallH: 7, wallK: 0.8, t: ctx.t });
      K.matchDots(P.dots, { count: 40, groups: [{ c: STORM_C, r: 17 }], t: ctx.t, seed: 9, scale: 1.6 });
      K.cometFall(ctx, P.comet, { from: comet2From(), to: PL.land2, t0: 'l17_comet', t1: 'l17_hit', camPos: f.pos });
      K.tremble(ctx, 0.5 * K.span(ctx, K.tm(ctx, 'l17_hit') - 0.6, 'l17_hit', ctx.t, 'inQuad'));
      ctx.fx.draw((g) => { topShade(g, 520, 0.3); HUD.banner(g, { text: 'MATCH ALREADY UNDERWAY', y: 330, size: 54, k: K.span(ctx, 'l17_banner', 0.25) }); });
    } },
  // ── H2 — impact from the frame-0 angle, closer: flash, column, ring starting out, dust ring, dots thrown back; HUSS
  { name: 'B03 H2 impact', start: 'b19-0.05', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b19'); K.world(ctx, h.t);
      const L2 = PL.land2, dirv = V(-104, 132, 118).normalize();
      const hit = h.t - K.tm(ctx, 'l17_hit');
      const f = { pos: L2.clone().addScaledVector(dirv, 62 - 4 * clamp(hit / 0.6, 0, 1)), look: L2.clone().add(V(2, 0, -4)), fov: 40 };
      ctx.cam.set(f); K.clip(ctx, 1, 4000);
      const P = K.P(ctx); for (const o of [P.storm, P.dots, P.comet, P.dustRing, P.sparks]) ctx.add(o.root);
      P.storm.set({ c1: STORM_C, r1: 19, tint: 1, wallH: 7, wallK: 0.8, t: h.t });
      // the nearest dots are thrown back a step: dots inside 9 m of the landing are pushed outward
      K.matchDots(P.dots, { count: 40, groups: [{ c: STORM_C, r: 17 }], t: h.t, seed: 9, scale: 1.6 });
      K.cometFall(ctx, P.comet, { from: comet2From(), to: L2, t0: 'l17_comet', t1: 'l17_hit', t: h.t, camPos: f.pos, column: 0.5, colH: 300, ringSpeed: 34, ringMax: 60 });
      K.dustRing(P.dustRing, L2.clone().add(V(0, 0.4, 0)), clamp(hit / 1.0, 0, 1), { radius: 10, rise: 3 });
      clearP(P.sparks); sparkBurst(P.sparks, L2.clone().add(V(0, 0.8, 0)), hit, { speed: 14, up: 9, life: 1.1, seed: 11, g: 12 });
      lightOnNone(ctx);
      const fl = Math.max(0, 0.7 - (ctx.t - K.tm(ctx, 'h2_hit')) / 0.1);
      ctx.fx.draw((g) => HUD.flash(g, ctx.t >= K.tm(ctx, 'h2_hit') ? fl : 0));
    } },
  // ── L18 — hero on the landed Infinite in its scorched ring; loadout cards circle → row; shield on "extra shield"
  { name: 'B04 L18 loadout + shield', start: 'b20', ...S,
    update(ctx, lt, u) {
      const f = landHero(u); ctx.cam.set(f); K.clip(ctx, 0.3, 4000); K.W().setShadowFocus(PL.land2, 12);
      const P = K.P(ctx); for (const o of [P.infinite, P.loadout, P.shield, P.scorch, P.sparks]) ctx.add(o.root);
      const L2 = PL.land2;
      P.infinite.root.position.copy(L2); P.infinite.person.face(f.pos); P.infinite.set({ glow: 1, halo: 1, t: ctx.t });
      P.scorch.set(L2, 1, ctx.t);
      const cu = K.span(ctx, 'l18_cards', 'l18_row', ctx.t) * 0.7 + 0.3 * K.span(ctx, 'l18_row', 0.3);
      P.loadout.pose(L2, cu, f.pos, ctx.t, 2.4, 0.88);
      // the row sits lower (top ≥ y 470, under the two pills) and spans x ≈ 8–86 %
      { const Cr = L2.clone().add(V(0, 2.4 * 1.32 + 0.55, 0)); for (const c of P.loadout.cards) { c.position.sub(Cr).multiplyScalar(0.8).add(Cr).addScaledVector(rightOf(f), 0.14 * K.span(ctx, 'l18_row-0.1', 0.3)); c.position.y -= 0.32; c.scale.multiplyScalar(0.85); } }
      const sk = K.span(ctx, 'l18_shield', 0.4);
      P.shield.root.position.copy(L2).add(V(0, 1.25, 0));
      P.shield.set({ k: sk * (0.36 + 0.3 * Math.max(0, 1 - K.since(ctx, 'l18_shield') / 0.6)), ripple: K.span(ctx, 'l18_shield', 0.9), t: ctx.t });
      tameInf(P.infinite, 0.5);
      clearP(P.sparks); sparkBurst(P.sparks, L2.clone().add(V(0, 3.4, 0)), K.since(ctx, 'l18_row') - 0.18, { n: 50, speed: 2.6, up: 1.3, life: 0.5, seed: 21, g: 3, size: 0.18 });
      lightOn(ctx, L2.clone().add(V(0, 1.9, 0)), { key: 0.3, rim: 1.1 });
      ctx.fx.draw((g) => {
        topShade(g, 520, 0.36);
        pillC(g, { text: 'WINNING LOADOUT: KEPT', y: 256, k: K.span(ctx, 'l18_row', 0.25), size: 42 });
        pillC(g, { text: '+ EXTRA SHIELD', y: 336, k: K.span(ctx, 'l18_shield', 0.25), size: 42, kind: 'tick' });
      });
    } },
  // ── L19 — rising oblique chase: the shock ring opens the 6 chests one after another + rolls the 2 vault doors aside
  { name: 'B05 L19 shockwave', start: 'b21', ...S,
    update(ctx) {
      const L2 = PL.land2, C = V(-2.3, 0, -33.7);
      C.y = K.heightAt(C.x, C.z);
      const RK = [[K.tm(ctx, 'l19_ring'), 0], [K.tm(ctx, 'l19_ring') + 0.25, 4.5], [K.tm(ctx, 'l19_chests'), 11], [K.tm(ctx, 'l19_vaults'), 24.8], [K.tm(ctx, 'b22'), 33]];
      const R = pw(ctx, RK);
      /** the time the ring reached radius r (inverse of R(t)): pops + sparks run on real seconds */
      const tAt = (r) => pw(ctx, RK.map(([tt, rr]) => [tt, rr]).map(([tt, rr]) => [rr, tt]), r);
      const rk = 1 - smooth((ctx.t - K.tm(ctx, 'b22') + 0.1) / 0.3);
      const cu = K.span(ctx, 'l19_rise', 'l19_vaults', ctx.t, 'inOutCubic'), dr = K.span(ctx, 'l19_vaults', 'b22');
      const tgt = L2.clone().add(V(0, 1, 0)).lerp(C, cu);
      const az = V(-0.707, 0, -0.707);                           // camera sits NW of the target, looking SE
      const D = lerp(15, 36, cu) + 3 * dr, pitch = lerp(0.62, 1.0, cu);
      const pos = tgt.clone().addScaledVector(az, D * Math.cos(pitch)).add(V(0, D * Math.sin(pitch), 0));
      ctx.cam.set({ pos, look: tgt, fov: 50 }); K.clip(ctx, 0.5, 4000); K.W().setShadowFocus(C, 34);
      // brighter dusk + a cool key from above-north-west so the chests and the ground read
      K.lookFrame(ctx, { exposure: 1.3, grade: { contrast: 1.14, saturation: 1.05 }, bloom: { threshold: 0.9 } });
      K.shotLight(ctx, 0, C.clone().add(V(-14, 30, -10)), { color: '#a9c2ff', intensity: 0.9, distance: 0, decay: 0 });
      // a crisp thin bright ring line with the soft trail inside it
      K.GROUND_FX.uRingW.value = 0.2;
      K.GROUND_FX.uRing.value.set(L2.x, L2.z, R, R > 0 ? 1.0 * rk * (0.5 + 0.5 * smooth((R - 2) / 8)) : 0);
      const P = K.P(ctx); ctx.add(P.dustRing.root); ctx.add(P.scorch.root); ctx.add(P.sparks.root);
      P.scorch.set(L2, 1, ctx.t);
      // the landed Infinite still stands in its scorch ring for the first 0.6 s (no empty ring at the cut)
      const ik = 1 - K.span(ctx, K.tm(ctx, 'b21') + 0.45, 0.15);
      if (ik > 0) { ctx.add(P.infinite.root); P.infinite.root.position.copy(L2); P.infinite.person.face(pos); P.infinite.set({ glow: 1, halo: 1, t: ctx.t }); tameInf(P.infinite, 0.5); P.infinite.root.scale.setScalar(Math.max(0.01, ik)); }
      // dust front riding the ring (thin, low)
      for (let i = 0; i < P.dustRing.n; i++) {
        const a = i / P.dustRing.n * Math.PI * 2 + hash(i * 3.1) * 0.2, rr = R * (0.9 + 0.06 * hash(i * 7.7));
        const x = L2.x + Math.cos(a) * rr, z = L2.z + Math.sin(a) * rr, y = K.heightAt(x, z) + 0.25 + 0.8 * hash(i * 1.3 + Math.floor(ctx.t * 6));
        P.dustRing.set(i, x, y, z, 0.18 * rk * smooth((R - 5) / 5), 0.4 + 0.4 * hash(i));
      }
      P.dustRing.commit();
      const pops = [];
      clearP(P.sparks);
      P.chests.forEach((c, j) => {
        ctx.add(c.root); c.root.scale.setScalar(1.9);
        const dd = c.home.distanceTo(L2), pass = (R - dd) / 6;
        c.set({ lock: clamp(pass / 0.5, 0, 1), lid: clamp((pass - 0.15) / 0.4, 0, 1), glow: clamp((pass - 0.1) / 0.3, 0, 1), t: ctx.t });
        const tHit = R >= dd ? ctx.t - tAt(dd) : -1;
        pops.push([K.project(ctx, c.home.clone().add(V(0, 2.2, 0))), tHit, 1]);
        sparkBurst(P.sparks, c.home.clone().add(V(0, 1.9, 0)), tHit - 0.08, { n: 20, from: j * 20, speed: 2.4, up: 4.5, life: 0.8, seed: 61 + j, g: 4, size: 0.28 });
      });
      P.vaults.forEach((v) => {
        ctx.add(v.root);
        const dd = v.home.distanceTo(L2), op = clamp((R - dd + 1) / 7, 0, 1);
        v.set({ open: ease.inOutCubic(op) }); v.root.traverse((o) => { if (o.isSprite) o.material.opacity *= 0.5; });
        pops.push([K.project(ctx, v.home.clone().add(V(0, 1.4, 0))), R >= dd - 1 ? ctx.t - tAt(dd - 1) : -1, 1.4]);
      });
      const fr = K.slabFree(ctx);   // ducks out for the L20 slab, which slams before this shot ends
      ctx.fx.draw((g) => {
        for (const [h, tl, sc] of pops) popFX(g, h, tl, { r1: 100 * sc, life: 0.55 });
        topShade(g, 560, 0.35 * fr);
        HUD.banner(g, { text: 'LOCKED CHESTS + VAULTS: OPEN', y: 330, size: 50, k: K.span(ctx, 'l19_banner', 0.25) * fr });
        HUD.subLine(g, { text: 'for everyone in the match', y: 420, size: 34, k: K.span(ctx, 'l19_banner', 0.35) * fr });
      });
    } },
  // ── L20 — towerLow: tower left third, open vault right third; 2 pin labels; push forward in through the vault door
  { name: 'B06 L20 vaults + towers', start: 'b22', ...S,
    update(ctx, lt, u) {
      const v0 = PL.vaults[0];
      const a = K.span(ctx, 'b22', 'l20_pushin');
      const f = { pos: V(1.6 + 0.8 * a, 2.0, -12.5 - 1.6 * a), look: V(9.6, 4.4, -35.5), fov: 46 };
      const push = K.span(ctx, 'l20_pushin', 'b23', ctx.t, 'inCubic');
      const door = v0.clone().add(V(0, 1.35, 0));
      if (push > 0) { f.pos.lerp(door.clone().add(V(-0.6, 0, 1.2)), 0.92 * push); f.look.lerp(door.clone().add(V(0.8, -0.1, -3)), smooth(push * 1.6)); f.fov += 6 * push; }
      ctx.cam.set(f); K.clip(ctx, 0.15, 4000); K.W().setShadowFocus(PL.tower.clone().lerp(v0, 0.5), 22);
      const P = K.P(ctx); ctx.add(P.tower.root); ctx.add(P.vaults[0].root);
      P.vaults[0].set({ open: 1, glow: 1 + 0.6 * push });
      const lk = 1 - smooth((push - 0.25) / 0.2);
      K.label3D(ctx, v0.clone().add(V(0, 3.3, 1.4)), 'INFINITE VAULT', { at: 'l20_vaultpin', pin: 120, size: 46, k: clamp(K.since(ctx, 'l20_vaultpin') / 0.3, 0, 1) * lk });
      K.label3D(ctx, PL.tower.clone().add(V(0, 7.0, 0)), 'INFINITE TOWER', { at: 'l20_towerpin', pin: 90, size: 46, k: clamp(K.since(ctx, 'l20_towerpin') / 0.3, 0, 1) * lk });
      ctx.fx.draw((g) => HUD.flash(g, smooth((push - 0.78) / 0.22), '#ffe9c0'));
    } },
  // ── L21 — inside the vault room (from white); the glow pulses once on "strongest"
  { name: 'B07 L21 vault room', start: 'b23', ...S,
    update(ctx, lt, u) {
      const f = K.FRAMES.vaultRoom(0.15 + 0.6 * u); f.pos.add(V(0, 0.15, 0.9)); f.fov = 56;
      ctx.cam.set(f); K.interior(ctx);
      const P = K.P(ctx); ctx.add(P.vaultRoom.root); ctx.add(P.sparks.root);
      const pulse = Math.max(0, 1 - Math.abs(K.since(ctx, 'l21_pulse') - 0.15) / 0.35);
      P.vaultRoom.set({ t: ctx.t, pulse });
      // slow golden motes rising in the room
      const c = PL.vaultRoom;
      for (let i = 0; i < P.sparks.n; i++) {
        const ph = (ctx.t * (0.12 + 0.1 * hash(i * 2.3)) + hash(i * 5.1)) % 1;
        P.sparks.set(i, c.x + (hash(i * 1.7) - 0.5) * 8, c.y + 0.2 + ph * 4.2, c.z - 3 + hash(i * 3.9) * 6, Math.sin(Math.PI * ph) * (0.35 + 0.6 * pulse), 0.25 + 0.4 * hash(i));
      }
      P.sparks.commit();
      const fr = K.slabFree(ctx);
      ctx.fx.draw((g) => {
        topShade(g, 560, 0.3 * fr);
        HUD.banner(g, { text: 'INFINITE RARITY', y: 330, size: 62, k: K.span(ctx, 'l21_banner', 0.25) * fr });
        HUD.subLine(g, { text: "strongest versions of this season's guns", y: 430, size: 34, k: K.span(ctx, 'l21_banner', 0.35) * fr });
        HUD.flash(g, 1 - K.span(ctx, 'b23', 0.22), '#ffe9c0');
      });
    } },
  // ── L22 — hard cut to night; the hammer under its dome, wide; a bolt cracks far behind (slab 1 is the auto HUD)
  { name: 'B08 L22 and number 1', start: 'b24', ...S,
    update(ctx, lt, u) {
      const f = HH(-0.35 + 0.2 * u); ctx.cam.set(f); K.clip(ctx, 6, 4000); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root); ctx.add(P.bolts[0].root);
      hammerPose(P.hammer, hammerCentre(), 0); hammerLit(ctx, P);
      P.dome.set({ glow: 0.85, t: ctx.t }); domePose(P);
      const bt = K.since(ctx, 'l22_bolt');
      const on = bt >= 0 && bt < 0.1;
      if (on) P.bolts[0].set(PL.hammer.clone().add(V(34, 70, -22)), PL.hammer.clone().add(V(30, 0, -12)), 1, 2, f.pos, 2.6);
      K.tremble(ctx, 0.6 * Math.max(0, 1 - K.since(ctx, 'l22_slabland') / 0.3) * (ctx.t >= K.tm(ctx, 'l22_slabland') ? 1 : 0));
      ctx.fx.draw((g) => HUD.flash(g, on ? 0.35 : 0, '#dfeeff'));
    } },
  // ── L23 — hammerHero: MJOLNIR; counter WINS IN A ROW 0 → 21 from "won"; the 22 pips light in step; quote pill
  { name: 'B09 L23 sealed', start: 'b25', ...S,
    update(ctx, lt, u) {
      const f = HH(0.4 * u); ctx.cam.set(f); K.clip(ctx, 6, 4000); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root);
      hammerPose(P.hammer, hammerCentre(), 0); hammerLit(ctx, P);
      const n = 21 * K.span(ctx, 'l23_race', 'l23_reach21', ctx.t, 'inQuad');
      P.dome.set({ pips: n, glow: 1, t: ctx.t }); domePose(P);
      const R = rightOf(f);
      K.label3D(ctx, PL.hammer.clone().add(V(0, 3.15, 0)).addScaledVector(R, 0.45), 'MJOLNIR', { at: 'l23_pin', pin: 60, size: 50 });
      const vi = Math.floor(n + 1e-6), fl = n - vi;
      ctx.fx.draw((g) => {
        topShade(g, 640, 0.4);
        HUD.flipCounter(g, { y: 270, label: 'WINS IN A ROW', value: String(vi), prev: vi > 0 && n < 21 ? String(vi - 1) : null, flip: vi > 0 && n < 21 ? clamp(fl * 1.6 + 0.35, 0, 1) : 1, k: K.span(ctx, 'l23_counter', 0.2), valueSize: 104 });
        HUD.quoteCard(g, { strip: 'EPIC, UPDATE NOTES', text: '“sealed until the first player anywhere in the world reaches 22 wins in a row”', x: 60, y: 1292, w: 870, size: 40, k: K.span(ctx, 'l23_quote', 0.25) });
      });
    } },
  // ── L24 — slow push; 22 on "did"; cracks spread; the timeline bar: LAUNCH → FIRST HAMMER CLIP
  { name: 'B10 L24 first night', start: 'b26', ...S,
    update(ctx, lt, u) {
      const f = HH(0.4 + 0.22 * ease.inOutQuad(u)); ctx.cam.set(f); K.clip(ctx, 5, 4000); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root);
      hammerPose(P.hammer, hammerCentre(), 0); hammerLit(ctx, P);
      const at22 = ctx.t >= K.tm(ctx, 'l24_flip22');
      const ck = K.span(ctx, 'l24_cracks', 'b27', ctx.t, 'inQuad');
      P.dome.set({ pips: at22 ? 22 : 21, crack: ck, glow: 1, t: ctx.t }); domePose(P);
      K.tremble(ctx, 0.25 * ck);
      ctx.fx.draw((g) => {
        topShade(g, 820, 0.45);
        HUD.flipCounter(g, { y: 270, label: 'WINS IN A ROW', prev: '21', value: '22', flip: K.span(ctx, 'l24_flip22', 0.16), valueSize: 104 });
        // the bar draws from the start of L24; both labels show as soon as the line is drawn; only the marker slides
        const dr = K.span(ctx, 'b26', 0.3);
        HUD.timelineBar(g, { y: 612, size: 44, draw: dr, labels: clamp((dr - 0.6) / 0.4, 0, 1), left: 'LAUNCH: 5 DEC, 7:55 PM ET', right: 'FIRST HAMMER CLIP: 6 DEC, ABOUT 1:20 AM ET', marker: K.span(ctx, 'l24_slide', 'l24_stop', ctx.t, 'inOutCubic'), t: ctx.t });
      });
    } },
  // ── H3 — hit 1: dome bursts + padlock spins away; hit 2: bolt, the hammer leaps + turns head-up; UNSEALED
  { name: 'B11 H3 unsealed', start: 'b27-0.06', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }); K.world(ctx, h.t);
      const f = HH(0.9); ctx.cam.set(f); K.clip(ctx, 4.5, 4000); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); for (const o of [P.hammer, P.dome, P.bolts[0], P.sparks]) ctx.add(o.root);
      const b1 = Math.max(0, h.t - K.tm(ctx, 'h3_hit1')), b2 = h.t - K.tm(ctx, 'h3_hit2');
      P.dome.set({ pips: 22, burst: b1, lock: clamp(b1 / 0.8, 0, 1), crack: 1, t: ctx.t, flash: 0.2 * Math.max(0, 1 - b1 * 6) }); domePose(P);
      const rb2 = ctx.t - K.tm(ctx, 'h3_hit2');
      if (rb2 >= 0 && rb2 < 0.1) P.bolts[0].set(PL.hammer.clone().add(V(-5, 42, -3)), hammerCentre(0.6), 1, 1, f.pos, 2.2);
      const lift = b2 > 0 ? ease.outBack(clamp(b2 / 0.55, 0, 1)) : 0, turn = b2 > 0 ? ease.inOutCubic(clamp(b2 / 0.5, 0, 1)) : 0;
      hammerPose(P.hammer, hammerCentre(1.1 * lift + 0.06 * Math.sin(h.t * 5) * lift), turn);
      // the head lights up from hit 1 (it reads on the night before the bolt), brighter after hit 2
      P.hammer.set({ glow: b2 > 0 ? 0.6 : (b1 > 0 ? 0.45 : 0.15) }); P.hammer.root.traverse((o) => { if (o.isSprite) o.material.opacity *= 0.35; });
      lightOn(ctx, hammerCentre(0.6 + 1.1 * lift), { key: 0.3, rim: 1.3 });
      clearP(P.sparks); sparkBurst(P.sparks, hammerCentre(0.4), b1, { n: 70, speed: 8, up: 6, life: 1.0, seed: 31, g: 9 });
      sparkBurst(P.sparks, hammerCentre(0.4), b2, { n: 50, from: 70, speed: 6, up: 3, life: 0.8, seed: 37, g: 4 });
      ctx.fx.draw((g) => {
        HUD.flash(g, rb2 >= 0 && rb2 < 0.08 ? 0.85 : 0);
        HUD.flash(g, Math.max(0, 0.3 - (ctx.t - K.tm(ctx, 'h3_hit1')) / 0.1) * (ctx.t >= K.tm(ctx, 'h3_hit1') ? 1 : 0), '#e8f4ff');
        HUD.stamp(g, { text: 'UNSEALED', x: 495, y: 360, rot: -0.12, lt: K.since(ctx, 'h3_unsealed'), size: 92 });
      });
    } },
  // ── L25 — the Infinite walks in from the left; the floating hammer drifts to its raised hand on "lift"; 22 → 1
  { name: 'B12 L25 one win', start: 'b28', ...S,
    update(ctx, lt, u) {
      const f = sideView(u); ctx.cam.set(f); K.clip(ctx, 0.3, 4000); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); for (const o of [P.hammer, P.infinite, P.bolts[1], P.sparks]) ctx.add(o.root);
      const H = PL.hammer;
      const w = K.span(ctx, 'b28', K.tm(ctx, 'l25_lift') - 0.05, ctx.t, 'outCubic');
      const at = H.clone().add(V(lerp(-10.5, -2.0, w), 0, 0.4));
      at.y = K.heightAt(at.x, at.z);
      const step = Math.abs(Math.sin(ctx.t * 9)) * 0.12 * (1 - w);
      P.infinite.root.position.copy(at).add(V(0, step, 0)); P.infinite.person.face(f.pos); P.infinite.set({ glow: 0.75, halo: 1, t: ctx.t });
      P.infinite.person.root.rotation.z = -0.08 * (1 - w) * Math.sin(ctx.t * 9);
      const lf = K.span(ctx, 'l25_lift', 0.42, ctx.t, 'inOutCubic');
      const float = H.clone().add(V(0.25, 2.3 + 0.2 * Math.sin(ctx.t * 2.2), 0.4));
      const hand = at.clone().add(V(0.95, 2.45, 0.2));
      const hp = float.clone().lerp(hand, lf); hp.y += 0.6 * Math.sin(Math.PI * lf);
      hammerPose(P.hammer, hp, 1, lerp(0.66, 0.6, lf)); P.hammer.root.rotation.z = Math.PI + 0.25 * Math.sin(ctx.t * 1.7) * (1 - lf) - 0.35 * lf;
      P.hammer.set({ glow: 0.62 + 0.3 * lf }); P.hammer.root.traverse((o) => { if (o.isSprite) o.material.opacity *= 0.55; });
      // a soft cool back-light behind the hammer so it separates from the dark trees
      K.shotLight(ctx, 0, hp.clone().add(V(0.3, 0.6, -2.2)), { color: '#9fd0ff', intensity: 6, distance: 6, decay: 1.5 });
      const bf = K.since(ctx, 'l25_lift');
      if (bf > 0.36 && bf < 0.46) { P.bolts[1].set(hand.clone().add(V(0.4, 2.2, 0)), hand, 0.6, Math.floor(bf * 30), f.pos, 0.45); P.bolts[1].root.children[1].intensity = 0; }
      tameInf(P.infinite, 0.5);
      clearP(P.sparks); sparkBurst(P.sparks, hand, bf - 0.4, { n: 40, speed: 2.5, up: 2, life: 0.6, seed: 41, g: 3 });
      lightOn(ctx, at.clone().add(V(0, 1.8, 0)), { key: 0.3, rim: 1.0 });
      const swap = ctx.t >= K.tm(ctx, 'l25_label');
      ctx.fx.draw((g) => {
        topShade(g, 700, 0.42);
        HUD.flipCounter(g, { y: 270, label: swap ? 'WINS NEEDED NOW' : 'WINS IN A ROW', prev: '22', value: '1', flip: K.span(ctx, 'l25_flip1', 0.18), sub: 'while your Run is active', k: swap ? 0.82 + 0.18 * K.span(ctx, 'l25_label', 0.15, ctx.t, 'outBack') : 1, valueSize: 120 });
      });
    } },
  // ── L26 — wallFace night: the 9 cards flip face-up with a snap in a 3 × 3 grid (9 top-left … 1 bottom-right); 1 glows
  { name: 'B13 L26 nine cards', start: 'b29', ...S,
    update(ctx, lt, u) {
      ctx.cam.set(K.FRAMES.wallFace(0.15 * u));
      const P = K.P(ctx); ctx.add(P.sparks.root);
      P.cards9.forEach((c, i) => {
        ctx.add(c.root); const n = 9 - i; cardPos(c, i);
        const s = K.span(ctx, `l26_card${n}`, 0.2);
        c.flip(ease.outBack(s));
        c.root.scale.setScalar(CARD_S * (1 + 0.08 * Math.sin(Math.PI * s)));
        c.root.position.x -= 0.5 * Math.sin(Math.PI * s);
        if (n === 1) c.glow(2.4 * K.span(ctx, 'l26_card1', 0.3) * (0.85 + 0.15 * Math.sin(ctx.t * 8)), '#ffd27a');
      });
      gridLights(ctx, K.span(ctx, 'l26_card1', 0.3));
      const c1 = P.cards9[8].root.position.clone().add(V(-0.3, 0, 0));
      clearP(P.sparks); sparkBurst(P.sparks, c1, K.since(ctx, 'l26_card1') - 0.12, { speed: 3.4, up: 2.2, life: 0.7, seed: 51, g: 3 });
      ctx.fx.draw((g) => topShade(g, 420, 0.3));
    } },
  // ── L27 — pulse wave 1 → 9; BEST CHANGE? COMMENT 1 TO 9; comment icon + arrow
  { name: 'B14 L27 comment', start: 'b30', ...S,
    update(ctx, lt, u) {
      ctx.cam.set(K.FRAMES.wallFace(0.15 + 0.1 * u));
      const P = K.P(ctx);
      P.cards9.forEach((c, i) => {
        ctx.add(c.root); const n = 9 - i; cardPos(c, i); c.flip(1);
        const pk = Math.max(0, 1 - Math.abs(K.since(ctx, 'l27_pulse') - (n - 1) * 0.085 - 0.08) / 0.15);
        c.root.scale.setScalar(CARD_S * (1 + 0.07 * pk)); c.root.position.x -= 0.6 * pk;
        if (n === 1) c.glow(2.4 * (0.85 + 0.15 * Math.sin(ctx.t * 8)), '#ffd27a'); else c.glow(pk, '#ffe9a8');
      });
      gridLights(ctx, 1);
      ctx.fx.draw((g) => {
        topShade(g, 420, 0.35);
        HUD.banner(g, { text: 'BEST CHANGE? COMMENT 1 TO 9', y: 172, size: 54, k: K.span(ctx, 'l27_text', 0.25) });
        HUD.commentIcon(g, { x: 190, y: 1420, k: K.span(ctx, 'l27_icon', 0.3), t: ctx.t });
      });
    } },
  // ── L27 loop — last 8 frames: whip up off the wall to the night sky, the comet already falling, settle on impactWide;
  //    the comet hits on l27_cut (the last frame → frame 0 is the impact instant, so the video loops)
  { name: 'B15 L27 loop whip', start: 'l27_whip', ...S, hud: { chip: false, pips: false, tab: false },
    update(ctx) {
      const w = K.span(ctx, 'l27_whip', 'l27_cut', ctx.t, 'inOutCubic');
      const iw = K.FRAMES.impactWide(0), wf = K.FRAMES.wallFace(0.25);
      const from = K.rayPoint(iw, 0.52, -0.05, 150), t0 = K.tm(ctx, 'l27_whip') - 0.4, t1 = K.tm(ctx, 'l27_cut');
      const headMid = K.cometPos(from, PL.impact, (lerp(K.tm(ctx, 'l27_whip'), t1, 0.5) - t0) / (t1 - t0));
      const mid = { pos: wf.pos.clone().add(V(-14, 26, 6)), look: headMid, fov: 52 };
      const f = K.camPath(null, [wf, mid, iw], w, false);
      ctx.cam.set(f); K.clip(ctx, 0.5, 4000);
      const P = K.P(ctx); ctx.add(P.comet.root);
      K.cometFall(ctx, P.comet, { from, to: PL.impact, t0, t1, camPos: f.pos });
      const sk = Math.sin(Math.PI * w);
      ctx.fx.draw((g) => vSmear(g, sk, w < 0.5 ? 1 : -1));
    } },
];

/** shrink a comet's head sprites + light (close-up use) */
function tameComet(Cm, s) { for (const ch of Cm.root.children) if (ch.isSprite) ch.scale.multiplyScalar(s); Cm.light.intensity *= s; }
/** H2 shot: no subject light */
function lightOnNone(ctx) { lightOn(ctx, null); }

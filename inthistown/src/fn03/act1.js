/*
 * src/fn03/act1.js — HOOK + D TIER + C TIER + B TIER + A TIER up to H2: script lines L01–L15 + H1, H2 (beats b01–b17),
 * t 0 … l16_pin (31.334). Built from each line's 'Screen' notes (episodes/fn03_spots/script.md §3).
 * The tier board, name cards, slams, reason plates, sub-lines, map note, chip, tab, last-pick tile and the 14 pins +
 * stand-up icons are AUTOMATIC (kit.hudAuto / kit.world) — not redrawn here. Shot graphics stay out of the caption band
 * (y 1037–1267), the bottom 18 % (y > 1574) and the right 12 % (x > 950); pin + icon + prop sit in the stage zone y 810–1030.
 *
 *   A01 L01–L02 b01–b02  tableWide, 6 % push over L01; a rumble that grows with every L02 shake (board / title / LAST PICK = auto)
 *   A02 H1      b03      tableWide + HUSS, a slow push while the pins land (cards dive onto the pins = auto)
 *   A03 L03     b04      tier beat D: tableWide settle + drum-hit jolt
 *   A04 L04     b05      spot 0 Ruins Reef: the arch stands in the water, a turquoise ring spreads round it on the sea, one lonely
 *                        chest on the sand (lid flaps once on l04_lid), sand blowing past
 *   A05 L05     b06      spot 1 Ripe Retreat (fast): the shed, 2 chests pop in front of it
 *   A06 L06     b07      tier beat C
 *   A07 L07     b08      spot 2 Signal Summit: 3 dishes pop one after another and turn (blinking red lights), fine snow drifts;
 *                        on "way up north" (l07_pullback) the camera pulls back 25 % and rises: the pin alone on the north ridge
 *   A08 L08     b09      spot 3 Burdies: box shop + flat canopy, person at the pump; FREE tag; the rift opens over the forecourt
 *                        and pulls the person straight up into it
 *   A09 L09     b10      tier beat B
 *   A10 L10     b11      spot 4 Bluebell Bluffs: blue flower carpet spreads from the pin; the vault door rises out of the field on
 *                        l10_door (shut), a line of light runs round its edge once (l10_glint)
 *   A11 L11     b12      spot 5 Flaming Fields: red rows, silo with the chili on its roof + a flickering flame; the guard slams up
 *                        in front of the silo on l11_boss (ground shake, dust, BOSS tag)
 *   A12 L12     b13      spot 6 Slurp Station: 3 barrels pop, the person steps out from behind them, FREE HIRE tag, lobs the bomb
 *                        in a high arc onto empty ground → star burst + dust; nobody is hit
 *   A13 L13     b14      tier beat A (the red "?" tile pulse = auto)
 *   A14 L14–H2  b15–b17  sharkHero: the shark on the beach (pin on the sand at its side), jaws grind open, 2 gold chests glow inside,
 *                        the person tiptoes up; L15 push 10 %, it reaches, the jaw twitches; H2 the jaws snap shut, the person has
 *                        jumped back and lands sweating in a puff of sand, punch-in + HUSS; then the card slams (auto)
 */
import * as K from './kit.js';

const { V, HUD, MAP, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const pin = K.pinPos;
const gy = (x, z) => Math.max(K.heightAt(x, z), MAP.SEA_Y);
const TAU = Math.PI * 2;
const DBG = typeof location !== 'undefined' && new URLSearchParams(location.search).get('dbg') === '1';
/** stageCam yaw (the default offset (−13, 15, 24)): camera-right and toward-camera unit vectors on the ground */
const RIGHT = V(24, 0, 13).normalize(), TOWARD = V(-13, 0, 24).normalize();
const FACE_Y = Math.atan2(-13, 24);   // a prop's local +Z turned to the stageCam

/** standard spot-beat camera: stageCam on spot i with the 0.18 s whip on lNN_pin and the 6 % push over the line */
function spotCam(ctx, i, o = {}) {
  const T = K.spotT(ctx, i);
  const f = K.stage(ctx, i, K.span(ctx, T.pin, T.slam, ctx.t), o);
  K.whipIn(ctx, { at: T.pin, dur: 0.18, angle: 0.5 });
  return f;
}
/** a ground point near pin i: right / toward metres in the camera-right / camera-toward directions of the default stageCam */
function near(i, right = 0, toward = 0, up = 0) {
  const q = pin(i).clone().addScaledVector(RIGHT, right).addScaledVector(TOWARD, toward); q.y = gy(q.x, q.z) + up; return q;
}
/** a decaying jolt (drum hits, slams): k at anchor a, gone after dur */
const jolt = (ctx, a, k = 0.25, dur = 0.25, t = ctx.t) => { const d = K.since(ctx, a, t); return d >= 0 && d < dur ? k * (1 - d / dur) : 0; };
/** a tag pill centred over projected handle h (dy px above it), kept inside x 40…950 */
function tag(ctx, h, text, at, kind = 'tick', dy = -96, t = ctx.t) {
  const k = K.span(ctx, at, 0.18, t);
  if (k <= 0) return;
  ctx.fx.draw((g) => {
    if (!h.vis) return;
    g.save(); g.font = '900 34px "ITT Nunito"'; const w = g.measureText(text).width + (kind === 'tick' ? 87 : 48); g.restore();
    const y = clamp(h.y + dy, 820, 1037 - 60);
    HUD.tagPill(g, { text, x: clamp(h.x - w / 2, 40, 950 - w), y, k, kind });
  });
}
/** a ring of dust: particles [from, from + n) of P round c (k 0..1) */
function ring(P, from, n, c, k, { radius = 2.4, rise = 1.2, seed = 3, size = 1 } = {}) {
  const r = K.rng(seed);
  for (let q = 0; q < n; q++) {
    const a = q / n * TAU + r() * 0.4, sp = 0.6 + r() * 0.6, up = r();
    const kk = ease.outCubic(clamp(k * (0.8 + 0.4 * sp), 0, 1)), R = radius * kk * sp;
    const al = k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * clamp(k, 0, 1)) * (0.45 + 0.5 * r());
    P.set(from + q, c.x + Math.cos(a) * R, c.y + 0.15 + rise * kk * up, c.z + Math.sin(a) * R, al, size * (0.8 + 2 * kk));
  }
}
/** a small 2D flame (base at x, y; s = height px) */
function flame2D(g, x, y, s, t, k = 1) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1); g.translate(x, y);
  const fl = 1 + 0.12 * Math.sin(t * 31) + 0.08 * Math.sin(t * 47 + 1), sw = 0.08 * Math.sin(t * 23);
  g.globalCompositeOperation = 'lighter';
  const gl = g.createRadialGradient(0, -s * 0.4, 0, 0, -s * 0.4, s * 1.1); gl.addColorStop(0, 'rgba(255,170,60,0.55)'); gl.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = gl; g.fillRect(-s * 1.2, -s * 1.6, s * 2.4, s * 2.2);
  g.globalCompositeOperation = 'source-over';
  const shape = (h, w, col) => { g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-w, -h * 0.25, -w * 0.6, -h * 0.7, sw * h, -h); g.bezierCurveTo(w * 0.6, -h * 0.7, w, -h * 0.25, 0, 0); g.fillStyle = col; g.fill(); };
  shape(s * fl, s * 0.42, '#ff5a1f'); shape(s * 0.7 * fl, s * 0.28, '#ffb02e'); shape(s * 0.38 * fl, s * 0.15, '#fff1b0');
  g.restore();
}

export const shots = [
  // ── HOOK ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
  { name: 'A01 L01–L02 hook', start: 0, ...S,
    update(ctx) {
      // L01: a real 13 % push with a slight orbit (frame 0 = u 0 = the loop frames)
      const u = K.span(ctx, 'b01', 'b02', ctx.t, 'inOutSine');
      K.frame(ctx, 'tableWide', u, { push: 0.13, yaw: 0.07 * u });
      // L02: the diorama rumbles a little harder on every shake of the LAST PICK card
      let k = 0; for (let n = 1; n <= 6; n++) k = Math.max(k, jolt(ctx, `l02_shake${n}`, 0.05 + 0.035 * n, 0.2));
      k = Math.max(k, jolt(ctx, 'l02_spin', 0.3, 0.3));
      K.tremble(ctx, k);
    } },
  { name: 'A02 H1 huss', start: 'h1_hit-0.15', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b03');
      // eases back out of the L01 push so all 14 landing pins fit (13 % → 9 %, the orbit unwinds)
      const v = K.span(ctx, 'h1_hit-0.15', 'b04', h.t, 'outCubic');
      K.frame(ctx, 'tableWide', 1, { push: lerp(0.13, 0.09, v), yaw: lerp(0.07, 0.02, v) });
    } },
  // ── D TIER ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  { name: 'A03 L03 D tier', start: 'b04-0.12', ...S,
    update(ctx, lt, u) { const e = ease.inOutSine(u); K.frame(ctx, 'tableWide', 1.5 - 0.7 * e, { yaw: 0.02 * (1 - e) }); K.tremble(ctx, jolt(ctx, 'l03_tier', 0.22)); } },
  { name: 'A04 L04 Ruins Reef', start: 'l04_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), T = K.spotT(ctx, 0); spotCam(ctx, 0);
      // the broken arch stands in the water on the sea side of the pin, a turquoise ring spreads round it on the sea
      const ic = near(0, -2.9, 0.4); ic.y = MAP.SEA_Y;
      P.icons[0].side = 0; P.icons[0].root.position.copy(ic);
      ctx.add(P.glowRing.root);
      const gr = K.span(ctx, T.icon, 0.9, ctx.t, 'outCubic');
      P.glowRing.set(ic, lerp(0.8, 3.3, gr) + 0.1 * Math.sin(ctx.t * 2.2), K.span(ctx, T.icon, 0.3) * 0.42, ctx.t);
      P.glowRing.root.position.y = MAP.SEA_Y + 0.4;
      P.glowRing.root.children[0].material.opacity = 0.8;   // the ring material is built with opacity 0 and set() never raises it
      // one single chest on the sand, nothing else; its lid flaps once in the wind
      const c = P.chests[0]; ctx.add(c.root); c.root.position.copy(near(0, 3.6, 2.4)); c.root.rotation.y = FACE_Y - 0.35;   // 1.5×, in front
      c.root.scale.setScalar(1.3 * K.popK(ctx, K.tm(ctx, 'l04_icon') + 0.15, 0.3));
      const lid = K.since(ctx, 'l04_lid'); c.set({ lid: lid > 0 && lid < 0.55 ? 0.32 * Math.sin(Math.PI * lid / 0.55) : 0, t: ctx.t });
      // a lonely wind: sand grains blowing past along the beach
      ctx.add(P.dust.root); const r = K.rng(41), b0 = near(0, 0, 1.0);
      for (let q = 0; q < 40; q++) {
        const ph = r(), sp = 0.35 + r() * 0.3, f = (ctx.t * sp + ph) % 1, off = (r() - 0.5) * 7, h = 0.15 + r() * 1.4;
        const p = b0.clone().addScaledVector(RIGHT, lerp(-9, 9, f)).addScaledVector(TOWARD, off);
        P.dust.set(q, p.x, gy(p.x, p.z) + h + 0.3 * Math.sin(ctx.t * 3 + q), p.z, 0.32 * Math.sin(Math.PI * f), 0.45);
      }
      P.dust.commit();
    } },
  { name: 'A05 L05 Ripe Retreat', start: 'l05_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), T = K.spotT(ctx, 1); spotCam(ctx, 1);
      // the plain shed (auto icon) with 2 chests in front of it
      [[-1.0, 2.5], [1.2, 2.9]].forEach(([r, b], j) => {   // 1.45×, in front of it
        const c = P.chests[j]; ctx.add(c.root); c.root.position.copy(near(1, K.ICON_SIDE + r, b)); c.root.rotation.y = FACE_Y + (j ? -0.3 : 0.25);
        c.root.scale.setScalar(1.05 * K.popK(ctx, T.icon + 0.1 + 0.09 * j, 0.25)); c.set({ t: ctx.t });
      });
    } },
  // ── C TIER ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  { name: 'A06 L06 C tier', start: 'b07-0.12', ...S,
    update(ctx, lt, u) { K.frame(ctx, 'tableWide', 1.2 - 0.5 * ease.inOutSine(u)); K.tremble(ctx, jolt(ctx, 'l06_tier', 0.24)); } },
  { name: 'A07 L07 Signal Summit', start: 'l07_pin', ...S, post: { exposure: 0.8, grade: { contrast: 1.16 } },
    update(ctx) {
      // "way up north": a real pull-back (0.5 s, ~25 % wider + rising) before the card leaves on l07_lift
      const P = K.P(ctx), pb = K.span(ctx, 'l07_pullback', 0.5, ctx.t, 'inOutCubic');
      spotCam(ctx, 2, { dist: 1.3 * (1 + 0.42 * pb), up: 7 * pb });
      // 3 slate dishes (dark lip) on the slope in FRONT of the pin, clear of the name card (tops below y 810), one after
      // another, turning, each with a blinking red light; the cool blue-grey icon stands right of the pin (auto)
      const DP = [[-4.4, 2.3, 1.1, -1.1], [-1.9, 3.0, 1.0, -0.9], [4.7, 2.4, 1.1, 1.0]];   // right, toward, scale, yaw (3/4 profile)
      ['l07_dish1', 'l07_dish2', 'l07_dish3'].forEach((a, j) => {
        const d = P.dishes[j]; ctx.add(d.root); d.root.position.copy(near(2, DP[j][0], DP[j][1]));
        // yaw 2.65 turns the bowl to the lens; each sweeps slowly round
        d.root.scale.setScalar(DP[j][2]); d.set({ k: K.span(ctx, a, 0.28), yaw: 2.65 + DP[j][3] + 0.3 * Math.sin(ctx.t * 0.8 + j * 2.1), t: ctx.t + j * 0.37 });
      });
      // fine snow drifting across the stage zone
      ctx.add(P.snow.root); const c = pin(2), r = K.rng(7), sk = K.span(ctx, 'l07_snow', 0.6);
      for (let q = 0; q < 180; q++) {
        const x0 = r() * 26 - 13, z0 = r() * 14 - 9, sp = 0.18 + r() * 0.15, f = (ctx.t * sp + r()) % 1;
        const p = c.clone().addScaledVector(RIGHT, x0 + lerp(-4, 4, f)).addScaledVector(TOWARD, z0);
        P.snow.set(q, p.x, c.y + 9 * (1 - f) + 0.3 * Math.sin(ctx.t * 2 + q), p.z, sk * Math.min(1, 4 * Math.sin(Math.PI * f)), 0.42 + 0.22 * r());
      }
      P.snow.commit();
    } },
  { name: 'A08 L08 Burdies', start: 'l08_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), T = K.spotT(ctx, 3), t = ctx.t; spotCam(ctx, 3);
      // the plain box shop + flat canopy far left (no sign, no logo); the fuel pump (auto icon) stands on the forecourt LEFT
      // of the pin, so the right half of the stage is free for the person + the rift
      ctx.add(P.gas.root); P.gas.root.position.copy(near(3, -5.2, -1.6)); P.gas.root.rotation.y = FACE_Y + 0.25; P.gas.root.scale.setScalar(1.1); P.gas.set({ k: K.span(ctx, T.icon, 0.3) });
      { const ic = P.icons[3]; ic.side = 0; if (ic.root.visible) ic.root.position.copy(near(3, -2.7, 1.4)); }
      // a person right of the pin; on "free" the rift opens 3.4 m over it and pulls it straight up in 0.3 s (a violet streak)
      const pp = near(3, 2.9, 2.0), pr = P.persons[0];
      const tO = K.tm(ctx, 'l08_free') - 0.22, t0 = K.tm(ctx, 'l08_free') + 0.02, t1 = t0 + 0.3;
      const RY = 3.4, RS = 0.6;
      const pull = clamp((t - t0) / (t1 - t0), 0, 1), up = ease.inCubic(pull), gone = t >= t1;
      ctx.add(pr.root); pr.root.position.copy(pp).add(V(0, (RY - 0.9) * up, 0)); pr.setPop(gone ? 0 : K.popK(ctx, 'l08_person'));
      pr.root.scale.setScalar(1.65 * (1 - 0.6 * up)); pr.face(K.FRAMES.stageCam(0, { spot: 3 }).pos);
      ctx.add(P.rift.root); P.rift.root.position.copy(pp).add(V(0, RY - P.rift.y * RS, 0)); P.rift.root.rotation.y = FACE_Y; P.rift.root.scale.setScalar(RS);
      const gulp = pull > 0.85 && t < t1 + 0.25 ? 0.12 * Math.sin(Math.PI * clamp((t - t0 - 0.25) / 0.3, 0, 1)) : 0;
      P.rift.set({ k: K.span(ctx, tO, 0.2) * (1 + 0.05 * Math.sin(t * 7) + gulp), t, tilt: 0.75 });
      K.shotLight(ctx, 1, pp.clone().add(V(0, RY - 0.6, 0.6)), { color: '#7a5cff', intensity: 14 * K.span(ctx, tO, 0.2), distance: 9 });
      // the streak: from where the person stood up to where it is now (fades 0.15 s after it's gone)
      if (t >= t0 && t < t1 + 0.15) {
        const hb = K.project(ctx, pp.clone().add(V(0, 0.2, 0))), hc = K.project(ctx, pr.root.position.clone().add(V(0, 1.65 * (1 - 0.6 * up) * 0.5, 0)));
        const fade = t < t1 ? 1 : 1 - (t - t1) / 0.15;
        ctx.fx.draw((g) => {
          if (!hb.vis || !hc.vis) return;
          const y0 = Math.min(hb.y, hc.y), y1 = hb.y, w = 34;
          g.save(); g.globalAlpha = fade; g.globalCompositeOperation = 'lighter';
          const grd = g.createLinearGradient(0, y0, 0, y1); grd.addColorStop(0, 'rgba(190,170,255,0.95)'); grd.addColorStop(1, 'rgba(120,90,255,0)');
          g.fillStyle = grd; g.shadowColor = '#8f78ff'; g.shadowBlur = 22; HUD.rr(g, hc.x - w / 2, y0, w, Math.max(4, y1 - y0), w / 2); g.fill();
          g.restore();
        });
      }
      // FREE: a tick pill to the right of the person (not on the swirl)
      const hf = K.project(ctx, pp.clone().add(V(0, 1.2, 0))), fk = K.span(ctx, 'l08_free', 0.18);
      if (fk > 0) ctx.fx.draw((g) => { if (hf.vis) HUD.tagPill(g, { text: 'FREE', x: clamp(hf.x + 62, 40, 950 - 180), y: clamp(hf.y - 30, 830, 975), k: fk, kind: 'tick' }); });
    } },
  // ── B TIER ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  { name: 'A09 L09 B tier', start: 'b10-0.12', ...S,
    update(ctx, lt, u) { K.frame(ctx, 'tableWide', 1.2 - 0.5 * ease.inOutSine(u)); K.tremble(ctx, jolt(ctx, 'l09_tier', 0.26)); } },
  { name: 'A10 L10 Bluebell Bluffs', start: 'l10_pin', ...S,
    update(ctx) {
      const P = K.P(ctx); spotCam(ctx, 4);
      // a carpet of swaying blue dots spreads out from the pin
      const fc = near(4, 0.4, -1.9);
      ctx.add(P.flowersBlue.root); P.flowersBlue.headM.emissiveIntensity = 0.1;
      P.flowersBlue.set({ center: [fc.x, fc.z], radius: 5.6, k: K.span(ctx, 'l10_flowers', 0.9, ctx.t, 'outCubic'), t: ctx.t });
      // on "vault": the vault door in its mound rises out of the field at its edge, shut
      const v = P.vaults[0]; ctx.add(v.root); const vp = near(4, -4.0, -1.2), rise = K.span(ctx, 'l10_door', 0.4, ctx.t, 'outBack'), SC = 0.68;   // 1.3×
      v.root.position.copy(vp).add(V(0, -3.0 * (1 - rise), 0)); v.root.rotation.y = FACE_Y + 0.35; v.root.scale.setScalar(SC);
      const gl = K.since(ctx, 'l10_glint'); v.set({ open: 0, glow: gl > 0 && gl < 0.6 ? 0.35 * Math.sin(Math.PI * gl / 0.6) : 0 });
      K.tremble(ctx, jolt(ctx, 'l10_door', 0.2, 0.3));
      // a thin line of light runs round its edge once
      if (gl > 0 && gl < 0.75) {
        v.root.updateMatrixWorld(true);
        const cen = v.root.localToWorld(V(0, 1.35, 2.0)), edge = v.root.localToWorld(V(1.3, 1.35, 2.0)), top = v.root.localToWorld(V(0, 2.65, 2.0));
        const hc = K.project(ctx, cen), he = K.project(ctx, edge), ht = K.project(ctx, top), u = clamp(gl / 0.55, 0, 1);
        ctx.fx.draw((g) => {
          if (!hc.vis) return;
          const rx = Math.hypot(he.x - hc.x, he.y - hc.y), ry = Math.hypot(ht.x - hc.x, ht.y - hc.y), a0 = -Math.PI / 2, a1 = a0 + TAU * ease.inOutSine(u);
          g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
          g.globalAlpha = gl < 0.55 ? 1 : 1 - (gl - 0.55) / 0.2;
          g.strokeStyle = 'rgba(255,214,140,0.9)'; g.lineWidth = 5; g.shadowColor = '#ffcf7a'; g.shadowBlur = 16;
          g.beginPath(); g.ellipse(hc.x, hc.y, rx, ry, Math.atan2(he.y - hc.y, he.x - hc.x), Math.max(a0, a1 - 2.2), a1); g.stroke();
          const hx = hc.x + Math.cos(a1) * rx, hy = hc.y + Math.sin(a1) * ry; g.fillStyle = '#fff6dc'; g.beginPath(); g.arc(hx, hy, 6, 0, TAU); g.fill();
          g.restore();
        });
      }
    } },
  { name: 'A11 L11 Flaming Fields', start: 'l11_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), f = spotCam(ctx, 5);
      // rows of red dots run across the field
      const fc = near(5, -1.6, -2.6);
      ctx.add(P.flowersRed.root); P.flowersRed.headM.emissiveIntensity = 0.05; P.flowersRed.set({ center: [fc.x, fc.z], radius: 4.6, k: K.span(ctx, 'l11_icon', 0.9, ctx.t, 'outCubic'), t: ctx.t, rows: true, yaw: -FACE_Y + Math.PI / 2 });
      // the silo with the chili cut-out standing on its roof, a small flame flickering at the chili's tip
      // (silo in the front-right of the stage, so the 1.5× chili's top stays below the name card: y ≥ 830)
      const SC = 0.36, CS = 0.72, sp = near(5, 3.9, 4.6); ctx.add(P.silo.root); P.silo.root.position.copy(sp); P.silo.root.scale.setScalar(SC); P.silo.set({ k: K.span(ctx, 'l11_silo', 0.3) });
      const ch = P.icons[5], roof = sp.clone().add(V(0, 4.6 * SC * K.span(ctx, 'l11_silo', 0.3, ctx.t, 'outBack') - 0.28, 0)); ch.side = 0; ch.root.position.copy(roof); ch.root.scale.setScalar(CS);
      // the flame flickers at the chili's own flame tip (lower right of the cut-out: 0.35 w right, 0.21 h up)
      const CH = 3.6 * CS, tip = K.project(ctx, roof.clone().addScaledVector(RIGHT, 0.35 * CH).add(V(0, 0.24 * CH, 0))), fk = K.span(ctx, 'l11_flame', 0.25);
      ctx.fx.draw((g) => { if (tip.vis && tip.y > 820) flame2D(g, tip.x, tip.y + 6, 34, ctx.t, fk); });
      // on "boss" the guard slams up in front of the silo with a ground shake
      const gp = near(5, 1.0, 2.4), gd = P.guard; ctx.add(gd.root); gd.root.position.copy(gp); gd.root.scale.setScalar(1.3); gd.setPop(K.popK(ctx, 'l11_boss', 0.14)); gd.face(f.pos);
      K.tremble(ctx, jolt(ctx, 'l11_boss', 0.55, 0.32));
      ctx.add(P.dust.root); ring(P.dust, 0, 40, gp, K.span(ctx, 'l11_boss', 0.6), { radius: 2.4, rise: 0.7, seed: 5, size: 0.4 }); P.dust.commit();
      tag(ctx, K.project(ctx, gp.clone().add(V(0, 3.5, 0))), 'BOSS', 'l11_boss', 'plain', -64);
    } },
  { name: 'A12 L12 Slurp Station', start: 'l12_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), f = spotCam(ctx, 6);
      // 3 barrel cut-outs, each with a blue drop
      const BP = [[-4.6, -0.2], [-3.1, -0.7], [-1.8, 0.0]];   // 1.35×, a little in front
      P.barrels.forEach((b, j) => { ctx.add(b.root); b.root.position.copy(near(6, BP[j][0], BP[j][1])); b.root.scale.setScalar(1.6); b.setPop(K.popK(ctx, K.tm(ctx, 'l12_barrels') + 0.08 * j)); b.face(f.pos); });
      // a person steps out from behind them
      const so = ease.inOutCubic(K.span(ctx, 'l12_person', 0.45)), pp = near(6, lerp(-3.0, -1.2, so), lerp(-1.6, 1.9, so));
      const pr = P.persons[0]; ctx.add(pr.root); pr.root.position.copy(pp).add(V(0, 0.12 * Math.abs(Math.sin(so * Math.PI * 3)), 0));
      pr.root.scale.setScalar(1.6); pr.setPop(K.since(ctx, 'l12_person') >= 0 ? 1 : 0); pr.face(f.pos);
      tag(ctx, K.project(ctx, pp.clone().add(V(0, 2.7, 0))), 'FREE HIRE', 'l12_free', 'tick', -70);
      // on "explosives" it lobs the bomb in a high arc onto empty ground: a star-shaped puff, nobody hit
      const tb = K.tm(ctx, 'l12_bomb'), tu = K.tm(ctx, 'l12_burst'), u = clamp((ctx.t - tb) / (tu - tb), 0, 1), land = near(6, -4.4, 3.4);
      pr.root.rotation.z = ctx.t >= tb ? 0.35 * Math.sin(Math.PI * clamp((ctx.t - tb) / 0.3, 0, 1)) : 0;
      if (ctx.t >= tb && ctx.t < tu) {
        const bp = pp.clone().add(V(0, 1.6, 0)).lerp(land, u).add(V(0, 2.6 * Math.sin(Math.PI * u), 0));
        ctx.add(P.bomb.root); P.bomb.root.position.copy(bp); P.bomb.root.scale.setScalar(1.5); P.bomb.face(f.pos); P.bomb.root.rotation.z = u * 7;
      }
      const bk = K.since(ctx, 'l12_burst');
      if (bk >= 0 && bk < 0.7) { ctx.add(P.burst.root); P.burst.root.position.copy(land); P.burst.setPop(1); P.burst.root.scale.setScalar(ease.outBack(clamp(bk / 0.18, 0, 1)) * (1 - smooth((bk - 0.4) / 0.3)) * 1.15 + 0.001); P.burst.face(f.pos); }
      K.shotLight(ctx, 0, land.clone().add(V(0, 1.6, 0)), { color: '#ffc23a', intensity: 40 * (bk >= 0 ? Math.exp(-bk / 0.18) : 0), distance: 14 });
      K.tremble(ctx, jolt(ctx, 'l12_burst', 0.35, 0.3));
      ctx.add(P.dust.root); ring(P.dust, 0, 50, land, clamp(bk / 0.7, 0, 1), { radius: 3.0, rise: 1.4, seed: 8, size: 0.45 }); P.dust.commit();
    } },
  // ── A TIER ───────────────────────────────────────────────────────────────────────────────────────────────────────────
  { name: 'A13 L13 A tier', start: 'b14-0.12', ...S,
    update(ctx, lt, u) { K.frame(ctx, 'tableWide', 1.2 - 0.5 * ease.inOutSine(u)); K.tremble(ctx, jolt(ctx, 'l13_tier', 0.28)); } },
  { name: 'A14 L14–H2 Biters Bay', start: 'l14_pin', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b17'), t = h.t, P = K.P(ctx);
      // the shark sits on the beach just camera-left of the pin, so the pin (and its "A" after the slam) stands on the sand beside it
      const sp = pin(7), D = V(-1.23, 0, -3.28), shp = sp.clone().add(D); shp.y = gy(shp.x, shp.z);
      // sharkHero 25 % wider (u −2.5) and framed 1.2 m higher so the beach line sits above the captions; L15 push 10 %
      const push = K.span(ctx, 'l15_push', 0.6, t, 'inOutSine') + 0.6 * K.span(ctx, 'h2_hit', 0.25, t, 'outCubic');
      const f = K.frame(ctx, 'sharkHero', -1.0 + push, { offset: D.clone().multiplyScalar(0.73).add(V(0, 0.0, 0)) });   // ~15 % closer than round 1 (u −2.5 → −1): the shut shark fills ~55 % of the width
      // the pin stands on the sand beside the shark; after the slam (warped time) its head flips to the orange "A" quickly
      const T7 = K.spotT(ctx, 7), ds = t - T7.slam;
      if (ds >= 0) P.pins.set(7, { k: 1, face: 'tier', prev: 'icon', flip: clamp(ds / 0.07, 0, 1), pulse: Math.max(0, 1 - ds / 0.3) });
      P.pins.pins[7].st.lift = 1.0;
      K.whipIn(ctx, { at: 'l14_pin', dur: 0.18, angle: 0.5 });
      P.icons[7].setPop(0);   // the shark itself is the stand-up here
      const sh = P.shark; ctx.add(sh.root); sh.root.position.copy(shp); sh.root.rotation.y = -Math.PI / 2;
      // the jaws grind open over the line (with a mechanical judder), gape; L15 the upper jaw twitches; H2 they snap shut
      const tO = K.tm(ctx, 'l14_open'), tT = K.tm(ctx, 'l14_tiptoe'), tH = K.tm(ctx, 'h2_hit');
      const og = clamp((t - tO) / (tT + 0.3 - tO), 0, 1), open = ease.inOutCubic(og) + (og > 0 && og < 1 ? 0.04 * Math.sin(t * 46) : 0), snap = clamp((t - tH) / 0.07, 0, 1);
      const tw = K.since(ctx, 'l15_twitch', t);
      sh.set({ open: open * (1 - snap) * 1.05, twitch: tw > 0 && tw < 0.16 ? -0.13 * Math.sin(Math.PI * tw / 0.16) : 0 });
      sh.root.position.y += snap > 0 && snap < 1 ? 0 : (t > tH && t < tH + 0.25 ? -0.08 * Math.sin(Math.PI * (t - tH) / 0.25) : 0);
      // 2 gold chests glow deep inside the mouth
      [0, 1].forEach((j) => { const c = P.chests[j]; ctx.add(c.root); c.root.position.copy(sh.root.localToWorld(sh.mouth.clone().add(V(j ? 0.6 : -0.6, 0, j ? -1.5 : -0.5)))); c.root.rotation.y = -Math.PI / 2 + (j ? 0.2 : -0.15); c.root.scale.setScalar(0.62); c.set({ glow: 0.55 * K.span(ctx, 'l14_chests', 0.4, t) * (t < tH ? 1 : 0.4), t }); });
      K.shotLight(ctx, 0, sh.root.localToWorld(sh.mouth.clone().add(V(0, 1.2, 1.5))), { color: '#ffc861', intensity: 18 * K.span(ctx, 'l14_chests', 0.4, t) * (t < tH ? 1 : 0.2), distance: 9 });
      // a person tiptoes up the beach toward the mouth, L15 leans in and reaches; H2 it has jumped back and lands sweating
      // (it comes in from the left edge along the waterline, to the left corner of the mouth, clear of the centred captions)
      const p0 = shp.clone().add(V(-1.3, 0, 3.5)), p1 = shp.clone().add(V(-2.9, 0, 2.05)), pB = shp.clone().add(V(-1.5, 0, 4.0));   // from the pin side (right) to the mouth's right corner
      if (DBG) { const hs = [p0, p1, pB].map((q) => K.project(ctx, q)); ctx.fx.draw((g) => { g.fillStyle = '#ff0'; for (const h of hs) { g.beginPath(); g.arc(h.x, h.y, 10, 0, 7); g.fill(); } }); }
      const walk = K.span(ctx, 'l14_tiptoe', 'l15_reach', t, 'inOutSine'), back = K.span(ctx, tH - 0.03, 0.34, t), after = t >= tH - 0.03;
      const pp = (after ? p1.clone().lerp(pB, ease.outCubic(back)) : p0.clone().lerp(p1, walk));
      pp.y = gy(pp.x, pp.z) + (after ? 1.5 * Math.sin(Math.PI * back) : 0.18 * Math.abs(Math.sin(walk * Math.PI * 7)));
      const pr = after ? P.sweat : P.persons[0]; ctx.add(pr.root); pr.root.position.copy(pp); pr.root.scale.setScalar(1.5);
      pr.setPop(K.popK(ctx, 'l14_tiptoe', 0.25, t)); pr.face(f.pos);
      const reach = K.span(ctx, 'l15_reach', 0.3, t, 'outCubic');
      pr.root.rotation.z = after ? 0.3 * Math.sin(Math.PI * back) : -0.32 * reach + 0.06 * Math.sin(walk * Math.PI * 7);
      // sand kicks up where it lands, and under the snapping snout
      ctx.add(P.dust.root);
      ring(P.dust, 0, 45, pB, clamp((t - tH - 0.3) / 0.6, 0, 1), { radius: 1.8, rise: 0.6, seed: 4, size: 0.3 });
      ring(P.dust, 45, 45, shp.clone().add(V(-3.6, 0, 0)), clamp((t - tH) / 0.6, 0, 1), { radius: 3.0, rise: 1.0, seed: 9, size: 0.38 });
      P.dust.commit();
      K.tremble(ctx, jolt(ctx, tH, 0.45, 0.3, t));
    } },
];

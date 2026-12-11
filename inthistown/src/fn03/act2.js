/*
 * src/fn03/act2.js — rest of A TIER + S TIER + THE LAST PICK + ENDING: script lines L16–L27 + H3 (beats b18–b30),
 * t l16_pin (31.334) … end (59.245). API: kit.js header (K.*), hud.js (K.HUD), objects.js (K.O), props.js.
 * The tier board (incl. the whole Hungry Heights card journey L22 → H3, the FINAL board, the footer and the 6-frame loop),
 * reason plates, sub-lines, chip, tab, last-pick tile and the pins + stand-up icons are AUTOMATIC (kit) — not redrawn here.
 * Shot graphics stay out of the caption band (y 1037–1267), the bottom 18 % (y > 1574) and the right 12 % (x > 950).
 *
 *   B01 L16     b18      spot 8 Weeping Waters: the 6 m stone face rises slowly left of the pin, one tear rolls down its
 *                        cheek and drops into the glowing pool at its foot (ripple); FREE HIRE tag on "free"; healer + plain
 *                        person pop on "healer", green "+" bits float up from the plain one
 *   B02 L17     b19      Wallside Watch on a wallStage variant (icon parked in front of the town): the wall climbs out of the top behind the board, lamps flare
 *                        left → right on "wall"; the shut vault in its mound outside town gets its line of light on "vault";
 *                        WALLY'S REPAIRS label on the box hut north of the town
 *   B03 L18     b20      spot 10 Peely's Point (higher stageCam over the NW town): banana sign pops up over the roofs; guard
 *                        slams up in the square + BOSS on "boss"; tips over backward on "drops", the long blaster spins up out
 *                        of it; scope ring draws round a person at the far end of the street on "thermal" (orange inside)
 *   B04 L19     b21      tier beat S: tableWide, slow settle (board flash + tile pulse = auto)
 *   B05 L20     b22      spot 11 Rifted Relics: 8 chests pop out of the ground in a spiral round the pin, each faster;
 *                        on "2" the camera widens 15 % and 2 towers rise left + right, INFINITE RUINS labels
 *   B06 L21     b23      spot 12 Pitcher's Pit (side-on stageCam): diamond unrolls; guard slams up on the mound + BOSS; the
 *                        vault mound rises behind home base (shut, light round its edge); white outline round it all
 *   B07 L22–L24 b24–b27  Hungry Heights town cam (dusk = auto): whip, 5 towers push up, BIGGEST TOWN label, 12 chests
 *                        popcorn on roofs + main street; L24 the camera eases back as the card drops; H3 hit 1 punch
 *   B08 H3 hit2 b27      cut to the town pin: punch-in, the head flips to a blue "D" (auto), slow-mo
 *   B09 L25     b28      town cam, slow push-in: NO VAULT IN TOWN banner + "3 Infinite Ruins nearby"; 60 player dots rain
 *                        into the streets + onto the roofs; MY GUESS label (violet) on the swarm. No plate.
 *   B10 L26–L27 b29–b30  rises to tableWide(0) (FINAL board = auto); WHICH ONE WOULD YOU DROP AT? banner; comment icon on
 *                        "Comment"; TELL ME WHERE I'M WRONG stamp; the loop frames hold tableWide(0) = frame 0
 */
import * as K from './kit.js';

const { V, HUD, MAP, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const pin = K.pinPos;
const QS = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const DBG = QS.get('dbg') === '1', GRID = QS.get('grid') === '1';
/** debug: a ground grid of (right, toward) points round p in camera axes (?grid=1) */
function grid(ctx, f, p) {
  if (!GRID) return;
  const hs = [];
  for (let r = -8; r <= 8; r += 2) for (let b = -4; b <= 6; b += 2) hs.push([r, b, K.project(ctx, at(f, p, r, b))]);
  ctx.fx.draw((g) => { g.save(); g.font = '900 18px "ITT Nunito"'; g.textAlign = 'center';
    for (const [r, b, h] of hs) if (h.vis) { g.fillStyle = '#ff0'; g.beginPath(); g.arc(h.x, h.y, 5, 0, 7); g.fill(); g.fillStyle = '#000'; g.fillText(`${r},${b}`, h.x + 1, h.y - 7); g.fillStyle = '#fff'; g.fillText(`${r},${b}`, h.x, h.y - 8); }
    g.restore(); });
}

// ───────────────────────────────────────────── helpers ─────────────────────────────────────────────
/** standard spot-beat camera: stageCam on spot i, whip on lNN_pin, 6 % push over the line */
function spotCam(ctx, i, o = {}) {
  const T = K.spotT(ctx, i);
  const f = K.stage(ctx, i, K.span(ctx, T.pin, T.slam, ctx.t), o);
  K.whipIn(ctx, { at: T.pin, dur: 0.18, angle: 0.5 });
  return f;
}
/** camera-relative ground axes round point p for camera spec f: r = screen-right, b = toward the camera (both horizontal) */
function axes(f, p) { const b = f.pos.clone().sub(p); b.y = 0; b.normalize(); return { r: V(b.z, 0, -b.x), b }; }
/** ground point `right` m to the camera's right and `toward` m toward the camera from p (y on the terrain + lift) */
function at(f, p, right = 0, toward = 0, lift = 0) {
  const { r, b } = axes(f, p);
  const q = p.clone().addScaledVector(r, right).addScaledVector(b, toward); q.y = Math.max(K.heightAt(q.x, q.z), MAP.SEA_Y) + lift; return q;
}
/** a tag pill centred over a projected point, kept in the stage band (y 812 … 1030 − h) and the content column */
function tag(ctx, h, text, a, { kind = 'tick', dy = -70, size = 34, y0 = 812, y1 = 976, k: kk = 1 } = {}) {
  const k = K.span(ctx, a, 0.18) * kk; if (k <= 0) return;
  ctx.fx.draw((g) => {
    if (!h.vis) return;
    g.save(); g.font = `900 ${size}px "ITT Nunito"`; const w = g.measureText(text).width + (kind === 'tick' ? size * 1.15 : 0) + 48; g.restore();
    HUD.tagPill(g, { text, x: clamp(h.x - w / 2, 44, 946 - w), y: clamp(h.y + dy, y0, y1), k, kind, size });
  });
}
/** 3D dust ring with the shared dust particles (one per frame) */
function dust(ctx, c, k, o = {}) { const P = K.P(ctx); if (k <= 0 || k >= 1) return; ctx.add(P.dust.root); K.dustRing(P.dust, c, k, { radius: 2.4, rise: 1.2, seed: 7, ...o }); }
const slamK = (ctx, a, dur = 0.16, t = ctx.t) => { const u = K.span(ctx, a, dur, t); return u <= 0 ? 0 : (u < 1 ? ease.inQuad(u) : 1 + 0.12 * Math.sin(Math.min(1, (t - K.tm(ctx, a) - dur) / 0.22) * Math.PI) * Math.exp(-(t - K.tm(ctx, a) - dur) * 6)); };
function guides(g) {
  HUD.safeGuides(g);
  g.save(); g.strokeStyle = 'rgba(0,255,255,0.8)'; g.lineWidth = 3; g.setLineDash([12, 10]);
  for (const y of [K.STAGE.y0, K.STAGE.y1]) { g.beginPath(); g.moveTo(0, y); g.lineTo(1080, y); g.stroke(); }
  g.strokeStyle = 'rgba(255,255,0,0.6)'; g.strokeRect(K.NAME_RECT.x - K.NAME_RECT.w / 2, K.NAME_RECT.y - K.NAME_RECT.h / 2, K.NAME_RECT.w, K.NAME_RECT.h);
  g.strokeRect(65, 1290, 860, 100); g.restore();
}

// ───────────────────────────────────────────── town (Hungry Heights) ─────────────────────────────────────────────
const TOWN = () => pin(13);
const DOTC = ['#ffffff', '#ffffff', '#ffe9a8', '#bfe3ff', '#ffc8e0', '#ffffff', '#c9ffd6'];
/** hide every pin but spot i (close shots: far pins would stand behind the HUD) */
function only(ctx, i) { const P = K.P(ctx); for (let j = 0; j < 14; j++) if (j !== i) P.pins.set(j, { k: 0 }); }
/** the town camera of L22–L25: stageCam round the town centre. u = push 0..1, o overrides */
function townCam(u = 0, o = {}) { return K.FRAMES.stageCam(u, { at: TOWN(), dist: 2.3, up: 8, fov: 36, yaw: -0.18, near: 25, frame: [0.47, 0.6], ...o }); }
function applyCam(ctx, f) { ctx.cam.set({ pos: f.pos, look: f.look, fov: f.fov, roll: f.roll || 0 }); if (f.near) K.clip(ctx, f.near, 4000); return f; }
/** the 12 chest spots: 5 roofs + 7 along the main street */
function chestSpots(P) {
  const out = P.skyline.towers.map((T) => T.pos.clone().add(V(0, T.h + 0.8, 0)));
  for (let j = 0; j < 7; j++) out.push(V(MAP.STREET.x + (j % 2 ? 1.0 : -1.0) + (j > 4 ? (j % 2 ? 2.4 : -2.6) : 0), MAP.LAND_Y + 0.1, j > 4 ? 41.0 + (j - 5) * 0.8 : 33.0 + j * 1.55));
  return out;
}
/** L25: 60 player dots: 15 onto the 5 roofs, 45 into the streets; each falls on its own time from `top` m, then jostles */
function rainTown(ctx, P, u, t, c = [6, 31]) {
  const R = K.rng(23), d = P.dots, T = P.skyline.towers;
  for (let i = 0; i < 60; i++) {
    let x, z, lift0;
    if (i < 10) { const tw = T[i % 5]; x = tw.pos.x + (R() - 0.5) * 2.2; z = tw.pos.z + (R() - 0.5) * 2.2; lift0 = tw.h + 0.8 - Math.max(K.heightAt(x, z), MAP.SEA_Y) + MAP.LAND_Y; }
    else {
      const a = R() * Math.PI * 2, rr = 0.8 + Math.sqrt(R()) * 7.5; x = c[0] + Math.cos(a) * rr; z = c[1] + Math.sin(a) * rr; lift0 = 0;
      const tw = T.find((q) => Math.abs(q.pos.x - x) < 1.9 && Math.abs(q.pos.z - z) < 1.9); if (tw) lift0 = tw.h + 0.8 - MAP.LAND_Y;
    }
    const s0 = R() * 0.62, k = clamp((u - s0) / 0.3, 0, 1);
    if (k <= 0) { d.place(i, x, z, 0.001); continue; }
    const jx = 0.25 * Math.sin(t * (1.3 + R()) + i), jz = 0.25 * Math.cos(t * (1.1 + R()) + i * 1.7);
    const fall = 10 * (1 - ease.inQuad(k)), hop = k >= 1 ? 0.14 * Math.abs(Math.sin(t * 6 + i * 1.3)) : 0;
    d.place(i, x + jx * k, z + jz * k, 0.66, lift0 + fall + hop); d.color(i, DOTC[i % DOTC.length]);
  }
  d.commit(60);
}

export const shots = [
  // ═══════════════ L16 Weeping Waters ═══════════════
  { name: 'B01 L16 Weeping Waters', start: 'l16_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), f = spotCam(ctx, 8), p8 = pin(8), t = ctx.t; only(ctx, 8);
      // the stone face: 6 m cut-out (scaled to the stage), rises slowly out of the ground RIGHT of the pin — it is the
      // stand-up here (the auto icon stays down), so the left half is clear ground for the healer pair
      P.icons[8].setPop(0);
      const sc = 0.86, sf = P.stoneFace, fp = at(f, p8, 3.5, 1.3);
      const rise = K.span(ctx, 'l16_rise', 1.35, t, 'inOutCubic');
      ctx.add(sf.root); sf.root.scale.setScalar(sc); sf.root.position.copy(fp).add(V(0, -6.2 * sc * (1 - rise) + 0.04 * Math.sin(t * 40) * (rise > 0 && rise < 1 ? 1 : 0), 0)); sf.face(f.pos);
      if (rise > 0 && rise < 1) { dust(ctx, fp.clone().add(V(0, 0.2, 0)), (t - K.tm(ctx, 'l16_rise')) / 1.6, { radius: 3.4, rise: 1.6 }); K.tremble(ctx, 0.25 * Math.sin(Math.PI * rise)); }
      K.shotLight(ctx, 0, fp.clone().add(V(0, 3.2, 0)).addScaledVector(axes(f, p8).b, 3), { color: '#bcd6ff', intensity: 9 * rise, distance: 14 });
      // pool at its foot: faint glow once the face is up, brighter + ripple when the tear lands
      const pc = at(f, p8, 2.7, 2.3), dr = K.since(ctx, 'l16_drop');
      ctx.add(P.pool.root); P.pool.set(pc, 0.55 * K.span(ctx, 'l16_icon', 0.5) + 0.45 * K.span(ctx, 'l16_drop', 0.15), dr > 0 && dr < 0.8 ? dr / 0.8 : -1, t);
      // the tear: rolls down the cheek (from the painted tear) then falls into the pool
      const tu = K.span(ctx, 'l16_tear', 'l16_drop');
      if (tu > 0 && tu < 1) {
        const { r, b } = axes(f, p8), H = 6 * sc, Wd = 6 * 0.82 * sc, base = sf.root.position;
        const cheek = (ty, tx) => base.clone().addScaledVector(r, (tx - 0.5) * Wd).add(V(0, (1 - ty) * H, 0)).addScaledVector(b, 0.25);
        let q;
        if (tu < 0.55) { const u = ease.inOutSine(tu / 0.55); q = cheek(lerp(0.62, 0.9, u), lerp(0.66, 0.7, u)); }
        else { const u = ease.inQuad((tu - 0.55) / 0.45), c0 = cheek(0.9, 0.7); q = c0.lerp(pc.clone().add(V(0, 0.1, 0)), u); }
        ctx.add(P.tear.root); P.tear.set(q, 1, 1.35);
      }
      // healer (green cross) + plain person pop on "free", LEFT of the pin in clear ground, 1.5× (solid white, dark outline);
      // big bright green + bits float up from the plain one; FREE HIRE sits above the pair
      const tF = K.tm(ctx, 'l16_free'), hp = at(f, p8, -2.0, 2.0), pp = at(f, p8, -3.75, 1.7), HS = 1.8;
      ctx.add(P.patch); P.patch.position.copy(hp.clone().lerp(pp, 0.5)).add(V(0, 0.08, 0)); P.patch.scale.set(2.3, 1.4, 1).multiplyScalar(K.span(ctx, tF, 0.15)); P.patch.rotation.z = Math.atan2(-(pp.z - hp.z), pp.x - hp.x);   // a dark patch under the pair: contrast on the bright meadow
      ctx.add(P.healer.root); P.healer.root.position.copy(hp); P.healer.root.scale.setScalar(HS); P.healer.setPop(K.popK(ctx, tF, 0.2)); P.healer.face(f.pos);
      const pr = P.persons[0]; ctx.add(pr.root); pr.root.position.copy(pp); pr.root.scale.setScalar(HS); pr.setPop(K.popK(ctx, tF + 0.06, 0.2)); pr.face(f.pos);
      { const mid = hp.clone().lerp(pp, 0.5).add(V(0, 1.6 * HS, 0)), hm = K.project(ctx, mid), fk = K.span(ctx, tF, 0.18);
        if (fk > 0) ctx.fx.draw((g) => { if (!hm.vis) return; g.save(); g.font = '900 34px "ITT Nunito"'; const w = g.measureText('FREE HIRE').width + 39 + 48; g.restore();
          HUD.tagPill(g, { text: 'FREE HIRE', x: clamp(hm.x - w / 2, 44, 946 - w), y: clamp(hm.y - 62, 812, 960), k: fk, kind: 'tick', size: 34 }); }); }
      const hk = t - tF;
      if (hk > 0) {
        ctx.add(P.plus.root); const R = K.rng(4);
        for (let q = 0; q < 16; q++) { const ph = R(), fr = (hk * 0.8 + ph) % 1, a0 = clamp(hk / 0.15, 0, 1); P.plus.set(q, pp.x + (R() - 0.5) * 2.4, pp.y + 1.2 + fr * 3.2, pp.z + (R() - 0.5) * 1.2, a0 * Math.min(1, 1.6 * Math.sin(Math.PI * fr)), 1.35 + 0.3 * R()); }
        P.plus.commit();
        K.shotLight(ctx, 1, pp.clone().add(V(0, 1.6, 0.8)), { color: '#3dff7a', intensity: 5 * clamp(hk / 0.2, 0, 1), distance: 5 });
      }
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L17 Wallside Watch ═══════════════
  { name: 'B02 L17 Wallside Watch', start: 'l17_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), Wd = K.W(), t = ctx.t, u = K.span(ctx, 'l17_pin', 'l17_slam'); only(ctx, 9);
      const cpos = V(18 + 2.5 * u, 13.5, 34 - 2.5 * u), look = V(43.6, 0.4, 7.2);
      ctx.cam.set({ pos: cpos, look: K.aimLook(cpos, look, { fov: 44, frame: [0.56, 0.52] }), fov: 44 });
      K.whipIn(ctx, { at: 'l17_pin', dur: 0.18, angle: 0.5 });
      grid(ctx, { pos: cpos }, look);
      // lamps: flare once left → right (north → south) on "wall"
      const fl = K.since(ctx, 'l17_lamps');
      Wd.wall.setLights((i, z) => { const d = fl - (z + 10) / 42; return 0.45 + (d > 0 && d < 0.45 ? 0.55 * Math.sin(Math.PI * d / 0.45) : 0); }, 7);
      if (fl > 0 && fl < 1.2) K.shotLight(ctx, 0, V(46, 9, lerp(-6, 26, clamp(fl / 0.9, 0, 1))), { color: '#ffc46a', intensity: 40 * Math.sin(Math.PI * clamp(fl / 1.2, 0, 1)), distance: 22 });
      // the shut vault in its mound outside the town: a line of light round its edge on "vault"
      const v = P.vaults[0], vp = at({ pos: cpos }, look, -5.4, 2.8); ctx.add(v.root); v.root.position.copy(vp); v.root.position.y = K.heightAt(vp.x, vp.z) - 0.1;
      v.root.rotation.y = Math.atan2(cpos.x - vp.x, cpos.z - vp.z); v.root.scale.setScalar(0.5);
      const gl = K.since(ctx, 'l17_vault'); v.set({ open: 0, glow: gl > 0 ? 0.25 + 0.55 * Math.exp(-gl * 2.5) * Math.min(1, gl / 0.08) : 0 });
      // WALLY'S REPAIRS: one plain box hut north of the town
      const hp = at({ pos: cpos }, look, -7.2, -0.6); ctx.add(P.hut.root); P.hut.root.position.copy(hp); P.hut.root.rotation.y = Math.atan2(cpos.x - hp.x, cpos.z - hp.z) + 0.5; P.hut.set({ k: 1 });
      { const ic = P.icons[9]; ic.side = 0; ic.root.position.copy(at({ pos: cpos }, look, 2.6, 2.4)); }
      K.label3D(ctx, hp.clone().add(V(0, 2.0, 0)), "WALLY'S REPAIRS", { at: 'l17_repairs', pin: 0, size: 34, dot: false });
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L18 Peely's Point ═══════════════
  { name: "B03 L18 Peely's Point", start: 'l18_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), t = ctx.t, f = spotCam(ctx, 10, { dist: 1.3, up: 19, frame: [0.36, 0.523] }), p10 = pin(10);
      grid(ctx, f, p10);
      only(ctx, 10);   // the high camera sees far pins behind the HUD
      // banana sign over the roofs (left of the pin, raised on its own height), square to the lens
      const ic = P.icons[10]; ic.side = 0; ic.noFace = true; ic.root.position.copy(at(f, p10, -1.75, 0.4, 0.55 + 0.1 * Math.sin(t * 2.2))); ic.root.scale.setScalar(1.0); ic.billboard(f.pos);
      // guard slams up in the square (right of the pin) on "boss"; tips over backward on "drops"
      // (in the open square in front of the houses, on a dark ground patch so the dark guard + white shield read; 1.3×)
      const gp = at(f, p10, 1.1, 2.6), gd = P.guard; ctx.add(gd.root); gd.root.position.copy(gp); gd.root.scale.setScalar(2.0);
      ctx.add(P.patch); P.patch.position.copy(gp).add(V(0, 0.06, 0)); P.patch.scale.setScalar(1.7 * K.span(ctx, 'l18_boss', 0.12));
      const tip = K.span(ctx, 'l18_drop', 0.3, t, 'inQuad'), tipB = K.since(ctx, 'l18_drop') - 0.3;
      gd.setPop(slamK(ctx, 'l18_boss') * (1 - tip) + (tipB > 0 && tipB < 0.25 ? 0.06 * Math.sin(Math.PI * tipB / 0.25) : 0)); gd.face(f.pos);
      const bs = K.since(ctx, 'l18_boss'); if (bs > 0 && bs < 0.7) dust(ctx, gp, bs / 0.7, { radius: 1.5, rise: 0.5 });
      // BOSS pill over the guard, kept ≥ 20 px right of the pin head
      if (t < K.tm(ctx, 'l18_drop') + 0.25) {
        const hb = K.project(ctx, gp.clone().add(V(0, 5.6, 0))), hp = K.project(ctx, p10.clone().add(V(0, 1.4, 0))), bk = K.span(ctx, 'l18_boss', 0.18);
        if (bk > 0) ctx.fx.draw((g) => { if (!hb.vis) return; g.save(); g.font = '900 34px "ITT Nunito"'; const w = g.measureText('BOSS').width + 48; g.restore();
          const x = Math.max(hb.x - w / 2, hp.vis ? hp.x + 90 + 20 : 0); HUD.tagPill(g, { text: 'BOSS', x: clamp(x, 44, 946 - w), y: clamp(hb.y - 58, 812, 976), k: bk, kind: 'plain' }); });
      }
      // the long blaster pops out of it and spins up to the middle of the stage
      const bu = K.span(ctx, 'l18_drop', 0.55, t, 'outCubic');
      if (bu > 0) {
        const b = P.blaster, top = at(f, p10, 3.4, 2.9, 2.6), from = gp.clone().add(V(0, 0.5, 0));
        ctx.add(b.root); b.root.position.copy(from.lerp(top, bu)).add(V(0, 0.12 * Math.sin(t * 2.6) * bu, 0)); b.root.scale.setScalar(1.9 * clamp(bu * 1.6, 0.05, 1));
        b.billboard(f.pos); b.pivot.rotation.z = (1 - bu) * Math.PI * 4.2 - 0.12; b.setPop(1);
        K.shotLight(ctx, 0, top.clone().addScaledVector(axes(f, p10).b, 2), { color: '#ffb35a', intensity: 10 * bu, distance: 8 });
      }
      // scope ring round a person at the far end of the street, orange inside, on "thermal"
      const pp = at(f, p10, 8.6, -0.6), pr = P.persons[0]; ctx.add(pr.root); pr.root.position.copy(pp); pr.root.scale.setScalar(1.5); pr.billboard(f.pos);
      pr.setPop(K.popK(ctx, K.tm(ctx, 'l18_drop') + 0.2, 0.25));
      const h = K.project(ctx, pp.clone().add(V(0, 1.2, 0))), sk = K.span(ctx, 'l18_scope', 0.3, t, 'outCubic');
      if (sk > 0) { ctx.fx.draw((g) => { if (h.vis) HUD.scopeRing(g, { x: Math.min(h.x, 870), y: Math.min(h.y, 966), r: 66, k: 1, draw: sk, tint: 0.7 * K.span(ctx, K.tm(ctx, 'l18_scope') + 0.2, 0.25) }); }); K.shotLight(ctx, 1, pp.clone().add(V(0, 1, 1)), { color: '#ff8a2a', intensity: 10 * sk, distance: 5 }); }
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L19 S tier ═══════════════
  { name: 'B04 L19 S tier', start: 'b21-0.12', ...S,
    update(ctx, lt, u) { K.frame(ctx, 'tableWide', 0.85 - 0.35 * ease.outCubic(u)); if (DBG) ctx.fx.draw(guides); } },

  // ═══════════════ L20 Rifted Relics ═══════════════
  { name: 'B05 L20 Rifted Relics', start: 'l20_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), t = ctx.t, wd = K.span(ctx, 'l20_widen', 0.55, t, 'inOutCubic'), p11 = pin(11);
      const f = spotCam(ctx, 11, { dist: 1.3 * (1 + 0.15 * wd), up: 2 * wd }); only(ctx, 11);
      // 8 chests pop out of the ground one after another in a spiral round the pin, each a little faster
      let tc = K.tm(ctx, 'l20_chests'), dt = 0.15;
      for (let j = 0; j < 8; j++) {
        const a = -2.6 + j * 0.95, rr = 2.2 + j * 0.24, cp = at(f, p11, Math.cos(a) * rr * 1.15, -0.4 + Math.sin(a) * rr * 0.5);
        const c = P.chests[j], k = K.popK(ctx, tc, 0.2), up = K.span(ctx, tc, 0.18, t, 'outCubic');
        ctx.add(c.root); c.root.position.copy(cp).add(V(0, -1.0 * (1 - up), 0)); c.root.rotation.y = Math.atan2(f.pos.x - cp.x, f.pos.z - cp.z) + 0.25 * Math.sin(j * 2.1);
        c.root.scale.setScalar(1.0 * clamp(k, 0.001, 2)); c.set({ glow: 0.35 * Math.max(0, 1 - (t - tc) / 0.5) * (t > tc ? 1 : 0), t });
        tc += dt; dt *= 0.82;
      }
      // "2 Infinite Ruins": 2 towers rise, one each side of the pin, rings turning; INFINITE RUINS on each
      [-1, 1].forEach((s, j) => {
        const tw = P.towers[j], tp = at(f, p11, 6.5 * s, -1.0), ru = K.span(ctx, K.tm(ctx, 'l20_towers') + 0.08 * j, 0.7, t, 'outCubic');
        ctx.add(tw.root); tw.root.position.copy(tp).add(V(0, -6 * (1 - ru), 0)); tw.root.scale.setScalar(0.55); tw.set({ t: t + j * 1.7, k: ru });
        if (ru > 0 && ru < 1) dust(ctx, tp, ru, { radius: 2.6, rise: 1.0, seed: 3 + j });
        K.label3D(ctx, tp.clone().add(V(0, 0.3, 0)), 'INFINITE RUINS', { at: K.tm(ctx, 'l20_towers') + 0.4 + 0.08 * j, pin: 0, size: 28, dot: false });
      });
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L21 Pitcher's Pit ═══════════════
  { name: "B06 L21 Pitcher's Pit", start: 'l21_pin', ...S,
    update(ctx) {
      const P = K.P(ctx), t = ctx.t, f = spotCam(ctx, 12, { dist: 1.4, yaw: -1.5, up: 10, frame: [0.38, 0.523] }), D = P.diamond; only(ctx, 12);
      { const ic = P.icons[12]; ic.side = 0; ic.root.position.copy(at(f, D.mound, -3.4, 0.6)); }
      grid(ctx, f, D.mound);
      ctx.add(D.root); D.set({ k: K.span(ctx, 'l21_diamond', 0.7, t, 'outCubic'), outline: K.span(ctx, 'l21_outline', 0.5, t, 'inOutSine') });
      // guard slams up on the mound
      const gp = D.mound.clone().lerp(D.home, 2 / 4.62), gd = P.guard; ctx.add(gd.root); gd.root.position.copy(gp); gd.root.scale.setScalar(1.5); gd.setPop(slamK(ctx, 'l21_boss')); gd.face(f.pos);
      const bs = K.since(ctx, 'l21_boss'); if (bs > 0 && bs < 0.7) dust(ctx, gp, bs / 0.7, { radius: 1.8, rise: 0.8 });
      tag(ctx, K.project(ctx, gp.clone().add(V(0, 4.0, 0))), 'BOSS', 'l21_boss', { kind: 'plain', dy: -58 });
      // the vault mound rises behind home base, shut, light round its edge
      const hp = D.home, away = hp.clone().sub(D.mound).setY(0).normalize(), vp = hp.clone().addScaledVector(away, 2.6);
      const v = P.vaults[0], vu = K.span(ctx, 'l21_vault', 0.4, t, 'outBack'); ctx.add(v.root);
      v.root.position.copy(vp); v.root.position.y = K.heightAt(vp.x, vp.z) - 3.2 * (1 - vu) - 0.1; v.root.rotation.y = Math.atan2(f.pos.x - vp.x, f.pos.z - vp.z); v.root.scale.setScalar(0.5);
      const gl = K.since(ctx, 'l21_vault') - 0.3; v.set({ open: 0, glow: gl > 0 ? 0.22 + 0.5 * Math.exp(-gl * 2.5) * Math.min(1, gl / 0.08) : 0 });
      if (vu > 0 && vu < 1) dust(ctx, vp, vu, { radius: 2.8, rise: 1.0, seed: 11 });
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L22–L24 + H3 hit 1 Hungry Heights ═══════════════
  { name: 'B07 L22–L24 Hungry Heights', start: 'l22_whip', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }), t = h.t, P = K.P(ctx);
      const push = K.span(ctx, 'l22_whip', 'l24_dark', t, 'inOutSine'), back = K.span(ctx, 'l24_dark', 'h3_hit1', t, 'inOutCubic');
      const f = applyCam(ctx, townCam(push * 0.8 - back * 0.5, { up: 8 + 3 * back })); grid(ctx, f, TOWN()); only(ctx, 13);
      K.whipIn(ctx, { at: 'l22_whip', dur: 0.2, angle: 0.6 });
      const ru = K.span(ctx, 'l22_towers', 0.95, t, 'outCubic');
      ctx.add(P.skyline.root); P.skyline.set({ k: ru, t, win: 1.0 }); K.shotLight(ctx, 2, TOWN().add(V(-2, 5, 6)), { color: '#ffcf8a', intensity: 12 * ru, distance: 24 });
      if (ru > 0 && ru < 1) { dust(ctx, TOWN(), ru, { radius: 9, rise: 2.4, seed: 5 }); K.tremble(ctx, 0.35 * Math.sin(Math.PI * ru)); }
      K.label3D(ctx, V(6, 7, 33), 'BIGGEST TOWN', { k: K.span(ctx, 'l23_biggest', 0.3, t) * (1 - K.span(ctx, 'l24_dark', 0.25, t)), pin: 0, size: 44, dot: false });
      const cs = chestSpots(P);
      cs.forEach((p, j) => {
        const a = K.tm(ctx, 'l23_chests') + 0.055 * ((j * 7) % 12), c = P.chests[j], k = K.popK(ctx, a, 0.22, t);
        if (k <= 0) return;
        const hop = Math.sin(Math.PI * K.span(ctx, a, 0.34, t)) * 1.4;
        ctx.add(c.root); c.root.position.copy(p).add(V(0, hop, 0)); c.root.rotation.y = 0.6 + j * 0.9; c.root.scale.setScalar(0.9 * clamp(k, 0.001, 2));
        c.set({ glow: 0.5 * Math.max(0, 1 - (t - a) / 0.6), t });
      });
      if (DBG) ctx.fx.draw(guides);
    } },
  // ═══════════════ H3 hit 2: cut to the town pin ═══════════════
  { name: 'B08 H3 hit2 pin', start: 'h3_cut', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }), t = h.t, P = K.P(ctx);
      const f = applyCam(ctx, K.FRAMES.stageCam(K.span(ctx, 'h3_cut', 'l25_push', t), { at: TOWN(), dist: 1.5, up: 9, yaw: -0.18, near: 14 }));
      P.pins.size.max = 220; P.pins.size.min = 150; only(ctx, 13);
      // the head flip runs on REAL time (the HUSS slow-mo would hold it edge-on): it started 0.16 s before the cut and is
      // done 0.04 s after h3_hit2; the head punches in at 1.8× (saturated blue "D") and settles to 1.4×
      const pD = K.tm(ctx, 'h3_hit2'), rt = ctx.t, dd = rt - pD;
      P.pins.set(13, { k: 1, face: 'tier', prev: 'icon', flip: clamp((rt - (pD - 0.16)) / 0.2, 0, 1), pulse: Math.max(0, 1 - dd / 0.35) * 0.5,
        s: lerp(1.8, 1.4, K.span(ctx, pD + 0.25, 0.5, rt, 'inOutSine')), halo: 0.9 * Math.exp(-Math.max(0, dd) / 0.4), haloColor: '#6fc0ff', t: rt });
      { const hh = K.project(ctx, TOWN().add(V(0, 2.2, 0))); if (dd >= 0 && dd < 0.45) ctx.fx.draw((g) => { if (!hh.vis) return; const u = dd / 0.45;   // white flash ring
        g.save(); g.globalAlpha = 1 - u; g.strokeStyle = '#ffffff'; g.lineWidth = 14 * (1 - u) + 3; g.shadowColor = '#bfe4ff'; g.shadowBlur = 24;
        g.beginPath(); g.arc(hh.x, Math.min(hh.y, 990), 60 + 190 * ease.outCubic(u), 0, Math.PI * 2); g.stroke(); g.restore(); }); }
      // the tower windows dim 30 % for the hit, back up before L25
      const win = 1 - 0.3 * (1 - K.span(ctx, pD + 0.35, 0.4, rt));
      ctx.add(P.skyline.root); P.skyline.set({ k: 1, t, win }); K.shotLight(ctx, 2, TOWN().add(V(-2, 5, 6)), { color: '#ffcf8a', intensity: 12 * win, distance: 24 });
      chestSpots(P).forEach((p, j) => { const c = P.chests[j]; ctx.add(c.root); c.root.position.copy(p); c.root.rotation.y = 0.6 + j * 0.9; c.root.scale.setScalar(0.9); c.set({ t }); });
      const d = t - K.tm(ctx, 'h3_hit2'); if (d > 0 && d < 0.8) dust(ctx, TOWN(), d / 0.8, { radius: 4, rise: 1.4 });
      if (DBG) ctx.fx.draw(guides);
    } },
  // ═══════════════ L25 no vault · the whole lobby ═══════════════
  { name: 'B09 L25 lobby', start: 'l25_push', ...S,
    update(ctx) {
      const P = K.P(ctx), t = ctx.t, u = K.span(ctx, 'l25_push', 'b28.end', t, 'inOutSine');
      const f = applyCam(ctx, townCam(0, { dist: lerp(2.3, 2.0, u) })); grid(ctx, f, TOWN()); only(ctx, 13);
      ctx.add(P.skyline.root); P.skyline.set({ k: 1, t, win: 1.0 }); K.shotLight(ctx, 2, TOWN().add(V(-2, 5, 6)), { color: '#ffcf8a', intensity: 12, distance: 24 });
      chestSpots(P).forEach((p, j) => { const c = P.chests[j]; ctx.add(c.root); c.root.position.copy(p); c.root.rotation.y = 0.6 + j * 0.9; c.root.scale.setScalar(0.9); c.set({ t }); });
      const bk = K.span(ctx, 'l25_banner', 0.25, t);
      if (bk > 0) ctx.fx.draw((g) => { HUD.banner(g, { text: 'NO VAULT IN TOWN', y: 846, k: bk, size: 50 }); HUD.subLine(g, { text: '3 Infinite Ruins nearby', y: 925, k: K.span(ctx, K.tm(ctx, 'l25_banner') + 0.12, 0.25, t), size: 28 }); });
      ctx.add(P.dots.root); { const cc = at(f, TOWN(), -0.5, 3.2); rainTown(ctx, P, K.span(ctx, 'l25_rain', 1.2, t), t, [cc.x, cc.z]); }
      // MY GUESS (C18: marks the second half of L25 as opinion): a solid violet pill with a pulsing leader dot, in the stage
      // zone under the banner, from "I think" (l25_rain) to the end of the line
      { const gk = K.span(ctx, 'l25_rain', 0.22, t) * (1 - K.span(ctx, 'b28.end', 0.2, t));
        if (gk > 0) ctx.fx.draw((g) => {
          g.save(); g.font = '900 46px "ITT Nunito"'; const tw = g.measureText('MY GUESS').width, w = tw + 48 + 44, h = 72, x = 765 - w / 2, y = 958;   // right of the town pin
          const s = gk >= 1 ? 1 : ease.outBack(gk); g.globalAlpha = clamp(gk * 2, 0, 1); g.translate(x + w / 2, y + h / 2); g.scale(s, s); g.translate(-w / 2, -h / 2);
          g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 16; g.shadowOffsetY = 5; HUD.rr(g, 0, 0, w, h, h / 2); g.fillStyle = '#b47cff'; g.fill();
          g.shadowColor = 'transparent'; g.lineWidth = 4; g.strokeStyle = '#15161b'; g.stroke();
          const pu = (t * 1.4) % 1; g.beginPath(); g.arc(34, h / 2, 9 + 9 * pu, 0, Math.PI * 2); g.strokeStyle = `rgba(21,22,27,${0.7 * (1 - pu)})`; g.lineWidth = 3; g.stroke();
          g.beginPath(); g.arc(34, h / 2, 9, 0, Math.PI * 2); g.fillStyle = '#15161b'; g.fill();
          g.fillStyle = '#15161b'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('MY GUESS', 58, h / 2 + 3);
          g.restore();
        }); }
      if (DBG) ctx.fx.draw(guides);
    } },

  // ═══════════════ L26–L27 ending ═══════════════
  { name: 'B10 L26–L27 ending', start: 'l26_rise', ...S,
    update(ctx) {
      const t = ctx.t, u = K.span(ctx, 'l26_rise', 0.62, t, 'inOutCubic');
      const a = townCam(0, { dist: 2.0 }), b = K.FRAMES.tableWide(0);
      ctx.cam.set(K.lerpCam(a, b, u));
      if (u < 1) K.clip(ctx, lerp(30, 0.25, u), 4000);
      const bk = K.span(ctx, 'l26_banner', 0.25, t), ck = K.span(ctx, 'l26_comment', 0.25, t), st = K.since(ctx, 'l27_stamp');
      if (t < K.tm(ctx, 'l27_loop')) ctx.fx.draw((g) => {
        HUD.banner(g, { text: 'WHICH ONE WOULD YOU DROP AT?', y: 1330, k: bk, size: 46 });
        HUD.commentIcon(g, { x: 98, y: 1468, s: 0.5, k: ck, t, arrowTo: [192, 1522] });
        HUD.stamp(g, { text: "TELL ME WHERE I'M WRONG", x: 596, y: 1455, lt: st, size: 40, rot: -0.06, maxW: 700 });
      });
      if (DBG) ctx.fx.draw(guides);
    } },
];

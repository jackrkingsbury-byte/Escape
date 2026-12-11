/*
 * src/fn02/dev.js — LOOK-DEV of fn02's key frames on the REAL timeline (story state + auto HUD at the real times, so these
 * frames show exactly what the acts will see). Each shot's name says the time(s) to render it at; each shot is also a
 * worked example for the act builders (camera numbers + prop + overlay calls checked on renders).
 *   node render.mjs --timeline episodes/fn02_new/timeline.json --shots /src/fn02/dev.js --scale 0.75 --preview 1 \
 *     --workers 1 --timeout 3000 --previewDir out/fn02_dev \
 *     --times 0.05,2.6,3.36,6.75,7.5,10.9,12.3,15.0,23.9,24.9,26.4,30.3,32.0,34.9,37.6,39.4,42.2,44.15,47.6,50.3,53.75
 */
import * as K from './kit.js';
import { sets } from './sets.js';

export { sets };
export const renderFrame = K.renderFrame;
export const lazySets = false;
export const captionOptions = { preset: 'v2' };
export function init(ctx) { K.initProps(ctx); }
const { V, HUD, O, MAP, PLACES: PL, clamp, lerp, ease, smooth } = K;
const S = K.SHOT;
const NAMES = ['Signal Summit', 'Ripe Retreat', 'Biters Bay', 'Weeping Waters', 'Slurp Station', "Peely's Point", 'Ruins Reef', 'Rifted Relics', 'Wallside Watch', 'Flaming Fields', 'Hungry Heights', "Pitcher's Pit", 'Burdies', 'Bluebell Bluffs'];
const topShade = (g, y1 = 700, a = 0.4) => { const grd = g.createLinearGradient(0, 0, 0, y1); grd.addColorStop(0, `rgba(8,10,20,${a})`); grd.addColorStop(1, 'rgba(8,10,20,0)'); g.fillStyle = grd; g.fillRect(0, 0, HUD.W, y1); };

export const shots = [
  // ① frame 0 = the instant of impact at night (impactWide): column of light, shock ring 15 % across, windows lit; title + pips
  { name: 'D01 L01 impact @0.05', start: 0, ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'impactWide', K.span(ctx, 'b01', 'b02'));
      K.clip(ctx, 3, 2400); K.tiltShift(ctx, PL.impact, 0.25);
      const P = K.P(ctx); ctx.add(P.comet.root);
      // already landed at frame 0: ring starts at ~15 % of the map (≈ 18 m) and races to the coast + the wall over L01
      const hit = ctx.t + 0.26;
      const R = Math.min(150, 18 + 62 * Math.pow(Math.max(0, ctx.t), 0.85));
      P.comet.set({ at: PL.impact, column: hit < 0.4 ? 1.5 : 1.15, colH: 420, flash: Math.max(0, 0.7 - ctx.t * 1.4), ring: R, ringK: 1 - smooth((ctx.t - 1.2) / 0.5), camPos: f.pos });
    } },
  // ② L02: wallFace; the 3D slab "1" / "? ? ? ? ?" hangs in front of the stone, padlock across it; LASTED: counter flips
  { name: 'D02 L02 slab+lock @2.6', start: 'b02', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', u);
      const P = K.P(ctx); ctx.add(P.slab1.root); ctx.add(P.padlock.root);
      P.slab1.root.position.set(46.6, 10.45, -38); P.slab1.root.rotation.y = -Math.PI / 2; P.slab1.root.scale.setScalar(0.88); P.slab1.set({ lit: 1 });
      const shake = 0.4 + 0.6 * K.span(ctx, 'l02_shake', 'b03');
      P.padlock.root.position.set(45.8, 9.0, -36.9); P.padlock.root.rotation.set(0, -Math.PI / 2, -0.2); P.padlock.root.scale.setScalar(0.72);
      P.padlock.set({ shake, t: ctx.t, glow: 0.3 + 0.7 * K.span(ctx, 'l02_shake', 'b03') });
      const fl = K.span(ctx, 'l02_flip', 0.16);
      ctx.fx.draw((g) => HUD.flipCounter(g, { y: 1290, label: 'LASTED:', prev: '? ? ?', value: 'LESS THAN 1 DAY', flip: fl, valueSize: 110, k: K.span(ctx, 'b02', 0.2) }));   // under the caption band
    } },
  // ③ H1: the padlock snaps open + flies off, the slab starts to flip, the frame burns to white; HUSS; title drops
  { name: 'D03 H1 snap @3.36', start: 'b03-0.05', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b03'); K.world(ctx, h.t);
      K.frame(ctx, 'wallFace', 1);
      const P = K.P(ctx); ctx.add(P.slab1.root); ctx.add(P.padlock.root);
      const lu = K.span(ctx, 'h1_hit', 0.5, h.t);
      P.slab1.root.position.set(46.6, 10.45, -38); P.slab1.root.rotation.y = -Math.PI / 2; P.slab1.root.scale.setScalar(0.88); P.slab1.set({ flip: 0.35 * K.span(ctx, 'h1_hit', 0.4, h.t, 'inQuad'), glow: lu, lit: 1 + 2 * lu });
      P.padlock.root.position.set(45.8 - 3 * lu, 9.0 + 5 * Math.sin(lu * 2.2), -36.9 + 4 * lu); P.padlock.root.rotation.set(-2 * lu, -Math.PI / 2, -0.2 - 5 * lu); P.padlock.root.scale.setScalar(0.72);
      P.padlock.set({ open: K.span(ctx, 'h1_hit', 0.12, h.t), glow: 1.5 });
      ctx.fx.draw((g) => HUD.flash(g, K.span(ctx, 'h1_hit', 'h1_white', ctx.t) * (1 - K.span(ctx, 'l03_slab', 0.25))));
    } },
  // ④ L03: day, topDown: dots pour in + fill the land; counter; compare bars; RECORD stamp; quote pill
  { name: 'D04 L03 crowd @3.7/6.75', start: 'b04-0.4', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.4);
      const P = K.P(ctx); ctx.add(P.dots.root);
      K.crowdPour(P.dots, K.span(ctx, 'l03_dots', 'l03_bars'), ctx.t);
      const cu = K.span(ctx, 'l03_counter', 'l03_million', ctx.t, 'inCubic');
      const val = cu >= 1 ? '19,000,000+' : Math.round(19e6 * cu).toLocaleString('en-US');
      ctx.fx.draw((g) => {
        topShade(g, 900, 0.45);
        HUD.flipCounter(g, { y: 290, label: 'PLAYERS AT THE FINALE', value: val, sub: 'Out of Time, 5 Dec 2026', valueSize: 120, k: K.span(ctx, Math.max(K.tm(ctx, 'l03_counter'), K.slabClear(ctx, 'L03')), 0.2) });
        HUD.compareBars(g, { x: 80, y: 610, w: 820, rows: [
          { label: 'PREVIOUS RECORD: 14.3 MILLION (2024)', frac: 14.3 / 19.6, color: '#8e94a3', lt: K.since(ctx, 'l03_bars') },
          { label: 'OVER 19 MILLION', frac: 1, color: HUD.COL.yellow, glow: 'rgba(255,214,60,0.8)', overshoot: true, lt: K.since(ctx, 'l03_bars') - 0.12 }] });
        HUD.stamp(g, { text: 'RECORD', x: 740, y: 900, rot: -0.16, lt: K.since(ctx, 'l03_stamp'), size: 70 });
        HUD.note(g, { text: 'Over 19 million players', strip: 'EPIC ON X, 6 DEC', quote: true, x: 40, y: 1300, k: K.span(ctx, 'l03_quote', 0.25), size: 40 });
      });
    } },
  // ⑤ L04: lakeHero; the 8 stands upright on the water with its reflection; CHAPTER 8 banner, struck on "not"
  { name: 'D05 L04 lake 8 @7.5', start: 'b05', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'lakeHero', u * 0.4); K.clip(ctx, 0.5, 2400);
      const P = K.P(ctx); ctx.add(P.eight.root); ctx.add(P.eight.mirror);
      P.eight.set({ wobble: 0.02 * Math.sin(ctx.t * 2) });
      const st = K.span(ctx, 'l04_strike', 0.14, ctx.t, 'outCubic');
      ctx.fx.draw((g) => {
        HUD.banner(g, { text: 'CHAPTER 8', y: 540, size: 74, k: K.span(ctx, 'l04_banner', 0.2) });   // below the slab zone (the slab 8 is still up)
        if (st > 0) { g.save(); g.strokeStyle = HUD.COL.red; g.lineWidth = 18; g.lineCap = 'round'; g.shadowColor = 'rgba(255,40,40,0.9)'; g.shadowBlur = 24; g.beginPath(); g.moveTo(250, 590); g.lineTo(lerp(250, 740, st), lerp(590, 490, st)); g.stroke(); g.restore(); }
      });
    } },
  // ⑥ L06: the 8 tipped onto its side = infinity sign, ripple ring on the lake, label + grey note
  { name: 'D06 L06 tipped @10.9', start: 'b07', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'lakeHero', 0.4 + 0.6 * u); K.clip(ctx, 0.5, 2400);
      const P = K.P(ctx); ctx.add(P.eight.root); ctx.add(P.eight.mirror); ctx.add(P.ripple.root);
      const tu = K.span(ctx, 'l06_tip', 'l06_land');
      const tip = tu < 1 ? ease.inQuad(tu) : 1 - 0.06 * Math.exp(-K.since(ctx, 'l06_land') * 6) * Math.sin(K.since(ctx, 'l06_land') * 18);
      P.eight.root.position.x = PL.lake.x - 3;
      P.eight.set({ tip });
      const rs = K.since(ctx, 'l06_land');
      P.ripple.set(V(PL.lake.x + 1.5, 0, PL.lake.z), rs > 0 ? 1 + rs * 9 : 0, rs > 0 ? Math.max(0, 1 - rs / 1.4) : 0);
      const head = K.project(ctx, V(PL.lake.x + 2, 4.2, PL.lake.z));
      ctx.fx.draw((g) => {
        HUD.note(g, { text: 'fans still call it Chapter 8', x: 40, y: K.NOTE_Y, color: '#c9ccd6', k: K.span(ctx, 'l06_note', 0.25) });
        if (head.vis) HUD.label(g, { x: head.x, y: head.y, text: '8, ON ITS SIDE', pin: 120, k: K.span(ctx, 'l06_label', 0.3), t: ctx.t, size: 50 });
      });
    } },
  // ⑦ L07: beachSide; dotted line across the sand; locker slides across; KEPT stamp; quote pill
  { name: 'D07 L07 locker @12.3', start: 'b08', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'beachSide', u); K.clip(ctx, 0.5, 2400);
      const P = K.P(ctx); ctx.add(P.locker.root);
      const su = K.span(ctx, 'l07_slide', 'l07_kept', ctx.t, 'inOutCubic');
      P.locker.root.position.set(PL.beach.x - 0.4, PL.beach.y, PL.beach.z + lerp(4.4, -0.5, su)); P.locker.root.rotation.y = Math.PI / 2; P.locker.root.scale.setScalar(0.62);
      P.locker.set({ t: ctx.t, bob: 1 - su * 0.6 });
      const pts = []; for (let i = 0; i <= 12; i++) pts.push(K.project(ctx, V(lerp(PL.beach.x - 3.5, PL.beach.x + 6, i / 12), PL.beach.y + 0.05, PL.beach.z + 0.6)));
      const L1 = K.project(ctx, V(PL.beach.x + 1.5, PL.beach.y, PL.beach.z + 3.4)), L2 = K.project(ctx, V(PL.beach.x + 1.5, PL.beach.y, PL.beach.z - 2.6));
      ctx.fx.draw((g) => {
        g.save(); g.setLineDash([18, 16]); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round'; g.shadowColor = 'rgba(255,255,255,0.8)'; g.shadowBlur = 12;
        g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke(); g.restore();
        for (const [h, txt] of [[L1, 'CHAPTER 7'], [L2, 'INFINITE']]) if (h.vis) HUD.label(g, { x: h.x, y: h.y, text: txt, pin: 0, dot: false, size: 50, t: ctx.t });
        HUD.stamp(g, { text: 'KEPT', tick: true, x: 520, y: 540, rot: -0.1, lt: K.since(ctx, 'l07_kept'), color: HUD.COL.FACT, size: 70 });
        HUD.note(g, { text: 'Your locker isn’t going anywhere.', strip: 'EPIC, FORTNITE STATUS', quote: true, x: 40, y: 1400, k: K.span(ctx, 'l07_quote', 0.25), size: 34 });
      });
    } },
  // ⑧ L08: topDown, BARRIER BAY, 14 pins drop N → S, counter 0 → 14, name ticker; only Wallside Watch named on the map
  { name: 'D08 L08 pins @15.0', start: 'b09', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200); K.tiltShift(ctx, V(4, 0, 0), 0.4);
      const P = K.P(ctx); ctx.add(P.pins.root);
      const p0 = K.tm(ctx, 'l08_pins'), step = (K.tm(ctx, 'b09.end') - p0) / 14;
      let n = 0;
      for (let i = 0; i < 14; i++) { const k = clamp((ctx.t - p0 - i * step) / 0.35, 0, 1); P.pins.set(i, k); if (ctx.t >= p0 + i * step) n = i + 1; }
      const lab = K.project(ctx, V(MAP.BAY.x, 2, MAP.BAY.z - 10));
      const ww = K.label3D(ctx, V(PL.watch.x, 9, PL.watch.z), 'WALLSIDE WATCH', { at: p0 + 8 * step + 0.2, pin: 60, size: 40, dot: false });
      ctx.fx.draw((g) => {
        topShade(g, 760, 0.45);
        HUD.flipCounter(g, { y: 296, label: 'NEW LOCATIONS', value: String(n), k: K.span(ctx, 'l08_counter', 0.2), valueSize: 130 });
        HUD.nameTicker(g, { names: NAMES, i: n - 1, lt: ctx.t - (p0 + (n - 1) * step), y: 640 });
        const lk = K.span(ctx, 'l08_label', 0.4);
        if (lk > 0 && lab.vis) { g.save(); g.font = '96px "ITT Luckiest", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = lk; g.translate(lab.x, Math.min(lab.y, 960)); g.shadowColor = 'rgba(160,220,255,0.95)'; g.shadowBlur = 40; g.lineWidth = 16; g.lineJoin = 'round'; g.strokeStyle = 'rgba(6,12,24,0.85)'; g.strokeText('BARRIER BAY', 0, 0); g.fillStyle = '#fff'; g.fillText('BARRIER BAY', 0, 0); g.restore(); }
      });
    } },
  // ⑨ L12: streetPOV walking north; chunky blaster cut-out fixed lower right; 4 tag pills pop in under the chip
  { name: 'D09 L12 POV @23.9', start: 'b12+0.9', ...S,
    update(ctx, lt, u) {
      const walk = K.span(ctx, 'l11_pov', 'b14');
      const f = K.frame(ctx, 'streetPOV', walk); K.clip(ctx, 0.08, 2400);
      const P = K.P(ctx); ctx.add(P.povBlaster.root);
      const bob = Math.sin(ctx.t * Math.PI * 1.8 * 2);
      O.attachToCam(P.povBlaster.root, f, [0.1 + 0.005 * bob, -0.28 + 0.007 * Math.abs(bob), -0.75], [0.08, Math.PI - 0.55, 0.06]);   // lower right, above the bottom 18 %
      const tags = [['SEPARATE MODE', 'l12_tag1', 'plain'], ['100 PLAYERS', 'l12_tag2', 'plain'], ['ZERO BUILD', 'l12_tag3', 'plain'], ['LIMITED-TIME MODE', 'l12_tag4', 'grey']];
      ctx.fx.draw((g) => { let y = K.NOTE_Y; for (const [txt, m, kind] of tags) { const k = K.span(ctx, m, 0.22); if (k > 0) y += HUD.tagPill(g, { text: txt, y, k, kind }) + 12; } });
    } },
  // ⑩ L13: shoulder: the person cut-out with a small blaster stands in the street; the green tick tag lands
  { name: 'D10 L13 shoulder @24.9', start: 'b14', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'shoulder', u); K.clip(ctx, 0.1, 2400);
      const P = K.P(ctx); ctx.add(P.person.root); ctx.add(P.handBlaster.root);
      P.person.root.position.copy(PL.streetPerson); P.person.root.rotation.y = Math.PI;
      P.handBlaster.root.position.copy(PL.streetPerson).add(V(0.48, 0.55, -0.12)); P.handBlaster.root.rotation.y = Math.PI / 2 + 0.2;
      const tags = [['SEPARATE MODE', 'plain'], ['100 PLAYERS', 'plain'], ['ZERO BUILD', 'plain'], ['LIMITED-TIME MODE', 'grey']];
      ctx.fx.draw((g) => { let y = K.NOTE_Y; for (const [txt, kind] of tags) y += HUD.tagPill(g, { text: txt, y, kind }) + 12; HUD.tagPill(g, { text: 'THIRD PERSON: STILL THE NORMAL MODE', y: y + 10, kind: 'tick', k: K.span(ctx, 'l13_tick', 0.22) }); });
    } },
  // ⑪ L14: topDown; purple storm outside one white circle on the lake → pinches → 2 circles; ~40 dots scatter into 2 groups
  { name: 'D11 L14 split @26.4', start: 'b15', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'topDown', u); K.clip(ctx, 5, 1200);
      const P = K.P(ctx); ctx.add(P.storm.root); ctx.add(P.dots.root);
      const shrink = K.span(ctx, 'l14_tint', 'l14_split', ctx.t, 'inOutSine');
      const pu = K.span(ctx, 'l14_split', 0.5);
      const st = K.stormPinch(pu, { r: lerp(34, 26, shrink) });
      P.storm.set({ ...st, tint: K.span(ctx, 'l14_tint', 0.35), wallH: 0, t: ctx.t });
      K.matchDots(P.dots, { count: 40, groups: [{ c: st.c1, r: st.r1 }, { c: st.c2, r: st.r2 }], prev: [{ c: [MAP.LAKE[0], MAP.LAKE[1]], r: st.r1 + 6 }], mix: K.span(ctx, 'l14_split', 'l14_scatter'), t: ctx.t, scale: 2.4 });
    } },
  // ⑫ L16: dusk; close three-quarter on the south winner: pictogram + trophy; it turns white-gold + ∞ halo spins up
  { name: 'D12 L16 infinite @30.3', start: 'b17', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'winnerClose', u); K.clip(ctx, 0.3, 2400); K.W().setShadowFocus(PL.winS, 12);
      const P = K.P(ctx); ctx.add(P.infinite.root); ctx.add(P.trophies[0].root);
      P.infinite.root.position.copy(PL.winS); P.infinite.person.face(f.pos);
      P.trophies[0].root.position.copy(PL.winS).add(V(1.9, 0, -0.4)); P.trophies[0].face(f.pos);
      P.infinite.set({ glow: K.span(ctx, 'l16_glow', 0.35), halo: K.span(ctx, 'l16_glow', 0.5), t: ctx.t });
    } },
  // ⑬ L17: aerialBay dusk; one storm circle over the NW town with ~40 dots; the comet streaks in; banner
  { name: 'D13 L17 drop @32.0', start: 'b18', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'aerialBay', u); K.clip(ctx, 1, 2400);
      const P = K.P(ctx); ctx.add(P.storm.root); ctx.add(P.dots.root); ctx.add(P.comet.root);
      const c = [MAP.TOWNS[0][0] + 4, MAP.TOWNS[0][1] - 3];   // one storm circle over the NW town; the comet lands inside it
      P.storm.set({ c1: c, r1: 19, tint: 1, wallH: 7, wallK: 0.8, t: ctx.t });
      K.matchDots(P.dots, { count: 40, groups: [{ c, r: 17 }], t: ctx.t, seed: 9, scale: 1.6 });
      K.cometFall(ctx, P.comet, { from: K.rayPoint(K.FRAMES.aerialBay(0), 0.6, -0.1, 62), to: PL.land2, t0: 'l17_comet', t1: 'l17_hit', camPos: f.pos });   // enters at the top of the frame
      ctx.fx.draw((g) => HUD.banner(g, { text: 'MATCH ALREADY UNDERWAY', y: 330, size: 54, k: K.span(ctx, 'l17_banner', 0.25) }));
    } },
  // ⑭ L18: close on the landed Infinite in a scorched ring; 5 loadout cards orbit → row; blue shield closes; 2 labels
  { name: 'D14 L18 loadout @34.9', start: 'b20', ...S,
    update(ctx, lt, u) {
      const f = K.frame(ctx, 'landClose', u); K.clip(ctx, 0.3, 2400); K.W().setShadowFocus(PL.land2, 12);
      const P = K.P(ctx); for (const o of [P.infinite, P.loadout, P.shield, P.scorch]) ctx.add(o.root);
      P.infinite.root.position.copy(PL.land2); P.infinite.person.face(f.pos); P.infinite.set({ glow: 1, halo: 1, t: ctx.t });
      P.scorch.set(PL.land2, 1, ctx.t);
      P.loadout.pose(PL.land2, K.span(ctx, 'l18_cards', 'l18_row', ctx.t) * 0.7 + 0.3 * K.span(ctx, 'l18_row', 0.3), f.pos, ctx.t);
      P.shield.root.position.copy(PL.land2).add(V(0, 1.2, 0)); P.shield.set({ k: K.span(ctx, 'l18_shield', 0.35), ripple: K.span(ctx, 'l18_shield', 0.9), t: ctx.t });
      ctx.fx.draw((g) => {
        HUD.tagPill(g, { text: 'WINNING LOADOUT: KEPT', x: 210, y: 300, k: K.span(ctx, 'l18_row', 0.25), size: 44 });
        HUD.tagPill(g, { text: '+ EXTRA SHIELD', x: 300, y: 400, k: K.span(ctx, 'l18_shield', 0.25), size: 44, kind: 'tick' });
      });
    } },
  // ⑮ L19: ringChase from LAND2; as the ring passes each chest its padlock pops off + lid flips open with a glow; vaults roll
  { name: 'D15 L19 chests @37.6', start: 'b21', ...S,
    update(ctx, lt, u) {
      const R = K.ringAt(ctx, 'l19_ring', ctx.t, 18, 60);
      const f = K.FRAMES.ringChase(K.span(ctx, 'l19_rise', 'b22'), R, [1, -0.12]);
      ctx.cam.set(f); K.clip(ctx, 1, 1600);
      K.GROUND_FX.uRing.value.set(PL.land2.x, PL.land2.z, R, R > 0 ? 1 : 0);
      const P = K.P(ctx);
      P.chests.forEach((c) => { ctx.add(c.root); const d = c.home.distanceTo(PL.land2), pass = (R - d) / 22; c.set({ lock: clamp(pass / 0.6, 0, 1), lid: clamp((pass - 0.1) / 0.35, 0, 1), glow: clamp((pass - 0.1) / 0.3, 0, 1), t: ctx.t }); });
      P.vaults.forEach((v) => { ctx.add(v.root); const d = v.home.distanceTo(PL.land2); v.set({ open: clamp((R - d) / 14, 0, 1) }); });
      ctx.fx.draw((g) => { HUD.banner(g, { text: 'LOCKED CHESTS + VAULTS: OPEN', y: 330, size: 50, k: K.span(ctx, 'l19_banner', 0.25) }); HUD.subLine(g, { text: 'for everyone in the match', y: 420, k: K.span(ctx, 'l19_banner', 0.35) }); });
    } },
  // ⑯ L20: towerLow dusk: tower left third (ring of light turning), open vault right third; 2 pin labels
  { name: 'D16 L20 tower @39.4', start: 'b22', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'towerLow', u); K.clip(ctx, 0.3, 2400); K.W().setShadowFocus(PL.tower.clone().lerp(PL.vaults[0], 0.5), 22);
      const P = K.P(ctx); ctx.add(P.tower.root); ctx.add(P.vaults[0].root);
      P.vaults[0].set({ open: 1 });
      K.label3D(ctx, PL.vaults[0].clone().add(V(0, 3.4, 1.6)), 'INFINITE VAULT', { at: 'l20_vaultpin', pin: 110, size: 46 });
      K.label3D(ctx, PL.tower.clone().add(V(0, 10.4, 0)), 'INFINITE TOWER', { at: 'l20_towerpin', pin: 70, size: 46 });
    } },
  // ⑰ L21: inside the vault room: long blaster turning in a white-gold glow on the middle pedestal; banner + sub-line
  { name: 'D17 L21 vault room @42.2', start: 'b23', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'vaultRoom', u); K.interior(ctx);
      const P = K.P(ctx); ctx.add(P.vaultRoom.root);
      P.vaultRoom.set({ t: ctx.t, pulse: Math.max(0, 1 - Math.abs(K.since(ctx, 'l21_pulse') - 0.15) / 0.35) });
      ctx.fx.draw((g) => { HUD.banner(g, { text: 'INFINITE RARITY', y: 330, size: 62, k: K.span(ctx, 'l21_banner', 0.25) }); HUD.subLine(g, { text: "strongest versions of this season's guns", y: 430, k: K.span(ctx, 'l21_banner', 0.35) }); });
    } },
  // ⑱ L22: hard cut to night: the slab "1 / THOR'S HAMMER" slams in (HUD auto: glitch, bolt behind, 9th pip overshoots)
  { name: 'D18 L22 slab 1 @44.15', start: 'b24-0.36', ...S,
    update(ctx, lt, u) { K.frame(ctx, 'hammerHero', 0); K.clip(ctx, 0.3, 2400); const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root); P.dome.set({ glow: 0.8, t: ctx.t }); } },
  // ⑲ L23: hammerHero night: the hammer head-down under the seal dome, padlock glowing; 22 pips light in step with the counter
  { name: 'D19 L23 dome @47.6', start: 'b25', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'hammerHero', u * 0.5); K.clip(ctx, 0.3, 2400); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root);
      const n = 21 * K.span(ctx, 'l23_race', 'l23_reach21', ctx.t, 'inQuad');
      P.dome.set({ pips: n, glow: 1, t: ctx.t });
      K.label3D(ctx, PL.hammer.clone().add(V(0, 2.6, -2.9)), 'MJOLNIR', { at: 'l23_pin', pin: 140, size: 48 });
      ctx.fx.draw((g) => {
        HUD.flipCounter(g, { y: 300, label: 'WINS IN A ROW', value: String(Math.floor(n)), k: K.span(ctx, 'l23_counter', 0.2), valueSize: 130 });
        HUD.quoteCard(g, { strip: 'EPIC, UPDATE NOTES', text: '“sealed until the first player anywhere in the world reaches 22 wins in a row”', x: 60, y: 1290, w: 880, size: 38, k: K.span(ctx, 'l23_quote', 0.25) });
      });
    } },
  // ⑳ H3 hit 1: the dome bursts in shards, the padlock spins away; bolt on hit 2 lifts the hammer; UNSEALED stamp
  { name: 'D20 H3 burst @50.3', start: 'b27-0.06', ...S,
    update(ctx) {
      const h = K.huss(ctx, 'b27', { double: true }); K.world(ctx, h.t);
      const f = K.frame(ctx, 'hammerHero', 0.6); K.clip(ctx, 0.3, 2400); K.W().setShadowFocus(PL.hammer, 14);
      const P = K.P(ctx); ctx.add(P.hammer.root); ctx.add(P.dome.root); ctx.add(P.bolts[0].root);
      const b1 = Math.max(0, h.t - K.tm(ctx, 'h3_hit1')), b2 = h.t - K.tm(ctx, 'h3_hit2');
      P.dome.set({ pips: 22, burst: b1, lock: clamp(b1 / 0.8, 0, 1), crack: 1, t: ctx.t, flash: Math.max(0, 1 - b1 * 6) });
      if (b2 >= 0 && b2 < 0.1) P.bolts[0].set(PL.hammer.clone().add(V(-6, 40, -2)), PL.hammer.clone().add(V(0, 3, 0)), 1, 1, f.pos, 2.2);
      const lift = b2 > 0 ? ease.outBack(clamp(b2 / 0.6, 0, 1)) : 0;
      P.hammer.root.position.copy(PL.hammer).add(V(0, 3.6 * lift + 1.4 * lift, 0)); P.hammer.root.rotation.z = Math.PI * lift; P.hammer.set({ glow: b2 > 0 ? 1 : 0 });
      ctx.fx.draw((g) => { HUD.flash(g, b2 >= 0 && b2 < 0.08 ? 0.85 : 0); HUD.stamp(g, { text: 'UNSEALED', x: 495, y: 420, rot: -0.14, lt: K.since(ctx, 'h3_unsealed'), size: 92 }); });
    } },
  // ㉑ L26: wallFace night: the 9 cards flip face-up in a 3 × 3 grid (9 top-left … 1 bottom-right), card 1 glows
  { name: 'D21 L26 cards @53.75', start: 'b29', ...S,
    update(ctx, lt, u) {
      K.frame(ctx, 'wallFace', u * 0.5);
      const P = K.P(ctx);
      P.cards9.forEach((c, i) => {
        ctx.add(c.root); const n = 9 - i, row = Math.floor(i / 3), col = i % 3;
        // 3 × 3 in the top half (rows at frame y ≈ 380 / 640 / 900, columns centred on x 495), text above it
        c.root.position.set(47.4, 14.1 - row * 2.42, -38.42 + (col - 1) * 2.05); c.root.rotation.y = -Math.PI / 2; c.root.scale.setScalar(0.66);
        c.flip(ease.outBack(K.span(ctx, `l26_card${n}`, 0.22)));
        if (n === 1) c.glow(K.span(ctx, 'l26_card1', 0.3) * (0.8 + 0.2 * Math.sin(ctx.t * 8)), '#ffd27a');
      });
      ctx.fx.draw((g) => { HUD.banner(g, { text: 'BEST CHANGE? COMMENT 1 TO 9', y: 196, size: 52, k: K.span(ctx, 'l27_text', 0.25) }); HUD.commentIcon(g, { x: 190, y: 1420, k: K.span(ctx, 'l27_icon', 0.3), t: ctx.t }); });
    } },
];

/*
 * src/fn03/props.js — fn03 copy of src/fn02/props.js (nothing imported from fn01 / fn02). fn03 ADDS (end of SIL):
 *   the 14 spot icon kinds, in reveal order ICON_KINDS = ruinsArch, shed, dishPeak, fuelPump, bluebell, chili, barrelDrop,
 *   teeth, weepFace, houseSlab, banana, columnsChest, diamond, skylineSil — plus stoneFace (grey weepFace), personCross (the
 *   healer: person + green cross), bomb, burst (star-burst puff), shop (box shop + flat canopy), mapPin.
 *   iconCanvas(kind, color, { px = 256, rim = true }) → cached 2D canvas of an icon with a white paper rim (cards, HUD).
 *   makeParticles(n, { tex: 'plus' }) → green "+" bits (plusBits); PLUS_TEX.
 * fn02 header (still true):
 * src/fn02/props.js — fn02 flat props (adapted copy of src/fn01/props.js): cut-out silhouettes that pop up like stand-up
 * cards, the numbered cards (fn02: cards9 fronts), ground arrows and dust particles. The bigger 3D props live in
 * objects.js. Build once (kit.initProps), animate with the setters every frame.
 *
 *   makeCutout(kind, { h = 3, aspect = 1, color, accent, glow = 0.18, rim = true }) → { root, pivot, plane, mat,
 *       setPop(k), face(target|yaw), billboard(camPos, camLook?) }
 *       fn02 kinds: 'person' (circle head + shoulders, no face — THE only people in fn02), 'trophy' (gold cup, 2
 *       handles), 'blasterLong' | 'blasterShort' | 'blasterStubby' (chunky toy shapes, no real / in-game model),
 *       'bottle', 'bandage', 'musicNote', 'hanger', 'bolt', plus the fn01 kinds (qmark, bubble, wave, eye…).
 *       Origin = base centre; stands up along +Y facing +Z. setPop(k): 0 = lying flat (hidden), 1 = upright.
 *       billboard(camPos, camLook): turn the card square to the lens (full 3D, works for top-down cameras — pass the
 *       camera SPEC position, not ctx.camera, which still holds the previous frame in update).
 *   makeCard(n, { w = 2.5, h = 3.4, front }) → { root, flipG, flip(k), shake(a, t), glow(k, color), pulse(k) }
 *       fn02 default fronts (front = n): 9 crowd of dots, 8 infinity sign, 7 hanger, 6 wall, 5 camera frame,
 *       4 two circles, 3 comet, 2 tower, 1 hammer. k = 0 face-down (the back with the number faces +Z), 1 face-up.
 *   makeArrow(points, { color, width = 1.6, dotted = false, y = 0.7, head = 2.6 }) → { root, set(p, alpha) }
 *   arrowPath(from, to, { curl, bend, n }) → Vector3[]
 *   makeParticles(n, { color, size, opacity, additive }) → { root, set(i, x, y, z, alpha, scale), hide(i), commit() }
 *   dustRing(P, center, k, { radius = 6, rise = 2, seed })   expanding dust ring, k 0..1
 *   dustSift(P, box, t, k, { seed })
 *   SIL                         the canvas silhouette painters (unit box), reused by objects.js / hud.js icons
 */
import * as THREE from 'three';
import { rng, clamp, lerp, smooth, ease, hash } from '../lib/util.js';
import { canvasTex, ribbonGeometry, DOT_TEX } from './world.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const C = (h) => new THREE.Color(h);
const LG = '"ITT Luckiest", sans-serif', NU = '"ITT Nunito", sans-serif';
export const INK = '#15161b', PAPER = '#f4f1e8', YEL = '#ffe14a', RED = '#ff2d2d', ORANGE = '#ff9f1a', GREEN = '#3ddc84';

// ═════════════════════════════════════════════ silhouette paths (canvas, unit box 0..1) ════════════════════════
function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export const SIL = {
  guard(g, W, H, o) {          // chess rook body, plain heater shield, spear — nothing like any game character
    const ink = o.color || INK;
    g.fillStyle = ink;
    // spear (behind, right)
    g.fillRect(W * 0.76, H * 0.06, W * 0.035, H * 0.9);
    g.beginPath(); g.moveTo(W * 0.778, H * 0.0); g.lineTo(W * 0.83, H * 0.12); g.lineTo(W * 0.726, H * 0.12); g.closePath(); g.fill();
    // rook: base, body, crown with 3 merlons
    rr(g, W * 0.2, H * 0.86, W * 0.56, H * 0.12, W * 0.03); g.fill();
    g.beginPath(); g.moveTo(W * 0.28, H * 0.87); g.lineTo(W * 0.31, H * 0.36); g.lineTo(W * 0.65, H * 0.36); g.lineTo(W * 0.68, H * 0.87); g.closePath(); g.fill();
    rr(g, W * 0.24, H * 0.27, W * 0.48, H * 0.11, W * 0.02); g.fill();
    for (let k = 0; k < 3; k++) { g.fillRect(W * (0.245 + k * 0.17), H * 0.15, W * 0.11, H * 0.14); }
    // slit window
    g.fillStyle = o.accent || YEL; g.fillRect(W * 0.465, H * 0.43, W * 0.03, H * 0.1);
    // shield (front, left) in the accent colour with an ink rim
    g.beginPath(); g.moveTo(W * 0.06, H * 0.45); g.lineTo(W * 0.42, H * 0.45); g.lineTo(W * 0.42, H * 0.64);
    g.quadraticCurveTo(W * 0.42, H * 0.82, W * 0.24, H * 0.9); g.quadraticCurveTo(W * 0.06, H * 0.82, W * 0.06, H * 0.64); g.closePath();
    g.fillStyle = o.accent || YEL; g.fill(); g.lineWidth = W * 0.025; g.strokeStyle = ink; g.stroke();
  },
  person(g, W, H, o) {         // circle head + shoulders, no face, no costume
    g.fillStyle = o.color || PAPER;
    g.beginPath(); g.arc(W * 0.5, H * 0.24, W * 0.17, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(W * 0.14, H); g.lineTo(W * 0.14, H * 0.66); g.quadraticCurveTo(W * 0.14, H * 0.46, W * 0.5, H * 0.46);
    g.quadraticCurveTo(W * 0.86, H * 0.46, W * 0.86, H * 0.66); g.lineTo(W * 0.86, H); g.closePath(); g.fill();
    if (o.sweat) {
      g.fillStyle = o.accent || '#5ec8ff';
      g.beginPath(); g.moveTo(W * 0.72, H * 0.05); g.quadraticCurveTo(W * 0.8, H * 0.15, W * 0.78, H * 0.19); g.arc(W * 0.72, H * 0.19, W * 0.06, 0, Math.PI); g.quadraticCurveTo(W * 0.64, H * 0.15, W * 0.72, H * 0.05); g.fill();
    }
  },
  fish(g, W, H, o) {
    g.fillStyle = o.color || '#e9f6ff';
    g.beginPath(); g.ellipse(W * 0.45, H * 0.5, W * 0.33, H * 0.3, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(W * 0.72, H * 0.5); g.lineTo(W * 0.98, H * 0.18); g.lineTo(W * 0.98, H * 0.82); g.closePath(); g.fill();
    g.fillStyle = o.accent || '#1d5fb8'; g.beginPath(); g.arc(W * 0.27, H * 0.43, W * 0.045, 0, Math.PI * 2); g.fill();
  },
  wave(g, W, H, o) {
    g.fillStyle = o.color || '#3b9be8';
    g.beginPath(); g.moveTo(0, H);
    for (let k = 0; k <= 40; k++) { const x = k / 40; g.lineTo(W * x, H * (0.45 - 0.16 * Math.sin(x * Math.PI * 3.2) - 0.06 * Math.sin(x * 11))); }
    g.lineTo(W, H); g.closePath(); g.fill();
    g.strokeStyle = o.accent || '#bfe8ff'; g.lineWidth = H * 0.05; g.beginPath();
    for (let k = 0; k <= 40; k++) { const x = k / 40; const y = H * (0.45 - 0.16 * Math.sin(x * Math.PI * 3.2) - 0.06 * Math.sin(x * 11)); k ? g.lineTo(W * x, y) : g.moveTo(W * x, y); }
    g.stroke();
  },
  qmark(g, W, H, o) {
    g.font = `${Math.round(H * 0.95)}px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = H * 0.09; g.lineJoin = 'round'; g.strokeStyle = o.color || INK; g.strokeText('?', W / 2, H * 0.56);
    g.fillStyle = o.accent || YEL; g.fillText('?', W / 2, H * 0.56);
  },
  eye(g, W, H, o) {            // an ellipse and a circle, nothing more
    g.fillStyle = o.color || '#fff0c8'; g.beginPath(); g.ellipse(W / 2, H / 2, W * 0.46, H * 0.28, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = o.accent || INK; g.beginPath(); g.arc(W / 2 + (o.px || 0) * W * 0.2, H / 2, H * 0.2, 0, Math.PI * 2); g.fill();
  },
  bars(g, W, H, o) {
    g.fillStyle = o.color || INK;
    for (let k = 0; k < 5; k++) g.fillRect(W * (0.08 + k * 0.2), 0, W * 0.07, H);
    g.fillRect(0, H * 0.04, W, H * 0.06); g.fillRect(0, H * 0.9, W, H * 0.06);
  },
  personSweat(g, W, H, o) { SIL.person(g, W, H, { ...o, sweat: true }); },
  bubble(g, W, H, o) {
    g.fillStyle = o.color || PAPER; rr(g, W * 0.04, H * 0.04, W * 0.92, H * 0.7, H * 0.18); g.fill();
    g.beginPath(); g.moveTo(W * 0.24, H * 0.7); g.lineTo(W * 0.16, H * 0.96); g.lineTo(W * 0.42, H * 0.72); g.closePath(); g.fill();
  },
  tileTrees(g, W, H, o) { const c = o.color || '#2f6b3c'; g.fillStyle = c; for (const [x, s] of [[0.3, 1], [0.52, 1.25], [0.72, 0.9]]) { g.beginPath(); g.moveTo(W * x, H * (0.62 - 0.3 * s)); g.lineTo(W * (x + 0.11 * s), H * 0.62); g.lineTo(W * (x - 0.11 * s), H * 0.62); g.closePath(); g.fill(); g.fillRect(W * (x - 0.015), H * 0.62, W * 0.03, H * 0.06); } },
  tileDunes(g, W, H, o) { g.fillStyle = o.color || '#c9932e'; g.beginPath(); g.moveTo(W * 0.12, H * 0.68); g.quadraticCurveTo(W * 0.32, H * 0.3, W * 0.52, H * 0.68); g.quadraticCurveTo(W * 0.68, H * 0.42, W * 0.88, H * 0.68); g.closePath(); g.fill(); g.beginPath(); g.arc(W * 0.74, H * 0.3, W * 0.07, 0, Math.PI * 2); g.fill(); },
  tileSnow(g, W, H, o) { g.fillStyle = o.color || '#5b6b8c'; g.beginPath(); g.moveTo(W * 0.1, H * 0.7); g.lineTo(W * 0.42, H * 0.26); g.lineTo(W * 0.6, H * 0.5); g.lineTo(W * 0.7, H * 0.38); g.lineTo(W * 0.92, H * 0.7); g.closePath(); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(W * 0.42, H * 0.26); g.lineTo(W * 0.52, H * 0.4); g.lineTo(W * 0.46, H * 0.37); g.lineTo(W * 0.4, H * 0.41); g.lineTo(W * 0.34, H * 0.37); g.closePath(); g.fill(); },
  tileRoofs(g, W, H, o) { g.fillStyle = o.color || '#c9533f'; for (const [x, s] of [[0.28, 1], [0.52, 1.2], [0.75, 0.9]]) { g.fillRect(W * (x - 0.09 * s), H * (0.68 - 0.16 * s), W * 0.18 * s, H * 0.16 * s); g.beginPath(); g.moveTo(W * (x - 0.12 * s), H * (0.68 - 0.16 * s)); g.lineTo(W * x, H * (0.68 - 0.3 * s)); g.lineTo(W * (x + 0.12 * s), H * (0.68 - 0.16 * s)); g.closePath(); g.fill(); } },
  tileArrow(g, W, H, o) { // map tiles + an arrow (card 2 BIGGER MAP)
    g.fillStyle = o.color || '#3b7fd0';
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { rr(g, W * (0.14 + i * 0.25), H * (0.3 + j * 0.25), W * 0.22, H * 0.22, W * 0.02); g.fill(); }
    g.fillStyle = o.accent || YEL; g.beginPath(); g.moveTo(W * 0.66, H * 0.42); g.lineTo(W * 0.84, H * 0.42); g.lineTo(W * 0.84, H * 0.34); g.lineTo(W * 0.96, H * 0.5); g.lineTo(W * 0.84, H * 0.66); g.lineTo(W * 0.84, H * 0.58); g.lineTo(W * 0.66, H * 0.58); g.closePath(); g.fill();
  },
  fogLights(g, W, H, o) { // red lights in fog (card 3 DANGER): a dark fog cloud with 3 big glowing red pairs
    g.fillStyle = '#2b2a3c';
    for (const [x, y, r] of [[0.3, 0.56, 0.2], [0.5, 0.44, 0.25], [0.7, 0.55, 0.21], [0.5, 0.64, 0.24], [0.2, 0.68, 0.14], [0.8, 0.68, 0.14]]) { g.beginPath(); g.arc(W * x, H * y, W * r, 0, Math.PI * 2); g.fill(); }
    g.fillRect(W * 0.06, H * 0.64, W * 0.88, H * 0.18);
    for (const [x, y, s] of [[0.33, 0.5, 1], [0.66, 0.46, 0.9], [0.5, 0.68, 1.1]]) for (const sd of [-1, 1]) {
      const cx = W * (x + sd * 0.065 * s), cy = H * y, R = W * 0.085 * s;
      const rg = g.createRadialGradient(cx, cy, 0, cx, cy, R);
      rg.addColorStop(0, 'rgba(255,90,60,1)'); rg.addColorStop(0.35, 'rgba(255,40,20,0.75)'); rg.addColorStop(1, 'rgba(255,30,10,0)');
      g.fillStyle = rg; g.fillRect(cx - R, cy - R, R * 2, R * 2);
      g.fillStyle = '#ffd2c4'; g.beginPath(); g.arc(cx, cy, W * 0.026 * s, 0, Math.PI * 2); g.fill();
    }
  },
  eyeBars(g, W, H, o) { SIL.eye(g, W, H, { color: '#fff0c8', accent: INK }); SIL.bars(g, W, H, { color: o.color || INK }); },
  // ─── fn02 ───────────────────────────────────────────────────────────────────────────────────────────────────────
  trophy(g, W, H, o) {          // plain cup with 2 handles, stem and a 2-step base (no crown, no umbrella)
    const c = o.color || '#ffc533', d = o.accent || '#c98a12';
    g.lineCap = 'round';
    g.strokeStyle = c; g.lineWidth = W * 0.075;
    g.beginPath(); g.arc(W * 0.2, H * 0.27, W * 0.13, Math.PI * 0.5, Math.PI * 1.5); g.stroke();
    g.beginPath(); g.arc(W * 0.8, H * 0.27, W * 0.13, -Math.PI * 0.5, Math.PI * 0.5); g.stroke();
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.18, H * 0.08); g.lineTo(W * 0.82, H * 0.08); g.lineTo(W * 0.8, H * 0.3); g.quadraticCurveTo(W * 0.74, H * 0.56, W * 0.5, H * 0.6); g.quadraticCurveTo(W * 0.26, H * 0.56, W * 0.2, H * 0.3); g.closePath(); g.fill();
    g.fillRect(W * 0.44, H * 0.58, W * 0.12, H * 0.16);
    rr(g, W * 0.3, H * 0.73, W * 0.4, H * 0.08, W * 0.02); g.fill();
    rr(g, W * 0.22, H * 0.82, W * 0.56, H * 0.12, W * 0.025); g.fill();
    g.fillStyle = d; g.globalAlpha = 0.55;
    g.beginPath(); g.moveTo(W * 0.62, H * 0.1); g.lineTo(W * 0.78, H * 0.1); g.lineTo(W * 0.765, H * 0.3); g.quadraticCurveTo(W * 0.72, H * 0.5, W * 0.56, H * 0.57); g.quadraticCurveTo(W * 0.68, H * 0.42, W * 0.62, H * 0.1); g.fill();
    g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,0.75)'; rr(g, W * 0.27, H * 0.12, W * 0.06, H * 0.26, W * 0.03); g.fill();
  },
  blasterLong(g, W, H, o) {     // long toy blaster: barrel, body, scope block, grip, stock
    const c = o.color || '#3a4152', a = o.accent || '#ff8a1f';
    g.fillStyle = c;
    rr(g, W * 0.3, H * 0.36, W * 0.58, H * 0.14, H * 0.04); g.fill();             // barrel
    rr(g, W * 0.16, H * 0.3, W * 0.36, H * 0.3, H * 0.06); g.fill();              // body
    rr(g, W * 0.24, H * 0.16, W * 0.2, H * 0.12, H * 0.04); g.fill();             // scope
    g.beginPath(); g.moveTo(W * 0.3, H * 0.58); g.lineTo(W * 0.42, H * 0.58); g.lineTo(W * 0.38, H * 0.86); g.lineTo(W * 0.27, H * 0.86); g.closePath(); g.fill();   // grip
    g.beginPath(); g.moveTo(W * 0.18, H * 0.34); g.lineTo(W * 0.02, H * 0.42); g.lineTo(W * 0.02, H * 0.62); g.lineTo(W * 0.18, H * 0.56); g.closePath(); g.fill();   // stock
    g.fillStyle = a; rr(g, W * 0.86, H * 0.34, W * 0.1, H * 0.18, H * 0.04); g.fill(); rr(g, W * 0.2, H * 0.38, W * 0.06, H * 0.1, H * 0.03); g.fill();
  },
  blasterShort(g, W, H, o) {    // short toy blaster (pistol-sized)
    const c = o.color || '#3a4152', a = o.accent || '#3ddc84';
    g.fillStyle = c;
    rr(g, W * 0.12, H * 0.22, W * 0.7, H * 0.26, H * 0.08); g.fill();
    g.beginPath(); g.moveTo(W * 0.2, H * 0.44); g.lineTo(W * 0.46, H * 0.44); g.lineTo(W * 0.4, H * 0.9); g.lineTo(W * 0.14, H * 0.9); g.closePath(); g.fill();
    g.fillStyle = a; rr(g, W * 0.78, H * 0.24, W * 0.14, H * 0.22, H * 0.05); g.fill(); rr(g, W * 0.24, H * 0.27, W * 0.3, H * 0.06, H * 0.03); g.fill();
  },
  blasterStubby(g, W, H, o) {   // stubby toy blaster: fat drum body, big round muzzle
    const c = o.color || '#3a4152', a = o.accent || '#5ec8ff';
    g.fillStyle = c;
    rr(g, W * 0.1, H * 0.2, W * 0.62, H * 0.38, H * 0.12); g.fill();
    g.beginPath(); g.moveTo(W * 0.22, H * 0.52); g.lineTo(W * 0.44, H * 0.52); g.lineTo(W * 0.4, H * 0.9); g.lineTo(W * 0.18, H * 0.9); g.closePath(); g.fill();
    g.fillStyle = a; g.beginPath(); g.arc(W * 0.78, H * 0.39, H * 0.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = c; g.beginPath(); g.arc(W * 0.8, H * 0.39, H * 0.09, 0, Math.PI * 2); g.fill();
  },
  bottle(g, W, H, o) {          // plain bottle: round body, neck, cap
    const c = o.color || '#5ec8ff', a = o.accent || '#f4f1e8';
    g.fillStyle = a; rr(g, W * 0.38, H * 0.04, W * 0.24, H * 0.1, W * 0.03); g.fill();
    g.fillStyle = c; g.fillRect(W * 0.41, H * 0.13, W * 0.18, H * 0.16);
    g.beginPath(); g.arc(W * 0.5, H * 0.62, W * 0.32, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.moveTo(W * 0.41, H * 0.27); g.lineTo(W * 0.59, H * 0.27); g.lineTo(W * 0.72, H * 0.4); g.lineTo(W * 0.28, H * 0.4); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(W * 0.38, H * 0.55, W * 0.06, H * 0.1, -0.4, 0, Math.PI * 2); g.fill();
  },
  bandage(g, W, H, o) {         // a roll of bandage with its loose tail
    const c = o.color || '#f4f1e8', a = o.accent || '#c9c2b0';
    g.fillStyle = c; g.beginPath(); g.moveTo(W * 0.5, H * 0.78); g.lineTo(W * 0.96, H * 0.66); g.lineTo(W * 0.96, H * 0.86); g.lineTo(W * 0.5, H * 0.94); g.closePath(); g.fill();
    g.beginPath(); g.arc(W * 0.42, H * 0.5, W * 0.36, 0, Math.PI * 2); g.fill();
    g.strokeStyle = a; g.lineWidth = W * 0.03; for (const r of [0.28, 0.2]) { g.beginPath(); g.arc(W * 0.42, H * 0.5, W * r, 0, Math.PI * 2); g.stroke(); }
    g.fillStyle = a; g.beginPath(); g.arc(W * 0.42, H * 0.5, W * 0.1, 0, Math.PI * 2); g.fill();
  },
  musicNote(g, W, H, o) {       // a plain eighth note
    const c = o.color || '#ffe14a';
    g.fillStyle = c; g.beginPath(); g.ellipse(W * 0.36, H * 0.8, W * 0.2, H * 0.13, -0.4, 0, Math.PI * 2); g.fill();
    g.fillRect(W * 0.5, H * 0.1, W * 0.08, H * 0.7);
    g.beginPath(); g.moveTo(W * 0.58, H * 0.1); g.quadraticCurveTo(W * 0.92, H * 0.22, W * 0.82, H * 0.5); g.quadraticCurveTo(W * 0.8, H * 0.3, W * 0.58, H * 0.3); g.closePath(); g.fill();
  },
  hanger(g, W, H, o) {          // a coat hanger (the locker card)
    const c = o.color || INK;
    g.strokeStyle = c; g.lineWidth = W * 0.06; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.arc(W * 0.5, H * 0.24, W * 0.09, Math.PI, Math.PI * 2.35); g.stroke();
    g.beginPath(); g.moveTo(W * 0.5, H * 0.36); g.lineTo(W * 0.08, H * 0.72); g.lineTo(W * 0.92, H * 0.72); g.closePath(); g.stroke();
  },
  bolt(g, W, H, o) {            // a jagged lightning cut-out
    g.fillStyle = o.color || '#fff6c8';
    g.beginPath(); g.moveTo(W * 0.62, 0); g.lineTo(W * 0.22, H * 0.52); g.lineTo(W * 0.48, H * 0.52); g.lineTo(W * 0.3, H); g.lineTo(W * 0.8, H * 0.4); g.lineTo(W * 0.54, H * 0.4); g.lineTo(W * 0.78, 0); g.closePath(); g.fill();
  },
  crowdDots(g, W, H, o) {       // card 9: a crowd of dots
    const r = rng(19), c = o.color || '#3a4152';
    for (let k = 0; k < 120; k++) { const x = 0.08 + r() * 0.84, y = 0.18 + r() * 0.66; if (Math.hypot((x - 0.5) / 0.46, (y - 0.51) / 0.36) > 1) continue; g.fillStyle = k % 9 === 0 ? (o.accent || '#ff8a1f') : c; g.beginPath(); g.arc(W * x, H * y, W * 0.028, 0, Math.PI * 2); g.fill(); }
  },
  infinitySign(g, W, H, o) {    // card 8: a sideways 8
    g.strokeStyle = o.color || '#f2b705'; g.lineWidth = W * 0.12; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, d = 1 + Math.sin(a) * Math.sin(a); const x = Math.cos(a) / d, y = Math.sin(a) * Math.cos(a) / d; const px = W * (0.5 + 0.4 * x), py = H * (0.5 + 0.55 * y); i ? g.lineTo(px, py) : g.moveTo(px, py); } g.closePath(); g.stroke();
  },
  wallSil(g, W, H, o) {         // card 6: a long wall with fog and a '?' behind it
    g.fillStyle = '#c9c6d8'; g.beginPath(); for (const [x, y, r] of [[0.3, 0.38, 0.16], [0.55, 0.32, 0.2], [0.8, 0.4, 0.16]]) { g.moveTo(W * (x + r), H * y); g.arc(W * x, H * y, W * r, 0, Math.PI * 2); } g.fill();
    g.font = `${Math.round(H * 0.3)}px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#8b86a8'; g.fillText('?', W * 0.56, H * 0.34);
    g.fillStyle = o.color || '#4a505c'; g.fillRect(W * 0.04, H * 0.46, W * 0.92, H * 0.4);
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let k = 0; k < 6; k++) g.fillRect(W * (0.07 + k * 0.155), H * 0.48, W * 0.12, H * 0.17); for (let k = 0; k < 5; k++) g.fillRect(W * (0.145 + k * 0.155), H * 0.67, W * 0.12, H * 0.17);
    g.fillStyle = '#ffb24a'; g.fillRect(W * 0.04, H * 0.44, W * 0.92, H * 0.025);
  },
  camFrame(g, W, H, o) {        // card 5 (first person): a plain camera, no crosshair / no dot
    const ink = o.color || INK;
    g.fillStyle = ink; rr(g, W * 0.3, H * 0.24, W * 0.22, H * 0.1, W * 0.03); g.fill();          // viewfinder bump
    rr(g, W * 0.08, H * 0.3, W * 0.84, H * 0.48, W * 0.07); g.fill();                             // body
    g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(W * 0.5, H * 0.54, W * 0.2, 0, Math.PI * 2); g.fill();   // lens ring
    g.fillStyle = ink; g.beginPath(); g.arc(W * 0.5, H * 0.54, W * 0.14, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.beginPath(); g.arc(W * 0.45, H * 0.5, W * 0.035, 0, Math.PI * 2); g.fill();   // glint
  },
  twoCircles(g, W, H, o) {      // card 4: two safe circles
    g.fillStyle = 'rgba(122,63,224,0.85)'; rr(g, W * 0.02, H * 0.12, W * 0.96, H * 0.76, W * 0.08); g.fill();
    for (const [x, y] of [[0.36, 0.34], [0.64, 0.66]]) { g.fillStyle = '#f4f1e8'; g.beginPath(); g.arc(W * x, H * y, W * 0.2, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = W * 0.03; g.stroke(); }
  },
  cometSil(g, W, H, o) {        // card 3: a falling comet
    const grd = g.createLinearGradient(W * 0.08, H * 0.08, W * 0.66, H * 0.66); grd.addColorStop(0, 'rgba(255,214,120,0)'); grd.addColorStop(1, o.color || '#ffcf5a');
    g.fillStyle = grd; g.beginPath(); g.moveTo(W * 0.06, H * 0.12); g.lineTo(W * 0.74, H * 0.6); g.lineTo(W * 0.6, H * 0.74); g.closePath(); g.fill();
    g.fillStyle = o.color || '#ffcf5a'; g.beginPath(); g.arc(W * 0.7, H * 0.7, W * 0.12, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(W * 0.7, H * 0.7, W * 0.06, 0, Math.PI * 2); g.fill();
    g.strokeStyle = o.color || '#ffcf5a'; g.lineWidth = W * 0.03; g.beginPath(); g.ellipse(W * 0.7, H * 0.86, W * 0.26, H * 0.05, 0, 0, Math.PI * 2); g.stroke();
  },
  towerSil(g, W, H, o) {        // card 2: an obelisk with a ring of light at its top
    g.fillStyle = o.color || '#4a505c'; g.beginPath(); g.moveTo(W * 0.42, H * 0.2); g.lineTo(W * 0.58, H * 0.2); g.lineTo(W * 0.64, H * 0.92); g.lineTo(W * 0.36, H * 0.92); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W * 0.42, H * 0.2); g.lineTo(W * 0.5, H * 0.08); g.lineTo(W * 0.58, H * 0.2); g.closePath(); g.fill();
    g.strokeStyle = o.accent || '#ffcf5a'; g.lineWidth = W * 0.04; g.beginPath(); g.ellipse(W * 0.5, H * 0.18, W * 0.28, H * 0.06, 0, 0, Math.PI * 2); g.stroke();
  },
  hammerSil(g, W, H, o) {       // card 1: a plain hammer (box head, round handle)
    g.fillStyle = o.accent || '#7a5a3e'; rr(g, W * 0.45, H * 0.36, W * 0.1, H * 0.58, W * 0.04); g.fill();
    g.fillStyle = o.color || '#9aa3b5'; rr(g, W * 0.16, H * 0.12, W * 0.68, H * 0.28, W * 0.05); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(W * 0.2, H * 0.15, W * 0.6, H * 0.05);
  },
};

// ═════════════════════════════════════════════ fn03: the 14 spot icons + extra cut-outs ════════════════════════
// Our own flat generic silhouettes (script §2.4 table). Each paints in o.color (the spot's accent) with o.accent for small
// details, inside the unit box (W × H). The same painter serves the 2D card icon (iconCanvas) and the 3D stand-up cut-out
// (makeCutout(kind)). Nothing here copies any game's art, logo or character.
const dk = (o, a = 0.32) => (o.rimPass ? o.color : `rgba(10,12,20,${a})`);   // detail ink (white in the rim pass)
Object.assign(SIL, {
  ruinsArch(g, W, H, o) {       // a broken stone arch standing in a ring of water
    const c = o.color || '#3fe0d0';
    g.fillStyle = c; g.globalAlpha = 1;
    g.beginPath(); g.ellipse(W * 0.5, H * 0.86, W * 0.47, H * 0.11, 0, 0, Math.PI * 2); g.fill();          // the water ring
    g.fillStyle = dk(o, 0.45); g.beginPath(); g.ellipse(W * 0.5, H * 0.86, W * 0.3, H * 0.06, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = c;
    g.fillRect(W * 0.2, H * 0.34, W * 0.16, H * 0.52);                                                  // left pillar
    g.fillRect(W * 0.64, H * 0.5, W * 0.16, H * 0.36);                                                  // right pillar (broken lower)
    g.beginPath(); g.moveTo(W * 0.2, H * 0.36); g.quadraticCurveTo(W * 0.24, H * 0.1, W * 0.5, H * 0.1); // arch: left half + a stub
    g.lineTo(W * 0.56, H * 0.12); g.lineTo(W * 0.52, H * 0.2); g.lineTo(W * 0.58, H * 0.25); g.quadraticCurveTo(W * 0.4, H * 0.22, W * 0.36, H * 0.38); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(W * 0.64, H * 0.52); g.lineTo(W * 0.7, H * 0.44); g.lineTo(W * 0.74, H * 0.48); g.lineTo(W * 0.8, H * 0.43); g.lineTo(W * 0.8, H * 0.52); g.closePath(); g.fill();
    g.fillStyle = dk(o); for (const y of [0.5, 0.66]) { g.fillRect(W * 0.2, H * y, W * 0.16, H * 0.018); } g.fillRect(W * 0.64, H * 0.68, W * 0.16, H * 0.018);
  },
  shed(g, W, H, o) {            // a plain shed with one small crate
    const c = o.color || '#5fd35a';
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.06, H * 0.44); g.lineTo(W * 0.38, H * 0.16); g.lineTo(W * 0.7, H * 0.44); g.closePath(); g.fill();   // roof
    g.fillRect(W * 0.11, H * 0.42, W * 0.54, H * 0.48);                                                 // walls
    rr(g, W * 0.7, H * 0.66, W * 0.24, H * 0.24, W * 0.02); g.fill();                                  // crate
    g.fillStyle = dk(o, 0.45); rr(g, W * 0.29, H * 0.6, W * 0.18, H * 0.3, W * 0.015); g.fill();       // door
    g.fillStyle = dk(o); g.fillRect(W * 0.7, H * 0.77, W * 0.24, H * 0.022); g.fillRect(W * 0.81, H * 0.66, W * 0.022, H * 0.24);
  },
  dishPeak(g, W, H, o) {        // a satellite dish on a snowy peak
    const c = o.color || '#f2f6ff';
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.02, H * 0.96); g.lineTo(W * 0.46, H * 0.5); g.lineTo(W * 0.58, H * 0.62); g.lineTo(W * 0.68, H * 0.54); g.lineTo(W * 0.98, H * 0.96); g.closePath(); g.fill();   // peak
    g.fillStyle = dk(o, 0.3); g.beginPath(); g.moveTo(W * 0.46, H * 0.5); g.lineTo(W * 0.54, H * 0.96); g.lineTo(W * 0.3, H * 0.96); g.closePath(); g.fill();   // shaded flank
    g.fillStyle = c; g.fillRect(W * 0.44, H * 0.36, W * 0.05, H * 0.17);                               // mast
    g.save(); g.translate(W * 0.47, H * 0.3); g.rotate(-0.6);
    g.beginPath(); g.ellipse(0, 0, W * 0.27, H * 0.2, 0, 0, Math.PI * 2); g.fill();                   // the dish face (big, tilted)
    g.fillStyle = dk(o, 0.28); g.beginPath(); g.ellipse(W * 0.02, H * 0.015, W * 0.19, H * 0.13, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = o.rimPass ? c : dk(o, 0.55); g.lineWidth = W * 0.022; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W * 0.0, 0); g.lineTo(W * 0.0, -H * 0.2); g.stroke();                     // feed arm
    g.fillStyle = o.rimPass ? c : '#ff3b3b'; g.beginPath(); g.arc(0, -H * 0.22, W * 0.035, 0, Math.PI * 2); g.fill();
    g.restore();
  },
  fuelPump(g, W, H, o) {        // a fuel pump. No sign, no logo
    const c = o.color || '#ff8a2a';
    g.fillStyle = c;
    rr(g, W * 0.22, H * 0.1, W * 0.4, H * 0.8, W * 0.05); g.fill();                                    // body
    rr(g, W * 0.16, H * 0.86, W * 0.52, H * 0.08, W * 0.02); g.fill();                                 // base
    g.strokeStyle = c; g.lineWidth = W * 0.055; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W * 0.62, H * 0.3); g.quadraticCurveTo(W * 0.86, H * 0.32, W * 0.84, H * 0.56); g.lineTo(W * 0.84, H * 0.7); g.stroke();   // hose
    rr(g, W * 0.76, H * 0.62, W * 0.14, H * 0.14, W * 0.03); g.fill();                                 // nozzle
    g.fillStyle = dk(o, 0.42); rr(g, W * 0.29, H * 0.18, W * 0.26, H * 0.2, W * 0.03); g.fill();       // blank screen
    g.fillStyle = dk(o, 0.25); g.fillRect(W * 0.29, H * 0.5, W * 0.26, H * 0.03); g.fillRect(W * 0.29, H * 0.58, W * 0.26, H * 0.03);
  },
  bluebell(g, W, H, o) {        // a bell-shaped flower on a stem
    const c = o.color || '#4f8dff';
    g.strokeStyle = c; g.lineWidth = W * 0.05; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W * 0.42, H * 0.96); g.quadraticCurveTo(W * 0.36, H * 0.4, W * 0.62, H * 0.2); g.stroke();   // stem
    g.fillStyle = c;
    g.beginPath(); g.ellipse(W * 0.3, H * 0.74, W * 0.1, H * 0.2, -0.5, 0, Math.PI * 2); g.fill();     // leaf
    g.save(); g.translate(W * 0.64, H * 0.24);                                                          // the bell hangs from the tip
    g.beginPath(); g.moveTo(-W * 0.12, 0); g.quadraticCurveTo(-W * 0.16, H * 0.3, -W * 0.26, H * 0.44); g.lineTo(-W * 0.18, H * 0.4);
    g.lineTo(-W * 0.1, H * 0.48); g.lineTo(0, H * 0.4); g.lineTo(W * 0.1, H * 0.48); g.lineTo(W * 0.18, H * 0.4); g.lineTo(W * 0.26, H * 0.44);
    g.quadraticCurveTo(W * 0.16, H * 0.3, W * 0.12, 0); g.quadraticCurveTo(0, -H * 0.08, -W * 0.12, 0); g.closePath(); g.fill();
    g.fillStyle = dk(o, 0.25); g.beginPath(); g.moveTo(W * 0.02, H * 0.02); g.quadraticCurveTo(W * 0.1, H * 0.25, W * 0.06, H * 0.42); g.lineTo(W * 0.0, H * 0.4); g.quadraticCurveTo(W * 0.04, H * 0.2, W * 0.02, H * 0.02); g.fill();
    g.restore();
  },
  chili(g, W, H, o) {           // a chili pepper with a small flame at its tip
    const c = o.color || '#ff3b2f', a = o.accent || '#ffcf3a';
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.24, H * 0.24); g.quadraticCurveTo(W * 0.62, H * 0.2, W * 0.66, H * 0.56); g.quadraticCurveTo(W * 0.7, H * 0.84, W * 0.9, H * 0.92);
    g.quadraticCurveTo(W * 0.5, H * 0.96, W * 0.36, H * 0.6); g.quadraticCurveTo(W * 0.3, H * 0.42, W * 0.2, H * 0.36); g.closePath(); g.fill();   // the pod
    g.fillStyle = o.rimPass ? c : '#3ddc84'; g.beginPath(); g.ellipse(W * 0.2, H * 0.28, W * 0.09, H * 0.06, -0.6, 0, Math.PI * 2); g.fill(); g.fillRect(W * 0.1, H * 0.1, W * 0.05, H * 0.18);   // cap + stalk
    g.fillStyle = o.rimPass ? c : a;                                                                     // flame at the tip
    g.beginPath(); g.moveTo(W * 0.84, H * 0.9); g.quadraticCurveTo(W * 0.78, H * 0.72, W * 0.9, H * 0.6); g.quadraticCurveTo(W * 0.9, H * 0.72, W * 0.97, H * 0.7); g.quadraticCurveTo(W * 1.0, H * 0.84, W * 0.92, H * 0.92); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(W * 0.46, H * 0.4, W * 0.04, H * 0.12, -0.5, 0, Math.PI * 2); g.fill();
  },
  barrelDrop(g, W, H, o) {      // a barrel with a drop on it
    const c = o.color || '#5ec8ff', a = o.accent;
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.2, H * 0.08); g.quadraticCurveTo(W * 0.1, H * 0.5, W * 0.2, H * 0.92); g.lineTo(W * 0.8, H * 0.92); g.quadraticCurveTo(W * 0.9, H * 0.5, W * 0.8, H * 0.08); g.closePath(); g.fill();
    g.fillStyle = dk(o, 0.35); for (const y of [0.2, 0.78]) g.fillRect(W * 0.14, H * y, W * 0.72, H * 0.045);
    g.fillStyle = o.rimPass ? c : (a || '#ffffff');
    g.beginPath(); g.moveTo(W * 0.5, H * 0.3); g.quadraticCurveTo(W * 0.64, H * 0.5, W * 0.62, H * 0.58); g.arc(W * 0.5, H * 0.58, W * 0.12, 0, Math.PI); g.quadraticCurveTo(W * 0.36, H * 0.5, W * 0.5, H * 0.3); g.fill();
  },
  teeth(g, W, H, o) {           // 2 rows of zig-zag teeth, open
    const c = o.color || '#b8c0cc';
    g.fillStyle = c;
    const jaw = (y0, dir) => {
      g.beginPath(); g.moveTo(W * 0.06, y0); g.lineTo(W * 0.94, y0); g.lineTo(W * 0.94, y0 - dir * H * 0.12);
      g.quadraticCurveTo(W * 0.5, y0 - dir * H * 0.2, W * 0.06, y0 - dir * H * 0.12); g.closePath(); g.fill();
      g.beginPath(); for (let k = 0; k < 6; k++) { const x0 = 0.1 + k * 0.135; g.moveTo(W * x0, y0); g.lineTo(W * (x0 + 0.0675), y0 + dir * H * 0.17); g.lineTo(W * (x0 + 0.135), y0); } g.fill();
    };
    jaw(H * 0.34, 1); jaw(H * 0.7, -1);
    g.fillStyle = dk(o, 0.3); g.fillRect(W * 0.06, H * 0.31, W * 0.88, H * 0.03); g.fillRect(W * 0.06, H * 0.7, W * 0.88, H * 0.03);
  },
  weepFace(g, W, H, o) {        // an oval face, 2 closed-eye lines, one tear
    const c = o.color || '#5aa0ff', a = o.accent;
    g.fillStyle = c; g.beginPath(); g.ellipse(W * 0.5, H * 0.5, W * 0.36, H * 0.44, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = dk(o, 0.6); g.lineWidth = W * 0.045; g.lineCap = 'round';
    for (const x of [0.35, 0.65]) { g.beginPath(); g.arc(W * x, H * 0.4, W * 0.08, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
    g.beginPath(); g.moveTo(W * 0.4, H * 0.72); g.quadraticCurveTo(W * 0.5, H * 0.66, W * 0.6, H * 0.72); g.stroke();
    g.fillStyle = o.rimPass ? c : (a || '#dff3ff');
    g.beginPath(); g.moveTo(W * 0.66, H * 0.5); g.quadraticCurveTo(W * 0.74, H * 0.62, W * 0.72, H * 0.66); g.arc(W * 0.66, H * 0.66, W * 0.06, 0, Math.PI); g.quadraticCurveTo(W * 0.58, H * 0.62, W * 0.66, H * 0.5); g.fill();
  },
  houseSlab(g, W, H, o) {       // a small house in front of a tall slab
    const c = o.color || '#ffb23a';
    g.fillStyle = dk(o, 0.38); g.fillRect(W * 0.44, H * 0.04, W * 0.42, H * 0.9);                     // the tall slab (darker)
    g.fillStyle = c; g.globalAlpha = o.rimPass ? 1 : 0.55; g.fillRect(W * 0.44, H * 0.04, W * 0.42, H * 0.9); g.globalAlpha = 1;
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.06, H * 0.58); g.lineTo(W * 0.3, H * 0.38); g.lineTo(W * 0.54, H * 0.58); g.closePath(); g.fill();
    g.fillRect(W * 0.1, H * 0.56, W * 0.4, H * 0.38);
    g.fillStyle = dk(o, 0.5); rr(g, W * 0.24, H * 0.7, W * 0.12, H * 0.24, W * 0.01); g.fill();
    g.fillStyle = o.rimPass ? c : '#fff3c4'; for (let k = 0; k < 3; k++) g.fillRect(W * 0.6, H * (0.14 + k * 0.12), W * 0.1, H * 0.05);   // lamps on the slab
  },
  banana(g, W, H, o) {          // a plain banana. No face, no arms, no legs
    const c = o.color || '#ffe14a';
    g.fillStyle = c;
    g.beginPath(); g.moveTo(W * 0.14, H * 0.3); g.quadraticCurveTo(W * 0.2, H * 0.86, W * 0.78, H * 0.82); g.quadraticCurveTo(W * 0.92, H * 0.78, W * 0.9, H * 0.7);
    g.quadraticCurveTo(W * 0.4, H * 0.72, W * 0.3, H * 0.28); g.closePath(); g.fill();
    g.fillStyle = o.rimPass ? c : '#6b4a2a'; g.fillRect(W * 0.13, H * 0.18, W * 0.08, H * 0.13); g.beginPath(); g.ellipse(W * 0.91, H * 0.74, W * 0.03, H * 0.035, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = dk(o, 0.22); g.lineWidth = W * 0.02; g.beginPath(); g.moveTo(W * 0.24, H * 0.42); g.quadraticCurveTo(W * 0.34, H * 0.74, W * 0.74, H * 0.77); g.stroke();
  },
  columnsChest(g, W, H, o) {    // 2 broken columns and a chest
    const c = o.color || '#a978ff';
    g.fillStyle = c;
    g.fillRect(W * 0.1, H * 0.28, W * 0.16, H * 0.62); g.beginPath(); g.moveTo(W * 0.1, H * 0.3); g.lineTo(W * 0.15, H * 0.2); g.lineTo(W * 0.2, H * 0.26); g.lineTo(W * 0.26, H * 0.16); g.lineTo(W * 0.26, H * 0.3); g.fill();
    g.fillRect(W * 0.72, H * 0.46, W * 0.16, H * 0.44); g.beginPath(); g.moveTo(W * 0.72, H * 0.48); g.lineTo(W * 0.78, H * 0.38); g.lineTo(W * 0.82, H * 0.44); g.lineTo(W * 0.88, H * 0.4); g.lineTo(W * 0.88, H * 0.48); g.fill();
    rr(g, W * 0.06, H * 0.88, W * 0.24, H * 0.06, W * 0.01); g.fill(); rr(g, W * 0.68, H * 0.88, W * 0.24, H * 0.06, W * 0.01); g.fill();
    rr(g, W * 0.3, H * 0.62, W * 0.4, H * 0.3, W * 0.03); g.fill();                                  // chest
    g.beginPath(); g.moveTo(W * 0.3, H * 0.66); g.quadraticCurveTo(W * 0.5, H * 0.48, W * 0.7, H * 0.66); g.closePath(); g.fill();
    g.fillStyle = dk(o, 0.42); g.fillRect(W * 0.3, H * 0.69, W * 0.4, H * 0.025); rr(g, W * 0.46, H * 0.71, W * 0.08, H * 0.08, W * 0.01); g.fill();
    g.fillStyle = dk(o, 0.25); for (const x of [0.15, 0.2]) g.fillRect(W * x, H * 0.34, W * 0.015, H * 0.54); g.fillRect(W * 0.79, H * 0.5, W * 0.015, H * 0.38);
  },
  diamond(g, W, H, o) {         // a baseball diamond seen from above, 4 bases
    const c = o.color || '#d9b07a';
    g.fillStyle = c; g.beginPath(); g.moveTo(W * 0.5, H * 0.95); g.lineTo(W * 0.03, H * 0.48); g.arc(W * 0.5, H * 0.95, W * 0.66, -Math.PI * 0.75, -Math.PI * 0.25); g.closePath(); g.fill();   // the field fan
    g.fillStyle = dk(o, 0.3); g.beginPath(); g.moveTo(W * 0.5, H * 0.9); g.lineTo(W * 0.22, H * 0.62); g.lineTo(W * 0.5, H * 0.34); g.lineTo(W * 0.78, H * 0.62); g.closePath(); g.fill();   // infield
    g.fillStyle = o.rimPass ? c : '#ffffff';
    for (const [x, y] of [[0.5, 0.88], [0.22, 0.62], [0.5, 0.36], [0.78, 0.62]]) { g.save(); g.translate(W * x, H * y); g.rotate(Math.PI / 4); g.fillRect(-W * 0.04, -W * 0.04, W * 0.08, W * 0.08); g.restore(); }
    g.fillStyle = c; g.beginPath(); g.arc(W * 0.5, H * 0.62, W * 0.05, 0, Math.PI * 2); g.fill();   // the mound
  },
  skylineSil(g, W, H, o) {      // 3 tall box buildings with lit windows
    const c = o.color || '#ff4a3d';
    g.fillStyle = c;
    const B = [[0.08, 0.32, 0.26], [0.38, 0.08, 0.26], [0.68, 0.24, 0.26]];
    for (const [x, y, w] of B) g.fillRect(W * x, H * y, W * w, H * (0.94 - y));
    g.fillRect(W * 0.48, H * 0.02, W * 0.03, H * 0.07);
    g.fillStyle = o.rimPass ? c : '#ffe9a8';
    for (const [x, y, w] of B) for (let r = 0; y + 0.06 + r * 0.1 < 0.86; r++) for (let q = 0; q < 2; q++) { if ((r * 3 + q * 5 + Math.round(x * 10)) % 4 === 0) continue; g.fillRect(W * (x + 0.04 + q * 0.11), H * (y + 0.06 + r * 0.1), W * 0.07, H * 0.05); }
  },
  // ─── extra cut-outs (props) ───
  stoneFace(g, W, H, o) { SIL.weepFace(g, W, H, { ...o, color: o.color || '#9a9a9e' }); },   // L16 big stone face (grey)
  personCross(g, W, H, o) {     // the healer: plain person pictogram with a green cross on its chest
    SIL.person(g, W, H, o);
    if (o.rimPass) return;
    g.fillStyle = o.accent || '#3ddc84'; g.fillRect(W * 0.44, H * 0.58, W * 0.12, H * 0.3); g.fillRect(W * 0.35, H * 0.67, W * 0.3, H * 0.11);
  },
  bomb(g, W, H, o) {            // a round black bomb with a short fuse
    const c = o.color || '#1d1f26';
    g.fillStyle = c; g.beginPath(); g.arc(W * 0.46, H * 0.6, W * 0.34, 0, Math.PI * 2); g.fill();
    rr(g, W * 0.52, H * 0.18, W * 0.16, H * 0.12, W * 0.02); g.fill();
    g.strokeStyle = o.rimPass ? c : '#c9a77a'; g.lineWidth = W * 0.035; g.lineCap = 'round';
    g.beginPath(); g.moveTo(W * 0.6, H * 0.18); g.quadraticCurveTo(W * 0.66, H * 0.04, W * 0.8, H * 0.1); g.stroke();
    g.fillStyle = o.rimPass ? c : (o.accent || '#ffcf3a'); g.beginPath(); g.arc(W * 0.82, H * 0.1, W * 0.06, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)'; g.beginPath(); g.ellipse(W * 0.34, H * 0.48, W * 0.07, H * 0.11, -0.6, 0, Math.PI * 2); g.fill();
  },
  burst(g, W, H, o) {           // a star-burst puff
    const c = o.color || '#ffd23a', n = 10;
    g.fillStyle = c; g.beginPath();
    for (let k = 0; k <= n * 2; k++) { const a = k / (n * 2) * Math.PI * 2 - Math.PI / 2, r = k % 2 ? 0.26 : 0.48; const x = W * (0.5 + Math.cos(a) * r), y = H * (0.5 + Math.sin(a) * r); k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fill();
    g.fillStyle = o.rimPass ? c : (o.accent || '#fff6d0'); g.beginPath(); g.arc(W * 0.5, H * 0.5, W * 0.17, 0, Math.PI * 2); g.fill();
  },
  shop(g, W, H, o) {            // a plain box shop with a flat canopy (no sign, no logo)
    const c = o.color || '#d8d2c4';
    g.fillStyle = c; g.fillRect(W * 0.06, H * 0.12, W * 0.88, H * 0.1); g.fillRect(W * 0.12, H * 0.22, W * 0.06, H * 0.72); g.fillRect(W * 0.82, H * 0.22, W * 0.06, H * 0.72);
    g.fillRect(W * 0.3, H * 0.46, W * 0.6, H * 0.48);
    g.fillStyle = dk(o, 0.45); g.fillRect(W * 0.36, H * 0.56, W * 0.22, H * 0.38); g.fillRect(W * 0.64, H * 0.56, W * 0.2, H * 0.18);
  },
  mapPin(g, W, H, o) { g.fillStyle = o.color || '#fff'; g.beginPath(); g.arc(W * 0.5, H * 0.35, W * 0.32, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(W * 0.5, H * 0.98); g.closePath(); g.fill(); },
});
/** the spot icon kinds in reveal order (index = spot index 0…13) */
export const ICON_KINDS = ['ruinsArch', 'shed', 'dishPeak', 'fuelPump', 'bluebell', 'chili', 'barrelDrop', 'teeth', 'weepFace', 'houseSlab', 'banana', 'columnsChest', 'diamond', 'skylineSil'];
const _iconCv = new Map();
/** 2D icon (HTMLCanvasElement, px × px) of a SIL kind in `color` with a white paper rim — drawImage it onto cards */
export function iconCanvas(kind, color, { px = 256, rim = true, rimColor = '#ffffff', accent } = {}) {
  const key = `${kind}|${color}|${px}|${rim}|${rimColor}|${accent}`;
  let c = _iconCv.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = px;
  const g = c.getContext('2d'), pad = 0.1;
  g.save(); g.translate(px * pad, px * pad); g.scale(1 - 2 * pad, 1 - 2 * pad);
  if (rim) {
    const off = document.createElement('canvas'); off.width = off.height = px;
    SIL[kind](off.getContext('2d'), px, px, { color: rimColor, accent: rimColor, rimPass: true });
    for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; g.drawImage(off, Math.cos(a) * px * 0.026, Math.sin(a) * px * 0.026); }
  }
  SIL[kind](g, px, px, { color, accent });
  g.restore();
  _iconCv.set(key, c); return c;
}

// ═════════════════════════════════════════════ cut-outs ══════════════════════════════════════════════════════════
const _cutTex = new Map();
function cutTexture(kind, o) {
  const key = kind + JSON.stringify(o);
  if (_cutTex.has(key)) return _cutTex.get(key);
  const aspect = o.aspect || 1;
  const Wp = 512, Hp = Math.round(512 / aspect);
  const t = canvasTex(Wp, Hp, (g, W, H) => {
    g.clearRect(0, 0, W, H);
    const pad = 0.08;
    // paper rim: draw the silhouette fattened in white first (shadow-blur trick), then the silhouette
    g.save(); g.translate(W * pad, H * pad); g.scale(1 - 2 * pad, 1 - 2 * pad);
    if (o.outline) {   // a dark outline OUTSIDE the paper rim: keeps a pale cut-out readable on snow / sand / haze
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const og = off.getContext('2d'); SIL[kind](og, W, H, { ...o, color: o.outline, accent: o.outline, rimPass: true });
      const ow = o.rim !== false ? 0.042 : 0.026;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; g.drawImage(off, Math.cos(a) * W * ow, Math.sin(a) * W * ow); }
    }
    if (o.rim !== false) {
      const off = document.createElement('canvas'); off.width = W; off.height = H;
      const og = off.getContext('2d'); SIL[kind](og, W, H, { ...o, color: o.rimColor || '#ffffff', accent: o.rimColor || '#ffffff', rimPass: true });
      for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; g.drawImage(off, Math.cos(a) * W * 0.022, Math.sin(a) * W * 0.022); }
    }
    SIL[kind](g, W, H, o);
    g.restore();
  });
  _cutTex.set(key, t);
  return t;
}
export function makeCutout(kind, opts = {}) {
  const o = { h: 3, aspect: 1, ...opts };
  if (!SIL[kind]) throw new Error(`makeCutout: unknown kind "${kind}" (have ${Object.keys(SIL).join(', ')})`);
  const tex = cutTexture(kind, { aspect: o.aspect, color: o.color, accent: o.accent, sweat: kind === 'personSweat' || o.sweat, rim: o.rim, rimColor: o.rimColor, px: o.px, outline: o.outline });
  const w = o.h * o.aspect;
  const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.8,
    emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: o.glow ?? 0.18 });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, o.h), mat); plane.position.y = o.h / 2; plane.castShadow = true;
  plane.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.5 });
  const pivot = new THREE.Group(); pivot.add(plane);
  const root = new THREE.Group(); root.name = `cutout:${kind}`; root.add(pivot);
  return {
    root, pivot, plane, mat,
    /** 0 = lying flat facing up (invisible edge-on), 1 = standing; values > 1 or < 0 over/undershoot (feed ease.outBack) */
    setPop(k) { pivot.rotation.x = -(1 - k) * Math.PI / 2; root.visible = k > 0.01; },
    /** turn the card to face a world point (or a yaw in radians) — keep cut-outs square to the lens */
    face(target) { if (typeof target === 'number') root.rotation.y = target; else { const p = root.getWorldPosition(V3()); root.rotation.y = Math.atan2(target.x - p.x, target.z - p.z); } },
    /** square to the lens in full 3D (top-down safe): camPos = the camera spec position; the card keeps its feet at the root */
    billboard(camPos, camLook = null) {
      const dir = camLook ? V3().subVectors(camPos, camLook) : null;
      root.up.set(0, 1, 0);
      if (dir && Math.abs(dir.normalize().y) > 0.97) root.up.set(0, 0, -1);
      else if (!dir) { const p = root.getWorldPosition(V3()); if (Math.abs(V3().subVectors(camPos, p).normalize().y) > 0.97) root.up.set(0, 0, -1); }
      root.lookAt(dir ? root.getWorldPosition(V3()).add(dir) : camPos);
    },
  };
}

// ═════════════════════════════════════════════ theory cards ═════════════════════════════════════════════════════
export const CARD_FRONTS = {
  // fn02 cards9 (pictogram only, no words: every on-screen word must be in the script)
  9: { sil: 'crowdDots', col: '#3ddc84' }, 8: { sil: 'infinitySign', col: '#f2b705' }, 7: { sil: 'hanger', col: '#5ec8ff' },
  6: { sil: 'wallSil', col: '#ffb24a' }, 5: { sil: 'camFrame', col: '#ff5a5a' }, 4: { sil: 'twoCircles', col: '#9a5cff' },
  3: { sil: 'cometSil', col: '#ffcf5a' }, 2: { sil: 'towerSil', col: '#ffcf5a' }, 1: { sil: 'hammerSil', col: '#ffe14a' },
  dam: { sil: 'wave', label: 'DAM', col: '#3b9be8' },
  map: { sil: 'tileArrow', label: 'BIGGER MAP', col: '#3b7fd0' },
  danger: { sil: 'fogLights', label: 'DANGER', col: '#c8352a' },
  cage: { sil: 'eyeBars', label: 'CAGE', col: '#2a2d36' },
};
const _cardTex = new Map();
function cardBack(n, label) {
  const key = `back${n}${label || ''}`; if (_cardTex.has(key)) return _cardTex.get(key);
  const t = canvasTex(512, 704, (g, W, H) => {
    g.fillStyle = '#161a2c'; g.fillRect(0, 0, W, H);
    g.save(); g.globalAlpha = 0.12; g.strokeStyle = '#8b86a8'; g.lineWidth = 6;
    for (let k = -H; k < W + H; k += 36) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - H, H); g.stroke(); }
    g.restore();
    g.strokeStyle = YEL; g.lineWidth = 14; rr(g, 24, 24, W - 48, H - 48, 34); g.stroke();
    g.strokeStyle = 'rgba(255,225,74,0.35)'; g.lineWidth = 4; rr(g, 46, 46, W - 92, H - 92, 22); g.stroke();
    g.font = `${label ? 300 : 360}px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 22; g.strokeStyle = '#000'; g.strokeText(label || String(n), W / 2, H * 0.53); g.fillStyle = YEL; g.fillText(label || String(n), W / 2, H * 0.53);
  });
  _cardTex.set(key, t); return t;
}
function cardFront(n, kind) {
  const key = `front${n}${kind}`; if (_cardTex.has(key)) return _cardTex.get(key);
  const F = CARD_FRONTS[kind];
  const t = canvasTex(512, 704, (g, W, H) => {
    g.fillStyle = PAPER; g.fillRect(0, 0, W, H);
    g.strokeStyle = F.col; g.lineWidth = 16; rr(g, 22, 22, W - 44, H - 44, 34); g.stroke();
    if (!F.label) {   // fn02: the number to comment is BIG (top-left, ~2×), pictogram below it
      g.font = `330px ${LG}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineJoin = 'round';
      g.lineWidth = 22; g.strokeStyle = '#000'; g.strokeText(String(n), 44, 30); g.fillStyle = YEL; g.fillText(String(n), 44, 30);
      g.save(); g.translate(W * 0.2, H * 0.44); SIL[F.sil](g, W * 0.72, H * 0.5, {}); g.restore();
      return;
    }
    g.font = `190px ${LG}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.lineJoin = 'round';
    g.lineWidth = 14; g.strokeStyle = '#000'; g.strokeText(String(n), 52, 46); g.fillStyle = YEL; g.fillText(String(n), 52, 46);
    // labels ≥ 84 px (phone size); a long label wraps onto 2 lines and the pictogram moves up to make room
    const lines = F.label.length > 7 ? F.label.split(' ') : [F.label];
    const two = lines.length > 1;
    g.save(); g.translate(W * 0.1, H * (two ? 0.25 : 0.29)); SIL[F.sil](g, W * 0.8, H * (two ? 0.4 : 0.44), { color: F.sil === 'eyeBars' ? INK : undefined }); g.restore();
    g.font = `900 ${two ? 86 : 92}px ${NU}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = INK; lines.forEach((ln, i) => g.fillText(ln, W / 2, H - 60 - (lines.length - 1 - i) * 84));
  });
  _cardTex.set(key, t); return t;
}
export function makeCard(n, opts = {}) {
  const o = { w: 2.5, h: 3.4, front: CARD_FRONTS[n] ? n : ['dam', 'map', 'danger', 'cage'][(n - 1) % 4], ...opts };
  const root = new THREE.Group(); root.name = `card${n}`;
  const flipG = new THREE.Group(); root.add(flipG);
  const backTex = cardBack(n, o.backLabel), frontTex = o.front === 'five' ? cardBack(5, '5 ?') : cardFront(n, o.front);
  const mk = (tex) => new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.22 });
  const geo = new THREE.PlaneGeometry(o.w, o.h);
  const back = new THREE.Mesh(geo, mk(backTex)); back.position.z = 0.045;
  const front = new THREE.Mesh(geo, mk(frontTex)); front.rotation.y = Math.PI; front.position.z = -0.045;
  const edge = new THREE.Mesh(new THREE.BoxGeometry(o.w * 0.995, o.h * 0.995, 0.08), new THREE.MeshStandardMaterial({ color: '#e8e2cc', roughness: 0.6 }));
  for (const m of [back, front, edge]) { m.castShadow = true; m.receiveShadow = false; }
  const glowM = new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const glowTex = canvasTex(128, 176, (g, W, H) => { g.clearRect(0, 0, W, H); for (let k = 0; k < 10; k++) { g.strokeStyle = `rgba(255,255,255,${0.12 * (1 - k / 10)})`; g.lineWidth = 3; rr(g, 6 + k * 1.5, 6 + k * 1.5, W - 12 - k * 3, H - 12 - k * 3, 12); g.stroke(); } });
  glowM.map = glowTex;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(o.w * 1.28, o.h * 1.22), glowM); glow.position.z = -0.08; glow.renderOrder = 36; glow.visible = false;
  flipG.add(edge, back, front, glow);
  return {
    root, flipG, back, front, glow, w: o.w, h: o.h,
    /** 0 = face-down (the back with the number faces +Z), 1 = face-up */
    flip(k) { flipG.rotation.y = Math.PI * clamp(k, 0, 1); },
    /** jitter (card 4 on "Number 4"): amplitude 0..1 at time t */
    shake(a, t) { flipG.position.set(Math.sin(t * 71) * 0.08 * a, Math.cos(t * 63) * 0.05 * a, 0); flipG.rotation.z = Math.sin(t * 57) * 0.06 * a; },
    /** edge glow 0..1 (red by default) */
    glow(k, color = '#ff2a1a') { glow.visible = k > 0.002; glowM.color.set(color).multiplyScalar(3 * k); },
    /** pop forward (L26): 0..1 */
    pulse(k) { const s = 1 + 0.16 * k; root.scale.setScalar(s); root.position.z = (root.userData.z0 ?? root.position.z); },
  };
}

// ═════════════════════════════════════════════ NEW? tiles (L12 / L13) ═══════════════════════════════════════════
export const TILE_KINDS = ['tileTrees', 'tileDunes', 'tileSnow', 'tileRoofs'];
const TILE_BG = { tileTrees: '#cfe3b4', tileDunes: '#f0dba6', tileSnow: '#e3eaf4', tileRoofs: '#e6dccb' };
function tileTex(kind) {
  const key = `tile${kind}`; if (_cardTex.has(key)) return _cardTex.get(key);
  const t = canvasTex(512, 512, (g, W, H) => {
    g.fillStyle = TILE_BG[kind]; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.setLineDash([22, 16]); g.lineWidth = 10; g.strokeRect(18, 18, W - 36, H - 36); g.setLineDash([]);
    g.save(); g.translate(W * 0.1, H * 0.02); SIL[kind](g, W * 0.8, H * 0.8, {}); g.restore();
    g.font = `96px ${LG}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    g.lineWidth = 16; g.strokeStyle = '#000'; g.strokeText('NEW?', W / 2, H - 46); g.fillStyle = YEL; g.fillText('NEW?', W / 2, H - 46);
  });
  _cardTex.set(key, t); return t;
}
export function makeTile(kind, opts = {}) {
  const s = opts.size ?? 7;
  const root = new THREE.Group(); root.name = `tile:${kind}`;
  const flipG = new THREE.Group(); root.add(flipG);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshStandardMaterial({ map: tileTex(kind), roughness: 0.7, emissive: '#ffffff', emissiveMap: tileTex(kind), emissiveIntensity: 0.25 }));
  top.rotation.x = -Math.PI / 2; top.position.y = 0.16;
  const body = new THREE.Mesh(new THREE.BoxGeometry(s, 0.3, s), new THREE.MeshStandardMaterial({ color: '#3a3850', roughness: 0.8 }));
  for (const m of [top, body]) { m.castShadow = true; m.receiveShadow = true; }
  flipG.add(body, top);
  return {
    root, flipG,
    /** k 0..1: rises from under the fog (y −2) to yTop while flipping 180° face-up about its x axis (domino) */
    set(k, yTop = 7) {
      root.visible = k > 0.002;
      const u = clamp(k, 0, 1);
      root.position.y = lerp(-2.5, yTop, ease.outCubic(Math.min(1, u * 1.4))) + (u > 0.75 ? 0.25 * Math.sin((u - 0.75) / 0.25 * Math.PI) : 0);
      flipG.rotation.x = Math.PI * (1 - ease.outBack(clamp((u - 0.1) / 0.8, 0, 1)));
    },
  };
}

// ═════════════════════════════════════════════ ground arrows ════════════════════════════════════════════════════
const ARROW_V = `attribute float aS; attribute float aSide; varying float vS; varying float vSide; void main(){ vS = aS; vSide = aSide; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const ARROW_F = `precision highp float; varying float vS; varying float vSide; uniform float uP, uA, uDot, uLen; uniform vec3 uColor;
void main(){ if (vS > uP) discard; float x = abs(vSide); float body = smoothstep(1.0, 0.7, x);
  if (uDot > 0.5) { float d = fract(vS * uLen / 2.2); if (d > 0.55) discard; }
  float a = body * uA; gl_FragColor = vec4(uColor * a, a); }`;
export function arrowPath(from, to, { curl = 0, bend = 0, n = 24, y = 0.7 } = {}) {
  const A = from.clone(), B = to.clone(); A.y = B.y = y;
  const d = B.clone().sub(A), L = d.length(), dir = d.clone().normalize(), side = V3(-dir.z, 0, dir.x);
  const pts = [];
  for (let i = 0; i <= n; i++) { const u = i / n; pts.push(A.clone().lerp(B, u).addScaledVector(side, bend * Math.sin(u * Math.PI))); }
  if (curl > 0) {          // touch, then U-turn back toward the start
    const r = curl / 2;
    const c = B.clone().addScaledVector(side, r);
    for (let i = 1; i <= 14; i++) { const a = Math.PI * i / 14; pts.push(c.clone().addScaledVector(side, -Math.cos(a) * r).addScaledVector(dir, Math.sin(a) * r * 0.7)); }
    const end = c.clone().addScaledVector(side, r);
    const back = end.clone().addScaledVector(dir, -Math.min(L * 0.45, curl * 1.6));
    for (let i = 1; i <= 8; i++) pts.push(end.clone().lerp(back, i / 8));
  }
  return pts;
}
export function makeArrow(points, opts = {}) {
  const o = { color: '#ffffff', width: 1.6, dotted: false, y: 0.7, head: 2.6, ...opts };
  const pts = points.map((p) => V3(p.x, o.y, p.z));
  const L = pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0);
  const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const u = { uP: { value: 0 }, uA: { value: 1 }, uDot: { value: o.dotted ? 1 : 0 }, uLen: { value: L }, uColor: { value: C(o.color).multiplyScalar(o.hdr ?? 1.6) } };
  const m = new THREE.ShaderMaterial({ vertexShader: ARROW_V, fragmentShader: ARROW_F, uniforms: u, transparent: true, depthWrite: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, side: THREE.DoubleSide });
  const body = new THREE.Mesh(ribbonGeometry(pts, o.width), m); body.renderOrder = 34; body.frustumCulled = false;
  const hs = new THREE.Shape(); hs.moveTo(0, o.head); hs.lineTo(o.head * 0.62, -o.head * 0.15); hs.lineTo(-o.head * 0.62, -o.head * 0.15); hs.closePath();
  const hg = new THREE.ShapeGeometry(hs); hg.rotateX(-Math.PI / 2);   // tip along −Z… re-aim below
  const hm = new THREE.MeshBasicMaterial({ color: C(o.color).multiplyScalar(o.hdr ?? 1.6), transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
  const head = new THREE.Mesh(hg, hm); head.renderOrder = 34;
  const root = new THREE.Group(); root.name = 'arrow'; root.add(body, head);
  const _a = V3(), _b = V3();
  return {
    root, length: L, points: pts,
    /** p 0..1 drawn fraction of the path, alpha 0..1 */
    set(p, alpha = 1) {
      root.visible = p > 0.002 && alpha > 0.002;
      u.uP.value = p; u.uA.value = alpha; hm.opacity = alpha;
      const s = clamp(p, 0, 1) * L;
      let i = 1; while (i < acc.length - 1 && acc[i] < s) i++;
      const f = clamp((s - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]), 0, 1);
      _a.copy(pts[i - 1]).lerp(pts[i], f); _b.copy(pts[i]).sub(pts[i - 1]).normalize();
      head.position.copy(_a).addScaledVector(_b, o.head * 0.1); head.position.y = o.y + 0.02;
      head.rotation.set(0, Math.atan2(_b.x, _b.z) + Math.PI, 0);
      head.scale.setScalar(p > 0.002 ? 1 : 0.001);
    },
  };
}

// ═════════════════════════════════════════════ particles (dust) ═════════════════════════════════════════════════
const PT_V = `attribute float aA; attribute float aS; varying float vA; uniform float uSize, uScale; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize * aS * uScale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv; }`;
const PT_F = `precision highp float; varying float vA; uniform sampler2D tDot; uniform vec3 uColor; uniform float uOp; void main(){ float m = texture2D(tDot, gl_PointCoord).a; float a = m * vA * uOp; if (a < 0.003) discard; gl_FragColor = vec4(uColor * a, a); }`;
/** fn03: a soft green-white "+" sprite (plusBits) */
export const PLUS_TEX = { get: (() => { let t = null; return () => (t || (t = canvasTex(64, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h); g.shadowColor = 'rgba(255,255,255,0.9)'; g.shadowBlur = 8; g.fillStyle = '#ffffff';
  g.fillRect(w * 0.4, h * 0.14, w * 0.2, h * 0.72); g.fillRect(w * 0.14, h * 0.4, w * 0.72, h * 0.2); }))); })() };
export function makeParticles(n, opts = {}) {
  const o = { color: '#cfc8bc', size: 1.2, opacity: 0.6, additive: false, ...opts };
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(n * 3), a = new Float32Array(n), s = new Float32Array(n).fill(1);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(a, 1)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
  const u = { tDot: { value: o.tex === 'plus' ? PLUS_TEX.get() : DOT_TEX.get() }, uColor: { value: C(o.color) }, uOp: { value: o.opacity }, uSize: { value: o.size }, uScale: { value: 900 } };
  const m = new THREE.ShaderMaterial({ vertexShader: PT_V, fragmentShader: PT_F, uniforms: u, transparent: true, depthWrite: false, toneMapped: false,
    blending: o.additive ? THREE.AdditiveBlending : THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 37;
  const root = new THREE.Group(); root.name = 'particles'; root.add(pts);
  return {
    root, u, n,
    set(i, x, y, z, alpha = 1, scale = 1) { pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; a[i] = alpha; s[i] = scale; },
    hide(i) { a[i] = 0; },
    commit() { g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true; g.attributes.aS.needsUpdate = true; },
  };
}
/** expanding dust ring around `center` (Vector3), k 0..1 progress (fill every particle of P) */
export function dustRing(P, center, k, { radius = 6, rise = 2, seed = 3, axis = 'y' } = {}) {
  const r = rng(seed);
  for (let i = 0; i < P.n; i++) {
    const a = (i / P.n) * Math.PI * 2 + r() * 0.3, sp = 0.6 + r() * 0.6, up = r();
    const kk = ease.outCubic(clamp(k * (0.8 + 0.4 * sp), 0, 1));
    const R = radius * kk * sp;
    const x = center.x + Math.cos(a) * R * (axis === 'x' ? 0.25 : 1), z = center.z + Math.sin(a) * R, y = center.y + rise * kk * up;
    const alpha = k <= 0 || k >= 1 ? 0 : Math.sin(Math.PI * clamp(k, 0, 1)) * (0.5 + 0.5 * r());
    P.set(i, x, y, z, alpha, 1 + 2.5 * kk);
  }
  P.commit();
}
/** dust sifting down a wall face: box {x, y0, y1, z0, z1}, t seconds, k 0..1 strength */
export function dustSift(P, box, t, k, { seed = 9, speed = 1.6 } = {}) {
  const r = rng(seed);
  for (let i = 0; i < P.n; i++) {
    const z = lerp(box.z0, box.z1, r()), ph = r(), sp = speed * (0.6 + r() * 0.8), x = box.x - r() * 0.6;
    const span = box.y1 - box.y0;
    const f = (((t * sp) / span + ph) % 1 + 1) % 1;
    const y = box.y1 - f * span;
    P.set(i, x - f * 0.8, y, z + Math.sin(t * 2 + i) * 0.2, k * Math.sin(Math.PI * f) * (0.4 + 0.6 * r()), 0.8 + 1.5 * f);
  }
  P.commit();
}

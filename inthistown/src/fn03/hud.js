/*
 * src/fn03/hud.js — fn03 2D graphics (copy of src/fn02/hud.js, itself adapted from src/fn01/hud.js; nothing imported from
 * fn01 / fn02) drawn in the engine's composite pass (ctx.fx.draw((g) => …)), in 1080×1920 frame pixels, pure functions of
 * their arguments (animate by passing times / k values computed from ctx.t). NU = Nunito Black, LG = Luckiest Guy.
 *
 * SAFE AREAS (script §2.9): the caption band y 1037–1267 stays clear; nothing in the bottom 18 % (y > 1574) or the right
 * 12 % (x > 950). Content column x 40…950 (centre CX = 495). Stage zone (pin + icon + prop) y 810–1030.
 *
 * ─── fn03 NEW (script §2.4) ────────────────────────────────────────────────────────────────────────────────────────
 *   TIERS ['S','A','B','C','D'] · TIER_COL · COL['MY RANKING'] = violet #b47cff (the chip)
 *   tab(g, { x, y = 150, n, k, bump })                    "MY RANKING · n/14" (bump 0..1 pops the number)
 *   lastPickTile(g, { x1 = 950, y = 150, k, pulse, s })   small red "?" tile at the right end of the chip row
 *   BOARD, boardLayout(m, dy) (m 0 HOOK · 1 RUN · 2 FINAL), rowRect(L, r), slotRect(L, r, j) → centre rect, boardBottom(L)
 *   tierBoard(g, { L, rows: [{ dim, pop, flash, bump }], squash, outline: { r, j, k }, crack: { r, k, seed }, t })
 *   dimRow(g, L, r, a, bump)                              row dim overlay (drawn over the row's cards)
 *   spotCard(g, { spot { NAME, LINES, icon, tier }, x, y, w, h, wt { back, name, tile, full }, flip, rot, a, glow, glowColor,
 *            red, cracks, seed })                         one card in any look / morph (back · name card · tile · full card)
 *   reasonPlate(g, { text, prev, swap, k, drop, y = 1290 })   green-tick reason plate (44 px, shrinks to fit)
 *   mapNote(g, { k, y = 1500 }) · footer(g, { k }) · hookTitle(g, { k, drop, y = 232 }) (ALL 14 NEW / SPOTS, RANKED /
 *   FORTNITE INFINITE) · scopeRing(g, { x, y, r, k, draw, tint }) · dustPuff(g, { x, y, spread, k, seed }) ·
 *   streak(g, { x, y0, y1, w, k })
 * ─── kept from fn02 / fn01 ────────────────────────────────────────────────────────────────────────────────────────
 *   chip(g, { text, color, x = 40, y = 150, k }) → width · chipWidth(g, text) · title · label(g, { x, y, text, pin, k, t,
 *   size, color, dot, glow, dotted }) (map pin label, auto-kept out of the caption band) · stamp(g, { text, x, y, rot, lt,
 *   color, size, tick }) · banner(g, { text, x, y, k, color, bg, size, border }) · note · commentIcon(g, { x, y, s, k,
 *   arrow, t, arrowTo }) · glitch · safeGuides(g) · tagPill(g, { text, x, y, k, kind: 'plain'|'tick'|'grey', size }) →
 *   height · subLine(g, { text, x, y, k, size }) · bolt2D · flash(g, a, color) · rr(g, x, y, w, h, r)
 */
import { clamp, lerp, ease, hash } from '../lib/util.js';

export const W = 1080, H = 1920;
export const SAFE = { capTop: 1037, capBot: 1267, bottom: 1574, right: 950, left: 40, top: 140 };
export const NU = '"ITT Nunito", sans-serif', LG = '"ITT Luckiest", sans-serif';
export const COL = { 'MY RANKING': '#b47cff', FACT: '#3ddc84', 'EPIC TEASER': '#3ddc84', THEORY: '#ffe14a', LEAK: '#ff9f1a', yellow: '#ffe14a', red: '#ff2d2d', ink: '#111216', panel: 'rgba(13,15,24,0.9)' };
export const CX = 495;
export const STRIP = { 'EPIC, LAUNCH POST': COL.FACT, 'EPIC ON X, 6 DEC': COL.FACT, 'EPIC, UPDATE NOTES': COL.FACT, 'EPIC, FORTNITE STATUS': COL.FACT, 'EPIC TEASER CAPTION': COL.FACT, 'LEAKED QUEST LINE': COL.LEAK, 'LEAKED CHARACTER LINE': COL.LEAK, THEORY: COL.THEORY };
export function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const font = (px, lg = false) => (lg ? `${px}px ${LG}` : `900 ${px}px ${NU}`);
function shadowOn(g, blur = 18, y = 6, a = 0.5) { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetY = y; }
function shadowOff(g) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
function popScale(k) { return k >= 1 ? 1 : ease.outBack(clamp(k, 0, 1)); }
export function chip(g, { text, color, x = 40, y = 150, k = 1, h = 62 } = {}) {
  if (k <= 0) return 0;
  color = color || COL[text] || '#fff';
  g.save();
  g.font = font(34);
  const tw = g.measureText(text).width, w = tw + 74;
  const s = popScale(k);
  g.translate(x, y + h / 2); g.scale(s, s);
  shadowOn(g, 16, 5, 0.45);
  rr(g, 0, -h / 2, w, h, h / 2); g.fillStyle = color; g.fill();
  shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.55)'; g.stroke();
  // status dot
  g.beginPath(); g.arc(28, 0, 9, 0, Math.PI * 2); g.fillStyle = COL.ink; g.fill();
  g.fillStyle = COL.ink; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(text, 46, 2);
  g.restore();
  return w;
}
export function chipWidth(g, text) { g.save(); g.font = font(34); const w = g.measureText(text).width + 74; g.restore(); return w; }
let _gc = null;
export function glitch(g, fn, { amount = 1, seed = 0, y0 = 0, y1 = H } = {}) {
  if (amount <= 0.01) { fn(g); return; }
  if (!_gc) { _gc = document.createElement('canvas'); _gc.width = W; _gc.height = H; }
  const o = _gc.getContext('2d'); o.setTransform(1, 0, 0, 1, 0, 0); o.clearRect(0, 0, W, H);
  fn(o);
  const sl = 14;
  for (let k = 0; k < sl; k++) {
    const ya = lerp(y0, y1, k / sl), yb = lerp(y0, y1, (k + 1) / sl);
    const dx = (hash(seed * 13.1 + k * 7.7) - 0.5) * 60 * amount * (hash(seed + k) > 0.55 ? 1 : 0.15);
    g.globalAlpha = 0.85; g.globalCompositeOperation = 'lighter';
    g.drawImage(_gc, 0, ya, W, yb - ya, dx + 9 * amount, ya, W, yb - ya);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    g.drawImage(_gc, 0, ya, W, yb - ya, dx, ya, W, yb - ya);
  }
}
/** the theory card. lt = seconds since its marker. Returns 'slam' | 'hold' | 'shrink' | 'tab' | null */
export function title(g, { text = "WHAT'S BEHIND THE WALL?", y = 380, k = 1, drop = 0, size = 112, x = 495 } = {}) {
  if (k <= 0 || drop >= 1) return;
  g.save();
  const words = text.split(' ');
  const lines = []; let cur = '';
  g.font = font(size, true);
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > 860 && cur) { lines.push(cur); cur = w; } else cur = t; }
  lines.push(cur);
  const dy = ease.inCubic(drop) * 900, rot = drop * 0.18;
  g.translate(x, y + dy); g.rotate(rot); g.globalAlpha = clamp(k * (1 - drop * 0.6), 0, 1);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  lines.forEach((ln, i) => {
    const ly = (i - (lines.length - 1) / 2) * size * 1.02;
    g.font = font(size, true);
    shadowOn(g, 26, 12, 0.6); g.lineWidth = 22; g.strokeStyle = '#0b0b10'; g.strokeText(ln, 0, ly); shadowOff(g);
    const grd = g.createLinearGradient(0, ly - size / 2, 0, ly + size / 2);
    grd.addColorStop(0, '#fff6a6'); grd.addColorStop(0.5, '#ffe14a'); grd.addColorStop(1, '#ffb21a');
    g.fillStyle = grd; g.fillText(ln, 0, ly);
  });
  g.restore();
}
function layoutWords(g, words, maxW, size) {
  g.font = font(size);
  const sp = g.measureText(' ').width, lines = [[]]; let lw = 0;
  for (const w of words) {
    const ww = g.measureText(w.t).width;
    if (lw > 0 && (w.br || lw + sp + ww > maxW)) { lines.push([]); lw = 0; }
    lines[lines.length - 1].push({ ...w, w: ww, x: lw }); lw += (lw > 0 ? sp : 0) + ww;
    const L = lines[lines.length - 1]; L[L.length - 1].x = lw - ww;
  }
  return lines.map((L) => ({ words: L, w: L.length ? L[L.length - 1].x + L[L.length - 1].w : 0 }));
}
function lerpCol(a, b, u) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], u))).join(',')})`;
}
export function label(g, o = {}) {
  const { x, y, text, pin = 90, k = 1, t = 0, dotted = false, size = 46, color = '#ffffff', glow = true, dot = true } = o;
  if (k <= 0 || x == null) return null;
  g.save();
  g.font = font(size);
  const lines = String(text).split('\n');
  const tw = Math.max(...lines.map((l) => g.measureText(l).width));
  const extra = (lines.length - 1) * size * 1.05;   // extra height of the lines above the last one
  let ty = y - pin - size * 0.3;                 // text baseline (last line)
  // keep the text out of the caption band and the safe margins
  const pad = dotted ? size * 0.45 : 0;
  const top = ty - size * 0.9 - extra - pad, bot = ty + size * 0.25 + pad;
  if (bot > SAFE.capTop && top < SAFE.capBot) ty = (y > (SAFE.capTop + SAFE.capBot) / 2 && y - pin < SAFE.capBot + 120) ? SAFE.capBot + size * 1.0 + extra + pad : SAFE.capTop - size * 0.35 - 6 - pad;
  let tx = clamp(x, SAFE.left + tw / 2 + 10 + pad, SAFE.right - tw / 2 - 10 - pad);
  const a = clamp(k, 0, 1), s = popScale(k);
  g.globalAlpha = a;
  // pin line
  if (pin > 0) {
    g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 3; g.setLineDash(dotted ? [6, 8] : []);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, Math.min(y, ty + size * 0.3)); if (Math.abs(tx - x) > 4) g.lineTo(tx, ty + size * 0.3); g.stroke(); g.setLineDash([]);
  }
  if (dot) {
    const pu = (t * 1.4) % 1;
    g.beginPath(); g.arc(x, y, 8 + 22 * pu, 0, Math.PI * 2); g.strokeStyle = `rgba(255,255,255,${0.7 * (1 - pu)})`; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.fillStyle = color; g.fill();
  }
  g.translate(tx, ty); g.scale(s, s);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  if (dotted) {
    // "uncharted": solid, readable letters inside a dashed rounded box
    const bw = tw + pad * 2.2, bh = size * 1.25 + extra + pad * 1.2, by = -size * 0.98 - extra - pad * 0.6;
    rr(g, -bw / 2, by, bw, bh, Math.min(28, bh / 2)); g.fillStyle = 'rgba(10,12,22,0.42)'; g.fill();
    g.setLineDash([size * 0.26, size * 0.18]); g.lineWidth = 6; g.strokeStyle = color;
    if (glow) { g.shadowColor = 'rgba(220,210,255,0.9)'; g.shadowBlur = 16; }
    g.stroke(); g.setLineDash([]); shadowOff(g);
    lines.forEach((ln, i) => {
      const ly = -(lines.length - 1 - i) * size * 1.05;
      g.lineWidth = 8; g.strokeStyle = 'rgba(10,12,20,0.9)'; g.strokeText(ln, 0, ly);
      g.globalAlpha = a * 0.88; g.fillStyle = color; g.fillText(ln, 0, ly); g.globalAlpha = a;
    });
  } else {
    if (glow) { g.shadowColor = 'rgba(160,190,255,0.85)'; g.shadowBlur = 22; }
    g.lineWidth = 9; g.strokeStyle = 'rgba(10,12,20,0.9)'; g.strokeText(text, 0, 0);
    shadowOff(g); g.fillStyle = color; g.fillText(text, 0, 0);
  }
  g.restore();
  return { x: tx, y: ty, w: tw };
}
export function stamp(g, { text, x = 540, y = 800, rot = -0.12, lt = 1, color = COL.red, size = 54, maxW = 820, from = 1.9, tick = false } = {}) {
  if (lt < 0) return;
  const u = clamp(lt / 0.16, 0, 1), sc = lerp(from, 1, ease.inCubic(u)), a = clamp(lt / 0.06, 0, 1);
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(sc, sc); g.globalAlpha = a;
  let fs = size; g.font = font(fs); while (g.measureText(text).width > maxW - 60 && fs > 28) { fs -= 2; g.font = font(fs); }
  const tkw = tick ? fs * 1.05 : 0;
  const tw = g.measureText(text).width + tkw, bw = tw + 60, bh = fs * 1.6;
  g.fillStyle = 'rgba(10,10,14,0.85)'; rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.fill();
  g.lineWidth = 8; g.strokeStyle = color; rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.stroke();
  g.lineWidth = 3; rr(g, -bw / 2 + 10, -bh / 2 + 10, bw - 20, bh - 20, 10); g.stroke();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, tkw / 2, 3);
  if (tick) { const tx = -tw / 2 + fs * 0.35; g.lineWidth = fs * 0.16; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(tx - fs * 0.28, 0); g.lineTo(tx - fs * 0.05, fs * 0.24); g.lineTo(tx + fs * 0.34, -fs * 0.26); g.stroke(); }
  // grunge: a few deterministic dark specks in the ink (clipped to the stamp box, never punching through the frame)
  rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.clip();
  g.fillStyle = 'rgba(10,10,14,0.7)';
  for (let i = 0; i < 40; i++) { const px = (hash(i * 3.7 + text.length) - 0.5) * bw, py = (hash(i * 9.1) - 0.5) * bh; g.beginPath(); g.arc(px, py, 1 + hash(i) * 2.5, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
export function banner(g, { text, x = 495, y = 400, k = 1, color = '#ffffff', bg = 'rgba(12,14,22,0.86)', size = 50, border = COL.yellow, maxW = 860 } = {}) {
  if (k <= 0) return;
  g.save(); const s = popScale(k);
  let fs = size; g.font = font(fs); while (g.measureText(text).width > maxW - 60 && fs > 26) { fs -= 2; g.font = font(fs); }
  const tw = g.measureText(text).width, bw = tw + 60, bh = fs * 1.7;
  const cx = clamp(x, SAFE.left + bw / 2, SAFE.right - bw / 2);
  g.translate(cx, y); g.scale(s, s);
  shadowOn(g, 22, 8, 0.5); rr(g, -bw / 2, -bh / 2, bw, bh, 20); g.fillStyle = bg; g.fill(); shadowOff(g);
  if (border) { g.lineWidth = 5; g.strokeStyle = border; g.stroke(); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3);
  g.restore();
}
export function note(g, { text, x = 40, y = 232, k = 1, color = '#ffffff', strip = null, size = 32, maxW = 760, quote = false } = {}) {
  if (k <= 0) return 0;
  g.save(); g.globalAlpha = clamp(k, 0, 1);
  const s = 0.9 + 0.1 * popScale(k);
  g.font = font(size); const str = quote ? `“${text}”` : text;
  let fs = size; while (g.measureText(str).width > maxW - 40 && fs > 22) { fs -= 1; g.font = font(fs); }
  const tw = g.measureText(str).width;
  g.font = font(22); const sw = strip ? g.measureText(strip).width : 0;
  const w = Math.max(tw, sw) + 40, h = fs * 1.55 + (strip ? 34 : 0);
  g.translate(x, y); g.scale(s, s);
  shadowOn(g, 14, 5, 0.45); rr(g, 0, 0, w, h, 14); g.fillStyle = 'rgba(12,14,22,0.86)'; g.fill(); shadowOff(g);
  if (strip) { g.save(); rr(g, 0, 0, w, h, 14); g.clip(); g.fillStyle = STRIP[strip] || COL.FACT; g.fillRect(0, 0, w, 32); g.restore();
    g.font = font(22); g.fillStyle = COL.ink; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(strip, 20, 17); }
  g.font = font(fs); g.fillStyle = color; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(str, 20, (strip ? 34 : 0) + fs * 0.8);
  g.restore();
  return h;
}
export function commentIcon(g, { x = 180, y = 1420, s = 1, k = 1, arrow = true, t = 0, arrowTo = null } = {}) {
  if (k <= 0) return;
  g.save(); const sc = popScale(k) * s; g.translate(x, y); g.scale(sc, sc);
  shadowOn(g, 18, 6, 0.5);
  g.fillStyle = '#ffffff'; rr(g, -90, -70, 180, 120, 40); g.fill();
  g.beginPath(); g.moveTo(-40, 46); g.lineTo(-62, 92); g.lineTo(-6, 48); g.closePath(); g.fill(); shadowOff(g);
  g.fillStyle = COL.ink; for (let i = -1; i <= 1; i++) { g.beginPath(); g.arc(i * 40, -10, 12, 0, Math.PI * 2); g.fill(); }
  g.restore();
  if (arrow) {
    const bob = Math.sin(t * 7) * 10;
    const [ax, ay] = arrowTo || [x + 170 * s, y + 40 * s];
    g.save(); g.translate(ax, ay + bob); g.fillStyle = COL.yellow; g.strokeStyle = '#000'; g.lineWidth = 6; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(-18, -70); g.lineTo(18, -70); g.lineTo(18, -10); g.lineTo(40, -10); g.lineTo(0, 34); g.lineTo(-40, -10); g.lineTo(-18, -10); g.closePath(); g.stroke(); g.fill();
    g.restore();
  }
}
export function safeGuides(g) {
  g.save(); g.globalAlpha = 0.25;
  g.fillStyle = '#ff00ff'; g.fillRect(0, SAFE.capTop, W, SAFE.capBot - SAFE.capTop);
  g.fillStyle = '#ff0000'; g.fillRect(0, SAFE.bottom, W, H - SAFE.bottom); g.fillRect(SAFE.right, 0, W - SAFE.right, H);
  g.restore();
}
export function tagPill(g, { text, x = 40, y = 240, k = 1, kind = 'plain', size = 34, maxW = 900 } = {}) {
  if (k <= 0) return 0;
  g.save();
  let fs = size; g.font = font(fs); const tk = kind === 'tick' ? fs * 1.15 : 0;
  while (g.measureText(text).width + tk + 48 > maxW && fs > 22) { fs -= 1; g.font = font(fs); }
  const tw = g.measureText(text).width, w = tw + tk + 48, h = fs * 1.6;
  const s = popScale(k); g.globalAlpha = clamp(k * 2, 0, 1);
  g.translate(x, y + h / 2); g.scale(s, s);
  const bg = kind === 'tick' ? COL.FACT : (kind === 'grey' ? 'rgba(70,74,88,0.92)' : 'rgba(12,14,22,0.9)');
  shadowOn(g, 14, 5, 0.45); rr(g, 0, -h / 2, w, h, h / 2); g.fillStyle = bg; g.fill(); shadowOff(g);
  if (kind === 'plain') { g.lineWidth = 4; g.strokeStyle = COL.yellow; g.stroke(); }
  if (kind === 'tick') {
    const cx = 24 + fs * 0.45; g.beginPath(); g.arc(cx, 0, fs * 0.46, 0, Math.PI * 2); g.fillStyle = COL.ink; g.fill();
    g.strokeStyle = COL.FACT; g.lineWidth = fs * 0.14; g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(cx - fs * 0.22, 0); g.lineTo(cx - fs * 0.05, fs * 0.18); g.lineTo(cx + fs * 0.24, -fs * 0.18); g.stroke();
  }
  g.fillStyle = kind === 'tick' ? COL.ink : (kind === 'grey' ? '#e6e8ee' : '#ffffff');
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(text, 24 + tk, 2);
  g.restore();
  return h;
}
export function subLine(g, { text, x = CX, y = 700, k = 1, size = 30, align = 'center', color = 'rgba(236,236,246,0.95)' } = {}) {
  if (k <= 0 || !text) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1); g.font = font(size); g.textAlign = align; g.textBaseline = 'middle';
  const tw = g.measureText(text).width, x0 = align === 'center' ? x - tw / 2 : (align === 'right' ? x - tw : x);
  rr(g, x0 - 16, y - size * 0.75, tw + 32, size * 1.5, size * 0.75); g.fillStyle = 'rgba(10,12,22,0.55)'; g.fill();
  g.fillStyle = color; g.fillText(text, x, y + 2);
  g.restore();
}
export function bolt2D(g, { x0, y0, x1, y1, seed = 1, k = 1, width = 10 } = {}) {
  if (k <= 0) return;
  const n = 14, pts = [];
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  let off = 0;
  for (let i = 0; i <= n; i++) { const u = i / n; off += (hash(seed * 31.7 + i * 7.3) - 0.5) * L * 0.12; const o = off * (1 - Math.pow(Math.abs(2 * u - 1), 6)); pts.push([x0 + dx * u + nx * o, y0 + dy * u + ny * o]); }
  g.save(); g.globalAlpha = clamp(k, 0, 1); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [lw, col, blur] of [[width * 3.2, 'rgba(140,200,255,0.45)', 40], [width, '#ffffff', 18]]) {
    g.shadowColor = 'rgba(160,210,255,0.95)'; g.shadowBlur = blur; g.strokeStyle = col; g.lineWidth = lw;
    g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke();
  }
  g.restore();
}
export function flash(g, a, color = '#ffffff') { if (a <= 0.002) return; g.save(); g.globalAlpha = clamp(a, 0, 1); g.fillStyle = color; g.fillRect(0, 0, W, H); g.restore(); }

// ═════════════════════════════════════════════ fn03: chip + tab + last-pick tile ═════════════════════════════════
export const TIERS = ['S', 'A', 'B', 'C', 'D'];
export const TIER_COL = { S: '#ff5a5a', A: '#ff9f1a', B: '#ffe14a', C: '#3ddc84', D: '#5ec8ff' };
export const TAB_X = 40 + 285 + 14;   // fixed (measured from the widest chip, "MY RANKING"); kit passes the measured value
/** "MY RANKING · n/14" next to the chip; bump 0..1 = the number just ticked (pops) */
export function tab(g, { x = TAB_X, y = 150, n = 0, k = 1, h = 62, bump = 0 } = {}) {
  if (k <= 0) return 0;
  g.save();
  g.font = font(34);
  const pre = 'MY RANKING · ', num = `${n}/14`;
  const wp = g.measureText(pre).width, wn = g.measureText('14/14').width, w = wp + wn + 44;
  const s = popScale(k);
  g.translate(x, y + h / 2); g.scale(s, s);
  shadowOn(g, 14, 5, 0.45);
  rr(g, 0, -h / 2, w, h, 16); g.fillStyle = 'rgba(14,16,26,0.92)'; g.fill(); shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = COL['MY RANKING']; g.stroke();
  g.fillStyle = '#ffffff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(pre, 22, 2);
  const bs = 1 + 0.15 * Math.sin(Math.PI * clamp(bump, 0, 1));   // ≤ 1.15: the number never spills out of the pill
  g.save(); g.translate(22 + wp + wn / 2, 2); g.scale(bs, bs); g.textAlign = 'center';
  if (bump > 0 && bump < 1) { g.shadowColor = 'rgba(180,124,255,0.95)'; g.shadowBlur = 18; }
  g.fillStyle = COL['MY RANKING']; g.fillText(num, 0, 0); g.restore();
  g.restore();
  return w;
}
/** small red tile with a "?" (62 px tall), right edge at x1 — the last pick parked in the chip row */
export function lastPickTile(g, { x1 = 950, y = 150, h = 62, w = 74, k = 1, pulse = 0, s = 1 } = {}) {
  if (k <= 0) return;
  g.save();
  const sc = popScale(k) * s * (1 + 0.3 * Math.sin(Math.PI * clamp(pulse, 0, 1)));
  g.translate(x1 - w / 2, y + h / 2); g.scale(sc, sc);
  g.shadowColor = pulse > 0 && pulse < 1 ? 'rgba(255,45,45,0.95)' : 'rgba(0,0,0,0.45)'; g.shadowBlur = pulse > 0 && pulse < 1 ? 34 : 14; g.shadowOffsetY = 4;
  rr(g, -w / 2, -h / 2, w, h, 14); g.fillStyle = '#d81f1f'; g.fill(); shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = '#ff8a8a'; g.stroke();
  g.font = font(50, true); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 0, 5);
  g.restore();
}

// ═════════════════════════════════════════════ fn03: tier board ═════════════════════════════════════════════════
/** the 3 board sizes (script §2.4). card = [w, h] of a slotted card; pitch = slot spacing */
export const BOARD = {
  x0: 40, x1: 950, labelW: 110, panelX: 156, gap: 6,
  HOOK: { y0: 490, rowH: 100, card: [128, 80], pitch: 142 },
  RUN: { y0: 232, rowH: 84, card: [150, 72], pitch: 162 },
  FINAL: { y0: 232, rowH: 150, card: [186, 138], pitch: 197.3 },
};
/** layout at board mode m: 0 = HOOK, 1 = RUN, 2 = FINAL (fractions blend). dy = extra y offset. → { y0, rowH, cw, ch, pitch, dy } */
export function boardLayout(m, dy = 0) {
  const A = m <= 1 ? BOARD.HOOK : BOARD.RUN, B = m <= 1 ? BOARD.RUN : BOARD.FINAL, u = m <= 1 ? clamp(m, 0, 1) : clamp(m - 1, 0, 1);
  return { y0: lerp(A.y0, B.y0, u) + dy, rowH: lerp(A.rowH, B.rowH, u), cw: lerp(A.card[0], B.card[0], u), ch: lerp(A.card[1], B.card[1], u), pitch: lerp(A.pitch, B.pitch, u), dy, m };
}
/** row r (0 = S … 4 = D) rectangle */
export function rowRect(L, r) { return { x: BOARD.x0, y: L.y0 + r * (L.rowH + BOARD.gap), w: BOARD.x1 - BOARD.x0, h: L.rowH }; }
/** centre + size of slot j in row r */
export function slotRect(L, r, j) { const R = rowRect(L, r); return { x: BOARD.panelX + 8 + L.cw / 2 + j * L.pitch, y: R.y + R.h / 2, w: L.cw, h: L.ch }; }
/** board bottom edge (y) */
export function boardBottom(L) { return L.y0 + 5 * L.rowH + 4 * BOARD.gap; }
/** rows: [{ dim 0..1, pop 0..1 (label scale 1 → 1.3 → settles), flash 0..1 (label white), bump px (row drops) }] × 5
 *  squash 0..1 (bottom-anchored y squash), outline { r, j, k } (glowing empty-slot outline), crack { r, k, seed } */
export function tierBoard(g, { L, rows = [], squash = 0, outline = null, crack = null, flash = 0, t = 0 } = {}) {
  g.save();
  const bot = boardBottom(L);
  if (squash) { g.translate(0, bot); g.scale(1 + squash * 0.25, 1 - squash); g.translate(0, -bot); }
  // one soft drop shadow under the whole board
  g.save(); shadowOn(g, 36, 14, 0.5); rr(g, BOARD.x0, L.y0, BOARD.x1 - BOARD.x0, bot - L.y0, 18); g.fillStyle = 'rgba(8,10,18,0.35)'; g.fill(); g.restore();
  TIERS.forEach((T, r) => {
    const o = rows[r] || {}, R = rowRect(L, r), col = TIER_COL[T];
    const y = R.y + (o.bump || 0);
    // panel
    rr(g, BOARD.panelX, y, BOARD.x1 - BOARD.panelX, R.h, 14); g.fillStyle = COL.panel; g.fill();
    g.lineWidth = 3; g.strokeStyle = col; g.globalAlpha = 0.85; g.stroke(); g.globalAlpha = 1;
    // faint slot guides
    g.save(); g.globalAlpha = 0.16; g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.setLineDash([8, 8]);
    for (let j = 0; j < 4; j++) { const S = slotRect(L, r, j); rr(g, S.x - S.w / 2, S.y + (o.bump || 0) - S.h / 2, S.w, S.h, 10); g.stroke(); }
    g.restore();
    // label block
    const ps = 1 + 0.3 * (o.pop || 0);
    g.save(); g.translate(BOARD.x0 + BOARD.labelW / 2, y + R.h / 2); g.scale(ps, ps);
    rr(g, -BOARD.labelW / 2, -R.h / 2, BOARD.labelW, R.h, 14); g.fillStyle = o.flash > 0 ? '#ffffff' : col; g.fill();
    if (o.pop > 0.02) { g.shadowColor = col; g.shadowBlur = 30 * o.pop; g.fill(); g.shadowBlur = 0; }
    g.font = font(Math.min(R.h * 0.78, 92), true); g.fillStyle = COL.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(T, 2, R.h * 0.06);
    g.restore();
  });
  if (outline && outline.k > 0) {   // a glowing outline round an empty slot (L23: the 3rd S slot opens)
    const S = slotRect(L, outline.r, outline.j);
    g.save(); g.globalAlpha = clamp(outline.k, 0, 1); g.shadowColor = '#ffffff'; g.shadowBlur = 24; g.strokeStyle = '#ffffff'; g.lineWidth = 4 + 2 * Math.sin(t * 10);
    rr(g, S.x - S.w / 2, S.y - S.h / 2, S.w, S.h, 10); g.stroke(); g.restore();
  }
  if (crack && crack.k > 0) {        // a crack of light along a row
    const R = rowRect(L, crack.r), n = 22, y0 = R.y + R.h * 0.5;
    g.save(); g.globalAlpha = clamp(crack.k, 0, 1); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const [lw, col, blur] of [[14, 'rgba(120,200,255,0.5)', 30], [4, '#ffffff', 12]]) {
      g.shadowColor = '#bfe6ff'; g.shadowBlur = blur; g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
      for (let i = 0; i <= n; i++) { const x = lerp(BOARD.panelX + 4, BOARD.x1 - 4, i / n), y = y0 + (hash((crack.seed || 3) * 7 + i * 1.7) - 0.5) * R.h * 0.55; i ? g.lineTo(x, y) : g.moveTo(x, y); }
      g.stroke();
    }
    g.restore();
  }
  g.restore();
}
/** dim overlay for row r (drawn AFTER the cards so tiles dim with their row) */
export function dimRow(g, L, r, a, bump = 0) {
  if (a <= 0.003) return; const R = rowRect(L, r);
  g.save(); g.globalAlpha = clamp(a, 0, 1); rr(g, R.x - 2, R.y + bump - 2, R.w + 4, R.h + 4, 14); g.fillStyle = 'rgba(6,8,16,0.62)'; g.fill(); g.restore();
}

// ═════════════════════════════════════════════ fn03: spot card ══════════════════════════════════════════════════
/** One card, 4 looks (script §2.4) blended by weights: w = { back, name, tile, full } (missing = 0; they need not sum to 1).
 *  spot = { NAME, icon (canvas), tier }. (x, y) = centre; w × h = the card size (the caller interpolates rects for morphs).
 *  flip 0 = face up … 1 = face down (the card turns edge-on half way: back shown past 0.5). rot (rad), a (alpha),
 *  glow 0..1 (+ glowColor) = coloured edge glow, red = the LAST PICK variant of the back (red "?", "LAST PICK", cracks k). */
export function spotCard(g, { spot = null, x, y, w, h, wt = { name: 1 }, flip = 0, rot = 0, a = 1, glow = 0, glowColor = '#ff2d2d', red = false, cracks = 0, seed = 1, shadow = true } = {}) {
  if (a <= 0.003 || w < 2 || h < 2) return;
  const f = clamp(flip, 0, 1), back = f >= 0.5, sx = Math.max(0.02, Math.abs(Math.cos(f * Math.PI)));
  g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(x, y); g.rotate(rot); g.scale(sx, 1);
  const r = Math.min(14, h * 0.18);
  if (shadow) shadowOn(g, 16, 6, 0.5);
  if (glow > 0) { g.shadowColor = glowColor; g.shadowBlur = 40 * glow; g.shadowOffsetY = 0; }
  rr(g, -w / 2, -h / 2, w, h, r);
  if (back || !spot) {
    const grd = g.createLinearGradient(0, -h / 2, 0, h / 2); grd.addColorStop(0, red ? '#3a0f14' : '#262b3d'); grd.addColorStop(1, red ? '#1c070a' : '#151824');
    g.fillStyle = grd; g.fill(); shadowOff(g);
    g.lineWidth = Math.max(2, h * 0.04); g.strokeStyle = red ? '#ff3b3b' : '#59607c'; g.stroke();
    if (red && glow > 0) { g.save(); g.shadowColor = '#ff2d2d'; g.shadowBlur = 26 * glow; g.stroke(); g.restore(); }
    // inner frame + "?"
    g.lineWidth = Math.max(1, h * 0.015); g.strokeStyle = red ? 'rgba(255,90,90,0.5)' : 'rgba(255,255,255,0.12)'; rr(g, -w / 2 + h * 0.08, -h / 2 + h * 0.08, w - h * 0.16, h - h * 0.16, r * 0.6); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (red) {
      g.font = font(h * 0.62, true); g.fillStyle = '#ff3b3b'; g.shadowColor = 'rgba(255,40,40,0.9)'; g.shadowBlur = 20; g.fillText('?', 0, -h * 0.08); g.shadowBlur = 0;
      g.font = font(h * 0.17); g.fillStyle = '#ffffff'; g.fillText('LAST PICK', 0, h * 0.33);
      if (cracks > 0) {   // red light leaking from cracks in its back
        g.save(); rr(g, -w / 2, -h / 2, w, h, r); g.clip(); g.lineCap = 'round'; g.lineJoin = 'round';
        const nC = 5;
        for (let c = 0; c < nC; c++) {
          const kk = clamp(cracks * nC - c, 0, 1); if (kk <= 0) continue;
          const sx0 = (hash(seed * 3 + c) - 0.5) * w, sy0 = (hash(seed * 7 + c) > 0.5 ? -1 : 1) * h / 2;
          g.beginPath(); g.moveTo(sx0, sy0); let px = sx0, py = sy0;
          for (let i = 1; i <= 5 * kk; i++) { px += (hash(c * 11 + i * 3.3) - 0.5) * w * 0.22; py -= Math.sign(sy0) * h * 0.13; g.lineTo(px, py); }
          for (const [lw, col, bl] of [[h * 0.07, 'rgba(255,60,40,0.55)', 22], [h * 0.022, '#ffd0c0', 8]]) { g.shadowColor = '#ff3020'; g.shadowBlur = bl; g.strokeStyle = col; g.lineWidth = lw; g.stroke(); }
        }
        g.restore();
      }
    } else { g.font = font(h * 0.62, true); g.fillStyle = '#6c7393'; g.fillText('?', 0, h * 0.04); }
    g.restore(); return;
  }
  // face up
  const grd = g.createLinearGradient(0, -h / 2, 0, h / 2); grd.addColorStop(0, '#22273a'); grd.addColorStop(1, '#12141e');
  g.fillStyle = grd; g.fill(); shadowOff(g);
  const tc = TIER_COL[spot.tier] || '#ffffff';
  const wn = wt.name || 0, wtl = wt.tile || 0, wf = wt.full || 0;
  g.lineWidth = Math.max(2, h * 0.035); g.strokeStyle = wn > 0.5 ? 'rgba(255,255,255,0.28)' : tc; g.stroke();
  g.save(); rr(g, -w / 2, -h / 2, w, h, r); g.clip();
  // tier bar along the bottom (tile + full)
  if (wtl + wf > 0.01) { g.globalAlpha = clamp(a, 0, 1) * clamp(wtl + wf, 0, 1); g.fillStyle = tc; g.fillRect(-w / 2, h / 2 - Math.max(6, h * 0.083), w, Math.max(6, h * 0.083)); g.globalAlpha = clamp(a, 0, 1); }
  // icon: name look = left square; tile look = centred; full look = top centre
  const icS = wn * h * 0.86 + wtl * h * 0.84 + wf * h * 0.52, icX = wn * (-w / 2 + h * 0.52) + 0 * wtl + 0 * wf, icY = wn * 0 + wtl * (-h * 0.04) + wf * (-h * 0.2);
  if (spot.icon) g.drawImage(spot.icon, icX - icS / 2, icY - icS / 2, icS, icS);
  // name (name look: one line 58 px at h 104, left after the icon) / (full look: 2 lines 26 px at h 138, under the icon)
  g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  if (wn > 0.02) {
    g.globalAlpha = clamp(a, 0, 1) * clamp(wn * 1.6 - 0.6, 0, 1);
    let fs = 58 * h / 104; g.font = font(fs); const maxW = w - h * 1.1 - 26; while (g.measureText(spot.NAME).width > maxW && fs > 18) { fs -= 1; g.font = font(fs); }
    g.textAlign = 'left'; g.fillText(spot.NAME, -w / 2 + h * 1.02, h * 0.04);
  }
  if (wf > 0.02) {
    g.globalAlpha = clamp(a, 0, 1) * clamp(wf * 1.6 - 0.6, 0, 1);
    const lines = spot.LINES || [spot.NAME];
    let fs = 26 * h / 138; g.font = font(fs); while (Math.max(...lines.map((l) => g.measureText(l).width)) > w - 14 && fs > 10) { fs -= 0.5; g.font = font(fs); }
    g.textAlign = 'center';
    lines.forEach((l, i) => g.fillText(l, 0, h * 0.22 + (i - (lines.length - 1) / 2) * fs * 1.02));
  }
  g.restore();
  g.restore();
}

// ═════════════════════════════════════════════ fn03: plates, notes, titles ══════════════════════════════════════
/** the reason plate (y 1290–1390): green strip + tick on the left, white Nunito Black 44 px (shrinks to fit), centred x 495.
 *  k 0..1 pops in, drop 0..1 falls away; swap 0..1 = text change squash (from prev to text) */
export function reasonPlate(g, { text, prev = null, swap = 1, k = 1, drop = 0, y = 1290, h = 100, maxW = 860 } = {}) {
  if (k <= 0 || drop >= 1 || !text) return;
  g.save();
  const showPrev = prev && swap < 0.5, str = showPrev ? prev : text, sq = prev && swap < 1 ? Math.abs(Math.cos(swap * Math.PI)) : 1;
  let fs = 44; g.font = font(fs); const tick = 74;
  while (g.measureText(str).width + tick + 50 > maxW && fs > 24) { fs -= 1; g.font = font(fs); }
  const w = Math.max(420, g.measureText(str).width + tick + 50);
  const s = 0.86 + 0.14 * popScale(k);
  g.globalAlpha = clamp(k * 3, 0, 1) * (1 - drop);
  g.translate(CX, y + h / 2 + 70 * ease.inCubic(drop)); g.scale(s, s * Math.max(0.05, sq)); g.rotate(0.06 * drop);
  shadowOn(g, 24, 8, 0.55); rr(g, -w / 2, -h / 2, w, h, 22); g.fillStyle = 'rgba(12,14,22,0.92)'; g.fill(); shadowOff(g);
  g.save(); rr(g, -w / 2, -h / 2, w, h, 22); g.clip(); g.fillStyle = COL.FACT; g.fillRect(-w / 2, -h / 2, 12, h); g.restore();
  g.lineWidth = 3; g.strokeStyle = 'rgba(61,220,132,0.55)'; rr(g, -w / 2, -h / 2, w, h, 22); g.stroke();
  const cx = -w / 2 + 12 + 36; g.beginPath(); g.arc(cx, 0, 24, 0, Math.PI * 2); g.fillStyle = COL.FACT; g.fill();
  g.strokeStyle = COL.ink; g.lineWidth = 7; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(cx - 11, 1); g.lineTo(cx - 3, 10); g.lineTo(cx + 12, -9); g.stroke();
  g.fillStyle = '#ffffff'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(str, -w / 2 + 12 + tick, 3);
  g.restore();
}
/** "OUR OWN MAP · PINS ARE NOT REAL POSITIONS" grey pill centred at y */
export function mapNote(g, { text = 'OUR OWN MAP · PINS ARE NOT REAL POSITIONS', y = 1500, k = 1, size = 28 } = {}) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1); g.font = font(size); const tw = g.measureText(text).width, w = tw + 48, h = size * 1.6;
  rr(g, CX - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = 'rgba(70,74,88,0.88)'; g.fill();
  g.fillStyle = '#e6e8ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, CX, y + 2);
  g.restore();
}
/** the final footer line (22 px grey, y 1012–1034) */
export function footer(g, { text = "my ranking · facts checked 7 Dec 2026 · our own map, not the game's", y = 1023, k = 1 } = {}) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1); g.font = font(22); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,18,0.75)'; g.strokeText(text, CX, y);
  g.fillStyle = 'rgba(214,218,228,0.95)'; g.fillText(text, CX, y); g.restore();
}
/** L01 title: "ALL 14 NEW SPOTS, RANKED" huge yellow Luckiest on 2 lines + "FORTNITE INFINITE" white Nunito Black (y 232–480) */
export function hookTitle(g, { k = 1, drop = 0, y = 232, x = CX } = {}) {
  if (k <= 0 || drop >= 1) return;
  const L1 = 'ALL 14 NEW', L2 = 'SPOTS, RANKED', L3 = 'FORTNITE INFINITE';
  g.save();
  g.translate(x, y + ease.inCubic(drop) * 1100); g.rotate(drop * 0.16); g.globalAlpha = clamp(k * (1 - drop * 0.5), 0, 1);
  const s0 = popScale(k); g.scale(s0, s0);
  let fs = 94; g.font = font(fs, true); while (Math.max(g.measureText(L1).width, g.measureText(L2).width) > 860 && fs > 70) { fs -= 2; g.font = font(fs, true); }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  [[L1, fs * 0.5], [L2, fs * 1.5]].forEach(([l, ly]) => {
    shadowOn(g, 28, 12, 0.6); g.lineWidth = 22; g.strokeStyle = '#0b0b10'; g.strokeText(l, 0, ly); shadowOff(g);
    const grd = g.createLinearGradient(0, ly - fs / 2, 0, ly + fs / 2); grd.addColorStop(0, '#fff6a6'); grd.addColorStop(0.5, '#ffe14a'); grd.addColorStop(1, '#ffb21a');
    g.fillStyle = grd; g.fillText(l, 0, ly);
  });
  let f3 = 46; g.font = font(f3); while (g.measureText(L3).width > 760 && f3 > 30) { f3 -= 2; g.font = font(f3); }
  const y3 = fs * 2 + f3 * 0.6;
  shadowOn(g, 14, 5, 0.6); g.lineWidth = 12; g.strokeStyle = '#0b0b10'; g.strokeText(L3, 0, y3); shadowOff(g);
  g.fillStyle = '#ffffff'; g.fillText(L3, 0, y3);
  g.restore();
}
/** L18: thin circle with 4 ticks; whatever is inside is tinted orange (draw = 0..1 draws the circle in) */
export function scopeRing(g, { x, y, r = 90, k = 1, draw = 1, tint = 1 } = {}) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1);
  if (tint > 0) {
    g.save(); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.clip();
    g.globalCompositeOperation = 'multiply'; g.fillStyle = `rgba(255,${Math.round(lerp(255, 150, tint))},${Math.round(lerp(255, 40, tint))},1)`; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.28 * tint * clamp(k, 0, 1); const grd = g.createRadialGradient(x, y, 0, x, y, r); grd.addColorStop(0, '#ff9a2a'); grd.addColorStop(1, 'rgba(255,120,20,0)'); g.fillStyle = grd; g.fillRect(x - r, y - r, r * 2, r * 2);
    g.restore();
  }
  g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.shadowColor = 'rgba(0,0,0,0.6)'; g.shadowBlur = 6;
  g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(draw, 0, 1)); g.stroke();
  if (draw >= 1) for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2; g.beginPath(); g.moveTo(x + Math.cos(a) * (r - 16), y + Math.sin(a) * (r - 16)); g.lineTo(x + Math.cos(a) * (r + 14), y + Math.sin(a) * (r + 14)); g.stroke(); }
  g.restore();
}
/** soft 2D dust puffs (slam landings, the frame-0 dust line): puffs at (x, y) spread along `spread` px, k 0..1 */
export function dustPuff(g, { x, y, spread = 60, k = 0, n = 8, seed = 1, size = 26, color = '210,205,195' } = {}) {
  if (k <= 0 || k >= 1) return;
  g.save();
  for (let i = 0; i < n; i++) {
    const h1 = hash(seed * 13 + i * 3.1), h2 = hash(seed * 7 + i * 5.7), dir = (i / (n - 1 || 1)) * 2 - 1;
    const px = x + dir * spread * (0.3 + 0.9 * ease.outCubic(k)) + (h1 - 0.5) * 12, py = y - 26 * ease.outCubic(k) * h2;
    const rr2 = size * (0.5 + h1) * (0.6 + 0.8 * k);
    const grd = g.createRadialGradient(px, py, 0, px, py, rr2); grd.addColorStop(0, `rgba(${color},${0.75 * (1 - k)})`); grd.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = grd; g.fillRect(px - rr2, py - rr2, rr2 * 2, rr2 * 2);
  }
  g.restore();
}
/** a red streak behind a falling card (L24): vertical glow from y0 to y1 at x, width w */
export function streak(g, { x, y0, y1, w = 60, k = 1 } = {}) {
  if (k <= 0 || y1 <= y0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1); const grd = g.createLinearGradient(0, y0, 0, y1); grd.addColorStop(0, 'rgba(255,45,45,0)'); grd.addColorStop(1, 'rgba(255,60,50,0.85)');
  g.fillStyle = grd; g.shadowColor = '#ff2d2d'; g.shadowBlur = 24; rr(g, x - w / 2, y0, w, y1 - y0, w / 2); g.fill(); g.restore();
}

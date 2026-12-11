/*
 * src/fn01/hud.js — fn01 2D graphics drawn in the engine's composite pass (ctx.fx.draw((g) => …)), all in 1080×1920
 * frame pixels, pure functions of their arguments (animate by passing times / k values computed from ctx.t).
 *
 * SAFE AREAS (script §2.9): the caption band y 1037–1267 (54–66 %) stays clear; nothing in the bottom 18 % (y > 1574)
 * or the right 12 % (x > 950). SAFE holds the numbers; every helper here keeps itself inside x 40…950 and, where a
 * helper is anchored to a 3D point (label), it is pushed out of the caption band automatically.
 *
 *   chip(g, { text, color, x = 40, y = 150, k = 1 }) → width          status pill (FACT / EPIC TEASER / THEORY / LEAK)
 *   tab(g, { x, y, n, k = 1 })                                         "2/4" tab next to the chip
 *   theoryCard(g, { n, name, lt, tabX, tabY })                         slam (0.35 s) → hold (0.6 s) → shrink into the tab
 *   meter(g, { x, y, filled, lt = 9, over = false, w = 300, empty })   4-pip "MIND-BLOWN" meter
 *   title(g, { text = "WHAT'S BEHIND THE WALL?", y = 300, k = 1, drop = 0 })
 *   quoteCard(g, { text, strip, color, x = 60, y = 300, w = 880, k = 1, size = 60, reveal = 1, emph, sub, tail, caret })
 *       → { x, y, w, h }   reveal 0..1 = typewriter; emph = { text: 'For now…', k } dims the rest and scales/pulses it;
 *       tail = [sx, sy] turns it into a speech bubble pointing at that frame point; sub = small grey line under the card
 *   label(g, { x, y, text, pin = 90, k = 1, t = 0, dotted = false, size = 46, color = '#fff', glow = true, align })
 *       map pin label: pulsing dot at (x, y) (a projected 3D point), thin pin line up, text above, soft glow
 *   stamp(g, { text, x, y, rot = -0.12, lt, color = '#ff2d2d', size = 54 })   rubber stamp that lands with a thud
 *   pressChip(g, { x, y, quote, source, k })                           plain text press clipping, no logos
 *   counter(g, { x, y, label, value = '0', sub, flicker = 0, k, w = 760 }) "PLAYERS PAST THE WALL: 0" flip counter
 *   banner(g, { text, x = 540, y, k, color = '#fff', bg = 'rgba(12,14,22,0.82)', size = 50 })   centred label box
 *   note(g, { text, x = 40, y, k, color, strip, size = 32, maxW = 700 })   small note pill (left aligned)
 *   commentIcon(g, { x, y, s = 1, k = 1, arrow = true, t })            plain comment-bubble pictogram + down arrow
 *   glitch(g, fn, { amount, seed, y0, y1 })                            draws fn() with RGB split + slice jitter
 *   safeGuides(g)                                                      debug overlay of the forbidden zones
 */
import { clamp, lerp, ease, hash } from '../lib/util.js';

export const W = 1080, H = 1920;
export const SAFE = { capTop: 1037, capBot: 1267, bottom: 1574, right: 950, left: 40, top: 140 };
export const NU = '"ITT Nunito", sans-serif', LG = '"ITT Luckiest", sans-serif';
export const COL = { FACT: '#3ddc84', 'EPIC TEASER': '#3ddc84', THEORY: '#ffe14a', LEAK: '#ff9f1a', yellow: '#ffe14a', red: '#ff2d2d', ink: '#111216', panel: 'rgba(13,15,24,0.9)' };
export const STRIP = { 'EPIC, LAUNCH POST': COL.FACT, 'EPIC TEASER CAPTION': COL.FACT, 'LEAKED QUEST LINE': COL.LEAK, 'LEAKED CHARACTER LINE': COL.LEAK, THEORY: COL.THEORY };

export function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
const font = (px, lg = false) => (lg ? `${px}px ${LG}` : `900 ${px}px ${NU}`);
function shadowOn(g, blur = 18, y = 6, a = 0.5) { g.shadowColor = `rgba(0,0,0,${a})`; g.shadowBlur = blur; g.shadowOffsetY = y; }
function shadowOff(g) { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; }
function popScale(k) { return k >= 1 ? 1 : ease.outBack(clamp(k, 0, 1)); }

// ═════════════════════════════════════════════ chip + tab ═══════════════════════════════════════════════════════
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
export function tab(g, { x, y = 150, n, k = 1, h = 62 } = {}) {
  if (k <= 0) return 0;
  g.save();
  g.font = font(34);
  const txt = `${n}/4`, w = g.measureText(txt).width + 44;
  const s = popScale(k);
  g.translate(x, y + h / 2); g.scale(s, s);
  shadowOn(g, 14, 5, 0.45);
  rr(g, 0, -h / 2, w, h, 16); g.fillStyle = 'rgba(14,16,26,0.92)'; g.fill(); shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = COL.yellow; g.stroke();
  g.fillStyle = COL.yellow; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(txt, w / 2, 2);
  g.restore();
  return w;
}

// ═════════════════════════════════════════════ meter + theory card ══════════════════════════════════════════════
const PIP = ['#ffe14a', '#ffb52a', '#ff7a1f', '#ff2d2d'];
export function meter(g, { x, y, filled = 0, lt = 9, over = false, w = 300, label = true, t = 0 } = {}) {
  g.save();
  const pw = w / 4 - 10, ph = pw * 0.42;
  if (label) { g.font = font(30); g.fillStyle = 'rgba(255,255,255,0.85)'; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText('MIND-BLOWN', x - 16, y + ph / 2 + 1); }
  for (let i = 0; i < 4; i++) {
    const px = x + i * (pw + 10);
    const on = i < filled;
    const tf = 0.08 * i + 0.15;                     // pips fill left → right after the card lands
    const f = on ? ease.outBack(clamp((lt - tf) / 0.16, 0, 1)) : 0;
    g.save();
    let sx = 1, ox = 0, oy = 0;
    if (on && over && i === 3) {                    // the 4th pip overshoots and shakes
      const u = clamp((lt - tf) / 0.5, 0, 1);
      sx = 1 + 0.6 * Math.sin(u * Math.PI) * (1 - u * 0.5);
      ox = Math.sin(t * 90) * 5 * (1 - u * 0.6); oy = Math.cos(t * 77) * 3 * (1 - u * 0.6);
    }
    g.translate(px + pw / 2 + ox, y + ph / 2 + oy);
    rr(g, -pw / 2, -ph / 2, pw, ph, ph / 2); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fill();
    g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.4)'; g.stroke();
    if (f > 0) { g.scale(f * sx, f * sx); rr(g, -pw / 2, -ph / 2, pw, ph, ph / 2); g.fillStyle = PIP[i]; shadowOn(g, 14, 0, 0.0); g.shadowColor = PIP[i]; g.fill(); }
    g.restore();
  }
  g.restore();
}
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
export const T_CARD = 1.75;   // the card is gone (shrunk into the tab) this long after its marker
export function theoryCard(g, { n, name, lt, tabX = 300, tabY = 150, t = 0 } = {}) {
  if (lt == null || lt < 0) return null;
  const T_SLAM = 0.35, T_HOLD = 1.45, T_SHR = T_CARD;
  if (lt >= T_SHR) return 'tab';
  const cw = 820, ch = 196, cx = 480, cy = 238 + ch / 2;
  let y = cy, s = 1, a = 1, x = cx;
  if (lt < T_SLAM) { const u = lt / T_SLAM; y = lerp(-ch, cy, ease.outBack(u)); }
  else if (lt > T_HOLD) { const u = ease.inOutCubic((lt - T_HOLD) / (T_SHR - T_HOLD)); s = lerp(1, 0.12, u); x = lerp(cx, tabX + 40, u); y = lerp(cy, tabY + 31, u); a = 1 - u * 0.6; }
  const draw = (gg) => {
    gg.save(); gg.globalAlpha = a; gg.translate(x, y); gg.scale(s, s);
    shadowOn(gg, 30, 12, 0.55);
    rr(gg, -cw / 2, -ch / 2, cw, ch, 30); gg.fillStyle = 'rgba(12,14,24,0.94)'; gg.fill(); shadowOff(gg);
    gg.lineWidth = 6; gg.strokeStyle = COL.yellow; gg.stroke();
    gg.textAlign = 'center'; gg.textBaseline = 'alphabetic'; gg.lineJoin = 'round';
    gg.font = font(86, true); gg.lineWidth = 16; gg.strokeStyle = '#000'; gg.strokeText(`THEORY ${n}`, 0, -ch / 2 + 92);
    gg.fillStyle = COL.yellow; gg.fillText(`THEORY ${n}`, 0, -ch / 2 + 92);
    let fs = 50; gg.font = font(fs); while (gg.measureText(name).width > cw - 60 && fs > 30) { fs -= 2; gg.font = font(fs); }
    gg.fillStyle = '#fff'; gg.fillText(name, 0, -ch / 2 + 146);
    meter(gg, { x: -58, y: ch / 2 - 36, filled: n, lt, over: n === 4, w: 300, t });
    gg.restore();
  };
  const gl = n === 4 && lt > 0.28 && lt < 0.62 ? (0.62 - lt) / 0.34 : 0;
  glitch(g, draw, { amount: gl * (0.5 + 0.5 * hash(Math.floor(t * 30))), seed: Math.floor(t * 30), y0: 220, y1: 460 });
  return lt < T_SLAM ? 'slam' : (lt < T_HOLD ? 'hold' : 'shrink');
}

// ═════════════════════════════════════════════ title ════════════════════════════════════════════════════════════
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

// ═════════════════════════════════════════════ quote card ═══════════════════════════════════════════════════════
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
export function quoteCard(g, o = {}) {
  const { text, strip, x = 60, y = 300, w = 880, k = 1, reveal = 1, emph = null, sub = null, tail = null, caret = true, t = 0, align = 'left' } = o;
  if (k <= 0) return null;
  const color = o.color || STRIP[strip] || COL.FACT;
  let size = o.size || 60;
  const pad = 44, stripH = strip ? 56 : 0, maxW = w - pad * 2;
  const emphWords = emph ? emph.text.split(' ') : [];
  let words = text.split(' ').map((t) => ({ t, e: false }));
  if (emph) {   // mark the trailing / matching emph words
    const n = emphWords.length;
    for (let i = 0; i + n <= words.length; i++) if (words.slice(i, i + n).map((q) => q.t).join(' ') === emph.text) { for (let j = i; j < i + n; j++) words[j].e = true; if (emph.br !== false) words[i].br = true; }
  }
  let lines = layoutWords(g, words, maxW, size);
  while (lines.length > 4 && size > 40) { size -= 3; lines = layoutWords(g, words, maxW, size); }
  const lh = size * 1.22, bodyH = lines.length * lh + pad * 1.2;
  const h = stripH + bodyH;
  const s = popScale(k);
  g.save();
  g.translate(x + w / 2, y + h / 2); g.scale(s, s); g.translate(-w / 2, -h / 2);
  // panel
  shadowOn(g, 34, 14, 0.55);
  rr(g, 0, 0, w, h, 28); g.fillStyle = COL.panel; g.fill(); shadowOff(g);
  if (tail) {   // speech-bubble tail toward a frame point (given in frame px → local)
    const tx = (tail[0] - (x + w / 2)) / s + w / 2, ty = (tail[1] - (y + h / 2)) / s + h / 2;
    const bx = clamp(tx, 80, w - 80), by = ty > h ? h - 2 : 2;
    g.beginPath(); g.moveTo(bx - 34, by); g.lineTo(tx, ty); g.lineTo(bx + 34, by); g.closePath(); g.fillStyle = COL.panel; g.fill();
  }
  g.save(); rr(g, 0, 0, w, h, 28); g.clip();
  if (strip) {
    g.fillStyle = color; g.fillRect(0, 0, w, stripH);
    g.font = font(30); g.fillStyle = COL.ink; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(strip, pad, stripH / 2 + 2);
  }
  g.restore();
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.14)'; rr(g, 1.5, 1.5, w - 3, h - 3, 27); g.stroke();
  // body text (typewriter: reveal 0..1 over characters)
  const total = words.reduce((a, q) => a + q.t.length + 1, 0);
  let budget = Math.floor(clamp(reveal, 0, 1) * total + 1e-6);
  const ek = emph ? clamp(emph.k ?? 0, 0, 1) : 0;
  g.font = font(size); g.textBaseline = 'alphabetic'; g.textAlign = 'left';
  let caretPos = null;
  // emphasised group bounds (for the scale pivot)
  const eb = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  lines.forEach((L, li) => {
    const ox = align === 'center' ? (maxW - L.w) / 2 : 0;
    for (const q of L.words) if (q.e) { eb.x0 = Math.min(eb.x0, pad + ox + q.x); eb.x1 = Math.max(eb.x1, pad + ox + q.x + q.w); eb.y0 = Math.min(eb.y0, stripH + pad * 0.6 + li * lh); eb.y1 = Math.max(eb.y1, stripH + pad * 0.6 + (li + 1) * lh); }
  });
  lines.forEach((L, li) => {
    const ox = align === 'center' ? (maxW - L.w) / 2 : 0;
    const by = stripH + pad * 0.6 + li * lh + size * 0.95;
    for (const q of L.words) {
      if (budget <= 0) break;
      const str = q.t.slice(0, budget); budget -= q.t.length + 1;
      const px = pad + ox + q.x;
      if (q.e && ek > 0) {
        const cx = align === 'center' ? (eb.x0 + eb.x1) / 2 : eb.x0, cy = (eb.y0 + eb.y1) / 2;
        const sc = 1 + 0.22 * ease.outBack(ek) + 0.05 * Math.sin(t * 9) * ek;
        g.save(); g.translate(cx, cy); g.scale(sc, sc); g.translate(-cx, -cy);
        g.shadowColor = 'rgba(255,225,74,0.8)'; g.shadowBlur = 24 * ek;
        g.fillStyle = lerpCol('#ffffff', COL.yellow, ek); g.fillText(str, px, by);
        g.restore();
      } else {
        g.globalAlpha = 1 - 0.62 * ek; g.fillStyle = '#ffffff'; g.fillText(str, px, by); g.globalAlpha = 1;
      }
      caretPos = [px + g.measureText(str).width + 6, by];
    }
  });
  if (caret && reveal < 1 && caretPos && Math.floor(t * 4) % 2 === 0) { g.fillStyle = color; g.fillRect(caretPos[0], caretPos[1] - size * 0.78, 6, size * 0.86); }
  g.restore();
  if (sub) {
    g.save(); g.font = font(30); g.textAlign = 'left'; g.textBaseline = 'top'; g.globalAlpha = clamp(k * 1.5 - 0.5, 0, 1);
    shadowOn(g, 8, 2, 0.8); g.fillStyle = 'rgba(235,235,245,0.92)'; g.fillText(sub, x + 10, y + h + 16); g.restore();
  }
  return { x, y, w, h: h + (sub ? 56 : 0) };
}
function lerpCol(a, b, u) {
  const p = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], u))).join(',')})`;
}

// ═════════════════════════════════════════════ map labels ═══════════════════════════════════════════════════════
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

// ═════════════════════════════════════════════ stamps, chips, counter, banner, note ═══════════════════════════
export function stamp(g, { text, x = 540, y = 800, rot = -0.12, lt = 1, color = COL.red, size = 54, maxW = 820, from = 1.9 } = {}) {
  if (lt < 0) return;
  const u = clamp(lt / 0.16, 0, 1), sc = lerp(from, 1, ease.inCubic(u)), a = clamp(lt / 0.06, 0, 1);
  g.save(); g.translate(x, y); g.rotate(rot); g.scale(sc, sc); g.globalAlpha = a;
  let fs = size; g.font = font(fs); while (g.measureText(text).width > maxW - 60 && fs > 28) { fs -= 2; g.font = font(fs); }
  const tw = g.measureText(text).width, bw = tw + 60, bh = fs * 1.6;
  g.fillStyle = 'rgba(10,10,14,0.85)'; rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.fill();
  g.lineWidth = 8; g.strokeStyle = color; rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.stroke();
  g.lineWidth = 3; rr(g, -bw / 2 + 10, -bh / 2 + 10, bw - 20, bh - 20, 10); g.stroke();
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 0, 3);
  // grunge: a few deterministic dark specks in the ink (clipped to the stamp box, never punching through the frame)
  rr(g, -bw / 2, -bh / 2, bw, bh, 16); g.clip();
  g.fillStyle = 'rgba(10,10,14,0.7)';
  for (let i = 0; i < 40; i++) { const px = (hash(i * 3.7 + text.length) - 0.5) * bw, py = (hash(i * 9.1) - 0.5) * bh; g.beginPath(); g.arc(px, py, 1 + hash(i) * 2.5, 0, Math.PI * 2); g.fill(); }
  g.restore();
}
export function pressChip(g, { x, y, quote, source, k = 1, rot = 0 } = {}) {
  if (k <= 0) return;
  g.save(); const s = popScale(k); g.translate(x, y); g.rotate(rot); g.scale(s, s);
  g.font = font(48); const q = `“${quote}”`; const qw = g.measureText(q).width;
  g.font = font(28); const sw = g.measureText(source).width;
  const w = Math.max(qw, sw) + 64, h = 138;
  shadowOn(g, 22, 8, 0.5); rr(g, -w / 2, -h / 2, w, h, 22); g.fillStyle = '#f4f1e8'; g.fill(); shadowOff(g);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  g.font = font(48); g.fillStyle = COL.ink; g.fillText(q, 0, -4);
  g.font = font(28); g.fillStyle = '#5b5f6e'; g.fillText(source.toUpperCase(), 0, 42);
  g.restore();
}
export function counter(g, { x = 540, y = 520, label = 'PLAYERS PAST THE WALL:', value = '0', sub = null, flicker = 0, k = 1, w = 820, t = 0 } = {}) {
  if (k <= 0) return;
  g.save(); const s = popScale(k); g.translate(x, y); g.scale(s, s);
  // stencilled on the stone: light paint, slightly transparent, with a flip-digit box
  g.globalAlpha = 0.95;
  let fs = 50; g.font = font(fs); while (g.measureText(label).width > w - 250 && fs > 30) { fs -= 2; g.font = font(fs); }
  const lw = g.measureText(label).width;
  const bw = 150, bh = 196, gap = 30, tot = lw + gap + bw;
  const lx = -tot / 2;
  g.textAlign = 'left'; g.textBaseline = 'middle';
  shadowOn(g, 10, 3, 0.7); g.fillStyle = '#ece8dc'; g.fillText(label, lx, 0); shadowOff(g);
  // flip box
  const bx = lx + lw + gap;
  shadowOn(g, 20, 8, 0.6); rr(g, bx, -bh / 2, bw, bh, 18); g.fillStyle = '#16171c'; g.fill(); shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = '#ece8dc'; g.stroke();
  g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(bx + 6, -2, bw - 12, 4);
  // digit with a flip wobble: flicker 0..1 squashes it toward the next card, then it springs back to 0
  const sq = 1 - 0.85 * clamp(flicker, 0, 1);
  g.save(); g.beginPath(); g.rect(bx, -bh / 2, bw, bh); g.clip();
  g.translate(bx + bw / 2, 0); g.scale(1, sq);
  g.font = font(160, true); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = COL.yellow; g.fillText(value, 0, 10);
  if (flicker > 0.3) { g.globalAlpha = flicker * 0.7; g.fillStyle = '#ffffff'; g.fillText('1', 0, 10 + 200 * (1 - flicker)); }
  g.restore();
  if (sub) { g.font = font(30); g.textAlign = 'center'; g.textBaseline = 'top'; shadowOn(g, 8, 2, 0.8); g.fillStyle = 'rgba(236,232,220,0.92)'; g.fillText(sub, 0, bh / 2 + 22); }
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

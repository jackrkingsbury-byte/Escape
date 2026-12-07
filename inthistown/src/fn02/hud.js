/*
 * src/fn02/hud.js — fn02 2D graphics (adapted copy of src/fn01/hud.js) drawn in the engine's composite pass
 * (ctx.fx.draw((g) => …)), all in 1080×1920 frame pixels, pure functions of their arguments (animate by passing times /
 * k values computed from ctx.t). Fonts: NU = Nunito Black ("ITT Nunito" 900), LG = Luckiest Guy ("ITT Luckiest").
 *
 * SAFE AREAS (script §2.6): the caption band y 1037–1267 (54–66 %) stays clear; nothing in the bottom 18 % (y > 1574)
 * or the right 12 % (x > 950). SAFE holds the numbers; the content column is x 40…950 (centre CX = 495).
 *
 * ─── fn02 pieces (new) ──────────────────────────────────────────────────────────────────────────────────────────────
 *   hookTitle(g, { k = 1, drop = 0, y = 300 })        L01 "9 NEW THINGS" (yellow Luckiest) / "FORTNITE INFINITE" + small
 *                                                     "IN 60 SECONDS" (white Nunito); drop 0..1 = falls away (H1)
 *   slab(g, { n, name, lt, tabX, tabY = 150, t, glitch = 0 }) → 'slam' | 'hold' | 'shrink' | 'tab' | null
 *       countdown slab: slams down from the top edge (lt 0 → T_SLAM 0.30 = the lNN_slabland marker), holds in the top
 *       22 % for 0.5 s, shrinks into the "#n" tab next to the chip (gone at T_SLAB = 1.1 s). glitch 0..1 = RGB-split.
 *   slabCard(g, { n, name, x, y, s = 1, a = 1 })      the slab card itself at any spot / scale (used by slab())
 *   tab(g, { x, y = 150, n, k = 1 }) → width         "#7" tab next to the chip
 *   pips(g, { x, y, w = 300, fills = [9 × lt|null], draw = 1, over = null, t, k = 1, big = false })
 *       9-pip strip. fills[i] = seconds since pip i filled (null / < 0 = empty) → pop-in; draw 0..1 draws the empty
 *       outlines in left → right (L01); over = seconds since the 9th pip filled → overshoot + shake (L22).
 *   flipCounter(g, { x = 495, y, label, value, prev = null, flip = 1, sub = null, k = 1, valueSize = 150, maxW = 860 })
 *       → { h }  label line (a ':' is added if missing → "LABEL: VALUE" as the fact-check lists it) over a split-flap
 *       value panel that sizes itself to the value ("LESS THAN 1 DAY", "19,000,000+", "14"); prev + flip 0..1 = the top
 *       flap falls from prev to value; sub = small grey line under it.
 *   compareBars(g, { x = 70, y, w = 840, rows: [{ label, frac, color, lt, overshoot }], size = 34 }) → height
 *       horizontal bars drawn left → right (lt = seconds since that bar starts drawing; overshoot = bounce past frac).
 *   tagPill(g, { text, x = 40, y, k = 1, kind = 'plain' | 'tick' | 'grey', size = 34 }) → height   pops in (k 0..1)
 *   timelineBar(g, { x0 = 80, x1 = 910, y, draw = 1, left, right, marker = 0, moon = true, t, k = 1 })
 *       a line with 2 ticks, a 2-line label under each tick (split at ': '), a small moon between them, and a glowing
 *       marker at marker 0..1 along the line.
 *   nameTicker(g, { names, i, lt = 1, x = 495, y, size = 40, k = 1 })   one name at a time (swap: lt = seconds since
 *       name i appeared → quick flip-in). i < 0 = nothing.
 *   subLine(g, { text, x = 495, y, k = 1, size = 30, align = 'center' })   small grey sub-line on a soft shadow
 *   bolt2D(g, { x0, y0, x1, y1, seed = 1, k = 1, width = 10 })   jagged lightning in frame pixels (behind a slab…)
 *   flash(g, a, color = '#fff')                                   full-frame flash
 *   STRIP adds 'EPIC ON X, 6 DEC', 'EPIC, UPDATE NOTES', 'EPIC, FORTNITE STATUS' (green); stamp() adds { tick }.
 *
 * ─── kept from fn01 ────────────────────────────────────────────────────────────────────────────────────────────────
 *   chip(g, { text, color, x = 40, y = 150, k = 1 }) → width          status pill (FACT)
 *   title(g, { text, y, k, drop, size })                              big yellow Luckiest title (multi-line)
 *   quoteCard(g, { text, strip, color, x = 60, y = 300, w = 880, k = 1, size = 60, reveal = 1, emph, sub, tail })
 *   label(g, { x, y, text, pin = 90, k = 1, t = 0, dotted = false, size = 46, color = '#fff', glow = true, dot = true })
 *       map pin label at a projected 3D point (kept out of the caption band automatically)
 *   stamp(g, { text, x, y, rot = -0.12, lt, color = '#ff2d2d', size = 54, tick = false })   lands with a thud
 *   counter(g, { … })   fn01's fixed-box flip counter (prefer flipCounter)
 *   banner(g, { text, x = 495, y, k, color = '#fff', bg, size = 50, border })   centred label box
 *   note(g, { text, x = 40, y, k, color, strip, size = 32, maxW = 760, quote = false }) → height   small note pill
 *   commentIcon(g, { x, y, s = 1, k = 1, arrow = true, t, arrowTo })  plain comment-bubble pictogram + down arrow
 *   glitch(g, fn, { amount, seed, y0, y1 }) · pressChip · meter · theoryCard (fn01, unused) · safeGuides(g) · rr()
 */
import { clamp, lerp, ease, hash } from '../lib/util.js';

export const W = 1080, H = 1920;
export const SAFE = { capTop: 1037, capBot: 1267, bottom: 1574, right: 950, left: 40, top: 140 };
export const NU = '"ITT Nunito", sans-serif', LG = '"ITT Luckiest", sans-serif';
export const COL = { FACT: '#3ddc84', 'EPIC TEASER': '#3ddc84', THEORY: '#ffe14a', LEAK: '#ff9f1a', yellow: '#ffe14a', red: '#ff2d2d', ink: '#111216', panel: 'rgba(13,15,24,0.9)' };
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
  const txt = `#${n}`, w = g.measureText(txt).width + 44;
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

// ═════════════════════════════════════════════ fn02: hook title ═════════════════════════════════════════════════
export function hookTitle(g, { k = 1, drop = 0, y = 318, x = CX, s = 1 } = {}) {
  if (k <= 0 || drop >= 1) return;
  g.save();
  const dy = ease.inCubic(drop) * 1000, rot = drop * 0.16;
  g.translate(x, y + dy); g.rotate(rot); g.globalAlpha = clamp(k * (1 - drop * 0.5), 0, 1);
  const s0 = popScale(k) * s; g.scale(s0, s0);
  g.textBaseline = 'middle'; g.lineJoin = 'round';
  // line 1: 9 NEW THINGS (centred); lines 2 + 3 are left-aligned with it
  let fs = 168; g.font = font(fs, true); while (g.measureText('9 NEW THINGS').width > 860 && fs > 80) { fs -= 4; g.font = font(fs, true); }
  const w1 = g.measureText('9 NEW THINGS').width, xl = -w1 / 2 + 6;
  g.textAlign = 'center';
  shadowOn(g, 30, 14, 0.6); g.lineWidth = 26; g.strokeStyle = '#0b0b10'; g.strokeText('9 NEW THINGS', 0, 0); shadowOff(g);
  const grd = g.createLinearGradient(0, -fs / 2, 0, fs / 2); grd.addColorStop(0, '#fff6a6'); grd.addColorStop(0.5, '#ffe14a'); grd.addColorStop(1, '#ffb21a');
  g.fillStyle = grd; g.fillText('9 NEW THINGS', 0, 0);
  // line 2: FORTNITE INFINITE
  let f2 = 76; g.font = font(f2); while (g.measureText('FORTNITE INFINITE').width > w1 - 12 && f2 > 40) { f2 -= 2; g.font = font(f2); }
  const y2 = fs * 0.5 + f2 * 0.72;
  g.textAlign = 'left';
  shadowOn(g, 16, 6, 0.6); g.lineWidth = 13; g.strokeStyle = '#0b0b10'; g.strokeText('FORTNITE INFINITE', xl, y2); shadowOff(g);
  g.fillStyle = '#ffffff'; g.fillText('FORTNITE INFINITE', xl, y2);
  // line 3: IN 60 SECONDS on its own yellow pill (the promise of the video), right edge well inside x 900
  const f3 = 48; g.font = font(f3); const b3 = g.measureText('IN 60 SECONDS').width, ph = f3 * 1.42, y3 = y2 + f2 * 0.62 + 14 + ph / 2;
  shadowOn(g, 12, 5, 0.55); rr(g, xl - 4, y3 - ph / 2, b3 + 40, ph, ph / 2); g.fillStyle = COL.yellow; g.fill(); shadowOff(g);
  g.lineWidth = 4; g.strokeStyle = '#0b0b10'; g.stroke();
  g.fillStyle = COL.ink; g.fillText('IN 60 SECONDS', xl + 16, y3 + 2);
  g.restore();
}

// ═════════════════════════════════════════════ fn02: countdown slab + tab + pips ══════════════════════════════
export const T_SLAM = 0.30, T_SLAB_HOLD = 0.80, T_SLAB = 1.10;
export function slabCard(g, { n, name, x = CX, y = 262, s = 1, a = 1, w = 840, h = 316 } = {}) {
  g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(x, y); g.scale(s, s);
  shadowOn(g, 34, 14, 0.6);
  rr(g, -w / 2, -h / 2, w, h, 34); g.fillStyle = 'rgba(12,14,24,0.95)'; g.fill(); shadowOff(g);
  g.lineWidth = 7; g.strokeStyle = COL.yellow; g.stroke();
  g.lineWidth = 2; g.strokeStyle = 'rgba(255,225,74,0.35)'; rr(g, -w / 2 + 14, -h / 2 + 14, w - 28, h - 28, 24); g.stroke();
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  g.font = font(196, true); g.lineWidth = 22; g.strokeStyle = '#000'; g.strokeText(String(n), 0, -h / 2 + 196);
  const grd = g.createLinearGradient(0, -h / 2 + 30, 0, -h / 2 + 196); grd.addColorStop(0, '#fff6a6'); grd.addColorStop(0.55, '#ffe14a'); grd.addColorStop(1, '#ffb21a');
  g.fillStyle = grd; g.fillText(String(n), 0, -h / 2 + 196);
  let fs = 62; g.font = font(fs); while (g.measureText(name).width > w - 70 && fs > 30) { fs -= 2; g.font = font(fs); }
  g.fillStyle = '#ffffff'; g.fillText(name, 0, h / 2 - 34);
  g.restore();
}
export function slab(g, { n, name, lt, tabX = 230, tabY = 150, t = 0, glitch: gl = 0 } = {}) {
  if (lt == null || lt < 0) return null;
  if (lt >= T_SLAB) return 'tab';
  const cy = 262; let y = cy, s = 1, a = 1, x = CX;
  if (lt < T_SLAM) { const u = lt / T_SLAM; y = lerp(-200, cy, ease.outBack(u)); s = lerp(1.08, 1, u); }
  else if (lt > T_SLAB_HOLD) { const u = ease.inOutCubic((lt - T_SLAB_HOLD) / (T_SLAB - T_SLAB_HOLD)); s = lerp(1, 0.1, u); x = lerp(CX, tabX + 36, u); y = lerp(cy, tabY + 31, u); a = 1 - 0.5 * u; }
  // landing thud: a quick squash + white rim flash just after T_SLAM
  const land = lt >= T_SLAM && lt < T_SLAM + 0.12 ? 1 - (lt - T_SLAM) / 0.12 : 0;
  const draw = (gg) => {
    slabCard(gg, { n, name, x, y, s: s * (1 + 0.03 * land), a });
    if (land > 0) { gg.save(); gg.globalAlpha = 0.5 * land; gg.translate(x, y); gg.scale(s, s); rr(gg, -420, -158, 840, 316, 34); gg.lineWidth = 16; gg.strokeStyle = '#ffffff'; gg.stroke(); gg.restore(); }
  };
  if (gl > 0.01) glitch(g, draw, { amount: gl * (0.5 + 0.5 * hash(Math.floor(t * 30))), seed: Math.floor(t * 30), y0: 60, y1: 470 }); else draw(g);
  return lt < T_SLAM ? 'slam' : (lt < T_SLAB_HOLD ? 'hold' : 'shrink');
}
export function pips(g, { x, y, w = 300, fills = [], draw = 1, over = null, t = 0, k = 1, big = false } = {}) {
  if (k <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1);
  const gap = big ? 16 : 7, pw = (w - gap * 8) / 9, ph = Math.max(10, pw * (big ? 0.46 : 0.5));
  for (let i = 0; i < 9; i++) {
    const di = clamp(draw * 9 - i, 0, 1); if (di <= 0) continue;
    const px = x + i * (pw + gap);
    const lt = fills[i];
    const f = lt != null && lt >= 0 ? ease.outBack(clamp(lt / 0.2, 0, 1)) : 0;
    let sx = 1, ox = 0, oy = 0;
    if (i === 8 && over != null && over >= 0) { const u = clamp(over / 0.55, 0, 1); sx = 1 + 0.7 * Math.sin(u * Math.PI) * (1 - 0.4 * u); ox = Math.sin(t * 90) * 5 * (1 - u); oy = Math.cos(t * 77) * 3 * (1 - u); }
    g.save(); g.translate(px + pw / 2 + ox, y + ph / 2 + oy);
    g.scale(lerp(0.4, 1, ease.outBack(di)), lerp(0.4, 1, ease.outBack(di)));
    rr(g, -pw / 2, -ph / 2, pw, ph, ph / 2); g.fillStyle = 'rgba(10,12,20,0.6)'; g.fill();
    g.lineWidth = big ? 4 : 3; g.strokeStyle = 'rgba(255,255,255,0.75)'; g.stroke();
    if (f > 0) {
      g.scale(f * sx, f * sx); rr(g, -pw / 2, -ph / 2, pw, ph, ph / 2);
      const grd = g.createLinearGradient(0, -ph / 2, 0, ph / 2); grd.addColorStop(0, '#fff6a6'); grd.addColorStop(1, '#ffc21a');
      g.shadowColor = 'rgba(255,214,60,0.9)'; g.shadowBlur = big ? 20 : 12; g.fillStyle = grd; g.fill();
    }
    g.restore();
  }
  g.restore();
}

// ═════════════════════════════════════════════ fn02: flip counter ════════════════════════════════════════════════
function flapPanel(g, { x, y, w, h }) {
  const grd = g.createLinearGradient(0, y, 0, y + h); grd.addColorStop(0, '#2b2f3c'); grd.addColorStop(0.5, '#1d2029'); grd.addColorStop(0.5, '#15171f'); grd.addColorStop(1, '#22252f');
  rr(g, x, y, w, h, 22); g.fillStyle = grd; g.fill(); g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.2)'; g.stroke();
}
export function flipCounter(g, { x = CX, y = 300, label, value, prev = null, flip = 1, sub = null, k = 1, valueSize = 150, maxW = 860, color = COL.yellow } = {}) {
  if (k <= 0) return { h: 0 };
  g.save(); const s = popScale(k); g.translate(x, y); g.scale(s, s); g.globalAlpha = clamp(k * 2, 0, 1);
  const lab = label ? (/[:]\s*$/.test(label) ? label : label + ':') : null;
  let ly = 0;
  if (lab) { let fs = 50; g.font = font(fs); while (g.measureText(lab).width > maxW - 40 && fs > 28) { fs -= 2; g.font = font(fs); }
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; shadowOn(g, 12, 4, 0.8); g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = 'rgba(8,10,18,0.85)'; g.strokeText(lab, 0, 46); shadowOff(g);
    g.fillStyle = '#ffffff'; g.fillText(lab, 0, 46); ly = 70; }
  let vs = valueSize; g.font = font(vs, true);
  const wOf = (v) => (v == null ? 0 : g.measureText(String(v)).width);
  while (Math.max(wOf(value), wOf(prev)) + 90 > maxW && vs > 60) { vs -= 4; g.font = font(vs, true); }
  const pw = Math.max(vs * 1.05, Math.max(wOf(value), wOf(prev)) + 80), ph = vs * 1.22, px = -pw / 2, py = ly;
  shadowOn(g, 24, 10, 0.6); flapPanel(g, { x: px, y: py, w: pw, h: ph }); shadowOff(g);
  const cy = py + ph / 2 + vs * 0.07;
  g.save(); rr(g, px, py, pw, ph, 22); g.clip();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.shadowColor = 'rgba(255,225,74,0.5)'; g.shadowBlur = 22;
  const f = clamp(flip, 0, 1);
  if (prev == null || f >= 1) g.fillText(String(value), 0, cy);
  else {
    // bottom half: prev until the flap passes the middle, then value; top half: value behind, prev on the falling flap
    g.save(); g.beginPath(); g.rect(px, py, pw, ph / 2); g.clip(); g.fillText(String(value), 0, cy); g.restore();
    g.save(); g.beginPath(); g.rect(px, py + ph / 2, pw, ph / 2); g.clip(); g.fillText(String(f < 0.5 ? prev : value), 0, cy); g.restore();
    const a = f < 0.5 ? Math.cos(f * Math.PI) : -Math.cos(f * Math.PI);   // flap height factor 1 → 0 → 1
    g.save();
    if (f < 0.5) { g.beginPath(); g.rect(px, py, pw, ph / 2); g.clip(); g.translate(0, py + ph / 2); g.scale(1, a); g.translate(0, -(py + ph / 2)); flapPanel(g, { x: px, y: py, w: pw, h: ph }); g.fillStyle = color; g.fillText(String(prev), 0, cy); }
    else { g.beginPath(); g.rect(px, py + ph / 2, pw, ph / 2); g.clip(); g.translate(0, py + ph / 2); g.scale(1, a); g.translate(0, -(py + ph / 2)); flapPanel(g, { x: px, y: py, w: pw, h: ph }); g.fillStyle = color; g.fillText(String(value), 0, cy); }
    g.restore();
  }
  g.restore();
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(px + 4, py + ph / 2 - 2.5, pw - 8, 5);
  let h = py + ph;
  if (sub) { g.font = font(30); g.textAlign = 'center'; g.textBaseline = 'top'; shadowOn(g, 8, 2, 0.9); g.fillStyle = 'rgba(236,236,246,0.95)'; g.fillText(sub, 0, h + 16); shadowOff(g); h += 56; }
  g.restore();
  return { h: h * s, panelW: pw };
}

// ═════════════════════════════════════════════ fn02: compare bars, tag pills ════════════════════════════════════
export function compareBars(g, { x = 70, y = 600, w = 840, rows = [], size = 34, barH = 54 } = {}) {
  g.save();
  let yy = y;
  for (const r of rows) {
    const lt = r.lt ?? 1; if (lt < 0) { yy += size * 1.3 + barH + 18; continue; }
    const a = clamp(lt / 0.15, 0, 1);
    g.globalAlpha = a;
    g.font = font(size); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; shadowOn(g, 10, 3, 0.85);
    g.fillStyle = r.labelColor || '#ffffff'; g.fillText(r.label, x, yy + size); shadowOff(g);
    const by = yy + size * 1.3;
    rr(g, x, by, w, barH, barH / 2); g.fillStyle = 'rgba(10,12,20,0.55)'; g.fill();
    const u = clamp(lt / (r.dur ?? 0.55), 0, 1);
    const p = r.overshoot ? ease.outBack(u) : ease.outCubic(u);
    const bw = Math.max(barH, w * r.frac * p);
    shadowOn(g, 16, 0, 0.0); g.shadowColor = r.glow || 'transparent'; g.shadowBlur = r.glow ? 26 : 0;
    rr(g, x, by, bw, barH, barH / 2); g.fillStyle = r.color || '#9aa0ad'; g.fill(); shadowOff(g);
    g.fillStyle = 'rgba(255,255,255,0.28)'; rr(g, x + 8, by + 6, Math.max(0, bw - 16), barH * 0.28, barH * 0.14); g.fill();
    yy = by + barH + 22;
  }
  g.restore();
  return yy - y;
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

// ═════════════════════════════════════════════ fn02: timeline bar, ticker, sub-line, bolt, flash ═══════════════
export function timelineBar(g, { x0 = 80, x1 = 910, y = 640, draw = 1, left = '', right = '', marker = 0, moon = true, t = 0, k = 1, size = 30, labels = null } = {}) {
  if (k <= 0 || draw <= 0) return;
  g.save(); g.globalAlpha = clamp(k, 0, 1);
  const xe = lerp(x0, x1, ease.outCubic(clamp(draw, 0, 1)));
  // two-line labels: LEFT under the bar (left-aligned at its tick), RIGHT above the bar (right-aligned at its tick)
  const L1 = String(left).split(': '), L2 = String(right).split(': '), lh = size * 1.16;
  const la = labels ?? 1, ra = labels ?? clamp((draw - 0.92) / 0.08, 0, 1);
  const top = y - 26 - lh * L2.length - 14, bot = y + 26 + lh * L1.length + 12;
  rr(g, x0 - 30, top, x1 - x0 + 60, bot - top, 26); g.fillStyle = 'rgba(10,12,22,0.8)'; g.fill();
  g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 7; g.beginPath(); g.moveTo(x0, y); g.lineTo(xe, y); g.stroke();
  const tick = (x, lines, align, a, above) => {
    if (a <= 0) return;
    g.save(); g.globalAlpha *= a;
    g.lineWidth = 6; g.beginPath(); g.moveTo(x, y - 18); g.lineTo(x, y + 18); g.stroke();
    g.font = font(size); g.textAlign = align; g.textBaseline = 'top';
    lines.forEach((ln, i) => {
      const yy = above ? y - 26 - lh * (lines.length - i) : y + 26 + i * lh;
      g.fillStyle = i ? '#ffffff' : 'rgba(255,225,74,0.98)'; g.fillText(i === 0 && lines.length > 1 ? ln + ':' : ln, x, yy);
    });
    g.restore();
  };
  tick(x0, L1, 'left', la, false);
  tick(x1, L2, 'right', ra, true);
  if (moon && draw > 0.5) {   // small crescent moon under the bar, right of the left labels
    const mx = x1 - 70, my = y + 26 + lh * 0.9, R = 22;
    g.save(); g.globalAlpha *= clamp((draw - 0.5) * 3, 0, 1);
    g.shadowColor = 'rgba(255,240,200,0.8)'; g.shadowBlur = 16;
    g.beginPath(); g.arc(mx, my, R, 0, Math.PI * 2); g.clip();
    g.beginPath(); g.arc(mx, my, R, 0, Math.PI * 2); g.arc(mx + 10, my - 7, R * 0.86, 0, Math.PI * 2); g.fillStyle = '#fff3cf'; g.fill('evenodd');
    g.restore();
  }
  if (marker > 0 || draw >= 1) {
    const mx = lerp(x0, x1, clamp(marker, 0, 1));
    g.shadowColor = 'rgba(255,214,60,0.95)'; g.shadowBlur = 22;
    g.beginPath(); g.arc(mx, y, 17 + 2 * Math.sin(t * 8), 0, Math.PI * 2); g.fillStyle = COL.yellow; g.fill(); g.shadowBlur = 0;
    g.lineWidth = 4; g.strokeStyle = '#000'; g.stroke();
  }
  g.restore();
}
export function nameTicker(g, { names = [], i = -1, lt = 1, x = CX, y = 640, size = 40, k = 1 } = {}) {
  if (k <= 0 || i < 0 || i >= names.length) return;
  const name = names[i];
  g.save(); g.globalAlpha = clamp(k, 0, 1);
  g.font = font(size); const tw = g.measureText(name).width, w = Math.max(360, tw + 60), h = size * 1.55;
  shadowOn(g, 14, 5, 0.45); rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.fillStyle = 'rgba(12,14,22,0.88)'; g.fill(); shadowOff(g);
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.25)'; g.stroke();
  g.save(); rr(g, x - w / 2, y - h / 2, w, h, h / 2); g.clip();
  const u = ease.outCubic(clamp(lt / 0.08, 0, 1));
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff';
  g.fillText(name, x, y + 2 + (1 - u) * h * 0.8);
  g.restore(); g.restore();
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

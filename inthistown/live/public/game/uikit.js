// Small DOM helpers shared by hud.js and ceremony.js (no three.js, no game state).
// Everything viewer-typed goes in with textContent, never innerHTML.

/** create an element: h('div', 'cls a', 'text') */
export function h(tag, cls = '', text = null) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== null && text !== undefined) e.textContent = String(text);
  return e;
}

/** string → stable 32-bit hash */
export function hash(s = '') {
  let x = 2166136261;
  for (const ch of String(s)) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619); }
  return x >>> 0;
}

const BUBBLE = ['#ff4f8b', '#ffb21f', '#2fc6a8', '#6a5cff', '#ff7a2f', '#2f9bff', '#3fcf5a', '#e04fd0', '#ff5a5a', '#00b3c7'];
/** a viewer's fallback colour (same name → same colour) */
export const colorFor = (name) => BUBBLE[hash(name) % BUBBLE.length];

/** "Kayla Smith" → "KS", "@xX_gamer_Xx" → "XG" (letters/digits only) */
export function initials(name = '') {
  const parts = String(name).replace(/^@/, '').split(/[\s._\-]+/).map((p) => [...p].filter((c) => /[\p{L}\p{N}]/u.test(c))).filter((p) => p.length);
  if (!parts.length) return '?';
  const a = parts[0][0], b = parts.length > 1 ? parts[1][0] : (parts[0][1] || '');
  return (a + b).toUpperCase();
}

/**
 * Round avatar: an initials bubble that is always there, with the TikTok profile picture on top when it loads.
 * Never blocks: a broken / slow image simply leaves the initials showing.
 */
export function avatarEl(url, name, cls = '') {
  const a = h('div', ('itt-av ' + cls).trim());
  a.style.setProperty('--av', colorFor(name));
  a.appendChild(h('span', 'itt-av-i', initials(name)));
  if (url && /^(https?:|data:|blob:|\/)/i.test(String(url))) {
    const im = new Image();
    im.alt = ''; im.decoding = 'async'; im.referrerPolicy = 'no-referrer';
    im.onerror = () => im.remove();
    im.onload = () => im.classList.add('ok');
    im.src = url;
    a.appendChild(im);
  }
  return a;
}

/** "@name" for display: cut to n graphemes */
export function at(name, n = 18) {
  const s = String(name ?? '').trim().replace(/^@+/, '');
  const g = [...s];
  return '@' + (g.length > n ? g.slice(0, n - 1).join('').trimEnd() + '…' : s);
}
export function cut(s, n) { const g = [...String(s ?? '')]; return g.length > n ? g.slice(0, n - 1).join('').trimEnd() + '…' : g.join(''); }

/** split into graphemes (emoji stay whole) */
export function graphemes(text) {
  const s = String(text ?? '');
  return (typeof Intl !== 'undefined' && Intl.Segmenter) ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((x) => x.segment) : [...s];
}

/** one shared clock knob for tests: window.__uiTimeScale = 0.25 makes every UI wait 4× faster */
export function wait(ms) { const k = (typeof window !== 'undefined' && window.__uiTimeScale) || 1; return new Promise((r) => setTimeout(r, Math.max(0, ms * k))); }

/** restart a CSS animation class on an element */
export function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

/** inject a <style> once */
export function injectCss(id, css) {
  if (document.getElementById(id)) return;
  const s = document.createElement('style'); s.id = id; s.textContent = css; document.head.appendChild(s);
}

/**
 * Typewriter on the real clock (a slow frame catches up instead of typing slower). textContent only.
 * Returns a Promise<boolean> (false when cancelled by a newer call with the same token holder).
 */
export function typeInto(el, text, { holder, key = 'type', cps = 0, maxSec = 0, caret = true } = {}) {
  holder = holder || el; holder.__tok = holder.__tok || {};
  const tok = (holder.__tok[key] = (holder.__tok[key] || 0) + 1);
  const seg = graphemes(text);
  const speed = cps || Math.max(20, Math.min(52, 18 + seg.length / 3));
  const at0 = []; let tt = 40;
  for (const ch of seg) { at0.push(tt); tt += (1000 / speed) * (/[.!?…]/.test(ch) ? 2.6 : /[,;:]/.test(ch) ? 1.6 : /\s/.test(ch) ? 0.6 : 1); }
  if (maxSec > 0 && tt > maxSec * 1000) { const k = (maxSec * 1000) / tt; for (let i = 0; i < at0.length; i++) at0[i] *= k; }
  el.textContent = '';
  const txt = document.createTextNode(''); el.appendChild(txt);
  let car = null;
  if (caret) { car = h('span', 'itt-caret', '▌'); el.appendChild(car); }
  const k = (typeof window !== 'undefined' && window.__uiTimeScale) || 1;
  return new Promise((resolve) => {
    if (!seg.length) { car?.remove(); return resolve(true); }
    let i = 0; const t0 = performance.now();
    const step = () => {
      if (holder.__tok[key] !== tok) return resolve(false);
      const el2 = (performance.now() - t0) / k;
      let add = '';
      while (i < seg.length && at0[i] <= el2) add += seg[i++];
      if (add) txt.data += add;
      if (i >= seg.length) { car?.remove(); return resolve(true); }
      setTimeout(step, Math.max(12, (at0[i] - el2) * k));
    };
    setTimeout(step, 40 * k);
  });
}
/** cancel a running typeInto on the same holder/key and show the full text now */
export function typeFinish(el, text, { holder, key = 'type' } = {}) {
  holder = holder || el; holder.__tok = holder.__tok || {}; holder.__tok[key] = (holder.__tok[key] || 0) + 1;
  el.textContent = String(text ?? '');
}

/** the stage scale (the 1080×1920 #stage is CSS-scaled to the window): screen px → stage px */
export function stageRect(el) {
  const st = document.getElementById('stage');
  const r = el.getBoundingClientRect();
  if (!st) return { x: r.left, y: r.top, w: r.width, h: r.height };
  const s = st.getBoundingClientRect();
  const k = s.width / 1080 || 1;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k };
}

// ── hand-drawn gift icons (SVG strings we draw ourselves; never TikTok's images) ──
export const ICONS = {
  handheart: `<svg viewBox="0 0 64 64"><path d="M32 54S10 40 10 24c0-8 6-13 12-13 5 0 8 3 10 7 2-4 5-7 10-7 6 0 12 5 12 13 0 16-22 30-22 30z" fill="#ff3d7f" stroke="#1b1030" stroke-width="3"/><path d="M8 30c-3-9 1-19 10-22 4-1 7 1 7 4l-5 3c-4 3-5 8-4 13l4 12c-6-1-10-5-12-10z" fill="#ffcf9e" stroke="#1b1030" stroke-width="3" stroke-linejoin="round"/><path d="M56 30c3-9-1-19-10-22-4-1-7 1-7 4l5 3c4 3 5 8 4 13l-4 12c6-1 10-5 12-10z" fill="#ffcf9e" stroke="#1b1030" stroke-width="3" stroke-linejoin="round"/><circle cx="24" cy="22" r="3" fill="#ffc2d9"/></svg>`,
  vip: `<svg viewBox="0 0 64 64"><path d="M32 3l8 17 19 2-14 13 4 19-17-10-17 10 4-19L5 22l19-2z" fill="#fff1a8" stroke="#1b1030" stroke-width="3" stroke-linejoin="round"/><rect x="9" y="38" width="46" height="20" rx="5" fill="#e8173a" stroke="#1b1030" stroke-width="3"/><text x="32" y="54" font-size="16" font-weight="900" font-family="Arial Black,Arial" text-anchor="middle" fill="#ffd23f">VIP</text></svg>`,
  rose: `<svg viewBox="0 0 64 64"><path d="M31 36c-1 9 0 17 2 25" stroke="#2f8f3a" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M32 48c-8-1-13-6-14-11 7 0 12 4 14 11z" fill="#3fbf4f"/><path d="M33 44c6-3 11-8 11-13-6 1-10 6-11 13z" fill="#3fbf4f"/><path d="M18 18c0-9 7-14 14-14s14 5 14 14c0 10-6 18-14 18S18 28 18 18z" fill="#e8173a"/><path d="M24 14c3-5 13-5 16 1-3 4-6 7-8 12-3-4-6-8-8-13z" fill="#ff5470"/><path d="M27 18c2-3 8-3 10 0-1 3-3 5-5 8-2-3-4-5-5-8z" fill="#b30d2a"/><path d="M18 18c4 3 8 9 9 17-6-2-9-9-9-17zM46 18c-4 3-8 9-9 17 6-2 9-9 9-17z" fill="#c4102f"/></svg>`,
  rosa: `<svg viewBox="0 0 64 64"><path d="M22 60l10-26 10 26z" fill="#ffd6ea" stroke="#ff4f9a" stroke-width="2"/><path d="M32 34L18 16M32 34V10M32 34l14-18" stroke="#2f8f3a" stroke-width="3"/><g fill="#ff2e88"><circle cx="17" cy="15" r="9"/><circle cx="47" cy="15" r="9"/></g><circle cx="32" cy="11" r="10" fill="#ff5aa8"/><g fill="#ffc0de"><circle cx="15" cy="13" r="3"/><circle cx="45" cy="13" r="3"/><circle cx="30" cy="8" r="3.4"/></g><path d="M24 52h16" stroke="#ff4f9a" stroke-width="3"/></svg>`,
  party: `<svg viewBox="0 0 64 64"><path d="M32 4v8" stroke="#555" stroke-width="3"/><circle cx="32" cy="32" r="20" fill="#cfd8ff"/><g fill="#8a9cff"><rect x="16" y="20" width="8" height="8"/><rect x="32" y="20" width="8" height="8"/><rect x="24" y="28" width="8" height="8"/><rect x="40" y="28" width="8" height="8"/><rect x="16" y="36" width="8" height="8"/><rect x="32" y="36" width="8" height="8"/></g><circle cx="26" cy="24" r="4" fill="#fff"/><g fill="#ff4f9a"><circle cx="8" cy="10" r="3"/><circle cx="56" cy="50" r="3"/></g><g fill="#ffd23f"><circle cx="56" cy="12" r="3"/><circle cx="8" cy="54" r="3"/></g></svg>`,
  shades: `<svg viewBox="0 0 64 64"><path d="M4 24h56" stroke="#1b1030" stroke-width="5" stroke-linecap="round"/><path d="M8 24h20v6c0 8-5 12-11 12S8 38 8 30z" fill="#1b1030"/><path d="M36 24h20v6c0 8-5 12-11 12s-9-4-9-12z" fill="#1b1030"/><path d="M12 28l6 0-4 6zM40 28l6 0-4 6z" fill="#7fd3ff"/></svg>`,
  moneygun: `<svg viewBox="0 0 64 64"><g transform="rotate(-14 32 32)"><rect x="8" y="20" width="40" height="22" rx="4" fill="#3fbf4f" stroke="#1f6f2a" stroke-width="3"/><circle cx="28" cy="31" r="6" fill="#9ff0a8" stroke="#1f6f2a" stroke-width="2"/><text x="28" y="35" font-size="10" font-weight="900" text-anchor="middle" fill="#1f6f2a">$</text></g><rect x="40" y="34" width="12" height="20" rx="3" fill="#ff7a2f" stroke="#1b1030" stroke-width="3"/><rect x="30" y="30" width="28" height="9" rx="3" fill="#ffd23f" stroke="#1b1030" stroke-width="3"/></svg>`,
  galaxy: `<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#2a0f6a"/><path d="M32 32c10-12 22-2 14 8-6 8-22 8-26-2-4-12 12-22 24-16" stroke="#c99bff" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M32 32c-6 4-14 0-12-6" stroke="#ff7ad9" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="32" cy="32" r="5" fill="#fff"/><g fill="#fff"><circle cx="14" cy="18" r="1.6"/><circle cx="50" cy="48" r="1.6"/><circle cx="48" cy="14" r="1.2"/><circle cx="16" cy="48" r="1.2"/></g></svg>`,
  gift: `<svg viewBox="0 0 64 64"><rect x="10" y="26" width="44" height="32" rx="4" fill="#ff4f8b" stroke="#1b1030" stroke-width="3"/><rect x="6" y="18" width="52" height="12" rx="3" fill="#ff7aa8" stroke="#1b1030" stroke-width="3"/><path d="M32 18v40" stroke="#ffd23f" stroke-width="7"/><path d="M32 18c-6-10-18-10-14-2 2 3 8 2 14 2zM32 18c6-10 18-10 14-2-2 3-8 2-14 2z" fill="#ffd23f" stroke="#1b1030" stroke-width="2.5"/></svg>`,
  heart: `<svg viewBox="0 0 64 64"><path d="M32 56S6 40 6 22c0-9 7-15 14-15 6 0 10 4 12 8 2-4 6-8 12-8 7 0 14 6 14 15 0 18-26 34-26 34z" fill="#ff3d6e" stroke="#1b1030" stroke-width="3"/></svg>`,
  line: `<svg viewBox="0 0 64 64"><g fill="#fff" stroke="#1b1030" stroke-width="3"><circle cx="14" cy="22" r="7"/><circle cx="32" cy="18" r="8"/><circle cx="50" cy="22" r="7"/><path d="M4 50c0-10 4-16 10-16s10 6 10 16zM20 50c0-12 5-18 12-18s12 6 12 18zM40 50c0-10 4-16 10-16s10 6 10 16z"/></g></svg>`,
  house: `<svg viewBox="0 0 64 64"><path d="M8 30L32 8l24 22v26H8z" fill="#ffd23f" stroke="#1b1030" stroke-width="3" stroke-linejoin="round"/><path d="M4 32L32 6l28 26" stroke="#e8173a" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><rect x="26" y="36" width="12" height="20" fill="#2f9bff" stroke="#1b1030" stroke-width="3"/></svg>`,
  jail: `<svg viewBox="0 0 64 64"><rect x="6" y="10" width="52" height="46" rx="6" fill="#5a6a8a" stroke="#1b1030" stroke-width="3"/><g stroke="#e8eef8" stroke-width="5" stroke-linecap="round"><path d="M18 14v38M32 14v38M46 14v38"/></g><path d="M8 22h48" stroke="#1b1030" stroke-width="3"/></svg>`,
  star: `<svg viewBox="0 0 64 64"><path d="M32 4l8 18 20 2-15 13 5 20-18-11-18 11 5-20L4 24l20-2z" fill="#ffd23f" stroke="#1b1030" stroke-width="3" stroke-linejoin="round"/></svg>`,
  petal: `<svg viewBox="0 0 20 20"><path d="M10 1C15 5 17 12 10 19 3 12 5 5 10 1z" fill="#ff4f9a"/><path d="M10 4c2 3 3 7 0 12" stroke="#ffb3d6" stroke-width="1.6" fill="none"/></svg>`,
};
export function iconEl(name, cls = '') {
  const e = h('span', ('itt-ico ' + cls).trim());
  e.innerHTML = ICONS[name] || ICONS.gift;     // our own static SVG strings only — never viewer text
  return e;
}

/** shared base CSS for avatars / caret / icons */
export const BASE_CSS = `
.itt-av { position: relative; display: inline-block; flex: none; border-radius: 50%; overflow: hidden; background: var(--av, #6a5cff);
  box-sizing: border-box; color: #fff; text-align: center; }
.itt-av .itt-av-i { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font: 1em/1 var(--title, Impact);
  letter-spacing: .02em; text-shadow: 0 .06em 0 rgba(0,0,0,.25); }
.itt-av img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; opacity: 0; transition: opacity .25s; }
.itt-av img.ok { opacity: 1; }
.itt-caret { display: inline-block; margin-left: 2px; color: #ff4f8b; animation: ittCaret .5s steps(1) infinite; }
@keyframes ittCaret { 50% { opacity: 0; } }
.itt-ico { display: inline-block; flex: none; line-height: 0; }
.itt-ico svg { width: 100%; height: 100%; display: block; overflow: visible; }
`;

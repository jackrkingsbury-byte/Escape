// Developer tool: the screenshots of the streamer-tweak pass through the REAL server (default config).
//
//   node test/tweak_screens.mjs [outDir]     (default docs/screens/polish/)
//
// Saves: tweak_gus_trend (Gus's default "trend" look, close-up while he answers), tweak_gift_note (a Rose arrives
// during someone's turn: ONE small note at the bottom, the turn goes on), tweak_rose_question (the Rose sender's own
// normal question at the gate: read and answered like everyone's), tweak_gus_wide (Gus at the gate in the default
// two-shot — camera.cinematic off — while the first visitor walks up: blue star beanie + "in this town!" hoodie, the
// street behind). Also prints where the
// note sits (px of 1920), Gus's beanie / patch / print meshes and the draw calls. Exit code 1 on console errors.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-tweak-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8799);

const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  ai: { provider: 'builtin' }, judge: 'ai', timings: { turnMin: 6, turnMax: 7, firstCallDelay: 1 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo', '--port', String(PORT)], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; srv.stdout.on('data', (d) => (slog += d)); srv.stderr.on('data', (d) => (slog += d));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch { /* not up yet */ } await sleep(100); }
const ws = await new Promise((res) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`); w.on('open', () => res(w)); });
const sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
const chat = (user, text) => sim('chat', { user, text });
const gift = (user, name, coins) => sim('gift', { user, gift: coins ? { name, coins, count: 1 } : { name, count: 1 } });
sim('start'); await sleep(300);

const errors = [];
const browser = await chromium.launch();
const P = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
P.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
// autolow off: software GL is slow, and these shots show the DEFAULT look
await P.goto(`http://127.0.0.1:${PORT}/?tts=0&autolow=0`);
await P.waitForFunction(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.gifts, undefined, { timeout: 120000 });
await P.evaluate(() => { const c = window.__overlay.game.cfg; c.spectacles.gagChance = 0; c.verdicts = { ...(c.verdicts || {}), koChance: 0 }; });

const taken = new Set();
async function shot(name) { if (taken.has(name)) return; taken.add(name); await P.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log(`      shot ${name}`); }
const state = () => P.evaluate(() => {
  const g = window.__overlay.game, T = g.current;
  const notes = [...document.querySelectorAll('.hn.on')].map((el) => { const r = el.getBoundingClientRect(); return { text: el.textContent.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right) }; });
  return { who: T?.v?.display || '', ph: T?.phase || '', f: g.camFocus, shown: !!T?.verdictShown, q: g.queue.map((v) => v.display), notes,
    gifts: !!(g.gifts.running || g.gifts.major.length), calls: window.__overlay.renderer?.info?.render?.calls };
});

const t0 = Date.now();
await sleep(1000);
// Ava is first at the gate; Mia comments and waits in line; while Ava speaks Mia sends a Rose (+1 only)
chat('Ava', 'i bring cookies for everyone in town');
setTimeout(() => chat('Noah', 'i can juggle three cats'), 700);
setTimeout(() => chat('Mia', 'can my goose come too? he is very polite'), 1400);
let roseAt = 0, noteInfo = null, mia = null, gusAt = 0, gusInfo = null;
while (Date.now() - t0 < 300000) {
  const s = await state();
  { const k = `${s.who}|${s.ph}|${s.f}`; if (k !== globalThis.__lastK) { globalThis.__lastK = k; if (process.env.TRACE) console.log('  ', ((Date.now() - t0) / 1000).toFixed(1), k); } }
  // 1. a Rose during Ava's turn: one small note at the bottom, the turn goes on
  if (!roseAt && s.who === 'Ava' && s.ph === 'speak') { gift('Mia', 'Rose'); roseAt = Date.now(); }
  if (roseAt && !taken.has('tweak_gift_note') && s.notes.length && Date.now() - roseAt > 700) { noteInfo = { ...s.notes[0], who: s.who, ph: s.ph, queue: s.q }; await shot('tweak_gift_note'); }
  // 2. Gus (default trend look) close-up while he answers
  // (camera on Gus while he answers)
  if ((s.ph === 'react' || s.ph === 'think') && s.f === 'gus' && !taken.has('tweak_gus_trend')) {
    if (!gusAt) gusAt = Date.now();
    if (s.ph === 'react' && Date.now() - gusAt > 600) { gusInfo = { ph: s.ph, who: s.who }; await shot('tweak_gus_trend'); }
  }
  if (s.f !== 'gus' || s.ph !== 'react') gusAt = 0;
  // 3. Mia (the Rose sender) at the gate: her own normal question is read like everyone's
  if (s.who === 'Mia' && s.ph === 'speak' && !taken.has('tweak_rose_question')) {
    await sleep(1600);
    mia = await P.evaluate(() => ({ cap: document.querySelector('.cer-cap')?.textContent?.trim() || '', phase: window.__overlay.game.current?.phase }));
    await shot('tweak_rose_question');
  }
  // 4. the default two-shot (what the camera shows with camera.cinematic off) while Ava walks up: Gus full figure at
  // his desk at the gate, idle, nothing popping over him yet
  if (s.who === 'Ava' && s.ph === 'walk' && !taken.has('tweak_gus_wide')) {
    await P.evaluate(() => { window.__overlay.cfg.camera.cinematic = false; });
    await sleep(3500);
    await shot('tweak_gus_wide');
    await P.evaluate(() => { window.__overlay.cfg.camera.cinematic = true; });
  }
  if (taken.size >= 4) break;
  await sleep(120);
}
const order = await P.evaluate(() => window.__overlay.game.stats?.order || null).catch(() => null);
console.log('note', JSON.stringify(noteInfo));
console.log('mia at the gate', JSON.stringify(mia));
console.log('gus shot', JSON.stringify(gusInfo));
// Gus's look extras (gusoutfit.js decorate): name, visible (whole parent chain), world y
console.log('gus look', JSON.stringify(await P.evaluate(() => {
  const ch = window.__overlay.game.gifts.guard?.ch, out = {}; if (!ch) return null;
  ch.root.traverse((o) => { if (!o.isMesh || !o.name.startsWith('gus:')) return; let v = true; for (let p = o; p; p = p.parent) v = v && p.visible;
    const w = o.getWorldPosition(o.position.clone()); out[o.name] = { visible: v, y: +w.y.toFixed(2) }; });
  out.hair = window.__overlay.game.gifts.guardSpec?.hair?.style; return out;
})));
console.log('render', JSON.stringify(await P.evaluate(() => ({ calls: window.__overlay.renderer?.info?.render?.calls, tris: window.__overlay.renderer?.info?.render?.triangles }))));
console.log('shots', [...taken].join(', '), order ? JSON.stringify(order) : '');
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');
await browser.close(); ws.close(); srv.kill();
process.exit(errors.length || taken.size < 4 ? 1 : 0);

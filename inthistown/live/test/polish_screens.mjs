// Developer tool: the "polish" screenshots (close head-height camera, walk-ins, VIP carpet) through the REAL server.
//
//   node test/polish_screens.mjs [outDir] [--peek]     (default docs/screens/polish/)
//
// Saves: 01_gate_viewer_speaking, 02_gus_answering, 03_accepted, 04_walkin_midstride, 05_rosa_arrival,
// 06_vip_red_carpet, 07_denied_launch. --peek only saves 00_idle + 01 + 02 (fast framing check).
// Exit code 1 on console errors.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const args = process.argv.slice(2), PEEK = args.includes('--peek');
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-polish-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8797);

const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  ai: { provider: 'builtin', blurts: { enabled: false } }, judge: 'ai', timings: { turnMin: 6, turnMax: 7, firstCallDelay: 1 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo', '--port', String(PORT)], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; srv.stdout.on('data', (d) => (slog += d)); srv.stderr.on('data', (d) => (slog += d));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch { /* not up yet */ } await sleep(100); }
const ws = await new Promise((res) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`); w.on('open', () => res(w)); });
const sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
const ctl = (action) => ws.send(JSON.stringify({ type: 'control', action }));
const chat = (user, text) => sim('chat', { user, text });
const gift = (user, name, coins) => sim('gift', { user, gift: coins ? { name, coins, count: 1 } : { name, count: 1 } });
sim('start'); await sleep(300);

const errors = [];
const browser = await chromium.launch();
const P = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
P.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
await P.goto(`http://127.0.0.1:${PORT}/?tts=0`);
await P.waitForFunction(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.gifts, undefined, { timeout: 120000 });
await P.evaluate(() => { const c = window.__overlay.game.cfg; c.spectacles.gagChance = 0; c.verdicts = { ...(c.verdicts || {}), koChance: 0 }; });

const taken = new Set();
async function shot(name) { if (taken.has(name)) return; taken.add(name); await P.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log(`      shot ${name}`);
  if (process.env.DIAG) console.log(await P.evaluate(() => { const g = window.__overlay.game, T = g.current, a = T?.actor, f = (n) => Math.round(n * 100) / 100;
    return JSON.stringify({ ph: T?.phase, focus: g.camFocus, a: a && { x: f(a.pos.x), z: f(a.pos.z), yaw: f(a.yaw), ty: f(a.targetYaw), path: !!a.path, motion: !!a.motion },
      q: g.queue.slice(0, 5).map((v) => { const b = g.actors.get(v.id); return b ? [f(b.pos.x), f(b.pos.z)] : null; }) }); })); }
const state = () => P.evaluate(() => {
  const g = window.__overlay.game, T = g.current;
  let walking = 0; for (const a of g.actors.values()) if (a.path && a.moveK > 0.8 && a.pos.x < 2.4 && a.pos.x > -1) walking++;
  return { who: T?.v?.display || '', ph: T?.phase || '', out: T?.outcome || '', shown: !!T?.verdictShown, f: g.camFocus, q: g.queue.length, walking,
    gifts: !!(g.gifts.running || g.gifts.major.length), rosa: !!g.rosaBusy, vip: !!(T?.v?.vip), clock: g.clock };
});

const users = ['Ava', 'Noah', 'Lily', 'Omar', 'Zoe', 'Kai', 'Mila', 'Leo'];
const lines = ['i bring cookies for everyone', 'i can juggle three cats', 'please let me in i have a pet duck', 'i will sweep the street every day',
  'i am the best dancer in town', 'i once ate soup with a fork', 'i promise to water the trees', 'my grandma lives here'];
users.forEach((u, i) => setTimeout(() => chat(u, lines[i]), 400 + i * 700));
await sleep(1500);
await shot('00_idle');
const t0 = Date.now();
let rosaAt = 0, vipAt = 0, denyForced = false, lateJoin = 0;
while (Date.now() - t0 < (PEEK ? 60000 : 260000)) {
  const s = await state(); const el = (Date.now() - t0) / 1000;
  if (!s.gifts && !s.rosa) {
    if (s.ph === 'speak' && (s.f === 'message' || s.f === 'gate')) { await sleep(450); await shot('01_gate_viewer_speaking'); }
    if (s.f === 'gus' && (s.ph === 'react' || s.ph === 'think')) { await sleep(1200); await shot('02_gus_answering'); }
  }
  if (PEEK && taken.has('01_gate_viewer_speaking') && taken.has('02_gus_answering')) break;
  if (!PEEK) {
    if (s.shown && s.out === 'accept' && !s.vip && !s.gifts) { await sleep(700); await shot('03_accepted'); }
    if (s.walking >= 1 && !s.gifts && !s.rosa && (s.f === 'none' || s.ph === 'walk') && el > 4) { await shot('04_walkin_midstride'); }
    if (!lateJoin && el > 20) { lateJoin = 1; chat('Remy', 'hello can i join the line'); chat('Bea', 'me too please'); }
    if (!rosaAt && taken.has('03_accepted') && el > 30) { gift('Ruby', 'Rosa'); rosaAt = Date.now(); }
    if (rosaAt && s.rosa && Date.now() - rosaAt > 2500) await shot('05_rosa_arrival');
    if (!vipAt && taken.has('05_rosa_arrival') && !s.rosa) { gift('Vince', 'Star Gift', 60); vipAt = Date.now(); }
    if (vipAt && s.rosa && Date.now() - vipAt > 2900) await shot('06_vip_red_carpet');
    if (!denyForced && taken.has('06_vip_red_carpet') && s.ph === 'think' && !s.vip && !/Ruby|Vince/.test(s.who)) { ctl('deny'); denyForced = true; }
    if (denyForced && s.shown && s.out !== 'accept') { await sleep(1700); await shot('07_denied_launch'); }
    if (taken.size >= 8) break;
  }
  await sleep(150);
}
await sleep(500);
const info = await P.evaluate(() => ({ calls: window.__overlay.renderer?.info?.render?.calls, tris: window.__overlay.renderer?.info?.render?.triangles }));
console.log('render', JSON.stringify(info));
console.log('shots', [...taken].join(', '));
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');
await browser.close(); ws.close(); srv.kill();
process.exit(errors.length ? 1 : 0);

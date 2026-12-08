// Developer tool: the SIMPLE-HUD screenshots (default config: no gift bar / counters / chips) through the REAL server.
//
//   node test/simple_screens.mjs [outDir]     (default docs/screens/polish/)
//
// Saves: simple_idle_prompt, simple_viewer_speaking, simple_gus_answer_stamp, simple_rosa_dropin.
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
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-simple-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8798);

const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  ai: { provider: 'builtin' }, judge: 'ai', timings: { turnMin: 6, turnMax: 7, firstCallDelay: 1 } }));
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

const t0 = Date.now();
await sleep(1200);
await shot('simple_idle_prompt');
chat('Ava', 'i bring cookies for everyone in town');
setTimeout(() => chat('Noah', 'i can juggle three cats'), 900);
setTimeout(() => chat('Lily', 'please let me in i have a pet duck'), 1600);
let speakAt = 0, rosaAt = 0, turns = 0, lastWho = '';
while (Date.now() - t0 < 240000) {
  const s = await state();
  if (s.who && s.who !== lastWho) { lastWho = s.who; turns++; }
  if (!s.gifts && !s.rosa && s.ph === 'speak' && !taken.has('simple_viewer_speaking')) {
    if (!speakAt) speakAt = Date.now();
    if (Date.now() - speakAt > 1500) await shot('simple_viewer_speaking');
  }
  if (!s.gifts && !s.rosa && s.shown && taken.has('simple_viewer_speaking') && !taken.has('simple_gus_answer_stamp')) { await sleep(350); await shot('simple_gus_answer_stamp'); }
  if (!rosaAt && taken.has('simple_gus_answer_stamp') && !s.who) { chat('Omar', 'i will sweep the street'); gift('Ruby', 'Rosa'); rosaAt = Date.now(); }
  if (rosaAt && s.rosa && Date.now() - rosaAt > 2300) await shot('simple_rosa_dropin');
  if (taken.size >= 4) break;
  await sleep(120);
}
await sleep(500);
const info = await P.evaluate(() => ({ calls: window.__overlay.renderer?.info?.render?.calls, tris: window.__overlay.renderer?.info?.render?.triangles }));
console.log('render', JSON.stringify(info));
console.log('shots', [...taken].join(', '));
console.log(errors.length ? `ERRORS:\n${errors.join('\n')}` : 'no console errors');
await browser.close(); ws.close(); srv.kill();
process.exit(errors.length ? 1 : 0);

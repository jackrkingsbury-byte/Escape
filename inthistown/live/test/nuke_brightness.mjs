// QA: the screen must NOT stay white after a Galaxy nuke (the streamer's bug report, Dec 2026).
//
//   npm run qa:nuke          (node test/nuke_brightness.mjs; needs Playwright + Chromium, ~1-2 min on SwiftShader)
//
// Real server in demo mode → 3 viewers → a Galaxy → wait until the effect queue is idle + 3 s → measure the frame:
// near-white pixels, mean brightness and saturation vs before, flash overlay gone, fog / exposure / time scale restored.
// (The full ~90 s demo with screenshots is test/appeal_screens.mjs.)
//
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-appeal-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8798);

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
const gift = (user, name, count = 1) => sim('gift', { user, gift: { name, count } });
sim('start'); await sleep(300);

const errors = [], results = [];
const check = (ok, what) => { results.push({ ok: !!ok, what }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };
const browser = await chromium.launch();
const P = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
P.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
await P.goto(`http://127.0.0.1:${PORT}/?tts=0&scale=0.5`);
await P.waitForFunction(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.gifts, undefined, { timeout: 120000 });
// deterministic shots: plain launcher (no gag, no K.O.) for the DENY picture
await P.evaluate(() => { const c = window.__overlay.game.cfg; c.spectacles.gagChance = 0; c.verdicts = { ...(c.verdicts || {}), koChance: 0 }; });
await sleep(2500);

const state = () => P.evaluate(() => {
  const g = window.__overlay.game, T = g.current;
  return { ph: T?.phase || '', out: T?.outcome || '', who: T?.v?.display || '', f: g.camFocus, q: g.queue.length, cit: g.citizens.length,
    jail: g.town ? g.town.jailCount : 0, ay: T?.actor?.spin ? Math.abs(T.actor.spin.x) : 0, gifts: !!(g.gifts.running || g.gifts.major.length), rosa: !!g.rosaBusy, clock: g.clock };
});
/** mean brightness / saturation of the frame, measured in the page from a screenshot */
async function look() {
  const b64 = (await P.screenshot({ clip: { x: 0, y: 180, width: 940, height: 1320 } })).toString('base64');
  return P.evaluate(async (src) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode();
    const c = document.createElement('canvas'); c.width = 94; c.height = 132; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 94, 132);
    const d = g.getImageData(0, 0, 94, 132).data; let L = 0, S = 0, white = 0; const n = d.length / 4;
    for (let i = 0; i < d.length; i += 4) { const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); L += (r + gg + b) / 3; S += mx ? (mx - mn) / mx : 0; if (mn > 235) white++; }
    const O = window.__overlay, gm = O.game, gi = gm.gifts, sc = O.world.scene || gi.scene, Lk = gi.look || {};
    return { mean: L / n, sat: S / n, white: white / n, flash: Number(gi.screen.flashEl.style.opacity || 0), flashV: gi.screen.flashV,
      exposureOk: !Lk.exposure || Math.abs(O.renderer.toneMappingExposure - Lk.exposure) < 1e-3,
      fogOk: !Lk.fog || !sc.fog || sc.fog.color.equals(Lk.fog.color), timeScale: gi.cam.timeScale };
  }, b64);
}

// ── nuke + measure ──
const before = await look();
for (const [u, t] of [['Kayla', 'can I bring my pet goose'], ['Mia', 'i brought snacks'], ['Zed', 'let me in']]) { chat(u, t); await sleep(300); }
await sleep(4000);
gift('Pip', 'Galaxy');
const t0 = Date.now(); let started = false, idleAt = 0, peakWhite = 0;
while (Date.now() - t0 < 150_000) {
  await sleep(400);
  const busy = await P.evaluate(() => { const g = window.__overlay.game.gifts; return !!(g.running || g.major.length || g.busy); });
  if (busy) started = true;
  if (started && !busy) { if (!idleAt) idleAt = Date.now(); if (Date.now() - idleAt > 3000) break; } else idleAt = 0;
  if (started && busy && (Date.now() - t0) % 3 < 1) { const l = await look(); peakWhite = Math.max(peakWhite, l.white); }
}
await P.screenshot({ path: path.join(TMP, 'after.png') });
const after = await look();
console.log(`before: mean ${before.mean.toFixed(1)} sat ${before.sat.toFixed(2)} · 3 s after the nuke: mean ${after.mean.toFixed(1)} sat ${after.sat.toFixed(2)} white ${(after.white * 100).toFixed(1)}% (peak during ${(peakWhite * 100).toFixed(0)}%)`);
check(started, 'the Galaxy nuke played');
check(idleAt > 0, 'the effect finished (queue idle)');
check(after.flash < 0.05 && after.flashV < 0.05, 'white flash overlay is gone');
check(after.white < 0.25, 'the frame is not white');
check(after.mean < 235 && after.sat > before.sat * 0.6, 'colour is back');
check(after.exposureOk && after.fogOk && after.timeScale === 1, 'fog / exposure / time scale restored');
check(errors.length === 0, `no console errors${errors.length ? ':\n  ' + errors.slice(0, 10).join('\n  ') : ''}`);
await browser.close(); ws.close(); srv.kill();
fs.rmSync(TMP, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok).length;
console.log(`${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);

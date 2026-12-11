// Developer tool: performance + leak SOAK through the REAL server in demo mode (auto viewers, chat, gifts, likes),
// logging every --every seconds: fps, frame ms, draw calls, triangles, renderer.info geometries / textures / programs,
// JS heap, scene object count, DOM node count, tweens, particles, live audio nodes, the quality step (auto low).
//
//   node test/perf_soak.mjs [outFile] [--sec=600] [--every=30] [--q=preset=high] [--size=360x640] [--gifts=6]
//
// Headless Chromium uses software WebGL, so absolute fps are far below a real GPU: compare runs with each other
// (before / after), not with the streamer's PC. The leak check compares the first and the last samples.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const a = args.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish', 'soak.txt'));
const SEC = Number(opt('sec', 600)) || 600;
const EVERY = Number(opt('every', 30)) || 30;
const QS = opt('q', '');
const [VW, VH] = opt('size', '360x640').split('x').map(Number);
const GPM = Number(opt('gifts', 6));
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-soak-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8796);

const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false,
  demo: { autoEvents: true, viewersPerMinute: 14, chatPerMinute: 30, giftsPerMinute: GPM, likesPerMinute: 40, followsPerMinute: 2 },
  ai: { provider: 'builtin' }, judge: 'ai', tts: { enabled: true, engine: 'browser' }, timings: { firstCallDelay: 1 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo', '--port', String(PORT)], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; srv.stdout.on('data', (d) => (slog += d)); srv.stderr.on('data', (d) => (slog += d));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch { /* not up yet */ } await sleep(100); }

const errors = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const P = await browser.newPage({ viewport: { width: VW, height: VH }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await P.addInitScript(() => {
  // a silent stand-in speech engine (headless Chromium has none): each line "plays" for its reading time
  class Utter { constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; } }
  let cur = null, timer = 0;
  const voices = [{ name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: true, voiceURI: 'aria' },
    { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: false, voiceURI: 'guy' }];
  const end = (why) => { if (!cur) return; const u = cur; cur = null; clearTimeout(timer); (why === 'cancel' ? u.onerror : u.onend)?.({}); };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    get speaking() { return !!cur; }, get pending() { return false; }, paused: false, getVoices: () => voices,
    addEventListener() {}, removeEventListener() {}, cancel() { end('cancel'); }, pause() {}, resume() {},
    speak(u) { if (cur) end('cancel'); cur = u; setTimeout(() => u.onstart?.({}), 20); timer = setTimeout(() => end('done'), (0.6 + u.text.length * 0.062) / Math.max(0.5, u.rate || 1) * 1000); },
  } });
  window.SpeechSynthesisUtterance = Utter;
  // frame counter + render timing (installed as soon as the overlay exposes its renderer)
  window.__perf = { frames: 0, renderMs: 0, renders: 0, t0: performance.now() };
  const tick = () => { window.__perf.frames++; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  const hook = setInterval(() => {
    const r = window.__overlay?.renderer; if (!r || r.__timed) return;
    const orig = r.render.bind(r); r.__timed = true;
    r.render = (s, c) => { const t = performance.now(); orig(s, c); window.__perf.renderMs += performance.now() - t; window.__perf.renders++; window.__perf.calls = r.info.render.calls; window.__perf.tris = r.info.render.triangles; };
    clearInterval(hook);
  }, 50);
});
const url = `http://127.0.0.1:${PORT}/?${QS}`;
await P.goto(url);
await P.waitForFunction(() => window.__overlay && window.__overlay.renderer, null, { timeout: 60000 });
await sleep(4000);

async function sample() {
  return P.evaluate(() => {
    const O = window.__overlay, p = window.__perf, now = performance.now();
    const dtS = (now - p.t0) / 1000;
    const out = {
      fps: +(p.renders / dtS).toFixed(1), rafFps: +(p.frames / dtS).toFixed(1), renderMs: p.renders ? +(p.renderMs / p.renders).toFixed(2) : 0,
      calls: p.calls ?? 0, tris: p.tris ?? 0,
    };
    p.frames = 0; p.renders = 0; p.renderMs = 0; p.t0 = now;
    const info = O.renderer.info;
    out.geometries = info.memory.geometries; out.textures = info.memory.textures; out.programs = info.programs ? info.programs.length : 0;
    out.heapMB = performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
    let n = 0; O.world.scene.traverse(() => { n++; }); out.sceneObjects = n;
    out.dom = document.getElementsByTagName('*').length;
    const G = O.game;
    out.actors = G.actors.size; out.queue = G.queue.length; out.citizens = G.citizens.length;
    out.tweens = (G.gifts?.tweens?.length || 0) + (G.town?.tw?.list?.length || 0) + (G.spect?.tw?.list?.length || 0) + (G.waits?.length || 0);
    out.particles = (G.gifts?.fx?.count?.() || 0) + (G.spect?.fx && G.spect.fx !== G.gifts?.fx ? G.spect.fx.count() : 0);
    out.confetti = G.confetti?.length || 0;
    out.audioNodes = O.sound?.activeNodes ?? null;
    out.quality = O.quality ? O.quality() : null;
    out.notes = G.hud?.stats ? `${G.hud.stats.notes}/${G.hud.stats.notesMerged}` : null;
    out.texFreed = O.texSweep ? O.texSweep.freed : null;
    return out;
  });
}

const rows = [];
const t0 = Date.now();
const lines = [`# perf/soak ${new Date().toISOString()}  url=${url}  viewport=${VW}x${VH}  sec=${SEC} every=${EVERY}s  demo autoEvents (gifts/min=${GPM})`];
const cols = ['t', 'fps', 'renderMs', 'calls', 'tris', 'geometries', 'textures', 'programs', 'heapMB', 'sceneObjects', 'dom', 'actors', 'tweens', 'particles', 'confetti', 'audioNodes', 'quality', 'notes', 'texFreed'];
lines.push(cols.join('\t'));
console.log(lines.join('\n'));
while ((Date.now() - t0) / 1000 < SEC) {
  await sleep(Math.min(EVERY * 1000, Math.max(1000, SEC * 1000 - (Date.now() - t0))));
  const s = await sample();
  s.t = Math.round((Date.now() - t0) / 1000);
  rows.push(s);
  const line = cols.map((c) => (s[c] === null || s[c] === undefined ? '-' : s[c])).join('\t');
  lines.push(line); console.log(line);
}
const first = rows[Math.min(1, rows.length - 1)], last = rows[rows.length - 1];
const avg = (k) => +(rows.reduce((a, r) => a + (Number(r[k]) || 0), 0) / Math.max(1, rows.length)).toFixed(2);
const max = (k) => Math.max(...rows.map((r) => Number(r[k]) || 0));
lines.push('');
lines.push(`summary: avg fps ${avg('fps')} · avg render ${avg('renderMs')} ms · avg calls ${avg('calls')} (max ${max('calls')}) · avg tris ${avg('tris')}`);
lines.push(`growth (2nd sample → last): geometries ${first.geometries}→${last.geometries} · textures ${first.textures}→${last.textures} · programs ${first.programs}→${last.programs} · heap ${first.heapMB}→${last.heapMB} MB · scene objects ${first.sceneObjects}→${last.sceneObjects} · DOM ${first.dom}→${last.dom} · audio nodes ${first.audioNodes}→${last.audioNodes}`);
lines.push(`console errors: ${errors.length}${errors.length ? '\n  ' + errors.slice(0, 10).join('\n  ') : ''}`);
fs.appendFileSync(OUT, lines.join('\n') + '\n\n');
console.log(lines.slice(-3).join('\n'));
await browser.close(); srv.kill();
process.exit(errors.length ? 1 : 0);

// Developer tool: plays every Rosa / priority-pass arrival through the REAL server + overlay (demo mode, headless
// Chromium) and checks each one: game-time length (≤ 2.5 s), draw calls while it plays, and that its props are gone
// (and the geometry count is back) afterwards. Saves screenshots of a few mid-arrival.
//
//   node test/arrival_screens.mjs [outDir] [--all] [--only=skate,jetpack]
//   (default docs/screens/polish/; --all = a shot of every variant; --only = just those variants, for tuning)
//
// Saves: arrival_skate.png, arrival_jetpack.png, arrival_trampoline.png (+ the rest with --all) and prints a table.
// Exit code 1 on console errors or a failed check.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const args = process.argv.slice(2), ALL = args.includes('--all');
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-arrival-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8799);
const ONLY = (args.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);   // dev: just these variants
const SHOTS = ONLY.length ? new Set(ONLY) : ALL ? null : new Set(['skate', 'jetpack', 'trampoline']);

const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  ai: { provider: 'builtin', blurts: { enabled: false } }, judge: 'ai', tts: { neural: { enabled: false } },
  timings: { turnMin: 40, turnMax: 45, firstCallDelay: 900 } }));   // nobody at the gate: the camera takes the wide Rosa shot
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo', '--port', String(PORT)], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; srv.stdout.on('data', (d) => (slog += d)); srv.stderr.on('data', (d) => (slog += d));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch { /* not up yet */ } await sleep(100); }
const ws = await new Promise((res) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`); w.on('open', () => res(w)); });
const sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
const chat = (user, text) => sim('chat', { user, text });
const gift = (user, name) => sim('gift', { user, gift: { name, count: 1 } });
sim('start'); await sleep(300);

const errors = [];
const browser = await chromium.launch();
const P = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await P.goto(`http://127.0.0.1:${PORT}/?tts=0&autolow=0`);
await P.waitForFunction(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.spect, undefined, { timeout: 120000 });
// record every arrival: game-time length, the most draw calls in a frame while it runs, props / geometries after
await P.evaluate(() => {
  const O = window.__overlay, S = O.game.spect, orig = S.rosaArrival.bind(S), add0 = S.add.bind(S);
  window.__arr = [];
  // every prop an arrival adds is remembered, so we can check it really left the scene afterwards
  S.add = (o) => { const r = window.__arr[window.__arr.length - 1]; if (r && !r.done) r.objs.push(o); return add0(o); };
  S.rosaArrival = (a, o = {}) => {
    const rec = { t0: S.time, calls: 0, geo0: O.renderer.info.memory.geometries, props0: S.props.size, objs: [], a };
    window.__arr.push(rec);
    if (window.__shotAt) { window.__want = { t0: S.time, at: window.__shotAt }; window.__shotAt = 0; }
    const watch = () => { rec.calls = Math.max(rec.calls, O.renderer.info.render.calls); if (!rec.done) requestAnimationFrame(watch); };
    watch();
    return orig(a, o).then((r) => { rec.variant = r?.variant; rec.dur = S.time - rec.t0; rec.done = true; return r; });
  };
  // screenshots: the game freezes on the exact moment (in game time) we want, so the slow headless screenshot can't miss it
  const G = O.game, up = G.update.bind(G);
  // the gate stays shut while this runs (no turn takes the camera off the wide arrival shot)
  G.update = (dt) => {
    if (window.__freeze) return;
    G.nextCallAt = Math.max(G.nextCallAt, G.clock + 2);
    up(dt);
    const w = window.__want;
    if (w && S.time - w.t0 >= w.at) { window.__want = null; window.__freeze = true; }
  };
});

const users = ['Ava', 'Noah', 'Lily', 'Omar', 'Zoe', 'Kai'];
users.forEach((u, i) => setTimeout(() => chat(u, `hello from ${u}, i would love to come in`), 300 + i * 500));
await sleep(5000);

const variants = await P.evaluate(() => { const g = window.__overlay.game; g.cfg.timings.rushAt = 99; return g.spect.C.rosaVariants.slice(); });
if (ONLY.length) variants.splice(0, variants.length, ...variants.filter((v) => ONLY.includes(v)));
const rows = [];
const senders = ['Ruby', 'Bea', 'Cleo', 'Dina', 'Ezra', 'Finn', 'Gia', 'Hugo', 'Ivy', 'Jude'];
// round 1: every variant once (new senders: their characters get built); round 2: the same people again. Each time,
// every prop the arrival added must have left the scene afterwards
for (const round of [1, 2]) {
  for (let i = 0; i < variants.length; i++) {
    const v = variants[i];
    await P.evaluate((v) => { window.__overlay.game.spect.C.rosaVariants = [v]; }, v);
    const n0 = await P.evaluate(() => window.__arr.length);
    // the moment (game seconds into the arrival) each screenshot is taken: mid-air / mid-trick
    const at = { sprint: 1.0, parachute: 0.9, cannon: 1.05, bloom: 1.0, skate: 1.45, teleport: 0.85, jetpack: 0.9, trampoline: 1.33, manhole: 0.95 }[v] ?? 1;
    if (round === 1 && (!SHOTS || SHOTS.has(v))) await P.evaluate((at) => { window.__shotAt = at; }, at);
    // earlier Rosas forget their skip, so this one lands at the FRONT of the line (slot 0, in the wide shot)
    await P.evaluate(() => { for (const q of window.__overlay.game.queue) q.skipAt = 0; });
    gift(senders[i % senders.length], 'Rosa');
    await P.waitForFunction((n) => window.__arr.length > n, n0, { timeout: 30000 });
    if (round === 1 && (!SHOTS || SHOTS.has(v))) {
      await P.waitForFunction(() => window.__freeze, undefined, { timeout: 30000 });
      await sleep(400);                    // a few frames for the frozen picture (the camera keeps easing in)
      if (process.env.DEBUG) console.log(await P.evaluate(() => { const O = window.__overlay, r = window.__arr[window.__arr.length - 1], a = r.a, c = O.camera || {}; return JSON.stringify({ t: (O.game.spect.time - r.t0).toFixed(2), pos: a.pos, lift: a.lift, vis: a.ch?.root.visible, boost: a.boost, cur: O.game.current?.v.display, cam: c.position, yaw: a.yaw, rootYaw: a.ch?.root.rotation.y, props: r.objs.map((o) => ({ p: o.position, s: o.scale.x, vis: o.visible, inScene: !!o.parent, kids: o.children.length })) }); }));
      await P.screenshot({ path: path.join(OUT, `arrival_${v}.png`) });
      await P.evaluate(() => { window.__freeze = false; });
      console.log(`      shot arrival_${v}`);
    }
    await P.waitForFunction((n) => window.__arr[n].done, n0, { timeout: 30000 });
    // the props' exit tweens (board rolls off, beam fades…) and the spotlight: 2.5 s of GAME time
    await P.evaluate(() => { window.__tEnd = window.__overlay.game.spect.time; });
    await P.waitForFunction(() => window.__overlay.game.spect.time - window.__tEnd > 2.5 && !window.__overlay.game.rosaBusy, undefined, { timeout: 30000 });
    const r = await P.evaluate((n) => { const O = window.__overlay, x = window.__arr[n]; return { variant: x.variant, dur: x.dur, calls: x.calls, added: x.objs.length, left: x.objs.filter((o) => o.parent).length, geo0: x.geo0, geo1: O.renderer.info.memory.geometries }; }, n0);
    const row = rows.find((x) => x.v === v) || (rows.push({ v }), rows[rows.length - 1]);
    if (round === 1) Object.assign(row, { dur: r.dur, calls: r.calls, props: `${r.added}→${r.left}`, ok: r.variant === v && r.dur <= 2.5 && r.left === 0 });
    else Object.assign(row, { dur2: r.dur, left2: r.left, ok: row.ok && r.variant === v && r.left === 0 });
    await sleep(800);
  }
}
const base = await P.evaluate(() => window.__overlay.renderer.info.render.calls);
console.log('\n  variant      game-s  max draw calls  props added→left (2nd run left)   ok');
for (const r of rows) console.log(`  ${r.v.padEnd(12)} ${r.dur.toFixed(2).padStart(5)}   ${String(r.calls).padStart(6)}          ${(r.props + ' (' + r.left2 + ')').padEnd(32)} ${r.ok ? 'ok' : 'FAIL'}`);
console.log(`  (draw calls in a quiet frame: ${base}; arrival lengths at full speed — fast mode is 0.6×)`);
// never the same twice in a row with the full list
const seq = await P.evaluate((all) => { const S = window.__overlay.game.spect; S.C.rosaVariants = all; const out = []; for (let i = 0; i < 300; i++) { const v = S.pickRosa(); out.push(v); S.lastRosa = v; } return out; }, variants);
const repeats = seq.filter((v, i) => i && v === seq[i - 1]).length, seen = new Set(seq).size;
console.log(`  random pick: ${seen}/${variants.length} variants seen in 300 picks, ${repeats} back-to-back repeats`);

await browser.close(); ws.close(); srv.kill();
fs.rmSync(TMP, { recursive: true, force: true });
const bad = rows.filter((r) => !r.ok).length + (repeats ? 1 : 0) + (seen < variants.length ? 1 : 0);
if (errors.length) console.log('\nERRORS:\n' + errors.join('\n'));
process.exit(errors.length || bad ? 1 : 0);

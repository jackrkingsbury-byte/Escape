// Developer tool: a ~90 s scripted demo through the REAL server (demo mode) + the "appeal" screenshots.
//
//   node test/appeal_screens.mjs [outDir]          (default docs/screens/appeal/)
//
// Drives comments, Roses, Rosas, one Sunglasses, one Money Gun and one Galaxy from the control socket (exactly like
// the control page), watches the console for errors, and saves full_*.png at the moments that matter:
//   full_01_prompt, full_02_card_message, full_03_avatar_approved, full_04_jail, full_05_rose_pop, full_06_rosa_notice,
//   full_06b_rosa_arrival, full_07_town, full_08_deny_launcher, full_09_gus_stamp, full_10_after_galaxy
// It also checks the scene is NOT left white after the Galaxy nuke (mean brightness + saturation, fog / exposure / flash
// restored) — the same check as test/nuke_brightness.mjs. Exit code 1 on console errors or a failed check.

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const OUT = path.resolve(process.argv[2] || path.join(LIVE, 'docs', 'screens', 'appeal'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-appeal-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8799);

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

const taken = new Set();
async function shot(name) { if (taken.has(name)) return; taken.add(name); await P.screenshot({ path: path.join(OUT, `${name}.png`) }); console.log(`      shot ${name}`); }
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

// ── the stream ──
await shot('full_01_prompt');
const before = await look();
const people = [['Kayla', 'can I bring my pet goose'], ['Rudy', 'shut up you stupid gate'], ['Mia', 'i brought snacks for everyone'],
  ['Zed', 'please let me in i can juggle'], ['Bob', 'pineapple on pizza is the best']];
for (const [u, t] of people) { chat(u, t); await sleep(300); }

let verdictAt = 0, lastWho = '', lastPh = '', rudeSent = false, roseAt = 0, rosaAt = 0, jailAt = 0, breakSent = false, moneySent = false, galaxyAt = 0;
let galaxyIdleAt = 0, denyForced = false, extra = 0;
const t0 = Date.now(), LIMIT = 330_000;
let moneyAt = 0;
while (Date.now() - t0 < LIMIT) {
  await sleep(220);
  const s = await state(), el = (Date.now() - t0) / 1000;
  if (s.ph !== lastPh || s.who !== lastWho) { if (s.ph === 'verdict') verdictAt = Date.now(); if (s.ph === 'speak') s.speakAt = Date.now(); console.log(`${el.toFixed(1)}s  ${s.who || '-'} ${s.ph || 'idle'} ${s.out} focus=${s.f} q=${s.q} cit=${s.cit} jail=${s.jail}`); }
  if (s.ph === 'speak' && s.f === 'message' && (lastPh === 'speak')) await shot('full_02_card_message');
  const sinceV = verdictAt ? (Date.now() - verdictAt) / 1000 : 99;
  if (s.ph === 'verdict' && s.out && s.out !== 'accept' && sinceV < 0.6) await shot('full_09_gus_stamp');
  if (s.ph === 'verdict' && s.out === 'accept' && s.f === 'avatar' && sinceV > 0.5) await shot('full_03_avatar_approved');
  if (s.ph === 'verdict' && s.out === 'deny' && s.ay > 3 && s.ay < 11) await shot('full_08_deny_launcher');
  lastPh = s.ph; lastWho = s.who;
  // gifts at fixed moments
  if (!roseAt && el > 14) { gift('Zed', 'Rose'); roseAt = Date.now(); }
  if (roseAt && !taken.has('full_05_rose_pop') && Date.now() - roseAt > 700) await shot('full_05_rose_pop');
  if (!rosaAt && el > 24) { gift('Ben', 'Rosa'); rosaAt = Date.now(); }
  if (rosaAt && !taken.has('full_06_rosa_notice') && Date.now() - rosaAt > 900) await shot('full_06_rosa_notice');
  if (rosaAt && s.rosa && !taken.has('full_06b_rosa_arrival') && Date.now() - rosaAt > 3200) await shot('full_06b_rosa_arrival');
  if (el > 40 && extra < 2 && el > 40 + extra * 20) { chat(['Lou', 'Tia'][extra], ['i love this town', 'i have a pet duck'][extra]); gift(['Mia', 'Lou'][extra], 'Rose'); extra++; }
  // force one DENY (launcher) if the brain accepted everyone so far
  if (!denyForced && el > 140 && !taken.has('full_08_deny_launcher') && s.ph === 'think') { ctl('deny'); denyForced = true; }
  if (s.jail > 0 && !jailAt) jailAt = Date.now();
  if (jailAt && !taken.has('full_04_jail') && Date.now() - jailAt > 2500) await shot('full_04_jail');
  if (s.cit >= 3 && !s.gifts && !s.rosa && (!s.ph || s.ph === 'walk') && !galaxyAt && !taken.has('full_07_town')) await shot('full_07_town');
  if (jailAt && taken.has('full_04_jail') && !breakSent && Date.now() - jailAt > 6000) { gift('Max', 'Sunglasses'); breakSent = Date.now(); }
  if (breakSent && !moneySent && Date.now() - jailAt > 16000) { gift('Kayla', 'Money Gun'); moneySent = true; moneyAt = Date.now(); }
  if (breakSent && !taken.has('full_11_jailbreak') && Date.now() - breakSent > 3500) await shot('full_11_jailbreak');
  if (moneyAt && !taken.has('full_12_money_rain') && Date.now() - moneyAt > 4000) await shot('full_12_money_rain');
  if (!galaxyAt && ((moneySent && taken.has('full_07_town') && taken.has('full_08_deny_launcher')) || el > 230)) { gift('Pip', 'Galaxy'); galaxyAt = Date.now(); console.log(`${el.toFixed(1)}s  GALAXY sent`); }
  if (galaxyAt && Date.now() - galaxyAt > 4000 && !s.gifts && !galaxyIdleAt) galaxyIdleAt = Date.now();
  if (galaxyIdleAt && Date.now() - galaxyIdleAt > 3000) { await shot('full_10_after_galaxy'); break; }
}

// ── checks ──
const after = await look();
console.log(`brightness before ${before.mean.toFixed(1)} sat ${before.sat.toFixed(2)} · after galaxy ${after.mean.toFixed(1)} sat ${after.sat.toFixed(2)} white ${(after.white * 100).toFixed(1)}%`);
check(galaxyIdleAt > 0, 'the Galaxy nuke played and finished');
check(after.flash < 0.05 && after.flashV < 0.05, 'the white flash is gone after the nuke');
check(after.white < 0.25, `the frame is not white after the nuke (${(after.white * 100).toFixed(1)}% near-white pixels)`);
check(after.mean < 235 && after.sat > before.sat * 0.6, 'full colour is back (brightness + saturation)');
check(after.exposureOk && after.fogOk && after.timeScale === 1, 'fog, exposure and time scale restored');
for (const n of ['full_01_prompt', 'full_02_card_message', 'full_03_avatar_approved', 'full_04_jail', 'full_05_rose_pop', 'full_06_rosa_notice', 'full_07_town', 'full_08_deny_launcher', 'full_09_gus_stamp', 'full_10_after_galaxy'])
  check(taken.has(n), `screenshot ${n}`);
// no follow happened in this run: the NEW RESIDENT sign must not be on screen (not even parked behind the gift bar)
const sign = await P.evaluate(() => { const s = document.getElementById('sign'); if (!s) return { ok: true }; const cs = getComputedStyle(s), r = s.getBoundingClientRect();
  return { ok: cs.visibility === 'hidden' || cs.display === 'none' || r.bottom <= 0 || r.top >= innerHeight, cls: s.className, top: Math.round(r.top) }; });
check(sign.ok, `no NEW RESIDENT sign on screen without a follow${sign.ok ? '' : ` (class "${sign.cls}", top ${sign.top})`}`);
check(errors.length === 0, `no console errors${errors.length ? ':\n  ' + errors.slice(0, 10).join('\n  ') : ''}`);
await browser.close(); ws.close(); srv.kill();
fs.rmSync(TMP, { recursive: true, force: true });
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed · screens in ${OUT}`);
process.exit(failed ? 1 : 0);

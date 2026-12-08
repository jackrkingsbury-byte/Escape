// Gift effects end-to-end (developer tool): every gift effect through the REAL server in demo mode.
//
//   node test/gift_screens.mjs [outDir] [only=nuke,accept,…] [land]
//
// Starts `server.js --demo` (random demo events off), fills the line with named demo viewers, then sends each REAL gift
// name from the control socket (exactly what the control page's demo buttons send) and screenshots the overlay at the
// effect's key moments, timed on the overlay's game clock (headless SwiftShader is slow, the game clock is not).
// Also: host test buttons (HOST banner, never "THANK YOU"), escalation (10 Roses), combo nukes, the DEMO badge never
// covered, no console errors, particle caps. Pass "land" for a 1920x1080 run.

import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.includes('=') && a !== 'land') || path.join(LIVE, 'docs', 'screens', 'gifts'));
const ONLY = (args.find((a) => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const LAND = args.includes('land');
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-gifts-'));

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'))); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, what) => { results.push({ ok: !!ok, what }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };
const errors = [];

const PORT = 8796 + (LAND ? 1 : 0);
const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  timings: { turnMin: 400, turnMax: 400, firstCallDelay: 400, maxQueueShown: 8 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo'], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
srv.log = ''; srv.stdout.on('data', (d) => { srv.log += d; }); srv.stderr.on('data', (d) => { srv.log += d; });
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch {} await sleep(100); }

const drv = await new Promise((resolve) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`);
  ws.sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
  ws.ctl = (action) => ws.send(JSON.stringify({ type: 'control', action }));
  ws.on('open', () => resolve(ws));
});

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const viewport = LAND ? { width: 1920, height: 1080 } : { width: 1080, height: 1920 };
const P = await browser.newPage({ viewport });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
P.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
await P.goto(`http://127.0.0.1:${PORT}/?tts=0&debug=1`);
const G = (fn, arg) => P.evaluate(fn, arg);
const until = (fn, arg, t = 180000) => P.waitForFunction(fn, arg, { timeout: t, polling: 50 });
await until(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.gifts);

const clock = () => G(() => window.__overlay.game.clock);
const atClock = (t) => until((t) => window.__overlay.game.clock >= t, t);
/** like atClock, but pauses the town's game clock the very frame it gets there (snap() resumes it), so a slow
 *  software-rendered screenshot shows exactly that moment. CSS screen pops keep running in real time. */
const freezeAt = (t) => P.waitForFunction((t) => { const g = window.__overlay.game; if (g.clock >= t) { g.gifts.frozen = true; return true; } return false; }, t, { timeout: 180000, polling: 'raf' });
const idle = () => until(() => { const g = window.__overlay.game, x = g.gifts; return !x.holdsGate() && x.small === 0 && !x.builder; }, undefined, 240000);
const settled = () => until(() => { const g = window.__overlay.game; return [...g.actors.values()].every((a) => a.ready && !a.path && !a.motion); }, undefined, 120000);

/** DEMO badge visible, and no gift-layer element (screen fx, banners, chips) above it where they overlap */
async function badgeClear() {
  return G(() => {
    const d = document.getElementById('demo'); if (!d || getComputedStyle(d).display === 'none') return false;
    const r = d.getBoundingClientRect(); if (r.width < 100 || r.top < 0) return false;
    const zOf = (e) => { let z = 0; for (let x = e; x && x !== document.body; x = x.parentElement) { const v = parseInt(getComputedStyle(x).zIndex, 10); if (!Number.isNaN(v)) z = Math.max(z, v); } return z; };
    const dz = zOf(d);
    const layer = [...document.querySelectorAll('#gfx *, #banners *, #stamp, #huss, #sign')];
    return layer.every((e) => {
      const q = e.getBoundingClientRect(), cs = getComputedStyle(e);
      if (!q.width || !q.height || cs.visibility === 'hidden' || +cs.opacity === 0) return true;
      const hit = q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
      return !hit || zOf(e) < dz;
    });
  });
}
let shotN = 0;
async function snap(name) {
  const file = path.join(OUT, `${String(++shotN).padStart(2, '0')}_${name}.png`);
  await P.screenshot({ path: file });
  await G(() => { window.__overlay.game.gifts.frozen = false; });
  const info = await G(() => ({ fps: document.getElementById('fps')?.textContent || '', parts: window.__overlay.game.gifts.fx.count(), banners: [...document.querySelectorAll('.banner, #banners > *')].map((b) => b.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2) }));
  console.log(`  shot ${path.basename(file)}  particles=${info.parts}  ${info.fps}  ${info.banners.join(' / ')}`);
  check(await badgeClear(), `${name}: DEMO badge visible and uncovered`);
  return info;
}
/** waits until Builder Bob has arrived and is mid-hammer */
const bobHammering = async () => { await until(() => !!window.__overlay.game.gifts.builder, undefined, 60000); const t = await clock(); await freezeAt(t + 2.4); };
/** send a gift, then screenshot at game-clock offsets */
async function giftShots(key, send, offsets) {
  if (ONLY.length && !ONLY.includes(key)) return;
  await idle();
  const t0 = await clock();
  await send();
  // dt: seconds after the gift on the game clock, or an async function that waits for a moment
  for (const [dt, name] of offsets) { if (typeof dt === 'function') await dt(); else await freezeAt(t0 + dt); await snap(`${key}_${name}`); }
  await idle();
}
// user: a name, or a number = whoever stands at that place in line when the gift is sent
const gift = (user, name, count = 1) => async () => drv.sim('gift', { user: typeof user === 'number' ? await inLine(user) : user, gift: { name, count } });
let fresh = 0;
const fill = async (n) => {
  const names = ['pigeon_pete', 'mia_bean', 'toast_king', 'lola_llama', 'ninja_nugget', 'otter_ollie', 'kiwi_kai', 'wizard_wes', 'panda_pam', 'muffin_max'];
  let guard = 0;
  while ((await G(() => window.__overlay.game.queue.length)) < n && guard++ < 30) {
    // a name nobody has used yet in this run (so they really join)
    const name = fresh < names.length ? names[fresh] : `${names[fresh % names.length]}${fresh}`; fresh++;
    drv.sim('viewer', { user: name, text: '!join' }); await sleep(150);
  }
  await until((n) => window.__overlay.game.queue.length >= n, n); await settled();
};
/** the name of the n-th person in line right now */
const inLine = (i) => G((i) => { const v = window.__overlay.game.queue[i]; return v ? v.name : 'nobody'; }, i);
drv.sim('start'); await sleep(300);
// a few citizens first (via a quick accept each), then a full line
await fill(8);
await snap('start');

// ── ACCEPT (Rose) for someone in line, then for a newcomer ──
const roseName = await inLine(3);
await giftShots('accept', gift(roseName, 'Rose'), [[0.25, 'petals'], [0.95, 'stamp_swoon'], [1.7, 'kiss'], [2.6, 'walk_in']]);
await giftShots('accept', gift('rosie_newcomer', 'Rose'), [[1.0, 'newcomer_stamp']]);
await giftShots('roseCitizen', gift(roseName, 'Rose'), [[0.7, 'citizen_rose']]);
if (!ONLY.length || ONLY.includes('accept')) check(await G(() => { const v = [...window.__overlay.game.viewers.values()].find((x) => x.name === 'rosie_newcomer'); return v && v.state === 'citizen'; }), 'Rose from a viewer who never joined: auto-joined and accepted');
// ── small gags ──
await fill(8);
await giftShots('gg', gift(7, 'GG'), [[1.35, 'letters'], [2.1, 'bounce']]);
await giftShots('tiktokSpin', gift(7, 'TikTok'), [[1.6, 'spinning'], [2.9, 'dizzy']]);
await giftShots('iceCream', gift(6, 'Ice Cream Cone'), [[1.4, 'falling'], [2.1, 'brain_freeze']]);
await giftShots('hearts', gift(5, 'Heart Me'), [[1.8, 'hearts_blush']]);
await giftShots('boost', gift(7, 'Lollipop'), [[1.2, 'sparkle']]);
{ await fill(8); const who = await inLine(7); const t0 = await clock(); await gift(who, 'Heart Me')(); await atClock(t0 + 0.5); await idle();
  const at = await G((n) => window.__overlay.game.queue.findIndex((x) => x.name === n), who);
  check(at === 4, `a gag gift moves the gifter up 3 places (8th → 5th; got ${at + 1}th)`); }
// ── MONEY RAIN ──
await fill(8);
await giftShots('moneyRain', gift(4, 'Finger Heart'), [[0.5, 'cannon_appears'], [2.6, 'cash'], [5.0, 'cash_more'], [7.2, 'millionaire']]);
// ── NUKE (the showpiece) ──
await fill(8);
await giftShots('nuke', gift(2, 'Rosa'), [[0.6, 'incoming'], [1.6, 'countdown_bomb'], [2.38, 'bomb_at_gate'], [2.55, 'impact'], [2.9, 'cloud'], [3.3, 'launch'], [4.2, 'landing'], [6.0, 'sooty'], [8.3, 'everyone_in'], [bobHammering, 'builder']]);
if (!ONLY.length || ONLY.includes('nuke')) {
  check(await G(() => window.__overlay.game.queue.length === 0), 'NUKE: everyone in line was accepted');
  check(await G(() => !window.__overlay.game.gifts.doorsBroken), 'NUKE: the gate was rebuilt');
}
// ── escalation: 10 Roses = accept + NUKE ──
await fill(6);
await giftShots('roses10', gift(3, 'Rose', 10), [[1.0, 'accept'], [6.2, 'then_nuke']]);
// ── combo: two nukes back to back ──
await fill(6);
await giftShots('combo', async () => { await gift(1, 'Rosa')(); await sleep(150); await gift(2, 'Friendship Necklace')(); }, [[0.8, 'up_next_chip'], [9.5, 'double_nuke']]);
// ── NUKE PARTY / MEGA / GALAXY ──
await fill(6);
await giftShots('nukeParty', gift(2, 'Doughnut'), [[8.0, 'party_host'], [13.0, 'disco']]);
await fill(5);
await giftShots('megaNuke', gift(2, 'Hand Hearts'), [[8.6, 'statue_drop'], [10.5, 'statue']]);
await fill(5);
await giftShots('galaxyNuke', gift('galaxy_gabe', 'Galaxy'), [[1.0, 'incoming'], [2.85, 'flash'], [3.6, 'cloud'], [9.6, 'giant_statue'], [13, 'party_sign']]);
// ── HOST test buttons: labelled HOST, never THANK YOU ──
if (!ONLY.length || ONLY.includes('host')) {
  await fill(3); await idle();
  const seen = [];
  const obs = await G(() => { window.__bannerTexts = []; const mo = new MutationObserver(() => { for (const b of document.querySelectorAll('#banners > *, .banner')) window.__bannerTexts.push(b.textContent); }); mo.observe(document.body, { childList: true, subtree: true }); return true; });
  const t0 = await clock(); drv.ctl('fx_iceCream'); await freezeAt(t0 + 0.4); await snap('host_iceCream');
  await idle();
  seen.push(...await G(() => window.__bannerTexts));
  check(obs && seen.some((t) => /HOST/.test(t)) && !seen.some((t) => /THANK YOU/i.test(t)), 'HOST test: banner says HOST, never THANK YOU');
}

// particle caps + fps
const caps = await G(() => Object.fromEntries(Object.entries(window.__overlay.game.gifts.fx.pools).map(([k, p]) => [k, [p.cap, p.peak || 0]])));
console.log('particle pools [cap, peak]:', JSON.stringify(caps));
check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 6).join(' | ') : ''}`);
await browser.close(); drv.close(); srv.kill();
const fails = results.filter((r) => !r.ok);
console.log(`\n${results.length - fails.length}/${results.length} checks passed. Screens: ${OUT}`);
process.exit(fails.length ? 1 : 0);

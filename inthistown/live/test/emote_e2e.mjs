// Emote wiring check through the REAL server + overlay (developer tool, not needed to stream).
//
//   node test/emote_e2e.mjs [outDir]        (needs Playwright + Chromium, like test/e2e_screens.mjs)
//
// Starts `server.js --demo` (random demo events off, TTS off), opens the overlay at 1080x1920 and drives it with the
// demo control socket only (the same messages the control page sends):
//   1. four viewers type !join; the host presses ACCEPT three times → each accepted viewer must start a hype emote
//      at the gate (screenshot), then walk into the square
//   2. the fourth is DENIED → a sad emote that keeps playing while they are catapulted out (screenshot mid-air)
//   3. citizens type !robot / !flex / !chicken → their character leaps over the wall to the front, the tag gets the "emote" class, the
//      emote plays (screenshot); a second command inside the cooldown is ignored; a non-citizen's !dance is ignored
//   4. a demo gift from a citizen → VIP emote with crown + gold sparkle trail (screenshot)
//   5. ambient idle emotes happen on their own in the crowd
//   6. the same scene at 1920x1080 (landscape) + DEMO badge visible and not covered, no console errors
// Exit code 1 on any FAIL.

import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const OUT = path.resolve(process.argv[2] || path.join(LIVE, 'docs', 'screens'));
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-emote-e2e-'));

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'))); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [], errors = [];
const check = (ok, what) => { results.push({ ok: !!ok, what }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };

// ── server ──
const PORT = 8000 + Math.floor(Math.random() * 900);
const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false },
  tts: { enabled: false }, timings: { turnMin: 5, turnMax: 6, firstCallDelay: 1 }, emotes: { idleChance: 1 } }, null, 2));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo'], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', (d) => { srvLog += d; }); srv.stderr.on('data', (d) => { srvLog += d; });
const cleanup = () => { try { srv.kill(); } catch {} };
process.on('exit', cleanup);
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch {} await sleep(100); }

const drv = await new Promise((resolve) => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`);
  ws.sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
  ws.ctl = (action) => ws.send(JSON.stringify({ type: 'control', action }));
  ws.on('open', () => resolve(ws));
});

// ── browser ──
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
page.on('response', (r) => { if (r.status() >= 400) errors.push(`HTTP ${r.status()}: ${r.url()}`); });
await page.goto(`http://127.0.0.1:${PORT}/?tts=0&debug=1`);
const G = (fn, arg) => page.evaluate(fn, arg);
const until = (fn, arg, t = 120000) => page.waitForFunction(fn, arg, { timeout: t, polling: 100 });
await until(() => window.__overlay && window.__overlay.game.mode === 'demo');
// the overlay's own emotes module instance (same URL = same module): lets the test ask "is X emoting?"
await G(async () => { window.__EM = await import('/game/emotes.js'); });
const emoting = (name) => G((n) => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === n || x.id === n); const a = v && g.actors.get(v.id); return !!a && window.__EM.isEmoting(a); }, name);
const tagOf = (name) => G((n) => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === n || x.id === n); const a = v && g.actors.get(v.id); const t = a && window.__overlay.ui.tags.get(a); return t ? t.el.className : ''; }, name);
async function snap(name) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  const badge = await G(() => {
    const d = document.getElementById('demo'); const r = d.getBoundingClientRect();
    if (getComputedStyle(d).display === 'none' || r.width < 100 || r.top < 0 || r.bottom > innerHeight) return false;
    // nothing stacked above it (#demo is z-index 50): no other visible element with z-index >= 50 overlapping it
    return ![...document.querySelectorAll('body *')].some((e) => {
      if (e === d || d.contains(e) || e.contains(d)) return false;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) return false;
      if (!(+cs.zIndex >= 50)) return false;
      const q = e.getBoundingClientRect(); return q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top;
    });
  });
  check(badge, `${name}: DEMO badge visible and not covered`);
  console.log('  shot', path.join(OUT, `${name}.png`));
}
/** freeze the game logic (not the emotes) for a screenshot: SwiftShader captures are slower than the motion */
const freeze = () => G(() => { const g = window.__overlay.game; g.__u = g.update; g.update = () => {}; });
const thaw = () => G(() => { const g = window.__overlay.game; if (g.__u) { g.update = g.__u; delete g.__u; } });

// ── 1. accepted viewers: hype entry emote ──
await G(() => { window.__overlay.game.paused = true; });
const people = ['ann', 'bo', 'cy', 'dee'];
for (const u of people) { drv.sim('chat', { user: u, nickname: u, text: '!join' }); await sleep(150); }
await until((n) => window.__overlay.game.queue.length >= n, people.length);
await G(() => { window.__overlay.game.paused = false; });
for (let i = 0; i < 3; i++) {
  await until(() => window.__overlay.game.current?.phase === 'speak');
  const who = await G(() => window.__overlay.game.current.v.name);
  drv.ctl('accept');
  await until(() => window.__overlay.game.current?.verdictShown);
  await sleep(900);
  const em = await G(() => { const a = window.__overlay.game.current?.actor; return a ? (window.__EM.isEmoting(a) ? 'yes' : 'no') : 'gone'; });
  check(em === 'yes', `accepted ${who}: entry emote playing at the gate`);
  if (i === 0) { await freeze(); await sleep(300); await snap('emote_01_accepted_entry'); await thaw(); }
  await until(() => !window.__overlay.game.current);
}
// ── 2. denied: sad emote while bounced ──
await until(() => window.__overlay.game.current?.phase === 'speak');
drv.ctl('deny');
await until(() => window.__overlay.game.current?.verdictShown);
await sleep(700);
check(await emoting('dee'), 'denied dee: sad emote playing at the gate');
await until(() => (window.__overlay.game.current?.actor?.lift || 0) > 2.0);
check(await emoting('dee'), 'denied dee: emote keeps playing during the catapult');
await freeze(); await sleep(250); await snap('emote_02_denied_bounce'); await thaw();
await until(() => !window.__overlay.game.current);

// ── 3. chat emote commands ──
await G(() => { window.__overlay.game.paused = true; });
await until(() => { const g = window.__overlay.game; return g.citizens.length >= 3 && g.citizenActors().length >= 3; });
await sleep(1500);
await G(() => { const g = window.__overlay.game; for (const a of g.citizenActors()) window.__EM.stopEmote(a, true); g.ambientT = 1e9; });   // quiet crowd
await sleep(600);
drv.sim('chat', { user: 'ann', text: '!robot' });
await until(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'ann'); const a = v && g.actors.get(v.id); return a && window.__EM.isEmoting(a); }, null, 20000).catch(() => {});
await sleep(300);
check(await emoting('ann'), 'citizen ann: !robot plays an emote');
check(/emote/.test(await tagOf('ann')), `citizen ann: name tag highlighted (${await tagOf('ann')})`);
const onWall = await G(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'ann'); const p = g.actors.get(v.id).pos; return { y: p.y, z: p.z }; });
check(onWall.z > -4.4 && onWall.y < 0.05, `citizen ann leapt over the wall to perform in front of it (z ${onWall.z.toFixed(2)})`);
const at1 = await G(() => [...window.__overlay.game.viewers.values()].find((x) => x.name === 'ann').emoteAt);
drv.sim('chat', { user: 'ann', text: '!worm' });
await sleep(500);
const at2 = await G(() => [...window.__overlay.game.viewers.values()].find((x) => x.name === 'ann').emoteAt);
check(at1 === at2, 'second command inside the 5 s cooldown is ignored');
drv.sim('chat', { user: 'bo', text: '!flex' });
drv.sim('chat', { user: 'cy', text: '!chicken please' });
drv.sim('chat', { user: 'zed_outsider', text: '!dance' });
await until(() => { const g = window.__overlay.game; return ['bo', 'cy'].every((n) => { const v = [...g.viewers.values()].find((x) => x.name === n); const a = v && g.actors.get(v.id); return a && window.__EM.isEmoting(a); }); }, null, 20000).catch(() => {});
await sleep(500);
check(await emoting('bo') && await emoting('cy'), 'citizens bo (!flex) and cy (!chicken) emote');
check(await G(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'zed_outsider'); return !v || !g.actors.get(v.id) || !window.__EM.isEmoting(g.actors.get(v.id)); }), 'non-citizen !dance is ignored');
await freeze(); await sleep(200); await snap('emote_03_chat_commands'); await thaw();
// back to the slot afterwards
await until(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'ann'); const s = g.citizenSlots.find((x) => x.used === v.id); const a = g.actors.get(v.id); return !window.__EM.isEmoting(a) && !a.path && a.pos.distanceTo(s.pos) < 0.05; }, null, 30000)
  .then(() => check(true, 'ann walked back to the crowd slot and the tag reset')).catch(() => check(false, 'ann walked back to the crowd slot'));
check(!/emote/.test(await tagOf('ann')), 'ann tag highlight cleared');

// ── 4. gifter → VIP emote with crown ──
drv.sim('gift', { user: 'bo', gift: { name: 'Rose' } });
await until(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'bo'); return v && v.giftCoins > 0; }, null, 10000).catch(() => {});
await sleep(400);
// the gift effect may be playing its own animation on bo: wait for the crown (VIP emote) to show
const crowned = await until(() => { const g = window.__overlay.game; const v = [...g.viewers.values()].find((x) => x.name === 'bo'); const a = v && g.actors.get(v.id); return !!(a && a.ch && a.ch._emoteCrown); }, null, 25000).then(() => true).catch(() => false);
check(crowned, 'gifter bo wears the crown (VIP emote)');
await sleep(800);
await freeze(); await sleep(200); await snap('emote_04_gifter_vip'); await thaw();

// ── 5. ambient idle emotes ──
await G(() => { window.__overlay.game.ambientT = 0.1; });
const ambient = await until(() => window.__overlay.game.citizenActors().some((a) => window.__EM.isEmoting(a)), null, 15000).then(() => true).catch(() => false);
check(ambient, 'idle emotes happen in the crowd on their own');

// ── 6. landscape ──
await page.setViewportSize({ width: 1920, height: 1080 });
await sleep(1500);
drv.sim('chat', { user: 'cy', text: '!sprinkler' });
await sleep(1500);
await freeze(); await sleep(200); await snap('emote_05_landscape'); await thaw();

const realErrors = errors.filter((e) => !/favicon/.test(e));
check(realErrors.length === 0, `no console errors${realErrors.length ? ':\n  ' + realErrors.join('\n  ') : ''}`);
await browser.close(); drv.close(); cleanup();
const fails = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - fails}/${results.length} passed`);
if (fails) { console.log(srvLog.split('\n').slice(-15).join('\n')); process.exit(1); }

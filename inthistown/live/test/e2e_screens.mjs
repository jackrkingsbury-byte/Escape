// End-to-end check + README screenshots (developer tool, not needed to stream).
//
//   node test/e2e_screens.mjs            (needs Playwright + Chromium:  npm i -g playwright && npx playwright install chromium)
//
// What it does, all through the REAL server (no shortcuts into the overlay):
//   A. starts `server.js --demo` with demo random events OFF, opens the overlay (1080x1920) and the control page
//      (phone size), drives a scripted session with the demo test content (named viewers, comments with emoji and
//      "please", likes, a small gift = VIP, a big gift = party, a follow) and presses Accept / Deny / Skip / Pause on
//      the control page. Screenshots go to docs/screens/.
//   B. the same scene at 1920x1080 (landscape, stage centred).
//   C. LIVE safety: a second server with TikFinity enabled points at a fake TikFinity on this machine. The demo runs
//      first; when the fake "LIVE" connects, the demo must stop, the overlay must purge the simulated viewers, hide the
//      DEMO badge, and every later demo request must be refused.
// It also checks: DEMO badge visible in every demo screenshot, TTS really off with ?tts=0 / tts.enabled=false,
// no console errors, and reports the frame rate (headless SwiftShader renders on the CPU, so it is far slower than
// a real GPU — the number is only a lower bound).

import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const OUT = path.join(LIVE, 'docs', 'screens');
fs.mkdirSync(OUT, { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-e2e-'));

// Playwright: local install or the global one
const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); }
catch { ({ chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'))); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (ok, what) => { results.push({ ok: !!ok, what }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); };
const errors = [];

// ── server helpers ──────────────────────────────────────────────────────────────────────────────────────────────
function startServer(name, cfg, args = []) {
  const file = path.join(TMP, `${name}.json`);
  fs.writeFileSync(file, JSON.stringify(cfg, null, 2));
  const p = spawn(process.execPath, ['server.js', '--config', file, ...args], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
  p.log = '';
  p.stdout.on('data', (d) => { p.log += d; });
  p.stderr.on('data', (d) => { p.log += d; });
  return p;
}
async function waitHttp(port) {
  for (let i = 0; i < 100; i++) { try { const r = await fetch(`http://127.0.0.1:${port}/status.json`); if (r.ok) return r.json(); } catch {} await sleep(100); }
  throw new Error(`server on ${port} did not start`);
}
/** a control-role socket that sends demo test content and records notices */
function driver(port) {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?role=control`);
    ws.notices = []; ws.status = null;
    ws.on('message', (raw) => { const m = JSON.parse(String(raw)); if (m.type === 'notice') ws.notices.push(m.text); if (m.type === 'status') ws.status = m; });
    ws.sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
    ws.on('open', () => resolve(ws));
  });
}

// ── browser helpers ─────────────────────────────────────────────────────────────────────────────────────────────
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

async function openPage(url, viewport, label, scale = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: scale });
  // count narrator calls so we can prove TTS is off when it should be
  await page.addInitScript(() => {
    window.__speakCalls = 0;
    window.stampShown = () => { const s = document.getElementById('stamp'); return !!s && s.classList.contains('show') && !s.classList.contains('out') && +getComputedStyle(s).opacity > 0.9; };
    if (window.speechSynthesis) { const orig = speechSynthesis.speak.bind(speechSynthesis); speechSynthesis.speak = (u) => { window.__speakCalls++; try { orig(u); } catch {} }; }
  });
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${label} console.error: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on('requestfailed', (r) => errors.push(`${label} request failed: ${r.url()}`));
  page.on('response', (r) => { if (r.status() >= 400) errors.push(`${label} HTTP ${r.status()}: ${r.url()}`); });
  await page.goto(url);
  return page;
}
const G = (page, fn, arg) => page.evaluate(fn, arg);
const until = (page, fn, arg, t = 120000) => page.waitForFunction(fn, arg, { timeout: t, polling: 100 });
const phaseIs = (page, ph) => until(page, (ph) => { const c = window.__overlay?.game.current; return c && c.phase === ph; }, ph);
const verdict = (page) => until(page, () => window.__overlay?.game.current?.verdictShown);
const settled = (page) => until(page, () => { const g = window.__overlay.game; return [...g.actors.values()].every((a) => a.ready && !a.path); });

async function demoBadgeVisible(page) {
  return G(page, () => { const d = document.getElementById('demo'); const r = d.getBoundingClientRect(); return getComputedStyle(d).display !== 'none' && r.width > 100 && r.top >= 0 && r.bottom <= innerHeight; });
}
async function snap(page, name, { demo = true } = {}) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  const info = await G(page, () => ({
    card: [...document.querySelectorAll('#rule:not(.hide) .hdr, #rule:not(.hide) .txt, #rule:not(.hide) .why')].map((e) => e.textContent).join(' | '),
    fps: document.getElementById('fps').textContent,
  }));
  console.log(`  shot ${name}  ${info.card ? '[' + info.card + ']' : ''}  ${info.fps}`);
  if (demo) check(await demoBadgeVisible(page), `${name}: DEMO badge visible`);
}
async function frameStats(page, ms = 4000) {
  const ts = await G(page, (ms) => new Promise((r) => { const ts = []; const f = (t) => { ts.push(t); if (t - ts[0] < ms) requestAnimationFrame(f); else r(ts); }; requestAnimationFrame(f); }), ms);
  const d = ts.slice(1).map((t, i) => t - ts[i]).sort((a, b) => a - b);
  return { frames: d.length, medianMs: +d[Math.floor(d.length / 2)].toFixed(1), p90Ms: +d[Math.floor(d.length * 0.9)].toFixed(1) };
}
async function tap(page, sel) { await page.click(sel); await sleep(150); }

// ═══════════════════════════════════════════ A. scripted demo session ═══════════════════════════════════════════
const PORT = 8790;
const srvA = startServer('demo', { tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false }, timings: { turnMin: 6, turnMax: 7, firstCallDelay: 1.5 } }, ['--demo']);
await waitHttp(PORT);
const drv = await driver(PORT);

const P = await openPage(`http://127.0.0.1:${PORT}/?tts=0&debug=1`, { width: 1080, height: 1920 }, 'overlay');
const C = await openPage(`http://127.0.0.1:${PORT}/control`, { width: 390, height: 844 }, 'control', 2);
await until(P, () => window.__overlay && window.__overlay.game.mode === 'demo');
await sleep(2500);
check(await G(P, () => window.__overlay.narrator.enabled === false), 'TTS off with ?tts=0 (narrator disabled)');
await snap(P, '01_demo_empty');

// pause the gate from the control page so the line can fill up
await tap(C, '#pauseBtn');
await until(P, () => window.__overlay.game.paused);
check(true, 'control page PAUSE reached the overlay');

const people = [
  ['jessie_99', 'Jessie 🌸', 'let me in please 🙏'],
  ['bob', 'Bob', '!join'],
  ['mike.tv', 'Mike', 'HUSS HUSS'],
  ['anna_banana', 'Anna', 'hello town! 👋'],
  ['ollie', 'Ollie', 'can I come in?'],
  ['zzz_gamer', 'ZZZ', '!join'],
  ['sophie.e', 'Sophie', 'I LOVE THIS TOWN'],
  ['kai', 'Kai', 'pizza 🍕 pls'],
  ['emma_rose', 'Emma', 'snow ❄️ merry christmas'],
  ['tom123', 'Tom', 'yo'],
  ['lucy', 'Lucy ✨', 'what are the rules?'],
  ['raj_k', 'Raj', '!join 🎉'],
];
for (const [user, nickname, text] of people) { drv.sim('chat', { user, nickname, text }); await sleep(120); }
drv.sim('chat', { user: 'jessie_99', text: 'pleaseee 🥺' });
for (const u of ['jessie_99', 'bob', 'mike.tv', 'anna_banana', 'kai', 'lucy']) drv.sim('like', { user: u, count: 35 });
await until(P, (n) => window.__overlay.game.queue.length >= n, people.length);
await settled(P);
await sleep(800);
await snap(P, '02_queue_paused');
check(await G(P, () => window.__overlay.game.lit) >= 6, 'likes lit the lanterns (6+ of 12)');
const onScreen = await G(P, () => { const { world, camera } = window.__overlay; return world.lanterns.filter((L) => { const v = L.obj.getWorldPosition(L.obj.position.clone()).project(camera); return Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.97 && v.z < 1; }).length; });
check(onScreen === 12, `all 12 lanterns are on screen (${onScreen})`);

await tap(C, '#pauseBtn');              // resume
await until(P, () => !window.__overlay.game.paused);

// turn 1: natural verdict from the real rule check
await phaseIs(P, 'speak'); await sleep(1300);
await snap(P, '03_walkup_bubble');
check(await G(P, () => document.getElementById('bubble').classList.contains('show') && document.querySelector('#bubble .say').textContent.length > 0), 'speech bubble shows the viewer\'s comment');
await phaseIs(P, 'rule'); await sleep(900);
await snap(P, '04_rule_card');
await verdict(P);
await until(P, () => stampShown());
check(true, 'verdict stamp shown (turn 1)');
const v1 = await G(P, () => document.querySelector('#rule .why').className);
await snap(P, `05_verdict_turn1_${/ok/.test(v1) ? 'accepted' : 'denied'}`);
await until(P, () => !window.__overlay.game.current);

// turn 2: host presses ACCEPT on the control page
await phaseIs(P, 'speak');
await tap(C, '[data-action="accept"]');
await verdict(P);
check(/host says YES/i.test(await G(P, () => document.querySelector('#rule .why').textContent)), 'control page ACCEPT overrode the verdict');
await until(P, () => stampShown() && document.querySelector('.huss'));
check(await G(P, () => document.getElementById('stamp').textContent === 'ACCEPTED'), 'ACCEPTED stamp + HUSS words shown');
await snap(P, '06_accepted_dance');
await until(P, () => !window.__overlay.game.current);

// turn 3: host presses DENY
await phaseIs(P, 'speak');
await tap(C, '[data-action="deny"]');
await verdict(P);
check(/host says NO/i.test(await G(P, () => document.querySelector('#rule .why').textContent)), 'control page DENY overrode the verdict');
// shoot while they are in the air (game time, not wall time: SwiftShader runs the game slower than real time)
// The game is frozen for the screenshot (a 1080x1920 capture takes longer than the flight on a CPU renderer).
await until(P, () => { const g = window.__overlay.game; if ((g.current?.actor?.lift || 0) > 2.2) { g.__update = g.update; g.update = () => {}; return true; } return false; });
check(await G(P, () => stampShown() && document.getElementById('stamp').textContent === 'DENIED'), 'DENIED stamp shown while the catapult fires');
await snap(P, '07_denied_catapult');
await G(P, () => { const g = window.__overlay.game; g.update = g.__update; delete g.__update; });
await until(P, () => !window.__overlay.game.current);

// turn 4: host presses SKIP
await phaseIs(P, 'speak');
const skipped = await G(P, () => window.__overlay.game.current.v.name);
await tap(C, '[data-action="skip"]');
await until(P, (n) => !window.__overlay.game.current || window.__overlay.game.current.v.name !== n, skipped);
check(true, `control page SKIP moved on from ${skipped}`);

// VIP: a (simulated, in demo) small gift from someone still waiting
const waiting = await G(P, () => window.__overlay.game.queue.map((v) => v.name));
const vipUser = waiting.includes('emma_rose') ? 'emma_rose' : waiting[waiting.length - 1];
await until(P, () => !window.__overlay.game.current || window.__overlay.game.current.phase === 'walk' || window.__overlay.game.current.phase === 'speak');
// a Rose = ACCEPTED: the THANK YOU banner comes up when the effect starts, the gifter is let straight in
drv.sim('gift', { user: vipUser, gift: { name: 'Rose', coins: 1, count: 1 } });
await until(P, () => [...document.querySelectorAll('#banners .banner')].some((b) => /THANK YOU/.test(b.textContent)));
await sleep(200);     // the banner is on a real-time timer and SwiftShader frames are slow: shoot it right away
await snap(P, '08_vip_gift_banner');
await until(P, () => stampShown() && /ACCEPTED/.test(document.getElementById('stamp').textContent));
await sleep(500);
await snap(P, '09_vip_accepted');
await until(P, (u) => [...window.__overlay.game.viewers.values()].find((v) => v.name === u)?.state === 'citizen', vipUser);
check(true, 'the Rose gifter was let straight in (ACCEPTED, now a citizen)');

// follow → NEW RESIDENT sign
drv.sim('follow', { user: 'ollie' });
await until(P, () => document.getElementById('sign').classList.contains('show'));
await sleep(1300);
await snap(P, '10_new_resident');

// big gift → TOWN PARTY
await until(P, () => !window.__overlay.game.current, null, 60000).catch(() => {});
drv.sim('gift', { user: 'jessie_99', gift: { name: 'Galaxy', coins: 1000, count: 1 } });
await until(P, () => window.__overlay.game.partyOn);
await sleep(4200);
await snap(P, '11_town_party');
check(await G(P, () => window.__overlay.game.citizenActors().filter((a) => /dance/.test(a.action)).length) >= 1, 'citizens dance at the party');

const fpsA = await frameStats(P);
console.log('  frame stats (1080x1920, shadows on, SwiftShader CPU renderer):', fpsA);
check(await G(P, () => window.__speakCalls) === 0, 'no speechSynthesis.speak() calls with ?tts=0');
await C.screenshot({ path: path.join(OUT, '12_control_phone.png'), fullPage: true });
const ctlOverflow = await G(C, () => document.documentElement.scrollWidth <= innerWidth);
check(ctlOverflow, 'control page: no sideways scrolling at 390px');

// ═══════════════════════════════════════════ B. landscape 1920x1080 ══════════════════════════════════════════════
await P.close();
const L = await openPage(`http://127.0.0.1:${PORT}/?tts=1&debug=1`, { width: 1920, height: 1080 }, 'landscape');
await until(L, () => window.__overlay && window.__overlay.game.mode === 'demo');
for (const [user, nickname, text] of people.slice(0, 6)) { drv.sim('chat', { user: user + '_2', nickname, text }); await sleep(100); }
await phaseIs(L, 'rule'); await sleep(900);
await snap(L, '13_landscape_1920x1080');
const st = await G(L, () => { const r = document.getElementById('stage').getBoundingClientRect(); return { x: r.x, w: r.width, h: r.height }; });
check(Math.abs(st.x - (1920 - st.w) / 2) < 2 && Math.abs(st.h - 1080) < 2, `landscape: 9:16 stage centred (x=${st.x.toFixed(0)}, w=${st.w.toFixed(0)})`);
check(await G(L, () => window.__overlay.narrator.enabled === !!window.speechSynthesis), 'TTS on by default (?tts=1) when the browser has speechSynthesis');
check(await G(L, () => window.__speakCalls) > 0, 'narrator speaks when TTS is on');
const fpsB = await frameStats(L);
console.log('  frame stats (landscape, 607x1080 stage):', fpsB);
await L.close();
// the cheap settings the README suggests for a weak PC (no shadows, 3D drawn at 60 % and scaled up)
const Q = await openPage(`http://127.0.0.1:${PORT}/?tts=0&debug=1&shadows=0&scale=0.6`, { width: 1080, height: 1920 }, 'low-quality');
await until(Q, () => window.__overlay && window.__overlay.game.mode === 'demo');
await sleep(3000);
const fpsLow = await frameStats(Q);
console.log('  frame stats (1080x1920, ?shadows=0&scale=0.6):', fpsLow);
await Q.close(); await C.close(); drv.close();
srvA.kill();

// ═══════════════════════════════════════════ C. LIVE safety (fake TikFinity) ═════════════════════════════════════
const PORT2 = 8791, TF_PORT = 21299;
const srvC = startServer('live', { tiktokUsername: '', port: PORT2, lanAccess: false, tikfinity: { enabled: true, url: `ws://127.0.0.1:${TF_PORT}/` },
  demo: { autoEvents: false }, tts: { enabled: false }, timings: { turnMin: 6, turnMax: 7, firstCallDelay: 1.5 } });
await waitHttp(PORT2);
const drv2 = await driver(PORT2);
const P2 = await openPage(`http://127.0.0.1:${PORT2}/?debug=1`, { width: 1080, height: 1920 }, 'overlay-live');
const C2 = await openPage(`http://127.0.0.1:${PORT2}/control`, { width: 390, height: 844 }, 'control-live', 2);
await until(P2, () => window.__overlay && ['connecting', 'offline'].includes(window.__overlay.game.mode));
check(await G(P2, () => window.__overlay.narrator.enabled === false), 'TTS off via config.json tts.enabled=false');
await C2.click('summary'); await sleep(200);
await tap(C2, '#demoStart');
await until(P2, () => window.__overlay.game.mode === 'demo');
for (const [user, nickname, text] of people.slice(0, 5)) { drv2.sim('chat', { user, nickname, text }); await sleep(100); }
drv2.sim('gift', { user: 'bob', gift: { name: 'Rose', coins: 1, count: 1 } });
await until(P2, () => window.__overlay.game.viewers.size >= 5);
await settled(P2); await sleep(500);
await snap(P2, '14_demo_before_live');

// the fake TikFinity "LIVE" comes up; the server reconnects within 5 s
const tf = new WebSocketServer({ port: TF_PORT });
const tfSend = (event, data) => { for (const c of tf.clients) c.send(JSON.stringify({ event, data })); };
await until(P2, () => window.__overlay.game.mode === 'live', null, 20000);
await sleep(600);
const purged = await G(P2, () => ({ viewers: [...window.__overlay.game.viewers.values()].filter((v) => v.sim).length, actors: window.__overlay.game.actors.size, queue: window.__overlay.game.queue.length }));
check(purged.viewers === 0 && purged.queue === 0, `going LIVE purged every simulated viewer (${JSON.stringify(purged)})`);
check(!(await demoBadgeVisible(P2)), 'LIVE: DEMO badge hidden, LIVE chip shown');
drv2.notices.length = 0;
drv2.sim('start'); drv2.sim('gift', { user: 'faker', gift: { name: 'Galaxy', coins: 1000, count: 1 } }); drv2.sim('biggift');
await sleep(800);
check(drv2.notices.length >= 3 && drv2.notices.every((n) => /locked/i.test(n)), 'LIVE: demo start / demo gifts refused by the server');
check(await G(P2, () => window.__overlay.inject({ type: 'gift', user: { id: 'x', name: 'x' }, gift: { name: 'Galaxy', coins: 1000, count: 1 } })) === false, 'LIVE: overlay test hook refuses injected events');
check(await G(C2, () => document.querySelector('[data-demo="gift"]').disabled && !document.getElementById('demoLock').hidden), 'LIVE: control page demo buttons locked');
// real events from the "LIVE"
tfSend('chat', { uniqueId: 'real_viewer', nickname: 'Real Viewer', userId: '101', comment: '!join please 🙏', msgId: 'r1' });
tfSend('chat', { uniqueId: 'nina.k', nickname: 'Nina', userId: '102', comment: 'hello from Spain 👋', msgId: 'r2' });
tfSend('chat', { uniqueId: 'nina.k', nickname: 'Nina', userId: '102', comment: 'hello from Spain 👋', msgId: 'r2' });   // duplicate
for (const n of [1, 3]) tfSend('gift', { uniqueId: 'nina.k', nickname: 'Nina', userId: '102', giftId: 5655, giftName: 'Rose', diamondCount: 1, giftType: 1, repeatCount: n, repeatEnd: false, groupId: 'x', msgId: `g${n}` });
tfSend('gift', { uniqueId: 'nina.k', nickname: 'Nina', userId: '102', giftId: 5655, giftName: 'Rose', diamondCount: 1, giftType: 1, repeatCount: 4, repeatEnd: true, groupId: 'x', msgId: 'g4' });
await until(P2, () => [...document.querySelectorAll('#banners .banner')].some((b) => /THANK YOU NINA/i.test(b.textContent)));
await sleep(900);
await snap(P2, '15_live_real_gift', { demo: false });
// the "tonight" counters restarted when the LIVE began: bob's demo Rose does not count (4 real Roses = #4)
const roseChip = await G(P2, () => [...document.querySelectorAll('#chips > *')].map((c) => c.textContent).find((t) => /TONIGHT/.test(t)) || '');
check(/#4 TONIGHT/.test(roseChip), `LIVE: the rose counter only counts real gifts (${roseChip})`);
const live = await G(P2, () => ({ viewers: [...window.__overlay.game.viewers.values()].map((v) => `${v.name}:${v.comments.length}:${v.sim}`), gifts: window.__overlay.game.viewers.get('102')?.gifts }));
check(live.viewers.length === 2 && live.viewers.every((s) => s.endsWith(':false')), `LIVE: only real viewers on screen (${live.viewers.join(', ')})`);
check(live.gifts?.length === 1 && live.gifts[0].count === 4, 'LIVE: a gift streak shows once, with its final count (4× Rose)');
await C2.screenshot({ path: path.join(OUT, '16_control_live_locked.png'), fullPage: true });
await P2.close(); await C2.close(); drv2.close(); tf.close();
srvC.kill();
await browser.close();

// ═══════════════════════════════════════════ report ══════════════════════════════════════════════════════════════
const noise = /GPU stall due to ReadPixels|WebGL: CONTEXT_LOST|favicon/;
const realErrors = errors.filter((e) => !noise.test(e));
check(realErrors.length === 0, `no console errors / failed requests${realErrors.length ? ':\n    ' + realErrors.join('\n    ') : ''}`);
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed. Screens in ${OUT}`);
console.log(`frame time (SwiftShader, CPU): portrait median ${fpsA.medianMs} ms, landscape median ${fpsB.medianMs} ms, portrait low-quality median ${fpsLow.medianMs} ms`);
if (failed.length) { console.log('\nserver A log tail:\n' + srvA.log.slice(-1500)); console.log('\nserver C log tail:\n' + srvC.log.slice(-1500)); }
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(failed.length ? 1 : 0);

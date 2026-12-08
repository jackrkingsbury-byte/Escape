// Emote lab (developer tool, not needed to stream): contact sheets + smoothness check for every emote.
//
//   node test/emote_lab.mjs [outDir] [--only huss,robot] [--cols 8] [--scale 1]
//
// Starts the REAL server (--demo, random events off), opens a lab page on the server's origin (served by Playwright
// route interception, so nothing extra is shipped in public/), builds viewer characters with the overlay's own
// Actor class and plays each emote through emotes.js exactly like the game does (Actor.update → updateEmotes per
// frame at 60 fps). For each emote it captures N evenly spaced frames into a contact sheet and measures the largest
// per-frame joint rotation / root jump (a "pop" detector: smooth emotes stay well under ~0.35 rad per 1/60 s).
// Sheets: <outDir>/emotes_sheet_N.png (default outDir: docs/screens). Exit code 1 if anything pops or errors.

import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const argv = process.argv.slice(2);
const flag = (n, d) => { const i = argv.indexOf('--' + n); return i >= 0 ? argv[i + 1] : d; };
const OUT = path.resolve(argv.find((a, i) => !a.startsWith('--') && !(i > 0 && argv[i - 1].startsWith('--'))) || path.join(LIVE, 'docs', 'screens'));
const ONLY = flag('only', '') ? flag('only', '').split(',') : null;
const COLS = +flag('cols', 8), PER_SHEET = +flag('rows', 6);
fs.mkdirSync(OUT, { recursive: true });

const require = createRequire(import.meta.url);
let chromium;
try { ({ chromium } = require('playwright')); } catch { ({ chromium } = require(path.join(execSync('npm root -g').toString().trim(), 'playwright'))); }

const PORT = 8000 + Math.floor(Math.random() * 900);
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-emotes-'));
const cfgFile = path.join(TMP, 'config.json');
fs.writeFileSync(cfgFile, JSON.stringify({ port: PORT, tiktokUsername: '', lanAccess: false, tts: { enabled: false }, demo: { autoEvents: false } }));
const srv = spawn(process.execPath, ['server.js', '--demo', '--config', cfgFile], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let srvLog = ''; srv.stdout.on('data', (d) => (srvLog += d)); srv.stderr.on('data', (d) => (srvLog += d));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch {} await sleep(100); }

const LAB = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="/node_modules/@fontsource/luckiest-guy/index.css">
<script type="importmap">{ "imports": { "three": "/node_modules/three/build/three.module.js", "three/addons/": "/node_modules/three/examples/jsm/" } }</script>
<style>html,body{margin:0;background:#1a1426}</style></head><body>
<script type="module">
import * as THREE from 'three';
import { Actor, pumpBuilds } from '/game/actors.js';
import { viewerSpec } from '/game/avatar.js';
import * as EM from '/game/emotes.js';
window.EM = EM;
const CW = 240, CH = 330;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(CW, CH); renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#3b2f5c');
scene.add(new THREE.HemisphereLight('#ffe6c4', '#3a2a52', 1.25));
const sun = new THREE.DirectionalLight('#ffd2a0', 2.2); sun.position.set(3, 7, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), new THREE.MeshStandardMaterial({ color: '#8a6a52', roughness: 0.9 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
const grid = new THREE.GridHelper(6, 12, '#5a4636', '#6e5642'); grid.position.y = 0.002; scene.add(grid);
const cam = new THREE.PerspectiveCamera(38, CW / CH, 0.1, 50);
function frameCam(view) {
  if (view === 'side') { cam.position.set(5.2, 2.6, 2.0); cam.lookAt(0, 1.0, 0.25); }
  else { cam.position.set(0.9, 2.9, 4.3); cam.lookAt(0, 1.0, 0.1); }   // high 3/4 front, like the overlay camera
}
let actor = null, actorVip = null;
function mk(name, vip) { const a = new Actor(scene, viewerSpec(name, { vip }), new THREE.Vector3(0, 0, 0), { yaw: 0 }); return a; }
window.setup = async () => {
  actor = mk('crispy_noodle', false); actorVip = mk('golden_otter', true);
  for (let i = 0; i < 50 && !(actor.ready && actorVip.ready); i++) { pumpBuilds(50); await new Promise((r) => setTimeout(r, 10)); }
  actorVip.ch.root.visible = false;
  EM.setEmoteSound({ hussOne() {}, _tone() {}, _noise() {} });   // cues run (no audio in the lab)
  return { emotes: EM.EMOTES };
};
let clock = 0;
const QN = ['hips','torso','head','armL','foreArmL','armR','foreArmR','legL','shinL','legR','shinR'];
/** play one emote, capture n frames as data URLs, measure the largest per-frame joint rotation + root jump */
window.runEmote = async (id, n, view) => {
  const info = EM.emoteInfo(id);
  const a = info.vip ? actorVip : actor;
  actor.ch.root.visible = !info.vip; actorVip.ch.root.visible = !!info.vip;
  frameCam(view);
  const dt = 1 / 60, dur = info.dur;
  const times = Array.from({ length: n }, (_, i) => 0.06 + (dur - 0.12) * i / (n - 1));
  const shots = [];
  // settle in idle first
  for (let i = 0; i < 20; i++) { clock += dt; a.update(dt, cam.position); EM.updateEmotes(dt, clock); }
  const h = EM.playEmote(a, id, {});
  let t = 0, next = 0, maxRot = 0, maxRoot = 0, worstAt = 0, worstJ = '';
  const prevQ = {}, prevRoot = new THREE.Vector3().copy(a.ch.root.position);
  for (const n of QN) prevQ[n] = a.ch.joints[n].quaternion.clone();
  while (t < dur + 0.5) {
    t += dt; clock += dt;
    a.update(dt, cam.position); EM.updateEmotes(dt, clock);
    for (const n of QN) { const q = a.ch.joints[n].quaternion; const ang = prevQ[n].angleTo(q); if (ang > maxRot) { maxRot = ang; worstAt = t; worstJ = n; } prevQ[n].copy(q); }
    const rj = a.ch.root.position.distanceTo(prevRoot); if (rj > maxRoot) maxRoot = rj; prevRoot.copy(a.ch.root.position);
    if (next < times.length && t >= times[next]) { renderer.render(scene, cam); shots.push({ t: +t.toFixed(2), url: renderer.domElement.toDataURL('image/png'), expr: a.ch.expression }); next++; }
  }
  return { id, shots, maxRot, maxRoot, worstAt, worstJ, active: h.active };
};
window.ready = true;
</script></body></html>`;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));
await page.route(`http://127.0.0.1:${PORT}/__emote_lab.html`, (r) => r.fulfill({ contentType: 'text/html', body: LAB }));
await page.goto(`http://127.0.0.1:${PORT}/__emote_lab.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 30000 });
const { emotes } = await page.evaluate(() => window.setup());
const list = emotes.filter((e) => !ONLY || ONLY.includes(e.id));
console.log(`${list.length} emotes: ${list.map((e) => e.id).join(', ')}`);

const results = [];
for (const e of list) {
  const r = await page.evaluate(([id, n]) => window.runEmote(id, n, 'front'), [e.id, COLS]);
  r.label = e.label; r.mood = e.mood; r.dur = e.dur; r.vip = e.vip;
  results.push(r);
  const pop = r.maxRot > 0.6 || r.maxRoot > 0.12;
  console.log(`${pop ? 'POP ' : 'ok  '} ${e.id.padEnd(12)} ${e.dur}s  max joint step ${r.maxRot.toFixed(3)} rad (${r.worstJ} @${r.worstAt.toFixed(2)}s)  max root step ${r.maxRoot.toFixed(3)} m  faces: ${[...new Set(r.shots.map((s) => s.expr))].join('/')}`);
}

// ── compose sheets in the page (2D canvas) ──
let sheetN = 0;
for (let i = 0; i < results.length; i += PER_SHEET) {
  const chunk = results.slice(i, i + PER_SHEET);
  const url = await page.evaluate(async ([rows, cols]) => {
    const CW = 240, CH = 330, LW = 190, HDR = 0;
    const c = document.createElement('canvas'); c.width = LW + cols * CW; c.height = HDR + rows.length * CH;
    const g = c.getContext('2d'); g.fillStyle = '#120d1c'; g.fillRect(0, 0, c.width, c.height);
    await document.fonts.load('40px "Luckiest Guy"').catch(() => {});
    for (let r = 0; r < rows.length; r++) {
      const R = rows[r];
      g.fillStyle = R.vip ? '#3a2c08' : '#221836'; g.fillRect(0, HDR + r * CH, LW, CH - 2);
      g.fillStyle = '#ffd23f'; g.font = '30px "Luckiest Guy", sans-serif'; g.fillText(R.id, 12, HDR + r * CH + 44);
      g.fillStyle = '#fff'; g.font = 'bold 18px sans-serif';
      g.fillText(R.label, 12, HDR + r * CH + 74); g.fillText(R.mood + (R.vip ? ' · VIP' : '') + ' · ' + R.dur + 's', 12, HDR + r * CH + 100);
      g.fillStyle = R.maxRot > 0.6 ? '#ff6b6b' : '#7dff9a'; g.fillText('step ' + R.maxRot.toFixed(2), 12, HDR + r * CH + 126);
      for (let k = 0; k < R.shots.length; k++) {
        const img = new Image(); img.src = R.shots[k].url; await img.decode();
        g.drawImage(img, LW + k * CW, HDR + r * CH);
        g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(LW + k * CW, HDR + r * CH + CH - 26, CW, 24);
        g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText(R.shots[k].t + 's · ' + R.shots[k].expr, LW + k * CW + 6, HDR + r * CH + CH - 8);
      }
      g.fillStyle = '#000'; g.fillRect(0, HDR + (r + 1) * CH - 2, c.width, 2);
    }
    return c.toDataURL('image/png');
  }, [chunk, COLS]);
  const file = path.join(OUT, `emotes_sheet_${++sheetN}.png`);
  fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  console.log('wrote', file);
}

const pops = results.filter((r) => r.maxRot > 0.6 || r.maxRoot > 0.12);
if (errors.length) console.log('console errors:\n  ' + errors.join('\n  '));
console.log(`${results.length} emotes, ${pops.length} with pops, ${errors.length} console errors`);
await browser.close(); srv.kill();
process.exit(pops.length || errors.length ? 1 : 0);

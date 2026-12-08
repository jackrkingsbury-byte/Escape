// Developer tool: a ~60 s demo run through the REAL server with every speech line and sound effect logged
// (window.__ittAudioHook, see audio.js audioLog) and checked: no two voices at once, no stamp / HUSS on top of a voice,
// at most one HUSS per hussEvery seconds, gift thanks never name the gift, long comments read in full.
//
//   node test/sound_timeline.mjs [outFile] [--sec=60]   (default docs/screens/polish/sound_timeline.txt)
//
// Headless Chromium has no speech voices, so a stand-in speechSynthesis "speaks" each line for as long as reading it
// would take (Narrator.estimate / rate) and logs when the voice really starts and stops. Exit code 1 on a failed check.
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
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish', 'sound_timeline.txt'));
const SEC = Number((args.find((a) => a.startsWith('--sec=')) || '--sec=60').slice(6)) || 60;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-sound-'));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT = Number(process.env.PORT || 8797);

// demo on (auto events: viewers, chat, likes, a gift now and then) + scripted moments below
const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false,
  demo: { autoEvents: false, viewersPerMinute: 10, chatPerMinute: 24, giftsPerMinute: 2, likesPerMinute: 20, followsPerMinute: 1 },
  ai: { provider: 'builtin' }, judge: 'ai', tts: { enabled: true, engine: 'browser' }, timings: { firstCallDelay: 1 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo', '--port', String(PORT)], { cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'] });
let slog = ''; srv.stdout.on('data', (d) => (slog += d)); srv.stderr.on('data', (d) => (slog += d));
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch { /* not up yet */ } await sleep(100); }
const ws = await new Promise((res) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=control`); w.on('open', () => res(w)); });
const sim = (action, extra = {}) => ws.send(JSON.stringify({ type: 'demo', action, ...extra }));
const chat = (user, text) => sim('chat', { user, text });
const gift = (user, name, coins) => sim('gift', { user, gift: coins ? { name, coins, count: 1 } : { name, count: 1 } });

const errors = [];
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
// a small window: software WebGL renders it in real time (at 1080×1920 the game clock runs ~3× slower than the audio)
const P = await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });
P.on('console', (m) => { if (m.type() === 'error') errors.push(`console.error: ${m.text()}`); });
P.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await P.addInitScript(() => {
  const T = () => Math.round(performance.now()) / 1000;
  window.__ittLog = [];
  window.__ittAudioHook = (e) => window.__ittLog.push(e);
  // stand-in speech engine: one utterance at a time, "plays" for the time reading it takes
  const voices = [
    { name: 'Microsoft Guy Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: false, voiceURI: 'guy' },
    { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US', localService: false, default: true, voiceURI: 'aria' },
    { name: 'Microsoft David - English (United States)', lang: 'en-US', localService: true, default: false, voiceURI: 'david' },
    { name: 'Microsoft Zira - English (United States)', lang: 'en-US', localService: true, default: false, voiceURI: 'zira' },
    { name: 'Google UK English Male', lang: 'en-GB', localService: false, default: false, voiceURI: 'gbm' },
    { name: 'Google UK English Female', lang: 'en-GB', localService: false, default: false, voiceURI: 'gbf' },
  ];
  class Utter { constructor(text) { this.text = text; this.rate = 1; this.pitch = 1; this.volume = 1; this.voice = null; this.lang = ''; } }
  let cur = null, timer = 0;
  const end = (why) => {
    if (!cur) return; const u = cur; cur = null; clearTimeout(timer);
    window.__ittLog.push({ t: T(), type: 'voice-off', who: u.voice?.name || '', why, text: u.text });
    (why === 'cancel' ? u.onerror : u.onend)?.({});
  };
  const synth = {
    get speaking() { return !!cur; }, get pending() { return false; }, paused: false,
    getVoices: () => voices, addEventListener() {}, removeEventListener() {},
    cancel() { end('cancel'); }, pause() {}, resume() {},
    speak(u) {
      if (cur) window.__ittLog.push({ t: T(), type: 'voice-OVERLAP', text: u.text, over: cur.text });
      cur = u;
      window.__ittLog.push({ t: T(), type: 'voice-on', who: u.voice?.name || '', rate: u.rate, pitch: u.pitch, text: u.text });
      timer = setTimeout(() => end('done'), (0.6 + u.text.length * 0.062) / Math.max(0.5, u.rate || 1) * 1000);
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = Utter;
});
await P.goto(`http://127.0.0.1:${PORT}/`);
await P.waitForFunction(() => window.__overlay && window.__overlay.game.mode === 'demo' && window.__overlay.game.gifts, undefined, { timeout: 120000 });
const badge = await P.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => /^\s*DEMO\b/.test(e.textContent || '') && e.children.length === 0 && e.offsetParent !== null); return el ? el.textContent.trim() : ''; });
const t0 = await P.evaluate(() => performance.now() / 1000);

// scripted moments on top of the auto demo (auto events start right after the first two visitors, so Kai's long
// comment is the first turn)
const LONG = 'okay so my grandma said if I ask nicely the gatekeeper lets me in, and I brought my pet goose Gerald, three snacks, a tiny umbrella and a song about pigeons';
chat('Kai', LONG);
setTimeout(() => chat('Ava', 'i bring cookies for everyone in town'), 400);
setTimeout(() => sim('auto', { on: true }), 1200);
setTimeout(() => { gift('Mia', 'Rose'); gift('Ben', 'Rose'); gift('Mia', 'Rose'); }, 9000);     // a burst: one merged thank-you
setTimeout(() => gift('Ruby', 'Rosa', 10), 22000);
setTimeout(() => gift('Zoe', 'Money Gun', 500), 46000);
setTimeout(() => { gift('Mia', 'Rose'); chat('Leo', 'let me in, I will fix the potholes'); }, 40000);
setTimeout(() => gift('Omar', 'Galaxy', 1000), 54000);
// the gate's phases go into the log too (who is at the gate, what is happening), so the timeline reads like the show
const tEnd = Date.now() + SEC * 1000;
while (Date.now() < tEnd) {
  await P.evaluate(() => {
    const g = window.__overlay.game, T = g.current;
    const k = T ? `${T.v.display}|${T.phase}|${T.outcome || ''}` : `-|${g.queue.length}|${g.paused}`;
    if (k !== window.__ittGateK) {
      window.__ittGateK = k;
      window.__ittLog.push({ t: Math.round(performance.now()) / 1000, type: 'gate', who: T ? T.v.display : '', phase: T ? T.phase : (g.paused ? 'paused' : 'idle'),
        outcome: T?.outcome || '', queue: g.queue.length, holds: !!g.gifts.holdsGate?.() });
    }
  });
  await sleep(200);
}
const log = await P.evaluate(() => window.__ittLog);
const stats = await P.evaluate(() => ({ sound: window.__overlay.game.sound.stats, dropped: window.__overlay.game.narrator.queue.dropped, thanksDropped: window.__overlay.game.narrator.thanks?.dropped }));
await browser.close(); ws.close(); srv.kill();

// ── analysis ──
const rel = (t) => (t - t0).toFixed(2).padStart(6);
const lines = [];
const voiceIv = []; let open = null;
for (const e of log) {
  if (e.type === 'voice-on') open = e;
  if (e.type === 'voice-off' && open) { voiceIv.push({ a: open.t, b: e.t, text: open.text, who: open.who }); open = null; }
}
if (open) voiceIv.push({ a: open.t, b: Infinity, text: open.text, who: open.who });
const fails = [];
const overlaps = log.filter((e) => e.type === 'voice-OVERLAP');
if (overlaps.length) fails.push(`${overlaps.length} overlapping voice(s)`);
for (let i = 1; i < voiceIv.length; i++) if (voiceIv[i].a < voiceIv[i - 1].b - 0.01) fails.push(`voice overlap at ${rel(voiceIv[i].a)}`);
const during = (t) => voiceIv.find((v) => t > v.a + 0.05 && t < v.b - 0.05);
const stingers = log.filter((e) => e.type === 'sfx' && (e.name === 'stamp' || e.name === 'huss'));
for (const s of stingers) { const v = during(s.t); if (v) fails.push(`${s.name} at ${rel(s.t)} landed on a voice ("${v.text.slice(0, 40)}")`); }
const huss = log.filter((e) => e.type === 'sfx' && e.name === 'huss');
for (let i = 1; i < huss.length; i++) if (huss[i].t - huss[i - 1].t < 19.9) fails.push(`HUSS ${(huss[i].t - huss[i - 1].t).toFixed(1)} s after the last one`);
const thanks = voiceIv.filter((v) => /^Thanks for the gift/.test(v.text));
for (const th of thanks) if (/rose|rosa|galaxy|money|gun|sunglasses|heart/i.test(th.text)) fails.push(`thanks names the gift: "${th.text}"`);
const longRead = voiceIv.find((v) => v.text.includes('song about pigeons') && v.text.includes('okay so my grandma'));
if (!longRead) fails.push('the 150+ character comment was not read in full');
if (log.some((e) => e.type === 'speech-start' && /now at the gate|is coming in|Access denied!?$/.test(e.text) && !/^In this town|^Ina dis town/.test(e.text))) fails.push('a separate call-out was spoken');
if (!/DEMO/.test(badge)) fails.push('DEMO badge not visible');
if (errors.length) fails.push(...errors.map((e) => 'browser: ' + e));

const sfxCount = {}; for (const e of log) if (e.type === 'sfx') sfxCount[e.name] = (sfxCount[e.name] || 0) + 1;
const skipCount = {}; for (const e of log) if (e.type === 'sfx-skip') skipCount[e.why.replace(/:.*/, '')] = (skipCount[e.why.replace(/:.*/, '')] || 0) + 1;
const muted = log.filter((e) => e.type === 'speech-muted');
lines.push(`In This Town LIVE — sound timeline (${SEC} s demo, real server, builtin Gus, browser voices stand-in)`);
lines.push(`generated ${new Date().toISOString()} · node test/sound_timeline.mjs`);
lines.push('');
lines.push('SUMMARY');
lines.push(`  voice lines spoken ........ ${voiceIv.length} (thanks: ${thanks.length}; max one at a time: ${overlaps.length ? 'NO' : 'yes'})`);
lines.push(`  lines muted by tts.speak .. ${muted.length} (${[...new Set(muted.map((m) => m.kind))].join(', ') || '-'})`);
lines.push(`  lines dropped under load .. ${log.filter((e) => e.type === 'speech-drop').length} (thanks dropped while busy: ${stats.thanksDropped ?? 0})`);
lines.push(`  sound effects played ...... ${Object.entries(sfxCount).map(([k, v]) => `${k}×${v}`).join(' ') || '-'}`);
lines.push(`  effects held back ......... ${Object.entries(skipCount).map(([k, v]) => `${k}×${v}`).join(' ') || '-'}`);
lines.push(`  HUSS ...................... ${huss.length} (gaps: ${huss.slice(1).map((h, i) => (h.t - huss[i].t).toFixed(1) + ' s').join(', ') || '-'})`);
lines.push(`  stamp / HUSS on a voice ... ${stingers.filter((s) => during(s.t)).length}`);
lines.push(`  long comment read in full . ${longRead ? 'yes (' + longRead.text.length + ' chars)' : 'NO'}`);
lines.push(`  DEMO badge ................ ${badge || 'missing'}`);
lines.push(`  CHECKS .................... ${fails.length ? 'FAILED' : 'all passed'}`);
for (const f of fails) lines.push(`    ✘ ${f}`);
lines.push('');
lines.push('TIMELINE (seconds from page ready; VOICE = what is audible, speech-* = the queue, sfx = an effect that played)');
for (const e of log) {
  if (e.t < t0 - 0.5) continue;
  let s;
  switch (e.type) {
    case 'voice-on': s = `VOICE ▶ [${e.who.replace(/ - .*| Online.*/, '') || 'default'} r${Number(e.rate).toFixed(2)} p${Number(e.pitch).toFixed(2)}] "${e.text}"`; break;
    case 'voice-off': s = `VOICE ■ (${e.why})`; break;
    case 'voice-OVERLAP': s = `!!! VOICE OVERLAP "${e.text}" over "${e.over}"`; break;
    case 'speech-start': case 'speech-end': case 'speech-idle': continue;
    case 'speech-drop': s = `speech dropped (${e.voice || ''}) "${e.text || ''}"`; break;
    case 'speech-muted': s = `speech muted [${e.kind}] "${e.text}"`; break;
    case 'sfx': s = `sfx  ${e.name}${e.ducked ? ' (ducked under voice)' : ''}`; break;
    case 'sfx-wait': s = `sfx  ${e.name} waits for the voice to finish`; break;
    case 'sfx-skip': s = `sfx  ${e.name} skipped (${e.why})`; break;
    case 'moment': s = `MOMENT ${e.name} (up to ${e.sec} s: only its own sound)`; break;
    case 'moment-end': s = `MOMENT ${e.name} over`; break;
    case 'signature': s = `sfx  ★ ${e.name} (the moment's one sound)`; break;
    case 'duck-on': case 'duck-off': s = e.type; break;
    case 'gate': s = `— gate: ${e.who ? e.who + ' · ' + e.phase + (e.outcome ? ' · ' + e.outcome : '') : e.phase + ' (' + e.queue + ' waiting' + (e.holds ? ', a gift effect holds the gate' : '') + ')'}`; break;
    default: s = `${e.type} ${JSON.stringify(e)}`;
  }
  lines.push(`${rel(e.t)}  ${s}`);
}
fs.writeFileSync(OUT, lines.join('\n') + '\n');
console.log(lines.slice(0, 16).join('\n'));
console.log(`\nsaved ${OUT}`);
process.exit(fails.length ? 1 : 0);

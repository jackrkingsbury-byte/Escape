// Developer tool: a ~60 s demo run through the REAL server with every speech line and sound effect logged
// (window.__ittAudioHook, see audio.js audioLog) and checked: no two voices at once, no stamp / HUSS on top of a voice,
// at most one HUSS per hussEvery seconds, gift thanks never name the gift, long comments read in full.
//
//   node test/sound_timeline.mjs [outFile] [--sec=60] [--narrator=browser|windows|neural]
//        (default docs/screens/polish/sound_timeline.txt; windows → sound_timeline_windows.txt; neural →
//        sound_timeline_neural.txt)
//
// Headless Chromium has no speech voices, so a stand-in speechSynthesis "speaks" each line for as long as reading it
// would take (Narrator.estimate / rate), fires 'start' and word 'boundary' events like a real voice, and logs when the
// voice really starts and stops. --narrator=windows: the overlay's ?narrator=windows path — GET /tts and /tts/voices
// are answered by a stand-in (a silent WAV as long as the line, made after a 350 ms "PowerShell" delay) and played
// through WebAudio exactly like the real server's clips. Also measured: caption start vs voice start (must be under
// 150 ms), caption end vs voice end, no sound effect over any voice, the stamp right after Gus, the town sting → Gus
// gap. --narrator=neural: NO stand-in at all — the real server makes every line with the real neural voice
// (tts/voice_server.py; needs `npm run setup-voice`) and the page opens with ?narrator=windows like the LIVE Studio
// link. Extra checks: every voice is the neural one, and Gus's answer is ready (prefetched during the walk-up) before
// his turn to speak. Exit code 1 on a failed check (2 = the neural voice is not installed here).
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
const NARR = { windows: 'windows', neural: 'neural' }[(args.find((a) => a.startsWith('--narrator=')) || '--narrator=browser').slice(11)] || 'browser';
const SERVER = NARR !== 'browser';      // the voice comes from the server's /tts (stand-in or the real neural voice)
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) || path.join(LIVE, 'docs', 'screens', 'polish', NARR === 'browser' ? 'sound_timeline.txt' : `sound_timeline_${NARR}.txt`));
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
  ai: { provider: 'builtin' }, judge: 'ai', timings: { firstCallDelay: 1 },
  tts: { enabled: true, engine: NARR === 'neural' ? 'auto' : NARR, neural: { enabled: NARR === 'neural' } } }));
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
      const dur = (0.6 + u.text.length * 0.062) / Math.max(0.5, u.rate || 1);
      timer = setTimeout(() => end('done'), dur * 1000);
      // like a real voice: 'start' right away, then a 'boundary' at every word
      setTimeout(() => { if (cur === u) u.onstart?.({}); }, 0);
      const re = /\S+/g; let m;
      while ((m = re.exec(u.text))) { const ci = m.index; setTimeout(() => { if (cur === u) u.onboundary?.({ name: 'word', charIndex: ci }); }, (0.3 + ci * 0.062 / Math.max(0.5, u.rate || 1)) * 1000); }
    },
  };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = Utter;
});
// ?narrator=windows: the server's System.Speech is not here (Linux), so /tts answers with a silent WAV as long as the line
const ttsReqs = [];
if (NARR === 'windows') {
  const wav = (sec) => {
    const rate = 16000, n = Math.max(1, Math.round(sec * rate)), b = Buffer.alloc(44 + n * 2);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16);
    b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32);
    b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
    return b;
  };
  await P.route('**/tts/voices*', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ voices: [
    { name: 'Microsoft David Desktop' }, { name: 'Microsoft Zira Desktop' }, { name: 'Microsoft Hazel Desktop' }, { name: 'Microsoft Mark' }] }) }));
  await P.route(/\/tts\?/, async (r) => {
    const u = new URL(r.request().url()), text = u.searchParams.get('text') || '', rate = Number(u.searchParams.get('rate')) || 1;
    ttsReqs.push({ t: Date.now(), voice: u.searchParams.get('voice') || '', rate, text: text.slice(0, 50) });
    await sleep(350);
    r.fulfill({ contentType: 'audio/wav', body: wav((0.6 + text.length * 0.062) / Math.max(0.5, rate)) });
  });
}
// neural: wait until the real voice has loaded (the server log says "Voice: neural voice ready")
let voiceLine = '';
if (NARR === 'neural') {
  let st = null;
  for (let i = 0; i < 600; i++) { st = (await (await fetch(`http://127.0.0.1:${PORT}/status.json`)).json()).voiceStats; if (st && st.state !== 'starting') break; await sleep(100); }
  if (!st || st.state !== 'ready') { console.log(`the neural voice is not ready here (${st?.state}: ${st?.error || 'run npm run setup-voice'}) — nothing checked`); ws.close(); srv.kill(); process.exit(2); }
  voiceLine = (slog.match(/Voice: [^\n]*/g) || []).pop() || '';
}
await P.goto(`http://127.0.0.1:${PORT}/${SERVER ? '?narrator=windows' : ''}`);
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
// what is AUDIBLE, from the narrator's own log (both engines): voice-start (audio really starts) → voice-end
const audIv = []; let aOpen = null; let audOverlap = 0;
for (const e of log) {
  if (e.type === 'voice-start') { if (aOpen) audOverlap++; aOpen = e; }
  if (e.type === 'voice-end' && aOpen) { audIv.push({ a: aOpen.t, b: e.t, text: aOpen.text, who: aOpen.voice, fetchMs: aOpen.fetchMs }); aOpen = null; }
}
if (aOpen) audIv.push({ a: aOpen.t, b: Infinity, text: aOpen.text, who: aOpen.voice });
if (SERVER) voiceIv.splice(0, voiceIv.length, ...audIv);
const fails = [];
if (audOverlap) fails.push(`${audOverlap} audible voice overlap(s)`);
// caption ↔ audio sync: each caption starts with its voice (< 150 ms) and ends with it
const capStarts = log.filter((e) => e.type === 'caption-start'), capEnds = log.filter((e) => e.type === 'caption-end');
const vStarts = log.filter((e) => e.type === 'voice-start'), vEnds = log.filter((e) => e.type === 'voice-end');
const nearest = (arr, t) => arr.reduce((b, x) => (Math.abs(x.t - t) < Math.abs((b?.t ?? Infinity) - t) ? x : b), null);
const capOff = capStarts.map((c) => { const v = nearest(vStarts, c.t); return v ? (c.t - v.t) * 1000 : Infinity; });
const capEndOff = capEnds.map((c) => { const v = nearest(vEnds, c.t); return v ? (c.t - v.t) * 1000 : Infinity; });
const maxAbs = (a) => (a.length ? Math.max(...a.map(Math.abs)) : 0);
if (!capStarts.length) fails.push('no caption followed a voice');
if (maxAbs(capOff) >= 150) fails.push(`caption start ${Math.round(maxAbs(capOff))} ms away from its voice (limit 150)`);
// no sound effect at all on top of a voice (moments' own signature sounds included)
const sfxOnVoice = log.filter((e) => e.type === 'sfx' && e.name !== 'townSting' && audIv.some((v) => e.t > v.a + 0.05 && e.t < v.b - 0.05));
for (const e of sfxOnVoice) fails.push(`sfx ${e.name} at ${rel(e.t)} played over a voice`);
// the stamp right after Gus finishes; the town sting → Gus's voice
const gusEnds = audIv.filter((v) => v.who === 'gus').map((v) => v.b);
const stampGaps = log.filter((e) => e.type === 'sfx' && e.name === 'stamp').map((e) => { const g = gusEnds.filter((b) => b <= e.t + 0.05).pop(); return g == null ? null : e.t - g; }).filter((x) => x != null && x < 5);
const stingEnds = log.filter((e) => e.type === 'sfx-end' && e.name === 'townSting');
const stingGaps = stingEnds.map((e) => { const v = audIv.find((x) => x.a >= e.t - 0.01); return v ? v.a - e.t : null; }).filter((x) => x != null && x < 3);
const fetchMs = audIv.map((v) => v.fetchMs).filter((x) => Number.isFinite(x));
const overlaps = log.filter((e) => e.type === 'voice-OVERLAP');
if (overlaps.length) fails.push(`${overlaps.length} overlapping voice(s)`);
for (let i = 1; i < voiceIv.length; i++) if (voiceIv[i].a < voiceIv[i - 1].b - 0.01) fails.push(`voice overlap at ${rel(voiceIv[i].a)}`);
const during = (t) => voiceIv.find((v) => t > v.a + 0.05 && t < v.b - 0.05);
const stingers = log.filter((e) => e.type === 'sfx' && (e.name === 'stamp' || e.name === 'huss'));
for (const s of stingers) { const v = during(s.t); if (v) fails.push(`${s.name} at ${rel(s.t)} landed on a voice ("${v.text.slice(0, 40)}")`); }
const huss = log.filter((e) => e.type === 'sfx' && e.name === 'huss');
for (let i = 1; i < huss.length; i++) if (huss[i].t - huss[i - 1].t < 19.9) fails.push(`HUSS ${(huss[i].t - huss[i - 1].t).toFixed(1)} s after the last one`);
const thanks = (SERVER ? log.filter((e) => e.type === 'speech-start').map((e) => ({ text: e.text || '' })) : voiceIv).filter((v) => /^Thank you for the gift/.test(v.text));
for (const th of thanks) if (!/^Thank you for the gifts?, .+!$/.test(th.text)) fails.push(`thanks text is not "Thank you for the gift, <name>!": "${th.text}"`);
for (const th of thanks) if (/rose|rosa|galaxy|money|gun|sunglasses|heart/i.test(th.text)) fails.push(`thanks names the gift: "${th.text}"`);
const longRead = log.filter((e) => e.type === 'speech-start' || e.type === 'voice-on').map((e) => ({ text: e.text || '' })).find((v) => v.text.includes('song about pigeons') && v.text.includes('okay so my grandma'));
if (!longRead) fails.push('the 150+ character comment was not read in full');
if (log.some((e) => e.type === 'speech-start' && /now at the gate|is coming in|Access denied!?$/.test(e.text) && !/^In this town|^Ina dis town/.test(e.text))) fails.push('a separate call-out was spoken');
if (!/DEMO/.test(badge)) fails.push('DEMO badge not visible');
if (errors.length) fails.push(...errors.map((e) => 'browser: ' + e));

// neural: every line in the ONE neural voice, and Gus's answer made BEFORE his turn to speak (prefetched while the
// viewer walks up / their comment is read), so he never waits for the voice
const ready = log.filter((e) => e.type === 'tts-ready');
const gusPre = [];
if (NARR === 'neural') {
  const nonNeural = vStarts.filter((e) => e.engine !== 'neural');
  if (!vStarts.length) fails.push('no line was played in the neural voice');
  if (nonNeural.length) fails.push(`${nonNeural.length} line(s) not in the neural voice (${[...new Set(nonNeural.map((e) => e.engine))].join(', ')})`);
  // his gate answers ("In this town…"); a blurt at a quiet moment is made first and said when ready (gatekeeper.js)
  for (const v of vStarts.filter((e) => e.voice === 'gus' && /^(In this town|Ina dis town)/i.test(e.text))) {
    const asked = log.filter((e) => e.type === 'speech-start' && (e.text || '').startsWith(v.text) && e.t <= v.t + 0.001).pop();
    const made = ready.find((r) => r.text === v.text && r.t <= v.t + 0.001);
    const lead = made && asked ? asked.t - made.t : null;      // > 0: the clip was there before Gus's turn came
    const early = made && asked ? asked.t - (made.t - made.ms / 1000) : null;    // asked for this long before his turn
    gusPre.push({ text: v.text, lead, early, wait: v.fetchMs });
    // prefetched = asked for before his turn (during the walk-up); on time = he waits at most 250 ms for it
    if (early == null || early <= 0) fails.push(`Gus's line was not prefetched before his turn: "${v.text}"`);
    else if (!(v.fetchMs <= 250)) fails.push(`Gus waited ${v.fetchMs} ms for his line: "${v.text}"`);
  }
  if (!gusPre.length) fails.push('Gus never spoke');
}
const sfxCount = {}; for (const e of log) if (e.type === 'sfx') sfxCount[e.name] = (sfxCount[e.name] || 0) + 1;
const skipCount = {}; for (const e of log) if (e.type === 'sfx-skip') skipCount[e.why.replace(/:.*/, '')] = (skipCount[e.why.replace(/:.*/, '')] || 0) + 1;
const muted = log.filter((e) => e.type === 'speech-muted');
lines.push(`In This Town LIVE — sound timeline (${SEC} s demo, real server, builtin Gus, ${{ windows: '?narrator=windows path: /tts WAV stand-in played through WebAudio', neural: '?narrator=windows → the REAL neural voice (server /tts, Kokoro + youthify) played through WebAudio', browser: 'browser voices stand-in' }[NARR]})`);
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
const st = (a) => (a.length ? `avg ${Math.round(a.reduce((x, y) => x + y, 0) / a.length)} ms, max |${Math.round(maxAbs(a))}| ms (n=${a.length})` : '-');
lines.push(`  caption start vs voice .... ${st(capOff)}  (limit 150 ms)`);
lines.push(`  caption end vs voice end .. ${st(capEndOff)}`);
lines.push(`  sfx over a voice .......... ${sfxOnVoice.length}`);
lines.push(`  stamp after Gus ends ...... ${stampGaps.length ? stampGaps.map((x) => (x * 1000).toFixed(0) + ' ms').join(', ') : '-'}`);
lines.push(`  town sting → Gus voice .... ${stingGaps.length ? stingGaps.map((x) => (x * 1000).toFixed(0) + ' ms').join(', ') : '- (no sting this run)'}  (target 120 ms)`);
if (NARR === 'windows') {
  lines.push(`  /tts requests ............. ${ttsReqs.length} (voices: ${[...new Set(ttsReqs.map((r) => (r.voice || 'default') + ' r' + r.rate))].join(' · ')})`);
  lines.push(`  WAV ready when said ....... ${fetchMs.length ? `fetch→play avg ${Math.round(fetchMs.reduce((x, y) => x + y, 0) / fetchMs.length)} ms, max ${Math.max(...fetchMs)} ms (prefetched lines ≈ 0; a cold /tts takes 350 ms here)` : '-'}`);
}
if (NARR === 'neural') {
  const made = ready.filter((r) => !r.cached), avg = (x) => (x.length ? Math.round(x.reduce((p, q) => p + q, 0) / x.length) : 0);
  lines.push(`  server voice .............. ${voiceLine.replace(/^Voice: /, '') || '-'}`);
  lines.push(`  engines heard ............. ${[...new Set(vStarts.map((e) => e.engine))].join(', ') || '-'} (${vStarts.length} lines)`);
  lines.push(`  clips made (request→ready)  ${made.length ? `avg ${avg(made.map((r) => r.ms))} ms, max ${Math.max(...made.map((r) => r.ms))} ms (n=${made.length}; ${ready.length - made.length} from the disk cache)` : '-'}`);
  lines.push(`  wait when a line is said .. ${fetchMs.length ? `avg ${avg(fetchMs)} ms, max ${Math.max(...fetchMs)} ms (0 = prefetched)` : '-'}`);
  lines.push(`  Gus's answers (prefetch) .. ${gusPre.length ? gusPre.map((g) => (g.early == null ? 'NOT prefetched' : `asked ${g.early.toFixed(1)} s before his turn, ${g.lead >= 0 ? `ready ${g.lead.toFixed(1)} s early` : `ready ${(-g.lead * 1000).toFixed(0)} ms late`}, waited ${g.wait} ms`)).join(' · ') : '-'}`);
}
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
    case 'voice-start': if (!SERVER) continue; s = `VOICE ▶ [${e.voice} ${e.engine} ${e.dur} s, fetch ${e.fetchMs} ms] "${e.text}"`; break;
    case 'voice-end': if (!SERVER) continue; s = `VOICE ■ ${e.voice}`; break;
    case 'tts-ready': s = `clip ready [${e.voice} ${e.engine}${e.cached ? ', from the disk cache' : ''}, ${e.ms} ms after it was asked for] "${e.text}"`; break;
    case 'caption-start': s = `caption ▶ ${e.who} "${e.text}"`; break;
    case 'caption-end': s = `caption ■ ${e.who}`; break;
    case 'sfx-end': s = `sfx  ${e.name} ends`; break;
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

// The ONE neural voice (tts/neural.js + server /tts + the overlay's Narrator), with the Python worker MOCKED:
// engine choice, fallback reasons, same voice for every line, cache keys, crash / restart.
// The real worker is covered by test/neural_smoke.test.mjs (skipped when Python or the model files are missing).
//
//   node --test test/neural_voice.test.mjs        (also part of `npm test`)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NeuralVoice, chooseEngine, describeVoice, cacheKey, findModels, findPython, findPiper, pickBackend, piperPitch, clampSpeed, wavSeconds, VOICE_RECIPE, NEURAL_DEFAULTS } from '../tts/neural.js';
import { applyConfig } from '../public/game/config.js';

/** the overlay's config for a page URL query (config.js reads location.search) */
function cfgFor(search) {
  const keep = globalThis.location;
  globalThis.location = { search: '?' + search };
  try { return applyConfig({}); } finally { globalThis.location = keep; }
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-neural-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** a tiny valid 16-bit mono WAV of `sec` seconds at 24 kHz */
function wav(sec = 0.5) {
  const n = Math.round(sec * 24000), b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(24000, 24); b.writeUInt32LE(48000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  return b;
}

/** a fake `spawn`: a worker that answers like tts/voice_server.py (ready, then one reply per request) */
function fakeSpawn({ mode = 'ok', delay = 5, rtf = 0.3, delayFor = null } = {}) {
  const calls = [];
  const spawn = (cmd, args, opts) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.pid = undefined; p.requests = [];
    p.kill = () => setImmediate(() => p.emit('exit', null));
    p.stdin = {
      write(s) {
        for (const line of String(s).split('\n').filter(Boolean)) {
          const m = JSON.parse(line);
          if (m.cmd === 'warm') { p.warmed = (p.warmed || []).concat(m.text); setTimeout(() => p.stdout.emit('data', JSON.stringify({ id: m.id, ok: true, warm: true, ms: 1 }) + '\n'), delay); continue; }
          if (m.cmd) continue;
          p.requests.push(m);
          setTimeout(() => {
            fs.writeFileSync(m.out, wav(0.5));
            p.stdout.emit('data', JSON.stringify({ id: m.id, ok: true, out: m.out, dur: 0.5, ms: 42 }) + '\n');
          }, delayFor ? delayFor(m.text) : delay);
        }
        return true;
      },
    };
    calls.push({ cmd, args, opts, p });
    setTimeout(() => {
      if (mode === 'enoent') { const e = new Error('spawn python3 ENOENT'); e.code = 'ENOENT'; p.emit('error', e); return; }
      if (mode === 'fatal') { p.stdout.emit('data', '{"type":"fatal","error":"missing Python package (No module named \'pyworld\'). Run: npm run setup-voice"}\n'); p.emit('exit', 2); return; }
      if (mode === 'die') { p.stderr.emit('data', 'Traceback...\nMemoryError\n'); p.emit('exit', 1); return; }
      p.stdout.emit('data', JSON.stringify({ type: 'ready', model: 'kokoro-v1.0.onnx', voice: 'am_fenrir', threads: 2, rtf, loadMs: 900, warmMs: 400 }) + '\n');
    }, delay);
    return p;
  };
  spawn.calls = calls;
  return spawn;
}
const MODELS = { model: '/m/kokoro-v1.0.onnx', voices: '/m/voices-v1.0.bin', kind: 'full' };
const PY = { cmd: 'python3', args: [], from: 'path' };
const NOPIPER = { model: null };                  // tests don't depend on whether this PC has the free voice installed
const make = (spawn, extra = {}) => new NeuralVoice({ cfg: { ...extra }, spawn, cacheDir: fs.mkdtempSync(path.join(tmp, 'c')), find: { models: MODELS, python: PY, piper: NOPIPER }, ...(extra.opts || {}) });

// ── engine choice ────────────────────────────────────────────────────────────────────────────────────────────────
test('engine: the neural voice whenever it is ready; else Windows voices on Windows, else the browser voices', () => {
  assert.equal(chooseEngine({ neural: 'ready', platform: 'win32' }), 'neural');
  assert.equal(chooseEngine({ neural: 'ready', platform: 'linux' }), 'neural');
  assert.equal(chooseEngine({ want: 'sapi', neural: 'ready', platform: 'win32' }), 'windows', '?engine=sapi asks for Windows voices');
  for (const st of ['off', 'starting', 'failed', 'disabled']) {
    assert.equal(chooseEngine({ neural: st, platform: 'win32' }), 'windows', st);
    assert.equal(chooseEngine({ neural: st, platform: 'linux' }), 'none', st);
  }
});

test('health line: says which voice is active and why it fell back', () => {
  assert.match(describeVoice({ state: 'ready', model: 'kokoro-v1.0.onnx', threads: 2, rtf: 0.31 }), /^neural voice ready \(am_fenrir \+ youthify, kokoro-v1\.0\.onnx, 2 threads, ~0\.31x real time\)$/);
  assert.match(describeVoice({ state: 'starting' }), /^neural voice loading/);
  assert.equal(describeVoice({ state: 'failed', reason: 'Python was not found' }, 'win32'), 'fallback: windows voices because Python was not found');
  assert.equal(describeVoice({ state: 'disabled', reason: 'tts.neural.enabled is false' }, 'linux'), 'fallback: browser voices because tts.neural.enabled is false');
});

// ── finding things ───────────────────────────────────────────────────────────────────────────────────────────────
test('model files: live/tts/models first, then ../models; the fast full model before the small int8 one', () => {
  const live = path.join(ROOT, 'tts', 'models'), repo = path.resolve(ROOT, '..', 'models');
  const has = (set) => ({ exists: (f) => set.includes(f) });
  let m = findModels({}, has([path.join(repo, 'voices-v1.0.bin'), path.join(repo, 'kokoro-v1.0.int8.onnx')]));
  assert.equal(m.model, path.join(repo, 'kokoro-v1.0.int8.onnx'), 'the repo models folder is used when live/tts/models is empty');
  m = findModels({}, has([path.join(repo, 'voices-v1.0.bin'), path.join(repo, 'kokoro-v1.0.int8.onnx'), path.join(live, 'kokoro-v1.0.onnx')]));
  assert.equal(m.model, path.join(live, 'kokoro-v1.0.onnx'), 'auto = the full model when it exists anywhere');
  m = findModels({ model: 'int8' }, has([path.join(repo, 'voices-v1.0.bin'), path.join(repo, 'kokoro-v1.0.int8.onnx'), path.join(live, 'kokoro-v1.0.onnx')]));
  assert.equal(m.kind, 'int8', 'tts.neural.model = "int8" forces the small model');
  m = findModels({}, has([path.join(live, 'kokoro-v1.0.onnx')]));
  assert.equal(m.model, null, 'no voices file = not installed');
});

test('python: config, then live/tts/.venv, then python on PATH', () => {
  assert.equal(findPython({ python: 'C:/Py/python.exe' }).from, 'config');
  const venvWin = path.join(ROOT, 'tts', '.venv', 'Scripts', 'python.exe');
  assert.deepEqual(findPython({}, { exists: (f) => f === venvWin, platform: 'win32' }), { cmd: venvWin, args: [], from: 'venv' });
  assert.equal(findPython({}, { exists: () => false, platform: 'win32' }).cmd, 'python');
  assert.equal(findPython({}, { exists: () => false, platform: 'linux' }).cmd, 'python3');
});

// ── cache keys / same voice ──────────────────────────────────────────────────────────────────────────────────────
test('cache key: changes with the text, speed, model and pitch tracker — never with who says it', () => {
  const k = (t, o) => cacheKey(t, { model: '/a/kokoro-v1.0.onnx', ...o });
  assert.equal(k('Hello there'), k('Hello there'));
  assert.notEqual(k('Hello there'), k('Hello there!'));
  assert.notEqual(k('Hi', { speed: 1 }), k('Hi', { speed: 1.04 }));
  assert.notEqual(k('Hi'), cacheKey('Hi', { model: '/a/kokoro-v1.0.int8.onnx' }));
  assert.notEqual(k('Hi'), k('Hi', { f0: 'dio' }));
  assert.equal(k('Hi', { speed: 1.5 }), k('Hi', { speed: 1.05 }), 'speed is clamped to ±5 % (the same voice)');
  assert.equal(cacheKey('Hi', { model: '/x/kokoro-v1.0.onnx' }), cacheKey('Hi', { model: '/y/kokoro-v1.0.onnx' }), 'only the model file name counts');
  assert.deepEqual([clampSpeed(0.5), clampSpeed(2), clampSpeed('x')], [0.95, 1.05, 1]);
  assert.equal(wavSeconds(44 + 48000), 1);
});

test('the worker IS the videos\' narrator recipe: am_fenrir, speed 1.05, en-us, youthify(1.45, 1.12, 1.1)', () => {
  const py = fs.readFileSync(path.join(ROOT, 'tts', 'voice_server.py'), 'utf8');
  assert.match(py, /VOICE = 'am_fenrir'/);
  assert.match(py, /BASE_SPEED = 1\.05/);
  assert.match(py, /YOUTH = \(1\.45, 1\.12, 1\.1\)/);
  assert.match(py, /lang='en-us'|LANG = 'en-us'/);
  assert.doesNotMatch(py, /^\s*(from|import)\s+\S*(audio|youth)|sys\.path\.(insert|append)/m, 'youthify is copied in, not imported from ../audio');
  assert.deepEqual(VOICE_RECIPE, { voice: 'am_fenrir', speed: 1.05, lang: 'en-us', youth: [1.45, 1.12, 1.1], sr: 24000 });
  assert.deepEqual([NEURAL_DEFAULTS.readerSpeed, NEURAL_DEFAULTS.gusSpeed], [1, 1], 'reader and Gus: the exact same voice by default');
});

// ── the worker life cycle (mocked) ───────────────────────────────────────────────────────────────────────────────
test('worker: starts, renders a line to a WAV, the second time it comes from the disk cache at once', async () => {
  const spawn = fakeSpawn();
  const nv = make(spawn);
  const statuses = []; nv.on('status', (s) => statuses.push(s.state));
  nv.start();
  assert.equal(nv.state, 'starting');
  assert.equal(await nv.whenSettled(2000), 'ready');
  assert.deepEqual(statuses, ['ready']);
  const { args } = spawn.calls[0];
  assert.ok(args.includes('--model') && args.includes(MODELS.model) && args.includes('--voices'), args.join(' '));
  const a = await nv.render('In this town, we wait our turn.');
  assert.equal(a.cached, false); assert.ok(fs.existsSync(a.file)); assert.equal(a.dur, 0.5);
  const b = await nv.render('In this town, we wait our turn.');
  assert.equal(b.cached, true); assert.equal(b.file, a.file);
  assert.equal(spawn.calls[0].p.requests.length, 1, 'one render, then the cache');
  assert.equal(nv.status().cacheHits, 1);
  nv.stop();
});

test('worker: a prefetch and the real request share ONE render; lines are made one at a time, in order', async () => {
  const spawn = fakeSpawn({ delay: 20 });
  const nv = make(spawn).start();
  await nv.whenSettled(2000);
  const [x, y, z] = await Promise.all([nv.render('Comment line'), nv.render('Comment line'), nv.render('Gus answer line', { speed: 1.02 })]);
  assert.equal(x.file, y.file);
  const reqs = spawn.calls[0].p.requests;
  assert.deepEqual(reqs.map((r) => r.text), ['Comment line', 'Gus answer line']);
  assert.deepEqual(reqs.map((r) => r.speed), [1, 1.02]);
  assert.notEqual(z.file, x.file);
  nv.stop();
});

test('worker: a line to be said NOW goes ahead of the prefetches waiting (never ahead of the one being made)', async () => {
  const spawn = fakeSpawn({ delay: 20 });
  const nv = make(spawn).start();
  await nv.whenSettled(2000);
  const all = [nv.render('Comment being made'), nv.render('Gus prefetch'), nv.render('Next in line prefetch'),
    nv.render('Thank you for the gift, Ava!', { urgent: true })];
  // a prefetched line that is now wanted moves up too (and is still made only once)
  const later = nv.render('Next in line prefetch', { urgent: true });
  await Promise.all([...all, later]);
  assert.deepEqual(spawn.calls[0].p.requests.map((r) => r.text),
    ['Comment being made', 'Thank you for the gift, Ava!', 'Next in line prefetch', 'Gus prefetch']);
  nv.stop();
});

test('fallback: no model files → failed with "run npm run setup-voice" (worker never spawned)', () => {
  let spawned = 0;
  const nv = new NeuralVoice({ spawn: () => { spawned++; }, cacheDir: path.join(tmp, 'x'), find: { models: { model: null, voices: null }, piper: NOPIPER } });
  nv.start();
  assert.equal(nv.state, 'failed'); assert.equal(spawned, 0);
  assert.match(nv.reason, /not installed \(run: npm run setup-voice\)/);
  assert.match(describeVoice(nv.status(), 'win32'), /^neural voice not working because the voice model files are not installed.*never another voice\)$/);
  assert.match(describeVoice({ ...nv.status(), oneVoice: undefined }, 'win32'), /^fallback: windows voices because the voice model files are not installed/, 'oneVoice false: the old fallback text');
});

test('fallback: Python missing (ENOENT) / a missing package (fatal) / a crash while loading → failed, with the reason', async () => {
  const a = make(fakeSpawn({ mode: 'enoent' })).start();
  assert.equal(await a.whenSettled(2000), 'failed');
  assert.match(a.reason, /^Python was not found \(install Python 3, then run: npm run setup-voice\)/);
  const b = make(fakeSpawn({ mode: 'fatal' })).start();
  assert.equal(await b.whenSettled(2000), 'failed');
  assert.match(b.reason, /missing Python package .*npm run setup-voice/);
  const c = make(fakeSpawn({ mode: 'die' })).start();
  assert.equal(await c.whenSettled(2000), 'failed');
  assert.match(c.reason, /stopped while loading \(exit 1: MemoryError\)/);
  await assert.rejects(c.render('hello'), /stopped while loading/, 'a line asked meanwhile is refused (the server falls back)');
});

test('oneVoice false: a PC too slow to talk live (e.g. a 2-core Celeron at ~22x real time) → worker stopped, Windows voice used', async () => {
  const spawn = fakeSpawn({ rtf: 21.9 });
  const nv = make(spawn, { oneVoice: false }).start();
  assert.equal(await nv.whenSettled(2000), 'failed');
  assert.match(nv.reason, /too slow for the neural voice \(~21\.9x real time, needs under 1\.5x\)/);
  assert.match(describeVoice(nv.status(), 'win32'), /^fallback: windows voices because this PC is too slow/);
  await assert.rejects(nv.render('hello'), /too slow/, 'lines are refused at once, so the server uses the fallback voice');
  const ok = make(fakeSpawn({ rtf: 1.2 })).start();
  assert.equal(await ok.whenSettled(2000), 'ready', 'a PC that keeps up keeps the neural voice');
  ok.stop();
  const forced = make(fakeSpawn({ rtf: 21.9 }), { maxRtf: 0, oneVoice: false }).start();
  assert.equal(await forced.whenSettled(2000), 'ready', 'maxRtf 0 = never give up');
  forced.stop();
});

test('disabled in config: never starts', () => {
  const nv = new NeuralVoice({ cfg: { enabled: false }, spawn: () => assert.fail('spawned') });
  nv.start();
  assert.equal(nv.state, 'disabled');
  assert.match(describeVoice(nv.status(), 'win32'), /because tts\.neural\.enabled is false/);
});

test('crash after ready: the line in progress is refused (it falls back), the worker restarts and is ready again', async () => {
  const spawn = fakeSpawn({ delay: 50 });
  const warns = [];
  const nv = new NeuralVoice({ spawn, warn: (m) => warns.push(m), cacheDir: fs.mkdtempSync(path.join(tmp, 'r')), find: { models: MODELS, python: PY, piper: NOPIPER } }).start();
  await nv.whenSettled(2000);
  const line = nv.render('a line that will be cut');
  spawn.calls[0].p.emit('exit', 139);
  await assert.rejects(line, /stopped/);
  assert.equal(nv.state, 'off'); assert.equal(nv.status().restarts, 1);
  assert.match(warns[0], /restarting it \(1\/3\)/);
  await sleep(1700);
  assert.equal(spawn.calls.length, 2, 'spawned again');
  assert.equal(await nv.whenSettled(2000), 'ready');
  assert.equal((await nv.render('after the restart')).cached, false);
  nv.stop();
});

test('a line that hangs is timed out and the worker restarted (never blocks the queue forever)', async () => {
  const spawn = (cmd, args) => {
    const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    p.stdin = { write() { return true; } };                 // never answers a request
    p.kill = () => setImmediate(() => p.emit('exit', null));
    setTimeout(() => p.stdout.emit('data', '{"type":"ready","model":"m","threads":1,"rtf":1}\n'), 5);
    void cmd; void args; return p;
  };
  const nv = new NeuralVoice({ cfg: { timeoutSec: 0.2 }, spawn, cacheDir: fs.mkdtempSync(path.join(tmp, 't')), find: { models: MODELS, python: PY, piper: NOPIPER } }).start();
  await nv.whenSettled(2000);
  const alive = setTimeout(() => {}, 3000);            // the worker's timers are unref'd (they never hold the server open)
  try { await assert.rejects(nv.render('stuck'), /took too long/); } finally { clearTimeout(alive); nv.stop(); }
});

// ── the server's /tts route ──────────────────────────────────────────────────────────────────────────────────────
process.env.ITT_TEST = '1';
const { __test: S } = await import('../server.js');
after(() => { try { S.demo.stop('test'); S.wss.close(); S.neural.stop(); } catch { /* fine */ } });
function fakeRes() {
  const chunks = [];
  const res = new Writable({ write(c, _e, cb) { chunks.push(c); cb(); } });
  res.headers = {}; res.code = 0;
  res.writeHead = (code, h) => { res.code = code; Object.assign(res.headers, h || {}); return res; };
  res.setHeader = (k, v) => { res.headers[k] = v; };
  const end = res.end.bind(res);
  res.end = (c, ...a) => { if (c) chunks.push(Buffer.from(c)); return end(...a); };
  res.done = new Promise((r) => res.on('finish', r));
  res.body = () => Buffer.concat(chunks);
  return res;
}

test('server /tts: the neural voice makes every line (reader, Gus, priority pass, thanks) with the SAME voice', async () => {
  const N = S.neural, saved = { state: N.state, render: N.render };
  const f = path.join(tmp, 'line.wav'); fs.writeFileSync(f, wav(1));
  const asked = [];
  N.state = 'ready';
  N.render = async (text, o) => { asked.push({ text, speed: o.speed }); return { file: f, dur: 1, cached: false, ms: 10 }; };
  try {
    for (const [text, speed] of [['viewer comment', '1.000'], ['In this town, nobody skips.', '1.000'], ['Ava! Skipped the line!', '1.000'], ['Thanks for the gift, Ava!', '1.000']]) {
      const res = fakeRes();
      await S.handleTts({ url: '/tts?' + new URLSearchParams({ text, speed, voice: 'Microsoft David Desktop', rate: '1.2' }), method: 'GET' }, res);
      await res.done;
      assert.equal(res.code, 200); assert.equal(res.headers['X-TTS-Engine'], 'neural'); assert.equal(res.body().length, 44 + 48000);
    }
    assert.deepEqual(asked.map((a) => a.text), ['viewer comment', 'In this town, nobody skips.', 'Ava! Skipped the line!', 'Thanks for the gift, Ava!']);
    assert.ok(asked.every((a) => a.speed === '1.000'), 'a Windows voice name / rate in the request does not change the neural voice');
    const st = S.voiceStatus();
    assert.equal(st.engine, 'neural');
  } finally { N.state = saved.state; N.render = saved.render; }
});

test('server /tts, oneVoice false: neural fails for a line → the fallback (Windows voices on Windows; 501 elsewhere: the overlay uses its browser voices)', async () => {
  const N = S.neural, saved = { state: N.state, render: N.render, one: N.cfg.oneVoice };
  N.state = 'ready'; N.render = async () => { throw new Error('the voice took too long'); }; N.cfg.oneVoice = false;
  try {
    if (process.platform === 'win32') return;
    const res = fakeRes();
    await S.handleTts({ url: '/tts?text=hello', method: 'GET' }, res);
    await res.done;
    assert.equal(res.code, 501);
    assert.match(res.body().toString(), /neural voice is not ready/);
  } finally { N.state = saved.state; N.render = saved.render; N.cfg.oneVoice = saved.one; }
});

test('server /tts, ONE VOICE ONLY (default): a busy / loading / failed voice → 503, never the Windows voice; a failed voice is tried again', async () => {
  const N = S.neural, saved = { state: N.state, render: N.render, reason: N.reason, start: N.start, revive: N.revive, whenSettled: N.whenSettled };
  assert.notEqual(N.cfg.oneVoice, false, 'on by default');
  const ask = async (q = 'text=hello') => { const res = fakeRes(); await S.handleTts({ url: '/tts?' + q, method: 'GET' }, res); await res.done; return { code: res.code, j: res.body().length ? JSON.parse(res.body().toString()) : {} }; };
  try {
    // a line the voice could not make in time (a busy PC)
    N.state = 'ready'; N.render = async () => { throw new Error('the voice took too long'); };
    let r = await ask();
    assert.equal(r.code, 503); assert.equal(r.j.oneVoice, true); assert.match(r.j.error, /busy/);
    // still loading: waits for it (here: at once), then 503 — not the Windows voice
    N.state = 'starting'; N.whenSettled = async () => 'starting';
    r = await ask();
    assert.equal(r.code, 503); assert.match(r.j.error, /still loading/);
    // failed (crashed too often): tried again, and this line is not given to another voice
    let revived = 0; N.state = 'failed'; N.reason = 'the voice worker crashed too often'; N.revive = () => { revived++; return false; };
    r = await ask();
    assert.equal(r.code, 503); assert.match(r.j.error, /not working: the voice worker crashed too often/); assert.equal(revived, 1);
    assert.equal(S.voiceStatus().engine, 'neural', 'the status names the ONE voice, not a fallback');
    // ?engine=sapi asks for the Windows voice by name: still allowed (the voice test page)
    if (process.platform !== 'win32') { r = await ask('text=hello&engine=sapi'); assert.equal(r.code, 501); }
  } finally { Object.assign(N, saved); }
});

test('one voice only: a slow line is given up but the worker keeps making it (no restart); a stuck one is restarted; endings warmed', async () => {
  // 'a slow line' takes 300 ms, the rest 10 ms; lines may take 0.1 s (timeoutSec), a stuck line 0.6 s (stuckSec)
  const spawn = fakeSpawn({ delay: 5, delayFor: (t) => (t === 'a slow line' ? 300 : 10) });
  const warns = [];
  const nv = make(spawn, { timeoutSec: 0.1, stuckSec: 0.6, warmLines: [], opts: { warn: (m) => warns.push(m) } }).start();
  assert.equal(await nv.whenSettled(2000), 'ready');
  await assert.rejects(nv.render('a slow line'), /took too long/, 'the line waited for is given up (the overlay shows it without a voice)');
  assert.match(warns.join('\n'), /skipping it — the worker keeps going/);
  const next = await nv.render('the next line');
  assert.equal(next.cached, false);
  assert.equal(spawn.calls.length, 1, 'never restarted for a slow line (a reload costs minutes on the laptop)');
  assert.ok(fs.existsSync(path.join(nv.cacheDir, cacheKey('a slow line', { speed: 1, model: MODELS.model, f0: nv.info?.f0 || nv.cfg.f0, voice: '' }) + '.wav'))
    || nv.renders >= 2, 'the slow line was still finished');
  nv.stop();
  // a worker that never answers: restarted after stuckSec
  const hang = (cmd, args) => {
    const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter();
    p.stdin = { write() { return true; } }; p.kill = () => setImmediate(() => p.emit('exit', null));
    setTimeout(() => p.stdout.emit('data', '{"type":"ready","model":"m","threads":1,"rtf":1}\n'), 5);
    void cmd; void args; hang.n = (hang.n || 0) + 1; return p;
  };
  const w2 = [];
  const st = new NeuralVoice({ cfg: { timeoutSec: 0.1, stuckSec: 0.3, warmLines: [] }, spawn: hang, warn: (m) => w2.push(m), cacheDir: fs.mkdtempSync(path.join(tmp, 'h')), find: { models: MODELS, python: PY, piper: NOPIPER } }).start();
  await st.whenSettled(2000);
  const alive = setTimeout(() => {}, 3000);
  try {
    await assert.rejects(st.render('stuck'), /took too long/);
    await sleep(450);
    assert.match(w2.join('\n'), /seems stuck; restarting it/);
  } finally { clearTimeout(alive); st.stop(); }
  // warm-up: the endings of Gus's answers are made (sentence cache only) a moment after ready, after the real lines
  const ws = fakeSpawn({ delay: 5 });
  const wv = make(ws, { warmAfterSec: 0.05 }).start();
  await wv.whenSettled(2000);
  await wv.render('a real line first');
  await sleep(200);
  assert.deepEqual(ws.calls[0].p.warmed, NEURAL_DEFAULTS.warmLines);
  assert.deepEqual(ws.calls[0].p.requests.map((r) => r.text), ['a real line first'], 'warm lines write no file');
  assert.equal(wv.renders, 1, 'not counted as rendered lines');
  wv.stop();
});

test('oneVoice: a slow PC keeps the voice (no Windows voice); a slow load waits; one slow line keeps the worker; a failed voice is revived', async () => {
  // slow PC (~2x real time, over maxRtf 1.5): kept, with a warning
  const warns = [];
  const slow = make(fakeSpawn({ rtf: 2.1 }), { opts: { warn: (m) => warns.push(m) } }).start();
  assert.equal(await slow.whenSettled(2000), 'ready');
  assert.match(warns.join('\n'), /slow for it right now \(~2\.1x real time.*Keeping the one voice/);
  assert.equal(slow.status().oneVoice, true);
  slow.stop();
  // revive: a voice that crashed too often is started again — at most once a minute, never for a missing install
  const spawn = fakeSpawn({});
  const nv = make(spawn);
  nv.state = 'failed'; nv.reason = 'the voice worker crashed too often';
  assert.equal(nv.revive(60000, 1000), true); assert.equal(await nv.whenSettled(2000), 'ready');
  nv.state = 'failed'; nv.reason = 'the voice took too long to load';
  assert.equal(nv.revive(60000, 2000), false, 'not again within a minute');
  assert.equal(nv.revive(60000, 70000), true);
  await nv.whenSettled(2000); nv.stop();
  const missing = make(fakeSpawn({}));
  missing.state = 'failed'; missing.reason = 'the voice model files are not installed (run: npm run setup-voice)';
  assert.equal(missing.revive(0, 1), false, 'trying again cannot install it');
  const old = make(fakeSpawn({}), { oneVoice: false });
  old.state = 'failed'; old.reason = 'the voice worker crashed too often';
  assert.equal(old.revive(0, 1), false, 'oneVoice false: the old fallback');
  // whenSettled: many waiting lines share ONE listener (no MaxListenersExceeded warning)
  const many = make(fakeSpawn({ delay: 30 })).start();
  const waits = Array.from({ length: 30 }, () => many.whenSettled(2000));
  assert.ok(many.listenerCount('settled') <= 1, 'one shared listener');
  assert.ok((await Promise.all(waits)).every((s) => s === 'ready'));
  many.stop();
});

test('server /tts/voices + status: report the voice engine; config sent to the browser holds no paths', async () => {
  const N = S.neural, saved = { state: N.state, reason: N.reason };
  N.state = 'failed'; N.reason = 'Python was not found (install Python 3, then run: npm run setup-voice)';
  try {
    const res = fakeRes();
    await S.handleTtsVoices({ url: '/tts/voices', method: 'GET' }, res);
    await res.done;
    const j = JSON.parse(res.body().toString());
    assert.equal(j.neural.state, 'failed');
    assert.match(j.neural.line, /^neural voice not working because Python was not found/);
    assert.match(S.currentStatus().voice.line, /^neural voice not working because /);
    const pub = JSON.stringify(S.publicConfig());
    assert.doesNotMatch(pub, /modelDir|"python"|\.onnx|\.venv/, 'no file paths in the browser config');
  } finally { N.state = saved.state; N.reason = saved.reason; }
});

// ── the overlay side (public/game/audio.js) ──────────────────────────────────────────────────────────────────────
test('overlay: ?narrator=windows (the streamer\'s link) gets the neural voice when the server has it; Gus shares it', async () => {
  const { Narrator } = await import('../public/game/audio.js');
  const { GusVoice } = await import('../public/game/gatekeeper.js');
  const keep = globalThis.fetch, log = console.log; console.log = () => {};
  const urls = [];
  try {
    globalThis.fetch = async (u) => {
      urls.push(String(u));
      if (String(u).startsWith('/tts/voices')) return { ok: true, json: async () => ({ voices: ['Microsoft David Desktop', 'Microsoft Zira Desktop'], neural: { state: 'ready', line: 'neural voice ready' } }) };
      return { ok: true, headers: { get: (h) => ({ 'X-TTS-Engine': 'neural', 'X-TTS-Cached': '0' })[h] ?? null }, arrayBuffer: async () => new ArrayBuffer(8) };
    };
    const cfg = cfgFor('narrator=windows');
    cfg.tts.enabled = true;
    assert.equal(cfg.tts.engine, 'windows');
    const played = [];
    const sound = { decode: async () => ({ duration: 1.2 }), playVoice: (buf, vol, done, shift) => { played.push(shift); setTimeout(done, 5); return { stop() {} }; }, setSpeaking() {} };
    const n = new Narrator(cfg, sound), gus = new GusVoice(cfg, sound, n);
    await Promise.all([n.init(), gus.init()]);
    assert.equal(n.engine, 'neural'); assert.equal(gus.engine, 'neural');
    const starts = [];
    await n._speak('Kayla says: let me in', { onStart: (x) => starts.push(x) });
    await gus._speak('In this town, we knock first.', { wavShift: 0.8, onStart: (x) => starts.push(x) });
    assert.deepEqual(played, [1, 1], 'the neural clip plays as made: no per-voice pitch shift');
    assert.deepEqual(starts.map((s) => s.engine), ['neural', 'neural']);
    const tts = urls.filter((u) => u.startsWith('/tts?')).map((u) => new URLSearchParams(u.slice(5)));
    assert.deepEqual(tts.map((q) => q.get('speed')), ['1.000', '1.000'], 'reader and Gus ask for the same voice');
    // a neural engine also takes ?narrator=neural
    assert.equal(cfgFor('narrator=neural').tts.engine, 'neural');
  } finally { globalThis.fetch = keep; console.log = log; }
});

test('overlay: Rosa cut-in "<name>! Skipped the line!" plays at once OVER the current voice (turned down, never stopped)', async () => {
  const { Narrator, Sound } = await import('../public/game/audio.js');
  const keep = globalThis.fetch, log = console.log; console.log = () => {};
  try {
    globalThis.fetch = async (u) => {
      if (String(u).startsWith('/tts/voices')) return { ok: true, json: async () => ({ voices: [], neural: { state: 'ready', line: 'neural voice ready' } }) };
      return { ok: true, headers: { get: (h) => ({ 'X-TTS-Engine': 'neural' })[h] ?? null }, arrayBuffer: async () => new ArrayBuffer(8) };
    };
    // a tiny fake Web Audio: sources end when told to; gains record their value
    const srcs = [];
    const param = (v) => ({ value: v, cancelScheduledValues() {}, setValueAtTime(x) { this.value = x; }, linearRampToValueAtTime(x) { this.value = x; } });
    const ctx = {
      currentTime: 0,
      createBufferSource() { const s = { playbackRate: param(1), connect: (g) => g, start() { this.started = true; }, stop() { this.stopped = true; } }; srcs.push(s); return s; },
      createGain() { return { gain: param(1), connect: (x) => x, disconnect() {} }; },
    };
    const S = new Sound({ sound: {} });
    S.ctx = ctx; S.master = {}; S.sfxBus = null;
    S.decode = async () => ({ duration: 1.2 });
    const cfg = cfgFor('narrator=neural'); cfg.tts.enabled = true;
    cfg.tts.speak = { ...(cfg.tts.speak || {}), rosa: true };          // (off by default: switched on for this test)
    const n = new Narrator(cfg, S);
    await n.init();
    assert.equal(n.engine, 'neural');
    // a viewer's comment is playing…
    let commentEnded = false;
    S.playVoice({ duration: 6 }, 1, () => { commentEnded = true; });
    const comment = srcs[0], commentGain = S.voiceGain;
    // …a Rosa arrives: the cut-in starts at once, the comment keeps playing, only quieter
    const p = n.cutIn('rosa', 'Ava! Skipped the line!');
    for (let i = 0; i < 20 && srcs.length < 2; i++) await new Promise((r) => setTimeout(r, 1));
    const cut = srcs[1];
    assert.ok(cut && cut.started, 'the cut-in plays');
    assert.ok(!comment.stopped && !commentEnded, 'the comment is NOT stopped (number one rule)');
    assert.equal(commentGain.gain.value, 0.3, 'the comment is turned down under the cut-in');
    cut.onended();
    assert.equal(await p, true);
    assert.equal(commentGain.gain.value, 1, 'and back up after');
    assert.ok(!comment.stopped);
    // switched off (the default) → nothing said, nothing turned down
    const off = cfgFor('narrator=neural'); off.tts.enabled = true;
    assert.equal(off.tts.speak.rosa, false, 'the Rosa cut-in is OFF by default');
    const m = new Narrator(off, S); await m.init();
    assert.equal(await m.cutIn('rosa', 'Ben! Skipped the line!'), false);
    assert.equal(srcs.length, 2);
  } finally { globalThis.fetch = keep; console.log = log; }
});

test('overlay: the neural voice is down → ONE VOICE ONLY keeps it (no Windows voice); oneVoice false / neural off → the Windows voices', async () => {
  const { Narrator } = await import('../public/game/audio.js');
  const keep = globalThis.fetch, log = console.log; console.log = () => {};
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ voices: ['Microsoft Zira Desktop'], neural: { state: 'failed', line: 'neural voice not working because …' } }) });
    const cfg = cfgFor('narrator=windows'); cfg.tts.enabled = true;
    const one = new Narrator(cfg, null); await one.init();
    assert.equal(one.engine, 'neural', 'one voice only: still THE voice (the server tries it again)');
    const oldCfg = structuredClone(cfg); oldCfg.tts.neural = { ...oldCfg.tts.neural, oneVoice: false };
    const n = new Narrator(oldCfg, null); await n.init();
    assert.equal(n.engine, 'windows'); assert.equal(n.neural, false);
    const off = structuredClone(cfg); off.tts.neural = { enabled: false };
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ voices: ['Microsoft Zira Desktop'], neural: { state: 'ready' } }) });
    const m = new Narrator(off, null); await m.init();
    assert.equal(m.engine, 'windows', 'tts.neural.enabled=false in config.json keeps the Windows voices');
  } finally { globalThis.fetch = keep; console.log = log; }
});

test('overlay: opened while the server was restarting → it switches to the server voice by itself (no reload)', async () => {
  const { Narrator } = await import('../public/game/audio.js');
  const keep = globalThis.fetch, log = console.log; console.log = () => {};
  try {
    let up = false;
    globalThis.fetch = async (u) => {
      if (!up) throw new TypeError('fetch failed');                     // server away
      if (String(u).startsWith('/tts/voices')) return { ok: true, json: async () => ({ voices: ['Microsoft Zira Desktop'], neural: { state: 'ready' } }) };
      return { ok: true, headers: { get: () => null }, arrayBuffer: async () => new ArrayBuffer(8) };
    };
    const cfg = cfgFor('narrator=windows'); cfg.tts.enabled = true;
    const n = new Narrator(cfg, null); await n.init();
    assert.equal(n.engine, 'browser', 'no server at load');
    await n._watchCheck();
    assert.equal(n.engine, 'browser', 'still away: stays on browser voices');
    up = true;
    await n._watchCheck();
    assert.equal(n.engine, 'neural', 'the server is back: the ONE neural voice again');
    assert.equal(n.neural, true); assert.equal(n.enabled, true); assert.equal(n.failures, 0);
    // an overlay that asked for browser voices is never switched
    const b = new Narrator(cfgFor('narrator=browser'), null); await b.init();
    assert.equal(b._watchCheck, undefined, '?narrator=browser: no checking at all');
  } finally { globalThis.fetch = keep; console.log = log; }
});

test('overlay, ONE VOICE ONLY: a line the voice cannot make (503 busy / server down) is shown for its reading time — never a browser voice', async () => {
  const { Narrator } = await import('../public/game/audio.js');
  const keep = { fetch: globalThis.fetch, window: globalThis.window, U: globalThis.SpeechSynthesisUtterance }, log = console.log; console.log = () => {};
  const spoken = [];
  try {
    globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    globalThis.window = { speechSynthesis: { getVoices: () => [{ name: 'Microsoft Zira', lang: 'en-US' }], speak: (u) => { spoken.push(u.text); setTimeout(() => u.onend?.(), 5); },
      cancel() {}, addEventListener() {}, speaking: false, pending: false } };
    let mode = 'busy';
    globalThis.fetch = async (u) => {
      if (String(u).startsWith('/tts/voices')) return { ok: true, json: async () => ({ voices: ['Microsoft Zira Desktop'], neural: { state: 'ready' } }) };
      if (mode === 'busy') return { ok: false, status: 503, json: async () => ({ error: 'the voice is busy', oneVoice: true }) };
      throw new TypeError('fetch failed');
    };
    const cfg = cfgFor('narrator=windows'); cfg.tts.enabled = true;
    const n = new Narrator(cfg, { setSpeaking() {} }); await n.init();
    assert.equal(n.engine, 'neural');
    const starts = [];
    for (const m of ['busy', 'down', 'down', 'down']) {
      mode = m;
      await n._speak('Hi', { minTime: 0.05, onStart: (x) => starts.push(x.engine) });
    }
    assert.deepEqual(spoken, [], 'no browser voice ever stands in for the ONE voice');
    assert.deepEqual(starts, ['none', 'none', 'none', 'none'], 'the bubble / caption still gets its reading time');
    assert.equal(n.engine, 'neural', 'after 3+ failed lines it does NOT switch to browser voices');
    // oneVoice false: the old per-line fallback (a browser voice says it)
    const old = structuredClone(cfg); old.tts.neural = { ...old.tts.neural, oneVoice: false };
    const o = new Narrator(old, { setSpeaking() {} }); await o.init();
    mode = 'down';
    await o._speak('Hi', { minTime: 0.05 });
    assert.deepEqual(spoken, ['Hi']);
  } finally { globalThis.fetch = keep.fetch; globalThis.window = keep.window; globalThis.SpeechSynthesisUtterance = keep.U; console.log = log; }
});

// ── the free voice (Piper LibriTTS-R speaker 631 + youthify) for a slow PC ──────────────────────────────────────────
test('free voice: picked on a 2-core PC with no cloud key (cloud key first, an explicit engine always wins)', () => {
  assert.equal(pickBackend({}, {}, { piper: true, cpus: 2 }), 'piper');
  assert.equal(pickBackend({}, {}, { piper: true, cpus: 8 }), 'local', 'a faster PC keeps the exact Kokoro voice');
  assert.equal(pickBackend({}, {}, { piper: false, cpus: 2 }), 'local', 'not installed: Kokoro (or its too-slow fallback)');
  assert.equal(pickBackend({}, { DEEPINFRA_API_KEY: 'x' }, { piper: true, cpus: 2 }), 'cloud');
  assert.equal(pickBackend({ engine: 'piper' }, { DEEPINFRA_API_KEY: 'x' }, { piper: false, cpus: 8 }), 'piper');
  assert.equal(pickBackend({ engine: 'local' }, {}, { piper: true, cpus: 2 }), 'local');
});

test('free voice: pitch matched to the narrator per speaker (631 default, 870 / 472 by config, or a set factor)', () => {
  assert.equal(NEURAL_DEFAULTS.piperSpeaker, 631);
  assert.equal(piperPitch({}), 1.953);
  assert.equal(piperPitch({ piperSpeaker: 870 }), 1.772);
  assert.equal(piperPitch({ piperSpeaker: 472 }), 1.694);
  assert.equal(piperPitch({ piperSpeaker: 5 }), 1.8, 'another speaker: a middle value');
  assert.equal(piperPitch({ youthPitch: 1.6 }), 1.6);
  assert.equal(piperPitch({ youthPitch: 9 }), 2.5, 'clamped');
});

test('free voice: model found as <name>.onnx + .onnx.json in live/tts/models or ../models', () => {
  const live = path.join(ROOT, 'tts', 'models'), repo = path.resolve(ROOT, '..', 'models');
  const has = (set) => ({ exists: (f) => set.includes(f) });
  const m = path.join(repo, 'en_US-libritts_r-medium.onnx');
  assert.equal(findPiper({}, has([m, m + '.json'])).model, m);
  assert.equal(findPiper({}, has([m])).model, null, 'the .json is needed too');
  const o = path.join(live, 'other.onnx');
  assert.equal(findPiper({ piperVoice: 'other' }, has([o, o + '.json'])).model, o);
});

test('free voice: the worker gets the Piper model, speaker 631 and its pitch; the health line says so', async () => {
  const spawn = fakeSpawn();
  const nv = new NeuralVoice({ spawn, env: {}, cacheDir: fs.mkdtempSync(path.join(tmp, 'p')),
    find: { models: MODELS, python: PY, piper: { model: '/m/en_US-libritts_r-medium.onnx' }, cpus: 2 } }).start();
  assert.equal(await nv.whenSettled(2000), 'ready');
  const a = spawn.calls[0].args;
  assert.deepEqual(a.slice(a.indexOf('--engine'), a.indexOf('--engine') + 2), ['--engine', 'piper']);
  assert.equal(a[a.indexOf('--piper-model') + 1], '/m/en_US-libritts_r-medium.onnx');
  assert.equal(a[a.indexOf('--piper-speaker') + 1], '631');
  assert.equal(a[a.indexOf('--youth-pitch') + 1], '1.953');
  assert.ok(!a.includes('--voices'), 'no Kokoro files');
  assert.match(describeVoice(nv.status()), /^neural voice ready \(free voice LibriTTS-R #631 \+ youthify/);
  const r = await nv.render('Ava says hi!');
  assert.notEqual(path.basename(r.file, '.wav'), cacheKey('Ava says hi!', { model: '/m/en_US-libritts_r-medium.onnx', f0: 'auto' }), 'speaker + pitch are in the cache key');
  nv.stop();
});

test('free voice: speaker 870 by config', async () => {
  const spawn = fakeSpawn();
  const nv = new NeuralVoice({ cfg: { engine: 'piper', piperSpeaker: 870 }, spawn, env: {}, cacheDir: fs.mkdtempSync(path.join(tmp, 'p')),
    find: { models: MODELS, python: PY, piper: { model: '/m/v.onnx' }, cpus: 8 } }).start();
  assert.equal(await nv.whenSettled(2000), 'ready');
  const a = spawn.calls[0].args;
  assert.equal(a[a.indexOf('--piper-speaker') + 1], '870');
  assert.equal(a[a.indexOf('--youth-pitch') + 1], '1.772');
  nv.stop();
});

test('free voice: Kokoro too slow on this PC → switches to the free voice by itself (when installed)', async () => {
  const spawn = fakeSpawn({ rtf: 21.9 });
  const warns = [];
  const nv = new NeuralVoice({ spawn, env: {}, warn: (m) => warns.push(m), cacheDir: fs.mkdtempSync(path.join(tmp, 'p')),
    find: { models: MODELS, python: PY, piper: { model: '/m/en_US-libritts_r-medium.onnx' }, cpus: 4 } }).start();
  await sleep(40);
  assert.equal(spawn.calls.length, 2, 'started again');
  assert.ok(spawn.calls[0].args.includes('--voices'), 'first Kokoro');
  assert.ok(spawn.calls[1].args.includes('--piper-model'), 'then the free voice');
  assert.match(warns.join('\n'), /too slow for Kokoro.*switching to the free voice/);
  // the fake answers rtf 21.9 again: the free voice is slow as well → ONE VOICE ONLY keeps it (no Windows voice),
  // no endless loop
  await sleep(40);
  assert.equal(nv.state, 'ready');
  assert.equal(spawn.calls.length, 2);
  assert.match(warns.join('\n'), /Keeping the one voice anyway/);
  nv.stop();
});

test('free voice: not installed and asked for → a plain reason (setup-voice)', () => {
  const nv = new NeuralVoice({ cfg: { engine: 'piper' }, spawn: () => assert.fail('no spawn'), env: {}, cacheDir: path.join(tmp, 'np'),
    find: { models: MODELS, python: PY, piper: NOPIPER } }).start();
  assert.equal(nv.state, 'failed');
  assert.match(nv.reason, /free voice is not installed \(run: npm run setup-voice\)/);
});

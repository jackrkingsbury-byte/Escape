// Cloud voice mode, end to end with the REAL worker (tts/voice_server.py --engine cloud) against a fake hosted Kokoro
// (a local HTTP server standing in for DeepInfra's OpenAI-style /audio/speech). Only youthify runs on this PC.
// Skipped (not failed) when Python or its packages are missing — run `npm run setup-voice`.
//
//   node --test test/neural_cloud.test.mjs        (also part of `npm test`)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeuralVoice, findPython, pickBackend, describeVoice } from '../tts/neural.js';

const py = findPython({});
const probe = spawnSync(py.cmd, [...py.args, '-c', "import warnings; warnings.simplefilter('ignore'); import pyworld, numpy"], { encoding: 'utf8', timeout: 60000 });
const skip = probe.status !== 0 ? `Python or its voice packages are missing (${py.cmd}; npm run setup-voice)` : false;

const KEY = 'test-key-not-real-123';
const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-neural-cloud-'));

/** a voiced, speech-like test tone (120 Hz buzz with a syllable envelope) as a 16-bit mono WAV at 22.05 kHz (≠ 24 kHz:
 *  the worker must resample) */
function fakeSpeechWav(sec = 1.2, rate = 22050) {
  const n = Math.round(sec * rate), data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const t = i / rate, env = Math.max(0, Math.sin(Math.PI * t * 4)) * 0.6;
    let s = 0; for (let h = 1; h <= 8; h++) s += Math.sin(2 * Math.PI * 120 * h * t) / h;
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, s * env * 0.4)) * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

const seen = [];
let mode = 'ok';
const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (d) => { body += d; });
  req.on('end', () => {
    let j = {}; try { j = JSON.parse(body); } catch { /* checked below */ }
    seen.push({ auth: req.headers.authorization, path: req.url, body: j });
    if (mode === 'unauthorized' || req.headers.authorization !== `Bearer ${KEY}`) { res.writeHead(401, { 'Content-Type': 'application/json' }); res.end('{"detail":"invalid api key"}'); return; }
    res.writeHead(200, { 'Content-Type': 'audio/wav' }); res.end(fakeSpeechWav());
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/v1/openai/audio/speech`;

let nv = null;
after(() => { nv?.stop(); server.close(); fs.rmSync(cacheDir, { recursive: true, force: true }); });

test('backend: "auto" picks the cloud only when a cloud key is in the environment', () => {
  assert.equal(pickBackend({}, {}), 'local');
  assert.equal(pickBackend({}, { DEEPINFRA_API_KEY: 'x' }), 'cloud');
  assert.equal(pickBackend({ engine: 'local' }, { DEEPINFRA_API_KEY: 'x' }), 'local');
  const nk = new NeuralVoice({ cfg: { engine: 'cloud' }, env: {}, cacheDir, spawn: () => { throw new Error('must not spawn'); } }).start();
  assert.equal(nk.state, 'failed'); assert.match(nk.reason, /no DEEPINFRA_API_KEY in live\/\.env/);
});

test('cloud voice: the hosted Kokoro gives the raw am_fenrir voice, youthify runs here, the key stays private', { skip, timeout: 120000 }, async () => {
  const logs = [];
  nv = new NeuralVoice({ cfg: { engine: 'cloud', cloudUrl: url, f0: 'auto' }, env: { ...process.env, DEEPINFRA_API_KEY: KEY }, cacheDir,
    log: (m) => logs.push(m), warn: (m) => logs.push(m) }).start();
  assert.equal(await nv.whenSettled(90000), 'ready', nv.reason);
  const st = nv.status();
  assert.equal(st.backend, 'cloud'); assert.match(st.model, /^cloud:hexgrad\/Kokoro-82M$/); assert.ok(['harvest', 'dio'].includes(st.f0));
  assert.match(describeVoice(st), /^neural voice ready \(cloud am_fenrir \+ youthify on this PC, pitch (harvest|dio)/);

  const before = seen.length;
  const r = await nv.render('Frosty Toast has a priority pass! Straight to the front!');
  assert.ok(fs.existsSync(r.file)); assert.ok(r.dur > 1, `a real clip (${r.dur}s)`);
  const reqs = seen.slice(before);
  assert.ok(reqs.length >= 1 && reqs.length <= 2, `one request per new sentence (got ${reqs.length})`);
  for (const q of reqs) {
    assert.equal(q.body.voice, 'am_fenrir'); assert.equal(q.body.model, 'hexgrad/Kokoro-82M');
    assert.equal(q.body.response_format, 'wav'); assert.equal(q.body.speed, 1.05);
    assert.equal(q.auth, `Bearer ${KEY}`);
  }
  const again = await nv.render('Frosty Toast has a priority pass! Straight to the front!');
  assert.equal(again.cached, true, 'a repeated line comes from the disk cache (no cloud call, no cost)');

  // the key never shows up in status, logs or anything sent to the overlay
  assert.ok(!JSON.stringify(nv.status()).includes(KEY)); assert.ok(!logs.join('\n').includes(KEY));
});

test('cloud voice: a rejected key fails the line clearly (the server then uses the fallback voice)', { skip, timeout: 60000 }, async () => {
  if (!nv || nv.state !== 'ready') return;
  mode = 'unauthorized';
  await assert.rejects(nv.render('A brand new line nobody said before.'), (e) => /cloud voice HTTP 401/.test(e.message) && !e.message.includes(KEY));
  mode = 'ok';
});

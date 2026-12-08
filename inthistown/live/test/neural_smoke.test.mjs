// REAL neural voice smoke test: spawns tts/voice_server.py (Kokoro am_fenrir + youthify, and the free voice: Piper
// LibriTTS-R #631 + youthify) and renders the four kinds of spoken line. Each is skipped (not failed) when Python, its
// packages or the model files are missing — run `npm run setup-voice`.
//
//   node --test test/neural_smoke.test.mjs        (also part of `npm test`)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { NeuralVoice, findModels, findPiper, findPython } from '../tts/neural.js';

const models = findModels({});
const py = findPython({});
const probe = models.model ? spawnSync(py.cmd, [...py.args, '-c', 'import warnings; warnings.simplefilter("ignore"); import kokoro_onnx, pyworld, onnxruntime, numpy, soundfile'], { encoding: 'utf8', timeout: 60000 }) : null;
const skip = !models.model ? 'the voice model files are not installed (npm run setup-voice)'
  : !probe || probe.status !== 0 ? `Python or its voice packages are missing (${py.cmd}; npm run setup-voice)` : false;

const piper = findPiper({});
const pprobe = piper.model ? spawnSync(py.cmd, [...py.args, '-c', 'import warnings; warnings.simplefilter("ignore"); import piper_tts, pyworld, onnxruntime, numpy'], { encoding: 'utf8', timeout: 60000 }) : null;
const pskip = !piper.model ? 'the free voice is not installed (npm run setup-voice)'
  : !pprobe || pprobe.status !== 0 ? `Python or the piper-tts package is missing (${py.cmd}; npm run setup-voice)` : false;

const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-neural-smoke-'));
let nv = null, nv2 = null;
after(() => { nv?.stop(); nv2?.stop(); fs.rmSync(cacheDir, { recursive: true, force: true }); });

/** sample rate, channels, bits, seconds of a PCM WAV file */
function wavInfo(file) {
  const b = fs.readFileSync(file);
  assert.equal(b.toString('ascii', 0, 4), 'RIFF'); assert.equal(b.toString('ascii', 8, 12), 'WAVE');
  const sr = b.readUInt32LE(24), ch = b.readUInt16LE(22), bits = b.readUInt16LE(34);
  let peak = 0; for (let i = 44; i + 1 < b.length; i += 2) peak = Math.max(peak, Math.abs(b.readInt16LE(i)));
  return { sr, ch, bits, sec: (b.length - 44) / (sr * ch * bits / 8), peak };
}

test('real neural voice: loads, says every kind of line in ONE voice, cache makes a repeat instant', { skip, timeout: 240000 }, async (t) => {
  nv = new NeuralVoice({ cfg: { engine: 'local' }, cacheDir });   // local Kokoro (never the paid cloud voice in a test)
  nv.start();
  const settled = await nv.whenSettled(180000);
  // a PC too slow to talk live (the maxRtf check) is the fallback working, not a broken voice
  if (settled === 'failed' && /too slow for the neural voice/.test(nv.reason || '')) { t.skip(`this PC: ${nv.reason}`); return; }
  assert.equal(settled, 'ready', nv.reason);
  const st = nv.status();
  t.diagnostic(`model ${st.model}, ${st.threads} threads, warm-up ~${st.rtf}x real time`);
  await sayAll(t, nv);
});

test('real free voice (Piper LibriTTS-R #631 + youthify): loads, says every kind of line, cache works', { skip: pskip, timeout: 240000 }, async (t) => {
  nv2 = new NeuralVoice({ cfg: { engine: 'piper' }, cacheDir: path.join(cacheDir, 'piper') });
  nv2.start();
  const settled = await nv2.whenSettled(180000);
  if (settled === 'failed' && /too slow for the neural voice/.test(nv2.reason || '')) { t.skip(`this PC: ${nv2.reason}`); return; }
  assert.equal(settled, 'ready', nv2.reason);
  const st = nv2.status();
  assert.equal(st.backend, 'piper'); assert.equal(st.voice, 'en_US-libritts_r-medium#631');
  t.diagnostic(`free voice ${st.voice}, ${st.threads} threads, pitch tracker ${st.f0}, warm-up ~${st.rtf}x real time`);
  await sayAll(t, nv2);
});

async function sayAll(t, nv) {
  const lines = [
    ['viewer comment', 'Kayla says: please let me in, I brought snacks for everyone!', 1],
    ['Gus answer', 'In this town, snacks are a bribe. Bribes go to the back of the line.', 1],
    ['priority pass', 'Ava has a priority pass! Straight to the front!', 1],
    ['gift thanks', 'Thanks for the gift, Ava!', 1],
    ['emoji + other scripts', '🌹🌹🌹 Привет 你好 lol!!!', 1],
  ];
  const timing = [];
  for (const [kind, text, speed] of lines) {
    const t0 = Date.now();
    const r = await nv.render(text, { speed });
    const wall = (Date.now() - t0) / 1000;
    const w = wavInfo(r.file);
    assert.equal(w.sr, 24000); assert.equal(w.ch, 1); assert.equal(w.bits, 16);
    assert.ok(w.sec > 0.25 && w.sec < 12, `${kind}: ${w.sec}s`);
    if (kind !== 'emoji + other scripts') assert.ok(w.peak > 3000, `${kind}: audible (peak ${w.peak})`);
    assert.ok(Math.abs(w.sec - r.dur) < 0.05, 'reported duration = the file');
    timing.push({ kind, sec: w.sec, wall, perSec: wall / w.sec });
  }
  for (const x of timing) t.diagnostic(`${x.kind.padEnd(22)} ${x.sec.toFixed(2)} s of speech in ${x.wall.toFixed(2)} s (${x.perSec.toFixed(2)} s per s)`);
  // the same line again (a prefetch, or Gus repeating the reader): from the disk cache, at once
  const t0 = Date.now();
  const again = await nv.render(lines[2][1], { speed: 1 });
  assert.equal(again.cached, true);
  assert.ok(Date.now() - t0 < 50, 'cached line is instant');
  // the worker reuses sentences it already made ("Straight to the front!" in a second priority pass)
  const t1 = Date.now();
  await nv.render('Noah has a priority pass! Straight to the front!');
  t.diagnostic(`second priority pass (sentence cache): ${((Date.now() - t1) / 1000).toFixed(2)} s`);
}

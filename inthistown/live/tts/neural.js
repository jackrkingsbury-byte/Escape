// The ONE neural voice (server side). Spawns tts/voice_server.py once (Kokoro 'am_fenrir' + youthify = the young,
// bright "In this town" narrator from our videos), keeps it warm, and turns text into cached WAV files.
//
//   const nv = new NeuralVoice({ cfg: CONFIG.tts.neural, log, warn });
//   nv.start();                       // spawn + load + warm up (never throws; state 'starting' → 'ready' | 'failed')
//   await nv.render('Hi!', { speed }) // → { file, dur, cached, ms }   (rejects when the worker is not ready / fails)
//   nv.status()                       // { state, reason, model, rtf, threads, renders, avgMs, cacheHits }
//
// Everything degrades: no Python, no packages, no model files, a crash → state 'failed' with a plain-English reason,
// server.js then uses the Windows voices (and the overlay its browser voices). A crashed worker is restarted (at most
// 3 times, with a pause); requests that were waiting fall back for that one line. The text never appears in a log.
import { spawn as nodeSpawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));            // …/live/tts
export const LIVE_DIR = path.resolve(HERE, '..');                     // …/live
export const WORKER = path.join(HERE, 'voice_server.py');

/** the voice recipe (kept in the cache key: a change in any of these renders fresh files) */
export const VOICE_RECIPE = { voice: 'am_fenrir', speed: 1.05, lang: 'en-us', youth: [1.45, 1.12, 1.1], sr: 24000 };
export const NEURAL_DEFAULTS = {
  enabled: true,          // false = never start the worker (Windows voices / browser voices as before)
  python: '',             // '' = live/tts/.venv's python, else python3 / python on PATH
  modelDir: '',           // '' = live/tts/models, then ../models (the repo's models folder)
  model: 'auto',          // 'auto' = the fast full model (kokoro-v1.0.onnx) when present, else the small int8 one
  threads: 0,             // 0 = 2 ONNX threads (1 on a 2-core PC): the browser source + LIVE Studio keep the rest
  engine: 'auto',         // 'local' = Kokoro am_fenrir on this PC (the videos' exact voice)
                          // 'piper' = the free voice: Piper LibriTTS-R speaker 631 + youthify, ~10x cheaper than Kokoro,
                          //           for a slow PC (e.g. a 2-core Celeron). Free, offline, CC BY 4.0 (credit it).
                          // 'cloud' = the raw am_fenrir voice from a hosted Kokoro-82M (DeepInfra), only youthify runs
                          //           here. Costs ~$1 / 1M characters (needs DEEPINFRA_API_KEY in live/.env).
                          // 'auto'  = cloud when that key is there, else piper on a 2-core PC, else local (and piper when
                          //           this PC turns out too slow for local)
  piperVoice: 'en_US-libritts_r-medium',  // the free voice's model file (tts/models/<name>.onnx + .onnx.json)
  piperSpeaker: 631,      // which LibriTTS-R speaker: 631 (closest to the narrator) · 870 · 472
  youthPitch: 0,          // 0 = the pitch that matches the narrator for that speaker, else youthify's pitch factor
  cloudUrl: 'https://api.deepinfra.com/v1/openai/audio/speech',
  cloudModel: 'hexgrad/Kokoro-82M',
  f0: 'auto',             // 'harvest' = the videos' exact recipe · 'dio' = ~3x cheaper pitch tracking for a very slow PC
                          // · 'dio-fast' = cheaper again (coarser frames) · 'auto' = harvest, stepping down to dio /
                          // dio-fast when this PC can't keep up (checked at start-up)
  readerSpeed: 1,         // the reader's speed factor on the voice (0.95..1.05: "the exact same voice, all around")
  gusSpeed: 1,            // Gus's speed factor (same limits)
  cacheFiles: 400,        // WAVs kept in live/tts/cache (oldest removed)
  timeoutSec: 30,         // one line may take this long before it is given up (oneVoice false: the worker restarts)
  priority: 'normal',     // the voice worker's CPU priority: 'normal' (default) · 'below' · 'above'. Laptop retest: during a
                          // Rosa the browser took ~65 % CPU and a below-normal worker got 0.3-9 % → 17-30 s lines;
                          // normal: 5-10 s, with the same frame rate (12-15 fps)
  stuckSec: 120,          // one voice only: a line still not done after this long means a stuck worker → restart
  startTimeoutSec: 120,   // loading + warm-up may take this long (a slow laptop's first start)
  maxRtf: 1.5,            // seconds of work per second of speech above which this PC is too slow to talk live:
                          // the worker is stopped and every line uses the fallback voice (0 = never give up)
  // ONE VOICE ONLY (the streamer: "we chose one specific voice"): never swap to the Windows voice because the PC is
  // slow. A slow PC (maxRtf) keeps the voice; a slow first load keeps waiting (startTimeoutSec only warns, up to 3x);
  // a slow line is given up (timeoutSec) but the worker keeps making it: it is restarted only when one line is still
  // not done after stuckSec (a stuck worker; a reload costs minutes on a slow PC). Lines wait for the voice
  // (server.js) instead of using another one; a voice that failed is tried again (revive). false = the old behaviour.
  oneVoice: true,
  // made once the voice is ready, while nothing else is asked (lowest priority, kept in the worker's sentence cache):
  // the endings of Gus's answers, so on the night only the new part of his line has to be made
  warmLines: ['Access denied!', 'Welcome to the town!', "You're in!", 'Straight to jail!', 'Yuh in!'],
  warmAfterSec: 4,        // …this long after the voice is ready (the first real lines are never kept waiting by them)
};
const MODEL_FILES = { full: 'kokoro-v1.0.onnx', int8: 'kokoro-v1.0.int8.onnx', voices: 'voices-v1.0.bin' };

/** youthify's pitch factor per LibriTTS-R speaker: 1.45 x 132 Hz (am_fenrir) / the speaker's own pitch → ~195 Hz */
export const PIPER_PITCH = { 631: 1.953, 870: 1.772, 472: 1.694 };
export const piperPitch = (cfg = {}) => {
  const p = Number(cfg.youthPitch) || 0;
  if (p > 0) return Math.max(1, Math.min(2.5, p));
  return PIPER_PITCH[Number(cfg.piperSpeaker ?? 631)] || 1.8;
};
const modelDirs = (cfg = {}) => [cfg.modelDir, path.join(HERE, 'models'), path.resolve(LIVE_DIR, '..', 'models')].filter(Boolean).map((d) => path.resolve(LIVE_DIR, d));
/** the free voice's model: { model } (its .onnx.json sits next to it) or { model: null } */
/** the voice worker's OS priority from cfg.priority ('normal' default · 'below' · 'above') */
export function workerPriority(want = 'normal') {
  const P = os.constants.priority;
  const w = String(want || 'normal').toLowerCase();
  if (/^below|low/.test(w)) return P.PRIORITY_BELOW_NORMAL;
  if (/^above|high/.test(w)) return P.PRIORITY_ABOVE_NORMAL;
  return P.PRIORITY_NORMAL;
}

export function findPiper(cfg = {}, { exists = fs.existsSync } = {}) {
  const name = String(cfg.piperVoice || NEURAL_DEFAULTS.piperVoice).replace(/\.onnx$/i, '');
  for (const d of modelDirs(cfg)) {
    const m = path.join(d, name + '.onnx');
    if (exists(m) && exists(m + '.json')) return { model: m };
  }
  return { model: null };
}

/** the cloud voice key's NAME in the environment (live/.env), or '' — the value itself never leaves this process' env */
export const cloudKeyName = (env = process.env) => (env.VOICE_CLOUD_KEY ? 'VOICE_CLOUD_KEY' : env.DEEPINFRA_API_KEY ? 'DEEPINFRA_API_KEY' : '');
/** 'local' | 'piper' | 'cloud' for this config + environment (+ is the free voice installed, how many CPUs) */
export function pickBackend(cfg = {}, env = process.env, { piper = false, cpus = os.cpus().length } = {}) {
  const e = String(cfg.engine || 'auto').toLowerCase();
  if (e === 'cloud' || e === 'local' || e === 'piper') return e;
  if (cloudKeyName(env)) return 'cloud';
  return piper && cpus <= 2 ? 'piper' : 'local';
}

/** clamp a requested speed factor to the "same voice" range */
export const clampSpeed = (s) => Math.max(0.95, Math.min(1.05, Number(s) || 1));

/** where the model files are: { model, voices, dir } or null (+ the folders searched) */
export function findModels(cfg = {}, { exists = fs.existsSync } = {}) {
  const dirs = modelDirs(cfg);
  const want = String(cfg.model || 'auto').toLowerCase();
  const order = want === 'int8' ? ['int8'] : want === 'full' || want === 'fp32' ? ['full'] : ['full', 'int8'];
  const voicesAt = dirs.map((d) => path.join(d, MODEL_FILES.voices)).find((f) => exists(f));
  for (const kind of order) for (const d of dirs) {
    const m = path.join(d, MODEL_FILES[kind]);
    if (exists(m) && voicesAt) return { model: m, voices: voicesAt, kind, dirs };
  }
  return { model: null, voices: voicesAt || null, kind: null, dirs };
}

/** the Python to run: config, then live/tts/.venv, then python3 / python on PATH */
export function findPython(cfg = {}, { exists = fs.existsSync, platform = process.platform } = {}) {
  // a path in config.json is relative to the live folder (a bare name like "py" / "python3" is looked up on PATH)
  if (cfg.python) return { cmd: /[\\/]/.test(cfg.python) ? path.resolve(LIVE_DIR, cfg.python) : cfg.python, args: [], from: 'config' };
  const venv = platform === 'win32' ? path.join(HERE, '.venv', 'Scripts', 'python.exe') : path.join(HERE, '.venv', 'bin', 'python');
  if (exists(venv)) return { cmd: venv, args: [], from: 'venv' };
  return { cmd: platform === 'win32' ? 'python' : 'python3', args: [], from: 'path' };
}

/** cache key of one line: text + every setting that changes the sound */
export function cacheKey(text, { speed = 1, model = '', f0 = 'harvest', voice = '' } = {}) {
  const parts = [2, VOICE_RECIPE, path.basename(model || ''), f0, clampSpeed(speed).toFixed(3), String(text)];
  if (voice) parts.push(String(voice));        // the free voice: speaker + pitch
  return crypto.createHash('sha1').update(JSON.stringify(parts)).digest('hex');
}

/**
 * Which engine makes a /tts line: the neural voice whenever it is ready (and not switched off, and the request did not
 * ask for ?engine=sapi), else Windows' own voices (System.Speech) on Windows, else none (the overlay then uses its
 * browser voices).
 */
export function chooseEngine({ want = '', neural = 'off', platform = process.platform } = {}) {
  if (String(want).toLowerCase() !== 'sapi' && neural === 'ready') return 'neural';
  if (platform === 'win32') return 'windows';
  return 'none';
}
/** one line for the server window / status.json: which voice is talking, and why */
export function describeVoice(st = {}, platform = process.platform) {
  if (st.state === 'ready' && st.backend === 'piper') return `neural voice ready (free voice LibriTTS-R #${st.speaker ?? '?'} + youthify, pitch ${st.f0 || '?'}, ~${st.rtf ?? '?'}x real time)`;
  if (st.state === 'ready' && st.backend === 'cloud') return `neural voice ready (cloud ${VOICE_RECIPE.voice} + youthify on this PC, pitch ${st.f0 || '?'}, ~${st.rtf ?? '?'}x real time)`;
  if (st.state === 'ready') return `neural voice ready (${VOICE_RECIPE.voice} + youthify, ${st.model || 'model'}, ${st.threads || '?'} threads, ~${st.rtf ?? '?'}x real time)`;
  if (st.state === 'starting') return 'neural voice loading… (a few seconds)';
  if (st.state === 'off') return 'neural voice not started yet (it starts with the first spoken line)';
  // one voice only: no other voice stands in — the lines are shown without a voice until the ONE voice works again
  if (st.oneVoice && st.state !== 'disabled') return `neural voice not working because ${st.reason || 'it is off'}: lines are shown without a voice until it is back (one voice only, never another voice)`;
  const fb = platform === 'win32' ? 'windows voices' : 'browser voices';
  return `fallback: ${fb} because ${st.reason || 'the neural voice is off'}`;
}

/** seconds of a 16-bit mono PCM WAV at the voice's rate, from its size */
export const wavSeconds = (bytes, sr = VOICE_RECIPE.sr) => Math.max(0, (bytes - 44) / 2 / sr);

export class NeuralVoice extends EventEmitter {
  /**
   * @param opts.cfg      tts.neural settings (NEURAL_DEFAULTS)
   * @param opts.spawn    child_process.spawn (tests pass a fake worker)
   * @param opts.cacheDir where WAVs go (default live/tts/cache)
   * @param opts.find     { models, python } overrides (tests)
   */
  constructor({ cfg = {}, log = () => {}, warn = () => {}, spawn = nodeSpawn, cacheDir = path.join(HERE, 'cache'), find = {}, env = null } = {}) {
    super();
    this.env = env;                       // tests pass their own; else process.env (live/.env is loaded into it)
    this.cfg = { ...NEURAL_DEFAULTS, ...(cfg || {}) };
    this.log = log; this.warn = warn; this.spawnFn = spawn; this.cacheDir = cacheDir; this.find = find;
    this.state = this.cfg.enabled === false ? 'disabled' : 'off';
    this.reason = this.cfg.enabled === false ? 'tts.neural.enabled is false' : '';
    this.info = null; this.proc = null; this.buf = '';
    this.queue = []; this.current = null; this.seq = 0;
    this.inflight = new Map();            // key → Promise (a prefetch and the real request share one render)
    this.restarts = 0; this.renders = 0; this.totalMs = 0; this.cacheHits = 0; this.fails = 0;
    this._settled = null; this._settledP = null;
  }
  get ready() { return this.state === 'ready'; }
  /** resolves when start-up is over (ready / failed) or after `ms` (one shared 'settled' listener, however many wait) */
  whenSettled(ms = 30000) {
    if (this.state !== 'starting') return Promise.resolve(this.state);
    if (!this._settledP) {
      this._settledP = new Promise((r) => this.once('settled', () => { this._settledP = null; r(); }));
    }
    return Promise.race([this._settledP.then(() => this.state), new Promise((r) => setTimeout(() => r(this.state), ms).unref?.())]);
  }
  status() {
    return { state: this.state, reason: this.reason || undefined, backend: this.backend || pickBackend(this.cfg, this.env || process.env),
      model: this.info?.model, voice: this.info?.voice || VOICE_RECIPE.voice, speaker: this.backend === 'piper' ? Number(this.cfg.piperSpeaker ?? 631) : undefined, rtf: this.info?.rtf, f0: this.info?.f0,
      threads: this.info?.threads, warmMs: this.info?.warmMs, renders: this.renders, avgMs: this.renders ? Math.round(this.totalMs / this.renders) : undefined,
      cacheHits: this.cacheHits, restarts: this.restarts, oneVoice: this.cfg.oneVoice !== false || undefined };
  }
  /**
   * ONE VOICE ONLY: a voice that failed (crashed too often, loaded too slowly) is started again — at most once every
   * `minGapMs` — instead of handing its lines to another voice. Not for what trying again cannot fix (not installed,
   * no Python, no cloud key). Returns true when it started it again.
   */
  revive(minGapMs = 60000, now = Date.now()) {
    if (this.state !== 'failed' || this.cfg.oneVoice === false) return false;
    if (/not installed|missing|not found|no DEEPINFRA|could not start Python/i.test(this.reason || '')) return false;
    if (this._revivedAt && now - this._revivedAt < minGapMs) return false;
    this._revivedAt = now; this.restarts = 0;
    this.warn(`Neural voice: trying it again (${this.reason}). No other voice is used meanwhile.`);
    this.state = 'off'; this.reason = '';
    this.start();
    return true;
  }
  _fail(reason) {
    this.state = 'failed'; this.reason = reason;
    this.emit('settled'); this.emit('status', this.status());
    for (const j of this.queue.splice(0)) j.reject(new Error(reason));
  }
  /** spawn the worker (once; again after a crash). Never throws. */
  start() {
    if (this.state === 'disabled' || this.state === 'starting' || this.state === 'ready') return this;
    const piper = this.find.piper || findPiper(this.cfg);
    this.backend = this.forced || pickBackend(this.cfg, this.env || process.env, { piper: !!piper.model, cpus: this.find.cpus || os.cpus().length });
    const auto = String(this.cfg.engine || 'auto').toLowerCase() === 'auto';
    if (this.backend === 'local' && auto && piper.model && !(this.find.models || findModels(this.cfg)).model) this.backend = 'piper';   // Kokoro not installed
    if (this.backend === 'piper' && !piper.model) {
      this._fail('the free voice is not installed (run: npm run setup-voice)');
      return this;
    }
    if (this.backend === 'cloud' && !cloudKeyName(this.env || process.env)) {
      this._fail('tts.neural.engine is "cloud" but there is no DEEPINFRA_API_KEY in live/.env');
      return this;
    }
    const models = this.backend === 'cloud' ? { model: 'cloud:' + this.cfg.cloudModel, voices: '' }
      : this.backend === 'piper' ? { model: piper.model, voices: '' } : (this.find.models || findModels(this.cfg));
    if (!models.model) {
      this._fail(models.voices ? 'the voice model file is missing (run: npm run setup-voice)' : 'the voice model files are not installed (run: npm run setup-voice)');
      return this;
    }
    this.models = models;
    const py = this.find.python || findPython(this.cfg);
    try { fs.mkdirSync(this.cacheDir, { recursive: true }); } catch { /* render reports it */ }
    this.prune();
    this.state = 'starting'; this.reason = ''; this.buf = '';
    const f0 = ['dio', 'dio-fast', 'harvest'].includes(this.cfg.f0) ? this.cfg.f0 : 'auto';
    const spk = Number(this.cfg.piperSpeaker ?? 631), pitch = piperPitch(this.cfg);
    this.voiceTag = this.backend === 'piper' ? `${spk}@${pitch}` : '';
    const args = this.backend === 'cloud'
      ? [...py.args, '-u', WORKER, '--engine', 'cloud', '--cloud-url', this.cfg.cloudUrl, '--cloud-model', this.cfg.cloudModel, '--f0', f0]
      : this.backend === 'piper'
      ? [...py.args, '-u', WORKER, '--engine', 'piper', '--piper-model', models.model, '--piper-speaker', String(spk), '--youth-pitch', String(pitch), '--threads', String(this.cfg.threads || 0), '--f0', f0]
      : [...py.args, '-u', WORKER, '--model', models.model, '--voices', models.voices, '--threads', String(this.cfg.threads || 0), '--f0', f0];
    let p;
    try {
      p = this.spawnFn(py.cmd, args, { cwd: HERE, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...(this.env || process.env), PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' } });
    } catch (e) { this._fail(`could not start Python (${e.code || e.message})`); return this; }
    this.proc = p;
    // CPU priority (cfg.priority): NORMAL by default — below-normal starved the voice whenever a gift effect made the
    // browser busy (a 2-core laptop), and normal cost no frames there
    try { if (p.pid) os.setPriority(p.pid, workerPriority(this.cfg.priority)); } catch { /* optional */ }
    // a slow first load: one voice only → keep waiting (a warning each startTimeoutSec, given up after 3x); else fail
    let startTimer = null, loadWaits = 0;
    const onLoadTimeout = () => {
      if (this.state !== 'starting' || this.proc !== p) return;
      if (this.cfg.oneVoice !== false && ++loadWaits < 3) {
        this.warn(`Neural voice: still loading after ${loadWaits * this.cfg.startTimeoutSec} s (a slow or busy PC); waiting for it — no other voice is used.`);
        startTimer = setTimeout(onLoadTimeout, this.cfg.startTimeoutSec * 1000); startTimer.unref?.();
        return;
      }
      this._fail('the voice took too long to load'); try { p.kill(); } catch { /* gone */ }
    };
    startTimer = setTimeout(onLoadTimeout, this.cfg.startTimeoutSec * 1000);
    startTimer.unref?.();
    let errTail = '';
    p.stdout?.on('data', (d) => this._onData(d, p));
    p.stderr?.on('data', (d) => { errTail = (errTail + d).slice(-600); });
    p.on('error', (e) => {
      clearTimeout(startTimer);
      if (this.proc !== p) return;
      this.proc = null;
      this._fail(e.code === 'ENOENT' ? `Python was not found (${py.from === 'path' ? 'install Python 3, then run: npm run setup-voice' : 'run: npm run setup-voice'})` : `could not start Python (${e.code || e.message})`);
    });
    p.on('exit', (code) => {
      clearTimeout(startTimer);
      if (this.proc !== p) return;
      this.proc = null;
      const was = this.state;
      const cur = this.current; this.current = null;
      if (cur) cur.reject(new Error('the voice worker stopped'));
      if (was === 'starting') {
        if (this.state === 'starting') this._fail(this.fatal || `the voice worker stopped while loading (exit ${code}${errTail ? ': ' + lastLine(errTail) : ''})`);
        return;
      }
      if (was === 'ready' && !this.stopping) {
        this.restarts++;
        if (this.restarts > 3) { this._fail('the voice worker crashed too often'); return; }
        this.warn(`Neural voice stopped (exit ${code}); restarting it (${this.restarts}/3). ${this.cfg.oneVoice !== false ? 'Lines meanwhile wait for it (no other voice).' : 'Lines meanwhile use the fallback voice.'}`);
        this.state = 'off';
        for (const j of this.queue.splice(0)) j.reject(new Error('restarting'));
        setTimeout(() => this.start(), 1500 * this.restarts).unref?.();
      }
    });
    return this;
  }
  _onData(d, p) {
    this.buf += d;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
      if (!line) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.type === 'ready') {
        const max = Number(this.cfg.maxRtf) || 0, rtf = Number(m.rtf) || 0;
        if (max > 0 && rtf > max) {
          // too slow to keep up with a live chat (e.g. a 2-core Celeron at ~20x): don't make viewers wait for every line
          const piper = this.find.piper || findPiper(this.cfg);
          if (this.backend === 'local' && String(this.cfg.engine || 'auto').toLowerCase() === 'auto' && piper.model) {
            // Kokoro is too slow here, the free voice is ~10x cheaper: switch to it
            this.warn(`Neural voice: this PC is too slow for Kokoro (~${rtf.toFixed(1)}x real time); switching to the free voice.`);
            this.proc = null; try { p.kill(); } catch { /* gone */ }
            this.forced = 'piper'; this.state = 'off';
            this.start();
            continue;
          }
          if (this.cfg.oneVoice === false) {
            this.info = m; this.stopping = true; try { p.kill(); } catch { /* gone */ }
            this._fail(`this PC is too slow for the neural voice (~${rtf.toFixed(1)}x real time, needs under ${max}x), so the Windows voice is used`);
            continue;
          }
          // one voice only: keep it (lines may come a bit late; plug the laptop in / close other programs)
          this.warn(`Neural voice: this PC is slow for it right now (~${rtf.toFixed(1)}x real time; plug the laptop in for speed). Keeping the one voice anyway.`);
        }
        this.info = m; this.state = 'ready'; this.reason = '';
        this.emit('settled'); this.emit('status', this.status());
        const t = setTimeout(() => { if (this.state === 'ready' && this.proc === p) { this._warm(); this._pump(); } }, (Number(this.cfg.warmAfterSec) || 0) * 1000);
        t.unref?.();
        this._pump();
      } else if (m.type === 'fatal') {
        this.fatal = String(m.error || 'the voice worker failed');
        if (this.state === 'starting') this._fail(this.fatal);
      } else if (this.current && m.id === this.current.id) {
        const job = this.current; this.current = null; clearTimeout(job.timer);
        if (m.ok) { if (!job.warm) { this.renders++; this.totalMs += Number(m.ms) || 0; } job.resolve(m); }
        else { if (!job.warm) this.fails++; job.reject(new Error(String(m.error || 'render failed'))); }
        this._pump();
      }
    }
    void p;
  }
  _pump() {
    if (this.current || !this.queue.length || this.state !== 'ready' || !this.proc) return;
    const job = this.current = this.queue.shift();
    const soft = this.cfg.timeoutSec * 1000;
    job.timer = setTimeout(() => {
      if (this.current !== job) return;
      if (job.warm) { this.current = null; job.reject(new Error('warm-up skipped')); this._pump(); return; }   // never worth a wait
      job.reject(new Error('the voice took too long'));
      if (this.cfg.oneVoice !== false) {
        // ONE VOICE ONLY: the line waited for is given up (the overlay shows it without a voice), but the worker is
        // NOT restarted: it is still working, only slow (a busy PC), and a reload costs minutes of silence there. It
        // finishes the line (the WAV still lands in the cache). Only a line still not done after stuckSec → restart.
        const hard = Math.max(soft * 2, (Number(this.cfg.stuckSec) || 120) * 1000);
        this.warn(`Neural voice: a line took over ${this.cfg.timeoutSec} s (a busy PC); skipping it — the worker keeps going.`);
        job.timer = setTimeout(() => {
          if (this.current !== job) return;
          this.current = null;
          this.warn(`Neural voice: one line has taken over ${Math.round(hard / 1000)} s — the worker seems stuck; restarting it.`);
          try { this.proc?.kill(); } catch { /* gone */ }
        }, hard - soft);
        job.timer.unref?.();
        return;
      }
      this.current = null;
      this.warn('Neural voice: a line took too long; restarting the worker.');
      try { this.proc?.kill(); } catch { /* gone */ }
    }, soft);
    job.timer.unref?.();
    const msg = job.warm ? { id: job.id, cmd: 'warm', text: job.text, speed: job.speed } : { id: job.id, text: job.text, speed: job.speed, out: job.out };
    try { this.proc.stdin.write(JSON.stringify(msg) + '\n'); }
    catch (e) { clearTimeout(job.timer); this.current = null; job.reject(e); this._pump(); }
  }
  /** queue the warm-up lines (cfg.warmLines): made into the worker's sentence cache only, after every real line */
  _warm() {
    for (const t of Array.isArray(this.cfg.warmLines) ? this.cfg.warmLines.slice(0, 20) : []) {
      const text = String(t || '').trim().slice(0, 120);
      if (text) this._enqueue({ id: ++this.seq, text, speed: 1, warm: true, key: 'warm:' + text, resolve() {}, reject() {}, urgent: false });
    }
  }
  /**
   * text → { file, dur, cached, ms } (a cached WAV comes back at once). urgent: a line that is to be said NOW (the
   * overlay plays it as soon as it is here) goes ahead of the prefetches (lines made early, for later) still waiting.
   */
  render(text, { speed = 1, urgent = false } = {}) {
    const t = String(text || '').trim().slice(0, 400);
    if (!t) return Promise.reject(new Error('missing text'));
    const sp = clampSpeed(speed);
    const key = cacheKey(t, { speed: sp, model: this.models?.model || this.find.models?.model || '', f0: this.info?.f0 || this.cfg.f0, voice: this.voiceTag || '' });
    const file = path.join(this.cacheDir, `${key}.wav`);
    try {
      const st = fs.statSync(file);
      if (st.size > 44) { this.cacheHits++; try { fs.utimesSync(file, new Date(), new Date()); } catch { /* fine */ } return Promise.resolve({ file, dur: wavSeconds(st.size), cached: true, ms: 0, key }); }
    } catch { /* not cached yet */ }
    if (this.inflight.has(key)) { if (urgent) this._promote(key); return this.inflight.get(key); }
    if (this.state !== 'ready') return Promise.reject(new Error(this.reason || `voice ${this.state}`));
    const p = new Promise((resolve, reject) => {
      this._enqueue({ id: ++this.seq, text: t, speed: sp, out: file, key, resolve, reject, urgent: !!urgent });
      this._pump();
    }).then((m) => ({ file, dur: Number(m.dur) || 0, cached: false, ms: Number(m.ms) || 0, key }))
      .finally(() => { this.inflight.delete(key); if (this.renders % 50 === 0) this.prune(); });
    this.inflight.set(key, p);
    return p;
  }
  /** urgent lines after the other urgent ones, ahead of every prefetch; prefetches in the order asked */
  _enqueue(job) {
    // urgent → before the first non-urgent; a prefetch → before the warm-up lines; a warm-up line → last
    const i = job.urgent ? this.queue.findIndex((j) => !j.urgent) : job.warm ? -1 : this.queue.findIndex((j) => j.warm);
    this.queue.splice(i < 0 ? this.queue.length : i, 0, job);
  }
  /** a prefetched line that is now wanted right away moves up (the one being made is never interrupted) */
  _promote(key) {
    const i = this.queue.findIndex((j) => j.key === key && !j.urgent);
    if (i < 0) return;
    const [job] = this.queue.splice(i, 1);
    job.urgent = true; this._enqueue(job);
  }
  /** keep the newest `cacheFiles` WAVs */
  prune() {
    try {
      const files = fs.readdirSync(this.cacheDir).filter((f) => /^[0-9a-f]{40}\.wav$/.test(f))
        .map((f) => { const p = path.join(this.cacheDir, f); try { return { p, t: fs.statSync(p).mtimeMs }; } catch { return null; } }).filter(Boolean)
        .sort((a, b) => b.t - a.t);
      for (const f of files.slice(Math.max(20, Number(this.cfg.cacheFiles) || 400))) fs.rm(f.p, { force: true }, () => {});
    } catch { /* no cache yet */ }
  }
  stop() {
    this.stopping = true;
    const p = this.proc; this.proc = null;
    if (p) { try { p.stdin.write('{"cmd":"quit"}\n'); } catch { /* gone */ } setTimeout(() => { try { p.kill(); } catch { /* gone */ } }, 800).unref?.(); }
    for (const j of this.queue.splice(0)) j.reject(new Error('stopped'));
    if (this.current) { clearTimeout(this.current.timer); this.current.reject(new Error('stopped')); this.current = null; }
  }
}
const lastLine = (s) => String(s).trim().split(/\r?\n/).pop().slice(0, 200);

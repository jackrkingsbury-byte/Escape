#!/usr/bin/env node
// `npm run setup-voice` - installs the ONE neural voice (Kokoro am_fenrir + youthify) and the free voice for slow PCs
// (Piper LibriTTS-R speaker 631 + youthify, CC BY 4.0).
//  - Windows: runs tts/setup_voice.ps1 (the real installer; see that file).
//  - macOS / Linux: does the same steps here (Python check, tts/.venv, pip packages, model files, test line).
// Safe to run again: every finished step is skipped. Flags: --fast (also get the 310 MB full model), --force (reinstall packages).
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.dirname(HERE);
const args = process.argv.slice(2);
const flag = (n) => args.some((a) => a.replace(/^-+/, '').toLowerCase() === n);

if (process.platform === 'win32') {
  const ps = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(HERE, 'setup_voice.ps1')];
  if (flag('fast')) ps.push('-Fast');
  if (flag('force')) ps.push('-Force');
  const r = spawnSync('powershell.exe', ps, { stdio: 'inherit', cwd: LIVE });
  process.exit(r.status ?? 1);
}

const RELEASE = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0';
const PIPER = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/libritts_r/medium';
const MODEL_FILES = [
  { name: 'en_US-libritts_r-medium.onnx', size: 78580914, sha: '10bb85e071d616fcf4071f369f1799d0491492ab3c5d552ec19fb548fac13195', base: PIPER },
  { name: 'en_US-libritts_r-medium.onnx.json', size: 20123, sha: 'b471dc60d2d8335e819c393d196d6fbf792817f40051257b269878505bc9afb3', base: PIPER },
  { name: 'voices-v1.0.bin', size: 28214398, sha: 'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d' },
  { name: 'kokoro-v1.0.int8.onnx', size: 92361271, sha: '6e742170d309016e5891a994e1ce1559c702a2ccd0075e67ef7157974f6406cb' },
  { name: 'kokoro-v1.0.onnx', size: 325532387, sha: '7d5df8ecf7d4b1878015a32686053fd0eebe2bc377234608764cc0ef3636a6c5', fast: true },
];
// setuptools < 81: pyworld 0.3.5 still imports pkg_resources (removed from newer setuptools; Python 3.12+ venvs have none)
const PACKAGES = ['kokoro-onnx==0.6.1', 'piper-tts==1.9.0', 'pyworld==0.3.5', 'soundfile', 'numpy', 'setuptools<81'];
const VENV = path.join(HERE, '.venv');
const VPY = path.join(VENV, 'bin', 'python');
const MODELS = path.join(HERE, 'models');
const REPO_MODELS = path.join(path.dirname(LIVE), 'models');

const step = (n, t) => console.log(`\n[${n}/6] ${t}`);
const ok = (t) => console.log(`      OK  ${t}`);
const info = (t) => console.log(`      ${t}`);
function fail(t) {
  console.log(`\n  !! ${t}\n     Nothing is broken: the overlay keeps using the other voices until this works.\n`);
  process.exit(1);
}
const run = (cmd, a, o = {}) => spawnSync(cmd, a, { encoding: 'utf8', ...o });
function pyVersion(cmd) {
  const r = run(cmd, ['-c', "import sys; print('%d.%d' % sys.version_info[:2])"]);
  const v = (r.stdout || '').trim();
  return r.status === 0 && /^3\.(1[0-3])$/.test(v) ? v : null;
}
function findModel(name, size) {
  for (const d of [MODELS, REPO_MODELS]) {
    const f = path.join(d, name);
    try { if (fs.statSync(f).size === size) return f; } catch {}
  }
  return null;
}
async function download(m) {
  const dest = path.join(MODELS, m.name);
  const part = dest + '.part';
  const res = await fetch(`${m.base || RELEASE}/${m.name}`);
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
  const hash = createHash('sha256');
  const out = fs.createWriteStream(part);
  let got = 0, shown = 0;
  for await (const chunk of res.body) {
    hash.update(chunk); got += chunk.length;
    if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
    if (got - shown > 25e6) { shown = got; info(`  ${Math.round(got / 1e6)} / ${Math.round(m.size / 1e6)} MB`); }
  }
  await new Promise((r, j) => out.end((e) => (e ? j(e) : r())));
  if (got !== m.size || hash.digest('hex') !== m.sha) { fs.rmSync(part, { force: true }); throw new Error(`incomplete download (${got} bytes)`); }
  fs.renameSync(part, dest);
}

console.log('\n  In This Town LIVE - installing the neural voice (one time)\n  Folder: ' + LIVE);

step(1, 'Looking for Python 3 (3.10 - 3.13)...');
let py = fs.existsSync(VPY) && pyVersion(VPY) ? VPY : null;
if (py) ok("the voice's own Python is already there");
else {
  for (const c of ['python3.12', 'python3.11', 'python3.13', 'python3.10', 'python3', 'python']) { if (pyVersion(c)) { py = c; break; } }
  if (!py) fail('Python 3.10 - 3.13 was not found. Install it from https://www.python.org/downloads/ (or your package manager), then run npm run setup-voice again.');
  ok(`found Python ${pyVersion(py)} (${py})`);
}

step(2, 'Making the voice its own Python folder (tts/.venv)...');
if (fs.existsSync(VPY)) ok('already there');
else {
  const r = run(py, ['-m', 'venv', VENV], { stdio: 'inherit' });
  if (r.status !== 0 || !fs.existsSync(VPY)) fail('Could not make tts/.venv (python -m venv failed; on Debian/Ubuntu: sudo apt install python3-venv).');
  ok('made tts/.venv');
}

step(3, 'Installing the voice packages (kokoro-onnx, piper-tts, pyworld, soundfile, numpy)...');
const CHECK = 'import warnings; warnings.simplefilter("ignore"); import kokoro_onnx, piper_tts, pyworld, onnxruntime, numpy, soundfile; print("ok")';
const have = () => (run(VPY, ['-c', CHECK]).stdout || '').trim() === 'ok';
if (!flag('force') && have()) ok('already installed');
else {
  // Windows has ready-made wheels for everything (the .ps1 uses --only-binary); on macOS / Linux pyworld is built from
  // source (needs a C compiler: Xcode command line tools / build-essential + python3-dev)
  info('downloading about 60 MB of packages (pyworld is compiled here), this takes a minute or two...');
  run(VPY, ['-m', 'pip', 'install', '--disable-pip-version-check', '--upgrade', 'pip']);
  const r = run(VPY, ['-m', 'pip', 'install', '--disable-pip-version-check', '--prefer-binary', ...PACKAGES], { stdio: 'inherit' });
  if (r.status !== 0) fail('pip could not install the packages. Check the internet connection (and that a C compiler is installed: xcode-select --install / sudo apt install build-essential python3-dev), then run npm run setup-voice again.');
  if (!have()) fail('The packages installed, but Python cannot load them. Try: npm run setup-voice -- --force');
  ok('installed');
}

step(4, 'Getting the voice model files...');
fs.mkdirSync(MODELS, { recursive: true });
for (const m of MODEL_FILES) {
  if (m.fast && !flag('fast') && !findModel(m.name, m.size)) continue;
  const found = findModel(m.name, m.size);
  if (found) { ok(`${m.name} is already there (${found})`); continue; }
  info(`downloading ${m.name} (${m.size < 1048576 ? Math.ceil(m.size / 1024) + ' KB' : Math.round(m.size / 1048576) + ' MB'}) from ${m.base ? 'the Piper voices on Hugging Face' : 'the kokoro-onnx GitHub release'}...`);
  try { await download(m); ok(`${m.name} downloaded and checked`); }
  catch (e) {
    if (m.fast) { info(`could not get the full model (${e.message}). The small model works too (a bit slower).`); continue; }
    fail(`Could not download ${m.name}: ${e.message}`);
  }
}
const voices = findModel('voices-v1.0.bin', 28214398);
const model = findModel('kokoro-v1.0.onnx', 325532387) || findModel('kokoro-v1.0.int8.onnx', 92361271);
if (!voices || !model) fail('The model files are missing. Run npm run setup-voice again.');
const piperModel = findModel('en_US-libritts_r-medium.onnx', 78580914);
if (!piperModel || !findModel('en_US-libritts_r-medium.onnx.json', 20123)) fail('The free voice files are missing. Run npm run setup-voice again.');

/** one test line through the real worker → { ready, line } */
function sayTest(workerArgs, out) {
  const req = JSON.stringify({ id: 1, text: 'In this town, the new voice works. Welcome!', out }) + '\n';
  const r = run(VPY, ['-u', path.join(HERE, 'voice_server.py'), ...workerArgs], { input: req, timeout: 300000 });
  let ready = null, line = null;
  for (const l of (r.stdout || '').split('\n')) {
    let j; try { j = JSON.parse(l); } catch { continue; }
    if (j.type === 'ready') ready = j;
    if (j.type === 'fatal') fail(`The voice did not start: ${j.error}`);
    if (j.id === 1) line = j;
  }
  if (!ready || !line?.ok) fail('The voice did not answer. Run npm run setup-voice again; if it keeps failing, add --force.');
  ok(`model ${ready.model}, ${ready.threads} threads, pitch tracker ${ready.f0}, loaded in ${(ready.loadMs / 1000).toFixed(1)} s`);
  ok(`test line: ${line.dur.toFixed(1)} s of speech made in ${(line.ms / 1000).toFixed(1)} s (about ${(line.ms / 1000 / Math.max(0.1, line.dur)).toFixed(2)} s of work per second of speech)`);
  info(`listen to it: ${out}`);
  return { ready, line };
}

step(5, 'Saying a test line with the free voice (Piper LibriTTS-R #631 + youthify)...');
sayTest(['--engine', 'piper', '--piper-model', piperModel, '--piper-speaker', '631', '--youth-pitch', '1.953', '--f0', 'auto'], path.join(MODELS, 'setup_test_free.wav'));

step(6, 'Saying a test line with Kokoro (the first start loads the model)...');
if (os.cpus().length <= 2) info('skipped: this PC has 2 cores, so the overlay uses the free voice (Kokoro would be too slow here)');
else sayTest(['--model', model, '--voices', voices, '--f0', 'auto'], path.join(MODELS, 'setup_test.wav'));
console.log('\n  Done! The neural voice is installed. Start the overlay as usual (npm start); the server says: Voice: neural voice ready\n');

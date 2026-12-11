// Windows' own voice (System.Speech), kept WARM: one PowerShell process loads the speech library once and then turns
// one JSON line into one WAV file, again and again. Starting a fresh PowerShell for every line cost ~7-10 s on a 2-core
// Celeron (PowerShell start-up + loading System.Speech); a warm one makes a line in well under a second.
//
//   const sapi = new SapiVoice({ warn });
//   await sapi.speak({ text, out, voice, rate })   // writes the WAV at `out` (rejects on failure / timeout)
//   await sapi.voices()                            // ['Microsoft David Desktop', ...]
//
// The text travels as JSON on stdin (never inside a command line), so it cannot inject anything. A crashed worker is
// started again on the next line (at most 5 times; after that every line uses the old one-PowerShell-per-line way).
import { spawn as nodeSpawn } from 'node:child_process';

/** the worker script (PowerShell 5.1 compatible, ASCII only) */
export const PS_WORKER = String.raw`$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Speech
function New-Synth([string]$want) {
  $n = New-Object System.Speech.Synthesis.SpeechSynthesizer
  if ($want) {
    try {
      $v = $n.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Name -like ('*' + $want + '*') } | Select-Object -First 1
      if ($v) { $n.SelectVoice($v.VoiceInfo.Name) }
    } catch { }
  }
  return $n
}
$cur = ''
$s = New-Synth ''
[Console]::Out.WriteLine('{"type":"ready"}'); [Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($line -eq $null) { break }
  $line = $line.Trim([char]0xFEFF).Trim()
  if (-not $line) { continue }
  $id = 0
  try {
    $r = $line | ConvertFrom-Json
    $id = [int]$r.id
    if ($r.cmd -eq 'quit') { break }
    if ($r.cmd -eq 'voices') {
      $names = @($s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name })
      [Console]::Out.WriteLine((@{ id = $id; ok = $true; voices = $names } | ConvertTo-Json -Compress))
    } else {
      $want = [string]$r.voice
      if ($want -ne $cur) { $s.Dispose(); $s = New-Synth $want; $cur = $want }
      $s.Rate = [Math]::Max(-10, [Math]::Min(10, [int]$r.rate))
      $s.Volume = 100
      $s.SetOutputToWaveFile([string]$r.out)
      try { $s.Speak([string]$r.text) } finally { $s.SetOutputToNull() }
      [Console]::Out.WriteLine('{"id":' + $id + ',"ok":true}')
    }
  } catch {
    $msg = ($_.Exception.Message -replace '[^ -~]', ' ')
    [Console]::Out.WriteLine((@{ id = $id; ok = $false; error = $msg } | ConvertTo-Json -Compress))
  }
  [Console]::Out.Flush()
}
$s.Dispose()`;

/** -EncodedCommand wants the script as base64 UTF-16LE (no quoting problems at all) */
export const encodePs = (script) => Buffer.from(script, 'utf16le').toString('base64');

export class SapiVoice {
  constructor({ spawn = nodeSpawn, warn = () => {}, timeoutMs = 20000, startTimeoutMs = 60000 } = {}) {
    this.spawnFn = spawn; this.warn = warn; this.timeoutMs = timeoutMs; this.startTimeoutMs = startTimeoutMs;
    this.proc = null; this.ready = false; this.buf = ''; this.seq = 0;
    this.queue = []; this.current = null; this.crashes = 0; this.waiters = [];
  }
  /** true when the warm worker gave up (too many crashes): the caller uses the one-shot PowerShell instead */
  get broken() { return this.crashes > 5; }
  start() {
    if (this.proc || this.broken) return this;
    this.ready = false; this.buf = '';
    let p;
    try {
      p = this.spawnFn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodePs(PS_WORKER)],
        { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
    } catch (e) { this._died(null, `could not start PowerShell (${e.code || e.message})`); return this; }
    this.proc = p;
    this._hold();
    const t = setTimeout(() => { if (this.proc === p && !this.ready) { try { p.kill(); } catch { /* gone */ } } }, this.startTimeoutMs);
    t.unref?.();
    let err = '';
    p.stdout?.on('data', (d) => this._onData(d, p));
    p.stderr?.on('data', (d) => { err = (err + d).slice(-400); });
    p.on('error', (e) => { clearTimeout(t); this._died(p, e.code || e.message); });
    p.on('exit', (code) => { clearTimeout(t); this._died(p, `exit ${code}${err ? ': ' + err.trim().split(/\r?\n/).pop() : ''}`); });
    return this;
  }
  _died(p, why) {
    if (p && this.proc !== p) return;
    this.proc = null; this.ready = false; this.crashes++;
    const cur = this.current; this.current = null;
    if (cur) { clearTimeout(cur.timer); cur.reject(new Error(`Windows voice stopped (${why})`)); }
    for (const w of this.waiters.splice(0)) w(false);
    if (this.broken) {
      this.warn(`Windows voice: the warm worker keeps stopping (${why}); using one PowerShell per line instead.`);
      for (const j of this.queue.splice(0)) j.reject(new Error('Windows voice worker stopped'));
    } else if (this.queue.length) this.start();     // lines still waiting: try again with a fresh worker
  }
  _onData(d, p) {
    this.buf += d;
    let i;
    while ((i = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1);
      if (!line) continue;
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.type === 'ready') { this.ready = true; for (const w of this.waiters.splice(0)) w(true); this._pump(); continue; }
      const job = this.current;
      if (job && m.id === job.id) {
        this.current = null; clearTimeout(job.timer);
        if (m.ok) { this.crashes = 0; job.resolve(m); } else job.reject(new Error(String(m.error || 'Windows voice failed')));
        this._pump();
      }
    }
    void p;
    this._hold();
  }
  /** an idle worker must never keep Node running (a test run hung on one for 25 min): the process and its pipes
   *  only hold Node open while a line is queued or being made */
  _hold() {
    const p = this.proc; if (!p) return;
    const f = this.current || this.queue.length ? 'ref' : 'unref';
    for (const o of [p, p.stdin, p.stdout, p.stderr]) { try { o?.[f]?.(); } catch { /* not a handle */ } }
  }
  _pump() {
    this._hold();
    if (this.current || !this.queue.length || !this.ready || !this.proc) return;
    const job = this.current = this.queue.shift();
    job.timer = setTimeout(() => {
      if (this.current !== job) return;
      this.current = null; job.reject(new Error('Windows voice took too long'));
      try { this.proc?.kill(); } catch { /* gone */ }     // a stuck worker is replaced
    }, this.timeoutMs);
    job.timer.unref?.();
    this._hold();
    try { this.proc.stdin.write(JSON.stringify(job.msg) + '\n'); }
    catch (e) { clearTimeout(job.timer); this.current = null; job.reject(e); this._pump(); }
  }
  _send(msg) {
    if (this.broken) return Promise.reject(new Error('Windows voice worker stopped'));
    return new Promise((resolve, reject) => {
      this.queue.push({ id: msg.id, msg, resolve, reject });
      this.start(); this._pump();
    });
  }
  /** resolves true once the worker is loaded (false if it died first) — used to warm it up before the first line */
  whenReady() {
    if (this.ready) return Promise.resolve(true);
    if (this.broken) return Promise.resolve(false);
    this.start();
    return new Promise((r) => this.waiters.push(r));
  }
  speak({ text, out, voice = '', rate = 0 }) {
    const id = ++this.seq;
    return this._send({ id, text: String(text), out: String(out), voice: String(voice || ''), rate: Math.round(Number(rate) || 0) });
  }
  async voices() {
    const id = ++this.seq;
    const m = await this._send({ id, cmd: 'voices' });
    return Array.isArray(m.voices) ? m.voices : m.voices ? [m.voices] : [];
  }
  stop() {
    const p = this.proc; this.proc = null; this.ready = false;
    if (p) { try { p.stdin.write('{"id":0,"cmd":"quit"}\n'); } catch { /* gone */ } setTimeout(() => { try { p.kill(); } catch { /* gone */ } }, 500).unref?.(); }
    for (const j of this.queue.splice(0)) j.reject(new Error('stopped'));
    if (this.current) { clearTimeout(this.current.timer); this.current.reject(new Error('stopped')); this.current = null; }
  }
}

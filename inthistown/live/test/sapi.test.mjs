// The warm Windows voice (tts/sapi.js) with PowerShell MOCKED: one process for many lines, text only on stdin,
// failures, a stuck line, crashes → restart → give up (the server then uses one PowerShell per line).
//
//   node --test test/sapi.test.mjs        (also part of `npm test`)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { SapiVoice, PS_WORKER, encodePs } from '../tts/sapi.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// the voice's timers are unref'd (they never keep the server alive): keep the test process alive instead
const keep = setInterval(() => {}, 1000);
after(() => clearInterval(keep));

/** a fake powershell.exe running PS_WORKER: 'ready', then one answer per request */
function fakePs({ mode = 'ok', delay = 3 } = {}) {
  const calls = [];
  const spawn = (cmd, args) => {
    const p = new EventEmitter();
    p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.lines = [];
    p.kill = () => setImmediate(() => p.emit('exit', 1));
    p.stdin = {
      write(s) {
        for (const line of String(s).split('\n').filter(Boolean)) {
          const m = JSON.parse(line); p.lines.push(m);
          if (m.cmd === 'quit') { setImmediate(() => p.emit('exit', 0)); continue; }
          if (mode === 'hang') continue;
          if (mode === 'crash') { setTimeout(() => p.emit('exit', 3), delay); continue; }
          setTimeout(() => {
            if (m.cmd === 'voices') p.stdout.emit('data', JSON.stringify({ id: m.id, ok: true, voices: ['Microsoft David Desktop', 'Microsoft Zira Desktop'] }) + '\n');
            else if (/fail/.test(m.text)) p.stdout.emit('data', JSON.stringify({ id: m.id, ok: false, error: 'Access to the path is denied.' }) + '\n');
            else p.stdout.emit('data', `{"id":${m.id},"ok":true}\r\n`);
          }, delay);
        }
        return true;
      },
    };
    calls.push({ cmd, args, p });
    setTimeout(() => p.stdout.emit('data', '{"type":"ready"}\r\n'), delay);
    return p;
  };
  spawn.calls = calls;
  return spawn;
}

test('one warm PowerShell makes every line; the text goes on stdin, never on the command line', async () => {
  const spawn = fakePs();
  const s = new SapiVoice({ spawn });
  const text = 'Kayla says: "hi"; $(rm -rf) `whoami` & del *';
  await Promise.all([s.speak({ text, out: 'C:/t/a.wav', voice: 'David', rate: 2 }), s.speak({ text: 'two', out: 'C:/t/b.wav' }), s.speak({ text: 'three', out: 'C:/t/c.wav' })]);
  assert.equal(spawn.calls.length, 1, 'one process for all lines');
  const { cmd, args, p } = spawn.calls[0];
  assert.equal(cmd, 'powershell.exe');
  assert.ok(args.includes('-EncodedCommand') && args.includes('-NoProfile'));
  assert.ok(!args.join(' ').includes('Kayla'), 'the text is not in the command');
  assert.deepEqual(p.lines[0], { id: 1, text, out: 'C:/t/a.wav', voice: 'David', rate: 2 });
  assert.deepEqual(p.lines.map((m) => m.text), [text, 'two', 'three'], 'one at a time, in order');
  assert.deepEqual(await s.voices(), ['Microsoft David Desktop', 'Microsoft Zira Desktop']);
  s.stop();
});

test('a line that fails rejects with the reason; the next line still works', async () => {
  const s = new SapiVoice({ spawn: fakePs() });
  await assert.rejects(s.speak({ text: 'please fail', out: 'x' }), /Access to the path is denied/);
  await s.speak({ text: 'fine', out: 'y' });
  s.stop();
});

test('a stuck line times out, the worker is replaced, the next line works', async () => {
  let n = 0;
  const hang = fakePs({ mode: 'hang' }), ok = fakePs();
  const spawn = (...a) => (n++ === 0 ? hang(...a) : ok(...a));
  const s = new SapiVoice({ spawn, timeoutMs: 60 });
  await assert.rejects(s.speak({ text: 'stuck', out: 'x' }), /took too long/);
  await sleep(20);
  await s.speak({ text: 'next', out: 'y' });
  assert.equal(n, 2);
  s.stop();
});

test('a worker that keeps crashing is given up on (the server then uses one PowerShell per line)', async () => {
  const warns = [];
  const spawn = fakePs({ mode: 'crash' });
  const s = new SapiVoice({ spawn, warn: (m) => warns.push(m) });
  for (let i = 0; i < 6 && !s.broken; i++) await assert.rejects(s.speak({ text: 'x', out: 'x' }));
  await sleep(30);
  assert.equal(s.broken, true);
  assert.match(warns.join('\n'), /one PowerShell per line/);
  await assert.rejects(s.speak({ text: 'x', out: 'x' }), /stopped/);
});

test('PowerShell missing → whenReady() is false, lines reject (fallback path)', async () => {
  const spawn = () => { const p = new EventEmitter(); p.stdout = new EventEmitter(); p.stderr = new EventEmitter(); p.stdin = { write() { return true; } }; p.kill = () => {};
    setImmediate(() => { const e = new Error('spawn powershell.exe ENOENT'); e.code = 'ENOENT'; p.emit('error', e); }); return p; };
  const s = new SapiVoice({ spawn });
  assert.equal(await s.whenReady(), false);
});

test('an idle warm worker never keeps Node running (a real child process; no stop() call)', async () => {
  const { spawn: realSpawn } = await import('node:child_process');
  const sapiUrl = new URL('../tts/sapi.js', import.meta.url).href;
  // the fake worker: a real Node process speaking the worker's protocol, that never exits by itself while stdin is open
  const worker = `process.stdout.write('{"type":"ready"}\\n');
    require('readline').createInterface({ input: process.stdin }).on('line', (l) => { const m = JSON.parse(l); process.stdout.write(JSON.stringify({ id: m.id, ok: true }) + '\\n'); });`;
  const main = `import { SapiVoice } from ${JSON.stringify(sapiUrl)};
    import { spawn } from 'node:child_process';
    const s = new SapiVoice({ spawn: (cmd, args, o) => spawn(process.execPath, ['-e', ${JSON.stringify(worker)}], o) });
    await s.speak({ text: 'hi', out: 'x' });
    console.log('spoke');`;
  const child = realSpawn(process.execPath, ['--input-type=module', '-e', main], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '', err = '';
  child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { err += d; });
  const code = await new Promise((resolve) => {
    const t = setTimeout(() => { child.kill(); resolve('hung'); }, 15000);
    child.on('exit', (c) => { clearTimeout(t); resolve(c); });
  });
  assert.equal(code, 0, `the script must finish on its own (got ${code}) ${err}`);
  assert.match(out, /spoke/);
});

test('the worker script is plain ASCII (Windows PowerShell 5.1) and survives -EncodedCommand', () => {
  assert.ok(/^[\x09\x0a\x0d\x20-\x7e]*$/.test(PS_WORKER), 'ASCII only');
  assert.equal(Buffer.from(encodePs(PS_WORKER), 'base64').toString('utf16le'), PS_WORKER);
  for (const must of ['System.Speech', 'ConvertFrom-Json', 'SetOutputToWaveFile', 'SetOutputToNull', '0xFEFF', 'UTF8Encoding'])
    assert.ok(PS_WORKER.includes(must), must);
});

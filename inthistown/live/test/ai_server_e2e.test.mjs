// Claude path end-to-end through the REAL server process, against a LOCAL MOCK of the Messages API.
//
//   node --test test/ai_server_e2e.test.mjs
//
// No real key and no real call: the server gets a fake key (only so the SDK starts) and ANTHROPIC_BASE_URL pointing at
// the mock below. Checks: the overlay's {type:'ai_react'} gets a Claude reply; a hanging API falls back to the
// built-in brain inside ~4 s; the key never appears in anything the server sends to pages (config, status, replies)
// or prints to its console.

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIVE = path.resolve(HERE, '..');
const FAKE_KEY = 'sk-ant-api03-QA-FAKE-KEY-never-real-0123456789';
let mode = 'normal', hits = 0, sawKey = false;

const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    hits++;
    if (String(req.headers['x-api-key'] || '').includes('QA-FAKE') || String(req.headers.authorization || '').includes('QA-FAKE')) sawKey = true; else process.env.QA_HDRS = Object.keys(req.headers).join(',');   // the SDK sent it to the API host only
    const send = (obj) => { res.writeHead(200, { 'content-type': 'application/json', 'request-id': 'req_mock' }); res.end(JSON.stringify(obj)); };
    const msg = (text) => ({ id: 'msg_mock', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text }], stop_reason: 'end_turn', stop_sequence: null,
      usage: { input_tokens: 120, output_tokens: 60, cache_creation_input_tokens: 0, cache_read_input_tokens: 1200 } });
    if (mode === 'hang') { const t = setTimeout(() => send(msg('{"reaction":"late","mood":"love","verdict":"accept","reason":""}')), 7000); res.on('close', () => clearTimeout(t)); return; }
    send(msg(JSON.stringify({ reaction: 'MOCK-CLAUDE: a duck at my gate? Bold.', mood: 'shocked', verdict: 'accept', reason: 'In this town ducks get a pass.' })));
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));

const PORT = 8823;
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'itt-ai-e2e-'));
const cfgFile = path.join(TMP, 'cfg.json');
fs.writeFileSync(cfgFile, JSON.stringify({ tiktokUsername: '', port: PORT, lanAccess: false, demo: { autoEvents: false }, judge: 'ai',
  ai: { provider: 'claude', useClaudeInDemo: true, perUserCooldown: 0, timeoutMs: 4000 } }));
const srv = spawn(process.execPath, ['server.js', '--config', cfgFile, '--demo'], {
  cwd: LIVE, stdio: ['ignore', 'pipe', 'pipe'],
  env: { ...process.env, ANTHROPIC_API_KEY: FAKE_KEY, ANTHROPIC_BASE_URL: `http://127.0.0.1:${mock.address().port}` },
});
let log = ''; srv.stdout.on('data', (d) => { log += d; }); srv.stderr.on('data', (d) => { log += d; });
for (let i = 0; i < 100; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/status.json`)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 100)); }

const got = [];
const ws = await new Promise((resolve) => { const w = new WebSocket(`ws://127.0.0.1:${PORT}/ws?role=overlay`); w.on('message', (d) => got.push(String(d))); w.on('open', () => resolve(w)); });
let rid = 0;
const ask = (text) => new Promise((resolve) => {
  const id = `qa${++rid}`, t0 = Date.now();
  const on = (d) => { const m = JSON.parse(String(d)); if (m.type === 'ai_reaction' && m.rid === id) { ws.off('message', on); resolve({ ...m, ms: Date.now() - t0 }); } };
  ws.on('message', on);
  ws.send(JSON.stringify({ type: 'ai_react', rid: id, kind: 'gate', user: { id: `u${rid}`, name: 'duck_dan' }, display: 'duck_dan', text, judge: 'ai' }));
});
after(() => { ws.close(); srv.kill(); mock.close(); });

test('Claude path: the overlay gets the (mock) Claude reaction through the real server', async () => {
  const r = await ask('🦆 quack');
  assert.match(r.reaction, /MOCK-CLAUDE/);
  assert.equal(r.mood, 'shocked');
  assert.equal(r.verdict, 'accept');
  assert.match(r.engine, /claude/i);
  assert.ok(hits >= 1 && sawKey, `the key went to the API host (the mock) only (headers: ${process.env.QA_HDRS})`);
});

test('Claude path: a hanging API falls back to the built-in brain in ~4 s, the game never waits', async () => {
  mode = 'hang';
  const r = await ask('i brought a sandwich for you');
  assert.ok(r.ms < 5500, `answered after ${r.ms} ms`);
  assert.doesNotMatch(r.reaction, /MOCK-CLAUDE|late/);
  assert.match(r.engine, /builtin/i);
  mode = 'normal';
});

test('the key never reaches a page or the console', async () => {
  const pub = await (await fetch(`http://127.0.0.1:${PORT}/config.json`)).text();
  const status = await (await fetch(`http://127.0.0.1:${PORT}/status.json`)).text();
  for (const [what, s] of [['public config', pub], ['status.json', status], ['websocket messages', got.join('\n')], ['server console', log]]) {
    assert.ok(!s.includes(FAKE_KEY) && !s.includes('QA-FAKE'), `${what} contains the key`);
  }
  assert.match(log, /Claude/);   // the console does say Claude is on (and that credentials were found), without the value
});

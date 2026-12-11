// check_tiktok.mjs — one-shot check of every step the overlay needs to join a TikTok LIVE's chat, with timings.
//
//   npm run check                    checks the "tiktokUsername" from config.json
//   npm run check -- --user NAME     checks someone else's LIVE (use a streamer who is live right now)
//
// It makes a handful of requests ONCE and exits; it never retries in a loop. Nothing secret is printed.
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : null; };

let config = {};
try { config = JSON.parse(fs.readFileSync(path.join(HERE, 'config.json'), 'utf8').replace(/^﻿/, '')); } catch {}
const user = String(opt('user') || config.tiktokUsername || '').replace(/^@/, '').trim();

const secs = (t0) => ((Date.now() - t0) / 1000).toFixed(1);
const short = (e) => {
  if (!e) return 'unknown error';
  const parts = [e.code, e.message, e.cause?.code, e.cause?.message].filter(Boolean).map(String);
  const inner = [...(Array.isArray(e.errors) ? e.errors : []), ...(Array.isArray(e.config?.requestErrs) ? e.config.requestErrs : [])]
    .map((x) => String(x?.message || x).replace(/^\[[^\]]*\]\s*/, ''));
  return [...new Set([...parts, ...inner])].join(' | ').replace(/\s+/g, ' ').slice(0, 220);
};
const limit = (p, sec, what) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error(`${what}: no answer after ${sec} s`)), sec * 1000))]);
const line = (ok, text) => console.log(`${ok === true ? ' OK ' : ok === false ? 'FAIL' : ' -- '}  ${text}`);

console.log(`\nTikTok connection check  ·  Node ${process.version}  ·  ${new Date().toLocaleString()}\n`);
const results = {};

// 1) plain internet: name lookup + one HTTPS request per host
for (const host of ['www.tiktok.com', 'webcast.tiktok.com', 'api.eulerstream.com', 'github.com']) {
  let t0 = Date.now();
  let fam = '';
  try {
    const addrs = await limit(dns.lookup(host, { all: true }), 15, 'name lookup');
    const v4 = addrs.some((a) => a.family === 4), v6 = addrs.some((a) => a.family === 6);
    fam = `${v4 ? 'IPv4' : ''}${v4 && v6 ? '+' : ''}${v6 ? 'IPv6' : ''}`;
  } catch (e) {
    line(false, `${host}: name lookup failed after ${secs(t0)} s (${short(e)})`);
    results[host] = false;
    continue;
  }
  t0 = Date.now();
  try {
    const r = await fetch(`https://${host}/`, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(20000) });
    try { await r.body?.cancel(); } catch {}
    line(true, `${host}: answered in ${secs(t0)} s (HTTP ${r.status}, ${fam})`);
    results[host] = true;
  } catch (e) {
    line(false, `${host}: no answer after ${secs(t0)} s (${short(e)}; ${fam})`);
    results[host] = false;
  }
}

// 2) the real connector steps, one at a time
console.log('');
if (!user) {
  line(false, 'No TikTok username: set "tiktokUsername" in config.json, or run: npm run check -- --user NAME');
  process.exit(1);
}
let lib;
try { lib = await import('tiktok-live-connector'); } catch (e) {
  line(false, `tiktok-live-connector is not installed (${short(e)}). Run: npm install`);
  process.exit(1);
}
// same limits as server.js: the signing service gets a 30 s limit instead of none
if (lib.SignConfig && !lib.SignConfig.cachedInstance) {
  lib.SignConfig.baseOptions = { ...(lib.SignConfig.baseOptions || {}) };
  if (!lib.SignConfig.baseOptions.timeout) lib.SignConfig.baseOptions.timeout = 30000;
}
const conn = new lib.TikTokLiveConnection(user, {
  processInitialData: false,
  enableExtendedGiftInfo: false,
  fetchRoomInfoOnConnect: true,
  signApiKey: config.signApiKey || undefined,
  webClientOptions: { retry: { limit: 1 } },
  wsClientOptions: { handshakeTimeout: 15000 },
});
conn.on?.('error', () => {});

let t0 = Date.now();
let roomId = '';
try {
  roomId = String(await limit(conn.fetchRoomId(), 60, 'finding the room'));
  line(true, `@${user}: room found in ${secs(t0)} s`);
} catch (e) {
  line(false, `@${user}: finding the room failed after ${secs(t0)} s (${short(e)})`);
}

let live = null;
if (roomId) {
  t0 = Date.now();
  try {
    const info = await limit(conn.fetchRoomInfo(), 60, 'room info');
    const status = info?.data?.status;
    live = status === 2 ? true : status === 4 ? false : null;
    line(true, `@${user}: room info in ${secs(t0)} s (${live === true ? 'LIVE now' : live === false ? 'not live' : `status ${status}`})`);
  } catch (e) {
    line(false, `@${user}: room info failed after ${secs(t0)} s (${short(e)})`);
  }
}

let joined = null;
if (live === true) {
  t0 = Date.now();
  try {
    await limit(conn.connect(roomId), 90, 'joining the chat');
    joined = true;
    line(true, `@${user}: joined the LIVE's chat in ${secs(t0)} s`);
  } catch (e) {
    joined = false;
    line(false, `@${user}: joining the chat failed after ${secs(t0)} s (${short(e)})`);
  }
  try { await conn.disconnect(); } catch {}
} else if (roomId) {
  line(null, `@${user} is not live, so joining the chat was not tried. To test that step, run: npm run check -- --user NAME (someone who is live now)`);
}

// 3) one plain-language answer
console.log('');
const net = results['www.tiktok.com'] && results['webcast.tiktok.com'];
if (joined) console.log('RESULT: everything works. The game can join a LIVE\'s chat from this PC.');
else if (!net) console.log('RESULT: this PC cannot reach TikTok properly (see FAIL lines above). Check the Wi-Fi, a VPN, antivirus "web shield" or parental controls.');
else if (!results['api.eulerstream.com']) console.log('RESULT: TikTok works but the signing service (api.eulerstream.com) does not answer from this PC. Use TikFinity instead (README: "TikFinity").');
else if (joined === false) console.log('RESULT: the room was found but joining its chat failed. Send a photo of this window.');
else if (live === false) console.log('RESULT: the internet steps work. Re-run with --user NAME of someone who is live now to test joining a chat.');
else console.log('RESULT: something failed above. Send a photo of this window.');
process.exit(0);

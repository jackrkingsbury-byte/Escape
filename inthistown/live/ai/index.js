// REACTION SERVICE: picks the engine for each gatekeeper reaction and keeps the game safe, cheap and unblocked.
//
//   provider "builtin" (default) → the offline brain (public/game/brain.js). Free. Instant.
//   provider "claude"            → ai/claude.js, with every guard rail:
//        • one call per gate visit (+ optional chat blurts), a per-user cooldown, at most `maxConcurrent` in flight
//        • `maxCallsPerHour` (default 600) sliding window → built-in brain until the hour rolls over
//        • hard timeout (`timeoutMs`, default 4 s): late answers are dropped and the built-in brain answers instead
//        • typed SDK errors → built-in brain; bad credentials disable Claude for the session (console says how to fix)
//        • refusal (stop_reason "refusal") → a canned in-character line
//        • both the comment and the reply go through the profanity filter + safety checks; a flagged reply is replaced
//   The console prints one line per Claude call with a running call count and an estimated cost.
//   The API key is never read, printed or sent anywhere by this code: the SDK finds it itself.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { react as brainReact, giftReaction, cannedLine, cannedReason, MOODS, inThisTown } from '../public/game/brain.js';
import { inspectInput, safeComment, checkOutput } from '../public/game/safety.js';
import { createClaudeEngine, DEFAULT_MODEL, MalformedReply, Anthropic } from './claude.js';

// USD per million tokens (estimates for the console; the Anthropic Console shows the real bill)
const PRICES = [
  ['claude-opus-5-5', { in: 4, out: 20, write: 5, read: 0.2 }],
  ['claude-sonnet-5-5', { in: 2, out: 10, write: 2.5, read: 0.1 }],
  ['claude-haiku-5-5', { in: 0.1, out: 0.5, write: 0.125, read: 0.01 }],
  ['claude-opus', { in: 5, out: 25, write: 6.25, read: 0.5 }],
  ['claude-sonnet', { in: 3, out: 15, write: 3.75, read: 0.3 }],
  ['claude-haiku', { in: 1, out: 5, write: 1.25, read: 0.1 }],
];
export function priceFor(model = '') {
  const hit = PRICES.find(([p]) => String(model).startsWith(p));
  return hit ? hit[1] : PRICES[0][1];
}
export function estimateCost(usage, model) {
  if (!usage) return 0;
  const p = priceFor(model);
  const M = 1e6;
  return ((usage.input_tokens || 0) * p.in + (usage.cache_creation_input_tokens || 0) * p.write +
    (usage.cache_read_input_tokens || 0) * p.read + (usage.output_tokens || 0) * p.out) / M;
}

export const AI_DEFAULTS = {
  provider: 'builtin', model: DEFAULT_MODEL, timeoutMs: 4000, maxCallsPerHour: 600, perUserCooldown: 20, maxConcurrent: 3,
  useClaudeInDemo: false, voice: '', rate: 1.08, pitch: 0.7,
  blurts: { enabled: true, minGap: 10, perUser: 60, speak: true },
};

/** Does this PC look signed in? (env key, `ant auth login` profile). Unverified: the first real call confirms it. */
export function credentialsHint(env = process.env) {
  if (env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN) return 'env';
  try {
    const root = env.ANTHROPIC_CONFIG_DIR || (process.platform === 'win32'
      ? path.join(env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Anthropic')
      : path.join(env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'anthropic'));
    const dir = path.join(root, 'configs');
    if (fs.existsSync(dir) && fs.readdirSync(dir).some((f) => f.endsWith('.json'))) return 'profile';
  } catch { /* no profile */ }
  return '';
}

const withTimeout = (p, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => { const e = new Error(`timed out after ${ms} ms`); e.name = 'AiTimeout'; reject(e); }, ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

const fmt$ = (n) => (n < 0.01 ? `$${n.toFixed(4)}` : `$${n.toFixed(3)}`);

export class ReactionService {
  /**
   * @param {object} o
   * @param {object} o.cfg      full server config (uses cfg.ai and cfg.judge)
   * @param {function} [o.log]  console logger
   * @param {function} [o.onStatus]  called with status() when Claude availability changes
   * @param {object} [o.engine] injected engine (tests)
   */
  constructor({ cfg = {}, log = console.log, onStatus = null, engine = null, now = () => Date.now() } = {}) {
    this.log = log; this.onStatus = onStatus; this.now = now;
    this.injected = engine;
    this.stats = { calls: 0, ok: 0, fallbacks: 0, refusals: 0, cost: 0, inTok: 0, outTok: 0, cacheRead: 0, builtin: 0 };
    this.window = [];                 // timestamps of Claude calls in the last hour
    this.userLast = new Map();        // `${kind}:${userId}` → last Claude call time
    this.cache = new Map();           // dedupe: key → { at, result }
    this.inFlight = 0;
    this.rateLimitedUntil = 0;
    this.disabled = '';               // reason Claude is off for this session
    this.capWarned = false;
    this.setConfig(cfg);
  }

  setConfig(cfg = {}) {
    const a = cfg.ai || {};
    this.cfg = { ...AI_DEFAULTS, ...a, blurts: { ...AI_DEFAULTS.blurts, ...(a.blurts || {}) } };
    this.judgeSetting = String(cfg.judge || 'auto');
    const wantClaude = this.cfg.provider === 'claude';
    if (wantClaude && !this.engine) this.engine = this.injected || createClaudeEngine({ model: this.cfg.model, timeoutMs: this.cfg.timeoutMs });
    if (wantClaude && this.engine && this.engine.model && this.engine.model !== this.cfg.model && !this.injected) {
      this.engine = createClaudeEngine({ model: this.cfg.model, timeoutMs: this.cfg.timeoutMs });
    }
    if (!wantClaude) this.engine = null;
  }

  get claudeOn() { return this.cfg.provider === 'claude' && !!this.engine && !this.disabled; }

  /** "ai" | "rules" | "mix" after resolving "auto" */
  judgeMode() {
    const j = this.judgeSetting;
    if (j === 'ai' || j === 'rules' || j === 'mix') return j;
    return this.claudeOn ? 'ai' : 'rules';
  }

  status() {
    return {
      provider: this.cfg.provider, model: this.cfg.provider === 'claude' ? this.cfg.model : 'builtin',
      claudeReady: this.claudeOn, disabled: this.disabled || '', credentials: this.cfg.provider === 'claude' ? (credentialsHint() ? 'found' : 'not found') : '',
      judge: this.judgeMode(), calls: this.stats.calls, cost: +this.stats.cost.toFixed(4),
      blurts: { ...this.cfg.blurts },
    };
  }

  _disable(why) {
    if (this.disabled) return;
    this.disabled = why;
    this.log(`[ai] Claude turned OFF for this session: ${why}. Using the built-in brain. (See README → AI reactions.)`);
    try { this.onStatus?.(this.status()); } catch { /* ignore */ }
  }

  _withinHourCap() {
    const t = this.now();
    while (this.window.length && t - this.window[0] > 3600e3) this.window.shift();
    const cap = Math.max(0, Number(this.cfg.maxCallsPerHour) || 0);
    if (this.window.length >= cap) {
      if (!this.capWarned) { this.capWarned = true; this.log(`[ai] maxCallsPerHour reached (${cap}). Built-in brain until the hour rolls over.`); }
      return false;
    }
    this.capWarned = false;
    return true;
  }

  /** why this request will NOT go to Claude ('' = it will) */
  _skipReason(req, flags) {
    if (!this.claudeOn) return this.cfg.provider === 'claude' ? `off (${this.disabled || 'unavailable'})` : 'provider builtin';
    if (req.kind === 'gift') return 'gift (built-in lines)';
    if (flags.selfHarm) return 'self-harm (kind built-in line)';
    if (req.sim && !this.cfg.useClaudeInDemo) return 'demo event';
    if (this.now() < this.rateLimitedUntil) return 'rate limited';
    if (this.inFlight >= Math.max(1, this.cfg.maxConcurrent | 0)) return 'busy';
    const key = `${req.kind}:${req.userId || req.name}`;
    const gap = (req.kind === 'blurt' ? this.cfg.blurts.perUser : this.cfg.perUserCooldown) * 1000;
    const last = this.userLast.get(key) || 0;
    if (gap > 0 && this.now() - last < gap) return 'user cooldown';
    if (!this._withinHourCap()) return 'hourly cap';
    return '';
  }

  _builtin(req, judge, note) {
    this.stats.builtin++;
    const r = req.kind === 'gift' ? giftReaction({ gift: req.gift, name: req.name, effect: req.effect })
      : brainReact({ text: req.text, name: req.name, kind: req.kind === 'blurt' ? 'blurt' : 'gate', judge });
    return { ...r, note };
  }

  /**
   * React to a comment. req: { kind: 'gate'|'blurt'|'gift', userId, name, text, rule, gift, effect, judge, sim }
   * Always resolves (never throws): the game is never blocked by the AI.
   */
  async react(req0 = {}) {
    const req = {
      kind: ['gate', 'blurt', 'gift'].includes(req0.kind) ? req0.kind : 'gate',
      userId: String(req0.userId || req0.user?.id || '').slice(0, 64), name: String(req0.name || req0.display || '').slice(0, 40),
      text: String(req0.text ?? '').slice(0, 300), rule: String(req0.rule || '').slice(0, 120), gift: String(req0.gift || '').slice(0, 40),
      effect: String(req0.effect || '').slice(0, 24), sim: !!req0.sim,
    };
    const judge = ['ai', 'rules'].includes(req0.judge) ? req0.judge : (this.judgeMode() === 'rules' ? 'rules' : 'ai');
    const flags = inspectInput(req.text);
    const ckey = `${req.kind}|${req.userId || req.name}|${req.text}|${req.gift}|${judge}`;
    const hit = this.cache.get(ckey);
    if (hit && this.now() - hit.at < 60e3) return { ...hit.result, cached: true };

    const skip = this._skipReason(req, flags);
    let result;
    if (skip) result = this._builtin(req, judge, skip);
    else result = await this._claude(req, judge, flags);

    // final safety net for BOTH engines
    if (!checkOutput(result.reaction, { comment: req.text, flags }).ok) {
      // a Claude reply that fails the check is swapped for the built-in brain's answer to the same comment (it has
      // dedicated lines for bait/injection, with a deny); a built-in line that somehow fails gets a canned line
      const b = result.engine === 'claude' ? this._builtin(req, judge, 'Claude reply failed the safety check') : null;
      result = b && checkOutput(b.reaction, { comment: req.text, flags }).ok ? { ...b, filtered: true } : { ...result, reaction: cannedLine(), filtered: true };
    }
    if (result.reason && !checkOutput(result.reason, { comment: req.text, flags }).ok) result = { ...result, reason: cannedReason(result.verdict), filtered: true };
    if (!MOODS.includes(result.mood)) result.mood = 'suspicious';
    if (req.kind === 'blurt') result = { ...result, verdict: 'none', reason: '' };
    if (req.kind === 'gate' && judge === 'rules') result = { ...result, verdict: 'none' };
    if (result.verdict === 'none') result.reason = '';
    // every answer starts with "In this town" and is one short punchy line (ai.maxWords, default 12), whatever the engine returned
    else result = { ...result, reason: inThisTown(result.reason, { verdict: result.verdict, maxWords: Math.max(6, Math.min(18, Number(this.cfg?.maxWords) || 12)) }) };

    this.cache.set(ckey, { at: this.now(), result });
    if (this.cache.size > 300) this.cache.delete(this.cache.keys().next().value);
    return result;
  }

  async _claude(req, judge, flags) {
    const t0 = this.now();
    this.stats.calls++;
    this.window.push(t0);
    this.userLast.set(`${req.kind}:${req.userId || req.name}`, t0);
    this.inFlight++;
    const n = this.stats.calls;
    try {
      // the model only ever sees the masked comment: ★★★ for swears, personal info hidden
      const input = { kind: req.kind, name: safeComment(req.name, 40), text: safeComment(req.text, 300), judge, rule: req.rule };
      const out = await withTimeout(this.engine.react(input), (Number(this.cfg.timeoutMs) || 4000) + 250);
      const cost = estimateCost(out.usage, out.model);
      this.stats.cost += cost;
      const u = out.usage || {};
      this.stats.inTok += (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      this.stats.outTok += u.output_tokens || 0; this.stats.cacheRead += u.cache_read_input_tokens || 0;
      const ms = this.now() - t0;
      if (out.refused) {
        this.stats.refusals++;
        this.log(`[ai] claude #${n} refusal (${out.category || 'no category'}) ${ms} ms → canned line · ≈${fmt$(cost)} · session ≈${fmt$(this.stats.cost)} (${n} calls)`);
        const b = brainReact({ text: req.text, name: req.name, kind: req.kind === 'blurt' ? 'blurt' : 'gate', judge });
        return { reaction: cannedLine(), mood: 'suspicious', verdict: b.verdict, reason: b.reason, engine: 'claude', refused: true, doubleTake: false };
      }
      this.stats.ok++;
      this.log(`[ai] claude #${n} ok ${ms} ms · ${out.model} · in ${(u.input_tokens || 0)}+cache ${(u.cache_read_input_tokens || 0)}r/${(u.cache_creation_input_tokens || 0)}w · out ${u.output_tokens || 0} · ≈${fmt$(cost)} · session ≈${fmt$(this.stats.cost)} (${n} calls)`);
      const weird = flags.injection || /^[^aeiou\s]{6,}$/i.test(req.text);
      return { reaction: out.reaction, mood: out.mood, verdict: out.verdict, reason: out.reason, engine: 'claude', model: out.model, doubleTake: out.mood === 'shocked' || weird };
    } catch (err) {
      this.stats.fallbacks++;
      const name = this._classify(err);
      this.log(`[ai] claude #${n} ${name} after ${this.now() - t0} ms → built-in brain · session ≈${fmt$(this.stats.cost)} (${n} calls)`);
      return this._builtin(req, judge, `claude ${name}`);
    } finally {
      this.inFlight--;
    }
  }

  /** map an error to a short name and apply side effects (disable / back off). Never logs secrets. */
  _classify(err) {
    const A = Anthropic;
    if (err instanceof MalformedReply) return `malformed reply (${err.message})`;
    if (err?.name === 'AiTimeout' || err instanceof A.APIConnectionTimeoutError) return 'timeout';
    if (err instanceof A.CredentialsError) { this._disable('no Anthropic credentials found (run `ant auth login`, or put ANTHROPIC_API_KEY in live/.env)'); return 'no credentials'; }
    if (err instanceof A.AuthenticationError) { this._disable('the Anthropic credentials were rejected (401)'); return 'auth error (401)'; }
    if (err instanceof A.PermissionDeniedError) { this._disable('the Anthropic account has no access (403)'); return 'permission denied (403)'; }
    if (err instanceof A.NotFoundError) { this._disable(`model "${this.cfg.model}" not found (404): check ai.model in config.json`); return 'model not found (404)'; }
    if (err instanceof A.RateLimitError) { this.rateLimitedUntil = this.now() + 30e3; return 'rate limited (429), pausing Claude 30 s'; }
    if (err instanceof A.BadRequestError) return 'bad request (400)';
    if (err instanceof A.InternalServerError) { this.rateLimitedUntil = this.now() + 10e3; return `server error (${err.status || 5}xx)`; }
    if (err instanceof A.APIConnectionError) return 'connection error';
    if (err instanceof A.APIError) return `API error ${err.status || ''}`.trim();
    return `error (${String(err?.name || 'Error')})`;
  }

  /** printed at server start */
  describe() {
    if (this.cfg.provider !== 'claude') return 'AI reactions: built-in brain (free, offline).';
    const cred = credentialsHint();
    return `AI reactions: Claude (${this.cfg.model}), ${cred ? `credentials found (${cred === 'env' ? 'ANTHROPIC_API_KEY' : '`ant auth login` profile'}), checked on the first call` : 'NO credentials found yet: run `ant auth login` or add ANTHROPIC_API_KEY to live/.env'}. Cap ${this.cfg.maxCallsPerHour}/hour, timeout ${this.cfg.timeoutMs} ms, judge ${this.judgeMode()}.`;
  }
}

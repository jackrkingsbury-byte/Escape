// One speech queue for every voice in the overlay (narrator, Gus, Gus's cousin) — pure, no DOM, unit-tested.
//
// Speech must never pile up on a busy LIVE:
//   • one line at a time, highest priority first: verdict (3) > reply (2) > comment (1) > thanks (0)
//   • lines that waited too long are dropped when their turn comes (staleSec per priority)
//   • when more than maxPending lines wait, the lowest-priority / oldest one is dropped
//   • gift thank-yous that wait together are MERGED into one line ("Thanks for the gifts, Ana, Ben and Cy!") — the gift
//     item is never named (GiftThanks below adds a per-gifter limit and drops thanks while anything is being said)
//   • the same text twice in the queue is only said once
//   • every line is cut to maxChars on a word boundary (a safety cap only: 400 by default, so a full viewer comment —
//     TikTok allows ~150 characters — is always read in full)
//   • STRICTLY one voice at a time: a line starts only after the previous one finished (onEvent reports start / end,
//     audio.js uses it to duck the sound effects under speech and to hold stamps / HUSS until the voice is done)
//   • lines that share a `group` (one gate turn: comment → Gus's reply → verdict) are said IN THE ORDER THEY WERE
//     QUEUED, even when they pile up while another line is playing: priority decides between turns, FIFO inside one
// say() returns a Promise that resolves when the line was spoken OR dropped (callers never hang).

export const PRIO = { thanks: 0, comment: 1, reply: 2, verdict: 3 };
const STALE = { 0: 6, 1: 12, 2: 14, 3: 18 };

export function cutWords(text, max = 140) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.5 ? cut.slice(0, sp) : s.slice(0, max)).replace(/[,;:\-–—\s]+$/, '') + '…';
}

export class SpeechQueue {
  /**
   * @param speak  (item) => Promise   plays one line (item.text, item.voice, item.opts)
   * @param opts   { maxPending = 6, maxChars = 140, now = () => ms, stale = {prio: seconds} }
   */
  constructor(speak, { maxPending = 6, maxChars = 400, now = () => Date.now(), stale = STALE, onEvent = null } = {}) {
    this.speak = speak; this.maxPending = maxPending; this.maxChars = maxChars; this.now = now; this.stale = { ...STALE, ...stale };
    this.items = []; this.busy = false; this.dropped = 0; this.spoken = []; this.seq = 0;
    this.onEvent = onEvent; this.current = null; this._idle = [];
  }
  get pending() { return this.items.length; }
  /** something is being said or waits to be said */
  get isBusy() { return this.busy || this.items.length > 0; }
  /** resolves when nothing is being said and nothing waits */
  idle() { return this.isBusy ? new Promise((r) => this._idle.push(r)) : Promise.resolve(); }
  _emit(type, item) { try { this.onEvent && this.onEvent({ type, text: item ? item.text : '', voice: item ? item.voice : '', prio: item ? item.prio : -1, pending: this.items.length }); } catch { /* a listener never breaks speech */ } }

  say(text, { prio = 'reply', voice = 'narrator', merge = null, group = null, opts = {} } = {}) {
    const p = typeof prio === 'number' ? prio : (PRIO[prio] ?? PRIO.reply);
    const line = cutWords(text, this.maxChars);
    if (!line) return Promise.resolve(false);
    // the same line already waiting: say it once
    const dup = this.items.find((x) => x.text === line && x.voice === voice);
    if (dup) { dup.prio = Math.max(dup.prio, p); return dup.promise; }
    // gift thank-yous merge: { key: 'Rose', name: 'Ana' }
    if (merge) {
      const m = this.items.find((x) => x.merge && x.merge.key === merge.key && x.voice === voice);
      if (m) {
        if (!m.merge.names.includes(merge.name)) m.merge.names.push(merge.name);
        m.text = cutWords(mergedThanks(m.merge.names), this.maxChars);
        m.t = this.now();
        return m.promise;
      }
    }
    let resolve; const promise = new Promise((r) => (resolve = r));
    const item = { text: line, prio: p, voice, opts, t: this.now(), resolve, promise, id: ++this.seq, group: group ?? null,
      merge: merge ? { key: merge.key, names: [merge.name] } : null };
    this.items.push(item);
    while (this.items.length > this.maxPending) this._drop(this._victim());
    this._pump();
    return promise;
  }
  /** lowest priority (a grouped line counts as its group's most important line), then oldest */
  _victim() {
    const e = (x) => this._groupPrio(x);
    return this.items.reduce((a, b) => (e(b) < e(a) || (e(b) === e(a) && b.id < a.id) ? b : a));
  }
  _groupPrio(x) {
    let p = x.prio;
    if (x.group != null) for (const y of this.items) if (y.group === x.group && y.prio > p) p = y.prio;
    return p;
  }
  _drop(item) { this.items = this.items.filter((x) => x !== item); this.dropped++; this._emit('drop', item); item.resolve(false); }
  /** a grouped line goes stale only when the most important line of its group would (keeps a turn together) */
  _staleSec(x) { return this.stale[this._groupPrio(x)] ?? 12; }
  _next() {
    const now = this.now();
    for (const x of [...this.items]) if ((now - x.t) / 1000 > this._staleSec(x)) this._drop(x);
    if (!this.items.length) return null;
    let best = this.items.reduce((a, b) => (b.prio > a.prio || (b.prio === a.prio && b.id < a.id) ? b : a));
    // same turn: the earliest queued line of that group first (comment → reply → verdict, never reversed)
    if (best.group != null) best = this.items.reduce((a, b) => (b.group === best.group && b.id < a.id ? b : a), best);
    this.items = this.items.filter((x) => x !== best);
    return best;
  }
  async _pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      for (let item = this._next(); item; item = this._next()) {
        this.spoken.push(item.text); if (this.spoken.length > 50) this.spoken.shift();
        this.current = item; this._emit('start', item);
        try { await this.speak(item); } catch { /* a broken voice never blocks the queue */ }
        this.current = null; this._emit('end', item);
        item.resolve(true);
      }
    } finally {
      this.busy = false;
      if (!this.items.length) { this._emit('idle', null); const w = this._idle; this._idle = []; for (const r of w) r(); }
      else this._pump();
    }
  }
  /** drop everything waiting (the line being spoken is stopped by the voice itself) */
  clear() { for (const x of [...this.items]) this._drop(x); }
}

/**
 * The ONE gift thank-you line: "Thanks for the gift, Ava!" / "Thanks for the gifts, Ava and Ben!" /
 * "Thanks for the gifts, Ava, Ben, Cy and 2 more!". The gift item is never named (the streamer: "just say thanks for
 * the gift, and then just say the name"). The second argument (old API: the gift name) is ignored.
 */
export function mergedThanks(names = []) {
  const list = [...new Set((names || []).map((x) => String(x ?? '').trim()).filter(Boolean))];
  if (!list.length) return 'Thanks for the gift!';
  if (list.length === 1) return `Thanks for the gift, ${list[0]}!`;
  const n = list.slice(0, 3), more = list.length - n.length;
  const who = more > 0 ? `${n.join(', ')} and ${more} more` : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  return `Thanks for the gifts, ${who}!`;
}
export const thanksLine = mergedThanks;

/**
 * Gift thank-yous, calm: at most ONE per gifter per perGifterSec (10 s), names that arrive within mergeSec (1.2 s) are
 * merged into one line, two thank-you lines are at least gapSec (5 s) apart (names that arrive in between are merged), and when anything is being said (or waits) the thanks are DROPPED instead of stacking up behind
 * the gate's voices. Pure: `say(line)` speaks, `isBusy()` asks the speech queue, `now()` / `schedule(fn, ms)` are
 * injectable for tests.
 */
export class GiftThanks {
  constructor(say, { perGifterSec = 10, mergeSec = 1.2, gapSec = 5, isBusy = () => false, now = () => Date.now(), schedule = (fn, ms) => setTimeout(fn, ms) } = {}) {
    Object.assign(this, { say, perGifterSec, mergeSec, gapSec, isBusy, now, schedule });
    this.pending = []; this.last = new Map(); this.timer = null; this.dropped = 0; this.lines = []; this.lastLineAt = -Infinity;
  }
  /** a gift from `name` arrived. Returns true when it will be thanked (merged into the next line), false when skipped. */
  add(name) {
    const nm = String(name ?? '').replace(/\s+/g, ' ').trim();
    if (!nm) return false;
    const key = nm.toLowerCase(), t = this.now();
    const prev = this.last.get(key);
    if (prev !== undefined && t - prev < this.perGifterSec * 1000) return false;
    if (this.pending.some((x) => x.toLowerCase() === key)) return false;
    this.pending.push(nm);
    // thank-yous never come back to back: the next line waits at least gapSec after the last one, and every name
    // that arrives meanwhile is merged into it ("Thanks for the gifts, Ava and Ben!")
    const wait = Math.max(this.mergeSec * 1000, this.lastLineAt + Math.max(0, Number(this.gapSec) || 0) * 1000 - t);
    if (!this.timer) this.timer = this.schedule(() => this.flush(), wait) || true;
    return true;
  }
  /** say the merged line now (or drop it when the queue is busy). Returns the line said, or null. */
  flush() {
    this.timer = null;
    const names = this.pending; this.pending = [];
    if (!names.length) return null;
    if (this.isBusy()) { this.dropped += names.length; return null; }
    const t = this.now();
    for (const n of names) this.last.set(n.toLowerCase(), t);
    if (this.last.size > 500) this.last.delete(this.last.keys().next().value);
    const line = mergedThanks(names);
    this.lastLineAt = t;
    this.lines.push(line); if (this.lines.length > 20) this.lines.shift();
    try { this.say(line); } catch { /* speech is optional */ }
    return line;
  }
}

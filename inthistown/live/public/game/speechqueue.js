// One speech queue for every voice in the overlay (narrator, Gus, Gus's cousin) — pure, no DOM, unit-tested.
//
// Speech must never pile up on a busy LIVE:
//   • one line at a time, highest priority first: verdict (3) > reply (2) > comment (1) > thanks (0)
//   • lines that waited too long are dropped when their turn comes (staleSec per priority)
//   • when more than maxPending lines wait, the lowest-priority / oldest one is dropped
//   • gift thank-yous that wait together are MERGED into one line ("Thanks Ana, Ben and Cy for the Roses!")
//   • the same text twice in the queue is only said once
//   • every line is cut to maxChars on a word boundary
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
  constructor(speak, { maxPending = 6, maxChars = 140, now = () => Date.now(), stale = STALE } = {}) {
    this.speak = speak; this.maxPending = maxPending; this.maxChars = maxChars; this.now = now; this.stale = { ...STALE, ...stale };
    this.items = []; this.busy = false; this.dropped = 0; this.spoken = []; this.seq = 0;
  }
  get pending() { return this.items.length; }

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
        m.text = cutWords(mergedThanks(m.merge.names, merge.key), this.maxChars);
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
  _drop(item) { this.items = this.items.filter((x) => x !== item); this.dropped++; item.resolve(false); }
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
        try { await this.speak(item); } catch { /* a broken voice never blocks the queue */ }
        item.resolve(true);
      }
    } finally { this.busy = false; }
  }
  /** drop everything waiting (the line being spoken is stopped by the voice itself) */
  clear() { for (const x of [...this.items]) this._drop(x); }
}

export function mergedThanks(names, gift) {
  const n = names.slice(0, 3);
  const who = n.length === 1 ? n[0] : n.slice(0, -1).join(', ') + ' and ' + n[n.length - 1];
  const more = names.length > 3 ? ` and ${names.length - 3} more` : '';
  const g = String(gift || 'gifts');
  return `Thanks ${who}${more} for the ${/s$/i.test(g) ? g : g + 's'}!`;
}

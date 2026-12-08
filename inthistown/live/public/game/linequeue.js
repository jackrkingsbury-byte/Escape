// Pure line + verdict helpers (no DOM, no three.js): used by game.js AND by the node tests.
//
//   Rose  "+1"          roseBump(queue, v, n)  → the sender moves up n places (joins at the back first if needed)
//   Rosa  SKIPS QUEUE   rosaFront(queue, v)    → the sender goes to the front, BEHIND earlier Rosa senders
//                                                 (several Rosas keep their arrival order)
//   outcome            pickOutcome(...)       → 'accept' | 'deny' | 'jail' | 'ko'
//   spoken verdict     verdictLine(...)       → "Kayla — ACCEPTED as Trampoline Inspector!"
//   gate scheduler     gateCanCall(...)       → may the next person in line be called to the gate now?

/** index where the next priority (Rosa / VIP) person goes: after everyone already marked as priority at the front */
export function priorityInsertIndex(queue) {
  let i = 0;
  while (i < queue.length && queue[i] && (queue[i].skipAt || queue[i].vip)) i++;
  return i;
}

/**
 * Rose: move `v` up `n` places. Never jumps over Rosa / VIP people at the front (they paid more).
 * Returns { from, to } (indexes, -1 when not in the queue).
 */
export function roseBump(queue, v, n = 1) {
  const i = queue.indexOf(v);
  if (i < 0) return { from: -1, to: -1 };
  const floor = Math.min(i, priorityInsertIndex(queue.filter((x) => x !== v)));
  const j = Math.max(floor, i - Math.max(0, Math.floor(n)));
  if (j !== i) { queue.splice(i, 1); queue.splice(j, 0, v); }
  return { from: i, to: j };
}

/**
 * Rosa: `v` goes to the front of the line, behind the Rosa senders who came before (first come, first served).
 * Marks v.skipAt (arrival order). Returns the new index.
 */
export function rosaFront(queue, v, now = Date.now()) {
  const i = queue.indexOf(v);
  if (i >= 0) queue.splice(i, 1);
  if (!v.skipAt) v.skipAt = now;
  // earlier skippers stay ahead; anyone (even a VIP) who skipped later goes behind
  let j = 0;
  while (j < queue.length && queue[j] && (queue[j].skipAt || queue[j].vip) && (!queue[j].skipAt || queue[j].skipAt <= v.skipAt)) j++;
  queue.splice(j, 0, v);
  return j;
}

/**
 * The verdict for a gate visit.
 *   base      'accept' | 'deny' (Gus's verdict, the rule check or the host)
 *   censored  the comment was hidden by the town censor (swears, hate, prompt injection, spam)
 *   mood      Gus's mood ('angry' / 'disgusted' on a deny = rude)
 *   rnd       random number 0..1 (injected for tests)
 *   cfg       config "verdicts": { jail: true, koChance: 0.15 }
 */
export function pickOutcome({ base, censored = false, mood = '', host = false, rnd = Math.random(), cfg = {} } = {}) {
  const jailOn = cfg.jail !== false, ko = Math.max(0, Math.min(1, Number(cfg.koChance ?? 0.15)));
  if (base === 'accept' || base === 'vip') return 'accept';
  if (!host && jailOn && (censored || mood === 'angry' || mood === 'disgusted')) return 'jail';
  if (!host && rnd < ko) return 'ko';
  return 'deny';
}

/** what the narrator says for the verdict (short, kid-readable) */
export function verdictLine(outcome, { name = '', role = '', guest = false } = {}) {
  const n = String(name || '').trim();
  switch (outcome) {
    case 'accept': return guest ? `${n ? n + ', ' : ''}yuh ACCEPTED as ${role || 'a citizen'}!` : `${n ? n + ' — ' : ''}ACCEPTED as ${role || 'a citizen'}!`;
    case 'jail': return `${n ? n + ', ' : ''}straight to JAIL!`;
    case 'ko': return 'K.O.! Rest in pixels!';
    case 'vip': return `${n ? n + ' — ' : ''}VIP! Welcome in!`;
    default: return guest ? 'DENIED! Bounce, bounce!' : 'DENIED! Bounce!';
  }
}

/** the stamp kind for ceremony.stamp / town.stamp3d */
/**
 * May the gate call the next person? Rosas being processed do NOT hold the gate (a steady trickle of Rosas must
 * still produce gate turns); only the person who would be called next being mid-arrival / mid-gag (onStage) does.
 * pairMode (old non-card mode): the next two are checked, because the second one may come up as a partner.
 */
export function gateCanCall({ current = null, paused = false, queue = [], clock = 0, nextCallAt = 0, lastTurnEnd = -Infinity,
  giftHolds = false, pairMode = false } = {}) {
  if (current || paused || !queue.length || giftHolds) return false;
  if (clock < nextCallAt || clock - lastTurnEnd < 1.0) return false;
  return !queue.slice(0, pairMode ? 2 : 1).some((q) => q && q.onStage);
}

export const STAMP_FOR = { accept: 'approved', deny: 'denied', jail: 'jailed', ko: 'ko', vip: 'vip' };

/**
 * What a viewer says at the gate: their LATEST real comment (never a bare chat command like "!robot", never just
 * "!join"; "!join please let me in" → "please let me in"). '' when they have not written anything usable.
 * `isJoin(text)` tells a join command (text.js isJoinCommand with the configured command).
 */
export function gateSaid(comments = [], isJoin = (t) => /^\s*!\s*join\b/i.test(t)) {
  const list = Array.isArray(comments) ? comments : [];
  const cmd = (t) => /^\s*![\w-]+\s*$/.test(t);
  const last = [...list].reverse().find((c) => c && !isJoin(c.text) && !cmd(c.text))
    || [...list].reverse().find((c) => c && String(c.text).replace(/^\s*!\s*join/i, '').trim() && !cmd(c.text));
  return last ? String(last.text).replace(/^\s*!\s*join\s*/i, '').trim() : '';
}

/**
 * Who goes to the gate next? The first person in line — except someone who only got into the line through a gift
 * (Rose / Rosa / VIP: v.viaGift) and has NOT written a comment yet: they keep their place and simply wait until they
 * comment (nothing extra is shown), and the next person goes first. Returns the queue index, or -1 (nobody ready).
 * `said(v)` → that viewer's usable comment ('' = none).
 */
export function nextAtGate(queue = [], said = () => '') {
  for (let i = 0; i < queue.length; i++) {
    const v = queue[i];
    if (!v) continue;
    if (!v.viaGift || said(v)) return i;
  }
  return -1;
}

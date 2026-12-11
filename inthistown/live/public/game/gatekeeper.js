// GUS THE GATEKEEPER: the guard at the gate (gifts.js owns his 3D actor) now reads every visitor's comment and reacts.
//
//   1. the viewer's comment types out letter by letter in the big bubble (key clicks, emoji intact), the narrator reads it
//   2. Gus shows a "thinking…" cloud for a beat while the reaction is fetched (server: built-in brain or Claude)
//   3. his reply types out in HIS bubble and is spoken in a second, different voice
//   4. a matching face + body reaction plays (shocked / laughing / disgusted / suspicious / love / confused / angry /
//      impressed; weird comments get a big double-take)
//   5. game.js then uses his verdict (judge "ai"), the honest rule check (judge "rules"), or alternates (judge "mix")
//
// Reactions come from the server ({type:'ai_react'} → {type:'ai_reaction'}), which runs the built-in brain or Claude
// (ai/index.js) and filters both. If the server does not answer in ~5 s, the same built-in brain answers right here,
// so a turn never waits on the AI. No key or AI call ever happens in the browser.
//
// Chat blurts (config ai.blurts): while nobody is at the gate, Gus sometimes reacts to a standout chat comment in a
// small bubble with the commenter's name (at most one every `minGap` s, one per viewer every `perUser` s).

import { Narrator, speakOn } from './audio.js';
import { react as brainReact, giftReaction, standout, MOODS, cannedLine, ruleOutcomeLine } from './brain.js';
import { cleanForDisplay, cleanForSpeech, hasProfanity } from './text.js';
import { gateComment } from './safety.js';

const MOOD_POP = {
  shocked: ['😱', '#ffd23f'], laughing: ['🤣', '#ffe06a'], disgusted: ['🤢', '#9be36b'], suspicious: ['🤨', '#d9c7ff'],
  love: ['😍', '#ff6b9a'], confused: ['❓', '#8fd3ff'], angry: ['💢', '#ff5a4a'], impressed: ['🤩', '#ffd23f'],
};

/** Gus's own voice: same engines as the narrator, but a different voice (config ai.voice) or, if none is set, the
 *  first (male / deeper) voice that is NOT the announcer's (nor, for Cousin Dez, Gus's), a bit lower and quicker.
 *  The announcer is the light, friendly voice (audio.js pickLightVoice); Gus and Dez never use it. */
export class GusVoice extends Narrator {
  constructor(cfg, sound, narrator, { key = 'gus', voice = null, rate = null, pitch = null, lang = null, avoid = [] } = {}) {
    const ai = cfg.ai || {};
    super({ ...cfg, tts: { ...cfg.tts, voice: voice ?? (ai.voice || ''), rate: rate ?? ai.rate ?? 1.08, pitch: pitch ?? ai.pitch ?? 0.7 } }, sound, { queue: narrator?.queue, key });
    this.lang = lang;
    this.narrator = narrator;
    this.avoidVoices = avoid;          // other GusVoices (Dez avoids Gus)
    this.wantVoice = String(voice ?? ai.voice ?? '').toLowerCase();
    // resolves once this voice has picked its server (Windows) voice — `ready` comes earlier, before that pick
    this.picked = new Promise((r) => (this._picked = r));
    if (narrator && Array.isArray(narrator.others)) narrator.others.push(this);
    if (this.synth) {
      const pick = () => {
        const vs = this.synth.getVoices(); if (!vs.length) return;
        const taken = new Set([narrator && narrator.voice ? narrator.voice.name : '', ...this.avoidVoices.map((o) => o && o.voice ? o.voice.name : '')].filter(Boolean));
        const free = (v) => !taken.has(v.name);
        this.voice = (this.wantVoice && vs.find((v) => v.name.toLowerCase().includes(this.wantVoice)))
          || (this.lang && vs.find((v) => this.lang.test(v.lang) && free(v)))
          || vs.find((v) => /^en/i.test(v.lang) && free(v) && /david|mark|guy|alex|fred|aaron|george|ryan|james|daniel|arthur|thomas|brian|christopher|eric|roger|steffan|male/i.test(v.name) && !/female/i.test(v.name))
          || vs.find((v) => /^en/i.test(v.lang) && free(v)) || vs.find(free)
          // too few voices (e.g. only David + Zira): Dez shares Gus's voice (his own pitch), never the announcer's
          || this.avoidVoices.map((o) => o && o.voice).find(Boolean) || vs[0];
        // an explicit ai.voice that is the announcer's own: the announcer moves to another light voice
        if (this.wantVoice && narrator && narrator.voice && this.voice && narrator.voice.name === this.voice.name) narrator._pickBrowser?.();
      };
      pick(); this.synth.addEventListener?.('voiceschanged', pick);
    }
  }
  async init() {
    try { await this._initVoice(); } finally { this._picked(); }
  }
  async _initVoice() {
    await super.init();
    // server voices: with the neural voice everyone shares the ONE voice; the Windows voice names are still picked (a
    // voice that differs from the announcer's, and Gus's for Dez, unless ai.voice names one) for the server's fallback
    if (this.server) {
      try {
        await Promise.race([this.narrator?.ready, new Promise((r) => setTimeout(r, 4000))]);
        for (const o of this.avoidVoices) await Promise.race([o?.picked || o?.ready, new Promise((r) => setTimeout(r, 6000))]);
        const names = (this.serverVoices && this.serverVoices.length ? this.serverVoices : (await (await fetch('/tts/voices', { cache: 'no-store' })).json()).voices || [])
          .map((v) => (typeof v === 'string' ? v : v.name)).filter(Boolean);
        const taken = [this.narrator?.voiceName?.() || '', ...this.avoidVoices.map((o) => o?.voiceName?.() || '')].filter(Boolean).map((x) => x.toLowerCase());
        const isTaken = (n) => taken.some((t) => n.toLowerCase().includes(t) || t.includes(n.toLowerCase()));
        if (this.wantVoice) {
          const hit = names.find((n) => n.toLowerCase().includes(this.wantVoice));
          if (hit) this.serverVoice = hit;
        } else {
          const male = names.find((n) => !isTaken(n) && /david|mark|guy|george|ryan|james|richard|sean|ravi|eric|male/i.test(n) && !/female/i.test(n));
          // too few Windows voices (e.g. only David + Zira): Dez shares Gus's voice (with his own playback shift)
          // rather than falling back to the server default, which could be the announcer's
          const other = male || names.find((n) => !isTaken(n)) || this.avoidVoices.map((o) => o?.voiceName?.()).find(Boolean);
          if (other) this.serverVoice = other;
        }
      } catch { /* keep the default */ }
    }
  }
}

export class Gatekeeper {
  constructor(game) {
    this.g = game;
    this.cfg = game.cfg;
    this.status = { provider: 'builtin', judge: 'rules', ...(game.cfg.aiStatus || {}) };
    this.voice = null;
    try { this.voice = new GusVoice(game.cfg, game.sound, game.narrator); this.voice.init().catch(() => {}); } catch { this.voice = null; }
    this.pending = new Map(); this.rid = 0;
    this.lastBlurt = -99; this.blurtUsers = new Map(); this.blurting = false;
    this.turnNo = 0; this.moodTok = 0; this.emoteH = null;
  }
  get guard() { return this.g.gifts && this.g.gifts.guard; }
  get ui() { return this.g.ui; }
  get blurtCfg() { return { enabled: true, minGap: 10, perUser: 60, speak: true, minScore: 2, ...((this.cfg.ai || {}).blurts || {}) }; }

  /** server says which engine / judge is active ({type:'ai_status'} or config.aiStatus) */
  setStatus(st = {}) { this.status = { ...this.status, ...st }; }

  /** judge for the next turn: 'ai' (Gus decides) or 'rules' (the honest rule check). "mix" alternates. */
  nextJudge() {
    const set = String(this.cfg.judge || 'auto');
    let j = set === 'auto' ? (this.status.judge || 'rules') : set;
    if (j === 'mix') j = (this.turnNo % 2 === 0) ? 'ai' : 'rules';
    this.turnNo++;
    return j === 'ai' ? 'ai' : 'rules';
  }

  // ─────────────────────────────── reactions (server first, local brain as the safety net) ───────────────────────────────
  _local(kind, v, text, judge) {
    return { ...brainReact({ text, name: v?.display || '', kind: kind === 'blurt' ? 'blurt' : 'gate', judge }), engine: 'builtin (overlay)' };
  }
  /** ask for a reaction. Always resolves within ~5 s (never rejects). */
  request(kind, v, text, { judge = 'rules', rule = '' } = {}) {
    const net = this.g.net;
    if (!net || !net.connected) return Promise.resolve(this._local(kind, v, text, judge));
    const rid = `gk${Date.now().toString(36)}${++this.rid}`;
    return new Promise((resolve) => {
      const t = setTimeout(() => { this.pending.delete(rid); resolve(this._local(kind, v, text, judge)); }, 5200);
      this.pending.set(rid, (r) => { clearTimeout(t); resolve(r); });
      net.send({ type: 'ai_react', rid, kind, user: { id: v?.id, name: v?.name }, display: v?.display || '', text: String(text || '').slice(0, 300), rule, judge, sim: !!v?.sim });
    });
  }
  /** {type:'ai_reaction'} from the server */
  onReaction(m) {
    const done = this.pending.get(m.rid);
    if (!done) return;
    this.pending.delete(m.rid);
    let reaction = cleanForDisplay(String(m.reaction || ''), 170);
    if (!reaction || hasProfanity(reaction) || /★/.test(reaction)) reaction = cannedLine();
    done({
      reaction, mood: MOODS.includes(m.mood) ? m.mood : 'suspicious',
      verdict: ['accept', 'deny', 'none'].includes(m.verdict) ? m.verdict : 'none',
      reason: cleanForDisplay(String(m.reason || ''), 90), engine: String(m.engine || 'server'), doubleTake: !!m.doubleTake,
    });
  }

  // ─────────────────────────────── the gate beats ───────────────────────────────
  /** the viewer's comment types out in the big bubble (with key clicks) while the narrator reads it */
  typeComment(actor, who, text, { maxSec = 0, censored = false } = {}) {
    return this.ui.typeBubble(actor, who, text, { onKey: (ch) => this.keyClick(ch), maxSec, censored });
  }
  keyClick(ch) {
    const s = this.g.sound;
    if (!s || !s._noise || /\s/.test(ch) || !s.S?.keyClicks) return;      // config sound.keyClicks (off by default)
    try { s._noise({ dur: 0.018, gain: 0.05 + Math.random() * 0.03, freq: 2600 + Math.random() * 1800, q: 1.2, type: 'bandpass' }); } catch { /* sound off */ }
  }

  /** "thinking…" cloud over Gus until the reaction arrives (at least `minSec`) */
  async think(reactionP, T, minSec = 0.9) {
    const a = this.guard;
    if (a && !this.g.gifts.running) { a.act('think'); a.expr = 'squint'; a.lookCam = true; }
    this.ui.gkThink(a);
    const G = this.g;
    await Promise.race([Promise.all([reactionP, G.wait(minSec, T)]), G.wait(6, T), T ? T.decidedP : new Promise(() => {})]);
  }

  /**
   * Gus says his line: it types out in his bubble, his voice speaks it, his face + body react.
   * waitVoice true: resolves when typed AND spoken (min 2 s). waitVoice false: resolves when the line has typed
   * (+ `beat` s), so the next card can come in while his last words are still being said; `lastSpoken` is the
   * promise of his voice finishing (game.js lets the narrator start only after it).
   */
  async speak(res, T, { waitVoice = true, beat = 0.45 } = {}) {
    const a = this.guard, G = this.g;
    if (!res || !res.reaction) { this.ui.hideGk(); this.lastSpoken = Promise.resolve(); return; }
    const typed = this.ui.gkType(a, res.reaction, { mood: res.mood, onKey: (ch) => this.keyClick(ch) });
    this.playMood(res.mood, res.doubleTake);
    const line = cleanForSpeech(res.reaction, 170);
    const spoken = this.voice ? this.voice.say(line) : G.wait(Narrator.estimate(line));
    // never wait on a voice forever (a stuck synth): the estimate + 4 s at most
    this.lastSpoken = Promise.race([spoken, new Promise((r) => setTimeout(r, (Narrator.estimate(line) + 4) * 1000))]);
    const stop = T ? T.decidedP : new Promise(() => {});
    if (waitVoice) await Promise.race([Promise.all([typed, spoken, G.wait(2.0, T)]), G.wait(Narrator.estimate(line) + 5, T), stop]);
    else await Promise.race([typed.then(() => G.wait(beat, T)), G.wait(8, T), stop]);
  }

  /** judge "rules": after the stamp, Gus agrees with the town rule in one line ("Rules are rules, pal.") */
  outcomeLine(v, pass) {
    const r = ruleOutcomeLine({ pass, name: v?.display || '' });
    this.ui.gkType(this.guard, r.reaction, { mood: r.mood, onKey: (ch) => this.keyClick(ch) });
    // a second line on top of the verdict: only with config tts.speak.verdict (calm by default)
    if (this.voice && speakOn(this.cfg, 'verdict')) this.voice.say(cleanForSpeech(r.reaction, 120));
    this.g.wait(3.4).then(() => { if (this.ui.gkText === r.reaction) this.ui.hideGk(); });
  }
  /** ACCEPTED: Gus is happy for them: a salute or a victory thumbs-up, grinning (skipped while a gift effect uses him) */
  cheer() {
    const a = this.guard, gifts = this.g.gifts;
    if (!a || a.dead || gifts.running) return;
    const tok = ++this.moodTok;
    try { this.emoteH?.stop?.(); } catch { /* ignore */ }
    a.lookCam = true; a.expr = 'grin';
    this.emoteH = gifts.emote(a, Math.random() < 0.5 ? 'salute' : 'victory', { loops: 1, sfx: false });
    this.g.wait(2.6).then(() => {
      if (tok !== this.moodTok || gifts.running) return;
      try { this.emoteH?.stop?.(); } catch { /* ignore */ }
      this.emoteH = null; gifts.guardIdle();
    });
  }

  /** a quick gift reaction in Gus's bubble (gifts override the vibe check: a Rose means ACCEPTED, no matter what) */
  giftLine(v, gift, effect, { speak = false } = {}) {
    const r = giftReaction({ gift, name: v?.display || '', effect });
    const a = this.guard;
    this.ui.gkType(a, r.reaction, { mood: r.mood });
    if (speak && this.voice) this.voice.say(cleanForSpeech(r.reaction, 160));
    this.g.wait(4.2).then(() => { if (this.ui.gkText === r.reaction) this.ui.hideGk(); });
    return r;
  }

  done() { this.ui.hideGk(); this.ui.unsideBubble(); }
  /** hush: the host decided / skipped, or a gift effect took the gate — Gus stops mid-sentence and his bubble goes */
  hush() { try { this.voice && this.voice.stop(); } catch { /* sound off */ } this.done(); }

  // ─────────────────────────────── face + body ───────────────────────────────
  playMood(mood, doubleTake = false) {
    const a = this.guard, G = this.g, gifts = G.gifts;
    if (!a || a.dead) return;
    if (gifts.running) return;                 // a gift effect is using the guard: don't fight it
    const tok = ++this.moodTok;
    try { this.emoteH?.stop?.(); } catch { /* ignore */ }
    this.emoteH = null;
    a.lookCam = true; a.spin.set(0, 0, 0);
    const pop = MOOD_POP[mood] || MOOD_POP.suspicious;
    // the mood emoji pops beside his face (his speech bubble is above his head)
    const popAt = (up = 0.2) => { const w = gifts.headPos(a, up); w.x -= 0.75; w.z += 0.3; return gifts.screen.pop(w, pop[0], { size: 110, dur: 2.6, color: pop[1] }); };
    const s = G.sound;
    if (doubleTake) this.doubleTake(a, mood);
    switch (mood) {
      case 'shocked': a.expr = 'shocked'; a.act('surprised'); if (!doubleTake) { a.hop(0.28, 0.35); s.boing?.(); } popAt(); break;
      case 'laughing': a.expr = 'laugh'; this.emoteH = gifts.emote(a, 'laugh', { loops: 1 }); popAt(); break;
      case 'disgusted': a.expr = 'squint'; a.act('cower'); gifts.sfx.splat?.(); popAt(); break;
      case 'suspicious': a.expr = 'squint'; a.act(Math.random() < 0.5 ? 'leanIn' : 'peer'); popAt(); break;
      case 'love': gifts.guardSwoon(1.5); popAt(0.3); break;
      case 'confused': a.expr = 'sweat'; a.act('shrug'); popAt(); break;
      case 'angry': a.expr = 'angry'; this.emoteH = gifts.emote(a, 'tantrum', { loops: 1 }); s.thud?.(); popAt(); break;
      case 'impressed': a.expr = 'grin'; a.act('clap'); s.ding?.(); popAt(); break;
      default: a.expr = 'smile';
    }
    G.wait(3.2).then(() => {
      if (tok !== this.moodTok || gifts.running) return;
      try { this.emoteH?.stop?.(); } catch { /* ignore */ }
      this.emoteH = null;
      a.spin.set(0, 0, 0); a.lift = 0;
      gifts.guardIdle();
    });
  }
  /** look away… wait… SNAP back, eyes wide, little jump */
  doubleTake(a, mood) {
    const gifts = this.g.gifts, s = this.g.sound;
    a.expr = 'smile';
    gifts.mo(a, 1.05, (u) => {
      if (u < 0.22) a.spin.y = -0.85 * Math.sin((u / 0.22) * Math.PI / 2);              // casually looks away
      else if (u < 0.42) a.spin.y = -0.85;                                               // …beat…
      else if (u < 0.52) { a.spin.y = -0.85 * (1 - (u - 0.42) / 0.1); a.expr = 'shocked'; }   // SNAP back
      else { a.spin.y = Math.sin((u - 0.52) * 40) * 0.06 * (1 - u); a.lift = Math.sin(Math.min(1, (u - 0.52) / 0.3) * Math.PI) * 0.3; }
    }, () => { a.spin.y = 0; a.lift = 0; });
    this.g.wait(0.48).then(() => { s.boing?.(); { const w = gifts.headPos(a, 0.45); w.x += 0.7; w.z += 0.3; gifts.screen.pop(w, '‼', { size: 120, dur: 1.2, color: '#ff5a4a' }); } if (mood === 'shocked') a.act('surprised'); });
  }

  // ─────────────────────────────── chat blurts ───────────────────────────────
  /** maybe react to a chat comment while nobody is at the gate. Returns true if Gus blurts. */
  maybeBlurt(v, text) {
    const b = this.blurtCfg, G = this.g;
    if (!b.enabled || this.blurting) return false;
    if (G.current || G.gifts.holdsGate() || G.paused) return false;
    if (G.clock - this.lastBlurt < Math.max(3, +b.minGap || 10)) return false;
    const lastU = this.blurtUsers.get(v.id) ?? -1e9;
    if (G.clock - lastU < Math.max(0, +b.perUser || 60)) return false;
    if (standout(text) < (b.minScore ?? 2)) return false;
    this.lastBlurt = G.clock; this.blurtUsers.set(v.id, G.clock);
    this.blurt(v, text);
    return true;
  }
  async blurt(v, text) {
    const G = this.g, a = this.guard;
    this.blurting = true;
    try {
      // hidden by the censor (swears / bait / self-harm) or masked (personal info, handles): never shown verbatim
      const quote = `${v.display}: ${gateComment(text, { max: 60 }).display}`;
      this.ui.gkThink(a, quote);
      const res = await this.request('blurt', v, text, { judge: 'rules' });
      const line = cleanForSpeech(res.reaction, 140), speak = this.blurtCfg.speak && this.voice;
      // a server voice (the neural one) makes the clip FIRST, so a blurt never holds the speech queue while it is
      // being made: a visitor who steps up meanwhile is read at once, and Gus keeps his remark to himself
      if (speak) await this.voice.ready?.(line, 6);
      if (G.current || G.gifts.holdsGate()) { this.ui.hideGk(); return; }      // someone stepped up meanwhile
      this.ui.gkType(a, res.reaction, { mood: res.mood, quote, kind: 'blurt' });
      this.playMood(res.mood, false);
      if (speak) this.voice.say(line);
      await G.wait(Math.max(3.4, Narrator.estimate(res.reaction) + 1.2));
      // only take down OUR bubble (a gift may have put Gus's "A ROSE?!" line up meanwhile)
      if ((!G.current || G.current.phase === 'walk') && this.ui.gkText === res.reaction) this.ui.hideGk();
    } finally { this.blurting = false; }
  }
}

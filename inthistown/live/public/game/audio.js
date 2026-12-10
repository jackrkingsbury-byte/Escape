import { SpeechQueue, GiftThanks } from './speechqueue.js';
// Sound: the real HUSS sample (audio/sfx/huss_1..3.wav, the same takes audio/build_audio.py real_huss() uses),
// small synthesized SFX (gate creak, boing, ding, drum roll, party beat) and the narrator (browser speechSynthesis).
//
// Browsers only start audio after a user gesture. OBS / TikTok LIVE Studio browser sources allow autoplay, so there it
// just works (tick "Control audio via OBS" to hear it in the stream). In a normal tab the overlay shows a small
// "click for sound" hint until the first click/key.

const HUSS_URLS = ['/audio/sfx/huss_1.wav', '/audio/sfx/huss_2.wav', '/audio/sfx/huss_3.wav'];
/** the 0.6 s "in this town" sting (from the trend video), played right before Gus's answer now and then (stings.js) */
const STING_URL = '/sfx/in_this_town.wav';

/**
 * Sound defaults (config.json "sound"; every key optional). CALM by default — the streamer: "some of the sound effects
 * are too much, like HUSS HUSS HUSS", "they shouldn't all be on top of each other":
 *   volume      master volume (sound effects AND the Windows voice clips)
 *   sfx         false = no sound effects at all (HUSS included)
 *   sfxVolume   loudness of the sound effects under the master (0..1, default 0.45: quieter than the voices)
 *   huss        the real HUSS sample on ACCEPTED (false = never)
 *   hussEvery   at most one HUSS every this many seconds (default 20); never stacked or repeated in a burst
 *   hussStyle   'one' (default: ONE short "huss") | 'triplet' (the old HUSS! HUSS! HUSS!, still rate-limited)
 *   hussVolume  loudness of the HUSS (0..1, default 0.7)
 *   duck        while anyone speaks, sound effects play at this share of their volume (default 0.2)
 *   repeatGap   the same sound effect at most once per this many seconds (default 2)
 *   minGap      any two sound effects at least this many seconds apart (default 0.6; a stamp / HUSS may cut in)
 *   stingerWait a stamp / HUSS waits up to this many seconds for the voice to finish, else it is skipped (default 4)
 *   emoteSfx    the emotes' little sounds (false by default: the dance moves are silent)
 *   keyClicks   key clicks while a comment types out (false by default)
 *   voiceWait   NO sound effect plays while ANY voice speaks: it waits up to this many seconds for the voice to end,
 *               else it is skipped as stale (default 2; the stamp waits stingerWait). One quiet ambient bed may play.
 * Big gift moments (Rosa, VIP, party, jailbreak, money rain, nuke) play ONE sound each: they open a "moment" (see
 * moment()) that keeps every other effect quiet while it runs.
 */
export const SOUND_DEFAULTS = {
  volume: 0.9, sfx: true, sfxVolume: 0.45, huss: true, hussEvery: 20, hussStyle: 'one', hussVolume: 0.7,
  duck: 0.2, repeatGap: 2, minGap: 0.6, stingerWait: 4, emoteSfx: false, keyClicks: false, voiceWait: 2,
};
/** the sound effects that may interrupt the "one at a time" spacing (the gate's verdict) but never a voice */
const STINGERS = new Set(['stamp']);
/** named effects on Sound that go through the gate (cue()) */
const SOUND_CUES = ['ding', 'pop', 'boing', 'buzzer', 'whoosh', 'creak', 'thud', 'stamp', 'drumroll', 'fanfare', 'chime', 'partyBeat'];

/** a hook for tests / the sound timeline tool: window.__ittAudioHook(event) gets every speech and sound event */
export function audioLog(ev) {
  try { const h = globalThis.__ittAudioHook; if (typeof h === 'function') h({ t: Math.round(performance.now()) / 1000, ...ev }); } catch { /* never breaks audio */ }
}

export class Sound {
  /** opts.now: seconds clock (tests); default performance.now() */
  constructor(cfg, { now = null } = {}) {
    this.cfg = cfg;
    this.ctx = null; this.master = null; this.sfxBus = null; this.hussBufs = [];
    this.muted = false;
    this.now = now || (() => performance.now() / 1000);
    this.speaking = false;
    this.lastCue = new Map(); this.lastAny = -Infinity; this.lastHuss = -Infinity; this.hussIdx = 0;
    this.momentUntil = -Infinity; this.momentName = ''; this._bypass = 0;
    this.voiceSrc = null;
    this.stats = { played: 0, suppressed: 0, huss: 0, hussSkipped: 0, sting: 0 };
    this.stingBuf = null;
    this.activeNodes = 0;          // audio sources playing right now (soak log: must stay flat)
    // every named effect goes through cue(): spacing, repeats, moments, ducking, stingers wait for the voice
    for (const name of SOUND_CUES) {
      const orig = this[name].bind(this);
      this[name] = (...a) => this.cue(name, () => orig(...a), { sting: STINGERS.has(name), prio: STINGERS.has(name) });
    }
  }
  /** the effective sound settings (config.json "sound" over SOUND_DEFAULTS) */
  get S() { return { ...SOUND_DEFAULTS, ...(this.cfg.sound || {}) }; }
  get sfxOn() { return this.S.sfx !== false; }
  /** where sound effects go (the ducked effects bus; the master before init) */
  get sfxOut() { return this.sfxBus || this.master; }
  /** create the AudioContext and preload the HUSS takes. Safe to call many times. */
  async init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.S.volume ?? 0.9;
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.gain.value = this._sfxLevel();
    this.sfxBus.connect(this.master);
    const load = async (u) => { try { const b = await (await fetch(u)).arrayBuffer(); return await this.ctx.decodeAudioData(b); } catch { return null; } };
    [this.hussBufs, this.stingBuf] = await Promise.all([Promise.all(HUSS_URLS.map(load)), load(STING_URL)]);
  }
  _sfxLevel() { const S = this.S; return Math.max(0, Math.min(1, Number(S.sfxVolume ?? 0.45))) * (this.speaking || this.cutSrc ? Math.max(0, Math.min(1, Number(S.duck ?? 0.2))) : 1); }
  /** the speech queue tells us when a voice starts / stops: effects duck under it */
  setSpeaking(on) {
    on = !!on;
    if (on === this.speaking) return;
    this.speaking = on;
    if (this.sfxBus && this.ctx) {
      const g = this.sfxBus.gain, t = this.ctx.currentTime;
      try { g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(this._sfxLevel(), t + (on ? 0.08 : 0.35)); } catch { g.value = this._sfxLevel(); }
    }
    audioLog({ type: on ? 'duck-on' : 'duck-off' });
  }
  get blocked() { return !!this.ctx && this.ctx.state === 'suspended'; }
  /** WAV/MP3 bytes → AudioBuffer (null on failure) */
  async decode(bytes) { if (!this.ctx || !bytes) return null; try { return await this.ctx.decodeAudioData(bytes); } catch { return null; } }
  /** play a narrator clip through the same output as the sound effects (so OBS captures it). Returns the source.
   *  Only ONE voice clip plays at a time: a clip still playing is stopped first (two voices never overlap). */
  playVoice(buf, gain = 1, onEnd = null, rate = 1) {
    if (!this.ctx || !buf) { onEnd && onEnd(); return null; }
    this.stopVoice();
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = this.cutSrc ? gain * this._cutDuck() : gain;      // a cut-in is on: start under it
    s.connect(g).connect(this.master);
    this.activeNodes++;
    s.onended = () => { this.activeNodes--; try { g.disconnect(); } catch { /* gone */ } if (this.voiceSrc === s) { this.voiceSrc = null; this.voiceGain = null; } onEnd && onEnd(); };
    this.voiceSrc = s; this.voiceGain = g; this.voiceLevel = gain;
    s.start();
    return s;
  }
  /** how loud the voice underneath a cut-in stays (sound.cutInDuck, default 0.3: still heard, never stopped) */
  _cutDuck() { return Math.max(0.05, Math.min(1, Number(this.S.cutInDuck ?? 0.3))); }
  /**
   * A CUT-IN (the Rosa "<name>! Skipped the line!"): played at once OVER whoever is speaking. The voice underneath is
   * only turned down (cutInDuck) and comes back up when the cut-in ends — it is never stopped or skipped, so a comment
   * is still read in full (number one rule). One cut-in at a time: a second one waits for the first. Returns a Promise
   * that resolves when it has played.
   */
  playCutIn(buf, gain = 1, rate = 1) {
    const run = () => new Promise((resolve) => {
      if (!this.ctx || !buf) return resolve(false);
      const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
      const g = this.ctx.createGain(); g.gain.value = gain;
      s.connect(g).connect(this.master);
      this.activeNodes++;
      const ramp = (to, sec) => {
        const vg = this.voiceGain; if (!vg) return;
        const t = this.ctx.currentTime;
        try { vg.gain.cancelScheduledValues(t); vg.gain.setValueAtTime(vg.gain.value, t); vg.gain.linearRampToValueAtTime(to, t + sec); } catch { vg.gain.value = to; }
      };
      this.cutSrc = s;
      ramp((this.voiceLevel ?? 1) * this._cutDuck(), 0.08);
      if (this.sfxBus) { try { this.sfxBus.gain.setValueAtTime(this._sfxLevel(), this.ctx.currentTime); } catch { /* optional */ } }
      audioLog({ type: 'cutin-start', under: !!this.voiceSrc, dur: Math.round(buf.duration / rate * 100) / 100 });
      s.onended = () => {
        this.activeNodes--; try { g.disconnect(); } catch { /* gone */ }
        if (this.cutSrc === s) this.cutSrc = null;
        ramp(this.voiceLevel ?? 1, 0.3);
        if (this.sfxBus) { try { this.sfxBus.gain.setValueAtTime(this._sfxLevel(), this.ctx.currentTime); } catch { /* optional */ } }
        audioLog({ type: 'cutin-end' });
        resolve(true);
      };
      s.start();
    });
    this._cutChain = (this._cutChain || Promise.resolve()).then(run, run);
    return this._cutChain;
  }
  stopVoice() { const v = this.voiceSrc; this.voiceSrc = null; if (v) { try { const f = v.onended; v.onended = null; v.stop(); f && f(); } catch { /* already done */ } } }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : (this.S.volume ?? 0.9); }

  // ── the gate every sound effect goes through ──
  /**
   * Play the named effect `name` (fn makes the sound) if the calm rules allow it:
   *   sfx off → never · inside a big gift moment → only its signature (or a prio cue) · the same effect again within
   *   repeatGap → skipped · another effect less than minGap ago → skipped (prio cues may cut in) · sting (stamp):
   *   waits for the voice to finish (stingerWait), skipped if it is still talking.
   * Everything else plays ducked while someone speaks. Returns true when it played (or was scheduled after speech).
   */
  cue(name, fn, { prio = false, sting = false } = {}) {
    const S = this.S, t = this.now();
    const skip = (why) => { this.stats.suppressed++; audioLog({ type: 'sfx-skip', name, why }); return false; };
    if (!this.sfxOn) return skip('sfx-off');
    const bypass = this._bypass > 0;
    if (!bypass && !prio && t < this.momentUntil) return skip('moment:' + this.momentName);
    if (!bypass && t - (this.lastCue.get(name) ?? -Infinity) < Number(S.repeatGap ?? 2)) return skip('repeat');
    if (!bypass && !prio && t - this.lastAny < Number(S.minGap ?? 0.6)) return skip('crowded');
    // no sound effect over a voice: the stamp waits stingerWait for it, everything else voiceWait (else skipped)
    if (this.speaking) return this._afterSpeech(name, fn, sting ? Number(S.stingerWait ?? 4) : Number(S.voiceWait ?? 2));
    return this._play(name, fn);
  }
  /** run `run` as soon as no voice speaks (polls every 60 ms), or skip it after `wait` s (stale) */
  _whenQuiet(name, run, wait) {
    const until = this.now() + Math.max(0, wait);
    audioLog({ type: 'sfx-wait', name });
    let tries = Math.ceil(Math.max(0, wait) / 0.06) + 5;
    const poll = () => {
      if (!this.speaking) return run();
      if (this.now() >= until || --tries <= 0) { this.stats.suppressed++; audioLog({ type: 'sfx-skip', name, why: 'voice-still-talking' }); return; }
      setTimeout(poll, 60);
    };
    setTimeout(poll, 60);
    return true;
  }
  _play(name, fn) {
    const t = this.now();
    this.lastCue.set(name, t); this.lastAny = t; this.stats.played++;
    audioLog({ type: 'sfx', name, ducked: this.speaking });
    try { fn(); } catch { /* audio not ready */ }
    return true;
  }
  /** a stinger (stamp / HUSS) waits for the voice to finish — it never lands on top of a voice */
  _afterSpeech(name, fn, wait = Number(this.S.stingerWait ?? 4)) {
    const until = this.now() + Math.max(0, wait);
    this.lastCue.set(name, this.now());     // no second copy while this one waits
    audioLog({ type: 'sfx-wait', name });
    let tries = Math.ceil(Math.max(0, wait) / 0.06) + 5;   // also bounded by count (a frozen clock never polls forever)
    const poll = () => {
      if (!this.speaking) return this._play(name, fn);
      if (this.now() >= until || --tries <= 0) { this.stats.suppressed++; audioLog({ type: 'sfx-skip', name, why: 'voice-still-talking' }); return; }
      setTimeout(poll, 60);
    };
    setTimeout(poll, 60);
    return true;
  }
  /**
   * A big gift moment: for `sec` seconds only its signature sound plays (`signature` is played now, if given; or call
   * signature() later, e.g. the nuke's BOOM). The gate's stamp may still cut in.
   */
  moment(label, sec, signature = null) {
    this.momentUntil = Math.max(this.momentUntil, this.now() + Math.max(0, Number(sec) || 0));
    this.momentName = String(label || 'moment');
    audioLog({ type: 'moment', name: this.momentName, sec: Number(sec) || 0 });
    if (signature) this.signature(this.momentName, signature);
  }
  /** the effect `label` is over: its quiet window ends now (a no-op when another moment took over) */
  endMoment(label) {
    if (this.momentName !== String(label || 'moment') || this.now() >= this.momentUntil) return;
    this.momentUntil = this.now();
    audioLog({ type: 'moment-end', name: this.momentName });
  }
  /** is a big gift moment running (its one sound owns the audio)? */
  inMoment() { return this.now() < this.momentUntil; }
  /** play `fn` as the current moment's ONE sound (it may contain any named effects) */
  signature(label, fn) {
    if (!this.sfxOn) return false;
    // never over a voice: the moment's sound waits (voiceWait) for the line to end, else it is skipped
    if (this.speaking) return this._whenQuiet('signature:' + String(label || ''), () => this.signature(label, fn), Number(this.S.voiceWait ?? 2));
    this._bypass++;
    try { audioLog({ type: 'signature', name: String(label || '') }); fn(); } catch { /* audio optional */ } finally { this._bypass--; }
    return true;
  }

  _buf(buf, when = 0, gain = 1, rate = 1, dest = null) {
    if (!this.ctx || !buf) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(g).connect(dest || this.sfxOut); this._track(s, g); s.start(this.ctx.currentTime + when);
    return s;
  }
  /** count a playing source and free its graph when it ends (the soak log watches activeNodes) */
  _track(src, ...nodes) {
    this.activeNodes++;
    const prev = src.onended;
    src.onended = (e) => { this.activeNodes--; for (const n of nodes) { try { n.disconnect(); } catch { /* gone */ } } try { src.disconnect(); } catch { /* gone */ } if (prev) prev(e); };
  }
  /**
   * The "in this town" sting (stings.js decides when): played at sfx.townStingVolume (0.9) of the effects bus. It
   * ducks nothing and never plays over a voice (the caller only asks while nobody speaks). Resolves when it has ended
   * (at once when there is no audio / no clip).
   */
  playTownSting() {
    const buf = this.stingBuf;
    if (!this.ctx || !buf || !this.sfxOn || this.muted || this.speaking) { audioLog({ type: 'sfx-skip', name: 'townSting', why: !buf ? 'no-clip' : this.speaking ? 'voice' : 'off' }); return Promise.resolve(false); }
    const vol = Math.max(0, Math.min(1, Number(this.cfg.sfx?.townStingVolume ?? 0.9)));
    return new Promise((resolve) => {
      const s = this._buf(buf, 0, vol, 1);
      this.stats.sting++; this.lastAny = this.now();
      audioLog({ type: 'sfx', name: 'townSting', dur: buf.duration });
      let done = false;
      const end = () => { if (done) return; done = true; audioLog({ type: 'sfx-end', name: 'townSting' }); resolve(true); };
      if (s) { const prev = s.onended; s.onended = (e) => { prev && prev(e); end(); }; }
      setTimeout(end, (buf.duration + 0.4) * 1000);       // safety net
    });
  }
  /** seconds of the town sting clip (0 when not loaded) */
  get stingSec() { return this.stingBuf ? this.stingBuf.duration : 0; }
  /**
   * HUSS — at most ONE every `hussEvery` seconds (20 by default), never stacked: a call inside that window is skipped.
   * Plays one short take (hussStyle 'one') or the old triplet ('triplet'). Waits for a voice to finish (never on top
   * of speech). Returns true when it played (or will, right after the voice).
   */
  huss(pitch = 1) {
    const S = this.S, t = this.now();
    if (!this.sfxOn || S.huss === false) { audioLog({ type: 'sfx-skip', name: 'huss', why: 'off' }); return false; }
    if (t - this.lastHuss < Math.max(0, Number(S.hussEvery ?? 20))) { this.stats.hussSkipped++; audioLog({ type: 'sfx-skip', name: 'huss', why: 'rate' }); return false; }
    this.lastHuss = t; this.stats.huss++;
    const vol = Math.max(0, Math.min(1, Number(S.hussVolume ?? 0.7)));
    const play = () => {
      if (S.hussStyle === 'triplet') [0, 0.21, 0.40].forEach((w, i) => this._buf(this.hussBufs[i % 3], w, vol, pitch * [1, 1.02, 0.98][i]));
      else this._buf(this.hussBufs[this.hussIdx++ % 3], 0, vol, pitch);
    };
    if (this.speaking) return this._afterSpeech('huss', play, Math.min(2, Number(S.stingerWait ?? 4)));
    // never right on top of the stamp: at least minGap after the last effect
    const gap = Number(S.minGap ?? 0.6) - (t - this.lastAny);
    if (gap > 0.02) { audioLog({ type: 'sfx-wait', name: 'huss' }); setTimeout(() => this._play('huss', play), gap * 1000); return true; }
    return this._play('huss', play);
  }
  /** old names: both are ONE rate-limited huss now (sound.hussStyle 'triplet' brings the triplet back) */
  hussTriplet(pitch = 1) { return this.huss(pitch); }
  hussOne(i = 0, pitch = 1) { return this.huss(pitch); }

  // ── tiny synth helpers ──
  _tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.2, gain = 0.3, when = 0, attack = 0.005 } = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.sfxOut); this._track(o, g); o.start(t); o.stop(t + dur + 0.05);
  }
  _noise({ dur = 0.2, gain = 0.2, when = 0, freq = 2000, q = 1, type = 'bandpass' } = {}) {
    if (!this.ctx || !this.sfxOn) return;
    const t = this.ctx.currentTime + when, n = Math.floor(this.ctx.sampleRate * dur);
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = b;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(this.sfxOut); this._track(s, f, g); s.start(t);
  }
  ding() { this._tone({ type: 'triangle', f0: 1320, dur: 0.5, gain: 0.25 }); this._tone({ type: 'triangle', f0: 1760, dur: 0.6, gain: 0.18, when: 0.09 }); }
  pop() { this._tone({ type: 'sine', f0: 600, f1: 1200, dur: 0.09, gain: 0.25 }); }
  boing() { this._tone({ type: 'sine', f0: 140, f1: 520, dur: 0.45, gain: 0.45 }); this._tone({ type: 'square', f0: 90, f1: 300, dur: 0.3, gain: 0.08 }); }
  buzzer() { this._tone({ type: 'sawtooth', f0: 150, f1: 120, dur: 0.55, gain: 0.22 }); this._tone({ type: 'square', f0: 155, f1: 118, dur: 0.55, gain: 0.12 }); }
  whoosh() { this._noise({ dur: 0.5, gain: 0.35, freq: 900, q: 0.7 }); }
  creak() { this._tone({ type: 'sawtooth', f0: 95, f1: 70, dur: 0.9, gain: 0.07, attack: 0.1 }); this._noise({ dur: 0.9, gain: 0.08, freq: 400, q: 3 }); }
  thud() { this._tone({ type: 'sine', f0: 120, f1: 45, dur: 0.25, gain: 0.5 }); this._noise({ dur: 0.12, gain: 0.2, freq: 300 }); }
  stamp() { this._tone({ type: 'sine', f0: 160, f1: 50, dur: 0.18, gain: 0.6 }); this._noise({ dur: 0.08, gain: 0.35, freq: 1200, q: 0.5 }); }
  drumroll(dur = 1.2) { for (let t = 0; t < dur; t += 0.045) this._noise({ dur: 0.05, gain: 0.05 + 0.12 * (t / dur), freq: 250 + 200 * (t / dur), q: 1.4, when: t }); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this._tone({ type: 'triangle', f0: f, dur: 0.32, gain: 0.16, when: i * 0.09 })); }
  chime() { [784, 988, 1175].forEach((f, i) => this._tone({ type: 'sine', f0: f, dur: 0.6, gain: 0.12, when: i * 0.07 })); }
  /** simple 4-on-the-floor party beat for `dur` seconds (kick + hat + a little bass riff) */
  partyBeat(dur = 10, bpm = 124) {
    if (!this.ctx || !this.sfxOn) return;
    const b = 60 / bpm, riff = [55, 55, 82.4, 73.4];
    for (let i = 0, t = 0; t < dur; i++, t = i * b) {
      this._tone({ type: 'sine', f0: 150, f1: 42, dur: 0.22, gain: 0.55, when: t });
      this._noise({ dur: 0.05, gain: 0.08, freq: 8000, q: 0.8, type: 'highpass', when: t + b / 2 });
      this._tone({ type: 'sawtooth', f0: riff[i % 4] * 2, dur: b * 0.45, gain: 0.06, when: t + b / 2 });
    }
  }
}

// ═════════════════════════════════════════════ narrator ═════════════════════════════════════════════════════════════
/**
 * What is SPOKEN (config.json tts.speak; the streamer: "maybe not read out everything, only the main parts"). By default
 * only: the viewer's comment (in their own voice) and Gus's answer (which already ends with the verdict: "…Access
 * denied!"). Gifts are never spoken by default (the streamer: "it doesn't have to read it out … a sign pops up in the
 * middle while everything carries on"): each gift is a pop-up sign (hud.giftPop). Every other line (gift thank-yous,
 * the Rosa cut-in, verdict call-outs, banners, "is coming in", counters, jail lines, "next!") stays on screen only,
 * unless switched back on here.
 */
export const SPEAK_DEFAULTS = {
  comments: true,     // the viewer's comment, in their own voice
  gus: true,          // Gus's / Cousin Dez's "In this town…" answer (with the verdict at the end)
  thanks: false,      // "Thank you for the gift, <name>!" (merged, calm moments only, max one line per 20 s, never under spam) — OFF:
                      // a gift is the pop-up sign mid-screen (hud.giftPop), the voice stays on the comment / Gus
  rosa: false,        // the reader's "<name>! Skipped the line!": a CUT-IN, said at once over whoever talks (they are turned down) — OFF
  verdict: false,     // a separate "ACCEPTED!" / "DENIED!" call-out on top of Gus's answer
  banners: false,     // gift banners read aloud ("VIP coming through!", "Make it rain!", "Nuke incoming!", "skipped the queue")
  jail: false,        // "Keep it nice, chat!"
  status: false,      // "Next in line!", "X wants to get in!" (no comment), role names
  censored: false,    // "X wrote something I can't repeat!"
};
/** may this kind of line be spoken? (cfg.tts.speak[kind]; unknown kinds are off) */
export function speakOn(cfg, kind) {
  const S = { ...SPEAK_DEFAULTS, ...(cfg?.tts?.speak || {}) };
  if (kind === 'thanks' && cfg?.tts?.thanks === false) return false;
  return S[kind] === true;
}
/**
 * The announcer (the voice that reads names / thanks — not the viewers, not Gus): lighter and friendlier than Gus.
 * tts.announcer { voice, pitch, rate, wavShift } — voice '' = the first light / female natural voice found (never the
 * one Gus or Cousin Dez uses); wavShift = the Windows clip's playback shift (System.Speech has no pitch).
 */
export const ANNOUNCER_DEFAULTS = { voice: '', pitch: 1.18, rate: 1.08, wavShift: 1.05 };
/** light / female voices first, natural / neural ones before the rest */
export const LIGHT_VOICE_RE = /\b(aria|jenny|michelle|ana|emma|ava|libby|sonia|maisie|natasha|clara|sara|nancy|jane|samantha|karen|moira|tessa|fiona|victoria|serena|zira|hazel|susan|eva|catherine|heera|linda|female|woman|girl)\b/i;
const NATURAL_RE = /natural|neural|online|premium|enhanced/i;
/** pick the announcer's voice from a list of voices (objects with .name/.lang or plain names); avoid = names to skip */
export function pickLightVoice(voices = [], { want = '', avoid = [] } = {}) {
  const list = (voices || []).map((v) => (typeof v === 'string' ? { name: v, lang: 'en' } : v)).filter((v) => v && v.name);
  if (!list.length) return null;
  const w = String(want || '').toLowerCase();
  if (w) { const hit = list.find((v) => v.name.toLowerCase().includes(w)); if (hit) return hit; }
  const bad = new Set((avoid || []).filter(Boolean).map((x) => String(x).toLowerCase()));
  const ok = list.filter((v) => !bad.has(v.name.toLowerCase()));
  const en = (v) => !v.lang || /^en/i.test(v.lang);
  return ok.find((v) => en(v) && LIGHT_VOICE_RE.test(v.name) && NATURAL_RE.test(v.name))
    || ok.find((v) => en(v) && LIGHT_VOICE_RE.test(v.name))
    || ok.find((v) => en(v) && v.default) || ok.find((v) => en(v)) || ok[0] || list[0];
}

/**
 * Narrator. say() resolves when the line finished (or after a safety timeout, so the game never hangs if there is no
 * voice). With TTS off it resolves after a reading-time estimate, so the on-screen text still gets its time.
 *
 * Engines (config.json tts.engine, or ?narrator= in the overlay link):
 *   'neural'   the ONE neural voice (server tts/voice_server.py: the young, bright "In this town" narrator from our
 *              videos). EVERY line — the viewer's comment, Gus's answer, the priority-pass line, the thanks — is said
 *              in this same voice (no per-voice pitch shift; speed varies by a few % at most: tts.neural.*Speed).
 *              The server makes a WAV (GET /tts), played through WebAudio like the HUSS sample, so it reaches the
 *              stream. Lines are fetched ahead (prepare()) while the visitor walks up / while the comment is read.
 *   'windows'  the server's GET /tts as well: the neural voice whenever the server has it ready (so the streamer's
 *              ?narrator=windows link gets it automatically), else Windows' own offline voices (System.Speech).
 *   'browser'  speechSynthesis. Simple, but in OBS the voice plays straight to the PC speakers, NOT through
 *              "Control audio via OBS", and some LIVE Studio / OBS builds have no voices at all.
 *   'auto'     (default) the neural voice when the server has it (ready or loading); otherwise as before: 'windows'
 *              inside OBS (window.obsstudio) when the server can speak, else the browser voice if there is one, else
 *              'windows' if available.
 * ONE VOICE ONLY (tts.neural.oneVoice, default on): the neural voice is the only voice. A line it cannot make in time
 * (still loading, a busy PC) is shown for its reading time without a voice — never said by a browser or Windows voice.
 * With oneVoice false: a line the server cannot make is said by a browser voice (when there is one), or shown.
 *
 * Every voice (announcer, viewers, Gus, Cousin Dez) shares ONE SpeechQueue: strictly one line at a time.
 */
export class Narrator {
  /** opts.queue: share one SpeechQueue between voices (Gus + narrator + guest never talk over each other) */
  constructor(cfg, sound = null, { queue = null, key = 'narrator' } = {}) {
    this.cfg = cfg; this.sound = sound; this.key = key;
    this.announcer = key === 'narrator';
    this.A = { ...ANNOUNCER_DEFAULTS, ...(cfg.tts?.announcer || {}) };
    this.queue = queue || new SpeechQueue((item) => item.opts.__voice._speak(item.text, item.opts),
      { maxPending: Number(cfg.tts?.maxPending) || 6, maxChars: 400, onEvent: (e) => this._onQueue(e) });
    this.synth = (typeof window !== 'undefined' && window.speechSynthesis) || null;
    this.voice = null;
    this.engine = 'browser';
    this.cache = new Map();     // text → Promise<{buf, engine}|null>   (server engines: neural / windows)
    this.neural = false;        // the server's neural voice is on (engine 'neural'): one voice for every line
    this.failures = 0;          // server lines in a row that could not be made (3 → browser voices, if any — never with one voice only)
    this.gen = 0;               // bumped by stop(), so a clip that arrives late is not played
    this.enabled = !!cfg.tts.enabled && !!this.synth;
    this.serverVoice = '';      // windows engine: the server voice this narrator asks for ('' = the server default)
    this.others = [];           // other voices (Gus, Dez) whose voice the announcer must not use
    let ready; this.ready = new Promise((r) => (ready = r)); this._ready = ready;
    if (this.synth && this.announcer) {
      const pickVoice = () => {
        const vs = this.synth.getVoices();
        if (!vs.length) return;
        this.voice = pickLightVoice(vs, { want: this.A.voice || cfg.tts.voice || '', avoid: this.others.map((o) => o.voiceName && o.voiceName()) });
      };
      this._pickBrowser = pickVoice;
      pickVoice();
      this.synth.addEventListener?.('voiceschanged', pickVoice);
    }
    this.calm = null;           // game.js: () => true when no gate turn is talking (thanks / quiet lines wait for it)
    if (this.announcer) {
      // (a thank-you not ready within 8 s is dropped: it never holds up the comment / Gus behind it)
      this.thanks = new GiftThanks((line) => this.say(line, { prio: 'thanks', maxWait: 8 }), {
        perGifterSec: Number(cfg.tts?.thanksEvery ?? 10), mergeSec: 1.2, gapSec: Number(cfg.tts?.thanksGap ?? 20),
        waitSec: Number(cfg.tts?.thanksWait ?? 15), spamCount: Number(cfg.tts?.thanksSpam ?? 6), spamSec: 10,
        isBusy: () => this.queue.isBusy, isCalm: () => (this.calm ? !!this.calm() : true),
      });
    }
  }
  _onQueue(e) {
    if (e.type === 'start') {
      this.sound?.setSpeaking?.(true);
      // windows engine: fetch the NEXT lines' WAVs while this one plays (no gap between comment → Gus → verdict)
      try { for (const it of this.queue.items.slice(0, 2)) it.opts?.__voice?.prepare?.(it.text, it.opts); } catch { /* optional */ }
    }
    if (e.type === 'idle') this.sound?.setSpeaking?.(false);
    audioLog({ type: 'speech-' + e.type, voice: e.voice, text: e.text, pending: e.pending });
  }
  /** the announcer's default rate / pitch (viewer lines pass their own) */
  get baseRate() { return this.announcer ? Number(this.A.rate ?? 1.08) : Number(this.cfg.tts.rate ?? 1); }
  get basePitch() { return this.announcer ? Number(this.A.pitch ?? 1.18) : Number(this.cfg.tts.pitch ?? 1); }
  /** one voice only (tts.neural.oneVoice, default on): never a browser voice in place of the server's ONE voice */
  get oneVoice() { return this.cfg.tts?.neural?.oneVoice !== false; }
  /** the overlay gets its voice as WAVs from the server (neural voice, or Windows' voices) */
  get server() { return this.engine === 'windows' || this.engine === 'neural'; }
  /** neural voice: the speed factor of this voice on the ONE voice (reader 1, Gus tts.neural.gusSpeed; ±5 % at most) */
  get neuralSpeed() {
    const N = this.cfg.tts?.neural || {};
    const s = Number(this.key === 'narrator' ? N.readerSpeed ?? 1 : N.gusSpeed ?? 1) || 1;
    return Math.max(0.95, Math.min(1.05, s));
  }
  /** Windows clips: the voice's own playback shift (announcer a little lighter, Gus deeper — from its pitch) */
  get baseShift() {
    if (this.announcer) return Number(this.A.wavShift ?? 1.05);
    return Math.max(0.9, Math.min(1.1, 1 + (Number(this.cfg.tts.pitch ?? 1) - 1) * 0.2));
  }
  /** pick the engine (see above). Never throws; safe to skip (then it is 'browser'). */
  async init() {
    try {
      const want = String(this.cfg.tts.engine || 'auto').toLowerCase();
      this._want = want;
      // what the server can say: Windows voices (names) and/or the neural voice (ready, or still loading)
      let info = null;
      const serverInfo = async () => {
        if (!info) {
          try { const j = await (await fetch('/tts/voices', { cache: 'no-store' })).json(); info = j && typeof j === 'object' ? j : {}; }
          catch { info = {}; }
        }
        return info;
      };
      const neuralOn = async () => { const st = (await serverInfo()).neural?.state; return st === 'ready' || st === 'starting'; };
      const server = async () => (await neuralOn()) || ((await serverInfo()).voices || []).length > 0;
      this._server = server;
      const N = this.cfg.tts?.neural || {};
      const neuralOk = async () => N.enabled !== false && (await neuralOn());
      if (!this.cfg.tts.enabled) this.engine = 'browser';
      else if (want === 'browser') this.engine = 'browser';
      // the streamer's ?narrator=windows link, ?narrator=neural and 'auto' all get the neural voice when the server has it
      else if (await neuralOk()) this.engine = 'neural';
      // ONE VOICE ONLY: the server's neural voice is THE voice even while it is restarting / being tried again (the
      // server never hands its lines to the Windows voice; a line it cannot make is shown without a voice)
      else if (this.oneVoice && N.enabled !== false && (await serverInfo()).neural && (await serverInfo()).neural.state !== 'disabled') this.engine = 'neural';
      else if (want === 'windows' || want === 'neural') this.engine = (await server()) ? 'windows' : 'browser';
      else if (typeof window !== 'undefined' && window.obsstudio && (await server())) this.engine = 'windows';
      else if (await this.browserHasVoices(1500)) this.engine = 'browser';
      else this.engine = (await server()) ? 'windows' : 'browser';
      this.neural = this.engine === 'neural';
      this.enabled = !!this.cfg.tts.enabled && (this.server || !!this.synth);
      if (this.server) {
        // Windows voice names are still picked (the server's fallback when the neural voice cannot make a line)
        this.serverVoices = ((await serverInfo()).voices || []).map((v) => (typeof v === 'string' ? v : v.name)).filter(Boolean);
        // the announcer: a light / female Windows voice (Zira, Hazel, Aria…) unless tts.announcer.voice / tts.voice names one
        if (this.announcer) { const v = pickLightVoice(this.serverVoices, { want: this.A.voice || this.cfg.tts.voice || '' }); this.serverVoice = v ? v.name : ''; }
      }
      if (this.announcer) console.log(`[overlay] narrator: ${this.enabled ? this.engine + ' voice' : 'off'}${this.neural ? ' · ONE voice for every line (' + (info?.neural?.line || 'neural') + ')' : this.voiceName() ? ' · announcer ' + this.voiceName() : ''}`);
      this._want = want; this._wasServer = this.server;
      if (this.cfg.tts.enabled && want !== 'browser') this._watchServer();
    } finally { this._ready(); }
  }
  /**
   * Back to the server voice by itself: when this voice is on browser voices only because the server was not there
   * (the page opened while it was restarting, or 3 lines failed during a restart), it asks the server again every
   * `sec` seconds and switches back as soon as the neural voice (or, for a ?narrator=windows link, Windows' voices)
   * is there — no reload of the overlay needed. Never runs for an overlay that asked for browser voices.
   */
  _watchServer(sec = 15) {
    if (this._watch) return;
    const check = async () => {
      if (this.engine !== 'browser' || this._checking) return;
      this._checking = true;
      try {
        const j = await (await fetch('/tts/voices', { cache: 'no-store' })).json();
        const names = (j?.voices || []).map((v) => (typeof v === 'string' ? v : v.name)).filter(Boolean);
        const N = this.cfg.tts?.neural || {};
        let to = '';
        if (N.enabled !== false && j?.neural?.state === 'ready') to = 'neural';
        else if (names.length && (this._wasServer || this._want === 'windows' || this._want === 'neural')) to = 'windows';
        if (!to || this.engine !== 'browser') return;
        this.engine = to; this.neural = to === 'neural'; this.failures = 0; this.cache.clear();
        this.serverVoices = names;
        if (this.announcer && !this.serverVoice) { const v = pickLightVoice(names, { want: this.A.voice || this.cfg.tts.voice || '' }); this.serverVoice = v ? v.name : ''; }
        this.enabled = !!this.cfg.tts.enabled;
        if (this.announcer) console.log(`[overlay] narrator: the server voice is back · ${to} voice`);
        audioLog({ type: 'voice-engine', voice: this.key, engine: to, why: 'server back' });
      } catch { /* server still away: try again later */ } finally { this._checking = false; }
    };
    this._watchCheck = check;
    this._watch = setInterval(check, sec * 1000);
    this._watch?.unref?.();
  }
  /** the voices this engine can use (browser: speechSynthesis voices; windows: the server's installed voice names) */
  voices() {
    if (this.server) return this.serverVoices || [];
    try { return this.synth ? this.synth.getVoices() : []; } catch { return []; }
  }
  /** the name of the voice this narrator speaks with (browser voice or the server voice it asks for) */
  voiceName() { return this.server ? String(this.serverVoice || this.cfg.tts.voice || '') : (this.voice ? this.voice.name : ''); }
  browserHasVoices(ms) {
    return new Promise((resolve) => {
      if (!this.synth) return resolve(false);
      const t0 = performance.now();
      const poll = () => { if (this.synth.getVoices().length) resolve(true); else if (performance.now() - t0 > ms) resolve(false); else setTimeout(poll, 100); };
      poll();
    });
  }
  setEnabled(on) { this.enabled = !!on && (this.server || !!this.synth); if (!this.enabled) this.stop({ all: true }); }
  /**
   * Stop THIS voice: its waiting lines are dropped and its line playing now is cut. A viewer's gate comment (a
   * protected line) is never cut by another voice stopping (number one rule) — only { all: true } (the host's SKIP,
   * TTS switched off) stops everything.
   */
  stop({ all = false } = {}) {
    const q = this.queue, mine = (x) => !!x && (all || (x.voice === this.key && !x.protect));
    for (const x of [...q.items]) if (mine(x)) q._drop(x);
    if (q.current && !mine(q.current)) return;           // someone else (e.g. a viewer's comment) is speaking: leave it
    this.gen++;
    try { this.synth && this.synth.cancel(); } catch { /* ignore */ }
    try { this.clip && this.clip.stop(); } catch { /* ignore */ }
    this.clip = null;
  }
  /** server engines: start fetching a line now so it is ready when it is said */
  prepare(text, opts = {}) { if (text && this.enabled && this.server) this._wav(text, opts); }
  /** resolves true once `text` can be played at once (a server voice: its clip is made), false after `sec` seconds */
  ready(text, sec = 6) {
    if (!text || !this.enabled || !this.server) return Promise.resolve(true);
    return Promise.race([this._wav(text).then((x) => !!x && !x.busy), new Promise((r) => setTimeout(() => r(false), sec * 1000))]);
  }
  /**
   * server engines → Promise<{ buf, engine } | null>. Neural: the ONE voice, only the small speed factor of this voice
   * is sent (a viewer's own voice / pitch does not exist there). Windows (also the server's fallback when the neural
   * voice cannot make a line): a per-viewer voice / speed (opts.voiceName, opts.rate); System.Speech has no pitch
   * control, so a viewer's pitch offset is applied as a small playback shift (opts.wavShift, ±8 %).
   */
  _wav(text, { voiceName = null, rate = null, now = false } = {}) {
    const voice = voiceName || this.serverVoice || this.cfg.tts.voice || '';
    const r = String(rate ?? this.baseRate ?? 1);
    const speed = this.neural ? this.neuralSpeed.toFixed(3) : '';
    // neural: the same text is the same clip for every voice (reader and Gus share one voice), so one fetch serves both
    const key = this.neural ? `neural|${speed}|${text}` : `${voice}|${r}|${text}`;
    let p = this.cache.get(key);
    const q = new URLSearchParams({ text, rate: r });
    if (voice) q.set('voice', voice);
    if (speed) q.set('speed', speed);
    if (p && now && !p.settled && this.neural) {
      // made early (prefetch) and still waiting at the server: it is wanted NOW, so it moves up the server's line
      // (a HEAD request: no second copy of the clip comes back)
      const h = new URLSearchParams(q); h.set('now', '1');
      fetch('/tts?' + h, { method: 'HEAD' }).catch(() => { /* only a hint */ });
    }
    if (!p) {
      if (now) q.set('now', '1');
      const t0 = performance.now();
      p = fetch('/tts?' + q).then(async (res) => {
        // 503 + one voice only: the ONE voice is loading / busy — not a failure, and no other voice may stand in
        if (res.status === 503) return { busy: true };
        if (!res.ok) return null;
        const engine = res.headers?.get?.('X-TTS-Engine') || (this.neural ? 'neural' : 'windows');
        const b = await res.arrayBuffer();
        const buf = b && this.sound ? await this.sound.decode(b) : null;
        if (buf) audioLog({ type: 'tts-ready', voice: this.key, engine, ms: Math.round(performance.now() - t0), cached: res.headers?.get?.('X-TTS-Cached') === '1', text: String(text).slice(0, 60) });
        return buf ? { buf, engine } : null;
      }).catch(() => null);
      p.then((x) => { p.settled = true; if (!x || x.busy) this.cache.delete(key); });          // a failed line may be tried again later
      this.cache.set(key, p);
      while (this.cache.size > 40) this.cache.delete(this.cache.keys().next().value);
    }
    return p;
  }
  /** estimated seconds to read `text` aloud */
  static estimate(text) { return 0.6 + String(text).length * 0.062; }
  /** how long `text` takes at `rate`, from the MEASURED speaking speed of this machine's voices (chars / s at rate 1) */
  static duration(text, rate = 1) { return 0.25 + String(text).length / (Narrator.cps * Math.max(0.3, Number(rate) || 1)); }
  /**
   * Queue a line (see speechqueue.js). prio: 'verdict' | 'reply' | 'comment' | 'thanks' (default 'reply');
   * merge: {key, name} merges waiting gift thank-yous. Resolves when spoken or dropped.
   */
  say(text, { prio = 'reply', merge = null, group = null, ...opts } = {}) {
    if (!text || !this.enabled) return new Promise((r) => setTimeout(r, Math.max(opts.minTime || 0, Narrator.estimate(text || '') * 0.7) * 1000));
    return this.queue.say(text, { prio, merge, group, voice: this.key, opts: { ...opts, __voice: this } });
  }
  /**
   * A line that is only spoken when config tts.speak[kind] is on (off by default for everything but the main parts:
   * see SPEAK_DEFAULTS). Off → resolves at once, nothing is queued.
   */
  announce(kind, text, opts = {}) {
    if (!speakOn(this.cfg, kind)) { audioLog({ type: 'speech-muted', kind, text: String(text || '') }); return Promise.resolve(false); }
    return this.say(text, opts);
  }
  /** a gift arrived from `name`: "Thank you for the gift, <name>!" (merged, calm moments only — see GiftThanks) */
  thank(name) {
    if (!this.thanks || !speakOn(this.cfg, 'thanks')) return false;
    return this.thanks.add(name);
  }
  /** a short low-priority line only when NOBODY is talking and the moment is calm (Rosa: "Ava skipped the queue!") */
  quietSay(kind, text) {
    if (!speakOn(this.cfg, kind) || !this.enabled) return false;
    if (this.queue.isBusy || (this.calm && !this.calm())) { audioLog({ type: 'speech-muted', kind, text: String(text || ''), why: 'busy' }); return false; }
    this.say(text, { prio: 'thanks', maxWait: 8 });
    return true;
  }
  /**
   * A CUT-IN line (Rosa: "<name>! Skipped the line!"): said NOW, over whoever is talking — the voice underneath is
   * turned down, never stopped (Sound.playCutIn). Same ONE voice as every other line. Off with tts.speak[kind] = false.
   * Browser voices cannot play two lines at once, so there (or when the server cannot make the clip) the line goes to
   * the FRONT of the queue instead and is said the moment the current line ends.
   */
  cutIn(kind, text) {
    if (!text || !speakOn(this.cfg, kind) || !this.enabled) { audioLog({ type: 'speech-muted', kind, text: String(text || '') }); return Promise.resolve(false); }
    const queued = () => this.say(text, { prio: 'verdict' });
    if (!this.server || !this.sound?.playCutIn) return queued();
    const vol = Math.max(0, Math.min(1.5, this.cfg.tts.volume ?? 1));
    return this._wav(text, { now: true }).then((clip) => {
      if (!clip || clip.busy) return queued();
      const shift = clip.engine === 'neural' ? 1 : Math.max(0.9, Math.min(1.1, Number(this.baseShift) || 1));
      return this.sound.playCutIn(clip.buf, vol, shift);
    });
  }
  /**
   * Speak one line NOW (the queue calls this; one at a time). Hooks for captions that follow the REAL audio:
   *   onStart({ duration, engine })  the audio actually starts (speechSynthesis 'start' / the WAV starts playing —
   *                                  after the fetch on the Windows path); duration = WAV length or measured speed
   *   onBoundary({ charIndex, length }) a word boundary (browser voices that report them)
   *   onEnd()                        the audio ended (or the safety net fired)
   */
  _speak(text, { rate, pitch, voiceName = null, minTime = 0, wavShift = null, maxWait = null, onStart = null, onBoundary = null, onEnd = null } = {}) {
    const est = Narrator.estimate(text);
    const call = (f, x) => { try { f && f(x); } catch (e) { console.warn('[narrator] hook', e); } };
    if (!text || !this.enabled) {
      // no voice: the caption still gets its reading time
      const d = Math.max(minTime, est * 0.7);
      call(onStart, { duration: d, engine: 'none' });
      return new Promise((r) => setTimeout(() => { call(onEnd); r(); }, d * 1000));
    }
    if (this.server) {
      return new Promise((resolve) => {
        const gen = this.gen;
        let done = false, safety = null, late = false;
        const finish = () => { if (!done) { done = true; clearTimeout(safety); audioLog({ type: 'voice-end', voice: this.key }); call(onEnd); resolve(); } };
        const t0 = performance.now();
        const silent = (why) => {
          late = true;                          // a clip that still comes after this is not played over the next line
          audioLog({ type: 'voice-busy', voice: this.key, why, text: String(text).slice(0, 60) });
          const d = Math.max(minTime, est * 0.7);
          call(onStart, { duration: d, engine: 'none' });
          clearTimeout(safety); safety = setTimeout(finish, d * 1000);
        };
        // safety net while the clip is being made. It must outlast the server: the neural voice answers within its
        // timeoutSec (30 s; then 503 "busy") — a shorter net ended lines silently with no log (laptop retest, 25 s).
        // maxWait (s): a line that is only worth saying soon (a gift thank-you: 8 s) is dropped after that, logged.
        const wait = maxWait != null ? Math.max(1, Number(maxWait) || 8) : this.neural || this.oneVoice ? 36 : est * 1.8 + 6;
        safety = setTimeout(() => {
          audioLog({ type: 'voice-timeout', voice: this.key, sec: Math.round(wait), dropped: maxWait != null, text: String(text).slice(0, 60) });
          if (maxWait != null) { late = true; finish(); } else silent('timeout');
        }, wait * 1000);
        this._wav(text, { voiceName, rate: rate ?? this.baseRate, now: true }).then((clip) => {
          if (late) return;                     // given up already (the line was shown / dropped): finish() comes from there
          if (done || gen !== this.gen) return finish();
          // ONE VOICE ONLY: the voice could not make this line in time (still loading / a busy PC) — no browser or
          // Windows voice stands in: the line is shown (bubble / captions) for its reading time, without a voice
          if (clip && clip.busy) return silent('busy');
          if (!clip && this.oneVoice) { this.failures++; return silent('no clip'); }
          if (!clip) {
            // the server could not make this line: a browser voice says it instead (when there is one), never silence
            this.failures++;
            if (this.synth && this.synth.getVoices().length) {
              if (this.failures >= 3 && this.announcer) console.warn('[overlay] the server voice keeps failing: browser voices take over');
              if (this.failures >= 3) { this.engine = 'browser'; this.neural = false; }
              clearTimeout(safety); done = true;
              return this._speakBrowser(text, { rate, pitch, voiceName, minTime, onStart, onBoundary, onEnd }).then(resolve);
            }
            return finish();
          }
          this.failures = 0;
          const { buf, engine } = clip;
          const vol = Math.max(0, Math.min(1.5, this.cfg.tts.volume ?? 1));
          // neural: the ONE voice, played as made (no shift). Windows: viewers their pitch offset; announcer / Gus / Dez
          // their own shift (lighter / deeper)
          const shift = engine === 'neural' ? 1 : Math.max(0.9, Math.min(1.1, Number(wavShift ?? this.baseShift) || 1));
          const dur = buf.duration / shift;
          // once it plays, the safety net is the clip's real length
          clearTimeout(safety); safety = setTimeout(finish, (dur + 1.5) * 1000);
          audioLog({ type: 'voice-start', voice: this.key, engine, dur: Math.round(dur * 100) / 100, fetchMs: Math.round(performance.now() - t0), text: String(text).slice(0, 60) });
          call(onStart, { duration: dur, engine });
          this.clip = this.sound.playVoice(buf, vol, finish, shift);
        });
      });
    }
    if (this.oneVoice && this._want && this._want !== 'browser') {
      // ONE VOICE ONLY: on browser voices only because the server is away — they never stand in for the ONE voice;
      // the line gets its reading time without a voice until the server's voice is back (_watchServer)
      const d = Math.max(minTime, est * 0.7);
      audioLog({ type: 'voice-busy', voice: this.key, why: 'server away', text: String(text).slice(0, 60) });
      call(onStart, { duration: d, engine: 'none' });
      return new Promise((r) => setTimeout(() => { call(onEnd); r(); }, d * 1000));
    }
    return this._speakBrowser(text, { rate, pitch, voiceName, minTime, onStart, onBoundary, onEnd });
  }
  /** speechSynthesis path of _speak (also the per-line fallback when the server cannot make a clip) */
  _speakBrowser(text, { rate, pitch, voiceName = null, minTime = 0, onStart = null, onBoundary = null, onEnd = null } = {}) {
    const est = Narrator.estimate(text);
    const call = (f, x) => { try { f && f(x); } catch (e) { console.warn('[narrator] hook', e); } };
    return new Promise((resolve) => {
      let done = false, started = 0, safety = null;
      const r = Number(rate ?? this.baseRate) || 1;
      const finish = () => {
        if (done) return; done = true; clearTimeout(safety);
        audioLog({ type: 'voice-end', voice: this.key });
        call(onEnd); resolve();
      };
      try {
        // strictly one voice at a time: anything the browser is still saying (a line that overran its safety timer) stops
        if (this.synth.speaking || this.synth.pending) this.synth.cancel();
        const u = new SpeechSynthesisUtterance(text);
        const own = voiceName && this.synth.getVoices().find((v) => v.name === voiceName);
        if (own) { u.voice = own; u.lang = own.lang; } else if (this.voice) u.voice = this.voice;
        u.rate = r; u.pitch = pitch ?? this.basePitch;
        u.volume = Math.max(0, Math.min(1, this.cfg.tts.volume ?? 1));
        u.onstart = () => {
          if (started) return; started = performance.now();
          const dur = Narrator.duration(text, r);
          audioLog({ type: 'voice-start', voice: this.key, engine: 'browser', dur: Math.round(dur * 100) / 100, text: String(text).slice(0, 60) });
          call(onStart, { duration: dur, engine: 'browser' });
        };
        u.onboundary = (e) => { if (e && e.name !== 'sentence') call(onBoundary, { charIndex: e.charIndex || 0, length: String(text).length }); };
        u.onend = () => {
          // learn this machine's real speaking speed (captions of the next lines follow it)
          if (started) { const el = (performance.now() - started) / 1000; if (el > 0.8 && text.length > 12) Narrator.cps = Math.max(6, Math.min(30, Narrator.cps * 0.7 + (text.length / Math.max(0.3, el - 0.15) / r) * 0.3)); }
          const el = (performance.now() - (started || performance.now())) / 1000; setTimeout(finish, Math.max(0, minTime - el) * 1000);
        };
        u.onerror = finish;
        this.synth.speak(u);
      } catch { finish(); }
      // safety net: never wait forever — generous, so a long viewer comment is never cut by it
      safety = setTimeout(finish, (Narrator.duration(text, r) * 2 + est * 0.5 + 3) * 1000);
    });
  }
}
/** measured speaking speed (characters per second at rate 1), learned from real utterances */
Narrator.cps = 14.5;

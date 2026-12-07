// Sound: the real HUSS sample (audio/sfx/huss_1..3.wav, the same takes audio/build_audio.py real_huss() uses),
// small synthesized SFX (gate creak, boing, ding, drum roll, party beat) and the narrator (browser speechSynthesis).
//
// Browsers only start audio after a user gesture. OBS / TikTok LIVE Studio browser sources allow autoplay, so there it
// just works (tick "Control audio via OBS" to hear it in the stream). In a normal tab the overlay shows a small
// "click for sound" hint until the first click/key.

const HUSS_URLS = ['/audio/sfx/huss_1.wav', '/audio/sfx/huss_2.wav', '/audio/sfx/huss_3.wav'];

export class Sound {
  constructor(cfg) {
    this.cfg = cfg;
    this.ctx = null; this.master = null; this.huss = [];
    this.muted = false;
  }
  /** create the AudioContext and preload the HUSS takes. Safe to call many times. */
  async init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.cfg.sound.volume ?? 0.9;
    this.master.connect(this.ctx.destination);
    this.huss = await Promise.all(HUSS_URLS.map(async (u) => {
      try { const b = await (await fetch(u)).arrayBuffer(); return await this.ctx.decodeAudioData(b); } catch { return null; }
    }));
  }
  get blocked() { return !!this.ctx && this.ctx.state === 'suspended'; }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : (this.cfg.sound.volume ?? 0.9); }

  _buf(buf, when = 0, gain = 1, rate = 1) {
    if (!this.ctx || !buf) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(g).connect(this.master); s.start(this.ctx.currentTime + when);
  }
  /** the meme triplet: HUSS! HUSS! HUSS! at 0, .21, .40 s (the reference rhythm from build_audio.py) */
  hussTriplet(pitch = 1) {
    if (!this.cfg.sound.huss) return;
    [0, 0.21, 0.40].forEach((t, i) => this._buf(this.huss[i % 3], t, 1.0, pitch * [1, 1.02, 0.98][i]));
  }
  hussOne(i = 0, pitch = 1) { if (this.cfg.sound.huss) this._buf(this.huss[i % 3], 0, 1, pitch); }

  // ── tiny synth helpers ──
  _tone({ type = 'sine', f0 = 440, f1 = f0, dur = 0.2, gain = 0.3, when = 0, attack = 0.005 } = {}) {
    if (!this.ctx || !this.cfg.sound.sfx) return;
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  _noise({ dur = 0.2, gain = 0.2, when = 0, freq = 2000, q = 1, type = 'bandpass' } = {}) {
    if (!this.ctx || !this.cfg.sound.sfx) return;
    const t = this.ctx.currentTime + when, n = Math.floor(this.ctx.sampleRate * dur);
    const b = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const s = this.ctx.createBufferSource(); s.buffer = b;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = this.ctx.createGain(); g.gain.value = gain;
    s.connect(f).connect(g).connect(this.master); s.start(t);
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
    if (!this.ctx || !this.cfg.sound.sfx) return;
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
 * Narrator = speechSynthesis with a queue. say() resolves when the line finished (or after a safety timeout, so the
 * game never hangs if the browser has no voices — e.g. some OBS builds). With TTS off it resolves after a
 * reading-time estimate, so the on-screen text still gets its time.
 */
export class Narrator {
  constructor(cfg) {
    this.cfg = cfg;
    this.synth = window.speechSynthesis || null;
    this.voice = null;
    this.enabled = !!cfg.tts.enabled && !!this.synth;
    if (this.synth) {
      const pickVoice = () => {
        const vs = this.synth.getVoices();
        if (!vs.length) return;
        const want = (cfg.tts.voice || '').toLowerCase();
        this.voice = (want && vs.find((v) => v.name.toLowerCase().includes(want)))
          || vs.find((v) => /en[-_]GB/i.test(v.lang) && /male|daniel|george|arthur|ryan/i.test(v.name))
          || vs.find((v) => /^en/i.test(v.lang) && v.default) || vs.find((v) => /^en/i.test(v.lang)) || vs[0];
      };
      pickVoice();
      this.synth.addEventListener?.('voiceschanged', pickVoice);
    }
  }
  setEnabled(on) { this.enabled = !!on && !!this.synth; if (!this.enabled) this.stop(); }
  stop() { try { this.synth && this.synth.cancel(); } catch { /* ignore */ } }
  /** estimated seconds to read `text` aloud */
  static estimate(text) { return 0.6 + String(text).length * 0.062; }
  say(text, { rate, pitch, minTime = 0 } = {}) {
    const est = Narrator.estimate(text);
    if (!text || !this.enabled) return new Promise((r) => setTimeout(r, Math.max(minTime, est * 0.7) * 1000));
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (!done) { done = true; resolve(); } };
      const start = performance.now();
      try {
        const u = new SpeechSynthesisUtterance(text);
        if (this.voice) u.voice = this.voice;
        u.rate = rate ?? this.cfg.tts.rate ?? 1; u.pitch = pitch ?? this.cfg.tts.pitch ?? 1;
        u.volume = Math.max(0, Math.min(1, this.cfg.tts.volume ?? 1));
        u.onend = () => { const el = (performance.now() - start) / 1000; setTimeout(finish, Math.max(0, minTime - el) * 1000); };
        u.onerror = finish;
        this.synth.speak(u);
      } catch { finish(); }
      setTimeout(finish, (est * 1.8 + 2) * 1000);   // safety net: never wait forever
    });
  }
}

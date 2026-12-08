// Gift-effect sound effects, synthesized with WebAudio (the repo has no siren / cash-register / kiss samples — see
// docs/gifts_research.md §3 "Audio"). Everything plays through the overlay's Sound master bus (audio.js), so OBS /
// LIVE Studio capture it together with the HUSS sample, and respects config.json sound.sfx / sound.volume.
//
//   const fx = new GiftSfx(sound);   fx.siren(2.4); fx.whistle(1.6); fx.boom(); fx.kaChing(); …
//
// All functions are fire-and-forget and safe to call before audio is unlocked (they just do nothing).
//
// Every named effect goes through the Sound's calm gate (audio.js Sound.cue): the same effect at most once per
// sound.repeatGap, effects spaced by sound.minGap, only the signature sound inside a big gift moment, and everything
// plays into the ducked effects bus (quieter while someone speaks).

const CUES = ['siren', 'whistle', 'tick', 'boom', 'fizz', 'clank', 'tada', 'kaChing', 'cannon', 'coin', 'kiss', 'swoon', 'harp',
  'sparkle', 'heartPop', 'whirr', 'tweet', 'splat', 'brainFreeze', 'gg', 'cheer', 'land', 'dust', 'cosmic', 'statue'];

export class GiftSfx {
  constructor(sound) {
    this.s = sound;
    if (sound && typeof sound.cue === 'function') {
      for (const name of CUES) {
        const orig = this[name].bind(this);
        this[name] = (...a) => sound.cue('fx:' + name, () => orig(...a));
      }
    }
  }
  get ok() { const s = this.s; return !!(s && s.ctx && s.master && s.cfg.sound?.sfx !== false); }
  get out() { return this.s.sfxOut || this.s.master; }
  get ctx() { return this.s.ctx; }
  get now() { return this.s.ctx.currentTime; }

  // ── building blocks ──────────────────────────────────────────────────────────────────────────────────────────
  /** oscillator with a frequency curve [[t, f], …] (relative seconds) and an amplitude envelope */
  osc({ type = 'sine', freqs = [[0, 440]], dur = 0.3, gain = 0.2, when = 0, attack = 0.01, release = 0.08, dest = null } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = this.now + when;
    const o = c.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(freqs[0][1], t);
    for (const [ft, f] of freqs.slice(1)) o.frequency.exponentialRampToValueAtTime(Math.max(20, f), t + ft);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.setValueAtTime(gain, t + Math.max(attack, dur - release)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(dest || this.out); o.start(t); o.stop(t + dur + 0.05);
  }
  /** filtered white noise with an envelope; freq can sweep (f0 → f1) */
  noise({ dur = 0.3, gain = 0.2, when = 0, f0 = 1500, f1 = f0, q = 0.8, type = 'bandpass', attack = 0.005, decay = true } = {}) {
    if (!this.ok) return;
    const c = this.ctx, t = this.now + when, n = Math.max(1, Math.floor(c.sampleRate * dur));
    const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = b;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack);
    if (decay) g.gain.exponentialRampToValueAtTime(0.0001, t + dur); else { g.gain.setValueAtTime(gain, t + dur - 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); }
    s.connect(f).connect(g).connect(this.out); s.start(t); s.stop(t + dur + 0.02);
  }

  // ── NUKE ─────────────────────────────────────────────────────────────────────────────────────────────────────
  /** air-raid siren: two detuned saws wailing up and down (cartoon, not too harsh) */
  siren(dur = 2.4) {
    if (!this.ok) return;
    const cycles = Math.max(1, Math.round(dur / 1.2)), seg = dur / cycles, pts = [[0, 330]];
    for (let i = 0; i < cycles; i++) { pts.push([i * seg + seg * 0.55, 880]); pts.push([(i + 1) * seg, 360]); }
    this.osc({ type: 'sawtooth', freqs: pts, dur, gain: 0.07, attack: 0.15, release: 0.3 });
    this.osc({ type: 'square', freqs: pts.map(([t, f]) => [t, f * 1.005]), dur, gain: 0.035, attack: 0.15, release: 0.3 });
  }
  /** falling-bomb whistle: a long sine sliding down */
  whistle(dur = 1.6) {
    this.osc({ type: 'sine', freqs: [[0, 2300], [dur * 0.9, 520], [dur, 420]], dur, gain: 0.16, attack: 0.05, release: 0.05 });
    this.osc({ type: 'sine', freqs: [[0, 2330], [dur * 0.9, 527], [dur, 425]], dur, gain: 0.05, attack: 0.05, release: 0.05 });
  }
  /** countdown tick */
  tick(hi = false) { this.osc({ type: 'square', freqs: [[0, hi ? 1320 : 880]], dur: 0.09, gain: 0.12, attack: 0.002, release: 0.05 }); }
  /** the big cartoon BOOM: sub drop + crackle + rumble tail */
  boom(size = 1) {
    if (!this.ok) return;
    this.osc({ type: 'sine', freqs: [[0, 110], [0.9, 28]], dur: 1.4 * size, gain: 0.9, attack: 0.004, release: 0.6 });
    this.osc({ type: 'triangle', freqs: [[0, 70], [1.2, 24]], dur: 1.6 * size, gain: 0.45, attack: 0.01, release: 0.8 });
    this.noise({ dur: 0.35, gain: 0.7, f0: 3200, f1: 400, q: 0.4, type: 'lowpass', attack: 0.002 });
    this.noise({ dur: 2.6 * size, gain: 0.35, f0: 600, f1: 60, q: 0.3, type: 'lowpass', attack: 0.05 });
    for (let i = 0; i < 14; i++) this.noise({ dur: 0.05, gain: 0.12, when: 0.1 + Math.random() * 1.2, f0: 2500 + Math.random() * 3000, q: 2, attack: 0.002 });
  }
  /** fuse fizz (short) */
  fizz(dur = 0.6) { this.noise({ dur, gain: 0.05, f0: 6000, f1: 7000, q: 1.5, decay: false }); }
  /** construction: hammer clank */
  clank(when = 0) {
    this.osc({ type: 'square', freqs: [[0, 1700], [0.08, 1500]], dur: 0.12, gain: 0.08, when, attack: 0.001 });
    this.osc({ type: 'sine', freqs: [[0, 2600]], dur: 0.25, gain: 0.06, when, attack: 0.001 });
    this.noise({ dur: 0.06, gain: 0.2, f0: 2500, q: 1.2, when });
  }
  /** a short ascending "ta-da" */
  tada(when = 0) { [523, 659, 784, 1047, 1319].forEach((f, i) => this.osc({ type: 'triangle', freqs: [[0, f]], dur: 0.35, gain: 0.12, when: when + i * 0.07 })); }

  // ── money ────────────────────────────────────────────────────────────────────────────────────────────────────
  /** cash register: bell ding + drawer rattle */
  kaChing(when = 0) {
    this.noise({ dur: 0.12, gain: 0.25, f0: 3000, q: 1.5, when });
    this.osc({ type: 'triangle', freqs: [[0, 2093]], dur: 0.7, gain: 0.16, when: when + 0.1, attack: 0.002, release: 0.5 });
    this.osc({ type: 'triangle', freqs: [[0, 2637]], dur: 0.8, gain: 0.13, when: when + 0.16, attack: 0.002, release: 0.6 });
    this.osc({ type: 'sine', freqs: [[0, 4186]], dur: 0.5, gain: 0.05, when: when + 0.16, attack: 0.002, release: 0.4 });
  }
  /** money cannon "thoomp" */
  cannon(when = 0) {
    this.osc({ type: 'sine', freqs: [[0, 180], [0.15, 60]], dur: 0.2, gain: 0.35, when, attack: 0.002 });
    this.noise({ dur: 0.18, gain: 0.25, f0: 1200, f1: 300, q: 0.6, when });
  }
  coin(when = 0) { this.osc({ type: 'square', freqs: [[0, 988], [0.06, 988], [0.07, 1319]], dur: 0.28, gain: 0.07, when, attack: 0.002 }); }

  // ── love / cute ──────────────────────────────────────────────────────────────────────────────────────────────
  /** "mwah" kiss: a quick noisy pop + rising squeak */
  kiss(when = 0) {
    this.noise({ dur: 0.07, gain: 0.35, f0: 900, q: 1.2, when, attack: 0.001 });
    this.osc({ type: 'sine', freqs: [[0, 700], [0.12, 1700]], dur: 0.16, gain: 0.18, when: when + 0.03, attack: 0.005 });
  }
  /** swoon: slide whistle up then a soft "awww" */
  swoon(when = 0) {
    this.osc({ type: 'sine', freqs: [[0, 500], [0.5, 1500]], dur: 0.55, gain: 0.14, when, attack: 0.03 });
    this.osc({ type: 'triangle', freqs: [[0, 620], [0.6, 520]], dur: 0.7, gain: 0.08, when: when + 0.5, attack: 0.08, release: 0.3 });
  }
  /** harp-ish glissando (rose petals) */
  harp(when = 0) { [784, 880, 988, 1175, 1319, 1568, 1760].forEach((f, i) => this.osc({ type: 'triangle', freqs: [[0, f]], dur: 0.45, gain: 0.07, when: when + i * 0.035, attack: 0.003, release: 0.35 })); }
  sparkle(when = 0) { for (let i = 0; i < 6; i++) this.osc({ type: 'sine', freqs: [[0, 2000 + Math.random() * 2500]], dur: 0.18, gain: 0.04, when: when + i * 0.04, attack: 0.002 }); }
  heartPop(when = 0) { this.osc({ type: 'sine', freqs: [[0, 520], [0.1, 1040]], dur: 0.14, gain: 0.12, when, attack: 0.003 }); }

  // ── silly ────────────────────────────────────────────────────────────────────────────────────────────────────
  /** spinning top whirr */
  whirr(dur = 1.2) { this.osc({ type: 'sawtooth', freqs: [[0, 200], [dur * 0.5, 900], [dur, 300]], dur, gain: 0.05, attack: 0.05 }); this.noise({ dur, gain: 0.12, f0: 500, f1: 2500, q: 2 }); }
  /** dizzy "tweet-tweet" */
  tweet(when = 0) { for (let i = 0; i < 3; i++) this.osc({ type: 'sine', freqs: [[0, 2200], [0.05, 3000], [0.09, 2400]], dur: 0.11, gain: 0.06, when: when + i * 0.16, attack: 0.003 }); }
  /** falling cartoon object (short whistle) + splat */
  splat(when = 0) { this.noise({ dur: 0.18, gain: 0.35, f0: 700, f1: 200, q: 0.7, when, attack: 0.002 }); this.osc({ type: 'sine', freqs: [[0, 300], [0.15, 90]], dur: 0.18, gain: 0.25, when, attack: 0.002 }); }
  /** brain freeze: a wobbly descending squeal */
  brainFreeze(when = 0) { this.osc({ type: 'square', freqs: [[0, 1800], [0.25, 1900], [0.9, 300]], dur: 0.95, gain: 0.05, when, attack: 0.01 }); this.osc({ type: 'sine', freqs: [[0, 3000], [0.9, 2500]], dur: 0.9, gain: 0.04, when, attack: 0.01 }); }
  /** GG: a two-note game-show "boing boing" */
  gg(when = 0) { [0, 0.18].forEach((d, i) => this.osc({ type: 'square', freqs: [[0, i ? 784 : 587], [0.12, i ? 1175 : 880]], dur: 0.16, gain: 0.09, when: when + d, attack: 0.003 })); }
  /** crowd cheer: band-passed noise swells + a few "woo!" glides */
  cheer(dur = 2, gain = 0.22) {
    if (!this.ok) return;
    this.noise({ dur, gain, f0: 1100, f1: 1500, q: 0.6, attack: 0.15 });
    this.noise({ dur: dur * 0.8, gain: gain * 0.6, f0: 2400, f1: 1800, q: 1.1, attack: 0.1 });
    for (let i = 0; i < 6; i++) {
      const w = Math.random() * dur * 0.6, f = 400 + Math.random() * 300;
      this.osc({ type: 'triangle', freqs: [[0, f], [0.25, f * 1.8], [0.5, f * 1.4]], dur: 0.5, gain: 0.03, when: w, attack: 0.03 });
    }
  }
  /** soft "boing" when someone lands */
  land(when = 0) { this.osc({ type: 'sine', freqs: [[0, 160], [0.12, 70]], dur: 0.15, gain: 0.25, when, attack: 0.002 }); this.noise({ dur: 0.08, gain: 0.1, f0: 500, when }); }
  /** quick "pfft" dust-off */
  dust(when = 0) { this.noise({ dur: 0.25, gain: 0.12, f0: 3000, f1: 800, q: 0.5, when, attack: 0.01 }); }
  /** galaxy shimmer: a slow rising chord with tremolo */
  cosmic(dur = 2.5) { [220, 277, 330, 440].forEach((f, i) => this.osc({ type: 'sine', freqs: [[0, f], [dur, f * 2]], dur, gain: 0.05, when: i * 0.12, attack: 0.4, release: 0.6 })); }
  /** stone statue thud */
  statue(when = 0) { this.osc({ type: 'sine', freqs: [[0, 90], [0.4, 35]], dur: 0.6, gain: 0.7, when, attack: 0.002 }); this.noise({ dur: 0.5, gain: 0.3, f0: 800, f1: 120, q: 0.5, type: 'lowpass', when }); }
}

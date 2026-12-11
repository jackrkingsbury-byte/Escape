// Emotes: original, procedural, toy-style emotes for the overlay's characters (src/characters.js rig, read-only).
//
// ─── SHARED CONTRACT (gifts.js / game.js use this; keep the signatures stable) ──────────────────────────────────────
//   EMOTES                                  [{ id, label, dur, mood: 'hype'|'happy'|'sad'|'silly', vip?, special?, cmds? }]
//   playEmote(character, id, { loops = 1, speed = 1, onDone } = {})  → handle { id, stop(), done: Promise, active }
//        character = an Actor (actors.js) or a raw makeCharacter() object. One emote per character: a new one
//        cross-fades from whatever the previous one was doing.
//        Extra options: sfx (default true; false for silent crowd/idle emotes), delay (s), intensity (0..1),
//        vip (crown + gold sparkle trail; automatic for vip emotes), keepCrown, mobile (keep playing while walking).
//   randomEmote(mood)                       → id   ('hype' | 'happy' | 'sad' | 'silly' | 'vip'; no mood = any upbeat)
//   updateEmotes(dt, time)                  once per frame, AFTER the actors were posed (main.js does this)
//   chatEmoteCommand(text)                  → id | null   ("!dance" → random dance, "!robot" → 'robot', …)
// Extras: setEmoteSound(sound), stopEmote(character), isEmoting(character), playCrowd(actors, id, opts),
//         setCrown(character, on), emoteInfo(id), EMOTE_HELP (short list for on-screen help).
//
// ─── HOW IT WORKS ────────────────────────────────────────────────────────────────────────────────────────────────────
// The engine poses characters with pure functions (ch.pose(action, t, params) writes every joint). Every frame the
// actors are posed as usual (idle, walk, …); afterwards updateEmotes() takes that pose as the "base", builds the
// emote pose on top (an engine base action + our own small IK for arms/legs + root offsets + squash & stretch + face)
// and blends base → emote with a short fade in/out, so emotes start and end smoothly from any pose. Root offsets
// (hops, spins, slides) and body squash are applied on top of what the Actor wrote this frame, so nothing
// accumulates. Raw characters (not Actors) are handled too: their pre-emote pose is restored when the emote ends.
// Each emote is a function of time only — anticipation → impact → reaction, 1–3 s, exaggerated squash & stretch.
// Sound cues are synthesized with the overlay's own WebAudio bus (audio.js Sound), only when sfx is on.
// All emote names and moves are original to this channel (not copied from any game's named emotes).

import * as THREE from 'three';

// ── rig dimensions (mirrors src/characters.js; the engine file is pixel-locked, we only read its joints) ──
const HIP_Y = 0.92, THIGH = 0.265, SHIN = 0.585, ANKLE_H = 0.07, UPPER = 0.27, FORE = 0.31;
const JOINTS = ['hips', 'torso', 'head', 'armL', 'foreArmL', 'handL', 'armR', 'foreArmR', 'handR',
  'legL', 'shinL', 'footL', 'legR', 'shinR', 'footR', 'skirt'];
const NJ = JOINTS.length;
const PI = Math.PI, TAU = PI * 2;

// ── small math helpers ──
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, u) => a + (b - a) * u;
const seg = (t, a, b) => clamp((t - a) / (b - a));                   // linear 0..1 over [a, b]
const sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };     // smoothstep
const ss = (t, a, b) => sm(seg(t, a, b));                             // smooth 0..1 over [a, b]
const win = (t, a, b, c, d) => ss(t, a, b) * (1 - ss(t, c, d));       // smooth in over [a,b], out over [c,d]
const outBack = (x, s = 1.9) => { x = clamp(x); const c = x - 1; return 1 + c * c * ((s + 1) * c + s); };
const outCubic = (x) => 1 - Math.pow(1 - clamp(x), 3);
const arc = (t, a, b) => (t > a && t < b ? Math.sin(PI * (t - a) / (b - a)) : 0);   // 0 → 1 → 0 hop curve
// impact at `at`: rises within ~3 frames (no single-frame jump), then decays
const hit = (t, at, k = 9) => (t >= at ? (1 - Math.exp(-(t - at) * 45)) * Math.exp(-(t - at) * k) : 0);
const wob = (t, at, f = 22, k = 7) => (t >= at ? Math.exp(-(t - at) * k) * Math.cos((t - at) * f) : 0);   // springy settle
const L3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
// quadratic Bézier A → (towards B) → C: arm swings that go round the shoulder instead of through it
const bez = (A, B, C, u) => { u = clamp(u); const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return [a * A[0] + b * B[0] + c * C[0], a * A[1] + b * B[1] + c * C[1], a * A[2] + b * B[2] + c * C[2]]; };
const pick = (a) => a[Math.floor(Math.random() * a.length)];

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3(), _v7 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _m = new THREE.Matrix4(), _e = new THREE.Euler();
const X_AXIS = new THREE.Vector3(1, 0, 0), Y_AXIS = new THREE.Vector3(0, 1, 0);

// ═════════════════════════════════════════ the pose builder ═════════════════════════════════════════════════════════
// One Rig is reused for every emote evaluation. Coordinates:
//   body frame  = the character's own space (feet at 0, facing +Z, +X = the character's LEFT), unscaled metres
//   torso frame = relative to the torso joint (shoulders at (±sx, 0.40, 0), neck at (0, 0.50, 0), face ≈ (0, 0.79, 0.30))
// Arm/leg targets are given for the LEFT side; the R side mirrors x automatically (use side-aware helpers).
class Rig {
  bind(ch, intensity = 1) {
    this.ch = ch; this.J = ch.joints; this.G = ch._G; this.I = intensity;
    this.sx = this.J.armL.position.x;                    // shoulder half-width (torso frame)
    this.lift = 0; this.yaw = 0; this.roll = 0; this.pitch = 0; this.dx = 0; this.dz = 0;
    this.sqx = 1; this.sqy = 1; this.sqz = 1;
    this.expr = null; this.finger = null; this.props = null;
    return this;
  }
  /** start from an engine pose (resets every joint) */
  base(action = 'idle', t = 0, params = {}) { this.ch.pose(action, t, params); return this; }
  baseMix(a, pa, b, pb, w, t = 0) { this.ch.poseMix(a, t, pa || {}, b, t, pb || {}, w); return this; }

  /** hips + planted feet. dy < 0 bends the knees (IK keeps the soles on the floor). */
  stand({ dx = 0, dy = 0, dz = 0, rx = 0, ry = 0, rz = 0, spread = 0.02, feet = null, footZ = 0, toeL = 0, toeR = 0, footYaw = 0 } = {}) {
    const J = this.J;
    J.hips.position.set(dx, HIP_Y + Math.min(0, dy), dz);
    J.hips.quaternion.setFromEuler(_e.set(rx, ry, rz, 'XYZ'));
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1;
      const f = feet && feet[side];
      const ax = f ? (side === 'L' ? f[0] : -f[0]) : sg * (this.G.hipX + spread);
      const ay = f ? f[1] : ANKLE_H;
      const az = f ? f[2] : footZ;
      this.leg(side, _v7.set(ax, ay, az), sg * footYaw);
    }
    if (toeL) this.toe('L', toeL);
    if (toeR) this.toe('R', toeR);
    return this;
  }
  /** two-bone leg IK: ankle target in BODY frame, knee pointing forward(+out); foot kept flat (+ yaw) */
  leg(side, A, yaw = 0, pole = null) {
    const J = this.J, sg = side === 'L' ? 1 : -1;
    const hq = J.hips.quaternion;
    const Ah = _v1.copy(A).sub(J.hips.position).applyQuaternion(_q1.copy(hq).invert());   // ankle in hips frame
    const H = _v2.set(sg * this.G.hipX, 0, 0);
    const d = _v3.subVectors(Ah, H);
    const dist = clamp(d.length(), 0.14, THIGH + SHIN - 1e-4);
    const u = d.normalize();
    const p = _v4.set(pole ? pole[0] * sg : sg * 0.15, pole ? pole[1] : 0, pole ? pole[2] : 1);
    p.addScaledVector(u, -p.dot(u));
    if (p.lengthSq() < 1e-8) p.set(0, 0, 1).addScaledVector(u, -u.z);
    p.normalize();
    const a = Math.acos(clamp((THIGH * THIGH + dist * dist - SHIN * SHIN) / (2 * THIGH * dist), -1, 1));
    // bone basis straight from the bend plane (u = hip→ankle, p = knee side): no flips when the leg is straight
    const ca = Math.cos(a), sa = Math.sin(a);
    const y = _v1.set(0, 0, 0).addScaledVector(u, -ca).addScaledVector(p, -sa);       // thigh +Y points knee → hip
    const z = _v5.set(0, 0, 0).addScaledVector(u, -sa).addScaledVector(p, ca);        // shin bends toward −Z
    const x = _v2.crossVectors(y, z);
    _m.makeBasis(x, y, z); J['leg' + side].quaternion.setFromRotationMatrix(_m);
    const theta = PI - Math.acos(clamp((THIGH * THIGH + SHIN * SHIN - dist * dist) / (2 * THIGH * SHIN), -1, 1));
    J['shin' + side].quaternion.setFromAxisAngle(X_AXIS, theta);
    // foot flat in the body frame (+ yaw)
    _q2.copy(hq).multiply(J['leg' + side].quaternion).multiply(J['shin' + side].quaternion).invert();
    J['foot' + side].quaternion.copy(_q2.multiply(_q3.setFromAxisAngle(Y_AXIS, yaw)));
    return this;
  }
  /** tip the foot (+ = up on the toes / pointed) */
  toe(side, a) { this.J['foot' + side].quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, a)); return this; }
  torso(rx = 0, ry = 0, rz = 0) { this.J.torso.quaternion.setFromEuler(_e.set(rx, ry, rz, 'XYZ')); return this; }
  head(rx = 0, ry = 0, rz = 0) { this.J.head.quaternion.setFromEuler(_e.set(rx, ry, rz, 'YXZ')); return this; }

  /** two-bone arm IK, hand target in TORSO frame. T/pole given for the LEFT arm; mirrored for R. */
  arm(side, T, pole = null) {
    const J = this.J, sg = side === 'L' ? 1 : -1;
    const S = J['arm' + side].position;
    const Tv = _v1.set(T[0] * sg, T[1], T[2]);
    const d = _v2.subVectors(Tv, S);
    const dist = clamp(d.length(), 0.06, UPPER + FORE - 1e-4);
    const u = d.normalize();
    const pl = pole || [0.8, -0.5, -0.5];
    const p = _v3.set(pl[0] * sg, pl[1], pl[2]);
    p.addScaledVector(u, -p.dot(u));
    if (p.lengthSq() < 1e-8) p.set(sg, 0, -0.3).addScaledVector(u, -u.dot(_v4.set(sg, 0, -0.3)));
    p.normalize();
    const a = Math.acos(clamp((UPPER * UPPER + dist * dist - FORE * FORE) / (2 * UPPER * dist), -1, 1));
    // bone basis from the bend plane (u = shoulder→hand, p = elbow side): stable even with a straight arm
    const ca = Math.cos(a), sa = Math.sin(a);
    const y = _v6.set(0, 0, 0).addScaledVector(u, -ca).addScaledVector(p, -sa);       // upper arm +Y points elbow → shoulder
    const z = _v7.set(0, 0, 0).addScaledVector(u, sa).addScaledVector(p, -ca);        // forearm bends toward +Z
    const x = _v4.crossVectors(y, z);
    _m.makeBasis(x, y, z); J['arm' + side].quaternion.setFromRotationMatrix(_m);
    const theta = PI - Math.acos(clamp((UPPER * UPPER + FORE * FORE - dist * dist) / (2 * UPPER * FORE), -1, 1));
    J['foreArm' + side].quaternion.setFromAxisAngle(X_AXIS, -theta);
    J['hand' + side].quaternion.identity();
    return this;
  }
  /** both arms, mirrored (same L-side target) */
  arms(T, pole = null) { return this.arm('L', T, pole).arm('R', T, pole); }
  /** arm IK with the target in BODY frame (e.g. "slap the knee" while bent over). T is given for the LEFT side. */
  armBody(side, T, pole = null) {
    const J = this.J, sg = side === 'L' ? 1 : -1;
    const q = _q2.copy(J.hips.quaternion).multiply(J.torso.quaternion).invert();
    const tp = _v1.copy(J.torso.position).applyQuaternion(J.hips.quaternion).add(J.hips.position);
    const Tt = _v2.set(T[0] * sg, T[1], T[2]).sub(tp).applyQuaternion(q);
    return this.arm(side, [Tt.x * sg, Tt.y, Tt.z], pole);
  }
  /** simple FK arm: swing (+ = backwards, − = forwards/up), out (sideways, + = away from body), fore (elbow bend, −) */
  armFK(side, swing = 0, out = 0.09, fore = -0.18, twist = 0) {
    const sg = side === 'L' ? 1 : -1;
    this.J['arm' + side].quaternion.setFromEuler(_e.set(swing, twist * sg, sg * out, 'XYZ'));
    this.J['foreArm' + side].quaternion.setFromAxisAngle(X_AXIS, fore);
    this.J['hand' + side].quaternion.identity();
    return this;
  }
  /** twist the hand about the forearm (screw-in-a-lightbulb wave etc.) */
  handTwist(side, a) { this.J['hand' + side].quaternion.setFromAxisAngle(Y_AXIS, a * (side === 'L' ? 1 : -1)); return this; }
  squash(sy = 1, sxz = null) { const s = sxz ?? 1 / Math.sqrt(Math.max(0.3, sy)); this.sqy *= sy; this.sqx *= s; this.sqz *= s; return this; }
  face(e) { this.expr = e; return this; }
  point(side) { this.finger = side; return this; }     // index finger out ('L' | 'R' | 'LR')
}
const R = new Rig();

// common arm targets (torso frame, LEFT side)
const A_CHEST = [0.18, 0.28, 0.3], A_UP = [0.26, 0.98, 0.1], A_HIP = [0.4, 0.04, 0.04], A_SIDE = [0.36, -0.14, 0.04], A_OUT = [0.62, 0.42, 0.28];
const P_UP = [1, 0, -0.25], P_OUT = [1, -0.4, -0.2], P_HIP = [1, 0.3, -0.5];

// ═════════════════════════════════════════ sound cue helpers ════════════════════════════════════════════════════════
let SOUND = null;
/** give the emotes the overlay's Sound (audio.js) so cues play through the same bus as everything else */
export function setEmoteSound(sound) { SOUND = sound; }
const tone = (s, o) => s._tone(o);
const noise = (s, o) => s._noise(o);
const thud = (s, g = 0.35) => { tone(s, { type: 'sine', f0: 130, f1: 48, dur: 0.18, gain: g }); noise(s, { dur: 0.06, gain: 0.12, freq: 260 }); };
const pop = (s, f = 700, g = 0.16) => tone(s, { type: 'sine', f0: f, f1: f * 2, dur: 0.08, gain: g });
const whoosh = (s, g = 0.22, f = 900) => noise(s, { dur: 0.42, gain: g, freq: f, q: 0.7 });
const ding = (s, f = 1320, g = 0.14) => { tone(s, { type: 'triangle', f0: f, dur: 0.4, gain: g }); tone(s, { type: 'triangle', f0: f * 1.5, dur: 0.5, gain: g * 0.7, when: 0.07 }); };
const kiss = (s) => { tone(s, { type: 'sine', f0: 650, f1: 1500, dur: 0.11, gain: 0.2 }); noise(s, { dur: 0.05, gain: 0.12, freq: 3200, q: 2, when: 0.09 }); };
const bawk = (s, when = 0) => { tone(s, { type: 'square', f0: 640, f1: 900, dur: 0.07, gain: 0.06, when }); tone(s, { type: 'square', f0: 900, f1: 430, dur: 0.17, gain: 0.06, when: when + 0.07 }); };
const notes = (s, fs, step, { type = 'triangle', dur = 0.22, gain = 0.1, last = 0.5 } = {}) => fs.forEach((f, i) => tone(s, { type, f0: f, f1: f * (i === fs.length - 1 ? 0.995 : 1), dur: i === fs.length - 1 ? last : dur, gain, when: i * step }));

// ═════════════════════════════════════════ the emote library ═══════════════════════════════════════════════════════
// frame(P, t, k): build the pose for emote time t (seconds, 0..dur) of loop k. cues: [[time, (sound) => …]].
const DEFS = [
  // ── HUSS STOMP: the channel's own move. Knee up, STOMP + fists up on "HUSS!", other knee, STOMP "HUSS!", double pump.
  { id: 'huss', label: 'HUSS Stomp', dur: 2.3, mood: 'hype', cmds: ['huss', 'stomp'],
    cues: [[0.42, (s) => { s.hussOne(0); thud(s, 0.4); }], [1.22, (s) => { s.hussOne(1); thud(s, 0.4); }]],
    frame(P, t) {
      const k1 = win(t, 0.08, 0.32, 0.33, 0.42), k2 = win(t, 0.84, 1.1, 1.12, 1.22);    // knee lifts
      const imp = hit(t, 0.42, 7) + hit(t, 1.22, 7);
      const up = win(t, 0.38, 0.46, 0.72, 0.9) + win(t, 1.18, 1.26, 1.42, 1.5) + win(t, 1.5, 1.58, 1.66, 1.74) + win(t, 1.74, 1.82, 1.95, 2.15);
      const ant = k1 + k2;
      P.stand({ dy: -0.05 - 0.15 * imp - 0.04 * ant, rz: 0.07 * (k1 - k2), rx: 0.04 * imp, spread: 0.09,
        feet: { L: [0.19, ANKLE_H + 0.5 * k2, 0.24 * k2], R: [0.19, ANKLE_H + 0.5 * k1, 0.24 * k1] } });
      P.torso(-0.16 * ant + 0.26 * imp - 0.12 * up, 0.05 * (k1 - k2), 0);
      const fist = L3([0.22, 0.26, 0.3], [0.46, 0.88, 0.2], clamp(up));     // fists punch up-and-out (a V, face stays clear)
      P.arm('L', [fist[0], fist[1] - 0.06 * k1, fist[2]], P_OUT).arm('R', [fist[0], fist[1] - 0.06 * k2, fist[2]], P_OUT);
      P.head(-0.3 * clamp(up) + 0.2 * imp - 0.1 * ant, 0, 0.05 * (k1 - k2));
      P.squash(1 - 0.16 * imp + 0.05 * clamp(up) * (1 - imp));
      P.face(t < 0.36 ? 'determined' : t < 2.0 ? 'huss' : 'grin');
    } },

  // ── ROBOT: stiff 90° arms, every move snaps on a tick (with a tiny overshoot), then powers down and reboots.
  { id: 'robot', label: 'Robot', dur: 2.7, mood: 'silly', cmds: ['robot', 'bot', 'beep'],
    cues: [...Array.from({ length: 12 }, (_, i) => [0.05 + i / 6, (s) => tone(s, { type: 'square', f0: i % 2 ? 660 : 990, dur: 0.045, gain: 0.05 })]),
      [2.05, (s) => tone(s, { type: 'sine', f0: 700, f1: 70, dur: 0.45, gain: 0.12 })],
      [2.45, (s) => { tone(s, { type: 'square', f0: 440, dur: 0.05, gain: 0.05 }); tone(s, { type: 'square', f0: 880, dur: 0.06, gain: 0.05, when: 0.08 }); }]],
    frame(P, t) {
      const step = 1 / 6, i = Math.floor(t / step), fr = (t - i * step) / step;
      const snap = outBack(sm(fr * 1.7), 1.8);   // fast tick with a little overshoot, but no 1-frame jump
      const f = (tau) => ({ hy: 0.65 * Math.sign(Math.sin(tau * 2.6 + 0.4)), ty: 0.32 * Math.sign(Math.sin(tau * 1.3 + 1)),
        aL: -0.75 * Math.sin(tau * 5.2), aR: 0.75 * Math.sin(tau * 5.2), dy: -0.06 * Math.abs(Math.sin(tau * 5.2)) });
      const A = f((i - 1) * step), B = f(i * step);
      const v = (key) => lerp(A[key], B[key], snap);
      const off = ss(t, 2.0, 2.25) * (1 - ss(t, 2.42, 2.55));     // power-down
      const on = 1 - off;
      P.stand({ dy: v('dy') * on - 0.1 * off, ry: 0.08 * v('ty') * on, spread: 0.06 });
      P.torso(0.32 * off, v('ty') * on, 0);
      P.armFK('L', v('aL') * on, 0.16 * on + 0.05, lerp(-1.57, -0.1, off));
      P.armFK('R', v('aR') * on, 0.16 * on + 0.05, lerp(-1.57, -0.1, off));
      P.head(0.3 * off, v('hy') * on, 0.4 * off);
      P.squash(1 - 0.03 * off + 0.04 * wob(t, 2.45, 30, 8));
      P.face(off > 0.5 ? 'sleepy' : t > 2.45 ? 'grin' : 'neutral');
    } },

  // ── THE WORM: dive onto the belly, ripple like a worm three times, then pop back up "ta-da!".
  { id: 'worm', label: 'The Worm', dur: 3.1, mood: 'hype', cmds: ['worm'],
    cues: [[0.46, (s) => thud(s, 0.45)], [0.95, (s) => whoosh(s, 0.1, 500)], [1.6, (s) => whoosh(s, 0.1, 500)], [2.25, (s) => whoosh(s, 0.1, 500)],
      [2.5, (s) => { tone(s, { type: 'sine', f0: 160, f1: 560, dur: 0.4, gain: 0.3 }); }]],
    frame(P, t) {
      const down = ss(t, 0.08, 0.46), upW = ss(t, 2.5, 2.85);
      const prone = down * (1 - upW);
      if (prone >= 0.999) P.base('lieFront', t, { arms: 'cheek', arch: 0.5 });
      else if (t < 1.5) P.baseMix('crouch', { depth: 0.5 * (1 - down), hands: 'none' }, 'lieFront', { arms: 'cheek', arch: 0.5 }, down, t);
      else P.baseMix('cheer', {}, 'lieFront', { arms: 'cheek', arch: 0.5 }, prone, t);
      const J = P.J;
      if (t > 0.5 && t < 2.55) {   // the ripple: hips pop up, then the chest, then the head
        const ph = (t - 0.5) * TAU * 1.5, a = ss(t, 0.5, 0.7) * (1 - ss(t, 2.35, 2.55));
        const hump = Math.max(0, Math.sin(ph)), chest = Math.max(0, Math.sin(ph - 1.3));
        J.hips.position.y += 0.2 * hump * a;
        J.hips.quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, -0.35 * hump * a + 0.25 * chest * a));
        J.torso.quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, -0.55 * chest * a));
        J.head.quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, -0.4 * Math.max(0, Math.sin(ph - 2.2)) * a));
        for (const s of ['L', 'R']) J['shin' + s].quaternion.multiply(_q1.setFromAxisAngle(X_AXIS, 0.9 * Math.max(0, Math.sin(ph + 0.9)) * a));
        P.lift = 0.05 * chest * a;
      }
      P.lift += 0.32 * arc(t, 0.04, 0.46) + 0.5 * arc(t, 2.5, 2.92);
      // turns side-on to the camera while diving (the ripple reads in profile), inches along while rippling and
      // hops back to its spot on the pop-up
      P.yaw = (PI / 2) * ss(t, 0.02, 0.4) * (1 - ss(t, 2.5, 2.88));
      P.dx = (0.2 * ss(t, 0.05, 0.46) + 0.18 * clamp((t - 0.5) / 1.9)) * (1 - ss(t, 2.5, 2.9));
      P.squash(1 - 0.14 * hit(t, 0.46, 8) - 0.15 * hit(t, 2.92, 9) + 0.08 * arc(t, 2.5, 2.92));
      P.face(t < 0.5 ? 'determined' : t < 2.5 ? 'grin' : 'laugh');
    } },

  // ── SPIN: wind-up, three spins on one foot (arms pull in to go faster), wobbly stop, dizzy.
  { id: 'spin', label: 'Top Spin', dur: 2.5, mood: 'hype', cmds: ['spin', 'twirl'],
    cues: [[0.3, (s) => whoosh(s, 0.25, 1100)], [0.75, (s) => whoosh(s, 0.18, 1400)], [1.42, (s) => tone(s, { type: 'sine', f0: 300, f1: 900, dur: 0.25, gain: 0.12 })]],
    frame(P, t) {
      const wind = ss(t, 0, 0.28) * (1 - ss(t, 0.28, 0.36));
      const su = seg(t, 0.32, 1.42), spinning = su > 0 && su < 1 ? 1 : 0;
      P.yaw = -0.8 * wind + TAU * 3 * outCubic(su);
      const tuck = ss(su, 0.0, 0.15) * (1 - ss(su, 0.45, 0.95));     // arms in = fast
      const passe = ss(t, 0.3, 0.4) * (1 - ss(t, 1.35, 1.5));
      const dz = ss(t, 1.42, 1.6) * (1 - ss(t, 2.25, 2.5));            // dizzy
      const w = (t - 1.42) * 8;
      P.stand({ dy: -0.12 * wind, rz: dz * 0.1 * Math.sin(w), spread: 0.02,
        feet: { L: [P.G.hipX + 0.02, ANKLE_H + 0.03 * passe, 0], R: [0.06, lerp(ANKLE_H, 0.5, passe), lerp(0, 0.1, passe)] } });
      if (passe) P.toe('L', 0.4 * passe);
      P.lift = 0.08 * Math.sin(PI * su) * spinning;
      P.roll = 0.13 * dz * Math.sin(w) + 0.06 * wob(t, 1.42, 16, 4);
      P.pitch = 0.07 * dz * Math.cos(w);
      const armT = L3([0.58, 0.42, 0.08], [0.14, 0.34, 0.24], tuck);
      const flail = dz * 0.12;
      P.arm('L', [armT[0], armT[1] + flail * Math.sin(w * 1.3), armT[2]], P_OUT).arm('R', [armT[0], armT[1] - flail * Math.sin(w * 1.3), armT[2]], P_OUT);
      P.torso(-0.06 * spinning + 0.1 * wind, 0.3 * wind, 0);
      P.head(-0.1 * spinning, 0.25 * dz * Math.sin(w * 0.7), -0.2 * dz * Math.cos(w));
      P.squash(1 + 0.08 * spinning * Math.sin(PI * su) - 0.08 * wind);
      P.face(t < 0.32 ? 'determined' : t < 1.42 ? 'grin' : t < 2.2 ? 'sleepy' : 'laugh');
    } },

  // ── CHICKEN STRUT: hands in the armpits flapping, head pecking, then a low tail-feather wiggle.
  { id: 'chicken', label: 'Chicken Strut', dur: 2.7, mood: 'silly', cmds: ['chicken', 'bawk', 'cluck'],
    cues: [[0.05, (s) => bawk(s)], [0.6, (s) => bawk(s)], [1.25, (s) => bawk(s, 0)], [2.1, (s) => { bawk(s); bawk(s, 0.28); }]],
    frame(P, t) {
      const fq = 3.8;
      const flap = 0.5 + 0.5 * Math.sin(TAU * fq * t);
      const low = ss(t, 0.95, 1.2) * (1 - ss(t, 1.75, 2.0));
      const hop = Math.abs(Math.sin(TAU * 1.8 * t)) * ss(t, 1.9, 2.05);
      P.stand({ dy: -0.07 - 0.05 * flap - 0.24 * low, ry: 0.16 * Math.sin(TAU * 1.7 * t) * (1 - low), rz: 0.2 * Math.sin(TAU * 4 * t) * low, spread: 0.07 + 0.08 * low, rx: -0.05 * low });
      P.lift = 0.09 * hop;
      P.torso(0.12 + 0.3 * low + 0.08 * Math.max(0, Math.sin(TAU * fq * t + 1.5)), 0, 0);
      P.arms([0.22, 0.3 - 0.04 * flap, 0.1], [1, -0.7 + 1.5 * flap, -0.25]);
      P.head(0.4 * Math.max(0, Math.sin(TAU * fq * t + 1.6)) - 0.2 - 0.5 * low, 0.25 * Math.sin(TAU * 0.9 * t), 0);
      P.squash(1 - 0.04 * flap + 0.06 * hop);
      P.face(t < 1.0 ? 'grin' : t < 1.85 ? 'smug' : 'laugh');
    } },

  // ── FLEX: snap into a double-biceps (body puffs up), strain into a crab, then kiss the biceps.
  { id: 'flex', label: 'Muscle Flex', dur: 2.6, mood: 'hype', cmds: ['flex', 'muscle', 'strong'],
    cues: [[0.26, (s) => { pop(s, 400, 0.2); ding(s, 990, 0.08); }], [1.25, (s) => tone(s, { type: 'sawtooth', f0: 150, f1: 110, dur: 0.35, gain: 0.06 })], [2.05, (s) => kiss(s)]],
    frame(P, t) {
      const snap = outBack(ss(t, 0.14, 0.46), 1.8), crab = ss(t, 1.15, 1.35) * (1 - ss(t, 1.85, 2.0)), kissP = ss(t, 1.9, 2.1);
      const trem = (t > 0.4 && t < 1.95 ? 1 : 0) * (0.006 + 0.01 * crab) * Math.sin(t * 75);
      P.stand({ dy: -0.04 - 0.1 * crab + trem - 0.06 * (1 - snap) * (t < 0.4 ? ss(t, 0, 0.2) : 0), spread: 0.12 });
      P.torso(-0.1 * snap * (1 - crab) + 0.32 * crab + 0.12 * ss(t, 0, 0.2) * (1 - snap), 0.1 * kissP, 0);
      const pre = [0.22, -0.05, 0.15], dbl = [0.5, 0.74 + trem, 0.0], crabT = [0.07, 0.1 + trem, 0.32];
      let L = bez(pre, [0.64, 0.22, 0.3], dbl, snap), Rr = L;   // swing out round the shoulder, not through it
      L = L3(L, crabT, crab); Rr = L3(Rr, crabT, crab);
      const lp = L3([1, -0.9, -0.1], [1, 0.1, 0.5], crab);
      if (kissP > 0) { L = L3(L, A_HIP, kissP); Rr = L3(Rr, [0.5, 0.74, 0.02], kissP); }
      P.arm('L', L, L3(lp, P_HIP, kissP)).arm('R', Rr, lp);
      P.head(-0.12 * snap - 0.25 * crab, -0.75 * kissP, -0.22 * kissP);
      const puff = 0.11 * snap * (1 - kissP * 0.6) + 0.06 * crab;
      P.squash(1 - 0.04 * snap, 1 + puff + 0.05 * wob(t, 0.3, 26, 6));
      P.face(t < 0.22 ? 'determined' : crab > 0.5 ? 'angry' : kissP > 0.5 ? 'wink' : 'smug');
    } },

  // ── UGLY CRY: hunched sobbing into the fists, throws the head back wailing, sniffles.
  { id: 'cry', label: 'Ugly Cry', dur: 2.8, mood: 'sad', cmds: ['cry', 'sob', 'sad'],
    cues: [[0.02, (s) => [0, 0.42, 0.84].forEach((w) => noise(s, { dur: 0.13, gain: 0.14, freq: 420, q: 2, when: w }))],
      [1.4, (s) => { tone(s, { type: 'sawtooth', f0: 540, f1: 360, dur: 0.85, gain: 0.05 }); tone(s, { type: 'sine', f0: 560, f1: 380, dur: 0.85, gain: 0.08 }); }],
      [2.35, (s) => noise(s, { dur: 0.18, gain: 0.12, freq: 2400, q: 3 })]],
    frame(P, t) {
      const wail = ss(t, 1.3, 1.5) * (1 - ss(t, 2.15, 2.35));
      const heave = Math.pow(Math.max(0, Math.sin(TAU * 2.4 * t)), 2) * (1 - wail);
      P.stand({ dy: -0.08 - 0.03 * heave - 0.08 * wail, rz: 0.06 * Math.sin(TAU * 1.1 * t) * wail, spread: 0.05 });
      P.torso(0.2 * (1 - wail) + 0.08 * heave - 0.12 * wail, 0, 0);
      const rub = [0.02 * Math.cos(TAU * 5 * t), 0.02 * Math.sin(TAU * 5 * t)];
      const eye = [0.13 + rub[0], 0.76 + rub[1], 0.36], flop = [0.5, -0.04 + 0.04 * Math.sin(TAU * 5 * t), 0.12];
      const sniff = ss(t, 2.25, 2.45);
      P.arm('L', L3(eye, flop, wail), [1, -0.6, -0.2]);
      P.arm('R', L3(L3(eye, flop, wail), [0.02, 0.68, 0.38], sniff), [1, -0.6, -0.2]);
      P.head(0.02 * (1 - wail) - 0.6 * wail + 0.05 * heave, 0.12 * Math.sin(TAU * 0.7 * t), 0.08 * Math.sin(TAU * 1.1 * t) * wail);
      P.squash(1 - 0.04 * heave);
      P.face(t < 2.3 ? 'crying' : 'heartbroken');
    } },

  // ── SPRINKLER: hand behind the head, the other arm tick-tick-ticks across, then sweeps back in one go.
  { id: 'sprinkler', label: 'Sprinkler', dur: 2.8, mood: 'silly', cmds: ['sprinkler'],
    cues: [...Array.from({ length: 6 }, (_, i) => [0.15 + i * 0.25, (s) => noise(s, { dur: 0.04, gain: 0.14, freq: 3200, q: 3 })]),
      [1.68, (s) => noise(s, { dur: 0.5, gain: 0.12, freq: 2600, q: 1 })],
      ...Array.from({ length: 2 }, (_, i) => [2.25 + i * 0.25, (s) => noise(s, { dur: 0.04, gain: 0.14, freq: 3200, q: 3 })])],
    frame(P, t) {
      // n ticks starting at t0: each tick snaps the arm 0.3 rad further across (with a little overshoot)
      const ticks = (t0, n) => {
        const k = Math.floor((t - t0) / 0.25);
        if (k < 0) return [-1.0, 0];
        const kk = Math.min(k, n - 1), fr = t - t0 - kk * 0.25;
        return [lerp(-1.0 + kk * 0.3, -1.0 + (kk + 1) * 0.3, outBack(clamp(fr / 0.07), 2)), k < n ? hit(fr, 0, 14) : 0];
      };
      let phi, tick = 0;
      if (t < 1.65) [phi, tick] = ticks(0.15, 6);                               // tick-tick-tick across: right → left
      else if (t < 2.2) phi = lerp(0.8, -1.0, ss(t, 1.68, 2.15));               // one smooth sweep back
      else [phi, tick] = ticks(2.25, 2);
      const sweep = win(t, 1.66, 1.75, 2.1, 2.2);
      P.stand({ dy: -0.06 - 0.05 * tick - 0.05 * sweep, ry: 0.2 * phi, spread: 0.1, rz: 0.04 * sweep });
      P.torso(0.02, 0.4 * phi, 0);
      // R arm (character's right = −X) points out; phi measured from forward (+Z), + = across to the left
      // (arm targets are written for the LEFT side and mirrored, so the right shoulder sits at +sx here)
      P.arm('R', [P.sx - 0.56 * Math.sin(phi), 0.45 + 0.03 * tick, 0.56 * Math.cos(phi)], [1, -0.5, -0.4]);
      P.arm('L', [0.12, 0.96, -0.12], [1, 0.8, -0.2]);
      P.head(-0.05, 0.35 * phi, -0.08);
      P.squash(1 - 0.04 * tick);
      P.face(t < 1.65 ? 'grin' : t < 2.2 ? 'smug' : 'grin');
    } },

  // ── SLIDE-GLIDE: buttery side glides, trailing toe on the floor, leading arm out; ends with a cool point.
  { id: 'glide', label: 'Slide-Glide', dur: 2.7, mood: 'happy', cmds: ['glide', 'slide', 'moonwalk', 'smooth'],
    cues: [[0.15, (s) => whoosh(s, 0.14, 700)], [1.25, (s) => whoosh(s, 0.14, 700)], [2.25, (s) => pop(s, 900, 0.12)]],
    frame(P, t) {
      const g1 = ss(t, 0.15, 1.05), g2 = ss(t, 1.25, 2.15);
      P.dx = -0.5 * g1 + 0.5 * g2;
      const dir = t < 1.15 ? -1 : t < 2.2 ? 1 : 0;           // −1 gliding to the character's right
      const m = t < 1.15 ? win(t, 0.1, 0.3, 0.9, 1.1) : win(t, 1.2, 1.4, 2.0, 2.2);
      const fin = ss(t, 2.15, 2.35);
      const lead = dir < 0 ? 'R' : 'L', trail = dir < 0 ? 'L' : 'R';
      const feet = { L: [P.G.hipX + 0.03, ANKLE_H, 0], R: [P.G.hipX + 0.03, ANKLE_H, 0] };
      feet[lead] = [P.G.hipX + 0.03 + 0.14 * m, ANKLE_H, 0.02];
      feet[trail] = [P.G.hipX - 0.06 * m, ANKLE_H + 0.08 * m, -0.16 * m];
      P.stand({ dy: -0.07 * m - 0.03, dx: dir * 0.05 * m, rz: dir * 0.1 * m, spread: 0.03, feet });
      P.toe(trail, 0.7 * m);
      P.torso(0.02, -dir * 0.15 * m, -dir * 0.07 * m);
      const out = [0.55, 0.48, 0.12], back = [0.28, 0.02, -0.18];
      const sideL = dir > 0 ? out : dir < 0 ? back : A_SIDE, sideR = dir < 0 ? out : dir > 0 ? back : A_SIDE;
      P.arm('L', L3(L3(A_SIDE, sideL, m), [0.3, 0.1, 0.2], fin), P_OUT);
      P.arm('R', L3(L3(A_SIDE, sideR, m), [0.22, 0.48, 0.62], fin), L3(P_OUT, [0.4, -1, -0.3], fin));
      if (fin > 0.5) P.point('R');
      P.head(-0.06, dir * 0.45 * m - 0.1 * fin, 0.08 * fin);
      P.face(fin > 0.3 ? 'wink' : 'smug');
    } },

  // ── SALUTE: snaps to attention (stretches tall, wobbles), crisp salute with a bugle, then a wink.
  { id: 'salute', label: 'Salute', dur: 2.1, mood: 'happy', cmds: ['salute', 'sir', 'o7'],
    cues: [[0.3, (s) => notes(s, [392, 523, 659, 784], 0.11, { gain: 0.09, dur: 0.12, last: 0.5 })], [1.65, (s) => pop(s, 800, 0.12)]],
    frame(P, t) {
      const att = ss(t, 0.2, 0.33), down = ss(t, 1.45, 1.6), sal = att * (1 - down);
      P.stand({ dy: -0.1 * win(t, 0, 0.12, 0.15, 0.25), spread: lerp(0.02, -0.03, att) });
      P.torso(-0.1 * sal, 0, 0);
      const brow = bez(A_SIDE, [0.55, 0.5, 0.3], [0.2, 0.88, 0.3], outBack(ss(t, 0.18, 0.42), 1.4));   // hand snaps to the brow
      P.arm('R', bez(brow, [0.4, 0.6, 0.5], [0.18, 0.36, 0.5], down), L3([1, 0.2, -0.2], [0.5, -1, -0.3], down));
      P.arm('L', [0.3, -0.16, 0.02], [1, 0, -0.3]);                               // other arm stiff at the side
      P.head(-0.1 * sal, 0, 0.12 * ss(t, 1.6, 1.8));
      P.squash(1 + 0.07 * wob(t, 0.33, 24, 6) + 0.03 * sal);
      P.face(t < 1.55 ? 'determined' : 'wink');
    } },

  // ── JUMPING JACKS: three bouncy jacks (clap overhead, land with a squash), finish in a ta-da.
  { id: 'jacks', label: 'Jumping Jacks', dur: 2.4, mood: 'hype', cmds: ['jacks', 'jump', 'workout'],
    cues: [0, 1, 2].flatMap((i) => [[0.1 + i * 0.66 + 0.3, (s) => noise(s, { dur: 0.05, gain: 0.2, freq: 2600, q: 1 })], [0.1 + i * 0.66 + 0.6, (s) => thud(s, 0.18)]]).concat([[2.1, (s) => ding(s)]]),
    frame(P, t) {
      const n = Math.floor((t - 0.1) / 0.66), c = ((t - 0.1) % 0.66) / 0.66, cyc = t > 0.1 && n < 3;
      const s = cyc ? Math.sin(PI * seg(c, 0.08, 0.86)) : 0;
      const air = cyc ? arc(c, 0.14, 0.78) : 0;
      const land = cyc ? Math.max(hit(c, 0.78, 14), c < 0.14 && n > 0 ? hit(c + 0.22, 0, 14) : 0) : 0;
      const fin = ss(t, 2.08, 2.25);
      P.lift = 0.3 * air;
      P.stand({ dy: -0.03 * s - 0.12 * land - 0.1 * win(t, 0, 0.06, 0.08, 0.12), spread: 0.02,
        feet: { L: [P.G.hipX + 0.02 + 0.26 * s + 0.1 * fin, ANKLE_H, 0], R: [P.G.hipX + 0.02 + 0.26 * s + 0.1 * fin, ANKLE_H, 0] } });
      const th = lerp(0.25, PI * 0.93, Math.max(s, fin));
      const S = P.J.armL.position;
      P.arms([S.x + 0.56 * Math.sin(th) - 0.13 * s, S.y - 0.56 * Math.cos(th), 0.08], P_UP);
      P.head(-0.15 * s - 0.15 * fin, 0, 0);
      P.squash(1 - 0.13 * land + 0.07 * air + 0.04 * fin);
      P.face(t < 2.05 ? 'grin' : 'laugh');
    } },

  // ── BELLY LAUGH: points at you, leans back cackling, doubles over slapping a knee, wipes a tear.
  { id: 'laugh', label: 'Belly Laugh', dur: 2.6, mood: 'happy', cmds: ['laugh', 'lol', 'lmao', 'haha', 'xd'],
    cues: [[0.3, (s) => [0, 1, 2, 3, 4, 5].forEach((i) => tone(s, { type: 'triangle', f0: 430 - i * 12, f1: 330, dur: 0.09, gain: 0.08, when: i * 0.13 }))],
      [1.35, (s) => [0, 1, 2, 3].forEach((i) => { tone(s, { type: 'triangle', f0: 400 - i * 15, f1: 310, dur: 0.09, gain: 0.08, when: i * 0.2 }); noise(s, { dur: 0.04, gain: 0.15, freq: 1800, when: i * 0.2 + 0.02 }); })]],
    frame(P, t) {
      const pt = win(t, 0.0, 0.12, 0.3, 0.45), back = ss(t, 0.3, 0.5) * (1 - ss(t, 1.2, 1.4)), over = ss(t, 1.2, 1.45) * (1 - ss(t, 1.95, 2.15)), wipe = ss(t, 2.0, 2.2);
      const shake = Math.sin(TAU * 6.5 * t);
      P.stand({ dy: -0.05 - 0.12 * over + 0.015 * shake * (back + over), spread: 0.08, rz: 0.03 * shake * back });
      P.torso(-0.3 * back + 0.45 * over + 0.05 * shake * back - 0.08 * pt, 0, 0);
      const belly = [0.16, 0.08 + 0.03 * shake, 0.26];
      P.arm('L', wipe > 0 ? L3(belly, [0.13 + 0.015 * shake, 0.77, 0.34], wipe) : belly, [1, -0.5, -0.4]);
      if (over > 0.01) P.armBody('R', L3([0.17, 1.0, 0.24], [0.15, 0.58 + 0.13 * Math.abs(Math.sin(TAU * 2.6 * t)), 0.2], over), L3([1, -0.5, -0.4], [1, 0.2, -0.6], over));
      else P.arm('R', L3(belly, [0.2, 0.5, 0.58], pt), L3([1, -0.5, -0.4], [0.4, -1, -0.3], pt));
      if (pt > 0.5) P.point('R');
      P.head(-0.35 * back + 0.05 * shake * back - 0.5 * over, 0.15 * Math.sin(TAU * 1.6 * t) * wipe, 0.06 * shake);
      P.squash(1 + 0.03 * shake * back);
      P.face(t < 2.3 ? 'laugh' : 'grin');
    } },

  // ── HEAD-BANG: rock fingers up and banging to the beat, then an air-guitar shred with a knee lift.
  { id: 'headbang', label: 'Head-Bang', dur: 2.5, mood: 'hype', cmds: ['headbang', 'bang', 'rock', 'metal'],
    cues: [...Array.from({ length: 4 }, (_, i) => [0.08 + i / 3, (s) => thud(s, 0.22)]),
      ...Array.from({ length: 5 }, (_, i) => [1.3 + i * 0.2, (s) => { tone(s, { type: 'sawtooth', f0: 110, dur: 0.16, gain: 0.05 }); tone(s, { type: 'sawtooth', f0: 165, dur: 0.16, gain: 0.04 }); }])],
    frame(P, t) {
      const b = Math.sin(TAU * 3 * t), gtr = ss(t, 1.15, 1.35), knee = win(t, 1.9, 2.05, 2.3, 2.45);
      P.stand({ dy: -0.09 - 0.05 * Math.abs(b), spread: 0.14, rx: 0.05 * b * (1 - gtr),
        feet: { L: [P.G.hipX + 0.14, ANKLE_H, 0], R: [P.G.hipX + 0.14 - 0.06 * knee, ANKLE_H + 0.35 * knee, 0.15 * knee] } });
      P.torso(0.1 + 0.2 * b * (1 - gtr * 0.6), 0.15 * gtr, 0);
      const horns = [0.3, 0.9 + 0.06 * b, 0.16];
      P.arm('L', L3(horns, [0.48, 0.24, 0.36], gtr), L3(P_UP, [1, -0.5, -0.4], gtr));
      P.arm('R', L3(horns, [0.02, 0.05 + 0.08 * Math.sin(TAU * 6 * t), 0.32], gtr), L3(P_UP, [1, -0.6, -0.3], gtr));
      if (gtr < 0.5) P.point('LR');
      P.head(-0.12 + 0.42 * Math.sin(TAU * 3 * t - 0.6) * (1 - 0.5 * gtr), 0, 0.1 * gtr);   // face shows on the up-beat
      P.squash(1 - 0.03 * Math.abs(b));
      P.face(t < 1.2 ? 'huss' : 'grin');
    } },

  // ── TOWN WAVE: crouch, spring up with both arms high, sway them side to side (staggered across the crowd = a wave).
  { id: 'wave', label: 'Town Wave', dur: 2.2, mood: 'happy', cmds: ['wave', 'hi', 'hello', 'townwave'],
    cues: [[0.42, (s) => whoosh(s, 0.12, 1200)]],
    frame(P, t) {
      const crouch = ss(t, 0, 0.35) * (1 - ss(t, 0.38, 0.5)), up = ss(t, 0.38, 0.6);
      const sway = Math.sin(TAU * 1.3 * (t - 0.8)) * ss(t, 0.75, 1.0);
      P.lift = 0.2 * arc(t, 0.4, 0.82);
      P.stand({ dy: -0.24 * crouch - 0.08 * hit(t, 0.82, 10), rz: 0.08 * sway, spread: 0.05 });
      P.torso(0.2 * crouch, 0, 0.06 * sway);
      const T = bez([0.26, -0.06, -0.18], [0.7, 0.35, 0.35], [0.3 + 0.14 * sway, 1.02, 0.0], up);   // arms high and nearly straight
      P.arm('L', T, P_UP).arm('R', [T[0] - 0.28 * sway, T[1], T[2]], P_UP);
      for (const s of ['L', 'R']) P.J['foreArm' + s].quaternion.multiply(_q1.setFromAxisAngle(Y_AXIS, 0.4 * Math.sin(TAU * 3 * t) * up));
      P.head(0.25 * crouch - 0.2 * up, 0, 0.1 * sway);
      P.squash(1 - 0.1 * crouch + 0.08 * arc(t, 0.4, 0.82) - 0.1 * hit(t, 0.82, 10));
      P.face(t < 0.4 ? 'grin' : 'laugh');
    } },

  // ── TANTRUM (denied): stomping both feet, fists pumping at the sides, head shaking; then a big arms-crossed HMPH.
  { id: 'tantrum', label: 'Tantrum', dur: 2.2, mood: 'sad', cmds: ['tantrum', 'angry', 'rage', 'mad'],
    cues: [...Array.from({ length: 6 }, (_, i) => [0.18 + i * 0.22, (s) => thud(s, 0.22)]), [1.5, (s) => tone(s, { type: 'sawtooth', f0: 180, f1: 90, dur: 0.35, gain: 0.07 })]],
    frame(P, t) {
      const hm = ss(t, 1.4, 1.6);
      const st = TAU * 2.27 * t, lL = Math.max(0, Math.sin(st)) * (1 - hm), lR = Math.max(0, -Math.sin(st)) * (1 - hm);
      P.stand({ dy: -0.08 - 0.04 * Math.abs(Math.sin(st)) * (1 - hm), rz: 0.07 * (lR - lL) + 0.04 * hm, spread: 0.08,
        feet: { L: [P.G.hipX + 0.08, ANKLE_H + 0.22 * lL, 0.05 * lL], R: [P.G.hipX + 0.08, ANKLE_H + 0.22 * lR, 0.05 * lR] } });
      P.torso(0.18 * (1 - hm) - 0.08 * hm, 0, 0);
      const f = Math.abs(Math.sin(TAU * 4.5 * t)) * (1 - hm);       // fists pumping, then arms crossed: HMPH
      P.arm('L', L3([0.32, 0.02 + 0.2 * f, 0.22], [-0.26, 0.2, 0.25], hm), L3([1, -0.6, -0.3], [1, -0.45, 0.3], hm));
      P.arm('R', L3([0.32, 0.22 - 0.2 * f, 0.22], [-0.27, 0.235, 0.3], hm), L3([1, -0.6, -0.3], [1, -0.45, 0.3], hm));
      P.head(0.15 * (1 - hm) - 0.18 * hm, 0.35 * Math.sin(TAU * 3.2 * t) * (1 - hm) + 0.75 * hm, 0.1 * hm);
      P.squash(1 - 0.05 * Math.abs(Math.sin(st)) * (1 - hm) + 0.03 * hm);
      P.face('angry');
    } },

  // ── WHY ME (denied): drops to the knees, fists to the sky, then slumps — with a sad trombone.
  { id: 'despair', label: 'Why Me', dur: 2.7, mood: 'sad', cmds: ['whyme', 'nooo', 'despair', 'no'],
    cues: [[0.4, (s) => notes(s, [311, 294, 277, 262], 0.3, { type: 'sawtooth', gain: 0.05, dur: 0.28, last: 0.7 })]],
    frame(P, t) {
      const kn = ss(t, 0.0, 0.32) * (1 - ss(t, 2.3, 2.65));
      P.baseMix('idle', {}, 'kneel', { hands: 'none', sitBack: 0.3 }, kn, t);
      const sky = ss(t, 0.3, 0.5) * (1 - ss(t, 1.55, 1.75)), slump = ss(t, 1.6, 1.85) * (1 - ss(t, 2.25, 2.55));
      const sh = 0.04 * Math.sin(TAU * 7 * t) * sky;
      P.torso(-0.25 * sky + 0.12 * slump, 0, 0);
      P.arms(bez(bez(A_SIDE, A_OUT, [0.28, 0.94 + sh, 0.16], sky), [0.62, 0.36, 0.42], [0.34, -0.25, 0.38], slump), L3(L3([1, -0.3, -0.4], P_UP, sky), [1, -0.3, -0.4], slump));
      P.head(-0.6 * sky - 0.22 * slump, 0, 0.05 * Math.sin(TAU * 1.5 * t));
      P.squash(1 + 0.04 * sky - 0.05 * slump);
      P.face(t < 1.6 ? 'heartbroken' : 'crying');
    } },

  // ── BLOW A KISS: hand to the lips, lean in, throw the kiss at the camera with a little hop.
  { id: 'kiss', label: 'Blow a Kiss', dur: 1.8, mood: 'happy', special: true, cmds: ['kiss', 'mwah', 'love'],
    cues: [[0.4, (s) => kiss(s)]],
    frame(P, t) {
      const lips = ss(t, 0.0, 0.25), thr = outBack(ss(t, 0.36, 0.6), 2.2), heart = ss(t, 0.7, 0.95);
      P.lift = 0.08 * arc(t, 0.36, 0.7);
      P.stand({ dy: -0.04 - 0.05 * lips * (1 - thr), ry: 0.12 * thr, spread: 0.04, feet: { L: [P.G.hipX + 0.03, ANKLE_H + 0.12 * win(t, 0.4, 0.55, 1.3, 1.6), -0.12 * win(t, 0.4, 0.55, 1.3, 1.6)], R: [P.G.hipX + 0.03, ANKLE_H, 0] } });
      P.torso(0.14 * lips * (1 - thr) - 0.1 * thr, 0.15 * thr, 0);
      P.arm('R', L3(L3(A_SIDE, [0.03, 0.66, 0.4], lips), [0.26, 0.66, 0.6], thr), [1, -0.6, -0.4]);
      P.arm('L', L3(A_SIDE, [0.05, 0.32, 0.32], heart), [1, -0.6, -0.3]);
      P.head(0.12 * lips * (1 - thr) - 0.1 * thr, 0.1 * thr, -0.18 * heart);
      P.squash(1 + 0.05 * arc(t, 0.36, 0.7));
      P.face(t < 0.36 ? 'smug' : t < 1.3 ? 'wink' : 'smile');
    } },

  // ── GG VICTORY: crouch, jump, land in a big V with one knee up, then two "YES!" fist pumps.
  { id: 'victory', label: 'GG Victory', dur: 2.0, mood: 'hype', special: true, cmds: ['gg', 'victory', 'win', 'ez'],
    cues: [[0.56, (s) => { thud(s, 0.25); ding(s, 1568, 0.1); }], [1.15, (s) => pop(s, 500)], [1.5, (s) => pop(s, 600)]],
    frame(P, t) {
      const ant = win(t, 0, 0.12, 0.16, 0.22), air = arc(t, 0.2, 0.56), V = ss(t, 0.2, 0.42);
      const knee = ss(t, 0.25, 0.4) * (1 - ss(t, 0.9, 1.05));
      const p1 = win(t, 1.05, 1.15, 1.22, 1.35), p2 = win(t, 1.4, 1.5, 1.57, 1.7);
      P.lift = 0.38 * air;
      P.stand({ dy: -0.16 * ant - 0.12 * hit(t, 0.56, 10) - 0.05 * (p1 + p2), spread: 0.08,
        feet: { L: [P.G.hipX + 0.08, ANKLE_H, 0], R: [0.12, lerp(ANKLE_H, 0.46, knee), lerp(0, 0.22, knee)] } });
      P.torso(0.15 * ant - 0.12 * V + 0.12 * (p1 + p2), 0, 0);
      const vee = bez([0.3, 0.1, 0.25], A_OUT, [0.55, 0.86, 0.1], V);
      P.arm('L', vee, P_UP);
      P.arm('R', L3(vee, [0.2, 0.3, 0.3], p1 + p2), L3(P_UP, [1, -0.8, -0.2], p1 + p2));
      P.head(-0.25 * V + 0.15 * (p1 + p2), 0, 0);
      P.squash(1 - 0.12 * ant + 0.07 * air - 0.13 * hit(t, 0.56, 10));
      P.face(t < 0.2 ? 'determined' : t < 1.0 ? 'laugh' : 'huss');
    } },

  // ── QUICK CHEER: a fast hop with both arms pumping (crowd reactions; 1 s so it can fire often).
  { id: 'cheer', label: 'Quick Cheer', dur: 1.05, mood: 'happy', special: true, cmds: ['cheer', 'yay', 'woo'],
    frame(P, t) {
      const ant = win(t, 0, 0.08, 0.1, 0.14), air = arc(t, 0.12, 0.5), up = ss(t, 0.1, 0.25);
      P.lift = 0.24 * air;
      P.stand({ dy: -0.12 * ant - 0.1 * hit(t, 0.5, 12) - 0.05 * win(t, 0.65, 0.72, 0.75, 0.82), spread: 0.06 });
      const pump = win(t, 0.62, 0.7, 0.76, 0.86);
      P.arms(L3(bez(A_SIDE, A_OUT, [0.3, 0.96, 0.12], up), [0.32, 0.7, 0.14], pump), P_UP);
      P.head(-0.22 * up, 0, 0.06 * Math.sin(TAU * 3 * t));
      P.squash(1 - 0.1 * ant + 0.07 * air - 0.1 * hit(t, 0.5, 12));
      P.face('laugh');
    } },

  // ── DUST OFF (after landing sooty from a nuke): coughs, pats down shoulders and legs, thumbs up.
  { id: 'dust', label: 'Dust Off', dur: 2.3, mood: 'silly', special: true, cmds: ['dust', 'cough'],
    cues: [[0.05, (s) => [0, 0.25, 0.5].forEach((w) => noise(s, { dur: 0.11, gain: 0.18, freq: 620, q: 1, when: w }))],
      [0.75, (s) => [0, 0.27, 0.54, 0.81].forEach((w) => noise(s, { dur: 0.03, gain: 0.16, freq: 1500, when: w }))], [1.95, (s) => pop(s, 800, 0.12)]],
    frame(P, t) {
      const cough = hit(t, 0.05, 10) + hit(t, 0.3, 10) + hit(t, 0.55, 10);
      const k = Math.floor((t - 0.72) / 0.27), fr = ((t - 0.72) % 0.27) / 0.27, patting = t > 0.72 && t < 1.8;
      const thumb = ss(t, 1.8, 1.95);
      const tap = patting ? Math.sin(PI * fr) : 0;
      const legs = patting && k === 2;
      P.stand({ dy: -0.05 - 0.04 * cough - (legs ? 0.08 : 0), spread: 0.06 });
      P.torso(0.25 * cough * (t < 0.72 ? 1 : 0) + (legs ? 0.35 : 0.05) - 0.05 * thumb, 0, 0);
      // hand keys: cough (R at the mouth) → R pats L shoulder → L pats R shoulder → both pat the thighs → R brushes
      // the hair → thumbs up. Consecutive keys are blended so the hands travel instead of teleporting.
      const KL = [A_SIDE, A_SIDE, [-0.2, 0.36, 0.18], [0.2, 0.18, 0.42], A_SIDE, A_SIDE];
      const KR = [[0.04, 0.62, 0.38], [-0.2, 0.36, 0.18], A_SIDE, [0.2, 0.18, 0.42], [0.05, 0.98, 0.05], [0.2, 0.36, 0.5]];
      const ki = t < 0.72 ? 0 : t >= 1.8 ? 5 : 1 + clamp(k, 0, 3), prevI = Math.max(0, ki - 1);
      const kb = t < 0.72 ? 1 : t >= 1.8 ? ss(t, 1.8, 2.0) : ss(fr, 0, 0.62);
      const tapY = [0, 0.05 * tap, 0];
      // the knee → hair move swings out to the side so it never folds through the shoulder
      let Lt = L3(KL[prevI], KL[ki], kb), Rt = ki === 4 ? bez(KR[3], A_OUT, KR[4], kb) : L3(KR[prevI], KR[ki], kb);
      if (patting) { Lt = [Lt[0], Lt[1] + (ki === 2 || ki === 3 ? tapY[1] : 0), Lt[2]]; Rt = [Rt[0], Rt[1] + (ki !== 2 ? tapY[1] : 0), Rt[2]]; }
      P.arm('L', Lt, [1, -0.5, -0.4]).arm('R', Rt, [1, -0.5, -0.4]);
      P.head(0.25 * cough - (legs ? 0.2 : 0), 0, 0.1 * thumb);
      P.squash(1 - 0.04 * cough);
      P.face(t < 0.7 ? 'squint' : t < 1.8 ? 'sweat' : 'grin');
    } },

  // ── SMELL THE ROSE: sniffs a rose, swoons, then offers it to the camera with a wink (rose prop in the hand).
  { id: 'rose', label: 'Smell the Rose', dur: 2.3, mood: 'happy', special: true, rose: true, cmds: ['rose', 'flower'],
    cues: [[0.15, (s) => noise(s, { dur: 0.5, gain: 0.08, freq: 1800, q: 0.8 })], [1.45, (s) => ding(s, 1568, 0.1)]],
    frame(P, t) {
      const sniff = ss(t, 0.0, 0.25) * (1 - ss(t, 0.85, 1.05)), swoon = win(t, 0.85, 1.05, 1.25, 1.45), give = ss(t, 1.35, 1.6);
      P.stand({ dy: -0.04 - 0.06 * swoon - 0.08 * give, rz: 0.05 * Math.sin(TAU * 0.8 * t) * sniff, spread: 0.05,
        feet: { L: [P.G.hipX + 0.03, ANKLE_H + 0.15 * swoon, -0.14 * swoon], R: [P.G.hipX + 0.03, ANKLE_H, 0.12 * give] } });
      P.torso(0.08 * sniff - 0.25 * swoon + 0.3 * give, 0, 0);
      P.arm('R', L3(L3(A_SIDE, [0.03, 0.66, 0.36], sniff), [0.22, 0.5, 0.58], give), [1, -0.6, -0.4]);
      P.arm('L', bez(A_SIDE, A_OUT, [0.14, 0.94, 0.25], swoon), L3([1, -0.5, -0.4], [1, 0.2, -0.3], swoon));
      P.head(0.12 * sniff - 0.3 * swoon - 0.25 * give, 0, 0.18 * sniff - 0.1 * give);
      P.face(t < 1.35 ? 'relieved' : 'wink');
    } },

  // ── SWOON (the guard, when a rose arrives): hands clasped at the cheek, wobbly knees, then tips back dreamily.
  { id: 'swoon', label: 'Swoon', dur: 2.4, mood: 'happy', special: true, cmds: ['swoon', 'crush'],
    cues: [[0.05, (s) => notes(s, [784, 988, 1175, 1568], 0.08, { type: 'sine', gain: 0.07, dur: 0.15, last: 0.4 })], [1.5, (s) => tone(s, { type: 'sine', f0: 540, f1: 330, dur: 0.7, gain: 0.08 })]],
    frame(P, t) {
      const back = ss(t, 1.45, 1.75) * (1 - ss(t, 2.15, 2.4));
      const wob = Math.sin(TAU * 3 * t) * (1 - back);
      P.stand({ dy: -0.08 - 0.04 * wob - 0.04 * back, rz: 0.08 * Math.sin(TAU * 0.8 * t) * (1 - back), spread: 0.0,
        feet: { L: [P.G.hipX - 0.02 + 0.03 * wob, ANKLE_H + 0.42 * back, 0.32 * back], R: [P.G.hipX - 0.02 - 0.03 * wob, ANKLE_H, 0] } });
      P.pitch = -0.12 * back;
      P.torso(0.05 - 0.3 * back, 0, 0);
      const clasp = [0.18, 0.66, 0.34];
      P.arm('L', bez([-0.08, 0.66, 0.34], [0.3, 0.8, 0.45], [0.14, 0.94, 0.26], back), [1, -0.5, -0.2]);
      P.arm('R', L3(clasp, [0.5, 0.3, 0.1], back), [1, -0.5, -0.2]);
      P.head(-0.05 - 0.2 * back, -0.25 * (1 - back), -0.32 * (1 - back) + 0.1 * Math.sin(TAU * 0.8 * t));
      P.face('relieved');
    } },

  // ── BRAIN FREEZE (the guard, ice cream on the head): jolt, hands on the head, full-body shiver.
  { id: 'brainFreeze', label: 'Brain Freeze', dur: 2.2, mood: 'silly', special: true, cmds: ['brainfreeze', 'freeze', 'cold', 'brr'],
    cues: [[0.02, (s) => tone(s, { type: 'sine', f0: 900, f1: 1800, dur: 0.15, gain: 0.12 })], [0.2, (s) => { for (let i = 0; i < 14; i++) tone(s, { type: 'square', f0: 95, dur: 0.04, gain: 0.04, when: i * 0.065 }); }]],
    frame(P, t) {
      const j = arc(t, 0, 0.22), hold = ss(t, 0.1, 0.25), sh = Math.sin(t * 95) * (t > 0.15 && t < 1.8 ? 1 : 0.2);
      P.lift = 0.12 * j;
      P.stand({ dx: 0.008 * sh, dy: -0.08 * hold, rz: 0.03 * sh, spread: 0.0,
        feet: { L: [P.G.hipX - 0.02 + 0.02 * sh, ANKLE_H, 0], R: [P.G.hipX - 0.02 + 0.02 * sh, ANKLE_H, 0] } });
      P.torso(0.04 * hold + 0.02 * sh, 0, 0);
      P.arms(L3([0.5, 0.5, 0.1], [0.3, 0.92 + 0.01 * sh, 0.12], hold), [1, 0.2, -0.3]);
      P.head(-0.18 * hold, 0.03 * sh, 0.04 * sh);   // chin up so the frozen face reads
      P.squash(1 - 0.06 * hold + 0.08 * j);
      P.face(t < 0.25 ? 'shocked' : t < 1.6 ? 'terrified' : 'squint');
    } },

  // ── BLUSH (the queue around a "Heart Me"): hands behind the back, toe twist, head down and swaying.
  { id: 'shy', label: 'Blush', dur: 2.0, mood: 'happy', special: true, cmds: ['shy', 'blush'],
    frame(P, t) {
      const tw = Math.sin(TAU * 1.6 * t);
      P.stand({ dy: -0.03, rz: 0.05 * Math.sin(TAU * 0.8 * t), spread: 0.02,
        feet: { L: [P.G.hipX + 0.02, ANKLE_H, 0], R: [P.G.hipX - 0.02, ANKLE_H + 0.06, 0.12] } });
      P.J.footR.quaternion.multiply(_q1.setFromAxisAngle(Y_AXIS, 0.5 * tw)).multiply(_q2.setFromAxisAngle(X_AXIS, 0.6));
      P.torso(0.05, 0.1 * Math.sin(TAU * 0.8 * t), 0);
      P.arms([0.1, -0.02, -0.27], [0.6, 0.3, 0.9]);
      P.head(0.12, 0.2 * Math.sin(TAU * 0.8 * t), 0.26);
      P.face('smile');
    } },

  // ── DIZZY (after the TikTok spin): circling wobble, arms out for balance, little stumbles.
  { id: 'dizzy', label: 'Dizzy', dur: 2.2, mood: 'silly', special: true, cmds: ['dizzy'],
    cues: [[0.1, (s) => [0, 0.45, 0.9].forEach((w) => { tone(s, { type: 'sine', f0: 1900, f1: 2600, dur: 0.12, gain: 0.05, when: w }); tone(s, { type: 'sine', f0: 2600, f1: 1900, dur: 0.12, gain: 0.05, when: w + 0.12 }); })]],
    frame(P, t) {
      const w = TAU * 0.95 * t, st = Math.sin(TAU * 1.4 * t);
      P.roll = 0.15 * Math.sin(w); P.pitch = 0.1 * Math.cos(w);
      P.dx = 0.1 * Math.sin(w * 0.5);
      P.stand({ dy: -0.07, spread: 0.08, feet: { L: [P.G.hipX + 0.08, ANKLE_H + 0.08 * Math.max(0, st), 0.06 * st], R: [P.G.hipX + 0.08, ANKLE_H + 0.08 * Math.max(0, -st), -0.06 * st] } });
      P.torso(0.05, 0, -0.1 * Math.sin(w));
      P.arm('L', [0.52, 0.3 + 0.12 * Math.sin(w * 2), 0.1], P_OUT).arm('R', [0.52, 0.3 - 0.12 * Math.sin(w * 2), 0.1], P_OUT);
      P.head(0.08 * Math.cos(w * 1.5), 0.3 * Math.sin(w * 1.5), -0.2 * Math.cos(w));
      P.face('sleepy');
    } },

  // ── MONEY GRAB (money rain): jumps grabbing bills out of the air, ends hugging the cash.
  { id: 'scramble', label: 'Money Grab', dur: 2.4, mood: 'hype', special: true, cmds: ['grab', 'money', 'cash'],
    frame(P, t) {
      const n = Math.floor(t / 0.5), c = (t % 0.5) / 0.5, jumping = t < 2.0;
      const air = jumping ? arc(c, 0.1, 0.85) : 0, hug = ss(t, 1.95, 2.15);
      const side = n % 2 ? 'L' : 'R', other = n % 2 ? 'R' : 'L';
      P.lift = 0.2 * air;
      P.stand({ dy: -0.08 - 0.08 * (jumping ? hit(c, 0.85, 14) : 0), spread: 0.07, ry: 0.15 * (n % 2 ? 1 : -1) * air * (1 - hug) });
      P.torso(-0.08 * air + 0.1 * hug, 0.3 * hug * Math.sin(TAU * 1.5 * t), 0);
      const grab = [0.22 + 0.06 * Math.sin(n * 2.3), 0.98, 0.22];
      P.arm(side, L3(bez(A_CHEST, A_OUT, grab, air), [0.1, 0.3, 0.32], hug), L3([1, -0.6, -0.4], P_UP, air));
      P.arm(other, L3(A_CHEST, [0.1, 0.3, 0.32], hug), [1, -0.6, -0.4]);
      P.head(-0.45 * air * (1 - hug) + 0.1 * hug, 0, 0.1 * hug);
      P.squash(1 + 0.06 * air);
      P.face(hug > 0.5 ? 'smug' : 'laugh');
    } },

  // ── ROYAL WAVE (VIP): chest out, chin up, hand on the hip, slow lightbulb-twist wave to every side of town.
  { id: 'royalWave', label: 'Royal Wave', dur: 2.6, mood: 'hype', vip: true, cmds: ['royal', 'queen', 'king'],
    cues: [[0.05, (s) => notes(s, [523, 659, 784, 1047, 1319], 0.06, { type: 'sine', gain: 0.07, dur: 0.18, last: 0.5 })]],
    frame(P, t) {
      const sway = Math.sin(TAU * 0.45 * t), raise = ss(t, 0.05, 0.35);
      P.stand({ dy: -0.02, ry: 0.22 * sway, spread: 0.04 });
      P.torso(-0.1, 0.12 * sway, 0);
      P.arm('L', L3(A_SIDE, A_HIP, raise), P_HIP);
      P.arm('R', L3(A_SIDE, [0.34 + 0.03 * Math.sin(TAU * 2 * t), 0.74, 0.2], raise), [1, -0.4, -0.3]);
      P.handTwist('R', 0.7 * Math.sin(TAU * 2 * t) * raise);
      P.head(-0.15, 0.2 * sway, 0.05 * sway);
      P.squash(1.03);
      P.face('smug');
    } },

  // ── BOSS STRUT (VIP): shoulder-bouncing strut on the beat, points at the camera, adjusts the shades.
  { id: 'vipStrut', label: 'Boss Strut', dur: 2.6, mood: 'hype', vip: true, cmds: ['strut', 'boss', 'drip'],
    cues: [...Array.from({ length: 5 }, (_, i) => [0.05 + i * 0.3, (s) => tone(s, { type: 'sine', f0: 85, f1: 55, dur: 0.12, gain: 0.25 })]), [1.6, (s) => pop(s, 600)]],
    frame(P, t) {
      const strut = 1 - ss(t, 1.45, 1.6), b = TAU * 1.67 * t;
      const lL = Math.max(0, Math.sin(b)) * strut, lR = Math.max(0, -Math.sin(b)) * strut;
      const pt = win(t, 1.5, 1.65, 1.95, 2.05), shades = ss(t, 2.0, 2.15);
      P.stand({ dy: -0.05 - 0.04 * Math.abs(Math.cos(b)) * strut, ry: 0.15 * Math.sin(b) * strut, spread: 0.07,
        feet: { L: [P.G.hipX + 0.07, ANKLE_H + 0.12 * lL, 0.06 * lL], R: [P.G.hipX + 0.07, ANKLE_H + 0.12 * lR, 0.06 * lR] } });
      P.torso(-0.06 - 0.08 * pt, -0.12 * Math.sin(b) * strut, 0.1 * Math.sin(b) * strut);
      P.armFK('L', 0.4 * Math.sin(b) * strut, 0.15, -0.35);
      const swingR = [0.36, -0.1, 0.04 + 0.2 * Math.sin(b) * strut];               // cool low arm swing
      P.arm('R', L3(bez(swingR, [0.5, 0.3, 0.5], [0.22, 0.52, 0.62], pt + shades), [0.12, 0.82, 0.36], shades), L3(L3(P_OUT, [0.4, -1, -0.3], pt), [1, -0.3, -0.3], shades));
      if (pt > 0.5) P.point('R');
      P.head(0.12 * Math.abs(Math.sin(b)) * strut - 0.12 * pt, 0, 0.1 * shades);
      P.face(pt > 0.5 ? 'wink' : 'smug');
    } },

  // ── MAKE IT RAIN (VIP / "send money"): flicks bills off a stack, then throws the whole stack up.
  { id: 'moneyToss', label: 'Make It Rain', dur: 2.5, mood: 'hype', vip: true, cmds: ['rain', 'makeitrain', 'rich'],
    cues: [...Array.from({ length: 8 }, (_, i) => [0.1 + i * 0.19, (s) => noise(s, { dur: 0.035, gain: 0.14, freq: 4200, q: 2 })]), [1.75, (s) => whoosh(s, 0.2, 1600)]],
    frame(P, t) {
      const flicking = t < 1.65 ? 1 : 0, c = (t % 0.19) / 0.19;
      const fl = flicking * (c < 0.3 ? outCubic(c / 0.3) : 1 - sm((c - 0.3) / 0.7));
      const up = ss(t, 1.65, 1.85), air = arc(t, 1.7, 2.1);
      P.lift = 0.22 * air;
      P.stand({ dy: -0.06 - 0.03 * fl - 0.1 * hit(t, 2.1, 10), spread: 0.08 });
      P.torso(0.02 - 0.12 * up, -0.12 * fl * flicking, 0);
      P.arm('L', L3([0.14, 0.28, 0.34], [0.3, 0.98, 0.18], up), [1, -0.5, -0.4]);
      P.arm('R', L3(L3([0.0, 0.3, 0.34], [0.36, 0.46, 0.5], fl), [0.3, 0.98, 0.18], up), [1, -0.5, -0.4]);
      P.head(-0.08 - 0.3 * up, -0.15 * fl, 0);
      P.squash(1 + 0.06 * air - 0.1 * hit(t, 2.1, 10));
      P.face(t < 1.65 ? 'grin' : 'laugh');
    } },
];

const BY_ID = new Map(DEFS.map((d) => [d.id, d]));
/** the public list (contract): { id, label, dur, mood } + flags vip / special and the chat commands */
export const EMOTES = DEFS.map(({ id, label, dur, mood, vip = false, special = false, cmds = [] }) => ({ id, label, dur, mood, vip, special, cmds: cmds.map((c) => '!' + c) }));
export function emoteInfo(id) { return EMOTES.find((e) => e.id === id) || null; }
/** a few commands for the on-screen help */
export const EMOTE_HELP = ['!dance', '!robot', '!worm', '!huss', '!chicken', '!flex'];

/** a random emote id for a mood ('hype' | 'happy' | 'sad' | 'silly' | 'vip'); no mood → any upbeat everyday emote */
export function randomEmote(mood) {
  let pool;
  if (mood === 'vip') pool = DEFS.filter((d) => d.vip);
  else if (mood) pool = DEFS.filter((d) => d.mood === mood && !d.special && !d.vip);
  else pool = DEFS.filter((d) => d.mood !== 'sad' && !d.special && !d.vip);
  if (!pool.length) pool = DEFS.filter((d) => !d.special && !d.vip && d.mood !== 'sad');
  return pick(pool).id;
}

// ── chat commands: "!robot", "!dance", "! worm please" … (first word only, case-insensitive) ──
const DANCES = ['huss', 'robot', 'spin', 'chicken', 'sprinkler', 'glide', 'jacks', 'headbang', 'worm', 'flex'];
const CMD = new Map();
for (const d of DEFS) for (const c of d.cmds || []) CMD.set(c, d.id);
for (const c of ['dance', 'emote', 'boogie', 'groove', 'party']) CMD.set(c, '*dance');
/** "!robot" → 'robot', "!dance" → a random dance, anything else → null */
export function chatEmoteCommand(text) {
  const m = /^\s*!\s*([a-z0-9]+)/i.exec(String(text || ''));
  if (!m) return null;
  const id = CMD.get(m[1].toLowerCase());
  if (!id) return null;
  return id === '*dance' ? pick(DANCES) : id;
}

// ═════════════════════════════════════════ props: crown, rose, sparkle trail ═══════════════════════════════════════
let _crownGeo = null, _crownMat = null, _gemMat = null, _gemGeo = null;
function crownMesh() {
  if (!_crownGeo) {
    // a chunky toy crown: band + 5 points, gold; little red gems (shared geometry/materials)
    const parts = [];
    const band = new THREE.CylinderGeometry(0.2, 0.19, 0.1, 12, 1, true); parts.push(band);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const g = new THREE.ConeGeometry(0.055, 0.15, 4); g.translate(Math.sin(a) * 0.185, 0.12, Math.cos(a) * 0.185); parts.push(g);
      const b = new THREE.SphereGeometry(0.028, 6, 4); b.translate(Math.sin(a) * 0.185, 0.205, Math.cos(a) * 0.185); parts.push(b);
    }
    _crownGeo = mergeSimple(parts);
    _crownMat = new THREE.MeshStandardMaterial({ color: '#ffcf3a', metalness: 0.55, roughness: 0.3, emissive: '#6b4300', emissiveIntensity: 0.6, side: THREE.DoubleSide });
    _gemGeo = new THREE.SphereGeometry(0.03, 6, 4); _gemMat = new THREE.MeshStandardMaterial({ color: '#ff2d55', emissive: '#7a0016', emissiveIntensity: 0.8, roughness: 0.25 });
  }
  const g = new THREE.Group(); g.name = 'emoteCrown';
  const c = new THREE.Mesh(_crownGeo, _crownMat); c.castShadow = true; g.add(c);
  for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.9; const m = new THREE.Mesh(_gemGeo, _gemMat); m.position.set(Math.sin(a) * 0.2, 0.0, Math.cos(a) * 0.2); g.add(m); }
  g.rotation.z = -0.12;
  return g;
}
/** merge plain BufferGeometries (position/normal/uv) without the addons import */
function mergeSimple(geos) {
  const list = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.computeBoundingSphere();
  return m;
}
/** top of the head (head-local y, unscaled) — measured once per character from its visible head meshes */
function headTop(ch) {
  if (ch._emoteHeadTop) return ch._emoteHeadTop;
  const J = ch.joints; ch.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(J.head.matrixWorld).invert();
  const box = new THREE.Box3(), bb = new THREE.Box3();
  J.head.traverse((o) => {
    if (!o.isMesh || o.name === 'face' || !o.geometry) return;
    for (let p = o; p && p !== J.head; p = p.parent) if (!p.visible || p.name === 'emoteCrown') return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    bb.copy(o.geometry.boundingBox).applyMatrix4(_m.multiplyMatrices(inv, o.matrixWorld));
    box.union(bb);
  });
  ch._emoteHeadTop = box.isEmpty() ? 0.62 : Math.min(1.0, box.max.y);
  return ch._emoteHeadTop;
}
/** put a crown on (or take it off) a character; a top hat is hidden while crowned */
export function setCrown(target, on = true) {
  const ch = charOf(target); if (!ch || ch.kind !== 'human') return;
  const J = ch.joints;
  if (on) {
    if (ch._emoteCrown) return;
    // hide a top hat (VIP outfit) so the crown sits on the hair
    ch._emoteHadTopHat = (ch.spec.accessories || []).includes('topHat');
    if (ch._emoteHadTopHat) ch.setAccessory('topHat', false);
    ch._emoteHeadTop = null;
    const top = headTop(ch);
    const c = crownMesh(); c.position.set(0.02, top - 0.035, -0.01);
    J.head.add(c); ch._emoteCrown = c;
  } else if (ch._emoteCrown) {
    ch._emoteCrown.removeFromParent(); ch._emoteCrown = null;
    if (ch._emoteHadTopHat) ch.setAccessory('topHat', true);
  }
}

let _roseGeo = null;
function roseMesh() {
  if (!_roseGeo) {
    _roseGeo = {
      stem: new THREE.CylinderGeometry(0.012, 0.012, 0.3, 5), bloom: new THREE.DodecahedronGeometry(0.06, 0), leaf: new THREE.SphereGeometry(0.035, 5, 3),
      stemM: new THREE.MeshStandardMaterial({ color: '#2f8f3a', roughness: 0.6 }), bloomM: new THREE.MeshStandardMaterial({ color: '#e8163c', roughness: 0.45, emissive: '#4a0010', emissiveIntensity: 0.5 }),
    };
  }
  const g = new THREE.Group(); g.name = 'emoteRose';
  const s = new THREE.Mesh(_roseGeo.stem, _roseGeo.stemM); s.position.y = 0.06; g.add(s);
  const b = new THREE.Mesh(_roseGeo.bloom, _roseGeo.bloomM); b.position.y = 0.23; b.scale.set(1, 1.15, 1); g.add(b);
  const l = new THREE.Mesh(_roseGeo.leaf, _roseGeo.stemM); l.position.set(0.03, 0.1, 0); l.scale.set(1.4, 0.4, 0.8); g.add(l);
  g.rotation.x = -0.5;   // tipped forward so the bloom points out of the fist toward the face / camera
  return g;
}

// Gold sparkle trail: ONE InstancedMesh per scene, hard-capped, shared by every VIP emote.
const SPARK_MAX = 240;
let SP = null;
function sparkSystem(scene) {
  if (SP && SP.scene === scene) return SP;
  if (SP) { SP.mesh.removeFromParent(); SP.mesh.geometry.dispose(); SP.mesh.material.dispose(); }
  const geo = new THREE.OctahedronGeometry(1, 0);
  const mat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const mesh = new THREE.InstancedMesh(geo, mat, SPARK_MAX);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.setColorAt(0, new THREE.Color('#ffd23f'));
  mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = 5; mesh.name = 'emoteSparkles';
  scene.add(mesh);
  const P = Array.from({ length: SPARK_MAX }, () => ({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 0, r: 0, c: 0 }));
  SP = { scene, mesh, P, next: 0, col: [new THREE.Color('#ffd23f'), new THREE.Color('#fff6c8'), new THREE.Color('#ffb02e')] };
  return SP;
}
function emitSpark(scene, pos, n = 1) {
  const S = sparkSystem(scene);
  for (let i = 0; i < n; i++) {
    const p = S.P[S.next]; S.next = (S.next + 1) % SPARK_MAX;
    p.life = p.max = 0.55 + Math.random() * 0.45;
    p.p.copy(pos).add(_v1.set((Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18, (Math.random() - 0.5) * 0.18));
    p.v.set((Math.random() - 0.5) * 0.5, 0.5 + Math.random() * 0.7, (Math.random() - 0.5) * 0.5);
    p.s = 0.035 + Math.random() * 0.045; p.r = Math.random() * TAU; p.c = Math.floor(Math.random() * 3);
  }
}
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _ss = new THREE.Vector3();
function updateSparks(dt) {
  if (!SP) return;
  let n = 0;
  for (const p of SP.P) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) continue;
    p.v.y -= 0.6 * dt; p.p.addScaledVector(p.v, dt); p.r += dt * 6;
    const k = p.life / p.max, s = p.s * Math.sin(PI * Math.min(1, k * 1.3));
    _sq.setFromAxisAngle(Y_AXIS, p.r);
    _sm.compose(p.p, _sq, _ss.set(s, s * 1.8, s));
    SP.mesh.setMatrixAt(n, _sm); SP.mesh.setColorAt(n, SP.col[p.c]);
    n++;
  }
  SP.mesh.count = n;
  SP.mesh.instanceMatrix.needsUpdate = true;
  if (SP.mesh.instanceColor) SP.mesh.instanceColor.needsUpdate = true;
}

// ═════════════════════════════════════════ playback ═══════════════════════════════════════════════════════════════════
const handles = new Set();
const current = new WeakMap();           // target (Actor or character) → its active handle
const isActor = (o) => !!o && typeof o.update === 'function' && 'ch' in o && !o.joints;
function charOf(target) { if (!target) return null; if (target.joints) return target; return target.ch || null; }

/**
 * Play an emote on a character (Actor or raw character). Returns a handle { id, stop(), done, active }.
 * Never throws: an unknown id falls back to a random upbeat emote.
 */
export function playEmote(target, id, { loops = 1, speed = 1, onDone = null, sfx = true, delay = 0, intensity = 1, vip = undefined, keepCrown = false, mobile = false } = {}) {
  const def = BY_ID.get(id) || BY_ID.get(randomEmote());
  let resolveDone; const done = new Promise((r) => (resolveDone = r));
  const prev = current.get(target);
  const h = {
    id: def.id, def, target, loops: Math.max(1, loops | 0 || 1), speed: Math.max(0.2, speed || 1), sfx, delay: Math.max(0, delay), intensity,
    vip: vip ?? !!def.vip, keepCrown, mobile, onDone, resolveDone, done,
    el: 0, real: 0, out: -1, started: false, finished: false, waitT: 0,
    base: new Float32Array(NJ * 7), from: null, lastOut: new Float32Array(NJ * 7), haveLast: false,
    rootBase: null, rootLast: null, scale0: null, expr0: null, exprLast: null, prop: null, lastT: -1,
    stop(fast = false) { if (h.finished) return; if (!h.started) { finish(h); return; } if (h.out < 0) h.out = 0; if (fast) h.out = 1e9; },
    get active() { return !h.finished; },
  };
  if (prev && !prev.finished) {
    // cross-fade: freeze the previous emote's last output as the starting pose of this one
    if (prev.started && prev.haveLast) h.from = Float32Array.from(prev.lastOut);
    prev.handedOver = true; finish(prev, true);
  }
  current.set(target, h);
  handles.add(h);
  return h;
}
/** stop whatever the character is emoting (smooth fade unless fast) */
export function stopEmote(target, fast = false) { const h = current.get(target); if (h) h.stop(fast); }
export function isEmoting(target) { const h = current.get(target); return !!h && !h.finished; }

/**
 * The same emote across a crowd, staggered by screen position (left → right) — the TOWN WAVE.
 *   playCrowd(actors, 'wave', { stagger: 0.09 /* s per metre *\/, sfx:false })
 * id may also be a function (actor, i) → id for mixed crowds. Returns the handles.
 */
export function playCrowd(targets, id, { stagger = 0.1, jitter = 0, ...opts } = {}) {
  const list = targets.filter(Boolean).map((a) => ({ a, x: (a.pos ? a.pos.x : (charOf(a)?.root.position.x || 0)) }));
  if (!list.length) return [];
  const minX = Math.min(...list.map((o) => o.x));
  return list.map(({ a, x }, i) => playEmote(a, typeof id === 'function' ? id(a, i) : id, { sfx: false, ...opts, delay: (opts.delay || 0) + (x - minX) * stagger + Math.random() * jitter }));
}

function finish(h, handedOver = false) {
  if (h.finished) return;
  h.finished = true; handles.delete(h);
  const ch = charOf(h.target);
  if (ch && h.started && !handedOver) restore(h, ch);
  if (ch && h.prop) { h.prop.removeFromParent(); h.prop = null; }
  if (ch && h.vip && !h.keepCrown) setCrown(ch, false);
  if (current.get(h.target) === h) current.delete(h.target);
  try { h.onDone && h.onDone(h); } catch (e) { console.error('[emotes] onDone failed', e); }
  h.resolveDone(h);
}
/** put a raw (non-Actor) character back the way it was before the emote */
function restore(h, ch) {
  if (h.scale0) ch.body.scale.copy(h.scale0);
  if (isActor(h.target)) return;                 // an Actor re-poses itself next frame
  if (h.haveLast && sameAsLast(h, ch)) writeJoints(ch, h.base);
  if (h.rootBase && h.rootLast && ch.root.position.equals(h.rootLast.p)) { ch.root.position.copy(h.rootBase.p); ch.root.rotation.copy(h.rootBase.r); }
  if (h.expr0 && ch.expression === h.exprLast) ch.face(h.expr0, 0);
}

function readJoints(ch, out) {
  const J = ch.joints;
  for (let i = 0; i < NJ; i++) { const o = J[JOINTS[i]]; if (!o) continue; const k = i * 7; o.quaternion.toArray(out, k); out[k + 4] = o.position.x; out[k + 5] = o.position.y; out[k + 6] = o.position.z; }
}
function writeJoints(ch, src) {
  const J = ch.joints;
  for (let i = 0; i < NJ; i++) { const o = J[JOINTS[i]]; if (!o) continue; const k = i * 7; o.quaternion.fromArray(src, k); o.position.set(src[k + 4], src[k + 5], src[k + 6]); }
}
function sameAsLast(h, ch) {
  const J = ch.joints, L = h.lastOut;
  for (const i of [0, 3, 9]) { const o = J[JOINTS[i]], k = i * 7; if (Math.abs(o.quaternion.x - L[k]) > 1e-6 || Math.abs(o.quaternion.w - L[k + 3]) > 1e-6 || Math.abs(o.position.y - L[k + 5]) > 1e-6) return false; }
  return true;
}

const BLEND_IN = 0.18, BLEND_OUT = 0.24;
const MAX_JOINT_SPEED = 26;   // rad/s cap on any joint of the emote pose (about 0.43 rad per 60 fps frame)
const _emo = new Float32Array(NJ * 7);
const _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
let _lastTime = null, _clock = 0, _warned = 0;

/** per frame, after the actors were posed. dt in seconds; time = any monotonic clock (used to skip double calls). */
export function updateEmotes(dt, time) {
  if (time !== undefined && time === _lastTime) return;
  _lastTime = time; _clock += dt;
  for (const h of [...handles]) {
    try { step(h, dt); } catch (e) { if (_warned++ < 5) console.error('[emotes] emote failed', h.id, e); finish(h); }
  }
  updateSparks(dt);
}

function step(h, dt) {
  const ch = charOf(h.target);
  if (h.target && h.target.dead) return finish(h);
  if (!ch) { h.waitT += dt; if (h.waitT > 4) finish(h); return; }          // Actor still building: wait a little
  if (ch.kind !== 'human') return finish(h);
  if (h.delay > 0) { h.delay -= dt; return; }
  const actor = isActor(h.target) ? h.target : null;
  if (!h.started) {
    h.started = true;
    h.scale0 = ch.body.scale.clone();
    h.expr0 = ch.expression;
    if (h.vip) setCrown(ch, true);
    if (h.def.rose) { h.prop = roseMesh(); ch.joints.handR.add(h.prop); h.prop.position.set(0, -0.02, 0.05); }
  }
  // a walk (or being launched) ends the emote unless it is "mobile"
  if (actor && h.out < 0 && !h.mobile && (actor.path || (actor.motion && actor.action === 'fly'))) h.out = 0;
  if (actor && actor.ch !== h.boundCh) { h.boundCh = actor.ch; h.scale0 = ch.body.scale.clone(); if (h.vip) setCrown(ch, true); if (h.prop) { ch.joints.handR.add(h.prop); } }

  // ── clocks ──
  h.real += dt;
  const total = h.def.dur * h.loops;
  if (h.out < 0) { h.el += dt * h.speed; if (h.el >= total) { h.el = total; h.out = 0; } }
  else h.out += dt;
  if (h.out >= BLEND_OUT) return finish(h);
  const el = Math.min(h.el, total - 1e-4);
  const k = Math.floor(el / h.def.dur), t = el - k * h.def.dur;
  let w = Math.min(1, h.real / BLEND_IN);
  if (h.out >= 0) w = Math.min(w, 1 - h.out / BLEND_OUT);
  w = sm(w);

  // ── base pose this frame (what the Actor / owner set), or the stored one for a raw character we already moved ──
  if (actor || !h.haveLast || !sameAsLast(h, ch)) readJoints(ch, h.base);
  const root = ch.root;
  if (actor || !h.rootLast || !root.position.equals(h.rootLast.p)) h.rootBase = { p: root.position.clone(), r: root.rotation.clone() };

  // ── emote pose ──
  const P = R.bind(ch, h.intensity);
  P.base('idle', el, {});
  h.def.frame(P, t, k);
  readJoints(ch, _emo);
  // angular speed limit per joint: a limb whose IK target swings past the shoulder (or a hard "snap" key) can
  // otherwise turn 1-2 rad in one frame and read as a glitch. Capping it turns that into a 2-4 frame whip.
  if (h.emoPrev) {
    const maxStep = MAX_JOINT_SPEED * Math.min(dt * h.speed, 0.05);
    for (let i = 0; i < NJ; i++) {
      const q = i * 7; _qa.fromArray(h.emoPrev, q); _qb.fromArray(_emo, q);
      if (_qa.angleTo(_qb) > maxStep) { _qa.rotateTowards(_qb, maxStep); _qa.toArray(_emo, q); }
    }
  } else h.emoPrev = new Float32Array(NJ * 7);
  h.emoPrev.set(_emo);

  // ── blend base (or the previous emote's last pose) → emote ──
  const src = h.from && h.real < BLEND_IN ? h.from : h.base;
  const J = ch.joints;
  for (let i = 0; i < NJ; i++) {
    const o = J[JOINTS[i]]; if (!o) continue; const q = i * 7;
    _qa.fromArray(src, q); _qb.fromArray(_emo, q);
    o.quaternion.slerpQuaternions(_qa, _qb, w);
    o.position.set(lerp(src[q + 4], _emo[q + 4], w), lerp(src[q + 5], _emo[q + 5], w), lerp(src[q + 6], _emo[q + 6], w));
  }
  // fingers: show the pointing finger only while the emote asks for it
  if (ch._fingers) for (const sd of ['L', 'R']) {
    const on = !!(P.finger && P.finger.includes(sd) && w > 0.5);
    if (on || h.fingerOn) { ch._fingers[sd].scale.setScalar(on ? 1 : 1e-5); ch._fingers[sd].visible = on; }
  }
  h.fingerOn = !!P.finger && w > 0.5;

  // ── root offsets (hops, spins, slides, tilts) on top of the base root ──
  const sc = ch.spec.scale || 1, I = h.intensity;
  const rb = h.rootBase;
  const yaw0 = rb.r.y;
  const dxw = P.dx * sc * w * I, dzw = P.dz * sc * w * I;
  root.position.set(rb.p.x + dxw * Math.cos(yaw0) + dzw * Math.sin(yaw0), rb.p.y + P.lift * sc * w * I, rb.p.z - dxw * Math.sin(yaw0) + dzw * Math.cos(yaw0));
  root.rotation.copy(rb.r);
  root.rotation.x += P.pitch * w; root.rotation.y += P.yaw * w; root.rotation.z += P.roll * w;
  if (!h.rootLast) h.rootLast = { p: new THREE.Vector3() };
  h.rootLast.p.copy(root.position);
  // ── squash & stretch (about the feet) ──
  const s0 = h.scale0;
  ch.body.scale.set(s0.x * lerp(1, P.sqx, w * I), s0.y * lerp(1, P.sqy, w * I), s0.z * lerp(1, P.sqz, w * I));
  // ── face ──
  if (P.expr && w > 0.35) { ch.face(P.expr, _clock); h.exprLast = ch.expression; }

  readJoints(ch, h.lastOut); h.haveLast = true;

  // ── sound cues (once per loop, when the emote clock passes them) ──
  // (config sound.emoteSfx: the dance moves are silent by default — the streamer asked for calmer sound)
  if (h.sfx && SOUND && h.def.cues && h.out < 0 && SOUND.S?.emoteSfx === true) {
    const prev = h.lastT;
    for (const [ct, fn] of h.def.cues) {
      if ((prev < ct && t >= ct) || (t < prev && (ct > prev || ct <= t))) { try { fn(SOUND); } catch { /* audio not ready */ } }
    }
  }
  h.lastT = t;
  // ── VIP sparkle trail from both hands and the crown ──
  if (h.vip && w > 0.3 && root.parent) {
    const scene = sceneOf(root);
    h.sparkAcc = (h.sparkAcc || 0) + dt * 46;
    while (h.sparkAcc >= 1) {
      h.sparkAcc -= 1;
      const src2 = [J.handL, J.handR, ch._emoteCrown || J.head][Math.floor(Math.random() * 3)];
      emitSpark(scene, src2.getWorldPosition(_v1), 1);
    }
  }
}
function sceneOf(o) { while (o.parent) o = o.parent; return o; }

// test/dev helper: every emote id
export const EMOTE_IDS = DEFS.map((d) => d.id);

// TOWN: the 3D "life" bits around the gate that the verdict flow needs (Builder 3D, lean scope).
//
//   JAIL        a cartoon jail at the back of the town (config town.jail). jail() scoops a person in with a giant net
//               (or drops a fresh inmate in), they stand behind bars with a little name plate. Capped: the oldest
//               inmate is released with a "TIME SERVED" hop. bail(key) / jailbreak() bend the door open and let them out.
//   SIGNS       addCitizenSign(actor, role): a chunky wooden role sign pops up above an accepted citizen. Default mode
//               'arrive': it shows for town.signs.seconds when they arrive, then folds away (fewer little names on
//               screen); flashSign(actor) pops it up again.
//   LAUNCHER    trampoline(actor): DENIED = shot out by a machine. A giant spring pad pops out of the road (or a
//               cartoon cannon rolls in), BOING, they spin up into the sky and vanish with a "ding" star.
//   KO          ko(actor): cartoon mallet / anvil BONK, dizzy stars, they keel over and float up as a little ghost with
//               a halo ("REST IN PIXELS"). Family-safe, no gore.
//   FANFARE     gateFanfare(kind): bulbs round the gate arch, two waving tower flags and bunting. accept = green/gold
//               chase + flags flap + confetti, deny = red blink, jail = red/blue siren.
//   DESK+STAMP  a chunky 3D desk in front of Gus; stamp3d(kind, { gatekeeper }) = Gus lifts the big rubber stamp and
//               SLAMS it on the form (ink mark, dust, papers jump, camera kick) — in sync with the DOM card stamp.
//   CAMERA KICK cameraKick(strength) and every window 'itt:kick' event → short shake + punch-in; call
//               applyCamera(camera) once per frame AFTER the camera was placed.
//
// Everything is built from cheap primitives + canvas textures, made once and reused/disposed; particles go through
// the shared vfx.js Particles pools (hard caps). Nothing here invents events: the game calls it.
//
// Ownership: an actor handed to jail() belongs to the Town once the promise resolves (the game must drop it from its
// own maps WITHOUT disposing it). bail() / jailbreak() hand the freed actors back. trampoline() / ko() leave the actor
// hidden (actor.gone = true): the game disposes it afterwards.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Actor } from './actors.js';
import { viewerSpec } from './avatar.js';
import { GATE_Z, GATE_HALF, JUDGE, GUS_POS as W_GUS_POS, GUS_YAW as W_GUS_YAW } from './world.js';
import { Particles, makeLabelSprite, starSprite } from './vfx.js';
import { GiftSfx } from './sfx.js';
import { stopEmote } from './emotes.js';

const TAU = Math.PI * 2;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
export const easeOutBack = (u) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
export const easeOutCubic = (u) => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
export const easeInQuad = (u) => u * u;
export const rand = (a, b) => a + Math.random() * (b - a);
export const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const TITLE_FONT = '"ITT Luckiest", "Luckiest Guy", Impact, sans-serif';

// the gate guard's spot (gifts.js GUARD_POS / GUARD_YAW) — the desk stands in front of him by default
const GUS_POS = W_GUS_POS.clone(), GUS_YAW = W_GUS_YAW;

/** per-frame tweens on the game clock (so slow-mo / freeze also pause these) */
export class Tweens {
  constructor() { this.list = []; }
  tween(dur, step) {
    return new Promise((res) => {
      let t = 0;
      this.list.push((dt) => {
        t += dt; const u = dur <= 0 ? 1 : Math.min(1, t / dur);
        try { step(u, dt); } catch (e) { console.error('[town] tween failed', e); res(); return true; }
        if (u >= 1) { res(); return true; }
        return false;
      });
    });
  }
  wait(s) { return this.tween(s, () => {}); }
  update(dt) { const run = this.list; this.list = []; const keep = run.filter((f) => !f(dt)); this.list = keep.concat(this.list); }
  clear() { this.list = []; }
  get size() { return this.list.length; }
}

// ───────────────────────────────────────── canvas helpers ─────────────────────────────────────────────────────────
function cnv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texOf(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
/** a chunky painted board: rounded rect, thick border, bold outlined text that fits. Returns { tex, aspect }. */
export function boardTexture(text, { bg = '#ffd23f', fg = '#2a160a', border = '#2a160a', h = 150, maxW = 900, font = TITLE_FONT, stroke = null, pad = 34 } = {}) {
  const [, mg] = cnv(4, 4); mg.font = `${h * 0.62}px ${font}`;
  const w = Math.max(h * 1.4, Math.min(maxW, Math.ceil(mg.measureText(text).width + pad * 2)));
  const [c, g] = cnv(w, h);
  g.fillStyle = border; g.beginPath(); g.roundRect(0, 0, w, h, h * 0.2); g.fill();
  g.fillStyle = bg; g.beginPath(); g.roundRect(9, 9, w - 18, h - 18, h * 0.15); g.fill();
  g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.roundRect(16, 14, w - 32, h * 0.28, h * 0.1); g.fill();
  let fs = h * 0.62; g.font = `${fs}px ${font}`;
  while (g.measureText(text).width > w - pad * 1.4 && fs > 18) { fs -= 3; g.font = `${fs}px ${font}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (stroke) { g.lineWidth = fs * 0.18; g.strokeStyle = stroke; g.strokeText(text, w / 2, h * 0.56); }
  g.fillStyle = fg; g.fillText(text, w / 2, h * 0.56);
  return { tex: texOf(c), aspect: w / h };
}
const _sr = new THREE.Vector3(), _sc = new THREE.Vector3(), _sp = new THREE.Vector3(), _se = new THREE.Vector3();
const SIGN_COLORS = ['#ffd23f', '#3ee0c8', '#ff7ad9', '#7ee05a', '#5ab8ff', '#ffa24a', '#c49bff'];
function hashStr(s = '') { let h = 2166136261; for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/** a world point at screen NDC (nx, ny) `dist` metres in front of the camera (so a launch always ends in frame) */
export function screenPoint(camera, nx, ny, dist) {
  const p = V(nx, ny, 0.5).unproject(camera).sub(camera.position).normalize();
  return camera.position.clone().addScaledVector(p, dist);
}
/** stand an actor at a world point (y → lift; feet on the ground plane) */
export function placeActor(a, p) { a.pos.x = p.x; a.pos.z = p.z; a.pos.y = 0; a.lift = p.y; }
export function hideActor(a) { if (!a) return; a.gone = true; a.path = null; if (a.ch) a.ch.root.visible = false; }
const disposeTree = (o) => { o.traverse((x) => { if (x.geometry && !x.geometry.userData.shared) x.geometry.dispose(); if (x.material && !x.material.userData?.shared) { if (x.material.map && !x.material.map.userData?.shared) x.material.map.dispose(); x.material.dispose(); } }); o.removeFromParent(); };

const STAMP_KINDS = {
  approved: ['ACCEPTED', '#1fae4b'], accepted: ['ACCEPTED', '#1fae4b'], accept: ['ACCEPTED', '#1fae4b'],
  denied: ['DENIED', '#e12b2b'], deny: ['DENIED', '#e12b2b'],
  jailed: ['JAIL', '#2457d6'], jail: ['JAIL', '#2457d6'],
  ko: ['K.O.', '#8a2be2'], vip: ['VIP', '#d99a00'], nuked: ['NUKED', '#ff5a00'], bailed: ['BAILED', '#1fae4b'],
};

export class Town {
  /**
   * @param scene  THREE.Scene (world.scene)
   * @param world  buildWorld() api (doors, update…) — read only
   * @param cfg    overlay config (uses cfg.town, cfg.graphics.fxScale)
   * @param opts   { camera, fx (shared vfx Particles), sound (audio.js Sound) } — all optional; without fx the Town makes
   *               its own Particles (needs camera)
   */
  constructor(scene, world, cfg = {}, opts = {}) {
    this.scene = scene; this.world = world; this.cfg = cfg;
    const T = cfg.town || {};
    this.T = {
      jail: { enabled: true, x: -5.6, z: -11.2, y: 1.35, yaw: 0.35, cap: 6, label: 'TOWN JAIL', ...(T.jail || {}) },
      signs: { mode: 'arrive', seconds: 6, max: 10, ...(T.signs || {}) },
      launcher: T.launcher || 'auto',
      desk: { enabled: true, ...(T.desk || {}) },
      fanfare: { bulbs: true, flags: true, bunting: true, ...(T.fanfare || {}) },
      kick: Number.isFinite(+T.kick) ? +T.kick : 1,
    };
    this.camera = opts.camera || null;
    this.safeRight = Number.isFinite(+cfg.hud?.safeRight) ? +cfg.hud.safeRight : 140;   // px of the 1080 stage
    this.sound = opts.sound || null;
    this.sfx = opts.sound ? new GiftSfx(opts.sound) : null;
    this.ownFx = !opts.fx;
    this.fx = opts.fx || (opts.camera ? new Particles(scene, opts.camera) : null);
    if (this.fx && this.ownFx) this.fx.scale = (cfg.graphics && cfg.graphics.fxScale) || 1;
    this.tw = new Tweens();
    this.time = 0;
    this.signs = new Map();          // actor → sign record
    this.inmates = [];               // { key, name, role, actor, slot, plate, since }
    this.loose = new Set();          // town-owned actors walking about (time served)
    this.trauma = 0; this.punch = 0;
    this.fan = { mode: 'idle', until: 0, flagAmp: 0.05 };
    this.onTimeServed = null;        // optional hook ({key,name,role,actor}) → the game takes the actor (else it walks off)
    this.buildFanfare();
    if (this.T.jail.enabled !== false) this.buildJail();
    if (this.T.desk.enabled !== false) this.placeDesk();
    this._onKick = (e) => this.cameraKick(Number(e?.detail?.strength) || 0.5);
    if (typeof window !== 'undefined') window.addEventListener('itt:kick', this._onKick);
  }

  // ═══════════════════════════════════════ helpers ═══════════════════════════════════════════════════════════════
  play(name, ...a) { try { if (this.sound && typeof this.sound[name] === 'function') this.sound[name](...a); else if (this.sfx && typeof this.sfx[name] === 'function') this.sfx[name](...a); } catch { /* audio is optional */ } }
  tween(d, f) { return this.tw.tween(d, f); }
  wait(s) { return this.tw.wait(s); }
  dust(p, n = 8, o) { if (this.fx) this.fx.dust(p, n, o); }
  label(text, at, { color = '#ffffff', stroke = '#2a160a', h = 0.7, dur = 1.1, rise = 0.8 } = {}) {
    const s = makeLabelSprite(text, { worldH: h, color, stroke, h: 140 });
    s.position.copy(at); this.scene.add(s);
    const y0 = at.y;
    this.tween(dur, (u) => {
      const k = u < 0.2 ? easeOutBack(u / 0.2) : u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1;
      s.scale.set(h * s.userData.aspect * Math.max(0.001, k), h * Math.max(0.001, k), 1);
      s.position.y = y0 + rise * u;
    }).then(() => { s.material.map.dispose(); s.material.dispose(); s.removeFromParent(); });
    return s;
  }
  /** a twinkly "ding" star where something vanished */
  ding(at, size = 1.2) {
    const s = starSprite('#fff3a0', size); s.position.copy(at); this.scene.add(s);
    this.play('ding');
    this.tween(0.6, (u) => { const k = Math.sin(Math.PI * u); s.scale.setScalar(size * Math.max(0.001, k) * (1 + 0.3 * u)); s.material.rotation = u * 3; })
      .then(() => { s.material.dispose(); s.removeFromParent(); });
    if (this.fx) this.fx.sparkleBurst(at, 10, { color: '#fff4b0', speed: 2.5, size: 0.9 });
  }
  camPos() { return this.camera ? this.camera.position : V(0, 10, 10); }

  // ═══════════════════════════════════════ frame ═════════════════════════════════════════════════════════════════
  update(dt, time) {
    this.time = time ?? (this.time + dt);
    const t = this.time;
    this.tw.update(dt);
    if (this.fx && this.ownFx) this.fx.update(dt);
    const cam = this.camPos();
    for (const m of this.inmates) if (m.actor && !m.actor.dead && m.owned) m.actor.update(dt, cam);
    for (const a of this.loose) { if (a.dead) this.loose.delete(a); else a.update(dt, cam); }
    this.updateInmates(dt);
    this.updateSigns(dt, cam);
    this.updateFanfare(dt, t);
    if (this.desk) this.desk.userData.tick?.(dt, t);
    this.trauma = Math.max(0, this.trauma - dt * 1.6);
    this.punch *= Math.exp(-dt * 6);
  }

  // ═══════════════════════════════════════ camera kick ═══════════════════════════════════════════════════════════
  cameraKick(strength = 0.5) {
    const k = clamp(strength, 0, 2) * this.T.kick;
    this.trauma = Math.min(1.1, this.trauma + 0.55 * k);
    this.punch = Math.min(1.2, this.punch + 0.6 * k);
  }
  /** call once per frame after the base camera placement (main.js) */
  applyCamera(camera) {
    if (this.trauma < 0.002 && this.punch < 0.002) return;
    const s = this.trauma * this.trauma, t = this.time;
    const n = (f, o) => Math.sin(t * f + o) * 0.6 + Math.sin(t * f * 2.3 + o * 1.7) * 0.4;
    camera.translateZ(-this.punch * 0.9);
    camera.position.x += n(43, 1) * 0.28 * s; camera.position.y += n(47, 2) * 0.22 * s;
    camera.rotateZ(n(31, 3) * 0.03 * s);
  }

  // ═══════════════════════════════════════ gate fanfare ══════════════════════════════════════════════════════════
  buildFanfare() {
    const F = this.T.fanfare, g = new THREE.Group(); g.name = 'TownFanfare'; this.scene.add(g); this.fanGroup = g;
    const front = GATE_Z + 0.78;                 // just in front of the tower faces
    // ── bulbs round the arch sign + down the door posts
    if (F.bulbs !== false) {
      const pts = [];
      // (the light arch: bulbs along the crossbar and up both slim posts)
      for (let i = 0; i < 11; i++) { const x = -2.1 + i * 4.2 / 10; pts.push(V(x, 5.3, GATE_Z + 0.68)); }
      for (let i = 0; i < 9; i++) { const y = 0.6 + i * 0.55; pts.push(V(-2.35, y, GATE_Z + 0.68), V(2.35, y, GATE_Z + 0.68)); }
      const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.085, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), pts.length);
      const M4 = new THREE.Matrix4();
      pts.forEach((p, i) => { m.setMatrixAt(i, M4.makeTranslation(p.x, p.y, p.z)); m.setColorAt(i, new THREE.Color('#fff2c0')); });
      m.frustumCulled = false; g.add(m); this.bulbs = { mesh: m, pts, c: new THREE.Color() };
    }
    // ── flags on the two tower spikes
    if (F.flags !== false) {
      this.flags = ['#2fd16a', '#ff4fa3'].map((col, i) => {
        const [c, gg] = cnv(256, 160);
        gg.fillStyle = col; gg.fillRect(0, 0, 256, 160);
        gg.fillStyle = 'rgba(255,255,255,.9)'; gg.fillRect(0, 128, 256, 16);
        gg.fillStyle = '#ffd23f'; gg.strokeStyle = '#2a160a'; gg.lineWidth = 8; gg.beginPath();
        for (let k = 0; k < 10; k++) { const r = k % 2 ? 22 : 52, a = -Math.PI / 2 + k * Math.PI / 5; gg[k ? 'lineTo' : 'moveTo'](128 + Math.cos(a) * r, 70 + Math.sin(a) * r); }
        gg.closePath(); gg.stroke(); gg.fill();
        const geo = new THREE.PlaneGeometry(1.25, 0.78, 10, 2); geo.translate(0.625, 0, 0);
        const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: texOf(c), side: THREE.DoubleSide, roughness: 0.8 }));
        const s = i ? 1 : -1;
        mesh.position.set(s * 2.35, 7.0, GATE_Z + 0.55); if (s < 0) mesh.rotation.y = Math.PI;   // on top of the arch posts
        mesh.castShadow = false; g.add(mesh);
        return { mesh, base: Float32Array.from(geo.attributes.position.array), s };
      });
    }
    // ── bunting: triangle flags strung across the gate and along the wall
    if (F.bunting !== false) {
      const spans = [
        [V(-2.6, 5.2, front - 0.05), V(2.6, 5.2, front - 0.05), 0.55],
        [V(-2.65, 4.7, front - 0.05), V(-4.35, 3.3, GATE_Z + 0.47), 0.25], [V(2.65, 4.7, front - 0.05), V(4.35, 3.3, GATE_Z + 0.47), 0.25],
        [V(-4.35, 3.3, GATE_Z + 0.47), V(-6.4, 3.3, GATE_Z + 0.47), 0.3], [V(4.35, 3.3, GATE_Z + 0.47), V(6.4, 3.3, GATE_Z + 0.47), 0.3],
      ];
      const COLS = ['#ff3b5c', '#ffd23f', '#2fd16a', '#3fa9ff', '#ff7ad9', '#ff8a2a'].map((c) => new THREE.Color(c));
      const tris = [], linePts = [];
      let ci = 0;
      for (const [a, b, sag] of spans) {
        const at = (u) => { const p = a.clone().lerp(b, u); p.y -= Math.sin(Math.PI * u) * sag; return p; };
        const len = a.distanceTo(b), n = Math.max(2, Math.floor(len / 0.38));
        for (let k = 0; k < 24; k++) { linePts.push(at(k / 24), at((k + 1) / 24)); }
        for (let i = 0; i < n; i++) {
          const u0 = (i + 0.2) / n, u1 = (i + 0.8) / n, p0 = at(u0), p1 = at(u1), tip = p0.clone().lerp(p1, 0.5); tip.y -= 0.34;
          tris.push({ p0, p1, tip, c: COLS[ci++ % COLS.length], ph: Math.random() * TAU });
        }
      }
      const pos = new Float32Array(tris.length * 9), col = new Float32Array(tris.length * 9);
      tris.forEach((t, i) => { [t.p0, t.p1, t.tip].forEach((p, k) => { pos.set([p.x, p.y, p.z], i * 9 + k * 3); col.set([t.c.r, t.c.g, t.c.b], i * 9 + k * 3); }); });
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }));
      mesh.frustumCulled = false; g.add(mesh);
      g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(linePts), new THREE.LineBasicMaterial({ color: '#3a2a20' })));
      this.bunting = { mesh, tris, pos };
    }
    // one coloured light for flashes (added once at intensity 0: no shader recompiles later)
    this.fanLight = new THREE.PointLight('#ffffff', 0, 16, 1.3); this.fanLight.position.set(0, 4.2, GATE_Z + 2.2); g.add(this.fanLight);
  }
  /** kind: 'accept' | 'deny' | 'jail' | 'ko' | 'vip' | 'rosa' | 'party' */
  gateFanfare(kind = 'accept', dur) {
    const D = { accept: 2.6, vip: 3, rosa: 2.4, party: 5, deny: 1.8, jail: 3, ko: 1.8 };
    this.fan.mode = kind; this.fan.until = this.time + (dur ?? D[kind] ?? 2.4);
    if (kind === 'accept' || kind === 'vip' || kind === 'party' || kind === 'rosa') {
      this.play('fanfare');
      if (this.fx) for (const s of [-1, 1]) this.fx.glitterBurst(V(s * (GATE_HALF + 0.65), 5.6, GATE_Z + 0.6), 40,
        { colors: kind === 'rosa' ? ['#ff4fa3', '#ff8fc1', '#ffffff', '#ff2d55'] : ['#ffe36b', '#2fd16a', '#ffffff', '#3fa9ff', '#ff7ad9'] });
    } else if (kind === 'jail') this.play('siren', 2.2);
  }
  updateFanfare(dt, t) {
    const f = this.fan, on = t < f.until ? f.mode : 'idle';
    if (on === 'idle' && f.mode !== 'idle') f.mode = 'idle';
    const happy = on === 'accept' || on === 'vip' || on === 'party' || on === 'rosa';
    f.flagAmp += ((happy ? 0.26 : on === 'idle' ? 0.06 : 0.12) - f.flagAmp) * Math.min(1, dt * 4);
    // light
    const L = this.fanLight;
    if (on === 'idle') L.intensity *= Math.exp(-dt * 6);
    else {
      const blink = Math.sin(t * (on === 'jail' ? 14 : 18)) > 0;
      if (on === 'jail') L.color.set(blink ? '#ff2a2a' : '#2a6bff');
      else if (on === 'deny' || on === 'ko') L.color.set('#ff2a2a');
      else L.color.set(on === 'rosa' ? '#ff4fa3' : blink ? '#5bff7a' : '#ffd23f');
      L.intensity = (on === 'deny' || on === 'ko') ? (blink ? 26 : 2) : 18;
    }
    // bulbs (10 Hz is plenty)
    if (this.bulbs && (on !== 'idle' || ((t * 10) | 0) !== this._bulbTick)) {
      this._bulbTick = (t * 10) | 0;
      const { mesh, pts, c } = this.bulbs, step = (t * 9) | 0;
      for (let i = 0; i < pts.length; i++) {
        let hex;
        if (on === 'idle') hex = ['#fff2c0', '#ffd23f', '#ff9ad5', '#9ff0ff'][(i + ((t * 1.5) | 0)) % 4];
        else if (on === 'jail') hex = (i + step) % 2 ? '#ff2a2a' : '#2a6bff';
        else if (on === 'deny' || on === 'ko') hex = Math.sin(t * 18) > 0 ? '#ff2020' : '#401010';
        else if (on === 'rosa') hex = (i + step) % 3 === 0 ? '#ffffff' : '#ff4fa3';
        else hex = (i + step) % 3 === 0 ? '#ffffff' : (i + step) % 3 === 1 ? '#3dff6a' : '#ffd23f';
        mesh.setColorAt(i, c.set(hex));
      }
      mesh.instanceColor.needsUpdate = true;
    }
    // flags
    if (this.flags) for (const F of this.flags) {
      const p = F.mesh.geometry.attributes.position, b = F.base;
      for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.array[i * 3 + 2] = Math.sin(x * 4.2 - t * (happy ? 11 : 5) + F.s) * f.flagAmp * (x / 1.25) * 1.6; p.array[i * 3 + 1] = b[i * 3 + 1] + Math.sin(x * 3 - t * 7) * f.flagAmp * 0.2 * x; }
      p.needsUpdate = true;
    }
    // bunting swing
    if (this.bunting) {
      const { tris, pos, mesh } = this.bunting, amp = 0.05 + f.flagAmp * 0.5, sp = happy ? 9 : 2.4;
      for (let i = 0; i < tris.length; i++) { const T = tris[i], o = i * 9 + 6; pos[o + 2] = T.tip.z + Math.sin(t * sp + T.ph) * amp; pos[o] = T.tip.x + Math.sin(t * sp * 0.7 + T.ph) * amp * 0.3; }
      mesh.geometry.attributes.position.needsUpdate = true;
    }
  }
  /** fireworks-ish sparkle bursts over the town + happy fanfare (goal completion / big gifts) */
  celebrate(strength = 1) {
    this.gateFanfare('party', 3 + strength * 2);
    const n = Math.round(3 + strength * 4);
    for (let i = 0; i < n; i++) this.wait(i * 0.35).then(() => {
      if (!this.fx) return;
      const at = V(rand(-4, 4), rand(6, 9), GATE_Z - rand(2, 8));
      this.fx.glitterBurst(at, 50, { speed: 6 }); this.fx.sparkleBurst(at, 14, { color: pickOne(['#ffd23f', '#ff7ad9', '#7af0ff']), speed: 4 });
      this.play('pop');
    });
  }

  // ═══════════════════════════════════════ desk + 3D stamp ═══════════════════════════════════════════════════════
  /** (re)place Gus's chunky desk. Default: in front of the gate guard. */
  placeDesk(pos, yaw) {
    const D = this.T.desk;
    const fwd = V(Math.sin(GUS_YAW), 0, Math.cos(GUS_YAW));
    const p = pos || V(Number.isFinite(+D.x) ? +D.x : GUS_POS.x + fwd.x * 0.8, 0, Number.isFinite(+D.z) ? +D.z : GUS_POS.z + fwd.z * 0.8);
    const y = yaw ?? (Number.isFinite(+D.yaw) ? +D.yaw : GUS_YAW);
    if (!this.desk) this.desk = this.buildDesk();
    this.desk.position.copy(p); this.desk.rotation.y = y; this.desk.updateMatrixWorld(true);
    return this.desk;
  }
  buildDesk() {
    const g = new THREE.Group(); g.name = 'GusDesk';
    const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...o });
    // the static desk parts are MERGED into one vertex-coloured mesh (1 draw call instead of 8)
    const parts = [];
    const box = (w, h, d, m, x, y, z) => { const geo = new THREE.BoxGeometry(w, h, d); geo.translate(x, y, z); paint(geo, m.color); parts.push(geo); return null; };
    const paint = (geo, col) => { const n = geo.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; } geo.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
    const W = 1.7, H = 1.02, Dp = 0.78;
    box(W + 0.12, 0.12, Dp + 0.12, S('#d9954f'), 0, H, 0);                       // top
    box(W, H - 0.06, 0.1, S('#22b864'), 0, (H - 0.06) / 2, Dp / 2 - 0.02);       // painted front panel
    box(W + 0.02, 0.1, 0.13, S('#ffd23f'), 0, H - 0.14, Dp / 2);                 // trim
    box(W + 0.02, 0.1, 0.13, S('#ffd23f'), 0, 0.06, Dp / 2);
    for (const s of [-1, 1]) box(0.1, H - 0.06, Dp, S('#1c9a53'), s * (W / 2 - 0.05), (H - 0.06) / 2, 0);
    const np = boardTexture('GATEKEEPER GUS', { bg: '#fff3d6', fg: '#1d5a35', h: 120, maxW: 760 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15 / np.aspect), new THREE.MeshStandardMaterial({ map: np.tex, roughness: 0.7 }));
    plate.position.set(0, 0.55, Dp / 2 + 0.035); g.add(plate);
    // papers, ink pad, cup
    const paperM = S('#ffffff', { roughness: 0.9 });
    const stack = new THREE.Group(); stack.position.set(-0.55, H + 0.06, -0.05); g.add(stack);
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.32), paperM); s.position.y = i * 0.027; s.rotation.y = rand(-0.12, 0.12); stack.add(s); }
    box(0.3, 0.05, 0.2, S('#c8102e'), 0.62, H + 0.085, -0.15);
    { const cg = new THREE.CylinderGeometry(0.07, 0.06, 0.16, 12).toNonIndexed(); cg.translate(0.7, H + 0.14, 0.18); paint(cg, new THREE.Color('#ffffff')); parts.push(cg); }
    const merged = mergeGeometries(parts.map((x) => (x.index ? x.toNonIndexed() : x)), false);
    const deskMesh = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.6 }));
    deskMesh.castShadow = true; deskMesh.receiveShadow = true; deskMesh.name = 'deskBody'; g.add(deskMesh);
    for (const x of parts) x.dispose();
    // the form that gets stamped
    const form = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), S('#fffaf0', { roughness: 0.95 }));
    form.rotation.x = -Math.PI / 2; form.position.set(0.02, H + 0.062, 0.12); g.add(form);
    const ink = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.2), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0 }));
    ink.rotation.x = -Math.PI / 2; ink.position.set(0.02, H + 0.066, 0.12); ink.renderOrder = 3; g.add(ink);
    // the big rubber stamp (pivot at the rubber face)
    const stamp = new THREE.Group();
    const rubber = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.22), S('#e12b2b')); rubber.position.y = 0.025; stamp.add(rubber);
    const block = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.26), S('#5a3a24')); block.position.y = 0.11; stamp.add(block);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.22, 10), S('#d9954f')); neck.position.y = 0.28; stamp.add(neck);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), S('#e12b2b', { roughness: 0.35 })); knob.position.y = 0.43; knob.scale.y = 0.85; stamp.add(knob);
    stamp.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const rest = V(0.55, H + 0.06, 0.12); stamp.position.copy(rest); g.add(stamp);
    g.userData = { H, stamp, rest, rubber, form, ink, stack, inkTex: null, busy: false };
    this.scene.add(g);
    return g;
  }
  /**
   * Gus lifts the stamp and SLAMS it on the form. kind: approved|denied|jailed|ko|vip|nuked|bailed.
   * Resolves after the slam (~0.75 s; the stamp goes home on its own). Dispatches 'itt:kick' on impact.
   */
  async stamp3d(kind = 'approved', { gatekeeper = null, strength = 0.8 } = {}) {
    const D = this.desk; if (!D) return;
    const U = D.userData; if (U.busy) return; U.busy = true;
    const [word, color] = STAMP_KINDS[kind] || STAMP_KINDS.approved;
    U.rubber.material.color.set(color);
    const gk = gatekeeper && !gatekeeper.dead ? gatekeeper : null;
    const saved = gk ? { action: gk.action, params: gk.params, expr: gk.expr } : null;
    const hand = V();
    const handOn = () => { if (!gk) return; U.stamp.updateMatrixWorld(true); hand.set(0, 0.43, 0).applyMatrix4(U.stamp.matrixWorld); };
    if (gk) { gk.act('idle', { reachR: hand, intensity: 0.4 }); gk.expr = 'determined'; }
    const rest = U.rest, over = V(0.02, U.H + 0.75, 0.12), hit = V(0.02, U.H + 0.062, 0.12);
    // lift + carry over the form, little wind-up
    await this.tween(0.32, (u) => { const e = smooth(u); U.stamp.position.lerpVectors(rest, over, e); U.stamp.position.y += Math.sin(Math.PI * u) * 0.25; U.stamp.rotation.z = Math.sin(Math.PI * u) * 0.5; handOn(); });
    await this.tween(0.16, (u) => { U.stamp.position.y = over.y + easeOutCubic(u) * 0.18; U.stamp.rotation.x = -0.25 * u; handOn(); });
    await this.tween(0.07, (u) => { U.stamp.position.y = lerp(over.y + 0.18, hit.y, easeInQuad(u)); U.stamp.rotation.x = -0.25 * (1 - u); handOn(); });
    // SLAM
    U.stamp.scale.set(1.12, 0.8, 1.12);
    this.play('stamp');
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('itt:kick', { detail: { strength, source: 'stamp3d' } }));
    else this.cameraKick(strength);
    const w = D.localToWorld(hit.clone());
    this.dust(w, 8, { size: 0.35, speed: 1.4, color: '#f2e6d4' });
    if (this.fx) this.fx.sparkleBurst(w.clone().add(V(0, 0.1, 0)), 8, { color, size: 0.5, speed: 2 });
    // ink mark
    if (U.inkTex) U.inkTex.dispose();
    const [c, gg] = cnv(512, 220);
    gg.strokeStyle = color; gg.lineWidth = 16; gg.beginPath(); gg.roundRect(12, 12, 488, 196, 24); gg.stroke();
    gg.fillStyle = color; gg.font = `120px ${TITLE_FONT}`; gg.textAlign = 'center'; gg.textBaseline = 'middle';
    let fs = 120; while (gg.measureText(word).width > 440 && fs > 40) { fs -= 6; gg.font = `${fs}px ${TITLE_FONT}`; }
    gg.fillText(word, 256, 122);
    U.inkTex = texOf(c); U.ink.material.map = U.inkTex; U.ink.material.opacity = 0.92; U.ink.material.needsUpdate = true; U.ink.rotation.z = rand(-0.2, 0.2);
    // papers jump
    U.stack.children.forEach((s, i) => this.tween(0.35, (u) => { s.position.y = i * 0.027 + Math.sin(Math.PI * u) * (0.05 + i * 0.03); }));
    this.tween(0.18, (u) => { const k = easeOutBack(u); U.stamp.scale.set(lerp(1.12, 1, k), lerp(0.8, 1, k), lerp(1.12, 1, k)); });
    await this.wait(0.12);
    // home again (not awaited by the caller)
    this.tween(0.35, (u) => { U.stamp.position.lerpVectors(hit, rest, smooth(u)); U.stamp.position.y += Math.sin(Math.PI * u) * 0.3; handOn(); }).then(() => {
      U.busy = false;
      if (gk && saved && gk.params && gk.params.reachR === hand) { gk.act(saved.action, saved.params); gk.expr = saved.expr; }
    });
    // ink fades after a while
    const mark = U.inkTex;
    this.wait(5).then(() => { if (U.inkTex === mark) this.tween(0.6, (u) => { U.ink.material.opacity = 0.92 * (1 - u); }); });
  }

  // ═══════════════════════════════════════ JAIL ══════════════════════════════════════════════════════════════════
  buildJail() {
    const J = this.T.jail;
    const g = new THREE.Group(); g.name = 'TownJail';
    g.position.set(+J.x, +J.y, +J.z); g.rotation.y = Number.isFinite(+J.yaw) ? +J.yaw : -(+J.x) * 0.035;
    const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, ...o });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    const stone = S('#a9b4c9'), dark = S('#3b4a6b'), trim = S('#ffd23f');
    add(new THREE.BoxGeometry(3.7, 0.5, 2.3), S('#7f8aa0'), 0, 0.25, 0);                     // plinth (floor top at y 0.5)
    add(new THREE.BoxGeometry(3.45, 3.45, 0.25), stone, 0, 0.5 + 1.725, -0.9);              // back wall
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.28, 3.45, 1.95), stone, s * 1.6, 0.5 + 1.725, -0.05);
    add(new THREE.BoxGeometry(3.48, 0.85, 0.32), stone, 0, 3.52, 0.76);                       // front facade over the bars
    add(new THREE.BoxGeometry(3.95, 0.32, 2.5), dark, 0, 4.1, -0.05);                         // roof
    add(new THREE.BoxGeometry(3.98, 0.1, 2.53), trim, 0, 3.92, -0.05);
    // mugshot height chart inside on the back wall
    const [hc, hg] = cnv(512, 384);
    hg.fillStyle = '#e9edf5'; hg.fillRect(0, 0, 512, 384); hg.strokeStyle = '#4a5878'; hg.fillStyle = '#4a5878'; hg.font = `28px ${TITLE_FONT}`;
    for (let i = 0; i < 8; i++) { const y = 20 + i * 48; hg.lineWidth = i % 2 ? 3 : 6; hg.beginPath(); hg.moveTo(0, y); hg.lineTo(512, y); hg.stroke(); if (!(i % 2)) hg.fillText(`${7 - i / 2}ft`, 10, y + 32); }
    const chart = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.4), new THREE.MeshStandardMaterial({ map: texOf(hc), roughness: 0.9 }));
    chart.position.set(0, 0.5 + 1.4, -0.77); g.add(chart);
    // sign
    const [sc, sg] = cnv(1024, 256);
    sg.fillStyle = '#1f2a4d'; sg.fillRect(0, 0, 1024, 256);
    for (let x = -256; x < 1280; x += 64) { sg.fillStyle = '#ffd23f'; sg.beginPath(); sg.moveTo(x, 0); sg.lineTo(x + 32, 0); sg.lineTo(x + 32 - 28, 28); sg.lineTo(x - 28, 28); sg.fill(); sg.beginPath(); sg.moveTo(x, 228); sg.lineTo(x + 32, 228); sg.lineTo(x + 4, 256); sg.lineTo(x - 28, 256); sg.fill(); }
    sg.font = `150px ${TITLE_FONT}`; sg.textAlign = 'center'; sg.textBaseline = 'middle'; sg.lineJoin = 'round';
    const label = String(J.label || 'TOWN JAIL').toUpperCase().slice(0, 16);
    let fs = 150; while (sg.measureText(label).width > 900 && fs > 50) { fs -= 6; sg.font = `${fs}px ${TITLE_FONT}`; }
    sg.lineWidth = 18; sg.strokeStyle = '#0d1226'; sg.strokeText(label, 512, 136); sg.fillStyle = '#ffffff'; sg.fillText(label, 512, 136);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshStandardMaterial({ map: texOf(sc), roughness: 0.6, emissive: '#ffffff', emissiveMap: null, emissiveIntensity: 0 }));
    sign.position.set(0, 3.52, 0.93); g.add(sign);
    // bars (merged) + the door (its own pivot)
    const iron = S('#252a36', { metalness: 0.6, roughness: 0.38 });
    const barG = new THREE.CylinderGeometry(0.042, 0.042, 2.6, 7), bars = [], doorBars = [];
    const DOOR = [-0.48, 0.48];
    for (let x = -1.42; x <= 1.43; x += 0.24) {
      const bg = barG.clone(); const inDoor = x > DOOR[0] && x < DOOR[1];
      bg.translate(inDoor ? x - DOOR[0] : x, 0.5 + 1.3, inDoor ? 0 : 0.72); (inDoor ? doorBars : bars).push(bg);
    }
    for (const y of [0.62, 1.85, 3.02]) { const h = new THREE.BoxGeometry(2.9, 0.09, 0.09); h.translate(0, y, 0.72); bars.push(h); const dh = new THREE.BoxGeometry(0.96, 0.08, 0.08); dh.translate(0.48, y, 0.04); doorBars.push(dh); }
    const barMesh = new THREE.Mesh(mergeGeometries(bars.map((b) => b.index ? b.toNonIndexed() : b)), iron); barMesh.castShadow = true; g.add(barMesh);
    const door = new THREE.Group(); door.position.set(DOOR[0], 0, 0.72); g.add(door);
    const doorMesh = new THREE.Mesh(mergeGeometries(doorBars.map((b) => b.index ? b.toNonIndexed() : b)), iron); doorMesh.castShadow = true; door.add(doorMesh);
    const lock = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.1), S('#d9b45a', { metalness: 0.8, roughness: 0.3 })); lock.position.set(0.9, 1.6, 0.05); door.add(lock);
    // siren on the roof
    const siren = new THREE.Group(); siren.position.set(0, 4.26, 0.3); g.add(siren);
    const sMat = [new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }), new THREE.MeshBasicMaterial({ color: '#2a6bff', toneMapped: false })];
    for (const [i, s] of [[0, -1], [1, 1]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.24, 12, 1, false, s < 0 ? 0 : Math.PI, Math.PI), sMat[i]); m.position.y = 0.12; siren.add(m); }
    this.scene.add(g); g.updateMatrixWorld(true);
    // inmate spots (local; floor at 0.5): front row of 4, two staggered behind
    const SL = [[-1.08, 0.18], [-0.36, 0.18], [0.36, 0.18], [1.08, 0.18], [-0.72, -0.42], [0.72, -0.42]];
    this.jailG = g;
    this.jailParts = { door, siren, sMat, sign, doorOpen: 0, doorTarget: 0, shake: 0, sirenUntil: 0, slots: SL.map(([x, z]) => ({ local: V(x, 0.5, z), used: null })) };
  }
  jailWorld(x, y, z) { return this.jailG.localToWorld(V(x, y, z)); }
  get jailCount() { return this.inmates.length; }
  jailedKeys() { return this.inmates.map((m) => m.key); }
  isJailed(key) { return this.inmates.some((m) => m.key === String(key)); }
  /** the door point just outside the bars (world) */
  doorFront(out = 1.0) { return this.jailWorld(0, 0, 0.72 + out); }
  setJailDoor(open) { if (this.jailParts) this.jailParts.doorTarget = clamp(open, 0, 1.4); }
  siren(sec = 3) { if (this.jailParts) this.jailParts.sirenUntil = this.time + sec; }
  updateInmates(dt) {
    const P = this.jailParts; if (!P) return;
    P.doorOpen += (P.doorTarget - P.doorOpen) * Math.min(1, dt * 7);
    P.door.rotation.y = -P.doorOpen * 1.7;
    P.shake *= Math.exp(-dt * 5);
    this.jailG.position.x = (+this.T.jail.x) + Math.sin(this.time * 60) * 0.03 * P.shake;
    const sOn = this.time < P.sirenUntil;
    P.siren.rotation.y += dt * (sOn ? 14 : 0);
    P.sMat[0].color.set(sOn ? (Math.sin(this.time * 14) > 0 ? '#ff2a2a' : '#661010') : '#7a2020');
    P.sMat[1].color.set(sOn ? (Math.sin(this.time * 14) <= 0 ? '#2a6bff' : '#102266') : '#20307a');
    // inmates: idle grumbles every few seconds, plates track heads
    for (const m of this.inmates) {
      const a = m.actor; if (!a || a.dead || !m.owned) continue;
      if (m.plate) { a.headWorld(m.plate.position, 0.35); }
      if (this.time > m.nextAct) {
        m.nextAct = this.time + rand(3, 7);
        const act = pickOne(['idle', 'crossArms', 'shrug', 'idle', 'stunned']);
        a.act(act); a.expr = pickOne(['sad', 'angry', 'sad', 'heartbroken', 'smug']);
        if (Math.random() < 0.3) a.hop(0.2, 0.35);
      }
    }
  }
  plateFor(name) {
    const s = makeLabelSprite(String(name || '?').toUpperCase().slice(0, 14), { worldH: 0.34, color: '#ffffff', stroke: '#0d1226', bg: '#e12b2b', h: 110, pad: 30 });
    s.material.depthTest = true; this.scene.add(s); return s;
  }
  freeSlot() { return this.jailParts.slots.find((s) => !s.used); }
  /**
   * Put a viewer in jail. { key, name, role?, actor? (scooped by the net and adopted), spec? (for a fresh inmate when no
   * actor is given; default viewerSpec(key)) }. Resolves with the inmate record once they stand behind bars.
   */
  async jail({ key, name = '', role = '', actor = null, spec = null } = {}) {
    if (!this.jailParts) return null;
    key = String(key ?? name);
    const have = this.inmates.find((m) => m.key === key); if (have) return have;
    // capped: the oldest inmate has served their time
    while (this.inmates.length >= Math.max(1, Math.min(6, +this.T.jail.cap || 6))) this.release(this.inmates[0], 'served');
    const slot = this.freeSlot(); slot.used = key;
    const rec = { key, name, role, actor: null, slot, plate: null, since: this.time, nextAct: this.time + 2, owned: false };
    this.inmates.push(rec);
    this.siren(3); this.play('siren', 2);
    const front = this.doorFront(0.9), inside = this.jailWorld(slot.local.x, slot.local.y, slot.local.z);
    this.setJailDoor(1);
    if (actor && !actor.dead) {
      // the giant NET: drops over them, hauls them up in an arc and over to the jail door
      stopEmote(actor, true); actor.path = null; actor.cancelMotion?.(true);
      actor.expr = 'shocked'; actor.act('surprised');
      const net = this.makeNet(); this.scene.add(net);
      const head = () => V(actor.pos.x, actor.pos.y + actor.lift, actor.pos.z);
      await this.tween(0.32, (u) => { net.position.copy(head()).add(V(0, 2.4 + (1 - easeOutCubic(u)) * 5, 0)); net.scale.setScalar(1); });
      this.play('whoosh'); this.play('clank');
      const from = actor.pos.clone(), y0 = actor.lift;
      actor.act('fly', { variant: 'flail' }); actor.expr = 'terrified';
      await this.tween(1.25, (u) => {
        const e = smooth(u);
        actor.pos.x = lerp(from.x, front.x, e); actor.pos.z = lerp(from.z, front.z, e); actor.pos.y = 0;
        actor.lift = lerp(y0, front.y, e) + Math.sin(Math.PI * u) * 4.5;
        actor.spin.set(Math.sin(u * 14) * 0.25, 0, Math.sin(u * 9) * 0.3);
        net.position.copy(head()).add(V(0, 2.3, 0)); net.rotation.y = u * 4;
      });
      actor.spin.set(0, 0, 0);
      this.dust(front, 8); this.play('land');
      net.userData.dispose();
      rec.actor = actor;
    } else {
      const a = new Actor(this.scene, spec || viewerSpec(key), front, { yaw: 0 });
      a.lift = 6; a.act('fly', { variant: 'flail' }); a.expr = 'shocked';
      rec.actor = a; rec.owned = true;
      await this.tween(0.55, (u) => { a.lift = 6 * (1 - u * u); });
      a.lift = 0; this.dust(front, 10); this.play('thud');
    }
    if (rec.gone) return rec;          // released (cap) while flying in
    rec.owned = true;
    const a = rec.actor;
    a.act('walkSad'); a.expr = 'sad'; a.lookCam = false;
    // hop in through the door to the spot, turn to face out
    const p0 = a.pos.clone(), l0 = a.lift;
    await this.tween(0.5, (u) => { a.pos.x = lerp(p0.x, inside.x, smooth(u)); a.pos.z = lerp(p0.z, inside.z, smooth(u)); a.pos.y = 0; a.lift = lerp(l0, inside.y, u) + Math.sin(Math.PI * u) * 0.5; a.targetYaw = Math.atan2(inside.x - p0.x, inside.z - p0.z); });
    a.faceYaw(this.jailG.rotation.y); a.act('idle');
    if (!this.inmates.some((m) => m !== rec && m.busyDoor)) this.setJailDoor(0);
    this.wait(0.25).then(() => { this.play('clank'); this.jailParts.shake = 1; });
    rec.plate = this.plateFor(name);
    rec.nextAct = this.time + 1;
    return rec;
  }
  makeNet() {
    const g = new THREE.Group();
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.06, 8, 24), new THREE.MeshStandardMaterial({ color: '#d9b45a', metalness: 0.6, roughness: 0.4 }));
    rim.rotation.x = Math.PI / 2; g.add(rim);
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.6, 16, 6, true), new THREE.MeshBasicMaterial({ color: '#f5f0e0', wireframe: true, transparent: true, opacity: 0.85 }));
    mesh.position.y = -1.3; mesh.rotation.x = Math.PI; g.add(mesh);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 6, 6), new THREE.MeshStandardMaterial({ color: '#8a5a32' }));
    pole.position.set(0, 3.2, 0); g.add(pole);
    g.userData.dispose = () => disposeTree(g);
    return g;
  }
  /** release an inmate (cap / bail / jailbreak). how: 'served' | 'bail' | 'break'. Returns the record (actor handed back). */
  release(rec, how = 'served') {
    const i = this.inmates.indexOf(rec); if (i < 0) return null;
    this.inmates.splice(i, 1);
    rec.slot.used = null; rec.gone = true;
    if (rec.plate) { rec.plate.material.map.dispose(); rec.plate.material.dispose(); rec.plate.removeFromParent(); rec.plate = null; }
    const a = rec.actor;
    if (how === 'served' && a && !a.dead) {
      // "TIME SERVED": a little hop out of the door, then off they go (or the game takes them as a citizen)
      this.setJailDoor(1);
      this.label('TIME SERVED!', a.headWorld(V(), 0.6), { color: '#ffd23f', h: 0.45 });
      const out = this.doorFront(1.1);
      rec.owned = false; this.loose.add(a);
      a.act('walk'); a.expr = 'grin';
      a.walkTo([out], { speed: 1.6 }).then(() => {
        this.setJailDoor(0); a.hop(0.4, 0.4);
        if (typeof this.onTimeServed === 'function') { this.loose.delete(a); try { this.onTimeServed({ key: rec.key, name: rec.name, role: rec.role, actor: a }); } catch (e) { console.error('[town] onTimeServed', e); } return; }
        const off = this.jailWorld(rand(-1, 1) * 3 + 6 * Math.sign(this.T.jail.x || 1), 0, 2.5);
        a.walkTo([off], { speed: 1.4 }).then(() => { this.loose.delete(a); a.dispose(); });
      });
    }
    rec.owned = false;
    return rec;
  }
  /** a Rosa / bail out: bars bend open, they sprint out cheering. Resolves { key, name, role, actor } (yours now). */
  async bail(key) {
    const rec = this.inmates.find((m) => m.key === String(key)); if (!rec) return null;
    rec.busyDoor = true;
    this.release(rec, 'bail'); this.loose.add(rec.actor);
    const a = rec.actor;
    this.play('clank'); this.jailParts.shake = 1.5;
    this.setJailDoor(1.4);
    if (this.fx) this.fx.glitterBurst(this.jailWorld(0, 2, 0.9), 50);
    this.label('BAILED OUT!', this.jailWorld(0, 2.5, 1.3), { color: '#3dff6a', h: 0.6 });
    a.expr = 'grin'; a.act('cheer');
    await this.wait(0.25);
    await Promise.race([a.walkTo([this.doorFront(0.3), this.doorFront(1.5)], { speed: 3, action: 'sprint' }), this.wait(2.5)]);
    a.act('cheer'); this.play('cheer', 1.2);
    this.wait(0.8).then(() => { if (!this.inmates.some((m) => m.busyDoor)) this.setJailDoor(0); });
    this.loose.delete(a);
    return { key: rec.key, name: rec.name, role: rec.role, actor: a };
  }
  /**
   * JAILBREAK (Sunglasses): shades on everyone in `actors` (+ all inmates) for shadesSeconds, the jail door bursts
   * open, inmates run out cheering. Resolves the freed [{ key, name, role, actor }] (yours now). onFree(rec) per person.
   */
  async jailbreak({ actors = [], shadesSeconds = 8, onFree = null } = {}) {
    const shaded = [];
    const shade = (a) => { const ch = a && !a.dead && a.ch; if (!ch || (a.spec?.accessories || []).includes('sunglasses')) return; ch.setAccessory('sunglasses', true); shaded.push(a); };
    actors.forEach((a, i) => this.wait(i * 0.06).then(() => shade(a)));
    this.inmates.forEach((m) => shade(m.actor));
    this.play('whoosh');
    this.wait(shadesSeconds).then(() => shaded.forEach((a) => { if (!a.dead && a.ch && !(a.spec?.accessories || []).includes('sunglasses')) a.ch.setAccessory('sunglasses', false); }));
    if (!this.jailParts) return [];
    this.siren(3); this.play('siren', 2.2);
    await this.wait(0.5);
    this.jailParts.shake = 2; this.play('boom', 0.6); this.cameraKick(0.6);
    this.setJailDoor(1.4);
    if (this.fx) { this.fx.glitterBurst(this.jailWorld(0, 2.2, 1), 90, { speed: 7 }); this.fx.dust(this.doorFront(0.4), 12); }
    this.label('JAILBREAK!', this.jailWorld(0, 2.5, 1.3), { color: '#ffd23f', h: 0.8, dur: 1.6 });
    const list = [...this.inmates], freed = [];
    for (let i = 0; i < list.length; i++) {
      const rec = list[i]; this.release(rec, 'break');
      const a = rec.actor; if (!a || a.dead) continue;
      this.loose.add(a);
      a.expr = 'grin';
      const spot = this.jailWorld(-1.8 + (i % 3) * 1.8 + rand(-0.2, 0.2), 0, 1.9 + Math.floor(i / 3) * 0.9);
      this.wait(i * 0.18).then(() => a.walkTo([this.doorFront(0.3), spot], { speed: 3, action: 'sprint' })).then(() => { a.act('cheer'); a.faceYaw(0); });
      const out = { key: rec.key, name: rec.name, role: rec.role, actor: a };
      freed.push(out);
    }
    await this.wait(0.6 + list.length * 0.18 + 0.9);
    this.play('cheer', 1.6);
    for (const f of freed) { this.loose.delete(f.actor); if (onFree) try { onFree(f); } catch (e) { console.error('[town] onFree', e); } }
    this.wait(1).then(() => this.setJailDoor(0));
    return freed;
  }

  // ═══════════════════════════════════════ citizen role signs ════════════════════════════════════════════════════
  /** a wooden role sign above an accepted citizen. opts: { seconds, always, color } — returns the sign record */
  addCitizenSign(actor, role, opts = {}) {
    if (!actor || !role) return null;
    this.removeCitizenSign(actor);
    const S = this.T.signs, text = String(role).toUpperCase().slice(0, 26);
    const bg = opts.color || SIGN_COLORS[hashStr(role) % SIGN_COLORS.length];
    const { tex, aspect } = boardTexture(text, { bg, fg: '#2a160a', h: 140, maxW: 980 });
    const H = 0.46, W = H * aspect;
    const g = new THREE.Group();
    // drawn on top of the scenery (like the name tags) so a sign never hides behind a gate tower
    const board = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthTest: false }));
    board.position.y = 0.55; board.renderOrder = 32; g.add(board);
    const back = new THREE.Mesh(new THREE.BoxGeometry(W * 0.98, H * 0.94, 0.04), new THREE.MeshStandardMaterial({ color: '#8a5a32', roughness: 0.8, depthTest: false }));
    back.position.set(0, 0.55, -0.03); back.renderOrder = 31; g.add(back);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), back.material); stick.position.y = 0.05; stick.renderOrder = 30; g.add(stick);
    g.scale.setScalar(0.001); this.scene.add(g);
    const always = opts.always ?? S.mode === 'always';
    const rec = { actor, role, g, tex, W, show: 0, want: 1, until: always ? Infinity : this.time + (opts.seconds ?? S.seconds ?? 6), wiggle: 1 };
    this.signs.set(actor, rec);
    // cap: oldest visible signs fold away
    const vis = [...this.signs.values()].filter((r) => r.want > 0);
    if (vis.length > (S.max || 10)) vis.slice(0, vis.length - (S.max || 10)).forEach((r) => { r.want = 0; r.until = 0; });
    this.play('pop');
    return rec;
  }
  /** pop a citizen's sign up again for a few seconds */
  flashSign(actor, seconds) { const r = this.signs.get(actor); if (!r) return; r.want = 1; r.wiggle = 1; r.until = Math.max(r.until, this.time + (seconds ?? this.T.signs.seconds ?? 6)); }
  removeCitizenSign(actor) { const r = this.signs.get(actor); if (!r) return; this.signs.delete(actor); r.tex.dispose(); disposeTree(r.g); }
  updateSigns(dt, cam) {
    for (const [a, r] of this.signs) {
      if (a.dead || a.gone) { this.removeCitizenSign(a); continue; }
      if (this.time > r.until) r.want = 0;
      r.show += (r.want - r.show) * Math.min(1, dt * (r.want ? 7 : 5));
      r.wiggle *= Math.exp(-dt * 3);
      const k = r.want ? easeOutBack(clamp(r.show * 1.05, 0, 1)) : r.show;
      r.g.visible = k > 0.01;
      if (!r.g.visible) continue;
      const sc = a.scale || 1;
      r.g.position.set(a.pos.x, a.pos.y + a.lift + (2.0 * sc * (a.boost || 1)) + 0.1, a.pos.z);
      r.g.rotation.set(0, Math.atan2(cam.x - r.g.position.x, cam.z - r.g.position.z), Math.sin(this.time * 9) * 0.25 * r.wiggle);
      r.g.scale.setScalar(Math.max(0.001, k));
      // keep the whole board on screen (left edge, and left of TikTok's right-hand buttons): slide it sideways
      const C = this.camera;
      if (C) {
        const right = _sr.set(1, 0, 0).applyQuaternion(C.quaternion), hwW = r.W * 0.5 * Math.max(0.2, k);
        const c = _sc.copy(r.g.position); c.y += 0.55 * k;
        const pc = _sp.copy(c).project(C), pe = _se.copy(c).addScaledVector(right, hwW).project(C);
        const perW = Math.abs(pe.x - pc.x) / hwW, hw = hwW * perW;
        const hi = 1 - 2 * this.safeRight / 1080 - 0.02, lo = -0.98;
        const nx = clamp(pc.x, lo + hw, Math.max(lo + hw, hi - hw));
        if (perW > 1e-6 && Math.abs(nx - pc.x) > 1e-4) r.g.position.addScaledVector(right, (nx - pc.x) / perW);
      }
    }
  }

  // ═══════════════════════════════════════ DENIED: the launcher ══════════════════════════════════════════════════
  springPad() {
    if (this._pad) return this._pad;
    const g = new THREE.Group();
    const pts = []; for (let i = 0; i <= 160; i++) { const u = i / 160, a = u * TAU * 5; pts.push(V(Math.cos(a) * 0.34, u, Math.sin(a) * 0.34)); }
    const coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 220, 0.05, 6), new THREE.MeshStandardMaterial({ color: '#d7dde6', metalness: 0.85, roughness: 0.25 }));
    coil.position.y = 0.15; g.add(coil);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 0.18, 20), new THREE.MeshStandardMaterial({ color: '#3a3f4a', roughness: 0.5 })); base.position.y = 0.09; g.add(base);
    const top = new THREE.Group(); g.add(top);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.14, 24), new THREE.MeshStandardMaterial({ color: '#ff3b3b', roughness: 0.4 })); top.add(pad);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.07, 8, 28), new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.4 })); ring.rotation.x = Math.PI / 2; ring.position.y = 0.05; top.add(ring);
    const [c, gg] = cnv(128, 128); gg.fillStyle = '#ff3b3b'; gg.fillRect(0, 0, 128, 128); gg.fillStyle = '#ffffff'; gg.beginPath();
    for (let k = 0; k < 10; k++) { const r = k % 2 ? 22 : 54, a = -Math.PI / 2 + k * Math.PI / 5; gg[k ? 'lineTo' : 'moveTo'](64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } gg.fill();
    const star = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshStandardMaterial({ map: texOf(c), roughness: 0.4 })); star.rotation.x = -Math.PI / 2; star.position.y = 0.072; top.add(star);
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.userData = { coil, top, set: (sy) => { coil.scale.y = sy; top.position.y = 0.15 + sy + 0.07; } };
    g.userData.set(1);
    this._pad = g; return g;
  }
  cannonProp() {
    if (this._cannon) return this._cannon;
    const g = new THREE.Group();
    const S = (c, o) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, ...o });
    const barrel = new THREE.Group(); barrel.position.y = 0.85; g.add(barrel);
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 2.0, 20), S('#3a3f4a', { metalness: 0.5 })); tube.rotation.x = Math.PI / 2; tube.position.z = 0.5; barrel.add(tube);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.09, 8, 20), S('#ffd23f')); lip.position.z = 1.5; barrel.add(lip);
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.53, 0.07, 8, 20), S('#ff3b3b')); band.position.z = -0.2; barrel.add(band);
    const back = new THREE.Mesh(new THREE.SphereGeometry(0.52, 16, 12), S('#3a3f4a', { metalness: 0.5 })); back.position.z = -0.45; barrel.add(back);
    for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.16, 18), S('#ff3b3b')); w.rotation.z = Math.PI / 2; w.position.set(s * 0.62, 0.5, 0); g.add(w);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 10), S('#ffd23f')); hub.rotation.z = Math.PI / 2; hub.position.set(s * 0.66, 0.5, 0); g.add(hub); }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    g.userData.barrel = barrel;
    this._cannon = g; return g;
  }
  /**
   * DENIED: shot out by a machine. style 'spring' (pad pops out of the road under them) | 'cannon' | 'auto' (config
   * town.launcher). The actor ends hidden (actor.gone) — dispose it afterwards. Resolves when the "ding" star shows.
   */
  async trampoline(actor, { style } = {}) {
    if (!actor || actor.dead) return;
    let st = style || this.T.launcher || 'auto';
    if (st === 'auto') st = Math.random() < 0.6 ? 'spring' : 'cannon';
    stopEmote(actor, true); actor.path = null; actor.cancelMotion?.(true); actor.lookCam = false;
    if (st === 'cannon') return this.cannonLaunch(actor);
    const pad = this.springPad(), U = pad.userData;
    const at = actor.pos.clone(); pad.position.set(at.x, -1.6, at.z); pad.rotation.y = rand(0, TAU); this.scene.add(pad);
    U.set(1);
    actor.expr = 'shocked'; actor.act('surprised');
    this.play('creak'); this.dust(V(at.x, 0, at.z), 10, { size: 0.6 });
    const top = () => pad.position.y + U.top.position.y + 0.07;
    // pops out of the road, lifting them
    await this.tween(0.28, (u) => { pad.position.y = lerp(-1.6, 0, easeOutBack(u)); actor.lift = Math.max(0, top()); });
    // squash (wind-up)
    actor.expr = 'terrified'; actor.act('crouch', { depth: 0.6, hands: 'head' });
    await this.tween(0.32, (u) => { U.set(lerp(1, 0.4, smooth(u))); actor.lift = top(); actor.spin.z = Math.sin(u * 30) * 0.04; });
    // BOING
    this.play('boing'); this.play('whoosh'); this.cameraKick(0.35);
    this.tween(0.12, (u) => U.set(lerp(0.4, 1.7, easeOutCubic(u)))).then(() => this.tween(0.5, (u) => U.set(lerp(1.7, 1, easeOutBack(u)))))
      .then(() => this.wait(0.3)).then(() => this.tween(0.35, (u) => { pad.position.y = lerp(0, -1.7, easeInQuad(u)); })).then(() => pad.removeFromParent());
    await this.fly(actor, V(at.x, top() + 0.2, at.z), { dur: 1.35 });
  }
  async cannonLaunch(actor) {
    const C = this.cannonProp(), side = actor.pos.x > 0.3 ? -1 : 1;
    const at = actor.pos.clone(), spot = V(at.x + side * 1.9, 0, at.z + 0.4);
    C.position.set(spot.x + side * 6, 0, spot.z); C.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; this.scene.add(C);
    C.userData.barrel.rotation.x = 0;
    actor.expr = 'shocked'; actor.act('surprised'); actor.faceTowards(spot);
    this.play('whirr', 0.7);
    await this.tween(0.55, (u) => { C.position.x = lerp(spot.x + side * 6, spot.x, easeOutCubic(u)); });
    // barrel turns toward them, they get slurped in
    const muzzle = () => { C.updateMatrixWorld(true); return V(0, 0, 1.6).applyMatrix4(C.userData.barrel.matrixWorld); };
    const p0 = V(at.x, actor.lift, at.z);
    actor.act('fly', { variant: 'superman' });
    await this.tween(0.4, (u) => { const m = muzzle(); placeActor(actor, p0.clone().lerp(m, easeInQuad(u))); actor.setBoost(lerp(1, 0.35, u)); actor.boost = lerp(1, 0.35, u); });
    if (actor.ch) actor.ch.root.visible = false;
    // aim up and rumble
    await this.tween(0.35, (u) => { C.userData.barrel.rotation.x = -smooth(u) * 0.9; C.position.y = Math.sin(u * 40) * 0.03; });
    this.play('cannon'); this.play('boom', 0.5); this.cameraKick(0.5);
    const m = muzzle(); this.dust(m, 14, { size: 0.8, speed: 2.5, color: '#e8e0d8' }); if (this.fx) this.fx.starsBurst(m, 8);
    if (actor.ch) actor.ch.root.visible = true;
    actor.boost = 1; actor.setBoost(1);
    this.wait(0.6).then(() => this.tween(0.6, (u) => { C.position.x = lerp(spot.x, spot.x + side * 7, easeInQuad(u)); C.userData.barrel.rotation.x = -0.9 * (1 - u); })).then(() => C.removeFromParent());
    await this.fly(actor, m, { dur: 1.2 });
  }
  /** fling an actor from `from` (world) to a point high in frame, spinning, then hide it with a ding star */
  async fly(actor, from, { dur = 1.3, endNx } = {}) {
    const nx = endNx ?? (from.x >= 0 ? rand(0.35, 0.6) : -rand(0.35, 0.6));
    const end = this.camera ? screenPoint(this.camera, nx, 0.78, 34) : V(from.x * 2 + 3, 12, -20);
    const mid = from.clone().lerp(end, 0.5); mid.y = Math.max(from.y, end.y) + 4;
    actor.act('fly', { variant: 'flail' }); actor.expr = 'terrified';
    const q = V();
    await this.tween(dur, (u) => {
      const e = 1 - Math.pow(1 - u, 1.6), a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
      q.set(from.x * a + mid.x * b + end.x * c, from.y * a + mid.y * b + end.y * c, from.z * a + mid.z * b + end.z * c);
      placeActor(actor, q);
      actor.spin.set(-u * TAU * 2.2, u * TAU, u * TAU * 1.3);
      if (this.fx && ((u * 30) | 0) % 3 === 0) this.fx.spawn('glitter', { pos: q.clone().add(V(0, 1, 0)), vel: V(0, 0, 0), gravity: 0, life: 0.5, size: 1.4, color: '#fff4b0' });
    });
    hideActor(actor); actor.spin.set(0, 0, 0);
    this.ding(q.clone().add(V(0, 1, 0)), 2.2);
  }

  // ═══════════════════════════════════════ KO + ghost ════════════════════════════════════════════════════════════
  /** cartoon BONK (mallet | anvil), dizzy stars, keel over, float up as a ghost. The actor ends hidden (actor.gone). */
  async ko(actor, { by } = {}) {
    if (!actor || actor.dead) return;
    by = by || pickOne(['mallet', 'anvil']);
    stopEmote(actor, true); actor.path = null; actor.cancelMotion?.(true); actor.lookCam = false;
    const head = actor.headWorld(V(), 0.05);
    const prop = by === 'anvil' ? this.makeAnvil() : this.makeMallet();
    this.scene.add(prop);
    actor.expr = 'shocked'; actor.act('surprised');
    if (by === 'anvil') {
      prop.position.set(head.x, head.y + 9, head.z);
      this.play('whistle', 0.5);
      await this.tween(0.55, (u) => { prop.position.y = head.y + 0.25 + 9 * (1 - u * u); });
    } else {
      prop.position.set(head.x - 1.55, head.y + 0.95, head.z + 0.2);
      await this.tween(0.25, (u) => { prop.rotation.z = lerp(0, 1.3, smooth(u)); });
      await this.tween(0.12, (u) => { prop.rotation.z = lerp(1.3, -0.45, easeInQuad(u)); });
    }
    // BONK
    this.play('thud'); this.play('clank'); this.cameraKick(0.6);
    this.label(by === 'anvil' ? 'CLONK!' : 'BONK!', head.clone().add(V(0, 0.9, 0.3)), { color: '#ffd23f', h: 0.9, dur: 1.0 });
    if (this.fx) this.fx.starsBurst(head, 10, { speed: 3 });
    const body = actor.ch && actor.ch.body, sy = body ? body.scale.y : 1, sx = body ? body.scale.x : 1;
    if (body) { body.scale.y = sy * 0.62; body.scale.x = sx * 1.25; body.scale.z = sx * 1.25; }
    this.tween(0.35, (u) => { if (body) { const k = easeOutBack(u); body.scale.y = lerp(sy * 0.62, sy, k); body.scale.x = body.scale.z = lerp(sx * 1.25, sx, k); } });
    this.wait(0.4).then(() => this.tween(0.4, (u) => { prop.position.y += 0.03 + u * 0.12; prop.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = 1 - u; } }); })).then(() => disposeTree(prop));
    // dizzy stars orbit
    const stars = [0, 1, 2, 3].map(() => { const s = starSprite('#ffd23f', 0.32); this.scene.add(s); return s; });
    actor.expr = 'sleepy'; actor.act('stunned');
    await this.tween(1.0, (u) => { const h = actor.headWorld(V(), 0.12); stars.forEach((s, i) => { const a = this.time * 7 + i * TAU / 4; s.position.set(h.x + Math.cos(a) * 0.5, h.y + Math.sin(a * 2) * 0.05, h.z + Math.sin(a) * 0.35); }); actor.spin.z = Math.sin(u * 12) * 0.12; });
    stars.forEach((s) => { s.material.dispose(); s.removeFromParent(); });
    // keel over
    actor.act('fall'); actor.spin.z = 0;
    await this.tween(0.35, (u) => { actor.spin.x = -u * 1.3; actor.lift = Math.sin(Math.PI * u) * 0.25; });
    this.play('thud'); this.dust(actor.pos.clone(), 8);
    actor.spin.x = 0; actor.lift = 0; actor.act('lie', { arms: 'out' });
    await this.wait(0.35);
    // the ghost rises
    const g = this.makeGhost(); g.position.set(actor.pos.x, actor.pos.y + 0.4, actor.pos.z); this.scene.add(g);
    hideActor(actor);
    if (this.fx) this.fx.sparkleBurst(g.position.clone().add(V(0, 0.5, 0)), 12, { color: '#ffffff', speed: 2 });
    this.play('harp');
    this.label('REST IN PIXELS', g.position.clone().add(V(0, 2.6, 0)), { color: '#ffffff', stroke: '#5a3aa8', h: 0.55, dur: 2.2, rise: 1.4 });
    const y0 = g.position.y, x0 = g.position.x;
    await this.tween(2.1, (u) => {
      g.position.y = y0 + easeOutCubic(u) * 3.2; g.position.x = x0 + Math.sin(u * 9) * 0.25; g.rotation.z = Math.sin(u * 9) * 0.15;
      g.rotation.y = Math.atan2(this.camPos().x - g.position.x, this.camPos().z - g.position.z);
      const o = u > 0.65 ? 1 - (u - 0.65) / 0.35 : 1; g.userData.mats.forEach((m) => { m.opacity = m.userData.base * o; });
    });
    disposeTree(g);
  }
  makeMallet() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#c98a4b', roughness: 0.7 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.8, 8), wood); handle.position.y = 0.9; g.add(handle);
    const headM = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.95, 16), new THREE.MeshStandardMaterial({ color: '#ff3b3b', roughness: 0.4 })); headM.rotation.z = Math.PI / 2; headM.position.y = 1.85; g.add(headM);
    for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.08, 16), new THREE.MeshStandardMaterial({ color: '#ffd23f' })); cap.rotation.z = Math.PI / 2; cap.position.set(s * 0.48, 1.85, 0); g.add(cap); }
    // pivot at the handle end: rotate so the head swings down onto the head (handle points +x after swing)
    const pivot = new THREE.Group(); g.rotation.z = -Math.PI / 2; pivot.add(g);
    return pivot;
  }
  makeAnvil() {
    const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: '#4a4f5c', metalness: 0.7, roughness: 0.35 });
    const a = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.3, 0.5), m); a.position.y = 0.55; g.add(a);
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.36), m); b.position.y = 0.25; g.add(b);
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.5), m); c.position.y = 0.04; g.add(c);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.45, 10), m); horn.rotation.z = Math.PI / 2; horn.position.set(0.72, 0.6, 0); g.add(horn);
    const lbl = makeLabelSprite('100 KG', { worldH: 0.22, color: '#ffffff', stroke: '#000000', h: 90 }); lbl.position.set(0, 0.55, 0.3); g.add(lbl);
    return g;
  }
  makeGhost() {
    const g = new THREE.Group(), mats = [];
    const M = (c, op, o = {}) => { const m = new THREE.MeshStandardMaterial({ color: c, transparent: true, opacity: op, roughness: 0.5, depthWrite: false, ...o }); m.userData.base = op; mats.push(m); return m; };
    const prof = []; for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(0.001, Math.cos(a) * 0.5), 0.55 + Math.sin(a) * 0.5)); }
    prof.unshift(new THREE.Vector2(0.56, 0)); prof.unshift(new THREE.Vector2(0.001, 0.02));
    const bodyM = M('#ffffff', 0.88, { emissive: '#c8d8ff', emissiveIntensity: 0.55 });
    const body = new THREE.Mesh(new THREE.LatheGeometry(prof, 20), bodyM); g.add(body);
    for (let i = 0; i < 5; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bodyM); const a = (i / 5) * TAU; t.position.set(Math.cos(a) * 0.45, 0.02, Math.sin(a) * 0.45); g.add(t); }
    for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), bodyM); arm.position.set(s * 0.55, 0.6, 0.05); arm.scale.set(1, 0.7, 0.7); g.add(arm); }
    const eyeM = M('#1d1b22', 1);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), eyeM); e.position.set(s * 0.17, 0.82, 0.43); e.scale.set(0.8, 1.2, 0.5); g.add(e); }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 12), eyeM); mouth.position.set(0, 0.64, 0.47); g.add(mouth);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 24), M('#ffd23f', 1, { emissive: '#ffb000', emissiveIntensity: 1.2 })); halo.rotation.x = Math.PI / 2; halo.position.y = 1.25; g.add(halo);
    g.scale.setScalar(1.25);
    g.userData.mats = mats;
    return g;
  }

  // ═══════════════════════════════════════ reset / dispose ═══════════════════════════════════════════════════════
  /** host "clear town" / demo ended: empty the jail, drop signs, stop effects (the buildings stay) */
  clear() {
    for (const m of [...this.inmates]) { this.release(m, 'clear'); if (m.actor && !m.actor.dead) m.actor.dispose(); }
    for (const a of this.loose) a.dispose(); this.loose.clear();
    for (const a of [...this.signs.keys()]) this.removeCitizenSign(a);
    this.tw.clear(); this.fan.until = 0; this.trauma = 0; this.punch = 0;
    if (this.jailParts) { this.jailParts.doorTarget = 0; this.jailParts.sirenUntil = 0; }
    if (this._pad) this._pad.removeFromParent();
    if (this._cannon) this._cannon.removeFromParent();
    if (this.desk) this.desk.userData.busy = false;
  }
  dispose() {
    this.clear();
    if (typeof window !== 'undefined') window.removeEventListener('itt:kick', this._onKick);
    for (const o of [this.fanGroup, this.jailG, this.desk, this._pad, this._cannon]) if (o) disposeTree(o);
  }
}

export { JUDGE };

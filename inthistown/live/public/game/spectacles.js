// SPECTACLES (Builder 3D, lean scope): the short, funny 3D moments around a verdict.
//
//   rosaArrival(actor, { name, to, line, variant, fast })   "@name is coming in!" — a Rosa sender's entrance, varied:
//        'sprint'    sprints up the side of the line with dust, bowling the people in line over like pins, dives in
//        'parachute' floats down on a striped rose parachute, petals trickling
//        'cannon'    fired from a pink rose cannon at the street edge, superhero landing
//        'bloom'     a giant rose bud grows out of the road and blooms open with them inside
//        'skate'     rolls in on a pink skateboard, kickflips onto their spot (the board shoots off)
//        'teleport'  a pink-gold beam drops from the sky, sparkles swirl up, they zap into place
//        'jetpack'   jetpacks down from the sky on two flames and touches down with a puff
//        'trampoline' drops onto a trampoline next to the line, boings up with a front flip, sticks the landing
//        'manhole'   a manhole cover rattles, pops off spinning and they spring out of the road
//        Each ≤ ~2.5 s (fast:true ≈ 1.4 s for when many Rosas queue up). Picked at random, never the same one twice in
//        a row. Pink spotlight + petal burst on landing. They only ever happen on the line side (never at the gate, so
//        the person being judged is never interrupted). The props share their geometry / materials (one cached kit,
//        userData.shared), speed lines are ONE instanced mesh, and everything a variant adds is removed afterwards.
//   verdictGag(kind, { actor, gatekeeper, mood, key, name, id })   weird verdict animations (never the same twice in a
//        row, weighted by Gus's mood). kind 'accept' | 'deny' | 'jail' | 'ko'. Resolves { id, exited, jailed }:
//        exited = the actor has left the stage (hidden, actor.gone) — the game disposes it instead of running its own
//        exit; jailed = with opts.town + key the jail gags also put the person behind bars (town.jail drop-in).
//   gagIds()  ·  busy()  ·  update(dt, time)  ·  clear()
//
// Each gag ≤ ~4 s, built from cheap primitives, removed + disposed when done; a non-exit gag leaves the actor and
// Gus standing as before (lift / spin / boost / action restored). Respects graphics.fxScale through the shared Particles.

import * as THREE from 'three';
import { makeCreature } from '/src/characters.js';
import { Particles, makeSpotRing, makeLabelSprite, starSprite } from './vfx.js';
import { GiftSfx } from './sfx.js';
import { playEmote, stopEmote } from './emotes.js';
import { JUDGE, GATE_Z } from './world.js';
import { Tweens, V, clamp, lerp, smooth, easeOutBack, easeOutCubic, easeInQuad, rand, pickOne, screenPoint, placeActor, hideActor } from './town.js';

const TAU = Math.PI * 2;
// (shared kit geometry / materials are kept: userData.shared; an InstancedMesh also frees its instance buffer)
const disposeTree = (o) => { o.traverse((x) => { if (x.isInstancedMesh) x.dispose(); if (x.geometry && !x.geometry.userData.shared) x.geometry.dispose(); if (x.material) { (Array.isArray(x.material) ? x.material : [x.material]).forEach((m) => { if (m.userData?.shared) return; if (m.map) m.map.dispose(); m.dispose(); }); } }); o.removeFromParent(); };
const S = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, ...o });
const mesh = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; return m; };

// the Rosa arrival props: made once, shared by every arrival (never disposed: userData.shared)
let KIT = null;
function kit() {
  if (KIT) return KIT;
  const sh = (x) => { x.userData.shared = true; return x; };
  const basic = (c, o = {}) => sh(new THREE.MeshBasicMaterial({ color: c, ...o }));
  const glow = (c, opacity) => basic(c, { transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  KIT = {
    streak: sh(new THREE.PlaneGeometry(1, 0.045)), streakMat: basic('#ffffff', { transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide }),
    deck: sh(new THREE.BoxGeometry(0.36, 0.06, 1.05)), deckMat: sh(S('#ff4fa3', { roughness: 0.4 })),
    wheel: sh(new THREE.CylinderGeometry(0.075, 0.075, 0.08, 10)), yellow: sh(S('#ffd23f')),
    beam: sh(new THREE.CylinderGeometry(0.5, 0.5, 9, 20, 1, true)), beamMat: glow('#ff9fd8', 0.2),
    ring: sh(new THREE.TorusGeometry(0.85, 0.06, 6, 28)), ringMat: basic('#ffd23f'),
    tank: sh(new THREE.CylinderGeometry(0.13, 0.13, 0.56, 12)), tankMat: sh(S('#c9d2dc', { metalness: 0.55, roughness: 0.3 })),
    flame: sh(new THREE.ConeGeometry(0.11, 0.9, 10)), flameMat: basic('#ff9a2e', { transparent: true, opacity: 0.92, depthWrite: false }),   // solid toon flame: reads on a bright sky
    hoop: sh(new THREE.TorusGeometry(0.74, 0.07, 8, 26)), blue: sh(S('#3e7bff', { roughness: 0.4 })),
    pad: sh(new THREE.CircleGeometry(0.7, 26)), padMat: sh(S('#24283a', { side: THREE.DoubleSide })),
    leg: sh(new THREE.CylinderGeometry(0.035, 0.035, 0.34, 6)),
    hole: sh(new THREE.CircleGeometry(0.6, 26)), holeMat: basic('#151210'),
    lid: sh(new THREE.CylinderGeometry(0.58, 0.58, 0.07, 22)), lidMat: sh(S('#727a85', { metalness: 0.5, roughness: 0.45 })),
  };
  return KIT;
}
/** a mesh of a kit geometry: no shadow (blob shadows are the default; props are on screen for ~2 s) */
const kmesh = (geo, mat) => new THREE.Mesh(geo, mat);
/** n copies of one shared geometry / material as ONE draw call, at the given local positions */
function instanced(geo, mat, positions, rot = null) {
  const im = new THREE.InstancedMesh(geo, mat, positions.length), d = new THREE.Object3D();
  positions.forEach((p, i) => { d.position.copy(p); if (rot) d.rotation.copy(rot); d.updateMatrix(); im.setMatrixAt(i, d.matrix); });
  im.instanceMatrix.needsUpdate = true;
  return im;
}

// gag library: kind, base weight, mood multipliers (brain.js MOODS), needs
export const GAGS = {
  confettiCannon: { kind: 'accept', w: 1, moods: { impressed: 2, love: 1.6, laughing: 1.4 } },
  redCarpet:      { kind: 'accept', w: 1, moods: { love: 2, impressed: 1.6 } },
  gooseChase:     { kind: 'deny', w: 1, moods: { laughing: 2, confused: 1.4 } },
  ufo:            { kind: 'deny', w: 1, moods: { confused: 2.2, suspicious: 2 } },
  trapdoor:       { kind: 'deny', w: 1, moods: { angry: 2, disgusted: 1.6 } },
  pigeonLift:     { kind: 'deny', w: 1, moods: { laughing: 1.5, confused: 1.5 } },
  rocket:         { kind: 'deny', w: 1, moods: { shocked: 1.5, impressed: 1.3 } },
  gusFlees:       { kind: 'deny', w: 0.8, moods: { shocked: 3, disgusted: 2.5, angry: 1.4 }, needsGk: true, stays: true },
  paddyWagon:     { kind: 'jail', w: 1, moods: {} },
  cageDrop:       { kind: 'jail', w: 1, moods: { angry: 1.5 } },
  bonkMallet:     { kind: 'ko', w: 1, moods: {}, needsTown: true },
  bonkAnvil:      { kind: 'ko', w: 1, moods: {}, needsTown: true },
};
export const ROSA_VARIANTS = ['sprint', 'parachute', 'cannon', 'bloom', 'skate', 'teleport', 'jetpack', 'trampoline', 'manhole'];
/** the light arrivals (shared kit props, 1-3 draw calls, nothing built per arrival): the only ones on the LOW preset
 *  (?preset=low, or once graphics.autoLow has stepped down: fxScale <= 0.5) */
export const ROSA_LIGHT = ['sprint', 'skate', 'teleport', 'jetpack', 'manhole'];

export class Spectacles {
  /**
   * @param opts { town (Town, for the jail/KO gags + shared particles), fx (vfx Particles) }
   */
  constructor(scene, camera, world, cfg = {}, sound = null, opts = {}) {
    Object.assign(this, { scene, camera, world, cfg, sound });
    this.town = opts.town || null;
    this.sfx = sound ? new GiftSfx(sound) : null;
    this.fx = opts.fx || this.town?.fx || null;
    this.ownFx = !this.fx;
    if (!this.fx) { this.fx = new Particles(scene, camera); this.fx.scale = (cfg.graphics && cfg.graphics.fxScale) || 1; }
    const C = cfg.spectacles || {};
    this.C = { gags: C.gags !== false, rosaVariants: Array.isArray(C.rosaVariants) && C.rosaVariants.length ? C.rosaVariants.filter((v) => ROSA_VARIANTS.includes(v)) : ROSA_VARIANTS };
    if (!this.C.rosaVariants.length) this.C.rosaVariants = ROSA_VARIANTS;
    this.tw = new Tweens();
    this.time = 0; this.running = 0;
    this.lastGag = null; this.lastRosa = null;
    this.rand = typeof opts.rand === 'function' ? opts.rand : Math.random;   // (tests pass a seeded one)
    this.props = new Set();          // live props (removed on clear)
    this.ticks = new Set();          // per-frame callbacks (dt, t)
  }
  // ── helpers ──
  play(name, ...a) { try { if (this.sound && typeof this.sound[name] === 'function') this.sound[name](...a); else if (this.sfx && typeof this.sfx[name] === 'function') this.sfx[name](...a); } catch { /* optional */ } }
  honk() { if (!this.sfx) return; const go = () => [0, 0.22].forEach((w) => this.sfx.osc({ type: 'square', freqs: [[0, 330], [0.12, 270]], dur: 0.16, gain: 0.08, when: w })); if (this.sound?.cue) this.sound.cue('honk', go); else go(); }
  tween(d, f) { return this.tw.tween(d, f); }
  wait(s) { return this.tw.wait(s); }
  add(o) { this.scene.add(o); this.props.add(o); return o; }
  drop(o) { if (!o) return; this.props.delete(o); if (o.userData.dispose) o.userData.dispose(); else disposeTree(o); }
  tick(f) { this.ticks.add(f); return () => this.ticks.delete(f); }
  label(text, at, { color = '#ffffff', stroke = '#2a160a', h = 0.7, dur = 1.1, rise = 0.6 } = {}) {
    const s = makeLabelSprite(text, { worldH: h, color, stroke, h: 140 }); s.position.copy(at); this.scene.add(s);
    const y0 = at.y;
    this.tween(dur, (u) => { const k = u < 0.2 ? easeOutBack(u / 0.2) : u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1; s.scale.set(h * s.userData.aspect * Math.max(0.001, k), h * Math.max(0.001, k), 1); s.position.y = y0 + rise * u; })
      .then(() => { s.material.map.dispose(); s.material.dispose(); s.removeFromParent(); });
  }
  ding(at, size = 2) {
    const s = starSprite('#fff3a0', size); s.position.copy(at); this.scene.add(s); this.play('ding');
    this.tween(0.6, (u) => { s.scale.setScalar(size * Math.max(0.001, Math.sin(Math.PI * u))); s.material.rotation = u * 3; }).then(() => { s.material.dispose(); s.removeFromParent(); });
    this.fx.sparkleBurst(at, 10, { color: '#fff4b0', speed: 2.5, size: 0.9 });
  }
  /** top-of-frame exit point (so a flying exit always ends where the camera can see the ding) */
  skyPoint(nx = 0.45, ny = 0.8, dist = 30) { return screenPoint(this.camera, nx, ny, dist); }
  busy() { return this.running > 0; }
  gagIds() { return Object.keys(GAGS); }

  update(dt, time) {
    this.time = time ?? this.time + dt;
    this.tw.update(dt);
    for (const f of [...this.ticks]) { try { if (f(dt, this.time) === true) this.ticks.delete(f); } catch (e) { console.error('[spectacles] tick', e); this.ticks.delete(f); } }
    if (this.ownFx) this.fx.update(dt);
  }
  clear() {
    this.tw.clear(); this.ticks.clear();
    for (const o of [...this.props]) this.drop(o);
    this.running = 0;
  }
  async guard(fn) {
    this.running++;
    try { return await fn(); } catch (e) { console.error('[spectacles] failed', e); return null; } finally { this.running = Math.max(0, this.running - 1); }
  }
  /** settle an actor that stays on stage */
  settle(a, action = 'idle') { if (!a || a.dead) return; a.lift = 0; a.spin.set(0, 0, 0); a.boost = 1; a.setBoost(1); a.act(action); if (a.ch) { a.ch.root.visible = true; } }
  spotlight(at, dur, color = '#ff7ac8') {
    const s = makeSpotRing({ color, radius: 1.0, coneH: 7 }); s.root.position.set(at.x, 0, at.z); this.scene.add(s.root);
    let t = 0; this.tick((dt) => { t += dt; s.update(this.time); if (t > dur) { s.dispose(); return true; } return false; });
  }
  petalBurst(at, n = 40) {
    const cols = ['#ff2d55', '#ff5c8a', '#ff8fb0', '#e0123a', '#ffffff'];
    for (let i = 0; i < n; i++) { const a = rand(0, TAU), sp = rand(1.5, 4); this.fx.spawn('petal', { pos: at.clone().add(V(0, 0.4, 0)), vel: V(Math.cos(a) * sp, rand(2, 5), Math.sin(a) * sp * 0.6), gravity: 4, drag: 1.4, flutter: 4, life: rand(1.4, 2.2), size: rand(0.9, 1.4), spin: V(rand(-8, 8), rand(-8, 8), rand(-8, 8)), color: cols[i % cols.length], floor: 0.02 }); }
  }
  confetti(at, dir, n = 50) {
    const cols = ['#ffd23f', '#3ee0c8', '#ff4fa3', '#5ab8ff', '#7ee05a', '#ffffff', '#ff8a2a'];
    for (let i = 0; i < n; i++) { const d = dir.clone().add(V(rand(-0.4, 0.4), rand(-0.1, 0.4), rand(-0.3, 0.3))).normalize().multiplyScalar(rand(4, 9)); this.fx.spawn('petal', { pos: at.clone(), vel: d, gravity: 4.5, drag: 1.3, flutter: 5, life: rand(1.6, 2.6), size: rand(0.7, 1.1), spin: V(rand(-10, 10), rand(-10, 10), rand(-10, 10)), color: cols[i % cols.length], floor: 0.02 }); }
  }

  // ═══════════════════════════════════════ ROSA arrivals ═════════════════════════════════════════════════════════
  /** a random arrival from spectacles.rosaVariants, never the one that played last */
  pickRosa() {
    let all = this.C.rosaVariants;
    if (this.lowGfx()) { const light = all.filter((x) => ROSA_LIGHT.includes(x)); if (light.length) all = light; }
    const vs = all.length > 1 ? all.filter((x) => x !== this.lastRosa) : all;
    return vs[Math.min(vs.length - 1, Math.floor(this.rand() * vs.length))] || 'sprint';
  }
  /** the LOW graphics preset is on (set in config / the link, or switched on live by graphics.autoLow) */
  lowGfx() { const G = this.cfg.graphics || {}; return G.preset === 'low' || Number(G.fxScale ?? 1) <= 0.5 || G.weakPc === true; }
  /** a 2-core PC (graphics.weakPc): the Rosa arrival is the short, light kind — no spotlight cone, a small petal puff */
  lite() { return (this.cfg.graphics || {}).weakPc === true; }
  /**
   * Cartoon speed lines streaming off the back of a moving actor: ONE InstancedMesh (shared geometry + material).
   * Returns { stop() } — the lines shrink away and the mesh is removed.
   */
  speedLines(a, { n = 10, len = 1.5 } = {}) {
    const K = kit(), cnt = Math.max(4, Math.round(n * Math.min(1, this.fx?.scale || 1)));
    const im = new THREE.InstancedMesh(K.streak, K.streakMat, cnt); im.frustumCulled = false; im.renderOrder = 3;
    const seeds = Array.from({ length: cnt }, () => ({ y: rand(0.3, 1.9), side: rand(-0.45, 0.45), ph: Math.random(), l: rand(0.55, 1.35) }));
    this.add(im);
    const d = new THREE.Object3D(), prev = a.pos.clone(), dir = V(-1, 0, 0), mv = V(), side = V();
    let t = 0, k = 0, fading = false;
    this.tick((dt) => {
      t += dt;
      mv.copy(a.pos).sub(prev); prev.copy(a.pos);
      if (mv.lengthSq() > 1e-6) dir.lerp(mv.normalize(), 0.45).normalize();
      k = fading ? Math.max(0, k - dt * 5) : Math.min(1, k + dt * 8);
      side.set(-dir.z, 0, dir.x);
      const sc = a.scale || 1;
      for (let i = 0; i < cnt; i++) {
        const q = seeds[i], f = (t * 2.4 + q.ph) % 1;
        d.position.copy(a.pos).addScaledVector(dir, -(0.45 + f * 2.2)).addScaledVector(side, q.side);
        d.position.y = a.lift + q.y * sc;
        d.rotation.set(0, Math.atan2(-dir.z, dir.x), 0);
        d.scale.set(Math.max(0.001, len * q.l * k * (1 - f * 0.7)), 1, 1);
        d.updateMatrix(); im.setMatrixAt(i, d.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      if (fading && k <= 0) { this.drop(im); return true; }
      return false;
    });
    return { stop: () => { fading = true; } };
  }
  /**
   * The Rosa sender bursts in and ends standing at `to` (default the judge spot at the gate), facing the camera.
   * opts.line: the actors in line (the 'sprint' entrance bowls them over). Resolves { variant }.
   */
  rosaArrival(actor, { name = '', to = null, line = [], variant = null, fast = false } = {}) {
    return this.guard(async () => {
      if (!actor || actor.dead) return { variant: null };
      to = (to || JUDGE).clone(); to.y = 0;
      let v = variant && ROSA_VARIANTS.includes(variant) ? variant : null;
      if (!v) v = this.pickRosa();
      this.lastRosa = v;
      stopEmote(actor, true); actor.path = null; actor.cancelMotion?.(true); actor.lookCam = false;
      // 2-core PC (lite): always the short timing, no spotlight cone, a small petal puff and no sparkles — the laptop's
      // retest: a full Rosa pushed the browser from ~37 % to ~65 % CPU for 20 s+ and starved the voice
      const lite = this.lite();
      const k = fast || lite ? 0.6 : 1;
      if (!lite) this.spotlight(to, 2.6 * k + 1.2);
      await this['rosa_' + v](actor, to, { line, k });
      this.settle(actor, 'cheer'); placeActor(actor, to); actor.faceYaw(0); actor.yaw = actor.targetYaw = 0;
      if (lite) this.petalBurst(to, 10);
      else { this.petalBurst(to, fast ? 24 : 44); this.fx.sparkleBurst(to.clone().add(V(0, 1, 0)), 16, { color: '#ffd0ea' }); }
      this.play('tada');
      this.wait(0.9).then(() => { if (!actor.dead && actor.action === 'cheer') actor.act('idle'); });
      return { variant: v };
    });
  }
  async rosa_sprint(a, to, { line, k }) {
    const pts = [V(7.5, 0, 0.9), V(4.0, 0, -0.1), V(3.95, 0, -2.6), to.clone().add(V(0.9, 0, 0.15)), to];
    const segs = []; let total = 0;
    for (let i = 1; i < pts.length; i++) { const l = pts[i].distanceTo(pts[i - 1]); segs.push(l); total += l; }
    const at = (d) => { for (let i = 0; i < segs.length; i++) { if (d <= segs[i] || i === segs.length - 1) return { p: pts[i].clone().lerp(pts[i + 1], clamp(d / segs[i], 0, 1)), dir: pts[i + 1].clone().sub(pts[i]) }; d -= segs[i]; } return { p: to.clone(), dir: V(0, 0, -1) }; };
    placeActor(a, pts[0]); a.expr = 'determined'; a.act('sprint', { speed: 1.5 });
    if (a.ch) a.ch.root.visible = true;
    const bumped = new Set(); let lastDust = 0;
    const lite = this.lite();          // 2-core PC: less dust, no BONK! labels / stars (each label is a new texture)
    const dur = 1.9 * k;
    this.play('whoosh');
    const lines = this.speedLines(a);
    await this.tween(dur, (u) => {
      const d = total * (u < 0.85 ? u / 0.85 * 0.92 : 0.92 + (u - 0.85) / 0.15 * 0.08);
      const { p, dir } = at(d); placeActor(a, p);
      if (u > 0.85) a.lift = Math.sin(Math.PI * (u - 0.85) / 0.15) * 0.6;          // the dive
      a.yaw = a.targetYaw = Math.atan2(dir.x, dir.z);
      if (this.time - lastDust > (lite ? 0.25 : 0.08)) { lastDust = this.time; this.fx.dust(p.clone(), 2, { size: 0.45, speed: 0.8, life: 0.6 }); }
      for (const o of line) if (o && o !== a && !o.dead && !bumped.has(o) && Math.hypot(o.pos.x - p.x, o.pos.z - p.z) < 1.0) { bumped.add(o); this.bowl(o, Math.sign(o.pos.x - p.x) || 1, lite); }
    });
    lines.stop();
    this.fx.dust(to.clone(), 10, { size: 0.7 }); this.play('land');
  }
  /** a person in line gets bowled over like a pin, then gets back up */
  bowl(o, side, lite = false) {
    this.play('clank');
    if (!lite) this.label('BONK!', o.headWorld(V(), 0.3), { color: '#ffd23f', h: 0.45, dur: 0.8 });
    const prev = { action: o.action, params: o.params, expr: o.expr };
    o.act('fall'); o.expr = 'shocked';
    if (!lite) this.fx.starsBurst(o.headWorld(V(), 0), 5, { speed: 2, size: 0.5 });
    this.tween(0.25, (u) => { o.spin.z = -side * 1.35 * easeOutCubic(u); o.lift = Math.sin(Math.PI * u) * 0.2; })
      .then(() => this.wait(0.65))
      .then(() => this.tween(0.35, (u) => { o.spin.z = -side * 1.35 * (1 - smooth(u)); }))
      .then(() => { o.spin.z = 0; o.lift = 0; if (!o.dead) { o.act(prev.action === 'fall' ? 'idle' : prev.action, prev.params); o.expr = 'sad'; } });
  }
  async rosa_parachute(a, to, { k }) {
    const g = new THREE.Group();
    const [c, gg] = [document.createElement('canvas'), null]; c.width = 512; c.height = 64; const x2 = c.getContext('2d');
    for (let i = 0; i < 8; i++) { x2.fillStyle = i % 2 ? '#ffffff' : '#ff2d6a'; x2.fillRect(i * 64, 0, 64, 64); }
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.25, 24, 8, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex, side: THREE.DoubleSide, roughness: 0.7 }));
    canopy.scale.y = 0.6; g.add(canopy);
    const lp = []; for (let i = 0; i < 6; i++) { const ang = (i / 6) * TAU; lp.push(V(Math.cos(ang) * 1.2, 0, Math.sin(ang) * 1.2), V(Math.cos(ang) * 0.25, -1.55, Math.sin(ang) * 0.15)); }
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: '#ffffff' })));
    const rose = makeLabelSprite('🌹', { worldH: 0.6, color: '#ffffff', h: 120 }); rose.position.y = 0.85; g.add(rose);
    this.add(g);
    if (a.ch) a.ch.root.visible = true;
    a.act('cheer'); a.expr = 'grin'; a.yaw = a.targetYaw = 0;
    const H = 9, dur = 2.1 * k;
    this.play('whistle', 1);
    await this.tween(dur, (u) => {
      const e = 1 - Math.pow(1 - u, 1.7);
      placeActor(a, V(to.x + Math.sin(u * 5) * 0.4 * (1 - u), H * (1 - e), to.z));
      a.spin.z = Math.sin(this.time * 4) * 0.18 * (1 - u);
      g.position.set(a.pos.x, a.lift + 2.0 * (a.scale || 1) + 1.55, a.pos.z); g.rotation.z = a.spin.z;
      if (Math.random() < 0.3) this.fx.spawn('petal', { pos: g.position.clone().add(V(rand(-1, 1), 0, rand(-0.5, 0.5))), vel: V(rand(-0.5, 0.5), -1, 0), gravity: 1, drag: 1.5, flutter: 4, life: 2, size: 1, color: pickOne(['#ff2d55', '#ff8fb0']), floor: 0.02 });
    });
    a.spin.z = 0; this.fx.dust(to.clone(), 8); this.play('land');
    const p0 = g.position.clone();
    this.tween(0.6, (u) => { g.position.set(p0.x + u * 1.2, p0.y - u * 1.6, p0.z); g.scale.set(1 + u * 0.3, Math.max(0.05, 1 - u), 1 + u * 0.3); g.rotation.z = -u * 0.8; }).then(() => this.drop(g));
    void gg;
  }
  async rosa_cannon(a, to, { k }) {
    const C = this.roseCannon(); const base = V(4.3, 0, 0.6); C.position.copy(base); this.add(C);
    C.lookAt(V(to.x, 0, to.z)); C.userData.barrel.rotation.x = -0.75;
    if (a.ch) a.ch.root.visible = false;
    await this.tween(0.3 * k, (u) => { C.scale.setScalar(Math.max(0.01, easeOutBack(u))); });
    await this.tween(0.25 * k, (u) => { C.position.y = Math.sin(u * 50) * 0.03; });
    C.updateMatrixWorld(true);
    const m = V(0, 0, 1.4).applyMatrix4(C.userData.barrel.matrixWorld);
    this.play('cannon'); this.play('boom', 0.4); window.dispatchEvent(new CustomEvent('itt:kick', { detail: { strength: 0.4 } }));
    this.fx.dust(m, 12, { size: 0.8, color: '#ffd0e6' }); this.petalBurst(m, 30);
    if (a.ch) a.ch.root.visible = true;
    a.act('fly', { variant: 'superman' }); a.expr = 'grin';
    const mid = m.clone().lerp(to, 0.5); mid.y = Math.max(m.y, 0) + 3.2;
    const q = V();
    await this.tween(1.0 * k, (u) => {
      const a1 = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      q.set(m.x * a1 + mid.x * b + to.x * c, m.y * a1 + mid.y * b + to.y * c, m.z * a1 + mid.z * b + to.z * c);
      placeActor(a, q); a.yaw = a.targetYaw = Math.atan2(to.x - m.x, to.z - m.z); a.spin.x = -u * TAU;
    });
    a.spin.x = 0; a.act('crouch', { depth: 0.7, hands: 'floor' });
    this.fx.dust(to.clone(), 14, { size: 0.8, speed: 2.2 }); this.play('land'); this.play('thud');
    await this.wait(0.3 * k);
    this.tween(0.35, (u) => { C.scale.setScalar(Math.max(0.01, 1 - u)); }).then(() => this.drop(C));
  }
  roseCannon() {
    const g = new THREE.Group();
    const barrel = new THREE.Group(); barrel.position.y = 0.75; g.add(barrel);
    const tube = mesh(new THREE.CylinderGeometry(0.38, 0.5, 1.7, 18), S('#ff4fa3', { roughness: 0.35 })); tube.rotation.x = Math.PI / 2; tube.position.z = 0.4; barrel.add(tube);
    const lip = mesh(new THREE.TorusGeometry(0.4, 0.08, 8, 18), S('#ffffff')); lip.position.z = 1.25; barrel.add(lip);
    const back = mesh(new THREE.SphereGeometry(0.5, 14, 10), S('#e0123a')); back.position.z = -0.4; barrel.add(back);
    for (const s of [-1, 1]) { const w = mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16), S('#ffd23f')); w.rotation.z = Math.PI / 2; w.position.set(s * 0.56, 0.42, 0); g.add(w); }
    g.userData.barrel = barrel;
    return g;
  }
  async rosa_bloom(a, to, { k }) {
    const g = new THREE.Group(); g.position.set(to.x, 0, to.z);
    const stem = mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.6, 8), S('#2fa34a')); stem.position.y = 0.3; g.add(stem);
    for (const s of [-1, 1]) { const leaf = mesh(new THREE.SphereGeometry(0.3, 10, 6), S('#3fc45a')); leaf.scale.set(1.6, 0.25, 0.7); leaf.position.set(s * 0.45, 0.2, 0); leaf.rotation.z = s * 0.4; g.add(leaf); }
    const petals = [];
    const pm = S('#ff2d55', { side: THREE.DoubleSide, roughness: 0.45 }), pm2 = S('#e0123a', { side: THREE.DoubleSide, roughness: 0.45 });
    for (let i = 0; i < 6; i++) {
      const piv = new THREE.Group(); piv.rotation.order = 'YXZ'; piv.position.y = 0.5; piv.rotation.y = (i / 6) * TAU; piv.rotation.x = -0.22; g.add(piv);
      const p = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), i % 2 ? pm : pm2); p.scale.set(0.95, 1.75, 0.22); p.position.set(0, 1.05, 0.5); p.castShadow = true; piv.add(p); petals.push(piv);
    }
    this.add(g);
    g.scale.setScalar(0.01);
    placeActor(a, to); a.yaw = a.targetYaw = 0;
    if (a.ch) a.ch.root.visible = false;
    this.play('whirr', 0.5);
    await this.tween(0.5 * k, (u) => { g.scale.setScalar(Math.max(0.01, easeOutBack(u))); g.rotation.y = u * 1.5; });
    await this.tween(0.25 * k, (u) => { g.scale.set(1 + Math.sin(u * 20) * 0.05, 1, 1 + Math.sin(u * 20) * 0.05); });
    // bloom!
    if (a.ch) a.ch.root.visible = true;
    a.act('cheer'); a.expr = 'grin';
    this.play('pop'); this.play('harp');
    this.fx.sparkleBurst(V(to.x, 1.6, to.z), 24, { color: '#ffd0ea', speed: 3.5 });
    await this.tween(0.45 * k, (u) => { petals.forEach((p) => { p.rotation.x = lerp(-0.22, 1.25, easeOutBack(u)); }); });
    await this.wait(0.35 * k);
    this.tween(0.45, (u) => { g.scale.set(1 - u * 0.9, Math.max(0.01, 1 - u), 1 - u * 0.9); }).then(() => this.drop(g));
  }

  /** rolls in on a pink skateboard along the front of the line, kickflips onto the spot; the board shoots off */
  async rosa_skate(a, to, { k }) {
    const K = kit(), board = new THREE.Group();
    board.add(kmesh(K.deck, K.deckMat));
    board.add(instanced(K.wheel, K.yellow, [V(-0.13, -0.07, 0.36), V(0.13, -0.07, 0.36), V(-0.13, -0.07, -0.36), V(0.13, -0.07, -0.36)], new THREE.Euler(0, 0, Math.PI / 2)));
    this.add(board);
    const p0 = V(7.6, 0, to.z + 0.85), p1 = V(to.x + 1.25, 0, to.z + 0.8);
    const dir = p1.clone().sub(p0).normalize(), yaw = Math.atan2(dir.x, dir.z);
    if (a.ch) a.ch.root.visible = true;
    a.act('surprised'); a.expr = 'grin';
    const ride = (p, lift, flip = 0) => {
      placeActor(a, V(p.x, lift + 0.16, p.z));
      board.position.set(p.x, lift + 0.11, p.z); board.rotation.set(0, yaw, flip, 'YXZ');
    };
    a.yaw = a.targetYaw = yaw + Math.PI / 2;               // skater stance: sideways on the board
    this.play('whirr', 0.6);
    const lines = this.speedLines(a, { n: 7, len: 1.1 });
    let lastDust = 0;
    await this.tween(1.15 * k, (u) => {
      const p = p0.clone().lerp(p1, 1 - Math.pow(1 - u, 1.6));
      ride(p, 0); a.spin.z = Math.sin(this.time * 7) * 0.06;
      if (this.time - lastDust > 0.1) { lastDust = this.time; this.fx.dust(p.clone(), 1, { size: 0.35, speed: 0.6, life: 0.5 }); }
    });
    lines.stop(); a.spin.z = 0;
    // the ollie + kickflip onto the spot
    this.play('whoosh'); a.act('cheer');
    await this.tween(0.6 * k, (u) => {
      const p = p1.clone().lerp(to, u), h = Math.sin(Math.PI * u) * 1.1;
      ride(p, h, u * TAU);
      a.yaw = a.targetYaw = lerp(yaw + Math.PI / 2, 0, smooth(u));
    });
    placeActor(a, to); this.fx.dust(to.clone(), 8, { size: 0.6 }); this.play('land');
    // the board rolls away off screen, shrinking
    const b0 = board.position.clone();
    this.tween(0.5, (u) => { board.position.set(b0.x + u * 3.2, 0.11 + Math.sin(Math.PI * u) * 0.5, b0.z + u * 0.6); board.rotation.x = u * 5; board.scale.setScalar(Math.max(0.01, 1 - u)); }).then(() => this.drop(board));
  }
  /** a pink-gold beam drops from the sky, sparkles swirl up it, and they zap into place */
  async rosa_teleport(a, to, { k }) {
    const K = kit(), g = new THREE.Group(); g.position.set(to.x, 0, to.z);
    const beam = new THREE.Mesh(K.beam, K.beamMat); beam.position.y = 4.5; beam.renderOrder = 2; g.add(beam);
    const ring = new THREE.Mesh(K.ring, K.ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.04; g.add(ring);
    this.add(g);
    placeActor(a, to); a.yaw = a.targetYaw = 0;
    if (a.ch) a.ch.root.visible = false;
    a.boost = a.boostTarget = 0.02;
    this.play('whirr', 0.4);
    beam.scale.set(0.01, 1, 0.01);
    await this.tween(0.25 * k, (u) => { const s = Math.max(0.01, easeOutBack(u)); beam.scale.set(s, 1, s); ring.scale.setScalar(Math.max(0.01, u)); });
    let last = 0;
    await this.tween(0.55 * k, (u) => {
      ring.rotation.z = u * 6;
      if (this.time - last > 0.06) { last = this.time; const ang = u * 14, h = 0.2 + u * 2.4; this.fx.sparkleBurst(V(to.x + Math.cos(ang) * 0.55, h, to.z + Math.sin(ang) * 0.4), 3, { color: pickOne(['#ffd0ea', '#fff3a0', '#ffffff']), speed: 0.8, size: 0.55 }); }
    });
    // ZAP
    if (a.ch) a.ch.root.visible = true;
    a.act('cheer'); a.expr = 'grin';
    this.play('pop'); this.play('ding');
    this.fx.sparkleBurst(V(to.x, 1.2, to.z), 22, { color: '#fff4b0', speed: 3.2 });
    await this.tween(0.35 * k, (u) => { a.boost = a.boostTarget = Math.max(0.02, easeOutBack(u)); ring.rotation.z += 0.3; });
    a.boost = a.boostTarget = 1;
    this.tween(0.3, (u) => { const s = Math.max(0.01, 1 - u); beam.scale.set(s, 1 + u * 0.4, s); ring.scale.setScalar(Math.max(0.01, 1 - u)); }).then(() => this.drop(g));
  }
  /** jetpacks down from the sky on two little flames and touches down with a puff */
  async rosa_jetpack(a, to, { k }) {
    const K = kit(), pack = new THREE.Group();
    // the tanks stick out past the shoulders and the flames reach past the feet, so it reads from the front too
    pack.add(instanced(K.tank, K.tankMat, [V(-0.27, 0, 0), V(0.27, 0, 0)]));
    const flames = instanced(K.flame, K.flameMat, [V(-0.27, -0.75, 0), V(0.27, -0.75, 0)], new THREE.Euler(Math.PI, 0, 0));
    pack.add(flames);
    this.add(pack);
    const from = V(6.2, 6.8, to.z + 1.6), mid = V(to.x + 2.6, 3.4, to.z + 0.9), q = V();
    if (a.ch) a.ch.root.visible = true;
    a.act('cheer'); a.expr = 'grin';
    const sc = a.scale || 1;
    const follow = () => {
      const f = V(Math.sin(a.yaw), 0, Math.cos(a.yaw));
      pack.position.set(a.pos.x - f.x * 0.3 * sc, a.lift + 1.2 * sc, a.pos.z - f.z * 0.3 * sc); pack.rotation.set(a.spin.x, a.yaw, a.spin.z, 'YXZ');
      const fl = 0.75 + Math.sin(this.time * 47) * 0.2 + Math.sin(this.time * 31) * 0.1;
      flames.scale.set(1, fl * pack.userData.thrust, 1); flames.position.y = -0.25 * (1 - fl * pack.userData.thrust);
    };
    pack.userData.thrust = 1;
    this.play('whoosh');
    let lastPuff = 0;
    await this.tween(1.55 * k, (u) => {
      const e = 1 - Math.pow(1 - u, 2.2), a1 = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
      q.set(from.x * a1 + mid.x * b + to.x * c, from.y * a1 + mid.y * b + to.y * c, from.z * a1 + mid.z * b + to.z * c);
      placeActor(a, q);
      a.yaw = a.targetYaw = lerp(-1.35, -0.7, smooth(u)); a.spin.z = Math.sin(this.time * 5) * 0.12 * (1 - u); a.spin.x = 0.25 * (1 - u);   // side-on: the pack + flames show
      follow();
      if (this.time - lastPuff > 0.07) { lastPuff = this.time; this.fx.dust(V(pack.position.x, pack.position.y - 0.6, pack.position.z), 1, { color: '#ffe2b0', size: 0.4, speed: 0.4, life: 0.5 }); }
    });
    a.spin.set(0, 0, 0); placeActor(a, to);
    this.fx.dust(to.clone(), 12, { size: 0.75, speed: 2 }); this.play('land');
    // engine off: the flames die down, the jetpack pops off the back and shrinks away
    await this.tween(0.3 * k, (u) => { pack.userData.thrust = Math.max(0.01, 1 - u); a.yaw = a.targetYaw = lerp(-0.7, 0, smooth(u)); follow(); });
    const p0 = pack.position.clone();
    this.tween(0.45, (u) => { pack.position.set(p0.x + u * 0.8, p0.y + Math.sin(Math.PI * u) * 0.9, p0.z - u * 0.4); pack.rotation.z = u * 4; pack.scale.setScalar(Math.max(0.01, 1 - u)); }).then(() => this.drop(pack));
  }
  /** drops onto a trampoline beside the line, boings up with a front flip, and sticks the landing on the spot */
  async rosa_trampoline(a, to, { k }) {
    const K = kit(), tr = new THREE.Group();
    const P = V(to.x + 0.95, 0, to.z + 1.0);            // just in front of the line, in the wide shot
    tr.position.copy(P);
    const hoop = kmesh(K.hoop, K.blue); hoop.rotation.x = -Math.PI / 2; hoop.position.y = 0.34; tr.add(hoop);
    const pad = new THREE.Mesh(K.pad, K.padMat); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.33; tr.add(pad);
    tr.add(instanced(K.leg, K.blue, [V(0.5, 0.17, 0.5), V(-0.5, 0.17, 0.5), V(0.5, 0.17, -0.5), V(-0.5, 0.17, -0.5)]));
    this.add(tr);
    await this.tween(0.25 * k, (u) => tr.scale.setScalar(Math.max(0.01, easeOutBack(u))));
    if (a.ch) a.ch.root.visible = true;
    a.act('surprised'); a.expr = 'shocked'; a.yaw = a.targetYaw = -0.5;
    this.play('whistle', 1);
    await this.tween(0.5 * k, (u) => placeActor(a, V(P.x, 0.34 + 7 * (1 - easeInQuad(u)), P.z)));
    // BOING: the mat squashes, then launches them
    this.play('boing'); this.play('pop');
    await this.tween(0.16 * k, (u) => { const d = Math.sin(Math.PI * u); pad.position.y = 0.33 - d * 0.22; a.lift = 0.34 - d * 0.22; });
    pad.position.y = 0.33;
    this.label('BOING!', V(P.x, 2.6, P.z), { color: '#7af0ff', h: 0.5, dur: 0.8 });
    a.act('cheer'); a.expr = 'grin';
    await this.tween(0.85 * k, (u) => {
      const p = P.clone().lerp(to, smooth(u));
      placeActor(a, V(p.x, 0.34 * (1 - u) + Math.sin(Math.PI * u) * 2.2, p.z));
      a.spin.x = smooth(u) * TAU; a.yaw = a.targetYaw = lerp(-0.5, 0, u);          // upside down at the top of the arc
    });
    a.spin.x = 0; a.act('crouch', { depth: 0.6, hands: 'floor' });
    this.fx.dust(to.clone(), 10, { size: 0.7 }); this.play('land');
    await this.wait(0.2 * k);
    this.tween(0.3, (u) => tr.scale.setScalar(Math.max(0.01, 1 - u))).then(() => this.drop(tr));
  }
  /** a manhole cover rattles, pops off spinning, and they spring up out of the road onto their spot */
  async rosa_manhole(a, to, { k }) {
    const K = kit(), g = new THREE.Group(); g.position.set(to.x, 0, to.z);
    const hole = new THREE.Mesh(K.hole, K.holeMat); hole.rotation.x = -Math.PI / 2; hole.position.y = 0.012; g.add(hole);
    const lid = kmesh(K.lid, K.lidMat); lid.position.y = 0.045; g.add(lid);
    this.add(g);
    placeActor(a, V(to.x, -2.3, to.z)); a.yaw = a.targetYaw = 0;
    if (a.ch) a.ch.root.visible = false;
    await this.tween(0.2 * k, (u) => g.scale.setScalar(Math.max(0.01, easeOutBack(u))));
    this.play('clank');
    await this.tween(0.4 * k, (u) => { lid.position.y = 0.045 + Math.abs(Math.sin(u * 30)) * 0.06 * u; lid.rotation.z = Math.sin(u * 40) * 0.06; });
    // POP
    this.play('pop'); this.play('clank'); window.dispatchEvent(new CustomEvent('itt:kick', { detail: { strength: 0.25 } }));
    this.fx.dust(V(to.x, 0.1, to.z), 12, { size: 0.7, speed: 2 });
    const l0 = lid.position.clone();
    this.tween(0.75, (u) => { lid.position.set(l0.x - u * 1.6, l0.y + Math.sin(Math.PI * u) * 2.4, l0.z + u * 0.5); lid.rotation.set(u * 9, 0, u * 4); lid.scale.setScalar(Math.max(0.01, 1 - u * u)); });
    if (a.ch) a.ch.root.visible = true;
    a.act('cheer'); a.expr = 'grin';
    await this.tween(0.55 * k, (u) => { a.lift = -2.3 + 3.0 * Math.sin(Math.PI * 0.5 * Math.min(1, u * 1.25)) - (u > 0.8 ? (u - 0.8) / 0.2 * 0.7 : 0); });
    a.lift = 0; this.fx.sparkleBurst(V(to.x, 1.4, to.z), 12, { color: '#ffd0ea' }); this.play('land');
    await this.wait(0.15 * k);
    this.tween(0.3, (u) => g.scale.setScalar(Math.max(0.01, 1 - u))).then(() => this.drop(g));
  }

  // ═══════════════════════════════════════ verdict gags ══════════════════════════════════════════════════════════
  pickGag(kind, { mood = '', gatekeeper = null } = {}) {
    const ok = Object.entries(GAGS).filter(([, g]) => g.kind === kind && (!g.needsGk || gatekeeper) && (!g.needsTown || this.town));
    let list = ok.filter(([id]) => id !== this.lastGag);
    if (!list.length) list = ok;
    if (!list.length) return null;
    const w = list.map(([, g]) => g.w * (g.moods[mood] || 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0);
    for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i][0]; }
    return list[list.length - 1][0];
  }
  /** play a weird verdict animation. Resolves { id, exited, jailed }. */
  verdictGag(kind, { actor, gatekeeper = null, mood = '', key = null, name = '', role = '', id = null } = {}) {
    return this.guard(async () => {
      if (!this.C.gags || !actor || actor.dead) return { id: null, exited: false, jailed: false };
      const gid = id && GAGS[id] ? id : this.pickGag(kind, { mood, gatekeeper });
      if (!gid) return { id: null, exited: false, jailed: false };
      this.lastGag = gid;
      stopEmote(actor, true); actor.path = null; actor.cancelMotion?.(true);
      const exited = await this['gag_' + gid](actor, gatekeeper);
      let jailed = false;
      if (exited && GAGS[gid].kind === 'jail' && this.town && key != null) { await this.town.jail({ key, name, role, spec: actor.spec }); jailed = true; }
      if (!exited) this.settle(actor, actor.action === 'cheer' ? 'idle' : actor.action);
      return { id: gid, exited: !!exited, jailed };
    });
  }

  // ── ACCEPT ──
  async gag_confettiCannon(a) {
    const at = a.pos.clone(), cans = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(at.x + s * 1.35, -1, at.z + 0.2);
      const tube = mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.9, 14), S(s < 0 ? '#ffd23f' : '#3ee0c8')); tube.position.y = 0.45; g.add(tube);
      const ring = mesh(new THREE.TorusGeometry(0.23, 0.05, 6, 14), S('#ff4fa3')); ring.rotation.x = Math.PI / 2; ring.position.y = 0.9; g.add(ring);
      g.rotation.z = s * 0.45; this.add(g); cans.push({ g, s });
    }
    a.act('surprised'); a.expr = 'shocked';
    await this.tween(0.3, (u) => cans.forEach(({ g }) => { g.position.y = lerp(-1, 0, easeOutBack(u)); }));
    for (const { g, s } of cans) { const mouth = g.localToWorld(V(0, 0.95, 0)); this.confetti(mouth, V(-s * 0.5, 1, 0.15), 60); this.fx.sparkleBurst(mouth, 10, { speed: 3 }); }
    this.play('boom', 0.3); this.play('tada');
    playEmote(a, 'cheer', { sfx: false }); a.expr = 'grin';
    this.wait(0.5).then(() => { for (const { g, s } of cans) this.confetti(g.localToWorld(V(0, 0.95, 0)), V(-s * 0.3, 1, 0.1), 40); this.play('pop'); });
    await this.wait(1.5);
    await this.tween(0.3, (u) => cans.forEach(({ g }) => { g.position.y = lerp(0, -1.1, easeInQuad(u)); }));
    cans.forEach(({ g }) => this.drop(g));
    return false;
  }
  async gag_redCarpet(a) {
    const from = a.pos.clone(), end = V(from.x, 0, GATE_Z + 0.55), len = from.z - end.z + 1.1;
    const g = new THREE.Group(); g.position.set(from.x, 0.015, from.z + 0.6);
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.03, 1), S('#d01030', { roughness: 0.8 })); carpet.position.z = -0.5; g.add(carpet);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.035, 1), S('#ffd23f')); e.position.set(s * 0.62, 0.002, -0.5); g.add(e); }
    this.add(g); g.scale.z = 0.001;
    this.play('whoosh');
    await this.tween(0.45, (u) => { g.scale.z = Math.max(0.001, easeOutCubic(u) * len); });
    a.yaw = a.targetYaw = 0; a.expr = 'smug';
    playEmote(a, 'glide', { sfx: false, loops: 1 });
    this.play('harp');
    let sp = 0;
    await this.tween(2.2, (u) => { a.pos.z = lerp(from.z, end.z, smooth(u)); if ((sp += 1) % 4 === 0) this.fx.spawn('glitter', { pos: V(a.pos.x + rand(-0.4, 0.4), rand(0.1, 0.6), a.pos.z), vel: V(0, 0.6, 0), gravity: -0.3, life: 0.8, size: 1.2, color: pickOne(['#ffd23f', '#fff1a8']) }); });
    this.fx.sparkleBurst(V(a.pos.x, 1.2, a.pos.z), 14, { color: '#ffd23f' });
    this.tween(0.4, (u) => { g.scale.z = Math.max(0.001, len * (1 - u)); }).then(() => this.drop(g));
    stopEmote(a); a.act('wave');
    return false;
  }

  // ── DENY ──
  goose() {
    const g = new THREE.Group(), W = S('#ffffff', { roughness: 0.7 }), O = S('#ff8a1a'), K = S('#1d1b22');
    const body = new THREE.Group(); g.add(body);
    const torso = mesh(new THREE.SphereGeometry(0.42, 14, 10), W, 0, 0.72, 0); torso.scale.set(0.95, 0.8, 1.35); body.add(torso);
    const tail = mesh(new THREE.ConeGeometry(0.2, 0.4, 8), W, 0, 0.85, -0.58); tail.rotation.x = -1.9; body.add(tail);
    const neck = new THREE.Group(); neck.position.set(0, 0.9, 0.42); body.add(neck);
    neck.add(mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.75, 8), W, 0, 0.36, 0));
    const head = mesh(new THREE.SphereGeometry(0.16, 12, 10), W, 0, 0.78, 0.05); neck.add(head);
    const beak = mesh(new THREE.ConeGeometry(0.07, 0.26, 8), O, 0, 0.76, 0.27); beak.rotation.x = Math.PI / 2; neck.add(beak);
    for (const s of [-1, 1]) { neck.add(mesh(new THREE.SphereGeometry(0.035, 6, 6), K, s * 0.1, 0.83, 0.15)); }
    const legs = [-1, 1].map((s) => { const l = new THREE.Group(); l.position.set(s * 0.16, 0.42, 0.05); l.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), O, 0, -0.21, 0)); const f = mesh(new THREE.BoxGeometry(0.16, 0.03, 0.2), O, 0, -0.41, 0.06); l.add(f); g.add(l); return l; });
    g.scale.setScalar(1.25);
    g.userData.anim = (t, run) => { body.rotation.z = Math.sin(t * 16) * 0.14; body.position.y = Math.abs(Math.sin(t * 16)) * 0.06; legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 16 + i * Math.PI) * 0.7; }); neck.rotation.x = run ? 0.9 + Math.sin(t * 30) * 0.15 : Math.sin(t * 3) * 0.2; };
    return g;
  }
  async gag_gooseChase(a) {
    const G = this.goose(); const at = a.pos.clone();
    G.position.set(at.x - 5.5, 0, at.z + 0.4); this.add(G);
    G.rotation.y = Math.PI / 2;
    const stopAnim = this.tick((dt, t) => { G.userData.anim(t, true); });
    this.honk();
    await this.tween(0.9, (u) => { G.position.x = lerp(at.x - 5.5, at.x - 1.3, u); });
    this.honk(); this.label('HONK!', V(at.x - 1.2, 2.2, at.z + 0.4), { color: '#ffffff', stroke: '#ff8a1a', h: 0.8, dur: 0.9 });
    a.expr = 'terrified'; a.act('surprised'); a.faceTowards(G.position);
    this.play('buzzer');
    await this.wait(0.35);
    a.act('sprint', { speed: 1.6 }); a.yaw = a.targetYaw = Math.PI / 2;
    const ax = a.pos.x, gx = G.position.x;
    let ld = 0;
    await this.tween(1.6, (u) => {
      a.pos.x = ax + easeInQuad(u) * 9; G.position.x = gx + easeInQuad(u) * 9.2;
      if (this.time - ld > 0.09) { ld = this.time; this.fx.dust(a.pos.clone(), 2, { size: 0.5, speed: 0.7, life: 0.6 }); }
      if (u > 0.3 && u < 0.32) this.honk();
    });
    stopAnim(); this.drop(G); hideActor(a);
    return true;
  }
  async gag_ufo(a) {
    const U = new THREE.Group();
    const disc = mesh(new THREE.SphereGeometry(1.4, 24, 12), S('#c9d3e0', { metalness: 0.8, roughness: 0.25 })); disc.scale.y = 0.28; U.add(disc);
    const dome = mesh(new THREE.SphereGeometry(0.62, 18, 10, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#7af0ff', transparent: true, opacity: 0.7, roughness: 0.1, emissive: '#2aa8c8', emissiveIntensity: 0.4 }), 0, 0.22, 0); U.add(dome);
    const bulbs = [];
    for (let i = 0; i < 10; i++) { const ang = (i / 10) * TAU; const b = mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? '#ffd23f' : '#ff4fa3', toneMapped: false }), Math.cos(ang) * 1.3, 0, Math.sin(ang) * 1.3); U.add(b); bulbs.push(b); }
    const beamH = 6;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.1, beamH, 20, 1, true), new THREE.MeshBasicMaterial({ color: '#8dff7a', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
    beam.position.y = -beamH / 2; U.add(beam);
    const at = a.pos.clone(), hover = 6.2;
    U.position.set(at.x + 6, 13, at.z); this.add(U);
    const spinT = this.tick((dt) => { U.rotation.y += dt * 3; });
    this.play('whirr', 1.6);
    await this.tween(0.8, (u) => { const e = easeOutCubic(u); U.position.set(lerp(at.x + 6, at.x, e), lerp(13, hover, e), at.z); U.rotation.z = (1 - e) * 0.4; });
    a.expr = 'shocked'; a.act('surprised'); a.lookCam = false;
    await this.tween(0.2, (u) => { beam.material.opacity = 0.32 * u; });
    a.act('fly', { variant: 'flail' });
    this.play('cosmic', 1.4);
    await this.tween(1.35, (u) => { const e = easeInQuad(u); a.lift = e * (hover - 1.4); a.spin.y = u * TAU * 2; a.boost = lerp(1, 0.25, e); a.boostTarget = a.boost; if (Math.random() < 0.5) this.fx.spawn('glitter', { pos: V(at.x + rand(-0.7, 0.7), rand(0, hover - 0.5), at.z + rand(-0.5, 0.5)), vel: V(0, 2, 0), gravity: 0, life: 0.6, size: 1.2, color: '#b8ff9a' }); });
    hideActor(a); a.boost = 1; a.setBoost(1); a.spin.set(0, 0, 0); a.lift = 0;
    await this.tween(0.2, (u) => { beam.material.opacity = 0.32 * (1 - u); });
    this.play('whoosh');
    const p0 = U.position.clone(), p1 = this.skyPoint(at.x > 0 ? -0.6 : 0.6, 0.85, 34);
    await this.tween(0.5, (u) => { U.position.lerpVectors(p0, p1, easeInQuad(u)); U.scale.setScalar(1 - u * 0.6); });
    this.ding(p1, 1.6);
    spinT(); this.drop(U);
    return true;
  }
  async gag_trapdoor(a) {
    const at = a.pos.clone(), g = new THREE.Group(); g.position.set(at.x, 0.012, at.z);
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ color: '#0b0a10' })); hole.rotation.x = -Math.PI / 2; g.add(hole);
    const fm = S('#ffd23f'), fm2 = S('#1d1b22');
    [[0, 0.68, 1.46, 0.08], [0, -0.68, 1.46, 0.08], [0.68, 0, 0.08, 1.46], [-0.68, 0, 0.08, 1.46]].forEach(([x, z, w, d], i) => { const f = mesh(new THREE.BoxGeometry(w, 0.05, d), i % 2 ? fm2 : fm, x, 0.02, z); g.add(f); });
    const lids = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.65, 0.02, 0); const lid = mesh(new THREE.BoxGeometry(0.65, 0.05, 1.3), S('#8a5a32'), -s * 0.325, 0, 0); p.add(lid); g.add(p); return { p, s }; });
    g.scale.setScalar(0.01); this.add(g);
    await this.tween(0.2, (u) => g.scale.setScalar(Math.max(0.01, easeOutBack(u))));
    a.expr = 'shocked'; a.act('surprised');
    this.label('?!', a.headWorld(V(), 0.4), { color: '#ffd23f', h: 0.7, dur: 0.6 });
    await this.wait(0.35);
    this.play('creak');
    await this.tween(0.15, (u) => lids.forEach(({ p, s }) => { p.rotation.z = s * -1.9 * u; }));
    a.act('fly', { variant: 'flail' }); this.play('whistle', 0.8);
    await this.tween(0.55, (u) => { a.lift = -easeInQuad(u) * 3.2; a.spin.y = u * 4; });
    hideActor(a); a.lift = 0; a.spin.set(0, 0, 0);
    await this.wait(0.15);
    await this.tween(0.15, (u) => lids.forEach(({ p, s }) => { p.rotation.z = s * -1.9 * (1 - u); }));
    this.play('thud'); this.fx.dust(at.clone(), 10, { size: 0.6 });
    await this.wait(0.3);
    await this.tween(0.2, (u) => g.scale.setScalar(Math.max(0.01, 1 - u)));
    this.drop(g);
    return true;
  }
  async gag_pigeonLift(a) {
    const P = makeCreature('pigeon', { id: 'gagPigeon', scale: 2.4, color: '#9aa3b5' });
    this.scene.add(P.root); const holder = new THREE.Group(); holder.userData.dispose = () => { P.dispose(); holder.removeFromParent(); }; this.add(holder);
    const at = a.pos.clone(), hover = V(at.x, 2.0 * (a.scale || 1) * 0.35 + 1.1, at.z);
    const start = V(at.x - 6, 7, at.z + 1);
    let pt = 0;
    const anim = this.tick((dt) => { pt += dt; P.pose('flap', pt, {}); P.face('neutral', pt); });
    P.root.position.copy(start); P.root.rotation.y = Math.PI / 2;
    this.play('tweet');
    // shrink!
    a.expr = 'shocked'; a.act('surprised');
    this.fx.sparkleBurst(a.headWorld(V(), 0), 14, { color: '#ffffff' }); this.play('pop');
    this.label('TINY!', a.headWorld(V(), 0.5), { color: '#ffffff', h: 0.5, dur: 0.8 });
    this.tween(0.4, (u) => { a.boost = lerp(1, 0.35, easeOutBack(u)); a.boostTarget = a.boost; });
    await this.tween(1.0, (u) => { P.root.position.lerpVectors(start, hover, easeOutCubic(u)); });
    a.act('fly', { variant: 'flail' }); this.play('tweet');
    const p0 = P.root.position.clone(), p1 = this.skyPoint(at.x > 0 ? 0.55 : -0.55, 0.82, 30);
    P.root.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    await this.tween(1.4, (u) => {
      const e = easeInQuad(u); P.root.position.lerpVectors(p0, p1, e); P.root.position.y += Math.sin(u * 20) * 0.08;
      placeActor(a, P.root.position.clone().add(V(0, -0.75, 0))); a.spin.z = Math.sin(u * 14) * 0.3;
    });
    hideActor(a); a.boost = 1; a.setBoost(1); a.spin.set(0, 0, 0);
    this.ding(p1, 1.4);
    anim(); this.drop(holder);
    return true;
  }
  async gag_rocket(a) {
    const R = new THREE.Group();
    R.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.75, 12), S('#ff3b3b')));
    const nose = mesh(new THREE.ConeGeometry(0.15, 0.3, 12), S('#ffffff'), 0, 0.52, 0); R.add(nose);
    for (let i = 0; i < 3; i++) { const f = mesh(new THREE.BoxGeometry(0.03, 0.25, 0.2), S('#ffd23f')); const ang = (i / 3) * TAU; f.position.set(Math.cos(ang) * 0.16, -0.3, Math.sin(ang) * 0.16); f.rotation.y = -ang; R.add(f); }
    this.add(R);
    const place = () => { const back = V(-Math.sin(a.yaw), 0, -Math.cos(a.yaw)).multiplyScalar(0.32 * (a.scale || 1)); R.position.set(a.pos.x + back.x, a.lift + 1.15 * (a.scale || 1), a.pos.z + back.z); R.rotation.set(a.spin.x, a.yaw + a.spin.y, a.spin.z, 'YXZ'); };
    const follow = this.tick(() => place());
    a.yaw = a.targetYaw = 0; a.expr = 'shocked'; a.act('surprised');
    this.play('pop'); this.label('UH OH', a.headWorld(V(), 0.4), { color: '#ffd23f', h: 0.55, dur: 0.9 });
    this.play('fizz', 0.8);
    await this.tween(0.85, (u) => { a.spin.z = Math.sin(u * 50) * 0.04; if (Math.random() < 0.6) this.fx.dust(R.position.clone().add(V(0, -0.5, 0)), 1, { size: 0.3, speed: 0.6, life: 0.5, color: '#cfc8c0' }); });
    this.play('boom', 0.4); this.play('whoosh');
    this.fx.dust(V(a.pos.x, 0, a.pos.z), 12, { size: 0.8, speed: 2 });
    a.act('fly', { variant: 'superman' }); a.expr = 'terrified';
    const from = V(a.pos.x, a.lift, a.pos.z), end = this.skyPoint(from.x > 0 ? 0.5 : -0.5, 0.85, 30), q = V();
    await this.tween(1.5, (u) => {
      const e = easeInQuad(u); q.lerpVectors(from, end, e); q.x += Math.sin(u * 14) * 1.2 * (1 - u); q.z += Math.cos(u * 14) * 0.6 * (1 - u);
      placeActor(a, q); a.spin.set(-Math.PI / 2 + 0.3, u * 18, 0);
      this.fx.spawn('sparkle', { pos: R.position.clone(), vel: V(rand(-0.5, 0.5), -2, rand(-0.5, 0.5)), gravity: 0, drag: 2, life: 0.45, size: 0.9, color: pickOne(['#ffb02e', '#ff5a1a', '#fff1a8']) });
    });
    follow(); this.drop(R); hideActor(a); a.spin.set(0, 0, 0);
    this.ding(end, 1.6);
    return true;
  }
  async gag_gusFlees(a, gk) {
    if (!gk || gk.dead) return false;
    const saved = { pos: gk.pos.clone(), yaw: gk.yaw, action: gk.action, params: gk.params, expr: gk.expr };
    stopEmote(gk, true);
    gk.expr = 'terrified'; gk.act('surprised');
    this.label('NOPE!', gk.headWorld(V(), 0.5), { color: '#ff5a4a', h: 0.9, dur: 1.0 });
    this.play('buzzer');
    a.expr = 'shocked'; a.act('shrug');
    await this.wait(0.5);
    gk.act('sprint', { speed: 1.6 }); gk.yaw = gk.targetYaw = -Math.PI / 2;
    const x0 = gk.pos.x; let ld = 0;
    await this.tween(0.8, (u) => { gk.pos.x = x0 - easeInQuad(u) * 6; if (this.time - ld > 0.08) { ld = this.time; this.fx.dust(gk.pos.clone(), 2, { size: 0.5 }); } });
    this.play('whoosh');
    await this.wait(0.6);
    a.act('shrug'); a.expr = 'sad';
    // peeks back, then strolls back to his post
    gk.act('walk'); gk.expr = 'sweat'; gk.yaw = gk.targetYaw = Math.PI / 2;
    await this.tween(1.1, (u) => { gk.pos.x = lerp(x0 - 6, saved.pos.x, smooth(u)); });
    gk.pos.copy(saved.pos); gk.yaw = gk.targetYaw = saved.yaw; gk.act(saved.action, saved.params); gk.expr = 'determined';
    this.label('AHEM.', gk.headWorld(V(), 0.5), { color: '#ffffff', h: 0.5, dur: 0.9 });
    return false;
  }

  // ── JAIL ──
  async gag_paddyWagon(a) {
    const W = new THREE.Group();
    const blue = S('#2457d6'), white = S('#ffffff'), dark = S('#1d1b22');
    const body = new THREE.Group(); W.add(body);
    body.add(mesh(new THREE.BoxGeometry(2.4, 1.2, 1.4), blue, -0.2, 1.05, 0));
    body.add(mesh(new THREE.BoxGeometry(0.9, 0.9, 1.36), blue, 1.4, 0.9, 0));
    body.add(mesh(new THREE.BoxGeometry(2.42, 0.18, 1.42), white, -0.2, 1.0, 0));
    body.add(mesh(new THREE.BoxGeometry(0.55, 0.45, 1.38), new THREE.MeshStandardMaterial({ color: '#9fe8ff', roughness: 0.1 }), 1.5, 1.12, 0));
    for (let i = 0; i < 6; i++) body.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 6), dark, -1.1 + i * 0.3, 1.15, 0.71));
    const lbl = makeLabelSprite('TOWN PATROL', { worldH: 0.26, color: '#ffffff', stroke: '#0d1226', h: 100 }); lbl.position.set(-0.2, 0.75, 0.75); body.add(lbl);
    const siren = [mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: '#ff2a2a', toneMapped: false }), 1.25, 1.75, -0.18), mesh(new THREE.BoxGeometry(0.3, 0.16, 0.3), new THREE.MeshBasicMaterial({ color: '#2a6bff', toneMapped: false }), 1.25, 1.75, 0.18)];
    siren.forEach((s) => body.add(s));
    const wheels = [[-1.0, -0.72], [-1.0, 0.72], [1.2, -0.72], [1.2, 0.72]].map(([x, z], i) => { const w = mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 14), dark, x, 0.34, z); w.rotation.x = Math.PI / 2; const hub = mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.24, 10), white); w.add(hub); W.add(w); return { w, ph: i * 1.7 }; });
    const at = a.pos.clone(), stopX = at.x + 1.9, from = stopX + 8;
    W.position.set(from, 0, at.z + 0.2); this.add(W);
    const anim = this.tick((dt, t) => {
      wheels.forEach(({ w, ph }) => { w.position.y = 0.34 + Math.abs(Math.sin(t * 9 + ph)) * 0.08; w.rotation.y += dt * 8; });
      body.rotation.z = Math.sin(t * 11) * 0.03; body.position.y = Math.abs(Math.sin(t * 7)) * 0.05;
      const on = Math.sin(t * 16) > 0; siren[0].material.color.set(on ? '#ff2a2a' : '#501010'); siren[1].material.color.set(on ? '#102050' : '#2a6bff');
    });
    this.play('siren', 2.6);
    a.expr = 'shocked'; a.act('surprised');
    await this.tween(1.0, (u) => { W.position.x = lerp(from, stopX, easeOutCubic(u)); });
    this.fx.dust(V(stopX - 1, 0, at.z), 6);
    // yanked into the back
    const p0 = a.pos.clone(), door = V(stopX - 1.3, 1.1, at.z + 0.2);
    a.act('fly', { variant: 'flail' }); this.play('whoosh');
    await this.tween(0.5, (u) => { placeActor(a, p0.clone().lerp(door, u).add(V(0, Math.sin(Math.PI * u) * 1.4, 0))); a.boost = lerp(1, 0.6, u); a.boostTarget = a.boost; });
    hideActor(a); a.boost = 1; a.setBoost(1);
    this.play('clank'); this.label('IN YOU GO!', V(stopX, 2.6, at.z), { color: '#ffffff', stroke: '#2457d6', h: 0.6, dur: 0.9 });
    await this.wait(0.3);
    await this.tween(1.1, (u) => { W.position.x = lerp(stopX, stopX - 11, easeInQuad(u)); });
    anim(); this.drop(W);
    return true;
  }
  async gag_cageDrop(a) {
    const C = new THREE.Group(), iron = S('#2b2f3a', { metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < 12; i++) { const ang = (i / 12) * TAU; C.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.5, 6), iron, Math.cos(ang) * 0.7, 1.25, Math.sin(ang) * 0.7)); }
    C.add(mesh(new THREE.CylinderGeometry(0.78, 0.78, 0.1, 18), iron, 0, 2.5, 0));
    const ring = mesh(new THREE.TorusGeometry(0.72, 0.05, 6, 20), iron, 0, 0.05, 0); ring.rotation.x = Math.PI / 2; C.add(ring);
    const rope = mesh(new THREE.CylinderGeometry(0.03, 0.03, 12, 6), S('#c9a46a'), 0, 8.5, 0); C.add(rope);
    const at = a.pos.clone(); C.position.set(at.x, 9, at.z); this.add(C);
    this.play('whistle', 0.5);
    await this.tween(0.4, (u) => { C.position.y = 9 * (1 - u * u); });
    this.play('clank'); this.play('thud'); this.fx.dust(at.clone(), 12, { size: 0.6 });
    window.dispatchEvent(new CustomEvent('itt:kick', { detail: { strength: 0.35 } }));
    a.expr = 'angry'; a.act('stunned');
    await this.tween(0.6, (u) => { C.rotation.z = Math.sin(u * 20) * 0.05 * (1 - u); });
    this.label('CAUGHT!', V(at.x, 3.2, at.z), { color: '#ffffff', stroke: '#2457d6', h: 0.7, dur: 1.0 });
    a.act('fly', { variant: 'flail' }); a.expr = 'terrified';
    const p1 = this.skyPoint(at.x > 0 ? 0.6 : -0.6, 0.95, 26);
    const p0 = C.position.clone();
    await this.tween(1.3, (u) => { const e = easeInQuad(u); C.position.lerpVectors(p0, p1, e); C.rotation.z = Math.sin(u * 8) * 0.15; placeActor(a, C.position.clone().add(V(0, 0.2, 0))); });
    hideActor(a);
    this.drop(C);
    return true;
  }

  // ── KO ──
  async gag_bonkMallet(a) { await this.town.ko(a, { by: 'mallet' }); return true; }
  async gag_bonkAnvil(a) { await this.town.ko(a, { by: 'anvil' }); return true; }
}

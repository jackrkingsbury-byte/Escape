// Actors: a viewer's toy character on stage (src/characters.js makeCharacter) + realtime movement.
//
// The engine's characters are posed by pure functions pose(action, t, params) / face(expr, t); here we just
// advance a clock every frame, move the root along paths (walk cycle matched to WALK_SPEED) and run a few
// one-off motions (hop, catapult flight, spin). Name tags / bubbles are DOM elements positioned by ui.js using
// actor.headWorld().

import * as THREE from 'three';
import { makeCharacter, WALK_SPEED } from '/src/characters.js';
import { clamp, lerp } from '/src/lib/util.js';
import { watchCharacter } from './texgc.js';   // faces / emblems the GPU can free once nobody wears them

const _v = new THREE.Vector3();
const TAU = Math.PI * 2;

// Character construction is the expensive bit (geometry merge + face canvas). Builds are queued and done at most
// one per frame so a burst of 30 "!join"s doesn't freeze the stream.
const buildQueue = [];
export function pumpBuilds(maxMs = 6) {
  const t0 = performance.now();
  while (buildQueue.length && performance.now() - t0 < maxMs) { const job = buildQueue.shift(); try { job(); } catch (e) { console.error('[overlay] character build failed', e); } }
}

/** ch.dispose() plus the engine's per-character bent face plane, which is not marked "owned" and so is skipped by
 *  ch.dispose(): without this every viewer who ever left kept one geometry on the GPU (test/perf_soak.mjs) */
function disposeCharacter(ch) {
  try { ch.root.traverse((o) => { if (o.isMesh && o.name === 'face' && o.geometry && !o.geometry.userData.owned && o.geometry.type === 'PlaneGeometry' && (o.geometry.parameters?.widthSegments || 1) > 1) o.geometry.dispose(); }); } catch (e) { /* ignore */ }   // (the engine's shared 1x1 plane stays)
  ch.dispose();
}

export class Actor {
  /**
   * @param scene  THREE.Scene
   * @param spec   character spec (avatar.js viewerSpec)
   * @param pos    start position (Vector3)
   */
  constructor(scene, spec, pos, { yaw = 0, onReady = null } = {}) {
    this.scene = scene; this.spec = spec;
    this.pos = pos.clone(); this.yaw = yaw; this.targetYaw = yaw;
    this.t = Math.random() * 10;           // own clock (de-syncs idle breathing in a crowd)
    this.action = 'idle'; this.params = {}; this.expr = 'smile';
    this.path = null; this.speed = 1.5; this.onArrive = null;
    this.motion = null;                     // one-off motion: { update(dt) → true when finished, resolve }
    this.ch = null; this.ready = false; this.dead = false;
    this.scale = spec.scale || 1;
    this.lift = 0; this.spin = new THREE.Euler();
    // performer boost: emotes / gags / the party host play at 1.3× size so they read on a phone (eased; the
    // character's root is unscaled, spec.scale lives on the inner body, and emotes squash the body, so this is free)
    this.boost = 1; this.boostTarget = 1;
    buildQueue.push(() => {
      if (this.dead) return;
      this.ch = makeCharacter(spec);
      if (typeof spec.decorate === 'function') try { spec.decorate(this.ch, spec); } catch (e) { console.warn('[actors] decorate', e); }
      watchCharacter(this.ch.root);
      this.ch.root.position.copy(this.pos);
      this.ch.root.rotation.y = this.yaw;
      this.ch.face(this.expr, 0);
      scene.add(this.ch.root);
      this.ready = true;
      onReady && onReady(this);
    });
  }
  /** swap to a different look (e.g. the gold VIP outfit), keeping position & state */
  rebuild(spec) {
    const old = this.ch; this.spec = spec; this.scale = spec.scale || 1;
    buildQueue.unshift(() => {
      if (this.dead) return;
      this.ch = makeCharacter(spec);
      if (typeof spec.decorate === 'function') try { spec.decorate(this.ch, spec); } catch (e) { console.warn('[actors] decorate', e); }
      watchCharacter(this.ch.root);
      this.ch.root.position.copy(this.pos); this.ch.root.rotation.y = this.yaw;
      this.scene.add(this.ch.root);
      if (old) disposeCharacter(old);
      this.ready = true;
    });
  }
  /** walk through world points (Vector3[]), then optionally turn to `face` (yaw radians). Resolves on arrival. */
  walkTo(points, { speed = 1.5, face = null, action = 'walk' } = {}) {
    if (!Array.isArray(points)) points = [points];
    // a running one-off motion (hop, glide, catapult…) is cut short: settle it (resolve its promise, so whoever waits
    // on it — e.g. a nuke paratrooper's "land, then hop home" — carries on) and put the actor back on the ground
    this.cancelMotion(true);
    if (this.onArrive) this.onArrive(false);
    return new Promise((resolve) => {
      this.path = points.map((p) => p.clone()); this.speed = speed; this.walkAction = action;
      this.onArrive = (ok) => { this.onArrive = null; if (face != null) this.targetYaw = face; resolve(ok); };
    });
  }
  stop() { this.path = null; if (this.onArrive) this.onArrive(false); }
  /** set the standing action ('idle', 'dance', 'cheer', 'wave', 'clap', 'shrug', 'surprised', …) */
  act(action, params = {}) { this.action = action; this.params = params; }
  faceYaw(y) { this.targetYaw = y; }
  /** turn to look at a world point (flat) */
  faceTowards(p) { this.targetYaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }

  /** a small happy hop (gift / like reaction) */
  hop(height = 0.35, dur = 0.45) {
    if (this.motion) return Promise.resolve();
    return this._motion(dur, (u) => { this.lift = Math.sin(Math.PI * u) * height; }, () => { this.lift = 0; });
  }
  /**
   * DENIED: launched in an arc out of town, tumbling (fly pose), then removed. Resolves when it lands off-screen.
   */
  catapult(to, { height = 7, dur = 1.6 } = {}) {
    const from = this.pos.clone();
    this.path = null;
    return this._motion(dur, (u) => {
      this.pos.lerpVectors(from, to, u);
      this.lift = Math.sin(Math.PI * u) * height * (1 - 0.15 * u) + (to.y - from.y) * u;
      this.spin.set(-u * TAU * 1.5, u * TAU * 0.5, u * TAU * 0.75);
      this.action = 'fly'; this.params = { variant: 'flail' };
    });
  }
  /** spin on the spot (accepted celebration) */
  twirl(dur = 0.8) {
    const y0 = this.yaw;
    return this._motion(dur, (u) => { this.yaw = this.targetYaw = y0 + TAU * (1 - Math.pow(1 - u, 2)); this.lift = Math.sin(Math.PI * u) * 0.3; }, () => { this.yaw = this.targetYaw = y0; this.lift = 0; });
  }
  /**
   * Stop the current one-off motion (if any) WITHOUT running its end step, and resolve its promise so nothing that
   * waits on it hangs (FIXER r2: a replaced motion used to leave its .then() dangling forever — a paratrooper's
   * parachute stayed in the sky and the citizen kept onWall=true). `ground`: also drop lift / tumble back to 0.
   * A caller can tell it was interrupted: the motion object has `.interrupted = true` (see `lastMotion`).
   */
  cancelMotion(ground = false) {
    const m = this.motion;
    if (m) { this.motion = null; m.interrupted = true; m.resolve(); }
    if (ground) { this.lift = 0; this.spin.set(0, 0, 0); }
    return !!m;
  }
  _motion(dur, step, end) {
    this.cancelMotion(false);                          // the new motion takes over (the old one's promise still resolves)
    return new Promise((resolve) => {
      let el = 0;
      const m = { interrupted: false, update: (dt) => { el += dt; const u = clamp(el / dur, 0, 1); step(u); if (u >= 1) { end && end(); return true; } return false; }, resolve };
      this.motion = this.lastMotion = m;
    });
  }

  /** grow to `k`× (1 = normal size), eased over ~0.3 s */
  setBoost(k = 1) { this.boostTarget = k; }
  /** world position of the top of the head (+ margin) — for tags & bubbles */
  headWorld(out = new THREE.Vector3(), margin = 0.25) {
    return out.set(this.pos.x, this.pos.y + this.lift + (2.0 + margin) * this.scale * this.boost, this.pos.z);
  }

  update(dt, camPos) {
    this.t += dt;
    // movement along the path
    let stride = 0;
    if (this.path && this.path.length) {
      // walk-ins (B): ease into the walk (no instant full speed) and slow down over the last ~0.4 m; the leg cycle runs
      // on its own clock at the SAME rate the root moves, so feet never skate (fast walkers take faster steps)
      this.moveK = Math.min(1, (this.moveK || 0.15) + dt / 0.3);
      const target = this.path[0];
      _v.subVectors(target, this.pos); _v.y = 0;
      const last = this.path.length === 1, dd = _v.length();
      const ease = this.moveK * (last ? clamp(0.35 + dd / 0.45, 0.35, 1) : 1);
      stride = this.speed * ease;
      const d = dd, step = WALK_SPEED * this.speed * this.scale * dt * ease;
      if (d > 1e-3) this.targetYaw = Math.atan2(_v.x, _v.z);
      if (d <= step) { this.pos.copy(target); this.path.shift(); if (!this.path.length) { this.path = null; this.onArrive && this.onArrive(true); } }
      else { this.pos.addScaledVector(_v, step / d); this.pos.y += (target.y - this.pos.y) * Math.min(1, step / d); }   // y: stepping up/down terraces
    }
    else this.moveK = 0;
    this.walkT = (this.walkT || 0) + dt * stride;
    if (this.motion) { if (this.motion.update(dt)) { const m = this.motion; this.motion = null; m.resolve(); } }
    // smooth turning (shortest way round)
    let dy = ((this.targetYaw - this.yaw + Math.PI) % TAU + TAU) % TAU - Math.PI;
    this.yaw += dy * Math.min(1, dt * 8);
    if (this.boost !== this.boostTarget) {
      this.boost += (this.boostTarget - this.boost) * Math.min(1, dt * 9);
      if (Math.abs(this.boost - this.boostTarget) < 0.002) this.boost = this.boostTarget;
    }
    if (!this.ch) return;
    const R = this.ch.root;
    if (R.scale.x !== this.boost) R.scale.setScalar(this.boost);
    // a slight extra bounce in the step (two bobs per stride cycle), on top of the engine's hip bob
    const bob = this.path ? 0.035 * this.scale * Math.abs(Math.sin(Math.PI * 2 * 0.8 * this.walkT)) * Math.min(1, this.moveK || 0) : 0;
    R.position.set(this.pos.x, this.pos.y + this.lift + bob, this.pos.z);
    R.rotation.set(this.spin.x, this.yaw + this.spin.y, this.spin.z, 'YXZ');
    const walking = !!this.path;
    const act = walking ? (this.walkAction || 'walk') : this.action;
    const params = walking ? { speed: this.speed } : { ...this.params };
    if (!walking && this.lookCam && camPos) params.lookAt = camPos;
    this.ch.pose(act, walking ? this.walkT : this.t, params);
    this.ch.face(this.expr, this.t);
  }
  dispose() {
    this.dead = true;
    // settle anything still waiting on this actor (their .then()s check a.dead and bail out)
    this.cancelMotion(false); this.path = null; if (this.onArrive) this.onArrive(false);
    if (this.ch) disposeCharacter(this.ch);
    this.ch = null;
  }
}

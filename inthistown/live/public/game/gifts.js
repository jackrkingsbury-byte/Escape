// Gift effects for the LIVE overlay: router hookup, effect queue and every effect sequence.
//
//   game.js onGift(real gift event) → GiftDirector.onGift → giftroutes.routeGift (config.json "gifts") → effect jobs
//
// THE EFFECT QUEUE
//   • MAJOR effects (accept, moneyRain, nuke, nukeParty, megaNuke, galaxyNuke) need the gate. They play strictly one
//     after another, never overlapping: a running verdict at the gate (stamp + walk-in / catapult) is allowed to finish
//     first; a turn that has not reached its verdict yet is paused — that viewer politely steps aside back to the
//     front of the line and keeps their place. While majors are queued, the normal gate turns wait, and small
//     "UP NEXT: <name> 💣" chips show who is waiting.
//   • Small 1-coin gags (gg, tiktokSpin, iceCream, hearts, boost) start at once and may overlap (max 3 at a time, the
//     rest wait a moment) — they never use the gate.
//   • Nukes that queue up behind each other chain into a COMBO ("DOUBLE NUKE!", "TRIPLE NUKE!") with a shorter
//     version each; the gate is only rebuilt after the last one, so the stream never stalls.
//   • A gift's effect starts as soon as the streak ends (the server only sends a gift when its streak is over).
//
// HONESTY RULES
//   • "THANK YOU <name> FOR THE <gift>!" appears only in onGift(), i.e. only for a gift event the server sent.
//     In LIVE mode the server only forwards REAL gifts; in demo mode the DEMO badge is on screen.
//   • Host test buttons (control page) call hostTest(): every banner says "HOST · … TEST", never "THANK YOU".
//   • Anything created from simulated data (statues, the "<name>'s TOWN" sign) is tagged sim and removed by
//     purgeSim() the moment a real LIVE starts.

import * as THREE from 'three';
import { Actor } from './actors.js';
import { viewerSpec } from './avatar.js';
import { cleanForDisplay, cleanForSpeech } from './text.js';
import { GATE_Z, GATE_HALF, JUDGE, TERRACE_H } from './world.js';
import { routeGift, nameMap, helpLine, EFFECTS, EFFECT_LABEL, MAJOR, NUKES, DEFAULT_GIFT_ROUTES } from './giftroutes.js';
import { GiftSfx } from './sfx.js';
import {
  Particles, ScreenFx, CameraFx, makeBomb, makeMoneyCannon, makeIceCream, makeCrown, makeHammer, makeGG, makeSoot, makeBeam,
  makeStatue, makeDiscoBall, heartSprite, starSprite, labelTexture, V, rand, clamp, easeOutBack, vfxTexture,
} from './vfx.js';

// emotes.js is built in parallel (shared contract: EMOTES, playEmote, randomEmote, updateEmotes, chatEmoteCommand).
// Until it is there, the built-in dance / cheer poses are used.
let EM = null;
import('./emotes.js').then((m) => { EM = m; }).catch(() => { /* not there yet: fall back to built-in poses */ });

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const lerp = (a, b, u) => a + (b - a) * u;
const smooth = (u) => u * u * (3 - 2 * u);

// ── stage positions (world metres; the gate stands at z = GATE_Z facing the camera) ──
const GUARD_POS = V(-2.1, 0, -3.85);           // the gate guard, in front of the left tower
const GUARD_YAW = 0.42;
const SPAWN_RIGHT = V(6.6, 0, -2.4);           // a gifter who never joined zooms in from here
const INSIDE = V(0, 0, GATE_Z - 1.2);
const ARCH_TOP = V(0, 4.39, -5.12);            // standing on top of the gate (behind the battlements)
const IMPACT = V(0, 1.0, -4.55);               // where the bomb lands (just in front of the doors)
const BUILDER_IN = V(7.0, 0, -2.6);
const STATUE_SPOTS = [[-4.7, -9.5], [4.7, -9.5], [-6.7, -9.9], [6.7, -9.9], [-2.9, -10.4], [2.9, -10.4]].map(([x, z]) => V(x, 3 * TERRACE_H, z));
// the giant galaxy statue stands on the street left of the gate: anything taller behind the wall would vanish behind the DEMO badge in 9:16
const GIANT_SPOT = V(-4.0, 0, -4.7);

// soot/stars/blush textures for small decals
let _blushTex = null;
function blushTex() {
  if (_blushTex) return _blushTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,80,130,.85)'); gr.addColorStop(1, 'rgba(255,80,130,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _blushTex = new THREE.CanvasTexture(c); _blushTex.colorSpace = THREE.SRGBColorSpace; return _blushTex;
}

export class GiftDirector {
  constructor(game) {
    this.g = game;
    const { scene, camera, sound, cfg } = game;
    this.scene = scene;
    this.cfg = cfg;
    cfg.gifts = cfg.gifts || {};
    this.routes = { ...DEFAULT_GIFT_ROUTES, ...cfg.gifts, byName: { ...DEFAULT_GIFT_ROUTES.byName, ...(cfg.gifts.byName || {}) } };
    this.routes.__map = nameMap(this.routes.byName);
    this.sfx = new GiftSfx(sound);
    this.fx = new Particles(scene, camera);
    this.screen = new ScreenFx();
    this.cam = new CameraFx();
    this.major = [];             // waiting MAJOR jobs
    this.running = null;         // the MAJOR job playing now
    this.small = 0; this.smallWait = [];
    this.attach = [];            // props stuck to a character bone: {a, obj, bone, until}
    this.tweens = [];            // per-frame functions (dt) → true when finished
    this.trails = new Map();     // actor → until (gold sparkle trail while moving)
    this.statues = [];           // {obj, sim}
    this.giant = null;           // the galaxy statue
    this.signPlate = null;       // "<name>'s TOWN"
    this.disco = null;           // party disco ball (NUKE PARTY / GALAXY)
    this.combo = 0;              // nukes in the current chain
    this.launched = [];          // actors thrown by the last nuke (Bob waits until they walked in)
    this.doorsBroken = false;
    this.frozen = false;         // test hook: stops the game clock (not the render loop) for exact screenshots
    this.doorToken = 0;
    this.lastTrail = 0;
    this.guard = this.makeGuard();
    this.updateHelp();
  }

  // ═══════════════════════════════════════ public API (game.js / main.js) ════════════════════════════════════════
  /** a REAL gift event from the server (or, in demo mode, a simulated one while the DEMO badge shows) */
  onGift(m, v) {
    const g = m.gift || {};
    const route = routeGift(this.routes, { name: g.name, coins: g.coins, count: g.count, totalCoins: g.totalCoins });
    const count = Math.max(1, Number(g.count) || 1);
    const gname = cleanForDisplay(g.name || 'gift', 24);
    const what = (count > 1 ? `${count}× ${gname}` : gname).toUpperCase();
    const top = route.effects.reduce((best, e) => (NUKES.has(e) ? e : best), route.effects[route.effects.length - 1] || 'boost');
    const kind = top === 'galaxyNuke' ? 'galaxy' : NUKES.has(top) ? 'nuke' : top === 'moneyRain' ? 'money' : 'gift';
    // the one place a "THANK YOU" is shown — only ever for a gift event that really arrived
    this.g.ui.banner(kind, `THANK YOU ${v.display.toUpperCase()}`, `FOR THE ${what}!`, { img: g.image || null, dur: 3.2 });
    if (kind === 'gift') this.sfx.coin();
    const base = { v, name: v.display, gift: gname, count, sim: !!m.sim || this.g.mode !== 'live' };
    for (const effect of route.effects) this.enqueue({ ...base, effect });
  }

  /** HOST test buttons on the control page (labelled HOST, never shown as a viewer gift) */
  hostTest(effect) {
    if (!EFFECTS.includes(effect)) return;
    const G = this.g;
    const needsViewer = !NUKES.has(effect);
    let v = needsViewer ? (G.queue[0] || (G.current && G.current.v) || pickOne(G.citizens.filter((c) => G.actors.has(c.id))) || null) : null;
    if (needsViewer && !v && (effect === 'accept' || effect === 'moneyRain')) {
      G.ui.banner('host', `HOST · ${EFFECT_LABEL[effect]} TEST`, 'nobody in line to test on — add a viewer first', { dur: 2.6 });
      return;
    }
    G.ui.banner('host', `HOST · ${EFFECT_LABEL[effect]} TEST`, v ? `on ${v.display} · not a real gift` : 'not a real gift', { dur: 2.4 });
    this.enqueue({ effect, v, name: v ? v.display : 'HOST', host: true, sim: G.mode !== 'live' });
  }

  /** true while gift effects own the gate (game.js then waits with the next turn) */
  holdsGate() { return !!this.running || this.major.length > 0; }
  /** game-clock speed: slow-mo during nuke impacts; 0 while `frozen` (headless screenshot tests pause the town) */
  get timeScale() { return this.frozen ? 0 : this.cam.timeScale; }

  /** per frame (game clock dt — slowed during slow-mo) */
  update(dt) {
    this.fx.update(dt);
    if (this.guard) this.guard.update(dt, this.g.camera.position);
    if (this.builder) this.builder.update(dt, this.g.camera.position);
    // (a tween may start another tween while it runs: those land in the fresh array and are kept)
    const running = this.tweens; this.tweens = [];
    const keep = running.filter((f) => { try { return !f(dt); } catch (e) { console.error('[gifts] tween', e); return false; } });
    this.tweens = keep.concat(this.tweens);
    // props stuck to bones (re-parented if a character gets rebuilt, e.g. into the gold millionaire suit)
    const now = this.g.clock;
    this.attach = this.attach.filter((x) => {
      if (x.a.dead || now > x.until) { x.obj.removeFromParent(); x.onEnd && x.onEnd(); return false; }
      const bone = x.a.ch && x.a.ch.joints[x.bone];
      if (bone && x.obj.parent !== bone) bone.add(x.obj);
      x.tick && x.tick(now, dt);
      return true;
    });
    // gold sparkle trail behind moving VIPs
    if (now - this.lastTrail > 0.045) {
      this.lastTrail = now;
      for (const [a, until] of this.trails) {
        if (a.dead || now > until) { this.trails.delete(a); continue; }
        if (a.path || a.motion) this.fx.spawn('glitter', { pos: V(a.pos.x + rand(-0.2, 0.2), a.pos.y + a.lift + rand(0.3, 1.4), a.pos.z), vel: V(rand(-0.3, 0.3), rand(0.2, 0.8), 0), gravity: -0.4, drag: 2, life: 0.9, size: rand(1, 1.8), color: pickOne(['#ffd23f', '#fff1a8', '#ffb92e']) });
      }
    }
    // UP NEXT chips
    this.screen.setNext(this.major.map((j) => ({ name: j.name, nuke: NUKES.has(j.effect), icon: NUKES.has(j.effect) ? '💣' : j.effect === 'moneyRain' ? '💸' : '🌹' })));
  }
  /** after main.js placed the camera: shake, punch-in zoom */
  applyCamera(camera, baseLook, realDt) {
    this.cam.update(realDt);
    this.screen.update(realDt, camera);
    this.cam.apply(camera, baseLook);
  }

  /** host "clear town" / demo ended: stop waiting effects, mend the gate (statues stay: they are monuments) */
  clear() {
    this.major = []; this.smallWait = [];
    for (const x of this.attach) x.obj.removeFromParent();
    this.attach = []; this.trails.clear();
    this.fx.clear(); this.screen.clear();
    this.restoreDoors(true);
    this.combo = 0;
    if (this.builder) { this.g.ui.untag(this.builder); this.builder.dispose(); this.builder = null; }
    if (this.disco) { this.disco.dispose(); this.disco = null; }
  }
  /** a real LIVE started: remove everything made from simulated (demo) gifts */
  purgeSim() {
    this.clear();
    this.statues = this.statues.filter((s) => { if (s.sim) { s.obj.userData.dispose(); return false; } return true; });
    if (this.giant && this.giant.sim) { this.giant.obj.userData.dispose(); this.giant = null; }
    if (this.signPlate && this.signPlate.sim) { this.signPlate.obj.removeFromParent(); this.signPlate = null; }
  }

  // ═══════════════════════════════════════ queue ═════════════════════════════════════════════════════════════════
  enqueue(job) {
    if (MAJOR.has(job.effect)) {
      // an ACCEPT for someone who is already a citizen needs no gate: a quick rose emote instead
      if (job.effect === 'accept' && job.v && job.v.state === 'citizen') return this.runSmall({ ...job, effect: 'roseCitizen' });
      this.major.push(job);
      this.g.ui.hidePrompt();
      this.pump();
    } else this.runSmall(job);
  }
  pump() {
    if (this.running || !this.major.length) return;
    this.runMajors().catch((e) => console.error('[gifts] effect failed', e));
  }
  async runMajors() {
    while (this.major.length) {
      const job = this.major.shift();
      this.running = job;
      try {
        if (job.effect === 'accept' && job.v && job.v.state === 'citizen') await this.fx_roseCitizen(job);
        else await this['fx_' + job.effect](job);
      } catch (e) { console.error('[gifts] effect failed', job.effect, e); }
    }
    this.running = null;
    if (this.doorsBroken) await this.rebuildGate();
    const G = this.g;
    G.nextCallAt = Math.max(G.nextCallAt, G.clock + 1.6);
    G.updatePrompt(); G.updateStats(); G.broadcast(true);
  }
  runSmall(job) {
    if (this.small >= 3) { this.smallWait.push(job); if (this.smallWait.length > 12) this.smallWait.shift(); return; }
    this.small++;
    const fn = this['fx_' + job.effect];
    Promise.resolve(fn ? fn.call(this, job) : null).catch((e) => console.error('[gifts] gag failed', job.effect, e)).finally(() => {
      this.small--;
      if (this.smallWait.length) this.runSmall(this.smallWait.shift());
    });
  }
  /** the next waiting major is a nuke (→ combo, don't rebuild the gate yet) */
  nukeNext() { return this.major.length && NUKES.has(this.major[0].effect); }

  // ═══════════════════════════════════════ helpers ═══════════════════════════════════════════════════════════════
  wait(s) { return this.g.wait(s); }
  /** an effect needs the gate: let a running verdict finish, then the person standing there steps aside */
  async claimGate() {
    const G = this.g;
    for (let i = 0; i < 120 && G.current && G.current.verdictShown; i++) await this.wait(0.1);
    if (G.current) G.stepAside();
    G.ui.hidePrompt(); G.ui.hideRule(); G.ui.hideBubble();
  }
  /** a one-off motion on an actor (resolves any motion it replaces, so nobody waiting on it hangs) */
  mo(a, dur, step, end) {
    if (a.motion) { const old = a.motion; a.motion = null; old.resolve(); }
    a.path = null;
    return a._motion(dur, step, end);
  }
  tween(dur, step) { return new Promise((res) => { let t = 0; this.tweens.push((dt) => { t += dt; const u = clamp(t / dur, 0, 1); step(u, dt); if (u >= 1) { res(); return true; } return false; }); }); }
  stick(a, obj, { bone = 'head', until = 1e9, tick = null, onEnd = null } = {}) { const x = { a, obj, bone, until: this.g.clock + until, tick, onEnd }; this.attach.push(x); return x; }
  unstick(x) { if (x) x.until = -1; }
  /** play an emote (emotes.js) or fall back to a built-in pose. moodOrId: 'hype'|'happy'|'sad'|'silly' or an emote id */
  emote(a, moodOrId, opts = {}) {
    if (!a || a.dead) return null;
    if (EM && EM.playEmote) {
      try {
        const id = (EM.EMOTES || []).some((e) => e.id === moodOrId) ? moodOrId : EM.randomEmote(moodOrId);
        if (id) return EM.playEmote(a, id, opts);
      } catch (e) { console.warn('[gifts] emote failed', e); }
    }
    const act = { hype: 'dance', happy: 'cheer', sad: 'walkSad', silly: 'dance2' }[moodOrId] || 'dance';
    a.act(act, { speed: 1.2 }); a.expr = moodOrId === 'sad' ? 'sad' : 'laugh';
    const t = setTimeout(() => { if (a.action === act) a.act('idle'); opts.onDone && opts.onDone(); }, 1800);
    return { stop() { clearTimeout(t); } };
  }
  headPos(a, up = 0.4) { return a.headWorld(V(), up); }
  /** viewer → their actor (spawned if needed) */
  actorFor(v, at = SPAWN_RIGHT) {
    let a = this.g.actors.get(v.id);
    if (!a) a = this.g.spawnActor(v, at.clone(), -Math.PI / 2);
    return a;
  }
  fromQueue(v) { const G = this.g, i = G.queue.indexOf(v); if (i >= 0) G.queue.splice(i, 1); }
  /** gag gifts: join if needed (a gift skips the !join and the re-join cooldown), then move up `n` places */
  moveUp(v, n = 3) {
    const G = this.g;
    if (v.state === 'none' || v.state === 'denied') { v.state = 'none'; G.join(v); }
    const i = G.queue.indexOf(v);
    if (i < 0) return -1;
    const j = Math.max(0, i - n);
    if (j !== i) { G.queue.splice(i, 1); G.queue.splice(j, 0, v); }
    G.layoutQueue(); G.updatePrompt(); G.broadcast(true);
    return j;
  }
  /** let a viewer into town (citizen bookkeeping, like game.js accepted()), walking them to a free spot */
  admit(v, a, { walk = true, via = null, speed = 2.4 } = {}) {
    const G = this.g;
    const slot = G.allocCitizenSlot(v);
    v.state = 'citizen'; if (!G.citizens.includes(v)) G.citizens.push(v);
    if (a) {
      G.ui.tagClass(a, `citizen${v.vip ? ' vip' : ''}${v.crowned ? ' crown' : ''}`);
      a.lookCam = false;
      if (walk) a.walkTo([...(via || []), slot.pos], { speed, face: 0 }).then((ok) => { if (ok) { a.act(G.partyOn ? 'dance' : 'idle'); a.expr = 'smile'; } });
    }
    G.trimCitizens(); G.updateStats(); G.broadcast(true);
    return slot;
  }
  crown(v, a) {
    v.crowned = true;
    if (!a) return;
    if (!this.attach.some((x) => x.a === a && x.obj.name === 'Crown')) {
      const c = makeCrown(1.12); c.position.set(0, 0.78, 0); c.rotation.z = 0.12;
      this.stick(a, c, { tick: (t) => { c.position.y = 0.78 + Math.sin(t * 3) * 0.015; } });
    }
    this.trails.set(a, this.g.clock + 30);
  }
  crowdCheer(sec = 2, loud = 0.16) {
    this.g.crowd('cheer', sec); this.sfx.cheer(Math.min(3, sec), loud);
    for (const a of this.g.citizenActors()) if (Math.random() < 0.5) a.hop(0.3, 0.4);
  }
  queueActors() { const G = this.g; return G.queue.map((q) => G.actors.get(q.id)).filter((a) => a && !a.dead); }

  // ═══════════════════════════════════════ the gate guard ════════════════════════════════════════════════════════
  makeGuard() {
    const spec = {
      id: 'gateGuard', skin: '#e0ac69', hair: { style: 'short', color: '#2b1d14' },
      top: { style: 'suit', color: '#2a3a6b', accent: '#ffd23f', emblem: null }, bottom: { style: 'pants', color: '#1f2a4d' },
      shoes: '#1d1d22', accessories: ['cap', 'mustache'], capColor: '#2a3a6b', scale: 1.06, build: 1.12, v2: true,
    };
    const a = new Actor(this.scene, spec, GUARD_POS, { yaw: GUARD_YAW });
    a.act('crossArms'); a.expr = 'determined';
    return a;
  }
  guardIdle() { const a = this.guard; a.act('crossArms'); a.expr = 'determined'; a.spin.set(0, 0, 0); a.lift = 0; }
  /** the guard swoons: heart eyes, leans back dreamily, hearts float up */
  async guardSwoon(dur = 1.6) {
    const a = this.guard; if (!a) return;
    a.act('surprised'); a.expr = 'laugh';
    const eyes = [];
    for (const sx of [0.14, -0.14]) {
      const h = heartSprite('#ff1f5a', 0.26); h.position.set(sx, 0.31, 0.36);
      eyes.push(this.stick(a, h, { until: dur, tick: (t) => { const s = 0.24 + 0.06 * Math.abs(Math.sin(t * 9)); h.scale.setScalar(s); } }));
    }
    this.sfx.swoon();
    this.fx.heartsFrom(this.headPos(a, 0.1), 8, { speed: 0.9 });
    await this.tween(dur, (u) => { a.spin.x = -Math.sin(Math.min(1, u * 2.5) * Math.PI / 2) * 0.32 * (1 - smooth(Math.max(0, (u - 0.75) / 0.25))); a.spin.z = Math.sin(u * 12) * 0.05; });
    a.spin.set(0, 0, 0);
    this.guardIdle();
  }

  // ═══════════════════════════════════════ ACCEPT (Rose) ═════════════════════════════════════════════════════════
  async fx_accept(job) {
    const G = this.g, v = job.v;
    if (!v) return;
    await this.claimGate();
    const conveyor = this.major.length > 0 && this.major[0].effect === 'accept';   // more roses waiting → keep it snappy
    const k = conveyor ? 0.75 : 1;
    this.fromQueue(v); v.state = 'gate'; v.vip = true;
    G.layoutQueue();
    const a = this.actorFor(v);
    a.slotTarget = null;
    this.crown(v, a);
    G.ui.tag(a, v.display, 'gate vip crown');
    // 1) rose petals rain on them, then they ZOOM to the gate
    this.fx.petals(a.pos, 50, 1.0, 3.2); this.sfx.harp();
    G.narrator.say(pickOne([`${cleanForSpeech(v.display, 24)}, straight in!`, 'A rose! Come on in!', `Rose for ${cleanForSpeech(v.display, 24)}!`]));
    await this.dash(a, JUDGE, 0.55 * k);
    a.faceYaw(0); a.lookCam = true; a.act('idle'); a.expr = 'grin';
    // 2) the guard swoons, gold ACCEPTED stamp slams down, HUSS, confetti, the gate swings open
    this.guardSwoon(1.6 * k);
    // Gus reacts to the gift instead of judging ("A ROSE?! …fine, get in"). Real gifts only, never the HOST test.
    // (it waits for the ACCEPTED stamp to clear, so the stamp never covers his line)
    if (!job.host && G.gk) this.wait(1.8 * k).then(() => G.gk.giftLine(v, job.gift || 'Rose', 'accept'));
    G.ui.stamp('vip', 'ACCEPTED'); this.wait(1.7 * k).then(() => G.ui.stampOut());
    this.cam.shake(0.35); this.cam.punch(V(0, 1.4, -3.4), 0.16, 0.6 * k);
    G.sound.stamp(); G.sound.hussTriplet(); G.ui.hussWords();
    G.burst(V(0, 4.9, GATE_Z + 1.0), 170);
    this.fx.petals(V(0, 0, JUDGE.z), 40, 1.6, 4.5);
    this.openDoor();
    await this.wait(0.45 * k);
    // 3) blow a kiss to the camera, then a hype emote
    a.act('idle', { reachR: 'mouth' }); a.expr = 'wink';
    await this.wait(0.25 * k);
    a.act('idle', { reachR: 'out' }); this.sfx.kiss();
    this.fx.heartsFrom(this.headPos(a, -0.35).add(V(-0.25, 0, 0.4)), 5, { speed: 1.2 });
    this.fx.spawn('heart', { pos: this.headPos(a, -0.3).add(V(-0.2, 0, 0.4)), vel: V(0, 2.2, 7), gravity: 0, drag: 0.4, life: 1.1, size: 0.9, size1: 3.2, color: '#ff2d6a' });
    await this.wait(0.3 * k);
    a.act('idle'); a.expr = 'laugh';
    this.emote(a, 'hype', { loops: 1 });
    this.crowdCheer(1.6, 0.12);
    await this.wait(conveyor ? 0.7 : 1.1);
    // 4) into town (the next rose may start as soon as they are through the gate)
    this.admit(v, a, { via: [V(0, 0, GATE_Z + 0.3), INSIDE], speed: 2.8 });
    await this.wait(0.8);
    this.closeDoorSoon(1.0);
  }
  /** already a citizen: a rose shower where they stand + the crowd cheers */
  async fx_roseCitizen(job) {
    const a = job.v && this.g.actors.get(job.v.id);
    if (!a) { this.crowdCheer(1.4, 0.1); return; }
    this.crown(job.v, a); this.g.ui.tagClass(a, `citizen vip crown`);
    this.fx.petals(a.pos, 45, 0.9, 3); this.sfx.harp();
    a.hop(0.5, 0.5);
    await this.wait(0.4);
    this.emote(a, 'happy');
    this.crowdCheer(1.6, 0.1);
    this.screen.pop(this.headPos(a, 0.9), '🌹', { size: 90, dur: 1.2 });
    await this.wait(1.6);
  }
  /** quick slide/zoom to a point with a hop arc and a sparkle trail */
  dash(a, to, dur = 0.55) {
    const from = a.pos.clone(), dist = from.distanceTo(to);
    a.faceTowards(to);
    this.trails.set(a, Math.max(this.trails.get(a) || 0, this.g.clock + dur + 0.3));
    return this.mo(a, Math.max(0.25, Math.min(dur, dist * 0.12)), (u) => {
      const e = smooth(u);
      a.pos.lerpVectors(from, to, e);
      a.lift = Math.sin(Math.PI * u) * Math.min(0.9, dist * 0.12);
      a.action = 'sprint'; a.params = { speed: 1.6 };
    }, () => { a.lift = 0; a.pos.copy(to); a.action = 'idle'; });
  }
  openDoor() { this.doorToken++; this.g.world.setDoor(1); this.g.sound.creak(); }
  closeDoorSoon(sec) { const tok = ++this.doorToken; this.wait(sec).then(() => { if (tok === this.doorToken && !this.doorsBroken) { this.g.world.setDoor(0); this.g.sound.thud(); } }); }

  // ═══════════════════════════════════════ small gags ════════════════════════════════════════════════════════════
  /** the gifter's actor for a gag (joins + moves up 3 first if they are not a citizen / at the gate) */
  gagActor(v, n = 3) {
    if (!v) return null;
    if (v.state !== 'citizen' && v.state !== 'gate') this.moveUp(v, n);
    return this.g.actors.get(v.id) || null;
  }

  async fx_boost(job) {
    const a = this.gagActor(job.v);
    const at = a ? this.headPos(a, 0.2) : V(0, 2.5, -3);
    this.fx.sparkleBurst(at, 34, { color: '#fff1a8', speed: 3.2 }); this.fx.glitterBurst(at, 30, { speed: 3 });
    this.sfx.sparkle();
    if (a) {
      this.screen.pop(this.headPos(a, 0.8), job.v.state === 'queue' ? '+3 ⬆' : '✨', { color: '#ffd23f', size: 80 });
      await this.wait(0.5);
      a.hop(0.4, 0.45);
      this.emote(a, 'happy');
    }
    await this.wait(1.4);
  }

  async fx_gg(job) {
    const G = this.g, a = this.gagActor(job.v);
    // giant bouncy GG letters pop up out of the crowd
    const GG_Y = 2.9;     // hovering over the line, in front of the gate
    const gg = makeGG(); gg.position.set(0.9, GG_Y, -1.6); gg.scale.setScalar(0.01); this.scene.add(gg);
    this.sfx.gg(); this.fx.glitterBurst(V(0.9, GG_Y, -1.6), 70, { speed: 6 }); this.fx.starsBurst(V(0.9, GG_Y, -1.6), 10);
    G.crowd('cheer', 1.8); this.sfx.cheer(1.6, 0.12);
    for (const c of G.citizenActors()) if (Math.random() < 0.6) c.hop(0.35, 0.4);
    if (a) {
      a.act('cheer', { speed: 1.4 }); a.expr = 'grin'; a.hop(0.55, 0.5);
      this.screen.pop(this.headPos(a, 0.9), 'GG!', { color: '#3ee0c8', size: 92 });
      if (job.v.state === 'queue') this.screen.pop(this.headPos(a, 1.7), '+3 ⬆', { color: '#ffd23f', size: 60, dur: 1.4 });
    }
    await this.tween(2.4, (u) => {
      // pop in (overshoot), three squash-and-stretch bounces, shrink out
      const pin = u < 0.18 ? easeOutBack(u / 0.18) : 1, pout = u > 0.85 ? 1 - smooth((u - 0.85) / 0.15) : 1;
      const b = Math.abs(Math.sin(u * Math.PI * 3.2));
      gg.children.forEach((s, i) => {
        const bb = Math.abs(Math.sin(u * Math.PI * 3.2 + i * 0.6));
        const sq = 1 - (1 - bb) * 0.35;
        s.position.y = bb * 0.9;
        s.scale.set(s.userData.aspect * 2.5 / sq, 2.5 * sq, 1);
        s.material.rotation = Math.sin(u * 9 + i) * 0.12;
      });
      gg.scale.setScalar(Math.max(0.01, pin * pout));
      gg.position.y = GG_Y + b * 0.25;
    });
    gg.removeFromParent(); gg.children.forEach((s) => { s.material.map.dispose(); s.material.dispose(); });
    if (a && a.action === 'cheer') a.act('idle');
  }

  async fx_tiktokSpin(job) {
    const G = this.g, v = job.v;
    if (!v) return;
    const a = this.gagActor(v);
    if (!a) return;
    await this.wait(0.05);                    // let layoutQueue hand out the new slot
    const to = (a.slotTarget && v.state === 'queue') ? a.slotTarget.clone() : a.pos.clone();
    const from = a.pos.clone(), y0 = a.yaw;
    this.sfx.whirr(1.3);
    G.ui.tagClass(a, v.vip ? 'vip' : '');
    await this.mo(a, 1.3, (u) => {
      a.pos.lerpVectors(from, to, smooth(u));
      a.yaw = a.targetYaw = y0 + u * u * TAU_SPIN;
      a.lift = Math.abs(Math.sin(u * Math.PI * 3)) * 0.35;
      a.spin.z = Math.sin(u * 30) * 0.12 * (1 - u);
      a.action = 'idle'; a.params = { reachL: 'up', reachR: 'up' };
      if (Math.random() < 0.7) this.fx.spawn('sparkle', { pos: V(a.pos.x + rand(-0.4, 0.4), a.pos.y + a.lift + rand(0.2, 1.6), a.pos.z), vel: V(rand(-1, 1), rand(0, 1), 0), gravity: 0, drag: 2, life: 0.6, size: 0.6, size1: 0.1, color: Math.random() < 0.5 ? '#25f4ee' : '#fe2c55' });
    }, () => { a.lift = 0; a.spin.set(0, 0, 0); a.pos.copy(to); a.yaw = a.targetYaw = 0; a.action = 'idle'; a.params = {}; });
    // dizzy: stars circle the head, wobbly
    a.expr = 'squint'; a.lookCam = true;
    this.sfx.tweet();
    const stars = new THREE.Group();
    for (let i = 0; i < 3; i++) { const s = starSprite(['#ffd23f', '#25f4ee', '#fe2c55'][i], 0.32); stars.add(s); }
    stars.position.set(0, 0.5, 0);           // orbit at eye/brow height: the DOM name tag sits right above the head
    const st = this.stick(a, stars, { until: 3.0, tick: (t) => { stars.children.forEach((s, i) => { const ang = t * 6 + i * (Math.PI * 2 / 3); s.position.set(Math.cos(ang) * 0.55, Math.sin(t * 4 + i) * 0.06, Math.sin(ang) * 0.55); }); } });
    this.screen.pop(this.headPos(a, 1.0), 'WHEEE!', { color: '#25f4ee', stroke: '#2a0a14', size: 76 });
    await this.tween(2.8, (u) => { a.spin.z = Math.sin(u * 14) * 0.14 * (1 - u); a.spin.x = Math.cos(u * 11) * 0.06 * (1 - u); });
    a.spin.set(0, 0, 0); a.expr = 'smile';
    this.unstick(st);
  }

  async fx_iceCream(job) {
    const a = this.gagActor(job.v), g = this.guard;
    const cone = makeIceCream(); cone.scale.setScalar(1.15);
    const top = this.headPos(g, 0.1);
    const from = top.clone().add(V(0.3, 9, 0.4));
    cone.position.copy(from); cone.rotation.z = 0.6; this.scene.add(cone);
    this.sfx.whistle(0.7);
    if (a) { a.act('point'); a.expr = 'grin'; a.faceTowards(g.pos); }
    g.act('idle', { lookAt: from }); g.expr = 'neutral';
    await this.tween(0.7, (u) => { cone.position.lerpVectors(from, top, u * u); cone.rotation.z = 0.6 * (1 - u) + Math.sin(u * 20) * 0.1; cone.rotation.x = u * 6; });
    // splat — it sticks on the guard's head; brain freeze
    cone.removeFromParent(); cone.position.set(0.05, 0.62, 0.02); cone.rotation.set(0.15, 0, -0.25); cone.scale.setScalar(1.0);
    const stuck = this.stick(g, cone, { until: 3.6 });
    this.sfx.splat(); this.fx.dust(top, 6, { color: '#ffc2dc', size: 0.4, speed: 1.2 });
    this.fx.sparkleBurst(top, 24, { color: '#bfefff', speed: 2.5 });
    this.screen.pop(this.headPos(g, 1.1), 'BRAIN FREEZE!', { color: '#bfefff', stroke: '#0d3a66', size: 70, dur: 1.8 });
    if (a) { a.act('pointLaugh'); a.expr = 'laugh'; if (job.v.state === 'queue') this.screen.pop(this.headPos(a, 0.9), '+3 ⬆', { color: '#ffd23f', size: 60 }); }
    g.act('surprised'); g.expr = 'terrified';
    this.wait(0.2).then(() => this.sfx.brainFreeze());
    await this.tween(1.8, (u) => {
      g.spin.z = Math.sin(u * 70) * 0.05; g.spin.x = -0.06;
      if (Math.random() < 0.4) this.fx.spawn('sparkle', { pos: this.headPos(g, 0.2).add(V(rand(-0.5, 0.5), rand(-0.3, 0.4), rand(-0.2, 0.3))), vel: V(rand(-0.5, 0.5), rand(0, 0.6), 0), gravity: 0, drag: 1, life: 0.7, size: 0.5, size1: 0.1, color: '#9fe6ff' });
    });
    g.spin.set(0, 0, 0); g.expr = 'sad'; g.act('shrug');
    await this.wait(1.2);
    this.unstick(stuck);
    this.fx.dust(this.headPos(g, 0.2), 4, { color: '#ffc2dc', size: 0.35 });
    this.guardIdle();
    if (a && (a.action === 'pointLaugh')) a.act('idle');
  }

  async fx_hearts(job) {
    const G = this.g, v = job.v, a = this.gagActor(v);
    if (!a) { this.fx.heartsFrom(V(0, 2, -3), 20); return; }
    this.sfx.heartPop(); this.sfx.harp(0.15);
    a.act('idle', { reachL: 'chest', reachR: 'chest' }); a.expr = 'smile';
    for (let i = 0; i < 6; i++) this.wait(i * 0.2).then(() => { if (!a.dead) { this.fx.heartsFrom(this.headPos(a, -0.6), 5, { speed: 1.4 }); this.sfx.heartPop(); } });
    // everyone standing next to them blushes
    const i = G.queue.indexOf(v);
    const near = (i >= 0 ? G.queue.slice(Math.max(0, i - 2), i + 3).filter((q) => q !== v) : []).map((q) => G.actors.get(q.id)).filter(Boolean);
    if (v.state === 'citizen') near.push(...G.citizenActors().filter((c) => c !== a && c.pos.distanceTo(a.pos) < 2.5));
    for (const n of near.slice(0, 6)) {
      n.expr = 'smile'; n.faceTowards(a.pos);
      for (const sx of [0.2, -0.2]) {
        const b = new THREE.Sprite(new THREE.SpriteMaterial({ map: blushTex(), transparent: true, depthWrite: false })); b.scale.setScalar(0.22); b.position.set(sx, 0.17, 0.3);
        this.stick(n, b, { until: 2.6, onEnd: () => b.material.dispose() });
      }
      const h = heartSprite('#ff5c8a', 0.3); h.position.set(0, 0.95, 0);
      this.stick(n, h, { until: 2.6, tick: (t) => { h.position.y = 0.95 + Math.sin(t * 5) * 0.06; }, onEnd: () => h.material.dispose() });
    }
    if (v.state === 'queue') this.screen.pop(this.headPos(a, 0.9), '+3 ⬆', { color: '#ff7ab0', size: 60 });
    await this.wait(1.6);
    a.act('idle'); this.emote(a, 'happy');
    await this.wait(1.2);
    for (const n of near) { n.faceYaw(0); n.expr = 'smile'; }
  }

  // ═══════════════════════════════════════ MONEY RAIN ════════════════════════════════════════════════════════════
  async fx_moneyRain(job) {
    const G = this.g, v = job.v;
    if (!v) return;
    await this.claimGate();
    this.fromQueue(v);
    const prevState = v.state;
    v.state = 'gate'; v.vip = true; v.millionaire = true;
    G.layoutQueue();
    const a = this.actorFor(v, ARCH_TOP);
    a.slotTarget = null;
    // POOF — they vanish from where they were and appear on top of the gate in a gold suit
    if (prevState !== 'none') { this.fx.dust(a.pos, 10, { color: '#b9f7a0', size: 0.6 }); this.sfx.dust(); }
    a.rebuild(viewerSpec(v.name || v.id, { vip: true }));
    a.pos.copy(ARCH_TOP); a.yaw = a.targetYaw = 0; a.lift = 0; a.lookCam = true;
    G.ui.tag(a, v.display, 'gate vip millionaire');
    this.fx.dust(ARCH_TOP, 12, { color: '#b9f7a0', size: 0.7 }); this.fx.glitterBurst(ARCH_TOP.clone().add(V(0, 1, 0)), 50, { colors: ['#ffe36b', '#7cf08a', '#ffffff'] });
    this.sfx.kaChing();
    const head = this.screen.headline('MAKE IT RAIN!', `${v.display} is buying the town`, { cls: 'green', top: 520 });
    G.narrator.say(pickOne(['Make it rain!', 'Money money money!', `${cleanForSpeech(v.display, 24)} is buying the town!`]));
    this.cam.punch(V(0, 4.8, -5), 0.12, 1.2);
    // the cartoon money cannon
    const cannon = makeMoneyCannon(); cannon.position.set(0, 0.18, 0.32); cannon.rotation.x = -0.45;
    const cx = this.stick(a, cannon, { bone: 'torso', until: 7.5 });
    a.act('idle', { reachL: [0.12, 0.2, 0.45], reachR: [-0.12, 0.12, 0.3] }); a.expr = 'laugh';
    this.wait(1.8).then(() => head.out());
    await this.wait(0.6);
    // ~6 s of cash over the whole town: the cannon sweeps left ↔ right, bills also rain from the sky
    G.crowd('cheer', 6.5);
    const crowd = [...G.citizenActors(), ...this.queueActors()];
    crowd.forEach((c, i) => { this.wait(0.2 + (i % 5) * 0.12).then(() => { if (!c.dead) { c.act(i % 2 ? 'dance' : 'cheer', { speed: 1.3 }); c.expr = 'laugh'; } }); });
    const muzzle = V(), dir = V();
    let shot = 0, ka = 0, emoteT = 0;
    this.sfx.cheer(5.5, 0.14);
    await this.tween(6.0, (u, dt) => {
      const sweep = Math.sin(u * Math.PI * 4) * 0.75;
      cannon.rotation.y = sweep; cannon.rotation.x = -0.45 + Math.sin(u * 40) * 0.03;
      cannon.position.z = 0.32 - Math.max(0, Math.sin(u * 60)) * 0.05;          // recoil
      shot -= dt; ka -= dt; emoteT -= dt;
      if (shot <= 0 && u < 0.95) {
        shot = 0.07;
        cannon.updateWorldMatrix(true, false);
        muzzle.copy(cannon.userData.muzzle).applyMatrix4(cannon.matrixWorld);
        dir.set(0, 0, 1).applyQuaternion(cannon.getWorldQuaternion(new THREE.Quaternion())).normalize();
        this.fx.cash(muzzle, dir, 3, { speed: 10 });
      }
      if (Math.random() < dt * 8) this.fx.cashRain(V(0, 0, -3), 12, 9, 2);
      if (ka <= 0) { ka = 0.55 + Math.random() * 0.4; this.sfx.kaChing(); this.sfx.cannon(); if (Math.random() < 0.5) this.screen.pop(V(rand(-3, 3), rand(2.5, 4.5), rand(-6, -2)), pickOne(['KA-CHING!', '$$$', 'CASH!', '💸']), { color: '#7cf08a', stroke: '#103a14', size: 74 }); }
      if (emoteT <= 0 && crowd.length) { emoteT = 0.5; const c = pickOne(crowd); if (c && !c.dead) { c.hop(0.45, 0.45); if (Math.random() < 0.35) this.emote(c, 'hype'); } }
    });
    this.unstick(cx);
    // TOWN MILLIONAIRE — accepted
    a.act('cheer'); a.expr = 'huss';
    const stamp = this.screen.headline('TOWN MILLIONAIRE', 'ACCEPTED 💰', { cls: 'gold', top: 820 });
    G.sound.stamp(); G.sound.hussTriplet(); this.cam.shake(0.35); this.sfx.tada();
    G.burst(V(0, 5.6, GATE_Z + 0.6), 180);
    await this.wait(1.5);
    stamp.out();
    // jump down into the town square
    const land = V(0.8, 0, GATE_Z - 1.6), from = a.pos.clone();
    this.sfx.cannon();
    await this.mo(a, 0.8, (u) => { a.pos.lerpVectors(from, land, u); a.pos.y = lerp(from.y, 0, u); a.lift = Math.sin(Math.PI * u) * 1.6; a.action = 'fly'; a.params = { variant: 'superman' }; a.spin.x = -0.4 * Math.sin(Math.PI * u); },
      () => { a.lift = 0; a.spin.set(0, 0, 0); a.pos.copy(land); a.action = 'idle'; });
    this.fx.dust(land, 10); this.sfx.land();
    this.trails.set(a, G.clock + 20);
    this.admit(v, a, { speed: 2 });
    for (const c of crowd) if (!c.dead && (c.action === 'dance' || c.action === 'cheer')) { c.act('idle'); c.expr = 'smile'; }
    await this.wait(0.6);
  }

  // ═══════════════════════════════════════ NUKE family ═══════════════════════════════════════════════════════════
  fx_nuke(job) { return this.nuke(job, 'nuke'); }
  async fx_nukeParty(job) { await this.nuke(job, 'nukeParty'); }
  async fx_megaNuke(job) { await this.nuke(job, 'megaNuke'); }
  async fx_galaxyNuke(job) { await this.nuke(job, 'galaxyNuke'); }

  /**
   * The showpiece. ~12 s: siren + red alarm + NUKE INCOMING + 3-2-1 → a round cartoon bomb with a lit fuse whistles down
   * onto the gate → white flash, shake, slow-mo → a mushroom cloud of confetti, glitter and stars, the doors blown off →
   * EVERYONE waiting is accepted at once, launched over the wall, lands sooty, dusts off and emotes → a builder
   * rebuilds the gate (only after the last nuke of a combo).
   */
  async nuke(job, variant) {
    const G = this.g, galaxy = variant === 'galaxyNuke';
    await this.claimGate();
    const chain = this.doorsBroken || this.combo > 0;
    this.combo = chain ? this.combo + 1 : 1;
    const name = job.name || 'HOST';
    const speakName = cleanForSpeech(name, 24) || 'someone';
    const word = ['', '', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'MEGA COMBO'][Math.min(5, this.combo)];
    // ── 1. the warning ──
    const cast = [...this.queueActors(), ...G.citizenActors()];
    let head;
    if (!chain) {
      this.screen.alarm(true, galaxy);
      this.sfx.siren(galaxy ? 3.2 : 2.6);
      if (galaxy) this.sfx.cosmic(3);
      head = this.screen.headline(galaxy ? 'GALAXY NUKE' : 'NUKE INCOMING', `from ${name} 💣`, { cls: galaxy ? 'cosmic' : '', top: 600, blink: true });
      G.narrator.say(galaxy ? `Galaxy nuke from ${speakName}!` : `Nuke incoming! From ${speakName}!`);
      for (const c of cast) { c.expr = pickOne(['terrified', 'scared', 'shocked']); c.act(Math.random() < 0.5 ? 'cower' : 'surprised', { tremble: true }); }
      this.guard.act('backUp'); this.guard.expr = 'terrified';
      this.tween(1.2, (u) => { this.guard.pos.z = GUARD_POS.z + smooth(u) * 0.8; this.guard.pos.x = GUARD_POS.x - smooth(u) * 0.6; });
    } else {
      head = this.screen.headline(`${word} NUKE!`, `${name} 💣`, { cls: galaxy ? 'cosmic' : 'gold', top: 600 });
      this.sfx.siren(1.0); this.screen.alarm(true, galaxy);
      G.narrator.say(`${word.toLowerCase()} nuke!`);
    }
    // ── 2. the bomb falls (with the gifter's name on it), countdown on top ──
    const bomb = makeBomb({ galaxy, label: name.length > 14 ? name.slice(0, 13) + '…' : name });
    const bs = galaxy ? 1.75 : 1.3;
    bomb.scale.setScalar(bs);
    const top = V(0.4, 15, -4.0), hover = V(0.3, 5.8, -4.3);    // hover: on screen, under the DEMO badge
    bomb.position.copy(top); this.scene.add(bomb);
    const fall = chain ? 1.1 : (galaxy ? 2.6 : 2.25);
    const countFrom = chain ? 0 : 3;
    for (let n = countFrom; n >= 1; n--) this.wait((countFrom - n) * (fall / 3)).then(() => { this.screen.count(n, galaxy ? '#5a1fa8' : '#c40f1f'); this.sfx.tick(n === 1); });
    this.wait(Math.max(0, fall - 1.5)).then(() => this.sfx.whistle(1.5));
    this.sfx.fizz(fall);
    let tt = 0;
    await this.tween(fall, (u, dt) => {
      tt += dt;
      // drops in from the sky, hangs there wobbling (fuse fizzing) during the countdown, then falls onto the gate
      if (chain || u >= 0.72) { const k = chain ? u : (u - 0.72) / 0.28; bomb.position.lerpVectors(chain ? top : hover, IMPACT, k * k); }
      else if (u < 0.16) { const k = 1 - Math.pow(1 - u / 0.16, 3); bomb.position.lerpVectors(top, hover, k); }
      else { bomb.position.copy(hover); bomb.position.y += Math.sin(tt * 5) * 0.12; bomb.position.x += Math.sin(tt * 3.3) * 0.08; }
      bomb.rotation.set(Math.sin(tt * 3) * 0.15, tt * (galaxy ? 2.5 : 0.8), Math.sin(tt * 2.2) * 0.2);
      bomb.userData.update(tt);
      if (Math.random() < 0.5) this.fx.spawn('sparkle', { pos: bomb.localToWorld(V(0.45, 1.45, 0)), vel: V(rand(-1, 1), rand(0, 1.5), rand(-0.5, 0.5)), gravity: 3, drag: 1, life: 0.35, size: 0.5, size1: 0.1, color: '#ffcf5a' });
    });
    // ── 3. BOOM ──
    bomb.removeFromParent(); bomb.traverse((o) => { if (o.isMesh && o.geometry) o.geometry.dispose(); });
    head && head.out();
    this.screen.alarm(false);
    this.screen.flash(1.25, galaxy ? '#f2e6ff' : '#ffffff');
    this.cam.shake(galaxy ? 1.25 : 1.0); this.cam.punch(V(0, 2.4, -5), 0.22, 0.9);
    this.cam.slowmo(galaxy ? 0.14 : 0.22, chain ? 0.35 : (galaxy ? 1.5 : 0.75));
    this.sfx.boom(galaxy ? 1.4 : 1);
    this.mushroom(galaxy, chain);
    this.blowDoors();
    const pop = this.screen.pop(V(0, 5.2, -5), galaxy ? 'KA-BLOOEY!' : pickOne(['KA-BOOM!', 'BOOM!', 'KABLAM!']), { color: galaxy ? '#ffe7ff' : '#ffd23f', stroke: galaxy ? '#4a1aa8' : '#c40f1f', size: 150, dur: 1.6, rot: -6 });
    this.guard.act('fall'); this.guard.expr = 'shocked';
    this.tween(0.6, (u) => { this.guard.lift = Math.sin(Math.PI * u) * 1.2; this.guard.spin.x = -u * 1.2; }).then(() => { this.guard.lift = 0; this.guard.act('lie', { arms: 'out' }); this.guard.spin.set(0, 0, 0); this.stick(this.guard, makeSoot(), { until: 4 }); });
    // ── 4. EVERYONE is accepted ──
    const n = this.launchEveryone(job);
    await this.wait(0.7);
    const stampTxt = n > 0 ? `${n} IN AT ONCE!` : 'EVERYONE IN!';
    const big = this.screen.headline(stampTxt, galaxy ? `${name} nuked the galaxy` : `nuked by ${name}`, { cls: galaxy ? 'cosmic' : 'gold', top: 800 });
    G.sound.hussTriplet(); G.ui.hussWords(); this.sfx.cheer(2.4, 0.2);
    G.narrator.say(n > 0 ? 'Everybody gets in!' : 'The gate is gone!');
    await this.wait(chain ? 1.4 : 2.2);
    big.out();
    // ── 5. variant extras ──
    if (variant === 'nukeParty') await this.partyHost(job, 10);
    if (variant === 'megaNuke') await this.raiseStatue(job, { giant: false });
    if (variant === 'galaxyNuke') { await this.raiseStatue(job, { giant: true }); this.townSign(name, job.sim); await this.partyHost(job, 20, true); }
    if (variant === 'nuke') await this.wait(chain ? 0.6 : 1.6);
    // guard gets up
    this.guard.pos.copy(GUARD_POS); this.guardIdle();
    // ── 6. rebuild the gate, unless another nuke is waiting (combo) — once the blasted crowd has walked in ──
    if (!this.nukeNext()) {
      for (let i = 0; i < 50 && this.launched.some((a) => !a.dead && (a.path || a.motion)); i++) await this.wait(0.1);
      await this.rebuildGate(); this.combo = 0;
    }
  }

  /** a mushroom cloud made of confetti, glitter, stars and pastel puffs */
  mushroom(galaxy = false, short = false) {
    const G = this.g, at = V(0, 0, GATE_Z + 0.2);
    const cols = galaxy ? ['#b98cff', '#7a5cff', '#ff8ae0', '#7af0ff', '#f2e6ff', '#3a1a8a'] : ['#ffd1e8', '#fff3c4', '#d7c6ff', '#c2f5e0', '#ffffff', '#ffc6a8', '#ffe36b'];
    const k = short ? 0.6 : 1;
    // shockwave ring along the ground
    // ground shock ring: uneven speeds/heights/sizes so it reads as a dust wave, not a string of beads
    for (let i = 0; i < 22 * k; i++) { const a = (i / (22 * k)) * Math.PI * 2 + rand(-0.12, 0.12), sp = rand(6, 10); this.fx.spawn('puff', { pos: at.clone().add(V(Math.cos(a) * 0.5, rand(0.1, 0.5), Math.sin(a) * 0.5)), vel: V(Math.cos(a) * sp, rand(0.2, 1.6), Math.sin(a) * sp * 0.45), gravity: -0.3, drag: rand(2.4, 3.2), life: rand(0.9, 1.4), size: rand(0.25, 0.45), size1: rand(0.6, 1.0), color: pickOne(cols), grow: 0.05 }); }
    // stem
    for (let i = 0; i < 34 * k; i++) this.fx.spawn('puff', { pos: at.clone().add(V(rand(-0.5, 0.5), rand(0, 0.8), rand(-0.4, 0.4))), vel: V(rand(-0.4, 0.4), rand(4, 11), rand(-0.3, 0.3)), gravity: -0.5, drag: 1.4, life: rand(3.0, 3.8), size: rand(0.55, 0.8), size1: rand(1.0, 1.5), color: pickOne(cols), delay: rand(0, 0.25) });
    // cap (a ring of big puffs blooming outwards near the top)
    for (let i = 0; i < 44 * k; i++) { const a = rand(0, Math.PI * 2), r = rand(0.3, 1); this.fx.spawn('puff', { pos: V(Math.cos(a) * r, 6.0 + rand(-0.3, 0.5), at.z + Math.sin(a) * r * 0.6), vel: V(Math.cos(a) * rand(2.5, 5.5), rand(0.3, 1.6), Math.sin(a) * rand(1.2, 2.8)), gravity: -0.2, drag: 1.5, life: rand(3.0, 4.0), size: rand(0.8, 1.1), size1: rand(1.5, 2.2), color: pickOne(cols), delay: rand(0.3, 0.7) }); }
    // glitter, stars, confetti
    this.fx.glitterBurst(V(0, 2, at.z), Math.round(220 * k), { speed: 11, life: 2.2, colors: galaxy ? ['#ffffff', '#b98cff', '#7af0ff', '#ff8ae0'] : undefined });
    this.wait(0.45).then(() => { this.fx.glitterBurst(V(0, 6.2, at.z), Math.round(160 * k), { speed: 7, life: 2.6 }); this.fx.starsBurst(V(0, 6.2, at.z), Math.round(16 * k), { speed: 6, life: 1.8, color: galaxy ? '#f2e6ff' : '#ffd23f', size: 1.1 }); });
    G.burst(V(0, 3, at.z), 220, [0, 1, 0.25]);
    this.wait(0.5).then(() => { G.burst(V(-2.2, 6, at.z), 140, [-0.3, 1, 0.3]); G.burst(V(2.2, 6, at.z), 140, [0.3, 1, 0.3]); });
    // drifting stars in the cloud
    for (let i = 0; i < 10 * k; i++) this.fx.spawn('star', { pos: V(rand(-3, 3), rand(4.8, 7.2), at.z + rand(-1, 1)), vel: V(rand(-0.5, 0.5), rand(0.2, 0.8), 0), gravity: -0.1, drag: 0.5, life: rand(2.5, 3.5), size: rand(0.6, 1.1), rot: V(0, 0, rand(0, 6)), spin: V(0, 0, rand(-2, 2)), color: galaxy ? '#f2e6ff' : '#ffd23f', delay: rand(0.4, 1.2) });
  }

  /** the doors are blown off their hinges: they spin through the air and land flat on the street */
  blowDoors() {
    if (this.doorsBroken) return;
    this.doorsBroken = true;
    const W = this.g.world; W.setDoor(0);
    W.doors.forEach((pv, i) => {
      const s = i === 0 ? -1 : 1;
      pv.userData.home = pv.userData.home || pv.position.clone();
      const from = pv.position.clone(), to = V(s * rand(3.4, 4.4), 0.1, rand(-3.4, -2.6));
      const spins = rand(1.5, 2.2);
      this.tween(1.2, (u) => {
        pv.position.lerpVectors(from, to, u); pv.position.y = Math.max(0.1, Math.sin(Math.PI * u) * 4.5 + 0.1 * u);
        pv.rotation.x = u * (Math.PI * 2 * spins) * (1 - u) + Math.PI / 2 * smooth(u);
        pv.rotation.z = s * Math.sin(u * Math.PI) * 0.8;
      }).then(() => { this.fx.dust(to, 10, { color: '#a07850', size: 0.8 }); this.sfx.land(); });
    });
  }
  restoreDoors(instant = false) {
    const W = this.g.world;
    W.doors.forEach((pv) => {
      const home = pv.userData.home; if (!home) return;
      if (instant) { pv.position.copy(home); pv.rotation.x = 0; pv.rotation.z = 0; }
    });
    if (instant) this.doorsBroken = false;
  }

  /**
   * The blast throws everyone waiting high into the air (flailing, spinning). They crash down on the street in front
   * of the (now door-less) gate where the stream can see them: soot faces, dazed … then they dust themselves off,
   * celebrate with an emote and march into town as citizens. Returns how many got in.
   */
  launchEveryone(job) {
    const G = this.g;
    const waiting = [...G.queue];
    G.queue = [];
    this.launched = [];
    let i = 0;
    for (const v of waiting) {
      const a = G.actors.get(v.id);
      if (!a) { v.state = 'citizen'; if (!G.citizens.includes(v)) G.citizens.push(v); continue; }
      const slot = this.admit(v, a, { walk: false });
      a.slotTarget = null;
      this.launched.push(a);
      // landing spot: rows across the street, nearest the gate first (clear of the guard on the left)
      const col = i % 5, row = Math.floor(i / 5) % 4;
      const land = V(-2.3 + col * 1.3 + rand(-0.2, 0.2) + (row % 2) * 0.5, 0, -2.7 + row * 1.15 + rand(-0.15, 0.15));
      const from = a.pos.clone(), delay = 0.05 + i * 0.06, dur = rand(1.3, 1.65), h = rand(5.5, 8);
      const spinDir = Math.random() < 0.5 ? -1 : 1;
      i++;
      this.wait(delay).then(() => {
        if (a.dead) return;
        a.expr = 'terrified';
        this.mo(a, dur, (u) => {
          a.pos.lerpVectors(from, land, u);
          a.lift = Math.sin(Math.PI * u) * h;
          a.spin.set(-u * Math.PI * 2 * 1.2, 0, spinDir * u * Math.PI * 2);
          a.action = 'fly'; a.params = { variant: 'flail', lift: 0.5 };
        }, () => { a.lift = 0; a.spin.set(0, 0, 0); a.pos.copy(land); a.yaw = a.targetYaw = 0; a.action = 'stunned'; }).then(() => {
          if (a.dead) return;
          // THUD: soot face, dazed
          this.fx.dust(land, 7, { color: '#6a6060', size: 0.55 }); this.sfx.land();
          const soot = this.stick(a, makeSoot(), { until: 4 });
          a.expr = 'shocked'; a.act('stunned'); a.lookCam = true;
          if (Math.random() < 0.35) this.screen.pop(this.headPos(a, 0.7), pickOne(['OOF!', 'BONK!', '*cough*']), { color: '#e8e0d8', stroke: '#2a2020', size: 56, dur: 1.2 });
          this.wait(rand(1.5, 2.1)).then(() => {
            if (a.dead) return;
            // dust off (puff of soot), grin, celebrate
            this.unstick(soot); this.sfx.dust(); this.fx.dust(land.clone().add(V(0, 1.1, 0)), 6, { color: '#8a8080', size: 0.45 });
            a.expr = 'laugh';
            const em = this.emote(a, 'hype');
            this.wait(rand(1.6, 2.1)).then(() => {
              if (a.dead || v.state !== 'citizen') return;
              try { em && em.stop && em.stop(); } catch { /* emote already finished */ }
              a.lookCam = false;
              a.walkTo([V(land.x * 0.4, 0, -3.9), V(0, 0, GATE_Z + 0.3), INSIDE, slot.pos], { speed: 3.0, face: 0 })
                .then((ok) => { if (ok) { a.act(G.partyOn ? 'dance' : 'idle'); a.expr = 'smile'; } });
            });
          });
        });
      });
    }
    G.layoutQueue(); G.updateStats(); G.updatePrompt(); G.broadcast(true);
    return waiting.length;
  }

  /** NUKE PARTY / GALAXY: a disco town party with the gifter crowned PARTY HOST */
  async partyHost(job, sec, galaxy = false) {
    const G = this.g, v = job.v;
    const base = G.cfg.gifts.partySeconds || 10;
    G.startParty(job.name);
    G.partyUntil = Math.max(G.partyUntil, G.clock + sec);
    if (sec > base) this.wait(base).then(() => G.sound.partyBeat(sec - base));
    if (v) {
      const a = G.actors.get(v.id);
      if (a) { this.crown(v, a); G.ui.tagClass(a, 'citizen vip crown party-host'); this.screen.pop(this.headPos(a, 0.9), 'PARTY HOST 👑', { color: '#ff4fa3', stroke: '#2a160a', size: 70, dur: 2 }); }
    }
    this.discoBall(G.partyUntil);
    const head = this.screen.headline(galaxy ? 'GALAXY PARTY' : 'DISCO TOWN!', `party host: ${job.name}`, { cls: galaxy ? 'cosmic' : 'pink', top: 560 });
    this.wait(2.2).then(() => head.out());
    // every citizen emotes in turns while the party lasts
    const end = G.clock + sec;
    while (G.clock < end - 0.5) {
      const c = G.citizenActors();
      for (let k = 0; k < 3 && c.length; k++) { const a = pickOne(c); if (Math.random() < 0.6) this.emote(a, pickOne(['hype', 'silly', 'happy'])); else a.hop(0.4, 0.4); }
      if (Math.random() < 0.5) this.fx.glitterBurst(V(rand(-4, 4), rand(3, 5), GATE_Z - rand(1, 4)), 30, { speed: 4 });
      await this.wait(1.1);
      if (this.nukeNext() && G.clock > end - sec + 3) break;     // another nuke is waiting: keep the combo moving
    }
  }

  /** a disco ball drops in over the gate and sweeps coloured light across the square until `until` (game clock) */
  discoBall(until) {
    const G = this.g;
    if (this.disco) { this.disco.until = Math.max(this.disco.until, until); return; }    // already spinning: just extend
    const ball = makeDiscoBall();
    const home = V(0, 5.4, -4.2);
    ball.position.set(home.x, home.y + 6, home.z); this.scene.add(ball);
    const d = this.disco = { ball, until, dispose: () => ball.dispose() };
    this.tween(0.7, (u) => { ball.position.y = home.y + 6 * (1 - easeOutBack(u)); });
    // per-frame spin; when the party ends the ball winches back up and is removed
    this.tweens.push(() => {
      if (this.disco !== d) return true;                     // cleared
      ball.update(G.clock);
      if (G.clock < d.until) return false;
      this.disco = null;
      this.tween(0.8, (u) => { ball.position.y = home.y + 7 * u * u; }).then(() => ball.dispose());
      return true;
    });
  }

  /** MEGA / GALAXY: a gold statue of the gifter drops into town and stays there for the rest of the stream */
  async raiseStatue(job, { giant = false } = {}) {
    const G = this.g, v = job.v;
    const key = v ? (v.name || v.id) : (G.room || 'host').replace(/^@/, '');
    const label = job.host ? 'HOST TEST' : `NUKED BY ${job.name.toUpperCase()}`;
    const statue = makeStatue(viewerSpec(key), label, { scale: giant ? 1.7 : 1.25, cosmic: giant, pose: giant ? 'cheer' : pickOne(['cheer', 'point', 'cheer']) });
    let spot;
    if (giant) {
      if (this.giant) { this.giant.obj.userData.dispose(); this.giant = null; }
      spot = GIANT_SPOT; this.giant = { obj: statue, sim: job.sim };
    } else {
      const max = Math.max(1, Math.min(STATUE_SPOTS.length, Number(G.cfg.gifts.maxStatues) || 6));
      if (this.statues.length >= max) { const old = this.statues.shift(); old.obj.userData.dispose(); }
      const used = new Set(this.statues.map((s) => s.spot));
      spot = STATUE_SPOTS.slice(0, max).find((p) => !used.has(p)) || STATUE_SPOTS[0];
      this.statues.push({ obj: statue, sim: job.sim, spot });
    }
    statue.position.copy(spot).add(V(0, 14, 0)); statue.rotation.y = giant ? 0.45 : -spot.x * 0.03;
    this.scene.add(statue);
    const beam = makeBeam(giant ? 18 : 12, giant ? 2.4 : 1.6); beam.position.set(spot.x, spot.y, spot.z); this.scene.add(beam);
    this.sfx.whistle(0.6);
    const from = statue.position.clone();
    this.cam.punch(spot.clone().add(V(0, giant ? 2.6 : 2, 0)), giant ? 0.14 : 0.18, 1.6);
    await this.tween(giant ? 0.8 : 0.6, (u) => { statue.position.lerpVectors(from, spot, u * u); });
    this.sfx.statue(); this.cam.shake(giant ? 0.9 : 0.5); this.fx.dust(spot, giant ? 22 : 12, { color: '#d8c8b4', size: giant ? 1.4 : 0.8, speed: giant ? 3 : 1.8 });
    this.fx.glitterBurst(spot.clone().add(V(0, giant ? 3.5 : 2, 0)), giant ? 160 : 70, { speed: giant ? 8 : 4 });
    this.screen.pop(spot.clone().add(V(0, giant ? 5.2 : 4.4, 0)), giant ? `${job.name.toUpperCase()} THE GREAT` : `NUKED BY ${job.name.toUpperCase()}`, { color: giant ? '#ffe7ff' : '#ffd23f', stroke: giant ? '#4a1aa8' : '#3a2408', size: giant ? 80 : 60, dur: 2.6, rot: -3 });
    this.crowdCheer(2, 0.16);
    await this.wait(giant ? 2.2 : 1.8);
    this.tween(1.2, (u) => { beam.material.opacity = 0.22 * (1 - u); }).then(() => { beam.removeFromParent(); beam.geometry.dispose(); });
    beam.material = beam.material.clone();
  }

  /** GALAXY: the arch sign reads "<name>'s TOWN" until the next galaxy */
  townSign(name, sim) {
    const W = this.g.world;
    let sign = null;
    W.scene.traverse((o) => { if (!sign && o.isMesh && o.geometry && o.geometry.parameters && Math.abs((o.geometry.parameters.width || 0) - 2.95) < 1e-3) sign = o; });
    if (!sign) return;
    if (this.signPlate) { this.signPlate.obj.removeFromParent(); this.signPlate.obj.material.map.dispose(); }
    const c = document.createElement('canvas'); c.width = 1024; c.height = 300; const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 1024, 300); gr.addColorStop(0, '#1b0b4a'); gr.addColorStop(0.5, '#5a1fa8'); gr.addColorStop(1, '#0d1f6b');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 300);
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(255,255,255,${Math.random()})`; g.beginPath(); g.arc(Math.random() * 1024, Math.random() * 300, Math.random() * 2.2, 0, 7); g.fill(); }
    g.strokeStyle = '#ffd23f'; g.lineWidth = 14; g.strokeRect(7, 7, 1010, 286);
    const t1 = `${String(name).toUpperCase()}'S TOWN`;
    let fs = 140; g.font = `${fs}px "ITT Luckiest", "Luckiest Guy", Impact, sans-serif`;
    while (g.measureText(t1).width > 930 && fs > 40) { fs -= 6; g.font = `${fs}px "ITT Luckiest", "Luckiest Guy", Impact, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 18; g.strokeStyle = '#1a0838'; g.strokeText(t1, 512, 128); g.fillStyle = '#ffe7ff'; g.fillText(t1, 512, 128);
    g.font = '58px "ITT Nunito", "Nunito", sans-serif'; g.lineWidth = 10; g.strokeText('HUSS! HUSS!', 512, 246); g.fillStyle = '#ffd23f'; g.fillText('HUSS! HUSS!', 512, 246);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    const plate = new THREE.Mesh(sign.geometry, new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
    plate.position.copy(sign.position); plate.position.z += 0.012; plate.rotation.copy(sign.rotation);
    sign.parent.add(plate);
    this.signPlate = { obj: plate, sim };
    this.fx.glitterBurst(plate.position.clone(), 80, { speed: 4 });
  }

  /** the construction-worker gag: Builder Bob sprints in, hammers, the doors fly back on their hinges */
  async rebuildGate() {
    if (!this.doorsBroken) return;
    const G = this.g, W = G.world;
    const spec = {
      id: 'builderBob', skin: '#f1c7a1', hair: { style: 'short', color: '#7a4a24' },
      top: { style: 'hoodie', color: '#ff7a1a', accent: '#ffe14a', emblem: 'stripe' }, bottom: { style: 'pants', color: '#2f4d8a' },
      shoes: '#6b4428', accessories: ['mustache'], scale: 0.98, build: 1.18, v2: true,
    };
    const b = this.builder = new Actor(this.scene, spec, BUILDER_IN, { yaw: -Math.PI / 2 });
    G.ui.tag(b, 'BUILDER BOB 🔨', 'citizen');
    const hammer = makeHammer(); hammer.rotation.x = Math.PI / 2; hammer.scale.setScalar(1.3);
    const hx = this.stick(b, hammer, { bone: 'handR', until: 8 });
    this.sfx.whirr(0.5);
    await Promise.race([b.walkTo([V(1.4, 0, -3.6)], { speed: 3.2, action: 'sprint', face: -0.6 }), this.wait(2.5)]);
    b.pos.set(1.4, 0, -3.6); b.path = null; b.faceYaw(-0.5);
    b.act('slam', { hits: [0.2, 0.5, 0.8, 1.1, 1.4, 1.7, 2.0] }); b.expr = 'determined';
    const words = ['BONK!', 'TAP TAP', 'CLANK!', 'BONK!'];
    for (let i = 0; i < 7; i++) this.wait(0.2 + i * 0.3).then(() => { this.sfx.clank(); this.fx.dust(V(rand(-1.2, 1.2), rand(0.3, 2.5), GATE_Z + 0.4), 3, { color: '#c8a070', size: 0.4, speed: 1 }); if (i % 2 === 0) this.screen.pop(V(rand(-1.4, 1.4), rand(2, 3.6), GATE_Z + 0.5), words[(i / 2) | 0], { color: '#ffd23f', size: 66, dur: 0.8 }); });
    // the doors fly back onto their hinges
    W.doors.forEach((pv) => {
      const home = pv.userData.home; if (!home) return;
      const from = pv.position.clone(), rx = pv.rotation.x, rz = pv.rotation.z;
      this.wait(0.6).then(() => this.tween(1.3, (u) => {
        const e = easeOutBack(u);
        pv.position.lerpVectors(from, home, Math.min(1, e)); pv.position.y = home.y + Math.sin(Math.PI * u) * 2.5;
        pv.rotation.x = rx * (1 - e) - Math.sin(u * Math.PI) * 1.2 * (1 - u); pv.rotation.z = rz * (1 - u);
      }).then(() => { pv.position.copy(home); pv.rotation.x = 0; pv.rotation.z = 0; }));
    });
    await this.wait(2.3);
    this.doorsBroken = false;
    G.sound.thud(); this.sfx.tada(); this.cam.shake(0.2);
    const done = this.screen.headline('GATE FIXED!', 'the town is open again', { cls: 'gold', top: 760 });
    b.act('cheer'); b.expr = 'grin'; this.unstick(hx);
    await this.wait(1.2);
    done.out();
    b.walkTo([V(-7.5, 0, -2.0)], { speed: 3.4, action: 'sprint' }).then(() => { if (this.builder === b) { G.ui.untag(b); b.dispose(); this.builder = null; } });
    this.wait(3).then(() => { if (this.builder === b) { G.ui.untag(b); b.dispose(); this.builder = null; } });
  }

  // ═══════════════════════════════════════ help panel ════════════════════════════════════════════════════════════
  /** the overlay's help strip shows what the common gifts do (built from config.json, so it never lies) */
  updateHelp() {
    const help = document.getElementById('help'); if (!help) return;
    let span = help.querySelector('[data-help="gifts"]');
    if (!span) span = [...help.children].find((s) => /gift/i.test(s.textContent));
    if (!span) { span = document.createElement('span'); help.appendChild(span); }
    span.dataset.help = 'gifts';
    span.textContent = '';
    helpLine(this.routes).forEach((p, i) => { if (i) span.append(document.createTextNode(' · ')); const b = document.createElement('b'); b.textContent = p; span.appendChild(b); });
  }
}

const TAU_SPIN = Math.PI * 2 * 6;      // six full turns for the TikTok spin

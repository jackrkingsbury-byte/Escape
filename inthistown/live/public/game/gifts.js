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
//   • "THANK YOU <name> FOR THE <gift>!" is built only in onGift(), i.e. only for a gift event the server sent, and is
//     shown when that gift's effect STARTS (showThanks), so it never sits over somebody else's effect. In LIVE mode
//     the server only forwards REAL gifts; in demo mode the DEMO badge is on screen.
//   • Host test buttons (control page) call hostTest(): every banner says "HOST · … TEST", never "THANK YOU"; a
//     "HOST TEST · <effect>" chip stays up while it plays, and no line names a gift or says anyone is "buying".
//   • Gift spam: 3+ roses waiting in a row merge into one MASS ACCEPT; when more than 12 small gags wait, the oldest
//     are skipped — counted, logged and shown in a dock chip, never dropped silently (their THANK YOU still shows).
//   • Anything created from simulated data (statues, the "<name>'s TOWN" sign) is tagged sim and removed by
//     purgeSim() the moment a real LIVE starts.

import * as THREE from 'three';
import { Actor } from './actors.js';
import { viewerSpec } from './avatar.js';
import { cleanForDisplay, cleanForSpeech } from './text.js';
import { GATE_Z, GATE_HALF, JUDGE, TERRACE_H, GUS_POS, GUS_YAW } from './world.js';
import { routeGift, routeMap, helpLine, EFFECTS, EFFECT_LABEL, MAJOR, NUKES, DEFAULT_GIFT_ROUTES, normGiftName } from './giftroutes.js';
import { GiftSfx } from './sfx.js';
import { gusSpec } from './gusoutfit.js';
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
const GUARD_POS = GUS_POS.clone();             // Gus, at his desk by the left tower (world.js)
const GUARD_YAW = GUS_YAW;
const SPAWN_RIGHT = V(6.6, 0, -2.4);           // a gifter who never joined zooms in from here
const INSIDE = V(0, 0, GATE_Z - 1.2);
const ARCH_TOP = V(0, 4.39, -5.12);            // standing on top of the gate (behind the battlements)
const IMPACT = V(0, 1.0, -4.55);               // where the bomb lands (just in front of the doors)
const BUILDER_IN = V(7.0, 0, -2.6);
// gold statues stand on the top terrace; the right side and the middle fill first (the top-left corner is the DEMO badge's)
const STATUE_SPOTS = [[3.8, -10.4], [5.3, -9.5], [-3.8, -10.4], [6.8, -9.9], [-5.3, -9.5], [-6.8, -9.9]].map(([x, z]) => V(x, 3 * TERRACE_H, z));
// the giant galaxy statue stands on the street left of the gate, close enough in that a phone never crops it
const GIANT_SPOT = V(-2.9, 0, -4.7);
// 1-coin gags: the gifter hops onto one of these spots in the open square (|x| <= 2, clear of the line's first slot)
const GAG_SPOTS = [V(0.6, 0, GATE_Z + 2.6), V(-0.8, 0, GATE_Z + 2.6), V(-2.0, 0, GATE_Z + 2.75)];
// the galaxy / nuke party dance line in front of the gate
const PARTY_Z = GATE_Z + 2.4;
// ACCEPT entrances, used in turn (a conveyor of roses keeps the quick dash)
const ROSE_VARIANTS = ['carpet', 'tango', 'bow', 'lantern'];

// soot/stars/blush textures for small decals
let _blushTex = null;
function blushTex() {
  if (_blushTex) return _blushTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,80,130,.85)'); gr.addColorStop(1, 'rgba(255,80,130,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  _blushTex = new THREE.CanvasTexture(c); _blushTex.colorSpace = THREE.SRGBColorSpace; return _blushTex;
}

// a cartoon crack for the gate front (each nuke of a combo adds more)
let _crackTex = null;
function crackTex() {
  if (_crackTex) return _crackTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  g.strokeStyle = 'rgba(40,28,22,.92)'; g.lineCap = 'round'; g.lineJoin = 'round';
  const branch = (x, y, ang, len, w) => {
    if (len < 12 || w < 1) return;
    g.lineWidth = w; g.beginPath(); g.moveTo(x, y);
    let px = x, py = y;
    for (let i = 0; i < 4; i++) { const a = ang + (Math.random() - 0.5) * 0.9; px += Math.cos(a) * len / 4; py += Math.sin(a) * len / 4; g.lineTo(px, py); }
    g.stroke();
    branch(px, py, ang + (Math.random() - 0.5) * 1.4, len * 0.6, w * 0.65);
    if (Math.random() < 0.6) branch(px, py, ang + (Math.random() < 0.5 ? 1 : -1) * 0.9, len * 0.45, w * 0.55);
  };
  for (let k = 0; k < 6; k++) branch(128, 128, (k / 6) * Math.PI * 2 + Math.random() * 0.5, 110, 7);
  _crackTex = new THREE.CanvasTexture(c); _crackTex.colorSpace = THREE.SRGBColorSpace; return _crackTex;
}

/** a little parachute (canopy + strings), origin at the jumper's hands */
function makeParachute(color = '#ff5c8a') {
  const g = new THREE.Group();
  g.name = 'parachute';             // the QA run counts these: none may be left once the jumpers are home
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.7, side: THREE.DoubleSide });
  const can = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat);
  can.scale.y = 0.55; can.position.y = 1.15; g.add(can);
  const capMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.7, side: THREE.DoubleSide });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 4, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.scale.y = 0.55; cap.position.y = 1.32; g.add(cap);
  const pts = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; pts.push(0, 0, 0, Math.cos(a) * 0.83, 1.15, Math.sin(a) * 0.83); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const lm = new THREE.LineBasicMaterial({ color: '#3a3030' });
  g.add(new THREE.LineSegments(lg, lm));
  g.userData.dispose = () => { g.removeFromParent(); can.geometry.dispose(); cap.geometry.dispose(); lg.dispose(); mat.dispose(); capMat.dispose(); lm.dispose(); };
  return g;
}

/** the guard's cap, when it is blown off his head */
function makeCap(color = '#2a3a6b') {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  const band = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.4, metalness: 0.3 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.19, 0.14, 16), m); top.position.y = 0.07; g.add(top);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.195, 0.195, 0.035, 16), band); ring.position.y = 0.02; g.add(ring);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 16, 1, false, -Math.PI / 2, Math.PI), m);
  brim.position.set(0, 0.0, 0.1); g.add(brim);
  g.userData.dispose = () => { g.removeFromParent(); g.traverse((o) => o.geometry && o.geometry.dispose()); m.dispose(); band.dispose(); };
  return g;
}

/** a red carpet that unrolls from the doors towards the camera (scale.z 0 → length) */
export function makeCarpet() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#c8102e', roughness: 0.85 });
  const gold = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.4, metalness: 0.4 });
  const geo = new THREE.BoxGeometry(1.15, 0.03, 1); geo.translate(0, 0.015, 0.5);
  const edge = new THREE.BoxGeometry(0.07, 0.035, 1); edge.translate(0, 0.02, 0.5);
  g.add(new THREE.Mesh(geo, red));
  for (const x of [-0.56, 0.56]) { const e = new THREE.Mesh(edge, gold); e.position.x = x; g.add(e); }
  g.userData.dispose = () => { g.removeFromParent(); geo.dispose(); edge.dispose(); red.dispose(); gold.dispose(); };
  return g;
}

/** a rose to hold in the teeth (stem along x) */
function makeRose() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: '#e0123a', roughness: 0.6 });
  const green = new THREE.MeshStandardMaterial({ color: '#2f8a3a', roughness: 0.7 });
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), red); head.scale.set(1, 0.85, 1); head.position.x = 0.2; g.add(head);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), green); stem.rotation.z = Math.PI / 2; stem.position.x = 0.03; g.add(stem);
  g.userData.dispose = () => { g.traverse((o) => o.geometry && o.geometry.dispose()); red.dispose(); green.dispose(); };
  return g;
}

export class GiftDirector {
  constructor(game) {
    this.g = game;
    const { scene, camera, sound, cfg } = game;
    this.scene = scene;
    this.cfg = cfg;
    cfg.gifts = cfg.gifts || {};
    this.routes = { ...DEFAULT_GIFT_ROUTES, ...cfg.gifts, byName: { ...DEFAULT_GIFT_ROUTES.byName, ...(cfg.gifts.byName || {}) } };
    this.routes.__map = routeMap(cfg.gifts.byName);   // defaults + the valid config.json entries
    this.sfx = new GiftSfx(sound);
    this.fx = new Particles(scene, camera);
    this.fx.scale = (cfg.graphics && cfg.graphics.fxScale) || 1;
    this.screen = new ScreenFx();
    // big gift HEADLINES ("MAKE IT RAIN!", "DISCO TOWN!") only when cfg.hud.giftHeadlines is on: by default the one
    // bottom note is the gift's text, and the 3D effect is the show (the headline's object is still returned)
    if (this.g.cfg?.hud?.giftHeadlines !== true && this.g.cfg?.hud?.notes !== false) {
      this.screen.headline = () => ({ out() { return Promise.resolve(); }, set() {}, el: null });
    }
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
    this.paraJobs = new Set();   // nuke paratroopers in the air / on their way home (see paratroopers())
    this.chutes = new Set();     // parachute meshes currently in the scene
    this.doorsBroken = false;
    this.frozen = false;         // test hook: stops the game clock (not the render loop) for exact screenshots
    this.doorToken = 0;
    this.lastTrail = 0;
    this.skippedGags = 0;        // small gags skipped during gift spam (logged + shown, never silent)
    this.nukedTotal = 0;         // people let in by nukes this session ("… nuked in tonight")
    this.giftTally = new Map();  // accept gifts this session: gift name → count ("ROSE #7 TONIGHT")
    this.giftBy = new Map();     // per viewer + gift → count ("ANA ×3")
    this.roseVariant = 0;        // which ACCEPT entrance plays next
    this.stageUsed = new Set();  // GAG_SPOTS taken right now
    this.cracks = [];            // crack decals on the gate front
    this.hostLive = 0;           // HOST test effects playing (keeps the HOST TEST chip up)
    this.guard = this.makeGuard();
    this.snapshotLook();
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
    // the one place a "THANK YOU" is built — only ever for a gift event that really arrived. It is shown when the
    // gift's first effect starts (showThanks); one banner per gift, however many effects the gift has.
    const many = gname.toUpperCase().endsWith('S') ? gname.toUpperCase() : gname.toUpperCase() + 'S';
    const thanks = {
      kind, big: `THANK YOU ${v.display.toUpperCase()}`, small: `FOR THE ${what}!`, img: g.image || null, shown: false,
      merge: { key: 'thanks:' + gname.toUpperCase(), name: v.display.toUpperCase(), what, whatMany: many },
    };
    // a spoken thank-you only when switched on (tts.speak.thanks — OFF by default: a gift never takes the voice away
    // from the viewer's comment or Gus). Never for a Rosa: its "<name>! Skipped the line!" is game.js giftSkipLine's
    // cut-in (tts.speak.rosa — also off by default)
    if (!m.host && !route.effects.includes('skipLine')) this.g.narrator?.thank?.(cleanForSpeech(v.display, 24));
    const isRosa = route.effects.includes('skipLine');
    const nk = route.effects.includes('vipEntry') ? 'vip' : isRosa ? 'rosa'
      : normGiftName(gname) === 'rose' || route.effects.every((e) => e === 'skipAhead' || e === 'mention') && /rose/i.test(gname) ? 'rose' : 'gift';
    if (this.g.hud && this.g.hud.H?.giftPop !== false) {
      // ONE small pop-up sign in the MIDDLE of the screen per gift, the moment it arrives (hud.giftPop): the gift's
      // picture, "@name" and what it does ("SENT A ROSE · +1", "SKIPPED THE LINE!"). Not read out, never pauses
      // anything — the turn, the voice and the line carry on underneath. The 3D effects below still play.
      const inside = v.state === 'citizen' || v.state === 'gate';
      try {
        this.g.hud.giftPop({ name: v.display, avatarUrl: v.avatar || null, img: g.image || null, gift: gname, kind: nk, count,
          text: isRosa && inside ? `SENT ${/^[aeiou]/i.test(gname) ? 'AN' : 'A'} ${gname}!` : undefined });
      } catch (e) { console.warn('[gifts] giftPop', e); }
      thanks.shown = true;                       // the pop-up IS the thank-you on screen
    } else if (this.g.hud?.notesOn && !(isRosa && this.g.hud.H?.rosaCallout !== false)) {
      // hud.giftPop false: the older small bottom note per gift (hud.note): "🌹 Ava sent a Rose · +1". The same sender +
      // gift combines into the showing note with an in-place count. (A Rosa then gets hud.rosaCallout from giftSkipLine.)
      try { this.g.hud.note({ name: v.display, avatarUrl: v.avatar || null, gift: gname, kind: nk, count }); } catch (e) { console.warn('[gifts] note', e); }
      thanks.shown = true;                       // the note IS the thank-you on screen
    }
    // Rose / Rosa / mention pops ARE their thank-you (hud.mention / hud.rosa): no extra banner for them
    if (route.effects.every((e) => e === 'skipAhead' || e === 'skipLine' || e === 'mention')) thanks.shown = true;
    thanks.hud = { name: v.display, avatarUrl: v.avatar || null, gift: gname, count, coins: route.total };
    const base = { v, name: v.display, gift: gname, count, coins: route.total, avatarUrl: v.avatar || null, thanks, sim: !!m.sim || this.g.mode !== 'live' };
    for (const effect of route.effects) this.enqueue({ ...base, effect });
    if (this.g.hud) this.g.hud.pulseGift(gname, Number(g.coins) || 0, count);
  }

  /** HOST test buttons on the control page (labelled HOST, never shown as a viewer gift) */
  hostTest(effect) {
    if (!EFFECTS.includes(effect)) return;
    const G = this.g;
    const needsViewer = !NUKES.has(effect);
    let v = needsViewer ? (G.queue[0] || (G.current && G.current.v) || pickOne(G.citizens.filter((c) => G.actors.has(c.id))) || null) : null;
    if (needsViewer && !v && (effect === 'accept' || effect === 'moneyRain')) {
      G.ui.banner('host', `HOST · ${EFFECT_LABEL[effect]} TEST`, 'nobody in line to test on — add a viewer first', { dur: 2.6, host: true });
      return;
    }
    G.ui.banner('host', `HOST · ${EFFECT_LABEL[effect]} TEST`, v ? `on ${v.display} · not a real gift` : 'not a real gift', { dur: 2.4, host: true });
    this.enqueue({ effect, v, name: v ? v.display : 'HOST', host: true, sim: G.mode !== 'live' });
  }

  /** true while gift effects own the gate (game.js then waits with the next turn) */
  holdsGate() { return !!this.running || this.busy || this.major.length > 0; }
  /** game-clock speed: slow-mo during nuke impacts; 0 while `frozen` (headless screenshot tests pause the town) */
  get timeScale() { return this.frozen ? 0 : this.cam.timeScale; }

  /** per frame (game clock dt — slowed during slow-mo) */
  update(dt) {
    this.fx.update(dt);
    if (this.guard) this.guard.update(dt, this.g.camera.position);
    if (this.builder) this.builder.update(dt, this.g.camera.position);
    // (a tween may start another tween while it runs: those land in the fresh array and are kept)
    if (this.tweens.length) {
      const running = this.tweens; this.tweens = [];
      const keep = running.filter((f) => { try { return !f(dt); } catch (e) { console.error('[gifts] tween', e); return false; } });
      this.tweens = this.tweens.length ? keep.concat(this.tweens) : keep;
    }
    // props stuck to bones (re-parented if a character gets rebuilt, e.g. into the gold millionaire suit)
    const now = this.g.clock;
    if (this.attach.length) this.attach = this.attach.filter((x) => {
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
    if (this.major.length !== this._nextLen || this.major[0] !== this._next0) {      // (only when the queue changed: no arrays per frame)
      this._nextLen = this.major.length; this._next0 = this.major[0];
      this.screen.setNext(this.major.map((j) => ({ name: j.name, nuke: NUKES.has(j.effect), icon: NUKES.has(j.effect) ? '💣' : j.effect === 'moneyRain' ? '💸' : '🌹' })));
    }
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
    this.clearParatroopers();
    for (const x of this.attach) x.obj.removeFromParent();
    this.attach = []; this.trails.clear();
    this.fx.clear(); this.screen.clear();
    this.restoreDoors(true);
    this.clearCracks(); this.restoreCap();
    this.combo = 0; this.hostLive = 0; this.stageUsed.clear();
    // "tonight" counters start again (a demo session's roses / nukes never count towards a real LIVE's numbers)
    this.giftTally.clear(); this.giftBy.clear(); this.nukedTotal = 0; this.skippedGags = 0;
    for (const id of ['host', 'party', 'rose', 'skip']) this.g.ui.chip(id, null);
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
    if (this.running || this.busy || !this.major.length) return;
    this.runMajors().catch((e) => console.error('[gifts] effect failed', e));
  }
  async runMajors() {
    // busy covers the whole run including Builder Bob's repair, so a gift that lands while he works waits for the
    // doors (instead of starting a second run beside him), and no visitor is called up to a broken gate
    this.busy = true;
    this.fxStage(true);
    try {
      do {
        while (this.major.length) {
          const job = this.major.shift();
          // 3+ roses waiting in a row (gift spam): one MASS ACCEPT instead of a long conveyor
          let batch = null;
          if (job.effect === 'accept' && !job.host) {
            const more = [];
            while (this.major.length && this.major[0].effect === 'accept' && !this.major[0].host && more.length < 7) more.push(this.major.shift());
            if (more.length >= 2) batch = [job, ...more]; else this.major.unshift(...more);
          }
          this.running = job;
          // the last effect's THANK YOU makes way; this one's appears now (merged names for a mass accept)
          this.g.ui.clearBanner('thanks');
          for (const j of batch || [job]) this.showThanks(j, 3.4);
          if (job.host) this.hostChip(job, 1);
          try {
            if (batch) await this.fx_massAccept(batch);
            else if (job.effect === 'accept' && job.v && job.v.state === 'citizen') await this.fx_roseCitizen(job);
            else await this['fx_' + job.effect](job);
          } catch (e) { console.error('[gifts] effect failed', job.effect, e); }
          finally { if (job.host) this.hostChip(job, -1); }
        }
        this.running = null;
        if (this.doorsBroken) await this.rebuildGate();
      } while (this.major.length);                 // gifts that arrived during the repair play now
    } finally {
      this.running = null; this.busy = false;
      this.fxStage(false);
    }
    const G = this.g;
    G.nextCallAt = Math.max(G.nextCallAt, G.clock + 1.6);
    G.updatePrompt(); G.updateStats(); G.broadcast(true);
  }
  runSmall(job) {
    if (this.small >= 3) {
      this.smallWait.push(job);
      if (this.smallWait.length > 12) {
        // gift spam: the oldest waiting gag is skipped, but never silently — its THANK YOU still shows (merged with
        // the others), the skip is logged, and a dock chip shows how many were skipped tonight
        const old = this.smallWait.shift();
        this.skippedGags++;
        this.showThanks(old, 2.4);
        console.info(`[gifts] gift spam: skipped the ${old.effect} effect for ${old.name} (${this.skippedGags} skipped tonight)`);
        this.g.ui.chip('skip', `${this.skippedGags} SMALL GIFT EFFECT${this.skippedGags > 1 ? 'S' : ''} SKIPPED (SPAM)`);
        clearTimeout(this._skipT); this._skipT = setTimeout(() => this.g.ui.chip('skip', null), 8000);
      }
      return;
    }
    this.small++; this.fxStage(true);
    this.showThanks(job, 2.6);
    if (job.host) this.hostChip(job, 1);
    const fn = this['fx_' + job.effect];
    Promise.resolve(fn ? fn.call(this, job) : null).catch((e) => console.error('[gifts] gag failed', job.effect, e)).finally(() => {
      this.small--; this.fxStage(false);
      if (job.host) this.hostChip(job, -1);
      if (this.smallWait.length) this.runSmall(this.smallWait.shift());
    });
  }
  /** the gift's THANK YOU banner, once, when its effect starts (owner 'thanks': the next effect clears it) */
  showThanks(job, dur = 3.2) {
    const t = job && job.thanks;
    if (!t || t.shown) return;
    t.shown = true;
    const G = this.g;
    if (G.hud && t.hud) {
      try { G.hud.thanks(t.hud); } catch (e) { console.warn('[gifts] hud.thanks', e); }
      return;                                   // (the spoken thank-you was said when the gift arrived: onGift)
    }
    G.ui.banner(t.kind, t.big, t.small, { img: t.img, dur, owner: 'thanks', merge: t.merge });
  }
  /** the persistent "HOST TEST · <effect>" chip while any host test effect plays */
  hostChip(job, d) {
    this.hostLive = Math.max(0, this.hostLive + d);
    const label = EFFECT_LABEL[job.effect] || EFFECT_LABEL.accept || job.effect;
    if (d > 0) this.hostLabel = label;
    this.g.ui.chip('host', this.hostLive ? `HOST TEST · ${this.hostLabel}` : null, 'host');
  }
  /**
   * body.gfx-on while any gift effect plays: index.html hides the GATE PAUSED stamp so the two never stack.
   * It comes back 1.6 s after the last effect, once its final headline ("GATE FIXED!") has faded.
   */
  fxStage(on) {
    if (on) { document.body.classList.add('gfx-on'); return; }
    this.wait(1.6).then(() => { if (!this.busy && !this.small) document.body.classList.remove('gfx-on'); });
  }
  /** the next waiting major is a nuke (→ combo, don't rebuild the gate yet) */
  nukeNext() { return this.major.length && NUKES.has(this.major[0].effect); }

  // ═══════════════════════════════════════ helpers ═══════════════════════════════════════════════════════════════
  wait(s) { return this.g.wait(s); }
  /** an effect needs the gate: let a running verdict finish, then the person standing there steps aside */
  async claimGate() {
    const G = this.g;
    // NUMBER ONE RULE: a gift never cuts off a viewer at the gate. The effect waits (up to ~30 s) for the turn to end —
    // the comment is read in full and Gus answers — and only then takes the gate.
    for (let i = 0; i < 300 && G.current && !G.current.cancelled; i++) await this.wait(0.1);
    if (G.current) G.stepAside();
    G.ui.hidePrompt(); G.ui.hideRule(); G.ui.hideBubble();
    // Gus's line about the PREVIOUS gift (rose conveyor: "Gate's open, <last gifter>") must not hang over the next one
    if (G.gk && !G.current) G.ui.hideGk();
  }
  /** a one-off motion on an actor (resolves any motion it replaces, so nobody waiting on it hangs) */
  mo(a, dur, step, end) {
    a.cancelMotion(false);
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
    // reuse the spot they already own (e.g. a citizen who became TOWN MILLIONAIRE), so no square spot is leaked
    const slot = G.citizenSlots.find((x) => x.used === v.id) || G.allocCitizenSlot(v);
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
    // Gus's look: config gus.outfit 'trend' (default: blue beanie + "in this town!" hoodie) | 'hoodie' | 'officer' (gusoutfit.js)
    const spec = gusSpec(this.g.cfg?.gus?.outfit || 'trend');
    this.guardSpec = spec;
    const a = new Actor(this.scene, spec, GUARD_POS, { yaw: GUARD_YAW });
    a.act(spec.idle || 'crossArms'); a.expr = spec.happy ? 'smile' : 'determined';
    return a;
  }
  /** NUKE: the blast launches the guard's cap; it spins up and lands on the street beside him */
  launchCap() {
    const g = this.guard; if (!g || this.capOff) return;
    this.capOff = true;
    const from = this.headPos(g, 0.12);
    g.rebuild({ ...this.guardSpec, beanie: false, hair: this.guardSpec.bareHair || this.guardSpec.hair, accessories: (this.guardSpec.accessories || []).filter((x) => x !== 'cap') });
    const cap = makeCap(this.guardSpec.beanieColor || this.guardSpec.capColor); cap.scale.setScalar(1.2);
    const to = V(GUARD_POS.x - 0.7, 0.03, GUARD_POS.z + 1.25);
    cap.position.copy(from); this.scene.add(cap); this.flyingCap = cap;
    this.tween(1.5, (u) => {
      cap.position.lerpVectors(from, to, u); cap.position.y = lerp(from.y, to.y, u) + Math.sin(Math.PI * u) * 4.2;
      cap.rotation.set(u * 13, 0, u * 4 * (1 - u));
    }).then(() => { if (this.flyingCap === cap) { cap.rotation.set(0, 0.6, 0); this.fx.dust(to, 3, { size: 0.3 }); } });
    this.wait(0.35).then(() => this.screen.pop(from.clone().add(V(0.2, 1.2, 0)), 'MY CAP!', { color: '#ffffff', stroke: '#1f2a4d', size: 58, dur: 1.2, rot: 5 }));
  }
  /** the guard puts his cap back on (after the gate is rebuilt / on clear) */
  restoreCap() {
    if (!this.capOff) return;
    this.capOff = false;
    if (this.flyingCap) { this.flyingCap.userData.dispose(); this.flyingCap = null; }
    if (this.guard) this.guard.rebuild(this.guardSpec);
  }
  guardIdle() { const a = this.guard; a.act(this.guardSpec?.idle || 'crossArms'); a.expr = this.guardSpec?.happy ? 'smile' : 'determined'; a.spin.set(0, 0, 0); a.lift = 0; }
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
    // they may have walked in as a citizen while we waited for the gate (their own verdict was running): rose shower instead
    if (v.state === 'citizen' && G.actors.has(v.id)) return this.fx_roseCitizen(job);
    const conveyor = this.major.length > 0 && this.major[0].effect === 'accept';   // more roses waiting → keep it snappy
    const k = conveyor ? 0.75 : 1;
    this.fromQueue(v); v.state = 'gate'; v.vip = true;
    G.layoutQueue();
    const a = this.actorFor(v);
    a.slotTarget = null;
    this.crown(v, a);
    G.ui.tag(a, v.display, 'gate vip crown');
    this.countRose(job);
    // 1) rose petals rain on them, then they come to the gate — one of four entrances, in turn
    const variant = conveyor ? 'dash' : ROSE_VARIANTS[this.roseVariant++ % ROSE_VARIANTS.length];
    this.fx.petals(a.pos, 100, 1.0, 3.2);
    const nm = cleanForSpeech(v.display, 24);
    // a HOST test never names a gift (no "rose") — it is the host's choice, not a viewer's gift
    G.sound.moment?.('rose', 5, () => this.sfx.harp());
    G.narrator.announce('banners', job.host ? pickOne(["Host's choice: straight in!", `${nm}, the host says come in!`])
      : pickOne([`${nm}, straight in!`, 'A rose! Come on in!', `Rose for ${nm}!`]));
    let carpet = null;
    if (variant === 'carpet') {
      // a red carpet rolls out of the doors; they strut down it to the gate
      carpet = makeCarpet(); carpet.position.set(0, 0.01, GATE_Z + 0.35); carpet.scale.z = 0.001; this.scene.add(carpet);
      this.sfx.whirr(0.5);
      const len = JUDGE.z + 2.6 - (GATE_Z + 0.35);
      await this.tween(0.55, (u) => { carpet.scale.z = Math.max(0.001, easeOutBack(u) * len); });
      await this.dash(a, V(0, 0, JUDGE.z + 2.3), 0.5);
      a.lookCam = false;
      await Promise.race([a.walkTo([JUDGE], { speed: 2.3, face: Math.PI }), this.wait(1.6)]);
      a.pos.copy(JUDGE); a.path = null;
    } else await this.dash(a, JUDGE, 0.55 * k);
    a.faceYaw(0); a.lookCam = true; a.act('idle'); a.expr = 'grin';
    if (variant === 'tango') await this.roseTango(a);
    // 2) the guard swoons (or bows and kisses their hand), gold ACCEPTED stamp, HUSS, confetti, the gate swings open
    if (variant === 'bow') await this.guardBow(a);
    else this.guardSwoon(1.6 * k);
    if (variant === 'lantern') this.heartLantern(a);
    // Gus reacts to the gift instead of judging ("A ROSE?! …fine, get in"). Real gifts only, never the HOST test.
    // (it waits for the ACCEPTED stamp to clear, so the stamp never covers his line)
    if (!job.host && G.gk && G.cfg.ai?.giftLines) this.wait(1.8 * k).then(() => G.gk.giftLine(v, job.gift || 'Rose', 'accept'));
    G.ui.stamp('vip', 'ACCEPTED'); this.wait(1.7 * k).then(() => G.ui.stampOut());
    this.cam.shake(0.35); this.cam.punch(V(0, 1.4, -3.4), 0.16, 0.6 * k);
    G.sound.stamp();
    G.burst(V(0, 4.9, GATE_Z + 1.0), 170);
    this.fx.petals(V(0, 0, JUDGE.z), 80, 1.6, 4.5);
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
    if (carpet) { const c = carpet, z0 = c.scale.z; this.tween(0.5, (u) => { c.scale.z = Math.max(0.001, z0 * (1 - u)); }).then(() => c.userData.dispose()); }
    this.closeDoorSoon(1.0);
  }
  /** ACCEPT streak chip: "🌹 ROSE #7 TONIGHT · ANA ×3" (counts the real gift's own name; never for a host test) */
  countRose(job) {
    if (!job || job.host || !job.v || job.counted) return;
    job.counted = true;
    const gname = String(job.gift || 'gift').toUpperCase();
    const n = (this.giftTally.get(gname) || 0) + (job.count || 1);
    this.giftTally.set(gname, n);
    const key = job.v.id + '|' + gname;
    const mine = (this.giftBy.get(key) || 0) + (job.count || 1);
    this.giftBy.set(key, mine);
    const who = String(job.v.display || '').toUpperCase();
    if (!this.g.hud?.notesOn) this.g.ui.chip('rose', `🌹 ${gname} #${n} TONIGHT${mine > 1 ? ` · ${who.length > 12 ? who.slice(0, 11) + '…' : who} ×${mine}` : ''}`, 'rose');
    clearTimeout(this._roseT); this._roseT = setTimeout(() => this.g.ui.chip('rose', null), 7000);
  }
  /** ACCEPT entrance: a rose in the teeth and a tango spin */
  async roseTango(a) {
    const rose = makeRose(); rose.position.set(-0.12, 0.07, 0.36); rose.rotation.y = 0.15;
    const st = this.stick(a, rose, { until: 3.2, onEnd: () => rose.userData.dispose() });
    a.act('dance', { speed: 1.4 }); a.expr = 'wink';
    this.sfx.whirr(0.8);
    const y0 = a.yaw;
    await this.tween(1.1, (u) => { a.yaw = a.targetYaw = y0 + smooth(u) * Math.PI * 4; a.spin.z = Math.sin(u * Math.PI) * 0.22; a.lift = Math.sin(u * Math.PI) * 0.25; });
    a.spin.set(0, 0, 0); a.lift = 0; a.yaw = a.targetYaw = 0;
    a.act('idle', { reachR: 'out' }); a.expr = 'grin';
    this.screen.pop(this.headPos(a, 0.9), 'OLÉ!', { color: '#ff3b5c', stroke: '#2a0a14', size: 76, dur: 1.2, rot: -6 });
    this.wait(1.4).then(() => this.unstick(st));
  }
  /** ACCEPT entrance: the guard strides over, bows deeply and kisses their hand, then goes back */
  async guardBow(a) {
    const g = this.guard; if (!g) return;
    const stand = V(a.pos.x - 0.75, 0, a.pos.z - 0.05);
    await this.dash(g, stand, 0.45);
    g.faceTowards(a.pos); a.faceTowards(g.pos);
    a.act('idle', { reachR: 'out' });
    g.act('idle', { reachR: 'out' }); g.expr = 'smile';
    await this.tween(0.5, (u) => { g.spin.x = smooth(u) * 0.55; });
    this.sfx.kiss(); this.fx.heartsFrom(this.headPos(a, -0.4).add(V(-0.3, 0, 0.2)), 6, { speed: 1.1 });
    this.screen.pop(this.headPos(a, 0.6).add(V(-0.4, 0, 0)), 'MWAH!', { color: '#ff5c8a', stroke: '#2a0a14', size: 64, dur: 1.1, rot: 6 });
    await this.wait(0.45);
    await this.tween(0.4, (u) => { g.spin.x = 0.55 * (1 - smooth(u)); });
    g.spin.set(0, 0, 0);
    a.faceYaw(0);
    this.dash(g, GUARD_POS.clone(), 0.45).then(() => { g.yaw = g.targetYaw = GUARD_YAW; this.guardIdle(); });
  }
  /** ACCEPT entrance: a glowing heart lantern floats up behind them */
  heartLantern(a) {
    const h = heartSprite('#ff4f7d', 1.2);
    const glow = heartSprite('#ffd0dc', 1.9); glow.material.opacity = 0.35;
    const from = a.pos.clone().add(V(0, 1.2, -0.4));
    h.position.copy(from); glow.position.copy(from); this.scene.add(glow); this.scene.add(h);
    this.sfx.harp(0.2);
    this.tween(3.4, (u) => {
      const p = from.clone().add(V(Math.sin(u * 6) * 0.25, u * 4.2, -u * 0.6));
      h.position.copy(p); glow.position.copy(p);
      const s = 1.2 + Math.sin(u * 14) * 0.06; h.scale.setScalar(s); glow.scale.setScalar(s * 1.6);
      h.material.opacity = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1; glow.material.opacity = 0.35 * h.material.opacity;
      if (Math.random() < 0.3) this.fx.spawn('sparkle', { pos: p.clone().add(V(rand(-0.4, 0.4), rand(-0.4, 0.4), 0)), vel: V(0, -0.4, 0), gravity: 0, drag: 1, life: 0.6, size: 0.5, size1: 0.1, color: '#ffd0dc' });
    }).then(() => { h.removeFromParent(); glow.removeFromParent(); h.material.dispose(); glow.material.dispose(); });
  }
  /** several roses at once: everyone lines up in front of the gate, one ACCEPTED stamp, all in together */
  async fx_massAccept(jobs) {
    const G = this.g;
    await this.claimGate();
    const seen = new Set(), people = [];
    for (const j of jobs) { this.countRose(j); if (j.v && !seen.has(j.v.id)) { seen.add(j.v.id); people.push(j); } }
    const gate = [];
    for (const j of people) {
      if (j.v.state === 'citizen' && G.actors.has(j.v.id)) { this.fx_roseCitizen(j); continue; }   // already in: rose out front
      gate.push(j);
    }
    if (!gate.length) { await this.wait(1.8); return; }
    const n = gate.length;
    const xs = gate.map((_, i) => (n === 1 ? 0 : -2.3 + (4.6 * i) / (n - 1)));
    const actors = gate.map((j) => {
      const v = j.v; this.fromQueue(v); v.state = 'gate'; v.vip = true;
      const a = this.actorFor(v); a.slotTarget = null; this.crown(v, a);
      G.ui.tag(a, v.display, 'gate vip crown'); G.ui.flashTag(a, 6, true);
      return a;
    });
    G.layoutQueue();
    const head = this.screen.headline(`MASS ACCEPT! ×${jobs.length}`, `${n} in at once`, { cls: 'pink', top: 1180 });   // below the line-up: the THANK YOU banner and the stamp own the top half
    G.narrator.announce('banners', `Mass accept! ${n} straight in!`);
    G.sound.moment?.('mass', 5, () => this.sfx.harp());
    this.fx.petals(V(0, 0, JUDGE.z), 140, 3.0, 5);
    await Promise.all(actors.map((a, i) => this.wait(i * 0.08).then(() => this.dash(a, V(xs[i], 0, JUDGE.z + 0.25), 0.6))));
    actors.forEach((a) => { a.faceYaw(0); a.lookCam = true; a.act('cheer', { speed: 1.2 }); a.expr = 'grin'; });
    this.guardSwoon(1.4);
    G.ui.stamp('vip', 'ACCEPTED'); this.wait(1.7).then(() => G.ui.stampOut());
    this.cam.shake(0.4); G.sound.stamp();
    G.burst(V(0, 4.9, GATE_Z + 1.0), 220);
    this.openDoor(); this.crowdCheer(2, 0.14);
    await this.wait(1.8);
    head.out();
    actors.forEach((a, i) => this.wait(i * 0.18).then(() => this.admit(gate[i].v, a, { via: [V(xs[i] * 0.25, 0, GATE_Z + 0.3), INSIDE], speed: 3.0 })));
    await this.wait(1.0 + n * 0.18);
    this.closeDoorSoon(1.5);
  }
  /** already a citizen: a rose shower where they stand + the crowd cheers */
  async fx_roseCitizen(job) {
    const G = this.g, v = job.v;
    const a = v && G.actors.get(v.id);
    if (!a) { this.crowdCheer(1.4, 0.1); return; }
    this.countRose(job);
    this.crown(v, a); G.ui.tagClass(a, `citizen vip crown`); G.ui.flashTag(a, 4, true);
    this.fx.petals(a.pos, 90, 0.9, 3); this.sfx.harp();
    // out front: they leap over the wall into a spotlight at 1.3x, crowned, and perform (game.perform)
    if (EM && EM.randomEmote && !a.path && !a.motion && !v.onWall && !v.onStage) {
      G.perform(v, a, EM.randomEmote('hype'), true, { cmd: job.host ? '' : '🌹' });
      this.crowdCheer(1.6, 0.1);
      await this.wait(2.6);
      return;
    }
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
  /**
   * 1-coin gags happen out front where the stream can see them: the gifter hops out of the line / over the wall onto
   * a free GAG_SPOT, grows to 1.3x in a ground spotlight (name tag lit), does the gag, and back() hops them home.
   * Someone at the gate, already performing or with no free spot plays the gag where they stand (back() is a no-op).
   */
  async toStage(v) {
    const G = this.g;
    const a = this.gagActor(v);
    const none = { a, spot: null, back: async () => {} };
    if (!a || a.dead || !v || v.onWall || v.onStage || v.state === 'gate') return none;
    const spot = GAG_SPOTS.find((p) => !this.stageUsed.has(p));
    if (!spot) return none;
    this.stageUsed.add(spot);
    v.onStage = true;                     // game.js: the line does not walk them back, no turn calls them meanwhile
    const state0 = v.state;
    await this.wait(0.05);                // moveUp → layoutQueue hands out the new slot first
    a.stop?.(); a.lookCam = true; a.faceYaw(0);
    G.ui.flashTag(a, 5, true);
    await G.hopTo(a, spot, 0.6, 2.2);
    if (!a.dead) { a.setBoost(1.3); a.faceYaw(0); this.sfx.land(); }
    const light = G.spotlight(spot, '#fff2b0');
    return {
      a, spot,
      back: async () => {
        light.off(); this.stageUsed.delete(spot);
        if (a.dead) { v.onStage = false; return; }
        a.setBoost(1);
        if (v.state !== state0) { v.onStage = false; return; }      // a nuke / turn moved them meanwhile
        const home = v.state === 'queue' ? (a.slotTarget || a.pos) : (G.citizenSlots.find((x) => x.used === v.id)?.pos || a.pos);
        await G.hopTo(a, home.clone(), 0.6, 2.2);
        v.onStage = false;
        if (!a.dead) { a.faceYaw(0); a.act(G.partyOn && v.state === 'citizen' ? 'dance' : 'idle'); }
        G.layoutQueue();
      },
    };
  }

  async fx_boost(job) {
    const st = await this.toStage(job.v), a = st.a;
    const at = a ? this.headPos(a, 0.2) : V(0, 2.5, -3);
    this.fx.sparkleBurst(at, 34, { color: '#fff1a8', speed: 3.2 }); this.fx.glitterBurst(at, 30, { speed: 3 });
    this.sfx.sparkle();
    if (a) {
      this.screen.pop(this.headPos(a, 0.8), job.v.state === 'queue' ? '+3 ⬆' : '✨', { color: '#ffd23f', size: 80 });
      await this.wait(0.5);
      a.hop(0.4, 0.45);
      this.emote(a, 'happy');
    }
    await this.wait(1.6);
    await st.back();
  }

  async fx_gg(job) {
    const G = this.g, st = await this.toStage(job.v), a = st.a;
    // giant bouncy GG letters pop up over the gifter's stage spot
    const GG_Y = 3.6;
    const gx = st.spot ? st.spot.x : 0.9, gz = st.spot ? st.spot.z - 0.3 : -1.6;
    const gg = makeGG(); gg.position.set(gx, GG_Y, gz); gg.scale.setScalar(0.01); this.scene.add(gg);
    this.sfx.gg(); this.fx.glitterBurst(V(gx, GG_Y, gz), 70, { speed: 6 }); this.fx.starsBurst(V(gx, GG_Y, gz), 10);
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
    await st.back();
  }

  async fx_tiktokSpin(job) {
    const G = this.g, v = job.v;
    if (!v) return;
    const st = await this.toStage(v), a = st.a;
    if (!a) return;
    await this.wait(0.05);                    // let layoutQueue hand out the new slot
    // on stage: spin on the spot; otherwise spin over to the new place in line (+3)
    const to = (!st.spot && a.slotTarget && v.state === 'queue') ? a.slotTarget.clone() : a.pos.clone();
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
    const stars3 = this.stick(a, stars, { until: 3.0, tick: (t) => { stars.children.forEach((s, i) => { const ang = t * 6 + i * (Math.PI * 2 / 3); s.position.set(Math.cos(ang) * 0.55, Math.sin(t * 4 + i) * 0.06, Math.sin(ang) * 0.55); }); } });
    this.screen.pop(this.headPos(a, 1.0), 'WHEEE!', { color: '#25f4ee', stroke: '#2a0a14', size: 76 });
    await this.tween(2.8, (u) => { a.spin.z = Math.sin(u * 14) * 0.14 * (1 - u); a.spin.x = Math.cos(u * 11) * 0.06 * (1 - u); });
    a.spin.set(0, 0, 0); a.expr = 'smile';
    this.unstick(stars3);
    await st.back();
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
    const G = this.g, v = job.v, st = await this.toStage(v), a = st.a;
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
    await st.back();
  }

  // ═══════════════════════════════════════ LEAN build: Rose / Rosa / party / jailbreak (game.js does the work) ═══
  fx_mention(job) { return this.g.giftMention(job); }
  fx_skipAhead(job) { return this.g.giftSkipAhead(job); }
  fx_skipLine(job) { return this.g.giftSkipLine(job); }
  fx_vipEntry(job) { return this.g.giftVipEntry(job); }
  fx_danceParty(job) { return this.g.giftDanceParty(job); }
  fx_jailbreak(job) { return this.g.giftJailbreak(job); }

  // ═══════════════════════════════════════ MONEY RAIN ════════════════════════════════════════════════════════════
  async fx_moneyRain(job) {
    const G = this.g, v = job.v;
    if (!v) return;
    await this.claimGate();
    // ONE sound for the money rain: a single ka-ching (the cannon thoomps and register dings stay quiet)
    // (the quiet window lasts for the whole effect — endMoment below — capped at 25 s if anything goes wrong)
    G.sound.moment?.('money', 25, () => this.sfx.kaChing());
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
    const head = this.screen.headline('MAKE IT RAIN!', job.host ? `host test · on ${v.display}` : `${v.display} is buying the town`, { cls: 'green', top: 520 });
    G.narrator.announce('banners', job.host ? 'The HOST makes it rain!' : pickOne(['Make it rain!', 'Money money money!', `${cleanForSpeech(v.display, 24)} is buying the town!`]));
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
    this.cam.shake(0.35);                       // (no stamp: the ka-ching was this gift's one sound)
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
    G.sound.endMoment?.('money');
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
    // a gifter who never joined (or was denied) gets in with the blast too: they join the line first, so they are
    // launched over the wall with everyone else (and can be crowned PARTY HOST / stand next to their statue)
    const gv = job.v;
    if (gv && !job.host && (gv.state === 'none' || gv.state === 'denied')) { gv.state = 'none'; G.join(gv); }
    const chain = this.doorsBroken || this.combo > 0;
    this.combo = chain ? this.combo + 1 : 1;
    const name = job.host ? 'HOST' : (job.name || 'someone');
    const speakName = job.host ? 'the host' : (cleanForSpeech(name, 24) || 'someone');
    const word = ['', '', 'DOUBLE', 'TRIPLE', 'QUADRUPLE', 'MEGA COMBO'][Math.min(5, this.combo)];
    // every step of a combo hits harder: bigger cloud, longer flash, stronger shake
    const kk = Math.min(1.9, 1 + 0.3 * (this.combo - 1));
    // ONE sound for the nuke: the BOOM (signature below); siren, countdown, whistle, fizz, cheer and HUSS stay quiet
    G.sound.moment?.(galaxy ? 'galaxy' : 'nuke', 45);          // ends with the effect (endMoment below), capped
    // ── 1. the warning ──
    const cast = [...this.queueActors(), ...G.citizenActors()];
    let head;
    if (!chain) {
      this.screen.alarm(true, galaxy);
      this.sfx.siren(galaxy ? 3.2 : 2.6);
      if (galaxy) this.sfx.cosmic(3);
      head = this.screen.headline(galaxy ? 'GALAXY NUKE' : 'NUKE INCOMING', `from ${name} 💣`, { cls: galaxy ? 'cosmic' : '', top: 600, blink: true });
      G.narrator.announce('banners', galaxy ? `Galaxy nuke from ${speakName}!` : `Nuke incoming! From ${speakName}!`);
      for (const c of cast) { c.expr = pickOne(['terrified', 'scared', 'shocked']); c.act(Math.random() < 0.5 ? 'cower' : 'surprised', { tremble: true }); }
      this.guard.act('backUp'); this.guard.expr = 'terrified';
      this.tween(1.2, (u) => { this.guard.pos.z = GUARD_POS.z + smooth(u) * 0.8; this.guard.pos.x = GUARD_POS.x - smooth(u) * 0.6; });
    } else {
      head = this.screen.headline(`${word} NUKE! ×${this.combo}`, `${name} 💣`, { cls: galaxy ? 'cosmic' : 'gold', top: 600 });
      this.sfx.siren(1.0); this.screen.alarm(true, galaxy);
      G.narrator.announce('banners', `${word.toLowerCase()} nuke!`);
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
    this.screen.flash(1.25 * kk, galaxy ? '#f2e6ff' : '#ffffff');
    this.cam.shake((galaxy ? 1.25 : 1.0) * kk); this.cam.punch(V(0, 2.4, -5), 0.22, 0.9);
    this.cam.slowmo(galaxy ? 0.14 : 0.22, chain ? 0.45 : (galaxy ? 1.5 : 0.75));
    G.sound.signature?.('boom', () => this.sfx.boom((galaxy ? 1.4 : 1) * Math.min(1.4, kk)));
    this.mushroom(galaxy, false, kk);
    this.blowDoors();
    this.crackGate(this.combo);
    this.launchCap();
    const pop = this.screen.pop(V(0, 5.2, -5), galaxy ? 'KA-BLOOEY!' : pickOne(['KA-BOOM!', 'BOOM!', 'KABLAM!']), { color: galaxy ? '#ffe7ff' : '#ffd23f', stroke: galaxy ? '#4a1aa8' : '#c40f1f', size: Math.round(150 * Math.min(1.3, kk)), dur: 1.6, rot: -6 });
    this.guard.act('fall'); this.guard.expr = 'shocked';
    this.tween(0.6, (u) => { this.guard.lift = Math.sin(Math.PI * u) * 1.2; this.guard.spin.x = -u * 1.2; }).then(() => { this.guard.lift = 0; this.guard.act('lie', { arms: 'out' }); this.guard.spin.set(0, 0, 0); this.stick(this.guard, makeSoot(), { until: 4 }); });
    // ── 4. EVERYONE is accepted ──
    const n = this.launchEveryone(job);
    // a short line is no payoff on its own: the blast also throws citizens off the wall; they parachute back down
    this.lastParatroopers = 0;
    if (n < 3) this.paratroopers(5 - n);
    if (!job.host) this.nukedTotal += n;          // HOST test nukes don't count towards tonight's total
    await this.wait(0.7);
    // never "1 IN AT ONCE": with fewer than two let in, the gate itself is the headline
    const stampTxt = n >= 2 ? `${n} IN AT ONCE!` : 'GATE DESTROYED!';
    const who = this.combo > 1 ? `${word} NUKE ×${this.combo}` : galaxy ? `@${name} NUKED THE TOWN!` : `nuked by ${name}`;
    const big = this.screen.headline(galaxy && !job.host ? `@${name.toUpperCase()} NUKED THE TOWN!` : stampTxt, job.host ? `${who} – host test` : `${who} – ${this.nukedTotal} nuked in tonight`, { cls: galaxy ? 'cosmic' : 'gold', top: 800 });
    G.ui.hussWords();
    G.narrator.announce('banners', n >= 2 ? 'Everybody gets in!' : 'The gate is gone!');
    await this.wait(chain ? 1.4 : 2.2);
    big.out();
    // ── 5. variant extras ──
    if (variant === 'nukeParty') await this.partyHost(job, 10);
    if (variant === 'megaNuke') await this.raiseStatue(job, { giant: false });
    if (variant === 'galaxyNuke') {
      const gal = this.g.cfg.gifts.galaxy || {};
      if (gal.statue) await this.raiseStatue(job, { giant: true });
      if (gal.townSign) this.townSign(name, job.sim);
      if ((gal.partySeconds ?? 5) > 0) await this.partyHost(job, gal.partySeconds ?? 5, true);
    }
    if (variant === 'nuke') await this.wait(chain ? 0.6 : 1.6);
    // guard gets up (his cap stays on the street until the gate is fixed)
    this.guard.pos.copy(GUARD_POS); this.guardIdle();
    this.restoreLook();
    // ── 6. rebuild the gate, unless another nuke is waiting (combo) — once the blasted crowd has walked in ──
    if (!this.nukeNext()) {
      for (let i = 0; i < 50 && this.launched.some((a) => !a.dead && (a.path || a.motion)); i++) await this.wait(0.1);
      await this.rebuildGate(); this.combo = 0;
    }
    G.sound.endMoment?.(galaxy ? 'galaxy' : 'nuke');
  }

  /** a mushroom cloud made of confetti, glitter, stars and pastel puffs */
  mushroom(galaxy = false, short = false, scale = 1) {
    const G = this.g, at = V(0, 0, GATE_Z + 0.2);
    const cols = galaxy ? ['#b98cff', '#7a5cff', '#ff8ae0', '#7af0ff', '#f2e6ff', '#3a1a8a'] : ['#ffd1e8', '#fff3c4', '#d7c6ff', '#c2f5e0', '#ffffff', '#ffc6a8', '#ffe36b'];
    const k = (short ? 0.6 : 1) * scale;      // combo steps pass scale > 1: a bigger cloud each time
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

  /** every nuke of a combo cracks the gate front more (decals on the towers and the arch; Builder Bob mends them) */
  crackGate(level) {
    // [x, y, z] on the front of the big "IN THIS TOWN" board on the light arch (z -4.22; it spans x ±2.9, y 5.5-7.0)
    const spots = [[-1.9, 6.1, -4.225], [1.7, 6.5, -4.225], [-0.5, 6.7, -4.225], [2.3, 5.9, -4.225], [0.5, 5.85, -4.225], [-2.4, 6.65, -4.225],
      [1.0, 6.8, -4.225], [-1.2, 5.8, -4.225], [0.0, 6.3, -4.225], [2.5, 6.7, -4.225], [-2.6, 5.85, -4.225], [1.4, 5.8, -4.225]];
    const want = Math.min(spots.length, Math.max(3, level * 4));
    while (this.cracks.length < want) {
      const [x, y, z] = spots[this.cracks.length];
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: crackTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
      m.position.set(x, y, z); m.rotation.z = rand(0, Math.PI * 2); m.scale.setScalar(rand(0.55, 0.75));
      this.scene.add(m); this.cracks.push(m);
      this.fx.dust(V(x, y, z + 0.1), 3, { color: '#a89080', size: 0.35, speed: 1 });
    }
  }
  clearCracks() { for (const m of this.cracks) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } this.cracks = []; }

  /**
   * A short line (fewer than 3 waiting): the blast throws `count` citizens off the wall — the visible ones near the
   * middle first. They tumble up, a parachute pops open, and they sway back down onto their own spot.
   */
  paratroopers(count) {
    const G = this.g;
    const pool = G.citizens.map((c) => [c, G.actors.get(c.id)])
      .filter(([c, a]) => a && !a.dead && !a.path && !a.motion && !c.onWall && !c.onStage && !this.launched.includes(a));
    pool.sort((p, q) => (Math.abs(p[1].pos.x) - (p[1].pos.z - GATE_Z) * 0.6) - (Math.abs(q[1].pos.x) - (q[1].pos.z - GATE_Z) * 0.6));
    const cols = ['#ff5c8a', '#ffd23f', '#3ee0c8', '#7a8cff', '#ff8a3d', '#b98cff'];
    this.lastParatroopers = Math.min(count, pool.length);   // read by the QA run
    pool.slice(0, count).forEach(([c, a], i) => {
      c.onWall = true;                                      // game.js leaves them alone (no strolls / emotes) meanwhile
      // Every jumper is a tracked job (FIXER r2): whatever interrupts it — a combo nuke, a walk, the host's "clear",
      // a real LIVE purging the demo — the parachute is removed and c.onWall is released. finish() is idempotent.
      const job = { c, a, chute: null, done: false };
      const dropChute = () => { if (job.chute) { job.chute.userData.dispose(); this.chutes.delete(job.chute); job.chute = null; } };
      const finish = () => { if (job.done) return; job.done = true; this.paraJobs.delete(job); dropChute(); c.onWall = false; };
      job.finish = finish; job.dropChute = dropChute;
      this.paraJobs.add(job);
      // they land OUT FRONT (in view, below the mushroom cloud), wave, then hop back to their spot behind the wall
      const home = a.pos.clone(), up = rand(4.2, 5.0), drift = rand(-0.6, 0.6), spinDir = Math.random() < 0.5 ? -1 : 1;
      const land = V(Math.max(-2.6, Math.min(2.6, home.x * 0.8 + drift)), 0, GATE_Z + rand(1.8, 3.0));
      const homeSpot = () => (G.citizenSlots.find((x) => x.used === c.id)?.pos || home).clone();
      // WATCHDOG: the whole jump takes ~5.8 s (+0.25 s per extra jumper). If it has not finished well after that, it
      // was knocked off course: take the chute down, put them on the ground and send them home.
      this.wait(8 + i * 0.3).then(() => {
        if (job.done) return;
        dropChute();
        if (!a.dead && G.actors.has(c.id)) {
          a.lift = 0; a.spin.set(0, 0, 0); a.action = 'idle'; a.params = {};
          if (!a.motion && !a.path) { G.hopTo(a, homeSpot(), 0.8, 3.2).then(finish); this.wait(1.5).then(finish); return; }
        }
        finish();
      });
      this.wait(0.05 + i * 0.09).then(() => {
        if (a.dead || job.done) return finish();
        a.expr = 'terrified';
        const riseP = this.mo(a, 0.8, (u) => {
          a.lift = Math.sin(u * Math.PI / 2) * up; a.pos.x = home.x + drift * u;
          a.spin.set(-u * 5, 0, spinDir * u * 4); a.action = 'fly'; a.params = { variant: 'flail', lift: 0.5 };
        }, () => { a.spin.set(0, 0, 0); });
        const rise = a.lastMotion;          // .interrupted === true when another motion / walk cut it short
        riseP.then(() => {
          if (a.dead || job.done) return finish();
          if (rise.interrupted) { a.lift = 0; a.spin.set(0, 0, 0); return finish(); }   // someone else took over
          job.chute = makeParachute(cols[i % cols.length]);
          this.chutes.add(job.chute);
          this.scene.add(job.chute); this.sfx.sparkle();
          a.expr = 'grin';
          const top = a.pos.clone(), chute = job.chute;
          // chute-only watchdog: the glide is 2.7 s; 5 s after it opened the canopy goes, whatever happened
          this.wait(5).then(() => { if (job.chute === chute) { dropChute(); if (!a.dead && !a.motion) { a.lift = 0; a.spin.set(0, 0, 0); } } });
          const glideP = this.mo(a, 2.7, (u) => {
            const e = u * u * (3 - 2 * u);                 // glide out over the gate towards the street
            a.lift = (up + top.y - land.y) * (1 - u); a.pos.set(top.x + (land.x - top.x) * e, land.y, top.z + (land.z - top.z) * e);   // height is all in lift
            const sw = Math.sin(u * 8) * 0.2 * (1 - u);
            a.spin.set(0, 0, sw); a.action = 'idle'; a.params = { reachL: 'up', reachR: 'up' };
            if (job.chute) { job.chute.position.set(a.pos.x, a.pos.y + a.lift + 1.55 * (a.boost || 1), a.pos.z); job.chute.rotation.z = sw; }
          }, () => { a.lift = 0; a.spin.set(0, 0, 0); a.pos.copy(land); a.action = 'idle'; a.params = {}; });
          const glide = a.lastMotion;
          glideP.then(async () => {
            dropChute();
            if (a.dead || job.done) return finish();
            if (glide.interrupted) { a.lift = 0; a.spin.set(0, 0, 0); return finish(); }   // knocked off course: let go
            this.fx.dust(land, 4, { size: 0.4 });
            a.faceYaw(0); a.lookCam = true; a.act('cheer'); a.expr = 'laugh';
            await this.wait(1.4 + i * 0.15);
            if (a.dead || job.done || !G.actors.has(c.id)) return finish();
            if (a.motion || a.path) return finish();      // busy with something else now
            G.hopTo(a, homeSpot(), 0.8, 3.2).then(() => { finish(); if (!a.dead && !a.path && !a.motion) { a.faceYaw(0); a.act(G.partyOn ? 'dance' : 'idle'); } });
          });
        });
      });
    });
  }
  /** take down every parachute still up and release every jumper (host "clear", LIVE purge) */
  clearParatroopers() {
    for (const job of [...this.paraJobs]) { if (!job.a.dead) { job.a.lift = 0; job.a.spin.set(0, 0, 0); } job.finish(); }
    for (const ch of [...this.chutes]) ch.userData.dispose();
    this.chutes.clear();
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
    this.launched = []; this.launchedV = [];
    let i = 0;
    for (const v of waiting) {
      const a = G.actors.get(v.id);
      if (!a) { v.state = 'citizen'; if (!G.citizens.includes(v)) G.citizens.push(v); continue; }
      const slot = this.admit(v, a, { walk: false });
      a.slotTarget = null;
      this.launched.push(a); this.launchedV.push(v);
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
          if (a.dead || v.partyLine) return;
          // THUD: soot face, dazed
          this.fx.dust(land, 7, { color: '#6a6060', size: 0.55 }); this.sfx.land();
          const soot = this.stick(a, makeSoot(), { until: 4 });
          a.expr = 'shocked'; a.act('stunned'); a.lookCam = true;
          if (Math.random() < 0.35) this.screen.pop(this.headPos(a, 0.7), pickOne(['OOF!', 'BONK!', '*cough*']), { color: '#e8e0d8', stroke: '#2a2020', size: 56, dur: 1.2 });
          this.wait(rand(1.5, 2.1)).then(() => {
            if (a.dead || v.partyLine) { this.unstick(soot); return; }
            // dust off (puff of soot), grin, celebrate
            this.unstick(soot); this.sfx.dust(); this.fx.dust(land.clone().add(V(0, 1.1, 0)), 6, { color: '#8a8080', size: 0.45 });
            a.expr = 'laugh';
            const em = this.emote(a, 'hype');
            this.wait(rand(1.6, 2.1)).then(() => {
              if (a.dead || v.state !== 'citizen' || v.partyLine) return;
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

  /**
   * NUKE PARTY / GALAXY: a disco town party. The gifter, crowned PARTY HOST at 1.3x in a spotlight, leads a dance
   * line of 5–7 citizens out through the gate onto the square (x −2.6…2.6, z ≈ GATE_Z + 2.4). They dance in turns
   * until the party ends (or another nuke is waiting), then walk back in. A "GALAXY PARTY – host <name>" chip stays up.
   */
  async partyHost(job, sec, galaxy = false) {
    const G = this.g, v = job.v;
    const base = G.cfg.gifts.partySeconds || 10;
    const hostName = job.host ? 'HOST TEST' : job.name;
    G.startParty(job.host ? 'the HOST' : job.name);
    G.partyUntil = Math.max(G.partyUntil, G.clock + sec);
    if (sec > base) this.wait(base).then(() => G.sound.partyBeat(sec - base));
    G.ui.chip('party', `${galaxy ? 'GALAXY PARTY' : 'DISCO PARTY'} – host ${hostName}`, galaxy ? 'cosmic' : 'party');
    this.discoBall(G.partyUntil);
    const head = this.screen.headline(galaxy ? 'GALAXY PARTY' : 'DISCO TOWN!', `party host: ${hostName}`, { cls: galaxy ? 'cosmic' : 'pink', top: 560 });
    this.wait(2.2).then(() => head.out());
    this.cam.punch(V(0, 1.4, PARTY_Z), 0.1, 1.6);
    // the line: the host in the middle, launched visitors (already out front) next, then other citizens
    const hostA = v ? G.actors.get(v.id) : null;
    const pick = [];
    const free = (c, a) => a && !a.dead && !c.onWall && !c.onStage && !pick.some((p) => p.a === a);
    if (v && hostA && !hostA.dead && v.state === 'citizen') pick.push({ c: v, a: hostA, host: true });
    for (const c of this.launchedV || []) { const a = G.actors.get(c.id); if (pick.length < 7 && c.state === 'citizen' && free(c, a)) pick.push({ c, a }); }
    const rest = G.citizens.map((c) => ({ c, a: G.actors.get(c.id) })).filter(({ c, a }) => free(c, a) && !a.path && !a.motion)
      .sort((p, q) => Math.abs(p.a.pos.x) - Math.abs(q.a.pos.x));
    for (const r of rest) { if (pick.length >= 7) break; pick.push(r); }
    // positions: host at x 0, the others alternate right/left outwards
    const n = pick.length, step = n > 1 ? Math.min(1.1, 5.2 / (n - 1)) : 0;
    const order = pick.filter((p) => !p.host), hostP = pick.find((p) => p.host);
    const slots = [];
    if (hostP) slots.push({ ...hostP, x: 0 });
    order.forEach((p, i) => { const k = Math.floor(i / 2) + (hostP ? 1 : 0.5), sgn = i % 2 ? -1 : 1; slots.push({ ...p, x: clamp(sgn * k * step, -2.6, 2.6) }); });
    let light = null;
    for (const [i, p] of slots.entries()) {
      p.c.partyLine = true; p.c.onWall = true;          // game.js and the nuke landing chain leave them alone now
      const to = V(p.x, 0, PARTY_Z + (p.host ? 0.2 : 0));
      const a = p.a;
      a.lookCam = true;
      G.ui.flashTag(a, p.host ? sec : 3, !!p.host);
      const outside = a.pos.z > GATE_Z + 0.2;
      this.wait(i * 0.22).then(async () => {
        if (a.dead) return;
        // the line comes out through the gate (people already on the street just step into place)
        const path = outside ? [to] : [V(0, 0, GATE_Z - 0.6), V(0, 0, GATE_Z + 0.6), to];
        await Promise.race([a.walkTo(path, { speed: 3.6, action: 'sprint', face: 0 }), this.wait(3.2)]);
        if (a.dead) return;
        a.path = null; a.pos.copy(to); a.faceYaw(0); a.act('dance', { speed: 1.2 }); a.expr = 'laugh';
        if (p.host) {
          this.crown(v, a); a.setBoost(1.3);
          G.ui.tagClass(a, 'citizen vip crown party-host');
          light = G.spotlight(to, galaxy ? '#e8d4ff' : '#ffe27a');
          this.screen.pop(this.headPos(a, 0.9), 'PARTY HOST 👑', { color: '#ff4fa3', stroke: '#2a160a', size: 70, dur: 2 });
        }
      });
    }
    if (slots.length) this.openDoor();
    // dance in turns while the party lasts (the line + the crowd behind the wall)
    const end = G.clock + sec;
    let beat = 0;
    while (G.clock < end - 0.5) {
      for (const [i, p] of slots.entries()) {
        if (p.a.dead || p.a.path || p.a.motion) continue;
        if ((i + beat) % 3 === 0) this.emote(p.a, p.host ? 'hype' : pickOne(['hype', 'silly', 'happy']));
        else if (Math.random() < 0.4) p.a.hop(0.35, 0.4);
      }
      const c = G.citizenActors().filter((a) => !slots.some((p) => p.a === a));
      for (let k = 0; k < 2 && c.length; k++) { const a = pickOne(c); if (Math.random() < 0.6) this.emote(a, pickOne(['hype', 'silly', 'happy'])); else a.hop(0.4, 0.4); }
      if (Math.random() < 0.5) this.fx.glitterBurst(V(rand(-3, 3), rand(3, 5), GATE_Z - rand(0, 3)), 30, { speed: 4 });
      beat++;
      await this.wait(1.2);
      if (this.nukeNext() && G.clock > end - sec + 3) break;     // another nuke is waiting: keep the combo moving
    }
    // the party ends: everyone walks back in through the gate to their own spot
    if (light) light.off();
    G.ui.chip('party', null);
    const back = slots.map((p, i) => this.wait(i * 0.15).then(() => {
      const a = p.a;
      if (p.host) a.setBoost(1);
      if (a.dead) { p.c.partyLine = false; p.c.onWall = false; return; }
      const slot = G.citizenSlots.find((x) => x.used === p.c.id);
      const home = slot ? slot.pos.clone() : INSIDE.clone();
      return Promise.race([a.walkTo([V(a.pos.x * 0.3, 0, GATE_Z + 0.6), V(0, 0, GATE_Z - 0.4), home], { speed: 3.2, face: 0 }), this.wait(5)]).then(() => {
        p.c.partyLine = false; p.c.onWall = false;
        if (!a.dead) { a.act(G.partyOn ? 'dance' : 'idle'); a.expr = 'smile'; }
      });
    }));
    if (!this.nukeNext()) await Promise.race([Promise.all(back), this.wait(3)]);
    this.closeDoorSoon(2.5);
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
    const nm = job.host ? 'HOST TEST' : String(job.name || '').toUpperCase();
    const label = job.host ? 'HOST TEST' : `NUKED BY ${nm}`;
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
    // the caption is a centred headline (a pop anchored to the statue ran off the side of a phone screen)
    const cap = this.screen.headline(giant ? (job.host ? 'HOST TEST STATUE' : `${nm} THE GREAT`) : label,
      giant ? 'a giant statue — in town for the rest of the stream' : 'a gold statue — in town for the rest of the stream', { cls: giant ? 'cosmic' : 'gold', top: 700 });
    this.wait(2.6).then(() => cap.out());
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
    this.wait(1.2).then(() => this.clearCracks());
    await this.wait(2.3);
    this.doorsBroken = false;
    this.restoreCap();
    G.sound.thud(); this.sfx.tada(); this.cam.shake(0.2);
    const done = this.screen.headline('GATE FIXED!', 'the town is open again', { cls: 'gold', top: 760 });
    this.restoreLook(); this.colourPop();
    b.act('cheer'); b.expr = 'grin'; this.unstick(hx);
    await this.wait(1.2);
    done.out();
    b.walkTo([V(-7.5, 0, -2.0)], { speed: 3.4, action: 'sprint' }).then(() => { if (this.builder === b) { G.ui.untag(b); b.dispose(); this.builder = null; } });
    this.wait(3).then(() => { if (this.builder === b) { G.ui.untag(b); b.dispose(); this.builder = null; } });
  }

  /**
   * WHITE-SCREEN FIX: after a nuke every flash / whiteout / alarm must be gone and the scene's own look back
   * (fog, background, exposure, tone mapping). The world's look is snapshotted once at start-up and put back here.
   */
  snapshotLook() {
    const W = this.g.world, sc = this.scene, r = W.renderer || this.g.renderer;
    this.look = { fog: sc.fog ? { color: sc.fog.color.clone(), near: sc.fog.near, far: sc.fog.far } : null, bg: sc.background,
      exposure: r ? r.toneMappingExposure : null, toneMapping: r ? r.toneMapping : null };
  }
  restoreLook() {
    this.screen.flashV = 0; this.screen.flashEl.style.opacity = '0'; this.screen.alarm(false);
    const L = this.look; if (!L) return;
    const sc = this.scene, r = this.g.world.renderer || this.g.renderer;
    if (L.fog && sc.fog) { sc.fog.color.copy(L.fog.color); sc.fog.near = L.fog.near; sc.fog.far = L.fog.far; }
    if (L.bg !== undefined) sc.background = L.bg;
    if (r && L.exposure != null) { r.toneMappingExposure = L.exposure; r.toneMapping = L.toneMapping; }
    this.cam.timeScale = 1;
  }
  /** the town comes back: a burst of colour (confetti cannons + glitter + fireworks) */
  colourPop() {
    const G = this.g;
    const cols = ['#ff3d6e', '#ffd23f', '#3ee07a', '#3fb8ff', '#b46bff', '#ff8a3d'];
    G.burst(V(-2.6, 5.6, GATE_Z + 0.8), 160, [0.35, 1, 0.4]); G.burst(V(2.6, 5.6, GATE_Z + 0.8), 160, [-0.35, 1, 0.4]);
    G.burst(V(0, 7, GATE_Z), 200, [0, 1, 0.3]);
    this.fx.glitterBurst(V(0, 4, GATE_Z + 0.5), 140, { speed: 9, life: 2, colors: cols });
    if (G.town) try { G.town.celebrate(1.2); G.town.gateFanfare('party', 3); } catch { /* town optional */ }
  }

  // ═══════════════════════════════════════ help panel ════════════════════════════════════════════════════════════
  /** the overlay's help strip shows what the common gifts do (built from config.json, so it never lies) */
  /** the rotating help pill gets one line per gift route from config.json (🌹 ROSE = ACCEPTED, 5 COINS = …) */
  updateHelp() {
    const help = document.getElementById('help'); if (!help) return;
    const old = [...help.querySelectorAll('[data-help="gifts"]')];
    const anchor = old[0] || help.querySelector('[data-help="emotes"]')?.nextSibling || null;
    const parts = helpLine(this.routes);
    for (const p of parts) {
      const span = document.createElement('span'); span.dataset.help = 'gifts';
      const b = document.createElement('b'); b.textContent = p; span.appendChild(b);
      help.insertBefore(span, anchor);
    }
    old.forEach((e) => e.remove());
  }
}

const TAU_SPIN = Math.PI * 2 * 6;      // six full turns for the TikTok spin

// The game: "In this town… are you accepted?"
//
//   viewers join (!join, or any comment when joinMode = 'any') → a toy character from their username queues on the
//   street → every turnMin..turnMax seconds the next one walks up to the gate → their latest REAL comment shows in a
//   speech bubble and is read out → the town announces a random rule → the rule is CHECKED against that viewer's real
//   data → ACCEPTED (gate opens, confetti, dance, HUSS! HUSS!, joins the citizens) or DENIED (catapulted out).
//   Host overrides: accept / deny / skip / pause (hotkeys or the /control page).
//   REAL gifts: VIP pass (gold outfit, front of the line, auto-accept) and, for big gifts, a TOWN PARTY.
//   Likes light the street lanterns; follows put up a NEW RESIDENT sign; shares get a small thank-you.
//
// Nothing here invents events: every banner, sign, lantern and verdict comes from a message the server sent.
// Data received while not in LIVE mode is tagged `sim` and purged the moment a real LIVE starts, so test viewers
// can never appear in a real stream.

import * as THREE from 'three';
import { makeConfetti } from '/src/props.js';
import { Actor } from './actors.js';
import { viewerSpec } from './avatar.js';
import { makeRulePicker } from './rules.js';
import { cleanForDisplay, cleanForSpeech, cleanName, isJoinCommand } from './text.js';
import { GATE_Z, JUDGE, LANTERN_COUNT, QUEUE_SLOTS, TERRACE_H } from './world.js';
import { GiftDirector } from './gifts.js';   // gift routing + every gift effect (config.json "gifts")
import { playEmote, isEmoting, randomEmote, chatEmoteCommand, emoteInfo } from './emotes.js';   // procedural emotes
import { Gatekeeper } from './gatekeeper.js';   // Gus the gatekeeper: reads comments, reacts, judges (config "ai" / "judge")

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const ENTRY = V(7.2, 0, 0.3);                        // where newcomers walk in from (the street, off-screen right)
const INSIDE = V(0, 0, GATE_Z - 1.2);                // first step through the gate
const rand = (a, b) => a + Math.random() * (b - a);
const pickOne = (a) => a[Math.floor(Math.random() * a.length)];

export class Game {
  constructor({ world, ui, sound, narrator, cfg, camera, net }) {
    Object.assign(this, { world, ui, sound, narrator, cfg, camera, net });
    this.scene = world.scene;
    this.viewers = new Map();
    this.queue = [];
    this.citizens = [];          // viewers who got in (newest last)
    this.actors = new Map();     // viewer.id → Actor (queue, gate and the shown citizens)
    this.current = null;         // the running turn
    this.mode = 'offline'; this.room = '';
    this.paused = false;
    this.clock = 0; this.nextCallAt = 0; this.lastTurnEnd = -99;
    this.sessionLikes = 0; this.lit = 0; this.glowRounds = 0;
    this.partyUntil = 0; this.confetti = [];
    this.pickRule = makeRulePicker(cfg.rules);
    this.lastShareBanner = -99; this.pendingShares = [];
    this.ambientT = 3;
    // the queue line snakes from the gate down the street towards the camera
    this.slots = QUEUE_SLOTS.map((p) => p.clone());
    // citizen spots in the square: rows behind the wall, nearest to the gate first
    this.citizenSlots = [];
    // (row 0 on the ground just inside the wall, rows 1-3 on the terraces; spots hidden behind the gate are skipped)
    for (let row = 0; row < 4; row++) for (let i = 0; i < 14; i++) {
      const x = (i - 6.5) * 1.0 + (row % 2) * 0.5 + Math.sin(i * 7.3 + row) * 0.1;
      if (row <= 1 && Math.abs(x) < 2.75) continue;
      if (Math.abs(x) > 6.6) continue;
      this.citizenSlots.push({ pos: V(x, row * TERRACE_H, GATE_Z - 1.45 - row * 1.0 + Math.cos(i * 3.1) * 0.08), used: null });
    }
    this.citizenSlots.sort((a, b) => (Math.abs(a.pos.x) * 0.5 - a.pos.y * 2.2) - (Math.abs(b.pos.x) * 0.5 - b.pos.y * 2.2));
    // gift effects (accept / nuke / money rain / gags), see gifts.js
    this.gifts = new GiftDirector(this);
    // Gus, the guard (gifts.js owns his actor): typewriter comment → thinking… → his reply + mood → verdict
    this.gk = new Gatekeeper(this);
    this.updatePrompt();
    this.updateStats();
  }

  // ═══════════════════════════════════════ events from the server ═══════════════════════════════════════════════
  handle(m) {
    if (m.type === 'status') return this.setStatus(m);
    if (m.type === 'control') return this.control(m.action);
    if (m.type === 'ai_reaction') return this.gk.onReaction(m);     // the reply to our own ai_react request
    if (m.type === 'ai_status') return this.gk.setStatus(m);
    // a LIVE must never show simulated events, even if one slipped through
    if (this.mode === 'live' && (m.sim || m.demo || m.simulated || m.fake)) return;
    switch (m.type) {
      case 'chat': return this.onChat(m);
      case 'gift': return this.onGift(m);
      case 'like': return this.onLike(m);
      case 'follow': return this.onFollow(m);
      case 'share': return this.onShare(m);
      default: return undefined;
    }
  }
  setStatus(st) {
    const prev = this.mode;
    this.mode = st.mode || 'offline'; this.room = st.room || this.room;
    this.ui.setStatus(st);
    if (st.ai) this.gk.setStatus(st.ai);
    if (this.mode === 'live' && prev !== 'live') this.purgeSim();
    this.broadcast(true);
  }
  /** socket lost → nothing on screen may claim to be live */
  socketDown() { if (this.mode === 'live' || this.mode === 'demo') this.setStatus({ mode: 'offline', room: this.room }); }

  viewer(user = {}) {
    const id = String(user.id ?? user.userId ?? user.uniqueId ?? user.name ?? user.nickname ?? 'anon');
    let v = this.viewers.get(id);
    if (!v) {
      v = { id, name: user.name || user.uniqueId || '', nickname: user.nickname || '', avatar: user.avatar || null,
        comments: [], likes: 0, followed: false, shared: false, gifts: [], giftCoins: 0, vip: false, state: 'none',
        joinedAt: Date.now(), deniedAt: 0, sim: this.mode !== 'live' };
      this.viewers.set(id, v);
    }
    if (user.nickname) v.nickname = user.nickname;
    if (user.name || user.uniqueId) v.name = user.name || user.uniqueId;
    v.display = cleanName(v);
    return v;
  }

  onChat(m) {
    const v = this.viewer(m.user);
    const text = String(m.text ?? '').slice(0, 300);
    v.comments.push({ text, ts: m.ts || Date.now() });
    if (v.comments.length > 30) v.comments.shift();
    // citizens can make their character emote: !dance !robot !worm … (rate-limited per viewer, ignored for others)
    if (v.state === 'citizen' && this.chatEmote(v, text)) return;
    const isCmd = isJoinCommand(text, this.cfg.joinCommand);
    if (isCmd || this.cfg.joinMode !== 'command') this.join(v);
    // live update of the bubble if the person at the gate keeps typing (only before the verdict)
    if (this.current && this.current.v === v && this.current.phase === 'speak' && !isCmd) {
      this.ui.bubble(this.current.actor, v.display, cleanForDisplay(text, 90));
    }
    // nobody at the gate: Gus may blurt a reaction to a standout comment (config ai.blurts, rate-limited). Not for
    // people waiting in line: he reacts to their comment at the gate anyway, so it would be the same joke twice.
    else if (!isCmd && !this.current && v.state !== 'queue' && v.state !== 'gate') this.gk.maybeBlurt(v, text);
  }

  onGift(m) {
    const v = this.viewer(m.user);
    const g = m.gift || {};
    const count = Math.max(1, Number(g.count) || 1), coins = Math.max(0, Number(g.coins) || 0) * count;
    const gname = cleanForDisplay(g.name || 'gift', 24);
    v.gifts.push({ name: gname, coins, count, ts: m.ts || Date.now() }); v.giftCoins += coins;
    v.lastGift = count > 1 ? `${count}× ${gname}` : gname;
    // the gift router (config.json "gifts": byName → tiers by streak coins → escalation) picks the effect(s):
    // Rose = ACCEPTED, 5 coins = MONEY RAIN, 10 coins = NUKE, … (gifts.js shows the THANK YOU banner)
    this.gifts.onGift(m, v);
    // gifters wear the crown from now on: a VIP emote with crown + gold sparkle trail (if the gift effect left them free)
    if (this.emoteOn('vip') && !v._crownTry) {
      let tries = 0;
      const tryCrown = () => {
        const a = this.actors.get(v.id);
        if (!a || a.dead || v.state !== 'citizen') { v._crownTry = null; return; }
        if (a.path || a.motion || v.onWall || isEmoting(a)) { v._crownTry = ++tries < 10 ? setTimeout(tryCrown, 1000) : null; return; }   // busy: retry
        v._crownTry = null;
        this.perform(v, a, randomEmote('vip'), true);                // in front of the wall, so the crown + sparkles show
      };
      v._crownTry = setTimeout(tryCrown, 1600);
    }
  }
  /** VIPs and anyone who sent a gift: crown on their emotes, VIP-only emotes allowed */
  crowned(v) { return !!v && (v.vip || v.giftCoins > 0 || v.gifts.length > 0); }

  onLike(m) {
    const v = m.user ? this.viewer(m.user) : null;
    const n = Math.max(1, Number(m.count) || 1);
    if (v) v.likes += n;
    this.sessionLikes += n;
    const per = Math.max(1, this.cfg.likes.perLantern);
    const lit = Math.min(LANTERN_COUNT, Math.floor(this.sessionLikes / per));
    if (lit > this.lit) {
      this.lit = lit; this.world.setLanternsLit(lit); this.sound.pop();
      if (lit === LANTERN_COUNT && this.glowRounds === 0) { this.glowRounds = 1; this.world.flareAll(); this.ui.banner('share', 'THE TOWN IS GLOWING! ❤️', 'thanks for all the taps'); }
    } else if (this.lit === LANTERN_COUNT) {
      const rounds = 1 + Math.floor((this.sessionLikes - per * LANTERN_COUNT) / (per * LANTERN_COUNT));
      if (rounds > this.glowRounds) { this.glowRounds = rounds; this.world.flareAll(); }
    }
    this.world.pulseLantern(Math.floor(Math.random() * Math.max(1, this.lit)), Math.min(1, 0.3 + n / 15));
    if (v) { const a = this.actors.get(v.id); if (a && a.ready && !a.motion && v.state !== 'gate' && Math.random() < 0.5) a.hop(0.25, 0.4); }
    this.updateStats();
  }

  onFollow(m) {
    const v = this.viewer(m.user);
    if (v.followed) return;           // one sign per person per stream
    v.followed = true;
    this.ui.resident(v.display);
    this.sound.chime();
  }

  onShare(m) {
    const v = this.viewer(m.user);
    v.shared = true;
    // batch shares: at most one banner every 8 s
    this.pendingShares.push(v.display);
    if (this.clock - this.lastShareBanner > 8) this.flushShares();
  }
  flushShares() {
    if (!this.pendingShares.length) return;
    const names = [...new Set(this.pendingShares)]; this.pendingShares = [];
    this.lastShareBanner = this.clock;
    this.ui.banner('share', `${names.slice(0, 2).join(' & ')}${names.length > 2 ? ` +${names.length - 2}` : ''} shared the town! 📣`, '', { dur: 2.6 });
  }

  // ═══════════════════════════════════════ host controls ═════════════════════════════════════════════════════════
  control(action) {
    switch (action) {
      case 'accept': case 'deny': return this.override(action);
      case 'skip': return this.skip();
      case 'pause': return this.setPaused(true);
      case 'resume': return this.setPaused(false);
      case 'togglePause': return this.setPaused(!this.paused);
      case 'party': return this.startParty(null);
      case 'clear': return this.clearAll();
      default:
        // host-only effect tests from the control page ("fx_nuke", …): labelled HOST, never shown as a viewer gift
        if (typeof action === 'string' && action.startsWith('fx_')) return this.gifts.hostTest(action.slice(3));
        return undefined;
    }
  }
  setPaused(p) {
    this.paused = !!p; this.ui.setPaused(this.paused);
    if (!this.paused && !this.current) this.nextCallAt = Math.min(this.nextCallAt, this.clock + 1.5);
    this.updatePrompt(); this.broadcast(true);
  }
  /** host decides for the person at the gate (before the verdict is shown) */
  override(kind) {
    const T = this.current;
    if (!T || T.decided || T.verdictShown) return;
    T.override = kind; T.decided = true; this.narrator.stop(); T.wake();
  }
  skip() {
    const T = this.current;
    if (!T || T.verdictShown) return;
    T.cancelled = true; T.decided = true; this.narrator.stop(); T.wake();
  }
  /** a gift effect needs the gate: the person standing there (no verdict yet) steps aside and keeps their place */
  stepAside() {
    const T = this.current;
    if (!T || T.verdictShown) return;
    T.cancelled = true; T.decided = true; T.stepAside = true; this.narrator.stop(); T.wake();
    this.endTurn(T, 'skip');
  }
  clearAll() {
    if (this.current) { this.current.cancelled = true; this.current.wake(); }
    this.gifts.clear();
    for (const v of this.viewers.values()) if (v.state !== 'none') v.state = 'none';
    for (const a of this.actors.values()) { this.ui.untag(a); a.dispose(); }
    this.actors.clear(); this.queue = []; this.citizens = [];
    this.citizenSlots.forEach((s) => (s.used = null));
    this.ui.hideRule(); this.ui.hideBubble(); this.world.setDoor(0);
    this.updatePrompt(); this.updateStats(); this.broadcast(true);
  }
  /** a real LIVE started: forget every viewer/event received while not live (demo/test data) */
  purgeSim() {
    this.gifts.purgeSim();     // demo statues / town sign
    const hadSim = [...this.viewers.values()].some((v) => v.sim);
    if (!hadSim) return;
    this.clearAll();
    for (const [id, v] of this.viewers) if (v.sim) this.viewers.delete(id);
    this.sessionLikes = 0; this.lit = 0; this.glowRounds = 0; this.world.setLanternsLit(0);
    this.partyUntil = 0; this.world.setParty(false);
    this.updateStats();
  }

  // ═══════════════════════════════════════ queue ═════════════════════════════════════════════════════════════════
  join(v) {
    if (v.state === 'queue' || v.state === 'gate' || v.state === 'citizen') return;
    if (v.state === 'denied' && Date.now() - v.deniedAt < this.cfg.timings.rejoinCooldown * 1000) return;
    v.state = 'queue'; v.joinedAt = Date.now();
    if (v.vip) this.queue.splice(this.vipInsertIndex(), 0, v); else this.queue.push(v);
    if (!this.current && this.queue.length === 1) this.nextCallAt = Math.max(this.nextCallAt, this.clock + this.cfg.timings.firstCallDelay);
    this.layoutQueue(); this.updatePrompt(); this.updateStats();
  }
  vipInsertIndex() { let i = 0; while (i < this.queue.length && this.queue[i].vip) i++; return i; }

  // ── emotes (emotes.js) ──
  /** emotes switched on (config "emotes"), optionally one part of them: 'entry' | 'denied' | 'vip' */
  emoteOn(part) { const e = this.cfg.emotes || {}; return e.enabled !== false && (!part || e[part] !== false); }
  /**
   * A citizen typed an emote command (!dance, !robot, …). Rate-limited per viewer (cfg.emotes.cooldown, default 5 s):
   * their character hops forward out of the crowd, the name tag lights up, the emote plays, then they step back.
   * Returns true when the message was an emote command (handled or on cooldown), so it is not used for anything else.
   */
  chatEmote(v, text) {
    if (!this.emoteOn()) return false;
    let id = chatEmoteCommand(text);
    if (!id) return false;
    const now = Date.now(), cd = Math.max(0, Number(this.cfg.emotes?.cooldown ?? 5)) * 1000;
    if (v.emoteAt && now - v.emoteAt < cd) return true;           // too soon: ignore quietly
    const a = this.actors.get(v.id);
    if (!a || a.dead || a.path || a.motion || v.onWall) return true;   // still walking in / already performing
    v.emoteAt = now;
    const info = emoteInfo(id);
    const crown = this.crowned(v);
    if (info?.vip && !crown) id = randomEmote('hype');            // VIP-only emotes are a gifter perk
    this.perform(v, a, id, crown);
    return true;
  }
  /**
   * The crowd stands behind the wall / gate (mostly hidden), so a performer leaps over the wall into the free space
   * in front of it beside the gate, faces the camera with the name tag lit, does the emote and leaps back afterwards.
   */
  perform(v, a, id, crown, opts = {}) {
    const slot = this.citizenSlots.find((x) => x.used === v.id);
    const home = slot ? slot.pos.clone() : a.pos.clone();
    const spot = this.emoteSpot(home.x);
    v.onWall = true;
    this.ui.tagClass(a, (v.vip ? 'citizen vip' : 'citizen') + ' emote');
    this.sound.pop?.();
    a.lookCam = true; a.faceYaw(0);
    const jump = (from, to, dur, h) => a._motion(dur, (u) => { a.pos.lerpVectors(from, to, u); a.lift = Math.sin(Math.PI * u) * h; }, () => { a.lift = 0; a.pos.copy(to); });
    jump(a.pos.clone(), spot.pos, 0.7, 2.6).then(() => {
      if (a.dead) { spot.used = false; v.onWall = false; return; }
      this.sound.thud?.();
      playEmote(a, id, { ...opts, vip: crown, keepCrown: crown, onDone: () => {
        if (a.dead || !this.actors.has(v.id)) { spot.used = false; v.onWall = false; return; }
        this.ui.tagClass(a, v.vip ? 'citizen vip' : 'citizen');
        const back = (this.citizenSlots.find((x) => x.used === v.id)?.pos || home).clone();
        jump(a.pos.clone(), back, 0.7, 2.6).then(() => { spot.used = false; v.onWall = false; if (!a.dead && !a.path) { a.faceYaw(0); a.act(this.partyOn ? 'dance' : 'idle'); } });
      } });
    });
  }

  /** a free performing spot in front of the town wall beside the gate (clear of the guard and the queue), performer's side first */
  emoteSpot(x) {
    if (!this.emoteSpots) {
      this.emoteSpots = [];
      for (const sd of [-1, 1]) for (let k = 0; k < 2; k++) this.emoteSpots.push({ pos: V(sd * (3.45 + k * 0.75), 0, GATE_Z + 0.8 + k * 0.1), used: false });
    }
    const side = Math.abs(x) > 0.3 ? Math.sign(x) : (Math.random() < 0.5 ? -1 : 1);
    const free = this.emoteSpots.filter((p) => !p.used).sort((p, q) => (Math.sign(p.pos.x) === side ? 0 : 10) + Math.abs(p.pos.x) - (Math.sign(q.pos.x) === side ? 0 : 10) - Math.abs(q.pos.x));
    const spot = free[0] || this.emoteSpots[Math.floor(Math.random() * this.emoteSpots.length)];
    spot.used = true; return spot;
  }

  makeVip(v) {
    const wasVip = v.vip; v.vip = true;
    const a = this.actors.get(v.id);
    if (a && !wasVip) a.rebuild(viewerSpec(v.name || v.id, { vip: true }));
    if (a) { this.ui.tagClass(a, v.state === 'gate' ? 'gate vip' : v.state === 'citizen' ? 'citizen vip' : 'vip'); }
    if (v.state === 'citizen') {
      if (a && this.emoteOn('vip')) {   // crown + gold sparkle trail, performed in front of the wall when they are free
        if (!a.path && !a.motion && !v.onWall) this.perform(v, a, randomEmote('vip'), true);
        else playEmote(a, randomEmote('vip'), { vip: true, keepCrown: true });
      }
      else if (a) { a.act('dance'); a.expr = 'laugh'; setTimeout(() => { if (!this.partyOn) a.act('idle'); }, 4000); }
      return;
    }
    if (v.state === 'gate') { if (this.current && !this.current.verdictShown) { this.current.override = 'vip'; this.current.decided = true; this.narrator.stop(); this.current.wake(); } return; }
    if (v.state === 'queue') { this.queue.splice(this.queue.indexOf(v), 1); this.queue.splice(this.vipInsertIndex(), 0, v); }
    else { v.state = 'none'; this.join(v); }
    if (!this.current) this.nextCallAt = Math.min(this.nextCallAt, this.clock + 1.5);
    this.layoutQueue(); this.updatePrompt();
  }

  spawnActor(v, pos, yaw = 0) {
    const a = new Actor(this.scene, viewerSpec(v.name || v.id, { vip: v.vip }), pos, { yaw });
    a.viewerId = v.id;
    this.actors.set(v.id, a);
    this.ui.tag(a, v.display, v.vip ? 'vip' : '');
    return a;
  }
  removeActor(v, { walkOff = false } = {}) {
    const a = this.actors.get(v.id); if (!a) return;
    this.actors.delete(v.id); this.ui.untag(a);
    if (walkOff) a.walkTo([ENTRY], { speed: 1.8 }).then(() => a.dispose());
    else a.dispose();
    this.pendingDispose = this.pendingDispose || new Set(); if (walkOff) this.pendingDispose.add(a);
  }
  /** (re)assign every visible queue member to its spot in the line */
  layoutQueue() {
    const shown = this.cfg.timings.maxQueueShown;
    this.queue.forEach((v, i) => {
      let a = this.actors.get(v.id);
      if (i >= shown) { if (a) this.removeActor(v, { walkOff: true }); return; }
      if (!a) a = this.spawnActor(v, ENTRY.clone().add(V(Math.random() * 0.6, 0, 0)), Math.PI);
      const slot = this.slots[i];
      if (!a.slotTarget || a.slotTarget.distanceToSquared(slot) > 1e-4) {
        a.slotTarget = slot.clone();
        const towards = i === 0 ? JUDGE : this.slots[i - 1];
        // mostly face the viewers (yaw 0 = towards the camera), turned a little towards the gate so it still reads as a line
        const along = Math.atan2(towards.x - slot.x, towards.z - slot.z);
        const face = Math.atan2(Math.sin(along), Math.cos(along)) * 0.3;
        // newcomers walk up the middle of the street first, then into the line
        const via = a.pos.x > 5 ? [V(4.6, 0, 1.1), slot] : [slot];
        a.walkTo(via, { speed: 2.1, face }).then((ok) => { if (ok) { a.act('idle'); a.expr = 'smile'; a.lookCam = true; } });
      }
    });
  }

  // ═══════════════════════════════════════ the turn ══════════════════════════════════════════════════════════════
  /** wait `sec` game seconds; if `T` is given and gets decided/cancelled, resolve early */
  wait(sec, T = null) {
    return new Promise((resolve) => {
      const until = this.clock + sec;
      const job = { until, resolve, T };
      (this.waits ||= []).push(job);
    });
  }
  /** narrator line + minimum on-screen time (game clock), interruptible by host decisions */
  async say(text, minSec, T = null) {
    const p = this.narrator.say(text);
    const w = this.wait(minSec, T);
    await Promise.race([Promise.all([p, w]), T ? T.decidedP : new Promise(() => {}), this.wait(minSec + 9, T)]);
  }

  async runTurn() {
    const v = this.queue.shift();
    if (!v) return;
    const ruleCtx = () => ({ now: Date.now(), month: new Date().getMonth(), hostInitial: (this.room || '').replace(/^@/, '')[0]?.toUpperCase() || '' });
    let wake; const decidedP = new Promise((r) => (wake = r));
    const T = { v, phase: 'walk', override: null, decided: false, cancelled: false, verdictShown: false, decidedP, wake: () => wake() };
    this.current = T; v.state = 'gate';
    this.nextCallAt = this.clock + rand(this.cfg.timings.turnMin, this.cfg.timings.turnMax);
    this.layoutQueue(); this.updatePrompt(); this.updateStats(); this.broadcast(true);

    let a = this.actors.get(v.id) || this.spawnActor(v, this.slots[0].clone(), Math.PI);
    T.actor = a; a.slotTarget = null;
    this.ui.tag(a, v.display, v.vip ? 'gate vip' : 'gate');
    this.ui.hidePrompt();
    this.narrator.say(pickOne(['Next!', 'Next in line!', 'Step forward!', 'Who goes there?']));
    // what they'll be quoted as saying (their latest real comment, filtered) — worked out now so a server-side voice
    // (tts.engine "windows") can fetch the line while they walk up
    const last = [...v.comments].reverse().find((c) => !isJoinCommand(c.text, this.cfg.joinCommand)) ||
      [...v.comments].reverse().find((c) => c.text.replace(/^\s*!\s*join/i, '').trim());
    const said = last ? last.text.replace(/^\s*!\s*join\s*/i, '').trim() : '';
    const sayName = cleanForSpeech(v.display.replace(/[_.]+/g, ' '), 30) || 'this one';
    const speech = said && this.cfg.tts.readComments ? cleanForSpeech(said, this.cfg.tts.maxChars) : '';
    const sayLine = speech ? `${sayName} says: ${speech}` : `${sayName} wants to get in!`;
    this.narrator.prepare(sayLine);
    // Gus starts reading the comment now (server: built-in brain or Claude), so his reply is ready after the typewriter
    const judge = this.gk.nextJudge();
    T.judge = judge;
    let gusP = null;
    const askGus = () => (gusP ||= this.gk.request('gate', v, said, { judge }));
    if (!v.vip) askGus();
    await Promise.race([a.walkTo([JUDGE], { speed: 1.8, face: 0 }), this.wait(6)]);
    if (T.cancelled) return this.endTurn(T, 'skip');
    a.pos.copy(JUDGE); a.path = null; a.faceYaw(0);
    a.lookCam = true; a.act('idle'); a.expr = 'smile';

    // ── 1. what did they say? ──
    T.phase = 'speak';
    // the town rule is drawn now (shown after the comment) so its narrator line can be fetched ahead too
    let pick = null;
    if (!v.vip && T.override !== 'vip' && !T.decided) { pick = this.pickRule(ruleCtx()); this.narrator.prepare(`In this town… ${pick.text}`); }
    if (said) {
      a.act('wave', { intensity: 0.7 });
      // the comment types out letter by letter (key clicks) while the narrator reads it
      const typed = this.gk.typeComment(a, v.display, cleanForDisplay(said, 90));
      await Promise.race([Promise.all([this.say(sayLine, 3.0, T), typed]), this.wait(12, T), T.decidedP]);
    } else {
      a.act('wave');
      await this.say(sayLine, 2.2, T);
    }
    a.act('idle');
    if (T.cancelled) return this.endTurn(T, 'skip');

    // ── 2. VIP pass (a real gift) → straight in ──
    if (v.vip || T.override === 'vip') {
      T.phase = 'verdict'; T.verdictShown = true;
      this.ui.showRule(`${v.display} has a VIP PASS!`, '★ VIP ★');
      this.ui.showWhy('vip', v.lastGift ? `Thank you for the ${v.lastGift}! 🎁` : 'Thank you for the gift! 🎁');
      // gifts override the vibe check; Gus's gift line comes after the ACCEPTED stamp has cleared
      if (v.lastGift) this.wait(1.8).then(() => { if (this.current === T) this.gk.giftLine(v, v.lastGift, 'vip'); });
      await this.accepted(T, { vip: true, sayName });
      return this.endTurn(T, 'accepted');
    }

    // ── 3a. Gus reacts: "thinking…" beat, then his reply (typed + his own voice) with a face/body reaction ──
    let gus = null;
    if (!T.decided && !T.cancelled) {
      T.phase = 'think'; this.broadcast(true);
      await this.gk.think(askGus(), T);
      gus = await Promise.race([askGus(), Promise.resolve(null)]);
      if (gus && !T.decided && !T.cancelled) {
        T.phase = 'react'; T.gus = { mood: gus.mood, engine: gus.engine }; this.broadcast(true);
        await this.gk.speak(gus, T);
      } else this.gk.done();
    }
    if (T.cancelled) return this.endTurn(T, 'skip');
    // judge "ai": Gus's verdict decides (with his made-up town rule); "rules" (or no verdict): the honest rule check
    const useGus = judge === 'ai' && gus && (gus.verdict === 'accept' || gus.verdict === 'deny');

    // ── 3. the town rule ──
    if (T.decided) pick = null;      // the host already decided: no rule shown
    else if (useGus) {
      T.phase = 'rule';
      let reason = String(gus.reason || '').trim();
      if (!/^in this town/i.test(reason)) reason = gus.verdict === 'accept' ? 'In this town the gatekeeper likes your vibe.' : 'In this town the gatekeeper says no.';
      T.ruleText = reason; this.broadcast(true);
      this.gk.done(); this.ui.hideBubble();
      const body = reason.replace(/^in this town[,.…\s]*/i, '');
      this.ui.showRule(body.charAt(0).toUpperCase() + body.slice(1), 'IN THIS TOWN…');
      a.expr = 'determined';
      await this.say(reason, 3.0, T);
    } else {
      this.gk.done();
      T.phase = 'rule';
      pick = pick || this.pickRule(ruleCtx());
      T.ruleText = `In this town… ${pick.text}`; this.broadcast(true);
      this.ui.hideBubble();
      this.ui.showRule(pick.text.replace(/^only /, 'ONLY '));
      a.expr = 'determined';
      await this.say(`In this town… ${pick.text}`, 3.2, T);
    }
    if (T.cancelled) return this.endTurn(T, 'skip');
    if (!T.decided) {
      T.phase = 'check';
      a.expr = 'sweat';
      this.sound.drumroll(1.3);
      this.ui.showWhy('', useGus ? 'Gus is deciding…' : 'checking…');
      await this.wait(1.4, T);
    }
    if (T.cancelled) return this.endTurn(T, 'skip');
    // late VIP (gift arrived during the turn)
    if (T.override === 'vip') {
      T.verdictShown = true;
      this.ui.showRule(`${v.display} has a VIP PASS!`, '★ VIP ★');
      this.ui.showWhy('vip', v.lastGift ? `Thank you for the ${v.lastGift}! 🎁` : 'Thank you for the gift! 🎁');
      await this.accepted(T, { vip: true, sayName });
      return this.endTurn(T, 'accepted');
    }

    // ── 4. verdict: the REAL check (or the host's override) ──
    T.verdictShown = true; T.phase = 'verdict';
    let pass, why;
    if (T.override === 'accept' || T.override === 'deny') {
      pass = T.override === 'accept';
      why = pass ? 'The host says YES! ✔' : 'The host says NO! ✘';
      if (!pick) this.ui.showRule('the HOST decides!');
    } else if (useGus) {
      pass = gus.verdict === 'accept';
      why = pass ? 'GUS SAYS YES ✔' : 'GUS SAYS NO ✘';
    } else {
      const res = pick.check(v, ruleCtx());
      pass = !!res.pass; why = res.why;
    }
    this.ui.showWhy(pass ? 'ok' : 'no', why);
    if (pass) { await this.accepted(T, { sayName }); return this.endTurn(T, 'accepted'); }
    await this.denied(T, { sayName });
    return this.endTurn(T, 'denied');
  }

  async accepted(T, { vip = false, sayName }) {
    const { v, actor: a } = T;
    this.ui.hideBubble();
    this.ui.stamp(vip ? 'vip' : 'ok', vip ? 'VIP!' : 'ACCEPTED');
    this.wait(2.8).then(() => this.ui.stampOut());
    this.sound.stamp(); this.sound.ding();
    this.world.setDoor(1); this.sound.creak();
    this.burst(V(0, 4.9, GATE_Z + 1.0), vip ? 260 : 170);
    if (vip) { this.burst(V(-2.2, 5.8, GATE_Z + 0.6), 120, [0.4, 1, 0.3]); this.burst(V(2.2, 5.8, GATE_Z + 0.6), 120, [-0.4, 1, 0.3]); }
    // entry emote: a random hype emote (VIPs get a VIP one with crown + sparkle trail); walking off blends it out
    const crown = vip || this.crowned(v);
    const entry = this.emoteOn('entry') ? (crown ? randomEmote('vip') : randomEmote('hype')) : null;
    if (entry) playEmote(a, entry, { vip: crown, keepCrown: crown, sfx: entry !== 'huss' });
    else { a.expr = 'laugh'; a.act(Math.random() < 0.5 ? 'dance' : 'dance2', { speed: 1.2 }); }
    this.crowd('cheer', 3);
    await this.wait(0.55);
    this.sound.hussTriplet(); this.ui.hussWords(); a.expr = 'huss';
    this.narrator.say(vip ? `VIP! Welcome to town, ${sayName}!` : `Accepted! Welcome to town, ${sayName}!`);
    await this.wait(1.1);
    if (!entry) { a.twirl(0.8); a.expr = 'laugh'; }
    await this.wait(1.4);
    // walk through the gate into the square
    a.lookCam = false; a.expr = 'smile';
    const slot = this.allocCitizenSlot(v);
    this.ui.hideRule();
    await Promise.race([a.walkTo([V(0, 0, GATE_Z + 0.3), INSIDE], { speed: 1.9 }), this.wait(5)]);
    v.state = 'citizen'; this.citizens.push(v);
    this.ui.tagClass(a, v.vip ? 'citizen vip' : 'citizen');
    this.trimCitizens();
    a.walkTo([slot.pos], { speed: 1.6, face: 0 }).then((ok) => { if (ok) a.act(this.partyOn ? 'dance' : 'idle'); });
    setTimeout(() => this.world.setDoor(0), 700);
    this.sound.thud();
  }

  async denied(T, { sayName }) {
    const { v, actor: a } = T;
    this.ui.hideBubble();
    this.ui.stamp('no', 'DENIED');
    this.wait(2.4).then(() => this.ui.stampOut());
    this.sound.stamp(); this.sound.buzzer();
    // denied: a sad / angry emote that keeps going while they are bounced out of town (mobile = survives the catapult)
    const sad = this.emoteOn('denied') ? randomEmote('sad') : null;
    if (sad) playEmote(a, sad, { loops: 3, mobile: true, intensity: 1 });
    else { a.expr = 'shocked'; a.act('surprised'); }
    this.crowd('pointLaugh', 2.5);
    this.narrator.say(pickOne([`Denied! Bye bye, ${sayName}!`, `Denied! Off you go, ${sayName}!`, `Not today, ${sayName}!`]));
    await this.wait(sad ? 1.5 : 1.1);
    a.expr = 'terrified'; a.lookCam = false;
    this.sound.boing(); this.sound.whoosh();
    const side = Math.random() < 0.5 ? -1 : 1;
    this.ui.hideRule();
    await a.catapult(V(side * 10, 0, 3 + Math.random() * 3), { height: 6.5, dur: 1.55 });
    this.sound.thud();
    v.state = 'denied'; v.deniedAt = Date.now();
    this.removeActor(v);
  }

  endTurn(T, how) {
    if (T.ended) return;       // stepAside() may already have ended it
    T.ended = true;
    this.gk.done();
    const { v } = T;
    if (how === 'skip' && T.stepAside) {
      // stepped aside for a gift effect: back to the front of the line, keeping their place
      this.ui.hideBubble(); this.ui.hideRule();
      if (v.state === 'gate') { v.state = 'queue'; this.queue.unshift(v); }
      const a = this.actors.get(v.id);
      if (a) { a.slotTarget = null; a.lookCam = true; this.ui.tag(a, v.display, v.vip ? 'vip' : ''); }
      this.layoutQueue();
    } else if (how === 'skip') {
      if (v.state === 'gate') v.state = 'none';
      this.ui.hideBubble(); this.ui.hideRule();
      const a = this.actors.get(v.id);
      if (a) { a.lookCam = false; a.expr = 'sad'; this.removeActor(v, { walkOff: true }); }
    }
    this.current = null; this.lastTurnEnd = this.clock;
    if (this.queue[0] && this.queue[0].vip) this.nextCallAt = Math.min(this.nextCallAt, this.clock + 1.5);
    this.nextCallAt = Math.max(this.nextCallAt, this.clock + 1.2);
    this.updatePrompt(); this.updateStats(); this.broadcast(true);
  }

  // ── citizens ──
  allocCitizenSlot(v) {
    let s = this.citizenSlots.find((x) => !x.used);
    if (!s) { // all full: recycle the oldest shown citizen's spot
      const oldest = this.citizens.find((c) => this.actors.has(c.id));
      if (oldest) { this.freeCitizen(oldest); s = this.citizenSlots.find((x) => !x.used); }
    }
    if (!s) s = this.citizenSlots[0];
    s.used = v.id; return s;
  }
  freeCitizen(c) {
    const s = this.citizenSlots.find((x) => x.used === c.id); if (s) s.used = null;
    this.removeActor(c);
  }
  trimCitizens() {
    const shown = this.citizens.filter((c) => this.actors.has(c.id));
    while (shown.length > this.cfg.timings.maxCitizensShown) this.freeCitizen(shown.shift());
  }
  citizenActors() { return this.citizens.map((c) => this.actors.get(c.id)).filter((a) => a && !a.path); }
  crowd(action, sec) {
    for (const a of this.citizenActors()) { a.act(action, { speed: 0.9 + Math.random() * 0.3 }); a.expr = action === 'pointLaugh' ? 'laugh' : 'grin'; }
    clearTimeout(this._crowdT);
    this._crowdT = setTimeout(() => { if (!this.partyOn) for (const a of this.citizenActors()) { a.act('idle'); a.expr = 'smile'; } }, sec * 1000);
  }

  // ── party ──
  get partyOn() { return this.clock < this.partyUntil; }
  startParty(byName) {
    const dur = this.cfg.gifts.partySeconds;
    const was = this.partyOn;
    this.partyUntil = Math.max(this.partyUntil, this.clock + dur);
    this.ui.banner('party', '🎉 TOWN PARTY! 🎉', byName ? `${byName} started the party!` : 'everybody dance!', { dur: 3.4 });
    if (!was) this.sound.partyBeat(dur);
    this.world.setParty(true);
    this.nextPartyBurst = this.clock;
  }

  // ── confetti (src/props.js makeConfetti, driven by the game clock) ──
  burst(origin, count = 160, dir = [0, 1, 0.35]) {
    const c = makeConfetti({ count, t0: this.clock, origin: origin.toArray(), dir, speed: 7, spread: 0.9, size: 3.2, life: 3.2, seed: Math.floor(Math.random() * 1e6) });
    this.scene.add(c.root); this.confetti.push({ c, end: this.clock + 4.5 });
  }

  // ═══════════════════════════════════════ per frame ═════════════════════════════════════════════════════════════
  update(dt) {
    dt *= this.gifts.timeScale;          // slow-mo during a nuke impact (1 otherwise)
    this.clock += dt;
    // timers
    if (this.waits && this.waits.length) {
      const keep = [];
      for (const w of this.waits) {
        if (this.clock >= w.until || (w.T && (w.T.decided || w.T.cancelled))) w.resolve(); else keep.push(w);
      }
      this.waits = keep;
    }
    // call the next person
    if (!this.current && !this.paused && this.queue.length && this.clock >= this.nextCallAt && this.clock - this.lastTurnEnd >= 1.0 && !this.gifts.holdsGate()) {
      this.runTurn().catch((e) => { console.error('[overlay] turn failed', e); this.current = null; });
    }
    // party
    if (this.partyUntil) {
      if (this.partyOn) {
        const all = [...this.citizenActors(), ...this.queue.slice(0, this.cfg.timings.maxQueueShown).map((v) => this.actors.get(v.id)).filter((a) => a && !a.path)];
        all.forEach((a, i) => { if (a.action !== 'dance' && a.action !== 'dance2') { a.act(i % 2 ? 'dance2' : 'dance', { speed: 1.1 }); a.expr = 'laugh'; } });
        if (this.clock >= (this.nextPartyBurst || 0)) { this.burst(V(rand(-4, 4), 5.5, GATE_Z - rand(1, 3)), 120); this.nextPartyBurst = this.clock + 1.4; }
      } else {
        this.partyUntil = 0; this.world.setParty(false);
        for (const a of this.citizenActors()) { a.act('idle'); a.expr = 'smile'; }
        this.queue.forEach((v) => { const a = this.actors.get(v.id); if (a && !a.path) { a.act('idle'); a.expr = 'smile'; } });
      }
    }
    // ambient life in the square: someone waves / claps now and then
    this.ambientT -= dt;
    if (this.ambientT <= 0 && !this.partyOn) {
      this.ambientT = rand(1.5, 3.5);
      const c = this.citizenActors(); const a = c[Math.floor(Math.random() * c.length)];
      if (a && a.action === 'idle' && !isEmoting(a)) {
        const cv = this.citizens.find((x) => this.actors.get(x.id) === a);
        if (this.emoteOn() && Math.random() < (this.cfg.emotes?.idleChance ?? 0.6)) {
          // idle emote (quiet: no sfx, slightly toned down); VIP citizens keep their crown
          playEmote(a, randomEmote(Math.random() < 0.5 ? 'happy' : 'silly'), { sfx: false, intensity: 0.85, vip: this.crowned(cv), keepCrown: this.crowned(cv) });
        } else { a.act(pickOne(['wave', 'clap', 'cheer', 'shrug'])); setTimeout(() => { if (a.action !== 'dance' && a.action !== 'dance2') a.act('idle'); }, 1800); }
      }
    }
    if (this.pendingShares.length && this.clock - this.lastShareBanner > 8) this.flushShares();
    // actors
    const cam = this.camera.position;
    for (const a of this.actors.values()) a.update(dt, cam);
    if (this.pendingDispose) for (const a of this.pendingDispose) { if (a.dead) this.pendingDispose.delete(a); else a.update(dt, cam); }
    this.gifts.update(dt);
    // confetti
    this.confetti = this.confetti.filter((x) => {
      if (this.clock > x.end) { x.c.root.removeFromParent(); x.c.mesh.geometry.dispose(); x.c.mesh.material.dispose(); x.c.mesh.dispose(); return false; }
      x.c.update(this.clock); return true;
    });
    this.broadcast(false);
  }
  /** where the "+N more" sign goes */
  moreInfo() {
    const shown = this.cfg.timings.maxQueueShown, extra = this.queue.length - shown;
    if (extra <= 0) return null;
    return { count: extra, at: this.slots[shown - 1].clone().add(V(0, 2.9, 0)) };
  }

  updatePrompt() {
    if (this.current) return;
    if (this.gifts && this.gifts.holdsGate()) { this.ui.hidePrompt(); return; }   // a gift effect owns the gate
    if (this.paused) this.ui.showPrompt('The gate is paused', 'hang tight…');
    else if (!this.queue.length) this.ui.showPrompt(this.cfg.joinMode === 'command' ? 'Type !join to get in line!' : 'Type !join to get in line!', 'can YOU get into this town?');
    else this.ui.showPrompt(`Next up: ${this.queue[0].display}`, `${this.queue.length} in line · type !join`);
  }
  updateStats() {
    this.ui.stats({ citizens: this.citizens.length, waiting: this.queue.length, lit: this.lit, total: LANTERN_COUNT });
  }
  /** a small state summary for the /control page (sent at most once a second, or on changes) */
  broadcast(force) {
    if (!this.net) return;
    const now = performance.now();
    if (!force && now - (this._lastB || 0) < 1000) return;
    this._lastB = now;
    this.net.send({ type: 'overlay_state', paused: this.paused, mode: this.mode,
      current: this.current ? { name: this.current.v.display, phase: this.current.phase } : null, rule: this.current && this.current.ruleText ? this.current.ruleText : undefined,
      queue: this.queue.slice(0, 10).map((v) => v.display), waiting: this.queue.length, citizens: this.citizens.length, likes: this.sessionLikes, lanterns: this.lit });
  }
}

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
import { gateComment } from './safety.js';      // the viewer-comment path: censor / mask before it is shown or read
import { makeSpotRing } from './vfx.js';
import { GATE_Z, JUDGE, FACE_GUS, LANTERN_COUNT, QUEUE_SLOTS, TERRACE_H } from './world.js';
import { GiftDirector, makeCarpet } from './gifts.js';
import { pickViewerVoice } from './voicepick.js';   // gift routing + every gift effect (config.json "gifts")
import { playEmote, isEmoting, randomEmote, chatEmoteCommand, emoteInfo } from './emotes.js';   // procedural emotes
import { Gatekeeper, GusVoice } from './gatekeeper.js';   // Gus the gatekeeper: reads comments, reacts, judges (config "ai" / "judge")
// the appeal build: DOM entry card + captions + stamp (ceremony.js), pinned gift bar / counters / pops (hud.js),
// the 3D jail / desk / launcher / signs (town.js), Rosa arrivals + weird verdict gags (spectacles.js)
import { Hud } from './hud.js';
import { Ceremony, pickRole } from './ceremony.js';
import { Town } from './town.js';
import { Spectacles } from './spectacles.js';
import { roseBump, rosaFront, pickOutcome, verdictLine, gateCanCall, STAMP_FOR, gateSaid, nextAtGate } from './linequeue.js';
import { rollHuss, TownSting, STING_TO_VOICE } from './stings.js';   // the rare HUSS after the verdict + the "in this town" sting
import { inThisTown, guestLine, makeGuestPicker, GUEST_NAME, withVerdict } from './brain.js';
import { Narrator, speakOn } from './audio.js';   // calm speech: only the main parts are spoken (config tts.speak)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _rv = new THREE.Vector3();
/** share of rect `a` covered by rect `b` (0..1) */
function rectOverlap(a, b) {
  const ox = Math.min(a.r, b.r) - Math.max(a.l, b.l), oy = Math.min(a.b, b.b) - Math.max(a.t, b.t);
  if (ox <= 0 || oy <= 0) return 0;
  return (ox * oy) / Math.max(1, (a.r - a.l) * (a.b - a.t));
}
const ENTRY = V(7.6, 0, -3.3)  ;                      // where newcomers walk in from (along the wall, off-screen right)
const RUN_IN = V(4.3, 0, 0.9);                       // Rosa / VIP gifters burst in from the front right (just off the wide shot)
const INSIDE = V(0, 0, GATE_Z - 1.2);                // first step through the gate
const PARTNER_SPOT = V(1.3, 0, JUDGE.z + 0.25);      // the second visitor of a pair turn stands here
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
    // citizen spots in the square (row 0 on the ground just inside the wall, rows 1-3 on the terraces). They are
    // FILLED IN ORDER OF HOW WELL THEY SHOW on a phone: the side terraces that are in frame (|x| ~ 2.9..4.4, beside
    // the gatehouse) come first, so even a LIVE with 3 citizens shows them; then the far sides; the rows right behind
    // the gatehouse (hidden by the arch) last.
    this.citizenSlots = [];
    for (let row = 0; row < 4; row++) {
      const z = GATE_Z - 1.45 - row * 1.0;
      for (let x = -8.0 + (row % 2) * 0.4; x <= 8.05; x += 0.8) {
        if (Math.abs(x) < 3.35) continue;                            // MAIN STREET runs through the middle
        const ax = Math.abs(x), inFrame = ax <= 4.4 + row * 0.2;
        const band = inFrame ? (row <= 1 ? 0 : 1) : 2;
        this.citizenSlots.push({ pos: V(x + Math.sin(x * 7.3 + row) * 0.06, row * TERRACE_H, z + Math.cos(x * 3.1) * 0.08), used: null, band, row });
      }
    }
    this.citizenSlots.sort((a, b) => a.band - b.band || Math.abs(a.pos.x) - Math.abs(b.pos.x) || a.row - b.row);
    this.spots = [];             // ground spotlights for performers (makeSpotRing)
    this.strollers = []; this.strollT = 6;   // citizens wandering the empty square
    this.tonight = null;         // TONIGHT'S RULE: { pick, left } - a chat-playable rule kept for a few turns
    // gift effects (accept / nuke / money rain / gags), see gifts.js
    this.gifts = new GiftDirector(this);
    // Gus, the guard (gifts.js owns his actor): typewriter comment → thinking… → his reply + mood → verdict
    this.gk = new Gatekeeper(this);
    this.initAppeal();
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
    if (user.avatar && /^https:\/\//.test(user.avatar)) v.avatar = user.avatar;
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
    if (this.current && this.current.v === v && this.current.phase === 'speak' && !isCmd && !this.cer) {
      const gc = gateComment(text, { max: 300, maxSpeech: 300, allowSwears: this.swearsOk });      // shown in full (number one rule)
      this.ui.bubble(this.current.actor, v.display, gc.display, { censored: gc.rude });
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
    // the gifter's name tag shows (and wins the tag layout) for a few seconds, wherever they are
    { const a = this.actors.get(v.id); if (a) this.ui.flashTag(a, 3.5, true); }
    // gifters wear the crown from now on: a VIP emote with crown + gold sparkle trail (if the gift effect left them free)
    if (this.emoteOn('vip') && !v._crownTry) {
      let tries = 0;
      const tryCrown = () => {
        const a = this.actors.get(v.id);
        if (!a || a.dead || v.state !== 'citizen') { v._crownTry = null; return; }
        // busy (walking, performing, or a gift effect — a nuke / money rain — is playing): retry; a big effect can take ~40 s
        if (a.path || a.motion || v.onWall || isEmoting(a) || this.gifts.running) { v._crownTry = ++tries < 45 ? setTimeout(tryCrown, 1000) : null; return; }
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
    if (this.hud && this.cfg.hud?.shareBanner === false) return;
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
      case 'townSting': case 'townStingOn': case 'townStingOff': {
        // host toggle for the "In this town" sting before Gus answers (chance ↔ 0); never shown to viewers
        const ts = this.townSting; if (!ts) return undefined;
        const base = this.cfg.sfx?.townStingChance ?? 0.35;
        const on = action === 'townStingOn' ? true : action === 'townStingOff' ? false : !(ts.chance > 0);
        ts.chance = on ? (base > 0 ? base : 0.35) : 0;
        try { console.info(`[control] town sting ${on ? 'on' : 'off'} (chance ${ts.chance})`); } catch (e) { /* ignore */ }
        return on;
      }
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
    // the host decides — but the viewer's comment is still read to the end (number one rule): only Gus is hushed
    T.override = kind; T.decided = true; if (T.phase !== 'speak') this.gk.hush(); T.wake();
  }
  skip() {
    const T = this.current;
    if (!T || T.verdictShown) return;
    T.cancelled = true; T.decided = true; this.narrator.stop({ all: true }); this.gk.hush(); T.wake();     // the HOST's skip
  }
  /** a gift effect needs the gate: the person standing there (no verdict yet) steps aside and keeps their place */
  stepAside() {
    const T = this.current;
    if (!T || T.verdictShown) return;
    T.cancelled = true; T.decided = true; T.stepAside = true; this.gk.hush(); T.wake();      // (a comment being read finishes)
    this.endTurn(T, 'skip');
  }
  clearAll() {
    if (this.current) { this.current.cancelled = true; this.current.wake(); }
    this.gifts.clear();
    for (const v of this.viewers.values()) if (v.state !== 'none') v.state = 'none';
    for (const a of this.actors.values()) { this.ui.untag(a); a.dispose(); }
    this.actors.clear(); this.queue = []; this.citizens = []; this.strollers = [];
    for (const h of [...this.spots]) h.off();
    for (const h of [...(this.liveSpots || [])]) h.release();      // emote spots + their pop-up stages
    this.ui.chip('rush', null);
    this.citizenSlots.forEach((s) => (s.used = null));
    this.ui.hideRule(); this.ui.hideBubble(); this.world.setDoor(0);
    this.rosaJobs = [];
    try { this.cer?.clear(); this.cer?.clearSay(); this.spect?.clear(); this.town?.clear(); } catch (e) { console.warn('[overlay] clear', e); }
    for (const v of this.viewers.values()) { v.skipAt = 0; }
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
    const cmd = '!' + (/^\s*!\s*([a-z0-9]+)/i.exec(text)?.[1] || id).toLowerCase();
    this.perform(v, a, id, crown, { cmd });
    return true;
  }
  /**
   * The crowd stands behind the wall / gate (mostly hidden), so a performer leaps over the wall into the open square
   * in front of the gate, grows to 1.3x in a ground spotlight, faces the camera with the name tag lit (the typed
   * command, e.g. "!worm", pops over their head for the first second), does the emote and leaps back afterwards.
   * opts: emote options, plus cmd (the chat command to show).
   */
  perform(v, a, id, crown, opts = {}, tries = 0) {
    // Not now? Try again in half a second (if they got busy with something else meanwhile, the emote is dropped):
    //  • a turn is on (speak → rule → think → react → verdict): the square is full of speech bubbles, Gus is the star
    //    and then the rule card + stamp cover the gate, so chat emotes wait for the gap between turns — no turn, or
    //    the next visitor only just walking up (max ~15 s, then they go ahead anyway, on the clearest spot);
    //  • every performing spot is taken (a burst of !dance): wait for one to free up (max ~10 s) instead of piling
    //    performers onto the same spot.
    const T = this.current;
    const gusTime = T && !T.cancelled && (T.phase || 'walk') !== 'walk';
    if ((gusTime && tries < 30) || !this.freeEmoteSpot()) {
      if (tries < 30) this.wait(0.5).then(() => { if (!a.dead && this.actors.has(v.id) && !a.path && !a.motion && !v.onWall && v.state === 'citizen') this.perform(v, a, id, crown, opts, tries + 1); });
      return;
    }
    const slot = this.citizenSlots.find((x) => x.used === v.id);
    const home = slot ? slot.pos.clone() : a.pos.clone();
    const spot = this.emoteSpot(a, id);          // a spot nobody stands in front of and that never covers Gus
    const { cmd = '', ...emoteOpts } = opts;
    v.onWall = true;
    this.ui.tagClass(a, (v.vip ? 'citizen vip' : 'citizen') + ' emote');
    this.sound.pop?.();
    // the worm turns itself side-on inside the emote (emotes.js), so the performer just faces the camera like the
    // others (turning them side-on here as well used to add up to a back-to-camera worm)
    a.lookCam = id !== 'worm'; a.faceYaw(0);
    const hopIn = this.hopTo(a, spot.pos, 0.7, 2.6), hopMo = a.lastMotion;
    hopIn.then(() => {
      if (a.dead || hopMo.interrupted) { spot.release(); v.onWall = false; return; }   // knocked off course: give up
      this.sound.thud?.();
      a.setBoost(1.3);
      const light = this.spotlight(spot.pos, crown ? '#ffe27a' : '#fff2b0');
      if (cmd) this.gifts.screen.pop(a.headWorld(new THREE.Vector3(), 0.55), cmd, { size: 66, dur: 1.15, color: '#ffd23f', rot: -4 });
      playEmote(a, id, { ...emoteOpts, vip: crown, keepCrown: crown, onDone: () => {
        light.off(); a.setBoost(1);
        if (a.dead || !this.actors.has(v.id)) { spot.release(); v.onWall = false; return; }
        this.ui.tagClass(a, v.vip ? 'citizen vip' : 'citizen'); this.ui.flashTag(a, 1.2);
        a.faceYaw(0); a.lookCam = true;
        const back = (this.citizenSlots.find((x) => x.used === v.id)?.pos || home).clone();
        this.hopTo(a, back, 0.7, 2.6).then(() => { spot.release(); v.onWall = false; if (!a.dead && !a.path && !a.motion) { a.faceYaw(0); a.act(this.partyOn ? 'dance' : 'idle'); } });
      } });
    });
  }
  /** leap in an arc to `to` (over the town wall), landing exactly there */
  hopTo(a, to, dur = 0.7, h = 2.6) {
    const from = a.pos.clone(), dest = to.clone();
    a.path = null;
    return a._motion(dur, (u) => { a.pos.lerpVectors(from, dest, u); a.lift = Math.sin(Math.PI * u) * h; }, () => { a.lift = 0; a.pos.copy(dest); });
  }
  /** a ground spotlight at `pos` (ring + soft cone); returns { off() }. Pass follow = actor to keep it under them. */
  spotlight(pos, color = '#fff2b0', follow = null) {
    const ring = makeSpotRing({ color });
    ring.root.position.set(pos.x, pos.y, pos.z);
    this.scene.add(ring.root);
    const h = { ring, follow, off: () => { if (h.gone) return; h.gone = true; ring.dispose(); this.spots = this.spots.filter((x) => x !== h); } };
    this.spots.push(h);
    return h;
  }

  /**
   * Where a chat emote is performed (FIXER r2). The crowd stands behind the wall, so performers come out into the
   * square — but the square is where the line, the visitor at the gate and Gus are, and a performer must neither be
   * hidden behind the front row of the line nor cover Gus while he reacts. So:
   *   • the candidate spots sit between the gate and the ropes, mostly on the RIGHT (away from Gus, who stands left);
   *   • each spot can raise its performer on a pop-up show stage (0 / 0.55 / 1.0 / 1.6 m) so they clear the heads
   *     AND name tags of the line's front row — the worm lies flat, so it needs the tallest one when the line is full;
   *   • before choosing, the performer's projected screen rect (1.3x boost, wide for the worm) is tested against
   *     the rects of Gus, everyone standing in the square / line (where they are and where they are walking to) and
   *     the other performers; the first candidate (in priority order, lowest stage first) with no real overlap wins,
   *     otherwise the one with the least overlap;
   *   • while someone is at the gate (Gus talks to them) the left spot between Gus and the gate is not used at all.
   * Returns { pos (where the feet go: on the stage top), stage, release() }.
   */
  /** is a performing spot free right now (see emoteSpot)? */
  freeEmoteSpot() {
    this.emoteSpot(null, '', true);
    const gusBusy = !!(this.current && !this.current.verdictShown);
    return this.emoteSpots.some((s) => !s.used && (s.side === 'R' || !gusBusy));
  }
  emoteSpot(a = null, id = '', initOnly = false) {
    if (!this.emoteSpots) {
      this.emoteSpots = [
        { key: 'R1', x: 1.2, z: GATE_Z + 1.05, w: 1.5, side: 'R' },     // right of the gate, against the right tower
        { key: 'R2', x: 2.6, z: GATE_Z + 1.1, w: 1.15, side: 'R' },     // further right, in front of the tower
        { key: 'L1', x: -0.7, z: GATE_Z + 0.9, w: 1.2, side: 'L' },    // between Gus and the gate (only when nobody is at the gate)
      ].map((s) => ({ ...s, used: false, rect: null }));
    }
    if (initOnly) return null;
    const T = this.current;
    const gusBusy = !!(T && !T.verdictShown);          // someone is at the gate (speak / rule / think / react)
    const order = gusBusy ? ['R1', 'R2'] : ['R1', 'L1', 'R2'];
    const cands = [];
    order.forEach((key, pi) => {
      const s = this.emoteSpots.find((x) => x.key === key);
      if (s.used) return;
      for (const h of [0, 0.55, 1.0, 1.6]) cands.push({ s, h, pi });
    });
    // fallback when all are taken: share R1 (rare: three emotes inside a couple of seconds)
    if (!cands.length) cands.push({ s: this.emoteSpots[0], h: 1.0, pi: 9 });
    const occ = this.emoteOccluders(a);
    const worm = id === 'worm';
    const pk = (a ? a.scale || 1 : 1) * 1.3;      // performers play at 1.3× (a VIP is bigger still)
    let best = null;
    for (const c of cands) {
      // the part that must stay visible: a standing performer from the knees up (feet behind a name tag are fine),
      // the worm all of it (it lies flat on the floor / stage top, so its whole body is in the bottom 0.9 m)
      const r = worm ? this.screenRect(V(c.s.x, c.h, c.s.z), { h: 0.7 * pk, w: 0.9 * pk })
        : this.screenRect(V(c.s.x, c.h + 0.45, c.s.z), { h: 2.15 * pk - 0.45, w: 0.4 * pk });
      if (!r) continue;
      let hit = 0, by = '', onGus = false;
      for (const o of occ) { const x = rectOverlap(r, o); if (x > 0 && o.who === 'Gus') onGus = true; if (x > hit) { hit = x; by = o.who || ''; } }
      // part of the performer outside the 9:16 frame (a phone crops the edges) counts as hidden too
      const inside = rectOverlap(r, { l: 30, t: 0, r: 1050, b: 1920 });
      if (1 - inside > hit) { hit = 1 - inside; by = 'frame edge'; }
      // never on top of Gus (hard rule), then clear of everything, then priority, then the lowest stage
      const score = (onGus ? 1000 : 0) + (hit > 0.05 ? 10 + hit * 100 : 0) + c.pi * 0.5 + c.h;
      if (!best || score < best.score) best = { ...c, rect: r, score, hit, by };
    }
    const s = best.s; s.used = true; s.rect = best.rect;
    this.lastEmoteSpot = { key: s.key, stage: best.h, overlap: +best.hit.toFixed(3), by: best.by };   // read by the QA run
    const stage = best.h > 0 ? this.showStage(V(s.x, 0, s.z), best.h, s.w) : null;
    let released = false;
    const handle = { pos: V(s.x, best.h, s.z), stage: best.h, key: s.key, actor: a, worm,
      release: () => { if (released) return; released = true; s.used = false; s.rect = null; stage && stage.off(); this.liveSpots.delete(handle);
        if (!this.liveSpots.size && typeof document !== 'undefined') document.body.classList.remove('emote-on'); } };
    (this.liveSpots ||= new Set()).add(handle);
    if (typeof document !== 'undefined') document.body.classList.add('emote-on');
    this.wait(20).then(handle.release);          // safety net: an emote that never reported back frees its spot anyway
    return handle;
  }
  /** per frame: stage-px rects of the citizens performing an emote on a spot right now (ui.layoutTags keeps the
   *  queue's name tags off them) */
  performerRects() {
    const out = [];
    for (const h of this.liveSpots || []) {
      const a = h.actor; if (!a || a.dead) continue;
      const k = (a.scale || 1) * (a.boost || 1);
      const r = h.worm ? this.screenRect(a.pos, { h: 0.9 * k, w: 1.15 * k, y: a.lift }) : this.screenRect(a.pos, { h: 2.15 * k + 0.1, w: 0.42 * k, y: a.lift });
      if (r) { r.actor = a; out.push(r); }
    }
    return out;
  }
  /** screen rects (CSS px of the stage) of everything a performer must not overlap: Gus, the square / line, other performers */
  emoteOccluders(self) {
    const out = [];
    const add = (r, who) => { if (r) { r.who = who; out.push(r); } };
    const g = this.gifts.guard;
    if (g && !g.dead) add(this.screenRect(g.pos, { h: 2.3, w: 0.55, y: g.lift }), 'Gus');
    const bob = this.gifts.builder;
    if (bob && !bob.dead) add(this.screenRect(bob.pos, { h: 2.2, w: 0.5 }), 'Builder Bob');
    for (const a of this.actors.values()) {
      if (a === self || a.dead) continue;
      if (a.pos.z < GATE_Z + 0.3 && !(a.slotTarget && a.slotTarget.z > GATE_Z + 0.3)) continue;   // citizens behind the wall
      // body + the name tag that floats above the head (tags are drawn over the 3D scene)
      // (their name tags are not counted: a queue tag that would sit over a performer is hidden while the emote plays,
      // see performerRects() / ui.layoutTags)
      const k = (a.scale || 1) * (a.boost || 1), h = 2.15 * k + 0.1, w = 0.45 * k;
      const who = this.viewers.get(a.viewerId)?.name || 'someone';
      add(this.screenRect(a.pos, { h, w, y: a.lift }), who);
      if (a.path && a.path.length) add(this.screenRect(a.path[a.path.length - 1], { h, w }), who + ' (walking to)');
      else if (a.slotTarget && a.slotTarget.distanceToSquared(a.pos) > 0.04) add(this.screenRect(a.slotTarget, { h, w }), who + ' (slot)');
    }
    for (const s of this.emoteSpots || []) if (s.used && s.rect) add({ ...s.rect }, 'performer ' + s.key);
    out.push(...this.domOccluders());
    return out;
  }
  /** stage-px rects of the overlay's DOM boxes that are showing right now (speech bubbles, Gus's bubble, cards, …) */
  domOccluders() {
    const out = [];
    if (typeof document === 'undefined') return out;
    const stage = document.getElementById('stage'); if (!stage) return out;
    const st = stage.getBoundingClientRect(); if (!st.width) return out;
    const k = 1080 / st.width;
    // (#paused is left out: it hides while an emote plays, see body.emote-on in index.html)
    for (const id of ['bubble', 'gk', 'rule', 'prompt', 'sign', 'stamp']) {
      const el = document.getElementById(id); if (!el) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.2 || el.classList.contains('hide')) continue;
      const r = el.getBoundingClientRect(); if (r.width < 4 || r.height < 4) continue;
      out.push({ who: '#' + id, l: (r.left - st.left) * k, t: (r.top - st.top) * k, r: (r.right - st.left) * k, b: (r.bottom - st.top) * k });
    }
    return out;
  }
  /** projected screen rect {l, t, r, b} of an upright box standing at `p` (h tall, ±w wide, raised by y) */
  screenRect(p, { h = 2.1, w = 0.45, y = 0 } = {}) {
    const cam = this.camera; if (!cam) return null;
    cam.updateMatrixWorld();
    const W = 1080, H = 1920, v = _rv;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const dx of [-w, w]) for (const dy of [0, h]) {
      v.set(p.x + dx, p.y + y + dy, p.z).project(cam);
      const sx = (v.x + 1) / 2 * W, sy = (1 - v.y) / 2 * H;
      l = Math.min(l, sx); r = Math.max(r, sx); t = Math.min(t, sy); b = Math.max(b, sy);
    }
    return { l, t, r, b };
  }
  /** a little pop-up show stage (wooden crate with a velvet top and a gold trim) the performer stands on */
  showStage(at, h, w) {
    const grp = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5a33', roughness: 0.85 });
    const vel = new THREE.MeshStandardMaterial({ color: '#b3122e', roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: '#ffd23f', roughness: 0.35, metalness: 0.5, emissive: '#6a4a00', emissiveIntensity: 0.25 });
    const d = 0.8;
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h - 0.06, d), wood); box.position.y = (h - 0.06) / 2; grp.add(box);
    const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.06, d + 0.08), vel); top.position.y = h - 0.03; grp.add(top);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.05, 0.04), gold); trim.position.set(0, h - 0.08, d / 2 + 0.05); grp.add(trim);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, 0.035, 0.02), gold); plank.position.set(0, h * 0.45, d / 2 + 0.005); grp.add(plank);
    box.castShadow = true; box.receiveShadow = true; top.receiveShadow = true;
    grp.position.copy(at); grp.scale.y = 0.02;
    this.scene.add(grp);
    this.sound.pop?.();
    this.gifts.tween(0.28, (u) => { grp.scale.y = 0.02 + 0.98 * (1 - Math.pow(1 - u, 3)) + 0.12 * Math.sin(Math.PI * u); });
    let gone = false;
    return {
      off: () => {
        if (gone) return; gone = true;
        this.gifts.tween(0.25, (u) => { grp.scale.y = Math.max(0.02, 1 - u); }).then(() => {
          grp.removeFromParent(); grp.traverse((o) => o.geometry && o.geometry.dispose()); wood.dispose(); vel.dispose(); gold.dispose();
        });
      },
    };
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
    // at the gate: their turn becomes a VIP turn (their comment is still read and answered — nothing is cut)
    if (v.state === 'gate') { if (this.current && !this.current.verdictShown) this.current.vipNow = true; return; }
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
      this.ui.tagRank(a, i);                         // the next three keep their tags when the line is crowded
      const slot = this.slots[i];
      // a gifter doing a gag out front keeps the new place but is not walked back mid-gag (gifts.js hops them home)
      if (v.onStage) { a.slotTarget = slot.clone(); return; }
      if (!a.slotTarget || a.slotTarget.distanceToSquared(slot) > 1e-4) {
        a.slotTarget = slot.clone();
        const towards = i === 0 ? JUDGE : this.slots[i - 1];
        // mostly face the viewers (yaw 0 = towards the camera), turned a little towards the gate so it still reads as a line
        const along = Math.atan2(towards.x - slot.x, towards.z - slot.z);
        const face = Math.atan2(Math.sin(along), Math.cos(along)) * 0.3;
        // newcomers come in from the side, along the wall, and shuffle up the line
        a.walkTo([slot], { speed: i < 3 ? 1.5 : 2.0, face }).then((ok) => { if (ok) { a.act('idle'); a.expr = 'smile'; a.lookCam = true; } });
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
  /** narrator line + minimum on-screen time (game clock), interruptible by host decisions.
   *  waitVoice false (rush mode): only the minimum time is waited, the voice runs on in the background. */
  async say(text, minSec, T = null, { waitVoice = true, kind = 'comments' } = {}) {
    const p = this.narrator.announce(kind, text, kind === 'comments' ? { prio: 'comment' } : {});
    // a viewer's comment is never cut short (number one rule): it is waited for in full, host decisions included
    if (kind === 'comments') { await Promise.race([Promise.all([p, this.wait(minSec)]), this.wait(Narrator.estimate(text) * 2.5 + 12)]); return; }
    const w = this.wait(minSec, T);
    await Promise.race([waitVoice ? Promise.all([p, w]) : w, T ? T.decidedP : new Promise(() => {}), this.wait(minSec + 9, T)]);
  }
  /**
   * The rule for a rules-judged turn. A rule viewers can still meet by typing ("say a food!") stays TONIGHT'S RULE
   * for timings.tonightTurns turns, with a chip in the dock, so the chat can play along; other rules are one-offs.
   */
  ruleFor(ctx) {
    const t = this.tonight;
    if (t && t.left > 0) { t.left--; this.showTonight(); return t.pick; }
    const pick = this.pickRule(ctx);
    const n = this.cfg.timings.tonightTurns;
    this.tonight = pick.hint && n > 1 ? { pick, left: n - 1 } : null;
    this.showTonight();
    return pick;
  }
  showTonight() { const t = this.tonight; this.ui.chip('rule', t ? `TONIGHT'S RULE: ${t.pick.hint}` : null); }

  /**
   * One visitor at the gate. Beats (seconds are config.json timings):
   *   walk up → their comment types out (censored / masked by safety.js gateComment) → [rules judge: the rule card
   *   comes FIRST, so Gus knows it] → Gus thinks + reacts → [ai judge: his verdict card comes in while his last words
   *   are still typing] → "checking…" (checkBeat) → stamp → in through the gate or catapulted out.
   * RUSH mode (more than rushAt waiting): no minimum thinking beat, the comment types in ≤ rushTypeMax s, nothing
   * waits for voices, a turn every rushTurnMin..rushTurnMax s. More than pairAt waiting: the next person comes up
   * too and is judged by the same rule (a pair turn).
   */
  /** the comment a viewer would be quoted with at the gate ('' = nothing usable yet) */
  saidBy(v) { return gateSaid(v && v.comments, (t) => isJoinCommand(t, this.cfg.joinCommand)); }
  async runTurn() {
    const tm = this.cfg.timings;
    // the first in line — but a gifter who has not commented yet waits (keeps their place) until they do
    const at = nextAtGate(this.queue, (q) => this.saidBy(q));
    if (at < 0) return;
    const v = this.queue.splice(at, 1)[0];
    if (!v) return;
    const ruleCtx = () => ({ now: Date.now(), month: new Date().getMonth(), hostInitial: (this.room || '').replace(/^@/, '')[0]?.toUpperCase() || '' });
    let wake; const decidedP = new Promise((r) => (wake = r));
    const waiting = this.queue.length + 1;
    const rush = waiting > tm.rushAt;
    const T = { v, phase: 'walk', override: null, decided: false, cancelled: false, verdictShown: false, decidedP, wake: () => wake(), rush };
    // a pair turn: the next (non-VIP) person in a long line comes up beside them, judged by the same rule
    if (!this.cer && tm.pairAt > 0 && this.queue.length >= tm.pairAt && !v.vip && this.queue[0] && !this.queue[0].vip) {
      T.partner = this.queue.shift(); T.partner.state = 'gate';
    }
    this.current = T; v.state = 'gate';
    this.nextCallAt = this.clock + (rush ? rand(tm.rushTurnMin, tm.rushTurnMax) : rand(tm.turnMin, tm.turnMax));
    this.ui.chip('rush', rush ? `⚡ RUSH HOUR · ${waiting} waiting${T.partner ? ' · 2 at a time!' : ''}` : null, 'rush');
    this.layoutQueue(); this.updatePrompt(); this.updateStats(); this.broadcast(true);

    let a = this.actors.get(v.id) || this.spawnActor(v, this.slots[0].clone(), Math.PI);
    T.actor = a; a.slotTarget = null;
    this.ui.tag(a, v.display, v.vip ? 'gate vip' : 'gate');
    let pa = null;
    if (T.partner) {
      pa = this.actors.get(T.partner.id) || this.spawnActor(T.partner, this.slots[0].clone(), Math.PI);
      T.partnerActor = pa; pa.slotTarget = null;
      this.ui.tag(pa, T.partner.display, T.partner.vip ? 'gate vip' : 'gate');
    }
    this.ui.hidePrompt();
    if (!this.cer) this.narrator.announce('status', T.partner ? pickOne(['Next two!', 'Two at a time!', 'Step forward, both of you!']) : pickOne(['Next!', 'Next in line!', 'Step forward!', 'Who goes there?']));
    // what they'll be quoted as saying: their latest real comment, through the town censor (safety.js gateComment):
    // swears / hate / prompt-injection / self-harm → "comment hidden by the town censor", never read aloud;
    // personal info and @handles masked. Worked out now so a server-side voice can fetch the line while they walk.
    // (a bare chat command like "!robot" / "!dance" is not what they want to say at the gate: never read it out)
    const { said, gc, sayName, speech, readable, spoken, sayLine } = this.gateLine(v);
    T.censored = gc.rude;
    // only a line the voice will say is made now (the legacy flow below makes its own when it speaks)
    if (readable && this.cer && this.cfg.tts.viewerVoices === true) this.narrator.prepare(speech, this.viewerVoice(v));   // their own voice
    else if (this.cer && spoken) this.narrator.prepare(spoken);
    // judge for this turn; with the rules judge the rule is drawn NOW and passed to Gus, so his reaction can never
    // promise a verdict the rule then contradicts (brain.js swaps verdict-sounding lines when judge = rules)
    const judge = this.gk.nextJudge();
    T.judge = judge;
    let pick = null;
    if (!v.vip && !v.skipAt && judge === 'rules') {
      pick = this.ruleFor(ruleCtx()); T.pick = pick;
      // the rule is read on its own only in the legacy flow, as a banner (off by default); the appeal flow folds it into Gus's line
      if (!this.cer && speakOn(this.cfg, 'banners')) this.narrator.prepare(`In this town… ${pick.text}`);
    }
    let gusP = null;
    const askGus = () => (gusP ||= this.gk.request('gate', v, said, { judge, rule: pick ? pick.text : '' }));
    askGus();          // everyone gets an answer from Gus — Rose, Rosa and VIP senders too
    // EARLY: as soon as his reply is here (usually while the visitor still walks up), Gus's whole line is worked out and
    // its WAV requested, right after the comment's (the server voice makes them one after the other). appealTurn uses
    // this plan unless something changed in between (a host decision, a VIP gift).
    if (this.cer) askGus().then((g) => {
      if (this.current !== T || T.cancelled || T.decided || T.gusPlan) return;
      const vip0 = v.vip || T.override === 'vip' || T.vipNow;
      T.gusPlan = this.composeGus(T, { gus: g, vip: vip0, judge, pick: T.pick || pick, ruleCtx, gc, rosa: !!v.skipAt, quick: this.quickTurn(T), brisk: this.briskTurn(T) });
      this.prefetchGus(T.gusPlan);
    }).catch(() => { /* Gus answers later (appealTurn) */ });
    // the partner gets a verdict of their own from Gus (ai judge) — the rule judge checks the same rule against them
    const partnerP = T.partner && judge === 'ai' ? this.gk.request('gate', T.partner, '', { judge }) : null;
    const walks = [a.walkTo([JUDGE], { speed: rush ? 2.1 : 1.5, face: FACE_GUS })];
    if (pa) walks.push(pa.walkTo([PARTNER_SPOT], { speed: 2.3, face: -0.25 }));
    await Promise.race([Promise.all(walks), this.wait(rush ? 4 : 6)]);
    if (T.cancelled) return this.endTurn(T, 'skip');
    a.pos.copy(JUDGE); a.path = null; a.faceYaw(FACE_GUS);
    a.lookCam = false; a.act('idle'); a.expr = 'smile';
    if (pa) { pa.pos.copy(PARTNER_SPOT); pa.path = null; pa.faceYaw(-0.25); pa.lookCam = true; pa.act('idle'); pa.expr = 'smile'; }

    if (this.cer) return this.appealTurn(T, { a, said, gc, sayName, readable, spoken, judge, pick, askGus, ruleCtx, rush });

    // ── 1. what did they say? ── (legacy flow, only when the appeal modules failed to load)
    T.phase = 'speak';
    if (said) {
      a.act('wave', { intensity: 0.7 });
      // the comment types out letter by letter (key clicks) while the narrator reads it; a censored one shows the
      // censor's note in a grey bubble (and Gus gets to react to the censorship)
      const typed = this.gk.typeComment(a, v.display, gc.display, { maxSec: rush ? tm.rushTypeMax : 0 });
      await Promise.race([Promise.all([this.say(sayLine, rush ? 0.8 : gc.rude ? 1.6 : 2.4, T, { waitVoice: true, kind: speech ? 'comments' : 'status' }), typed]), this.wait(Narrator.estimate(sayLine) * 2.5 + 12)]);
    } else {
      a.act('wave');
      await this.say(sayLine, rush ? 0.8 : 1.8, T, { waitVoice: !rush, kind: 'status' });
    }
    a.act('idle');
    if (T.cancelled) return this.endTurn(T, 'skip');

    // ── 2. VIP pass (a real gift) → straight in ──
    if (v.vip || T.override === 'vip') return this.vipIn(T, sayName);

    // ── 3a. rules judge: the rule card comes in BEFORE Gus reacts (he was told the rule) ──
    if (pick && !T.decided) {
      T.phase = 'rule'; T.ruleText = `In this town… ${pick.text}`; this.broadcast(true);
      this.ui.showRule(pick.text.replace(/^only /, 'ONLY '));
      this.narrator.announce('banners', T.ruleText);
      a.expr = 'determined';
    }

    // ── 3b. Gus reacts: "thinking…" beat, then his reply (typed + his own voice) with a face/body reaction ──
    let gus = null;
    if (!T.decided && !T.cancelled) {
      T.phase = 'think'; this.broadcast(true);
      await this.gk.think(askGus(), T, rush ? 0 : pick ? 0.5 : 0.9);
      gus = await Promise.race([askGus(), Promise.resolve(null)]);
      if (gus && !T.decided && !T.cancelled) {
        T.phase = 'react'; T.gus = { mood: gus.mood, engine: gus.engine }; this.broadcast(true);
        // resolves when his line has TYPED (his voice may still be talking): the next card comes in under it
        await this.gk.speak(gus, T, { waitVoice: false, beat: rush ? 0.2 : 0.45 });
      } else this.gk.done();
    }
    if (T.cancelled) return this.endTurn(T, 'skip');
    // judge "ai": Gus's verdict decides (with his made-up town rule); "rules" (or no verdict): the honest rule check
    const useGus = judge === 'ai' && gus && (gus.verdict === 'accept' || gus.verdict === 'deny');
    if (!pick && !useGus && !T.decided) { pick = this.ruleFor(ruleCtx()); T.pick = pick; }   // Gus had no verdict: fall back to a rule

    // ── 3c. the card: Gus's reason (ai) / the rule (rules, already up) — held for timings.ruleHold ──
    if (T.decided) pick = null;      // the host already decided: no rule shown
    else if (useGus) {
      T.phase = 'rule';
      let reason = String(gus.reason || '').trim();
      if (!/^in this town/i.test(reason)) reason = gus.verdict === 'accept' ? 'In this town the gatekeeper likes your vibe.' : 'In this town the gatekeeper says no.';
      T.ruleText = reason; this.broadcast(true);
      const body = reason.replace(/^in this town[,.…\s]*/i, '');
      this.ui.showRule(body.charAt(0).toUpperCase() + body.slice(1), 'IN THIS TOWN…');
      a.expr = 'determined';
      // his voice finishes first, then (not in rush) the narrator reads the card; the card holds at least ruleHold
      const voiceDone = this.gk.lastSpoken || Promise.resolve();
      const read = rush ? Promise.resolve() : voiceDone.then(() => (T.decided || T.cancelled ? null : this.narrator.announce('banners', reason)));
      await Promise.race([Promise.all([read, this.wait(tm.ruleHold, T)]), this.wait(tm.ruleHold + 7, T), T.decidedP]);
      this.gk.done();
    } else {
      if (!T.ruleText) {        // fallback rule (Gus gave no verdict): show it now
        T.phase = 'rule'; T.ruleText = `In this town… ${pick.text}`; this.broadcast(true);
        this.ui.showRule(pick.text.replace(/^only /, 'ONLY '));
        if (!rush) this.narrator.announce('banners', T.ruleText);
      }
      await Promise.race([this.wait(tm.ruleHold * (rush ? 0.6 : 0.8), T), T.decidedP]);
      this.gk.done();
    }
    this.ui.hideBubble();
    if (T.cancelled) return this.endTurn(T, 'skip');
    if (!T.decided) {
      T.phase = 'check';
      a.expr = 'sweat';
      const beat = rush ? Math.min(0.5, tm.checkBeat) : tm.checkBeat;
      if (beat > 0) {
        this.sound.drumroll(beat + 0.1);
        this.ui.showWhy('', useGus ? 'Gus is deciding…' : 'checking…');
        await this.wait(beat, T);
      }
    }
    if (T.cancelled) return this.endTurn(T, 'skip');
    // late VIP (gift arrived during the turn)
    if (T.override === 'vip') return this.vipIn(T, sayName);

    // ── 4. verdict: the REAL check (or the host's override) ──
    T.verdictShown = true; T.phase = 'verdict';
    let pass, why;
    if (T.override === 'accept' || T.override === 'deny') {
      pass = T.override === 'accept';
      why = pass ? 'The host says YES! ✔' : 'The host says NO! ✘';
      if (!pick && !useGus) this.ui.showRule('the HOST decides!');
    } else if (useGus) {
      pass = gus.verdict === 'accept';
      why = pass ? 'GUS SAYS YES ✔' : 'GUS SAYS NO ✘';
    } else {
      const res = pick.check(v, ruleCtx());
      pass = !!res.pass; why = res.why;
    }
    this.ui.showWhy(pass ? 'ok' : 'no', why);
    // rules judge: Gus agrees with the stamp in one line ("Rules are rules, pal.")
    if (pick && !T.override) this.wait(0.6).then(() => { if (this.current === T) this.gk.outcomeLine(v, pass); });
    // the partner of a pair turn: same rule (rules) or their own Gus verdict (ai); the host's call covers both
    let partnerDone = null;
    if (T.partner && pa) {
      let ppass;
      if (T.override === 'accept' || T.override === 'deny') ppass = T.override === 'accept';
      else if (pick) ppass = !!pick.check(T.partner, ruleCtx()).pass;
      else { const pr = await Promise.race([partnerP, this.wait(0.2).then(() => null)]); ppass = pr ? pr.verdict === 'accept' : pass; }
      partnerDone = this.partnerVerdict(T, ppass);
    }
    if (pass) await this.accepted(T, { sayName });
    else await this.denied(T, { sayName });
    if (partnerDone) await Promise.race([partnerDone, this.wait(4)]);
    return this.endTurn(T, pass ? 'accepted' : 'denied');
  }

  // ═══════════════════════════════════════ appeal build: card, captions, stamp, outcomes ═════════════════════════
  initAppeal() {
    const cfg = this.cfg, root = typeof document !== 'undefined' ? (document.getElementById('ui') || document.body) : null;
    this.rosaJobs = []; this.rosaBusy = false; this.turnSeq = 0; this.camFocus = 'none';
    if (!root) return;
    const safe = (what, fn) => { try { return fn(); } catch (e) { console.error(`[overlay] ${what} failed to start`, e); return null; } };
    this.hud = cfg.hud?.enabled === false ? null : safe('hud', () => new Hud(root, cfg, this.sound));
    if (this.hud) safe('hud bar', () => { this.hud.giftBar(); this.hud.gate(null); if (cfg.hud?.goal?.enabled !== false) this.goal(); });
    this.cer = safe('ceremony', () => new Ceremony(root, cfg, this.sound));
    if (this.cer && this.hud) { this.cer.setCounterTarget(this.hud.counterEl('citizens')); this.cer.setJailTarget(this.hud.counterEl('jailed')); }
    this.town = safe('town', () => new Town(this.scene, this.world, cfg, { camera: this.camera, fx: this.gifts.fx, sound: this.sound }));
    if (this.town) this.town.onTimeServed = (r) => this.adoptFreed(r, 'served');
    this.spect = safe('spectacles', () => new Spectacles(this.scene, this.camera, this.world, cfg, this.sound, { town: this.town, fx: this.gifts.fx }));
    const gcfg = { every: 8, enabled: true, voice: '', rate: 1.0, pitch: 1.2, ...(cfg.ai?.guest || {}) };
    this.guestCfg = gcfg;
    this.isGuestTurn = makeGuestPicker(gcfg);
    // the cousin's own voice exists only when the guest is switched on (default: off — exactly two voices)
    this.guestVoice = gcfg.enabled !== true ? null : safe('guest voice', () => { const g = new GusVoice(cfg, this.sound, this.narrator, { key: 'guest', voice: gcfg.voice, rate: gcfg.rate, pitch: gcfg.pitch, lang: /en[-_](JM|TT|BB)/i, avoid: [this.gk?.voice].filter(Boolean) }); g.init().catch(() => {}); return g; });
    this.townSting = new TownSting({ chance: cfg.sfx?.townStingChance ?? 0.35, cooldown: cfg.sfx?.townStingCooldown ?? 20 });
    this.lastTurnHussed = false;
    // thanks / the Rosa line wait for a CALM moment: no gate turn talking (between turns, or after the verdict)
    if (this.narrator) this.narrator.calm = () => { const T = this.current; return !T || T.cancelled || T.phase === 'verdict' || T.phase === 'walk'; };
    if (typeof window !== 'undefined') window.addEventListener('itt:focus', (e) => {
      // the card's unfocus arrives a tick late (setTimeout 0): it must not undo the game's own Gus close-up
      const t = e?.detail?.target || 'none';
      if (t === 'none' && this.camFocus === 'gus') return;
      this.camFocus = t;
    });
  }
  /**
   * The viewer's own voice for reading their comment: hash(username) → one of the available voices (natural / English
   * first, never Gus's or the cousin's while others exist) + a per-person pitch / speed. See voicepick.js.
   */
  viewerVoice(v) {
    const n = this.narrator; if (!n || !v) return {};
    try {
      const others = [this.gk?.voice, this.guestVoice].filter(Boolean);
      const pick = pickViewerVoice(v.name || v.id, n.voices(), {
        avoid: others.map((o) => o.voiceName()),
        keepAway: others.map((o) => ({ name: o.voiceName(), pitch: o.cfg.tts.pitch })),
        baseRate: Number(this.cfg.tts.rate ?? 1), basePitch: Number(this.cfg.tts.pitch ?? 1), spread: Number(this.cfg.tts.viewerSpread ?? 1),
      });
      // windows engine (no pitch in System.Speech): the pitch offset becomes a small playback shift of the WAV
      const wavShift = Math.round((1 + (pick.pitch - Number(this.cfg.tts.pitch ?? 1)) * 0.3) * 1000) / 1000;
      return { voiceName: pick.name, pitch: pick.pitch, rate: pick.rate, wavShift };
    } catch { return {}; }
  }
  /** Rose community goal (real Roses only, counted from real gift events; resets on reload) */
  goal(add = 0) {
    const G = this.cfg.hud?.goal || {}; if (!this.hud || G.enabled === false) return;
    this.goalRoses = (this.goalRoses || 0) + add;
    const target = Math.max(1, Number(G.target) || 100);
    this.hud.goal({ label: G.label || `${target} ROSES = TOWN PARTY`, coins: this.goalRoses % target || (this.goalRoses && this.goalRoses % target === 0 ? target : 0), target, icon: G.icon || 'rose' });
    if (add && this.goalRoses > 0 && this.goalRoses % target === 0) this.wait(1.2).then(() => this.startParty('the whole chat'));
  }
  /** RUSH pace: a long line or a big gift effect is playing → the short path (no zooms, nothing waits for voices) */
  quickTurn(T) { return !!(T.rush || this.gifts.running); }
  /** BRISK pace: a Rosa applicant (or Rosas waiting) — keeps every emphasis beat (message zoom, read-out, avatar zoom,
   *  passport) but with shorter holds, so a Rosa turn stays ~6-9 s and the line keeps moving */
  briskTurn(T) { return !this.quickTurn(T) && !!(T.v.skipAt || this.rosaJobs.length); }

  /**
   * Gus's answer for this turn: the verdict (Gus's / the rule's / the host's / VIP / Rosa), the outcome (accept, deny,
   * jail, K.O.) and his one "In this town…" line with the verdict at its end. Pure of timing, so it can run EARLY (as soon
   * as his reply arrives, while the visitor still walks up) and its WAV can be made before his turn.
   */
  composeGus(T, { gus, vip, judge, pick, ruleCtx, gc, rosa, quick, brisk }) {
    const { v } = T, V2 = this.cfg.verdicts || {};
    const useGus = judge === 'ai' && gus && (gus.verdict === 'accept' || gus.verdict === 'deny');
    if (!vip && !useGus && !pick && !T.decided) { pick = this.ruleFor(ruleCtx()); T.pick = pick; }
    let base;
    if (vip) base = 'vip';
    else if (T.override === 'accept' || T.override === 'deny') base = T.override;
    else if (useGus) base = gus.verdict;
    else base = pick && pick.check(v, ruleCtx()).pass ? 'accept' : 'deny';
    if (rosa && base === 'deny' && V2.rosaAlwaysIn !== false) base = 'accept';      // a Rosa buys a guaranteed welcome (config)
    // a RUDE comment was read in full (bad words beeped) — and now goes to the town jail (never for a host decision / VIP / Rosa)
    if (gc.rude && base === 'accept' && !T.override && !vip && !rosa) base = 'deny';
    let outcome = base === 'vip' ? 'accept' : pickOutcome({ base, censored: !!gc.rude, mood: gus?.mood, host: !!T.override, cfg: V2 });
    T.outcome = outcome;
    let guest = this.guestCfg?.enabled === true && !T.override && !vip && !quick && !brisk && this.isGuestTurn();
    T.guest = guest;
    // under load Gus's answer gets SHORTER (never the viewer's message)
    const words = this.gusWords(quick || this.narrator.queue.pending > 2);
    let answer;
    if (T.override) answer = inThisTown(base === 'accept' ? 'the host decides, and the host says YES!' : 'the host decides, and the host says NO!', { verdict: base, maxWords: words });
    else if (guest) answer = guestLine(outcome, { extra: this.guestCfg.lines });
    else if (vip || (rosa && (!useGus || gus.verdict !== 'accept'))) {
      // a VIP / Rosa: Gus answers their message (his reaction to it), and the line ends with a welcome
      const said2 = gus ? (gus.verdict === 'accept' && gus.reason ? gus.reason : gus.reaction) : '';
      answer = inThisTown(said2 || (vip ? `a gift like that is a golden ticket. Welcome, ${v.display}!` : 'a Rosa opens every door. Come on in!'), { verdict: 'accept', maxWords: words });
    }
    else answer = inThisTown(useGus ? (gus.reason || gus.reaction) : pick ? pick.text : (gus?.reaction || ''), { verdict: outcome === 'accept' ? 'accept' : 'deny', maxWords: words });
    // the verdict is PART of the answer ("In this town, we don't do that. Access denied!") — no separate call-out
    answer = withVerdict(answer, base === 'vip' ? 'vip' : outcome, { guest });
    return { gus, vip: !!vip, override: T.override, useGus, pick, base, outcome, guest, words, answer };
  }
  /**
   * What the reader says for `v` at the gate. The WHOLE comment (TikTok allows ~150 characters): shown and read in
   * full — "if someone says something weird, put the entire thing" — still through the safety filter (slurs / personal
   * info / links masked, rude ones go to jail; everyday swears stay as written unless tts.swearing is 'bleep'). NUMBER ONE RULE: the whole comment is shown and read, in rush mode
   * too; only masked words become stars / a beep. No comment: "<name> wants to get in!" (no "Ava says:": the name pill shows who)
   */
  /** config tts.swearing: 'allow' (default) = a viewer's comment keeps its everyday swears, on screen and read aloud */
  get swearsOk() { return this.cfg.tts?.swearing !== 'bleep'; }
  gateLine(v) {
    const said = this.saidBy(v);
    const gc = gateComment(said, { max: 300, maxSpeech: 300, allowSwears: this.swearsOk });
    const sayName = cleanForSpeech(v.display.replace(/[_.]+/g, ' '), 30) || 'this one';
    const speech = said && this.cfg.tts.readComments !== false ? gc.speech : '';
    // `spoken`: what the voice will REALLY say at the gate in the appeal flow ('' = nothing). Only this is made ahead:
    // "<name> wants to get in!" is a status line (tts.speak.status, off), and the laptop retest found 15 of 30 made
    // lines were never spoken (14 of them that one), each one holding up the one voice for the next real line.
    const readable = !!speech && speakOn(this.cfg, 'comments');
    const spoken = readable ? speech : (!said && speakOn(this.cfg, 'status') ? `${sayName} wants to get in!` : '');
    return { said, gc, sayName, speech, readable, spoken, sayLine: speech || `${sayName} wants to get in!` };
  }
  /** start making Gus's WAV now (server voices; once per line — the narrator caches the request) */
  prefetchGus(plan) {
    if (!plan || !speakOn(this.cfg, 'gus')) return;
    const gv0 = (plan.guest && this.guestVoice ? this.guestVoice : this.gk.voice) || this.narrator;
    try { gv0.prepare?.(cleanForSpeech(plan.answer, 220)); } catch (e) { /* prefetch is optional */ }
    this.prefetchNext();
  }
  /**
   * The NEXT person in line's comment is made while this turn plays — asked for right after Gus's line, so the server
   * voice (one line at a time) never makes Gus wait for it — and their turn then starts with the clip ready.
   * A no-op with browser voices (narrator.prepare only fetches for a server voice).
   */
  prefetchNext() {
    const n = this.queue[0];
    if (n) this.prefetchLine(n);
  }
  /** start making what viewer `v` will be quoted as saying at the gate (their comment, or "<name> wants to get in!") */
  prefetchLine(v) {
    if (!v || (this.cer && this.cfg.tts.viewerVoices === true)) return;
    try { const { spoken } = this.gateLine(v); if (spoken) this.narrator.prepare(spoken); } catch (e) { /* prefetch is optional */ }
  }

  async appealTurn(T, { a, said, gc, sayName, readable, spoken, judge, pick, askGus, ruleCtx, rush }) {
    const { v } = T, cer = this.cer, V2 = this.cfg.verdicts || {};
    const rosa = !!v.skipAt, quick = this.quickTurn(T), brisk = this.briskTurn(T);
    const id = T.cid = `t${++this.turnSeq}`;
    const role = v.role || (v.role = pickRole(said || v.display, v.name || v.display));
    T.role = role;
    this.updatePrompt();
    // (a 2-core PC: no spotlight cone and a small petal puff — their comment and Gus's line are being made right now)
    if (rosa && this.spect) {
      if (this.spect.lite?.()) this.spect.petalBurst(JUDGE.clone().add(V(0, 0.2, 0)), 8);
      else { this.spect.spotlight(JUDGE, 4, '#ff7ac8'); this.spect.petalBurst(JUDGE.clone().add(V(0, 0.2, 0)), 30); }
    }
    // ── 1. THE VIEWER SPEAKS. Camera: a two-shot favouring the viewer. The entry card types their comment while the
    //    reader voice reads it IN FULL ("Ava says: …"); the caption's name pill + words appear WITH the voice and the
    //    highlight follows the real audio (ceremony.say follow mode, audio.js onStart / onBoundary / onEnd). ──
    T.phase = 'speak'; this.broadcast(true);
    a.act('wave', { intensity: 0.7 });
    const shown = said ? gc.display : 'wants to get in!';
    const typed = cer.application({ id, name: v.display, avatarUrl: v.avatar, text: shown, role, kind: rosa ? 'rosa' : v.vip ? 'vip' : 'normal', typeSec: quick ? 1.1 : brisk ? 1.6 : undefined });
    const zoom = this.cfg.ceremony?.focusZoom !== false && !quick;
    if (zoom) cer.focusMessage(id);
    this.camFocus = 'viewer';
    // NUMBER ONE RULE: the comment is read and shown in FULL — in rush mode, with a gift effect playing, with a busy
    // queue (the thanks make way), after a host decision. Only words the safety filter masks become "beep" / "****";
    // a rude comment is read too (masked) and goes to jail AFTER it was read.
    // `readable` / `spoken` come from gateLine — the SAME line that was made ahead while they walked up
    const vv = readable && this.cfg.tts.viewerVoices === true ? this.viewerVoice(v) : null;
    const prefix = '';   // read only their words: "<name> says:" in front sounded weird (the caption's name pill shows who)
    const sayLine = prefix + (spoken || '');
    const voiced = !!sayLine && this.narrator.enabled;
    const long = shown.length > 70;
    const cap = cer.say({ who: 'viewer', name: v.display, avatarUrl: v.avatar, text: shown, rosa, hold: 0.4, follow: voiced,
      duration: voiced ? Narrator.duration(sayLine, vv?.rate ?? this.narrator.baseRate) : long ? Math.max(2.4, shown.length * 0.045) : undefined });
    const leadFrac = sayLine ? prefix.length / sayLine.length : 0;
    const voice = sayLine ? this.narrator.say(sayLine, { prio: 'comment', group: id, ...(vv || {}),
      onStart: (i) => cap.begin?.(i.duration, i.duration * leadFrac),
      onBoundary: (b) => { const f = (b.charIndex - prefix.length) / Math.max(1, b.length - prefix.length); if (f >= 0) cap.at?.(f); },
      onEnd: () => cap.finish?.() }) : Promise.resolve();
    T.voiceP = voice;
    // (a generous safety net only: a stuck voice can never hang the stream)
    await Promise.race([Promise.all([typed, cap, voice]), this.wait(Narrator.duration(sayLine || shown) * 2.5 + 20)]);
    a.act('idle');
    if (zoom) cer.unfocus(id);
    if (T.cancelled) return this.endTurn(T, 'skip');

    // ── 2. A BEAT, THEN GUS. Nobody talks for ~0.5 s while the camera slides to Gus (he thinks); now and then the
    //    "in this town" sting plays in that pause; Gus answers in a close shot: ALWAYS "In this town…", the verdict at
    //    the end of the same line. Rose, Rosa and VIP senders get their answer too. ──
    let gus = null;
    const vip = v.vip || T.override === 'vip' || T.vipNow;
    T.phase = 'think'; this.broadcast(true);
    this.camFocus = 'gus';
    const beat = this.wait(0.5);
    // Gus "thinks" during the beat; his line is built (and its WAV prefetched) as soon as his answer is there, so the
    // fetch runs DURING the silent beat instead of after it
    const thinkP = T.decided ? Promise.resolve() : this.gk.think(askGus(), T, 0.5);
    await Promise.race([askGus(), thinkP]);
    gus = await Promise.race([askGus(), Promise.resolve(null)]);
    if (T.cancelled) return this.endTurn(T, 'skip');
    const overrideAtBuild = T.override;
    // Gus's whole line (verdict included) was usually worked out — and its WAV requested — while the visitor walked up
    // (see nextAtGate: planGus); it is only rebuilt when something changed since (host decision, a VIP gift, a late reply)
    let plan = T.gusPlan;
    if (!plan || plan.override !== T.override || plan.vip !== !!vip || plan.gus !== gus) plan = T.gusPlan = this.composeGus(T, { gus, vip, judge, pick, ruleCtx, gc, rosa, quick, brisk });
    const { useGus, base: base0, outcome: outcome0, guest: guest0, words, answer: answer0 } = plan;
    let base = base0, outcome = outcome0, guest = guest0, answer = answer0;
    pick = plan.pick;
    T.outcome = outcome; T.guest = guest;
    // PREFETCH: Gus's line is known, so its WAV (the neural voice / ?narrator=windows) is made while the comment is read
    // and during the silent beat, not after it — Gus starts on time and his caption starts with his voice
    this.prefetchGus(plan);
    await thinkP; await beat;
    this.ui.hideGk();
    if (T.cancelled) return this.endTurn(T, 'skip');
    // the host pressed Accept / Deny during the beat: Gus says the host's decision instead
    if (!vip && T.override !== overrideAtBuild && (T.override === 'accept' || T.override === 'deny')) {
      base = T.override; guest = false; T.guest = false;
      outcome = pickOutcome({ base, censored: !!gc.rude, mood: gus?.mood, host: true, cfg: V2 }); T.outcome = outcome;
      answer = withVerdict(inThisTown(base === 'accept' ? 'the host decides, and the host says YES!' : 'the host decides, and the host says NO!', { verdict: base, maxWords: words }), outcome, { guest: false });
    }
    T.ruleText = answer;
    {
      T.phase = 'react'; T.gus = gus ? { mood: gus.mood, engine: gus.engine } : null; this.broadcast(true);
      if (guest) this.guestSwap(true);
      // the "in this town" sting, in the pause before Gus speaks (stings.js: chance + 20 s cooldown; never while a
      // gift effect or a thank-you line plays, never over a voice); Gus's voice starts 120 ms after it ends
      const q = this.narrator.queue;
      const thanksNow = (q.current && q.current.prio === 0) || q.items.some((x) => x.prio === 0);
      const giftNow = !!(this.gifts.running || this.gifts.small > 0 || this.sound.inMoment?.());
      if (this.townSting?.decide({ gift: giftNow, thanks: thanksNow, speaking: q.isBusy || this.sound.speaking })) {
        await Promise.race([this.sound.playTownSting(), this.wait(1.6)]);
        await this.wait(STING_TO_VOICE);
      }
      if (gus && !guest) this.gk.playMood(gus.mood, gus.doubleTake);
      const who = guest ? 'guest' : 'gus';
      // guest lines: the cousin's own voice only when switched on (ai.guest.enabled), else Gus's
      const gv = (guest && this.guestVoice ? this.guestVoice : this.gk.voice) || this.narrator;
      const gline = cleanForSpeech(answer, 220);
      const talk = speakOn(this.cfg, 'gus') && gv.enabled !== false && this.narrator.enabled;
      const gcap = cer.say({ who, name: guest ? GUEST_NAME : 'Gus', text: answer, hold: 0.5, follow: talk,
        duration: talk ? Narrator.duration(gline, gv.baseRate ?? 1) : undefined });
      const gusSaid = speakOn(this.cfg, 'gus') ? gv.say(gline, { prio: 'reply', group: id,
        onStart: (i) => gcap.begin?.(i.duration), onBoundary: (b) => gcap.at?.(b.charIndex / Math.max(1, b.length)), onEnd: () => gcap.finish?.() }) : Promise.resolve();
      await Promise.race([Promise.all([gcap, gusSaid]), this.wait(Narrator.duration(gline) * 2.5 + 12)]);
    }
    if (T.cancelled) { this.guestSwap(false); return this.endTurn(T, 'skip'); }
    if (T.override === 'accept' || T.override === 'deny') T.outcome = T.override === 'accept' ? 'accept' : 'deny';

    // ── 3. A SHORT BEAT, THEN THE VERDICT: the stamp right after Gus finished (never on his voice); now and then ONE
    //    short huss after the verdict line (sfx.hussChance, never two turns in a row) ──
    await this.wait(quick ? 0.2 : 0.35);
    T.verdictShown = true; T.phase = 'verdict'; this.broadcast(true);
    const out = T.outcome, kind = base === 'vip' ? 'vip' : STAMP_FOR[out];
    this.camFocus = out === 'accept' && !quick ? 'avatar' : 'gate';
    if (out === 'accept' && !quick) cer.focusAvatar(id);
    this.sound.moment?.('verdict', 1.6); this.sound.stamp();
    cer.stamp(id, kind);
    this.town?.stamp3d(kind, { gatekeeper: this.gifts.guard, strength: 0.9 }).catch(() => {});
    this.town?.gateFanfare(out === 'accept' ? (base === 'vip' ? 'vip' : rosa ? 'rosa' : 'accept') : out === 'ko' ? 'ko' : out === 'jail' ? 'jail' : 'deny');
    const hussNow = rollHuss({ chance: this.cfg.sfx?.hussChance ?? 0.1, lastTurnHussed: this.lastTurnHussed });
    this.lastTurnHussed = false;
    if (hussNow) this.wait(0.75).then(() => { if (this.sound.huss?.()) { this.lastTurnHussed = true; this.ui.hussWords(); if (T.actor && !T.actor.dead) T.actor.expr = 'huss'; } });
    // a separate "ACCEPTED as …!" call-out only with config tts.speak.verdict (Gus's answer already says it)
    if (speakOn(this.cfg, 'verdict')) {
      const vline = verdictLine(base === 'vip' ? 'vip' : out, { name: sayName, role, guest });
      (guest && this.guestVoice ? this.guestVoice : this.narrator).say(vline, { prio: 'verdict', group: id });
    }
    await this.wait(quick ? 0.6 : brisk ? 0.85 : 0.95);
    this.guestSwap(false);
    try {
      if (out === 'accept') await this.appealAccept(T, { vip: base === 'vip', quick, brisk, id, role });
      else if (out === 'jail') await this.appealJail(T, { id, role });
      else if (out === 'ko') await this.appealKo(T, { id });
      else await this.appealDeny(T, { id, mood: gus?.mood || '' });
    } catch (e) { console.error('[overlay] verdict animation failed', e); if (T.actor && !T.actor.dead && v.state === 'gate') { v.state = 'denied'; this.removeActor(v); } }
    return this.endTurn(T, out === 'accept' ? 'accepted' : 'denied');
  }

  /** Gus's answer length: one short punchy "In this town, …" line (config ai.maxWords, default 12) */
  gusWords(short = false) { const n = Math.max(6, Math.min(18, Number(this.cfg.ai?.maxWords) || 12)); return short ? Math.max(6, Math.round(n * 0.7)) : n; }

  /** the guest gatekeeper pops in: Gus swaps his blue cap for the cousin's green-gold one (and back) */
  guestSwap(on) {
    const g = this.gifts.guard, base = this.gifts.guardSpec; if (!g || !base) return;
    if (on === !!this._guestOn) return;
    this._guestOn = on;
    try {
      if (on) {
        g.rebuild({ ...base, capColor: '#1f9a4a', beanieColor: base.beanieColor ? '#1f9a4a' : undefined, print: null, top: { ...base.top, color: '#1f9a4a', accent: '#ffd23f' }, accessories: [...(base.accessories || []), 'sunglasses'] });
        this.gifts.screen.pop(this.gifts.headPos(g, 0.9), `🌴 ${GUEST_NAME.toUpperCase()}!`, { color: '#ffd23f', stroke: '#14532d', size: 64, dur: 1.6, rot: -5 });
        this.sound.chime?.();
      } else g.rebuild(base);
    } catch (e) { console.warn('[overlay] guest swap', e); }
  }

  async appealAccept(T, { vip, quick, brisk = false, id, role }) {
    const { v, actor: a } = T, cer = this.cer, fx = this.cfg.graphics.fxScale ?? 1;
    this.world.setDoor(1);
    const n = Math.round((vip ? 420 : 260) * fx);
    this.burst(V(-1.3, 6.6, GATE_Z + 0.7), n / 2, [0.25, 0.35, 0.5], { speed: 3.2, spread: 1.4, life: 3.4 });
    this.burst(V(1.3, 6.6, GATE_Z + 0.7), n / 2, [-0.25, 0.35, 0.5], { speed: 3.2, spread: 1.4, life: 3.4 });
    this.gk.cheer(); this.crowd('cheer', 3);
    const pp = cer.passport({ id, name: v.display, avatarUrl: v.avatar, role, citizenNo: this.citizens.length + 1, vip: vip || !!v.skipAt, hold: quick ? 0.6 : brisk ? 1.2 : undefined });
    // a weird welcome now and then (conga, red carpet, confetti cannon…) — never the same twice in a row
    const gagChance = Number(this.cfg.spectacles?.gagChance ?? 0.35);
    if (!quick && !brisk && this.spect && Math.random() < gagChance) {
      // the gag plays quietly (the turn's one rare huss came after the verdict line)
      this.sound.moment?.('gag', 6);
      await this.spect.verdictGag('accept', { actor: a, gatekeeper: this.gifts.guard, key: v.id, name: v.display, role });
      this.sound.endMoment?.('gag');
    }
    else {
      const crown = vip || this.crowned(v);
      const entry = this.emoteOn('entry') ? (crown ? randomEmote('vip') : randomEmote('hype')) : null;
      if (entry) playEmote(a, entry, { vip: crown, keepCrown: crown, sfx: entry !== 'huss' });
      else { a.expr = 'laugh'; a.act('dance', { speed: 1.2 }); }
      a.expr = 'laugh';
      await this.wait(quick ? 0.6 : brisk ? 0.9 : 1.3);
    }
    await Promise.race([pp, this.wait(quick ? 1.2 : brisk ? 2.0 : 3.2)]);
    this.camFocus = 'none';
    await this.walkIn(v, a);
    this.town?.addCitizenSign(a, role);
    setTimeout(() => this.world.setDoor(0), 700);
  }
  async appealDeny(T, { id, mood }) {
    const { v, actor: a } = T;
    this.cer.denied({ id });
    this.crowd('pointLaugh', 2.5);
    a.expr = 'shocked'; a.act('surprised');
    v.state = 'denied'; v.deniedAt = Date.now();
    let gone = false;
    const gagChance = Number(this.cfg.spectacles?.gagChance ?? 0.35);
    if (this.spect && Math.random() < gagChance) {
      const r = await this.spect.verdictGag('deny', { actor: a, gatekeeper: this.gifts.guard, mood, key: v.id, name: v.display });
      gone = !!(r && r.exited);
    }
    // the denied are SHOT OUT by a machine: a giant spring pad / a cartoon cannon throws them over the wall
    if (!gone) { if (this.town) await this.town.trampoline(a); else await this.bounceOut(v, a); }
    this.removeActor(v);
  }
  async appealJail(T, { id, role }) {
    const { v, actor: a } = T;
    this.cer.jailed({ id });
    v.state = 'jailed'; v.deniedAt = Date.now();
    this.narrator.announce('jail', pickOne(['Keep it nice, chat!', 'The town keeps it clean!']), { prio: 'thanks' });
    if (!this.town) { await this.bounceOut(v, a); return; }
    let done = false;
    if (this.spect && Math.random() < Number(this.cfg.spectacles?.gagChance ?? 0.35)) {
      const r = await this.spect.verdictGag('jail', { actor: a, key: v.id, name: v.display, role });
      if (r && r.jailed) { this.removeActor(v); done = true; }
    }
    if (!done) {
      // the giant net scoops them into the jail at the back; the town adopts the actor (we drop it WITHOUT disposing)
      this.actors.delete(v.id); this.ui.untag(a);
      await this.town.jail({ key: v.id, name: v.display, role, actor: a });
    }
    this.updateStats();
  }
  async appealKo(T, { id }) {
    const { v, actor: a } = T;
    this.cer.ko({ id });
    v.state = 'denied'; v.deniedAt = Date.now();
    this.crowd('pointLaugh', 2);
    if (this.town) await this.town.ko(a); else await this.bounceOut(v, a);
    this.removeActor(v);
  }
  /** someone the town hands back (bailed out, jailbreak, time served): they become a citizen */
  adoptFreed(rec, how = 'citizen') {
    if (!rec || !rec.actor) return;
    const v = this.viewers.get(String(rec.key)), a = rec.actor;
    if (!v || a.dead) { if (!a.dead) a.dispose(); return; }
    if (how === 'bail') return a;          // the Rosa flow takes them to the front of the line
    a.viewerId = v.id; this.actors.set(v.id, a); this.ui.tag(a, v.display, 'citizen');
    v.state = 'citizen'; if (!this.citizens.includes(v)) this.citizens.push(v);
    const slot = this.allocCitizenSlot(v);
    this.hopTo(a, slot.pos.clone(), 0.9, 3.2).then(() => { if (!a.dead) { a.faceYaw(0); a.act('cheer'); } });
    this.town?.addCitizenSign(a, rec.role || v.role || 'Citizen');
    this.trimCitizens(); this.updateStats();
    return a;
  }

  // ═══════════════════════════════════════ gifts: Rose +1, Rosa skips the queue, party, jailbreak ════════════════
  giftMention(job) {
    const v = job.v; if (!v || !this.hud) return;
    this.hud.mention({ name: v.display, avatarUrl: v.avatar, gift: job.gift, count: job.count });
  }
  /** a gift skips the !join and the re-join cooldown (but never pulls someone off the gate / out of jail / town) */
  ensureInLine(v) {
    // joined through a gift: they wait in line until they have written something (nextAtGate), then the gate reads it
    if (v.state === 'none' || v.state === 'denied') { v.state = 'none'; v.deniedAt = 0; v.viaGift = true; this.join(v); }
    return v.state === 'queue';
  }
  async giftSkipAhead(job) {
    const v = job.v; if (!v) return;
    const per = Math.max(0, Number(this.cfg.gifts.roseSteps ?? 1));
    const steps = Math.max(1, Math.round(per * (job.count || 1)));
    const isRose = /^roses?$/i.test(String(job.gift || '').trim());
    if (!job.host && isRose) this.goal(job.count || 1);
    const inLine = this.ensureInLine(v);
    let moved = { from: -1, to: -1 };
    if (inLine) { moved = roseBump(this.queue, v, steps); this.layoutQueue(); this.updatePrompt(); this.broadcast(true); }
    // the bottom note ("🌹 Ava sent a Rose · +1") was shown when the gift arrived (gifts.js onGift); here: the 3D hop
    const a = this.actors.get(v.id);
    if (a && !a.dead && v.state === 'queue') {
      if (!a.motion && !a.path) a.hop(0.45, 0.4);
      this.ui.flashTag(a, 2.5, true);
    }
    // (the spoken "Thank you for the gift, <name>!" comes from gifts.js onGift — merged, calm moments only)
    await this.wait(0.2);
  }
  giftSkipLine(job) {
    if (!job.v) return;
    const v = job.v;
    // THE MOMENT IT ARRIVES (not when the Rosa lane gets to it). The "SKIPPED THE LINE!" sign in the middle of the
    // screen already came from gifts.js onGift (hud.giftPop, every gift); only with hud.giftPop off (or a HOST test,
    // which skips onGift) does the older Rosa-only pill show here. The reader's cut-in "Ava! Skipped the line!" only
    // when tts.speak.rosa is on (off by default: a gift never talks over the comment or Gus)
    if (v.state !== 'citizen' && v.state !== 'gate') {
      if (this.hud && (job.host || this.hud.H?.giftPop === false)) this.hud.rosaCallout?.({ name: v.display, avatarUrl: v.avatar, img: job.thanks?.img || null, fast: this.rosaJobs.length >= 1 });
      if (!job.host) this.narrator.cutIn?.('rosa', `${cleanForSpeech(v.display, 24)}! Skipped the line!`)?.catch?.(() => { /* a voice problem never stops the Rosa */ });
    }
    // their comment is made NOW (they will be next at the gate): the normal "next in line" prefetch ran before the Rosa
    // put them in front, so without this their comment started 6-25 s after their card on the laptop
    if (!job.host && v.state !== 'citizen' && v.state !== 'gate') this.prefetchLine(v);
    this.rosaJobs.push(job);
    if (!this.rosaBusy) this.runRosas().catch((e) => { console.error('[overlay] rosa failed', e); this.rosaBusy = false; });
  }
  /** Rosas one after another (arrival order): SKIPPED THE QUEUE banner → "is coming in!" arrival → front of the line */
  async runRosas() {
    this.rosaBusy = true;
    try {
      while (this.rosaJobs.length) {
        const job = this.rosaJobs.shift(), v = job.v, fast = this.rosaJobs.length >= 1 || this.queue.length > (this.cfg.timings.rushAt || 6);
        const nm = cleanForSpeech(v.display, 24);
        // in jail? the Rosa bails them out first
        if (v.state === 'jailed' && this.town && this.town.isJailed(v.id)) {
          const rec = await this.town.bail(v.id);
          if (rec && rec.actor) { rec.actor.viewerId = v.id; this.actors.set(v.id, rec.actor); this.ui.tag(rec.actor, v.display, ''); }
          v.state = 'none'; this.updateStats();
        }
        if (job.vipEntry) { await this.vipArrival(job, v, nm, fast); continue; }
        if (v.state === 'citizen' || v.state === 'gate') {      // already in / at the gate: a big thank-you instead
          continue;          // (the bottom note already thanked them)
        }
        this.ensureInLine(v);
        const idx = rosaFront(this.queue, v);
        v.onStage = true;
        let a = this.actors.get(v.id);
        if (!a) a = this.spawnActor(v, RUN_IN.clone(), -2.2);
        this.ui.tagRank(a, 0); this.ui.flashTag(a, 6, true);
        this.layoutQueue(); this.updatePrompt(); this.updateStats(); this.broadcast(true);
        // (the callout pill and the reader's "Ava! Skipped the line!" cut-in already came the moment the gift arrived:
        // giftSkipLine)
        // ONE sound for the Rosa moment (a soft harp; waits for any voice); the arrival's thuds and whooshes stay quiet
        this.sound.moment?.('rosa', fast ? 2.5 : 4, () => this.gifts.sfx?.harp?.());
        await this.wait(fast ? 0.6 : 1.0);      // a beat for the pill before they fly in
        const to = this.slots[Math.min(idx, this.slots.length - 1)].clone();
        const arrive = this.spect && !a.dead ? this.spect.rosaArrival(a, { name: v.display, to, line: this.queue.filter((q) => q !== v).map((q) => this.actors.get(q.id)).filter(Boolean), fast }) : Promise.resolve();
        if (this.hud) this.hud.comingIn({ name: v.display, avatarUrl: v.avatar });
        await Promise.race([arrive, this.wait(4)]);
        v.onStage = false;
        if (!a.dead) { a.slotTarget = null; a.pos.copy(to); }
        this.layoutQueue(); this.updatePrompt();
        if (!this.current) this.nextCallAt = Math.min(this.nextCallAt, this.clock + 0.4);
      }
    } finally { this.rosaBusy = false; }
  }
  /**
   * 50-99 coins: VIP ENTRY. A red carpet rolls out, the sender struts down it to the FRONT of the line (ahead of the
   * Rosas) in a spotlight while the crowd cheers. Their turn is then a guaranteed ACCEPTED with the gold
   * VIP TOWN PASSPORT (appealTurn: v.vip → base 'vip'). Runs in the Rosa lane, so arrivals never overlap.
   */
  giftVipEntry(job) {
    if (!job.v) return;
    this.rosaJobs.push({ ...job, vipEntry: true });
    if (!this.rosaBusy) this.runRosas().catch((e) => { console.error('[overlay] vip entry failed', e); this.rosaBusy = false; });
  }
  async vipArrival(job, v, nm, fast) {
    if (v.state === 'citizen' || v.state === 'gate') {       // already in / at the gate: the VIP pass upgrades them
      this.makeVip(v);
      return;
    }
    this.ensureInLine(v);
    if (v.state !== 'queue') return;
    this.makeVip(v);                                            // gold outfit + the front of the line
    v.onStage = true;
    let a = this.actors.get(v.id);
    if (!a) a = this.spawnActor(v, RUN_IN.clone(), -2.2);
    this.ui.tagRank(a, 0); this.ui.tagClass(a, 'vip'); this.ui.flashTag(a, 6, true);
    this.layoutQueue(); this.updatePrompt(); this.updateStats(); this.broadcast(true);
    const to = this.slots[0].clone(), from = a.pos.clone();
    const head = this.gifts.screen.headline('VIP ENTRY ⭐', job.host ? 'host test' : `make way for ${v.display}!`, { cls: 'gold', top: 560 });
    this.narrator.announce('banners', job.host ? 'VIP coming through!' : `VIP coming through! Make way for ${nm}!`, { prio: 'reply' });
    // ONE sound for the VIP moment: the fanfare (the carpet whirr and the crowd cheer stay quiet)
    this.sound.moment?.('vip', fast ? 3 : 5.5, () => this.sound.fanfare());
    // the red carpet: rolls out from the front of the line towards them
    const carpet = makeCarpet(), len = Math.max(0.8, from.distanceTo(to) + 0.6);
    carpet.position.set(to.x, 0.012, to.z); carpet.rotation.y = Math.atan2(from.x - to.x, from.z - to.z); carpet.scale.set(1.2, 1, 0.001);
    this.scene.add(carpet);
    this.gifts.sfx?.whirr?.(0.5);
    await this.gifts.tween(fast ? 0.35 : 0.6, (u) => { carpet.scale.z = Math.max(0.001, (1 - Math.pow(1 - u, 3)) * len); });
    this.spect?.spotlight(to, fast ? 3 : 5.5, '#ffd23f');
    this.crowd('cheer', fast ? 2 : 3.5);
    if (!a.dead) {
      a.lookCam = false; a.expr = 'grin';
      await Promise.race([a.walkTo([to], { speed: fast ? 2.4 : 1.5, face: Math.atan2(JUDGE.x - to.x, JUDGE.z - to.z) }), this.wait(fast ? 3 : 5)]);
      a.act('wave', { intensity: 1 }); a.lookCam = true;
      this.spect?.confetti(to.clone().add(V(0, 2.2, 0)), V(0, 1, 0.2), fast ? 30 : 60);
    }
    await this.wait(fast ? 0.5 : 1.2);
    head.out();
    v.onStage = false;
    if (!a.dead) { a.slotTarget = null; a.pos.copy(to); a.act('idle'); }
    this.gifts.tween(0.4, (u) => { carpet.scale.z = Math.max(0.001, len * (1 - u)); }).then(() => carpet.userData.dispose());
    this.layoutQueue(); this.updatePrompt();
    if (!this.current) this.nextCallAt = Math.min(this.nextCallAt, this.clock + 0.4);
  }
  async giftDanceParty(job) {
    const sec = Math.max(3, Number(this.cfg.gifts.danceSeconds ?? 6));
    const was = this.cfg.gifts.partySeconds; this.cfg.gifts.partySeconds = sec;
    this.startParty(job.host ? 'the HOST' : job.name);
    this.cfg.gifts.partySeconds = was;
    try { this.town?.celebrate(1); this.town?.gateFanfare('party', sec); } catch { /* optional */ }
    this.narrator.announce('banners', job.host ? 'Dance party!' : `${cleanForSpeech(job.name, 24)} started a dance party!`, { prio: 'reply' });
    await this.wait(1);
  }
  async giftJailbreak(job) {
    const v = job.v;
    this.narrator.announce('banners', job.host ? 'Jailbreak!' : `JAILBREAK! ${cleanForSpeech(job.name, 24)} brought the shades!`, { prio: 'reply' });
    // ONE sound for the jailbreak: the jail's alarm stays quiet, a single ta-da as the doors fly
    this.sound.moment?.('jailbreak', 7, () => this.gifts.sfx?.tada?.());
    const head = this.gifts.screen.headline('JAILBREAK! 😎', job.host ? 'host test' : `${job.name} brought the shades`, { cls: 'gold', top: 760 });
    try {
      if (this.town) {
        const freed = await Promise.race([this.town.jailbreak({ actors: [this.gifts.guard, ...this.citizenActors().slice(0, 14)], shadesSeconds: 6 }), this.wait(8).then(() => [])]);
        for (const f of freed || []) this.adoptFreed(f, 'citizen');
      }
      if (v && !job.host && v.state !== 'citizen' && v.state !== 'jailed') this.makeVip(v);
      this.updateStats();
      await this.wait(1.2);
    } finally { head.out(); }
  }

  /** VIP pass (a real gift): straight in, no rule */
  async vipIn(T, sayName) {
    const { v } = T;
    T.phase = 'verdict'; T.verdictShown = true;
    this.gk.done();
    this.ui.showRule(`${v.display} has a VIP PASS!`, '★ VIP ★');
    this.ui.showWhy('vip', v.lastGift ? `Thank you for the ${v.lastGift}! 🎁` : 'Thank you for the gift! 🎁');
    // gifts override the vibe check; Gus's gift line comes after the ACCEPTED stamp has cleared
    if (v.lastGift && this.cfg.ai?.giftLines) this.wait(1.8).then(() => { if (this.current === T) this.gk.giftLine(v, v.lastGift, 'vip'); });
    const partnerDone = T.partner ? this.partnerVerdict(T, true) : null;   // a VIP's partner tags along (lucky!)
    await this.accepted(T, { vip: true, sayName });
    if (partnerDone) await Promise.race([partnerDone, this.wait(4)]);
    return this.endTurn(T, 'accepted');
  }

  async accepted(T, { vip = false, sayName }) {
    const { v, actor: a } = T;
    const rush = !!T.rush, fx = this.cfg.graphics.fxScale ?? 1;
    this.ui.hideBubble();
    this.ui.stamp(vip ? 'vip' : 'ok', vip ? 'VIP!' : 'ACCEPTED');
    this.wait(rush ? 2.0 : 2.8).then(() => this.ui.stampOut());
    this.sound.stamp(); this.sound.moment?.('verdict', 1.6);
    this.world.setDoor(1);
    // confetti RAINS from above the arch (twice the old count), plus side cannons for VIPs
    const n = Math.round((vip ? 520 : 340) * fx);
    this.burst(V(-1.3, 6.6, GATE_Z + 0.7), n / 2, [0.25, 0.35, 0.5], { speed: 3.2, spread: 1.4, life: 3.6 });
    this.burst(V(1.3, 6.6, GATE_Z + 0.7), n / 2, [-0.25, 0.35, 0.5], { speed: 3.2, spread: 1.4, life: 3.6 });
    if (vip) { this.burst(V(-2.2, 5.8, GATE_Z + 0.6), 120 * fx, [0.4, 1, 0.3]); this.burst(V(2.2, 5.8, GATE_Z + 0.6), 120 * fx, [-0.4, 1, 0.3]); }
    // Gus is happy for them: a salute / thumbs-up (unless a gift effect is using him)
    this.gk.cheer();
    // entry emote: a random hype emote (VIPs get a VIP one with crown + sparkle trail); walking off blends it out
    const crown = vip || this.crowned(v);
    const entry = this.emoteOn('entry') ? (crown ? randomEmote('vip') : randomEmote('hype')) : null;
    if (entry) playEmote(a, entry, { vip: crown, keepCrown: crown, sfx: entry !== 'huss' });
    else { a.expr = 'laugh'; a.act(Math.random() < 0.5 ? 'dance' : 'dance2', { speed: 1.2 }); }
    this.crowd('cheer', 3);
    await this.wait(0.55);
    a.expr = 'laugh';
    this.narrator.announce('verdict', rush ? (vip ? 'VIP!' : 'Accepted!') : vip ? `VIP! Welcome to town, ${sayName}!` : `Accepted! Welcome to town, ${sayName}!`);
    await this.wait(rush ? 0.7 : 1.1);
    if (!entry) { a.twirl(0.8); a.expr = 'laugh'; }
    await this.wait(rush ? 0.6 : 1.4);
    // walk through the gate into the square
    this.ui.hideRule();
    await this.walkIn(v, a);
    setTimeout(() => this.world.setDoor(0), 700);
    this.sound.thud();
  }
  /** through the gate to a citizen spot (main visitor or a pair turn's partner) */
  async walkIn(v, a) {
    a.lookCam = false; a.expr = 'smile';
    const slot = this.allocCitizenSlot(v);
    await Promise.race([a.walkTo([V(0, 0, GATE_Z + 0.3), INSIDE], { speed: 1.9 }), this.wait(5)]);
    v.state = 'citizen'; this.citizens.push(v);
    this.ui.tagClass(a, v.vip ? 'citizen vip' : 'citizen');
    this.ui.flashTag(a, 3);                     // their tag shows for a moment as they join the crowd
    this.trimCitizens();
    a.walkTo([slot.pos], { speed: 1.6, face: 0 }).then((ok) => { if (ok) a.act(this.partyOn ? 'dance' : 'idle'); });
  }

  async denied(T, { sayName }) {
    const { v, actor: a } = T;
    const rush = !!T.rush;
    this.ui.hideBubble();
    this.ui.stamp('no', 'DENIED');
    this.wait(rush ? 1.8 : 2.4).then(() => this.ui.stampOut());
    this.sound.stamp(); this.sound.moment?.('verdict', 1.6);
    // denied: a sad / angry emote that keeps going while they are bounced out of town (mobile = survives the catapult)
    const sad = this.emoteOn('denied') ? randomEmote('sad') : null;
    if (sad) playEmote(a, sad, { loops: 3, mobile: true, intensity: 1 });
    else { a.expr = 'shocked'; a.act('surprised'); }
    this.crowd('pointLaugh', 2.5);
    this.narrator.announce('verdict', rush ? 'Denied!' : pickOne([`Denied! Bye bye, ${sayName}!`, `Denied! Off you go, ${sayName}!`, `Not today, ${sayName}!`]));
    await this.wait(rush ? 0.9 : sad ? 1.5 : 1.1);
    this.ui.hideRule();
    await this.bounceOut(v, a);
  }
  async bounceOut(v, a) {
    a.expr = 'terrified'; a.lookCam = false;
    this.sound.boing(); this.sound.whoosh();
    const side = Math.random() < 0.5 ? -1 : 1;
    await a.catapult(V(side * 10, 0, 3 + Math.random() * 3), { height: 6.5, dur: 1.55 });
    this.sound.thud();
    v.state = 'denied'; v.deniedAt = Date.now();
    this.removeActor(v);
  }
  /** a pair turn's second visitor: ✔ IN / ✘ OUT over their head, then the same walk-in / catapult, no extra stamp */
  async partnerVerdict(T, pass) {
    const p = T.partner, pa = T.partnerActor;
    if (!p || !pa || pa.dead) return;
    this.gifts.screen.pop(pa.headWorld(new THREE.Vector3(), 0.6), pass ? '✔ IN!' : '✘ OUT!', { color: pass ? '#5bf06a' : '#ff5a4a', size: 80, dur: 1.6, rot: pass ? -6 : 6 });
    if (pass) {
      playEmote(pa, this.crowned(p) ? randomEmote('vip') : randomEmote('hype'), { vip: this.crowned(p), keepCrown: this.crowned(p), sfx: false });
      await this.wait(1.6);
      await this.walkIn(p, pa);
    } else {
      playEmote(pa, randomEmote('sad'), { loops: 3, mobile: true, intensity: 1, sfx: false });
      await this.wait(1.2);
      await this.bounceOut(p, pa);
    }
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
    // a pair turn's partner who was never judged (host skip / gift step-aside) goes back to the front of the line
    if (T.partner && T.partner.state === 'gate') {
      const p = T.partner; p.state = 'queue'; this.queue.unshift(p);
      const pa = this.actors.get(p.id); if (pa) { pa.slotTarget = null; this.ui.tag(pa, p.display, p.vip ? 'vip' : ''); }
      this.layoutQueue();
    }
    if (this.tonight && this.tonight.left <= 0 && T.pick === this.tonight.pick) { this.tonight = null; this.showTonight(); }
    if (this.queue.length + 1 <= this.cfg.timings.rushAt) this.ui.chip('rush', null);
    if (this.cer && T.cid) { const id = T.cid; this.cer.unfocus(id); this.wait(how === 'skip' ? 0 : 0.6).then(() => { this.cer.clear(id); }); this.cer.clearSay(); }
    this.camFocus = 'none'; if (T.v) T.v.skipAt = 0;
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
    // a gift's party: the bottom note says who started it (no big banner, cfg.hud.giftHeadlines brings it back)
    const giftParty = byName && byName !== 'the whole chat' && byName !== 'the HOST';
    if (!giftParty || this.cfg.hud?.giftHeadlines === true || !this.hud) this.ui.banner('party', '🎉 TOWN PARTY! 🎉', byName ? `${byName} started the party!` : 'everybody dance!', { dur: 3.4 });
    // ONE sound for the party: the beat (everything else stays quiet while it starts)
    if (!was && !this.sound.inMoment?.()) this.sound.moment?.('party', Math.min(dur, 6), () => this.sound.partyBeat(dur));
    this.world.setParty(true);
    this.nextPartyBurst = this.clock;
  }

  // ── confetti (src/props.js makeConfetti, driven by the game clock) ──
  burst(origin, count = 160, dir = [0, 1, 0.35], { speed = 7, spread = 0.9, life = 3.2 } = {}) {
    count *= this.cfg.graphics?.fxScale || 1;            // the "low" graphics preset throws less confetti
    // capped: at most 6 confetti clouds alive and ≤ 420 pieces each (gift effects still look big, a spam never piles up)
    if (this.confetti.length >= 6) { const old = this.confetti.shift(); old.c.root.removeFromParent(); old.c.mesh.geometry.dispose(); old.c.mesh.material.dispose(); }
    count = Math.min(count, 420);
    const c = makeConfetti({ count: Math.max(8, Math.round(count)), t0: this.clock, origin: origin.toArray(), dir, speed, spread, size: 3.2, life, seed: Math.floor(Math.random() * 1e6) });
    this.scene.add(c.root); this.confetti.push({ c, end: this.clock + life + 1.3 });
  }

  // ═══════════════════════════════════════ per frame ═════════════════════════════════════════════════════════════
  update(dt) {
    dt *= this.gifts.timeScale;          // slow-mo during a nuke impact (1 otherwise)
    this.clock += dt;
    // timers
    if (this.waits && this.waits.length) {
      // in place (no new array per frame): resolved waits are compacted out
      const W = this.waits; let n = 0;
      for (let i = 0; i < W.length; i++) {
        const w = W[i];
        if (this.clock >= w.until || (w.T && (w.T.decided || w.T.cancelled))) w.resolve(); else W[n++] = w;
      }
      W.length = n;
    }
    // call the next person
    try { this.town?.update(dt, this.clock); this.spect?.update(dt, this.clock); } catch (e) { console.error('[overlay] town/spectacles update', e); }
    // (Rosas being processed do NOT hold the gate; only the next person being mid-arrival / mid-gag out front does)
    if (gateCanCall({ current: this.current, paused: this.paused, queue: this.queue, clock: this.clock, nextCallAt: this.nextCallAt,
      lastTurnEnd: this.lastTurnEnd, giftHolds: this.gifts.holdsGate(), pairMode: !this.cer })) {
      this.runTurn().catch((e) => { console.error('[overlay] turn failed', e); this.current = null; });
    }
    // party
    if (this.partyUntil) {
      if (this.partyOn) {
        // (no arrays per frame: walk the actors directly)
        let i = 0;
        for (const a of this.actors.values()) {
          if (!a || a.dead || a.path) continue;
          const vv = this.viewers.get(a.viewerId);
          if (!vv || (vv.state !== 'citizen' && vv.state !== 'queue')) continue;
          if (a.action !== 'dance' && a.action !== 'dance2') { a.act(i % 2 ? 'dance2' : 'dance', { speed: 1.1 }); a.expr = 'laugh'; }
          i++;
        }
        if (this.clock >= (this.nextPartyBurst || 0)) { this.burst(V(rand(-4, 4), 5.5, GATE_Z - rand(1, 3)), 120); this.nextPartyBurst = this.clock + 1.4; }
      } else {
        this.partyUntil = 0; this.world.setParty(false);
        for (const a of this.citizenActors()) { a.act('idle'); a.expr = 'smile'; }
        this.queue.forEach((v) => { const a = this.actors.get(v.id); if (a && !a.path) { a.act('idle'); a.expr = 'smile'; } });
      }
    }
    // ground spotlights (pulse; some follow their performer)
    for (const h of this.spots) { if (h.follow && !h.follow.dead) h.ring.root.position.set(h.follow.pos.x, 0, h.follow.pos.z); h.ring.update(this.clock); }
    // citizens stroll out into the empty square when nobody is in line
    this.updateStrollers(dt);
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
      // idle motion: a couple of others look around / bob, so a small crowd never stands frozen
      for (const b of c.filter((x) => x !== a && x.action === 'idle' && !x.motion && !isEmoting(x)).sort(() => Math.random() - 0.5).slice(0, 2)) {
        if (Math.random() < 0.6) b.faceYaw(rand(-0.55, 0.55)); else b.hop(0.12, 0.3);
        setTimeout(() => { if (!b.dead && !b.path) b.faceYaw(0); }, 2600);
      }
    }
    if (this.pendingShares.length && this.clock - this.lastShareBanner > 8) this.flushShares();
    // actors
    const cam = this.camera.position;
    // the applicant at the desk plays to the shot: three-quarter to the camera while they speak / hear the verdict,
    // square on to Gus while he talks (the over-the-shoulder shot)
    const CT = this.current, ca = CT && CT.actor;
    if (ca && !ca.dead && !ca.path && !ca.motion && CT.phase !== 'walk' && !CT.verdictShown && ca.pos.distanceToSquared(JUDGE) < 0.05) {
      const f = this.camFocus;
      if (f === 'gus') { ca.faceYaw(FACE_GUS); ca.lookCam = false; }
      else if (f === 'message' || f === 'avatar') { ca.faceYaw(-0.55); ca.lookCam = true; }
      else { ca.faceYaw(-0.8); ca.lookCam = true; }    // 'gate': half to Gus, half to the audience (they are talking to both)
    }
    for (const a of this.actors.values()) a.update(dt, cam);
    if (this.pendingDispose) for (const a of this.pendingDispose) { if (a.dead) this.pendingDispose.delete(a); else a.update(dt, cam); }
    this.gifts.update(dt);
    // confetti
    { const C = this.confetti; let n = 0;
      for (let i = 0; i < C.length; i++) {
        const x = C[i];
        if (this.clock > x.end) { x.c.root.removeFromParent(); x.c.mesh.geometry.dispose(); x.c.mesh.material.dispose(); x.c.mesh.dispose?.(); continue; }
        x.c.update(this.clock); C[n++] = x;
      }
      C.length = n; }
    this.broadcast(false);
  }
  /** where the "+N more" sign goes */
  moreInfo() {
    // (also returned with count 0: ui.js adds the queue tags its de-overlap pass had to hide)
    const shown = Math.min(this.cfg.timings.maxQueueShown, this.queue.length, this.slots.length);
    if (!shown) return null;
    return { count: Math.max(0, this.queue.length - shown), at: this.slots[shown - 1].clone().add(V(0, 2.9, 0)) };
  }

  // ── strollers: with an empty line, 2-3 citizens hop over the wall and wander the square (called back when a
  //    turn starts, a gift effect needs the square or a party begins) ──
  updateStrollers(dt) {
    const calm = !this.current && !this.queue.length && !this.paused && !this.gifts.running && !this.gifts.holdsGate() && !this.partyOn;
    for (const s of [...this.strollers]) {
      if (s.a.dead || !this.actors.has(s.c.id)) { this.strollers = this.strollers.filter((x) => x !== s); s.c.onWall = false; continue; }
      if (s.returning) continue;
      if (!calm || this.clock >= s.until) { this.strollBack(s); continue; }
      if (s.out && !s.a.path && !s.a.motion && this.clock >= s.next) {
        s.next = this.clock + rand(2.2, 4);
        if (Math.random() < 0.6) s.a.walkTo([V(rand(-2.3, 2.3), 0, rand(-3.4, -1.9))], { speed: 0.75 }).then((ok) => { if (ok && !s.returning) { s.a.act('idle'); s.a.faceYaw(rand(-0.4, 0.4)); } });
        else { s.a.act(pickOne(['wave', 'cheer', 'clap', 'shrug'])); s.a.faceYaw(0); }
      }
    }
    this.strollT -= dt;
    if (!calm || this.strollT > 0 || this.strollers.length >= 3) return;
    this.strollT = rand(2.5, 5);
    const free = this.citizens.filter((c) => { const a = this.actors.get(c.id); return a && a.ready && !a.dead && !a.path && !a.motion && !c.onWall && !isEmoting(a); });
    if (!free.length) return;
    const c = pickOne(free), a = this.actors.get(c.id);
    const s = { c, a, until: this.clock + rand(9, 14), next: this.clock + 1.2, out: false, returning: false };
    this.strollers.push(s); c.onWall = true;
    this.ui.flashTag(a, 2.6);
    a.lookCam = true;
    this.hopTo(a, V(rand(-2.2, 2.2), 0, rand(-3.3, -2.0)), 0.75, 2.4).then(() => { s.out = true; if (!s.returning) { a.act('wave'); a.faceYaw(0); } });
  }
  strollBack(s) {
    s.returning = true;
    const { c, a } = s;
    const home = (this.citizenSlots.find((x) => x.used === c.id)?.pos || a.pos).clone();
    a.stop();
    this.hopTo(a, home, 0.7, 2.6).then(() => {
      c.onWall = false; this.strollers = this.strollers.filter((x) => x !== s);
      if (!a.dead) { a.faceYaw(0); a.act(this.partyOn ? 'dance' : 'idle'); }
    });
  }


  updatePrompt() {
    if (this.hud) {
      const T = this.current;
      if (T) this.hud.gate({ name: T.v.display, avatarUrl: T.v.avatar, kind: T.v.skipAt ? 'rosa' : T.v.vip ? 'vip' : undefined });
      else if (this.paused) this.hud.statusText('THE GATE IS PAUSED');
      else if (this.gifts && this.gifts.holdsGate()) this.hud.statusText('');
      else if (this.queue.length) this.hud.gate({ name: this.queue[0].display, avatarUrl: this.queue[0].avatar, label: 'NEXT UP:' });
      else this.hud.gate(null);
    }
    if (this.current) return;
    if (this.gifts && this.gifts.holdsGate()) { this.ui.hidePrompt(); return; }   // a gift effect owns the gate
    if (this.paused) this.ui.showPrompt('The gate is paused', 'hang tight…');
    else if (!this.queue.length) this.ui.showPrompt(this.cfg.joinMode === 'command' ? 'Type !join to get in line!' : 'Type !join to get in line!', 'can YOU get into this town?');
    else this.ui.showPrompt(`Next up: ${this.queue[0].display}`, `${this.queue.length} in line · type !join`);
  }
  updateStats() {
    this.ui.stats({ citizens: this.citizens.length, waiting: this.queue.length, lit: this.lit, total: LANTERN_COUNT });
    try { this.hud?.setCounts({ inLine: this.queue.length, citizens: this.citizens.length, jailed: this.town ? this.town.jailCount : 0 }); } catch { /* hud optional */ }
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

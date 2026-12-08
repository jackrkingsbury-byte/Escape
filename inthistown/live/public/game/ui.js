// DOM layer on top of the 3D canvas: DEMO badge, LIVE chip, rule card, verdict stamp, speech bubble, name tags,
// gift / party banners, the NEW RESIDENT sign, help strip and stats. Everything viewer-typed is passed in already
// filtered (text.js) and is inserted with textContent (never as HTML).

import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const _p = new THREE.Vector3();
const W = 1080, H = 1920;

export class UI {
  constructor(cfg) {
    this.cfg = cfg;
    this.el = {
      stage: $('stage'), tags: $('tags'), bubble: $('bubble'), prompt: $('prompt'), rule: $('rule'), stamp: $('stamp'),
      banners: $('banners'), sign: $('sign'), demoSub: $('demoSub'), chipTxt: $('chipTxt'), err: $('err'), help: $('help'),
      gk: $('gk'), dock: $('dock'), chips: $('chips'), hud: $('hud'),
      stPop: $('stPop'), stWait: $('stWait'), stLan: $('stLan'), queueMore: $('queueMore'), fps: $('fps'), ui: $('ui'),
    };
    this.tags = new Map();           // actor → { el }
    this.bubbleActor = null;
    this.gkActor = null; this.gkText = ''; this.gkShown = false;
    this._typeTok = { bubble: 0, gk: 0 };
    this.bannerQueue = []; this.bannerBusy = false; this.bannerCur = null;
    this.signQueue = []; this.signBusy = false;
    this.chipEls = new Map();        // persistent chips: 'host' | 'party' | 'rule' → element
    this.hiddenQueueTags = 0;        // queue tags hidden by the de-overlap pass (folded into "+N more in line")
    this.showHelp = cfg.overlay.showHelp !== false;
    if (!this.showHelp) this.el.help.style.display = 'none';
    // help line reflects the join mode
    const first = this.el.help.children[0];
    if (first) first.innerHTML = cfg.joinMode === 'command' ? 'Type <b>!join</b> to try to get in' : 'Type <b>!join</b> (or any comment) to try to get in';
    // the help strip is ONE rotating pill (join / emotes / Rose / 5 coins / 10 coins / likes / follow), not five at once
    this.helpIdx = -1; this.rotateHelp();
    this._helpT = setInterval(() => this.rotateHelp(), Math.max(1.5, Number(cfg.overlay.helpSeconds) || 3.6) * 1000);
  }
  /** show the next help line (the gift lines are filled in from config.json by gifts.js updateHelp) */
  rotateHelp() {
    const items = [...this.el.help.children];
    if (!items.length) return;
    this.helpIdx = (this.helpIdx + 1) % items.length;
    items.forEach((e, i) => e.classList.toggle('on', i === this.helpIdx));
  }

  /** status → DEMO badge (whenever mode !== 'live') + LIVE chip */
  setStatus(st) {
    const live = st.mode === 'live';
    document.body.classList.toggle('live', live);
    document.body.classList.toggle('notlive', !live);
    const sub = {
      demo: 'TEST MODE · simulated viewers & gifts · not a real LIVE',
      connecting: `not live yet · connecting${st.room ? ' to @' + st.room : ''}…`,
      offline: 'not connected to a LIVE',
    }[st.mode] || 'not connected to a LIVE';
    this.el.demoSub.textContent = sub;
    this.el.chipTxt.textContent = live ? `LIVE${st.room ? ' · @' + st.room : ''}` : '';
    this.el.err.style.display = st.error && !live ? 'block' : 'none';
    this.el.err.textContent = st.error ? String(st.error).slice(0, 160) : '';
  }

  // ── rule card / prompt ──
  showPrompt(txt, sub = '') { const p = this.el.prompt; p.querySelector('.txt').textContent = txt; p.querySelector('.sub').textContent = sub; p.classList.remove('hide'); }
  hidePrompt() { this.el.prompt.classList.add('hide'); }
  showRule(text, hdr = 'IN THIS TOWN…') {
    const r = this.el.rule;
    r.querySelector('.hdr').textContent = hdr;
    r.querySelector('.txt').textContent = text;
    const w = r.querySelector('.why'); w.className = 'why'; w.textContent = '';
    r.classList.remove('hide'); this.hidePrompt();
  }
  showWhy(kind, text) { const w = this.el.rule.querySelector('.why'); w.className = 'why ' + kind; w.textContent = text; }
  hideRule() { this.el.rule.classList.add('hide'); }

  // ── verdict stamp ──
  stamp(kind, text) {
    const s = this.el.stamp;
    s.className = ''; void s.offsetWidth;            // restart the animation
    s.textContent = text; s.className = kind + ' show';
    // the game takes it down on its own clock (stampOut); this is only a fallback so it can never get stuck
    clearTimeout(this._stampT);
    this._stampT = setTimeout(() => this.stampOut(), 30000);
  }
  stampOut() { clearTimeout(this._stampT); if (this.el.stamp.classList.contains('show')) this.el.stamp.classList.add('out'); }
  /** "HUSS!" words popping around the stamp, timed to the sample triplet */
  hussWords() {
    // ring the stamp (top edge at 640 px, ~200 px tall): left, right, and under it; a beat after the stamp lands
    const spots = [[200, 600, -12], [880, 620, 10], [540, 1020, -4]];
    [250, 460, 650].forEach((ms, i) => setTimeout(() => {
      const d = document.createElement('div'); d.className = 'huss'; d.textContent = 'HUSS!';
      d.style.left = spots[i][0] + 'px'; d.style.top = spots[i][1] + 'px'; d.style.setProperty('--r', spots[i][2] + 'deg');
      this.el.ui.appendChild(d); setTimeout(() => d.remove(), 1000);
    }, ms));
  }

  // ── speech bubble ──
  bubble(actor, who, text, { censored = false } = {}) {
    this._typeTok.bubble++;
    this.bubbleActor = actor;
    this.el.bubble.querySelector('.say').textContent = text;
    this.el.bubble.classList.toggle('censored', !!censored);
    this.el.bubble.classList.add('show');
  }
  hideBubble() { this._typeTok.bubble++; this.el.bubble.classList.remove('show', 'side'); this.bubbleActor = null; }
  /** the viewer's comment types out letter by letter (emoji stay whole). Resolves when fully shown. */
  typeBubble(actor, who, text, { onKey = null, maxSec = 0, censored = false } = {}) {
    this.bubbleActor = actor;
    const b = this.el.bubble;
    b.classList.remove('side'); b.classList.toggle('censored', !!censored); b.classList.add('show');
    return this._type(b.querySelector('.say'), text, 'bubble', { onKey, maxSec });
  }
  /** shrink + move the viewer's bubble aside while Gus talks */
  sideBubble() { this.el.bubble.classList.add('side'); }
  unsideBubble() { this.el.bubble.classList.remove('side'); }

  /** typewriter into `el` (textContent only). Speed adapts so long lines still finish in ~2.5 s. Paced on the real
   *  clock (not one letter per timer tick), so a slow PC or a busy frame catches up instead of typing slower. */
  _type(el, text, key, { onKey = null, maxSec = 0 } = {}) {
    const tok = ++this._typeTok[key];
    const seg = (typeof Intl !== 'undefined' && Intl.Segmenter) ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(String(text))].map((x) => x.segment) : [...String(text)];
    const cps = Math.max(18, Math.min(48, 16 + seg.length / 4)) * (this.typeSpeed || 1);   // characters per second (typeSpeed: test hook)
    // when each letter appears (ms): a little faster through spaces, a beat after punctuation
    const at = []; let tt = 60;
    for (const ch of seg) { at.push(tt); tt += (1000 / cps) * (/[.!?…]/.test(ch) ? 3.2 : /[,;:]/.test(ch) ? 1.8 : /\s/.test(ch) ? 0.6 : 1); }
    // rush mode: the whole line must be typed within maxSec (the schedule is squeezed, not cut)
    if (maxSec > 0 && tt > maxSec * 1000) { const k = (maxSec * 1000) / tt; for (let i = 0; i < at.length; i++) at[i] *= k; }
    el.textContent = '';
    const txt = document.createTextNode(''); const caret = document.createElement('span'); caret.className = 'caret'; caret.textContent = '▌';
    el.append(txt, caret);
    return new Promise((resolve) => {
      if (!seg.length) { caret.remove(); return resolve(true); }
      const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
      let i = 0, t0 = now(), heldAt = 0;
      const step = () => {
        if (tok !== this._typeTok[key]) return resolve(false);
        if (this.typeHold) { heldAt ||= now(); return setTimeout(step, 50); }   // test hook: screenshots hold it mid-line
        if (heldAt) { t0 += now() - heldAt; heldAt = 0; }
        const el2 = now() - t0;
        let added = '';
        while (i < seg.length && at[i] <= el2) added += seg[i++];
        if (added) { txt.data += added; if (onKey) onKey(added[added.length - 1]); }
        if (i >= seg.length) { caret.remove(); return resolve(true); }
        setTimeout(step, Math.max(12, at[i] - el2));
      };
      setTimeout(step, 60);
    });
  }

  // ── Gus the gatekeeper's bubble (thinking cloud / his reply / a chat blurt) ──
  _gkSet(actor, kind, mood = '') {
    const g = this.el.gk; if (!g) return null;
    this.gkActor = actor; this.gkShown = true;
    g.className = `show ${kind}${mood ? ' m-' + mood : ''}`;
    return g;
  }
  gkThink(actor, quote = '') {
    this._typeTok.gk++;
    const g = this._gkSet(actor, quote ? 'think blurt' : 'think'); if (!g) return;
    g.querySelector('.quote').textContent = quote;
    const say = g.querySelector('.say'); say.textContent = '';
    const dots = document.createElement('span'); dots.className = 'dots'; dots.innerHTML = '<i></i><i></i><i></i>';
    say.append('thinking', dots);
    this.gkText = '';
    if (!quote) this.sideBubble();
  }
  gkType(actor, text, { mood = '', quote = '', kind = 'say', onKey = null } = {}) {
    const g = this._gkSet(actor, kind, mood); if (!g) return Promise.resolve(false);
    g.querySelector('.quote').textContent = quote;
    this.gkText = text;
    if (kind !== 'blurt') this.sideBubble();
    return this._type(g.querySelector('.say'), text, 'gk', { onKey });
  }
  hideGk() { this._typeTok.gk++; if (this.el.gk) this.el.gk.classList.remove('show'); this.gkShown = false; this.gkText = ''; this.unsideBubble(); }

  // ── name tags ──
  // Laid out every frame by update(): projected over the actor's head, clamped so the whole pill stays inside
  // 12..1068 px, then a de-overlap pass by priority (gate visitor > gifter / emoter > next 3 in line > the rest).
  // A tag that collides is nudged up or down by one tag height; if it still collides it is hidden, and hidden queue
  // tags are folded into the "+N more in line" chip. Queue tags are cut to 12 characters ("Sir Wobbleto…"); the gate
  // tag shows the full (18-char) name. Resting citizens have no tag: it shows for ~3 s when they walk in, emote or
  // send a gift (flashTag).
  tag(actor, name, cls = '') {
    let t = this.tags.get(actor);
    if (!t) {
      const el = document.createElement('div'); el.className = 'tag'; el.style.display = 'none'; this.el.tags.appendChild(el);
      t = { el, rank: 99, showUntil: 0, boostUntil: 0, w: 0, h: 0, shown: false }; this.tags.set(actor, t);
    }
    t.name = String(name ?? ''); t.cls = cls; this._tagRender(t);
  }
  _tagRender(t) {
    const txt = /\bgate\b/.test(t.cls) ? t.name : shortTag(t.name, 12);
    if (t.el.textContent !== txt) { t.el.textContent = txt; t.w = 0; }
    const c = ('tag ' + t.cls).trim();
    if (t.el.className !== c) { t.el.className = c; t.w = 0; }
  }
  tagClass(actor, cls) { const t = this.tags.get(actor); if (t) { t.cls = cls; this._tagRender(t); } }
  /** place in the line (0 = next up): the next three keep their tags when space is short */
  tagRank(actor, rank) { const t = this.tags.get(actor); if (t) t.rank = rank; }
  /** show a (citizen) tag for `sec` seconds; `boost` = gifter priority while it shows */
  flashTag(actor, sec = 3, boost = false) {
    const t = this.tags.get(actor); if (!t) return;
    const until = performance.now() + sec * 1000;
    t.showUntil = Math.max(t.showUntil, until); if (boost) t.boostUntil = Math.max(t.boostUntil, until);
  }
  untag(actor) { const t = this.tags.get(actor); if (t) { t.el.remove(); this.tags.delete(actor); } if (this.bubbleActor === actor) this.hideBubble(); }

  /** per frame: tag layout (see tag()) + the "+N more in line" chip. Returns nothing; sets hiddenQueueTags. */
  layoutTags(camera, moreInfo) {
    const now = performance.now();
    const placed = [];                    // rects already taken: {l, t, r, b}
    const hit = (l, t, w, h) => placed.some((q) => l < q.r + 4 && l + w > q.l - 4 && t < q.b + 3 && t + h > q.t - 3);
    const hide = (t) => { if (t.shown) { t.el.style.display = 'none'; t.shown = false; } };
    // 1. the "+N more in line" chip first (it carries the count of everything not drawn)
    const q = this.el.queueMore;
    // only people NOT drawn are counted (fewer little names: a drawn visitor without a tag is still visible)
    const more = moreInfo ? moreInfo.count : 0;
    const H = this.cfg.hud || {}, simple = document.body.classList.contains('hud2');
    if (moreInfo && moreInfo.at && more > 0 && (!simple || H.waitingChip !== false)) {
      const p = this.project(moreInfo.at, camera);
      const txt = `+${more} waiting`;
      if (q.textContent !== txt) { q.textContent = txt; q._w = 0; }
      if (q.style.display !== 'block') { q.style.display = 'block'; q._w = 0; }
      if (!q._w) { q._w = q.offsetWidth || 240; q._h = q.offsetHeight || 46; }
      const l = clampN(p.x - q._w / 2, 12, W - 12 - q._w), t = Math.min(this.safeBottom - q._h, p.y - q._h / 2);
      q.style.transform = `translate(${l.toFixed(1)}px, ${t.toFixed(1)}px)`;
      placed.push({ l, t, r: l + q._w, b: t + q._h });
    } else if (q.style.display !== 'none') q.style.display = 'none';
    // 2. candidates
    const items = [];
    for (const [actor, t] of this.tags) {
      const citizen = /\bcitizen\b/.test(t.cls), gate = /\bgate\b/.test(t.cls), emote = /\bemote\b/.test(t.cls);
      if (!actor.ready || /\bhidden\b/.test(t.cls) || (citizen && !emote && now > t.showUntil)) { hide(t); continue; }
      // fewer little names: in the line only the next ~3 (and anyone just boosted by a gift / doing an emote) get a tag
      if (!citizen && !gate && !emote && t.rank >= 3 && now >= t.boostUntil) { hide(t); continue; }
      // simple HUD (hud.lineNames false): no name pills on the line or resting citizens, only the person at the gate
      // (and a gifter for a moment while their Rose / Rosa plays)
      if (simple && H.lineNames === false && !gate && now >= t.boostUntil) { hide(t); continue; }
      const p = this.project(actor.headWorld(_p, 0.18), camera);
      if (p.behind || p.x < -100 || p.x > W + 100 || p.y < -50 || p.y > H + 50) { hide(t); continue; }
      if (!t.shown) { t.el.style.display = ''; t.shown = true; }
      if (!t.w) { t.w = t.el.offsetWidth || 120; t.h = t.el.offsetHeight || 40; }
      const prio = gate ? 0 : (emote || now < t.boostUntil) ? 1 : (!citizen && t.rank < 3) ? 2 : 3;
      items.push({ t, x: p.x, y: p.y, prio, queue: !citizen && !gate });
    }
    // 3. place by priority (ties: lower on screen = nearer the camera first)
    items.sort((a, b) => a.prio - b.prio || b.y - a.y);
    let hiddenQ = 0;
    // citizens performing an emote on a spot: the line's tags (and resting citizens' flashes) never sit over them
    const avoid = this.avoidRects || [];
    const onStage = (l, t, w, h) => avoid.some((q) => l < q.r && l + w > q.l && t < q.b && t + h > q.t);
    for (const it of items) {
      const { t } = it, w = t.w, h = t.h;
      const l = clampN(it.x - w / 2, 12, W - 12 - w);
      const top0 = it.y - h;                                   // default: bottom of the pill on the head point
      // (a gifter / the performer's own tag never steps aside; the gate visitor's tag tries a few more heights to clear
      // a performer and stays where it is if none does; the line's tags hide instead)
      const tries = it.prio === 0 ? [top0, top0 - h - 2, top0 + h + 2, top0 - 2 * (h + 2), top0 + 2 * (h + 2)] : [top0, top0 - h - 2, top0 + h + 2];
      let top = tries.find((y) => !hit(l, y, w, h) && (it.prio === 1 || !onStage(l, y, w, h)));
      if (top === undefined && it.prio === 0) top = tries.find((y) => !hit(l, y, w, h));
      if (top === undefined) { hide(t); if (it.queue) hiddenQ++; continue; }
      placed.push({ l, t: top, r: l + w, b: top + h });
      t.el.style.transform = `translate(${l.toFixed(1)}px, ${top.toFixed(1)}px)`;
    }
    this.hiddenQueueTags = hiddenQ;
  }

  /** world → stage pixels (1080×1920 space) */
  project(v, camera) { _p.copy(v).project(camera); return { x: (_p.x + 1) / 2 * W, y: (1 - _p.y) / 2 * H, behind: _p.z > 1 }; }

  /** per frame: place tags and the bubble over their actors' heads */
  update(camera, moreInfo) {
    this.layoutTags(camera, moreInfo);
    this.layoutDock();
    // nothing speaks over the board + dock at the top (rule card, help pill, chips): bubbles hang below the dock
    const dk = this.el.dock;
    // HUD v2: the card + status line own the top; bubbles hang below the status line (the dock sits lower, mid-scene)
    const floor = document.body.classList.contains('hud2') ? (Number(this.cfg.hud?.statusTop) || 728) + 84
      : dk && dk.offsetHeight ? dk.offsetTop + dk.offsetHeight + 14 : 330;
    // Gus's bubble first: the viewer's bubble makes room for it
    let gkBox = null;
    if (this.gkShown && this.gkActor && this.gkActor.ready && this.el.gk) {
      const g = this.el.gk;
      const p = this.project(this.gkActor.headWorld(_p, 0.55), camera);
      const w = g.offsetWidth || 400, h = g.offsetHeight || 120;
      // the tail sits at 22% of the bubble, over Gus's head; the box stays inside the stage
      const left = Math.max(16 + w / 2, Math.min(W - 16 - w / 2, p.x + w * 0.28));
      const bottom = Math.max(floor + h, Math.min(1300, p.y));
      g.style.left = left + 'px'; g.style.top = bottom + 'px';
      gkBox = { l: left - w / 2, r: left + w / 2, t: bottom - h, b: bottom };
    }
    if (this.bubbleActor && this.bubbleActor.ready) {
      const b = this.el.bubble;
      const p = this.project(this.bubbleActor.headWorld(_p, 0.75), camera);
      const side = b.classList.contains('side');
      let x, y;
      if (side && gkBox) {
        // while Gus talks the viewer's bubble shrinks: beside his bubble if it fits, otherwise stacked above it
        const bw = (b.offsetWidth || 300) * 0.72, bh = (b.offsetHeight || 100) * 0.72;
        if (gkBox.r + 24 + bw <= W - 16) { x = gkBox.r + 24 + bw / 2; y = Math.max(330 + bh, Math.min(gkBox.b, p.y)); }
        else { x = Math.max(16 + bw / 2, Math.min(W - 16 - bw / 2, Math.max(gkBox.r - bw / 2, p.x + 120))); y = Math.max(330 + bh, gkBox.t - 26); }
      } else if (side) { x = Math.max(700, Math.min(W - 280, p.x + 200)); y = Math.max(520, p.y - 40); }
      else { x = Math.max(370, Math.min(W - 370, p.x)); y = Math.max(260, p.y); }
      // keep it under the dock; if that pushes it onto Gus's bubble, it goes just below his instead
      const k = side ? 0.72 : 1, bw = (b.offsetWidth || 300) * k, bh = (b.offsetHeight || 100) * k;
      y = Math.max(y, floor + bh + 30);                                   // + the tail
      if (gkBox && x - bw / 2 < gkBox.r && x + bw / 2 > gkBox.l && y - bh < gkBox.b && y > gkBox.t) y = gkBox.b + bh + 40;
      b.style.left = x + 'px'; b.style.top = y + 'px';
    }
  }

  get safeTop() { return Number(this.cfg.overlay.safeTop) || 150; }
  get safeBottom() { return Number(this.cfg.overlay.safeBottom) || 1340; }
  /**
   * The dock (persistent chips, the slim banner strip, UP NEXT chips, the rotating help pill + stats) hangs right
   * under whichever wooden board is showing (prompt or rule card), or under the DEMO badge when none is: everything
   * stays above the gate and inside TikTok's safe zone, and nothing can cover the DEMO badge (z-index 50, above all).
   */
  layoutDock() {
    const d = this.el.dock; if (!d) return;
    if (!this._nextMoved) { const n = document.getElementById('gfxNext'); if (n) { d.insertBefore(n, this.el.hud); this._nextMoved = true; } }
    let top = this.safeTop + 140;
    if (document.body.classList.contains('hud2')) top = Number(this.cfg.hud?.dockTop) || 1000;   // HUD v2: under the status line, clear of the card
    else for (const b of [this.el.rule, this.el.prompt]) if (!b.classList.contains('hide')) top = Math.max(top, b.offsetTop + b.offsetHeight + 16);
    top = Math.min(top, this.safeBottom - 260);
    if (Math.abs((this._dockTop || 0) - top) > 0.5) { d.style.top = top + 'px'; this._dockTop = top; }
    // the help pill + stats only while nothing else is talking (no banner, no rule card, no gift effect)
    const quiet = this.showHelp && !this.bannerBusy && this.el.rule.classList.contains('hide') && !document.body.classList.contains('gfx-on');
    this.el.hud.classList.toggle('quiet', !quiet);
  }

  /** persistent chip in the dock ('host' | 'party' | 'rule'); text null/'' removes it */
  chip(id, text, cls = '') {
    let e = this.chipEls.get(id);
    if (this.cfg.hud?.chips?.[id] === false) text = null;     // switched off in config (hud.chips); 'host' always shows
    if (!text) { if (e) { e.remove(); this.chipEls.delete(id); } return; }
    if (!e) { e = document.createElement('div'); this.el.chips.appendChild(e); this.chipEls.set(id, e); }
    e.className = `chip ${id} ${cls}`.trim();
    if (e.textContent !== text) e.textContent = text;
  }

  // ── banners: one slim strip at a time, queued ──
  // opts: dur (s), img, host (never dropped or delayed: jumps the queue), owner (gifts.js clears its own banner when
  // the next effect starts), merge { key, name, what, whatMany } (THANK YOU banners for the same gift merge their
  // names while waiting: "THANK YOU ANA, BO +9 FOR THE ROSES!" instead of dropping anyone).
  banner(kind, big, small = '', { dur = 3.8, img = null, host = false, owner = null, merge = null } = {}) {
    if (merge) {
      // the same gift's THANK YOU is on screen right now: add the name to it ("+N") and keep it up a bit longer
      const c = this.bannerCur;
      if (c && !c.left && !c.host && !host && c.merge && c.merge.key === merge.key) {
        if (!c.names.includes(merge.name)) c.names.push(merge.name);
        this._bannerText(c);
        clearTimeout(c.timer); c.timer = setTimeout(c.leave, Math.min(dur, 2.6) * 1000);
        return;
      }
      const same = this.bannerQueue.find((b) => b.merge && b.merge.key === merge.key);
      if (same) { if (!same.names.includes(merge.name)) same.names.push(merge.name); same.dur = Math.max(same.dur, dur); return; }
    }
    const b = { kind, big, small, dur, img, host, owner, merge, names: merge ? [merge.name] : [] };
    if (host) { const i = this.bannerQueue.findIndex((x) => !x.host); this.bannerQueue.splice(i < 0 ? this.bannerQueue.length : i, 0, b); }
    else this.bannerQueue.push(b);
    // a long queue is folded, never cut: every waiting THANK YOU becomes one "THANK YOU A, B +N FOR THE GIFTS!"
    const thanks = this.bannerQueue.filter((x) => x.merge && !x.host);
    if (this.bannerQueue.length > 5 && thanks.length > 1) {
      const all = thanks.flatMap((x) => x.names);
      const keep = thanks[0];
      keep.names = [...new Set(all)]; keep.merge = { ...keep.merge, key: '*', what: 'GIFTS', whatMany: 'GIFTS' }; keep.img = null; keep.kind = 'gift';
      this.bannerQueue = this.bannerQueue.filter((x) => x === keep || !thanks.includes(x));
    }
    // a host banner never waits behind a viewer's: the current one makes way
    if (host && this.bannerCur && !this.bannerCur.host) this.clearBanner();
    this._nextBanner();
  }
  /** (re)write a banner's text: merged THANK YOUs read "THANK YOU ANA, BO +9 / FOR THE ROSES!" */
  _bannerText(b) {
    let big = b.big, small = b.small;
    const merged = b.merge && b.names.length > 1;
    if (merged) {
      const n = b.names.length;
      big = `THANK YOU ${b.names.slice(0, 2).join(', ')}${n > 2 ? ` +${n - 2}` : ''}`;
      small = `FOR THE ${b.merge.whatMany || b.merge.what}!`;
    }
    b.bigEl.textContent = '';
    if (b.img && !merged) { const im = document.createElement('img'); im.src = b.img; im.onerror = () => im.remove(); im.referrerPolicy = 'no-referrer'; b.bigEl.appendChild(im); }
    b.bigEl.appendChild(document.createTextNode(big));
    b.smallEl.textContent = small || '';
    b.smallEl.style.display = small ? '' : 'none';
  }
  /** take the banner on screen down now (all, or only the one owned by `owner`) */
  clearBanner(owner = null) {
    const c = this.bannerCur; if (!c) return;
    if (owner && c.owner !== owner) return;
    clearTimeout(c.timer); c.leave();
  }
  _nextBanner() {
    if (this.bannerBusy || !this.bannerQueue.length) return;
    const b = this.bannerQueue.shift(); this.bannerBusy = true;
    const el = document.createElement('div'); el.className = 'banner ' + b.kind + (b.host ? ' host' : '');
    const bigEl = document.createElement('div'); bigEl.className = 'big';
    const smallEl = document.createElement('div'); smallEl.className = 'small';
    el.appendChild(bigEl); el.appendChild(smallEl);
    this.el.banners.appendChild(el);
    // shorter display when more are waiting (host banners keep their time)
    const dur = !b.host && this.bannerQueue.length > 2 ? Math.min(b.dur, 2.2) : b.dur;
    const cur = { ...b, el, bigEl, smallEl, left: false };
    this._bannerText(cur);
    cur.leave = () => {
      if (cur.left) return; cur.left = true; el.classList.add('leave');
      setTimeout(() => { el.remove(); if (this.bannerCur === cur) this.bannerCur = null; this.bannerBusy = false; this._nextBanner(); }, 300);
    };
    cur.timer = setTimeout(cur.leave, dur * 1000);
    this.bannerCur = cur;
  }

  // ── NEW RESIDENT sign (follows are batched: several within a few seconds share one sign) ──
  resident(name) {
    const last = this.signQueue[this.signQueue.length - 1];
    if (last && last.length < 3) last.push(name); else this.signQueue.push([name]);
    this._nextSign();
  }
  _nextSign() {
    if (this.signBusy || !this.signQueue.length) return;
    const names = this.signQueue.shift(); this.signBusy = true;
    const s = this.el.sign;
    s.querySelector('.hdr').textContent = names.length > 1 ? 'NEW RESIDENTS' : 'NEW RESIDENT';
    s.querySelector('.name').textContent = names.join(', ');
    s.className = ''; void s.offsetWidth; s.className = 'show';
    setTimeout(() => { s.className = 'leave'; setTimeout(() => { this.signBusy = false; this._nextSign(); }, 600); }, 4200);
  }

  stats({ citizens, waiting, lit, total }) {
    this.el.stPop.textContent = `🏘️ ${citizens}`;
    this.el.stWait.textContent = `⏳ ${waiting}`;
    this.el.stLan.textContent = `🏮 ${lit}/${total}`;
  }
  setPaused(p) { document.body.classList.toggle('paused', !!p); }
  fps(txt) { this.el.fps.style.display = 'block'; this.el.fps.textContent = txt; }
}

const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
/** cut a name for a queue tag: 12 characters (graphemes) + "…" */
function shortTag(s, n) { const a = [...String(s)]; return a.length > n ? a.slice(0, n - 1).join('').trimEnd() + '…' : a.join(''); }

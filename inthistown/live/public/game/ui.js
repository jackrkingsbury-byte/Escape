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
      stPop: $('stPop'), stWait: $('stWait'), stLan: $('stLan'), queueMore: $('queueMore'), fps: $('fps'), ui: $('ui'),
    };
    this.tags = new Map();           // actor → { el }
    this.bubbleActor = null;
    this.bannerQueue = []; this.bannerBusy = false;
    this.signQueue = []; this.signBusy = false;
    if (!cfg.overlay.showHelp) this.el.help.style.display = 'none';
    // help line reflects the join mode
    const first = this.el.help.children[0];
    if (first) first.innerHTML = cfg.joinMode === 'command' ? 'Type <b>!join</b> to try to get in' : 'Type <b>!join</b> (or any comment) to try to get in';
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
    const spots = [[230, 690, -12], [850, 710, 10], [540, 950, -4]];   // around the stamp, clear of the rule card
    [0, 210, 400].forEach((ms, i) => setTimeout(() => {
      const d = document.createElement('div'); d.className = 'huss'; d.textContent = 'HUSS!';
      d.style.left = spots[i][0] + 'px'; d.style.top = spots[i][1] + 'px'; d.style.setProperty('--r', spots[i][2] + 'deg');
      this.el.ui.appendChild(d); setTimeout(() => d.remove(), 1000);
    }, ms));
  }

  // ── speech bubble ──
  bubble(actor, who, text) {
    this.bubbleActor = actor;
    this.el.bubble.querySelector('.say').textContent = text;
    this.el.bubble.classList.add('show');
  }
  hideBubble() { this.el.bubble.classList.remove('show'); this.bubbleActor = null; }

  // ── name tags ──
  tag(actor, name, cls = '') {
    let t = this.tags.get(actor);
    if (!t) { const el = document.createElement('div'); el.className = 'tag'; this.el.tags.appendChild(el); t = { el }; this.tags.set(actor, t); }
    t.el.textContent = name; t.el.className = 'tag ' + cls;
  }
  tagClass(actor, cls) { const t = this.tags.get(actor); if (t) t.el.className = 'tag ' + cls; }
  untag(actor) { const t = this.tags.get(actor); if (t) { t.el.remove(); this.tags.delete(actor); } if (this.bubbleActor === actor) this.hideBubble(); }

  /** world → stage pixels (1080×1920 space) */
  project(v, camera) { _p.copy(v).project(camera); return { x: (_p.x + 1) / 2 * W, y: (1 - _p.y) / 2 * H, behind: _p.z > 1 }; }

  /** per frame: place tags and the bubble over their actors' heads */
  update(camera, moreInfo) {
    for (const [actor, t] of this.tags) {
      if (!actor.ready) { t.el.style.display = 'none'; continue; }
      const p = this.project(actor.headWorld(_p, 0.18), camera);
      const off = p.behind || p.x < -100 || p.x > W + 100 || p.y < -50 || p.y > H + 50;
      t.el.style.display = off ? 'none' : '';
      if (!off) t.el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    if (this.bubbleActor && this.bubbleActor.ready) {
      const p = this.project(this.bubbleActor.headWorld(_p, 0.75), camera);
      const x = Math.max(370, Math.min(W - 370, p.x));
      this.el.bubble.style.left = x + 'px'; this.el.bubble.style.top = Math.max(260, p.y) + 'px';
    }
    // "+N more in line" sign at the end of the visible queue
    const q = this.el.queueMore;
    if (moreInfo && moreInfo.count > 0) {
      const p = this.project(moreInfo.at, camera);
      q.style.display = 'block'; q.textContent = `+${moreInfo.count} more in line`;
      q.style.left = Math.max(150, Math.min(W - 150, p.x)) + 'px'; q.style.top = p.y + 'px';
    } else q.style.display = 'none';
  }

  // ── banners: one at a time, queued ──
  banner(kind, big, small = '', { dur = 3.8, img = null } = {}) {
    this.bannerQueue.push({ kind, big, small, dur, img });
    if (this.bannerQueue.length > 8) this.bannerQueue.splice(1, this.bannerQueue.length - 8);   // never fall minutes behind
    this._nextBanner();
  }
  _nextBanner() {
    if (this.bannerBusy || !this.bannerQueue.length) return;
    const b = this.bannerQueue.shift(); this.bannerBusy = true;
    const el = document.createElement('div'); el.className = 'banner ' + b.kind;
    const bigEl = document.createElement('div'); bigEl.className = 'big';
    if (b.img) { const im = document.createElement('img'); im.src = b.img; im.onerror = () => im.remove(); im.referrerPolicy = 'no-referrer'; bigEl.appendChild(im); }
    bigEl.appendChild(document.createTextNode(b.big));
    el.appendChild(bigEl);
    if (b.small) { const s = document.createElement('div'); s.className = 'small'; s.textContent = b.small; el.appendChild(s); }
    this.el.banners.appendChild(el);
    // shorter display when more are waiting
    const dur = this.bannerQueue.length > 2 ? Math.min(b.dur, 2.2) : b.dur;
    setTimeout(() => { el.classList.add('leave'); setTimeout(() => { el.remove(); this.bannerBusy = false; this._nextBanner(); }, 360); }, dur * 1000);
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
    this.el.stPop.textContent = `🏘️ ${citizens} citizen${citizens === 1 ? '' : 's'}`;
    this.el.stWait.textContent = `⏳ ${waiting} waiting`;
    this.el.stLan.textContent = `🏮 ${lit}/${total}`;
  }
  setPaused(p) { document.body.classList.toggle('paused', !!p); }
  fps(txt) { this.el.fps.style.display = 'block'; this.el.fps.textContent = txt; }
}

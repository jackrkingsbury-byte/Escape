/* Orbit Tuesdays: the screens. All the sums are in rules.js, all the questions in nights.js. */
(() => {
  'use strict';
  const R = OrbitRules; const NIGHTS = OrbitNights; const { CONFIG, KINDS } = R;
  const KEY = 'orbit-tuesdays-1';
  const view = document.getElementById('view');
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  const letters = ['A', 'B', 'C'];

  /* ---------- What we remember, on this device only ---------- */
  let S = {
    plan: { place: '', date: R.tuesdays(new Date(), 1)[0], time: '19:00', need: 4, night: 0 },
    teams: [], run: null, back: [], money: { normal: '', tonight: '', keep: 60 }, pay: null, played: [], sound: true,
    sums: { extra: 10, spend: 8, keep: 60 }, taste: null,
  };
  let warned = false;
  try { S = { ...S, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { /* start fresh */ }
  if (!S.run && !R.tuesdays(new Date(), 60, S.plan.time).includes(S.plan.date)) [S.plan.date] = R.tuesdays(new Date(), 1, S.plan.time);
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {
      if (!warned) { warned = true; toast('This browser won’t let Orbit save. Keep this page open until the night is over.'); }
    }
  }
  let toastTimer;
  function toast(text) { $('toast').textContent = text; $('toast').className = 'show'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('toast').className = ''; }, 3500); }

  const night = () => NIGHTS[S.plan.night];
  const go = (page) => { if (location.hash === `#${page}`) render(true); else location.hash = page; };

  /* ---------- Drawings ---------- */
  function table(seats, on, big, under = '', size = 30) {
    const w = Math.min(26, (2 * Math.PI * 78 / seats) * 0.7);
    const chairs = Array.from({ length: seats }, (_, i) => `<g transform="rotate(${(i * 360 / seats).toFixed(2)})"><path class="seat${i < on ? ' on' : ''}" style="--i:${i}" d="M${-w / 2} -70a5 5 0 0 1 5 -5h${w - 10}a5 5 0 0 1 5 5v7a7 7 0 0 1 -7 7h${-(w - 14)}a7 7 0 0 1 -7 -7zM${-w / 2 + 2.5} -83h${w - 5}a2.5 2.5 0 0 1 0 5h${-(w - 5)}a2.5 2.5 0 0 1 0 -5z"/></g>`).join('');
    return `<svg class="table" viewBox="-88 -88 176 176" role="img" aria-label="${esc(`${big} ${under}`.trim())}"><circle class="top" r="50"/>${chairs}<text y="${under ? -5 : 0}" font-size="${size}">${esc(big)}</text>${under ? `<text class="under" y="17">${esc(under)}</text>` : ''}</svg>`;
  }
  const crowd = [['var(--cobalt)', 12, 62], ['var(--coral)', 31, 48], ['#fff', 50, 56], ['var(--cobalt)', 69, 30], ['var(--navy)', 88, 42]];
  const ART = {
    plane: '<path d="M4 46 96 12 58 88 43 62z" fill="var(--hi)"/><path d="M96 12 43 62v22l12-13z" fill="var(--fg)"/><path d="M4 46 96 12 43 62z" fill="var(--fg)" opacity=".28"/>',
    tower: '<rect x="14" y="76" width="72" height="16" rx="3" fill="var(--fg)"/><rect x="24" y="58" width="44" height="18" rx="3" fill="#fff"/><circle cx="52" cy="46" r="12" fill="var(--sun)"/><rect x="30" y="20" width="46" height="14" rx="3" fill="var(--cobalt)" transform="rotate(-5 53 27)"/><rect x="44" y="4" width="16" height="15" rx="3" fill="var(--fg)" transform="rotate(7 52 11)"/>',
    strip: '<path d="M8 84h74V18H22v48h42V36H40v13" fill="none" stroke="#fff" stroke-width="13" stroke-linejoin="round"/><path d="M8 84h74V18" fill="none" stroke="var(--cobalt)" stroke-width="13" stroke-linejoin="round"/>',
    queue: crowd.map(([c, x, y]) => `<g fill="${c}"><circle cx="${x}" cy="${y}" r="8"/><path d="M${x - 8} ${y + 20}a8 8 0 0 1 16 0V94h-16z"/></g>`).join(''),
  };
  const art = (n, cls = '') => `<svg viewBox="0 0 100 100" class="${cls}" aria-hidden="true">${ART[n.id]}</svg>`;
  const link = ([name, url]) => (url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(name)}</a>` : esc(name));

  /* ---------- Home ---------- */
  function sumsLine() {
    const { extra, spend, keep } = S.sums; const { price } = CONFIG;
    const p = R.payback({ normal: 0, tonight: extra * spend, keep, price }); const need = R.breakEven({ spend, keep, price });
    if (need === null) return '<span class="big">Never</span> Nobody would cover it with those numbers.';
    return `<span class="big">${count(need, 'extra person', 'extra people')}</span> ${need === 1 ? 'covers' : 'cover'} a Tuesday. With ${extra} extra, ${p.after < 0 ? `you’d be ${R.dollars(p.after)} short` : `you’d keep ${R.dollars(p.after)} after paying for Orbit`}.`;
  }
  function tasteBits() {
    const q = NIGHTS[1].rounds[1].questions[2]; const done = S.taste !== null;
    return `<div class="options">${q.options.map((o, i) => `<button class="option${done && i === q.fib ? ' fib' : ''}" data-act="taste" data-i="${i}" ${done ? 'disabled' : ''}>${esc(o)}</button>`).join('')}</div>
      <p class="answer verdict" aria-live="polite">${done ? `<strong>${S.taste === q.fib ? 'You spotted it.' : 'That one’s true.'}</strong> We made up the first one. ${esc(q.truth)} <span class="src">(${link(q.sources[q.fib])})</span>` : ''}</p>`;
  }
  const EVENING = [[0, 'Same brain', 'Six easy prompts. Match what the room wrote.'], [15, 'Spot the fib', 'Three sets of strange facts, one made up in each.'], [25, 'Break', 'Ten minutes. This is when people order.'], [35, 'Long list', 'Write as many as you can in a minute.'], [45, 'Closest wins', 'Number questions nobody knows exactly.'], [55, 'Table dares', 'Paper planes, towers, terrible drawings.'], [70, 'Winners', 'And a show of hands for next Tuesday.']];
  function home() {
    const f = (k, label) => `<label class="field">${label}<input type="number" inputmode="numeric" min="0" max="${k === 'keep' ? 100 : 999}" data-sum="${k}" value="${S.sums[k]}"></label>`;
    return `
    <header class="hero cobalt"><div class="wrap">
      <div class="stack"><a class="brand" href="#home">Orbit</a>
        <h1 tabindex="-1">Your quietest night, sorted.</h1>
        <p>A new game night for your café or bar every Tuesday. One person presses Next. Orbit asks the questions, runs the clock and keeps the scores.</p>
        <div class="row"><a class="btn hi" href="#plan">${S.run ? 'Back to your Tuesday' : 'Plan your first Tuesday'}</a><button class="btn line" data-act="jump">Try a question</button></div>
      </div>
      ${table(12, 9, 'Tuesday', '', 25)}
    </div></header>
    <section class="mint band" id="taste"><div class="wrap taste">
      <div class="stack"><h2>Two are true. We made one up.</h2><p class="answer">Which one? Every fact comes with the page we checked it on, so nobody has to argue with the bar staff.</p></div>
      <div id="taste-bits">${tasteBits()}</div>
    </div></section>
    <section class="band"><div class="wrap">
      <h2>Four Tuesdays, ready now</h2>
      <div class="posters">${NIGHTS.map((n, i) => `<button class="poster ${n.color}" data-act="choose" data-i="${i}">${art(n)}<b>${esc(n.name)}</b><small>${esc(n.pitch)}</small></button>`).join('')}</div>
    </div></section>
    <section class="band" style="padding-top:0"><div class="wrap">
      <h2>How a 7 o’clock start goes</h2>
      <ol class="times">${EVENING.map(([m, a, b]) => `<li><time>${R.clock(R.later('19:00', m)).replace(' pm', '')}</time><div><strong>${a}</strong><br><span class="soft">${b}</span></div></li>`).join('')}</ol>
      <p class="soft" style="margin-top:1rem;max-width:46rem">You need a phone or laptop, pens and paper. Plug into a TV if you have one. Times are our best guess until a few real rooms have played.</p>
    </div></section>
    <section class="sunflower band"><div class="wrap sum">
      <div class="stack"><h2>First Tuesday free. Then ${R.dollars(CONFIG.price)} a Tuesday.</h2>
        <p class="answer">Stop any week. Your guests never pay us.</p>
        <p>Orbit isn’t on sale yet. Nothing on this page takes money, and all four nights are open while we test it.</p></div>
      <div class="stack"><h3>Would it pay for itself? These are example numbers. Put your own in.</h3>
        <div class="fields">${f('extra', 'Extra people')}${f('spend', 'Dollars each spends')}${f('keep', 'Cents you keep of each dollar')}</div>
        <p class="answer" id="sum-line" aria-live="polite">${sumsLine()}</p></div>
    </div></section>
    <footer class="wrap soft"><p>Just friends? It works at a kitchen table too. Orbit remembers your night on this device only and never messages anyone for you.</p></footer>`;
  }

  /* ---------- Plan ---------- */
  function seatsBox() {
    const { need } = S.plan; const n = S.teams.length; const on = R.isOn(S.plan, S.teams);
    return `<div class="seats ${night().color}">${table(Math.max(need, n), n, on ? 'It’s on' : `${n} of ${need}`, on ? `${n} tables, ${R.people(S.teams)} people` : 'tables in', on ? 24 : 27)}</div>`;
  }
  const teamList = () => (S.teams.length ? S.teams.map((t) => `<li><span><strong>${esc(t.name)}</strong> <span class="soft">${count(t.size, 'person', 'people')}</span></span><button class="btn line small" data-act="drop" data-id="${t.id}" aria-label="Remove ${esc(t.name)}">Remove</button></li>`).join('')
    : '<li class="soft">Nobody yet. Add each table when they reply.</li>');
  function startLabel() {
    const short = CONFIG.minTeams - S.teams.length;
    if (S.run) return 'Carry on with the night';
    if (short > 0) return `Add ${count(short, 'more table', 'more tables')} to start`;
    return R.isOn(S.plan, S.teams) ? 'Start the night' : `Start with ${S.teams.length} tables`;
  }
  let size = 4;
  const TIMES = ['17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30'];
  const stepper = (act, id, value, less, more) => `<div class="stepper" role="group" aria-labelledby="${id}-l"><button type="button" data-act="${act}" data-by="-1" aria-label="${less}">−</button><output id="${id}">${value}</output><button type="button" data-act="${act}" data-by="1" aria-label="${more}">+</button></div>`;
  const sendRow = (from, what) => `<div class="row" style="margin-top:.8rem"><button class="btn small" data-act="copy" data-from="${from}">Copy ${what}</button>${navigator.share ? `<button class="btn line small" data-act="share" data-from="${from}">Share</button>` : ''}</div>`;
  function plan() {
    const p = S.plan; const dates = R.tuesdays(new Date(), 4, p.time); if (!dates.includes(p.date)) dates.unshift(p.date);
    return `<div class="wrap plan"><a class="brand" href="#home">Orbit</a>
      <h1 tabindex="-1">Plan your Tuesday</h1>
      <div class="cols"><div>
        <section class="stack"><label class="field">Where is it?<input id="place" maxlength="60" placeholder="Name of the café, bar or kitchen" value="${esc(p.place)}" autocomplete="off"></label>
          <div><h3>Which Tuesday?</h3><div class="pick">${dates.map((d) => `<button data-act="date" data-d="${d}" aria-pressed="${d === p.date}">${R.day(d)}</button>`).join('')}</div></div>
          <div class="fields"><label class="field">Start time<select id="time">${TIMES.map((t) => `<option value="${t}" ${t === p.time ? 'selected' : ''}>${R.clock(t)}</option>`).join('')}</select></label>
            <div class="field"><span id="need-l">Tables you need</span>${stepper('need', 'need', p.need, 'One fewer table', 'One more table')}</div></div></section>
        <section class="block"><h2>Pick the night</h2><div class="pick nights">${NIGHTS.map((n, i) => `<button data-act="night" data-i="${i}" aria-pressed="${i === p.night}">${art(n, n.color)}<span>${esc(n.name)}${S.played.includes(i) ? '<small>Played already</small>' : ''}</span></button>`).join('')}</div></section>
        <section class="block"><h2>Tell people</h2><p class="soft" style="margin-block:.4rem 1rem">Send this to your group chat, or put it on the door.</p>
          <p class="note" id="invite">${esc(R.invite(p, night()))}</p>${sendRow('invite', 'message')}</section>
      </div><div class="side">
        <section class="block"><h2 style="margin-bottom:1rem">Who’s in</h2><div id="seats">${seatsBox()}</div>
          <form class="add"><label class="field">Team name<input id="team" maxlength="24" autocomplete="off" required></label>
            <div class="field"><span id="size-l">People</span>${stepper('size', 'size', size, 'One fewer person', 'One more person')}</div>
            <button class="btn line">Add table</button></form>
          <ul class="names" id="teams">${teamList()}</ul>
          <button class="btn wide" id="start" data-act="start" ${S.teams.length < CONFIG.minTeams ? 'disabled' : ''}>${startLabel()}</button></section>
      </div></div></div>`;
  }
  function refreshPlan() {
    $('invite').textContent = R.invite(S.plan, night()); $('seats').innerHTML = seatsBox(); $('teams').innerHTML = teamList();
    $('need').textContent = S.plan.need; $('size').textContent = size;
    $('start').disabled = S.teams.length < CONFIG.minTeams; $('start').textContent = startLabel();
  }

  /* ---------- Running the night ---------- */
  const now = () => R.steps(night())[S.run.pos];
  const question = (s) => (s.kind === 'tie' ? night().tie : night().rounds[s.r].questions[s.q]);
  const lengthOf = (s) => (s.kind === 'break' ? CONFIG.breakMinutes * 60 : s.kind === 'tie' ? KINDS.close.seconds : question(s).seconds || KINDS[night().rounds[s.r].kind].seconds);
  const left = (s) => (S.run.until ? R.secondsLeft(S.run.until, Date.now()) : lengthOf(s));
  function clockFace(s) {
    const n = left(s); const resting = s.kind === 'break';
    if (!n) return table(12, 0, resting ? 'Back!' : 'Pens down', '', resting ? 26 : 17);
    const seats = Math.ceil(12 * n / lengthOf(s));
    return n > 120 ? table(12, seats, `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`, 'minutes', 30) : table(12, seats, String(n), 'seconds', 34);
  }
  const clockLabel = (s) => (!S.run.until ? `Start the ${s.kind === 'break' ? 'break' : 'clock'}` : left(s) ? 'Stop the clock' : 'Start it again');
  const scoreRows = () => `<ol class="scores">${R.ranking(S.teams, S.run.scores).map((t) => `<li><b>${t.place}</b><span>${esc(t.name)}</span><b>${t.points}</b></li>`).join('')}</ol>`;
  const worth = ([pts, who]) => `${who}: ${count(pts, 'point', 'points')}`;
  const gives = (key, awards, teams = S.teams) => `<div class="gives">${awards.map((a) => `<div><h2>${worth(a)}</h2><div class="chips">${teams.map((t) => `<button class="chip" data-act="award" data-key="${key}" data-id="${t.id}" data-pts="${a[0]}" aria-pressed="${(S.run.scores[key] || {})[t.id] === a[0]}">${esc(t.name)}</button>`).join('')}</div></div>`).join('')}</div>`;
  const ticking = (s, words) => `<div class="stage two"><div class="stack">${words}</div><div class="stack clockbox"><div id="clock">${clockFace(s)}</div><button class="btn line" id="clock-btn" data-act="clock">${clockLabel(s)}</button></div></div>`;
  const ASIDE = { same: 'Read every answer out loud. Which one came up most?', list: 'Swap sheets and count. If the room groans, cross it out.', dare: 'Let the room decide.' };
  const NEXT = { same: 'Read them out', fib: 'Show the answer', close: 'Show the answer', list: 'Count them up', dare: 'Who won?' };
  let showScores = false;

  function run() {
    const s = now(); const n = night(); const round = s.r === undefined ? null : n.rounds[s.r]; const kind = round && KINDS[round.kind];
    let where = n.name; let body; let next = 'Next';
    if (round) where = s.kind === 'round' ? `Round ${s.r + 1} of ${n.rounds.length}` : `${kind.name}, ${s.q + 1} of ${round.questions.length}`;

    if (showScores) body = `<div class="stage"><h1 tabindex="-1">Scores</h1>${scoreRows()}</div>`;
    else if (s.kind === 'round') {
      body = `<div class="stage"><h1 tabindex="-1">${kind.name}</h1><p class="lead">${kind.how}</p><p class="lead"><strong>${kind.awards.map(worth).join('. ')}.</strong></p></div>`; next = 'First one';
    } else if (s.kind === 'ask') {
      const q = question(s); next = NEXT[round.kind];
      body = ticking(s, q.options
        ? `<h1 class="ask which" tabindex="-1">Which one did we make up?</h1><ul class="options">${q.options.map((o, i) => `<li class="option"><b>${letters[i]}</b><span>${esc(o)}</span></li>`).join('')}</ul>`
        : `<h1 class="ask" tabindex="-1">${esc(q.ask)}</h1>${q.note ? `<p class="lead">${esc(q.note)}</p>` : ''}`);
    } else if (s.kind === 'reveal') {
      const q = question(s); let top;
      if (q.options) top = `<h1 class="ask" tabindex="-1">${letters[q.fib]} was the fib.</h1><p class="lead">${esc(q.truth)}</p><p class="src">Checked: ${q.sources.map((x, i) => `${letters[i]} ${link(x)}`).join(', ')}</p>`;
      else if (q.answer) top = `<h1 class="result" tabindex="-1">${esc(q.answer)} <small>${esc(q.unit)}</small></h1><p class="lead">${esc(q.ask)}</p><p class="src">Checked: ${link(q.source)}</p>`;
      else top = `<h1 class="ask" tabindex="-1">${esc(q.ask)}</h1><p class="lead">${ASIDE[round.kind]}</p>`;
      body = `<div class="stage two"><div class="stack">${top}</div>${gives(`${s.r}.${s.q}`, kind.awards)}</div>`;
    } else if (s.kind === 'break') {
      body = ticking(s, `<h1 tabindex="-1">Ten-minute break</h1><p class="lead">Good time to order.</p>`); next = 'Start the second half';
    } else if (s.kind === 'tie') {
      const q = n.tie; const level = R.leaders(S.teams, S.run.scores, 'tie'); where = 'Tie-break';
      body = S.run.tieShown
        ? `<div class="stage two"><div class="stack"><h1 class="result" tabindex="-1">${esc(q.answer)} <small>${esc(q.unit)}</small></h1><p class="lead">${esc(q.ask)}</p></div>${gives('tie', [[1, 'Closest number']], level)}</div>`
        : ticking(s, `<h1 class="ask" tabindex="-1">${esc(q.ask)}</h1><p class="lead">Only for ${esc(level.map((t) => t.name).join(' and '))}. Closest wins.</p>`);
      next = S.run.tieShown ? 'And the winner is' : 'Show the answer';
    } else {
      const top = R.leaders(S.teams, S.run.scores);
      body = `<div class="stage two"><div class="stack"><h1 tabindex="-1">${top.length > 3 ? `${top.length} tables` : esc(top.map((t) => t.name).join(' and '))} ${top.length > 1 ? 'share it' : 'win'}!</h1><p class="lead">Same time next Tuesday?</p></div>${scoreRows()}</div>`; next = 'Finish up';
    }
    return `<div class="run ${n.color}">
      <div class="bar"><span>${esc(where)}</span><span class="row"><button class="btn line small" data-act="scores">${showScores ? 'Close scores' : 'Scores'}</button><button class="btn line small" data-act="sound">${S.sound ? 'Sound on' : 'Sound off'}</button><button class="btn line small" data-act="leave">Leave</button></span></div>
      ${body}
      <div class="foot"><button class="btn line" data-act="step" data-by="-1" ${S.run.pos === 0 ? 'disabled' : ''}>Back</button><button class="btn hi" data-act="step" data-by="1">${next}</button></div></div>`;
  }
  let beeped = false;
  function step(by) {
    const s = now(); showScores = false; S.run.until = null; beeped = false;
    if (s.kind === 'final' && by > 0) { save(); go('end'); return; }
    if (s.kind === 'tie' && S.run.tieShown === by < 0) S.run.tieShown = by > 0;
    else S.run.pos = R.move(R.steps(night()), S.run.pos, by, S.teams, S.run.scores);
    save(); render(true);
  }

  // Two notes when time is up. Browsers only allow sound after a tap, and starting the clock is a tap.
  let audio;
  function beep() {
    if (!S.sound || !audio) return;
    [784, 523].forEach((hz, i) => {
      const o = audio.createOscillator(); const g = audio.createGain(); const t = audio.currentTime + i * .22;
      o.type = 'triangle'; o.frequency.value = hz; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.35, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .4);
      o.connect(g).connect(audio.destination); o.start(t); o.stop(t + .42);
    });
  }
  const drawClock = (s) => { $('clock').innerHTML = clockFace(s); $('clock-btn').textContent = clockLabel(s); };
  setInterval(() => {
    if (!S.run || !S.run.until || !$('clock')) return;
    const s = now(); if (left(s) || !beeped) drawClock(s);
    if (!left(s) && !beeped) { beeped = true; beep(); }
  }, 250);

  // Keep the phone awake while the night is on.
  let awake;
  async function stayAwake(on) {
    try {
      if (on && !awake && navigator.wakeLock) { awake = await navigator.wakeLock.request('screen'); awake.addEventListener('release', () => { awake = null; }); } else if (!on && awake) await awake.release();
    } catch { /* not allowed here; the night still runs */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && location.hash === '#run' && S.run) stayAwake(true); });

  /* ---------- After the night ---------- */
  const moneyIn = () => (S.money.normal !== '' && S.money.tonight !== '' ? { normal: +S.money.normal, tonight: +S.money.tonight, keep: +S.money.keep || 0 } : null);
  const reportText = () => R.report({ plan: S.plan, night: night(), teams: S.teams, scores: S.run.scores, back: S.back, money: moneyIn(), pay: S.pay, price: CONFIG.price });
  function moneyLine() {
    const m = moneyIn(); if (!m) return 'Leave it blank if you’d rather not say. It stays on this device unless you send the report.';
    const p = R.payback({ ...m, price: CONFIG.price });
    return p.after < 0 ? `<strong>It didn’t pay for itself.</strong> At ${R.dollars(CONFIG.price)} a Tuesday you’d have been ${R.dollars(p.after)} short.` : `<strong>It paid for itself.</strong> You’d have kept ${R.dollars(p.after)} after ${R.dollars(CONFIG.price)} for Orbit.`;
  }
  const backBox = () => `<div class="seats ${night().color}">${table(S.teams.length, S.back.length, `${S.back.length} of ${S.teams.length}`, 'want next Tuesday', 27)}</div>`;
  function end() {
    const m = (k, label) => `<label class="field">${label}<input type="number" inputmode="decimal" min="0" data-money="${k}" value="${esc(S.money[k])}"></label>`;
    const pay = (v, label) => `<button data-act="pay" data-v="${v}" aria-pressed="${v === 'less' ? typeof S.pay === 'number' : S.pay === v}">${label}</button>`;
    return `<div class="wrap plan"><a class="brand" href="#home">Orbit</a><h1 tabindex="-1">That’s Tuesday done</h1>
      <div class="cols"><div>
        <section class="stack"><h2>Who’s in for next week?</h2><p class="soft">Ask the room before they leave. Tap the tables that say yes.</p>
          <div class="chips">${S.teams.map((t) => `<button class="chip" data-act="back" data-id="${t.id}" aria-pressed="${S.back.includes(t.id)}">${esc(t.name)}</button>`).join('')}</div></section>
        <section class="block stack"><h2>Did it pay for itself?</h2><div class="fields">${m('normal', 'Takings on a normal Tuesday')}${m('tonight', 'Takings tonight')}${m('keep', 'Cents you keep of each dollar')}</div><p id="money-line" aria-live="polite">${moneyLine()}</p></section>
        <section class="block stack"><h2>Would you pay ${R.dollars(CONFIG.price)} for next Tuesday?</h2><p class="soft">An honest no helps more than a kind yes. Nobody is charged.</p>
          <div class="pick three">${pay('yes', 'Yes')}${pay('no', 'No')}${pay('less', 'Only for less')}</div>
          ${typeof S.pay === 'number' ? `<label class="field" style="max-width:14rem">How much, in dollars?<input type="number" inputmode="numeric" min="0" id="less" value="${S.pay}"></label>` : ''}</section>
      </div><div class="side">
        <section class="block"><div id="back-box">${backBox()}</div><h2 style="margin-block:1.75rem .75rem">Your report</h2><p class="note" id="report">${esc(reportText())}</p>${sendRow('report', 'report')}
          <button class="btn wide" data-act="again">Set up next Tuesday</button>
          <p style="margin-top:.9rem;text-align:center"><a href="#run">Back to the scores</a></p></section>
      </div></div></div>`;
  }
  function refreshEnd() { $('back-box').innerHTML = backBox(); $('report').textContent = reportText(); $('money-line').innerHTML = moneyLine(); }

  /* ---------- Taps ---------- */
  const press = (el) => el.parentElement.querySelectorAll('[aria-pressed]').forEach((b) => b.setAttribute('aria-pressed', b === el));
  const within = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const acts = {
    jump() { $('taste').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
    taste(el) { S.taste = +el.dataset.i; $('taste-bits').innerHTML = tasteBits(); },
    choose(el) { if (!S.run) S.plan.night = +el.dataset.i; go('plan'); },
    date(el) { S.plan.date = el.dataset.d; press(el); refreshPlan(); },
    night(el) { if (S.run) { toast('Tonight has already started. Finish it first.'); return; } S.plan.night = +el.dataset.i; press(el); refreshPlan(); },
    need(el) { S.plan.need = within(S.plan.need + +el.dataset.by, CONFIG.minTeams, CONFIG.maxTeams); refreshPlan(); },
    size(el) { size = within(size + +el.dataset.by, 1, CONFIG.maxPeople); refreshPlan(); },
    drop(el) {
      if (S.run && S.teams.length <= CONFIG.minTeams) { toast('You need at least two tables while the night is on.'); return; }
      S.teams = S.teams.filter((t) => t.id !== el.dataset.id); S.back = S.back.filter((id) => id !== el.dataset.id); refreshPlan();
    },
    start() { if (!S.run) { S.run = { pos: 0, scores: {}, until: null, tieShown: false }; S.back = []; S.pay = null; S.money = { ...S.money, normal: '', tonight: '' }; } save(); go('run'); },
    step(el) { step(+el.dataset.by); },
    clock() {
      const Audio = window.AudioContext || window.webkitAudioContext; if (!audio && Audio) audio = new Audio();
      const s = now(); beeped = false; S.run.until = S.run.until && left(s) ? null : Date.now() + lengthOf(s) * 1000; drawClock(s);
    },
    award(el) { S.run.scores = R.award(S.run.scores, el.dataset.key, el.dataset.id, +el.dataset.pts); view.querySelectorAll('[data-act=award]').forEach((b) => b.setAttribute('aria-pressed', (S.run.scores[b.dataset.key] || {})[b.dataset.id] === +b.dataset.pts)); },
    scores() { showScores = !showScores; render(true); },
    sound(el) { S.sound = !S.sound; el.textContent = S.sound ? 'Sound on' : 'Sound off'; },
    leave() { go('plan'); },
    back(el) { const { id } = el.dataset; S.back = S.back.includes(id) ? S.back.filter((x) => x !== id) : [...S.back, id]; el.setAttribute('aria-pressed', S.back.includes(id)); refreshEnd(); },
    pay(el) { const { v } = el.dataset; if (v !== 'less') S.pay = v; else if (typeof S.pay !== 'number') S.pay = 15; const y = scrollY; render(); scrollTo(0, y); view.querySelector(`[data-v=${v}]`).focus({ preventScroll: true }); },
    again() {
      S.played = [...new Set([...S.played, S.plan.night])]; const rest = NIGHTS.map((_, i) => i).filter((i) => !S.played.includes(i));
      S.plan.date = R.addDays(S.plan.date, 7); S.plan.night = rest.length ? rest[0] : (S.plan.night + 1) % NIGHTS.length;
      S.teams = S.teams.filter((t) => S.back.includes(t.id)); S.run = null; S.back = []; save(); go('plan');
    },
    async copy(el) {
      const from = $(el.dataset.from);
      try { await navigator.clipboard.writeText(from.textContent); toast('Copied'); } catch { getSelection().selectAllChildren(from); toast('Couldn’t copy it for you. It’s selected, so press and hold to copy.'); }
    },
    async share(el) { try { await navigator.share({ text: $(el.dataset.from).textContent }); } catch { /* they closed the share sheet */ } },
  };
  view.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) { acts[el.dataset.act](el); save(); } });
  view.addEventListener('submit', (e) => {
    e.preventDefault(); const input = $('team'); const name = input.value.trim().replace(/\s+/g, ' ');
    if (!name) return;
    if (S.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) { toast(`${name} is already in. Pick another name.`); return; }
    if (S.teams.length >= CONFIG.maxTeams) { toast(`${CONFIG.maxTeams} tables is the most one night can hold.`); return; }
    S.teams.push({ id: `t${Math.max(0, ...S.teams.map((t) => +t.id.slice(1))) + 1}`, name, size }); input.value = ''; input.focus(); save(); refreshPlan();
  });
  const num = (el, max) => (el.value === '' ? '' : within(+el.value || 0, 0, max));
  view.addEventListener('input', (e) => {
    const el = e.target; const { sum, money } = el.dataset;
    if (el.id === 'place') { S.plan.place = el.value.trim(); refreshPlan(); }
    else if (el.id === 'time') { S.plan.time = el.value; refreshPlan(); }
    else if (el.id === 'less') { S.pay = +num(el, 999); refreshEnd(); }
    else if (sum) { S.sums[sum] = +num(el, sum === 'keep' ? 100 : 999); $('sum-line').innerHTML = sumsLine(); }
    else if (money) { S.money[money] = num(el, money === 'keep' ? 100 : 999999); refreshEnd(); }
    save();
  });
  // A laptop or a clicker can run the night too.
  document.addEventListener('keydown', (e) => {
    if (location.hash !== '#run' || !S.run || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); step(1); }
    if ((e.key === 'ArrowLeft' || e.key === 'PageUp') && S.run.pos) { e.preventDefault(); step(-1); }
  });

  /* ---------- Which screen ---------- */
  function render(moved) {
    let page = location.hash.slice(1) || 'home';
    if ((page === 'run' || page === 'end') && !S.run) page = 'plan';
    view.innerHTML = ({ home, plan, run, end }[page] || home)();
    stayAwake(page === 'run');
    if (moved) { scrollTo(0, 0); const h = view.querySelector('h1'); if (h) h.focus({ preventScroll: true }); }
  }
  addEventListener('hashchange', () => { showScores = false; render(true); });
  render();
})();

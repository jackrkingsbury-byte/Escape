/* Jol — screens. Rules live in rules.js; this file only draws and saves. */
(function () {
  'use strict';
  const R = JolRules, C = R.CONFIG, KEY = 'jol.v1';
  const $ = (s, el = document) => el.querySelector(s);
  const h = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const now = () => Date.now();
  const view = $('#view');
  let door = null, draftErrors = null, warned = false;

  // ── saved state ─────────────────────────────────────────────
  const pad = (n) => String(n).padStart(2, '0');
  const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const inDays = (days, hour) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return local(d); };
  const NAMES = ['Lerato', 'Josh', 'Aisha', 'Thabo', 'Mia', 'Sipho', 'Zara', 'Liam', 'Naledi', 'Ruan', 'Kayla', 'Bongani', 'Tia', 'Ethan', 'Palesa', 'Nico', 'Imaan', 'Luke', 'Ayanda', 'Chloe'];

  function seed() {
    const s = { me: 'You', idCheck: null, events: [] };
    const mk = (o, n) => {
      const ev = Object.assign({ id: code(s), code: code(s), type: 'event', status: 'live', feePaid: true, mine: false, ages: 'all', alcohol: false, about: '', guests: [], createdAt: now() }, o);
      for (let i = 0; i < n; i++) ev.guests.push(guest(s, ev, NAMES[i % NAMES.length], 'going'));
      s.events.push(ev);
    };
    mk({ title: 'Court Side Padel Social', place: 'Example Padel Club', host: 'Demo host', colour: 'sky', price: 15000, capacity: 16, startsAt: inDays(4, 17), endsAt: inDays(4, 20), about: 'Partners swap every round. Beginners welcome, rackets included.' }, 11);
    mk({ title: 'Rooftop Movie Night', place: 'Example Rooftop', host: 'Demo host', colour: 'pink', price: 8000, capacity: 60, startsAt: inDays(8, 19), endsAt: inDays(8, 22), about: 'Bring a blanket. Popcorn is on us.' }, 23);
    mk({ title: 'Pickup Five-a-Side', place: 'Example Sports Ground', host: 'Demo host', colour: 'yellow', price: 0, capacity: 40, startsAt: inDays(10, 10), endsAt: inDays(10, 13), about: 'Come alone or bring a team.' }, 18);
    mk({ type: 'house', title: 'Mia’s Pool Party', place: '1 Example Street', host: 'Mia', price: 0, capacity: 25, startsAt: inDays(6, 14), endsAt: inDays(6, 19), code: 'POOL25', adultThere: true, about: 'Bring a towel and something for the braai.' }, 9);
    return s;
  }
  function taken(s) { const t = new Set(); s.events.forEach((e) => { t.add(e.id); t.add(e.code); e.guests.forEach((g) => { t.add(g.id); t.add(g.code); }); }); return t; }
  function code(s) { return R.newCode(6, taken(s)); }
  function guest(s, ev, name, status, mine) {
    const c = R.checkout(ev.price);
    return { id: code(s), code: code(s), name, status, paid: c.price, total: c.total, mine: !!mine };
  }
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)); } catch { /* fall through to a fresh demo */ }
  if (!S || !Array.isArray(S.events)) S = seed();
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { if (!warned) { warned = true; toast('This browser won’t let Jol save. Changes disappear when you close it.'); } } }

  // ── bits ────────────────────────────────────────────────────
  let timer;
  function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(timer); timer = setTimeout(() => el.classList.remove('on'), 3200); }
  const fmt = (d, o) => new Date(d).toLocaleString('en-ZA', o);
  const time = (d) => { const x = new Date(d); return pad(x.getHours()) + ':' + pad(x.getMinutes()); };
  const day = (d) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' });
  const price = (ev) => ev.price ? R.rand(R.checkout(ev.price).total) : 'Free';
  const find = (id) => S.events.find((e) => e.id === id);
  const people = (n) => n === 1 ? '1 person' : n + ' people';
  const COLOURS = ['orange', 'pink', 'sky', 'yellow'];

  function band(ev, href, line) {
    const d = new Date(ev.startsAt), dead = ev.status === 'cancelled';
    const inner = `<span class="day">${fmt(d, { weekday: 'short' })}<span>${d.getDate()}</span>${fmt(d, { month: 'short' })}</span>
      <span class="mid"><b>${h(ev.title)}</b><small>${line}</small></span><span class="holes" aria-hidden="true"></span>`;
    const cls = `band ${ev.type === 'house' ? 'house' : ''} ${dead ? 'off' : ''}`, st = ev.type === 'house' ? '' : ` style="--c:var(--${COLOURS.includes(ev.colour) ? ev.colour : 'orange'})"`;
    return href ? `<a class="${cls}"${st} href="${href}">${inner}</a>` : `<div class="${cls}"${st}>${inner}</div>`;
  }
  function qr(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true, alt: 'Ticket QR code' }); }

  // ── screens ─────────────────────────────────────────────────
  const screens = {
    home() {
      const list = S.events.filter((e) => e.type === 'event' && e.status === 'live' && new Date(e.endsAt) > now()).sort((a, b) => new Date(a.startsAt) - new Date(b.startsAt));
      return `<h1>Get your band. Get in.</h1>
        <p class="lead">Find something on near you, or host your own and let Jol handle the tickets, the money and the door.</p>
        <div class="row"><a class="btn" href="#host">Host something</a></div>
        <h2>What’s on</h2>
        ${list.length ? `<ul class="bands">${list.map((e) => `<li>${band(e, '#e-' + e.id, `${price(e)}, ${h(e.place)}, ${time(e.startsAt)}`)}</li>`).join('')}</ul>` : '<p>Nothing on yet. Host the first one.</p>'}
        <h2>Invited to a house party?</h2>
        <form class="door" data-do="invite"><label>Invite code<input name="code" autocomplete="off" maxlength="8" required style="color:var(--ink)"></label><button class="btn">Open</button></form>
        <p style="margin-top:.7rem">House parties never show up in the list. To see how one works, try POOL25.</p>`;
    },

    e(id) {
      const ev = find(id); if (!ev) return missing();
      const mine = ev.guests.find((g) => g.mine && g.status !== 'refunded'), join = R.canJoin(ev, now());
      const where = R.placeFor(ev, mine, ev.mine), c = R.checkout(ev.price), left = ev.capacity - R.live(ev).length;
      let act;
      if (mine && mine.status === 'asked') act = `<p class="note">You’ve asked to come. You’ll get the address when ${h(ev.host)} says yes.</p>${ev.mine ? '' : `<div class="row"><button class="btn plain" data-act="demoYes" data-id="${ev.id}">Demo: say yes as the host</button></div>`}`;
      else if (mine) act = `<p class="note">You’re going.</p><div class="row"><a class="btn" href="#tickets">Show my ticket</a></div>`;
      else if (!join.ok) act = `<p class="note bad">${join.why}</p>`;
      else act = `<form data-do="join" data-id="${ev.id}">
          <label>Your name<small>The door checks it against the guest list.</small><input name="name" maxlength="40" autocomplete="name" required></label>
          ${ev.ages === '18' ? '<label class="check"><input type="checkbox" name="adult" required><span>I’m 18 or older and I’ll bring ID.</span></label>' : ''}
          ${ev.price ? `<dl><dt>Ticket</dt><dd>${R.rand(c.price)}</dd><dt>Card fee</dt><dd>${R.rand(c.bookingFee)}</dd><dt class="total">You pay</dt><dd class="total">${R.rand(c.total)}</dd></dl>` : ''}
          <button class="btn wide">${ev.price ? 'Pay ' + R.rand(c.total) + ' (demo)' : ev.type === 'house' ? 'Ask to come' : 'Get a free ticket'}</button>
          ${ev.price ? '<p class="soft">If the host cancels, you get all of it back, card fee included.</p>' : ''}</form>`;
      return `<a class="back" href="#home">Back to what’s on</a><h1>${h(ev.title)}</h1>${ev.about ? `<p class="lead">${h(ev.about)}</p>` : ''}
        <div class="sheet"><dl class="left"><dt>When</dt><dd>${day(ev.startsAt)}, ${time(ev.startsAt)} to ${time(ev.endsAt)}</dd>
          <dt>Where</dt><dd>${where ? h(where) : 'Shown once the host approves you'}</dd>
          <dt>Host</dt><dd>${h(ev.host)}${ev.type === 'event' ? ', ID checked' : ''}</dd>
          <dt>Ages</dt><dd>${ev.ages === '18' ? '18 and over' : 'All ages'}${ev.alcohol ? '' : ', no alcohol'}</dd>
          <dt>Space</dt><dd>${left} of ${ev.capacity} left</dd></dl></div>
        <div class="sheet">${act}</div>`;
    },

    tickets() {
      const list = S.events.flatMap((ev) => ev.guests.filter((g) => g.mine).map((g) => ({ ev, g })));
      const say = { asked: 'Waiting for the host', refunded: 'Cancelled', in: 'You’re in' };
      return `<h1>My tickets</h1>${list.length ? list.map(({ ev, g }) => `<div class="pass">${band(ev, '#e-' + ev.id, `${h(g.name)}, ${time(ev.startsAt)}`)}
        ${g.status === 'going' ? `<div class="qr">${qr('JOL:' + ev.id + ':' + g.code)}<p class="code">${g.code}</p><p>Show this at the door.</p></div>` : `<p style="margin-top:.6rem">${say[g.status]}${g.status === 'refunded' && g.total ? `, ${R.rand(g.total)} refunded` : ''}</p>`}</div>`).join('') : '<p class="lead">No tickets yet. They land here the moment you get one.</p><a class="btn" href="#home">See what’s on</a>'}`;
    },

    host() {
      const mine = S.events.filter((e) => e.mine).sort((a, b) => b.createdAt - a.createdAt);
      const line = (e) => e.status === 'draft' ? 'Not live yet' : e.status === 'cancelled' ? 'Cancelled' : `${people(R.live(e).length)} coming`;
      return `<h1>What are you hosting?</h1>
        <div class="choices">
          <a class="choice" href="#new-house" style="text-decoration:none"><b>House party</b><span>Free, invite only, up to ${C.houseCap} people. You approve everyone, and only they see the address. No ticket sales.</span></a>
          <a class="choice reg" href="#new-event" style="text-decoration:none"><b>Registered event</b><span>${R.rand(C.registerFee)} to register, plus an ID check. Listed for everyone, up to ${C.eventCap} people. Sell tickets and keep ${100 - C.cutPercent}%.</span></a>
        </div>
        ${mine.length ? `<h2>Yours</h2><ul class="bands">${mine.map((e) => `<li>${band(e, '#m-' + e.id, line(e))}</li>`).join('')}</ul>` : ''}`;
    },

    new(type) {
      const house = type === 'house', d = S.draft && S.draft.type === type ? S.draft : { type, startsAt: inDays(14, 18), endsAt: inDays(14, 22), capacity: house ? 25 : 60, ages: 'all' };
      const er = draftErrors || {};
      const field = (k, label, hint, input) => `<div><label for="f-${k}">${label}${hint ? `<small>${hint}</small>` : ''}</label>${input.replace(/^<(\w+)/, `<$1 id="f-${k}" name="${k}" ${er[k] ? `aria-invalid="true" aria-describedby="x-${k}"` : ''}`)}${er[k] ? `<p class="err" id="x-${k}">${er[k]}</p>` : ''}</div>`;
      const tick = (k, text) => `<div><label class="check"><input type="checkbox" name="${k}" ${d[k] ? 'checked' : ''} ${er[k] ? `aria-describedby="x-${k}"` : ''}><span>${text}</span></label>${er[k] ? `<p class="err" id="x-${k}">${er[k]}</p>` : ''}</div>`;
      return `<a class="back" href="#host">Back to hosting</a><h1 class="small">${house ? 'Your house party' : 'Your event'}</h1>
        <div class="sheet"><form data-do="draft" data-type="${house ? 'house' : 'event'}" novalidate>
          ${field('title', 'Name', '', `<input maxlength="50" value="${h(d.title)}">`)}
          ${field('about', 'What’s the plan?', 'Optional', `<textarea maxlength="300">${h(d.about)}</textarea>`)}
          ${field('place', house ? 'Address' : 'Venue', house ? 'Hidden until you approve someone.' : '', `<input maxlength="100" value="${h(d.place)}">`)}
          <div class="two">${field('startsAt', 'Starts', '', `<input type="datetime-local" value="${h(d.startsAt)}">`)}${field('endsAt', 'Ends', '', `<input type="datetime-local" value="${h(d.endsAt)}">`)}</div>
          <div class="two">${field('capacity', 'How many people?', `Up to ${house ? C.houseCap : C.eventCap}`, `<input type="number" inputmode="numeric" min="1" value="${h(d.capacity)}">`)}
          ${house ? '' : field('price', 'Ticket price in rand', '0 makes it free', `<input inputmode="decimal" value="${h(d.priceText ?? '150')}">`)}</div>
          ${house ? '' : `<p class="note" id="earn" aria-live="polite"></p>`}
          ${field('ages', 'Who can come?', '', `<select><option value="all">All ages</option><option value="18" ${d.ages === '18' ? 'selected' : ''}>18 and over</option></select>`)}
          ${tick('alcohol', 'There will be alcohol')}
          ${house ? tick('adultThere', 'An adult will be there the whole time') : tick('venueOk', 'The venue has agreed to this')}
          <button class="btn wide">${house ? 'Create the party' : 'Next: ID check and registering'}</button></form></div>`;
    },

    m(id) {
      const ev = find(id); if (!ev || !ev.mine) return missing();
      const steps = R.stepsToPublish(ev, S), m = R.money(ev);
      if (ev.status === 'draft') return `<a class="back" href="#host">Back to hosting</a><h1 class="small">Two things, then you’re live</h1>${band(ev, '', `${price(ev)}, ${time(ev.startsAt)}`)}
        <div class="sheet"><ol class="steps">
          <li><div><strong>Check your ID</strong><p class="soft">You have to be 18 or older. Under 18? A parent or guardian registers as the host. You only do this once.</p></div>${steps.includes('id') ? '' : '<span class="done">Passed</span>'}</li>
          ${steps.includes('id') ? `<li style="border:0;padding:0;display:block">${S.idCheck === 'failed' ? '<p class="note bad" style="margin:0 0 1rem">That check didn’t pass. The host has to be 18 or older with a valid ID.</p>' : ''}<p class="soft">In the real app this opens the ID company’s own page, so Jol never sees or keeps your ID number. Don’t type a real one anywhere here.</p><div class="row"><button class="btn slim" data-act="id" data-v="passed" data-id="${ev.id}">Demo: pass</button><button class="btn slim plain" data-act="id" data-v="failed" data-id="${ev.id}">Demo: under 18</button></div></li>` : ''}
          <li><div><strong>Pay ${R.rand(C.registerFee)} to register</strong><p class="soft">${ev.price && C.feeCountsTowardCut ? `It comes off Jol’s ${C.cutPercent}%, so you don’t pay twice.` : 'It covers your ID check and listing.'} It isn’t refunded if you cancel.</p></div>${ev.feePaid ? '<span class="done">Paid</span>' : `<button class="btn slim" data-act="fee" data-id="${ev.id}" ${steps.includes('id') ? 'disabled' : ''}>Pay (demo)</button>`}</li></ol></div>
          <div class="row"><button class="btn plain" data-act="bin" data-id="${ev.id}">Delete this draft</button></div>`;

      const asked = ev.guests.filter((g) => g.status === 'asked'), coming = R.live(ev), inside = coming.filter((g) => g.status === 'in').length;
      const over = new Date(ev.endsAt) <= now(), st = R.payoutStatus(ev, now());
      const back = ev.guests.filter((g) => g.status === 'refunded').reduce((n, g) => n + g.total, 0);
      return `<a class="back" href="#host">Back to hosting</a><h1 class="small">${h(ev.title)}</h1>
        ${ev.status === 'cancelled' ? `<p class="note bad">Cancelled.${back ? ` ${R.rand(back)} went back to your guests.` : ''}</p>` : `
        <div class="sum"><div><strong>${coming.length} of ${ev.capacity}</strong>coming</div><div><strong>${inside}</strong>through the door</div>${ev.price ? `<div><strong>${R.rand(m.hostGets)}</strong>yours after Jol’s cut</div>` : ''}</div>
        <div class="row"><button class="btn" data-act="copy" data-v="${ev.code}">Copy invite code ${ev.code}</button><button class="btn plain" data-act="fill" data-id="${ev.id}">Demo: add 10 guests</button></div>
        ${asked.length ? `<div class="sheet"><h2>Asking to come</h2><ul class="list">${asked.map((g) => `<li><span class="who">${h(g.name)}</span><span style="display:flex;gap:.5rem"><button class="btn slim" data-act="yes" data-id="${ev.id}" data-g="${g.id}">Let in</button><button class="btn slim plain" data-act="no" data-id="${ev.id}" data-g="${g.id}">No</button></span></li>`).join('')}</ul></div>` : ''}
        ${ev.price ? `<div class="sheet"><h2>Your money</h2><dl><dt>${m.sold} tickets at ${R.rand(ev.price)}</dt><dd>${R.rand(m.sales)}</dd><dt>Jol’s ${C.cutPercent}%</dt><dd>-${R.rand(m.cut)}</dd>${m.credit ? `<dt>Your ${R.rand(C.registerFee)} back off that</dt><dd>${R.rand(m.credit)}</dd>` : ''}<dt class="total">You get</dt><dd class="total">${R.rand(m.hostGets)}</dd></dl>
          <p class="soft" style="margin-top:.8rem">${st === 'due' ? 'Ready to be paid out.' : `Paid to your bank on ${day(R.payoutDate(ev.endsAt))}. It’s held until then so guests can be refunded if you cancel.`}</p></div>` : ''}
        <div class="sheet"><h2>The door</h2><form class="door" data-do="door" data-id="${ev.id}"><label>Ticket code<input name="code" autocomplete="off" maxlength="8" required></label><button class="btn">Check in</button></form>
          ${door && door.id === ev.id ? `<p class="note ${door.ok ? '' : 'bad'}" role="status">${h(door.text)}</p>` : ''}
          <h2>Guest list</h2>${coming.length ? `<ul class="list">${coming.map((g) => `<li><span class="who">${h(g.name)} <span class="soft">${g.code}</span></span>${g.status === 'in' ? `<span class="done">In at ${time(g.inAt)}</span>` : `<button class="btn slim plain" data-act="in" data-id="${ev.id}" data-v="${g.code}">Check in</button>`}</li>`).join('')}</ul>` : '<p class="soft">Nobody yet. Send your invite code to the group.</p>'}</div>
        ${over ? '' : `<div class="row"><button class="btn danger" data-act="cancel" data-id="${ev.id}">Cancel ${ev.price ? 'and refund everyone' : 'it'}</button></div>`}`}`;
    },

    money() {
      const evs = S.events.filter((e) => e.type === 'event' && e.feePaid);
      const t = evs.reduce((a, e) => { const m = R.money(e), st = R.payoutStatus(e, now()); a.jol += m.jolGets; a.sales += m.sales; if (st === 'held' || st === 'due') a.owed += m.hostGets; return a; }, { jol: 0, sales: 0, owed: 0 });
      return `<h1>What Jol makes</h1><p class="lead">This is your side as the owner. Guests and hosts won’t see it in the real app.</p>
        <div class="sum"><div><strong>${R.rand(t.jol)}</strong>yours</div><div><strong>${R.rand(t.owed)}</strong>belongs to hosts, don’t spend it</div><div><strong>${R.rand(t.sales)}</strong>in tickets sold</div></div>
        <div class="sheet"><h2>What if?</h2><form data-do="none"><div class="two"><label>Events a month<input id="w-n" type="number" min="0" value="5"></label><label>Tickets at each<input id="w-t" type="number" min="0" value="60"></label></div><label>Ticket price in rand<input id="w-p" inputmode="decimal" value="100"></label></form><p class="note" id="whatif" aria-live="polite"></p><p class="soft" style="margin-top:.8rem">Before ID checks, refund costs, tax and anything you spend on ads.</p></div>
        <div class="sheet"><h2>Event by event</h2><ul class="list">${evs.map((e) => { const m = R.money(e); return `<li><span class="who">${h(e.title)}<br><span class="soft">${m.sold} sold${e.status === 'cancelled' ? ', cancelled' : m.sales ? `, host gets ${R.rand(m.hostGets)} on ${fmt(R.payoutDate(e.endsAt), { day: 'numeric', month: 'short' })}` : ''}</span></span><strong>${R.rand(m.jolGets)}</strong></li>`; }).join('')}</ul></div>`;
    },
  };
  const missing = () => `<h1 class="small">That event isn’t here</h1><p class="lead">It may have been deleted, or it’s on another device.</p><a class="btn" href="#home">See what’s on</a>`;

  // ── drawing ─────────────────────────────────────────────────
  const route = () => { const [a, b = ''] = (location.hash.slice(1) || 'home').split('-'); return [Object.hasOwn(screens, a) ? a : 'home', b]; };
  function draw() {
    const [name, arg] = route();
    view.innerHTML = screens[name](arg);
    const tab = { home: 'home', e: 'home', tickets: 'tickets', money: 'money' }[name] || 'host';
    $('#nav').innerHTML = [['home', '#home', 'What’s on'], ['tickets', '#tickets', 'My tickets'], ['host', '#host', 'Hosting'], ['money', '#money', 'Owner']].map(([k, u, t]) => `<a href="${u}" ${k === tab ? 'aria-current="page"' : ''}>${t}</a>`).join('');
    live();
  }
  function live() {
    const earn = $('#earn');
    if (earn) {
      const p = R.toCents($('#f-price').value || 'x'), n = parseInt($('#f-capacity').value, 10) || 0;
      if (p >= C.minPrice && p <= C.maxPrice && n > 0 && n <= C.eventCap) {
        const m = R.money({ type: 'event', feePaid: true, guests: Array.from({ length: n }, () => ({ status: 'going', paid: p })) });
        earn.textContent = `Sell all ${n} and you get ${R.rand(m.hostGets)}. Guests pay ${R.rand(R.checkout(p).total)} each, card fee included.`;
      } else earn.textContent = p === 0 ? 'Free event. You only pay the ' + R.rand(C.registerFee) + ' to register.' : `Charge ${R.rand(C.minPrice)} to ${R.rand(C.maxPrice)}, or 0 for free.`;
    }
    const w = $('#whatif');
    if (w) {
      const n = Math.max(0, parseInt($('#w-n').value, 10) || 0), t = Math.max(0, parseInt($('#w-t').value, 10) || 0), p = R.toCents($('#w-p').value) || 0;
      const cut = Math.round(t * p * C.cutPercent / 100), each = C.feeCountsTowardCut ? Math.max(C.registerFee, cut) : C.registerFee + cut;
      w.textContent = `${R.rand(each)} an event, ${R.rand(each * n)} a month.`;
    }
  }
  // First tap asks, second tap does it.
  function sure(b, ask) {
    if (b.dataset.sure) return true;
    const was = b.textContent; b.dataset.sure = '1'; b.textContent = ask;
    setTimeout(() => { if (b.isConnected) { delete b.dataset.sure; b.textContent = was; } }, 4000);
    return false;
  }
  const go = (u) => { if (location.hash === u) draw(); else location.hash = u; };
  function check(ev, c) { const r = R.checkIn(ev, c, now()); door = { id: ev.id, ok: r.ok, text: r.ok ? `${r.guest.name} is in.` : r.why }; save(); draw(); }

  // ── doing ───────────────────────────────────────────────────
  const submit = {
    invite(f) {
      const c = f.code.value.trim().toUpperCase(), ev = S.events.find((e) => e.code === c && e.status === 'live');
      if (ev) go('#e-' + ev.id); else toast('No party with that code. Check it with the host.');
    },
    join(f) {
      const ev = find(f.dataset.id), ok = R.canJoin(ev, now()), name = f.name.value.trim();
      if (!name) return toast('Add your name first.');
      if (!ok.ok) { toast(ok.why); return draw(); }
      ev.guests.push(guest(S, ev, name, ev.type === 'house' ? 'asked' : 'going', true));
      save(); ev.type === 'house' ? draw() : go('#tickets');
    },
    draft(f) {
      const type = f.dataset.type, v = (k) => f.elements[k] ? f.elements[k].value : '', on = (k) => !!(f.elements[k] && f.elements[k].checked);
      const d = { type, title: v('title').trim(), about: v('about').trim(), place: v('place').trim(), startsAt: v('startsAt'), endsAt: v('endsAt'), capacity: Number(v('capacity')), ages: v('ages'), alcohol: on('alcohol'), adultThere: on('adultThere'), venueOk: on('venueOk'), priceText: v('price'), price: type === 'house' ? 0 : R.toCents(v('price')) };
      const e = R.problems(d, now());
      if (Object.keys(e).length) { S.draft = d; draftErrors = e; draw(); const bad = $('[aria-describedby^="x-"]'); if (bad) bad.focus(); return; }
      delete S.draft; draftErrors = null;
      const ev = { ...d, id: code(S), code: code(S), status: type === 'house' ? 'live' : 'draft', feePaid: false, mine: true, host: S.me, colour: COLOURS[S.events.length % COLOURS.length], guests: [], createdAt: now() };
      S.events.push(ev); save(); go('#m-' + ev.id);
    },
    door(f) { check(find(f.dataset.id), f.code.value); },
    none() {},
  };
  const act = {
    id(ev, b) { S.idCheck = b.dataset.v; },
    fee(ev) { if (R.stepsToPublish(ev, S).includes('id')) return; ev.feePaid = true; ev.status = 'live'; toast('You’re live.'); },
    bin(ev) { S.events = S.events.filter((e) => e !== ev); save(); go('#host'); },
    fill(ev) { for (let i = 0; i < 10 && R.canJoin(ev, now()).ok; i++) ev.guests.push(guest(S, ev, NAMES[ev.guests.length % NAMES.length], ev.type === 'house' && i > 6 ? 'asked' : 'going')); },
    yes(ev, b) { const ok = R.canJoin(ev, now()); if (!ok.ok) return toast(ok.why); ev.guests.find((g) => g.id === b.dataset.g).status = 'going'; },
    no(ev, b) { ev.guests = ev.guests.filter((g) => g.id !== b.dataset.g); },
    demoYes(ev) { const ok = R.canJoin(ev, now()); if (!ok.ok) return toast(ok.why); ev.guests.find((g) => g.mine && g.status === 'asked').status = 'going'; },
    cancel(ev, b) { if (!sure(b, 'Tap again to cancel for good')) return 'stay'; R.cancel(ev); },
    copy(ev, b) { const c = b.dataset.v; (navigator.clipboard ? navigator.clipboard.writeText(c) : Promise.reject()).then(() => toast('Copied ' + c), () => toast('Your code is ' + c)); return 'stay'; },
  };
  document.addEventListener('submit', (e) => { e.preventDefault(); const fn = submit[e.target.dataset.do]; if (fn) fn(e.target); });
  document.addEventListener('input', live);
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const ev = b.dataset.id ? find(b.dataset.id) : null;
    if (b.dataset.act === 'in') return check(ev, b.dataset.v);
    if (act[b.dataset.act](ev, b) === 'stay') return;
    save(); draw();
  });
  $('#reset').addEventListener('click', (e) => { if (sure(e.currentTarget, 'Tap again to clear everything')) { delete e.currentTarget.dataset.sure; e.currentTarget.textContent = 'Start over'; S = seed(); door = draftErrors = null; save(); go('#home'); } });
  addEventListener('hashchange', () => { draftErrors = null; door = null; draw(); scrollTo(0, 0); view.focus({ preventScroll: true }); });
  save(); draw();
})();
